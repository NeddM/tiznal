const { app, BrowserWindow, dialog, protocol, session } = require("electron");
const { readFile } = require("node:fs/promises");
const { join } = require("node:path");
const { files, mime } = require("./assets.js");

if (!app.isPackaged && !app.commandLine.hasSwitch("user-data-dir")) {
  app.setPath("userData", join(app.getPath("appData"), "Tiznal Development"));
}
protocol.registerSchemesAsPrivileged([
  {
    scheme: "tiznal",
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
]);
const home = "tiznal://workspace/";
let win;
function show() {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
    return;
  }
  win = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 720,
    minHeight: 520,
    show: false,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      webSecurity: true,
      devTools: !app.isPackaged,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.on("will-prevent-unload", (e) => {
    if (
      dialog.showMessageBoxSync(win, {
        type: "warning",
        message: "Some edits have not been saved.",
        buttons: ["Keep editing", "Discard and quit"],
        defaultId: 0,
        cancelId: 0,
      }) === 1
    )
      e.preventDefault();
  });
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => {
    win = null;
  });
  win.loadURL(home);
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (app.isReady()) show();
  });
  app.whenReady().then(() => {
    const profile = session.defaultSession;
    profile.setPermissionRequestHandler((_contents, _permission, callback) =>
      callback(false),
    );
    profile.setPermissionCheckHandler(() => false);
    profile.webRequest.onBeforeRequest((details, callback) =>
      callback({
        cancel:
          !details.url.startsWith(home) &&
          !details.url.startsWith("blob:" + home),
      }),
    );
    const relay=require("./relay.cjs").createRelay(session.fromPartition("tiznal-relay"));
    protocol.handle("tiznal", async (request) => {
      const url = new URL(request.url);
      const path = url.pathname;
      if(request.method==="POST" && url.host==="workspace" && ["/gateway","/devices"].includes(path))return relay(request,path);
      if (
        request.method !== "GET" ||
        url.host !== "workspace" ||
        !Object.hasOwn(files, path) ||
        path === "/sw.js"
      )
        return new Response(null, { status: 404 });
      const data = await readFile(
        join(
          app.getAppPath(),
          "web",
          path === "/" ? "index.html" : path.slice(1),
        ),
      );
      return new Response(data, {
        headers: {
          "Content-Type": mime(path),
          "Content-Security-Policy":
            "default-src 'self'; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'",
        },
      });
    });
    show();
    app.on("activate", show);
    app.on("window-all-closed", () => app.quit());
  });
}
