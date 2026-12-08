import { mkdirSync, writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import sharp from "sharp";
import { analysisBudget, chooseRepresentatives } from "../../poc/phase1b/005/engine/select.mjs";
import { MODEL_DTYPE, MODEL_ID, PLACES, readObservation } from "../../poc/phase1b/005/engine/labels.mjs";

const out = fileURLToPath(new URL("../evidence/008/", import.meta.url));
mkdirSync(out, { recursive: true });
const cache = fileURLToPath(new URL("../.cache/models/", import.meta.url));
mkdirSync(cache, { recursive: true });

function cohort(count) {
  const items = [];
  for (let index = 0; index < count; index++) {
    const stage = ["childhood", "teens", "twenties", "thirties"][index % 4];
    items.push({
      id: "p" + index, hash: "h" + index, phash: (index % 17).toString(16).padStart(16, "0"),
      stage, capturedAt: `${1990 + (index % 30)}-06-${String((index % 27) + 1).padStart(2, "0")}`, sharpness: index % 50,
    });
  }
  return items;
}

const selection = {};
for (const count of [10, 100, 500, 1000]) {
  const started = performance.now();
  const picked = chooseRepresentatives(cohort(count));
  selection[count] = { budget: analysisBudget(count), analyzed: picked.analyzed.length, held: picked.held.length, ms: Math.round(performance.now() - started) };
}

const image = join(out, "eval-solid.jpg");
await sharp({ create: { width: 224, height: 224, channels: 3, background: { r: 30, g: 70, b: 120 } } }).jpeg().toFile(image);
const report = { model: MODEL_ID, dtype: MODEL_DTYPE, selection, vision: null };
try {
  const started = performance.now();
  const { pipeline, env } = await import("@huggingface/transformers");
  env.allowLocalModels = false;
  env.cacheDir = cache;
  const bytes = { loaded: 0 };
  const classifier = await pipeline("zero-shot-image-classification", MODEL_ID, {
    dtype: MODEL_DTYPE, device: "cpu", cache_dir: cache,
    progress_callback: info => { if (info.total) bytes.loaded = Math.max(bytes.loaded, info.loaded ?? 0); },
  });
  const loadMs = Math.round(performance.now() - started);
  const rows = await classifier(image, PLACES.map(item => item.prompt), { hypothesis_template: "{}" });
  const observation = readObservation(PLACES.map(item => ({ id: item.id, score: rows.find(row => row.label === item.prompt)?.score ?? 0 })), [{ id: "none", score: 1 }], [{ id: "ordinary", score: 1 }], { alreadyShare: true });
  report.vision = { ok: true, loadMs, inferMs: Math.round(performance.now() - started - loadMs), progressLoaded: bytes.loaded, placeType: observation.placeType, decided: observation.decided, scoreKind: observation.scoreKind };
} catch (error) {
  report.vision = { ok: false, error: String(error?.message ?? error) };
}
writeFileSync(join(out, "eval.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
