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
  <a href="https://github.com/krosop/waraq/releases/download/v3.1.0/Waraq-v3.1.0.apk"><strong>Android APK (v3.1.0)</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/krosop/waraq/releases/download/v3.1.0/Waraq-PC-v3.1.0-win-x64.zip"><strong>Windows PC (v3.1.0)</strong></a>
</p>

---

## Highlights

- **Optional Nuqta Arabic OCR (Windows PC)**: a local Arabic vision model (Nuqta 0.8B Q4_K_M + vision encoder, run by `llama.cpp`) reads scanned Arabic books, including vowel marks (tashkeel). It is a separate ~760 MB download from **Settings › Text recognition** and is never bundled in the installer, so the base app stays small. The bundled **Tesseract** engine stays the automatic fallback. Choose Tesseract or Nuqta, *As written* or *No diacritics*, and *Best* (2.4 MP) or *Faster* (1.2 MP).
- **Darkline-style desktop layout on a phone**: tab bar, tool ribbon, page sidebar with thumbnails and outline, Notes & Markups panel, reading mode, command palette and the full menu tree.
- **Windows PC app**: a native Tauri desktop shell (WebView2) runs the same workspace offline, saves through a native Save dialog, and opens PDFs with Open, drag-and-drop or a command-line path. One portable `Waraq.exe` embeds the web app, PDF engines and Tesseract data.
- **Read aloud**: View › Read aloud (`Ctrl+Shift+L`) speaks the current page with the system voices. A floating bar shows the sentence being read and has pause/resume, previous/next sentence, voice and speed controls. Reading turns pages automatically and works on OCR text as well as normal PDF text.
- **Fill form fields**: Tools › Fill form fields… (`pdf-lib`) fills text fields, check boxes, dropdowns and radio buttons in one dialog, with an optional flatten step. Runs offline.
- **Signatures three ways**: draw with a finger, mouse or stylus, type your name in a script, serif or clean style, or upload a PNG/JPEG image of your signature. White backgrounds are removed automatically, and signatures are baked into the PDF when you save.
- **Auto-scroll**: View › Auto-scroll (`Ctrl+Shift+U`) scrolls hands-free at slow, medium or fast speed; it stops when you scroll or press Esc.
- **Mark up and edit PDFs**: highlight, underline, strike-through, notes, pen/shape drawing, text boxes, signatures, stamps, redaction boxes and measuring. Everything is written into the PDF with `pdf-lib` when you save or share.
- **Full tool catalog**: merge, split, insert, replace, extract, reverse, rotate, crop, margins, page size, N-up sheets, booklets, page numbers, headers and footers, watermarks, reduce size, greyscale, flatten, metadata, print-ready copies and more.
- **Export**: plain text, Markdown, Word, Excel, page images, takeoff CSV, markup summary PDF and snapshots.
- **Offline reading and OCR**: bundles `pdf.js`, `pdf-lib`, `tesseract.js` (WASM + SIMD fallback), and English/Arabic trained data inside `vendor/`. The base app works with no network; the only download Waraq can make is the optional Nuqta pack you start yourself.
- **Search, library and themes**: in-document search across PDF and OCR text, on-device recent documents in IndexedDB, light/dark/system themes, ten accent colours and six page appearances.
- **Native Android integration**: opens PDFs from Files, Downloads, or messaging apps (`VIEW`/`SEND`), picks PDFs/images/multiple files and camera scans, saves to `Download/Waraq` via MediaStore, shares files through `FileProvider`, prints through Android's print service, matches system bars to the theme and handles Back navigation.
- **Installable PWA**: full web manifest and generated service worker (`sw.js`) caching every asset for offline home-screen use.

## How Waraq compares with Adobe Acrobat Reader and Foxit PDF Reader

Adobe Acrobat Reader and Foxit PDF Reader both offer free staples — comments, form filling, signatures, Read Out Loud / Read Aloud and Auto-scroll — usually tied to accounts, cloud services, ads or upsells. Waraq now covers the useful reading and form features they have and does them locally:

| Feature | Adobe Reader / Foxit Reader | Waraq 3.1 |
| --- | --- | --- |
| Arabic OCR | Not focused on Arabic; advanced OCR and cloud features need an Adobe/Foxit account or paid plan | **Nuqta Arabic OCR** runs fully offline on the PC, reads vowel marks, and is a separate download. **Tesseract** stays bundled and is the automatic fallback |
| Fill form fields | Fill & Sign / Form tools, sometimes with cloud prompts | One offline dialog for text fields, multi-line text, check boxes, dropdowns, radio buttons and list boxes, with optional flatten and no sign-in |
| Signatures | Draw, type or image/upload (features vary by edition) | Draw, type (three styles) or upload an image; white background is removed on-device and the signature is written into the PDF on save |
| Read aloud | Read Out Loud / Read Aloud with voice and speed controls | Floating bar with the current sentence, pause/resume, previous/next sentence, voice and speed; reads OCR text and turns pages automatically |
| Auto-scroll | Foxit has Auto-scroll with speed presets | View › Auto-scroll with slow/medium/fast speeds, one keyboard shortcut, and it stops as soon as you scroll or press Esc |
| Privacy and size | Cloud sign-in, telemetry and ads in the free tiers; larger installers | No account, no ads, no analytics, no background network. The PC exe is ~21 MB; the 760 MB Arabic model is downloaded only if you ask for it |
| Extra reading tools | Some are paid or desktop-only | Offline OCR exports (text, Markdown, Word, Excel), markup summary PDF, takeoff CSV, PDF/A, print-ready copy, booklet, summary and the full 53-command tool catalog |

