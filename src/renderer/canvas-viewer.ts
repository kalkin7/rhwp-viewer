import { Notice } from "obsidian";
import RhwpViewerPlugin from "../main";
import { ensureRhwpInitialized, HwpDocument, wasmState } from "../rhwp-runtime";

interface PageInfo {
  width: number;
  height: number;
  rendered: boolean;
  element: HTMLDivElement | null;
}

export class CanvasViewer {
  private plugin: RhwpViewerPlugin;
  private rootEl: HTMLElement;
  private scrollContainer!: HTMLDivElement;
  private scrollContent!: HTMLDivElement;
  private fileNameEl!: HTMLDivElement;
  private pageEl!: HTMLDivElement;
  private zoomEl!: HTMLDivElement;
  private statusEl!: HTMLDivElement;

  private hwpDoc: InstanceType<typeof HwpDocument> | null = null;
  private pageInfos: PageInfo[] = [];
  private currentZoom = 1;
  private currentPage = 0;
  private rafId = 0;
  private reRenderTimers = new Map<number, ReturnType<typeof setTimeout>[]>();

  constructor(rootEl: HTMLElement, plugin: RhwpViewerPlugin) {
    this.rootEl = rootEl;
    this.plugin = plugin;
    this.currentZoom = plugin.settings.defaultZoom;
    this.buildUi();
    this.bindEvents();
  }

  async load(fileName: string, fileBytes: Uint8Array): Promise<void> {
    this.setStatus("WASM 초기화 중...");

    try {
      await ensureRhwpInitialized(this.plugin);
    } catch (error) {
      await this.handleWasmInitError(error);
      return;
    }

    this.setStatus(`${fileName} 로딩 중...`);

    try {
      this.freeDoc();

      const doc = new HwpDocument(fileBytes);
      doc.setClipEnabled(false);
      this.hwpDoc = doc;

      const docInfo = JSON.parse(doc.getDocumentInfo());
      const pageCount: number = docInfo.page_count ?? docInfo.pageCount ?? 0;
      if (pageCount <= 0) {
        throw new Error("페이지 정보를 찾지 못했습니다.");
      }

      this.pageInfos = [];
      for (let i = 0; i < pageCount; i++) {
        const pi = JSON.parse(doc.getPageInfo(i));
        this.pageInfos.push({
          width: pi.width,
          height: pi.height,
          rendered: false,
          element: null,
        });
      }

      this.fileNameEl.textContent = fileName;
      this.currentPage = 0;
      this.buildPageLayout();
      this.updateVisiblePages();
      this.updateStatusBar();
      this.setStatus(fileName);
    } catch (error) {
      this.handleError(`문서 로딩 실패: ${this.toErr(error)}`);
    }
  }

