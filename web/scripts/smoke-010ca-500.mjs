// One larger SmolVLM, official benchmark revision, three already labeled photos.
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const sources = JSON.parse(readFileSync(join(root, "poc/phase1b/010c/sources.json"), "utf8"));
const indexes = [9, 40, 36];
const edge = process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const context = await chromium.launchPersistentContext(join(tmpdir(), "nowhere-010ca-500"), {
  executablePath: edge, headless: true, viewport: { width: 1280, height: 900 },
});
const page = await context.newPage();
page.setDefaultTimeout(600000);
await page.goto("http://127.0.0.1:5173/");
const rows = [];
for (const index of indexes) {
  const source = sources[index];
  const bytes = [...readFileSync(join(root, "web/.cache/010c/images", source.file))];
  const type = source.file.endsWith(".png") ? "image/png" : "image/jpeg";
  const started = Date.now();
  const row = await page.evaluate(async ({ bytes, type, first }) => {
    const { loadSmol, deviceInfo } = await import("/src/dev-caption.ts");
    if (!globalThis.__nowhere500) {
      const device = (await deviceInfo()).webgpu ? "webgpu" : "wasm";
      globalThis.__nowhere500 = await loadSmol(device, "HuggingFaceTB/SmolVLM-500M-Instruct", "refs/pr/9");
    }
    const loaded = globalThis.__nowhere500;
    const blob = new Blob([new Uint8Array(bytes)], { type });
    try {
      const describe = await loaded.describe(blob);
      return { ok: true, device: loaded.device, bytes: first ? loaded.bytes : undefined, describe };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }, { bytes, type, first: rows.length === 0 });
  row.id = source.id;
  row.ms = Date.now() - started;
  rows.push(row);
  console.log(index, row.ms, row.ok ? String(row.describe).slice(0, 240) : row.error);
}
writeFileSync(join(root, "poc/phase1b/010ca/smoke-500.json"), JSON.stringify(rows, null, 2));
await context.close();
