import test from "node:test";
import assert from "node:assert/strict";
import transport from "../desktop/relay.cjs";
const { serverOrigin, createRelay } = transport;

test("desktop accepts only HTTPS origins with no credentials, path or query", () => {
  assert.equal(
    serverOrigin("https://Notes.Example.org:8443/"),
    "https://notes.example.org:8443",
  );
  for (const bad of [
    "http://localhost",
    "https://example.org/a",
    "https://name:pw@example.org",
    "https://example.org?x",
    "https://example.org#fragment",
    "file:///tmp/notes",
    "https://notes.test/../",
  ])
    assert.throws(() => serverOrigin(bad));
});
test("desktop relay never forwards an old chain to a changed server", async () => {
  const requests = [];
  const forward = createRelay({
    async fetch(url, options) {
      requests.push(url);
      assert.equal(options.redirect, "error");
      assert.equal(options.credentials, "omit");
      assert(!url.includes("password"));
      return options.body === "{}"
        ? Response.json({ status: 400 }, { status: 400 })
        : Response.json({ rev: "ok" });
    },
  });
  const first = "https://first.test",
    second = "https://second.test";
  const post = (path, input, origin = first) =>
    forward(
      new Request("https://local.test" + path, {
        method: "POST",
        headers: { "X-Ink": "1", "X-Tiznal-Relay": origin },
        body: JSON.stringify(input),
      }),
      path,
    );
  const connect = (origin) =>
    post("/gateway", { action: "connect", origin, password: "a".repeat(64) });
  assert.equal((await connect(first)).status, 200);
  assert.deepEqual(
    await (await post("/gateway", { action: "status" })).json(),
    { origin: first },
  );
  assert.equal((await post("/devices", { action: "pull" })).status, 200);
  await connect(second);
  assert.equal((await post("/devices", { action: "pull" })).status, 401);
  assert.deepEqual(requests, [
    first + "/devices",
    first + "/devices",
    second + "/devices",
  ]);
  await post("/gateway", { action: "forget" });
  assert.equal(
    (await post("/devices", { action: "pull" }, second)).status,
    401,
  );
});
