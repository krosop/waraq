#!/usr/bin/env node
/*
 * Rasterize Waraq SVG logos into web PWA icons and Android launcher mipmaps.
 * Uses headless Chrome via DevTools Protocol (no external npm packages required).
 *
 * Usage:
 *   node tools/generate-icons.mjs
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ICONS_DIR = join(ROOT, "icons");
const ANDROID_RES = join(ROOT, "android", "app", "src", "main", "res");

const CHROME_CANDIDATES = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
];

import { existsSync } from "node:fs";
const CHROME = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!CHROME) {
  console.error("Could not find Chrome or Edge binary for SVG rasterization.");
  process.exit(1);
}

const logoSvg = readFileSync(join(ICONS_DIR, "logo.svg"), "utf8");
const maskableSvg = readFileSync(join(ICONS_DIR, "logo-maskable.svg"), "utf8");

const OUTPUTS = [
  { svg: logoSvg, size: 512, out: join(ICONS_DIR, "icon-512.png"), bg: "transparent" },
  { svg: logoSvg, size: 192, out: join(ICONS_DIR, "icon-192.png"), bg: "transparent" },
  { svg: logoSvg, size: 180, out: join(ICONS_DIR, "apple-touch-icon.png"), bg: "#0F4C5C" },
  { svg: logoSvg, size: 32, out: join(ICONS_DIR, "favicon-32.png"), bg: "transparent" },
  { svg: maskableSvg, size: 512, out: join(ICONS_DIR, "icon-maskable-512.png"), bg: "#0F4C5C" },
  // Android legacy mipmap PNGs
  { svg: logoSvg, size: 48, out: join(ANDROID_RES, "mipmap-mdpi", "ic_launcher.png"), bg: "transparent" },
  { svg: logoSvg, size: 72, out: join(ANDROID_RES, "mipmap-hdpi", "ic_launcher.png"), bg: "transparent" },
  { svg: logoSvg, size: 96, out: join(ANDROID_RES, "mipmap-xhdpi", "ic_launcher.png"), bg: "transparent" },
  { svg: logoSvg, size: 144, out: join(ANDROID_RES, "mipmap-xxhdpi", "ic_launcher.png"), bg: "transparent" },
  { svg: logoSvg, size: 192, out: join(ANDROID_RES, "mipmap-xxxhdpi", "ic_launcher.png"), bg: "transparent" },
  { svg: logoSvg, size: 48, out: join(ANDROID_RES, "mipmap-mdpi", "ic_launcher_round.png"), bg: "transparent" },
  { svg: logoSvg, size: 72, out: join(ANDROID_RES, "mipmap-hdpi", "ic_launcher_round.png"), bg: "transparent" },
  { svg: logoSvg, size: 96, out: join(ANDROID_RES, "mipmap-xhdpi", "ic_launcher_round.png"), bg: "transparent" },
  { svg: logoSvg, size: 144, out: join(ANDROID_RES, "mipmap-xxhdpi", "ic_launcher_round.png"), bg: "transparent" },
  { svg: logoSvg, size: 192, out: join(ANDROID_RES, "mipmap-xxxhdpi", "ic_launcher_round.png"), bg: "transparent" },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 9244;
const profileDir = mkdtempSync(join(tmpdir(), "waraq-icon-gen-"));

const proc = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profileDir}`,
    "--window-size=600,600",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    "--disable-extensions",
    "about:blank",
  ],
  { stdio: "ignore" }
);

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const target = list.find((t) => t.type === "page");
      if (target) return target.webSocketDebuggerUrl;
    } catch {
      // wait for chrome
    }
    await sleep(150);
  }
  throw new Error("Timed out waiting for headless Chrome DevTools port");
}

try {
  const wsUrl = await connectCdp();
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });

  let seq = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const id = ++seq;
      pending.set(id, (msg) => {
        if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
        else res(msg.result);
      });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send("Runtime.enable");
  await send("Page.enable");

  for (const item of OUTPUTS) {
    mkdirSync(dirname(item.out), { recursive: true });
    const dataUrl = "data:image/svg+xml;base64," + Buffer.from(item.svg, "utf8").toString("base64");
    const expr = `(async () => {
      const img = new Image();
      img.width = ${item.size};
      img.height = ${item.size};
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = ${JSON.stringify(dataUrl)}; });
      const c = document.createElement('canvas');
      c.width = ${item.size};
      c.height = ${item.size};
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, ${item.size}, ${item.size});
      ${item.bg !== "transparent" ? `ctx.fillStyle = ${JSON.stringify(item.bg)}; ctx.fillRect(0, 0, ${item.size}, ${item.size});` : ""}
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, ${item.size}, ${item.size});
      return c.toDataURL('image/png').split(',')[1];
    })()`;
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) {
      throw new Error("Render failed for " + item.out + ": " + JSON.stringify(r.exceptionDetails));
    }
    const b64 = r.result.value;
    writeFileSync(item.out, Buffer.from(b64, "base64"));
    console.log("wrote", item.out.replace(ROOT + "\\", ""), `(${item.size}x${item.size})`);
  }

  ws.close();
} finally {
  try { proc.kill(); } catch { /* ignore */ }
  await sleep(300);
  try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
}
