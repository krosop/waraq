#!/usr/bin/env node
/* Copies the shared Waraq web app into desktop/dist for the Tauri desktop shell. */
import { copyFileSync, cpSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "desktop", "dist");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

for (const file of ["app.css", "app.js", "app-tools.js", "manifest.webmanifest", "pdf-reader.html"]) {
  copyFileSync(join(root, file), join(dist, file));
}
/* Tauri loads index.html as the entry page. */
copyFileSync(join(root, "pdf-reader.html"), join(dist, "index.html"));

for (const dir of ["icons", "vendor"]) {
  cpSync(join(root, dir), join(dist, dir), { recursive: true });
}

function count(dir) {
  let n = 0;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) n += count(p);
    else n++;
  }
  return n;
}
console.log(`Synced desktop/dist: ${count(dist)} files`);
