import * as esbuild from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const watch = process.argv.includes("--watch");
const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, "dist");

mkdirSync(dist, { recursive: true });
copyFileSync(join(root, "src", "ui.html"), join(dist, "ui.html"));

/** @type {import('esbuild').BuildOptions} */
const buildOptions = {
  entryPoints: [join(root, "src", "code.ts")],
  bundle: true,
  outfile: join(dist, "code.js"),
  target: "es2017",
  logLevel: "info",
};

if (watch) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
} else {
  await esbuild.build(buildOptions);
}
