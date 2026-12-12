import init, { HwpDocument } from "@rhwp/core";
import { requestUrl } from "obsidian";
import type { DataAdapter } from "obsidian";
import RhwpViewerPlugin from "./main";

// Injected by esbuild (`define: __RHWP_WASM_SHA256__` / `__RHWP_WASM_BYTES__`)
// from the wasm-bindgen runtime shipped with the bundled @rhwp/core version.
// The generated main.js and rhwp_bg.wasm are a version-locked pair: wasm-bindgen
// import names change between releases, so a mismatched pair cannot be
// instantiated at all.
declare const __RHWP_WASM_SHA256__: string;
declare const __RHWP_WASM_BYTES__: number;

export const EXPECTED_WASM_SHA256: string =
  typeof __RHWP_WASM_SHA256__ === "string" ? __RHWP_WASM_SHA256__ : "";
export const EXPECTED_WASM_BYTES: number =
  typeof __RHWP_WASM_BYTES__ === "number" ? __RHWP_WASM_BYTES__ : 0;

const GITHUB_REPO = "kalkin7/rhwp-viewer";
const WASM_FILE_NAME = "rhwp_bg.wasm";

let initPromise: Promise<void> | null = null;
let initInFlight = false;
let initStale = false;
let downloadPromise: Promise<string> | null = null;

// Serializes every runtime-file mutation and read: recovery, installation, and the
// state check all look at the same three paths, so they must not interleave.
let fileLock: Promise<unknown> = Promise.resolve();

function withFileLock<T>(task: () => Promise<T>): Promise<T> {
  const run = fileLock.then(task, task);
  fileLock = run.catch(() => undefined);
  return run;
}

export type WasmState = "ok" | "missing" | "mismatch" | "unverified";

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

export function getWasmPluginPath(plugin: RhwpViewerPlugin): string {
  return `${plugin.app.vault.configDir}/plugins/${plugin.manifest.id}/${WASM_FILE_NAME}`;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * SHA-256 over the runtime bytes.
 *
 * `crypto.subtle` covers the Obsidian renderer; the Node fallback covers a renderer
 * where the SubtleCrypto API is unavailable. If neither exists we refuse to treat
 * the runtime as verified rather than silently skipping the check.
 */
async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    return toHex(new Uint8Array(await subtle.digest("SHA-256", data)));
  }

  const nodeRequire = (globalThis as any).require;
  if (typeof nodeRequire === "function") {
    const nodeCrypto = nodeRequire("crypto") as {
      createHash?: (algorithm: string) => {
        update(chunk: Uint8Array): { digest(encoding: string): string };
      };
    };
    const hash = nodeCrypto.createHash?.("sha256");
    if (hash) return hash.update(new Uint8Array(data)).digest("hex");
  }

  throw new Error("이 환경에서는 WASM 무결성(SHA-256)을 확인할 수 없습니다.");
}

/** `null` means the adapter could not answer; never treat that as "absent". */
async function existsSafe(adapter: DataAdapter, path: string): Promise<boolean | null> {
  try {
    return await adapter.exists(path);
  } catch {
    return null;
  }
}

async function readBytesSafe(adapter: DataAdapter, path: string): Promise<ArrayBuffer | null> {
  try {
    return await adapter.readBinary(path);
  } catch {
    return null;
  }
}

/** True only when the bytes are provably this build's runtime. */
async function isVerifiedRuntime(bytes: ArrayBuffer): Promise<boolean> {
  // Fail closed before any comparison: without a digest nothing may be deleted or
  // replaced, not even when a size check happens to fail.
  if (!EXPECTED_WASM_SHA256) {
    throw new Error("빌드에 WASM 무결성 정보가 없어 런타임을 검증할 수 없습니다.");
  }
  if (EXPECTED_WASM_BYTES > 0 && bytes.byteLength !== EXPECTED_WASM_BYTES) return false;
  return (await sha256Hex(bytes)) === EXPECTED_WASM_SHA256;
}

async function classifyWasm(bytes: ArrayBuffer): Promise<WasmState> {
  if (EXPECTED_WASM_BYTES > 0 && bytes.byteLength !== EXPECTED_WASM_BYTES) {
    return "mismatch";
  }
  if (!EXPECTED_WASM_SHA256) return "unverified";
  return (await sha256Hex(bytes)) === EXPECTED_WASM_SHA256 ? "ok" : "mismatch";
}

/**
 * Undo the debris of an interrupted install.
 *
 * `installWasmFile` renames the live runtime to `<name>.previous` before swapping
 * the new file in, so a crash between those renames leaves no runtime at all. A
 * backup is only discarded once the live file is proven to be this build's runtime;
 * when neither copy verifies, both are removed because neither can run.
 */
