import { cp } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const root = join(__dirname, "..");

async function run() {
  const wasmSrc = join(root, "node_modules", "@rhwp", "core", "rhwp_bg.wasm");
  await cp(wasmSrc, join(root, "rhwp_bg.wasm"), { force: true });
}

await run();
