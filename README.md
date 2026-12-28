<p align="center">
  <img src="icons/logo.svg" alt="Waraq logo" width="108" height="108" />
</p>

<h1 align="center">Waraq</h1>

<p align="center">
  A private, offline-first PDF reader for Android and the web with built-in English and Arabic OCR.
</p>

<p align="center">
  <a href="https://krosop.github.io/waraq/"><strong>Open Live Web App (HTTPS)</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/krosop/waraq/releases/latest"><strong>Download Android APK (v2.0.1)</strong></a>
</p>

---

## Highlights

- **100% offline reading and OCR**: Bundles `pdf.js`, `tesseract.js` (WASM + SIMD fallback), and English/Arabic trained data inside `vendor/`. Nothing is uploaded or fetched from external servers.
- **English + العربية OCR**: Run OCR on any single scanned page or batch-process an entire document with a live progress bar, copyable RTL/LTR text sheet, and word/character count.
- **In-document search**: Find text across PDF pages and OCR'd pages with live match navigation and visual highlights (`Ctrl/Cmd + F` on desktop).
- **Pages & table of contents**: Browse lazily rendered page thumbnails (with `OCR` badges) and embedded PDF outlines.
- **On-device recent shelf**: Stores recent PDFs and your last-read page locally in IndexedDB so documents reopen right where you stopped.
- **Archival reading themes**: Auto (follows system), Day, Sepia, and Night — plus a **True page colors** toggle to keep original photos un-inverted in Night mode.
- **Native Android integration**: Opens PDFs from Files, Downloads, or messaging apps (`VIEW` / `SEND` intents), shares PDFs and extracted text through the Android share sheet via `FileProvider`, matches system bars to your reading theme, and handles Back navigation cleanly.
- **Installable PWA**: Full web manifest and generated service worker (`sw.js`) caching every asset for offline home-screen use.

## Project Structure

- `pdf-reader.html` — Single-file reader UI, search, thumbnails, IndexedDB library, OCR engine, and Android bridge hooks.
- `index.html` — Entry redirect page for static hosting root URLs.
- `manifest.webmanifest` & `sw.js` — PWA metadata and generated offline precache service worker.
- `icons/` — Bespoke vector logos (`logo.svg`, `logo-maskable.svg`) and rasterized PNG icons.
- `vendor/` — Bundled `pdf.js` (with cmaps & standard fonts), `tesseract.js` (worker + WASM cores), and `eng`/`ara` trained data.
- `tools/build-sw.mjs` — Zero-dependency Node script that rebuilds `sw.js` and updates the cache version hash.
- `tools/generate-icons.mjs` — Rasterizes `icons/logo.svg` and `icons/logo-maskable.svg` into web and Android launcher PNGs via headless Chrome.
- `android/` — Native Android Kotlin project (`app.waraq.reader`, Gradle 8.11.1, AGP 8.7.2, `minSdk 24`, `targetSdk 35`) that automatically syncs web assets into the APK during `preBuild`.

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
