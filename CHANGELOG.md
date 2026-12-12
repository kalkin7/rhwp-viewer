# Changelog

All notable changes to this project are documented in this file.

## [Unreleased]

### Added

-

### Changed

-

### Fixed

-

### Removed

-

## [0.2.2] - 2026-12-12

Releases the fix for the wasm mismatch introduced by the 0.2.1 engine upgrade. Installations that still hold the 0.8.2 runtime must download the WASM again — that includes anyone who upgraded from 0.2.0, and any 0.2.1 install that never downloaded the 0.9.2 runtime. A 0.2.1 install that already downloaded it needs no action, because 0.2.2 ships the same runtime bytes.

### Fixed

- The viewer now detects an installed `rhwp_bg.wasm` that does not belong to the running plugin version. `main.js` and `rhwp_bg.wasm` are a version-locked pair produced by wasm-bindgen (the generated import names change between releases), and BRAT updates only `main.js`, so upgrading from 0.2.0 left the old 0.8.2 runtime in place and the viewer failed to initialise. The settings bar now reports "버전 불일치" and the viewer shows a dedicated message with a button that opens the download setting, instead of a generic error.
- WASM downloads are validated before they touch the installed file: the byte length is compared with the bundled build constant and, when the release asset reports a size, with that metadata as well; the SHA-256 of the bundled runtime is verified; and the file is written to a temporary name and swapped in, so an empty, truncated, or tampered download keeps the working runtime.

### Changed

- The download button now resolves the release matching the installed plugin version (`/releases/tags/<version>`) instead of `/releases/latest`, so an installation running 0.2.2 or later can no longer pull a newer, incompatible runtime. Plugins 0.2.0 through 0.2.1 still carry the previous `/latest` logic (0.1.0 had no downloader at all).

### Added

- The release workflow verifies immediately before publishing that the pushed tag still resolves to the commit that was built, and aborts when it no longer does; a tag moved between that check and the upload is not covered.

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
