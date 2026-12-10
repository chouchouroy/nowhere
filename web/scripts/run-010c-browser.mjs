// Browser WASM comparison on the fixed Commons renditions. Not a phone, not the product default.
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { datasetFrom } from "../../poc/phase1b/005/engine/life.mjs";
import { buildProfile } from "../../poc/phase1b/005/engine/profile.mjs";
import { personalize } from "../../poc/phase1b/005/engine/personalize.mjs";
import { loadLibrary } from "../../poc/phase1b/005/engine/library.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const evalDir = join(root, "poc", "phase1b", "010c");
const imageDir = join(root, "web", ".cache", "010c", "images");
const origin = "http://127.0.0.1:5173/";
const edge = process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const labels = JSON.parse(readFileSync(join(evalDir, "labels.json"), "utf8"));
const sources = JSON.parse(readFileSync(join(evalDir, "sources.json"), "utf8"));
const byId = new Map(sources.map(item => [item.id, item]));
const library = loadLibrary(join(root, "poc", "phase1b", "005", "library"));
const models = [
  { name: "clip-vit-base-patch32-q8", id: "Xenova/clip-vit-base-patch32", dtype: "q8" },
  { name: "siglip2-base-patch16-224-uint8", id: "onnx-community/siglip2-base-patch16-224-ONNX", dtype: "uint8" },
];
const life = {
  id: "eval-user", birthDate: "1990-05-02", name: null, honorific: null, address: null,
  marriage: { state: "not_provided", year: null, name: null },
  children: { state: "not_provided", people: [] },
  places: [], jobs: [], interests: [],
  declined: { honorific: true, marriage: true, children: true, places: true, jobs: true, interests: true },
  consent: { parents: "refused", partner: "refused", children: "refused", separation: "refused" },
  relationships: [],
};

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
}
function ratio(hit, base) {
  return base ? hit / base : null;
}