Waraq does not try to copy everything: cloud storage and sharing, certificate-based (PKCS#12) digital signatures, XFA forms and editing existing text inside a PDF are still not included. Everything Waraq lists above runs offline on your device.

## Project Structure

- `pdf-reader.html` — App shell (tab bar, toolbar, sidebar, dialogs, signature modes, read-aloud bar, settings screen).
- `app.css` — Darkline-inspired dark/light UI styles.
- `app.js` — Reader, renderer, annotations, OCR (Tesseract + optional Nuqta client), read aloud, auto-scroll, forms dialog, signatures, search, recent documents, PWA and Android bridge.
- `app-tools.js` — `pdf-lib` tool engine, form filling and the 53-command catalog.
- `desktop/` — Tauri 2 desktop shell for Windows (Rust, WebView2, package `app.waraq.desktop`, version 3.1.0). `desktop/src-tauri/src/main.rs` also manages the optional Nuqta pack download and the local `llama-server.exe` engine.
- `index.html` — Entry redirect page for static hosting root URLs.
- `manifest.webmanifest` & `sw.js` — PWA metadata and generated offline precache service worker.
- `icons/` — Bespoke vector logos (`logo.svg`, `logo-maskable.svg`) and rasterized PNG icons.
- `vendor/` — Bundled `pdf.js` (with cmaps & standard fonts), `pdf-lib`, `tesseract.js` (worker + WASM cores), and `eng`/`ara` trained data.
- `tools/build-sw.mjs` — Zero-dependency Node script that rebuilds `sw.js` and updates the cache version hash.
- `tools/sync-desktop.mjs` — Zero-dependency Node script that copies the shared web app into `desktop/dist` for the desktop build.
- `tools/generate-icons.mjs` — Rasterizes `icons/logo.svg` and `icons/logo-maskable.svg` into web and Android launcher PNGs via headless Chrome.
- `android/` — Native Android Kotlin project (`app.waraq.reader`, Gradle 8.11.1, AGP 8.7.2, `minSdk 24`, `targetSdk 35`) that automatically syncs web assets into the APK during `preBuild`.
- `releases/` — Local build outputs: signed APK, portable PC build folder and zip (not tracked in Git; published on GitHub Releases).

## Nuqta Arabic OCR pack (optional, Windows PC)

Nuqta is not shipped with Waraq. In the PC app open **Settings › Text recognition** and press **Download pack**, or use **Choose folder…** to point Waraq at files you already have. The pack is about 790 MB (756 MiB):

| File | Size | SHA-256 |
| --- | --- | --- |
| `nuqta-ocr-0.8b-Q4_K_M.gguf` | 559,595,520 B | `e68f6da1531330fa499e30f4b8d240936299ee6e1e2865dd01aa8ec482960f07` |
| `nuqta-ocr-0.8b-mmproj-f16.gguf` | 204,986,688 B | `ca24aaf3a572147676411ba661f754eeadb66aa1daf8d133dc001e556370ed41` |
| `llama-b13880-bin-win-cpu-x64.zip` (llama.cpp CPU runtime) | 27,845,554 B | GitHub release b13880 |

- Model files come from `SalahALHaismawi/Nuqta-Arabic-OCR-0.8B-GGUF` on Hugging Face (Apache-2.0); the runtime comes from the `ggml-org/llama.cpp` b13880 GitHub release. Both files are checked with SHA-256 after download.
- The pack is stored in `%APPDATA%\app.waraq.desktop\nuqta-pack`. It can be removed at any time from the same settings card.
- Nuqta runs as a local `llama-server.exe` process bound to `127.0.0.1`; Waraq keeps it loaded for the session and stops it on **Stop engine**, on app exit, or when the pack is removed.
- When Nuqta is selected, Waraq still runs Tesseract first for line positions and keeps its result as the fallback. Nuqta replaces the line text on Tesseract's boxes (proportional alignment if line counts differ). If the pack is missing or the engine fails, Tesseract is used automatically.
- Speed: on a typical laptop CPU a page takes about 1–2 minutes in **Best** mode (2.4 MP) and a bit less in **Faster** mode (1.2 MP). The engine uses about 1.5 GB of RAM while loaded.
- Nuqta is used when the recognition language includes Arabic. On Android and the web the Nuqta options are hidden and bundled Tesseract remains the OCR engine.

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

The exe is output to `desktop/src-tauri/target/release/waraq-desktop.exe` (rename it to `Waraq.exe` to distribute). It embeds the web app, PDF engines and Tesseract data, so the base app runs fully offline. The optional Nuqta pack is downloaded only from inside the app.

The release package is `releases/Waraq-PC-v3.1.0-win-x64.zip` (`Waraq.exe` plus a short `README.txt`).
