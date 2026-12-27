import { execFileSync } from "node:child_process";
import { packager } from "@electron/packager";
import fs from "node:fs";
const { devDependencies } = JSON.parse(fs.readFileSync("package.json"));
const [output] = await packager({
  icon: process.platform === "darwin" ? "Tiznal.icns" : undefined,
  dir: "stage",
  out: process.env.TIZNAL_BUILD_DIR || "out",
  name: "Tiznal",
  appBundleId: "org.tiznal.desktop",
  electronVersion: devDependencies.electron,
  overwrite: true,
  prune: false,
  asar: true,
});

if (process.platform === "darwin") {
  const bundle = output + "/Tiznal.app";
  execFileSync("codesign", ["--force", "--deep", "--sign", "-", bundle]);
  execFileSync("codesign", ["--verify", "--strict", "--deep", bundle]);
}
