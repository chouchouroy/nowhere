// One-image official-path smoke. Not a product run and not a phone.
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const which = process.argv[2] ?? "florence";
const index = Number(process.argv[3] ?? 8);
const sources = JSON.parse(readFileSync(join(root, "poc/phase1b/010c/sources.json"), "utf8"));
const source = sources[index];
const bytes = [...readFileSync(join(root, "web/.cache/010c/images", source.file))];
const type = source.file.endsWith(".png") ? "image/png" : "image/jpeg";
const edge = process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const origin = "http://127.0.0.1:5173/";

const context = await chromium.launchPersistentContext(join(tmpdir(), `nowhere-010ca-${which}-` + process.pid), {
  executablePath: edge,
  headless: true,
  viewport: { width: 1280, height: 900 },
});
const page = await context.newPage();
page.setDefaultTimeout(600000);
await page.goto(origin);
const device = await page.evaluate(async () => {
  const { deviceInfo } = await import("/src/dev-caption.ts");
  return deviceInfo();
});
console.log("device", JSON.stringify(device), "image", source.id, source.title);
const started = Date.now();
const result = await page.evaluate(async ({ bytes, type, which, preferGpu }) => {
  const mod = await import("/src/dev-caption.ts");
  const device = preferGpu ? "webgpu" : "wasm";
  try {
    if (which === "florence") {
      const loaded = await mod.loadFlorence(device);
      const blob = new Blob([new Uint8Array(bytes)], { type });
      const outputs = await loaded.tasks(blob, ["<CAPTION>", "<DETAILED_CAPTION>", "<OD>"]);
      return { ok: true, device, bytes: loaded.bytes, files: loaded.files, outputs };
    }
    const loaded = await mod.loadSmol(device);
    const blob = new Blob([new Uint8Array(bytes)], { type });
    const describe = await loaded.describe(blob);
    const structured = await loaded.structured(blob);
    return { ok: true, device, bytes: loaded.bytes, files: loaded.files, describe, structured };
  } catch (error) {
    return { ok: false, device, error: error instanceof Error ? error.stack ?? error.message : String(error) };
  }
}, { bytes, type, which, preferGpu: device.webgpu });
console.log("ms", Date.now() - started);
console.log(JSON.stringify(result, null, 2).slice(0, 6000));
await context.close();
