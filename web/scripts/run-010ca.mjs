// Caption the fixed 010-C renditions. The product loader is not involved.
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const which = process.argv[2];
if (which !== "florence" && which !== "smol") throw new Error("usage: florence|smol [--new]");
const useNew = process.argv.includes("--new");
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const sources = JSON.parse(readFileSync(join(root, useNew ? "poc/phase1b/010ca/sources.json" : "poc/phase1b/010c/sources.json"), "utf8"));
const imageDir = join(root, useNew ? "web/.cache/010ca/images" : "web/.cache/010c/images");
const outPath = join(root, "poc/phase1b/010ca", `raw-${which}${useNew ? "-new" : ""}.json`);
const edge = process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const origin = "http://127.0.0.1:5173/";
const limit = Number(process.argv.find(arg => /^\d+$/.test(arg)) ?? sources.length);

const context = await chromium.launchPersistentContext(join(tmpdir(), `nowhere-010ca-run-${which}`), {
  executablePath: edge,
  headless: true,
  viewport: { width: 1280, height: 900 },
});
const page = await context.newPage();
page.setDefaultTimeout(600000);
await page.goto(origin);
const deviceInfo = await page.evaluate(async () => {
  const { deviceInfo } = await import("/src/dev-caption.ts");
  return deviceInfo();
});
const preferGpu = deviceInfo.webgpu;
const opened = await page.evaluate(async ({ which, preferGpu }) => {
  const mod = await import("/src/dev-caption.ts");
  const device = preferGpu ? "webgpu" : "wasm";
  try {
    const loaded = which === "florence" ? await mod.loadFlorence(device) : await mod.loadSmol(device);
    globalThis.__nowhereCaption = loaded;
    return { ok: true, device, bytes: loaded.bytes, files: loaded.files };
  } catch (error) {
    return { ok: false, device, error: error instanceof Error ? error.stack ?? error.message : String(error) };
  }
}, { which, preferGpu });
if (!opened.ok) {
  writeFileSync(outPath, JSON.stringify({ which, deviceInfo, opened, rows: [] }, null, 2));
  console.log(opened.error);
  await context.close();
  process.exit(1);
}
const rows = [];
const started = Date.now();
for (const source of sources.slice(0, limit)) {
  const bytes = [...readFileSync(join(imageDir, source.file))];
  const type = source.file.endsWith(".png") ? "image/png" : "image/jpeg";
  const t0 = Date.now();
  const row = await page.evaluate(async ({ bytes, type, which, id }) => {
    const blob = new Blob([new Uint8Array(bytes)], { type });
    const loaded = globalThis.__nowhereCaption;
    try {
      if (which === "florence") {
        const outputs = await loaded.tasks(blob, ["<CAPTION>", "<DETAILED_CAPTION>", "<OD>"]);
        const od = outputs["<OD>"]?.["<OD>"];
        return {
          id,
          caption: outputs["<CAPTION>"]?.["<CAPTION>"] ?? "",
          detailed: outputs["<DETAILED_CAPTION>"]?.["<DETAILED_CAPTION>"] ?? "",
          objects: Array.isArray(od?.labels) ? [...new Set(od.labels)] : [],
        };
      }
      return {
        id,
        describe: await loaded.describe(blob),
        structured: await loaded.structured(blob),
      };
    } catch (error) {
      return { id, error: error instanceof Error ? error.message : String(error) };
    }
  }, { bytes, type, which, id: source.id });
  row.ms = Date.now() - t0;
  row.split = source.split;
  rows.push(row);
  writeFileSync(outPath, JSON.stringify({
    which,
    measured: new Date().toISOString(),
    deviceInfo,
    opened,
    input: "commons thumburl width 1280",
    rows,
  }, null, 2));
  console.log(rows.length, source.split, row.ms, row.error ?? "ok");
}
console.log("done", which, rows.length, "elapsed", Date.now() - started);
await context.close();
