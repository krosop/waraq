/* ==========================================================================
   Waraq v3 — PDF tool engine (pdf-lib). Loaded before app.js.
   All tools run fully offline on the device.
   ========================================================================== */
(function () {
  "use strict";
  const W = (window.WQ = window.WQ || {});
  const PL = () => window.PDFLib;

  const A4 = [595.28, 841.89];
  const PAPERS = {
    a4: [595.28, 841.89],
    letter: [612, 792],
    legal: [612, 1008],
    a3: [841.89, 1190.55],
    a5: [419.53, 595.28],
  };
  const PAPER_LABELS = { a4: "A4", letter: "Letter", legal: "Legal", a3: "A3", a5: "A5" };

  const MARK_PAINT = {
    yellow: { fill: "#ffe066", line: "#e0a800" },
    green: { fill: "#8ce99a", line: "#22a06b" },
    blue: { fill: "#74c0fc", line: "#1c7ed6" },
    purple: { fill: "#b197fc", line: "#7048e8" },
    red: { fill: "#ff8787", line: "#e03131" },
    black: { fill: "#495057", line: "#1f2328" },
  };
  const DRAW_PAINT = {
    yellow: "#eab308",
    green: "#22a06b",
    blue: "#1c7ed6",
    purple: "#7048e8",
    red: "#e03131",
    black: "#1f2328",
  };

  /* ---------- small helpers ---------- */

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function bytesToBase64(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const chunk = 0x8000;
    let binary = "";
    for (let i = 0; i < u8.length; i += chunk) binary += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    return btoa(binary);
  }
  function base64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function dataUrlBytes(url) {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(url || "");
    if (!m) return null;
    if (m[2]) return { mime: m[1] || "application/octet-stream", bytes: base64ToBytes(m[3]) };
    return { mime: m[1] || "text/plain", bytes: new TextEncoder().encode(decodeURIComponent(m[3])) };
  }
  function cleanBase(name) {
    return String(name || "document").replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|]+/g, "_").trim() || "document";
  }
  function hexToRgb(hex) {
    const h = String(hex || "#000000").replace("#", "");
    const v = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0").slice(0, 6);
    const n = parseInt(v, 16);
    const { rgb } = PL();
    return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }
  function fmtBytes(n) {
    if (!Number.isFinite(n) || n <= 0) return "0 B";
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + " KB";
    return (n / (1024 * 1024)).toFixed(1) + " MB";
  }
  function mm(pts) { return (pts * 25.4 / 72).toFixed(0) + " mm"; }
  function toast(msg) { if (W.toast) W.toast(msg); }
  function activeTab() { return W.tab ? W.tab() : null; }
  function needTab() {
    const t = activeTab();
    if (!t || !t.pdf) { toast("Open a PDF first."); return null; }
    return t;
  }
  function notAvailable(title, detail) {
    if (W.openInfo) W.openInfo(title, `<p>${esc(detail || "This is a desktop-only tool in the full desktop app. It is not part of this offline Android build. Your files stay on your device.")}</p>`);
  }

  /* Parse "1-3, 5, 8-" into [1,2,3,5,8,9,...]; defaultVal used when blank. */
  function parseRanges(str, total, defaultVal) {
    const s = String(str == null ? "" : str).trim();
    if (!s) {
      if (defaultVal === undefined) throw new Error("Enter page numbers, for example 1-3, 5.");
      return Array.isArray(defaultVal) ? defaultVal.slice() : [defaultVal];
    }
    const out = [];
    for (const part of s.split(/[,\s]+/).filter(Boolean)) {
      const m = /^(\d+)(?:\s*[-–]\s*(\d+)?)?$/.exec(part);
      if (!m) throw new Error('"' + part + '" is not a page number or range.');
      let a = parseInt(m[1], 10);
      let b;
      if (part.includes("-")) b = m[2] ? parseInt(m[2], 10) : total;
      else b = a;
      if (a > b) { const t = a; a = b; b = t; }
      if (a < 1 || b > total) throw new Error("Pages must be between 1 and " + total + ".");
      for (let p = a; p <= b; p++) out.push(p);
    }
    return out;
  }
  function orderedPages(str, total, defaultVal) {
    const list = parseRanges(str, total, defaultVal);
    return [...new Set(list)];
  }

  /* ---------- metadata copy ---------- */

  async function copyMeta(src, dest) {
    try {
      const [title, author, subject, keywords, creator, producer] = await Promise.all([
        src.getTitle(), src.getAuthor(), src.getSubject(), src.getKeywords(), src.getCreator(), src.getProducer(),
      ]);
      if (title) dest.setTitle(title);
      if (author) dest.setAuthor(author);
      if (subject) dest.setSubject(subject);
      if (keywords) dest.setKeywords(keywords ? keywords.split(/\s*,\s*/) : []);
      if (creator) dest.setCreator(creator);
      if (producer) dest.setProducer(producer);
    } catch (e) { /* ignore */ }
  }

  /* ==========================================================================
     Annotation baking
     ========================================================================== */

  async function textPng(pdfDoc, text, opts) {
    const o = Object.assign(
      {
        fontPt: 14, bold: false, italic: false, color: "#111111", maxWidthPt: null,
        lineHeight: 1.24, align: "left", bg: null, paddingPt: 0,
        fontFamily: 'Arial, "Segoe UI", "Noto Sans Arabic", "Noto Sans", sans-serif',
      },
      opts || {}
    );
    const S = 3;
    const font = `${o.italic ? "italic " : ""}${o.bold ? "700 " : "400 "}${o.fontPt * S}px ${o.fontFamily}`;
    let c = document.createElement("canvas");
    let ctx = c.getContext("2d");
    ctx.font = font;
    const lines = wrapCanvasText(ctx, String(text == null ? "" : text), o.maxWidthPt ? o.maxWidthPt * S : Infinity);
    const lineH = o.fontPt * S * o.lineHeight;
    const pad = o.paddingPt * S;
    let maxW = 0;
    for (const l of lines) maxW = Math.max(maxW, ctx.measureText(l).width);
    c.width = Math.max(2, Math.ceil(maxW + pad * 2));
    c.height = Math.max(2, Math.ceil(lines.length * lineH + pad * 2));
    ctx = c.getContext("2d");
    ctx.font = font;
    ctx.textBaseline = "middle";
    if (o.bg) { ctx.fillStyle = o.bg; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.fillStyle = o.color;
    ctx.textAlign = o.align === "center" ? "center" : "left";
    const tx = o.align === "center" ? c.width / 2 : pad;
    for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], tx, pad + i * lineH + lineH / 2);
    const dataUrl = c.toDataURL("image/png");
    const img = await pdfDoc.embedPng(dataUrl);
    return { img, widthPt: c.width / S, heightPt: c.height / S };
  }

  function wrapCanvasText(ctx, text, maxW) {
    const paragraphs = String(text).replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    for (const para of paragraphs) {
      if (!para) { out.push(""); continue; }
      if (!Number.isFinite(maxW)) { out.push(para); continue; }
      const words = para.split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(""); continue; }
      let line = "";
      for (const w of words) {
        const test = line ? line + " " + w : w;
        if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; }
        else line = test;
      }
      if (line) out.push(line);
    }
    return out;
  }

  function normPointToPdf(vp, x, y) {
    const p = vp.convertToPdfPoint(x * vp.width, y * vp.height);
    return { x: p[0], y: p[1] };
  }
  function normRectToPdf(vp, x, y, w, h) {
    const a = normPointToPdf(vp, x, y);
    const b = normPointToPdf(vp, x + w, y + h);
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
  }

  async function buildAnnotatedPdf(tab) {
    const { PDFDocument, degrees, LineCapStyle } = PL();
    const pdfDoc = await PDFDocument.load(tab.bytes.slice(0), { ignoreEncryption: true, updateMetadata: false });
    const pageCount = pdfDoc.getPageCount();

    if (tab.metaEdits) {
      const m = tab.metaEdits;
      try {
        if (m.title !== undefined) pdfDoc.setTitle(m.title || "");
        if (m.author !== undefined) pdfDoc.setAuthor(m.author || "");
        if (m.subject !== undefined) pdfDoc.setSubject(m.subject || "");
        if (m.keywords !== undefined) pdfDoc.setKeywords(m.keywords ? String(m.keywords).split(/\s*,\s*/).filter(Boolean) : []);
        pdfDoc.setModificationDate(new Date());
      } catch (e) { /* ignore */ }
    }

    const annsByPage = tab.annotations || {};
    for (const key of Object.keys(annsByPage)) {
      const num = Number(key);
      const list = annsByPage[key] || [];
      if (!list.length || num < 1 || num > pageCount) continue;
      const page = pdfDoc.getPage(num - 1);
      const vp = tab.pageInfo[num - 1] && tab.pageInfo[num - 1].base;
      if (!vp) continue;
      const pageSize = page.getSize();

      for (const ann of list) {
        try {
          if (ann.type === "highlight" || ann.type === "underline" || ann.type === "strike" || ann.type === "redact") {
            const paint = MARK_PAINT[ann.color] || MARK_PAINT.yellow;
            for (const r of ann.rects || []) {
              if (ann.type === "highlight") {
                const pr = normRectToPdf(vp, r.x, r.y, r.w, r.h);
                page.drawRectangle({ x: pr.x, y: pr.y, width: pr.width, height: pr.height, color: hexToRgb(paint.fill), opacity: 0.36 });
              } else if (ann.type === "redact") {
                const pr = normRectToPdf(vp, r.x, r.y, r.w, r.h);
                page.drawRectangle({ x: pr.x, y: pr.y, width: pr.width, height: pr.height, color: hexToRgb("#0a0a0a"), opacity: 1 });
              } else {
                const yy = ann.type === "underline" ? r.y + r.h * 0.93 : r.y + r.h * 0.52;
                const a = normPointToPdf(vp, r.x, yy);
                const b = normPointToPdf(vp, r.x + r.w, yy);
                page.drawLine({ start: a, end: b, thickness: 1.4, color: hexToRgb(paint.line), opacity: 0.95 });
              }
            }
          } else if (ann.type === "draw") {
            const colorHex = DRAW_PAINT[ann.color] || ann.color || "#1f2328";
            const color = hexToRgb(colorHex);
            const width = 1.7;
            if (ann.shape === "pen" && ann.points && ann.points.length > 1) {
              let prev = normPointToPdf(vp, ann.points[0][0], ann.points[0][1]);
              for (let i = 1; i < ann.points.length; i++) {
                const cur = normPointToPdf(vp, ann.points[i][0], ann.points[i][1]);
                page.drawLine({ start: prev, end: cur, thickness: width, color, opacity: 1, lineCap: LineCapStyle.Round });
                prev = cur;
              }
            } else if (ann.shape === "rect" || ann.shape === "ellipse") {
              const a = normPointToPdf(vp, ann.x1, ann.y1);
              const b = normPointToPdf(vp, ann.x2, ann.y2);
              const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
              const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
              if (ann.shape === "rect") page.drawRectangle({ x, y, width: w, height: h, borderColor: color, borderWidth: width, opacity: 1 });
              else page.drawEllipse({ x: x + w / 2, y: y + h / 2, xScale: w / 2, yScale: h / 2, borderColor: color, borderWidth: width, opacity: 1 });
            } else if (ann.shape === "line" || ann.shape === "arrow") {
              const a = normPointToPdf(vp, ann.x1, ann.y1);
              const b = normPointToPdf(vp, ann.x2, ann.y2);
              page.drawLine({ start: a, end: b, thickness: width, color, opacity: 1, lineCap: LineCapStyle.Round });
              if (ann.shape === "arrow") {
                const ang = Math.atan2(b.y - a.y, b.x - a.x);
                const len = 9;
                for (const d of [2.62, -2.62]) {
                  page.drawLine({ start: b, end: { x: b.x + Math.cos(ang + d) * len, y: b.y + Math.sin(ang + d) * len }, thickness: width, color, opacity: 1, lineCap: LineCapStyle.Round });
                }
              }
            }
          } else if (ann.type === "note") {
            const pr = normRectToPdf(vp, ann.x, ann.y, 0.03, 0.03 * (vp.width / vp.height));
            page.drawRectangle({ x: pr.x, y: pr.y, width: Math.max(12, pr.width), height: Math.max(12, pr.height), color: hexToRgb("#f4c84a"), borderColor: hexToRgb("#8a6d1a"), borderWidth: 0.8, opacity: 1 });
            if (ann.text) {
              const maxW = Math.min(180, pageSize.width * 0.42);
              const noteImg = await textPng(pdfDoc, ann.text, { fontPt: 9, color: "#2a2108", maxWidthPt: maxW - 12, bg: "#f8e08e", paddingPt: 6, lineHeight: 1.3 });
              const nx = Math.min(pageSize.width - noteImg.widthPt - 8, Math.max(4, pr.x + 16));
              const ny = Math.max(8, pr.y - noteImg.heightPt);
              page.drawImage(noteImg.img, { x: nx, y: ny, width: noteImg.widthPt, height: noteImg.heightPt });
            }
          } else if (ann.type === "text") {
            if (!ann.text) continue;
            const sizePt = Math.max(6, (ann.sizeFrac || 0.02) * vp.width);
            const boxW = Math.max(30, (ann.wFrac || 0.45) * vp.width);
            const fam = ann.font === "serif" ? 'Georgia, "Times New Roman", serif' : ann.font === "mono" ? 'ui-monospace, "Courier New", monospace' : 'Arial, "Segoe UI", "Noto Sans Arabic", sans-serif';
            const t = await textPng(pdfDoc, ann.text, { fontPt: sizePt, color: ann.color || "#111111", maxWidthPt: boxW, fontFamily: fam, lineHeight: 1.22 });
            const pr = normRectToPdf(vp, ann.x, ann.y, t.widthPt / vp.width, t.heightPt / vp.height);
            page.drawImage(t.img, { x: pr.x, y: pr.y, width: pr.width, height: pr.height });
          } else if (ann.type === "stamp") {
            const wPt = Math.max(48, ann.wFrac * vp.width);
            const hPt = Math.max(18, ann.hFrac * vp.height);
            const S = 3;
            const c = document.createElement("canvas");
            c.width = Math.round(wPt * S);
            c.height = Math.round(hPt * S);
            const ctx = c.getContext("2d");
            const col = ann.color || "#c92a2a";
            ctx.strokeStyle = col;
            ctx.lineWidth = Math.max(3, S * 1.6);
            const rad = 5 * S;
            roundRectPath(ctx, 2, 2, c.width - 4, c.height - 4, rad);
            ctx.stroke();
            const text = String(ann.text || "").toUpperCase();
            let fs = Math.floor(c.height * 0.48);
            ctx.font = `800 ${fs}px Arial, "Noto Sans Arabic", sans-serif`;
            while (ctx.measureText(text).width > c.width * 0.86 && fs > 10) {
              fs -= 2;
              ctx.font = `800 ${fs}px Arial, "Noto Sans Arabic", sans-serif`;
            }
            ctx.fillStyle = col;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(text, c.width / 2, c.height / 2 + fs * 0.04);
            const img = await pdfDoc.embedPng(c.toDataURL("image/png"));
            const pr = normRectToPdf(vp, ann.x, ann.y, ann.wFrac, ann.hFrac);
            page.drawImage(img, { x: pr.x, y: pr.y, width: pr.width, height: pr.height, opacity: 0.9 });
          } else if (ann.type === "signature" || ann.type === "image") {
            const data = dataUrlBytes(ann.dataUrl);
            if (!data) continue;
            let img;
            if (/png/i.test(data.mime)) img = await pdfDoc.embedPng(data.bytes);
            else if (/jpe?g/i.test(data.mime)) img = await pdfDoc.embedJpg(data.bytes);
            else continue;
            const pr = normRectToPdf(vp, ann.x, ann.y, ann.wFrac, ann.hFrac);
            page.drawImage(img, { x: pr.x, y: pr.y, width: pr.width, height: pr.height });
          } else if (ann.type === "measure") {
            const a = normPointToPdf(vp, ann.x1, ann.y1);
            const b = normPointToPdf(vp, ann.x2, ann.y2);
            page.drawLine({ start: a, end: b, thickness: 1.2, color: hexToRgb("#1f8f77"), opacity: 1 });
            if (ann.label) {
              const t = await textPng(pdfDoc, ann.label, { fontPt: 8, bold: true, color: "#ffffff", bg: "#141416", paddingPt: 3 });
              const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
              page.drawImage(t.img, { x: mid.x - t.widthPt / 2, y: mid.y + 6, width: t.widthPt, height: t.heightPt });
            }
          }
        } catch (err) {
          console.warn("Could not bake annotation", ann && ann.type, err);
        }
      }
    }
    return await pdfDoc.save({ useObjectStreams: true });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function tabHasAnnotations(tab) {
    if (!tab || !tab.annotations) return false;
    for (const k of Object.keys(tab.annotations)) if (tab.annotations[k] && tab.annotations[k].length) return true;
    return false;
  }
  async function bakeIfNeeded(tab) {
    if (!tab) return null;
    if (tabHasAnnotations(tab) || tab.metaEdits) return await buildAnnotatedPdf(tab);
    return new Uint8Array(tab.bytes.slice(0));
  }

  /* ==========================================================================
     Loading / saving / raster helpers
     ========================================================================== */

  async function loadLibDoc(bytes) {
    return await PL().PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  }

  async function deliverResult(bytes, name, mime, results) {
    const r = await W.deliverFile(bytes, name, mime || "application/pdf");
    if (r) results.push({ name, result: r });
    return r;
  }
  function announceDelivery(results) {
    if (!results.length) { toast("Nothing was saved."); return; }
    const first = results[0];
    if (results.length === 1) {
      toast((first.result === "saved" ? "Saved " : first.result === "shared" ? "Shared " : "Downloaded ") + first.name);
    } else {
      const saved = results.filter((r) => r.result === "saved").length;
      const dl = results.filter((r) => r.result === "downloaded").length;
      const where = W.isDesktop && W.isDesktop() ? "" : " to Downloads/Waraq";
      toast(saved ? `Saved ${results.length} files${where}` : dl ? `Downloaded ${results.length} files` : `Shared ${results.length} files`);
    }
  }

  async function mutateTab(fn, opts) {
    const o = opts || {};
    const tab = activeTab();
    if (!tab || !tab.pdf) { toast("Open a PDF first."); return false; }
    try {
      const base = await bakeIfNeeded(tab);
      const pdfDoc = await loadLibDoc(base);
      const res = await fn(pdfDoc, tab);
      const bytes = res instanceof Uint8Array ? res : await pdfDoc.save({ useObjectStreams: true });
      const page = o.page !== undefined ? o.page : W.getCurrentPage();
      await W.replaceActive(bytes, { page, name: o.name, toast: o.toast === undefined ? "Done." : o.toast });
      return true;
    } catch (err) {
      handleErr(err);
      return false;
    }
  }

  function handleErr(err) {
    console.error("Tool failed", err);
    const msg = String((err && err.message) || err || "Unknown error");
    if (/encrypt/i.test(msg)) toast("This PDF is encrypted. Some tools cannot change it.");
    else toast("Could not finish: " + msg.slice(0, 120));
  }

  /* Fresh document from a subset / order of pages of srcDoc. */
  async function buildFromPages(srcDoc, indices, opts) {
    const o = opts || {};
    const out = await PL().PDFDocument.create();
    await copyMeta(srcDoc, out);
    const copied = await out.copyPages(srcDoc, indices);
    for (const p of copied) {
      if (o.size) p.setSize(o.size[0], o.size[1]);
      out.addPage(p);
    }
    if (o.title) out.setTitle(o.title);
    return await out.save({ useObjectStreams: true });
  }

  /* Rasterize every page (after baking annotations) to JPEG and build a fresh PDF. */
  async function rasterizeToPdf(tab, opts) {
    const o = Object.assign({ scale: 1.5, quality: 0.82, greyscale: false, maxWidth: 1800 }, opts || {});
    const base = await bakeIfNeeded(tab);
    const src = await loadLibDoc(base);
    const out = await PL().PDFDocument.create();
    await copyMeta(src, out);
    const n = src.getPageCount();
    for (let i = 0; i < n; i++) {
      const sp = src.getPage(i);
      const size = sp.getSize();
      const rot = ((sp.getRotation().angle % 360) + 360) % 360;
      const rotatedSize = rot === 90 || rot === 270 ? [size.height, size.width] : [size.width, size.height];
      const targetW = Math.min(o.maxWidth, Math.max(900, Math.round(rotatedSize[0] * o.scale)));
      const srcCanvas = await W.renderPageToCanvas(tab, i + 1, targetW);
      if (!srcCanvas) continue;
      const c = document.createElement("canvas");
      c.width = srcCanvas.width;
      c.height = srcCanvas.height;
      const ctx = c.getContext("2d", { alpha: false });
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
      if (o.greyscale) ctx.filter = "grayscale(1)";
      ctx.drawImage(srcCanvas, 0, 0);
      const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", o.quality));
      if (!blob) continue;
      const jpgBytes = new Uint8Array(await blob.arrayBuffer());
      const img = await out.embedJpg(jpgBytes);
      const page = out.addPage([rotatedSize[0], rotatedSize[1]]);
      page.drawImage(img, { x: 0, y: 0, width: rotatedSize[0], height: rotatedSize[1] });
      W.ocrProgress && W.ocrProgress("Preparing pages", i + 1, n);
    }
    return await out.save({ useObjectStreams: true });
  }

  /* A simple text document as a PDF (pages are images, so Arabic and English work). */
  async function makeTextPdf(text, title) {
    const { PDFDocument } = PL();
    const scale = 2;
    const Wpx = Math.round(595.28 * scale);
    const Hpx = Math.round(841.89 * scale);
    const margin = 64 * scale;
    const fontSize = 11.5 * scale;
    const lineH = fontSize * 1.55;
    const lines = String(text).replace(/\r\n?/g, "\n").split("\n");
    const pages = [];
    let c = document.createElement("canvas");
    c.width = Wpx; c.height = Hpx;
    let ctx = c.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, Wpx, Hpx);
    ctx.textBaseline = "middle";
    let y = margin + lineH / 2;
    let firstOnPage = true;
    const bytesList = [];
    function pushPage() {
      bytesList.push(base64ToBytes(c.toDataURL("image/png").split(",")[1]));
      c = document.createElement("canvas");
      c.width = Wpx; c.height = Hpx;
      ctx = c.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, Wpx, Hpx);
      ctx.textBaseline = "middle";
      y = margin + lineH / 2;
      firstOnPage = true;
    }
    for (let raw of lines) {
      const isArabic = /[\u0600-\u06FF]/.test(raw);
      ctx.font = `${fontSize}px Arial, "Segoe UI", "Noto Sans Arabic", "Noto Sans", sans-serif`;
      const wrapped = wrapCanvasText(ctx, raw || " ", Wpx - margin * 2);
      for (const line of wrapped) {
        if (y + lineH / 2 > Hpx - margin) pushPage();
        ctx.fillStyle = "#161616";
        ctx.direction = isArabic ? "rtl" : "ltr";
        ctx.textAlign = isArabic ? "right" : "left";
        ctx.fillText(line, isArabic ? Wpx - margin : margin, y);
        y += lineH;
        firstOnPage = false;
      }
    }
    if (!firstOnPage || !bytesList.length) pushPage();
    const out = await PDFDocument.create();
    out.setTitle(title || "Document");
    out.setCreator("Waraq");
    for (const b of bytesList) {
      const img = await out.embedPng(b);
      const page = out.addPage([595.28, 841.89]);
      page.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
    }
    return await out.save({ useObjectStreams: true });
  }

  /* Convert an image File into PNG/JPEG bytes and dimensions. */
  async function fileToImage(file) {
    const name = (file && file.name) || "image";
    if (/\.(jpe?g)$/i.test(name) || file.type === "image/jpeg") {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const bmp = await loadBitmap(file);
      return { bytes, mime: "image/jpeg", width: bmp.width, height: bmp.height, name };
    }
    const bmp = await loadBitmap(file);
    const c = document.createElement("canvas");
    c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0);
    if (bmp.close) try { bmp.close(); } catch (e) {}
    const png = c.toDataURL("image/png");
    return { bytes: base64ToBytes(png.split(",")[1]), mime: "image/png", width: c.width, height: c.height, name };
  }
  async function loadBitmap(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file); } catch (e) { /* fall through */ }
    }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  async function buildPdfFromImageFiles(files) {
    const { PDFDocument } = PL();
    const out = await PDFDocument.create();
    out.setCreator("Waraq");
    let added = 0;
    for (const f of files) {
      try {
        const asset = await fileToImage(f);
        const img = asset.mime === "image/jpeg" ? await out.embedJpg(asset.bytes) : await out.embedPng(asset.bytes);
        // Fit image on an A4 page preserving aspect ratio (max A4 portrait, margins 18pt).
        let pw = A4[0], ph = A4[1];
        if (asset.width > asset.height) { pw = A4[1]; ph = A4[0]; }
        const page = out.addPage([pw, ph]);
        const margin = 16;
        const scale = Math.min((pw - margin * 2) / asset.width, (ph - margin * 2) / asset.height);
        const w = asset.width * scale, h = asset.height * scale;
        page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
        added++;
      } catch (err) {
        console.warn("Skipping image", f && f.name, err);
      }
    }
    if (!added) throw new Error("No readable images were found.");
    return { bytes: await out.save({ useObjectStreams: true }), count: added };
  }

  /* ==========================================================================
     Text extraction
     ========================================================================== */

  async function getPageLines(tab, num) {
    const page = await tab.pdf.getPage(num);
    const tc = await page.getTextContent();
    const items = [];
    for (const it of tc.items || []) {
      if (typeof it.str !== "string" || !it.str.trim()) continue;
      const tr = it.transform || [1, 0, 0, 1, 0, 0];
      const h = Math.hypot(tr[2], tr[3]) || Math.abs(tr[3]) || 12;
      items.push({ str: it.str, x: tr[4], y: tr[5], w: it.width || 0, h, eol: it.hasEOL });
    }
    if (!items.length) return [];
    items.sort((a, b) => (Math.abs(b.y - a.y) > 2 ? b.y - a.y : a.x - b.x));
    const lines = [];
    let cur = null;
    for (const it of items) {
      if (!cur || Math.abs(cur.y - it.y) > Math.max(2, it.h * 0.55)) {
        cur = { y: it.y, h: it.h, parts: [it] };
        lines.push(cur);
      } else {
        cur.parts.push(it);
        cur.h = Math.max(cur.h, it.h);
      }
    }
    return lines
      .map((l) => {
        l.parts.sort((a, b) => a.x - b.x);
        let text = "";
        let prev = null;
        for (const p of l.parts) {
          if (prev && p.x - (prev.x + prev.w) > Math.max(0.8, p.h * 0.16)) text += " ";
          text += p.str;
          prev = p;
        }
        return { text: text.replace(/\s+/g, " ").trim(), size: l.h, x: l.parts[0].x, y: l.y };
      })
      .filter((l) => l.text);
  }

  /* Full text for all pages, including OCR text when present. */
  async function collectAllText(tab) {
    const pages = [];
    for (let n = 1; n <= tab.numPages; n++) {
      let text = "";
      try {
        if (W.loadPageText) {
          const info = await W.loadPageText(tab, n);
          text = (info && info.text) || "";
        }
      } catch (e) { /* ignore */ }
      pages.push({ num: n, text });
    }
    return pages;
  }

  async function buildMarkdown(tab) {
    const pages = await collectAllText(tab);
    const out = [];
    if (tab.name) out.push("# " + cleanBase(tab.name), "");
    for (const pg of pages) {
      let lines = [];
      try { lines = await getPageLines(tab, pg.num); } catch (e) { lines = []; }
      out.push("<!-- Page " + pg.num + " -->");
      if (!lines.length) {
        if (pg.text) out.push(pg.text, "");
        continue;
      }
      const sizes = lines.map((l) => l.size).sort((a, b) => a - b);
      const median = sizes[Math.floor(sizes.length / 2)] || 12;
      let para = "";
      const flush = () => { if (para.trim()) { out.push(para.trim(), ""); para = ""; } };
      for (const l of lines) {
        if (l.size >= median * 1.45) { flush(); out.push("## " + l.text, ""); }
        else if (l.size >= median * 1.18) { flush(); out.push("### " + l.text, ""); }
        else {
          if (para && /[.!?:؟।]["')\]]?$/.test(para.trim())) { out.push(para.trim(), ""); para = l.text; }
          else para += (para ? " " : "") + l.text;
        }
      }
      flush();
    }
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }

  async function buildSummaryLines(tab) {
    const lines = [];
    lines.push("Waraq — Markup summary");
    lines.push("Document: " + (tab.name || "document.pdf"));
    lines.push("Generated: " + new Date().toLocaleString());
    lines.push("Pages: " + tab.numPages);
    lines.push("");
    let total = 0;
    const anns = tab.annotations || {};
    for (let n = 1; n <= tab.numPages; n++) {
      const list = anns[n] || [];
      if (!list.length) continue;
      lines.push("Page " + n);
      for (const a of list) {
        total++;
        const kind = a.type === "draw" ? "Drawing (" + (a.shape || "pen") + ")" : a.type[0].toUpperCase() + a.type.slice(1);
        let detail = "";
        if (a.text) detail = ' — "' + String(a.text).replace(/\s+/g, " ").slice(0, 160) + '"';
        else if (a.type === "highlight" || a.type === "underline" || a.type === "strike" || a.type === "redact") detail = " — " + String(a.text || "").replace(/\s+/g, " ").slice(0, 120);
        else if (a.type === "measure" && a.label) detail = " — " + a.label;
        lines.push("  • " + kind + detail);
      }
      lines.push("");
    }
    if (!total) { lines.push("No notes or markups in this document."); lines.push(""); }
    lines.push("— End of summary —");
    return lines;
  }

  /* ==========================================================================
     Export / save commands
     ========================================================================== */

  async function cmdSave(saveAs) {
    const tab = activeTab();
    if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
    try {
      let name = tab.name || "document.pdf";
      if (saveAs && W.openForm) {
        const v = await W.openForm({
          title: "Save as",
          fields: [{ name: "name", label: "File name", value: name, hint: "Saved as PDF. On Android it goes to Downloads/Waraq. On PC you choose the folder." }],
          submitLabel: "Save",
        });
        if (!v) return;
        name = v.name.trim() || name;
        if (!/\.pdf$/i.test(name)) name += ".pdf";
      }
      toast("Saving…");
      const bytes = await bakeIfNeeded(tab);
      const page = W.getCurrentPage();
      const result = await W.deliverFile(bytes, name, "application/pdf", { preferSave: true });
      if (!result) return;
      if (result === "saved" || result === "downloaded") {
        const savedMsg = W.isDesktop && W.isDesktop() ? "Saved " + name : "Saved " + name + " to Downloads/Waraq";
        await W.replaceActive(bytes, { page, name, toast: result === "saved" ? savedMsg : "Downloaded " + name });
      } else {
        toast("Shared " + name);
      }
    } catch (err) { handleErr(err); }
  }

  async function cmdShare() {
    const tab = activeTab();
    if (!tab || !tab.pdf) { toast("Open a PDF first."); return; }
    try {
      const bytes = await bakeIfNeeded(tab);
      const name = tab.name || "document.pdf";
      const r = await W.shareFile(bytes, name, "application/pdf");
      if (r === "shared") toast("Sharing " + name);
      else if (r === "downloaded") toast("Downloaded " + name);
      else if (r === "saved") toast("Saved " + name);
    } catch (err) { handleErr(err); }
  }

  async function cmdNewBlank() {
    try {
      const { PDFDocument } = PL();
      const doc = await PDFDocument.create();
      doc.addPage(A4);
      doc.setTitle("Untitled");
      doc.setCreator("Waraq");
      const bytes = await doc.save({ useObjectStreams: true });
      await W.openGenerated(bytes, "Untitled.pdf", { toast: "Created a blank A4 page." });
    } catch (err) { handleErr(err); }
  }

  async function cmdFromImages() {
    const files = await W.pickFiles({ accept: "image/*", multiple: true });
    if (!files || !files.length) return;
    try {
      toast("Building PDF from images…");
      const res = await buildPdfFromImageFiles(files);
      await W.openGenerated(res.bytes, "Images.pdf", { toast: "Created a PDF from " + res.count + (res.count === 1 ? " image." : " images.") });
    } catch (err) { handleErr(err); }
  }

  async function cmdMerge() {
    const files = await W.pickFiles({ accept: "application/pdf,.pdf", multiple: true });
    if (!files || !files.length) return;
    if (files.length === 1) { toast("Choose two or more PDFs to merge."); return; }
    try {
      toast("Merging PDFs…");
      const { PDFDocument } = PL();
      const out = await PDFDocument.create();
      out.setCreator("Waraq");
      let count = 0;
      for (const f of files) {
        try {
          const src = await loadLibDoc(new Uint8Array(await f.arrayBuffer()));
          const pages = await out.copyPages(src, src.getPageIndices());
          pages.forEach((p) => out.addPage(p));
          count++;
        } catch (err) { console.warn("Skipping", f.name, err); }
      }
      if (!count) throw new Error("None of the chosen files could be read as PDF.");
      const bytes = await out.save({ useObjectStreams: true });
      await W.openGenerated(bytes, "Merged.pdf", { toast: "Merged " + count + " PDFs." });
    } catch (err) { handleErr(err); }
  }

  async function cmdExportText() {
    const tab = needTab(); if (!tab) return;
    try {
      const pages = await collectAllText(tab);
      const text = pages.map((p) => p.text).filter(Boolean).join("\n\n");
      if (!text.trim()) { toast("No text found. Run OCR on scanned pages first."); return; }
      const results = [];
      await deliverResult(new TextEncoder().encode(text + "\n"), cleanBase(tab.name) + ".txt", "text/plain", results);
      announceDelivery(results);
    } catch (err) { handleErr(err); }
  }

  async function cmdExportMarkdown() {
    const tab = needTab(); if (!tab) return;
    try {
      const md = await buildMarkdown(tab);
      const results = [];
      await deliverResult(new TextEncoder().encode(md), cleanBase(tab.name) + ".md", "text/markdown", results);
      announceDelivery(results);
    } catch (err) { handleErr(err); }
  }

  async function cmdExportWord() {
    const tab = needTab(); if (!tab) return;
    try {
      const pages = await collectAllText(tab);
      let body = "";
      for (const pg of pages) {
        let lines = [];
        try { lines = await getPageLines(tab, pg.num); } catch (e) {}
        body += '<div style="page-break-after:always">';
        if (lines.length) {
          for (const l of lines) body += "<p>" + esc(l.text) + "</p>";
        } else if (pg.text) {
          for (const l of pg.text.split("\n")) body += "<p>" + esc(l) + "</p>";
        }
        body += "</div>";
      }
      const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(cleanBase(tab.name))}</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.5}p{margin:0 0 8pt}</style></head><body><h1>${esc(cleanBase(tab.name))}</h1>${body}</body></html>`;
      const results = [];
      await deliverResult(new TextEncoder().encode("\ufeff" + html), cleanBase(tab.name) + ".doc", "application/msword", results);
      announceDelivery(results);
    } catch (err) { handleErr(err); }
  }

  async function cmdExportExcel() {
    const tab = needTab(); if (!tab) return;
    try {
      let rows = "";
      for (let n = 1; n <= tab.numPages; n++) {
        let lines = [];
        try { lines = await getPageLines(tab, n); } catch (e) {}
        for (const l of lines) {
          const cells = l.text.split(/\t|\s{2,}/).filter((c) => c.length);
          rows += "<tr>" + cells.map((c) => "<td>" + esc(c) + "</td>").join("") + "</tr>";
        }
      }
      if (!rows) { toast("No text found. Run OCR on scanned pages first."); return; }
      const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"><style>td{vertical-align:top}</style></head><body><table>${rows}</table></body></html>`;
      const results = [];
      await deliverResult(new TextEncoder().encode("\ufeff" + html), cleanBase(tab.name) + ".xls", "application/vnd.ms-excel", results);
      announceDelivery(results);
    } catch (err) { handleErr(err); }
  }

  async function cmdExportImages() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Export pages as images",
      intro: "<p>Each page is rendered on this device. Images are saved to Downloads/Waraq on Android.</p>",
      fields: [
        { name: "pages", label: "Pages", value: "1-" + tab.numPages, hint: "For example 1-3, 5" },
        { name: "format", label: "Format", type: "select", value: "png", options: [["png", "PNG"], ["jpeg", "JPEG"]] },
        { name: "scale", label: "Quality", type: "select", value: "2", options: [["1.5", "Standard (1.5×)"], ["2", "High (2×)"], ["3", "Maximum (3×)"]] },
      ],
      submitLabel: "Export",
    });
    if (!v) return;
    let pages;
    try { pages = orderedPages(v.pages, tab.numPages, [1]); } catch (e) { toast(e.message); return; }
    const scale = parseFloat(v.scale) || 2;
    const results = [];
    try {
      for (let idx = 0; idx < pages.length; idx++) {
        const num = pages[idx];
        toast(`Rendering page ${num} (${idx + 1} of ${pages.length})…`);
        const baseCanvas = await W.renderPageToCanvas(tab, num, 0);
        if (!baseCanvas) continue;
        const c = document.createElement("canvas");
        c.width = Math.round(baseCanvas.width * scale);
        c.height = Math.round(baseCanvas.height * scale);
        const ctx = c.getContext("2d", { alpha: false });
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(baseCanvas, 0, 0, c.width, c.height);
        const mime = v.format === "jpeg" ? "image/jpeg" : "image/png";
        const blob = await new Promise((res) => c.toBlob(res, mime, 0.9));
        const bytes = new Uint8Array(await blob.arrayBuffer());
        await deliverResult(bytes, `${cleanBase(tab.name)}-page-${num}.${v.format === "jpeg" ? "jpg" : "png"}`, mime, results);
      }
      announceDelivery(results);
    } catch (err) { handleErr(err); }
  }

  async function cmdExportTakeoff() {
    const tab = needTab(); if (!tab) return;
    const rows = [["page", "type", "color", "x", "y", "width", "height", "text"]];
    let count = 0;
    for (let n = 1; n <= tab.numPages; n++) {
      for (const a of (tab.annotations[n] || [])) {
        count++;
        const isText = a.rects && a.rects.length;
        if (isText) {
          for (const r of a.rects) rows.push([n, a.type, a.color || "", r.x.toFixed(4), r.y.toFixed(4), r.w.toFixed(4), r.h.toFixed(4), String(a.text || "").replace(/\s+/g, " ")]);
        } else if (a.type === "draw") {
          const xs = a.points ? a.points.map((p) => p[0]) : [a.x1, a.x2];
          const ys = a.points ? a.points.map((p) => p[1]) : [a.y1, a.y2];
          const x = Math.min(...xs), y = Math.min(...ys);
          rows.push([n, "draw:" + a.shape, a.color || "", x.toFixed(4), y.toFixed(4), (Math.max(...xs) - x).toFixed(4), (Math.max(...ys) - y).toFixed(4), ""]);
        } else if (a.type === "measure") {
          rows.push([n, "measure", "", Math.min(a.x1, a.x2).toFixed(4), Math.min(a.y1, a.y2).toFixed(4), Math.abs(a.x2 - a.x1).toFixed(4), Math.abs(a.y2 - a.y1).toFixed(4), a.label || ""]);
        } else {
          rows.push([n, a.type, a.color || "", (a.x || 0).toFixed(4), (a.y || 0).toFixed(4), (a.wFrac || 0).toFixed(4), (a.hFrac || 0).toFixed(4), String(a.text || "").replace(/\s+/g, " ")]);
        }
      }
    }
    if (!count) { toast("No markups to export."); return; }
    const csv = rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const results = [];
    await deliverResult(new TextEncoder().encode("\ufeff" + csv), cleanBase(tab.name) + "-takeoff.csv", "text/csv", results);
    announceDelivery(results);
  }

  async function cmdExportSummary() {
    const tab = needTab(); if (!tab) return;
    try {
      const lines = await buildSummaryLines(tab);
      const bytes = await makeTextPdf(lines.join("\n"), "Markup summary");
      const results = [];
      await deliverResult(bytes, cleanBase(tab.name) + "-markup-summary.pdf", "application/pdf", results);
      announceDelivery(results);
    } catch (err) { handleErr(err); }
  }

  async function cmdFastWebCopy() {
    const tab = needTab(); if (!tab) return;
    try {
      const bytes = await bakeIfNeeded(tab);
      const results = [];
      await deliverResult(bytes, cleanBase(tab.name) + "-web.pdf", "application/pdf", results);
      announceDelivery(results);
    } catch (err) { handleErr(err); }
  }

  async function cmdPrintReady() {
    const tab = needTab(); if (!tab) return;
    try {
      const bytes = await bakeIfNeeded(tab);
      const results = [];
      await deliverResult(bytes, cleanBase(tab.name) + "-print.pdf", "application/pdf", results);
      announceDelivery(results);
    } catch (err) { handleErr(err); }
  }

  async function cmdSnapshot() {
    const tab = needTab(); if (!tab) return;
    try {
      const num = W.getCurrentPage();
      const baseCanvas = await W.renderPageToCanvas(tab, num, 0);
      const blob = await new Promise((res) => baseCanvas.toBlob(res, "image/png"));
      const results = [];
      await deliverResult(new Uint8Array(await blob.arrayBuffer()), `${cleanBase(tab.name)}-page-${num}.png`, "image/png", results);
      announceDelivery(results);
    } catch (err) { handleErr(err); }
  }

  /* ==========================================================================
     Organize commands
     ========================================================================== */

  async function cmdRotate(delta) {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: delta > 0 ? "Rotate right" : "Rotate left",
      fields: [{ name: "pages", label: "Pages", value: String(W.getCurrentPage()), hint: "Current page by default. Use 1-3, 5 for more." }],
      submitLabel: "Rotate",
    });
    if (!v) return;
    let pages;
    try { pages = orderedPages(v.pages, tab.numPages, [W.getCurrentPage()]); } catch (e) { toast(e.message); return; }
    await mutateTab(async (pdfDoc) => {
      const { degrees } = PL();
      for (const p of pages) {
        const page = pdfDoc.getPage(p - 1);
        const cur = page.getRotation().angle || 0;
        page.setRotation(degrees((cur + delta + 360) % 360));
      }
    }, { toast: "Rotated " + (pages.length === 1 ? "page " + pages[0] : pages.length + " pages") + "." });
  }

  async function cmdReverse() {
    const tab = needTab(); if (!tab) return;
    const ok = await W.openInfo("Reverse pages", "<p>Reverse the order of all <strong>" + tab.numPages + "</strong> pages in this document?</p>", [
      { label: "Cancel", kind: "ghost" },
      { label: "Reverse", kind: "primary", value: true },
    ]);
    if (!ok) return;
    try {
      const base = await bakeIfNeeded(tab);
      const src = await loadLibDoc(base);
      const idx = src.getPageIndices().reverse();
      const bytes = await buildFromPages(src, idx);
      await W.replaceActive(bytes, { page: 1, toast: "Pages reversed." });
    } catch (err) { handleErr(err); }
  }

  async function cmdDuplicate() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Duplicate pages",
      fields: [{ name: "pages", label: "Pages", value: String(W.getCurrentPage()), hint: "Each copy is inserted right after its page." }],
      submitLabel: "Duplicate",
    });
    if (!v) return;
    let pages;
    try { pages = orderedPages(v.pages, tab.numPages, [W.getCurrentPage()]); } catch (e) { toast(e.message); return; }
    await mutateTab(async (pdfDoc) => {
      let added = 0;
      for (const p of pages) {
        const [copy] = await pdfDoc.copyPages(pdfDoc, [p - 1]);
        pdfDoc.insertPage(p - 1 + added + 1, copy);
        added++;
      }
    }, { toast: "Duplicated " + (pages.length === 1 ? "page " + pages[0] : pages.length + " pages") + "." });
  }

  async function cmdDelete() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Delete pages",
      intro: "<p>Deleted pages are removed from the document in memory. Close without saving to keep the original file.</p>",
      fields: [{ name: "pages", label: "Pages", value: String(W.getCurrentPage()), hint: "For example 2, 5-7" }],
      submitLabel: "Delete",
    });
    if (!v) return;
    let pages;
    try { pages = orderedPages(v.pages, tab.numPages, []); } catch (e) { toast(e.message); return; }
    if (!pages.length) { toast("Enter at least one page to delete."); return; }
    if (pages.length >= tab.numPages) { toast("You cannot delete every page."); return; }
    await mutateTab(async (pdfDoc) => {
      for (const p of pages.slice().sort((a, b) => b - a)) pdfDoc.removePage(p - 1);
    }, { page: 1, toast: "Deleted " + pages.length + (pages.length === 1 ? " page." : " pages.") });
  }

  async function cmdExtract() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Extract pages",
      fields: [{ name: "pages", label: "Pages to extract", value: String(W.getCurrentPage()), hint: "For example 1-3, 7. Saved as a new PDF; the original stays open." }],
      submitLabel: "Extract",
    });
    if (!v) return;
    let pages;
    try { pages = orderedPages(v.pages, tab.numPages, []); } catch (e) { toast(e.message); return; }
    if (!pages.length) { toast("Enter at least one page."); return; }
    try {
      const base = await bakeIfNeeded(tab);
      const src = await loadLibDoc(base);
      const bytes = await buildFromPages(src, pages.map((p) => p - 1), { title: cleanBase(tab.name) + " (extract)" });
      const results = [];
      await deliverResult(bytes, cleanBase(tab.name) + "-extract.pdf", "application/pdf", results);
      announceDelivery(results);
    } catch (err) { handleErr(err); }
  }

  async function cmdSplit() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Split document",
      intro: "<p>The original stays open. Each part is saved as a separate PDF.</p>",
      fields: [
        { name: "n", label: "Split every N pages", type: "number", value: "1", min: 1, max: tab.numPages, hint: "1 makes one file per page." },
      ],
      submitLabel: "Split",
    });
    if (!v) return;
    const n = Math.max(1, Math.min(tab.numPages, parseInt(v.n, 10) || 1));
    try {
      const base = await bakeIfNeeded(tab);
      const src = await loadLibDoc(base);
      const total = src.getPageCount();
      const results = [];
      let part = 1;
      for (let start = 0; start < total; start += n) {
        const idx = [];
        for (let i = start; i < Math.min(total, start + n); i++) idx.push(i);
        const bytes = await buildFromPages(src, idx, { title: `${cleanBase(tab.name)} — part ${part}` });
        await deliverResult(bytes, `${cleanBase(tab.name)}-part${part}.pdf`, "application/pdf", results);
        part++;
      }
      announceDelivery(results);
    } catch (err) { handleErr(err); }
  }

  async function cmdInsert() {
    const tab = needTab(); if (!tab) return;
    const files = await W.pickFiles({ accept: "application/pdf,.pdf", multiple: false });
    if (!files || !files.length) return;
    const v = await W.openForm({
      title: "Insert from file",
      intro: "<p>Insert <strong>" + esc(files[0].name) + "</strong> into this document.</p>",
      fields: [{ name: "after", label: "Insert after page", type: "number", value: String(W.getCurrentPage()), min: 0, max: tab.numPages, hint: "0 puts it at the very beginning." }],
      submitLabel: "Insert",
    });
    if (!v) return;
    const after = Math.max(0, Math.min(tab.numPages, parseInt(v.after, 10) || 0));
    try {
      const other = await loadLibDoc(new Uint8Array(await files[0].arrayBuffer()));
      const otherBytes = await other.save({ useObjectStreams: true });
      await mutateTab(async (pdfDoc) => {
        const src = await loadLibDoc(otherBytes);
        const copies = await pdfDoc.copyPages(src, src.getPageIndices());
        let idx = after;
        for (const p of copies) pdfDoc.insertPage(idx++, p);
      }, { toast: "Inserted " + other.getPageCount() + " pages after page " + after + "." });
    } catch (err) { handleErr(err); }
  }

  async function cmdInsertBlank() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Insert blank page",
      intro: "<p>Add an empty page to this document.</p>",
      fields: [
        { name: "after", label: "Insert after page", type: "number", value: String(W.getCurrentPage()), min: 0, max: tab.numPages, hint: "0 puts it at the very beginning." },
        { name: "size", label: "Page size", type: "select", value: "a4", options: [["a4", "A4 portrait"], ["letter", "Letter portrait"], ["a4l", "A4 landscape"], ["match", "Same size as a neighbouring page"]] },
      ],
      submitLabel: "Insert page",
    });
    if (!v) return;
    const after = Math.max(0, Math.min(tab.numPages, parseInt(v.after, 10) || 0));
    await mutateTab(async (pdfDoc) => {
      const before = pdfDoc.getPageCount();
      let size = A4;
      if (v.size === "letter") size = [612, 792];
      else if (v.size === "a4l") size = [841.89, 595.28];
      else if (v.size === "match" && before > 0) {
        const ref = pdfDoc.getPage(after < before ? after : before - 1);
        const s = ref.getSize();
        size = [s.width, s.height];
      }
      pdfDoc.insertPage(after, [size[0], size[1]]);
    }, { toast: "Inserted a blank page after page " + after + ".", page: after + 1 });
  }

  async function cmdReplacePages() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Replace pages",
      intro: "<p>Pick a PDF next. All pages of that PDF replace the range you enter here.</p>",
      fields: [{ name: "pages", label: "Pages to replace", value: String(W.getCurrentPage()), hint: "For example 2-3" }],
      submitLabel: "Choose file…",
    });
    if (!v) return;
    let pages;
    try { pages = orderedPages(v.pages, tab.numPages, []); } catch (e) { toast(e.message); return; }
    if (!pages.length) { toast("Enter at least one page."); return; }
    const files = await W.pickFiles({ accept: "application/pdf,.pdf", multiple: false });
    if (!files || !files.length) return;
    const start = Math.min(...pages), end = Math.max(...pages);
    try {
      const base = await bakeIfNeeded(tab);
      const cur = await loadLibDoc(base);
      const other = await loadLibDoc(new Uint8Array(await files[0].arrayBuffer()));
      const { PDFDocument } = PL();
      const out = await PDFDocument.create();
      await copyMeta(cur, out);
      const keep = [];
      for (let i = 0; i < cur.getPageCount(); i++) if (i < start - 1 || i > end - 1) keep.push(i);
      const kept = await out.copyPages(cur, keep);
      kept.forEach((p) => out.addPage(p));
      const rep = await out.copyPages(other, other.getPageIndices());
      // insert replacement pages at position start-1
      let at = start - 1;
      for (const p of rep) { out.insertPage(at++, p); }
      const bytes = await out.save({ useObjectStreams: true });
      await W.replaceActive(bytes, { page: start, toast: "Replaced pages " + start + (end > start ? "–" + end : "") + "." });
    } catch (err) { handleErr(err); }
  }

  async function cmdCrop() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Crop pages",
      intro: "<p>Trim margins as a percentage of each page. This changes what is shown and printed.</p>",
      fields: [
        { name: "pages", label: "Pages", value: "1-" + tab.numPages },
        { name: "top", label: "Top %", type: "number", value: "5", min: 0, max: 45, step: "0.5" },
        { name: "right", label: "Right %", type: "number", value: "5", min: 0, max: 45, step: "0.5" },
        { name: "bottom", label: "Bottom %", type: "number", value: "5", min: 0, max: 45, step: "0.5" },
        { name: "left", label: "Left %", type: "number", value: "5", min: 0, max: 45, step: "0.5" },
      ],
      submitLabel: "Crop",
    });
    if (!v) return;
    let pages;
    try { pages = orderedPages(v.pages, tab.numPages, []); } catch (e) { toast(e.message); return; }
    const t = Math.max(0, parseFloat(v.top) || 0), r = Math.max(0, parseFloat(v.right) || 0), b = Math.max(0, parseFloat(v.bottom) || 0), l = Math.max(0, parseFloat(v.left) || 0);
    if (t + b >= 90 || l + r >= 90) { toast("Those margins leave no page to show."); return; }
    await mutateTab(async (pdfDoc) => {
      for (const p of pages) {
        const page = pdfDoc.getPage(p - 1);
        let box;
        try { box = page.getCropBox(); } catch (e) { box = page.getMediaBox(); }
        const x = box.x + box.width * (l / 100);
        const y = box.y + box.height * (b / 100);
        const w = box.width * (1 - (l + r) / 100);
        const h = box.height * (1 - (t + b) / 100);
        page.setCropBox(x, y, w, h);
      }
    }, { toast: "Cropped " + (pages.length === 1 ? "page " + pages[0] : pages.length + " pages") + "." });
  }

  async function cmdAddMargins() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Add margins",
      intro: "<p>Blank space is added around the page content. Values are in PDF points (72 pt = 1 inch).</p>",
      fields: [
        { name: "pages", label: "Pages", value: "1-" + tab.numPages },
        { name: "top", label: "Top (pt)", type: "number", value: "18", min: 0, max: 400 },
        { name: "right", label: "Right (pt)", type: "number", value: "18", min: 0, max: 400 },
        { name: "bottom", label: "Bottom (pt)", type: "number", value: "18", min: 0, max: 400 },
        { name: "left", label: "Left (pt)", type: "number", value: "18", min: 0, max: 400 },
      ],
      submitLabel: "Add margins",
    });
    if (!v) return;
    let pages;
    try { pages = orderedPages(v.pages, tab.numPages, []); } catch (e) { toast(e.message); return; }
    const T = Math.max(0, parseFloat(v.top) || 0), R = Math.max(0, parseFloat(v.right) || 0), B = Math.max(0, parseFloat(v.bottom) || 0), L = Math.max(0, parseFloat(v.left) || 0);
    await mutateTab(async (pdfDoc) => {
      for (const p of pages) {
        const page = pdfDoc.getPage(p - 1);
        const box = page.getMediaBox();
        if (typeof page.translateContent === "function") page.translateContent(L, B);
        page.setMediaBox(box.x - L, box.y - B, box.width + L + R, box.height + T + B);
        try {
          const cb = page.getCropBox();
          page.setCropBox(cb.x - L, cb.y - B, cb.width + L + R, cb.height + T + B);
        } catch (e) { /* ignore */ }
      }
    }, { toast: "Added margins to " + pages.length + (pages.length === 1 ? " page." : " pages.") });
  }

  async function cmdPageSize() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Page size",
      intro: "<p>Put pages on a new paper size. Content is scaled to fit by default.</p>",
      fields: [
        { name: "pages", label: "Pages", value: "1-" + tab.numPages },
        { name: "paper", label: "Paper", type: "select", value: "a4", options: Object.keys(PAPERS).map((k) => [k, PAPER_LABELS[k]]) },
        { name: "orient", label: "Orientation", type: "select", value: "auto", options: [["auto", "Match page"], ["portrait", "Portrait"], ["landscape", "Landscape"]] },
        { name: "mode", label: "Content", type: "select", value: "fit", options: [["fit", "Scale to fit"], ["center", "Keep size and centre"]] },
      ],
      submitLabel: "Resize",
    });
    if (!v) return;
    let pages;
    try { pages = orderedPages(v.pages, tab.numPages, []); } catch (e) { toast(e.message); return; }
    const set = new Set(pages);
    try {
      const base = await bakeIfNeeded(tab);
      const src = await loadLibDoc(base);
      const { PDFDocument } = PL();
      const out = await PDFDocument.create();
      await copyMeta(src, out);
      const total = src.getPageCount();
      for (let i = 0; i < total; i++) {
        const sp = src.getPage(i);
        if (!set.has(i + 1)) {
          const [cp] = await out.copyPages(src, [i]);
          out.addPage(cp);
          continue;
        }
        const orig = sp.getSize();
        let [pw, ph] = PAPERS[v.paper] || A4;
        const landscape = v.orient === "landscape" || (v.orient === "auto" && orig.width > orig.height);
        if (landscape) [pw, ph] = [ph, pw];
        if (v.orient === "portrait" && orig.width > orig.height && false) { /* keep */ }
        // embed source page and draw it onto a new sized page
        const embedded = await out.embedPage(sp);
        const np = out.addPage([pw, ph]);
        const margin = 12;
        const scale = v.mode === "center" ? 1 : Math.min((pw - margin * 2) / embedded.width, (ph - margin * 2) / embedded.height);
        const w = embedded.width * scale, h = embedded.height * scale;
        np.drawPage(embedded, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
      }
      const bytes = await out.save({ useObjectStreams: true });
      await W.replaceActive(bytes, { page: W.getCurrentPage(), toast: "Resized " + (pages.length === 1 ? "page " + pages[0] : pages.length + " pages") + "." });
    } catch (err) { handleErr(err); }
  }

  async function cmdArrange() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Arrange on sheets",
      intro: "<p>Place several pages on each sheet (N-up). A new PDF is created.</p>",
      fields: [
        { name: "n", label: "Pages per side", type: "select", value: "2", options: [["2", "2"], ["4", "4"], ["6", "6"], ["9", "9"], ["16", "16"]] },
        { name: "paper", label: "Paper", type: "select", value: "a4", options: Object.keys(PAPERS).map((k) => [k, PAPER_LABELS[k]]) },
        { name: "pages", label: "Pages", value: "1-" + tab.numPages },
      ],
      submitLabel: "Arrange",
    });
    if (!v) return;
    let pages;
    try { pages = orderedPages(v.pages, tab.numPages, []); } catch (e) { toast(e.message); return; }
    const n = parseInt(v.n, 10) || 2;
    const layout = n === 2 ? { cols: 2, rows: 1, landscape: true } : n === 4 ? { cols: 2, rows: 2 } : n === 6 ? { cols: 2, rows: 3 } : n === 9 ? { cols: 3, rows: 3 } : { cols: 4, rows: 4 };
    try {
      const base = await bakeIfNeeded(tab);
      const src = await loadLibDoc(base);
      const { PDFDocument } = PL();
      const out = await PDFDocument.create();
      await copyMeta(src, out);
      let [pw, ph] = PAPERS[v.paper] || A4;
      if (layout.landscape) [pw, ph] = [ph, pw];
      const gap = 10;
      const margin = 14;
      const cellW = (pw - margin * 2 - gap * (layout.cols - 1)) / layout.cols;
      const cellH = (ph - margin * 2 - gap * (layout.rows - 1)) / layout.rows;
      for (let start = 0; start < pages.length; start += n) {
        const sheet = out.addPage([pw, ph]);
        for (let k = 0; k < n && start + k < pages.length; k++) {
          const srcPage = src.getPage(pages[start + k] - 1);
          const embedded = await out.embedPage(srcPage);
          const col = k % layout.cols, row = Math.floor(k / layout.cols);
          const cx = margin + col * (cellW + gap);
          const cyTop = margin + row * (cellH + gap);
          const s = Math.min(cellW / embedded.width, cellH / embedded.height);
          const w = embedded.width * s, h = embedded.height * s;
          const x = cx + (cellW - w) / 2;
          const y = ph - cyTop - cellH + (cellH - h) / 2;
          sheet.drawPage(embedded, { x, y, width: w, height: h });
        }
      }
      const bytes = await out.save({ useObjectStreams: true });
      await W.openGenerated(bytes, cleanBase(tab.name) + "-sheets.pdf", { toast: "Arranged " + pages.length + " pages on sheets." });
    } catch (err) { handleErr(err); }
  }

  async function cmdBooklet() {
    const tab = needTab(); if (!tab) return;
    try {
      const base = await bakeIfNeeded(tab);
      const src = await loadLibDoc(base);
      const n = src.getPageCount();
      const padded = Math.ceil(n / 4) * 4;
      const sheets = padded / 4;
      const { PDFDocument } = PL();
      const out = await PDFDocument.create();
      await copyMeta(src, out);
      const [pw, ph] = [841.89, 595.28];
      const margin = 16;
      const slotW = (pw - margin * 2) / 2;
      const slotH = ph - margin * 2;
      async function addSide(leftIdx, rightIdx) {
        const page = out.addPage([pw, ph]);
        const slots = [leftIdx, rightIdx];
        for (let s = 0; s < 2; s++) {
          const idx = slots[s];
          if (idx < 0 || idx >= n) continue;
          const emb = await out.embedPage(src.getPage(idx));
          const sc = Math.min(slotW / emb.width, slotH / emb.height);
          const w = emb.width * sc, h = emb.height * sc;
          const x = margin + s * slotW + (slotW - w) / 2;
          const y = (ph - h) / 2;
          page.drawPage(emb, { x, y, width: w, height: h });
        }
      }
      for (let i = 0; i < sheets; i++) {
        await addSide(padded - 1 - 2 * i, 2 * i);
        await addSide(2 * i + 1, padded - 2 - 2 * i);
      }
      const bytes = await out.save({ useObjectStreams: true });
      await W.openGenerated(bytes, cleanBase(tab.name) + "-booklet.pdf", { toast: "Booklet made (" + padded + " pages, " + sheets + (sheets === 1 ? " sheet" : " sheets") + ")." });
    } catch (err) { handleErr(err); }
  }

  /* Draw header/footer/number labels using raster images so any script works. */
  async function drawEdgeTexts(pdfDoc, pages, opts) {
    const total = pdfDoc.getPageCount();
    const fontPt = 9;
    for (const pnum of pages) {
      const page = pdfDoc.getPage(pnum - 1);
      const { width: Wpt, height: Hpt } = page.getSize();
      const rot = ((page.getRotation().angle % 360) + 360) % 360;
      const vpW = rot === 90 || rot === 270 ? Hpt : Wpt;
      const vpH = rot === 90 || rot === 270 ? Wpt : Hpt;
      const margin = 22;
      const items = [];
      if (opts.header) items.push({ text: opts.header, y: Hpt - margin + 2, align: opts.align || "center" });
      if (opts.footer) items.push({ text: opts.footer, y: margin - 10, align: opts.align || "center" });
      if (opts.number) items.push({ text: opts.number, y: opts.numberPos && opts.numberPos.startsWith("top") ? Hpt - margin + 2 : margin - 10, align: opts.numberPos && opts.numberPos.endsWith("left") ? "left" : opts.numberPos && opts.numberPos.endsWith("right") ? "right" : "center" });
      for (const it of items) {
        const t = await textPng(pdfDoc, it.text, { fontPt, color: opts.color || "#444444" });
        let x = (Wpt - t.widthPt) / 2;
        if (it.align === "left") x = margin;
        else if (it.align === "right") x = Wpt - margin - t.widthPt;
        page.drawImage(t.img, { x, y: it.y, width: t.widthPt, height: t.heightPt });
      }
    }
  }

  async function cmdNumberPages() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Number pages",
      fields: [
        { name: "format", label: "Format", type: "select", value: "{n}", options: [["{n}", "1, 2, 3…"], ["Page {n} of {pages}", "Page 1 of N"], ["{n} / {pages}", "1 / N"], ["- {n} -", "- 1 -"]] },
        { name: "start", label: "Start at", type: "number", value: "1", min: -9999, max: 99999 },
        { name: "position", label: "Position", type: "select", value: "bottom-center", options: [["bottom-center", "Bottom centre"], ["bottom-right", "Bottom right"], ["bottom-left", "Bottom left"], ["top-center", "Top centre"], ["top-right", "Top right"], ["top-left", "Top left"]] },
        { name: "pages", label: "Pages", value: "1-" + tab.numPages },
      ],
      submitLabel: "Number pages",
    });
    if (!v) return;
    let pages;
    try { pages = orderedPages(v.pages, tab.numPages, []); } catch (e) { toast(e.message); return; }
    const start = parseInt(v.start, 10) || 1;
    const total = tab.numPages;
    await mutateTab(async (pdfDoc) => {
      const end = pdfDoc.getPageCount();
      for (let idx = 0; idx < pages.length; idx++) {
        const n = start + idx;
        const text = v.format.replace(/\{n\}/g, String(n)).replace(/\{pages\}/g, String(start + pages.length - 1));
        await drawEdgeTexts(pdfDoc, [pages[idx]], { number: text, numberPos: v.position, color: "#444444" });
      }
    }, { toast: "Numbered " + pages.length + (pages.length === 1 ? " page." : " pages.") });
  }

  async function cmdHeaderFooter() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Add header and footer",
      intro: "<p>Use {page}, {pages}, {date} and {title} in the text. Leave a field empty to skip it.</p>",
      fields: [
        { name: "header", label: "Header", value: "" , placeholder: "{title}" },
        { name: "footer", label: "Footer", value: "{page} / {pages}", placeholder: "{page} / {pages}" },
        { name: "pages", label: "Pages", value: "1-" + tab.numPages },
      ],
      submitLabel: "Add",
    });
    if (!v) return;
    if (!(v.header || "").trim() && !(v.footer || "").trim()) { toast("Type a header or a footer."); return; }
    let pages;
    try { pages = orderedPages(v.pages, tab.numPages, []); } catch (e) { toast(e.message); return; }
    const total = tab.numPages;
    const dateStr = new Date().toLocaleDateString();
    const title = cleanBase(tab.name);
    const expand = (s, p) => String(s || "").replace(/\{page\}/g, String(p)).replace(/\{pages\}/g, String(total)).replace(/\{date\}/g, dateStr).replace(/\{title\}/g, title);
    await mutateTab(async (pdfDoc) => {
      for (const p of pages) {
        const header = v.header ? expand(v.header, p) : "";
        const footer = v.footer ? expand(v.footer, p) : "";
        await drawEdgeTexts(pdfDoc, [p], { header, footer, color: "#555555" });
      }
    }, { toast: "Added header/footer to " + pages.length + (pages.length === 1 ? " page." : " pages.") });
  }

  async function cmdWatermark() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Watermark",
      intro: "<p>A diagonal text watermark is placed on every page.</p>",
      fields: [
        { name: "text", label: "Text", value: "CONFIDENTIAL" },
        { name: "size", label: "Font size (pt)", type: "number", value: "54", min: 12, max: 200 },
        { name: "opacity", label: "Opacity (0–1)", type: "number", value: "0.14", min: 0.03, max: 1, step: "0.01" },
        { name: "rotation", label: "Rotation (degrees)", type: "number", value: "45", min: -90, max: 90 },
        { name: "color", label: "Colour", type: "select", value: "#555555", options: [["#555555", "Grey"], ["#c92a2a", "Red"], ["#1c7ed6", "Blue"], ["#1f8f77", "Teal"]] },
      ],
      submitLabel: "Add watermark",
    });
    if (!v) return;
    const text = (v.text || "").trim();
    if (!text) { toast("Type the watermark text."); return; }
    const size = Math.max(10, Math.min(240, parseFloat(v.size) || 54));
    const opacity = Math.max(0.02, Math.min(1, parseFloat(v.opacity) || 0.14));
    const rotation = Math.max(-180, Math.min(180, parseFloat(v.rotation) || 0));
    await mutateTab(async (pdfDoc) => {
      const { degrees } = PL();
      const t = await textPng(pdfDoc, text, { fontPt: size, bold: true, color: v.color || "#555555" });
      const pageCount = pdfDoc.getPageCount();
      for (let i = 0; i < pageCount; i++) {
        const page = pdfDoc.getPage(i);
        const { width, height } = page.getSize();
        const maxW = width * 0.74;
        const s = Math.min(1, maxW / t.widthPt);
        const w = t.widthPt * s, h = t.heightPt * s;
        const rad = (Math.abs(rotation) * Math.PI) / 180;
        const bw = w * Math.cos(rad) + h * Math.sin(rad);
        const bh = w * Math.sin(rad) + h * Math.cos(rad);
        page.drawImage(t.img, { x: (width - bw) / 2, y: (height - bh) / 2, width: w, height: h, opacity, rotate: degrees(rotation) });
      }
    }, { toast: "Watermark added." });
  }

  /* ==========================================================================
     Optimize / protect / inspect
     ========================================================================== */

  async function cmdSizeBreakdown() {
    const tab = needTab(); if (!tab) return;
    try {
      toast("Measuring…");
      const original = tab.bytes.byteLength;
      let optimized = null;
      let note = "";
      try {
        const doc = await loadLibDoc(await bakeIfNeeded(tab));
        const bytes = await doc.save({ useObjectStreams: true });
        optimized = bytes.length;
      } catch (e) { note = "This file could not be re-saved by the optimiser (" + esc(String(e.message || e).slice(0, 80)) + ")."; }
      const annCount = countMarkups(tab);
      const html = `<dl class="kv">
        <dt>Current file</dt><dd>${fmtBytes(original)} (${original.toLocaleString()} bytes)</dd>
        <dt>Pages</dt><dd>${tab.numPages}</dd>
        <dt>Markups &amp; notes</dt><dd>${annCount}</dd>
        <dt>Optimised copy</dt><dd>${optimized != null ? fmtBytes(optimized) + " (" + (optimized <= original ? "−" + Math.max(0, Math.round((1 - optimized / original) * 100)) + "%" : "+" + Math.round((optimized / original - 1) * 100) + "%") + ")" : "—"}</dd>
        <dt>Full breakdown</dt><dd>Images, fonts and streams are inspected in detail in the desktop app. On Android this summary compares the original and the optimised copy.</dd>
      </dl>${note ? '<div class="note-warn" style="margin-top:10px">' + note + '</div>' : ""}<p style="margin-top:10px">Use <strong>Tools → Reduce file size…</strong> to apply the optimised copy, or choose Strong to turn pages into JPEGs.</p>`;
      await W.openInfo("File size breakdown", html, [{ label: "Close", kind: "primary" }]);
    } catch (err) { handleErr(err); }
  }

  function countMarkups(tab) {
    let n = 0;
    for (const k of Object.keys(tab.annotations || {})) n += (tab.annotations[k] || []).length;
    return n;
  }

  async function cmdReduce() {
    const tab = needTab(); if (!tab) return;
    const v = await W.openForm({
      title: "Reduce file size",
      fields: [
        { name: "mode", label: "Method", type: "select", value: "balanced", options: [["balanced", "Balanced — re-save and compress (keeps text)"], ["strong", "Strong — flatten pages to JPEG (text is no longer selectable)"]] },
        { name: "quality", label: "Strong quality", type: "select", value: "0.75", options: [["0.6", "Smallest (JPEG 60%)"], ["0.75", "Balanced (JPEG 75%)"], ["0.85", "Best quality (JPEG 85%)"]] },
      ],
      submitLabel: "Reduce",
      note: "The document in this tab is replaced. Unsaved changes are baked in first.",
    });
    if (!v) return;
    const before = tab.bytes.byteLength;
    try {
      if (v.mode === "balanced") {
        await mutateTab(async () => {}, { toast: "Re-saved" });
        const afterTab = activeTab();
        const saved = afterTab ? before - afterTab.bytes.byteLength : 0;
        toast(saved > 0 ? "Reduced by " + fmtBytes(saved) + " (−" + Math.round((saved / before) * 100) + "%)." : "This file is already well compressed.");
      } else {
        toast("Optimising pages…");
        const bytes = await rasterizeToPdf(tab, { quality: parseFloat(v.quality) || 0.75, scale: 1.4, maxWidth: 1500 });
        const page = W.getCurrentPage();
        await W.replaceActive(bytes, { page, toast: "Reduced from " + fmtBytes(before) + " to " + fmtBytes(bytes.length) + "." });
      }
    } catch (err) { handleErr(err); }
  }

  async function cmdGreyscale() {
    const tab = needTab(); if (!tab) return;
    const ok = await W.openInfo("Convert to greyscale", "<p>Every page is turned into a greyscale image. Text will no longer be selectable, and the change is applied to this tab (save to keep it).</p>", [
      { label: "Cancel", kind: "ghost" },
      { label: "Convert", kind: "primary", value: true },
    ]);
    if (!ok) return;
    try {
      toast("Converting pages…");
      const bytes = await rasterizeToPdf(tab, { quality: 0.85, scale: 1.6, greyscale: true });
      const page = W.getCurrentPage();
      await W.replaceActive(bytes, { page, toast: "Converted to greyscale." });
    } catch (err) { handleErr(err); }
  }

  async function cmdFlatten() {
    const tab = needTab(); if (!tab) return;
    try {
      const base = await bakeIfNeeded(tab);
      const doc = await loadLibDoc(base);
      let formNote = "";
      try {
        const form = doc.getForm();
        if (form.getFields().length) { form.flatten(); formNote = " Form fields were flattened."; }
      } catch (e) { /* no form */ }
      const bytes = await doc.save({ useObjectStreams: true });
      await W.replaceActive(bytes, { page: W.getCurrentPage(), toast: "Forms and markup flattened." + formNote });
    } catch (err) { handleErr(err); }
  }

  async function cmdRemoveMetadata() {
    const tab = needTab(); if (!tab) return;
    const ok = await W.openInfo("Remove all metadata", "<p>Clears the title, author, subject, keywords, creator and producer from this document when saved.</p>", [
      { label: "Cancel", kind: "ghost" },
      { label: "Remove", kind: "primary", value: true },
    ]);
    if (!ok) return;
    await mutateTab(async (pdfDoc) => {
      pdfDoc.setTitle("");
      pdfDoc.setAuthor("");
      pdfDoc.setSubject("");
      pdfDoc.setKeywords([]);
      pdfDoc.setCreator("");
      pdfDoc.setProducer("");
      pdfDoc.setCreationDate(new Date(0));
      pdfDoc.setModificationDate(new Date(0));
    }, { toast: "Metadata removed." });
  }

  async function cmdProperties() {
    const tab = needTab(); if (!tab) return;
    let info = {};
    try { info = (await tab.pdf.getMetadata()).info || {}; } catch (e) {}
    const pageInfo = tab.pageInfo[0] ? tab.pageInfo[0].base : null;
    const edits = tab.metaEdits || {};
    const val = (k, fallback) => (edits[k] !== undefined ? edits[k] : (info[k] || fallback || ""));
    const sizeStr = pageInfo ? `${Math.round(pageInfo.width)} × ${Math.round(pageInfo.height)} pt · ${mm(pageInfo.width)} × ${mm(pageInfo.height)}` : "—";
    const created = info.CreationDate ? String(info.CreationDate).replace(/^D:/, "").replace(/'/g, "").slice(0, 12) : "—";
    const intro = `<dl class="kv">
      <dt>File</dt><dd>${esc(tab.name || "document.pdf")}</dd>
      <dt>Size</dt><dd>${fmtBytes(tab.bytes.byteLength)}</dd>
      <dt>Pages</dt><dd>${tab.numPages}</dd>
      <dt>Page size</dt><dd>${esc(sizeStr)}</dd>
      <dt>Creator</dt><dd>${esc(info.Creator || "—")}</dd>
      <dt>Producer</dt><dd>${esc(info.Producer || "—")}</dd>
      <dt>Created</dt><dd>${esc(created)}</dd>
    </dl><p style="margin-top:10px">Metadata edits are stored and written into the PDF when you save.</p>`;
    const v = await W.openForm({
      title: "Properties",
      intro,
      fields: [
        { name: "title", label: "Title", value: val("Title") },
        { name: "author", label: "Author", value: val("Author") },
        { name: "subject", label: "Subject", value: val("Subject") },
        { name: "keywords", label: "Keywords", value: val("Keywords"), hint: "Separate with commas" },
      ],
      submitLabel: "Apply",
      extraButtons: [{ label: "Share…", action: "share" }],
    });
    if (v === null || v === undefined) return;
    if (v === "__share__") { cmdShare(); return; }
    tab.metaEdits = { title: v.title || "", author: v.author || "", subject: v.subject || "", keywords: v.keywords || "" };
    W.markDirty && W.markDirty();
    toast("Metadata will be written when you save.");
  }

  async function cmdShowSecurity() {
    const tab = needTab(); if (!tab) return;
    let encrypted = false, note = "";
    try {
      const doc = await loadLibDoc(tab.bytes);
      encrypted = !!doc.isEncrypted;
    } catch (e) { note = String(e.message || e); }
    const html = `<dl class="kv">
      <dt>Encrypted</dt><dd>${encrypted ? "Yes — opened with an empty password or owner access" : "No"}</dd>
      <dt>Permissions</dt><dd>${encrypted ? "Encryption restricts some editing tools (saving may not be possible)." : "No restrictions are set."}</dd>
      <dt>Signatures</dt><dd>Certificate signing is not available in this offline build.</dd>
    </dl>${note ? '<div class="note-warn" style="margin-top:10px">' + esc(note) + "</div>" : ""}`;
    await W.openInfo("Security", html, [{ label: "Close", kind: "primary" }]);
  }

  async function cmdShowAttachments() {
    const tab = needTab(); if (!tab) return;
    let att = null;
    try { att = await tab.pdf.getAttachments(); } catch (e) {}
    const keys = att ? Object.keys(att) : [];
    let html;
    if (!keys.length) html = "<p>No embedded files are attached to this PDF.</p>";
    else {
      html = "<dl class=\"kv\">" + keys.map((k) => {
        const a = att[k] || {};
        const size = a.content ? a.content.length : 0;
        return `<dt>${esc(a.filename || k)}</dt><dd>${fmtBytes(size)}</dd>`;
      }).join("") + "</dl>";
    }
    await W.openInfo("Attachments", html, [{ label: "Close", kind: "primary" }]);
  }

  async function cmdShowPageBoxes() {
    const tab = needTab(); if (!tab) return;
    try {
      const doc = await loadLibDoc(await bakeIfNeeded(tab));
      const n = Math.min(3, doc.getPageCount());
      let html = "<dl class=\"kv\">";
      for (let i = 0; i < n; i++) {
        const p = doc.getPage(i);
        const f = (b) => `[${b.x.toFixed(1)}, ${b.y.toFixed(1)}, ${(b.x + b.width).toFixed(1)}, ${(b.y + b.height).toFixed(1)}]`;
        let crop = null;
        try { crop = p.getCropBox(); } catch (e) {}
        html += `<dt>Page ${i + 1} media</dt><dd>${f(p.getMediaBox())}</dd>`;
        if (crop) html += `<dt>Page ${i + 1} crop</dt><dd>${f(crop)}</dd>`;
        html += `<dt>Page ${i + 1} rotation</dt><dd>${((p.getRotation().angle % 360) + 360) % 360}°</dd>`;
      }
      html += "</dl>";
      if (doc.getPageCount() > n) html += `<p style="margin-top:8px">Showing the first ${n} pages of ${doc.getPageCount()}.</p>`;
      await W.openInfo("Page boxes", html, [{ label: "Close", kind: "primary" }]);
    } catch (err) { handleErr(err); }
  }

  async function cmdShowAnnotationCounts() {
    const tab = needTab(); if (!tab) return;
    try {
      const counts = {};
      for (let n = 1; n <= tab.numPages; n++) {
        try {
          const pg = await tab.pdf.getPage(n);
          const list = await pg.getAnnotations();
          for (const a of list) counts[a.subtype || "Unknown"] = (counts[a.subtype || "Unknown"] || 0) + 1;
        } catch (e) { /* ignore */ }
      }
      const own = {};
      for (const k of Object.keys(tab.annotations || {})) for (const a of tab.annotations[k] || []) own[a.type] = (own[a.type] || 0) + 1;
      let html = "<p><strong>Markups added in Waraq:</strong> " + (countMarkups(tab) || "none") + "</p>";
      const ownKeys = Object.keys(own);
      if (ownKeys.length) html += "<dl class=\"kv\">" + ownKeys.map((k) => `<dt>${esc(k)}</dt><dd>${own[k]}</dd>`).join("") + "</dl>";
      const keys = Object.keys(counts);
      html += "<p style=\"margin-top:10px\"><strong>Annotations inside the PDF:</strong></p>";
      if (!keys.length) html += "<p>None found.</p>";
      else html += "<dl class=\"kv\">" + keys.map((k) => `<dt>${esc(k)}</dt><dd>${counts[k]}</dd>`).join("") + "</dl>";
      await W.openInfo("Annotation counts", html, [{ label: "Close", kind: "primary" }]);
    } catch (err) { handleErr(err); }
  }

  /* ==========================================================================
     Misc commands (paste, print, bookmarks, etc.)
     ========================================================================== */

  async function cmdPaste() {
    try {
      if (!navigator.clipboard || !navigator.clipboard.readText) throw new Error("no clipboard");
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) { toast("The clipboard has no text."); return; }
      await W.addTextAt(text, 0.5, 0.35);
    } catch (e) {
      notAvailable("Paste", "Clipboard reading is not available here. Use Add text and type or paste into the text box instead.");
    }
  }

  async function cmdPrint() {
    const tab = needTab(); if (!tab) return;
    if (W.isNative && W.isNative() && window.WaraqAndroid && typeof window.WaraqAndroid.printPage === "function") {
      window.WaraqAndroid.printPage();
      return;
    }
    window.print();
  }

  /* ==========================================================================
     Command dispatcher for the catalog + menu commands
     ========================================================================== */

  const INFO_ONLY = {
    encrypt: () => notAvailable("Encrypt", "Password encryption and permissions are not supported by the built-in PDF engine. The file is never uploaded; use your device's secure folder if you need at-rest protection."),
    restrict: () => notAvailable("Restrict permissions", "Permission flags require PDF encryption, which is not supported by the built-in PDF engine."),
    "remove-watermarks": () => notAvailable("Remove watermarks", "This tool removes structured watermark objects in the full desktop app. In this build you can cover them with a white rectangle using Draw, or use Redact."),
    "export-embedded-images": () => notAvailable("Export embedded images", "Extracting raw embedded images is not available in this build. Use Export pages as images to save each page as a picture."),
    pdfa: () => notAvailable("Save as PDF/A", "PDF/A archival validation is not available in this build. Save as PDF instead; fonts and pages remain embedded."),
    "show-fonts": () => notAvailable("Show fonts", "Font inspection is not available in this build."),
    "show-colour-spaces": () => notAvailable("Show colour spaces", "Colour space inspection is not available in this build."),
    "show-hidden-text": () => notAvailable("Show hidden text", "Hidden-text inspection is not available in this build."),
    "saved-tools": () => notAvailable("Saved tools", "Saved tool presets are not part of this build."),
    overlay: () => notAvailable("Overlay with…", "Overlaying two PDFs is not available in this build."),
    "check-standards": () => notAvailable("Check standards and accessibility", "Standards and accessibility validation is not available in this build."),
    "repair-accessibility": () => notAvailable("Repair accessibility", "Accessibility repair is not available in this build."),
    "sign-cert": () => notAvailable("Sign with a certificate", "Certificate-based digital signatures are not available in this build. Use Sign to add a drawn signature, which is baked into the PDF when you save."),
    "print-all": () => notAvailable("Print all tabs", "Only the active document can be printed. Switch tabs to print another document."),
    "generate-outline": () => notAvailable("Generate outline", "Automatic outline generation is not available in this build. Use Add bookmark to add your own bookmarks."),
    "generate-outline-contents": () => notAvailable("Generate outline from contents", "Automatic outline generation is not available in this build."),
    "generate-outline-headings": () => notAvailable("Generate outline from headings", "Automatic outline generation is not available in this build."),
    "split-view": () => notAvailable("Split view", "Showing two documents side by side is a desktop-only feature."),
    compare: () => notAvailable("Compare", "Document comparison is not available in this build."),
    "customize-toolbar": () => notAvailable("Customize toolbar", "The toolbar is fixed to fit phone screens. Use All tools and All commands to reach every tool."),
    "odd-pages": () => notAvailable("Select odd pages", "Page ranges are set inside each tool. For example, open Rotate right and type 1,3,5."),
    "even-pages": () => notAvailable("Select even pages", "Page ranges are set inside each tool. For example, open Rotate right and type 2,4,6."),
    "select-all-pages": () => notAvailable("Select all pages", "Page ranges are set inside each tool. Leave the range as 1-… to cover every page."),
  };

  /* ---------- Fill PDF form fields ---------- */

  async function fillFormFields() {
    const tab = needTab(); if (!tab) return;
    try {
      const { PDFDocument, PDFTextField, PDFCheckBox, PDFDropdown, PDFRadioGroup, PDFOptionList } = PL();
      const is = (f, C) => !!C && f instanceof C;
      const base = await bakeIfNeeded(tab);
      let doc;
      try { doc = await PDFDocument.load(base, { ignoreEncryption: true, updateMetadata: false }); }
      catch (e) { throw new Error("This PDF could not be read for form filling."); }
      let form;
      try { form = doc.getForm(); } catch (e) { toast("This PDF has no fillable form."); return; }
      const all = form.getFields();
      const items = [];
      for (const f of all) {
        let ro = false; try { ro = typeof f.isReadOnly === "function" && f.isReadOnly(); } catch (e) {}
        if (ro) continue;
        const name = f.getName();
        if (is(f, PDFTextField)) {
          let multi = false; try { multi = f.isMultiline(); } catch (e) {}
          items.push({ kind: "text", field: f, name, value: f.getText() || "", multiline: multi });
        } else if (is(f, PDFCheckBox)) {
          let chk = false; try { chk = f.isChecked(); } catch (e) {}
          items.push({ kind: "check", field: f, name, value: chk });
        } else if (is(f, PDFDropdown) || is(f, PDFRadioGroup) || is(f, PDFOptionList)) {
          let opts = []; try { opts = f.getOptions() || []; } catch (e) {}
          let cur = ""; try { const sel = f.getSelected(); cur = Array.isArray(sel) ? (sel[0] || "") : (sel || ""); } catch (e) {}
          if (!opts.length) continue;
          items.push({ kind: is(f, PDFOptionList) ? "optionlist" : "select", field: f, name, value: cur, options: opts });
        }
      }
      if (!items.length) {
        W.openInfo("Fill form fields", "<p>No fillable form fields were found in this PDF.</p>" + (all.length ? "<p style=\"margin-top:8px\">The form has only signature or button fields. Use the Sign tool to sign it.</p>" : "<p style=\"margin-top:8px\">XFA forms and flat scans cannot be filled. If this is a scan, run OCR to read it.</p>"));
        return;
      }
      const fields = items.map((it, i) => {
        const lbl = String(it.name || "").replace(/[._]+/g, " ").replace(/\s+/g, " ").trim() || ("Field " + (i + 1));
        if (it.kind === "check") return { name: "f" + i, label: lbl, type: "checkbox", value: !!it.value };
        if (it.kind === "select" || it.kind === "optionlist") {
          const list = [["", "— none —"]].concat(it.options.map((o) => [o, o]));
          if (it.value && !it.options.some((o) => o === it.value)) list.splice(1, 0, [it.value, it.value + " (current)"]);
          return { name: "f" + i, label: lbl, type: "select", value: it.value, options: list };
        }
        return { name: "f" + i, label: lbl, type: it.multiline ? "textarea" : "text", value: it.value, rows: 2 };
      });
      fields.push({ name: "__flatten", label: "Flatten the form after filling (cannot be edited later)", type: "checkbox", value: false });
      const vals = await W.openForm({
        title: "Fill form fields",
        intro: '<p style="margin-bottom:10px">' + items.length + (items.length === 1 ? " field" : " fields") + ' found. Change the values you need and choose Apply. Nothing leaves this device.</p>',
        fields,
        submitLabel: "Apply",
      });
      if (!vals) return;
      let changed = 0, failed = 0;
      items.forEach((it, i) => {
        const raw = vals["f" + i];
        const fld = it.field;
        try {
          if (it.kind === "text") {
            const next = String(raw == null ? "" : raw);
            if (next !== String(it.value || "")) { fld.setText(next); changed++; }
          } else if (it.kind === "check") {
            const want = !!raw;
            if (want !== !!it.value) {
              if (want) { if (typeof fld.check === "function") fld.check(); }
              else if (typeof fld.uncheck === "function") fld.uncheck();
              changed++;
            }
          } else {
            const next = String(raw == null ? "" : raw);
            if (next !== String(it.value || "")) {
              if (!next) { if (typeof fld.clear === "function") fld.clear(); }
              else fld.select(next);
              changed++;
            }
          }
        } catch (e) { failed++; console.warn("Could not set form field", it.name, e); }
      });
      if (!changed && !failed) { toast("No form fields were changed."); return; }
      if (!changed) { toast("No fields were filled. PDF forms can only store Latin text in this offline build."); return; }
      let flattenNote = "";
      if (vals.__flatten) {
        try { form.flatten(); flattenNote = " The form was flattened."; }
        catch (e) { console.warn("Flatten failed", e); flattenNote = " The form could not be flattened."; }
      }
      let bytes;
      try { bytes = await doc.save({ useObjectStreams: true }); } catch (e) { throw new Error("Could not save the filled form."); }
      const msg = changed + (changed === 1 ? " form field filled." : " form fields filled.") + (failed ? " " + failed + " field" + (failed === 1 ? "" : "s") + " could not store that text." : "") + flattenNote;
      await W.replaceActive(bytes, { page: W.getCurrentPage(), toast: msg });
    } catch (err) { handleErr(err); }
  }

  async function toolCommand(id, arg) {
    try {
      switch (id) {
        case "save": return await cmdSave(false);
        case "save-as": return await cmdSave(true);
        case "share": return await cmdShare();
        case "new-blank": return await cmdNewBlank();
        case "from-images": return await cmdFromImages();
        case "merge": return await cmdMerge();
        case "print": return await cmdPrint();
        case "properties": return await cmdProperties();
        case "rotate-left": return await cmdRotate(-90);
        case "rotate-right": return await cmdRotate(90);
        case "delete-pages": return await cmdDelete();
        case "duplicate-pages": return await cmdDuplicate();
        case "reverse-pages": return await cmdReverse();
        case "extract": return await cmdExtract();
        case "split": return await cmdSplit();
        case "insert": return await cmdInsert();
        case "insert-blank": return await cmdInsertBlank();
        case "replace-pages": return await cmdReplacePages();
        case "crop": return await cmdCrop();
        case "trim-margins": return await cmdCrop();
        case "add-margins": return await cmdAddMargins();
        case "page-size": return await cmdPageSize();
        case "arrange": return await cmdArrange();
        case "booklet": return await cmdBooklet();
        case "number-pages": return await cmdNumberPages();
        case "header-footer": return await cmdHeaderFooter();
        case "watermark": return await cmdWatermark();
        case "reduce": return await cmdReduce();
        case "size-breakdown": return await cmdSizeBreakdown();
        case "fast-web-copy": return await cmdFastWebCopy();
        case "greyscale": return await cmdGreyscale();
        case "flatten": return await cmdFlatten();
        case "remove-metadata": return await cmdRemoveMetadata();
        case "export-text": return await cmdExportText();
        case "export-markdown": return await cmdExportMarkdown();
        case "export-word": return await cmdExportWord();
        case "export-excel": return await cmdExportExcel();
        case "export-images": return await cmdExportImages();
        case "export-takeoff": return await cmdExportTakeoff();
        case "export-summary": return await cmdExportSummary();
        case "print-ready": return await cmdPrintReady();
        case "snapshot": return await cmdSnapshot();
        case "paste": return await cmdPaste();
        case "show-security": return await cmdShowSecurity();
        case "show-attachments": return await cmdShowAttachments();
        case "show-page-boxes": return await cmdShowPageBoxes();
        case "show-annotation-counts": return await cmdShowAnnotationCounts();
        case "ocr-all": if (W.runOcrAll) return await W.runOcrAll(); return;
        case "measure": if (W.activateTool) return W.activateTool("measure"); return;
        case "redact": if (W.applyRedact) return W.applyRedact(); return;
        case "markups": if (W.openNotes) return W.openNotes("markups"); return;
        case "notes-panel": if (W.openNotes) return W.openNotes("notes"); return;
        case "add-image": if (W.pickAndPlaceImage) return await W.pickAndPlaceImage(); return;
        case "copy-page-text": if (W.copyPageText) return await W.copyPageText(); return;
        case "copy-all-text": if (W.copyAllText) return await W.copyAllText(); return;
        default:
          if (INFO_ONLY[id]) return INFO_ONLY[id]();
          toast("This command is not available.");
      }
    } catch (err) { handleErr(err); }
  }

  /* ---------- Catalog used by the "All tools" dialog and command palette ---------- */

  const CATALOG = [
    {
      id: "organize", title: "Organize", items: [
        { id: "merge", label: "Merge PDFs…", icon: "merge" },
        { id: "split", label: "Split…", icon: "split" },
        { id: "insert", label: "Insert from file…", icon: "insert", key: "Ctrl+Shift+I" },
        { id: "replace-pages", label: "Replace pages…", icon: "replace" },
        { id: "extract", label: "Extract pages…", icon: "extract" },
        { id: "reverse-pages", label: "Reverse pages", icon: "reverse" },
        { id: "crop", label: "Crop…", icon: "crop" },
        { id: "trim-margins", label: "Trim margins", icon: "trim" },
        { id: "add-margins", label: "Add margins…", icon: "margins" },
        { id: "page-size", label: "Page size…", icon: "pageSize" },
        { id: "arrange", label: "Arrange on sheets…", icon: "sheets" },
        { id: "booklet", label: "Make a booklet…", icon: "booklet" },
        { id: "number-pages", label: "Number pages…", icon: "number" },
        { id: "header-footer", label: "Add header and footer…", icon: "headerFooter" },
      ],
    },
    {
      id: "forms", title: "Forms and sign", items: [
        { id: "fill-form", label: "Fill form fields…", icon: "form" },
        { id: "create-signature", label: "Create signature…", icon: "sign" },
      ],
    },
    {
      id: "protect", title: "Optimize and protect", items: [
        { id: "reduce", label: "Reduce file size…", icon: "reduce" },
        { id: "size-breakdown", label: "Show file size breakdown", icon: "breakdown" },
        { id: "fast-web-copy", label: "Save a fast web view copy…", icon: "web" },
        { id: "greyscale", label: "Convert to greyscale…", icon: "grey" },
        { id: "flatten", label: "Flatten forms and markup…", icon: "flatten" },
        { id: "encrypt", label: "Encrypt…", icon: "lock" },
        { id: "restrict", label: "Restrict permissions…", icon: "restrict" },
        { id: "redact", label: "Redact", icon: "redact", key: "Ctrl+Shift+R" },
        { id: "remove-metadata", label: "Remove all metadata…", icon: "metadata" },
        { id: "watermark", label: "Watermark…", icon: "watermark" },
        { id: "remove-watermarks", label: "Remove watermarks…", icon: "unwatermark" },
      ],
    },
    {
      id: "convert", title: "Convert and export", items: [
        { id: "from-images", label: "Create PDF from images…", icon: "images" },
        { id: "export-text", label: "Export as text", icon: "text" },
        { id: "export-markdown", label: "Export as Markdown", icon: "markdown" },
        { id: "export-word", label: "Export as Word", icon: "word" },
        { id: "export-excel", label: "Export as Excel", icon: "excel" },
        { id: "export-images", label: "Export pages as images", icon: "pageImages" },
        { id: "export-embedded-images", label: "Export embedded images", icon: "embedded" },
        { id: "export-takeoff", label: "Export takeoff CSV…", icon: "csv" },
        { id: "export-summary", label: "Export summary…", icon: "summary" },
        { id: "pdfa", label: "Save as PDF/A…", icon: "pdfa" },
        { id: "ocr-all", label: "Recognise all pages", icon: "ocr" },
        { id: "print-all", label: "Print all tabs…", icon: "print" },
      ],
    },
    {
      id: "inspect", title: "Inspect", items: [
        { id: "properties", label: "Properties…", icon: "properties", key: "Alt+Return" },
        { id: "show-security", label: "Show security", icon: "security" },
        { id: "show-fonts", label: "Show fonts", icon: "font" },
        { id: "show-attachments", label: "Show attachments", icon: "attachment" },
        { id: "show-page-boxes", label: "Show page boxes", icon: "boxes" },
        { id: "show-colour-spaces", label: "Show colour spaces", icon: "colors" },
        { id: "show-annotation-counts", label: "Show annotation counts", icon: "counts" },
        { id: "show-hidden-text", label: "Show hidden text", icon: "hidden" },
        { id: "measure", label: "Measure", icon: "ruler", key: "Alt+Shift+M" },
        { id: "markups", label: "Markups", icon: "markups", key: "Ctrl+Shift+9" },
        { id: "saved-tools", label: "Saved tools", icon: "tools", key: "Ctrl+Shift+8" },
        { id: "overlay", label: "Overlay with…", icon: "overlay" },
        { id: "check-standards", label: "Check standards and accessibility…", icon: "access" },
        { id: "repair-accessibility", label: "Repair accessibility…", icon: "repair" },
      ],
    },
  ];

  /* Exports for app.js */
  W.CATALOG = CATALOG;
  W.toolCommand = toolCommand;
  W.fillFormFields = fillFormFields;
  W.buildAnnotatedPdf = buildAnnotatedPdf;
  W.bakeIfNeeded = bakeIfNeeded;
  W.tabHasAnnotations = tabHasAnnotations;
  W.buildPdfFromImageFiles = buildPdfFromImageFiles;
  W.paperLabels = PAPER_LABELS;
  W.markPaint = MARK_PAINT;
  W.drawPaint = DRAW_PAINT;
  W.parseRanges = parseRanges;
  W.fileToImage = fileToImage;
  W.buildMarkdown = buildMarkdown;
  W.buildSummaryLines = buildSummaryLines;
  W.makeTextPdf = makeTextPdf;
  W.cleanBase = cleanBase;
  W.bytesToBase64 = bytesToBase64;
  W.base64ToBytes = base64ToBytes;
  W.dataUrlBytes = dataUrlBytes;
  W.fmtBytes = fmtBytes;
  W.PL_HELPERS = { A4, PAPERS, textPng, hexToRgb };
})();