async function recoverInterruptedInstall(adapter: DataAdapter, target: string): Promise<void> {
  const temp = `${target}.download`;
  const backup = `${target}.previous`;

  if ((await existsSafe(adapter, temp)) === true) {
    await adapter.remove(temp).catch(() => {});
  }

  if ((await existsSafe(adapter, backup)) !== true) return;

  const hasTarget = await existsSafe(adapter, target);
  if (hasTarget === null) return; // unknown state: touch nothing

  if (hasTarget === false) {
    // Interrupted between the two renames: the backup is the only complete copy.
    await adapter.rename(backup, target).catch(() => {});
    return;
  }

  const targetBytes = await readBytesSafe(adapter, target);
  // An unreadable file is not the same as a mismatching one: never delete on a
  // result we could not establish.
  if (targetBytes === null) return;
  if (await isVerifiedRuntime(targetBytes)) {
    await adapter.remove(backup).catch(() => {});
    return;
  }

  const backupBytes = await readBytesSafe(adapter, backup);
  if (backupBytes === null) return;
  if (await isVerifiedRuntime(backupBytes)) {
    await adapter.remove(target).catch(() => {});
    await adapter.rename(backup, target).catch(() => {});
    return;
  }

  // Both copies were read and neither belongs to this build, so neither can
  // initialize.
  await adapter.remove(target).catch(() => {});
  await adapter.remove(backup).catch(() => {});
}

async function readInstalledWasmUnlocked(
  plugin: RhwpViewerPlugin
): Promise<{ bytes: ArrayBuffer; state: WasmState } | { bytes: null; state: "missing" }> {
  const adapter = plugin.app.vault.adapter;
  const path = getWasmPluginPath(plugin);

  await recoverInterruptedInstall(adapter, path);

  if ((await existsSafe(adapter, path)) !== true) return { bytes: null, state: "missing" };

  const bytes = await readBytesSafe(adapter, path);
  if (!bytes) return { bytes: null, state: "missing" };
  return { bytes, state: await classifyWasm(bytes) };
}

/**
 * What is installed right now, compared against the runtime this build expects.
 *
 * `mismatch` is the upgrade case: BRAT replaces main.js but never installs
 * rhwp_bg.wasm, so an existing installation keeps the previous version's runtime.
 */
export async function wasmState(plugin: RhwpViewerPlugin): Promise<WasmState> {
  try {
    return (await withFileLock(() => readInstalledWasmUnlocked(plugin))).state;
  } catch {
    return "unverified";
  }
}

export async function wasmExists(plugin: RhwpViewerPlugin): Promise<boolean> {
  return (await wasmState(plugin)) !== "missing";
}

/**
 * Drop the cached initialization. An in-flight init is allowed to finish; the
 * cache is cleared once it settles so callers never share a half-reset promise.
 */
export function resetRhwpInitialization(): void {
  if (initInFlight) {
    initStale = true;
    return;
  }
  initPromise = null;
}

export async function ensureRhwpInitialized(plugin: RhwpViewerPlugin): Promise<void> {
  if (!initPromise) {
    initInFlight = true;
    initPromise = (async () => {
      const installed = await withFileLock(() => readInstalledWasmUnlocked(plugin));
      if (installed.bytes === null) {
        throw new Error(
          `WASM 엔진 파일(${WASM_FILE_NAME})이 없습니다. 설정 → rhwp Viewer에서 다운로드하세요.`
        );
      }
      if (installed.state === "mismatch") {
        throw new Error(
          `설치된 WASM 엔진이 플러그인 버전(${plugin.manifest.version})과 맞지 않습니다. ` +
            "설정 → rhwp Viewer에서 다시 다운로드하세요."
        );
      }
      if (installed.state === "unverified") {
        throw new Error(
          "이 환경에서는 WASM 런타임의 무결성을 확인할 수 없어 문서를 열지 않았습니다. " +
            "설정 → rhwp Viewer에서 다시 다운로드해보세요."
        );
      }

      installMeasureTextWidth();
      // Initialize from the bytes that were just verified: re-reading through the
      // resource URL would reopen the window the check just closed.
      await init({ module_or_path: installed.bytes });
    })()
      .catch((error) => {
        initPromise = null;
        throw error;
      })
      .finally(() => {
        initInFlight = false;
        if (initStale) {
          initStale = false;
          initPromise = null;
        }
      });
  }

  await initPromise;
}

interface WasmAsset {
  tagName: string;
  url: string;
  size?: number;
}

/** Resolve the wasm asset of the release that matches this plugin version. */
async function fetchWasmAsset(version: string): Promise<WasmAsset> {
  // Pin to the installed plugin version, not /releases/latest: the runtime and the
  // bundled main.js are a matched pair, and "latest" hands an older installation a
  // newer, unusable runtime.
  const releaseResp = await requestUrl({
    url: `https://api.github.com/repos/${GITHUB_REPO}/releases/tags/${version}`,
  });
  if (releaseResp.status !== 200) {
    throw new Error(`릴리스 ${version} 조회 실패 (HTTP ${releaseResp.status})`);
  }

  const release = releaseResp.json as {
    tag_name?: string;
    assets?: { name?: string; size?: number; browser_download_url?: string }[];
  };
  const asset = (release.assets ?? []).find((item) => item.name === WASM_FILE_NAME);
  if (!asset?.browser_download_url) {
    throw new Error(`릴리스 ${version}에서 ${WASM_FILE_NAME} asset을 찾지 못했습니다.`);
  }

  return {
    tagName: release.tag_name ?? version,
    url: asset.browser_download_url,
    size: asset.size,
  };
}

