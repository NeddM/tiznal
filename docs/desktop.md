# Desktop preview · 0.8.0-alpha.2

The desktop preview uses a dedicated profile. It never opens a listening port or reads a browser profile. Use sample data and keep independent backups. There is no automatic updater or supported upgrade path yet.

## Connect to a private relay

1. Use a [private HTTPS deployment](podman-domain.md) accessible from both devices. A direct TLS server also works. Use a certificate trusted by both systems. Install the verified public CA certificate on each device if using an internal CA. A server bound only to localhost is unavailable to other machines.
2. On desktop choose **Sync**, enter the exact origin such as `https://notes.example.org` or `https://notes.example.org:8443` and the generated 64-character gateway password for the built-in user `tiznal`. Never include credentials or a path in the URL. Select **Connect**. Use only a server you control or trust.
3. If you already have a chain, open **Sync → Invite device** on its owner. Paste the invitation into the desktop app or select **Read QR image**, then **Join and merge notes**. Compare every fingerprint group before approving. Joining shares the local collection with the chain. For a new chain, create it on one device only and invite the others. Closed registration prevents creation but still allows invitations.
4. Edit a sample note on each device. Check the last confirmed sync and verify that both edits arrive. Local saves continue during an outage. A retry merges concurrent revisions as separate versions.

The gateway password stays in the app process for the session. After quitting, open **Sync** and sign in again. Automatic locking of the local vault does not sign out of the gateway. The server address and chain credentials stay in the profile. Enable local encryption separately to protect stored chain credentials.

Before pairing, **Change server** forgets the current gateway session. Once paired, the origin is fixed. Back up, finish syncing and disconnect before switching. Disconnecting an owner loses chain management access. Local notes remain and will be shared if you join another chain. Revocation prevents further access but cannot erase old copies. A ZIP backup contains plaintext and does not restore credentials.

## Decision for #25

Keep the existing editor, TypeScript model, IndexedDB store, vault, wiki graph and export code. Both targets use the same explicit asset list. The desktop build copies only these files and the shell into a staging directory. It serves the bundled UI from a stable, local custom origin. The web service worker is unnecessary on desktop.

| Approach | Permissions | Storage | Updates and maintenance |
| --- | --- | --- | --- |
| [Browser installation](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing) | Browser site permissions | Bound to the site origin and browser profile | Browser maintains the engine. Deployment and cache lifecycle remain tied to the website. |
| [Tauri](https://v2.tauri.app/security/permissions/) | Explicit permissions for exposed native commands | Platform webview profile or a separate store | Smaller runtime footprint. Requires Rust tooling and testing platform-specific webviews and export behavior. |
| [Electron](https://www.electronjs.org/docs/latest/tutorial/security) | Sandboxed renderer, no Node bridge, deny native permission requests | Dedicated Chromium profile and IndexedDB | Larger package. The project must update Chromium and Node via Electron and ship new builds. |

Use Electron for this experiment to exercise the existing browser editor and file exports on a fixed engine. Reassess package size, memory, permission handling and platform behavior before stable distribution. The shell blocks arbitrary navigation, child windows and remote renderer requests. The renderer requests managed sync through the local app origin. An isolated in-memory session in the main process sends JSON to the selected HTTPS origin at /devices. It rejects redirects and never loads remote application code. Camera capture and external navigation remain disabled.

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

The Apple Silicon smoke test starts a clean profile, edits Markdown offline, quits, reopens the same profile and verifies both the Markdown download and the contents of a ZIP export. It also checks the renderer has no Node require function. An automated relaunch of the same build does not verify upgrades. Windows and Linux runtime tests and profile migration remain tracked in the [desktop milestone](https://github.com/NeddM/tiznal/milestone/6).

Run `npm run test:sync` in desktop with OpenSSL and a Chromium browser installed. Set `BROWSER_PATH` to its executable. The integration test starts temporary HTTPS servers on loopback ports 18543 and 18544. It checks rejection of an untrusted certificate and bad password, pins a disposable certificate only in the test harness, and exercises pairing, bidirectional editing, server restart, relaunch, concurrent edits, revocation and switching servers. The app package excludes the harness. These same-host tests do not establish physical-device compatibility.
