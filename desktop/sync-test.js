import executablePath from "electron";
import { _electron as electron, chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { join, resolve } from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { randomBytes, createHash, X509Certificate } from "node:crypto";
import { pair } from "../tests/pair.js";

const dir = fs.mkdtempSync(join(os.tmpdir(), "tiznal-sync-"));
const password = randomBytes(32).toString("hex");
const origin = "https://127.0.0.1:18543";
let app, server, browser;
async function desktop() {
  app = await electron.launch({
    executablePath: process.env.TIZNAL_BINARY || executablePath,
    args: [
      ...(process.env.TIZNAL_BINARY ? [] : [resolve("stage/main.cjs")]),
      "--user-data-dir=" + join(dir, "profile"),
    ],
  });
  const p = await app.firstWindow({ timeout: 15000 });
  p.setDefaultTimeout(13000);
  p.on("pageerror", (err) => console.error(err.message));
  await p.waitForSelector("output");
  return p;
}
async function signIn(p) {
  await p.click("#sync");
  await p.waitForSelector("#serverPassword");
  if (
    !(await p.getAttribute("#serverURL", "readonly")) &&
    !(await p.inputValue("#serverURL"))
  )
    await p.fill("#serverURL", origin);
  await p.fill("#serverPassword", password);
  await p.click("#serverConnect");
  await p.waitForSelector("#serverForm", { state: "hidden" });
}
try {
  fs.writeFileSync(join(dir, "password"), password, { mode: 0o600 });
  fs.writeFileSync(
    join(dir, "fixture.cnf"),
    "[req]\ndistinguished_name=dn\nx509_extensions=ext\n[dn]\n[ext]\nsubjectAltName=IP:127.0.0.1\n",
  );
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=localhost",
      "-config",
      join(dir, "fixture.cnf"),
      "-keyout",
      join(dir, "key.pem"),
      "-out",
      join(dir, "cert.pem"),
    ],
    { stdio: "ignore" },
  );
  const cert = fs.readFileSync(join(dir, "cert.pem"), "utf8");
  const pin = createHash("sha256")
    .update(
      new X509Certificate(cert).publicKey.export({
        type: "spki",
        format: "der",
      }),
    )
    .digest("base64");
  async function start(port) {
    server = spawn(process.execPath, ["server.js"], {
      cwd: "..",
      env: {
        ...process.env,
        TIZNAL_SECRETS_DIR: dir,
        TIZNAL_PRIVATE: "1",
        TIZNAL_LOOPBACK: "1",
        DATA_DIR: join(dir, "data-" + port),
        PORT: String(port),
      },
    });
    await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(() => {
        throw Error("Server failed to start");
      }),
    ]);
  }
  async function stop() {
    const exit = once(server, "exit");
    server.kill("SIGTERM");
    const guard = setTimeout(() => server.kill("SIGKILL"), 8000);
    const [code] = await exit;
    clearTimeout(guard);
    assert.equal(code, 0, "The relay must shut down within eight seconds");
  }
  await start(18543);
  browser = await chromium.launch({
    executablePath:
      process.env.BROWSER_PATH ||
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    args: ["--ignore-certificate-errors-spki-list=" + pin],
  });
  const a = await browser.newPage({
    httpCredentials: { username: "tiznal", password },
  });
  a.setDefaultTimeout(13000);
  await a.goto(origin);
  await a.waitForSelector("output");
  await a.fill("#title", "Initial");
  await a.waitForSelector('output:has-text("Saved locally")');
  await a.click("#sync");
  await a.click("#create");
  await a.waitForSelector("#invite");
  let b = await desktop();
  async function trustFixture() {
    await app.evaluate(({ session }, pem) => {
      session
        .fromPartition("tiznal-relay")
        .setCertificateVerifyProc((request, done) => {
          done(
            request.hostname === "127.0.0.1" &&
              request.certificate.data.trim() === pem.trim()
              ? 0
              : -2,
          );
        });
    }, cert);
  }
  await b.click("#sync");
  await b.fill("#serverURL", origin);
  await b.fill("#serverPassword", password);
  await b.click("#serverConnect");
  await b.waitForSelector('#error:has-text("certificate")');
  assert(!(await b.isVisible("#create")));
  await app.close();
  b = await desktop();
  await trustFixture();
  await b.click("#sync");
  await b.fill("#serverURL", origin);
  await b.fill("#serverPassword", "0".repeat(64));
  await b.click("#serverConnect");
  await b.waitForSelector('#error:has-text("rejected")');
  assert.equal(await b.inputValue("#serverPassword"), "");
  await b.fill("#serverPassword", password);
  await b.click("#serverConnect");
  await b.waitForSelector("#create");
  await b.click("#close");
  await pair(a, b);
  await b.waitForSelector('nav:has-text("Initial")');
  await b.fill("#paper textarea", "desktop change");
  await a.waitForSelector('nav:has-text("desktop change")');
  await stop();
  await b.fill("#paper textarea", "network outage");
  await b.waitForSelector('output:has-text("Retrying")');
  await start(18543);
  await a.waitForSelector('nav:has-text("network outage")', { timeout: 35000 });
  await app.close();
  app = null;
  b = await desktop();
  await b.waitForSelector('output:has-text("Login required")');
  await b.fill("#paper textarea", "offline desktop");
  await b.waitForSelector('output:has-text("Saved locally")');
  await a.fill("#paper textarea", "online browser");
  await a.waitForSelector('output:has-text("Synced")');
  await trustFixture();
  await signIn(b);
  assert(await b.locator("#serverURL").evaluate((el) => el.readOnly));
  await b.click("#close");
  for (const p of [a, b]) {
    await p.waitForSelector('nav:has-text("offline desktop")');
    await p.waitForSelector('nav:has-text("online browser")');
    assert.equal(await p.locator("nav button").count(), 2);
  }
  await a.click("#sync");
  a.on("dialog", (d) => d.accept());
  await a.locator("#devices button").first().click();
  await a.waitForSelector('#info:has-text("Device removed")');
  await a.click("#close");
  await b.waitForSelector('output:has-text("Access denied")');
  await a.click("#add");
  await a.fill("#title", "After revocation");
  await a.waitForSelector('output:has-text("Synced")');
  assert.equal(await b.locator("nav button").count(), 2);
  await b.evaluate(() => {
    globalThis.confirm = () => true;
  });
  await b.click("#sync");
  await b.click("#leave");
  await b.waitForSelector("#serverForm");
  assert.equal(await b.inputValue("#serverURL"), "");
  assert.equal(await b.inputValue("#serverPassword"), "");
  await stop();
  await start(18544);
  await b.fill("#serverURL", "https://127.0.0.1:18544");
  await b.fill("#serverPassword", password);
  await b.click("#serverConnect");
  await b.waitForSelector("#create");
  assert.equal(fs.readdirSync(join(dir, "data-18544")).length, 0);
  await b.click("#create");
  await b.waitForSelector("#invite");
  assert.equal(fs.readdirSync(join(dir, "data-18544")).length, 1);
  console.log(
    "Browser/Desktop HTTPS pairing, relaunch, concurrent offline edits, revocation and server reset passed.",
  );
} finally {
  await app?.close();
  await browser?.close();
  server?.kill("SIGKILL");
  fs.rmSync(dir, { recursive: true, force: true });
}