  destroy(): void {
    this.releaseAllPages();
    this.freeDoc();
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  private buildUi(): void {
    this.rootEl.empty();
    this.rootEl.addClass("rhwp-view");

    const toolbar = this.rootEl.createDiv({ cls: "rhwp-toolbar" });
    this.fileNameEl = toolbar.createDiv({ cls: "rhwp-filename", text: "파일을 불러오는 중..." });
    this.pageEl = toolbar.createDiv({ cls: "rhwp-page", text: "- / - 쪽" });
    toolbar.createDiv({ cls: "rhwp-spacer" });

    const zoomOut = toolbar.createEl("button", { cls: "rhwp-button", text: "-" });
    zoomOut.addEventListener("click", () => this.applyZoom(this.currentZoom - 0.1));

    this.zoomEl = toolbar.createDiv({ cls: "rhwp-zoom", text: "100%" });

    const zoomIn = toolbar.createEl("button", { cls: "rhwp-button", text: "+" });
    zoomIn.addEventListener("click", () => this.applyZoom(this.currentZoom + 0.1));

    this.scrollContainer = this.rootEl.createDiv({ cls: "rhwp-scroll-container" });
    this.scrollContent = this.scrollContainer.createDiv({ cls: "rhwp-scroll-content" });
    this.statusEl = this.rootEl.createDiv({ cls: "rhwp-status", text: "문서를 기다리는 중..." });
  }

  private bindEvents(): void {
    this.scrollContainer.addEventListener("scroll", () => {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = requestAnimationFrame(() => this.updateVisiblePages());
    });

    this.scrollContainer.addEventListener(
      "wheel",
      (e) => {
        if (!e.ctrlKey) return;
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.1 : 0.1;
        this.applyZoom(this.currentZoom + delta, e.clientY);
      },
      { passive: false }
    );
  }

  private applyZoom(newZoom: number, anchorY?: number): void {
    const clamped = Math.max(0.25, Math.min(3, newZoom));
    if (clamped === this.currentZoom) return;

    const oldZoom = this.currentZoom;
    const containerRect = this.scrollContainer.getBoundingClientRect();
    const anchor = anchorY ?? containerRect.top + containerRect.height / 2;
    const yInContainer = anchor - containerRect.top;
    const docY = (this.scrollContainer.scrollTop + yInContainer) / oldZoom;

    this.currentZoom = clamped;
    this.buildPageLayout();
    this.scrollContainer.scrollTop = docY * clamped - yInContainer;
    this.updateVisiblePages();
    this.updateStatusBar();
  }

  private buildPageLayout(): void {
    this.scrollContent.empty();
    for (let i = 0; i < this.pageInfos.length; i++) {
      const pi = this.pageInfos[i];
      const w = Math.round(pi.width * this.currentZoom);
      const h = Math.round(pi.height * this.currentZoom);
      const wrapper = document.createElement("div");
      wrapper.className = "rhwp-page-wrapper";
      wrapper.style.width = `${w}px`;
      wrapper.style.height = `${h}px`;
      wrapper.dataset.page = String(i);
      this.scrollContent.appendChild(wrapper);
      pi.element = wrapper;
      pi.rendered = false;
    }
  }

  private updateVisiblePages(): void {
    if (!this.hwpDoc || this.pageInfos.length === 0) return;

    const margin = this.plugin.settings.prefetchMargin;
    const containerRect = this.scrollContainer.getBoundingClientRect();
    const viewTop = containerRect.top - margin;
    const viewBottom = containerRect.bottom + margin;

    for (let i = 0; i < this.pageInfos.length; i++) {
      const pi = this.pageInfos[i];
      const el = pi.element;
      if (!el) continue;
      const rect = el.getBoundingClientRect();

      if (rect.bottom >= viewTop && rect.top <= viewBottom) {
        if (!pi.rendered) this.renderPage(i);
      } else if (pi.rendered) {
        this.releasePage(i);
      }
    }

    this.updateCurrentPage(containerRect);
  }

  private renderPage(pageNum: number): void {
    if (!this.hwpDoc) return;
    const pi = this.pageInfos[pageNum];
    const wrapper = pi.element;
    if (!wrapper) return;

    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.round(pi.width * this.currentZoom);
    const cssH = Math.round(pi.height * this.currentZoom);

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;

    wrapper.innerHTML = "";
    wrapper.appendChild(canvas);

    const scale = this.currentZoom * dpr;
    this.hwpDoc.renderPageToCanvas(pageNum, canvas, scale);
    pi.rendered = true;

    this.cancelReRender(pageNum);
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (const delay of [200, 600]) {
      timers.push(
        setTimeout(() => {
          if (pi.rendered && this.hwpDoc && canvas.isConnected) {
            this.hwpDoc.renderPageToCanvas(pageNum, canvas, scale);
          }
        }, delay)
      );
    }
    this.reRenderTimers.set(pageNum, timers);
  }

  private releasePage(pageNum: number): void {
    this.cancelReRender(pageNum);
    const pi = this.pageInfos[pageNum];
    if (pi.element) pi.element.innerHTML = "";
    pi.rendered = false;
  }

  private releaseAllPages(): void {
    for (let i = 0; i < this.pageInfos.length; i++) {
      this.releasePage(i);
    }
    this.pageInfos = [];
  }

  private updateCurrentPage(containerRect: DOMRect): void {
    const centerY = (containerRect.top + containerRect.bottom) / 2;
    for (let i = 0; i < this.pageInfos.length; i++) {
      const el = this.pageInfos[i].element;
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top <= centerY && rect.bottom >= centerY) {
        if (this.currentPage !== i) {
          this.currentPage = i;
          this.updateStatusBar();
        }
        return;
      }
    }
  }

