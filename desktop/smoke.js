import executablePath from "electron";
import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { join, resolve } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
const dir = fs.mkdtempSync(join(os.tmpdir(), "tiznal-preview-"));
async function launch() {
  const app = await electron.launch({
    executablePath: process.env.TIZNAL_BINARY || executablePath,
    args: [
      ...(process.env.TIZNAL_BINARY ? [] : [resolve("stage/main.cjs")]),
      "--user-data-dir=" + dir,
    ],
    timeout: 18000,
  });
  try {
    const profile = await app.evaluate(({ app }) => app.getPath("userData"));
    assert.equal(fs.realpathSync(profile), fs.realpathSync(dir));
    const p = await app.firstWindow({ timeout: 8000 });
    p.setDefaultTimeout(7500);
    p.on("pageerror", (err) => console.error(err.message));
    await p.waitForSelector("output");
    await p.context().setOffline(true);
    return { app, p };
  } catch (error) {
    await app.close();
    throw error;
  }
}
try {
  let { app, p } = await launch();
  try {
    assert(await p.isDisabled("#sync"));
    assert(
      await p.evaluate(
        () =>
          typeof globalThis.require === "undefined" &&
          globalThis.isSecureContext,
      ),
    );
    await p.fill("#title", "Offline sample");
    await p.fill("#paper textarea", "A private **draft**");
    await p.waitForSelector('output:has-text("Saved locally")');
  } finally {
    await app.close();
  }
  ({ app, p } = await launch());
  try {
    await p.waitForSelector('nav:has-text("Offline sample")');
    assert.equal(await p.inputValue("#paper textarea"), "A private **draft**");
    async function save(button, filename) {
      const target = join(dir, filename);
      await app.evaluate(({ session }, path) => {
        session.defaultSession.once("will-download", (_e, item) =>
          item.setSavePath(path),
        );
      }, target);
      await p.click(button);
      for (let i = 0; i < 80 && !fs.existsSync(target); i++)
        await new Promise((r) => setTimeout(r, 100));
      assert(fs.existsSync(target), "Missing " + filename);
    }
    await save("#download", "test.md");
    assert(
      fs
        .readFileSync(join(dir, "test.md"), "utf8")
        .includes("A private **draft**"),
    );
    await p.evaluate(() => {
      globalThis.confirm = () => true;
    });
    await save("#backup", "test.zip");
    const entries = unzipSync(fs.readFileSync(join(dir, "test.zip")));
    assert(
      Object.values(entries).some((data) =>
        strFromU8(data).includes("A private **draft**"),
      ),
    );
    console.log("Offline edit, relaunch, Markdown and ZIP export passed");
  } finally {
    await app.close();
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
