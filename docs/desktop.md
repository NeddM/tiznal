# Desktop preview · 0.8.0-alpha.1

This local-only development build uses a dedicated desktop profile. It does not open a port, read a browser profile or join a sync chain. Use sample data and keep independent backups. There is no automatic updater or supported upgrade path yet.

## Decision for #25

Keep the existing editor, TypeScript model, IndexedDB store, vault, wiki graph and export code. Both targets use the same explicit asset list. The desktop build copies only these files and the shell into a staging directory. It serves the bundled UI from a stable, local custom origin. The web service worker is unnecessary on desktop.

| Approach | Permissions | Storage | Updates and maintenance |
| --- | --- | --- | --- |
| [Browser installation](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing) | Browser site permissions | Bound to the site origin and browser profile | Browser maintains the engine. Deployment and cache lifecycle remain tied to the website. |
| [Tauri](https://v2.tauri.app/security/permissions/) | Explicit permissions for exposed native commands | Platform webview profile or a separate store | Smaller runtime footprint. Requires Rust tooling and testing platform-specific webviews and export behavior. |
| [Electron](https://www.electronjs.org/docs/latest/tutorial/security) | Sandboxed renderer, no Node bridge, deny native permission requests | Dedicated Chromium profile and IndexedDB | Larger package. The project must update Chromium and Node via Electron and ship new builds. |

Use Electron for this experiment to exercise the existing browser editor and file exports on a fixed engine. Reassess package size, memory, permission handling and platform behavior before stable distribution. The shell blocks arbitrary navigation, child windows and remote renderer requests. Camera, external links and remote sync are unavailable. A future relay transport must keep executable content local.

## Run from source

Use Node 22.12 or newer in the Node 22 series and npm. From the repository root run the following commands. The Electron installation step downloads its platform runtime.

```sh
npm ci --ignore-scripts
cd desktop
npm ci --ignore-scripts
node node_modules/electron/install.js
npm test
npm start
```

Run `npm run package` from desktop on each target host. The generated app is under `desktop/out`. Use a local build directory outside synced folders on macOS, for example `TIZNAL_BUILD_DIR="$(mktemp -d)" npm run package`. Set `TIZNAL_BINARY` to the absolute path of the packaged executable and run `node smoke.js` to test that binary. Tests create and remove an isolated temporary profile.

- macOS builds use a local ad hoc signature. Public distribution still needs Developer ID signing and notarization. Do not bypass system protections.
- Windows preview packages are unsigned. Public distribution needs a reviewed signing and installer workflow.
- Linux builds are unpacked. Distribution packaging, signing and sandbox compatibility require validation on target distributions.

## Validation

The Apple Silicon smoke test starts a clean profile, edits Markdown offline, quits, reopens the same profile and verifies both the Markdown download and the contents of a ZIP export. It also checks the renderer has no Node require function. An automated relaunch of the same build does not verify upgrades. Tests across desktop platforms, relay connectivity and profile migration remain tracked in the [desktop milestone](https://github.com/NeddM/tiznal/milestone/6).
