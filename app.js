/* ==========================================================================
   Waraq v3 — offline PDF reader & editor (Darkline-style UI)
   Loaded after app-tools.js. Exposes window.WQ for tools.
   ========================================================================== */
(function () {
  "use strict";
  const W = (window.WQ = window.WQ || {});
  const $ = (id) => document.getElementById(id);
  const APP_VERSION = "3.1.0";
  const PDFJS_BASE = new URL("vendor/pdfjs/", location.href).href;
  const TESS_BASE = new URL("vendor/tessdata/", location.href).href;
  const TESS_DIR = new URL("vendor/tesseract/", location.href).href;
  const SETTINGS_KEY = "waraq-settings-v3";
  const RECENT_DB = "waraq-library";
  const PX_PER_PT = 1.333333;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let uidCounter = 0;
  const uid = () => "a" + Date.now().toString(36) + (++uidCounter).toString(36) + Math.random().toString(36).slice(2, 6);
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* ------------------------------------------------------------------ icons */
  const IC = {
    open: '<path d="M3.5 7.5a1.5 1.5 0 0 1 1.5-1.5h4l2 2h7.5A1.5 1.5 0 0 1 20 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/>',
    save: '<path d="M5 4.5h11l3.5 3.5v11.5H5z"/><path d="M8.5 4.5v5h6v-5M8.5 19.5v-6h7v6"/>',
    saveAs: '<path d="M5 4.5h10l3 3v5M5 4.5v15h7"/><path d="M15 19.5l5-5 1.5 1.5-5 5H15z"/>',
    share: '<circle cx="6" cy="12" r="2.2"/><circle cx="17.5" cy="6" r="2.2"/><circle cx="17.5" cy="18" r="2.2"/><path d="M8 11l7.6-4M8 13l7.6 4"/>',
    newTab: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M12 11v5M9.5 13.5h5"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    export: '<path d="M12 15V4m0 0l-4 4m4-4l4 4"/><path d="M5 14v5.5h14V14"/>',
    print: '<path d="M7 8V4h10v4"/><rect x="4" y="8" width="16" height="8" rx="1.5"/><path d="M7 13h10v7H7z"/>',
    snapshot: '<rect x="3.5" y="6.5" width="17" height="13" rx="2"/><circle cx="12" cy="13" r="3.4"/><path d="M8.5 6.5l1.3-2h4.4l1.3 2"/>',
    paste: '<rect x="6" y="5" width="12" height="15" rx="1.5"/><path d="M9.5 5V3.5h5V5M9.5 10h5M9.5 13.5h5M9.5 17h3"/>',
    find: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    markups: '<path d="M4.5 5.5h15v10h-8l-4 3v-3h-3z"/><path d="M8 9h8M8 12h5"/>',
    highlighter: '<path d="M9 15l-3 3H3l1.5-3.5L14 5l4 4z"/><path d="M9.5 9.5l4 4M4 21h16"/>',
    underline: '<path d="M7 4.5v6.5a5 5 0 0 0 10 0V4.5M5.5 20h13"/>',
    strike: '<path d="M7 5.5c.6-.8 1.8-1.3 3.4-1.3 1.6 0 2.9.5 3.7 1.2M17 16.5c-.8 1.4-2.3 2.3-4.4 2.3-1.8 0-3.3-.6-4.3-1.7M4 12h16"/>',
    note: '<path d="M5 4.5h14v10l-5 5H5z"/><path d="M14 19.5v-5h5"/>',
    draw: '<path d="M4 20l1-4L16.5 4.5a1.8 1.8 0 0 1 2.6 0l.4.4a1.8 1.8 0 0 1 0 2.6L8 19z"/><path d="M14.5 6.5l3 3"/>',
    edit: '<path d="M5 6V4.5h14V6M12 4.5v15M9 19.5h6"/>',
    textBox: '<path d="M4.5 19L9 5h1.6l4.5 14M6.2 14h7.2M17.5 8v6M14.5 11h6"/>',
    sign: '<path d="M3 17c2.5 0 3.5-7 5.5-7 1.6 0 .6 5 2.4 5 1.6 0 2.5-3.5 4.1-3.5 1.4 0 1.1 2.8 2.5 2.8 1 0 1.9-.8 2.5-1.8M4 20.5h16"/>',
    stamp: '<path d="M9 4.5h6v5l2 3.5H7l2-3.5zM5 16.5h14v3H5z"/>',
    img: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="8.5" cy="9.5" r="1.4"/><path d="M4 16.5l4.5-4 3.5 3 3-2.5 5 4"/>',
    layout: '<rect x="4" y="4.5" width="6.5" height="15" rx="1"/><rect x="13.5" y="4.5" width="6.5" height="15" rx="1"/>',
    zoomIn: '<path d="M12 5v14M5 12h14"/>',
    zoomOut: '<path d="M5 12h14"/>',
    fitWidth: '<path d="M4 5v14M20 5v14M8 12h8M8 12l2.5-2.5M8 12l2.5 2.5M16 12l-2.5-2.5M16 12l-2.5 2.5"/>',
    fitPage: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="8" y="7.5" width="8" height="9" rx="1"/>',
    sidebar: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M9.5 4.5v15"/>',
    read: '<path d="M4 5.5c2.6-.7 5.2-.4 8 1 2.8-1.4 5.4-1.7 8-1v12c-2.6-.7-5.2-.4-8 1-2.8-1.4-5.4-1.7-8-1z"/><path d="M12 6.5v12"/>',
    present: '<rect x="3.5" y="4.5" width="17" height="12" rx="1.5"/><path d="M8 20h8M12 16.5V20"/>',
    go: '<path d="M5 12h13M13 6.5l5.5 5.5L13 17.5"/>',
    tabs: '<rect x="3.5" y="7.5" width="17" height="12" rx="1.5"/><path d="M6.5 4.5h11"/>',
    splitView: '<rect x="3.5" y="5" width="7.5" height="14" rx="1"/><rect x="13" y="5" width="7.5" height="14" rx="1"/>',
    compare: '<path d="M12 4v16M7 8H4v8h3M17 8h3v8h-3"/>',
    allTools: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2"/>',
    palette: '<path d="M4 6.5h10M4 12h16M4 17.5h7"/><circle cx="18" cy="6.5" r="1.6"/><circle cx="14.5" cy="17.5" r="1.6"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M18 6l-1.6 1.6M7.6 16.4L6 18"/>',
    shortcuts: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M6.5 9.5h1M10 9.5h1M13.5 9.5h1M17 9.5h1M8 14h8"/>',
    whatsnew: '<path d="M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    update: '<path d="M19 12a7 7 0 1 1-2.1-5M19 4.5V9h-4.5"/>',
    about: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.4"/>',
    exit: '<path d="M10 4.5H5v15h5M14.5 8l4 4-4 4M18.5 12H9.5"/>',
    rotateL: '<path d="M5 9a7.5 7.5 0 1 1 1.6 7.8M5 4.5V9h4.5"/>',
    rotateR: '<path d="M19 9a7.5 7.5 0 1 0-1.6 7.8M19 4.5V9h-4.5"/>',
    crop: '<path d="M7 3.5V17h13.5M3.5 7H17v13.5"/>',
    insert: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M12 11v5M9.5 13.5h5"/>',
    replace: '<path d="M5 8.5h11M13 5.5l3 3-3 3M19 15.5H8M11 12.5l-3 3 3 3"/>',
    extract: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M12 11v6M9 14l3-3 3 3"/>',
    merge: '<path d="M7 4.5h7l3 3v12H7z"/><path d="M4 8v11.5h9"/><path d="M13 4.5v3h3"/>',
    reverse: '<path d="M7 5v14M17 5v14M4 9l3-3 3 3M11 15l3 3 3-3"/>',
    trim: '<path d="M4 4h16v16H4z" opacity=".4"/><path d="M7 7h10v10H7z"/>',
    margins: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M8 8.5h8v7H8z" stroke-dasharray="2 2"/>',
    pageSize: '<path d="M5 3.5h14v17H5z"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
    sheets: '<rect x="3.5" y="4.5" width="7.5" height="6.5" rx="1"/><rect x="13" y="4.5" width="7.5" height="6.5" rx="1"/><rect x="3.5" y="13" width="7.5" height="6.5" rx="1"/><rect x="13" y="13" width="7.5" height="6.5" rx="1"/>',
    booklet: '<path d="M12 5c-2.5-1.2-5-1.2-8-.5v13c3-.7 5.5-.7 8 .5 2.5-1.2 5-1.2 8-.5v-13c-3-.7-5.5-.7-8 .5zM12 5v13"/>',
    number: '<path d="M9 5L7.5 19M16 5l-1.5 14M4.5 9.5h15M4 14.5h15"/>',
    headerFooter: '<path d="M5 3.5h14v17H5z"/><path d="M8 7.5h8M8 16.5h8M8 11h4"/>',
    reduce: '<path d="M4 9V4.5h4.5M20 9V4.5h-4.5M4 15v4.5h4.5M20 15v4.5h-4.5M9 12h6"/>',
    breakdown: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" transform="translate(-1)"/>',
    web: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.9 5.2 3.9 8.5s-1.3 6.1-3.9 8.5c-2.6-2.4-3.9-5.2-3.9-8.5S9.4 5.9 12 3.5z"/>',
    grey: '<circle cx="12" cy="12" r="8" fill="none"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>',
    flatten: '<path d="M4 6h16M4 18h16M8 10h8M12 10v4M8 14h8" />',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    restrict: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14v2.5"/>',
    redact: '<rect x="4" y="9" width="16" height="4" rx="1" fill="currentColor" stroke="none"/><path d="M7 16.5h10M9 20h6"/>',
    metadata: '<path d="M5 5h14v14H5z"/><path d="M8.5 9h7M8.5 12h7M8.5 15h4M3 8h2M19 8h2M3 14h2M19 14h2"/>',
    watermark: '<path d="M12 4c2.5 3.2 4.5 5.8 4.5 8.5a4.5 4.5 0 0 1-9 0C7.5 9.8 9.5 7.2 12 4z"/><path d="M5 20h14"/>',
    unwatermark: '<path d="M12 4c2.5 3.2 4.5 5.8 4.5 8.5a4.5 4.5 0 0 1-9 0C7.5 9.8 9.5 7.2 12 4z"/><path d="M4 4l16 16M5 20h14"/>',
    images: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="8.5" cy="9.5" r="1.4"/><path d="M4 16.5l4.5-4 3.5 3 3-2.5 5 4"/>',
    text: '<path d="M5 6h14M5 10h14M5 14h14M5 18h8"/>',
    markdown: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M6 15V9l2.5 3L11 9v6M15 9v6M15 15l2-2.2M15 15l-2-2.2"/>',
    word: '<path d="M4 6l2.5 12L9 9l2.5 9L14 6M16 8h4M16 12h4M16 16h4"/>',
    excel: '<rect x="4" y="4.5" width="16" height="15" rx="1.5"/><path d="M4 9.5h16M4 14.5h16M10 4.5v15"/>',
    pageImages: '<path d="M8 3.5h8l3 3v11H8z"/><rect x="4" y="7" width="11" height="13" rx="1.5"/><circle cx="7.8" cy="11" r="1.1"/><path d="M4.5 17l3.2-3 2.5 2.2 2.3-1.8 2.5 2.3"/>',
    embedded: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 15l5-5 4 4 3-2.5 5 4M8.5 9.5h.01"/>',
    csv: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 11.5l3 2-3 2M12 13.5h3M9 17.5h6"/>',
    summary: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 11h6M9 14h6M9 17h4"/>',
    pdfa: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4"/><path d="M9 16l1.5-5 1.5 3 1.5-3 1.5 5"/>',
    ocr: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M7.5 9.5h9M7.5 12.5h9M7.5 15.5h5"/>',
    properties: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
    security: '<path d="M12 3.5l7 2.5v5.5c0 4.2-2.8 7.5-7 9-4.2-1.5-7-4.8-7-9V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    font: '<path d="M5 19L10 5h1.5l5 14M7 14h8"/>',
    attachment: '<path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.3 8.3a1.7 1.7 0 0 1-2.4-2.4l7.6-7.6"/>',
    boxes: '<path d="M4 4h16v16H4z" stroke-dasharray="3 2"/><path d="M7.5 7.5h9v9h-9z"/>',
    colors: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M3.5 12h17M6 6l12 12M18 6L6 18" opacity=".6"/>',
    counts: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    hidden: '<path d="M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c5 0 9 6 9 6a16 16 0 0 1-2.4 3M6.5 7.6A15.6 15.6 0 0 0 3 12s4 6 9 6c1.4 0 2.7-.4 3.8-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    ruler: '<path d="M3.5 15.5l12-12 5 5-12 12z"/><path d="M7 12l1.8 1.8M10 9l1.8 1.8M13 6l1.8 1.8"/>',
    tools: '<path d="M14.5 6.5a3.5 3.5 0 0 0-4.8 4.4L4 16.6V20h3.4l5.7-5.7a3.5 3.5 0 0 0 4.4-4.8l-2.4 2.4-2-2z"/>',
    overlay: '<rect x="4" y="4" width="11" height="11" rx="1.5"/><rect x="9" y="9" width="11" height="11" rx="1.5"/>',
    access: '<circle cx="12" cy="5.5" r="1.8"/><path d="M5 9.5l7 1 7-1M12 10.5v4.5M12 15l-3 5.5M12 15l3 5.5"/>',
    repair: '<path d="M14.5 6.5a3.5 3.5 0 0 0-4.8 4.4L4 16.6V20h3.4l5.7-5.7a3.5 3.5 0 0 0 4.4-4.8l-2.4 2.4-2-2z"/>',
    measure: '<path d="M3.5 15.5l12-12 5 5-12 12z"/><path d="M7 12l1.8 1.8M10 9l1.8 1.8M13 6l1.8 1.8"/>',
    bookmark: '<path d="M6.5 4h11v16.5l-5.5-3.6-5.5 3.6z"/>',
    outline: '<path d="M4 6h4M10 6h10M7 12h3M12 12h8M7 18h3M12 18h8M6 6v12"/>',
    duplicate: '<rect x="4" y="7" width="12" height="13" rx="1.5"/><path d="M8 7V4.5h11.5V17H16"/>',
    delete: '<path d="M4.5 6.5h15M9 6.5V4h6v2.5M7 6.5l1 13.5h8l1-13.5M10 10v6M14 10v6"/>',
    page: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12h6M9 15.5h6"/>',
    appearance: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M12 7h4.5M12 11h6M12 15h5M12 19h3.5"/>',
    sounds: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
    form: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>',
    scrollDown: '<path d="M12 4v14m0 0l-4.5-4.5M12 18l4.5-4.5M5 21h14"/>',
    play: '<path d="M8 5l11 7-11 7z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1.6"/>',
    prevTrack: '<path d="M6 5v14"/><path d="M19 5.5L9 12l10 6.5z"/>',
    nextTrack: '<path d="M18 5v14"/><path d="M5 5.5L15 12 5 18.5z"/>',
    agents: '<path d="M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6zM18 16l.8 2.2L21 19l-2.2.8L18 22l-.8-2.2L15 19l2.2-.8z"/>',
    plugins: '<path d="M9 4.5h3v3a1.8 1.8 0 1 0 3.6 0v-3H19v4.4h-2.6a1.8 1.8 0 1 0 0 3.6H19V19h-4.6v-2.6a1.8 1.8 0 1 0-3.6 0V19H5v-4.6h2.6a1.8 1.8 0 1 0 0-3.6H5V5h4z"/>',
    troubleshooting: '<path d="M14.5 6.5a3.5 3.5 0 0 0-4.8 4.4L4 16.6V20h3.4l5.7-5.7a3.5 3.5 0 0 0 4.4-4.8l-2.4 2.4-2-2z"/>',
    general: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M18 6l-1.6 1.6M7.6 16.4L6 18"/>',
    back: '<path d="M14.5 6l-6 6 6 6"/>',
    chev: '<path d="M9.5 6l6 6-6 6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    copy: '<rect x="8" y="8" width="11" height="12" rx="1.5"/><path d="M5 16V4.5h10"/>',
    dot: '<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>',
  };
  function icon(name, size) {
    const inner = IC[name] || IC.page;
    const s = size || 16;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + "</svg>";
  }

  /* ------------------------------------------------------------- constants */
  const MARK_COLORS = [
    { id: "yellow", label: "Yellow", fill: "#ffe066", line: "#e0a800" },
    { id: "green", label: "Green", fill: "#8ce99a", line: "#22a06b" },
    { id: "blue", label: "Blue", fill: "#74c0fc", line: "#1c7ed6" },
    { id: "purple", label: "Purple", fill: "#b197fc", line: "#7048e8" },
    { id: "red", label: "Red", fill: "#ff8787", line: "#e03131" },
    { id: "black", label: "Black", fill: "#495057", line: "#1f2328" },
  ];
  const MARK_LABEL = { yellow: "Yellow", green: "Green", blue: "Blue", purple: "Purple", red: "Red", black: "Black" };
  const DRAW_COLORS = [
    { id: "black", label: "Black", hex: "#1f2328" },
    { id: "yellow", label: "Yellow", hex: "#eab308" },
    { id: "green", label: "Green", hex: "#22a06b" },
    { id: "blue", label: "Blue", hex: "#1c7ed6" },
    { id: "purple", label: "Purple", hex: "#7048e8" },
    { id: "red", label: "Red", hex: "#e03131" },
  ];
  const DRAW_SHAPES = [
    { id: "pen", label: "Pen" },
    { id: "rect", label: "Rectangle" },
    { id: "ellipse", label: "Ellipse" },
    { id: "arrow", label: "Arrow" },
    { id: "line", label: "Line" },
  ];
  const TEXT_FONTS = [
    { id: "sans", label: "Sans serif", css: 'Arial, "Segoe UI", "Noto Sans Arabic", sans-serif' },
    { id: "serif", label: "Serif", css: 'Georgia, "Times New Roman", "Noto Naskh Arabic", serif' },
    { id: "mono", label: "Monospace", css: 'ui-monospace, "Courier New", Consolas, monospace' },
  ];
  const TEXT_SIZES = [
    { id: "s", label: "Small", frac: 0.018 },
    { id: "m", label: "Medium", frac: 0.026 },
    { id: "l", label: "Large", frac: 0.038 },
    { id: "xl", label: "Extra large", frac: 0.054 },
  ];
  const TEXT_COLORS = [
    { label: "Black", hex: "#111111" },
    { label: "Red", hex: "#c92a2a" },
    { label: "Blue", hex: "#1c5ed6" },
    { label: "Green", hex: "#2b8a3e" },
    { label: "Grey", hex: "#6b7280" },
  ];
  const STAMPS = [
    { text: "Approved", color: "#2b8a3e" },
    { text: "Rejected", color: "#c92a2a" },
    { text: "Draft", color: "#b45309" },
    { text: "Final", color: "#1c5ed6" },
    { text: "Confidential", color: "#c92a2a" },
    { text: "Received", color: "#087f5b" },
    { text: "Reviewed", color: "#1c5ed6" },
    { text: "For comment", color: "#7048e8" },
  ];
  const STAMP_COLORS = { Approved: "#2b8a3e", Rejected: "#c92a2a", Draft: "#b45309", Final: "#1c5ed6", Confidential: "#c92a2a", Received: "#087f5b", Reviewed: "#1c5ed6", "For comment": "#7048e8" };
  const THEME_COLORS = [
    { id: "bw", label: "Black and white", hex: "#b8b8bd" },
    { id: "verdigris", label: "Verdigris", hex: "#1f8f77" },
    { id: "harbor", label: "Harbor", hex: "#2f6fb3" },
    { id: "lagoon", label: "Lagoon", hex: "#1a9aa8" },
    { id: "sage", label: "Sage", hex: "#6b8f5e" },
    { id: "lavender", label: "Lavender", hex: "#8b7cd8" },
    { id: "rose", label: "Rose", hex: "#c9587a" },
    { id: "clay", label: "Clay", hex: "#c26a4a" },
    { id: "slate", label: "Slate", hex: "#64748b" },
    { id: "heather", label: "Heather", hex: "#9a6fb5" },
  ];
  const PAGE_APPEARANCES = [
    { id: "follow", label: "Follow app", cls: "pa-follow", glyph: "Aa" },
    { id: "original", label: "Original", cls: "pa-original", glyph: "Aa" },
    { id: "sepia", label: "Sepia", cls: "pa-sepia", glyph: "Aa" },
    { id: "sage", label: "Sage", cls: "pa-sage", glyph: "Aa" },
    { id: "dark", label: "Dark", cls: "pa-dark", glyph: "Aa" },
    { id: "custom", label: "Custom", cls: "pa-custom", glyph: "Aa" },
  ];
  const ZOOM_PRESETS = [50, 75, 100, 125, 150, 200, 400];
  const LAYOUTS = [
    { id: "auto", label: "Auto" },
    { id: "1", label: "1" },
    { id: "2", label: "2" },
    { id: "4", label: "4" },
    { id: "8", label: "8" },
    { id: "16", label: "16" },
  ];
  const OCR_LANGS = [
    { id: "eng", label: "English" },
    { id: "ara", label: "العربية" },
    { id: "eng+ara", label: "Both" },
  ];

  /* Recognize simd vs fallback core files by name. */
  const TESS_CORES = ["tesseract-core-simd-lstm.wasm.js", "tesseract-core-lstm.wasm.js"];

  /* --------------------------------------------------------------- settings */
  const DEFAULT_SETTINGS = {
    appearance: "dark", accent: "verdigris", themeColor: "verdigris",
    pageAppearance: "original", keepImageColors: false, customPaper: "#f4ecd8",
    reopenOnLaunch: true, quitOnCloseLast: false, keepRecent: true, smoothScroll: true,
    arrowNav: true, autoOrientation: true, autoSave: false, sounds: false,
    autoOcr: false, ocrLang: "eng+ara",
    ocrEngine: "tesseract", nuqtaMode: "as-written", nuqtaQuality: "best", autoScrollSpeed: "medium",
    markColor: { highlight: "yellow", underline: "yellow", strike: "red" },
    drawShape: "pen", drawColor: "black",
    textFont: "sans", textSize: "m", textColor: "#111111",
    stamp: "Approved", customStamps: [], activeSig: null, signatures: [],
    layout: "auto", zoomMode: "fit-width", sidebarTab: "pages",
  };
  let settings = loadSettings();
  function loadSettings() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") || {}; } catch (e) { s = {}; }
    const out = Object.assign({}, DEFAULT_SETTINGS, s);
    out.markColor = Object.assign({}, DEFAULT_SETTINGS.markColor, s.markColor || {});
    out.signatures = Array.isArray(s.signatures) ? s.signatures : [];
    out.customStamps = Array.isArray(s.customStamps) ? s.customStamps : [];
    if (!THEME_COLORS.some((c) => c.id === out.accent)) out.accent = "verdigris";
    return out;
  }
  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
  }
  function resolvedTheme() {
    if (settings.appearance === "system") {
      return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return settings.appearance === "light" ? "light" : "dark";
  }
  function resolvedPaper() {
    if (settings.pageAppearance === "follow") return resolvedTheme() === "dark" ? "dark" : "original";
    return settings.pageAppearance;
  }
  function applyAccent() {
    const root = document.documentElement;
    const dark = resolvedTheme() === "dark";
    if (settings.accent === "bw") {
      const hex = dark ? "#f0f0f2" : "#1b1b1e";
      root.style.setProperty("--accent", hex);
      root.style.setProperty("--accent-hover", dark ? "#ffffff" : "#000000");
      root.style.setProperty("--accent-soft", dark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.08)");
      root.style.setProperty("--accent-ink", dark ? "#0b0b0c" : "#ffffff");
    } else {
      const c = THEME_COLORS.find((t) => t.id === settings.accent) || THEME_COLORS[1];
      root.style.setProperty("--accent", c.hex);
      root.style.setProperty("--accent-hover", "color-mix(in srgb, " + c.hex + " 84%, white)");
      root.style.setProperty("--accent-soft", "color-mix(in srgb, " + c.hex + " 18%, transparent)");
      root.style.setProperty("--accent-ink", "#ffffff");
    }
    root.style.setProperty("--custom-paper", settings.customPaper || "#f4ecd8");
  }
  function applyAppearance() {
    const theme = resolvedTheme();
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === "dark" ? "#080808" : "#f4f4f5";
    applyAccent();
    const v = $("viewer");
    if (v) {
      v.dataset.paper = resolvedPaper();
      v.classList.toggle("keep-img", !!settings.keepImageColors);
    }
    if (isNative() && window.WaraqAndroid && window.WaraqAndroid.setStatusBarTheme) {
      try { window.WaraqAndroid.setStatusBarTheme(theme, theme === "dark" ? "#080808" : "#f4f4f5"); } catch (e) {}
    }
  }

  /* ------------------------------------------------------------------ state */
  const state = {
    tabs: [], activeId: null, nextTabId: 1,
    tool: null, gesture: null, editingAnn: null,
    sidebarOpen: false, notesOpen: false, notesTab: "notes", sideTab: settings.sidebarTab || "pages",
    menuOpen: false, popover: null, popoverAnchor: null,
    settingsOpen: false, settingsSection: "general",
    selection: null, selBarTouch: 0, autoSelKey: "",
    search: { open: false, query: "", hits: [], index: -1, busy: false, token: 0, results: [] },
    ocr: { running: false, cancelled: false, worker: null, workerLang: null, workerCreating: null },
    nuqta: { status: null, downloading: false, progress: null, listener: false },
    installPrompt: null, intentInFlight: null, desktopLaunch: false,
    recent: [], db: null, autoOcrTimer: null, autoSaveTimer: null,
    rendering: false, renderAgain: false,
  };
  const viewer = $("viewer");
  const pagesContainer = $("pagesContainer");
  const stage = $("stage");

  function activeTab() { return state.tabs.find((t) => t.id === state.activeId) || null; }
  function currentTab() { return activeTab(); }

  /* ------------------------------------------------------------------ toast */
  let toastTimer = null;
  function toast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }
  W.toast = toast;

  /* ------------------------------------------------------------------ native */
  function isNative() {
    try { return !!(window.WaraqAndroid && window.WaraqAndroid.isNativeApp && window.WaraqAndroid.isNativeApp()); } catch (e) { return false; }
  }
  W.isNative = isNative;
  function isDesktop() {
    try { return !!(window.__TAURI__ && window.__TAURI__.core && typeof window.__TAURI__.core.invoke === "function" && !isNative()); } catch (e) { return false; }
  }
  W.isDesktop = isDesktop;

  /* --------------------------------------------------------------- dialogs */
  let dlgHooks = null;
  const dlgEl = $("dlg");
  dlgEl.addEventListener("cancel", (e) => {
    // default prevented only when we manage the dialog ourselves
    if (dlgHooks) { e.preventDefault(); dlgHooks.cancel(); }
  });
  dlgEl.addEventListener("close", () => { if (dlgHooks && dlgHooks.onClosed) dlgHooks.onClosed(); });
  $("dlgClose").addEventListener("click", () => { if (dlgHooks) dlgHooks.cancel(); });

  function openDialog(opts) {
    return new Promise((resolve) => {
      if (dlgEl.open && dlgHooks) dlgHooks.cancel();
      let done = false;
      const finish = (val) => {
        if (done) return;
        done = true;
        dlgHooks = null;
        if (dlgEl.open) dlgEl.close();
        resolve(val);
      };
      dlgEl.querySelector("#dlgTitle").textContent = opts.title || "";
      $("dlgBody").innerHTML = opts.body || "";
      const foot = $("dlgFoot");
      foot.innerHTML = "";
      const buttons = opts.buttons || [{ label: "Close", kind: "primary" }];
      buttons.forEach((b) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn " + (b.kind || "");
        btn.textContent = b.label;
        if (b.id) btn.id = b.id;
        btn.addEventListener("click", () => {
          const v = b.value !== undefined ? b.value : b.kind === "ghost" ? null : true;
          finish(v);
        });
        foot.appendChild(btn);
      });
      dlgHooks = {
        cancel: () => finish(null),
        onClosed: () => {},
      };
      dlgEl.showModal();
      const firstInput = dlgEl.querySelector("input, select, textarea");
      if (firstInput && opts.focus !== false) {
        try { firstInput.focus({ preventScroll: true }); } catch (e) {}
      }
    });
  }
  // Click on backdrop closes the dialog
  dlgEl.addEventListener("mousedown", (e) => {
    if (e.target === dlgEl && dlgEl.open) {
      const r = dlgEl.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside && dlgHooks) dlgHooks.cancel();
    }
  });
  W.openInfo = function (title, html, buttons) {
    return openDialog({ title, body: html, buttons: buttons || [{ label: "Close", kind: "primary" }] });
  };
  W.openForm = function (opts) {
    return new Promise((resolve) => {
      if (dlgEl.open && dlgHooks) dlgHooks.cancel();
      let done = false;
      const finish = (val) => { if (done) return; done = true; dlgHooks = null; if (dlgEl.open) dlgEl.close(); resolve(val); };
      dlgEl.querySelector("#dlgTitle").textContent = opts.title || "";
      const fields = opts.fields || [];
      let html = "";
      if (opts.intro) html += opts.intro;
      html += '<div class="form">';
      for (const f of fields) {
        const id = "f_" + f.name;
        html += '<div class="form-row"><label class="form-label" for="' + id + '">' + esc(f.label) + "</label>";
        if (f.type === "select") {
          html += '<select id="' + id + '" name="' + esc(f.name) + '">';
          for (const o of f.options || []) {
            const val = Array.isArray(o) ? o[0] : o;
            const lab = Array.isArray(o) ? o[1] : o;
            html += '<option value="' + esc(val) + '"' + (String(val) === String(f.value) ? " selected" : "") + ">" + esc(lab) + "</option>";
          }
          html += "</select>";
        } else if (f.type === "textarea") {
          html += '<textarea id="' + id + '" name="' + esc(f.name) + '" rows="' + (f.rows || 4) + '" placeholder="' + esc(f.placeholder || "") + '">' + esc(f.value || "") + "</textarea>";
        } else if (f.type === "checkbox") {
          html += '<input id="' + id + '" name="' + esc(f.name) + '" type="checkbox" class="form-check"' + (f.value ? " checked" : "") + " />";
        } else if (f.type === "color") {
          html += '<input id="' + id + '" name="' + esc(f.name) + '" type="color" value="' + esc(f.value || "#000000") + '">';
        } else {
          const type = f.type === "number" ? "number" : "text";
          html += '<input id="' + id + '" name="' + esc(f.name) + '" type="' + type + '" value="' + esc(f.value == null ? "" : f.value) + '"';
          if (type === "number") html += ' inputmode="decimal"';
          if (f.min !== undefined) html += ' min="' + esc(f.min) + '"';
          if (f.max !== undefined) html += ' max="' + esc(f.max) + '"';
          if (f.step !== undefined) html += ' step="' + esc(f.step) + '"';
          if (f.placeholder) html += ' placeholder="' + esc(f.placeholder) + '"';
          html += " />";
        }
        if (f.hint) html += '<span class="hint">' + esc(f.hint) + "</span>";
        html += "</div>";
      }
      html += "</div>";
      if (opts.note) html += '<div class="note-warn" style="margin-top:12px">' + esc(opts.note) + "</div>";
      $("dlgBody").innerHTML = html;
      const foot = $("dlgFoot");
      foot.innerHTML = "";
      const collect = () => {
        const out = {};
        for (const f of fields) {
          const el = $("f_" + f.name);
          if (!el) continue;
          out[f.name] = el.type === "checkbox" ? el.checked : el.value;
        }
        return out;
      };
      const submit = () => finish(collect());
      (opts.extraButtons || []).forEach((b) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn " + (b.kind || "ghost");
        btn.textContent = b.label;
        btn.addEventListener("click", () => finish("__" + (b.action || b.label.toLowerCase()) + "__"));
        foot.appendChild(btn);
      });
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn ghost";
      cancelBtn.textContent = opts.cancelLabel || "Cancel";
      cancelBtn.addEventListener("click", () => finish(null));
      foot.appendChild(cancelBtn);
      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = "btn primary";
      okBtn.textContent = opts.submitLabel || "OK";
      okBtn.addEventListener("click", submit);
      foot.appendChild(okBtn);
      dlgHooks = { cancel: () => finish(null), onClosed: () => {} };
      $("dlgBody").addEventListener("keydown", (e) => {
        if (e.key === "Enter" && e.target && e.target.tagName === "INPUT") { e.preventDefault(); submit(); }
      });
      dlgEl.showModal();
      const first = dlgEl.querySelector("input:not([type=color]), select, textarea");
      if (first) { try { first.focus({ preventScroll: true }); if (first.select && first.tagName === "INPUT" && first.type !== "number") first.select(); } catch (e) {} }
    });
  };
  W.closeDialog = function () { if (dlgHooks) dlgHooks.cancel(); };

  /* ----------------------------------------------------------- file pickers */
  function pickFiles(opts) {
    const o = opts || {};
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      if (o.accept) input.accept = o.accept;
      input.multiple = !!o.multiple;
      if (o.capture) input.setAttribute("capture", o.capture === true ? "environment" : o.capture);
      input.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none;";
      document.body.appendChild(input);
      let settled = false;
      const finish = (files) => {
        if (settled) return;
        settled = true;
        setTimeout(() => input.remove(), 1000);
        resolve(files);
      };
      input.addEventListener("change", () => finish(Array.from(input.files || [])));
      input.addEventListener("cancel", () => finish([]));
      input.click();
    });
  }
  W.pickFiles = pickFiles;

  /* -------------------------------------------------------------- popovers */
  function closePopover() {
    if (state.popover) { state.popover.remove(); state.popover = null; }
    if (state.popoverAnchor) { state.popoverAnchor.setAttribute("aria-expanded", "false"); state.popoverAnchor = null; }
  }
  function openPopover(anchor, items, opts) {
    const o = opts || {};
    if (state.popover && state.popoverAnchor === anchor) { closePopover(); return; }
    closePopoverMenu();
    const pop = document.createElement("div");
    pop.className = "popover";
    pop.setAttribute("role", "menu");
    for (const it of items) {
      if (!it) continue;
      if (it.sep) { const s = document.createElement("div"); s.className = "pop-sep"; pop.appendChild(s); continue; }
      if (it.head) { const h = document.createElement("div"); h.className = "pop-head"; h.textContent = it.head; pop.appendChild(h); continue; }
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pop-item" + (it.checked ? " sel" : "");
      b.setAttribute("role", "menuitem");
      let inner = "";
      if (it.swatch) inner += '<span class="sw" style="background:' + esc(it.swatch) + '"></span>';
      else if (it.icon) inner += '<span class="pi">' + icon(it.icon, 15) + "</span>";
      inner += "<span>" + esc(it.label) + "</span>";
      if (it.key) inner += '<span class="pop-key">' + esc(it.key) + "</span>";
      if (it.checked) inner += '<span class="pop-check">' + icon("check", 14) + "</span>";
      b.innerHTML = inner;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        closePopover();
        if (it.onClick) it.onClick();
      });
      pop.appendChild(b);
    }
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    let left = o.align === "right" ? r.right - pw : r.left;
    left = clamp(left, 8, window.innerWidth - pw - 8);
    let top = r.bottom + 6;
    if (top + ph > window.innerHeight - 8) {
      if (r.top - ph - 6 >= 8) top = r.top - ph - 6;
      else top = Math.max(8, window.innerHeight - ph - 8);
    }
    pop.style.left = Math.round(left) + "px";
    pop.style.top = Math.round(top) + "px";
    state.popover = pop;
    state.popoverAnchor = anchor;
    anchor.setAttribute("aria-expanded", "true");
  }
  document.addEventListener("pointerdown", (e) => {
    if (!state.popover) return;
    if (state.popover.contains(e.target)) return;
    if (state.popoverAnchor && state.popoverAnchor.contains(e.target)) return;
    closePopover();
  }, true);
  window.addEventListener("resize", () => { closePopover(); });

  /* ------------------------------------------------------- native delivery */
  function b64(bytes) { return W.bytesToBase64(bytes); }
  function nativeSave(bytes, name, mime) {
    try {
      if (!isNative() || !window.WaraqAndroid.saveBase64) return "";
      return String(window.WaraqAndroid.saveBase64(b64(bytes), name, mime || "application/octet-stream") || "");
    } catch (e) { console.warn("saveBase64 failed", e); return ""; }
  }
  function nativeShare(bytes, name, mime) {
    try {
      if (!isNative()) return false;
      if (window.WaraqAndroid.shareBase64) return !!window.WaraqAndroid.shareBase64(b64(bytes), name, mime || "application/octet-stream");
      if ((!mime || /pdf/.test(mime)) && window.WaraqAndroid.sharePdfBase64) return !!window.WaraqAndroid.sharePdfBase64(b64(bytes), name);
      return false;
    } catch (e) { console.warn("share failed", e); return false; }
  }
  function downloadBytes(bytes, name, mime) {
    try {
      const blob = new Blob([bytes], { type: mime || "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = name; a.rel = "noopener"; a.style.display = "none";
      document.body.appendChild(a); a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 5000);
    } catch (e) { console.warn("Download failed", e); }
  }
  async function webShare(bytes, name, mime) {
    if (!navigator.share || !window.File) return null;
    try {
      const file = new File([bytes], name, { type: mime || "application/octet-stream" });
      if (navigator.canShare && !navigator.canShare({ files: [file] })) return null;
      await navigator.share({ files: [file], title: name });
      return "shared";
    } catch (e) {
      if (e && e.name === "AbortError") return "aborted";
      return null;
    }
  }
  /* Desktop shell: native Save dialog through the Tauri bridge. Returns the saved path,
     false when the user cancels, or "" when the bridge is unavailable or fails. */
  async function desktopSave(bytes, name) {
    try {
      if (!isDesktop()) return "";
      const saved = await window.__TAURI__.core.invoke("save_file", { name, dataBase64: b64(bytes) });
      return saved ? String(saved) : false;
    } catch (e) { console.warn("Desktop save failed", e); return ""; }
  }
  async function shareFile(bytes, name, mime) {
    if (nativeShare(bytes, name, mime)) return "shared";
    if (isDesktop()) {
      const saved = await desktopSave(bytes, name);
      if (saved) return "saved";
      if (saved === false) return null;
      downloadBytes(bytes, name, mime);
      return "downloaded";
    }
    const shared = await webShare(bytes, name, mime);
    if (shared === "shared") return "shared";
    if (shared === "aborted") return null;
    downloadBytes(bytes, name, mime);
    return "downloaded";
  }
  async function deliverFile(bytes, name, mime, opts) {
    const o = opts || {};
    if (isNative()) {
      const saved = nativeSave(bytes, name, mime);
      if (saved) return "saved";
      if (nativeShare(bytes, name, mime)) return "shared";
    }
    if (isDesktop()) {
      const saved = await desktopSave(bytes, name);
      if (saved) return "saved";
      if (saved === false) return null;
      /* The bridge failed: fall through to a normal browser download. */
    }
    if (o.preferShare) {
      const shared = await webShare(bytes, name, mime);
      if (shared === "shared") return "shared";
      if (shared === "aborted") return null;
    }
    downloadBytes(bytes, name, mime);
    return "downloaded";
  }
  W.deliverFile = deliverFile;
  W.shareFile = shareFile;

  /* ------------------------------------------------------------- recent IDB */
  function openDb() {
    return new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(RECENT_DB, 1);
        req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains("pdfs")) db.createObjectStore("pdfs", { keyPath: "id" }); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (e) { reject(e); }
    });
  }
  async function getDb() { if (state.db) return state.db; try { state.db = await openDb(); } catch (e) { state.db = null; } return state.db; }
  function idbWrap(req) { return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); }
  async function loadRecent() {
    state.recent = [];
    if (!settings.keepRecent) { renderRecent(); return; }
    const db = await getDb(); if (!db) { renderRecent(); return; }
    try {
      const all = await idbWrap(db.transaction("pdfs", "readonly").objectStore("pdfs").getAll());
      state.recent = (all || []).filter((r) => r && r.bytes).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 6);
    } catch (e) { state.recent = []; }
    renderRecent();
  }
  async function trimRecent(db) {
    try {
      const all = await idbWrap(db.transaction("pdfs", "readonly").objectStore("pdfs").getAll());
      const sorted = (all || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      for (const rec of sorted.slice(6)) {
        if (rec.id) db.transaction("pdfs", "readwrite").objectStore("pdfs").delete(rec.id);
      }
    } catch (e) {}
  }
  async function rememberRecent(tab) {
    if (!tab || !settings.keepRecent || !tab.bytes || tab.bytes.byteLength > 25 * 1024 * 1024) { renderRecent(); return; }
    const id = (tab.name || "document.pdf") + "::" + tab.bytes.byteLength;
    tab.idbKey = id;
    try {
      const db = await getDb(); if (!db) return;
      const rec = { id, name: tab.name || "document.pdf", size: tab.bytes.byteLength, numPages: tab.numPages, lastPage: tab.currentPage || 1, updatedAt: Date.now(), bytes: tab.bytes.slice(0), bookmarks: (tab.bookmarks || []).slice(0) };
      await idbWrap(db.transaction("pdfs", "readwrite").objectStore("pdfs").put(rec));
      await trimRecent(db);
      await loadRecent();
    } catch (e) { console.warn("Recent save failed", e); }
  }
  async function touchRecent(tab) {
    if (!tab || !tab.idbKey || !settings.keepRecent || !tab.pdf) return;
    try {
      const db = await getDb(); if (!db) return;
      const store = db.transaction("pdfs", "readwrite").objectStore("pdfs");
      const rec = await idbWrap(store.get(tab.idbKey));
      if (!rec) return;
      rec.lastPage = clamp(tab.currentPage || 1, 1, rec.numPages || tab.numPages || 1);
      rec.updatedAt = Date.now();
      rec.bookmarks = (tab.bookmarks || []).slice(0);
      store.put(rec);
    } catch (e) {}
  }
  async function deleteRecent(id) {
    try { const db = await getDb(); if (db) db.transaction("pdfs", "readwrite").objectStore("pdfs").delete(id); } catch (e) {}
    await loadRecent();
  }
  async function clearRecent() {
    try { const db = await getDb(); if (db) db.transaction("pdfs", "readwrite").objectStore("pdfs").clear(); } catch (e) {}
    for (const t of state.tabs) t.idbKey = null;
    state.recent = []; renderRecent();
  }
  function renderRecent() {
    const sec = $("recentSection"), list = $("recentList");
    if (!sec || !list) return;
    if (!settings.keepRecent || !state.recent.length) { sec.hidden = true; list.innerHTML = ""; return; }
    sec.hidden = false;
    list.innerHTML = "";
    for (const rec of state.recent) {
      const card = document.createElement("div"); card.className = "recent-card";
      const open = document.createElement("button"); open.type = "button"; open.className = "recent-open";
      const total = rec.numPages || 1, last = clamp(rec.lastPage || 1, 1, total);
      const mins = Math.max(1, Math.round((rec.size || 0) / 60000));
      open.innerHTML = '<span class="recent-ic">' + icon("page", 16) + '</span><span class="recent-meta"><span class="recent-name"></span><span class="recent-sub"><span>' + total + (total === 1 ? " page" : " pages") + " · " + W.fmtBytes(rec.size) + '</span><span class="recent-prog" style="width:' + Math.max(10, Math.round((last / total) * 56)) + 'px"></span><span>' + Math.round((last / total) * 100) + "%</span></span></span>";
      open.querySelector(".recent-name").textContent = rec.name || "document.pdf";
      open.addEventListener("click", () => openRecent(rec));
      const del = document.createElement("button"); del.type = "button"; del.className = "recent-del"; del.setAttribute("aria-label", "Remove from recent"); del.innerHTML = icon("close", 14);
      del.addEventListener("click", (e) => { e.stopPropagation(); deleteRecent(rec.id); });
      card.append(open, del);
      list.appendChild(card);
    }
  }
  async function openRecent(rec) {
    try {
      const bytes = rec.bytes instanceof Uint8Array ? rec.bytes : new Uint8Array(rec.bytes);
      await openTabFromBytes(bytes, rec.name, { activate: true, page: rec.lastPage || 1, bookmarks: rec.bookmarks || [] });
    } catch (e) { toast(e && e.message ? e.message : "Could not open this document."); }
  }

  /* ------------------------------------------------------------------- tabs */
  function createTabRecord() {
    return {
      id: state.nextTabId++, name: "New tab", empty: true, pdf: null, bytes: null, numPages: 0, pages: [], pageInfo: [],
      annotations: {}, ocr: {}, textByPage: {}, bookmarks: [], currentPage: 1, pendingPage: 1,
      zoomMode: settings.zoomMode || "fit-width", zoom: 1, scale: 0, cols: 1, loaded: false, dirty: false, idbKey: null,
      metaEdits: null, outline: undefined, _sched: null,
    };
  }
  function renderTabs() {
    const strip = $("tabStrip"); if (!strip) return;
    strip.innerHTML = "";
    for (const tab of state.tabs) {
      const active = tab.id === state.activeId;
      const wrap = document.createElement("div");
      wrap.className = "tab" + (active ? " active" : "");
      wrap.setAttribute("role", "tab"); wrap.setAttribute("aria-selected", active ? "true" : "false"); wrap.tabIndex = 0; wrap.dataset.id = String(tab.id);
      wrap.innerHTML = '<span class="tab-ic">' + icon(tab.empty ? "newTab" : "page", 14) + '</span><span class="tab-name"></span>';
      wrap.querySelector(".tab-name").textContent = tab.empty ? "New tab" : (tab.name || "document.pdf");
      if (tab.dirty && !tab.empty) { const d = document.createElement("span"); d.className = "tab-dot"; d.title = "Unsaved markups"; wrap.appendChild(d); }
      const x = document.createElement("button"); x.type = "button"; x.className = "tab-close"; x.setAttribute("aria-label", "Close tab"); x.innerHTML = icon("close", 12);
      x.addEventListener("click", (e) => { e.stopPropagation(); requestCloseTab(tab); });
      wrap.appendChild(x);
      wrap.addEventListener("click", () => { if (tab.id !== state.activeId) activateTab(tab.id); });
      wrap.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activateTab(tab.id); } });
      strip.appendChild(wrap);
    }
    const activeEl = strip.querySelector(".tab.active");
    if (activeEl && activeEl.scrollIntoView) { try { activeEl.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) {} }
  }
  function saveProgress(tab) {
    if (!tab || tab.empty || !tab.pdf) return;
    touchRecent(tab);
  }
  function cleanupDoc(tab) {
    if (!tab) return;
    for (const p of tab.pages || []) {
      p.token++;
      if (p.renderTask) { try { p.renderTask.cancel(); } catch (e) {} p.renderTask = null; }
      if (p.textTask) { try { p.textTask.cancel(); } catch (e) {} }
    }
    clearTimeout(tab._sched);
    if (tab.pdf) { try { tab.pdf.destroy(); } catch (e) {} }
    tab.pdf = null; tab.bytes = null; tab.pages = []; tab.pageInfo = []; tab.annotations = {}; tab.ocr = {}; tab.textByPage = {};
    tab.empty = true; tab.loaded = false; tab.name = "New tab"; tab.idbKey = null; tab.dirty = false; tab.metaEdits = null; tab.outline = undefined;
  }
  function requestCloseTab(tab) {
    if (!tab) return;
    if (!tab.empty && tab.dirty) {
      W.openInfo("Close tab?", "<p><strong>" + esc(tab.name) + "</strong> has unsaved markups. Closing the tab discards them. Save first if you want to keep them.</p>", [
        { label: "Cancel", kind: "ghost" },
        { label: "Close without saving", kind: "danger", value: true },
      ]).then((ok) => { if (ok) closeTabNow(tab); });
      return;
    }
    closeTabNow(tab);
  }
  function closeTabNow(tab) {
    const idx = state.tabs.indexOf(tab);
    if (idx < 0) return;
    if (tts.active && tts.tabId === tab.id) stopReadAloud();
    if (autoScroll.on && autoScroll.tabId === tab.id) stopAutoScroll();
    saveProgress(tab);
    cleanupDoc(tab);
    state.tabs.splice(idx, 1);
    if (!state.tabs.length) {
      if (isNative() && settings.quitOnCloseLast && window.WaraqAndroid && window.WaraqAndroid.exitApp) {
        try { window.WaraqAndroid.exitApp(); return; } catch (e) {}
      }
      if (isDesktop() && settings.quitOnCloseLast) {
        try { window.__TAURI__.core.invoke("exit_app"); return; } catch (e) {}
      }
      const fresh = createTabRecord(); state.tabs.push(fresh);
      activateTab(fresh.id);
      return;
    }
    if (tab.id === state.activeId) {
      const next = state.tabs[clamp(idx, 0, state.tabs.length - 1)];
      activateTab(next.id);
    } else renderTabs();
  }
  function newTab() {
    closeMenu();
    const cur = activeTab();
    if (cur && cur.empty) { $("btnNewTab").focus && $("btnNewTab").blur(); return; }
    const tab = createTabRecord(); state.tabs.push(tab);
    activateTab(tab.id);
  }

  /* ------------------------------------------------------- opening documents */
  function wrapPdfError(err) {
    const name = err && err.name;
    if (name === "PasswordException") return new Error("This PDF is password protected and cannot be opened.");
    if (name === "InvalidPDFException") return new Error("This file is not a valid PDF.");
    if (name === "MissingPDFException") return new Error("The PDF data is missing.");
    return new Error("Could not open this PDF" + (err && err.message ? ": " + String(err.message).slice(0, 80) : "."));
  }
  async function openTabFromBytes(inputBytes, name, opts) {
    const o = opts || {};
    if (!window.pdfjsLib) { toast("Reader library is missing."); throw new Error("pdfjs missing"); }
    const u8 = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes);
    let tab = null, wasEmpty = false;
    if (!o.forceNew) { const cur = activeTab(); if (cur && cur.empty) { tab = cur; wasEmpty = true; } }
    if (!tab) { tab = createTabRecord(); state.tabs.push(tab); }
    try {
      const doc = await window.pdfjsLib.getDocument({
        data: u8.slice(0),
        cMapUrl: PDFJS_BASE + "cmaps/", cMapPacked: true,
        standardFontDataUrl: PDFJS_BASE + "standard_fonts/",
      }).promise;
      tab.pdf = doc; tab.bytes = u8.slice(0); tab.empty = false; tab.loaded = false;
      tab.name = name || "document.pdf"; tab.numPages = doc.numPages;
      tab.annotations = {}; tab.ocr = {}; tab.textByPage = {}; tab.pages = []; tab.pageInfo = [];
      tab.metaEdits = null; tab.bookmarks = Array.isArray(o.bookmarks) ? o.bookmarks.slice(0) : []; tab.outline = undefined;
      tab.currentPage = clamp(parseInt(o.page, 10) || 1, 1, doc.numPages); tab.pendingPage = tab.currentPage;
      tab.zoomMode = "fit-width"; tab.zoom = 1; tab.scale = 0; tab.cols = 1; tab.dirty = false; tab.idbKey = null;
      for (let n = 1; n <= doc.numPages; n++) {
        const pg = await doc.getPage(n);
        const vp = pg.getViewport({ scale: 1 });
        tab.pageInfo.push({ base: vp, width: vp.width, height: vp.height });
      }
      tab.loaded = true;
      renderTabs();
      if (o.activate !== false) activateTab(tab.id); else if (tab.id === state.activeId) activateTab(tab.id);
      await rememberRecent(tab);
      return tab;
    } catch (err) {
      if (tab.pdf) { try { tab.pdf.destroy(); } catch (e) {} }
      if (wasEmpty) {
        cleanupDoc(tab);
      } else {
        const i = state.tabs.indexOf(tab); if (i >= 0) state.tabs.splice(i, 1);
        if (!state.tabs.length) { const fresh = createTabRecord(); state.tabs.push(fresh); state.activeId = fresh.id; }
        renderTabs();
      }
      throw wrapPdfError(err);
    }
  }
  async function replaceActive(bytes, opts) {
    const o = opts || {};
    const tab = activeTab(); if (!tab) return;
    const page = o.page || tab.currentPage || 1;
    const zoomMode = tab.zoomMode, zoom = tab.zoom, name = o.name || tab.name, bookmarks = tab.bookmarks || [];
    await reloadTabDoc(tab, bytes, { name, page, zoomMode, zoom, bookmarks });
    if (o.toast) toast(o.toast);
  }
  async function reloadTabDoc(tab, bytes, opts) {
    const o = opts || {};
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    cleanupDoc(tab);
    tab.bytes = u8.slice(0); tab.name = o.name || tab.name || "document.pdf"; tab.bookmarks = Array.isArray(o.bookmarks) ? o.bookmarks.slice(0) : [];
    let doc;
    try {
      doc = await window.pdfjsLib.getDocument({ data: u8.slice(0), cMapUrl: PDFJS_BASE + "cmaps/", cMapPacked: true, standardFontDataUrl: PDFJS_BASE + "standard_fonts/" }).promise;
    } catch (err) { toast("Could not reload the PDF after the change."); throw wrapPdfError(err); }
    tab.pdf = doc; tab.empty = false; tab.numPages = doc.numPages;
    tab.pages = []; tab.pageInfo = []; tab.annotations = {}; tab.ocr = {}; tab.textByPage = {}; tab.metaEdits = null; tab.outline = undefined;
    tab.currentPage = clamp(o.page || 1, 1, doc.numPages); tab.pendingPage = tab.currentPage;
    tab.zoomMode = o.zoomMode || "fit-width"; tab.zoom = o.zoom || 1; tab.scale = 0; tab.cols = 1; tab.dirty = false; tab.loaded = true;
    for (let n = 1; n <= doc.numPages; n++) { const pg = await doc.getPage(n); const vp = pg.getViewport({ scale: 1 }); tab.pageInfo.push({ base: vp, width: vp.width, height: vp.height }); }
    if (tab.id === state.activeId) {
      activateTab(tab.id);
    } else renderTabs();
    rememberRecent(tab);
  }
  async function openGenerated(bytes, name, opts) {
    const o = opts || {};
    try {
      const cur = activeTab();
      const reuse = cur && cur.empty;
      const tab = await openTabFromBytes(bytes, name, { activate: true, forceNew: !reuse, page: 1 });
      if (o.toast) toast(o.toast);
      return tab;
    } catch (e) { toast(e && e.message ? e.message : "Could not open the new PDF."); return null; }
  }
  W.replaceActive = replaceActive;
  W.openGenerated = openGenerated;

  /* ---------------------------------------------------------- page shells */
  function buildPageShells(tab) {
    tab.pages = [];
    for (let n = 1; n <= tab.numPages; n++) {
      const el = document.createElement("div"); el.className = "page"; el.dataset.page = String(n);
      const canvas = document.createElement("canvas"); canvas.className = "pageCanvas"; canvas.setAttribute("aria-hidden", "true");
      const annLayer = document.createElement("div"); annLayer.className = "annLayer";
      const textLayer = document.createElement("div"); textLayer.className = "textLayer";
      const ocrLayer = document.createElement("div"); ocrLayer.className = "ocrTextLayer"; ocrLayer.hidden = true;
      const hitLayer = document.createElement("div"); hitLayer.className = "hitLayer";
      const chip = document.createElement("button"); chip.type = "button"; chip.className = "ocr-chip"; chip.hidden = true;
      chip.innerHTML = icon("ocr", 14) + "<span>Run OCR</span>";
      const page = { num: n, el, canvas, annLayer, textLayer, ocrLayer, hitLayer, chip, rendered: false, renderedScale: null, renderTask: null, textTask: null, textDivs: [], hasText: null, token: 0, ocr: null, chipWired: true };
      if (tab.ocr[n]) { page.ocr = tab.ocr[n]; page.hasText = true; }
      el.append(canvas, annLayer, textLayer, ocrLayer, hitLayer, chip);
      tab.pages.push(page);
    }
  }

  /* ------------------------------------------------------- layout / sizing */
  function effectiveCols(tab) {
    const w = viewer.clientWidth || window.innerWidth;
    const lay = String(settings.layout || "auto");
    if (lay === "auto") return w >= 1180 ? 2 : 1;
    const want = parseInt(lay, 10) || 1;
    let maxCols = 1;
    if (w >= 1180) maxCols = 8; else if (w >= 860) maxCols = 4; else if (w >= 620) maxCols = 2; else maxCols = 1;
    if (lay === "2" && w >= 480) maxCols = Math.max(maxCols, 2);
    return Math.max(1, Math.min(want, maxCols));
  }
  function captureAnchor(tab) {
    const n = clamp(tab.currentPage || 1, 1, tab.pages.length || 1);
    const p = tab.pages[n - 1]; if (!p) return null;
    const top = p.el.offsetTop, h = p.el.offsetHeight || 1;
    return { num: n, frac: (viewer.scrollTop - top) / h };
  }
  function restoreAnchor(tab, anchor) {
    if (!anchor) return;
    const p = tab.pages[anchor.num - 1]; if (!p) return;
    viewer.scrollTop = Math.max(0, p.el.offsetTop + anchor.frac * (p.el.offsetHeight || 0));
  }
  function invalidatePage(tab, page) {
    page.token++;
    if (page.renderTask) { try { page.renderTask.cancel(); } catch (e) {} page.renderTask = null; }
    if (page.textTask) { try { page.textTask.cancel(); } catch (e) {} page.textTask = null; }
    page.textTask = null;
    page.rendered = false; page.renderedScale = null; page.textDivs = [];
    page.textLayer.innerHTML = "";
    page.hasText = page.ocr ? true : null;
    page.chip.hidden = true;
  }
  function layoutPages(tab, opts) {
    const o = opts || {};
    if (!tab || tab !== activeTab() || !tab.pdf) return;
    const cols = effectiveCols(tab);
    let maxW = 1, maxH = 1;
    for (const pi of tab.pageInfo) { if (pi.base.width > maxW) maxW = pi.base.width; if (pi.base.height > maxH) maxH = pi.base.height; }
    const gap = 10;
    const availW = Math.max(120, viewer.clientWidth - 12 - (cols - 1) * gap);
    const availH = Math.max(120, viewer.clientHeight - 26);
    let scale;
    if (tab.zoomMode === "custom") scale = tab.zoom * PX_PER_PT;
    else if (tab.zoomMode === "fit-page") scale = Math.min(availW / maxW, availH / maxH);
    else scale = availW / maxW;
    scale = clamp(scale, 0.1, tab.zoomMode === "custom" ? 8 : 1.5);
    const anchor = o.keepAnchor === false ? null : captureAnchor(tab);
    tab.scale = scale; tab.cols = cols;
    const colStr = "repeat(" + cols + ", max-content)";
    if (pagesContainer.style.gridTemplateColumns !== colStr) pagesContainer.style.gridTemplateColumns = colStr;
    for (const p of tab.pages) {
      const info = tab.pageInfo[p.num - 1]; if (!info) continue;
      p.el.style.width = (info.base.width * scale).toFixed(2) + "px";
      p.el.style.height = (info.base.height * scale).toFixed(2) + "px";
      p.el.classList.toggle("wide", info.base.width > info.base.height);
      if (p.renderedScale !== null && Math.abs(p.renderedScale - scale) > 0.004) invalidatePage(tab, p);
      if (p.ocr && !p.ocrLayer.hidden) renderOcrLayer(tab, p);
    }
    $("zoomLabel").textContent = Math.round((scale / PX_PER_PT) * 100) + "%";
    if (anchor) restoreAnchor(tab, anchor);
    renderAnnAll(tab);
    renderHits(tab);
    scheduleVisible(tab);
  }
  function setCurrentPage(n) {
    const tab = activeTab(); if (!tab || !tab.pdf) return;
    n = clamp(n, 1, tab.numPages);
    if (tab.currentPage !== n) tab.currentPage = n;
    const lab = $("pageLabel"); if (lab) lab.textContent = n + " / " + tab.numPages;
    updateSidebarActive();
  }
  function jumpToPage(n, opts) {
    const tab = activeTab(); if (!tab || !tab.pdf) return;
    const o = opts || {};
    n = clamp(Math.round(n) || 1, 1, tab.numPages);
    const p = tab.pages[n - 1]; if (!p) return;
    const top = Math.max(0, p.el.offsetTop - 6);
    if (o.smooth) viewer.scrollTo({ top, behavior: settings.smoothScroll ? "smooth" : "auto" });
    else viewer.scrollTop = top;
    setCurrentPage(n);
    if (o.smooth) setTimeout(() => { if (activeTab() === tab) scheduleVisible(tab); }, 360);
    else scheduleVisible(tab);
  }
  W.jumpToPage = jumpToPage;
  W.getCurrentPage = () => { const t = activeTab(); return t && t.pdf ? clamp(t.currentPage || 1, 1, t.numPages) : 1; };
  W.getPageCount = () => { const t = activeTab(); return t && t.pdf ? t.numPages : 0; };
  W.tab = activeTab;

  /* ---------------------------------------------------------- render queue */
  function scheduleVisible(tab) {
    const t = tab || activeTab();
    if (!t || !t.pdf || t !== activeTab()) return;
    clearTimeout(t._sched);
    t._sched = setTimeout(() => { renderVisible(t); }, 45);
  }
  async function renderVisible(tab) {
    if (!tab || tab !== activeTab() || !tab.pdf) return;
    if (state.rendering) { state.renderAgain = true; return; }
    state.rendering = true;
    try {
      const vTop = viewer.scrollTop, vh = viewer.clientHeight, vBot = vTop + vh;
      const margin = vh * 0.85;
      const vc = vTop + vh * 0.45;
      let best = null, bestDist = Infinity;
      for (const p of tab.pages) {
        const top = p.el.offsetTop, h = p.el.offsetHeight;
        const d = Math.abs(top + h / 2 - vc);
        if (d < bestDist) { bestDist = d; best = p; }
      }
      if (best) setCurrentPage(best.num);
      const targets = [];
      for (const p of tab.pages) {
        const top = p.el.offsetTop, h = p.el.offsetHeight, bot = top + h;
        if (top < vBot + margin && bot > vTop - margin) {
          if (!p.rendered || p.renderedScale === null || Math.abs(p.renderedScale - tab.scale) > 0.004) targets.push(p);
        }
      }
      targets.sort((a, b) => Math.abs(a.el.offsetTop - vTop) - Math.abs(b.el.offsetTop - vTop));
      for (const p of targets.slice(0, 8)) {
        if (tab !== activeTab()) break;
        if (p.rendered && p.renderedScale !== null && Math.abs(p.renderedScale - tab.scale) <= 0.004) continue;
        await renderPage(tab, p);
      }
    } finally {
      state.rendering = false;
      if (state.renderAgain) { state.renderAgain = false; scheduleVisible(activeTab()); }
    }
  }
  async function renderPage(tab, page) {
    if (!tab || !tab.pdf || tab !== activeTab()) return;
    const scale = tab.scale;
    const myToken = ++page.token;
    if (page.renderTask) { try { page.renderTask.cancel(); } catch (e) {} page.renderTask = null; }
    let pageProxy;
    try { pageProxy = await tab.pdf.getPage(page.num); } catch (e) { return; }
    if (myToken !== page.token || tab !== activeTab()) return;
    const vp = pageProxy.getViewport({ scale });
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const canvas = page.canvas;
    let ratio = dpr;
    const maxPixels = 14e6;
    if (vp.width * vp.height * ratio * ratio > maxPixels) ratio = Math.sqrt(maxPixels / Math.max(1, vp.width * vp.height));
    canvas.width = Math.max(2, Math.floor(vp.width * ratio));
    canvas.height = Math.max(2, Math.floor(vp.height * ratio));
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const task = pageProxy.render({ canvasContext: ctx, viewport: vp, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : null });
    page.renderTask = task;
    try { await task.promise; } catch (e) {
      if (e && e.name === "RenderingCancelledException") return;
      console.warn("Page render failed", page.num, e); return;
    }
    if (myToken !== page.token || tab !== activeTab()) return;
    page.renderTask = null;
    page.rendered = true; page.renderedScale = scale;
    page.el.classList.add("ready");
    await buildTextLayer(tab, page, pageProxy, vp, myToken);
    if (myToken !== page.token || tab !== activeTab()) return;
    if (tab.ocr[page.num] && !page.ocr) { page.ocr = tab.ocr[page.num]; page.hasText = true; renderOcrLayer(tab, page); }
    page.chip.hidden = !!page.hasText || !!tab.ocr[page.num];
    maybeAutoOcr(tab, page);
  }
  async function buildTextLayer(tab, page, pageProxy, vp, myToken) {
    const layer = page.textLayer;
    layer.innerHTML = "";
    layer.style.setProperty("--scale-factor", String(vp.scale));
    page.textDivs = [];
    let tc;
    try { tc = await pageProxy.getTextContent(); } catch (e) { page.hasText = false; return; }
    if (myToken !== page.token) return;
    const hasAny = (tc.items || []).some((it) => typeof it.str === "string" && it.str.trim().length);
    if (!hasAny) { page.hasText = false; return; }
    try {
      const task = window.pdfjsLib.renderTextLayer({ textContentSource: tc, container: layer, viewport: vp, textDivs: page.textDivs });
      page.textTask = task;
      await (task.promise || task);
      page.textTask = null;
    } catch (e) { console.warn("Text layer failed", e); }
    if (myToken !== page.token) return;
    const end = document.createElement("div"); end.className = "endOfContent"; layer.appendChild(end);
    page.hasText = true;
  }
  function renderOcrLayer(tab, page) {
    const layer = page.ocrLayer;
    const src = page.ocr || tab.ocr[page.num];
    layer.innerHTML = "";
    if (!src || !src.lines || !src.lines.length) { layer.hidden = true; return; }
    const info = tab.pageInfo[page.num - 1];
    const ph = page.el.clientHeight || (info ? info.base.height * tab.scale : 800);
    layer.hidden = false;
    for (const line of src.lines) {
      const span = document.createElement("span");
      span.textContent = line.text;
      span.setAttribute("dir", "auto");
      span.style.left = (line.x * 100).toFixed(3) + "%";
      span.style.top = (line.y * 100).toFixed(3) + "%";
      span.style.width = (line.w * 100).toFixed(3) + "%";
      span.style.height = (line.h * 100).toFixed(3) + "%";
      span.style.fontSize = Math.max(5, line.h * ph * 0.84).toFixed(1) + "px";
      span.dataset.page = String(page.num);
      layer.appendChild(span);
    }
  }
  function renderOcrAll(tab) {
    if (!tab) return;
    for (const p of tab.pages) {
      if (tab.ocr[p.num]) { p.ocr = tab.ocr[p.num]; p.hasText = true; p.chip.hidden = true; renderOcrLayer(tab, p); }
    }
  }

  /* --------------------------------------------------- page text for tools */
  W.loadPageText = async function (tab, num) {
    if (!tab || !tab.pdf) return { text: "", source: "none" };
    const cached = tab.textByPage[num];
    if (cached) return cached;
    let text = "";
    try {
      const pg = await tab.pdf.getPage(num);
      const tc = await pg.getTextContent();
      let out = "";
      for (const it of tc.items || []) { if (typeof it.str !== "string") continue; out += it.str; if (it.hasEOL) out += "\n"; }
      text = out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    } catch (e) {}
    const res = { text, source: text ? "pdf" : "none" };
    if (text) tab.textByPage[num] = res;
    return res;
  };

  /* ------------------------------------------------------------- tab switch */
  function activateTab(id) {
    const tab = state.tabs.find((t) => t.id === id);
    if (!tab) return;
    const prev = activeTab();
    if (prev && prev.id !== id) saveProgress(prev);
    if (tts.active && tts.tabId !== id) stopReadAloud();
    if (autoScroll.on && autoScroll.tabId !== id) stopAutoScroll();
    closeMenu(); closePopover(); closeSidebar(); closeNotes(); hideSelBar(true); clearNativeSelection();
    if (state.search.open) closeSearch(true);
    if (state.gesture) finishGesture(true);
    state.selection = null; state.tool = null; updateToolUi();
    state.activeId = tab.id;
    const hasDoc = !!(tab.pdf && tab.loaded);
    $("startScreen").hidden = hasDoc;
    viewer.hidden = !hasDoc;
    $("toolbar").hidden = !hasDoc;
    renderTabs();
    if (!hasDoc) { pagesContainer.innerHTML = ""; updateToolbarForTab(null); loadRecent(); return; }
    if (!tab.pages.length) buildPageShells(tab);
    pagesContainer.innerHTML = "";
    for (const p of tab.pages) pagesContainer.appendChild(p.el);
    viewer.scrollTop = 0;
    layoutPages(tab, { keepAnchor: false });
    renderAnnAll(tab);
    renderHits(tab);
    renderOcrAll(tab);
    updateToolbarForTab(tab);
    const target = clamp(tab.pendingPage || tab.currentPage || 1, 1, tab.numPages);
    tab.pendingPage = 0;
    requestAnimationFrame(() => {
      if (activeTab() !== tab) return;
      jumpToPage(target);
      updateToolbarForTab(tab);
    });
    if (settings.autoOcr) queueAutoOcrAll(tab);
  }

  /* --------------------------------------------------- annotation rendering */
  const SVG_NS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs) {
    const e = document.createElementNS(SVG_NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function annListFor(tab, num) { return (tab.annotations && tab.annotations[num]) || []; }
  function annKind(a) {
    switch (a.type) {
      case "highlight": return "Highlight";
      case "underline": return "Underline";
      case "strike": return "Strike-through";
      case "redact": return "Redaction";
      case "note": return "Note";
      case "draw": return "Drawing (" + (a.shape || "pen") + ")";
      case "text": return "Text";
      case "signature": return "Signature";
      case "image": return "Image";
      case "stamp": return "Stamp";
      case "measure": return "Measurement";
      default: return a.type || "Markup";
    }
  }
  function annColor(a) {
    const mp = W.markPaint || {};
    if (a.type === "highlight") return (mp[a.color] || mp.yellow || {}).fill || "#ffe066";
    if (a.type === "underline" || a.type === "strike") return (mp[a.color] || mp.yellow || {}).line || "#e0a800";
    if (a.type === "note") return "#f4c84a";
    if (a.type === "redact") return "#222";
    if (a.type === "draw") return ((W.drawPaint || {})[a.color]) || a.color || "#1f2328";
    if (a.type === "stamp" || a.type === "text") return a.color || "#111";
    return "#1f8f77";
  }
  function appendDrawShapes(svg, ann, color) {
    const attrs = { stroke: color, "stroke-width": 2.4, "vector-effect": "non-scaling-stroke", "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" };
    const X = (v) => +(v * 1000).toFixed(2);
    if (ann.shape === "pen") {
      if (ann.points && ann.points.length > 1) svg.appendChild(svgEl("polyline", Object.assign({ points: ann.points.map((p) => X(p[0]) + "," + X(p[1])).join(" ") }, attrs)));
    } else if (ann.shape === "rect") {
      svg.appendChild(svgEl("rect", Object.assign({ x: Math.min(X(ann.x1), X(ann.x2)), y: Math.min(X(ann.y1), X(ann.y2)), width: Math.abs(X(ann.x2 - ann.x1)), height: Math.abs(X(ann.y2 - ann.y1)) }, attrs)));
    } else if (ann.shape === "ellipse") {
      svg.appendChild(svgEl("ellipse", Object.assign({ cx: X((ann.x1 + ann.x2) / 2), cy: X((ann.y1 + ann.y2) / 2), rx: Math.abs(X(ann.x2 - ann.x1)) / 2, ry: Math.abs(X(ann.y2 - ann.y1)) / 2 }, attrs)));
    } else {
      svg.appendChild(svgEl("line", Object.assign({ x1: X(ann.x1), y1: X(ann.y1), x2: X(ann.x2), y2: X(ann.y2) }, attrs)));
      if (ann.shape === "arrow") {
        const ang = Math.atan2(X(ann.y2 - ann.y1), X(ann.x2 - ann.x1));
        const len = 24;
        for (const d of [2.62, -2.62]) svg.appendChild(svgEl("line", Object.assign({ x1: X(ann.x2), y1: X(ann.y2), x2: X(ann.x2) + Math.cos(ang + d) * len, y2: X(ann.y2) + Math.sin(ang + d) * len }, attrs)));
      }
    }
  }
  function buildAnnNodes(ann, ph, pw) {
    const frag = document.createDocumentFragment();
    const pct = (v) => (v * 100).toFixed(3) + "%";
    if (ann.type === "highlight" || ann.type === "underline" || ann.type === "strike" || ann.type === "redact") {
      const mp = (W.markPaint || {})[ann.color] || (W.markPaint || {}).yellow || { fill: "#ffe066", line: "#e0a800" };
      for (const r of ann.rects || []) {
        const d = document.createElement("div");
        d.dataset.annId = ann.id;
        if (ann.type === "highlight") {
          d.className = "ann ann-highlight";
          d.style.cssText = "left:" + pct(r.x) + ";top:" + pct(r.y) + ";width:" + pct(r.w) + ";height:" + pct(r.h) + ";background:" + mp.fill + ";opacity:0.4";
        } else if (ann.type === "redact") {
          d.className = "ann ann-redact";
          d.style.cssText = "left:" + pct(r.x) + ";top:" + pct(r.y) + ";width:" + pct(r.w) + ";height:" + pct(r.h) + ";border-radius:1px";
        } else {
          const isU = ann.type === "underline";
          d.className = "ann " + (isU ? "ann-underline" : "ann-strike");
          d.style.cssText = "left:" + pct(r.x) + ";top:" + pct(r.y + r.h * (isU ? 0.93 : 0.52)) + ";width:" + pct(r.w) + ";height:2px;background:" + mp.line;
        }
        frag.appendChild(d);
      }
    } else if (ann.type === "draw") {
      const svg = svgEl("svg", { class: "ann ann-draw", viewBox: "0 0 1000 1000", preserveAspectRatio: "none" });
      svg.dataset.annId = ann.id;
      appendDrawShapes(svg, ann, annColor(ann));
      frag.appendChild(svg);
    } else if (ann.type === "note") {
      const b = document.createElement("button");
      b.type = "button"; b.dataset.annId = ann.id; b.className = "ann-note"; b.title = "Note";
      b.style.left = "calc(" + pct(ann.x) + " - 13px)"; b.style.top = "calc(" + pct(ann.y) + " - 13px)";
      b.innerHTML = icon("note", 14);
      frag.appendChild(b);
    } else if (ann.type === "text") {
      const d = document.createElement("div"); d.dataset.annId = ann.id; d.className = "ann ann-text";
      const size = Math.max(5, (ann.sizeFrac || 0.026) * ph);
      const fam = (TEXT_FONTS.find((f) => f.id === ann.font) || TEXT_FONTS[0]).css;
      d.style.cssText = "left:" + pct(ann.x) + ";top:" + pct(ann.y) + ";width:" + pct(ann.wFrac || 0.45) + ";font-size:" + size.toFixed(1) + "px;font-family:" + fam + ";color:" + (ann.color || "#111111");
      d.textContent = ann.text || "";
      frag.appendChild(d);
    } else if (ann.type === "stamp") {
      const d = document.createElement("div"); d.dataset.annId = ann.id; d.className = "ann ann-stamp";
      const size = Math.max(6, (ann.hFrac || 0.03) * ph * 0.46);
      d.style.cssText = "left:" + pct(ann.x) + ";top:" + pct(ann.y) + ";width:" + pct(ann.wFrac) + ";height:" + pct(ann.hFrac) + ";color:" + (ann.color || "#c92a2a") + ";font-size:" + size.toFixed(1) + "px";
      d.textContent = ann.text || "";
      frag.appendChild(d);
    } else if (ann.type === "signature" || ann.type === "image") {
      const d = document.createElement("div"); d.dataset.annId = ann.id; d.className = "ann " + (ann.type === "signature" ? "ann-sig" : "ann-image");
      d.style.cssText = "left:" + pct(ann.x) + ";top:" + pct(ann.y) + ";width:" + pct(ann.wFrac) + ";height:" + pct(ann.hFrac);
      const img = document.createElement("img"); img.src = ann.dataUrl; img.alt = ann.type === "signature" ? "Signature" : "Image"; img.draggable = false;
      d.appendChild(img);
      frag.appendChild(d);
    } else if (ann.type === "measure") {
      const svg = svgEl("svg", { class: "ann ann-draw", viewBox: "0 0 1000 1000", preserveAspectRatio: "none" });
      svg.dataset.annId = ann.id;
      const attrs = { stroke: "#1f8f77", "stroke-width": 2.4, "vector-effect": "non-scaling-stroke", "stroke-linecap": "round", fill: "none" };
      svg.appendChild(svgEl("line", Object.assign({ x1: ann.x1 * 1000, y1: ann.y1 * 1000, x2: ann.x2 * 1000, y2: ann.y2 * 1000 }, attrs)));
      frag.appendChild(svg);
      const lab = document.createElement("div"); lab.className = "ann-measure-label"; lab.dataset.annId = ann.id;
      lab.style.left = pct((ann.x1 + ann.x2) / 2); lab.style.top = pct((ann.y1 + ann.y2) / 2);
      lab.textContent = ann.label || "";
      frag.appendChild(lab);
    }
    return frag;
  }
  function renderAnnLayer(tab, page) {
    if (!page) return;
    const layer = page.annLayer;
    layer.innerHTML = "";
    const list = annListFor(tab, page.num);
    if (!list.length) return;
    const info = tab.pageInfo[page.num - 1];
    const pw = page.el.clientWidth || (info ? info.base.width * tab.scale : 600);
    const ph = page.el.clientHeight || (info ? info.base.height * tab.scale : 800);
    for (const ann of list) layer.appendChild(buildAnnNodes(ann, ph, pw));
  }
  function renderAnnAll(tab) {
    if (!tab) return;
    for (const p of tab.pages) renderAnnLayer(tab, p);
  }

  /* -------------------------------------------------------- markup editing */
  function pushAnnotation(tab, num, ann) {
    if (!tab.annotations[num]) tab.annotations[num] = [];
    tab.annotations[num].push(ann);
    renderAnnLayer(tab, tab.pages[num - 1]);
    if (state.notesOpen) renderNotes();
    markDirty(tab);
    playTick();
  }
  function deleteAnn(tab, num, id) {
    const list = annListFor(tab, num);
    const i = list.findIndex((a) => a.id === id);
    if (i < 0) return;
    list.splice(i, 1);
    if (!list.length) delete tab.annotations[num];
    renderAnnLayer(tab, tab.pages[num - 1]);
    if (state.notesOpen) renderNotes();
    markDirty(tab);
  }
  function markDirty(tab) {
    if (!tab || tab.empty) return;
    tab.dirty = true;
    renderTabs();
    scheduleAutoSave(tab);
  }
  W.markDirty = function () { const t = activeTab(); if (t) markDirty(t); };
  function scheduleAutoSave(tab) {
    if (!settings.autoSave || !isNative()) return;
    clearTimeout(state.autoSaveTimer);
    state.autoSaveTimer = setTimeout(async () => {
      const t = activeTab();
      if (!t || !t.pdf || !t.dirty) return;
      if (!W.tabHasAnnotations(t) && !t.metaEdits) return;
      try {
        const bytes = await W.bakeIfNeeded(t);
        nativeSave(bytes, t.name || "document.pdf", "application/pdf");
      } catch (e) { console.warn("Auto-save failed", e); }
    }, 1600);
  }
  async function openAnnEditor(tab, num, id) {
    const ann = findAnn(tab, num, id);
    if (!ann) return;
    if (ann.type === "note") {
      const v = await W.openForm({
        title: "Edit note",
        fields: [{ name: "text", label: "Note", type: "textarea", value: ann.text || "", rows: 4, placeholder: "Write a note…" }],
        submitLabel: "Save",
        extraButtons: [{ label: "Delete note", action: "delete", kind: "danger" }],
      });
      if (v === null) return;
      if (v === "__delete__") { deleteAnn(tab, num, id); toast("Note deleted."); return; }
      ann.text = String(v.text || "").trim();
      renderAnnLayer(tab, tab.pages[num - 1]); if (state.notesOpen) renderNotes(); markDirty(tab);
      toast("Note updated.");
      return;
    }
    if (ann.type === "text" || ann.type === "stamp") {
      const fields = [{ name: "text", label: ann.type === "text" ? "Text" : "Stamp text", type: "textarea", value: ann.text || "", rows: ann.type === "text" ? 3 : 2 }];
      if (ann.type === "text") {
        fields.push({ name: "font", label: "Font", type: "select", value: ann.font || "sans", options: TEXT_FONTS.map((f) => [f.id, f.label]) });
        fields.push({ name: "size", label: "Size", type: "select", value: (TEXT_SIZES.find((s) => Math.abs(s.frac - (ann.sizeFrac || 0.026)) < 0.0015) || TEXT_SIZES[1]).id, options: TEXT_SIZES.map((s) => [s.id, s.label]) });
        const cols = TEXT_COLORS.slice();
        if (!cols.some((c) => c.hex === ann.color)) cols.push({ label: "Custom", hex: ann.color || "#111111" });
        fields.push({ name: "color", label: "Colour", type: "select", value: ann.color || "#111111", options: cols.map((c) => [c.hex, c.label]) });
      }
      const v = await W.openForm({
        title: ann.type === "text" ? "Edit text" : "Edit stamp",
        fields,
        submitLabel: "Save",
        extraButtons: [{ label: "Delete", action: "delete", kind: "danger" }],
      });
      if (v === null) return;
      if (v === "__delete__") { deleteAnn(tab, num, id); toast("Markup deleted."); return; }
      ann.text = String(v.text || "").trim();
      if (!ann.text) { deleteAnn(tab, num, id); toast("Markup deleted."); return; }
      if (ann.type === "text") {
        ann.font = v.font || "sans";
        const ts = TEXT_SIZES.find((s) => s.id === v.size) || TEXT_SIZES[1];
        ann.sizeFrac = ts.frac;
        ann.color = v.color || "#111111";
      } else {
        ann.wFrac = clamp(0.06 + ann.text.length * 0.016, 0.18, 0.42);
      }
      renderAnnLayer(tab, tab.pages[num - 1]); if (state.notesOpen) renderNotes(); markDirty(tab);
      toast("Updated.");
      return;
    }
    const extra = ann.text ? "<dt>Text</dt><dd>" + esc(String(ann.text).slice(0, 400)) + "</dd>" : "";
    const dist = ann.type === "measure" && ann.label ? "<dt>Distance</dt><dd>" + esc(ann.label) + "</dd>" : "";
    const ok = await W.openInfo("Edit markup", '<dl class="kv"><dt>Type</dt><dd>' + esc(annKind(ann)) + "</dd><dt>Page</dt><dd>" + num + "</dd>" + extra + dist + '</dl><p style="margin-top:10px">Delete removes this markup from the page (it is not written into the PDF until you save).</p>', [
      { label: "Close", kind: "ghost" },
      { label: "Delete markup", kind: "danger", value: true },
    ]);
    if (ok) { deleteAnn(tab, num, id); toast("Markup deleted."); }
  }

  /* ------------------------------------------------- notes / markups panel */
  function openNotes(which) {
    const tab = activeTab();
    state.notesOpen = true;
    if (which) state.notesTab = which;
    document.body.classList.add("notes-open");
    $("notesScrim").classList.add("show");
    $("btnNotes").setAttribute("aria-pressed", "true");
    closeSidebar();
    $("npTabNotes").setAttribute("aria-selected", state.notesTab === "notes" ? "true" : "false");
    $("npTabMarkups").setAttribute("aria-selected", state.notesTab === "markups" ? "true" : "false");
    renderNotes();
  }
  function closeNotes() {
    state.notesOpen = false;
    document.body.classList.remove("notes-open");
    $("notesScrim").classList.remove("show");
    $("btnNotes").setAttribute("aria-pressed", "false");
  }
  W.openNotes = function (which) { openNotes(which || "notes"); };
  function renderNotes() {
    const body = $("npBody");
    if (!body) return;
    tabNotesEnsure();
    const tab = activeTab();
    body.innerHTML = "";
    if (!tab || !tab.pdf) { body.innerHTML = '<div class="side-empty">Open a PDF to see notes and markups.</div>'; return; }
    const rows = [];
    for (let n = 1; n <= tab.numPages; n++) {
      for (const a of annListFor(tab, n)) {
        if (state.notesTab === "notes" && a.type !== "note") continue;
        if (state.notesTab === "markups" && a.type === "note") continue;
        rows.push({ n, a });
      }
    }
    if (!rows.length) {
      body.innerHTML = '<div class="side-empty">' + (state.notesTab === "notes" ? "No notes yet. Choose the Note tool and tap a page." : "No markups yet. Select text to highlight it, or use Draw, Add text, Sign or Stamp.") + "</div>";
      return;
    }
    for (const { n, a } of rows) {
      const row = document.createElement("div");
      row.className = "markup-item";
      row.style.cursor = "pointer";
      const sw = document.createElement("span"); sw.className = "markup-swatch"; sw.style.background = annColor(a);
      const meta = document.createElement("div"); meta.className = "markup-meta";
      const kind = document.createElement("div"); kind.className = "markup-kind"; kind.textContent = annKind(a);
      const txt = document.createElement("div"); txt.className = "markup-text";
      let desc = a.text || "";
      if (!desc && a.type === "measure") desc = a.label || "";
      if (!desc) desc = a.type === "signature" ? "Drawn signature" : a.type === "image" ? "Placed image" : a.type === "draw" ? "Freehand " + (a.shape || "drawing") : "Markup";
      txt.textContent = desc;
      const pg = document.createElement("div"); pg.className = "markup-page"; pg.textContent = "Page " + n;
      meta.append(kind, txt, pg);
      const del = document.createElement("button"); del.type = "button"; del.className = "markup-del"; del.setAttribute("aria-label", "Delete markup"); del.innerHTML = icon("close", 13);
      del.addEventListener("click", (e) => { e.stopPropagation(); deleteAnn(tab, n, a.id); toast("Markup deleted."); });
      row.append(sw, meta, del);
      row.addEventListener("click", () => {
        jumpToPage(n);
        if (a.type === "note") openAnnEditor(tab, n, a.id);
      });
      body.appendChild(row);
    }
  }
  function tabNotesEnsure() {
    const tn = $("npTabNotes"), tm = $("npTabMarkups");
    if (tn) tn.setAttribute("aria-selected", state.notesTab === "notes" ? "true" : "false");
    if (tm) tm.setAttribute("aria-selected", state.notesTab === "markups" ? "true" : "false");
  }

  /* -------------------------------------------- selection & action bar */
  function findAnn(tab, num, id) { return annListFor(tab, num).find((a) => a.id === id) || null; }
  async function copyTextToClipboard(text) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; } } catch (e) {}
    try {
      const ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy");
      ta.remove(); return ok;
    } catch (e) { return false; }
  }
  function clearNativeSelection() { try { const s = window.getSelection(); if (s && s.removeAllRanges) s.removeAllRanges(); } catch (e) {} }
  function hideSelBar(clear) {
    const bar = $("selBar");
    if (bar) bar.hidden = true;
    if (clear) state.selection = null;
  }
  let selTimer = null;
  function scheduleSelectionCheck() {
    clearTimeout(selTimer);
    selTimer = setTimeout(checkSelection, 140);
  }
  function checkSelection() {
    if (state.gesture) return;
    if (dlgEl.open || state.settingsOpen || state.menuOpen) { return; }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      if (Date.now() - state.selBarTouch > 450) hideSelBar(false);
      return;
    }
    const range = sel.getRangeAt(0);
    const text = sel.toString().replace(/\s+/g, " ").trim();
    if (!text) { hideSelBar(false); return; }
    let node = range.startContainer;
    if (node && node.nodeType !== 1) node = node.parentElement;
    if (!node || !node.closest) { hideSelBar(false); return; }
    const inLayer = node.closest(".textLayer, .ocrTextLayer");
    const pageEl = node.closest(".page");
    if (!inLayer || !pageEl) { hideSelBar(false); return; }
    const tab = activeTab();
    if (!tab || !tab.pdf) return;
    const pageRect = pageEl.getBoundingClientRect();
    let anchor = null;
    const rects = [];
    const clientRects = Array.from(range.getClientRects());
    for (const r of clientRects) {
      if (r.width < 1 || r.height < 1) continue;
      if (r.bottom < pageRect.top || r.top > pageRect.bottom) continue;
      const x1 = clamp((r.left - pageRect.left) / pageRect.width, 0, 1);
      const y1 = clamp((r.top - pageRect.top) / pageRect.height, 0, 1);
      const x2 = clamp((r.right - pageRect.left) / pageRect.width, 0, 1);
      const y2 = clamp((r.bottom - pageRect.top) / pageRect.height, 0, 1);
      if (x2 - x1 < 0.002 || y2 - y1 < 0.003) continue;
      rects.push({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
      if (!anchor) anchor = { cx: r.left + r.width / 2, top: r.top, bottom: r.bottom };
    }
    if (!rects.length || !anchor) { hideSelBar(false); return; }
    const pageNum = parseInt(pageEl.dataset.page, 10) || 1;
    const selection = { page: pageNum, rects, text: text.slice(0, 5000) };
    state.selection = selection;
    showSelBar(selection, anchor);
  }
  function showSelBar(selection, anchor) {
    const bar = $("selBar");
    const mp = W.markPaint || {};
    const dot = (type) => { const p = mp[settings.markColor[type]] || {}; return type === "highlight" ? p.fill || "#ffe066" : p.line || "#e0a800"; };
    let html =
      '<button type="button" data-sel="highlight"><span class="sel-dot" style="background:' + dot("highlight") + '"></span>Highlight</button>' +
      '<button type="button" data-sel="underline"><span class="sel-dot" style="background:' + dot("underline") + '"></span>Underline</button>' +
      '<button type="button" data-sel="strike"><span class="sel-dot" style="background:' + (mp[settings.markColor.strike] || {}).line + '"></span>Strike</button>';
    if (state.tool === "redact") html += '<button type="button" data-sel="redact"><span class="sel-dot" style="background:#111"></span>Redact</button>';
    html += '<span class="sel-sep"></span><button type="button" data-sel="copy">' + icon("copy", 14) + "Copy</button>";
    bar.innerHTML = html;
    bar.hidden = false;
    const bw = bar.offsetWidth, bh = bar.offsetHeight;
    const cx = clamp(anchor.cx, 8 + bw / 2, Math.max(8 + bw / 2, window.innerWidth - 8 - bw / 2));
    let top, tf;
    if (anchor.top - bh - 12 >= 54) { top = anchor.top - 10; tf = "translate(-50%, -100%)"; }
    else { top = anchor.bottom + 16; tf = "translate(-50%, 0)"; }
    bar.style.left = Math.round(cx) + "px";
    bar.style.top = Math.round(top) + "px";
    bar.style.transform = tf;
  }
  function applyRedactSelection(tab, sel) {
    const ann = { id: uid(), type: "redact", rects: sel.rects.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h })), color: "black", text: sel.text.slice(0, 240) };
    pushAnnotation(tab, sel.page, ann);
    hideSelBar(true); clearNativeSelection(); state.selection = null;
    if (!state.redactWarned) { state.redactWarned = true; toast("Redaction box added. It covers content visually; the text underneath is not removed."); }
  }
  function applySelectionAction(act) {
    const sel = state.selection;
    const tab = activeTab();
    if (!tab || !tab.pdf) return;
    if (act === "copy") {
      const text = sel && sel.text ? sel.text : (window.getSelection() ? window.getSelection().toString() : "");
      if (!text) { toast("Select some text first."); return; }
      copyTextToClipboard(text).then((ok) => toast(ok ? "Copied." : "Could not copy here."));
      hideSelBar(true); clearNativeSelection();
      return;
    }
    if (!sel) { toast("Select some text first."); return; }
    if (act === "redact") { applyRedactSelection(tab, sel); return; }
    if (act === "highlight" || act === "underline" || act === "strike") {
      const ann = { id: uid(), type: act, rects: sel.rects.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h })), color: settings.markColor[act] || "yellow", text: sel.text.slice(0, 500) };
      pushAnnotation(tab, sel.page, ann);
      hideSelBar(true); clearNativeSelection(); state.selection = null;
      toast(act === "highlight" ? "Highlight added." : act === "underline" ? "Underline added." : "Strike-through added.");
    }
  }
  W.applyRedact = function () {
    const tab = activeTab();
    if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
    if (state.selection) { applyRedactSelection(tab, state.selection); return; }
    if (state.tool !== "redact") setTool("redact");
    toast("Drag a box over content, or select text and tap Redact.");
  };
  W.copyPageText = async function () {
    const tab = activeTab();
    if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
    const num = W.getCurrentPage();
    const info = await W.loadPageText(tab, num);
    if (!info.text) { toast("No text on page " + num + ". Run OCR for scanned pages."); return; }
    const ok = await copyTextToClipboard(info.text);
    toast(ok ? "Copied page " + num + (info.source === "ocr" ? " OCR text." : " text.") : "Could not copy here.");
  };
  W.copyAllText = async function () {
    const tab = activeTab();
    if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
    const parts = [];
    for (let n = 1; n <= tab.numPages; n++) {
      const info = await W.loadPageText(tab, n);
      if (info.text) parts.push(info.text);
    }
    if (!parts.length) { toast("No text found. Run OCR for scanned pages."); return; }
    const ok = await copyTextToClipboard(parts.join("\n\n"));
    toast(ok ? "Copied text from " + parts.length + (parts.length === 1 ? " page." : " pages.") : "Could not copy here.");
  };

  /* ------------------------------------------------------ draw / measure */
  function normRect(a, b) {
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
  }
  function measureLabel(tab, pageNum, s, c) {
    const info = tab.pageInfo[pageNum - 1]; if (!info) return "";
    const base = info.base;
    const p1 = base.convertToPdfPoint(s.x * base.width, s.y * base.height);
    const p2 = base.convertToPdfPoint(c.x * base.width, c.y * base.height);
    const pts = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    return (pts / 72).toFixed(2) + " in · " + ((pts / 72) * 2.54).toFixed(1) + " cm";
  }
  function updateGestureVisual(g) {
    const svg = g.temp; if (!svg) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const s = g.start, c = g.cur;
    const color = g.mode === "measure" ? "#1f8f77" : ((W.drawPaint || {})[g.colorKey] || "#1f2328");
    const la = { stroke: color, "stroke-width": 2.4, "vector-effect": "non-scaling-stroke", "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" };
    const X = (v) => v * 1000;
    if (g.mode === "draw" && g.shape === "pen") {
      if (g.points.length > 1) svg.appendChild(svgEl("polyline", Object.assign({ points: g.points.map((p) => X(p[0]).toFixed(1) + "," + X(p[1]).toFixed(1)).join(" ") }, la)));
    } else if (g.mode === "redact") {
      svg.appendChild(svgEl("rect", { x: Math.min(X(s.x), X(c.x)), y: Math.min(X(s.y), X(c.y)), width: Math.abs(X(c.x - s.x)), height: Math.abs(X(c.y - s.y)), fill: "#0a0a0a" }));
    } else if (g.shape === "rect") {
      svg.appendChild(svgEl("rect", Object.assign({ x: Math.min(X(s.x), X(c.x)), y: Math.min(X(s.y), X(c.y)), width: Math.abs(X(c.x - s.x)), height: Math.abs(X(c.y - s.y)) }, la)));
    } else if (g.shape === "ellipse") {
      svg.appendChild(svgEl("ellipse", Object.assign({ cx: X((s.x + c.x) / 2), cy: X((s.y + c.y) / 2), rx: Math.abs(X(c.x - s.x)) / 2, ry: Math.abs(X(c.y - s.y)) / 2 }, la)));
    } else {
      svg.appendChild(svgEl("line", Object.assign({ x1: X(s.x), y1: X(s.y), x2: X(c.x), y2: X(c.y) }, la)));
      if (g.mode === "draw" && g.shape === "arrow") {
        const ang = Math.atan2(X(c.y - s.y), X(c.x - s.x));
        const len = 24;
        for (const d of [2.62, -2.62]) svg.appendChild(svgEl("line", Object.assign({ x1: X(c.x), y1: X(c.y), x2: X(c.x) + Math.cos(ang + d) * len, y2: X(c.y) + Math.sin(ang + d) * len }, la)));
      }
    }
    if (g.mode === "measure" && g.tempLabel) {
      const tab = activeTab();
      if (tab && tab.pdf) {
        g.tempLabel.textContent = measureLabel(tab, g.page, s, c);
        g.tempLabel.style.left = (((s.x + c.x) / 2) * 100).toFixed(2) + "%";
        g.tempLabel.style.top = (((s.y + c.y) / 2) * 100).toFixed(2) + "%";
      }
    }
  }
  function onViewerPointerDown(e) {
    if (!state.tool || (state.tool !== "draw" && state.tool !== "measure" && state.tool !== "redact")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target.closest && e.target.closest(".ocr-chip")) return;
    const pageEl = e.target.closest ? e.target.closest(".page") : null;
    if (!pageEl) return;
    const tab = activeTab();
    if (!tab || !tab.pdf) return;
    if (state.gesture) finishGesture(true);
    const rect = pageEl.getBoundingClientRect();
    const pt = { x: clamp((e.clientX - rect.left) / rect.width, 0, 1), y: clamp((e.clientY - rect.top) / rect.height, 0, 1) };
    const mode = state.tool;
    const shape = mode === "redact" ? "rect" : mode === "measure" ? "line" : settings.drawShape;
    const g = { mode, shape, page: parseInt(pageEl.dataset.page, 10) || 1, pageEl, pointerId: e.pointerId, start: pt, cur: pt, points: [[pt.x, pt.y]], moved: false, colorKey: settings.drawColor, temp: null, tempLabel: null };
    state.gesture = g;
    const layer = pageEl.querySelector(".annLayer");
    if (layer) {
      const svg = svgEl("svg", { class: "ann ann-draw", viewBox: "0 0 1000 1000", preserveAspectRatio: "none" });
      svg.style.zIndex = "6";
      layer.appendChild(svg);
      g.temp = svg;
      if (mode === "measure") {
        const lab = document.createElement("div"); lab.className = "ann-measure-label"; lab.style.zIndex = "7"; layer.appendChild(lab); g.tempLabel = lab;
      }
    }
    try { viewer.setPointerCapture(e.pointerId); } catch (err) {}
    updateGestureVisual(g);
    e.preventDefault();
  }
  function onViewerPointerMove(e) {
    const g = state.gesture;
    if (!g || e.pointerId !== g.pointerId) return;
    const rect = g.pageEl.getBoundingClientRect();
    const x = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const y = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    if (g.mode === "draw" && g.shape === "pen") {
      const last = g.points[g.points.length - 1];
      const dx = x - last[0], dy = y - last[1];
      if (dx * dx + dy * dy > 0.000004) { g.points.push([x, y]); g.moved = true; }
    } else {
      g.cur = { x, y };
      if (Math.abs(x - g.start.x) + Math.abs(y - g.start.y) > 0.004) g.moved = true;
    }
    updateGestureVisual(g);
    if (e.cancelable) e.preventDefault();
  }
  function onViewerPointerUp(e) {
    const g = state.gesture;
    if (!g || (e && e.pointerId !== undefined && e.pointerId !== g.pointerId)) return;
    finishGesture(false);
  }
  function finishGesture(cancel) {
    const g = state.gesture;
    if (!g) return;
    state.gesture = null;
    try { viewer.releasePointerCapture(g.pointerId); } catch (err) {}
    if (g.temp && g.temp.parentNode) g.temp.remove();
    if (g.tempLabel && g.tempLabel.parentNode) g.tempLabel.remove();
    if (cancel) return;
    const tab = activeTab();
    if (!tab || !tab.pdf) return;
    const s = g.start, c = g.cur;
    const r4 = (v) => +v.toFixed(4);
    if (g.mode === "draw") {
      const ann = { id: uid(), type: "draw", shape: g.shape, color: g.colorKey };
      if (g.shape === "pen") {
        if (g.points.length < 2) return;
        ann.points = g.points.map((p) => [r4(p[0]), r4(p[1])]);
      } else {
        if (Math.hypot(c.x - s.x, c.y - s.y) < 0.006) return;
        ann.x1 = r4(s.x); ann.y1 = r4(s.y); ann.x2 = r4(c.x); ann.y2 = r4(c.y);
      }
      pushAnnotation(tab, g.page, ann);
    } else if (g.mode === "redact") {
      const r = normRect(s, c);
      if (r.w < 0.01 || r.h < 0.008) return;
      pushAnnotation(tab, g.page, { id: uid(), type: "redact", rects: [{ x: r4(r.x), y: r4(r.y), w: r4(r.w), h: r4(r.h) }], color: "black", text: "" });
      if (!state.redactWarned) { state.redactWarned = true; toast("Redaction box added. It covers content visually; the text underneath is not removed."); }
    } else if (g.mode === "measure") {
      if (Math.hypot(c.x - s.x, c.y - s.y) < 0.01) return;
      pushAnnotation(tab, g.page, { id: uid(), type: "measure", x1: r4(s.x), y1: r4(s.y), x2: r4(c.x), y2: r4(c.y), label: measureLabel(tab, g.page, s, c) });
    }
  }

  /* ------------------------------------------- placing notes / text / etc. */
  function onPagesClick(e) {
    const tab = activeTab();
    if (!tab || !tab.pdf) return;
    const t = e.target;
    const chip = t.closest ? t.closest(".ocr-chip") : null;
    if (chip) {
      const pageEl = chip.closest(".page");
      if (!pageEl) return;
      e.preventDefault(); e.stopPropagation();
      const num = parseInt(pageEl.dataset.page, 10) || 1;
      if (state.ocr.running) { toast("OCR is already running."); return; }
      runOcrPage(tab, num);
      return;
    }
    const annEl = t.closest ? t.closest("[data-ann-id]") : null;
    if (annEl) {
      const pageEl = annEl.closest(".page");
      if (!pageEl) return;
      const num = parseInt(pageEl.dataset.page, 10) || 1;
      if (state.tool === "edit" || annEl.classList.contains("ann-note")) {
        e.preventDefault();
        openAnnEditor(tab, num, annEl.dataset.annId);
      }
      return;
    }
    if (!state.tool || ["note", "text", "sign", "stamp"].indexOf(state.tool) < 0) return;
    const pageEl = t.closest ? t.closest(".page") : null;
    if (!pageEl) return;
    const num = parseInt(pageEl.dataset.page, 10) || 1;
    const rect = pageEl.getBoundingClientRect();
    const x = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const y = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    if (state.tool === "note") { addNoteAt(tab, num, x, y); return; }
    if (state.tool === "text") { addTextAt(tab, num, x, y); return; }
    if (state.tool === "sign") {
      const sigs = settings.signatures || [];
      const sig = sigs.find((s) => s.id === settings.activeSig) || sigs[0];
      if (!sig) { toast("Create a signature first."); openSigDialog(); return; }
      placeSignatureAt(tab, num, x, y, sig);
      return;
    }
    if (state.tool === "stamp") { placeStampAt(tab, num, x, y); return; }
  }
  function allStamps() {
    const list = STAMPS.slice();
    for (const cs of settings.customStamps || []) { if (cs && cs.text) list.push({ text: cs.text, color: cs.color || STAMP_COLORS[cs.text] || "#c92a2a" }); }
    return list;
  }
  async function addNoteAt(tab, num, x, y) {
    const v = await W.openForm({
      title: "Add note",
      fields: [{ name: "text", label: "Note", type: "textarea", rows: 4, placeholder: "Write a note…" }],
      submitLabel: "Add note",
    });
    if (!v) return;
    const text = String(v.text || "").trim();
    if (!text) { toast("Type the note first."); return; }
    pushAnnotation(tab, num, { id: uid(), type: "note", x: clamp(x, 0.03, 0.97), y: clamp(y, 0.03, 0.97), text, color: "#f4c84a" });
    setTool(null);
    toast("Note added.");
  }
  async function addTextAt(tab, num, x, y, prefill) {
    let text = prefill, opts = null;
    if (prefill == null) {
      opts = await W.openForm({
        title: "Add text",
        fields: [
          { name: "text", label: "Text", type: "textarea", rows: 3, value: "", placeholder: "Type text…" },
          { name: "font", label: "Font", type: "select", value: settings.textFont || "sans", options: TEXT_FONTS.map((f) => [f.id, f.label]) },
          { name: "size", label: "Size", type: "select", value: settings.textSize || "m", options: TEXT_SIZES.map((s) => [s.id, s.label]) },
          { name: "color", label: "Colour", type: "select", value: settings.textColor || "#111111", options: TEXT_COLORS.map((c) => [c.hex, c.label]) },
        ],
        submitLabel: "Add text",
      });
      if (!opts) return;
      text = opts.text;
    }
    text = String(text || "").trim();
    if (!text) { toast("Type some text first."); return; }
    const font = (opts && opts.font) || "sans";
    const ts = TEXT_SIZES.find((s) => s.id === ((opts && opts.size) || "m")) || TEXT_SIZES[1];
    const color = (opts && opts.color) || "#111111";
    const sizeFrac = ts.frac;
    const lines = text.split("\n");
    const maxLen = Math.max.apply(null, lines.map((l) => l.length).concat([1]));
    const wFrac = clamp(0.07 + maxLen * sizeFrac * 0.56, 0.14, 0.82);
    const hFrac = clamp(lines.length * sizeFrac * 1.3, sizeFrac, 0.9);
    const nx = Math.min(clamp(x, 0.02, 0.9), Math.max(0.02, 0.97 - wFrac));
    const ny = Math.min(clamp(y, 0.02, 0.9), Math.max(0.02, 0.98 - hFrac));
    pushAnnotation(tab, num, { id: uid(), type: "text", x: nx, y: ny, wFrac, hFrac, text, font, sizeFrac, color });
    if (prefill == null) { setTool(null); toast("Text added."); } else toast("Pasted as text.");
  }
  W.addTextAt = async function (text, xFrac, yFrac) {
    const tab = activeTab();
    if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
    await addTextAt(tab, W.getCurrentPage(), xFrac, yFrac, String(text).slice(0, 3000));
  };
  function placeSignatureAt(tab, num, x, y) {
    const sig = (settings.signatures || []).find((s) => s.id === settings.activeSig) || (settings.signatures || [])[0];
    if (!sig) { setTool(null); openSigDialog(); return; }
    const aspect = sig.aspect || 3.2;
    const base = tab.pageInfo[num - 1].base;
    const wFrac = 0.3;
    const hFrac = clamp((wFrac * (base.width / base.height)) / aspect, 0.03, 0.28);
    const nx = clamp(x - wFrac / 2, 0.02, 0.98 - wFrac);
    const ny = clamp(y - hFrac / 2, 0.02, 0.98 - hFrac);
    pushAnnotation(tab, num, { id: uid(), type: "signature", dataUrl: sig.dataUrl, x: nx, y: ny, wFrac, hFrac });
    setTool(null);
    toast("Signature placed.");
  }
  function placeStampAt(tab, num, x, y) {
    const st = allStamps().find((s) => s.text === settings.stamp) || allStamps()[0];
    const base = tab.pageInfo[num - 1].base;
    const wFrac = clamp(0.06 + st.text.length * 0.017, 0.18, 0.44);
    const hFrac = clamp((wFrac * (base.width / base.height)) * 0.36, 0.035, 0.14);
    const nx = clamp(x - wFrac / 2, 0.02, 0.98 - wFrac);
    const ny = clamp(y - hFrac / 2, 0.02, 0.98 - hFrac);
    pushAnnotation(tab, num, { id: uid(), type: "stamp", text: st.text, color: st.color, x: nx, y: ny, wFrac, hFrac });
    setTool(null);
    toast("Stamp placed.");
  }
  function applyStampAll() {
    const tab = activeTab();
    if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
    const st = allStamps().find((s) => s.text === settings.stamp);
    if (!st) { toast("Choose a stamp first."); return; }
    for (let n = 1; n <= tab.numPages; n++) {
      const base = tab.pageInfo[n - 1].base;
      const wFrac = clamp(0.06 + st.text.length * 0.017, 0.18, 0.44);
      const hFrac = clamp((wFrac * (base.width / base.height)) * 0.36, 0.035, 0.14);
      pushAnnotation(tab, n, { id: uid(), type: "stamp", text: st.text, color: st.color, x: 0.96 - wFrac, y: 0.95 - hFrac, wFrac, hFrac });
    }
    renderAnnAll(tab);
    toast('"' + st.text + '" stamped on all ' + tab.numPages + (tab.numPages === 1 ? " page." : " pages."));
  }
  function openStampOptions(anchor) {
    const items = [{ head: "Stamp" }];
    for (const st of allStamps()) {
      items.push({ label: st.text, swatch: st.color, checked: settings.stamp === st.text, onClick: () => { settings.stamp = st.text; saveSettings(); setTool("stamp", true); } });
    }
    items.push({ sep: true });
    items.push({ label: "New stamp…", icon: "newTab", onClick: async () => {
      const v = await W.openForm({ title: "New stamp", fields: [{ name: "text", label: "Stamp text", value: "", placeholder: "e.g. PAID" }], submitLabel: "Save stamp" });
      if (!v) return;
      const text = String(v.text || "").trim();
      if (!text) { toast("Type the stamp text."); return; }
      if (!allStamps().some((s) => s.text.toLowerCase() === text.toLowerCase())) settings.customStamps.push({ text, color: "#c92a2a" });
      settings.stamp = text; saveSettings(); setTool("stamp", true); toast('Stamp "' + text + '" ready. Tap a page to place it.');
    } });
    items.push({ label: "Apply to all pages…", icon: "sheets", onClick: () => applyStampAll() });
    openPopover(anchor, items);
  }

  /* ---------------------------------------------------------------- search */
  function pdfRectToNorm(vp, x1, y1, x2, y2) {
    const pts = [[x1, y1], [x2, y1], [x1, y2], [x2, y2]].map((p) => vp.convertToViewportPoint(p[0], p[1]));
    const xs = pts.map((p) => p[0] / vp.width), ys = pts.map((p) => p[1] / vp.height);
    return { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys), w: Math.max.apply(null, xs) - Math.min.apply(null, xs), h: Math.max.apply(null, ys) - Math.min.apply(null, ys) };
  }
  function renderHits(tab) {
    if (!tab || !tab.pages) return;
    const hits = state.search.open ? state.search.hits : [];
    const map = {};
    hits.forEach((h, i) => { (map[h.page] = map[h.page] || []).push([h, i]); });
    for (const p of tab.pages) {
      const layer = p.hitLayer; if (!layer) continue;
      if (layer.firstChild) layer.innerHTML = "";
      const list = map[p.num]; if (!list || !list.length) continue;
      for (const pair of list) {
        const h = pair[0], i = pair[1];
        const d = document.createElement("div");
        d.className = "hit" + (i === state.search.index ? " active" : "");
        d.dataset.hit = String(i);
        d.style.cssText = "left:" + (h.x * 100).toFixed(3) + "%;top:" + (h.y * 100).toFixed(3) + "%;width:" + (Math.max(h.w, 0.004) * 100).toFixed(3) + "%;height:" + (Math.max(h.h, 0.006) * 100).toFixed(3) + "%";
        layer.appendChild(d);
      }
    }
  }
  function updateSearchCount(pending) {
    const s = state.search;
    const el = $("searchCount"); if (!el) return;
    if (!s.open || !s.query) { el.textContent = ""; return; }
    if (pending) { el.textContent = "…"; return; }
    if (!s.hits.length) { el.textContent = s.busy ? "…" : "No matches"; return; }
    el.textContent = (s.index + 1) + " of " + s.hits.length;
  }
  function gotoHit(i) {
    const s = state.search;
    const n = s.hits.length;
    if (!n) { updateSearchCount(); return; }
    s.index = ((i % n) + n) % n;
    const hit = s.hits[s.index];
    const tab = activeTab();
    if (!tab || !tab.pages[hit.page - 1]) return;
    const p = tab.pages[hit.page - 1];
    const y = p.el.offsetTop + (hit.y + hit.h / 2) * p.el.offsetHeight;
    viewer.scrollTop = clamp(y - viewer.clientHeight * 0.42, 0, Math.max(0, viewer.scrollHeight - viewer.clientHeight));
    setCurrentPage(hit.page);
    for (const el of pagesContainer.querySelectorAll(".hit")) el.classList.toggle("active", +el.dataset.hit === s.index);
    updateSearchCount();
    scheduleVisible(tab);
  }
  async function runSearch(q) {
    const tab = activeTab();
    if (!tab || !tab.pdf) return;
    const Q = String(q || "").trim();
    const s = state.search;
    s.query = Q;
    const token = ++s.token;
    if (!Q) { s.hits = []; s.index = -1; s.busy = false; renderHits(tab); updateSearchCount(); return; }
    s.busy = true; s.index = -1;
    const needle = Q.toLocaleLowerCase();
    const hits = [];
    s.hits = []; updateSearchCount(true); renderHits(tab);
    let lastRender = 0;
    for (let n = 1; n <= tab.numPages; n++) {
      if (token !== s.token) return;
      const vp = tab.pageInfo[n - 1].base;
      let pageHits = 0;
      const ocrData = tab.ocr[n];
      let usedOcr = false;
      if (ocrData && ocrData.lines && ocrData.lines.length) {
        usedOcr = true;
        for (const line of ocrData.lines) {
          const lc = String(line.text || "").toLocaleLowerCase();
          if (!lc.includes(needle)) continue;
          let from = 0;
          while (true) {
            const idx = lc.indexOf(needle, from);
            if (idx < 0) break;
            const fx = idx / Math.max(1, lc.length), fw = needle.length / Math.max(1, lc.length);
            hits.push({ page: n, x: line.x + line.w * fx, y: line.y, w: Math.max(0.008, line.w * fw), h: line.h });
            pageHits++; from = idx + Math.max(1, needle.length);
          }
        }
      }
      if (!usedOcr) {
        try {
          const pg = await tab.pdf.getPage(n);
          const tc = await pg.getTextContent();
          if (token !== s.token) return;
          for (const it of tc.items || []) {
            if (typeof it.str !== "string" || !it.str) continue;
            const lc = it.str.toLocaleLowerCase();
            if (!lc.includes(needle)) continue;
            const tr = it.transform || [1, 0, 0, 1, 0, 0];
            const h = Math.hypot(tr[2], tr[3]) || Math.abs(tr[3]) || 12;
            const w = it.width || it.str.length * h * 0.5;
            const len = Math.max(1, lc.length);
            let from = 0;
            while (true) {
              const idx = lc.indexOf(needle, from);
              if (idx < 0) break;
              const x1 = tr[4] + w * (idx / len);
              const x2 = tr[4] + w * ((idx + needle.length) / len);
              const rect = pdfRectToNorm(vp, x1, tr[5] - h * 0.18, x2, tr[5] + h * 0.86);
              hits.push({ page: n, x: rect.x, y: rect.y, w: Math.max(rect.w, 0.004), h: Math.max(rect.h, 0.006) });
              pageHits++; from = idx + Math.max(1, needle.length);
            }
          }
        } catch (e) {}
      }
      if (token !== s.token) return;
      if (pageHits) {
        s.hits = hits.slice();
        updateSearchCount(true);
        const now = Date.now();
        if (now - lastRender > 140) { lastRender = now; renderHits(tab); }
      }
    }
    if (token !== s.token) return;
    s.busy = false; s.hits = hits; s.index = hits.length ? 0 : -1;
    renderHits(tab);
    updateSearchCount();
    if (hits.length) gotoHit(0);
  }
  function openSearch() {
    state.search.open = true;
    $("searchBar").hidden = false;
    $("btnFind").setAttribute("aria-pressed", "true");
    const inp = $("searchInput");
    inp.focus();
    try { inp.select(); } catch (e) {}
    if (inp.value.trim()) runSearch(inp.value);
  }
  function closeSearch(silent) {
    state.search.open = false;
    state.search.token++;
    $("searchBar").hidden = true;
    $("btnFind").setAttribute("aria-pressed", "false");
    if (!silent) { $("searchInput").value = ""; state.search.query = ""; }
    state.search.hits = []; state.search.index = -1; state.search.busy = false;
    renderHits(activeTab()); updateSearchCount();
  }
  function searchStep(dir) {
    const s = state.search;
    if (!s.query) { const v = $("searchInput").value.trim(); if (v) { runSearch(v); return; } }
    if (!s.hits.length) { if (s.query && !s.busy) toast("No matches."); return; }
    gotoHit(s.index + dir);
  }

  /* ------------------------------------------------------------------- OCR */
  function ocrLangLabel(lang) { return lang === "eng" ? "English" : lang === "ara" ? "Arabic" : "English + Arabic"; }
  function setChipBusy(page, busy, tab) {
    if (!page || !page.chip) return;
    page.chip.disabled = !!busy;
    if (busy) { page.chip.hidden = false; page.chip.innerHTML = icon("ocr", 14) + "<span>Reading…</span>"; }
    else {
      page.chip.innerHTML = icon("ocr", 14) + "<span>Run OCR</span>";
      page.chip.hidden = !!(tab && tab.ocr[page.num]);
    }
  }
  async function getOcrWorker() {
    const lang = settings.ocrLang || "eng+ara";
    if (state.ocr.worker && state.ocr.workerLang === lang) return state.ocr.worker;
    if (state.ocr.workerCreating) { try { await state.ocr.workerCreating; } catch (e) {} if (state.ocr.worker && state.ocr.workerLang === lang) return state.ocr.worker; }
    if (state.ocr.worker) { try { await state.ocr.worker.terminate(); } catch (e) {} state.ocr.worker = null; state.ocr.workerLang = null; }
    if (!window.Tesseract) throw new Error("The OCR engine files are missing.");
    let lastErr = null;
    const create = (async () => {
      for (const core of TESS_CORES) {
        try {
          const worker = await window.Tesseract.createWorker(lang, 1, {
            workerPath: TESS_DIR + "worker.min.js",
            workerBlobURL: false,
            corePath: TESS_DIR + core,
            langPath: TESS_BASE,
            logger: (m) => { if (state.ocr.onLog) state.ocr.onLog(m); },
            errorHandler: (e) => console.warn("Tesseract", e),
          });
          state.ocr.worker = worker; state.ocr.workerLang = lang;
          return worker;
        } catch (err) { lastErr = err; console.warn("OCR core failed:", core, err); }
      }
      throw new Error("Could not start the OCR engine" + (lastErr && lastErr.message ? ": " + String(lastErr.message).slice(0, 90) : "."));
    })();
    state.ocr.workerCreating = create;
    try { return await create; } finally { state.ocr.workerCreating = null; }
  }
  function extractOcrLines(data, canvas) {
    const lines = [];
    for (const b of data.blocks || []) {
      for (const para of b.paragraphs || []) {
        for (const line of para.lines || []) {
          const text = String(line.text || "").replace(/\s+/g, " ").trim();
          if (!text || !line.bbox) continue;
          const bb = line.bbox;
          lines.push({
            text,
            x: clamp(bb.x0 / canvas.width, 0, 1), y: clamp(bb.y0 / canvas.height, 0, 1),
            w: clamp((bb.x1 - bb.x0) / canvas.width, 0.005, 1), h: clamp((bb.y1 - bb.y0) / canvas.height, 0.004, 1),
          });
        }
      }
    }
    return lines;
  }
  async function renderPageToCanvas(tab, num, targetWidth) {
    if (!tab || !tab.pdf) return null;
    const pg = await tab.pdf.getPage(num);
    const vp1 = pg.getViewport({ scale: 1 });
    const scale = targetWidth && targetWidth > 0 ? targetWidth / vp1.width : 2;
    const vp = pg.getViewport({ scale });
    const c = document.createElement("canvas");
    c.width = Math.max(2, Math.round(vp.width)); c.height = Math.max(2, Math.round(vp.height));
    const ctx = c.getContext("2d", { alpha: false });
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: ctx, viewport: vp }).promise;
    return c;
  }
  W.renderPageToCanvas = renderPageToCanvas;
  function setOcrProgress(frac, stage) {
    const f = clamp(frac, 0, 1);
    const fill = $("ocrFill"); if (fill) fill.style.width = (f * 100).toFixed(1) + "%";
    const pct = $("ocrPct"); if (pct) pct.textContent = Math.round(f * 100) + "%";
    const tr = $("ocrTrack"); if (tr) tr.setAttribute("aria-valuenow", String(Math.round(f * 100)));
    const st = $("ocrStage"); if (st && stage) st.textContent = stage;
  }
  function setOcrDialogCancel(on) { const b = $("ocrCancel"); if (b) { b.disabled = !on; b.textContent = on ? "Cancel" : "Stopping…"; } }
  function cancelOcr() {
    state.ocr.cancelled = true;
    if (state.ocr.runningBatch) { const st = $("ocrStage"); if (st) st.textContent = "Stopping after this page…"; }
    else if ($("ocrDlg").open) $("ocrDlg").close();
  }
  /* ------------------------------------------------------ Nuqta Arabic OCR */
  function nuqtaAvailable() {
    try { return isDesktop() && !!(window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.event); } catch (e) { return false; }
  }
  function nuqtaInvoke(cmd, args) { return window.__TAURI__.core.invoke(cmd, args || {}); }
  function nuqtaErrText(e) { return String((e && e.message) ? e.message : (e || "Nuqta failed.")); }
  function nuqtaRequested() {
    return nuqtaAvailable() && settings.ocrEngine === "nuqta" && (settings.ocrLang === "ara" || settings.ocrLang === "eng+ara");
  }
  function nuqtaPhaseLabel(phase, file) {
    switch (phase) {
      case "runtime": return "Downloading llama.cpp runtime";
      case "model": return "Downloading Nuqta model (560 MB)";
      case "mmproj": return "Downloading vision encoder (205 MB)";
      case "extract": return "Unpacking llama.cpp runtime";
      case "verify": return "Checking downloaded files";
      case "done": return "Nuqta pack is ready";
      case "error": return "Download failed";
      default: return file || "Preparing download";
    }
  }
  function updateNuqtaUi() {
    const p = state.nuqta.progress; if (!p) return;
    const txt = $("nuqtaProgText"); if (txt) txt.textContent = nuqtaPhaseLabel(p.phase, p.file);
    const pct = clamp(Number(p.percent) || 0, 0, 100);
    const pctEl = $("nuqtaProgPct"); if (pctEl) pctEl.textContent = Math.round(pct) + "%";
    const fill = $("nuqtaProgFill"); if (fill) fill.style.width = pct.toFixed(1) + "%";
    const bytes = $("nuqtaProgBytes"); if (bytes) bytes.textContent = W.fmtBytes(p.overall || 0) + " / " + W.fmtBytes(p.overall_total || 792427762) + " · keep Waraq open";
  }
  async function refreshNuqtaStatus() {
    if (!nuqtaAvailable()) { state.nuqta.status = null; return null; }
    try { state.nuqta.status = await nuqtaInvoke("nuqta_status"); } catch (e) { console.warn("nuqta_status failed", e); state.nuqta.status = null; }
    return state.nuqta.status;
  }
  function refreshNuqtaSection() {
    if (!nuqtaAvailable()) return;
    refreshNuqtaStatus().then(() => {
      if (state.settingsOpen && state.settingsSection === "ocr" && !state.nuqta.downloading) renderSettingsSection();
    });
  }
  async function setupNuqta() {
    if (!nuqtaAvailable() || state.nuqta.listener) return;
    state.nuqta.listener = true;
    try {
      await window.__TAURI__.event.listen("nuqta-pack-progress", (ev) => {
        const p = ev && ev.payload; if (!p) return;
        state.nuqta.progress = p;
        if (p.phase === "done" || p.phase === "error") {
          state.nuqta.downloading = false;
          refreshNuqtaStatus().then(() => { if (state.settingsOpen && state.settingsSection === "ocr") renderSettingsSection(); });
          if (p.phase === "done") toast("Nuqta Arabic OCR pack is ready.");
          else if (p.phase === "error") toast(String(p.file || "Nuqta download failed.").slice(0, 160));
        }
        updateNuqtaUi();
      });
    } catch (e) { console.warn("Nuqta listener failed", e); }
    await refreshNuqtaStatus();
    if (state.settingsOpen && state.settingsSection === "ocr") renderSettingsSection();
  }
  async function nuqtaDownloadPack() {
    if (!nuqtaAvailable()) { toast("Nuqta Arabic OCR is available in the Windows PC app."); return; }
    if (state.nuqta.downloading) { toast("The Nuqta pack is already downloading."); return; }
    state.nuqta.downloading = true;
    state.nuqta.progress = { phase: "start", file: "Starting download", percent: 0, overall: 0, overall_total: 792427762, downloaded: 0, total: 0 };
    if (state.settingsOpen) renderSettingsSection();
    try {
      state.nuqta.status = await nuqtaInvoke("nuqta_download_pack");
      toast("Nuqta Arabic OCR pack installed.");
    } catch (e) { toast(nuqtaErrText(e).slice(0, 180)); }
    state.nuqta.downloading = false;
    await refreshNuqtaStatus();
    if (state.settingsOpen && state.settingsSection === "ocr") renderSettingsSection();
  }
  async function nuqtaLocatePack() {
    if (!nuqtaAvailable()) { toast("Nuqta Arabic OCR is available in the Windows PC app."); return; }
    if (state.nuqta.downloading) { toast("Wait for the download to finish first."); return; }
    try {
      const st = await nuqtaInvoke("nuqta_locate_pack");
      if (st) { state.nuqta.status = st; toast("Nuqta pack folder linked."); }
    } catch (e) { toast(nuqtaErrText(e).slice(0, 160)); }
    if (state.settingsOpen && state.settingsSection === "ocr") renderSettingsSection();
  }
  async function nuqtaRemovePack() {
    if (!nuqtaAvailable()) return;
    const ok = await W.openInfo("Remove Nuqta pack", "<p>Remove the Nuqta model and runtime from this PC? This frees about 760 MB. Tesseract OCR stays available and your documents are not changed.</p>", [{ label: "Cancel", kind: "ghost" }, { label: "Remove", kind: "danger", value: true }]);
    if (!ok) return;
    try { state.nuqta.status = await nuqtaInvoke("nuqta_remove_pack"); state.nuqta.progress = null; toast("Nuqta pack removed."); }
    catch (e) { toast(nuqtaErrText(e).slice(0, 160)); }
    if (state.settingsOpen && state.settingsSection === "ocr") renderSettingsSection();
  }
  async function nuqtaStopEngine() {
    if (!nuqtaAvailable()) return;
    try { await nuqtaInvoke("nuqta_stop"); toast("Nuqta engine stopped."); } catch (e) {}
    await refreshNuqtaStatus();
    if (state.settingsOpen && state.settingsSection === "ocr") renderSettingsSection();
  }
  function mergeNuqtaLines(tessLines, nuqtaText) {
    const rawN = String(nuqtaText || "").replace(/\r/g, "").split(/\n+/).map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
    const text = rawN.join("\n");
    const base = (tessLines || []).filter((l) => l && l.text && String(l.text).trim()).map((l) => Object.assign({}, l));
    if (!base.length) {
      const n = Math.max(1, rawN.length);
      const lh = Math.min(0.05, 0.9 / n);
      return { lines: rawN.map((t, i) => ({ text: t, x: 0.06, y: 0.05 + i * lh, w: 0.88, h: lh * 0.82 })), text };
    }
    if (rawN.length === base.length) {
      base.forEach((l, i) => { l.text = rawN[i]; });
      return { lines: base, text };
    }
    const words = rawN.join(" ").split(/\s+/).filter(Boolean);
    const weights = base.map((l) => Math.max(1, String(l.text).trim().split(/\s+/).length));
    const total = weights.reduce((a, b) => a + b, 0) || 1;
    const out = [];
    let acc = 0, cursor = 0;
    for (let i = 0; i < base.length; i++) {
      acc += weights[i];
      let end = i === base.length - 1 ? words.length : Math.round((acc / total) * words.length);
      end = clamp(end, cursor, words.length);
      const chunk = words.slice(cursor, end).join(" ");
      cursor = end;
      if (chunk) out.push(Object.assign({}, base[i], { text: chunk }));
    }
    if (!out.length) {
      return { lines: base.map((l, i) => Object.assign({}, l, { text: rawN[Math.min(i, rawN.length - 1)] })), text };
    }
    return { lines: out, text };
  }
  async function nuqtaOcrCanvas(canvas) {
    const maxPx = settings.nuqtaQuality === "fast" ? 1200000 : 2400000;
    let src = canvas;
    const area = canvas.width * canvas.height;
    if (area > maxPx * 1.03) {
      const k = Math.sqrt(maxPx / area);
      const c = document.createElement("canvas");
      c.width = Math.max(2, Math.round(canvas.width * k));
      c.height = Math.max(2, Math.round(canvas.height * k));
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, c.width, c.height);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
      ctx.drawImage(canvas, 0, 0, c.width, c.height);
      src = c;
    }
    const dataUrl = src.toDataURL("image/png");
    const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    return await nuqtaInvoke("nuqta_ocr", { imageBase64: b64, mode: settings.nuqtaMode === "bare" ? "bare" : "as-written" });
  }
  async function recognizePageCanvas(tab, num, canvas, silent) {
    const wantNuqta = nuqtaRequested();
    let tess = null, tessErr = null;
    if (window.Tesseract) {
      try {
        const worker = await getOcrWorker();
        if (state.ocr.cancelled) return null;
        const res = await worker.recognize(canvas, {}, { blocks: true, text: true });
        const data = (res && res.data) || {};
        tess = { lines: extractOcrLines(data, canvas), text: String(data.text || "").trim() };
      } catch (e) { tessErr = e; console.warn("Tesseract OCR failed", e); }
    }
    if (!window.Tesseract && !wantNuqta) throw new Error("The OCR engine files are missing.");
    let nuqtaText = null, nuqtaErr = null;
    if (wantNuqta) {
      try {
        if (!silent) toast("Nuqta is reading page " + num + ". This can take a minute on CPU.");
        nuqtaText = await nuqtaOcrCanvas(canvas);
      } catch (e) { nuqtaErr = e; console.warn("Nuqta OCR failed", e); }
      if (state.ocr.cancelled) return null;
    }
    if (nuqtaText) {
      const merged = mergeNuqtaLines(tess ? tess.lines : [], nuqtaText);
      return { lines: merged.lines, text: merged.text, lang: "ara", engine: "nuqta", ts: Date.now() };
    }
    if (wantNuqta && !silent) {
      toast(nuqtaErr ? "Nuqta was not used (" + nuqtaErrText(nuqtaErr).slice(0, 90) + "). Tesseract was used." : "Nuqta was not used. Tesseract was used.");
    }
    if (!tess) throw (tessErr || new Error("The OCR engine files are missing."));
    const lines = tess.lines;
    const fullText = String(tess.text || lines.map((l) => l.text).join("\n")).trim();
    if (!fullText) throw new Error(wantNuqta && nuqtaErr ? "OCR failed: " + nuqtaErrText(nuqtaErr).slice(0, 120) : "No text was recognised on this page.");
    return { lines, text: fullText, lang: settings.ocrLang, ts: Date.now() };
  }
  async function runOcrPage(tab, num, opts) {
    const o = opts || {};
    if (!window.Tesseract && !nuqtaRequested()) { toast("The OCR engine files are missing."); return null; }
    if (state.ocr.running) { if (!o.silent) toast("OCR is already running."); return null; }
    state.ocr.running = true; state.ocr.cancelled = false;
    const page = tab.pages[num - 1];
    if (page) setChipBusy(page, true);
    try {
      const canvas = await renderPageToCanvas(tab, num, 1500);
      if (!canvas) throw new Error("Could not render page " + num + ".");
      if (state.ocr.cancelled) return null;
      const obj = await recognizePageCanvas(tab, num, canvas, !!o.silent);
      if (!obj || state.ocr.cancelled) return null;
      tab.ocr[num] = obj;
      tab.textByPage[num] = { text: fullText, source: "ocr" };
      if (page) { page.ocr = obj; page.hasText = true; page.chip.hidden = true; page.el.classList.add("ocr"); renderOcrLayer(tab, page); }
      renderSidebarIfPages();
      if (state.search.open && state.search.query) runSearch(state.search.query);
      if (!o.silent) toast("Page " + num + " text is ready to select and copy.");
      return obj;
    } catch (err) {
      console.warn("OCR failed", err);
      if (!o.silent) toast(String((err && err.message) || "OCR failed.").slice(0, 140));
      return null;
    } finally {
      state.ocr.running = false;
      if (page) {
        setChipBusy(page, false, tab);
        if (!tab.ocr[page.num] && page.hasText !== true) page.chip.hidden = false;
      }
    }
  }
  async function runOcrAll() {
    const tab = activeTab();
    if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
    if (state.ocr.running) { toast("OCR is already running."); return; }
    if (!window.Tesseract && !nuqtaRequested()) { toast("The OCR engine files are missing."); return; }
    const pending = [];
    for (let n = 1; n <= tab.numPages; n++) {
      if (tab.ocr[n]) continue;
      const info = await W.loadPageText(tab, n);
      if (!info.text) pending.push(n);
    }
    if (!pending.length) { toast("Every page already has text."); return; }
    const dlg = $("ocrDlg");
    const engineLabel = nuqtaRequested() ? "Nuqta Arabic OCR (high accuracy, slower)" : ocrLangLabel(settings.ocrLang);
    $("ocrTitle").textContent = "Recognising text";
    $("ocrMetaText").textContent = pending.length + (pending.length === 1 ? " scanned page" : " scanned pages") + " · " + engineLabel + " · runs offline";
    setOcrProgress(0, "Starting OCR engine");
    state.ocr.cancelled = false; state.ocr.running = true; state.ocr.runningBatch = true;
    setOcrDialogCancel(true);
    dlg.showModal();
    let done = 0, okCount = 0;
    try {
      await getOcrWorker();
      state.ocr.onLog = (m) => {
        if (!m) return;
        let st = m.status || "Working";
        if (st === "recognizing text") st = "Reading page " + (done + 1);
        else if (st === "loading language traineddata") st = "Loading " + ocrLangLabel(settings.ocrLang) + " model";
        else if (st === "initializing api") st = "Starting OCR engine";
        else if (st === "loading tesseract core") st = "Loading OCR engine";
        const sub = clamp(m.progress || 0, 0, 1);
        setOcrProgress((done + sub * 0.9) / pending.length, st);
      };
      for (const num of pending) {
        if (state.ocr.cancelled || !tab.pdf || tab !== activeTab()) break;
        const useNuqta = nuqtaRequested();
        $("ocrMetaText").textContent = "Page " + (done + 1) + " of " + pending.length + " · " + (useNuqta ? "Nuqta Arabic OCR" : ocrLangLabel(settings.ocrLang));
        setOcrProgress(done / pending.length, "Rendering page " + num);
        const page = tab.pages[num - 1];
        if (page) setChipBusy(page, true);
        try {
          const canvas = await renderPageToCanvas(tab, num, 1500);
          if (!canvas) throw new Error("Could not render page " + num + ".");
          if (useNuqta) setOcrProgress((done + 0.15) / pending.length, "Reading page " + num + " with Nuqta (this can take a minute)");
          const obj = await recognizePageCanvas(tab, num, canvas, true);
          if (obj && obj.text) {
            tab.ocr[num] = obj;
            tab.textByPage[num] = { text: obj.text, source: "ocr" };
            if (page) { page.ocr = obj; page.hasText = true; page.chip.hidden = true; page.el.classList.add("ocr"); renderOcrLayer(tab, page); }
            okCount++;
          }
        } catch (err) { console.warn("OCR page " + num + " failed", err); }
        finally { if (page) { setChipBusy(page, false, tab); if (!tab.ocr[page.num] && page.hasText !== true) page.chip.hidden = false; } }
        done++;
        setOcrProgress(done / pending.length, "Finished page " + num);
      }
    } catch (err) {
      console.warn("OCR batch failed", err);
      toast(String((err && err.message) || "OCR failed.").slice(0, 150));
    } finally {
      state.ocr.running = false; state.ocr.runningBatch = false; state.ocr.onLog = null;
      if (dlg.open) dlg.close();
      const cancelled = state.ocr.cancelled;
      setOcrDialogCancel(true);
      if (!cancelled) toast(okCount ? "Recognised " + okCount + (okCount === 1 ? " page." : " pages.") : "No text was recognised.");
      else toast("OCR stopped.");
      renderSidebarIfPages();
      if (state.search.open && state.search.query) runSearch(state.search.query);
    }
  }
  W.runOcrAll = runOcrAll;
  function queueAutoOcrAll(tab) {
    if (!tab || tab._autoOcrTimer) return;
    tab._autoOcrTimer = setTimeout(() => {
      tab._autoOcrTimer = null;
      if (tab === activeTab() && settings.autoOcr && !state.ocr.running) runOcrAll();
    }, 1100);
  }
  function maybeAutoOcr(tab, page) {
    if (!settings.autoOcr || state.ocr.running) return;
    if (page.hasText === false && !tab.ocr[page.num]) queueAutoOcrAll(tab);
  }

  /* ------------------------------------------------------------ read aloud */
  const tts = { active: false, paused: false, sentences: [], idx: 0, page: 1, tabId: null, rate: 1, voiceURI: "", token: 0, timer: 0, warnedNoArabic: false };
  function ttsSupported() { return typeof window.speechSynthesis !== "undefined" && typeof window.SpeechSynthesisUtterance !== "undefined"; }
  function isArabicText(s) { return /[\u0600-\u06FF]/.test(s || ""); }
  function splitForSpeech(text) {
    const clean = String(text || "").replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    if (!clean) return [];
    const parts = clean.split(/(?<=[.!?؟؛۔])\s+|\n+/);
    const out = [];
    for (const raw of parts) {
      let s = raw.replace(/\s+/g, " ").trim();
      if (!s) continue;
      while (s.length > 260) {
        let cut = -1;
        for (const ch of ["،", ",", "؛", ";", ":"]) {
          const p = s.lastIndexOf(ch, 240);
          if (p > 60 && p > cut) cut = p;
        }
        if (cut < 0) cut = s.lastIndexOf(" ", 240);
        if (cut < 40) cut = 240;
        out.push(s.slice(0, cut + 1).trim());
        s = s.slice(cut + 1).trim();
      }
      if (s) out.push(s);
    }
    return out;
  }
  function ttsVoiceList() { if (!ttsSupported()) return []; try { return window.speechSynthesis.getVoices() || []; } catch (e) { return []; } }
  function populateTtsVoices() {
    const sel = $("ttsVoice"); if (!sel) return;
    const voices = ttsVoiceList();
    sel.innerHTML = "";
    const auto = document.createElement("option"); auto.value = ""; auto.textContent = "Auto voice"; sel.appendChild(auto);
    const sorted = voices.slice().sort((a, b) => String(a.lang || "").localeCompare(String(b.lang || "")) || String(a.name || "").localeCompare(String(b.name || "")));
    for (const v of sorted) {
      const o = document.createElement("option");
      o.value = v.voiceURI || v.name || "";
      o.textContent = (v.name || "Voice") + " (" + (v.lang || "?") + ")";
      sel.appendChild(o);
    }
    if (tts.voiceURI && Array.from(sel.options).some((o) => o.value === tts.voiceURI)) sel.value = tts.voiceURI;
  }
  function pickTtsVoice(text) {
    const voices = ttsVoiceList();
    if (tts.voiceURI) { const v = voices.find((x) => (x.voiceURI || x.name || "") === tts.voiceURI); if (v) return v; }
    const ar = voices.find((v) => /^ar/i.test(v.lang || ""));
    const en = voices.find((v) => /^en/i.test(v.lang || ""));
    return isArabicText(text) ? (ar || null) : (en || null);
  }
  function setTtsNow(text) { const n = $("ttsNow"); if (n) n.textContent = text || ""; }
  function updateTtsUi() {
    const bar = $("ttsBar"); if (!bar) return;
    bar.hidden = !tts.active;
    document.body.classList.toggle("tts-on", tts.active);
    const tab = activeTab();
    const title = $("ttsTitle"), play = $("ttsPlay");
    if (title) title.textContent = "Read aloud" + (tab && tts.active ? " · page " + tts.page + " of " + tab.numPages : "");
    if (play) {
      play.setAttribute("aria-label", tts.paused ? "Resume reading" : "Pause reading");
      play.title = tts.paused ? "Resume" : "Pause";
      play.innerHTML = icon(tts.paused ? "play" : "pause", 16);
    }
    if (tts.active) setTtsNow(tts.paused ? "Paused" : (tts.sentences[tts.idx] || ""));
  }
  function ttsSpeakCurrent() {
    if (!tts.active) return;
    if (!ttsSupported()) { toast("Read aloud is not available here."); stopReadAloud(); return; }
    const text = tts.sentences[tts.idx];
    if (!text) { ttsAdvancePage(); return; }
    const token = ++tts.token;
    const u = new SpeechSynthesisUtterance(text);
    const isAr = isArabicText(text);
    const v = pickTtsVoice(text);
    if (v) { u.voice = v; u.lang = v.lang || (isAr ? "ar-SA" : "en-US"); }
    else u.lang = isAr ? "ar-SA" : "en-US";
    if (isAr && !tts.warnedNoArabic) {
      const voices = ttsVoiceList();
      if (voices.length && !voices.some((x) => /^ar/i.test(x.lang || ""))) {
        tts.warnedNoArabic = true;
        toast("No Arabic voice is installed. Add one in Windows Settings › Time & language › Speech for the best sound.");
      }
    }
    u.rate = clamp(tts.rate, 0.5, 2); u.pitch = 1; u.volume = 1;
    u.onstart = () => { if (tts.active && token === tts.token) { tts.paused = false; updateTtsUi(); } };
    u.onend = () => {
      if (!tts.active || token !== tts.token) return;
      tts.idx++;
      if (tts.idx >= tts.sentences.length) ttsAdvancePage();
      else ttsSpeakCurrent();
    };
    u.onerror = (ev) => {
      if (!tts.active || token !== tts.token) return;
      const err = ev && ev.error;
      if (err === "interrupted" || err === "canceled") return;
      console.warn("Speech error", err);
      if (!tts._errToast) { tts._errToast = true; toast("Read aloud could not use a speech voice. Try another voice in the bar."); }
      tts.paused = false; updateTtsUi();
    };
    tts.paused = false;
    updateTtsUi();
    try { window.speechSynthesis.cancel(); } catch (e) {}
    clearTimeout(tts.timer);
    tts.timer = setTimeout(() => {
      if (!tts.active || token !== tts.token) return;
      try { window.speechSynthesis.speak(u); } catch (e) { toast("Read aloud failed: " + ((e && e.message) || e)); stopReadAloud(); }
    }, 40);
  }
  async function ttsTextForPage(tab, num) {
    try { const info = await W.loadPageText(tab, num); if (info && info.text) return info.text; } catch (e) {}
    const ocr = tab.ocr && tab.ocr[num];
    return ocr && ocr.text ? ocr.text : "";
  }
  function ttsBeginPage(tab, num, text) {
    tts.page = num; tts.idx = 0;
    tts.sentences = splitForSpeech(text);
    if (!tts.sentences.length) { ttsAdvancePage(); return; }
    updateTtsUi();
    ttsSpeakCurrent();
  }
  async function startReadAloud() {
    const tab = activeTab(); if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
    if (!ttsSupported()) { toast("Read aloud is not available in this browser."); return; }
    if (autoScroll.on) stopAutoScroll();
    const start = clamp(tab.currentPage || 1, 1, tab.numPages);
    tts.active = true; tts.paused = false; tts.tabId = tab.id; tts.page = start; tts.sentences = []; tts.idx = 0; tts.token++;
    tts._errToast = false;
    populateTtsVoices();
    updateTtsUi();
    setTtsNow("Looking for text…");
    const token = tts.token;
    for (let n = start; n <= tab.numPages; n++) {
      const text = await ttsTextForPage(tab, n);
      if (!tts.active || token !== tts.token || activeTab() !== tab) return;
      if (text && splitForSpeech(text).length) {
        if (n !== start) jumpToPage(n, { smooth: false });
        ttsBeginPage(tab, n, text);
        return;
      }
    }
    toast(start === tab.numPages ? "No text on this page. Run OCR for scanned pages first." : "No text was found on this page or the next pages. Run OCR for scanned pages first.");
    stopReadAloud();
  }
  async function ttsAdvancePage() {
    if (!tts.active) return;
    const tab = activeTab();
    if (!tab || tab.id !== tts.tabId) { stopReadAloud(); return; }
    const token = ++tts.token;
    setTtsNow("Finding next page…");
    for (let n = tts.page + 1; n <= tab.numPages; n++) {
      const text = await ttsTextForPage(tab, n);
      if (!tts.active || token !== tts.token) return;
      const sentences = splitForSpeech(text);
      if (sentences.length) {
        jumpToPage(n, { smooth: false });
        tts.page = n; tts.idx = 0; tts.sentences = sentences;
        updateTtsUi();
        ttsSpeakCurrent();
        return;
      }
    }
    stopReadAloud();
    toast("Finished reading.");
  }
  function stopReadAloud() {
    tts.active = false; tts.paused = false; tts.token++;
    clearTimeout(tts.timer); tts.timer = 0;
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    tts.sentences = []; tts.idx = 0;
    updateTtsUi();
  }
  function toggleReadAloud() { if (tts.active) stopReadAloud(); else startReadAloud(); }
  function ttsPauseResume() {
    if (!tts.active || !ttsSupported()) return;
    try {
      if (tts.paused) { window.speechSynthesis.resume(); tts.paused = false; }
      else if (window.speechSynthesis.speaking) { window.speechSynthesis.pause(); tts.paused = true; }
      else { tts.paused = false; ttsSpeakCurrent(); }
    } catch (e) {}
    updateTtsUi();
  }
  function ttsSeek(dir) {
    if (!tts.active) return;
    if (tts.paused) { try { window.speechSynthesis.resume(); } catch (e) {} tts.paused = false; }
    const n = tts.idx + dir;
    if (n < 0) { toast("Already at the start of this page."); return; }
    if (n >= tts.sentences.length) { tts.idx = tts.sentences.length; ttsAdvancePage(); return; }
    tts.idx = n;
    ttsSpeakCurrent();
  }
  function initTts() {
    if (!ttsSupported()) return;
    populateTtsVoices();
    try { window.speechSynthesis.addEventListener("voiceschanged", populateTtsVoices); } catch (e) {
      try { window.speechSynthesis.onvoiceschanged = populateTtsVoices; } catch (e2) {}
    }
    const play = $("ttsPlay"); if (play) play.addEventListener("click", ttsPauseResume);
    const stop = $("ttsStop"); if (stop) stop.addEventListener("click", stopReadAloud);
    const prev = $("ttsPrev"); if (prev) prev.addEventListener("click", () => ttsSeek(-1));
    const next = $("ttsNext"); if (next) next.addEventListener("click", () => ttsSeek(1));
    const rate = $("ttsRate"); if (rate) rate.addEventListener("change", () => {
      tts.rate = parseFloat(rate.value) || 1;
      if (tts.active) ttsSpeakCurrent();
    });
    const voice = $("ttsVoice"); if (voice) voice.addEventListener("change", () => {
      tts.voiceURI = voice.value;
      if (tts.active) ttsSpeakCurrent();
    });
  }

  /* ------------------------------------------------------------ auto-scroll */
  const autoScroll = { on: false, raf: 0, last: 0, tabId: null, pos: 0 };
  const AUTOSCROLL_SPEEDS = { slow: 22, medium: 45, fast: 85 };
  function autoScrollSpeed() { return AUTOSCROLL_SPEEDS[settings.autoScrollSpeed] || 45; }
  function autoScrollStep(ts) {
    if (!autoScroll.on) return;
    const tab = activeTab();
    if (!tab || tab.id !== autoScroll.tabId) { stopAutoScroll(); return; }
    if (!autoScroll.last) { autoScroll.last = ts; autoScroll.pos = viewer.scrollTop; }
    const dt = Math.min(0.1, Math.max(0, (ts - autoScroll.last) / 1000));
    autoScroll.last = ts;
    const max = Math.max(0, viewer.scrollHeight - viewer.clientHeight);
    autoScroll.pos = Math.min(max, autoScroll.pos + autoScrollSpeed() * dt);
    viewer.scrollTop = autoScroll.pos;
    if (autoScroll.pos >= max - 0.5) {
      stopAutoScroll();
      toast("Reached the end of the document.");
      return;
    }
    autoScroll.raf = requestAnimationFrame(autoScrollStep);
  }
  function stopAutoScroll() {
    if (autoScroll.raf) cancelAnimationFrame(autoScroll.raf);
    autoScroll.raf = 0; autoScroll.on = false; autoScroll.last = 0; autoScroll.pos = 0;
  }
  function startAutoScroll() {
    const tab = activeTab(); if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
    const max = viewer.scrollHeight - viewer.clientHeight;
    if (max <= 1) { toast("This page fits on the screen. Nothing to scroll."); return; }
    if (tts.active) stopReadAloud();
    autoScroll.on = true; autoScroll.last = 0; autoScroll.tabId = tab.id; autoScroll.pos = viewer.scrollTop;
    cancelAnimationFrame(autoScroll.raf);
    autoScroll.raf = requestAnimationFrame(autoScrollStep);
    const label = settings.autoScrollSpeed === "slow" ? "slow" : settings.autoScrollSpeed === "fast" ? "fast" : "medium";
    toast("Auto-scroll on (" + label + "). Scroll or press Esc to stop.");
  }
  function toggleAutoScroll() { if (!autoScroll.on) startAutoScroll(); else { stopAutoScroll(); toast("Auto-scroll off."); } }

  /* -------------------------------------------------------- signature pad */
  const SIG_FONTS = {
    cursive: { style: "italic", weight: "600", family: '"Segoe Script", "Brush Script MT", "Lucida Handwriting", cursive' },
    serif: { style: "italic", weight: "600", family: 'Georgia, "Times New Roman", serif' },
    sans: { style: "normal", weight: "600", family: '"Segoe UI", Arial, sans-serif' },
  };
  const sigState = { dpr: 1, strokes: [], drawing: false, pointerId: null, mode: "draw", imageDataUrl: null, imageAspect: 3, typeFont: "cursive", typeDataUrl: null, typeAspect: 3 };
  function sigFontCss(size) {
    const f = SIG_FONTS[sigState.typeFont] || SIG_FONTS.cursive;
    return f.style + " " + f.weight + " " + size + "px " + f.family;
  }
  function measureSigText(text, size) {
    const c = document.createElement("canvas").getContext("2d");
    c.font = sigFontCss(size);
    return c.measureText(text).width;
  }
  function setSigMode(mode) {
    sigState.mode = mode === "type" || mode === "image" ? mode : "draw";
    const dlg = $("sigDlg"); if (!dlg) return;
    dlg.querySelectorAll("[data-sigtab]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.sigtab === sigState.mode ? "true" : "false"));
    dlg.querySelectorAll("[data-sigpane]").forEach((p) => { p.hidden = p.dataset.sigpane !== sigState.mode; });
    const hint = $("sigHint");
    if (hint) hint.textContent = sigState.mode === "draw" ? "Sign below with your finger, mouse or a stylus." : sigState.mode === "type" ? "Type your name and choose a style. The signature is drawn on this device." : "Choose a PNG or JPEG image of your signature. Near-white background is removed automatically.";
    const clearBtn = $("sigClear");
    if (clearBtn) clearBtn.textContent = sigState.mode === "draw" ? "Clear" : sigState.mode === "type" ? "Clear name" : "Remove image";
    const saveBtn = $("sigSave"); if (saveBtn) saveBtn.textContent = sigState.mode === "draw" ? "Use signature" : "Save signature";
    if (sigState.mode === "draw") requestAnimationFrame(setupSigCanvas);
    if (sigState.mode === "type") renderTypedSignature();
  }
  function openSigDialog() {
    const dlg = $("sigDlg");
    sigState.strokes = []; sigState.drawing = false; sigState.pointerId = null;
    sigState.imageDataUrl = null; sigState.imageAspect = 3;
    sigState.typeFont = "cursive"; sigState.typeDataUrl = null; sigState.typeAspect = 3;
    const nameEl = $("sigTypeName"); if (nameEl) nameEl.value = "";
    const fontEl = $("sigTypeFont"); if (fontEl) fontEl.value = "cursive";
    const prev = $("sigImagePreview"); if (prev) { prev.hidden = true; prev.removeAttribute("src"); }
    setSigMode("draw");
    dlg.showModal();
    requestAnimationFrame(setupSigCanvas);
  }
  function closeSigDialog() { const dlg = $("sigDlg"); if (dlg.open) dlg.close(); }
  function setupSigCanvas() {
    const canvas = $("sigCanvas"); if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(20, Math.round((r.width || 320) * dpr));
    canvas.height = Math.max(20, Math.round((r.height || 190) * dpr));
    sigState.dpr = dpr; sigState.strokes = []; sigState.drawing = false;
    paintSigCanvas();
  }
  function paintSigCanvas() {
    const canvas = $("sigCanvas"); if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const d = sigState.dpr;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.strokeStyle = "rgba(0,0,0,0.14)"; ctx.lineWidth = d;
    ctx.setLineDash([4 * d, 4 * d]);
    ctx.beginPath(); ctx.moveTo(16 * d, canvas.height - 34 * d); ctx.lineTo(canvas.width - 16 * d, canvas.height - 34 * d); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = "#101010"; ctx.fillStyle = "#101010"; ctx.lineWidth = 2.6 * d; ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const st of sigState.strokes) {
      if (!st.length) continue;
      if (st.length === 1) {
        ctx.beginPath(); ctx.arc(st[0].x * d, st[0].y * d, 1.3 * d, 0, Math.PI * 2); ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(st[0].x * d, st[0].y * d);
      for (let i = 1; i < st.length - 1; i++) {
        const mx = ((st[i].x + st[i + 1].x) / 2) * d, my = ((st[i].y + st[i + 1].y) / 2) * d;
        ctx.quadraticCurveTo(st[i].x * d, st[i].y * d, mx, my);
      }
      const last = st[st.length - 1];
      ctx.lineTo(last.x * d, last.y * d);
      ctx.stroke();
    }
  }
  function onSigDown(e) {
    const dlg = $("sigDlg"); if (!dlg.open) return;
    const canvas = $("sigCanvas"); const r = canvas.getBoundingClientRect();
    const pt = { x: e.clientX - r.left, y: e.clientY - r.top };
    sigState.strokes.push([pt]);
    sigState.drawing = true; sigState.pointerId = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    paintSigCanvas();
    e.preventDefault();
  }
  function onSigMove(e) {
    if (!sigState.drawing || e.pointerId !== sigState.pointerId) return;
    const canvas = $("sigCanvas"); const r = canvas.getBoundingClientRect();
    const pt = { x: e.clientX - r.left, y: e.clientY - r.top };
    const st = sigState.strokes[sigState.strokes.length - 1]; if (!st) return;
    const last = st[st.length - 1];
    if (Math.hypot(pt.x - last.x, pt.y - last.y) < 1.1) return;
    st.push(pt);
    paintSigCanvas();
    if (e.cancelable) e.preventDefault();
  }
  function onSigUp(e) { if (e.pointerId === sigState.pointerId) { sigState.drawing = false; sigState.pointerId = null; } }
  function renderTypedSignature() {
    const input = $("sigTypeName");
    const text = String((input && input.value) || "").replace(/\s+/g, " ").trim();
    const pv = $("sigTypePreview");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let pctx = null;
    if (pv) {
      const r = pv.getBoundingClientRect();
      pv.width = Math.max(2, Math.round((r.width || 320) * dpr));
      pv.height = Math.max(2, Math.round((r.height || 150) * dpr));
      pctx = pv.getContext("2d");
      pctx.clearRect(0, 0, pv.width, pv.height);
    }
    if (!text) {
      sigState.typeDataUrl = null;
      if (pctx && pv) {
        pctx.fillStyle = "rgba(120,120,128,0.55)"; pctx.textAlign = "center"; pctx.textBaseline = "middle";
        pctx.font = "500 " + Math.round(14 * dpr) + 'px "Segoe UI", system-ui, sans-serif';
        pctx.fillText("Type your name to see the signature", pv.width / 2, pv.height / 2);
      }
      return;
    }
    const base = 104, maxW = 840, padX = 28, padY = 22, S = 2;
    const tw0 = measureSigText(text, base);
    const fs = tw0 > maxW ? Math.max(42, Math.floor(base * maxW / tw0)) : base;
    const tw = measureSigText(text, fs);
    const wCss = Math.ceil(tw + padX * 2), hCss = Math.ceil(fs * 1.35 + padY * 2);
    const c = document.createElement("canvas");
    c.width = Math.ceil(wCss * S); c.height = Math.ceil(hCss * S);
    const ctx = c.getContext("2d"); ctx.scale(S, S);
    ctx.font = sigFontCss(fs); ctx.fillStyle = "#101010"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(text, padX, hCss / 2);
    sigState.typeDataUrl = c.toDataURL("image/png");
    sigState.typeAspect = c.width / c.height;
    if (pctx && pv) {
      let fdev = Math.min(pv.height * 0.5, 78 * dpr);
      pctx.font = sigFontCss(fdev);
      const pw = pctx.measureText(text).width;
      if (pw > pv.width * 0.88) fdev = Math.max(8, fdev * (pv.width * 0.88) / pw);
      pctx.font = sigFontCss(fdev);
      pctx.fillStyle = "#101010"; pctx.textAlign = "center"; pctx.textBaseline = "middle";
      pctx.fillText(text, pv.width / 2, pv.height / 2);
    }
  }
  async function loadSignatureImage(file) {
    try {
      const asset = await W.fileToImage(file);
      const srcUrl = "data:" + asset.mime + ";base64," + W.bytesToBase64(asset.bytes);
      const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = srcUrl; });
      const iw = img.naturalWidth || asset.width || 1, ih = img.naturalHeight || asset.height || 1;
      const sc = Math.min(1, 1400 / Math.max(iw, ih));
      const w = Math.max(2, Math.round(iw * sc)), h = Math.max(2, Math.round(ih * sc));
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0, w, h);
      const id = ctx.getImageData(0, 0, w, h);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum > 226 && sat < 28) { d[i + 3] = 0; }
        else if (lum < 150) { d[i] = 16; d[i + 1] = 16; d[i + 2] = 16; d[i + 3] = 255; }
        else { d[i] = 16; d[i + 1] = 16; d[i + 2] = 16; d[i + 3] = Math.min(255, Math.round((255 - lum) * 4.2)); }
      }
      ctx.putImageData(id, 0, 0);
      let minX = w, minY = h, maxX = -1, maxY = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 28) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      }
      let out = c;
      if (maxX >= minX) {
        const pad = 10;
        const cx = Math.max(0, minX - pad), cy = Math.max(0, minY - pad);
        const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2), ch = Math.min(h - cy, maxY - minY + 1 + pad * 2);
        out = document.createElement("canvas"); out.width = cw; out.height = ch;
        out.getContext("2d").drawImage(c, cx, cy, cw, ch, 0, 0, cw, ch);
      }
      return { dataUrl: out.toDataURL("image/png"), aspect: out.width / out.height };
    } catch (e) {
      console.warn("Signature image failed", e);
      toast("Could not read that image. Choose a PNG or JPEG file.");
      return null;
    }
  }
  function addSignatureRecord(dataUrl, aspect) {
    const sig = { id: uid(), dataUrl, aspect: aspect || 3, ts: Date.now() };
    settings.signatures.push(sig);
    if (settings.signatures.length > 6) settings.signatures = settings.signatures.slice(-6);
    settings.activeSig = sig.id;
    saveSettings();
    closeSigDialog();
    if (state.settingsOpen) renderSettingsSection();
    setTool("sign", true);
    toast("Signature saved. Tap the page to place it.");
  }
  function saveSignature() {
    if (sigState.mode === "type") {
      const input = $("sigTypeName");
      const text = String((input && input.value) || "").trim();
      if (!text) { toast("Type your name first."); return; }
      renderTypedSignature();
      if (!sigState.typeDataUrl) { toast("Type your name first."); return; }
      addSignatureRecord(sigState.typeDataUrl, sigState.typeAspect || 3);
      return;
    }
    if (sigState.mode === "image") {
      if (!sigState.imageDataUrl) { toast("Choose an image of your signature first."); return; }
      addSignatureRecord(sigState.imageDataUrl, sigState.imageAspect || 3);
      return;
    }
    const valid = sigState.strokes.filter((st) => st.length >= 1);
    const ink = valid.some((st) => st.length >= 2);
    if (!ink) { toast("Sign in the box first."); return; }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const st of valid) for (const p of st) { if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y; if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y; }
    const pad = 8;
    const w = Math.max(24, maxX - minX) + pad * 2;
    const h = Math.max(18, maxY - minY) + pad * 2;
    const s = clamp(900 / w, 2, 4);
    const c = document.createElement("canvas");
    c.width = Math.round(w * s); c.height = Math.round(h * s);
    const ctx = c.getContext("2d");
    ctx.strokeStyle = "#101010"; ctx.fillStyle = "#101010"; ctx.lineWidth = 2.6 * s; ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const st of valid) {
      const X = (p) => (p.x - minX + pad) * s, Y = (p) => (p.y - minY + pad) * s;
      if (st.length === 1) { ctx.beginPath(); ctx.arc(X(st[0]), Y(st[0]), 1.3 * s, 0, Math.PI * 2); ctx.fill(); continue; }
      ctx.beginPath(); ctx.moveTo(X(st[0]), Y(st[0]));
      for (let i = 1; i < st.length; i++) ctx.lineTo(X(st[i]), Y(st[i]));
      ctx.stroke();
    }
    addSignatureRecord(c.toDataURL("image/png"), c.width / c.height);
  }

  /* --------------------------------------------------- place image on page */
  async function pickAndPlaceImage() {
    const tab = activeTab();
    if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
    const files = await W.pickFiles({ accept: "image/*", multiple: false });
    if (!files || !files.length) return;
    try {
      const asset = await W.fileToImage(files[0]);
      const dataUrl = "data:" + asset.mime + ";base64," + W.bytesToBase64(asset.bytes);
      const num = W.getCurrentPage();
      const base = tab.pageInfo[num - 1].base;
      const aspect = asset.width / asset.height || 1;
      let wFrac = 0.5, hFrac = (wFrac * (base.width / base.height)) / aspect;
      if (hFrac > 0.7) { hFrac = 0.7; wFrac = (hFrac * aspect) / (base.width / base.height); }
      pushAnnotation(tab, num, { id: uid(), type: "image", dataUrl, x: (1 - wFrac) / 2, y: (1 - hFrac) / 2, wFrac, hFrac });
      toast("Image added to page " + num + ".");
    } catch (err) { console.warn(err); toast("Could not read that image."); }
  }
  W.pickAndPlaceImage = pickAndPlaceImage;

  /* --------------------------------------------------------------- sidebar */
  let thumbObserver = null;
  function ensureThumbObserver() {
    if (thumbObserver || !("IntersectionObserver" in window)) return thumbObserver;
    thumbObserver = new IntersectionObserver((entries) => {
      const tab = activeTab(); if (!tab || !tab.pdf) return;
      for (const en of entries) {
        if (en.isIntersecting) renderThumb(tab, parseInt(en.target.dataset.page, 10));
      }
    }, { root: $("sideBody"), rootMargin: "200px 0px" });
    return thumbObserver;
  }
  async function renderThumb(tab, num) {
    if (!tab || !tab.pdf || !tab.pages[num - 1]) return;
    const body = $("sideBody"); if (!body) return;
    const card = body.querySelector('.thumb-card[data-page="' + num + '"]');
    if (!card || card.dataset.rendered === "1" || card.dataset.rendering === "1") return;
    card.dataset.rendering = "1";
    try {
      const pg = await tab.pdf.getPage(num);
      const vp1 = pg.getViewport({ scale: 1 });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const scale = (104 * dpr) / vp1.width;
      const vp = pg.getViewport({ scale });
      const canvas = card.querySelector("canvas");
      if (!canvas) return;
      canvas.width = Math.max(2, Math.round(vp.width)); canvas.height = Math.max(2, Math.round(vp.height));
      const ctx = canvas.getContext("2d", { alpha: false });
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      await pg.render({ canvasContext: ctx, viewport: vp }).promise;
      card.dataset.rendered = "1";
    } catch (e) { /* ignore thumbnail errors */ }
    finally { card.dataset.rendering = ""; }
  }
  function renderSidebar() {
    setSideTabUi();
    if (state.sideTab === "outline") renderOutline();
    else renderThumbList();
  }
  function renderSidebarIfPages() { if (state.sidebarOpen && state.sideTab === "pages") renderThumbList(); }
  function setSideTabUi() {
    const p = $("sideTabPages"), o = $("sideTabOutline");
    if (p) p.setAttribute("aria-selected", state.sideTab === "pages" ? "true" : "false");
    if (o) o.setAttribute("aria-selected", state.sideTab === "outline" ? "true" : "false");
  }
  function renderThumbList() {
    const body = $("sideBody"); if (!body) return;
    const tab = activeTab();
    body.innerHTML = "";
    if (!tab || !tab.pdf) { body.innerHTML = '<div class="side-empty">Open a PDF to see its pages.</div>'; return; }
    const list = document.createElement("div"); list.className = "thumb-list";
    const obs = ensureThumbObserver();
    for (let n = 1; n <= tab.numPages; n++) {
      const info = tab.pageInfo[n - 1];
      const card = document.createElement("button");
      card.type = "button"; card.className = "thumb-card" + (n === tab.currentPage ? " active" : ""); card.dataset.page = String(n);
      card.setAttribute("aria-label", "Page " + n);
      card.innerHTML = '<div class="thumb-frame"><canvas style="width:100%;aspect-ratio:' + info.base.width + '/' + info.base.height + '"></canvas>' + (tab.ocr[n] ? '<span class="thumb-ocr-badge">OCR</span>' : "") + '</div><span class="thumb-num">' + n + "</span>";
      card.addEventListener("click", () => {
        jumpToPage(n);
        if (window.innerWidth < 1000) closeSidebar();
      });
      list.appendChild(card);
      if (obs) obs.observe(card);
    }
    body.appendChild(list);
    updateSidebarActive();
  }
  function updateSidebarActive() {
    if (!state.sidebarOpen || state.sideTab !== "pages") return;
    const tab = activeTab(); const body = $("sideBody"); if (!tab || !body) return;
    const cards = body.querySelectorAll(".thumb-card");
    for (const c of cards) c.classList.toggle("active", +c.dataset.page === (tab.currentPage || 1));
    if (window.innerWidth >= 1000) { const a = body.querySelector(".thumb-card.active"); if (a && a.scrollIntoView) { try { a.scrollIntoView({ block: "nearest" }); } catch (e) {} } }
  }
  async function renderOutline() {
    const body = $("sideBody"); if (!body) return;
    const tab = activeTab();
    if (!tab || !tab.pdf) { body.innerHTML = '<div class="side-empty">Open a PDF to see its outline.</div>'; return; }
    if (tab.outline === undefined) {
      body.innerHTML = '<div class="side-empty">Reading outline…</div>';
      try { tab.outline = (await tab.pdf.getOutline()) || []; } catch (e) { tab.outline = []; }
      if (state.sideTab !== "outline" || activeTab() !== tab) return;
    }
    const wrap = document.createElement("div");
    const addBtn = document.createElement("button"); addBtn.type = "button"; addBtn.className = "outline-item";
    addBtn.innerHTML = icon("bookmark", 15) + '<span style="flex:1">Add bookmark</span><span class="op">Page ' + (tab.currentPage || 1) + "</span>";
    addBtn.addEventListener("click", () => addBookmark());
    wrap.appendChild(addBtn);
    const t1 = document.createElement("div"); t1.className = "side-section-title"; t1.textContent = "Document outline"; wrap.appendChild(t1);
    const outline = tab.outline || [];
    if (!outline.length) { const e = document.createElement("div"); e.className = "side-empty"; e.textContent = "This PDF has no outline."; wrap.appendChild(e); }
    else {
      const items = [];
      (function walk(arr, depth) { for (const it of arr || []) { items.push({ title: it.title || "Untitled", dest: it.dest, depth }); if (it.items && it.items.length) walk(it.items, depth + 1); } })(outline, 0);
      for (const it of items) {
        const b = document.createElement("button"); b.type = "button"; b.className = "outline-item";
        b.style.paddingLeft = (8 + it.depth * 12) + "px";
        const t = document.createElement("span"); t.textContent = it.title; t.style.flex = "1"; b.appendChild(t);
        b.addEventListener("click", async () => {
          try {
            let dest = it.dest;
            if (typeof dest === "string") dest = await tab.pdf.getDestination(dest);
            if (!Array.isArray(dest) || !dest.length) { toast("This outline entry has no page."); return; }
            const ref = dest[0];
            let pageIndex = -1;
            if (typeof ref === "number") pageIndex = ref;
            else if (ref && typeof ref === "object") pageIndex = await tab.pdf.getPageIndex(ref);
            if (pageIndex >= 0) { jumpToPage(pageIndex + 1); if (window.innerWidth < 1000) closeSidebar(); }
          } catch (e) { toast("Could not follow this outline entry."); }
        });
        wrap.appendChild(b);
      }
    }
    const t2 = document.createElement("div"); t2.className = "side-section-title"; t2.textContent = "Bookmarks"; wrap.appendChild(t2);
    if (!(tab.bookmarks || []).length) { const e = document.createElement("div"); e.className = "side-empty"; e.textContent = "No bookmarks yet. Tap Add bookmark to save your place."; wrap.appendChild(e); }
    else {
      for (const bm of tab.bookmarks) {
        const b = document.createElement("button"); b.type = "button"; b.className = "outline-item";
        b.innerHTML = icon("bookmark", 15) + '<span style="flex:1"></span><span class="op">' + bm.page + "</span>";
        b.querySelector("span").textContent = bm.title || "Page " + bm.page;
        b.addEventListener("click", () => { jumpToPage(bm.page); if (window.innerWidth < 1000) closeSidebar(); });
        const del = document.createElement("button"); del.type = "button"; del.className = "bookmark-del"; del.setAttribute("aria-label", "Delete bookmark"); del.innerHTML = icon("close", 12);
        del.addEventListener("click", (e) => { e.stopPropagation(); tab.bookmarks = tab.bookmarks.filter((x) => x !== bm); renderOutline(); touchRecent(tab); toast("Bookmark removed."); });
        b.appendChild(del);
        wrap.appendChild(b);
      }
    }
    body.innerHTML = ""; body.appendChild(wrap);
  }
  async function addBookmark() {
    const tab = activeTab();
    if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
    const page = W.getCurrentPage();
    const v = await W.openForm({ title: "Add bookmark", fields: [{ name: "title", label: "Title", value: "Page " + page }], submitLabel: "Add bookmark" });
    if (!v) return;
    const title = String(v.title || "").trim() || "Page " + page;
    (tab.bookmarks = tab.bookmarks || []).push({ title, page });
    touchRecent(tab);
    state.sideTab = "outline"; settings.sidebarTab = "outline"; saveSettings();
    openSidebar("outline");
    toast("Bookmark added at page " + page + ".");
  }
  function openSidebar(tabName) {
    if (tabName) { state.sideTab = tabName; settings.sidebarTab = tabName; saveSettings(); }
    state.sidebarOpen = true;
    document.body.classList.add("sidebar-open");
    $("sidebarScrim").classList.add("show");
    $("btnSidebar").setAttribute("aria-pressed", "true");
    closeNotes();
    renderSidebar();
  }
  function closeSidebar() {
    state.sidebarOpen = false;
    document.body.classList.remove("sidebar-open");
    $("sidebarScrim").classList.remove("show");
    $("btnSidebar").setAttribute("aria-pressed", "false");
  }
  function toggleSidebar() { if (state.sidebarOpen) closeSidebar(); else openSidebar(); }

  /* ----------------------------------------------------------- tool system */
  const TOOL_HINTS = {
    highlight: "Select text, then tap Highlight in the bar above it.",
    underline: "Select text, then tap Underline in the bar above it.",
    strike: "Select text, then tap Strike in the bar above it.",
    note: "Tap a page to add a note.",
    draw: "Drag on a page to draw.",
    edit: "Tap a markup to edit or delete it.",
    text: "Tap a page to add text.",
    sign: "Tap a page to place your signature.",
    stamp: "Tap a page to place the stamp.",
    measure: "Drag on a page to measure a distance.",
    redact: "Drag a box over content, or select text and tap Redact.",
  };
  const TOOL_CLASSES = ["tool-draw", "tool-note", "tool-text", "tool-sign", "tool-stamp", "tool-measure", "tool-redact", "tool-edit", "tool-image"];
  function updateToolUi() {
    const t = state.tool;
    for (const btn of document.querySelectorAll("#toolRibbon [data-mark]")) {
      const on = btn.dataset.mark === t;
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    }
    viewer.classList.remove.apply(viewer.classList, TOOL_CLASSES);
    viewer.classList.remove("editing");
    if (t) {
      viewer.classList.add("tool-" + t);
      if (t === "edit") viewer.classList.add("editing");
      const activeBtn = document.querySelector('#toolRibbon [data-mark="' + t + '"]');
      if (activeBtn && activeBtn.scrollIntoView) { try { activeBtn.scrollIntoView({ block: "nearest", inline: "center" }); } catch (e) {} }
    }
    if (t !== "edit") viewer.classList.remove("editing");
  }
  function setTool(name, force) {
    const tab = activeTab();
    if (name && (!tab || !tab.pdf)) { toast("Open a PDF first."); return; }
    if (state.gesture) finishGesture(true);
    closePopover();
    if (state.tool === name && !force) name = null;
    const changed = state.tool !== (name || null);
    state.tool = name || null;
    updateToolUi();
    if (state.tool && (changed || force)) {
      if (state.tool !== "redact") { hideSelBar(true); clearNativeSelection(); state.selection = null; }
      const hint = TOOL_HINTS[state.tool];
      if (hint) toast(hint);
    }
  }
  W.activateTool = function (name) { setTool(name); };
  function updateToolbarForTab(tab) {
    const has = !!(tab && tab.pdf);
    const pageLab = $("pageLabel");
    if (pageLab) pageLab.textContent = has ? (tab.currentPage || 1) + " / " + tab.numPages : "1 / 1";
    const findBtn = $("btnFind"); if (findBtn) findBtn.disabled = !has;
    const zoomLbl = $("zoomLabel"); if (zoomLbl && !has) zoomLbl.textContent = "100%";
    const readBtn = $("btnRead"); if (readBtn) readBtn.setAttribute("aria-pressed", state.reading ? "true" : "false");
  }

  /* ------------------------------------------------------ zoom and layout */
  function applyZoomPercent(pct) {
    const tab = activeTab(); if (!tab || !tab.pdf) return;
    tab.zoomMode = "custom";
    tab.zoom = clamp(pct, 10, 800) / 100;
    layoutPages(tab);
  }
  function applyZoomMode(mode) {
    const tab = activeTab(); if (!tab || !tab.pdf) return;
    tab.zoomMode = mode;
    settings.zoomMode = mode; saveSettings();
    layoutPages(tab);
  }
  function zoomStep(dir) {
    const tab = activeTab(); if (!tab || !tab.pdf) return;
    const cur = Math.round((tab.scale / PX_PER_PT) * 100);
    const steps = [10, 25, 50, 75, 100, 125, 150, 200, 300, 400, 600, 800];
    let next;
    if (dir > 0) next = steps.find((s) => s > cur + 1) || 800;
    else next = steps.slice().reverse().find((s) => s < cur - 1) || 10;
    applyZoomPercent(next);
  }
  function setLayout(v) {
    settings.layout = String(v); saveSettings();
    const tab = activeTab(); if (tab && tab.pdf) layoutPages(tab);
  }
  function setPageAppearance(v) {
    settings.pageAppearance = v; saveSettings();
    applyAppearance();
    renderAnnAll(activeTab());
    if (state.settingsOpen) renderSettingsSection();
  }
  function toggleDarkPages() {
    const cur = settings.pageAppearance === "dark" || (settings.pageAppearance === "follow" && resolvedTheme() === "dark");
    setPageAppearance(cur ? "original" : "dark");
    toast(cur ? "Dark pages off." : "Dark pages on.");
  }
  function toggleReadingMode() {
    const tab = activeTab();
    if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
    state.reading = !state.reading;
    document.body.classList.toggle("reading", state.reading);
    const rb = $("btnRead"); if (rb) rb.setAttribute("aria-pressed", state.reading ? "true" : "false");
    let btn = $("readingExit");
    if (state.reading) {
      if (!btn) {
        btn = document.createElement("button"); btn.id = "readingExit"; btn.type = "button"; btn.className = "reading-exit"; btn.textContent = "Exit reading mode";
        btn.addEventListener("click", toggleReadingMode);
        document.body.appendChild(btn);
      }
      btn.hidden = false;
      closePopover(); closeMenu();
      try { if (document.documentElement.requestFullscreen && !document.fullscreenElement) { const p = document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}); } } catch (e) {}
    } else {
      if (btn) btn.hidden = true;
      try { if (document.fullscreenElement && document.exitFullscreen) { const p = document.exitFullscreen(); if (p && p.catch) p.catch(() => {}); } } catch (e) {}
    }
    setTimeout(() => { const t = activeTab(); if (t && t.pdf && t === tab) layoutPages(t); }, 90);
    setTimeout(() => { const t = activeTab(); if (t && t.pdf && t === tab) layoutPages(t); }, 420);
  }
  async function togglePresent() {
    const tab = activeTab();
    if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else toast("Full screen is not available in this browser.");
    } catch (e) { toast("Full screen is not available here."); }
  }

  /* ------------------------------------------------------ option popovers */
  function markColorItems(type) {
    const items = [{ head: type === "highlight" ? "Highlight colour" : type === "underline" ? "Underline colour" : "Strike-through colour" }];
    for (const c of MARK_COLORS) {
      items.push({ label: c.label, swatch: type === "highlight" ? c.fill : c.line, checked: settings.markColor[type] === c.id, onClick: () => {
        settings.markColor[type] = c.id; saveSettings(); setTool(type, true);
      } });
    }
    return items;
  }
  function openDrawOpts(anchor) {
    const items = [{ head: "Shape" }];
    for (const s of DRAW_SHAPES) items.push({ label: s.label, icon: "draw", checked: settings.drawShape === s.id, onClick: () => { settings.drawShape = s.id; saveSettings(); setTool("draw", true); } });
    items.push({ sep: true }, { head: "Colour" });
    for (const c of DRAW_COLORS) items.push({ label: c.label, swatch: c.hex, checked: settings.drawColor === c.id, onClick: () => { settings.drawColor = c.id; saveSettings(); setTool("draw", true); } });
    openPopover(anchor, items);
  }
  function openTextOpts(anchor) {
    const items = [{ head: "Font" }];
    for (const f of TEXT_FONTS) items.push({ label: f.label, icon: "text", checked: settings.textFont === f.id, onClick: () => { settings.textFont = f.id; saveSettings(); setTool("text", true); } });
    items.push({ sep: true }, { head: "Size" });
    for (const s of TEXT_SIZES) items.push({ label: s.label, icon: "textBox", checked: settings.textSize === s.id, onClick: () => { settings.textSize = s.id; saveSettings(); setTool("text", true); } });
    items.push({ sep: true }, { head: "Colour" });
    for (const c of TEXT_COLORS) items.push({ label: c.label, swatch: c.hex, checked: settings.textColor === c.hex, onClick: () => { settings.textColor = c.hex; saveSettings(); setTool("text", true); } });
    items.push({ sep: true }, { label: "Sample from page…", icon: "draw", onClick: () => {
      toast("Colour sampling is not available on Android. Choose a colour from the list.");
    } });
    openPopover(anchor, items);
  }
  function openSignOpts(anchor) {
    const items = [{ head: "Signature" }];
    const sigs = settings.signatures || [];
    if (sigs.length) {
      sigs.forEach((s, i) => {
        items.push({ label: "Signature " + (i + 1), icon: "sign", checked: settings.activeSig === s.id, onClick: () => { settings.activeSig = s.id; saveSettings(); setTool("sign", true); } });
      });
    } else {
      items.push({ label: "No saved signatures yet", icon: "sign", onClick: () => openSigDialog() });
    }
    items.push({ sep: true });
    items.push({ label: "Create signature…", icon: "sign", onClick: () => openSigDialog() });
    items.push({ label: "Sign with a certificate…", icon: "lock", onClick: () => { const fn = W.toolCommand; if (fn) fn("sign-cert"); } });
    openPopover(anchor, items);
  }
  function openLayoutMenu(anchor) {
    const items = [{ head: "Pages per row" }];
    for (const l of LAYOUTS) items.push({ label: l.id === "auto" ? "Auto" : l.label + (l.label === "1" ? " per row" : " per row"), icon: "layout", checked: String(settings.layout) === l.id, onClick: () => { setLayout(l.id); toast("Layout: " + (l.id === "auto" ? "Auto" : l.label + " per row")); } });
    openPopover(anchor, items, { align: "right" });
  }
  function openZoomMenu(anchor) {
    const tab = activeTab(); if (!tab || !tab.pdf) return;
    const curPct = Math.round((tab.scale / PX_PER_PT) * 100);
    const items = [
      { label: "Fit width", icon: "fitWidth", checked: tab.zoomMode === "fit-width", onClick: () => applyZoomMode("fit-width") },
      { label: "Fit page", icon: "fitPage", checked: tab.zoomMode === "fit-page", onClick: () => applyZoomMode("fit-page") },
      { sep: true },
    ];
    for (const z of ZOOM_PRESETS) items.push({ label: z + "%", icon: "zoomIn", checked: tab.zoomMode === "custom" && Math.abs(curPct - z) < 2, onClick: () => applyZoomPercent(z) });
    openPopover(anchor, items, { align: "right" });
  }

  /* ------------------------------------------------------------ sample PDF */
  async function createSamplePdf() {
    const PL = window.PDFLib;
    const { PDFDocument, StandardFonts, rgb } = PL;
    const doc = await PDFDocument.create();
    doc.setTitle("Waraq sample document");
    doc.setAuthor("Waraq");
    doc.setSubject("A sample PDF for trying highlights, notes, drawing, signatures, stamps and search");
    doc.setCreator("Waraq");
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const ink = rgb(0.1, 0.1, 0.12), muted = rgb(0.42, 0.42, 0.46), accent = rgb(0.12, 0.56, 0.47), pale = rgb(0.5, 0.5, 0.54);
    const PW = 595.28, PH = 841.89, M = 64;
    const wrap = (text, f, size, maxW) => {
      const words = String(text).split(/\s+/); const lines = []; let line = "";
      for (const w of words) { const test = line ? line + " " + w : w; if (f.widthOfTextAtSize(test, size) > maxW && line) { lines.push(line); line = w; } else line = test; }
      if (line) lines.push(line); return lines;
    };
    const para = (page, text, x, y, o) => {
      const opt = Object.assign({ size: 12, font, color: ink, leading: 19, maxW: PW - M - x }, o || {});
      const lines = wrap(text, opt.font, opt.size, opt.maxW);
      for (const l of lines) { page.drawText(l, { x, y, size: opt.size, font: opt.font, color: opt.color }); y -= opt.leading; }
      return y;
    };
    const footer = (page, n) => {
      page.drawRectangle({ x: M, y: 52, width: PW - 2 * M, height: 0.7, color: rgb(0.85, 0.85, 0.87) });
      page.drawText("Waraq sample document · Page " + n + " of 3", { x: M, y: 38, size: 9, font, color: pale });
    };
    const p1 = doc.addPage([PW, PH]);
    p1.drawRectangle({ x: 0, y: PH - 12, width: PW, height: 12, color: accent });
    p1.drawText("Waraq", { x: M, y: PH - 150, size: 46, font: bold, color: ink });
    p1.drawText("Sample document", { x: M, y: PH - 186, size: 20, font, color: muted });
    let y = PH - 250;
    y = para(p1, "This three-page sample PDF is generated on your device. Use it to try the reader: select text to copy it, highlight a sentence, add a note, draw a shape, place a signature or a stamp.", M, y);
    y -= 10;
    y = para(p1, "Everything you add stays on this device and is written into the PDF when you save.", M, y);
    y -= 34;
    p1.drawRectangle({ x: M, y: y - 92, width: PW - 2 * M, height: 110, color: rgb(0.94, 0.96, 0.95), borderColor: rgb(0.8, 0.88, 0.86), borderWidth: 0.8 });
    p1.drawText("Things to try", { x: M + 16, y: y - 2, size: 12, font: bold, color: accent });
    para(p1, "Long-press or drag over text, then use the bar to highlight, underline, strike or copy. Tap the magnifier to search for the word sample.", M + 16, y - 26, { size: 10.5, leading: 16, color: ink, maxW: PW - 2 * M - 32 });
    footer(p1, 1);
    const p2 = doc.addPage([PW, PH]);
    p2.drawText("Mark things up", { x: M, y: PH - 110, size: 26, font: bold, color: ink });
    y = PH - 150;
    y = para(p2, "Select any sentence on this page. The selection bar appears above it with Highlight, Underline, Strike and Copy. Pick a colour from the arrow beside Highlight, Underline or Strike-through in the toolbar.", M, y);
    y -= 14;
    y = para(p2, "Tap Draw in the toolbar to sketch with a pen, rectangle, ellipse, arrow or line. Drag your finger on the page.", M, y);
    y -= 14;
    y = para(p2, "Use Add text to type anywhere on the page, or Note to stick a yellow note that opens on tap.", M, y);
    y -= 14;
    y = para(p2, "Sign lets you draw a signature once and place it on any page. Stamp places Approved, Rejected, Draft, Final, Confidential, Received, Reviewed or For comment, and you can add your own stamp.", M, y);
    y -= 14;
    y = para(p2, "The Edit tool lets you change the text of notes, text boxes and stamps, or delete any markup you added.", M, y);
    footer(p2, 2);
    const p3 = doc.addPage([PW, PH]);
    p3.drawText("Pages and tools", { x: M, y: PH - 110, size: 26, font: bold, color: ink });
    y = PH - 160;
    const bullets = [
      "Search: tap the magnifier and type sample to jump between matches.",
      "Pages: open the sidebar to see thumbnails and to add your own bookmarks.",
      "Organize: merge, split, extract, rotate, crop, add margins, change page size or make a booklet.",
      "Export: save text, Markdown, Word, Excel, CSV, page images, a markup summary or a PDF.",
      "Optimize: reduce file size, convert to greyscale, flatten forms and markup, add a watermark, number pages or add headers and footers.",
      "Recognise all pages runs offline OCR in English and Arabic on scanned pages, so you can select and copy their text too.",
      "Share sends the saved PDF, with your markups baked in, to any app on your phone.",
    ];
    for (const b of bullets) {
      p3.drawCircle({ x: M + 4, y: y + 4, size: 1.7, color: accent });
      y = para(p3, b, M + 16, y, { maxW: PW - M - (M + 16) });
      y -= 10;
    }
    footer(p3, 3);
    return await doc.save({ useObjectStreams: true });
  }
  async function openSample() {
    try {
      const bytes = await createSamplePdf();
      await W.openGenerated(bytes, "Waraq sample.pdf", { toast: "Sample opened. Try selecting text or tapping Highlight." });
    } catch (e) { console.warn(e); toast("Could not create the sample."); }
  }

  /* --------------------------------------------------------- opening files */
  function isPdfFile(f) { return !!f && (f.type === "application/pdf" || /\.pdf$/i.test(f.name || "")); }
  function isImageFile(f) { return !!f && (/^image\//.test(f.type || "") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name || "")); }
  async function openDroppedFiles(files) {
    const pdfs = [], imgs = [];
    for (const f of files || []) { if (isPdfFile(f)) pdfs.push(f); else if (isImageFile(f)) imgs.push(f); }
    if (!pdfs.length && !imgs.length) { toast("Choose a PDF or an image."); return; }
    for (const f of pdfs) {
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        await openTabFromBytes(bytes, f.name || "document.pdf", { activate: true });
      } catch (err) { toast((err && err.message) || "Could not open " + (f.name || "the file") + "."); }
    }
    if (imgs.length) {
      try {
        toast("Building PDF from " + (imgs.length === 1 ? "image" : imgs.length + " images") + "…");
        const res = await W.buildPdfFromImageFiles(imgs);
        await W.openGenerated(res.bytes, imgs.length === 1 ? "Scanned page.pdf" : "Images.pdf", { toast: "Created a PDF from " + res.count + (res.count === 1 ? " image." : " images.") });
      } catch (err) { toast(String((err && err.message) || "Could not read those images.").slice(0, 140)); }
    }
  }
  async function openFilesDialog() {
    closeMenu();
    const files = await W.pickFiles({ accept: "application/pdf,.pdf,image/*", multiple: true });
    if (!files || !files.length) return;
    await openDroppedFiles(files);
  }
  async function scanDialog() {
    closeMenu();
    const files = await W.pickFiles({ accept: "image/*", multiple: false, capture: "environment" });
    if (!files || !files.length) return;
    try {
      const res = await W.buildPdfFromImageFiles(files);
      await W.openGenerated(res.bytes, "Scan.pdf", { toast: "Scanned image saved as PDF. Run OCR to make its text selectable." });
    } catch (err) { toast(String((err && err.message) || "Could not read the image.").slice(0, 140)); }
  }

  /* ---------------------------------------------------------- desktop shell */
  async function openDesktopPaths(paths) {
    for (const p of paths || []) {
      const full = String(p || "");
      if (!full) continue;
      const name = full.split(/[\\/]/).pop() || "file";
      try {
        const b64 = await window.__TAURI__.core.invoke("read_file_base64", { path: full });
        const bytes = W.base64ToBytes(String(b64 || ""));
        if (/\.pdf$/i.test(name) || (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) {
          await openTabFromBytes(bytes, name, { activate: true });
        } else if (/\.(png|jpe?g|webp|gif|bmp)$/i.test(name)) {
          const file = new File([bytes], name);
          const res = await W.buildPdfFromImageFiles([file]);
          await W.openGenerated(res.bytes, "Scanned page.pdf", { toast: "Created a PDF from 1 image." });
        } else {
          toast("Choose a PDF or an image.");
        }
      } catch (err) {
        toast("Could not open " + name + ".");
      }
    }
  }
  async function setupDesktop() {
    if (!isDesktop()) return;
    try {
      window.__TAURI__.event.listen("tauri://drag-drop", (ev) => {
        const paths = (ev && ev.payload && ev.payload.paths) || [];
        if (paths.length) openDesktopPaths(paths);
      });
    } catch (e) { console.warn("Desktop drag-drop unavailable", e); }
    try {
      const paths = await window.__TAURI__.core.invoke("take_launch_files");
      if (paths && paths.length) { state.desktopLaunch = true; await openDesktopPaths(paths); }
    } catch (e) { console.warn("Desktop launch files failed", e); }
  }

  /* ------------------------------------------------------------ PWA / chip */
  function updateOfflineChip() {
    const chip = $("offlineChip"); if (!chip) return;
    let txt = "Works offline";
    if (location.protocol === "file:") txt = "Local file";
    else if (isDesktop()) txt = "Offline · files bundled";
    else if (!isNative() && navigator.serviceWorker && navigator.serviceWorker.controller) txt = "Offline ready";
    else if (!isNative() && navigator.onLine === false) txt = "Offline · files bundled";
    chip.textContent = txt;
    chip.hidden = false;
  }
  function hideInstallButtons() { const a = $("btnInstall"), b = $("btnInstallTop"); if (a) a.hidden = true; if (b) b.hidden = true; }
  async function promptInstall() {
    if (state.installPrompt) {
      const ev = state.installPrompt; state.installPrompt = null;
      try {
        ev.prompt();
        const ch = await ev.userChoice;
        if (ch && ch.outcome === "accepted") { hideInstallButtons(); toast("Installing Waraq…"); }
        else hideInstallButtons();
      } catch (e) { hideInstallButtons(); }
      return;
    }
    if (isNative()) { toast("Waraq is installed."); return; }
    W.openInfo("Install Waraq", "<p>On Android, open this page in Chrome (HTTPS or localhost), then tap <strong>Install app</strong> or use the browser menu and choose <strong>Add to Home screen</strong>. Waraq then opens from the home screen and works fully offline.</p><p style=\"margin-top:8px\">The install prompt is not offered by this browser right now.</p>");
  }
  function setupPwa() {
    if (isDesktop()) {
      hideInstallButtons();
      updateOfflineChip();
      return;
    }
    if (isNative()) {
      hideInstallButtons();
      /* The APK serves its own files; remove any stale service worker or cache from older versions. */
      try {
        if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
        if (window.caches) caches.keys().then((keys) => keys.filter((k) => k.indexOf("waraq-") === 0).forEach((k) => caches.delete(k))).catch(() => {});
      } catch (e) {}
      updateOfflineChip();
      return;
    }
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      state.installPrompt = e;
      $("btnInstall").hidden = false; $("btnInstallTop").hidden = false;
    });
    window.addEventListener("appinstalled", () => {
      state.installPrompt = null; hideInstallButtons(); toast("Waraq installed.");
    });
    window.addEventListener("online", updateOfflineChip);
    window.addEventListener("offline", updateOfflineChip);
    if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
      navigator.serviceWorker.addEventListener("controllerchange", updateOfflineChip);
      navigator.serviceWorker.register("sw.js", { scope: "./" })
        .then(() => navigator.serviceWorker.ready)
        .then(updateOfflineChip)
        .catch((e) => console.warn("Service worker", e));
    }
    updateOfflineChip();
  }

  /* ------------------------------------------------------- Android intents */
  async function checkAndroidIntent() {
    if (!isNative() || !window.WaraqAndroid || !window.WaraqAndroid.claimPendingPdf) return false;
    let raw = "";
    try { raw = String(window.WaraqAndroid.claimPendingPdf() || ""); } catch (e) { return false; }
    if (!raw) return false;
    let info = null;
    try { info = JSON.parse(raw); } catch (e) { return false; }
    const token = String((info && info.token) || "");
    if (!token || state.intentInFlight === token) return false;
    state.intentInFlight = token;
    try {
      const res = await fetch("__intent__/current.pdf?t=" + encodeURIComponent(token), { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const buf = await res.arrayBuffer();
      try { window.WaraqAndroid.clearPendingPdf(token); } catch (e) {}
      await openTabFromBytes(new Uint8Array(buf), (info && info.name) || "document.pdf", { activate: true });
    } catch (err) {
      console.warn("Incoming PDF failed", err);
      try { window.WaraqAndroid.clearPendingPdf(token); } catch (e) {}
      toast("Could not open the PDF that was shared with Waraq.");
    } finally {
      if (state.intentInFlight === token) state.intentInFlight = null;
    }
    return true;
  }
  window.__checkAndroidIntent = checkAndroidIntent;

  /* ---------------------------------------------------------- viewer events */
  let scrollRaf = 0;
  function onViewerScroll() {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      const tab = activeTab(); if (!tab || !tab.pdf) return;
      const bar = $("selBar");
      if (bar && !bar.hidden && Date.now() - state.selBarTouch > 600) hideSelBar(false);
      scheduleVisible(tab);
    });
  }
  let pinch = null;
  function touchDist(t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); }
  function onTouchStart(e) {
    if (e.touches.length !== 2 || state.tool || state.gesture) return;
    const tab = activeTab(); if (!tab || !tab.pdf || tab !== activeTab()) return;
    pinch = { startDist: touchDist(e.touches) || 1, startScale: tab.scale, ratio: 1 };
  }
  function onTouchMove(e) {
    if (!pinch || e.touches.length !== 2) return;
    const ratio = clamp(touchDist(e.touches) / pinch.startDist, 0.3, 5);
    pinch.ratio = ratio;
    if (!pagesContainer.classList.contains("pinching")) { pagesContainer.classList.add("pinching"); pagesContainer.style.willChange = "transform"; }
    pagesContainer.style.transform = "scale(" + ratio.toFixed(4) + ")";
    if (e.cancelable) e.preventDefault();
  }
  function endPinch(e) {
    if (!pinch) return;
    const p = pinch; pinch = null;
    pagesContainer.classList.remove("pinching");
    pagesContainer.style.transform = "";
    pagesContainer.style.willChange = "";
    if (e && e.touches && e.touches.length >= 2) return;
    if (Math.abs(p.ratio - 1) > 0.012) {
      const tab = activeTab(); if (!tab || !tab.pdf) return;
      tab.zoomMode = "custom";
      tab.zoom = clamp((p.startScale * p.ratio) / PX_PER_PT, 0.1, 8);
      layoutPages(tab);
    }
  }
  let resizeTimer = null;
  function onResize() {
    closePopover();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const tab = activeTab();
      if (tab && tab.pdf) layoutPages(tab);
      if (state.settingsOpen) { /* keep */ }
    }, 120);
  }

  /* ------------------------------------------------------------------ wiring */
  function bindUi() {
    /* tab bar */
    $("btnMenu").addEventListener("click", toggleMenu);
    $("btnNewTab").addEventListener("click", newTab);
    $("btnInstallTop").addEventListener("click", promptInstall);

    /* toolbar */
    $("btnSidebar").addEventListener("click", toggleSidebar);
    $("btnPage").addEventListener("click", async () => {
      const tab = activeTab(); if (!tab || !tab.pdf) return;
      const v = await W.openForm({ title: "Go to page", fields: [{ name: "page", label: "Page (1–" + tab.numPages + ")", type: "number", value: String(tab.currentPage || 1), min: 1, max: tab.numPages, hint: "Type a page number and press Go." }], submitLabel: "Go" });
      if (!v) return;
      const n = parseInt(v.page, 10);
      if (!n || n < 1 || n > tab.numPages) { toast("Enter a page between 1 and " + tab.numPages + "."); return; }
      jumpToPage(n);
    });
    $("btnRead").addEventListener("click", toggleReadingMode);
    document.querySelectorAll("#toolRibbon [data-mark]").forEach((btn) => {
      btn.addEventListener("click", () => setTool(btn.dataset.mark));
    });
    $("toolHighlightOpts").addEventListener("click", function () { openPopover(this, markColorItems("highlight")); });
    $("toolUnderlineOpts").addEventListener("click", function () { openPopover(this, markColorItems("underline")); });
    $("toolStrikeOpts").addEventListener("click", function () { openPopover(this, markColorItems("strike")); });
    $("toolDrawOpts").addEventListener("click", function () { openDrawOpts(this); });
    $("toolAddTextOpts").addEventListener("click", function () { openTextOpts(this); });
    $("toolSignOpts").addEventListener("click", function () { openSignOpts(this); });
    $("toolStampOpts").addEventListener("click", function () { openStampOptions(this); });
    $("btnLayout").addEventListener("click", function () { openLayoutMenu(this); });
    $("btnZoomOut").addEventListener("click", () => zoomStep(-1));
    $("btnZoomIn").addEventListener("click", () => zoomStep(1));
    $("btnZoom").addEventListener("click", function () { openZoomMenu(this); });
    $("btnFind").addEventListener("click", () => { if (state.search.open) closeSearch(); else openSearch(); });
    $("btnNotes").addEventListener("click", () => { if (state.notesOpen) closeNotes(); else openNotes(); });
    $("btnMore").addEventListener("click", function () { openMoreMenu(this); });

    /* search bar */
    let searchTimer = null;
    $("searchInput").addEventListener("input", function () {
      const val = this.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        if (!val.trim()) { state.search.token++; state.search.hits = []; state.search.index = -1; state.search.query = ""; state.search.busy = false; renderHits(activeTab()); updateSearchCount(); return; }
        runSearch(val);
      }, 220);
    });
    $("searchInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); clearTimeout(searchTimer); const cnt = $("searchCount").textContent; if (!cnt) runSearch($("searchInput").value); else searchStep(e.shiftKey ? -1 : 1); }
      else if (e.key === "Escape") { e.preventDefault(); closeSearch(); }
    });
    $("btnSearchPrev").addEventListener("click", () => searchStep(-1));
    $("btnSearchNext").addEventListener("click", () => searchStep(1));
    $("btnSearchClose").addEventListener("click", () => closeSearch());

    /* start screen */
    $("dropzone").addEventListener("click", openFilesDialog);
    $("btnOpen").addEventListener("click", openFilesDialog);
    $("btnScan").addEventListener("click", scanDialog);
    $("btnNewBlank").addEventListener("click", () => runCmd("new-blank"));
    $("btnMergeStart").addEventListener("click", () => runCmd("merge"));
    $("btnFromImagesStart").addEventListener("click", () => runCmd("from-images"));
    $("btnSample").addEventListener("click", openSample);
    $("btnInstall").addEventListener("click", promptInstall);

    /* sidebar & notes */
    $("sideTabPages").addEventListener("click", () => { state.sideTab = "pages"; settings.sidebarTab = "pages"; saveSettings(); renderSidebar(); });
    $("sideTabOutline").addEventListener("click", () => { state.sideTab = "outline"; settings.sidebarTab = "outline"; saveSettings(); renderSidebar(); });
    $("sidebarScrim").addEventListener("click", closeSidebar);
    $("npTabNotes").addEventListener("click", () => { state.notesTab = "notes"; renderNotes(); });
    $("npTabMarkups").addEventListener("click", () => { state.notesTab = "markups"; renderNotes(); });
    $("btnNotesClose").addEventListener("click", closeNotes);
    $("notesScrim").addEventListener("click", closeNotes);

    /* selection bar */
    const selBar = $("selBar");
    selBar.addEventListener("pointerdown", (e) => { state.selBarTouch = Date.now(); e.preventDefault(); });
    selBar.addEventListener("mousedown", (e) => { state.selBarTouch = Date.now(); e.preventDefault(); });
    selBar.addEventListener("click", (e) => {
      const b = e.target.closest ? e.target.closest("button[data-sel]") : null;
      if (b) applySelectionAction(b.dataset.sel);
    });
    document.addEventListener("selectionchange", scheduleSelectionCheck);
    document.addEventListener("pointerup", () => { if (!state.gesture) setTimeout(checkSelection, 30); }, true);

    /* viewer & pages */
    pagesContainer.addEventListener("click", onPagesClick);
    viewer.addEventListener("scroll", onViewerScroll, { passive: true });
    viewer.addEventListener("pointerdown", onViewerPointerDown);
    viewer.addEventListener("pointermove", onViewerPointerMove);
    viewer.addEventListener("pointerup", onViewerPointerUp);
    viewer.addEventListener("pointercancel", onViewerPointerUp);
    viewer.addEventListener("touchstart", onTouchStart, { passive: true });
    viewer.addEventListener("touchmove", onTouchMove, { passive: false });
    viewer.addEventListener("touchend", endPinch, { passive: true });
    viewer.addEventListener("touchcancel", endPinch, { passive: true });
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", () => setTimeout(onResize, 220));

    /* drag and drop (desktop) */
    stage.addEventListener("dragover", (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf("Files") >= 0) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        $("startScreen").classList.add("dragover");
      }
    });
    stage.addEventListener("dragleave", (e) => { if (e.target === stage) $("startScreen").classList.remove("dragover"); });
    stage.addEventListener("drop", (e) => {
      if (!e.dataTransfer) return;
      e.preventDefault();
      $("startScreen").classList.remove("dragover");
      const files = Array.from(e.dataTransfer.files || []);
      if (files.length) openDroppedFiles(files);
    });

    /* dialogs: all tools */
    const toolsDlg = $("toolsDlg");
    $("toolsClose").addEventListener("click", () => toolsDlg.close());
    $("toolsFilter").addEventListener("input", () => renderToolsGrid($("toolsFilter").value));
    toolsDlg.addEventListener("cancel", (e) => { e.preventDefault(); toolsDlg.close(); });
    toolsDlg.addEventListener("click", (e) => { if (e.target === toolsDlg) toolsDlg.close(); });

    /* palette */
    const palDlg = $("paletteDlg");
    $("paletteClose").addEventListener("click", () => palDlg.close());
    $("paletteInput").addEventListener("input", () => renderPalette());
    $("paletteInput").addEventListener("keydown", onPaletteKey);
    palDlg.addEventListener("cancel", (e) => { e.preventDefault(); palDlg.close(); });
    palDlg.addEventListener("click", (e) => { if (e.target === palDlg) palDlg.close(); });

    /* OCR progress */
    const ocrDlg = $("ocrDlg");
    $("ocrCancel").addEventListener("click", cancelOcr);
    $("ocrCancelX").addEventListener("click", cancelOcr);
    ocrDlg.addEventListener("cancel", (e) => { e.preventDefault(); cancelOcr(); });

    /* signature dialog */
    const sigDlg = $("sigDlg");
    $("sigClear").addEventListener("click", () => {
      if (sigState.mode === "draw") { sigState.strokes = []; sigState.drawing = false; paintSigCanvas(); }
      else if (sigState.mode === "type") { const n = $("sigTypeName"); if (n) { n.value = ""; n.focus(); } renderTypedSignature(); }
      else { sigState.imageDataUrl = null; const p = $("sigImagePreview"); if (p) { p.hidden = true; p.removeAttribute("src"); } }
    });
    $("sigCancel").addEventListener("click", closeSigDialog);
    $("sigClose").addEventListener("click", closeSigDialog);
    $("sigSave").addEventListener("click", saveSignature);
    sigDlg.addEventListener("cancel", (e) => { e.preventDefault(); closeSigDialog(); });
    sigDlg.addEventListener("click", (e) => { if (e.target === sigDlg) closeSigDialog(); });
    sigDlg.querySelectorAll("[data-sigtab]").forEach((b) => b.addEventListener("click", () => setSigMode(b.dataset.sigtab)));
    const sigTypeName = $("sigTypeName");
    if (sigTypeName) sigTypeName.addEventListener("input", () => { sigState.typeDataUrl = null; renderTypedSignature(); });
    const sigTypeFont = $("sigTypeFont");
    if (sigTypeFont) sigTypeFont.addEventListener("change", () => { sigState.typeFont = sigTypeFont.value || "cursive"; sigState.typeDataUrl = null; renderTypedSignature(); });
    const sigImagePick = $("sigImagePick");
    if (sigImagePick) sigImagePick.addEventListener("click", async () => {
      const files = await W.pickFiles({ accept: "image/*", multiple: false });
      if (!files || !files.length) return;
      const res = await loadSignatureImage(files[0]);
      if (!res) return;
      sigState.imageDataUrl = res.dataUrl; sigState.imageAspect = res.aspect;
      const prev = $("sigImagePreview"); if (prev) { prev.src = res.dataUrl; prev.hidden = false; }
    });
    const sigCanvas = $("sigCanvas");
    sigCanvas.addEventListener("pointerdown", onSigDown);
    sigCanvas.addEventListener("pointermove", onSigMove);
    sigCanvas.addEventListener("pointerup", onSigUp);
    sigCanvas.addEventListener("pointercancel", onSigUp);

    /* read aloud + auto-scroll */
    initTts();
    ["wheel", "touchstart"].forEach((ev) => viewer.addEventListener(ev, () => { if (autoScroll.on) stopAutoScroll(); }, { passive: true }));

    /* global keys */
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("focus", () => { if (isNative()) checkAndroidIntent(); });

    /* media query changes for system theme */
    try {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const onMq = () => { if (settings.appearance === "system") { applyAppearance(); if (state.settingsOpen) renderSettingsSection(); } };
      if (mq.addEventListener) mq.addEventListener("change", onMq); else if (mq.addListener) mq.addListener(onMq);
    } catch (e) {}
  }

  /* --------------------------------------------------------- command layer */
  async function runCmd(id, arg) {
    if (!id) return;
    if (Object.prototype.hasOwnProperty.call(LOCAL_CMDS, id)) {
      try { await LOCAL_CMDS[id](arg); } catch (e) { console.error("Command failed", id, e); toast("Could not finish: " + String((e && e.message) || e).slice(0, 100)); }
      return;
    }
    if (W.toolCommand) { await W.toolCommand(id, arg); return; }
    toast("This command is not available.");
  }
  function needDoc() {
    const t = activeTab();
    if (!t || !t.pdf) { toast("Open a PDF first."); return null; }
    return t;
  }
  function exitApp() {
    if (isNative() && window.WaraqAndroid && window.WaraqAndroid.exitApp) { try { window.WaraqAndroid.exitApp(); return; } catch (e) {} }
    if (isDesktop()) { try { window.__TAURI__.core.invoke("exit_app"); return; } catch (e) {} }
    W.openInfo("Exit", "<p>Close this tab or window to exit Waraq. Your documents stay on this device.</p>");
  }
  function checkUpdate() {
    W.openInfo("Check for updates", "<p>You are running <strong>Waraq " + APP_VERSION + "</strong>, the latest build.</p><p style=\"margin-top:8px\">Waraq never downloads updates in the background. New versions are installed from the Waraq release files on GitHub.</p>");
  }
  function cycleTab(dir) {
    if (state.tabs.length < 2) return;
    const i = state.tabs.findIndex((t) => t.id === state.activeId);
    const n = (i + dir + state.tabs.length) % state.tabs.length;
    activateTab(state.tabs[n].id);
  }
  async function goToPageDialog() {
    const tab = needDoc(); if (!tab) return;
    const v = await W.openForm({ title: "Go to page", fields: [{ name: "page", label: "Page (1–" + tab.numPages + ")", type: "number", value: String(tab.currentPage || 1), min: 1, max: tab.numPages }], submitLabel: "Go" });
    if (!v) return;
    const n = parseInt(v.page, 10);
    if (!n || n < 1 || n > tab.numPages) { toast("Enter a page between 1 and " + tab.numPages + "."); return; }
    jumpToPage(n);
  }
  function openSigOptionsDialog() {
    const sigs = settings.signatures || [];
    const html = sigs.length
      ? "<p>Choose a saved signature to place on a page, or create a new one.</p><div class=\"sig-list\">" + sigs.map((s, i) => '<div class=\"sig-row\"><img src=\"' + s.dataUrl + '\" alt=\"Signature ' + (i + 1) + '\"><button type=\"button\" class=\"btn sm\" data-sig=\"' + s.id + '\">Use</button><button type=\"button\" class=\"btn sm danger\" data-sigdel=\"' + s.id + '\">Delete</button></div>').join("") + "</div>"
      : "<p>No saved signatures yet. Create one by drawing, typing your name or uploading an image.</p>";
    W.openInfo("Signatures", html, [
      { label: "Create signature…", kind: "ghost" },
      { label: "Close", kind: "primary" },
    ]).then((v) => {
      if (v === "Create signature…") openSigDialog();
    });
    const body = $("dlgBody");
    body.querySelectorAll("[data-sig]").forEach((b) => b.addEventListener("click", () => { settings.activeSig = b.dataset.sig; saveSettings(); closeDialogQuiet(); setTool("sign", true); }));
    body.querySelectorAll("[data-sigdel]").forEach((b) => b.addEventListener("click", () => { settings.signatures = settings.signatures.filter((s) => s.id !== b.dataset.sigdel); if (settings.activeSig === b.dataset.sigdel) settings.activeSig = (settings.signatures[0] || {}).id || null; saveSettings(); b.closest(".sig-row").remove(); if (state.settingsOpen) renderSettingsSection(); toast("Signature deleted."); }));
  }
  function closeDialogQuiet() { if (dlgEl.open) { dlgEl.close(); dlgHooks = null; } }

  const LOCAL_CMDS = {
    "open-file": openFilesDialog,
    "scan": scanDialog,
    "sample": openSample,
    "new-tab": newTab,
    "close-tab": () => requestCloseTab(activeTab()),
    "next-tab": () => cycleTab(1),
    "prev-tab": () => cycleTab(-1),
    "go-first": () => { if (needDoc()) jumpToPage(1); },
    "go-last": () => { const t = needDoc(); if (t) jumpToPage(t.numPages); },
    "go-next": () => { const t = needDoc(); if (t) jumpToPage((t.currentPage || 1) + 1, { smooth: true }); },
    "go-prev": () => { const t = needDoc(); if (t) jumpToPage((t.currentPage || 1) - 1, { smooth: true }); },
    "go-goto": goToPageDialog,
    "zoom-in": () => { if (needDoc()) zoomStep(1); },
    "zoom-out": () => { if (needDoc()) zoomStep(-1); },
    "fit-width": () => { if (needDoc()) applyZoomMode("fit-width"); },
    "fit-page": () => { if (needDoc()) applyZoomMode("fit-page"); },
    "layout": (v) => setLayout(v),
    "reading-mode": toggleReadingMode,
    "use-dark-pages": toggleDarkPages,
    "page-appearance": (v) => setPageAppearance(v),
    "present": togglePresent,
    "toggle-sidebar": toggleSidebar,
    "close-sidebar": closeSidebar,
    "sidebar-pages": () => openSidebar("pages"),
    "sidebar-outline": () => openSidebar("outline"),
    "notes-show": () => openNotes("notes"),
    "notes-hide": closeNotes,
    "find": openSearch,
    "find-next": () => { if (!state.search.open) openSearch(); else searchStep(1); },
    "find-prev": () => { if (!state.search.open) openSearch(); else searchStep(-1); },
    "replace": () => W.openInfo("Replace", "<p>Replacing text inside a PDF's page content is not available in this offline build. Select and copy text, or export the document to Markdown, Word or text, edit it there and export a new PDF.</p>"),
    "add-bookmark": addBookmark,
    "filter-outline": () => openSidebar("outline"),
    "create-signature": openSigDialog,
    "open-signatures": openSigOptionsDialog,
    "fill-form": () => { if (W.fillFormFields) W.fillFormFields(); },
    "read-aloud": toggleReadAloud,
    "auto-scroll": toggleAutoScroll,
    "nuqta-download": nuqtaDownloadPack,
    "nuqta-locate": nuqtaLocatePack,
    "nuqta-remove": nuqtaRemovePack,
    "nuqta-stop": nuqtaStopEngine,
    "set-stamp": (text) => { settings.stamp = text; saveSettings(); setTool("stamp", true); },
    "tool-highlight": () => setTool("highlight", true),
    "tool-underline": () => setTool("underline", true),
    "tool-strike": () => setTool("strike", true),
    "tool-note": () => setTool("note", true),
    "tool-draw": () => setTool("draw", true),
    "tool-edit": () => setTool("edit", true),
    "tool-add-text": () => setTool("text", true),
    "tool-sign": () => setTool("sign", true),
    "tool-stamp": () => setTool("stamp", true),
    "format-painter": () => W.openInfo("Format painter", "<p>Copying markup styles from one annotation to another is a desktop tool and is not part of this build. Choose a colour from the arrow beside Highlight, Underline, Strike-through or Draw instead.</p>"),
    "all-tools": openTools,
    "all-commands": openPalette,
    "settings": () => openSettings(state.settingsSection || "general"),
    "shortcuts": showShortcuts,
    "whats-new": showWhatsNew,
    "about": showAbout,
    "check-update": checkUpdate,
    "exit": exitApp,
  };

  /* -------------------------------------------------------------- main menu */
  const ICON_ALIAS = { scan: "images", sheet: "page", shield: "security" };
  function iconName(n) { return ICON_ALIAS[n] || n || "dot"; }
  function mainMenuSpec() {
    const paperNow = () => resolvedPaper();
    return [
      { label: "Open…", icon: "open", key: "Ctrl+O", cmd: "open-file" },
      { label: "Save", icon: "save", key: "Ctrl+S", cmd: "save" },
      { label: "Save as…", icon: "saveAs", key: "Ctrl+Shift+S", cmd: "save-as" },
      { label: "Share…", icon: "share", cmd: "share" },
      { sep: true },
      { label: "File", icon: "page", children: [
        { label: "New tab", icon: "newTab", key: "Ctrl+T", cmd: "new-tab" },
        { label: "New", icon: "page", children: [
          { label: "Blank PDF…", icon: "newTab", cmd: "new-blank" },
          { label: "From file…", icon: "open", cmd: "open-file" },
          { label: "From images…", icon: "images", cmd: "from-images" },
          { label: "From scanner…", icon: "scan", cmd: "scan" },
        ] },
        { label: "Close tab", icon: "close", key: "Ctrl+W", cmd: "close-tab" },
        { label: "Export", icon: "export", children: [
          { label: "Markdown…", icon: "markdown", cmd: "export-markdown" },
          { label: "Plain text…", icon: "text", cmd: "export-text" },
          { label: "Word…", icon: "word", cmd: "export-word" },
          { label: "Excel…", icon: "excel", cmd: "export-excel" },
          { label: "Pages as images…", icon: "pageImages", cmd: "export-images" },
          { label: "Embedded images…", icon: "embedded", cmd: "export-embedded-images" },
          { label: "Takeoff CSV…", icon: "csv", cmd: "export-takeoff" },
          { label: "Markup summary (PDF)…", icon: "summary", cmd: "export-summary" },
          { label: "PDF/A…", icon: "pdfa", cmd: "pdfa" },
          { label: "Print-ready PDF…", icon: "print", cmd: "print-ready" },
        ] },
        { sep: true },
        { label: "Properties…", icon: "properties", key: "Alt+Enter", cmd: "properties" },
        { label: "Print…", icon: "print", key: "Ctrl+P", cmd: "print" },
        { label: "Print all tabs…", icon: "print", cmd: "print-all" },
      ] },
      { label: "Edit", icon: "edit", children: [
        { label: "Take snapshot", icon: "snapshot", cmd: "snapshot" },
        { label: "Paste", icon: "paste", key: "Ctrl+V", cmd: "paste" },
        { label: "Select all", icon: "page", cmd: "select-all-pages" },
        { label: "Select odd pages", icon: "page", cmd: "odd-pages" },
        { label: "Select even pages", icon: "page", cmd: "even-pages" },
        { label: "Find", icon: "find", children: [
          { label: "Find…", icon: "find", key: "Ctrl+F", cmd: "find" },
          { label: "Replace…", icon: "replace", key: "Ctrl+H", cmd: "replace" },
          { label: "Find next", icon: "go", key: "F3", cmd: "find-next" },
          { label: "Find previous", icon: "go", key: "Shift+F3", cmd: "find-prev" },
        ] },
        { label: "Mark up", icon: "highlighter", children: [
          { label: "Highlight", icon: "highlighter", cmd: "tool-highlight" },
          { label: "Underline", icon: "underline", cmd: "tool-underline" },
          { label: "Strike-through", icon: "strike", cmd: "tool-strike" },
          { label: "Note", icon: "note", cmd: "tool-note" },
          { label: "Draw", icon: "draw", cmd: "tool-draw" },
          { label: "Add text", icon: "textBox", cmd: "tool-add-text" },
          { label: "Format painter", icon: "draw", cmd: "format-painter" },
          { label: "Redact", icon: "redact", key: "Ctrl+Shift+R", cmd: "redact" },
          { label: "Edit", icon: "edit", cmd: "tool-edit" },
          { label: "Measure", icon: "ruler", key: "Alt+Shift+M", cmd: "measure" },
        ] },
        { label: "Add image…", icon: "img", cmd: "add-image" },
      ] },
      { label: "View", icon: "appearance", children: [
        { label: "Reading mode", icon: "read", state: () => !!state.reading, cmd: "reading-mode" },
        { label: "Read aloud", icon: "sounds", key: "Ctrl+Shift+L", state: () => tts.active, cmd: "read-aloud" },
        { label: "Auto-scroll", icon: "scrollDown", key: "Ctrl+Shift+U", state: () => autoScroll.on, cmd: "auto-scroll" },
        { label: "Use dark pages", icon: "grey", state: () => paperNow() === "dark", cmd: "use-dark-pages" },
        { label: "Page appearance", icon: "page", children: PAGE_APPEARANCES.map((p) => ({ label: p.label, icon: "page", state: () => settings.pageAppearance === p.id, cmd: "page-appearance", arg: p.id })) },
        { label: "Present", icon: "present", cmd: "present" },
        { sep: true },
        { label: "Zoom in", icon: "zoomIn", key: "+", cmd: "zoom-in" },
        { label: "Zoom out", icon: "zoomOut", key: "−", cmd: "zoom-out" },
        { label: "Fit width", icon: "fitWidth", key: "Ctrl+1", cmd: "fit-width" },
        { label: "Fit page", icon: "fitPage", key: "Ctrl+0", cmd: "fit-page" },
        { label: "Layout", icon: "layout", children: LAYOUTS.map((l) => ({ label: l.id === "auto" ? "Auto" : l.label + " per row", icon: "layout", state: () => String(settings.layout) === l.id, cmd: "layout", arg: l.id })) },
        { label: "Go", icon: "go", children: [
          { label: "First page", icon: "go", key: "Home", cmd: "go-first" },
          { label: "Previous page", icon: "go", key: "Page Up", cmd: "go-prev" },
          { label: "Next page", icon: "go", key: "Page Down", cmd: "go-next" },
          { label: "Last page", icon: "go", key: "End", cmd: "go-last" },
          { label: "Go to page…", icon: "page", key: "Ctrl+G", cmd: "go-goto" },
        ] },
        { label: "Sidebar", icon: "sidebar", children: [
          { label: "Pages", icon: "sidebar", cmd: "sidebar-pages" },
          { label: "Outline", icon: "outline", cmd: "sidebar-outline" },
          { label: "Hide sidebar", icon: "close", cmd: "close-sidebar" },
        ] },
        { label: "Notes", icon: "notes", children: [
          { label: "Show notes", icon: "note", cmd: "notes-show" },
          { label: "Hide notes", icon: "close", cmd: "notes-hide" },
        ] },
        { label: "Tabs", icon: "tabs", children: [
          { label: "Next tab", icon: "tabs", key: "Ctrl+Tab", cmd: "next-tab" },
          { label: "Previous tab", icon: "tabs", key: "Ctrl+Shift+Tab", cmd: "prev-tab" },
          { label: "Close tab", icon: "close", key: "Ctrl+W", cmd: "close-tab" },
        ] },
        { label: "Split view", icon: "splitView", children: [{ label: "Split view…", icon: "splitView", cmd: "split-view" }] },
        { label: "Compare", icon: "compare", children: [{ label: "Compare documents…", icon: "compare", cmd: "compare" }] },
        { sep: true },
        { label: "Customize toolbar…", icon: "tools", cmd: "customize-toolbar" },
        { label: "All commands…", icon: "palette", key: "Ctrl+Shift+P", cmd: "all-commands" },
      ] },
      { label: "Pages", icon: "page", children: [
        { label: "Rotate left", icon: "rotateL", cmd: "rotate-left" },
        { label: "Rotate right", icon: "rotateR", cmd: "rotate-right" },
        { sep: true },
        { label: "Insert", icon: "insert", children: [
          { label: "Blank page…", icon: "newTab", cmd: "insert-blank" },
          { label: "From file…", icon: "insert", key: "Ctrl+Shift+I", cmd: "insert" },
          { label: "From images…", icon: "images", cmd: "from-images" },
        ] },
        { label: "Replace pages…", icon: "replace", cmd: "replace-pages" },
        { label: "Duplicate pages", icon: "duplicate", cmd: "duplicate-pages" },
        { label: "Reverse pages", icon: "reverse", cmd: "reverse-pages" },
        { label: "Extract pages…", icon: "extract", cmd: "extract" },
        { label: "Split…", icon: "split", cmd: "split" },
        { label: "Crop…", icon: "crop", cmd: "crop" },
        { label: "Page size…", icon: "pageSize", cmd: "page-size" },
        { label: "Margins", icon: "margins", children: [
          { label: "Add margins…", icon: "margins", cmd: "add-margins" },
          { label: "Trim margins", icon: "trim", cmd: "trim-margins" },
        ] },
        { label: "Arrange on sheets…", icon: "sheets", cmd: "arrange" },
        { label: "Make a booklet…", icon: "booklet", cmd: "booklet" },
        { label: "Add header and footer…", icon: "headerFooter", cmd: "header-footer" },
        { label: "Number pages…", icon: "number", cmd: "number-pages" },
        { sep: true },
        { label: "Delete pages", icon: "delete", cmd: "delete-pages" },
      ] },
      { label: "Bookmarks", icon: "bookmark", children: [
        { label: "Add bookmark", icon: "bookmark", cmd: "add-bookmark" },
        { label: "Filter outline", icon: "outline", cmd: "filter-outline" },
        { label: "Generate outline", icon: "outline", cmd: "generate-outline" },
        { label: "Generate outline from contents", icon: "outline", cmd: "generate-outline-contents" },
        { label: "Generate outline from headings", icon: "outline", cmd: "generate-outline-headings" },
      ] },
      { label: "Tools", icon: "tools", children: [
        { label: "Fill form fields…", icon: "form", cmd: "fill-form" },
        { label: "Recognise all pages", icon: "ocr", cmd: "ocr-all" },
        { label: "Sign", icon: "sign", children: [
          { label: "Create signature…", icon: "sign", cmd: "create-signature" },
          { label: "Sign with a certificate…", icon: "lock", cmd: "sign-cert" },
        ] },
        { label: "Stamp", icon: "stamp", children: allStamps().map((st) => ({ label: st.text, icon: "stamp", state: () => settings.stamp === st.text, cmd: "set-stamp", arg: st.text })) },
        { label: "Watermark…", icon: "watermark", cmd: "watermark" },
        { label: "Remove watermarks…", icon: "unwatermark", cmd: "remove-watermarks" },
        { label: "Optimize and protect", icon: "security", children: [
          { label: "Reduce file size…", icon: "reduce", cmd: "reduce" },
          { label: "Show file size breakdown", icon: "breakdown", cmd: "size-breakdown" },
          { label: "Save a fast web view copy…", icon: "web", cmd: "fast-web-copy" },
          { label: "Convert to greyscale…", icon: "grey", cmd: "greyscale" },
          { label: "Flatten forms and markup…", icon: "flatten", cmd: "flatten" },
          { label: "Encrypt…", icon: "lock", cmd: "encrypt" },
          { label: "Restrict permissions…", icon: "restrict", cmd: "restrict" },
          { label: "Remove all metadata…", icon: "metadata", cmd: "remove-metadata" },
        ] },
        { label: "Inspect", icon: "counts", children: [
          { label: "Show security", icon: "security", cmd: "show-security" },
          { label: "Show fonts", icon: "font", cmd: "show-fonts" },
          { label: "Show attachments", icon: "attachment", cmd: "show-attachments" },
          { label: "Show page boxes", icon: "boxes", cmd: "show-page-boxes" },
          { label: "Show colour spaces", icon: "colors", cmd: "show-colour-spaces" },
          { label: "Show annotation counts", icon: "counts", cmd: "show-annotation-counts" },
          { label: "Show hidden text", icon: "hidden", cmd: "show-hidden-text" },
        ] },
        { label: "Check standards and accessibility…", icon: "access", cmd: "check-standards" },
        { label: "Repair accessibility…", icon: "repair", cmd: "repair-accessibility" },
        { sep: true },
        { label: "All tools…", icon: "allTools", cmd: "all-tools" },
      ] },
      { sep: true },
      { label: "Settings…", icon: "settings", key: "Ctrl+,", cmd: "settings" },
      { label: "Keyboard shortcuts", icon: "shortcuts", key: "Ctrl+/", cmd: "shortcuts" },
      { label: "What's new", icon: "whatsnew", cmd: "whats-new" },
      { label: "Check for updates", icon: "update", cmd: "check-update" },
      { label: "About", icon: "about", cmd: "about" },
      { sep: true },
      { label: "Exit", icon: "exit", cmd: "exit" },
    ];
  }
  function menuNode(entry) {
    if (!entry) return null;
    if (entry.sep) { const d = document.createElement("div"); d.className = "menu-sep"; return d; }
    if (entry.head) { const d = document.createElement("div"); d.className = "menu-subhead"; d.textContent = entry.head; return d; }
    if (entry.children) {
      const group = document.createElement("div"); group.className = "menu-group";
      const btn = document.createElement("button"); btn.type = "button"; btn.className = "menu-item";
      btn.innerHTML = '<span class="mi-ic">' + icon(iconName(entry.icon), 15) + '</span><span class="mi-label"></span><span class="mi-chev">' + icon("chev", 13) + "</span>";
      btn.querySelector(".mi-label").textContent = entry.label;
      const sub = document.createElement("div"); sub.className = "menu-sub";
      for (const ch of entry.children || []) { const n = menuNode(ch); if (n) sub.appendChild(n); }
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const was = group.classList.contains("open");
        for (const g of $("menuPop").querySelectorAll(".menu-group.open")) g.classList.remove("open");
        if (!was) { group.classList.add("open"); const sc = $("menuPop"); const r = btn.getBoundingClientRect(), pr = sc.getBoundingClientRect(); if (r.bottom + 160 > window.innerHeight) sc.scrollTop += Math.min(200, r.top - pr.top - 60); }
      });
      group.append(btn, sub);
      return group;
    }
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "menu-item"; btn.setAttribute("role", "menuitem");
    const checked = entry.state ? !!entry.state() : false;
    btn.innerHTML = '<span class="mi-ic">' + icon(checked ? "check" : iconName(entry.icon), 15) + '</span><span class="mi-label"></span>' + (entry.key ? '<span class="mi-key">' + esc(entry.key) + "</span>" : "");
    const lab = btn.querySelector(".mi-label"); lab.textContent = entry.label;
    if (checked) btn.classList.add("is-checked");
    btn.addEventListener("click", () => {
      closeMenu();
      const cmd = entry.cmd, arg = entry.arg;
      setTimeout(() => runCmd(cmd, arg), 10);
    });
    return btn;
  }
  function openMenu() {
    closePopover();
    const pop = $("menuPop");
    pop.innerHTML = "";
    for (const entry of mainMenuSpec()) { const n = menuNode(entry); if (n) pop.appendChild(n); }
    pop.hidden = false;
    pop.scrollTop = 0;
    $("menuScrim").classList.add("show");
    $("menuScrim").onclick = closeMenu;
    $("btnMenu").setAttribute("aria-expanded", "true");
    state.menuOpen = true;
  }
  function closeMenu() {
    const pop = $("menuPop");
    state.menuOpen = false;
    if (pop) { pop.hidden = true; pop.innerHTML = ""; }
    const sc = $("menuScrim"); if (sc) sc.classList.remove("show");
    const b = $("btnMenu"); if (b) b.setAttribute("aria-expanded", "false");
  }
  function toggleMenu() { if (state.menuOpen) closeMenu(); else openMenu(); }
  function closePopoverMenu() { if (state.menuOpen) closeMenu(); }

  /* --------------------------------------------------------------- More menu */
  function openMoreMenu(anchor) {
    const tab = activeTab();
    if (!tab || !tab.pdf) { openPopover(anchor, [{ label: "All tools…", icon: "allTools", onClick: () => runCmd("all-tools") }, { label: "Open a PDF…", icon: "open", onClick: openFilesDialog }], { align: "right" }); return; }
    const pageN = tab.currentPage || 1;
    const items = [
      { label: "All tools…", icon: "allTools", onClick: () => setTimeout(() => runCmd("all-tools"), 10) },
      { label: "Read aloud", icon: "sounds", checked: tts.active, onClick: () => setTimeout(() => runCmd("read-aloud"), 10) },
      { label: "Auto-scroll", icon: "scrollDown", checked: autoScroll.on, onClick: () => setTimeout(() => runCmd("auto-scroll"), 10) },
      { label: "Use dark pages", icon: "grey", checked: resolvedPaper() === "dark", onClick: toggleDarkPages },
      { head: "Page appearance" },
    ];
    for (const p of PAGE_APPEARANCES) items.push({ label: p.label, icon: "page", checked: settings.pageAppearance === p.id, onClick: () => { setPageAppearance(p.id); toast("Page appearance: " + p.label); } });
    items.push({ sep: true });
    items.push({ label: state.notesOpen ? "Hide notes" : "Show notes", icon: "notes", onClick: () => { if (state.notesOpen) closeNotes(); else openNotes(); } });
    items.push({ head: "Insert after page " + pageN });
    items.push({ label: "Blank page", icon: "insert", onClick: () => setTimeout(() => runCmd("insert-blank"), 10) });
    items.push({ label: "From file…", icon: "insert", onClick: () => setTimeout(() => runCmd("insert"), 10) });
    items.push({ head: "Pages" });
    items.push({ label: "Split…", icon: "split", onClick: () => setTimeout(() => runCmd("split"), 10) });
    items.push({ label: "Crop…", icon: "crop", onClick: () => setTimeout(() => runCmd("crop"), 10) });
    items.push({ label: "Watermark…", icon: "watermark", onClick: () => setTimeout(() => runCmd("watermark"), 10) });
    items.push({ label: "Add header and footer…", icon: "headerFooter", onClick: () => setTimeout(() => runCmd("header-footer"), 10) });
    items.push({ label: "Number pages…", icon: "number", onClick: () => setTimeout(() => runCmd("number-pages"), 10) });
    items.push({ head: "Add" });
    items.push({ label: "Add image…", icon: "img", onClick: () => setTimeout(() => runCmd("add-image"), 10) });
    items.push({ label: "Measure", icon: "ruler", checked: state.tool === "measure", onClick: () => setTool("measure", true) });
    items.push({ head: "Document" });
    items.push({ label: "Fill form fields…", icon: "form", onClick: () => setTimeout(() => runCmd("fill-form"), 10) });
    items.push({ label: "Reduce file size…", icon: "reduce", onClick: () => setTimeout(() => runCmd("reduce"), 10) });
    items.push({ label: "Encrypt…", icon: "lock", onClick: () => setTimeout(() => runCmd("encrypt"), 10) });
    items.push({ label: "Flatten forms and markup…", icon: "flatten", onClick: () => setTimeout(() => runCmd("flatten"), 10) });
    items.push({ label: "Replace pages…", icon: "replace", onClick: () => setTimeout(() => runCmd("replace-pages"), 10) });
    items.push({ label: "Print…", icon: "print", onClick: () => setTimeout(() => runCmd("print"), 10) });
    items.push({ sep: true });
    items.push({ label: "Customize toolbar…", icon: "tools", onClick: () => setTimeout(() => runCmd("customize-toolbar"), 10) });
    openPopover(anchor, items, { align: "right" });
  }

  /* ------------------------------------------------------- all tools dialog */
  function openTools() {
    closeMenu(); closePopover();
    const dlg = $("toolsDlg");
    $("toolsFilter").value = "";
    renderToolsGrid("");
    dlg.showModal();
  }
  function renderToolsGrid(filter) {
    const grid = $("toolsGrid"); if (!grid) return;
    const q = String(filter || "").trim().toLowerCase();
    grid.innerHTML = "";
    let any = false;
    for (const group of W.CATALOG || []) {
      const items = group.items.filter((it) => !q || it.label.toLowerCase().indexOf(q) >= 0 || group.title.toLowerCase().indexOf(q) >= 0);
      if (!items.length) continue;
      any = true;
      const g = document.createElement("div"); g.className = "tool-group";
      const h = document.createElement("h3"); h.textContent = group.title; g.appendChild(h);
      const list = document.createElement("div"); list.className = "tg-list";
      for (const it of items) {
        const b = document.createElement("button"); b.type = "button"; b.className = "tool-btn"; b.dataset.cmd = it.id;
        b.innerHTML = '<span class="ti">' + icon(iconName(it.icon), 15) + '</span><span class="tl"></span>' + (it.key ? '<span class="tk">' + esc(it.key) + "</span>" : "");
        b.querySelector(".tl").textContent = it.label;
        b.addEventListener("click", () => { $("toolsDlg").close(); setTimeout(() => runCmd(it.id), 20); });
        list.appendChild(b);
      }
      g.appendChild(list); grid.appendChild(g);
    }
    if (!any) grid.innerHTML = '<div class="side-empty" style="grid-column:1/-1">No tools match your search.</div>';
  }

  /* -------------------------------------------------------- command palette */
  const EXTRA_COMMANDS = [
    { id: "open-file", label: "Open…", icon: "open", group: "File", key: "Ctrl+O" },
    { id: "new-tab", label: "New tab", icon: "newTab", group: "File", key: "Ctrl+T" },
    { id: "close-tab", label: "Close tab", icon: "close", group: "File", key: "Ctrl+W" },
    { id: "save", label: "Save", icon: "save", group: "File", key: "Ctrl+S" },
    { id: "save-as", label: "Save as…", icon: "saveAs", group: "File", key: "Ctrl+Shift+S" },
    { id: "share", label: "Share…", icon: "share", group: "File" },
    { id: "scan", label: "Scan…", icon: "images", group: "File" },
    { id: "sample", label: "Try the sample", icon: "page", group: "File" },
    { id: "new-blank", label: "New blank PDF", icon: "newTab", group: "File" },
    { id: "find", label: "Find…", icon: "find", group: "View", key: "Ctrl+F" },
    { id: "zoom-in", label: "Zoom in", icon: "zoomIn", group: "View", key: "+" },
    { id: "zoom-out", label: "Zoom out", icon: "zoomOut", group: "View", key: "−" },
    { id: "fit-width", label: "Fit width", icon: "fitWidth", group: "View", key: "Ctrl+1" },
    { id: "fit-page", label: "Fit page", icon: "fitPage", group: "View", key: "Ctrl+0" },
    { id: "reading-mode", label: "Reading mode", icon: "read", group: "View" },
    { id: "use-dark-pages", label: "Use dark pages", icon: "grey", group: "View" },
    { id: "present", label: "Present (full screen)", icon: "present", group: "View" },
    { id: "go-first", label: "Go to first page", icon: "go", group: "View" },
    { id: "go-last", label: "Go to last page", icon: "go", group: "View" },
    { id: "go-goto", label: "Go to page…", icon: "page", group: "View", key: "Ctrl+G" },
    { id: "sidebar-pages", label: "Show page thumbnails", icon: "sidebar", group: "View" },
    { id: "sidebar-outline", label: "Show outline and bookmarks", icon: "outline", group: "View" },
    { id: "notes-show", label: "Show notes", icon: "notes", group: "View" },
    { id: "add-bookmark", label: "Add bookmark", icon: "bookmark", group: "Pages" },
    { id: "fill-form", label: "Fill form fields…", icon: "form", group: "Tools" },
    { id: "read-aloud", label: "Read aloud", icon: "sounds", group: "View", key: "Ctrl+Shift+L" },
    { id: "auto-scroll", label: "Auto-scroll", icon: "scrollDown", group: "View", key: "Ctrl+Shift+U" },
    { id: "create-signature", label: "Create signature…", icon: "sign", group: "Tools" },
    { id: "open-tools", label: "All tools…", icon: "allTools", group: "View" },
    { id: "settings", label: "Settings…", icon: "settings", group: "App", key: "Ctrl+," },
    { id: "shortcuts", label: "Keyboard shortcuts", icon: "shortcuts", group: "App", key: "Ctrl+/" },
    { id: "about", label: "About Waraq", icon: "about", group: "App" },
    { id: "exit", label: "Exit", icon: "exit", group: "App" },
  ];
  let paletteItems = [], paletteSel = 0, paletteLastQ = null;
  function allPaletteCommands() {
    const out = [];
    for (const g of W.CATALOG || []) for (const it of g.items) out.push({ id: it.id, label: it.label, icon: it.icon, group: g.title, key: it.key || "" });
    for (const e of EXTRA_COMMANDS) out.push(e);
    return out;
  }
  function openPalette() {
    closeMenu(); closePopover();
    $("paletteInput").value = "";
    paletteSel = 0; paletteLastQ = null;
    renderPalette();
    $("paletteDlg").showModal();
    setTimeout(() => { try { $("paletteInput").focus(); } catch (e) {} }, 30);
  }
  function renderPalette() {
    const q = $("paletteInput").value.trim().toLowerCase();
    if (q !== paletteLastQ) { paletteSel = 0; paletteLastQ = q; }
    const all = allPaletteCommands();
    paletteItems = q ? all.filter((c) => c.label.toLowerCase().indexOf(q) >= 0 || (c.group || "").toLowerCase().indexOf(q) >= 0) : all;
    if (paletteSel >= paletteItems.length) paletteSel = Math.max(0, paletteItems.length - 1);
    const list = $("paletteList"); list.innerHTML = "";
    if (!paletteItems.length) { list.innerHTML = '<div class="side-empty">No command matches.</div>'; return; }
    paletteItems.forEach((c, i) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "palette-item" + (i === paletteSel ? " sel" : "");
      b.innerHTML = icon(iconName(c.icon), 15) + "<span></span><span class=\"pal-group\"></span>";
      const spans = b.querySelectorAll("span"); spans[0].textContent = c.label; spans[1].textContent = (c.group || "") + (c.key ? " · " + c.key : "");
      b.addEventListener("click", () => runPaletteItem(i));
      list.appendChild(b);
    });
  }
  function runPaletteItem(i) {
    const c = paletteItems[i]; if (!c) return;
    $("paletteDlg").close();
    const id = c.id === "open-tools" ? "all-tools" : c.id;
    setTimeout(() => runCmd(id), 20);
  }
  function updatePaletteSel() {
    const items = $("paletteList").querySelectorAll(".palette-item");
    items.forEach((el, i) => el.classList.toggle("sel", i === paletteSel));
    const a = items[paletteSel]; if (a && a.scrollIntoView) { try { a.scrollIntoView({ block: "nearest" }); } catch (e) {} }
  }
  function onPaletteKey(e) {
    if (e.key === "ArrowDown") { e.preventDefault(); if (!paletteItems.length) return; paletteSel = (paletteSel + 1) % paletteItems.length; updatePaletteSel(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (!paletteItems.length) return; paletteSel = (paletteSel - 1 + paletteItems.length) % paletteItems.length; updatePaletteSel(); }
    else if (e.key === "Enter") { e.preventDefault(); runPaletteItem(paletteSel); }
    else if (e.key === "Escape") { e.preventDefault(); $("paletteDlg").close(); }
  }

  /* -------------------------------------------------- info dialogs and keys */
  function showShortcuts() {
    const rows = [
      ["Open a PDF", "Ctrl + O"], ["Save", "Ctrl + S"], ["Save as", "Ctrl + Shift + S"], ["Print", "Ctrl + P"],
      ["Find / next / previous", "Ctrl + F, F3, Shift + F3"], ["New tab / close tab", "Ctrl + T / Ctrl + W"],
      ["Next / previous tab", "Ctrl + Tab / Ctrl + Shift + Tab"], ["Go to page", "Ctrl + G"], ["Zoom in / out", "+ / −"],
      ["Fit width / fit page", "Ctrl + 1 / Ctrl + 0"], ["Next / previous page", "Page Down / Page Up"],
      ["First / last page", "Home / End"], ["Turn pages with arrows", "← / →"], ["All commands", "Ctrl + Shift + P"],
      ["Redact", "Ctrl + Shift + R"], ["Insert from file", "Ctrl + Shift + I"], ["Measure", "Alt + Shift + M"],
      ["Properties", "Alt + Enter"], ["Read aloud", "Ctrl + Shift + L"], ["Auto-scroll", "Ctrl + Shift + U"], ["Settings", "Ctrl + ,"], ["Close menu, panel or tool", "Esc"],
    ];
    const html = '<div class="shortcut-table">' + rows.map((r) => "<span>" + esc(r[0]) + "</span><kbd>" + esc(r[1]) + "</kbd>").join("") + '</div><p style="margin-top:12px">On a phone, every tool is also in the toolbar, the More menu and All tools. Turn page turning with arrow keys on or off in Settings → General.</p>';
    W.openInfo("Keyboard shortcuts", html);
  }
  function showWhatsNew() {
    const html = '<div class="about-hero"><img src="icons/logo.svg" alt=""><h3>Waraq ' + APP_VERSION + '</h3><p>Offline PDF reader and editor for Windows, Android and the web</p></div>' +
      '<div class="credit-list">' +
      '<p><b>Nuqta Arabic OCR (PC).</b> A new optional offline Arabic engine reads scanned Arabic books with vowel marks. It is a separate ~760 MB download, so the app stays small. Tesseract remains bundled and is the automatic fallback.</p>' +
      '<p><b>Read aloud.</b> View › Read aloud (Ctrl+Shift+L) speaks the page with your system voices, shows the sentence in a bar and turns pages automatically. It reads OCR text too.</p>' +
      '<p><b>Fill form fields.</b> Complete PDF text fields, tick boxes and pick options, with an optional flatten step.</p>' +
      '<p><b>Better signatures.</b> Draw, type your name or upload an image of your signature; the white background is removed automatically.</p>' +
      '<p><b>Auto-scroll.</b> Hands-free reading with three speeds (Ctrl+Shift+U).</p>' +
      '<p><b>Everything from 3.0.</b> Markups, signatures, stamps, 51 PDF tools, OCR, exports and a full offline reader.</p>' +
      '</div>';
    W.openInfo("What's new", html);
  }
  function showAbout() {
    const credits = '<div class="credit-list"><p><b>pdf.js</b> (Apache-2.0) renders pages and text layers.</p><p><b>pdf-lib</b> (MIT) writes markups and edits PDF files.</p><p><b>Tesseract.js</b> (Apache-2.0) with the <b>eng</b> and <b>ara</b> trained models (Apache-2.0) reads scanned pages.</p><p><b>Nuqta Arabic OCR</b> (Apache-2.0) and <b>llama.cpp</b> (MIT) are optional downloads for the PC app and are not bundled.</p><p>Everything runs on this device. Waraq has no accounts, no analytics and no network features.</p></div>';
    W.openInfo("About Waraq", '<div class="about-hero"><img src="icons/logo.svg" alt="Waraq"><h3>Waraq</h3><p>Version ' + APP_VERSION + ' · Offline PDF reader and editor</p></div>' + credits);
  }
  function isTypingTarget(t) {
    if (!t || !t.tagName) return false;
    const tag = t.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || !!t.isContentEditable;
  }
  function hasDocSilent() { const t = activeTab(); return !!(t && t.pdf); }
  function onKeyDown(e) {
    if (e.key === "Escape") {
      if (state.popover) { closePopover(); e.preventDefault(); return; }
      if (state.menuOpen) { closeMenu(); e.preventDefault(); return; }
      const anyDlg = document.querySelector("dialog[open]");
      if (anyDlg) return;
      if (autoScroll.on) { stopAutoScroll(); e.preventDefault(); toast("Auto-scroll off."); return; }
      if (!isTypingTarget(e.target)) { if (window.__waraqHandleBack && window.__waraqHandleBack()) e.preventDefault(); }
      return;
    }
    if (document.querySelector("dialog[open]") || state.settingsOpen || isTypingTarget(e.target)) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = String(e.key || "").toLowerCase();
    if (mod && e.shiftKey && k === "l") { e.preventDefault(); toggleReadAloud(); return; }
    if (mod && e.shiftKey && k === "u") { e.preventDefault(); toggleAutoScroll(); return; }
    if (mod && !e.shiftKey && k === "o") { e.preventDefault(); openFilesDialog(); return; }
    if (mod && e.shiftKey && k === "s") { e.preventDefault(); runCmd("save-as"); return; }
    if (mod && !e.shiftKey && k === "s") { e.preventDefault(); runCmd("save"); return; }
    if (mod && !e.shiftKey && k === "f") { e.preventDefault(); openSearch(); return; }
    if (mod && e.shiftKey && k === "p") { e.preventDefault(); openPalette(); return; }
    if (mod && !e.shiftKey && k === "p") { e.preventDefault(); runCmd("print"); return; }
    if (mod && !e.shiftKey && k === "t") { e.preventDefault(); newTab(); return; }
    if (mod && !e.shiftKey && k === "w") { e.preventDefault(); requestCloseTab(activeTab()); return; }
    if (mod && !e.shiftKey && k === "g") { e.preventDefault(); goToPageDialog(); return; }
    if (mod && k === "0") { e.preventDefault(); runCmd("fit-page"); return; }
    if (mod && k === "1") { e.preventDefault(); runCmd("fit-width"); return; }
    if (mod && k === ",") { e.preventDefault(); openSettings(); return; }
    if (mod && k === "/") { e.preventDefault(); showShortcuts(); return; }
    if (mod && k === "h") { e.preventDefault(); runCmd("replace"); return; }
    if (mod && e.shiftKey && k === "r") { e.preventDefault(); runCmd("redact"); return; }
    if (mod && e.shiftKey && k === "i") { e.preventDefault(); runCmd("insert"); return; }
    if (mod && k === "tab") { e.preventDefault(); cycleTab(e.shiftKey ? -1 : 1); return; }
    if (e.altKey && e.shiftKey && k === "m") { e.preventDefault(); runCmd("measure"); return; }
    if (e.altKey && k === "enter") { e.preventDefault(); runCmd("properties"); return; }
    if (e.key === "F3") { e.preventDefault(); if (!state.search.open) openSearch(); else searchStep(e.shiftKey ? -1 : 1); return; }
    if (mod || e.altKey) return;
    if (e.key === "+" || e.key === "=") { e.preventDefault(); if (hasDocSilent()) zoomStep(1); return; }
    if (e.key === "-" || e.key === "_") { e.preventDefault(); if (hasDocSilent()) zoomStep(-1); return; }
    if (!hasDocSilent()) return;
    if (e.key === "PageDown") { e.preventDefault(); runCmd("go-next"); return; }
    if (e.key === "PageUp") { e.preventDefault(); runCmd("go-prev"); return; }
    if (!settings.arrowNav) return;
    if (e.key === "ArrowRight") { e.preventDefault(); runCmd("go-next"); return; }
    if (e.key === "ArrowLeft") { e.preventDefault(); runCmd("go-prev"); return; }
    if (e.key === "Home") { e.preventDefault(); runCmd("go-first"); return; }
    if (e.key === "End") { e.preventDefault(); runCmd("go-last"); return; }
  }

  /* ------------------------------------------------------------ back button */
  function closeAnyModal() {
    for (const id of ["toolsDlg", "paletteDlg", "ocrDlg", "sigDlg"]) {
      const d = $(id);
      if (d && d.open) { if (id === "ocrDlg") cancelOcr(); else d.close(); return true; }
    }
    if (dlgEl.open) { if (dlgHooks) dlgHooks.cancel(); else dlgEl.close(); return true; }
    return false;
  }
  window.__waraqHandleBack = function () {
    if (closeAnyModal()) return true;
    if (state.settingsOpen) { closeSettings(); return true; }
    if (state.popover) { closePopover(); return true; }
    if (state.menuOpen) { closeMenu(); return true; }
    if (state.gesture) { finishGesture(true); return true; }
    if (state.sidebarOpen) { closeSidebar(); return true; }
    if (state.notesOpen) { closeNotes(); return true; }
    const bar = $("selBar");
    if (bar && !bar.hidden) { hideSelBar(true); clearNativeSelection(); return true; }
    if (state.tool) { setTool(null); return true; }
    if (state.reading) { toggleReadingMode(); return true; }
    if (state.search.open) { closeSearch(); return true; }
    const tab = activeTab();
    if (tab && tab.pdf) { requestCloseTab(tab); return true; }
    return false;
  };

  /* ------------------------------------------------------- settings screen */
  const SETTINGS_SECTIONS = [
    { id: "general", label: "General", icon: "general" },
    { id: "appearance", label: "Appearance", icon: "appearance" },
    { id: "sounds", label: "Sounds", icon: "sounds" },
    { id: "shortcuts", label: "Keyboard shortcuts", icon: "shortcuts" },
    { id: "agents", label: "Agents", icon: "agents" },
    { id: "plugins", label: "Plugins", icon: "plugins" },
    { id: "ocr", label: "Text recognition", icon: "ocr" },
    { id: "signatures", label: "Signatures", icon: "sign" },
    { id: "troubleshooting", label: "Troubleshooting", icon: "troubleshooting" },
    { id: "about", label: "About", icon: "about" },
  ];
  const SHORTCUT_ROWS = [
    ["Open a PDF", "Ctrl + O"], ["Save", "Ctrl + S"], ["Save as", "Ctrl + Shift + S"], ["Print", "Ctrl + P"],
    ["Find / next / previous", "Ctrl + F, F3, Shift + F3"], ["New tab / close tab", "Ctrl + T / Ctrl + W"],
    ["Next / previous tab", "Ctrl + Tab / Ctrl + Shift + Tab"], ["Go to page", "Ctrl + G"], ["Zoom in / out", "+ / −"],
    ["Fit width / fit page", "Ctrl + 1 / Ctrl + 0"], ["Next / previous page", "Page Down / Page Up"],
    ["First / last page", "Home / End"], ["Turn pages with arrows", "← / →"], ["All commands", "Ctrl + Shift + P"],
    ["Redact", "Ctrl + Shift + R"], ["Insert from file", "Ctrl + Shift + I"], ["Measure", "Alt + Shift + M"],
    ["Properties", "Alt + Enter"], ["Read aloud", "Ctrl + Shift + L"], ["Auto-scroll", "Ctrl + Shift + U"], ["Settings", "Ctrl + ,"], ["Close menu, panel or tool", "Esc"],
  ];
  function openSettings(section) {
    closeMenu(); closePopover(); closeSidebar(); closeNotes();
    state.settingsOpen = true;
    if (section) state.settingsSection = section;
    $("settingsScreen").hidden = false;
    renderSettingsNav();
    renderSettingsSection();
    if (state.settingsSection === "ocr") refreshNuqtaSection();
  }
  function closeSettings() {
    state.settingsOpen = false;
    $("settingsScreen").hidden = true;
    applyAppearance();
  }
  function renderSettingsNav() {
    const nav = $("settingsNav"); if (!nav) return;
    let html = '<button type="button" class="set-back" data-nav="__back">' + icon("back", 15) + "Back</button>";
    for (const s of SETTINGS_SECTIONS) html += '<button type="button" class="set-nav-item" role="tab" data-nav="' + s.id + '" aria-selected="' + (state.settingsSection === s.id ? "true" : "false") + '">' + icon(s.icon, 15) + "<span>" + esc(s.label) + "</span></button>";
    nav.innerHTML = html;
    nav.querySelectorAll("[data-nav]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.nav;
      if (id === "__back") { closeSettings(); return; }
      state.settingsSection = id;
      renderSettingsNav(); renderSettingsSection();
      $("settingsContent").scrollTop = 0;
      if (id === "ocr") refreshNuqtaSection();
    }));
  }
  function swRow(key, title, desc) {
    return '<div class="set-row"><div class="set-row-main"><div class="set-row-title">' + esc(title) + '</div>' + (desc ? '<div class="set-row-desc">' + esc(desc) + "</div>" : "") + '</div><div class="set-ctl"><button type="button" class="switch" role="switch" aria-label="' + esc(title) + '" aria-checked="' + (settings[key] ? "true" : "false") + '" data-set="' + key + '"></button></div></div>';
  }
  function linkRow(title, desc, label, act, extra) {
    return '<div class="set-row"><div class="set-row-main"><div class="set-row-title">' + esc(title) + '</div><div class="set-row-desc">' + esc(desc) + '</div></div><div class="set-ctl"><button type="button" class="btn sm ' + ((extra && extra.kind) || "") + '" data-act="' + act + '">' + esc(label) + "</button></div></div>";
  }
  function staticRow(title, desc, value) {
    return '<div class="set-row"><div class="set-row-main"><div class="set-row-title">' + esc(title) + '</div><div class="set-row-desc">' + esc(desc) + '</div></div><div class="set-ctl" style="color:var(--muted);font-size:12px;font-weight:500">' + esc(value) + "</div></div>";
  }
  function segHtml(key, current, options) {
    return '<div class="seg" role="group">' + options.map((o) => '<button type="button" data-seg="' + key + '" data-val="' + esc(o[0]) + '" aria-pressed="' + (current === o[0] ? "true" : "false") + '">' + esc(o[1]) + "</button>").join("") + "</div>";
  }
  function renderSettingsSection() {
    const box = $("settingsContent"); if (!box) return;
    const sec = state.settingsSection;
    let html = "";
    if (sec === "general") {
      html += "<h1>General</h1><div class=\"set-card\">";
      html += staticRow("Language", "The interface language.", "English");
      html += linkRow("Default PDF reader", "Android asks which app opens PDFs. Set Waraq as the default in system settings.", "Open settings", "app-settings");
      html += swRow("reopenOnLaunch", "Reopen documents on launch", "Opens your most recent document from this device when Waraq starts.");
      html += swRow("quitOnCloseLast", "Quit when closing last tab", "Close the app instead of showing a new empty tab (Android app only).");
      html += swRow("keepRecent", "Keep recent files", "Store up to six documents on this device so you can reopen them from the start screen.");
      html += swRow("smoothScroll", "Smooth scrolling", "Animate jumps to pages and search results.");
      html += '<div class="set-row"><div class="set-row-main"><div class="set-row-title">Auto-scroll speed</div><div class="set-row-desc">Used by View › Auto-scroll (Ctrl+Shift+U). Scroll or press Esc to stop.</div></div><div class="set-ctl">' + segHtml("autoScrollSpeed", settings.autoScrollSpeed === "slow" || settings.autoScrollSpeed === "fast" ? settings.autoScrollSpeed : "medium", [["slow", "Slow"], ["medium", "Medium"], ["fast", "Fast"]]) + "</div></div>";
      html += swRow("arrowNav", "Arrow key navigation", "Left and right arrow keys turn pages when a keyboard is connected.");
      html += staticRow("Print orientation", "Android's print service chooses the orientation automatically.", "Automatic");
      html += swRow("autoSave", "Save changes automatically", "On Android, Waraq writes the PDF with your markups to Downloads/Waraq shortly after each change. The original file is not touched.");
      html += linkRow("Settings file", "Settings, signatures and stamps are stored on this device only.", "Reset settings", "reset-settings");
      html += '</div><div class="set-label">Active content</div><div class="set-card">';
      html += staticRow("Run document scripts", "JavaScript inside PDFs is never executed, for your safety.", "Off");
      html += staticRow("Audio and video", "Embedded media is not played in this reader.", "Off");
      html += staticRow("3D models", "3D PDF content is not rendered.", "Off");
      html += staticRow("SyncTeX", "SyncTeX source synchronisation is a desktop feature.", "Off");
      html += '</div><div class="set-label">Updates and stamps</div><div class="set-card">';
      html += linkRow("Updates", "Waraq " + APP_VERSION + " is installed. Updates are never downloaded in the background.", "Check for updates", "check-update");
      html += linkRow("Stamps", "Built-in stamps: Approved, Rejected, Draft, Final, Confidential, Received, Reviewed, For comment. New stamps appear in the Stamp menu.", "New stamp…", "new-stamp");
      html += "</div>";
    } else if (sec === "appearance") {
      const curTheme = resolvedTheme();
      html += "<h1>Appearance</h1><div class=\"set-label\">App</div><div class=\"set-card\">";
      html += '<div class="set-row"><div class="set-row-main"><div class="set-row-title">Theme</div><div class="set-row-desc">Choose Light, Dark or follow the system.</div></div><div class="set-ctl">' + segHtml("appearance", settings.appearance, [["system", "System"], ["light", "Light"], ["dark", "Dark"]]) + "</div></div>";
      let sw = "";
      for (const c of THEME_COLORS) {
        const bg = c.id === "bw" ? "linear-gradient(135deg,#f5f5f5 50%,#18181b 50%)" : c.hex;
        sw += '<button type="button" class="swatch" data-accent="' + c.id + '" aria-label="' + esc(c.label) + '" title="' + esc(c.label) + '" aria-pressed="' + (settings.accent === c.id ? "true" : "false") + '" style="background:' + bg + '"></button>';
      }
      const curAccent = THEME_COLORS.find((c) => c.id === settings.accent) || THEME_COLORS[1];
      sw += '<span class="swatch-name">' + esc(curAccent.label) + "</span>";
      html += '<div class="set-row stack"><div class="set-row-main"><div class="set-row-title">Theme colour</div><div class="set-row-desc">Accent used for buttons, selections and active tools.</div></div><div class="swatches">' + sw + "</div></div>";
      html += '</div><div class="set-label">Pages</div>';
      html += '<div class="pa-grid" style="padding:2px 2px 4px">';
      for (const p of PAGE_APPEARANCES) html += '<button type="button" class="pa-card ' + p.cls + '" data-pa="' + p.id + '" aria-pressed="' + (settings.pageAppearance === p.id ? "true" : "false") + '"><div class="pa-prev">' + p.glyph + "</div><span>" + esc(p.label) + "</span></button>";
      html += "</div>";
      if (settings.pageAppearance === "custom") {
        html += '<div class="set-card" style="margin-top:12px"><div class="set-row"><div class="set-row-main"><div class="set-row-title">Custom page colour</div><div class="set-row-desc">Tint applied to pages in Custom mode.</div></div><div class="set-ctl"><input type="color" id="customPaper" value="' + esc(settings.customPaper) + '" aria-label="Custom page colour" style="width:44px;height:34px;padding:2px;background:var(--input);border:1px solid var(--line);border-radius:6px"></div></div></div>';
      }
      html += '<p class="set-row-desc" style="margin:10px 2px 0">Page appearance changes how pages look on screen only. Saved PDFs keep their original colours.</p>';
      html += '<div class="set-label">Pictures</div><div class="set-card">';
      html += swRow("keepImageColors", "Keep image colours on dark pages", "Approximate on Android: softens the dark-page inversion so pictures look less negative.");
      html += "</div>";
      void curTheme;
    } else if (sec === "sounds") {
      html += "<h1>Sounds</h1><div class=\"set-card\">";
      html += swRow("sounds", "Play sounds for actions", "A soft tick when you add markups or save. Generated on the device; no sound files are used.");
      html += linkRow("Preview", "Play the confirmation sound.", "Play", "test-sound");
      html += "</div>";
    } else if (sec === "shortcuts") {
      html += '<h1>Keyboard shortcuts</h1><div class="set-card" style="padding:14px"><div class="shortcut-table">' + SHORTCUT_ROWS.map((r) => "<span>" + esc(r[0]) + "</span><kbd>" + esc(r[1]) + "</kbd>").join("") + '</div></div><p class="set-row-desc" style="margin:0 2px">Shortcuts work with a physical or Bluetooth keyboard. On a phone, every tool is also in the toolbar, the More menu and All tools.</p>';
    } else if (sec === "agents") {
      html += '<h1>Agents</h1><div class="set-card">' + staticRow("Built-in agents", "Agents in the desktop app can summarise, translate or rewrite a document with an AI model. Waraq is fully offline and has no AI agents, so nothing in your documents ever leaves this device.", "Not included") + staticRow("Local models", "No AI models are downloaded or stored by Waraq.", "None") + "</div>";
    } else if (sec === "plugins") {
      html += '<h1>Plugins</h1><div class="set-card">' + staticRow("Plugins", "Plugins are not available on Android. Every tool in Waraq is built in and works offline.", "Not included") + staticRow("All tools", "Merge, split, crop, watermark, OCR, export and the other built-in tools are in the All tools dialog.", "Built in") + "</div>";
    } else if (sec === "ocr") {
      html += "<h1>Text recognition</h1>";
      if (nuqtaAvailable()) {
        const st = state.nuqta.status;
        const installed = !!(st && st.installed);
        html += '<div class="set-label">Arabic OCR engine</div><div class="set-card">';
        html += '<div class="set-row"><div class="set-row-main"><div class="set-row-title">Engine</div><div class="set-row-desc">Tesseract is bundled and fast. Nuqta is a local Arabic AI model with much higher accuracy on scanned Arabic books and vowel marks (tashkeel). Tesseract stays the automatic fallback. Nuqta is used when the language includes Arabic.</div></div><div class="set-ctl">' + segHtml("ocrEngine", settings.ocrEngine === "nuqta" ? "nuqta" : "tesseract", [["tesseract", "Tesseract"], ["nuqta", "Nuqta"]]) + "</div></div>";
        html += '<div class="set-row"><div class="set-row-main"><div class="set-row-title">Nuqta output</div><div class="set-row-desc">As written keeps the vowel marks that are visible in the image. No diacritics removes them.</div></div><div class="set-ctl">' + segHtml("nuqtaMode", settings.nuqtaMode === "bare" ? "bare" : "as-written", [["as-written", "As written"], ["bare", "No diacritics"]]) + "</div></div>";
        html += '<div class="set-row"><div class="set-row-main"><div class="set-row-title">Speed and accuracy</div><div class="set-row-desc">Nuqta runs offline on your CPU. Best reads the page at 2.4 MP for the highest accuracy (about 1–2 minutes a page). Faster uses 1.2 MP for a quicker result with slightly lower accuracy.</div></div><div class="set-ctl">' + segHtml("nuqtaQuality", settings.nuqtaQuality === "fast" ? "fast" : "best", [["best", "Best"], ["fast", "Faster"]]) + "</div></div>";
        html += "</div>";
        html += '<div class="set-label">Nuqta model pack</div><div class="set-card">';
        if (installed) {
          html += '<div class="set-row"><div class="set-row-main"><div class="set-row-title">Nuqta Arabic OCR pack</div><div class="set-row-desc">Installed · ' + esc(st.dir || "") + ' · model ' + W.fmtBytes(st.model_bytes || 0) + '. Works offline.</div></div><div class="set-ctl" style="color:var(--ok);font-size:12px;font-weight:600">Installed</div></div>';
          if (st.running) html += '<div class="set-row"><div class="set-row-main"><div class="set-row-title">Engine process</div><div class="set-row-desc">Loaded and waiting for the next page. It stops when Waraq exits.</div></div><div class="set-ctl"><button type="button" class="btn sm" data-act="nuqta-stop">Stop engine</button></div></div>';
          html += '<div class="set-row"><div class="set-row-main"><div class="set-row-title">Remove pack</div><div class="set-row-desc">Frees about 760 MB. Tesseract OCR stays available.</div></div><div class="set-ctl"><button type="button" class="btn sm danger" data-act="nuqta-remove">Remove</button></div></div>';
        } else {
          html += '<div class="set-row"><div class="set-row-main"><div class="set-row-title">Nuqta Arabic OCR pack</div><div class="set-row-desc">Not installed. The base app stays small: the pack is a separate download of about 760 MB (Nuqta 0.8B model 560 MB, vision encoder 205 MB, llama.cpp runtime 28 MB). It is fetched from Hugging Face and GitHub, never bundled in the installer.</div></div><div class="set-ctl"><button type="button" class="btn sm primary" data-act="nuqta-download"' + (state.nuqta.downloading ? " disabled" : "") + '>' + (state.nuqta.downloading ? "Downloading…" : "Download pack") + "</button></div></div>";
          html += '<div class="set-row"><div class="set-row-main"><div class="set-row-title">Use an existing pack folder</div><div class="set-row-desc">Already have llama-server.exe and the two Nuqta .gguf files? Choose the folder that contains them.</div></div><div class="set-ctl"><button type="button" class="btn sm" data-act="nuqta-locate"' + (state.nuqta.downloading ? " disabled" : "") + '>Choose folder…</button></div></div>';
        }
        if (state.nuqta.downloading) {
          const p = state.nuqta.progress || { phase: "start", percent: 0, overall: 0, overall_total: 792427762 };
          const pct = clamp(Number(p.percent) || 0, 0, 100);
          html += '<div class="nuqta-prog"><div class="ocr-meta"><span id="nuqtaProgText">' + esc(nuqtaPhaseLabel(p.phase, p.file)) + '</span><span id="nuqtaProgPct">' + Math.round(pct) + '%</span></div><div class="ocr-track"><div class="ocr-fill" id="nuqtaProgFill" style="width:' + pct.toFixed(1) + '%"></div></div><div class="nuqta-bytes" id="nuqtaProgBytes">' + W.fmtBytes(p.overall || 0) + " / " + W.fmtBytes(p.overall_total || 792427762) + " · keep Waraq open</div></div>";
        }
        html += "</div>";
        html += '<div class="set-label">Fallback engine (bundled Tesseract)</div>';
      } else {
        html += '<div class="set-card">' + staticRow("Nuqta Arabic OCR", "The optional Nuqta engine is available in the Windows PC app. On Android and the web, Tesseract reads Arabic and English offline.", "PC app only") + "</div>";
      }
      html += '<div class="set-card">';
      html += swRow("autoOcr", "Automatic text recognition", "When you open a scanned PDF, Waraq starts recognising the pages that have no text. A progress sheet shows how it is going and you can cancel it.");
      html += '<div class="set-row"><div class="set-row-main"><div class="set-row-title">Recognition languages</div><div class="set-row-desc">Choose which language models OCR uses. Arabic text is shown right-to-left and can be selected and copied.</div></div><div class="set-ctl">' + segHtml("ocrLang", settings.ocrLang, OCR_LANGS.map((l) => [l.id, l.label])) + "</div></div>";
      html += '</div><div class="set-label">Recognition models</div><div class="set-card">';
      html += '<div class="set-row"><div class="set-row-main"><div class="set-row-title">English</div><div class="set-row-desc">eng.traineddata · bundled with the app, works offline.</div></div><div class="set-ctl" style="color:var(--ok);font-size:12px;font-weight:600">Installed</div></div>';
      html += '<div class="set-row"><div class="set-row-main"><div class="set-row-title">Arabic — العربية</div><div class="set-row-desc">ara.traineddata · bundled with the app, right-to-left text supported.</div></div><div class="set-ctl" style="color:var(--ok);font-size:12px;font-weight:600">Installed</div></div>';
      html += '</div><div class="set-card"><div class="set-row"><div class="set-row-main"><div class="set-row-title">Recognise all pages</div><div class="set-row-desc">Reads every page that has no text yet and adds a selectable, copyable text layer.</div></div><div class="set-ctl"><button type="button" class="btn sm primary" data-act="ocr-all">Run OCR</button></div></div></div>';
    } else if (sec === "signatures") {
      html += '<h1>Signatures</h1><div class="set-card"><div class="set-row"><div class="set-row-main"><div class="set-row-title">Saved signatures</div><div class="set-row-desc">Draw, type or upload a signature once, then tap a page with the Sign tool to place it. Signatures are written into the PDF when you save.</div></div><div class="set-ctl"><button type="button" class="btn sm primary" data-act="new-sig">Create signature…</button></div></div></div>';
      const sigs = settings.signatures || [];
      if (!sigs.length) html += '<div class="set-card">' + staticRow("No signatures yet", "Tap Create signature… to draw, type your name or upload an image.", "") + "</div>";
      else {
        html += '<div class="set-card">';
        sigs.forEach((s, i) => {
          html += '<div class="set-row"><div class="set-row-main" style="flex:1"><div class="set-row-title">Signature ' + (i + 1) + (settings.activeSig === s.id ? ' <span style="color:var(--accent);font-size:11px">· active</span>' : '') + '</div><div style="background:#fff;border-radius:6px;padding:4px 8px;margin-top:6px;display:inline-block;max-width:100%"><img src="' + s.dataUrl + '" alt="Signature ' + (i + 1) + '" style="height:44px;max-width:220px;display:block;object-fit:contain"></div></div><div class="set-ctl"><button type="button" class="btn sm" data-sig-use="' + s.id + '">Use</button><button type="button" class="btn sm danger" data-sig-del="' + s.id + '">Delete</button></div></div>';
        });
        html += "</div>";
      }
      html += '<div class="set-label">Certificates</div><div class="set-card">' + staticRow("Sign with a certificate", "Certificate-based digital signatures (PKCS#12) are not available in this offline build. Use a drawn, typed or uploaded signature instead. It is baked into the PDF when you save.", "Not included") + "</div>";
    } else if (sec === "troubleshooting") {
      html += "<h1>Troubleshooting</h1><div class=\"set-card\">";
      html += linkRow("Diagnostics", "App version, runtime and storage details.", "Show", "diagnostics");
      html += linkRow("Reload the app", "Close and reopen the interface. Open documents are closed.", "Reload", "reload");
      html += linkRow("Clear OCR text", "Remove recognised text from the open document (the file is not changed).", "Clear", "clear-ocr");
      html += linkRow("Clear recent documents", "Remove all documents saved on this device for the start screen.", "Clear", "clear-recent");
      html += "</div>";
    } else if (sec === "about") {
      html += '<h1>About</h1><div class="set-card"><div class="settings-about"><img src="icons/logo.svg" alt="Waraq logo"><div><h2>Waraq</h2><p>Version ' + APP_VERSION + ' · Offline PDF reader and editor for Windows, Android and the web</p></div></div></div>';
      html += '<div class="set-card">' + linkRow("What's new", "See what is new in this version.", "Open", "whats-new") + linkRow("Keyboard shortcuts", "See all keyboard shortcuts.", "Open", "shortcuts") + linkRow("Check for updates", "You are running the latest build.", "Check", "check-update") + "</div>";
      html += '<div class="set-label">Built with</div><div class="set-card" style="padding:14px"><div class="credit-list"><p><b>pdf.js</b> (Apache-2.0) renders pages and text layers.</p><p><b>pdf-lib</b> (MIT) writes markups and edits PDF files.</p><p><b>Tesseract.js</b> (Apache-2.0) with the <b>eng</b> and <b>ara</b> trained models (Apache-2.0) reads scanned pages.</p><p><b>Nuqta Arabic OCR</b> (Apache-2.0) and <b>llama.cpp</b> (MIT) are optional downloads for the PC app and are not bundled.</p><p>Everything runs on this device. Waraq has no accounts, no analytics and no network features.</p></div></div>';
      html += '<p class="set-row-desc" style="margin:10px 2px">Waraq keeps its name and logo. Its interface and tools follow the Darkline desktop PDF editor, rebuilt for touch screens.</p>';
    }
    box.innerHTML = html;
    wireSettings(sec);
  }
  function applySettingEffect(key) {
    if (key === "keepRecent" && !settings.keepRecent) clearRecent();
    if (key === "keepImageColors") applyAppearance();
    if (key === "keepRecent") loadRecent();
  }
  function wireSettings(sec) {
    const box = $("settingsContent"); if (!box) return;
    box.querySelectorAll("[data-set]").forEach((b) => b.addEventListener("click", () => {
      const key = b.dataset.set;
      settings[key] = !settings[key];
      saveSettings();
      applySettingEffect(key);
      renderSettingsSection();
    }));
    box.querySelectorAll('[data-seg="appearance"]').forEach((b) => b.addEventListener("click", () => {
      settings.appearance = b.dataset.val; saveSettings(); applyAppearance(); renderSettingsSection();
      if (state.sidebarOpen) renderSidebarIfPages();
    }));
    box.querySelectorAll("[data-accent]").forEach((b) => b.addEventListener("click", () => {
      settings.accent = b.dataset.accent; saveSettings(); applyAppearance(); renderSettingsSection();
    }));
    box.querySelectorAll("[data-pa]").forEach((b) => b.addEventListener("click", () => {
      settings.pageAppearance = b.dataset.pa; saveSettings(); applyAppearance(); renderSettingsSection();
      const tab = activeTab(); if (tab && tab.pdf) { for (const p of tab.pages) { if (p.ocr && !p.ocrLayer.hidden) renderOcrLayer(tab, p); } }
    }));
    box.querySelectorAll('[data-seg="ocrLang"]').forEach((b) => b.addEventListener("click", () => {
      settings.ocrLang = b.dataset.val; saveSettings(); renderSettingsSection();
      const lab = OCR_LANGS.find((l) => l.id === settings.ocrLang);
      toast("OCR language: " + (lab ? lab.label : settings.ocrLang));
    }));
    box.querySelectorAll('[data-seg="ocrEngine"], [data-seg="nuqtaMode"], [data-seg="nuqtaQuality"], [data-seg="autoScrollSpeed"]').forEach((b) => b.addEventListener("click", () => {
      const key = b.dataset.seg;
      settings[key] = b.dataset.val; saveSettings(); renderSettingsSection();
      if (key === "ocrEngine") {
        if (b.dataset.val === "nuqta") toast(state.nuqta.status && state.nuqta.status.installed ? "Arabic OCR engine: Nuqta" : "Nuqta selected. Download the pack below; Tesseract is used until then.");
        else toast("Arabic OCR engine: Tesseract");
      } else if (key === "autoScrollSpeed") {
        toast("Auto-scroll speed: " + b.dataset.val);
      }
    }));
    const cp = $("customPaper");
    if (cp) cp.addEventListener("input", () => { settings.customPaper = cp.value; saveSettings(); applyAppearance(); });
    box.querySelectorAll("[data-sig-use]").forEach((b) => b.addEventListener("click", () => {
      settings.activeSig = b.dataset.sigUse; saveSettings(); renderSettingsSection(); toast("Signature selected. Tap the page with the Sign tool.");
    }));
    box.querySelectorAll("[data-sig-del]").forEach((b) => b.addEventListener("click", () => {
      settings.signatures = settings.signatures.filter((s) => s.id !== b.dataset.sigDel);
      if (settings.activeSig === b.dataset.sigDel) settings.activeSig = (settings.signatures[0] || {}).id || null;
      saveSettings(); renderSettingsSection(); toast("Signature deleted.");
    }));
    box.querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", async () => {
      const act = b.dataset.act;
      if (act === "app-settings") {
        if (isNative() && window.WaraqAndroid.openAppSettings) { try { window.WaraqAndroid.openAppSettings(); return; } catch (e) {} }
        toast("Open Android Settings › Apps › Waraq › Open by default to make Waraq the default PDF reader.");
      } else if (act === "reset-settings") {
        const ok = await W.openInfo("Reset settings", "<p>Reset every setting to its default value? Saved signatures and custom stamps are removed too.</p>", [{ label: "Cancel", kind: "ghost" }, { label: "Reset", kind: "danger", value: true }]);
        if (!ok) return;
        settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
        saveSettings(); applyAppearance(); renderSettingsNav(); renderSettingsSection();
        toast("Settings reset.");
      } else if (act === "check-update") checkUpdate();
      else if (act === "new-stamp") {
        const v = await W.openForm({ title: "New stamp", fields: [{ name: "text", label: "Stamp text", value: "", placeholder: "e.g. PAID" }], submitLabel: "Save stamp" });
        if (!v) return;
        const text = String(v.text || "").trim();
        if (!text) { toast("Type the stamp text."); return; }
        if (!allStamps().some((s) => s.text.toLowerCase() === text.toLowerCase())) settings.customStamps.push({ text, color: "#c92a2a" });
        settings.stamp = text; saveSettings(); toast('Stamp "' + text + '" added.');
      } else if (act === "nuqta-download") nuqtaDownloadPack();
      else if (act === "nuqta-locate") nuqtaLocatePack();
      else if (act === "nuqta-remove") nuqtaRemovePack();
      else if (act === "nuqta-stop") nuqtaStopEngine();
      else if (act === "test-sound") playTick(true);
      else if (act === "ocr-all") { closeSettings(); setTimeout(() => runOcrAll(), 30); }
      else if (act === "new-sig") openSigDialog();
      else if (act === "reload") location.reload();
      else if (act === "clear-ocr") {
        const tab = activeTab();
        if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
        tab.ocr = {}; tab.textByPage = {}; tab.pages = []; tab.scale = 0;
        if (tab.id === state.activeId) activateTab(tab.id);
        closeSettings(); toast("OCR text cleared.");
      } else if (act === "clear-recent") {
        const ok = await W.openInfo("Clear recent documents", "<p>Remove all documents saved on this device for the start screen? The files themselves are not deleted.</p>", [{ label: "Cancel", kind: "ghost" }, { label: "Clear", kind: "danger", value: true }]);
        if (ok) { await clearRecent(); toast("Recent documents cleared."); }
      } else if (act === "diagnostics") {
        let extra = "";
        try {
          if (navigator.storage && navigator.storage.estimate) { const est = await navigator.storage.estimate(); extra += '<dt>Storage used</dt><dd>' + W.fmtBytes(est.usage || 0) + ' of ' + W.fmtBytes(est.quota || 0) + "</dd>"; }
        } catch (e) {}
        let sw = "n/a";
        if (isDesktop()) sw = "Not used";
        else { try { if (navigator.serviceWorker && navigator.serviceWorker.controller) sw = "Controlling the page"; else if (navigator.serviceWorker) sw = "Not controlling"; } catch (e) {} }
        const tab = activeTab();
        const err = W.openInfo("Diagnostics", '<dl class="kv"><dt>App version</dt><dd>' + APP_VERSION + '</dd><dt>Runtime</dt><dd>' + (isNative() ? "Android app" : isDesktop() ? "Desktop app" : "Browser at " + esc(location.protocol)) + '</dd><dt>Theme</dt><dd>' + esc(resolvedTheme()) + ' · ' + esc(settings.accent) + '</dd><dt>pdf.js</dt><dd>' + (window.pdfjsLib ? "loaded" : "missing") + '</dd><dt>pdf-lib</dt><dd>' + (window.PDFLib ? "loaded" : "missing") + '</dd><dt>Tesseract.js</dt><dd>' + (window.Tesseract ? "loaded" : "missing") + (state.ocr.workerLang ? " · worker " + esc(state.ocr.workerLang) : "") + '</dd>' + (isDesktop() ? '<dt>Nuqta OCR</dt><dd>' + (state.nuqta.status ? (state.nuqta.status.installed ? "installed" + (state.nuqta.status.running ? ", engine running" : "") : "not installed") : "not checked") + '</dd>' : '') + '<dt>Service worker</dt><dd>' + esc(sw) + '</dd><dt>Recent documents</dt><dd>' + state.recent.length + '</dd>' + (tab && tab.pdf ? '<dt>Open document</dt><dd>' + esc(tab.name) + " · " + tab.numPages + " pages · " + W.fmtBytes(tab.bytes.byteLength) + "</dd>" : "") + extra + '</dl>');
        void err;
      } else if (act === "whats-new") showWhatsNew();
      else if (act === "shortcuts") showShortcuts();
    }));
  }

  /* ------------------------------------------------------------- soft sound */
  let audioCtx = null;
  function playTick(force) {
    if (!settings.sounds && !force) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const t0 = audioCtx.currentTime;
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(760, t0);
      o.frequency.exponentialRampToValueAtTime(520, t0 + 0.06);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t0); o.stop(t0 + 0.11);
    } catch (e) {}
  }

  /* ------------------------------------------------------------------ boot */
  async function boot() {
    applyAppearance();
    const warn = $("libWarn");
    if (warn && (!window.pdfjsLib || !window.PDFLib)) warn.hidden = false;
    if (window.pdfjsLib) {
      try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_BASE + "pdf.worker.min.js"; } catch (e) {}
    }
    bindUi();
    setupPwa();
    state.sideTab = settings.sidebarTab === "outline" ? "outline" : "pages";
    setSideTabUi();
    const first = createTabRecord();
    state.tabs.push(first); state.activeId = first.id;
    viewer.hidden = true; $("toolbar").hidden = true; $("startScreen").hidden = false;
    renderTabs();
    await setupDesktop();
    await setupNuqta();
    await loadRecent();
    if (settings.reopenOnLaunch && state.recent.length) {
      setTimeout(async () => {
        const cur = activeTab();
        if (!cur || !cur.empty || state.intentInFlight || state.desktopLaunch || document.querySelector("dialog[open]") || state.settingsOpen) return;
        if (state.recent[0] && activeTab() && activeTab().empty) openRecent(state.recent[0]);
      }, 750);
    }
    if (isNative()) checkAndroidIntent();
  }
  boot().catch((e) => { console.error("Boot failed", e); });
})();
