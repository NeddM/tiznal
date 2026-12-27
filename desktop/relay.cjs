// The renderer only talks to its local origin. Never forward a user-supplied path.
function serverOrigin(value) {
  if (typeof value !== "string" || !/^https:\/\/[^\s\\/?#@]+\/?$/i.test(value))
    throw Error();
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    !url.hostname ||
    url.username ||
    url.password ||
    url.pathname !== "/"
  )
    throw Error();
  return url.origin;
}
function createRelay(network) {
  let account = null;
  const reply = (status, data = {}) =>
    Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
  async function send({ origin, password }, body, signal) {
    const response = await network.fetch(origin + "/devices", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      credentials: "omit",
      headers: {
        "X-Ink": "1",
        "Content-Type": "application/json",
        Authorization:
          "Basic " + Buffer.from("tiznal:" + password).toString("base64"),
      },
      signal,
      body,
    });
    if (!response.headers.get("content-type")?.startsWith("application/json")) {
      await response.body?.cancel();
      return reply(
        [401, 403, 413, 429].includes(response.status) ? response.status : 502,
      );
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 9000000) throw Error();
      chunks.push(chunk);
    }
    return reply(response.status, JSON.parse(Buffer.concat(chunks).toString()));
  }
  return async (request, path) => {
    if (request.headers.get("X-Ink") !== "1") return reply(403);
    try {
      const body = await request.text();
      if (body.length > 6500000) return reply(413);
      const input = JSON.parse(body);
      if (path === "/gateway") {
        if (input.action === "forget") {
          account = null;
          return reply(200);
        }
        if (input.action === "status")
          return reply(200, { origin: account?.origin || "" });
        let origin;
        try {
          origin = serverOrigin(input.origin);
        } catch {
          return reply(400);
        }
        if (
          input.action !== "connect" ||
          !/^[a-f0-9]{64}$/.test(input.password)
        )
          return reply(422);
        const next = { origin, password: input.password };
        // A deliberately empty request is rejected by the managed relay only
        // after successful gateway authentication (also supported by 0.7.2).
        const probe = await send(next, "{}", AbortSignal.timeout(8000));
        if (probe.status !== 400 || (await probe.json()).status !== 400)
          return reply([401, 429].includes(probe.status) ? probe.status : 502);
        account = next;
        return reply(200, { origin });
      }
      const current = account;
      if (!current || request.headers.get("X-Tiznal-Relay") !== current.origin)
        return reply(401);
      const signal = AbortSignal.any([
        request.signal,
        AbortSignal.timeout(input.action === "watch" ? 25000 : 8000),
      ]);
      const response = await send(current, body, signal);
      if (account !== current) return reply(401);
      if (response.status === 401) account = null;
      return response;
    } catch {
      return reply(502);
    }
  };
}
module.exports = { serverOrigin, createRelay };
