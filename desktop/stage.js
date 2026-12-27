import fs from "node:fs";
import { files } from "../assets.js";
const { name, productName, version, main, type } = JSON.parse(
  fs.readFileSync("package.json"),
);
fs.rmSync("stage", { recursive: true, force: true });
fs.mkdirSync("stage/web", { recursive: true });
fs.writeFileSync(
  "stage/package.json",
  JSON.stringify({ name, productName, version, main, type }),
);
fs.copyFileSync("relay.cjs", "stage/relay.cjs");
fs.copyFileSync(main, "stage/" + main);
fs.copyFileSync("../assets.js", "stage/assets.js");
fs.copyFileSync("../LICENSE", "stage/LICENSE");
for (const [url, file] of Object.entries(files)) {
  if (url === "/sw.js") continue;
  fs.copyFileSync(
    "../" + file,
    "stage/web/" + (url === "/" ? "index.html" : url.slice(1)),
  );
}
fs.mkdirSync("stage/licenses");
for (const pkg of ["dompurify", "fflate", "jsqr", "marked"]) {
  const dir = "../node_modules/" + pkg;
  for (const license of fs
    .readdirSync(dir)
    .filter((name) => name.startsWith("LICENSE")))
    fs.copyFileSync(
      dir + "/" + license,
      "stage/licenses/" + pkg + "-" + license,
    );
}