async function downloadAsset(url: string): Promise<ArrayBuffer> {
  const response = await requestUrl({ url });
  if (response.status !== 200 || !response.arrayBuffer) {
    throw new Error(`WASM 다운로드 실패 (HTTP ${response.status})`);
  }
  return response.arrayBuffer;
}

/** Reject empty, truncated, or tampered downloads before touching the installed file. */
async function validateWasmBytes(bytes: ArrayBuffer, expectedSize?: number): Promise<void> {
  if (bytes.byteLength === 0) {
    throw new Error("WASM 다운로드 결과가 비어 있습니다. 기존 파일을 유지합니다.");
  }
  if (EXPECTED_WASM_BYTES > 0 && bytes.byteLength !== EXPECTED_WASM_BYTES) {
    throw new Error(
      `WASM 크기가 빌드와 다릅니다 (기대 ${EXPECTED_WASM_BYTES}, 실제 ${bytes.byteLength}). 기존 파일을 유지합니다.`
    );
  }
  if (typeof expectedSize === "number" && expectedSize > 0 && bytes.byteLength !== expectedSize) {
    throw new Error(
      `WASM 크기가 릴리스 메타데이터와 다릅니다 (기대 ${expectedSize}, 실제 ${bytes.byteLength}). 기존 파일을 유지합니다.`
    );
  }
  if (!EXPECTED_WASM_SHA256) {
    throw new Error("빌드에 WASM 무결성 정보가 없어 다운로드를 중단했습니다. 기존 파일을 유지합니다.");
  }

  const actual = await sha256Hex(bytes);
  if (actual !== EXPECTED_WASM_SHA256) {
    throw new Error("WASM 무결성 검증에 실패했습니다(해시 불일치). 기존 파일을 유지합니다.");
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Replace the runtime through a temp file plus a backup, so a failure at any step
 * leaves a usable runtime and no stale debris behind.
 */
async function installWasmFileUnlocked(
  adapter: DataAdapter,
  target: string,
  bytes: ArrayBuffer
): Promise<void> {
  const temp = `${target}.download`;
  const backup = `${target}.previous`;

  await recoverInterruptedInstall(adapter, target);

  // An unresolved backup means recovery could not decide; installing now would
  // overwrite the only copy that might still be usable.
  const leftoverBackup = await existsSafe(adapter, backup);
  if (leftoverBackup !== false) {
    throw new Error(
      `이전 런타임 백업(${backup})이 남아 있어 교체를 중단했습니다. ` +
        "플러그인 폴더의 .previous / .download 파일을 확인한 뒤 다시 시도하세요."
    );
  }

  const hasTarget = await existsSafe(adapter, target);
  if (hasTarget === null) {
    throw new Error("설치된 WASM 파일 상태를 확인할 수 없어 교체를 중단했습니다. 기존 파일을 유지합니다.");
  }

  let backupCreated = false;
  try {
    await adapter.writeBinary(temp, bytes);

    if (hasTarget) {
      await adapter.rename(target, backup);
      backupCreated = true;
    }

    try {
      await adapter.rename(temp, target);
    } catch (error) {
      if (backupCreated) {
        try {
          await adapter.rename(backup, target);
        } catch (rollbackError) {
          throw new Error(
            `${describeError(error)}; 이전 런타임 복구에도 실패했습니다(${describeError(rollbackError)}). ` +
              `"${backup}" 파일을 직접 복구하세요.`
          );
        }
      }
      throw error;
    }

    if (backupCreated) await adapter.remove(backup).catch(() => {});
  } finally {
    await adapter.remove(temp).catch(() => {});
  }
}

async function runDownload(plugin: RhwpViewerPlugin): Promise<string> {
  // Network work stays outside the file lock.
  const asset = await fetchWasmAsset(plugin.manifest.version);
  const bytes = await downloadAsset(asset.url);
  await validateWasmBytes(bytes, asset.size);

  await withFileLock(() =>
    installWasmFileUnlocked(plugin.app.vault.adapter, getWasmPluginPath(plugin), bytes)
  );
  resetRhwpInitialization();

  return asset.tagName;
}

/** Serialized: a second caller joins the in-flight install instead of racing it. */
export function downloadWasmFromGitHub(plugin: RhwpViewerPlugin): Promise<string> {
  if (!downloadPromise) {
    downloadPromise = runDownload(plugin).finally(() => {
      downloadPromise = null;
    });
  }
  return downloadPromise;
}

export { HwpDocument };
