import { mkdirSync, writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { MODEL_DTYPE, MODEL_ID, PLACES, readObservation, OBJECTS, SITUATIONS } from "../../poc/phase1b/005/engine/labels.mjs";

const out = fileURLToPath(new URL("../evidence/008/", import.meta.url));
const cache = fileURLToPath(new URL("../.cache/models/", import.meta.url));
const images = fileURLToPath(new URL("../.cache/eval-images/", import.meta.url));
mkdirSync(images, { recursive: true });

const cases = [
  { key: "library", expect: "library", fileTitle: "File:NYC Public Library Research Room Jan 2006-1- 3.jpg", url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7f/NYC_Public_Library_Research_Room_Jan_2006-1-_3.jpg/330px-NYC_Public_Library_Research_Room_Jan_2006-1-_3.jpg" },
  { key: "beach", expect: "beach", fileTitle: "File:Bondi Beach, Sydney.jpg", url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/92/Bondi_Beach%2C_Sydney.jpg/330px-Bondi_Beach%2C_Sydney.jpg" },
  { key: "park", expect: "park", fileTitle: "File:Turtle Pond, Central Park, New York City, 20231004 1640 2116.jpg", url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8d/Turtle_Pond%2C_Central_Park%2C_New_York_City%2C_20231004_1640_2116.jpg/330px-Turtle_Pond%2C_Central_Park%2C_New_York_City%2C_20231004_1640_2116.jpg" },
  { key: "cafe", expect: "cafe", fileTitle: "File:Starbucks coffee shop interior design.jpg", url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b0/Starbucks_coffee_shop_interior_design.jpg/330px-Starbucks_coffee_shop_interior_design.jpg" },
];

const rows = [];
for (const item of cases) {
  try {
    const response = await fetch(item.url, { headers: { "User-Agent": "NOWHERE-eval/0.1 (local label check)" } });
    if (!response.ok) throw new Error(String(response.status));
    const bytes = Buffer.from(await response.arrayBuffer());
    const file = join(images, item.key + ".jpg");
    writeFileSync(file, bytes);
    rows.push({ ...item, file, bytes: bytes.length });
  } catch (error) {
    rows.push({ ...item, error: String(error?.message ?? error) });
  }
}

const { pipeline, env } = await import("@huggingface/transformers");
env.allowLocalModels = false;
env.cacheDir = cache;
const classifier = await pipeline("zero-shot-image-classification", MODEL_ID, { dtype: MODEL_DTYPE, device: "cpu", cache_dir: cache });

const scored = [];
for (const item of rows) {
  if (!item.file) { scored.push({ key: item.key, expect: item.expect, error: item.error }); continue; }
  const started = performance.now();
  const placeRows = await classifier(item.file, PLACES.map(row => row.prompt), { hypothesis_template: "{}" });
  const objectRows = await classifier(item.file, OBJECTS.map(row => row.prompt), { hypothesis_template: "{}" });
  const situationRows = await classifier(item.file, SITUATIONS.map(row => row.prompt), { hypothesis_template: "{}" });
  const observation = readObservation(
    PLACES.map(row => ({ id: row.id, score: placeRows.find(result => result.label === row.prompt)?.score ?? 0 })),
    OBJECTS.map(row => ({ id: row.id, score: objectRows.find(result => result.label === row.prompt)?.score ?? 0 })),
    SITUATIONS.map(row => ({ id: row.id, score: situationRows.find(result => result.label === row.prompt)?.score ?? 0 })),
    { alreadyShare: true },
  );
  scored.push({
    key: item.key, expect: item.expect, source: item.fileTitle, bytes: item.bytes, ms: Math.round(performance.now() - started),
    placeType: observation.placeType, decided: observation.decided, objects: observation.objects.map(row => row.value),
    tags: observation.explicitTags, match: observation.placeType === item.expect,
  });
}
const report = { model: MODEL_ID, dtype: MODEL_DTYPE, note: "Wikimedia thumbnails, manual place key, similarity is not a life-fact probability", scored };
writeFileSync(join(out, "labels.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
