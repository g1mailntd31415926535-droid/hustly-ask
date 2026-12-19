// Offline evidence builder. Run by hand before a demo, never in the request path.
//
//   node build-evidence.mjs <spec.json> [--doc id=path/to/file.pdf ...] [--only item-id] [--force]
//
// For every item in the spec it produces a real image of the source region plus the
// verbatim text taken from that same source, and writes a registry JSON the backend reads:
//   - pdf items: the page is rendered with pdf.js inside headless Chrome; the quote is the
//     exact text of the matched lines of the PDF text layer (the spec's expected quote must
//     match it, otherwise the item fails); the crop is the lines plus a little context.
//   - web items: the public page is opened once in headless Chrome, the element holding the
//     quote is located in the live DOM and only that region is screenshotted.
// Highlights are stored as rectangles (fractions of the image) and drawn by the UI on top
// of the untouched image, so the source pixels are never altered.
// Items whose output exists and whose inputs did not change are skipped (no re-capture).

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const specPath = resolve(args[0] || "");
if (!args[0] || !existsSync(specPath)) {
  console.error("usage: node build-evidence.mjs <spec.json> [--doc id=file.pdf] [--only id] [--force]");
  process.exit(2);
}
const docArgs = {};
let only = null;
let force = false;
for (let i = 1; i < args.length; i++) {
  if (args[i] === "--doc") {
    const [k, ...v] = args[++i].split("=");
    docArgs[k] = resolve(v.join("="));
  } else if (args[i] === "--only") only = args[++i];
  else if (args[i] === "--force") force = true;
}

const spec = JSON.parse(readFileSync(specPath, "utf8"));
const root = resolve(dirname(specPath), spec.root || ".");
const outDir = resolve(root, spec.image_dir);
const regPath = resolve(root, spec.registry);
mkdirSync(outDir, { recursive: true });
mkdirSync(dirname(regPath), { recursive: true });
const previous = existsSync(regPath) ? JSON.parse(readFileSync(regPath, "utf8")) : { items: [] };
const prevById = Object.fromEntries(previous.items.map((x) => [x.id, x]));

const sha = (b) => createHash("sha256").update(b).digest("hex");
const ws = (s) => s.replace(/\s+/g, " ").trim();

// ---------- documents ----------
const docs = {};
for (const [id, d] of Object.entries(spec.documents || {})) {
  const path = docArgs[id];
  if (!path || !existsSync(path)) {
    docs[id] = { ...d, missing: true };
    continue;
  }
  const bytes = readFileSync(path);
  const hash = sha(bytes);
  if (d.sha256 && d.sha256 !== hash) {
    console.error(`[${id}] sha256 mismatch: the file given is not the document named in the spec.`);
    process.exit(3);
  }
  docs[id] = { ...d, path, sha256: hash };
}

// ---------- tiny static server for pdf.js + documents ----------
const pdfjs = join(HERE, "node_modules/pdfjs-dist/legacy/build");
const server = createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const send = (type, body) => {
    res.writeHead(200, { "content-type": type, "access-control-allow-origin": "*" });
    res.end(body);
  };
  if (u.pathname === "/render.html") return send("text/html", "<!doctype html><meta charset=utf-8><body></body>");
  if (u.pathname === "/pdf.mjs") return send("text/javascript", readFileSync(join(pdfjs, "pdf.mjs")));
  if (u.pathname === "/pdf.worker.mjs") return send("text/javascript", readFileSync(join(pdfjs, "pdf.worker.mjs")));
  const m = u.pathname.match(/^\/doc\/([\w-]+)\.pdf$/);
  if (m && docs[m[1]] && !docs[m[1]].missing) return send("application/pdf", readFileSync(docs[m[1]].path));
  res.writeHead(404);
  res.end();
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

// ---------- headless Chrome over the DevTools protocol ----------
const chromePath =
  process.env.CHROME_PATH ||
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find(existsSync);
const profile = mkdtempSync(join(tmpdir(), "hx-evidence-"));
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--hide-scrollbars",
    "--disable-extensions",
    "--lang=vi-VN",
    "about:blank",
  ],
  { stdio: "ignore" },
);
let port = null;
for (let i = 0; i < 100 && !port; i++) {
  await new Promise((r) => setTimeout(r, 150));
  const f = join(profile, "DevToolsActivePort");
  if (existsSync(f)) port = readFileSync(f, "utf8").split("\n")[0].trim();
}
if (!port) throw new Error("Chrome did not start");

