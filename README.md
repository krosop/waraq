<p align="center">
  <img src="icons/logo.svg" alt="Waraq logo" width="108" height="108" />
</p>

<h1 align="center">Waraq</h1>

<p align="center">
  A private, offline PDF reader and editor for Android, Windows PC and the web, rebuilt with the Darkline desktop toolset in Waraq's own name, logo and colours.
</p>

<p align="center">
  <a href="https://krosop.github.io/waraq/"><strong>Open Web App</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/krosop/waraq/releases/download/v3.0.0/Waraq-v3.0.0.apk"><strong>Android APK (v3.0.0)</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/krosop/waraq/releases/download/v3.0.0/Waraq-PC-v3.0.0-win-x64.zip"><strong>Windows PC (v3.0.0)</strong></a>
</p>

---

## Highlights

- **Darkline-style desktop layout on a phone**: tab bar, tool ribbon, page sidebar with thumbnails and outline, Notes & Markups panel, reading mode, command palette and the full menu tree.
- **Windows PC app**: a native Tauri desktop shell (WebView2) runs the same workspace offline, saves through a native Save dialog, and opens PDFs with Open, drag-and-drop or a command-line path. One portable `Waraq.exe` embeds the web app, PDF engines and OCR data.
- **Mark up and edit PDFs**: highlight, underline, strike-through, notes, pen/shape drawing, text boxes, signatures, stamps, redaction boxes and measuring. Everything is written into the PDF with `pdf-lib` when you save or share.
- **Full tool catalog**: merge, split, insert, replace, extract, reverse, rotate, crop, margins, page size, N-up sheets, booklets, page numbers, headers and footers, watermarks, reduce size, greyscale, flatten, metadata, print-ready copies and more.
- **Export**: plain text, Markdown, Word, Excel, page images, takeoff CSV, markup summary PDF and snapshots.
- **100% offline reading and OCR**: bundles `pdf.js`, `pdf-lib`, `tesseract.js` (WASM + SIMD fallback), and English/Arabic trained data inside `vendor/`. Nothing is uploaded or fetched from external servers.
- **English + العربية OCR**: run OCR on one scanned page or all pages, with selectable/copyable RTL and LTR text layers and search.
- **Search, library and themes**: in-document search across PDF and OCR text, on-device recent documents in IndexedDB, light/dark/system themes, ten accent colours and six page appearances.
- **Native Android integration**: opens PDFs from Files, Downloads, or messaging apps (`VIEW`/`SEND`), picks PDFs/images/multiple files and camera scans, saves to `Download/Waraq` via MediaStore, shares files through `FileProvider`, prints through Android's print service, matches system bars to the theme and handles Back navigation.
- **Installable PWA**: full web manifest and generated service worker (`sw.js`) caching every asset for offline home-screen use.

## Project Structure

- `pdf-reader.html` — App shell (tab bar, toolbar, sidebar, dialogs, settings screen).
- `app.css` — Darkline-inspired dark/light UI styles.
- `app.js` — Reader, renderer, annotations, OCR, search, recent documents, PWA and Android bridge.
- `app-tools.js` — `pdf-lib` tool engine and the 51-command catalog.
- `desktop/` — Tauri 2 desktop shell for Windows (Rust, WebView2, package `app.waraq.desktop`, version 3.0.0) with its icon set and `tauri.conf.json`.
- `index.html` — Entry redirect page for static hosting root URLs.
- `manifest.webmanifest` & `sw.js` — PWA metadata and generated offline precache service worker.
- `icons/` — Bespoke vector logos (`logo.svg`, `logo-maskable.svg`) and rasterized PNG icons.
- `vendor/` — Bundled `pdf.js` (with cmaps & standard fonts), `pdf-lib`, `tesseract.js` (worker + WASM cores), and `eng`/`ara` trained data.
- `tools/build-sw.mjs` — Zero-dependency Node script that rebuilds `sw.js` and updates the cache version hash.
- `tools/sync-desktop.mjs` — Zero-dependency Node script that copies the shared web app into `desktop/dist` for the desktop build.
- `tools/generate-icons.mjs` — Rasterizes `icons/logo.svg` and `icons/logo-maskable.svg` into web and Android launcher PNGs via headless Chrome.
- `android/` — Native Android Kotlin project (`app.waraq.reader`, Gradle 8.11.1, AGP 8.7.2, `minSdk 24`, `targetSdk 35`) that automatically syncs web assets into the APK during `preBuild`.
- `releases/` — Local build outputs: signed APK, portable PC build folder and zip (not tracked in Git; published on GitHub Releases).

## Development Commands

### Rebuild the service worker

Run whenever any web asset, icon, or vendor file changes:

```sh
node tools/build-sw.mjs
```

### Regenerate PNG icons from SVG

```sh
node tools/generate-icons.mjs
```

### Serve locally

```sh
python -m http.server 8123 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8123/pdf-reader.html`.

### Build the Android APK

Prerequisites: JDK 21 and Android SDK (API 35, Build-Tools 35.0.0).

```sh
cd android
# Windows PowerShell
$env:JAVA_HOME = "C:\path\to\jdk-21"
$env:ANDROID_HOME = "C:\path\to\android-sdk"
.\gradlew.bat assembleRelease
```

The APK is output to `android/app/build/outputs/apk/release/app-release.apk`. If `android/keystore/waraq-release.jks` is absent, Gradle signs with the standard debug keystore so local clones build immediately.

### Build the Windows PC app

Prerequisites: Rust (stable, MSVC toolchain) and the Microsoft Edge WebView2 Runtime (included with Windows 10/11).

```sh
node tools/sync-desktop.mjs
cd desktop/src-tauri
cargo build --release
```

The exe is output to `desktop/src-tauri/target/release/waraq-desktop.exe` (rename it to `Waraq.exe` to distribute). It embeds the web app, PDF engines and OCR data, so it runs fully offline.

The release package is `releases/Waraq-PC-v3.0.0-win-x64.zip` (`Waraq.exe` plus a short `README.txt`).