  private updateStatusBar(): void {
    const total = this.pageInfos.length;
    this.pageEl.textContent = total > 0 ? `${this.currentPage + 1} / ${total} 쪽` : "- / - 쪽";
    this.zoomEl.textContent = `${Math.round(this.currentZoom * 100)}%`;
  }

  private setStatus(text: string): void {
    this.statusEl.textContent = text;
  }

  private handleError(message: string): void {
    this.setStatus(message);
    this.scrollContent.empty();
    this.scrollContent.createDiv({ cls: "rhwp-error", text: message });
    new Notice(message);
  }

  private async handleWasmInitError(error: unknown): Promise<void> {
    const message = `WASM 초기화 실패: ${this.toErr(error)}`;
    this.setStatus(message);
    this.scrollContent.empty();

    const errorBox = this.scrollContent.createDiv({ cls: "rhwp-error" });
    errorBox.createDiv({ text: message });

    const installed = await wasmState(this.plugin);
    if (installed === "mismatch") {
      errorBox.createDiv({
        cls: "rhwp-error-desc",
        text: `설치된 WASM 엔진이 플러그인 버전(${this.plugin.manifest.version})과 맞지 않습니다. 설정 창에서 다시 다운로드하면 해결됩니다.`,
      });
      const openBtn = errorBox.createEl("button", {
        cls: "rhwp-button rhwp-error-action",
        text: "다시 다운로드하기",
      });
      openBtn.addEventListener("click", () => this.openRhwpSettings());
    } else if (installed === "missing") {
      errorBox.createDiv({
        cls: "rhwp-error-desc",
        text: "WASM 엔진 파일(rhwp_bg.wasm)이 없습니다. 설정 창에서 다운로드할 수 있습니다.",
      });
      const openBtn = errorBox.createEl("button", {
        cls: "rhwp-button rhwp-error-action",
        text: "설정 창 열기",
      });
      openBtn.addEventListener("click", () => this.openRhwpSettings());
    } else {
      errorBox.createDiv({
        cls: "rhwp-error-desc",
        text: "WASM 파일은 설치되어 있지만 초기화에 실패했습니다. 설정 창에서 다시 다운로드하거나 Obsidian을 재시작해보세요.",
      });
      const openBtn = errorBox.createEl("button", {
        cls: "rhwp-button rhwp-error-action",
        text: "설정 창 열기",
      });
      openBtn.addEventListener("click", () => this.openRhwpSettings());
    }

    new Notice(message);
  }

  private openRhwpSettings(): void {
    const setting = (this.plugin.app as any).setting;
    if (setting?.openTabById) {
      setting.openTabById(this.plugin.manifest.id);
    } else if (setting?.open) {
      setting.open();
    }
  }

  private cancelReRender(pageNum: number): void {
    const timers = this.reRenderTimers.get(pageNum);
    if (timers) {
      for (const timer of timers) clearTimeout(timer);
      this.reRenderTimers.delete(pageNum);
    }
  }

  private freeDoc(): void {
    if (this.hwpDoc) {
      try {
        this.hwpDoc.free();
      } catch {
        // ignore
      }
      this.hwpDoc = null;
    }
  }

  private toErr(error: unknown): string {
    if (error instanceof Error) return error.message;
    return String(error);
  }
}