async function openPage() {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  const sock = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => {
    sock.onopen = r;
    sock.onerror = j;
  });
  let n = 0;
  const waiting = new Map();
  const listeners = [];
  sock.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) {
      const { res, rej } = waiting.get(m.id);
      waiting.delete(m.id);
      m.error ? rej(new Error(m.error.message)) : res(m.result);
    } else if (m.method) listeners.forEach((l) => l(m));
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const id = ++n;
      waiting.set(id, { res, rej });
      sock.send(JSON.stringify({ id, method, params }));
    });
  const once = (method) => new Promise((r) => listeners.push((m) => m.method === method && r(m.params)));
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  await send("Page.enable");
  await send("Runtime.enable");
  return { send, once, evaluate, close: () => sock.close(), id: t.id };
}

// ---------- PDF capture (pdf.js in the page) ----------
const PDF_FN = String(async function capture(docUrl, item) {
  const pdfjsLib = await import("/pdf.mjs");
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
  const doc = await pdfjsLib.getDocument({ url: docUrl, verbosity: 0 }).promise;
  const page = await doc.getPage(item.page);
  const scale = item.scale || 3;
  const vp = page.getViewport({ scale });
  const tc = await page.getTextContent();
  // Group text items into visual lines (same baseline).
  const lines = [];
  for (const it of tc.items) {
    if (!it.str) continue;
    const [x, y] = [it.transform[4], it.transform[5]];
    const h = Math.hypot(it.transform[2], it.transform[3]) || it.height;
    let line = lines.find((l) => Math.abs(l.y - y) < 1.5);
    if (!line) lines.push((line = { y, parts: [] }));
    line.parts.push({ x, w: it.width, h, s: it.str });
  }
  for (const l of lines) {
    l.parts.sort((a, b) => a.x - b.x);
    l.text = l.parts.map((p) => p.s).join("");
    const x0 = Math.min(...l.parts.map((p) => p.x));
    const x1 = Math.max(...l.parts.map((p) => p.x + p.w));
    const h = Math.max(...l.parts.map((p) => p.h));
    const [ax, ay] = vp.convertToViewportPoint(x0, l.y + h * 0.85);
    const [bx, by] = vp.convertToViewportPoint(x1, l.y - h * 0.25);
    l.box = [Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay)];
  }
  lines.sort((a, b) => a.box[1] - b.box[1]);
  const norm = (s) => s.replace(/\s+/g, " ").trim();
  const find = (anchor, from = 0) => {
    for (let i = from; i < lines.length; i++) if (norm(lines[i].text) === norm(anchor)) return i;
    for (let i = from; i < lines.length; i++) if (norm(lines[i].text).includes(norm(anchor))) return i;
    return -1;
  };
  const union = (bs) => {
    const x0 = Math.min(...bs.map((b) => b[0]));
    const y0 = Math.min(...bs.map((b) => b[1]));
    const x1 = Math.max(...bs.map((b) => b[0] + b[2]));
    const y1 = Math.max(...bs.map((b) => b[1] + b[3]));
    return [x0, y0, x1 - x0, y1 - y0];
  };
  const quoteLines = [];
  let cursor = 0;
  for (const a of item.quote_lines) {
    let i = find(a, cursor);
    if (i < 0) i = find(a);
    if (i < 0 || quoteLines.includes(lines[i])) return { error: "quote line not found on page " + item.page + ": " + a };
    quoteLines.push(lines[i]);
    cursor = i + 1;
  }
  const ctx = [];
  for (const a of item.context_lines || []) {
    const i = find(a);
    if (i < 0) return { error: "context line not found: " + a };
    ctx.push(lines[i]);
  }
  const hl = union(quoteLines.map((l) => l.box));
  const pad = (item.pad || 22) * scale;
  let crop = union([hl, ...ctx.map((l) => l.box)]);
  crop = [crop[0] - pad, crop[1] - pad, crop[2] + 2 * pad, crop[3] + 2 * pad];
  if (item.full_width) crop = [pad / 2, crop[1], vp.width - pad, crop[3]];
  crop = [
    Math.max(0, Math.floor(crop[0])),
    Math.max(0, Math.floor(crop[1])),
    0,
    0,
    Math.min(vp.width, Math.ceil(crop[0] + crop[2])),
    Math.min(vp.height, Math.ceil(crop[1] + crop[3])),
  ];
  crop = [crop[0], crop[1], crop[4] - crop[0], crop[5] - crop[1]];
  const full = document.createElement("canvas");
  full.width = Math.ceil(vp.width);
  full.height = Math.ceil(vp.height);
  await page.render({ canvasContext: full.getContext("2d"), viewport: vp }).promise;
  const out = document.createElement("canvas");
  out.width = crop[2];
  out.height = crop[3];
  out.getContext("2d").drawImage(full, crop[0], crop[1], crop[2], crop[3], 0, 0, crop[2], crop[3]);
  const rel = (b) => [
    +((b[0] - crop[0]) / crop[2]).toFixed(4),
    +((b[1] - crop[1]) / crop[3]).toFixed(4),
    +(b[2] / crop[2]).toFixed(4),
    +(b[3] / crop[3]).toFixed(4),
  ];
  return {
    png: out.toDataURL("image/png").split(",")[1],
    width: crop[2],
    height: crop[3],
    quote: quoteLines.map((l) => norm(l.text)).join("\n"),
    highlights: [rel(hl)],
    page_size: [vp.width / scale, vp.height / scale],
    bbox_pt: crop.map((v) => +(v / scale).toFixed(1)),
  };
});

