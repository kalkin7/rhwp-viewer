# rhwp Viewer

`rhwp Viewer` is an Obsidian plugin that opens Korean word processor files using `@rhwp/core`.

## Features

- Open `.hwp` files inside Obsidian.
- Open `.hwpx` files inside Obsidian.
- Render file content with a WASM runtime.

## BRAT Installation

1. Install and enable BRAT in Obsidian.
2. Open the Command Palette.
3. Run `BRAT: Add a beta plugin`.
4. Enter `kalkin7/rhwp-viewer`.
5. Enable `rhwp Viewer` in Community Plugins.
6. Open Settings → `rhwp Viewer` and click the **다운로드** button to install the `rhwp_bg.wasm` runtime. This file is not included by BRAT and is required to open documents.

After a plugin update, the settings bar shows `버전 불일치` if the installed runtime does not match the plugin; click **다운로드** again in that case. `main.js` and `rhwp_bg.wasm` are a version-locked pair and BRAT only replaces `main.js`, so a plugin update that changes the engine needs the matching runtime. `0.2.2` ships the same runtime bytes as `0.2.1`, so a `0.2.1` install that already downloaded the 0.9.2 runtime needs nothing; one that kept the old 0.8.2 runtime still has to download it.

## Supported Formats

- `.hwp`
- `.hwpx`

## Current Limitations

- Read-only viewer.
- Desktop only.
- WASM-based runtime dependency.

## Credits

- Core engine: `@rhwp/core`
- Original project: https://github.com/edwardkim/rhwp

## License

MIT. See `LICENSE`.

## Changelog

See `CHANGELOG.md` for release history.
