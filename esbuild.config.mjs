import esbuild from "esbuild";
import process from "process";
import { builtinModules } from "node:module";
import { cp } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prod = process.argv[2] === "production";

async function copyAssets() {
  const wasmSrc = join(__dirname, "node_modules", "@rhwp", "core", "rhwp_bg.wasm");
  await cp(wasmSrc, join(__dirname, "rhwp_bg.wasm"), { force: true });
}

const context = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: [
    "obsidian",
    "electron",
    ...builtinModules,
  ],
  format: "cjs",
  target: "es2018",
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  outfile: "main.js",
  minify: prod,
});

if (prod) {
  await context.rebuild();
  await copyAssets();
  process.exit(0);
} else {
  await context.watch();
}