// ---------- Web capture (live public DOM) ----------
const WEB_FN = String(async function locate(item) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 40 && !document.body.innerText.includes(item.quote.slice(0, 30)); i++) await sleep(250);
  // Dismiss an announcement modal if one covers the page (UI dismissal only).
  for (const b of document.querySelectorAll('[role="dialog"] button')) {
    if (/close|đóng/i.test(b.getAttribute("aria-label") || b.textContent || "")) b.click();
  }
  await sleep(600);
  const norm = (s) => s.replace(/\s+/g, " ");
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node = null;
  for (let n; (n = walker.nextNode()); ) {
    if (n.parentElement.closest("script,style,noscript")) continue;
    if (norm(n.textContent).includes(norm(item.quote))) {
      node = n;
      break;
    }
  }
  if (!node) return { error: "quote not found in the live page" };
  const el = node.parentElement;
  let box = el;
  for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
    const r = a.getBoundingClientRect();
    if (r.height > (item.max_height || 520)) break;
    box = a;
    if (item.container_text && a.innerText.includes(item.container_text)) break;
  }
  box.scrollIntoView({ block: "center" });
  await sleep(500);
  const text = node.textContent;
  const at = norm(text).indexOf(norm(item.quote));
  const range = document.createRange();
  range.setStart(node, at);
  range.setEnd(node, Math.min(text.length, at + item.quote.length));
  const rs = [...range.getClientRects()];
  const b = box.getBoundingClientRect();
  const pad = item.pad || 14;
  const clip = {
    x: Math.max(0, b.left + scrollX - pad),
    y: Math.max(0, b.top + scrollY - pad),
    width: b.width + 2 * pad,
    height: b.height + 2 * pad,
  };
  const highlights = rs.map((r) => [
    +((r.left + scrollX - clip.x) / clip.width).toFixed(4),
    +((r.top + scrollY - clip.y) / clip.height).toFixed(4),
    +(r.width / clip.width).toFixed(4),
    +(r.height / clip.height).toFixed(4),
  ]);
  return { clip, highlights, element_text: norm(el.textContent).trim(), container_text: norm(box.innerText).trim().slice(0, 600) };
});

