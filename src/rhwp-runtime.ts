import init, { HwpDocument } from "@rhwp/core";
import RhwpViewerPlugin from "./main";

let initPromise: Promise<void> | null = null;

function installMeasureTextWidth(): void {
  if ((globalThis as any).measureTextWidth) return;

  let ctx: CanvasRenderingContext2D | null = null;
  let lastFont = "";
  (globalThis as any).measureTextWidth = (font: string, text: string): number => {
    if (!ctx) ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return text.length * 8;
    if (font !== lastFont) {
      ctx.font = font;
      lastFont = font;
    }
    return ctx.measureText(text).width;
  };
}

function getWasmUrl(plugin: RhwpViewerPlugin): string {
  const vaultConfigDir = plugin.app.vault.configDir;
  const pluginFile = `${vaultConfigDir}/plugins/${plugin.manifest.id}/rhwp_bg.wasm`;
  return plugin.app.vault.adapter.getResourcePath(pluginFile);
}

export async function ensureRhwpInitialized(plugin: RhwpViewerPlugin): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      installMeasureTextWidth();
      const wasmUrl = getWasmUrl(plugin);
      await init({ module_or_path: wasmUrl });
    })();
  }

  await initPromise;
}

export { HwpDocument };
