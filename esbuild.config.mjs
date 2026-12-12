import esbuild from "esbuild";
import process from "process";
import { builtinModules } from "node:module";
import { createHash } from "node:crypto";
import { cp, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prod = process.argv[2] === "production";

const wasmSource = join(__dirname, "node_modules", "@rhwp", "core", "rhwp_bg.wasm");
const wasmTarget = join(__dirname, "rhwp_bg.wasm");

// main.js and rhwp_bg.wasm are a version-locked pair produced by wasm-bindgen.
// Bundling the expected hash lets the runtime detect an installation that kept an
// older wasm across a BRAT upgrade instead of failing with an opaque init error.
const wasmBytes = await readFile(wasmSource);
const wasmSha256 = createHash("sha256").update(wasmBytes).digest("hex");

async function copyAssets() {
  await cp(wasmSource, wasmTarget, { force: true });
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
  define: {
    __RHWP_WASM_SHA256__: JSON.stringify(wasmSha256),
    __RHWP_WASM_BYTES__: String(wasmBytes.byteLength),
  },
});

if (prod) {
  await context.rebuild();
  await copyAssets();
  process.exit(0);
} else {
  await context.watch();
}
