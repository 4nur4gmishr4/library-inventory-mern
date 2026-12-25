import { defineConfig, type Plugin } from "vite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { workerSource } from "./src/worker-template";

const publicShell = [
  "manifest.webmanifest",
  "icons/stacks.svg",
  "icons/stacks-192.png",
  "icons/stacks-512.png",
  "icons/stacks-180.png",
];

function offlineShell(): Plugin {
  let publicDir = "";
  return {
    name: "stacks-offline-shell",
    apply: "build",
    enforce: "post",
    configResolved(config) {
      publicDir = config.publicDir;
    },
    generateBundle(_options, bundle) {
      const entries = Object.keys(bundle).sort();
      if (!entries.includes("index.html"))
        throw Error("Offline shell has no index.html.");
      const files = [...entries, ...publicShell].sort();
      const hash = createHash("sha256");
      for (const file of files) {
        hash.update(file).update("\0");
        const output = bundle[file];
        if (output)
          hash.update(output.type === "chunk" ? output.code : output.source);
        else hash.update(readFileSync(resolve(publicDir, file)));
        hash.update("\0");
      }
      hash.update(workerSource("", files));
      const version = hash.digest("hex").slice(0, 24);
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: workerSource(version, files),
      });
    },
  };
}
export default defineConfig({ base: "./", plugins: [offlineShell()] });
