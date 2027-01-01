#!/usr/bin/env node
/*
 * Rebuild sw.js for Waraq.
 *
 * Run this after any app file changes:
 *     node tools/build-sw.mjs
 *
 * It scans the app files (root pages, icons/ and vendor/), writes the full
 * precache list into sw.js, and sets a new cache version from a hash of every
 * file's path, size and modified time. When the version changes, the browser
 * installs the new service worker, caches the new files, and deletes the old
 * cache.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT_FILES = ["index.html", "pdf-reader.html", "app.css", "app-tools.js", "app.js", "manifest.webmanifest"];
const WALK_DIRS = ["icons", "vendor"];
const SKIP_NAMES = new Set(["LICENSE", "LICENSE.md"]);
const SKIP_EXT = new Set([".map", ".md", ".txt"]);

function byName(a, b) {
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort(byName)) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function skip(name) {
  if (SKIP_NAMES.has(name)) return true;
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot).toLowerCase() : "";
  return SKIP_EXT.has(ext);
}

const rels = [];
for (const file of ROOT_FILES) {
  if (!existsSync(join(ROOT, file))) {
    console.error("Missing required file: " + file);
    process.exit(1);
  }
  rels.push(file);
}
for (const dir of WALK_DIRS) {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) {
    console.error("Missing required folder: " + dir);
    process.exit(1);
  }
  for (const full of walk(abs)) {
    const name = full.slice(full.lastIndexOf(sep) + 1);
    if (skip(name)) continue;
    rels.push(relative(ROOT, full).split(sep).join("/"));
  }
}

const files = [...new Set(rels)].sort();

// Cache version: changes when any precached file changes.
const hash = createHash("sha1");
for (const rel of files) {
  const st = statSync(join(ROOT, rel), { bigint: true });
  hash.update(rel);
  hash.update(":" + st.size + ":" + st.mtimeNs + ";");
}
const version = "waraq-" + hash.digest("hex").slice(0, 10);

const precache = files.map((f) => '  "./' + f + '"').join(",\n");

const sw = `/*
 * Waraq service worker. GENERATED FILE - do not edit by hand.
 * Rebuild after changing app files:  node tools/build-sw.mjs
 * Cache version: ${version}
 */
const VERSION = "${version}";
const PRECACHE = [
${precache}
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.indexOf("waraq-") === 0 && k !== VERSION)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(VERSION).then((cache) =>
      cache.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;

        // The base address of the site (and index.html) uses the starter page.
        if (req.mode === "navigate") {
          const scopePath = new URL(self.registration.scope).pathname;
          if (url.pathname === scopePath || url.pathname === scopePath + "index.html") {
            return cache.match("./index.html").then((starter) => starter || fromNetwork(req, cache));
          }
        }
        return fromNetwork(req, cache);
      })
    )
  );
});

function fromNetwork(req, cache) {
  return fetch(req)
    .then((res) => {
      if (res && res.ok && res.type === "basic") cache.put(req, res.clone());
      return res;
    })
    .catch(() => {
      if (req.mode === "navigate") {
        return cache
          .match("./pdf-reader.html")
          .then((page) => page || new Response("Offline", { status: 503 }));
      }
      return new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });
    });
}
`;

writeFileSync(join(ROOT, "sw.js"), sw, "utf8");
console.log("sw.js rebuilt: " + version + " (" + files.length + " files pre-cached)");