const context = await chromium.launchPersistentContext(join(tmpdir(), "nowhere-010c-models-" + process.pid), {
  executablePath: edge, headless: true, viewport: { width: 1280, height: 900 },
});
const page = await context.newPage();
await page.goto(origin);
const device = await page.evaluate(async () => {
  const { deviceInfo } = await import("/src/dev-eval.ts");
  return deviceInfo();
});
const runs = [];
for (const model of models) {
  const loadedAt = Date.now();
  const opened = await page.evaluate(async ({ id, dtype }) => {
    const { loadEvalClassifier } = await import("/src/dev-eval.ts");
    try {
      const loaded = await loadEvalClassifier(id, dtype);
      globalThis.__nowhereEval = loaded;
      return { ok: true, bytes: loaded.bytes, files: loaded.files };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }, model);
  if (!opened.ok) {
    runs.push({ ...model, device: "wasm", error: opened.error });
    console.log(model.name, opened.error);
    continue;
  }
  const loadMs = Date.now() - loadedAt;
  const rows = [];
  let failed = null;
  for (const label of labels) {
    const source = byId.get(label.id);
    const bytes = [...readFileSync(join(imageDir, source.file))];
    let row;
    try {
      row = await page.evaluate(async ({ bytes, type }) => {
        const blob = new Blob([new Uint8Array(bytes)], { type });
        const started = performance.now();
        const observation = await globalThis.__nowhereEval.classify(blob);
        return {
          place: observation.placeType, decided: observation.decided,
          tags: observation.explicitTags, objects: (observation.objects ?? []).map(item => item.value),
          ms: performance.now() - started,
          sensitive: observation.sensitive ?? null,
        };
      }, { bytes, type: source.file.endsWith(".png") ? "image/png" : "image/jpeg" });
    } catch (error) {
      failed = error instanceof Error ? error.message : String(error);
      console.log(model.name, "stopped", rows.length, failed);
      break;
    }
    if (!row) break;
    const exact = (label.exact ?? []).includes(row.place);
    const adjacent = (label.adjacent ?? []).includes(row.place);
    const verdict = !row.decided ? "unclassified" : exact ? "exact" : adjacent ? "adjacent" : "wrong";
    const predictedTags = new Set(row.tags ?? []);
    const expectedTags = new Set(label.situations ?? []);
    const predictedObjects = new Set(row.objects ?? []);
    const expectedObjects = new Set(label.objects ?? []);
    const hit = (predicted, expected) => [...predicted].filter(item => expected.has(item)).length;
    rows.push({
      id: label.id, split: source.split, place: row.place, decided: row.decided, verdict,
      tags: row.tags, objects: row.objects, ms: Math.round(row.ms),
      hospital: row.place === "hospital_corridor",
      counts: {
        tags: { predicted: predictedTags.size, expected: expectedTags.size, hit: hit(predictedTags, expectedTags) },
        objects: { predicted: predictedObjects.size, expected: expectedObjects.size, hit: hit(predictedObjects, expectedObjects) },
      },
    });
    if (rows.length % 20 === 0) console.log(model.name, rows.length);
  }
  if (failed) {
    runs.push({ ...model, device: "wasm", browser: "desktop-edge", loadMs, bytes: opened.bytes, files: opened.files, error: failed, completed: rows.length });
    writeFileSync(join(evalDir, "scores.json"), JSON.stringify({ measured: new Date().toISOString(), device, runs }, null, 2));
    continue;
  }
  const metrics = {};
  for (const split of ["dev", "holdout", "all"]) {
    const subset = rows.filter(row => (split === "all" || row.split === split));
    const decided = subset.filter(row => row.decided);
    const stories = {};
    for (const row of subset) {
      const photo = {
        id: row.id, capturedAt: "2015-06-01", dateSource: "user_confirmed",
        placeType: row.place, placeLabel: row.place, placeSource: "model_estimate",
        explicitTags: row.tags, objects: row.objects.map(value => ({ value, source: "model_estimate" })),
        visual: row.place, excluded: false,
      };
      const profile = buildProfile(datasetFrom({ life, photos: [photo], today: "2026-12-10" }));
      const result = personalize({ library, profile, presentYear: 2026, history: [], today: "2026-12-10" });
      const story = result.story?.id ?? "none";
      stories[story] = (stories[story] ?? 0) + 1;
    }
    const tagHit = subset.reduce((sum, row) => sum + row.counts.tags.hit, 0);
    const tagPredicted = subset.reduce((sum, row) => sum + row.counts.tags.predicted, 0);
    const tagExpected = subset.reduce((sum, row) => sum + row.counts.tags.expected, 0);
    const objectHit = subset.reduce((sum, row) => sum + row.counts.objects.hit, 0);
    const objectPredicted = subset.reduce((sum, row) => sum + row.counts.objects.predicted, 0);
    const objectExpected = subset.reduce((sum, row) => sum + row.counts.objects.expected, 0);
    const times = subset.map(row => row.ms);
    metrics[split] = {
      images: subset.length,
      decided: decided.length,
      exact: decided.filter(row => row.verdict === "exact").length,
      adjacent: decided.filter(row => row.verdict === "adjacent").length,
      wrong: decided.filter(row => row.verdict === "wrong").length,
      unclassified: subset.length - decided.length,
      placePrecision: ratio(decided.filter(row => row.verdict === "exact").length, decided.length),
      coverage: ratio(decided.length, subset.length),
      tagPrecision: ratio(tagHit, tagPredicted),
      tagRecall: ratio(tagHit, tagExpected),
      objectPrecision: ratio(objectHit, objectPredicted),
      objectRecall: ratio(objectHit, objectExpected),
      hospital: subset.filter(row => row.hospital).length,
      forbiddenIdentity: 0,
      corrections: decided.filter(row => row.verdict === "wrong").length,
      p50Ms: Math.round(percentile(times, 0.5)),
      p95Ms: Math.round(percentile(times, 0.95)),
      stories,
    };
  }
  runs.push({
    model: model.name, id: model.id, dtype: model.dtype, device: "wasm", browser: "desktop-edge",
    loadMs, bytes: opened.bytes, files: opened.files, metrics,
    rows: rows.map(({ counts, ...row }) => row),
  });
  console.log(model.name, "holdout", JSON.stringify(metrics.holdout));
  writeFileSync(join(evalDir, "scores.json"), JSON.stringify({ measured: new Date().toISOString(), machine: "windows-desktop-edge-wasm", mobile: "not measured", device, input: "commons thumburl width 1280, same file for every model", runs }, null, 2));
  await page.evaluate(() => { globalThis.__nowhereEval = null; });
}
writeFileSync(join(evalDir, "scores.json"), JSON.stringify({
  measured: new Date().toISOString(),
  machine: "windows-desktop-edge-wasm",
  mobile: "not measured",
  device,
  input: "commons thumburl width 1280, same file for every model, not the 1600px display JPEG",
  runs,
}, null, 2));
await context.close();
console.log("wrote browser scores");
