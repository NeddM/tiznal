export const files = {
  "/schedule.js": "public/schedule.js",
  "/qr.js": "node_modules/qrcode-generator/dist/qrcode.mjs",
  "/scan.js": "node_modules/jsqr/dist/jsQR.js",
  "/pairing.js": "public/pairing.js",
  "/device.js": "public/device.js",
  "/vault.js": "public/vault.js",
  "/links.js": "public/links.js",
  "/library.js": "public/library.js",
  "/archive.js": "public/archive.js",
  "/storage.js": "public/storage.js",
  "/tiznal.svg": "public/tiznal.svg",
  "/": "public/index.html",
  "/style.css": "public/style.css",
  "/complete.js": "public/complete.js",
  "/commands.js": "public/commands.js",
  "/graph.js": "public/graph.js",
  "/idle.js": "public/idle.js",
  "/app.js": "public/app.js",
  "/fflate.js": "node_modules/fflate/esm/browser.js",
  "/controller.js": "public/controller.js",
  "/import.js": "public/import.js",
  "/icons.js": "public/icons.js",
  "/sync.js": "public/sync.js",
  "/model.js": "public/model.js",
  "/sw.js": "public/sw.js",
  "/marked.js": "node_modules/marked/lib/marked.esm.js",
  "/purify.js": "node_modules/dompurify/dist/purify.es.mjs",
};

export function mime(path) {
  return path === "/"
    ? "text/html; charset=utf-8"
    : path.endsWith(".svg")
      ? "image/svg+xml"
      : path.endsWith(".css")
        ? "text/css"
        : "text/javascript";
}