// ---------- run ----------
const results = [];
const now = new Date().toISOString();
try {
  for (const item of spec.items) {
    if (only && item.id !== only) {
      if (prevById[item.id]) results.push(prevById[item.id]);
      continue;
    }
    const inputKey = sha(JSON.stringify([item, item.kind === "pdf" ? docs[item.document]?.sha256 : null]));
    const file = join(outDir, item.id + ".png");
    const prev = prevById[item.id];
    if (!force && prev && prev.input_key === inputKey && existsSync(file)) {
      console.log(`[skip] ${item.id}: unchanged`);
      results.push(prev);
      continue;
    }
    const entry = {
      id: item.id,
      locator: item.locator,
      kind: item.kind,
      label: item.label,
      primary: item.primary !== false,
      input_key: inputKey,
    };
    if (item.kind === "pdf") {
      const d = docs[item.document];
      if (!d || d.missing) {
        console.log(`[missing] ${item.id}: document ${item.document} not provided`);
        results.push({ ...entry, status: "missing_document", document: item.document });
        continue;
      }
      const p = await openPage();
      await p.send("Page.navigate", { url: base + "/render.html" });
      await p.once("Page.loadEventFired");
      const r = await p.evaluate(`(${PDF_FN})(${JSON.stringify(`/doc/${item.document}.pdf`)}, ${JSON.stringify(item)})`);
      p.close();
      if (r.error) throw new Error(`[${item.id}] ${r.error}`);
      if (item.expected_quote && ws(item.expected_quote) !== ws(r.quote)) {
        throw new Error(`[${item.id}] text layer differs from the expected quote:\n  got: ${r.quote}\n  expected: ${item.expected_quote}`);
      }
      writeFileSync(file, Buffer.from(r.png, "base64"));
      Object.assign(entry, {
        status: "ok",
        document: item.document,
        document_title: d.title,
        document_version: d.version,
        document_sha256: d.sha256,
        page: item.page,
        quote: r.quote,
        quote_origin: "pdf_text_layer",
        image: spec.image_url_prefix + item.id + ".png",
        width: r.width,
        height: r.height,
        highlights: r.highlights,
        bbox_pt: r.bbox_pt,
        captured_at: now,
        content_hash: sha(r.quote),
      });
    } else if (item.kind === "web") {
      const p = await openPage();
      await p.send("Emulation.setDeviceMetricsOverride", {
        width: item.viewport?.[0] || 1280,
        height: item.viewport?.[1] || 900,
        deviceScaleFactor: 2,
        mobile: false,
      });
      const loaded = p.once("Page.loadEventFired");
      await p.send("Page.navigate", { url: item.url });
      await loaded;
      const r = await p.evaluate(`(${WEB_FN})(${JSON.stringify(item)})`);
      if (r.error) {
        p.close();
        throw new Error(`[${item.id}] ${r.error}`);
      }
      const shot = await p.send("Page.captureScreenshot", {
        format: "png",
        clip: { ...r.clip, scale: 1 },
        captureBeyondViewport: true,
      });
      p.close();
      writeFileSync(file, Buffer.from(shot.data, "base64"));
      Object.assign(entry, {
        status: "ok",
        source_url: item.url,
        quote: item.quote,
        quote_origin: "live_dom_text",
        image: spec.image_url_prefix + item.id + ".png",
        width: Math.round(r.clip.width * 2),
        height: Math.round(r.clip.height * 2),
        highlights: r.highlights,
        captured_at: now,
        content_hash: sha(item.quote),
      });
    }
    console.log(`[ok] ${item.id} → ${file}`);
    results.push(entry);
  }
} finally {
  chrome.kill();
  server.close();
  setTimeout(() => rmSync(profile, { recursive: true, force: true }), 500);
}

const registry = {
  competition_id: spec.competition_id,
  note: "Generated by tools/evidence/build-evidence.mjs. Images are real renders of the named source; quotes come from that source's own text.",
  documents: Object.fromEntries(
    Object.entries(docs).map(([k, d]) => [
      k,
      {
        title: d.title,
        version: d.version,
        url: d.url,
        sha256: d.sha256 || null,
        captured: results.some((x) => x.document === k && x.status === "ok"),
      },
    ]),
  ),
  items: results,
};
writeFileSync(regPath, JSON.stringify(registry, null, 2) + "\n");
console.log("registry →", regPath);
