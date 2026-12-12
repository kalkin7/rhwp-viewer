# Changelog

All notable changes to this project are documented in this file.

## [Unreleased]

### Added

- GitHub Actions release workflow: pushing a `*.*.*` tag builds the plugin and publishes the GitHub Release with `main.js`, `manifest.json`, `styles.css`, and `rhwp_bg.wasm`. The job is guarded so a dispatch from a branch cannot publish, the tag must equal `manifest.json.version`, and build outputs are checked before upload.

### Changed

-

### Fixed

-

### Removed

-

## [0.2.1] - 2026-12-12

### Changed

- Upgraded `@rhwp/core` from `0.8.2` to `0.9.2` (upstream rhwp v0.9.2). The JS API used by the viewer (`init`, `HwpDocument`, `getDocumentInfo`, `getPageInfo`, `setClipEnabled`, `renderPageToCanvas`) is unchanged, so the upgrade is drop-in.
- Bundled `rhwp_bg.wasm` is now the 0.9.2 runtime. It grows from ~7.2 MB to ~29.2 MB because 0.9.x includes the PDF-import runtime; download time and first WASM initialization on slower machines get correspondingly longer.

### Fixed

- Nested-table layout, page-split, header/footer, and font substitution rendering improvements inherited from upstream 0.8.3 through 0.9.2.
- Document opening is more robust: upstream added stricter input limits and decompression-bomb guards.

## [0.2.0] - 2026-08-05

### Added

- Settings tab section that shows whether `rhwp_bg.wasm` is installed and provides a button to download it from the GitHub release.
- WASM initialization failure now shows guidance in the viewer, including a "설정 창 열기" button that opens the plugin settings directly.

### Changed

- Upgraded `@rhwp/core` from `0.7.9` to `0.8.2`.
- WASM initialization promise is reset on failure so a retry works after downloading the WASM file.

## [0.1.0] - 2026-05-04

### Added

- Initial `rhwp Viewer` Obsidian plugin implementation for `.hwp` and `.hwpx` viewing.
- BRAT-ready repository and release assets: `main.js`, `manifest.json`, `styles.css`, `rhwp_bg.wasm`.
- Project documentation and metadata files: `README.md`, `LICENSE`, `.gitignore`.

### Changed

- Moved WASM deployment target from `media/rhwp_bg.wasm` to plugin root `rhwp_bg.wasm`.
- Updated runtime WASM loading path to `.obsidian/plugins/rhwp-viewer/rhwp_bg.wasm`.

### Released

- Published public repository: `kalkin7/rhwp-viewer`.
- Created GitHub release tag `0.1.0` with BRAT-compatible assets.
