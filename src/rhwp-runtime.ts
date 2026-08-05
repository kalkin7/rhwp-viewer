import init, { HwpDocument } from "@rhwp/core";
import { requestUrl } from "obsidian";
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
    })().catch((error) => {
      initPromise = null;
      throw error;
    });
  }

  await initPromise;
}

const GITHUB_REPO = "kalkin7/rhwp-viewer";
const WASM_FILE_NAME = "rhwp_bg.wasm";

export function getWasmPluginPath(plugin: RhwpViewerPlugin): string {
  return `${plugin.app.vault.configDir}/plugins/${plugin.manifest.id}/${WASM_FILE_NAME}`;
}

export async function wasmExists(plugin: RhwpViewerPlugin): Promise<boolean> {
  try {
    return await plugin.app.vault.adapter.exists(getWasmPluginPath(plugin));
  } catch {
    return false;
  }
}

export async function downloadWasmFromGitHub(plugin: RhwpViewerPlugin): Promise<string> {
  const releaseUrl = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
  const releaseResp = await requestUrl({ url: releaseUrl });
  if (releaseResp.status !== 200) {
    throw new Error(`GitHub 릴리스 조회 실패 (HTTP ${releaseResp.status})`);
  }

  const release = releaseResp.json as {
    tag_name?: string;
    assets?: { name?: string; browser_download_url?: string }[];
  };
  const asset = (release.assets ?? []).find(
    (item) => item.name === WASM_FILE_NAME
  );
  if (!asset?.browser_download_url) {
    throw new Error(`릴리스에서 ${WASM_FILE_NAME} asset을 찾지 못했습니다.`);
  }

  const fileResp = await requestUrl({
    url: asset.browser_download_url,
  });
  if (fileResp.status !== 200 || !fileResp.arrayBuffer) {
    throw new Error(`WASM 다운로드 실패 (HTTP ${fileResp.status})`);
  }

  await plugin.app.vault.adapter.writeBinary(
    getWasmPluginPath(plugin),
    fileResp.arrayBuffer
  );

  initPromise = null;

  return release.tag_name ?? "unknown";
}

export { HwpDocument };
