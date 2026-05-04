import { FileView, TFile, WorkspaceLeaf } from "obsidian";
import RhwpViewerPlugin from "./main";
import { CanvasViewer } from "./renderer/canvas-viewer";

export const RHWP_VIEW_TYPE = "rhwp-viewer";

export class RhwpFileView extends FileView {
  private plugin: RhwpViewerPlugin;
  private viewer: CanvasViewer | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: RhwpViewerPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return RHWP_VIEW_TYPE;
  }

  getDisplayText(): string {
    return this.file?.name ?? "rhwp Viewer";
  }

  async onOpen(): Promise<void> {
    this.viewer = new CanvasViewer(this.contentEl, this.plugin);
    if (this.file) {
      await this.onLoadFile(this.file);
    }
  }

  async onLoadFile(file: TFile): Promise<void> {
    if (!this.viewer) return;
    const data = await this.app.vault.readBinary(file);
    await this.viewer.load(file.name, new Uint8Array(data));
  }

  async onClose(): Promise<void> {
    this.viewer?.destroy();
    this.viewer = null;
  }
}
