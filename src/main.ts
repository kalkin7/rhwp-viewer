import { Plugin, WorkspaceLeaf } from "obsidian";
import { RhwpFileView, RHWP_VIEW_TYPE } from "./rhwp-file-view";
import { DEFAULT_SETTINGS, RhwpSettingTab, RhwpSettings } from "./settings";

export default class RhwpViewerPlugin extends Plugin {
  settings: RhwpSettings = DEFAULT_SETTINGS;

  async onload() {
    await this.loadSettings();

    this.registerView(
      RHWP_VIEW_TYPE,
      (leaf: WorkspaceLeaf) => new RhwpFileView(leaf, this)
    );

    this.registerExtensions(["hwp", "hwpx"], RHWP_VIEW_TYPE);
    this.addSettingTab(new RhwpSettingTab(this.app, this));
  }

  async onunload() {
    this.app.workspace
      .getLeavesOfType(RHWP_VIEW_TYPE)
      .forEach((leaf) => leaf.detach());
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}
