import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import RhwpViewerPlugin from "./main";
import { downloadWasmFromGitHub, wasmState } from "./rhwp-runtime";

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

    new Setting(containerEl).setName("WASM 런타임").setHeading();

    const wasmStatusEl = containerEl.createDiv({ cls: "rhwp-wasm-status" });
    void this.refreshWasmStatus(wasmStatusEl);

    new Setting(containerEl)
      .setName("rhwp_bg.wasm")
      .setDesc(
        "BRAT 설치 시 자동으로 포함되지 않는 WASM 엔진 파일입니다. HWP 파일을 열기 전에 다운로드해야 합니다."
      )
      .addButton((btn) =>
        btn
          .setButtonText("다운로드")
          .setCta()
          .onClick(async () => {
            btn.setDisabled(true);
            btn.setButtonText("다운로드 중...");
            try {
              const version = await downloadWasmFromGitHub(this.plugin);
              new Notice(`rhwp_bg.wasm (${version}) 다운로드 완료`);
            } catch (error) {
              new Notice(`다운로드 실패: ${this.toErr(error)}`);
            } finally {
              btn.setDisabled(false);
              btn.setButtonText("다운로드");
              await this.refreshWasmStatus(wasmStatusEl);
            }
          })
      );
  }

  private async refreshWasmStatus(el: HTMLElement): Promise<void> {
    const state = await wasmState(this.plugin);
    switch (state) {
      case "ok":
        el.textContent = `설치됨: rhwp_bg.wasm이 이 버전(${this.plugin.manifest.version})과 일치합니다.`;
        break;
      case "mismatch":
        el.textContent =
          "버전 불일치: 설치된 rhwp_bg.wasm이 현재 플러그인 버전과 맞지 않습니다. 위 버튼을 눌러 다시 다운로드하세요.";
        break;
      case "unverified":
        el.textContent = "설치됨: rhwp_bg.wasm 파일이 있습니다(무결성 확인은 사용할 수 없음).";
        break;
      default:
        el.textContent = "설치 안 됨: 위 버튼을 눌러 다운로드하세요.";
        break;
    }
  }

  private toErr(error: unknown): string {
    if (error instanceof Error) return error.message;
    return String(error);
  }
}
