// Extra checks that are not the product path: SigLIP length, Florence WASM, 1600 JPEG.
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const sources = JSON.parse(readFileSync(join(root, "poc/phase1b/010c/sources.json"), "utf8"));
const edge = process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const origin = "http://127.0.0.1:5173/";

async function session(name, run) {
  const context = await chromium.launchPersistentContext(join(tmpdir(), name), {
    executablePath: edge, headless: true, viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(600000);
  await page.goto(origin);
  try {
    return await run(page);
  } finally {
    await context.close();
  }
}

function imageOf(index) {
  const source = sources[index];
  return {
    id: source.id,
    bytes: [...readFileSync(join(root, "web/.cache/010c/images", source.file))],
    type: source.file.endsWith(".png") ? "image/png" : "image/jpeg",
  };
}

const cafe = imageOf(9);
const siglip = await session("nowhere-010ca-siglip64", async page => page.evaluate(async ({ bytes }) => {
  const { probeSiglipLength } = await import("/src/dev-eval.ts");
  return probeSiglipLength(bytes);
}, { bytes: cafe.bytes }));
console.log("siglip", JSON.stringify(siglip).slice(0, 500));

const wasm = await session("nowhere-010ca-wasm", async page => page.evaluate(async ({ bytes, type }) => {
  const { loadFlorence } = await import("/src/dev-caption.ts");
  const started = performance.now();
  try {
    const loaded = await loadFlorence("wasm");
    const blob = new Blob([new Uint8Array(bytes)], { type });
    const outputs = await loaded.tasks(blob, ["<CAPTION>"]);
    return { ok: true, bytes: loaded.bytes, ms: Math.round(performance.now() - started), caption: outputs["<CAPTION>"] };
  } catch (error) {
    return { ok: false, ms: Math.round(performance.now() - started), error: error instanceof Error ? error.message : String(error) };
  }
}, cafe));
console.log("wasm", JSON.stringify(wasm).slice(0, 500));

const display = await session("nowhere-010ca-run-florence", async page => page.evaluate(async ({ items }) => {
  const { loadFlorence } = await import("/src/dev-caption.ts");
  const loaded = await loadFlorence("webgpu");
  const rows = [];
  for (const item of items) {
    const original = new Blob([new Uint8Array(item.bytes)], { type: item.type });
    const bitmap = await createImageBitmap(original);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
    const before = await loaded.tasks(original, ["<CAPTION>"]);
    const after = await loaded.tasks(jpeg, ["<CAPTION>"]);
    rows.push({
      id: item.id,
      width: bitmap.width,
      height: bitmap.height,
      jpegWidth: canvas.width,
      jpegBytes: jpeg.size,
      before: before["<CAPTION>"]?.["<CAPTION>"] ?? "",
      after: after["<CAPTION>"]?.["<CAPTION>"] ?? "",
    });
  }
  return rows;
}, { items: [9, 40, 36].map(imageOf) }));
console.log("display", JSON.stringify(display, null, 2).slice(0, 2000));

writeFileSync(join(root, "poc/phase1b/010ca/extra.json"), JSON.stringify({ siglip, wasm, display }, null, 2));
console.log("wrote extra");
