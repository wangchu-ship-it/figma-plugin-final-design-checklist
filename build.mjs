import * as esbuild from "esbuild";
import { copyFileSync, mkdirSync, watch as watchFile } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const watch = process.argv.includes("--watch");
const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, "dist");
const uiSource = join(root, "src", "ui.html");
const uiOut = join(dist, "ui.html");

function copyUi() {
  mkdirSync(dist, { recursive: true });
  copyFileSync(uiSource, uiOut);
}

copyUi();

/** @type {import('esbuild').BuildOptions} */
const buildOptions = {
  entryPoints: [join(root, "src", "code.ts")],
  bundle: true,
  outfile: join(dist, "code.js"),
  target: "es2017",
  logLevel: "info",
};

if (watch) {
  watchFile(uiSource, () => {
    copyUi();
    console.log("copied src/ui.html");
  });

  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
} else {
  await esbuild.build(buildOptions);
}
