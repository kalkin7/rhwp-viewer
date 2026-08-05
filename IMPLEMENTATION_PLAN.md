# rhwp-viewer 구현 및 GitHub 배포 계획

> **최초 계획 문서 (0.1.0 배포 당시)**
>
> 이 문서는 프로젝트 시작 시점의 계획으로, 0.1.0 배포로 이미 **완료**되었습니다.
> 현재 상태와 최신 변경 사항은 `README.md`와 `CHANGELOG.md`를 참고하세요.

## 목표

- 현재 Obsidian 플러그인 프로젝트를 `rhwp-viewer` 이름으로 정리한다.
- GitHub 개인 계정 `kalkin7` 아래 public repo `kalkin7/rhwp-viewer`로 업로드한다.
- BRAT 설치를 고려해 배포 파일 구조를 단순화한다.
- WASM은 `media/rhwp_bg.wasm`이 아니라 플러그인 루트의 `rhwp_bg.wasm`으로 배포한다.

## 최종 배포 구조

BRAT/수동 설치 기준 플러그인 폴더에는 아래 파일이 있어야 한다.

```text
rhwp-viewer/
├── main.js
├── manifest.json
├── styles.css
└── rhwp_bg.wasm
```

개발 저장소 구조는 아래처럼 둔다.

```text
rhwp-viewer/
├── README.md
├── LICENSE
├── .gitignore
├── manifest.json
├── package.json
├── package-lock.json
├── tsconfig.json
├── esbuild.config.mjs
├── styles.css
├── versions.json
├── rhwp_bg.wasm
├── scripts/
│   └── copy-assets.mjs
└── src/
    ├── main.ts
    ├── rhwp-file-view.ts
    ├── rhwp-runtime.ts
    ├── settings.ts
    └── renderer/
        └── canvas-viewer.ts
```

## 실행 계획

### 1. 폴더명 변경

- 현재 폴더:
  - `C:\Users\kalkin7\Dev\rhwp_obidian`
- 변경 후:
  - `C:\Users\kalkin7\Dev\rhwp-viewer`

변경 후 모든 명령은 `C:\Users\kalkin7\Dev\rhwp-viewer`에서 실행한다.

### 2. WASM 배포 위치 변경

현재 빌드 결과는 다음 위치다.

```text
media/rhwp_bg.wasm
```

BRAT 릴리스 asset 관리를 단순화하기 위해 루트 위치로 변경한다.

```text
rhwp_bg.wasm
```

변경 대상:

- `esbuild.config.mjs`
- `scripts/copy-assets.mjs`

### 3. WASM 로딩 경로 변경

`src/rhwp-runtime.ts`에서 아래 경로를 찾도록 변경한다.

```text
.obsidian/plugins/rhwp-viewer/rhwp_bg.wasm
```

예상 코드 방향:

```ts
const pluginFile = `${vaultConfigDir}/plugins/${plugin.manifest.id}/rhwp_bg.wasm`;
const wasmUrl = plugin.app.vault.adapter.getResourcePath(pluginFile);
```

### 4. `.gitignore` 추가

포함할 항목:

```gitignore
node_modules/
main.js.map
*.tsbuildinfo
.DS_Store
```

BRAT 편의를 위해 아래 파일은 저장소에 포함한다.

```text
main.js
manifest.json
styles.css
rhwp_bg.wasm
```

### 5. `README.md` 추가

포함 내용:

- 플러그인 설명
- BRAT 설치 방법
- 지원 형식
- 현재 제한 사항
- `rhwp` 원본 프로젝트 링크

BRAT 설치 안내:

```text
1. Obsidian에서 BRAT 설치 및 활성화
2. Command Palette 실행
3. BRAT: Add a beta plugin 선택
4. kalkin7/rhwp-viewer 입력
5. rhwp Viewer 활성화
```

지원 형식:

```text
.hwp
.hwpx
```

현재 제한:

```text
읽기 전용
Desktop 전용
WASM 기반
```

### 6. `LICENSE` 추가

- MIT License 사용
- README에 `@rhwp/core` 및 원본 프로젝트 링크 명시

### 7. `manifest.json` 확인

최종 값:

```json
{
  "id": "rhwp-viewer",
  "name": "rhwp Viewer",
  "version": "0.1.0",
  "minAppVersion": "1.5.0",
  "description": "View HWP and HWPX documents in Obsidian using rhwp.",
  "author": "kalkin7",
  "isDesktopOnly": true
}
```

### 8. 빌드 검증

```bash
npm install
npm run build
```

산출물 확인:

```text
main.js
manifest.json
styles.css
rhwp_bg.wasm
```

`media/rhwp_bg.wasm`은 더 이상 생성되지 않아야 한다.

### 9. 로컬 플러그인 설치 검증

테스트 vault에 아래 파일을 복사한다.

```text
Vault/.obsidian/plugins/rhwp-viewer/main.js
Vault/.obsidian/plugins/rhwp-viewer/manifest.json
Vault/.obsidian/plugins/rhwp-viewer/styles.css
Vault/.obsidian/plugins/rhwp-viewer/rhwp_bg.wasm
```

Obsidian에서 플러그인을 활성화한 뒤 `.hwp`, `.hwpx` 파일을 열어 확인한다.

### 10. Git 초기화

```bash
git init
git branch -M main
git add .
git commit -m "Initial rhwp viewer plugin"
```

### 11. GitHub public repo 생성

```bash
gh repo create kalkin7/rhwp-viewer --public --source . --remote origin
git push -u origin main
```

이미 repo가 있으면 `gh repo create` 대신 remote만 연결한다.

### 12. GitHub Release 생성

태그는 Obsidian 플러그인 버전과 맞춰 `0.1.0`을 사용한다.

릴리스 asset:

```text
main.js
manifest.json
styles.css
rhwp_bg.wasm
```

명령 예:

```bash
gh release create 0.1.0 main.js manifest.json styles.css rhwp_bg.wasm --title "0.1.0" --notes "Initial BRAT-compatible rhwp Viewer release."
```

### 13. BRAT 설치 확인

Obsidian에서:

```text
BRAT: Add a beta plugin
```

입력:

```text
kalkin7/rhwp-viewer
```

설치 후 Community plugins에서 `rhwp Viewer` 활성화하고 `.hwp`, `.hwpx` 열기를 확인한다.

## 중요 판단

- GitHub repo는 public으로 둔다.
- BRAT용이면 `main.js`, `manifest.json`, `styles.css`, `rhwp_bg.wasm`가 repo 또는 release에서 접근 가능해야 한다.
- WASM을 루트에 두는 방식이 가장 단순하고 장애 가능성이 낮다.

## 실행 전 확인 사항

- GitHub CLI `gh`에 `kalkin7` 계정으로 로그인되어 있어야 한다.
- `kalkin7/rhwp-viewer` repo가 아직 없어야 한다.
- repo가 이미 있으면 `gh repo create` 대신 remote만 연결한다.
