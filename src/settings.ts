import { App, PluginSettingTab, Setting } from "obsidian";
import RhwpViewerPlugin from "./main";

export interface RhwpSettings {
  defaultZoom: number;
  prefetchMargin: number;
  debugLog: boolean;
}

export const DEFAULT_SETTINGS: RhwpSettings = {
  defaultZoom: 1,
  prefetchMargin: 300,
  debugLog: false,
};

export class RhwpSettingTab extends PluginSettingTab {
  plugin: RhwpViewerPlugin;

  constructor(app: App, plugin: RhwpViewerPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("기본 확대율")
      .setDesc("문서를 처음 열 때 적용할 확대율입니다.")
      .addSlider((slider) =>
        slider
          .setLimits(0.25, 3, 0.05)
          .setValue(this.plugin.settings.defaultZoom)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.defaultZoom = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("렌더링 여유 범위")
      .setDesc("화면 위/아래로 추가 렌더링할 픽셀 범위입니다.")
      .addText((text) =>
        text
          .setPlaceholder("300")
          .setValue(String(this.plugin.settings.prefetchMargin))
          .onChange(async (value) => {
            const parsed = Number(value);
            if (Number.isFinite(parsed) && parsed >= 0) {
              this.plugin.settings.prefetchMargin = parsed;
              await this.plugin.saveSettings();
            }
          })
      );

    new Setting(containerEl)
      .setName("디버그 로그")
      .setDesc("개발용 콘솔 로그를 출력합니다.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.debugLog)
          .onChange(async (value) => {
            this.plugin.settings.debugLog = value;
            await this.plugin.saveSettings();
          })
      );
  }
}
