// Score saved captions. Pass the split name: dev, holdout, or new.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { mapCaption, parseStructured } from "./map-rules.mjs";

const splitName = process.argv[2] ?? "dev";
const which = process.argv[3] ?? "florence";
const root = fileURLToPath(new URL("./", import.meta.url));
const rawName = splitName === "new" ? `./raw-${which}-new.json` : `./raw-${which}.json`;
const raw = JSON.parse(readFileSync(new URL(rawName, import.meta.url), "utf8"));
const labels = splitName === "new"
  ? JSON.parse(readFileSync(new URL("./labels.json", import.meta.url), "utf8"))
  : JSON.parse(readFileSync(new URL("../010c/labels.json", import.meta.url), "utf8"));
const byId = new Map(labels.map(item => [item.id, item]));

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
}
function ratio(hit, base) {
  return base ? hit / base : null;
}

const rows = [];
for (const row of raw.rows) {
  if (splitName !== "new" && row.split !== splitName) continue;
  const label = byId.get(row.id);
  if (!label) continue;
  const assistant = (text) => String(text ?? "").replace(/^[\s\S]*Assistant:\s*/, "");
  const mapped = which === "florence"
    ? mapCaption(`${row.detailed ?? ""} ${row.caption ?? ""}`, row.objects ?? [])
    : parseStructured(assistant(row.structured)) ?? {
      place: "unspecified",
      decided: false,
      objects: [],
      objectLabels: [],
      situations: [],
      invalidAssertions: [],
    };
  if (which !== "florence") {
    const answer = `${assistant(row.structured)} ${assistant(row.describe)}`;
    mapped.invalidAssertions = mapCaption(answer).invalidAssertions;
  }
  const exact = new Set(label.exact ?? []);
  const adjacent = new Set(label.adjacent ?? []);
  let verdict = "unclassified";
  if (mapped.decided) {
    if (exact.has(mapped.place)) verdict = "exact";
    else if (adjacent.has(mapped.place)) verdict = "adjacent";
    else verdict = "wrong";
  }
  const expectedObjects = new Set(label.objects ?? []);
  const expectedTags = new Set(label.situations ?? []);
  rows.push({
    id: row.id,
    split: row.split ?? "new",
    ms: row.ms,
    place: mapped.place,
    verdict,
    objects: mapped.objectLabels,
    situations: mapped.situations,
    invalid: mapped.invalidAssertions,
    objectHit: mapped.objectLabels.filter(item => expectedObjects.has(item)).length,
    objectPredicted: mapped.objectLabels.length,
    objectExpected: expectedObjects.size,
    tagHit: mapped.situations.filter(item => expectedTags.has(item)).length,
    tagPredicted: mapped.situations.length,
    tagExpected: expectedTags.size,
    hospital: mapped.place === "hospital_corridor",
    error: row.error ?? null,
  });
}
const decided = rows.filter(row => row.verdict !== "unclassified");
const exact = rows.filter(row => row.verdict === "exact").length;
const captionRows = which === "smol" ? raw.rows.filter(row => (splitName === "new" || row.split === splitName) && byId.has(row.id)).map(row => {
  const label = byId.get(row.id);
  const mapped = mapCaption(String(row.describe ?? "").replace(/^[\s\S]*Assistant:\s*/, ""));
  const exact = new Set(label.exact ?? []);
  const adjacent = new Set(label.adjacent ?? []);
  let verdict = "unclassified";
  if (mapped.decided) {
    if (exact.has(mapped.place)) verdict = "exact";
    else if (adjacent.has(mapped.place)) verdict = "adjacent";
    else verdict = "wrong";
  }
  return { verdict, decided: mapped.decided };
}) : [];
const captionDecided = captionRows.filter(row => row.verdict !== "unclassified");
const summary = {
  split: splitName,
  model: which,
  images: rows.length,
  decided: decided.length,
  exact,
  adjacent: rows.filter(row => row.verdict === "adjacent").length,
  wrong: rows.filter(row => row.verdict === "wrong").length,
  unclassified: rows.filter(row => row.verdict === "unclassified").length,
  placePrecision: ratio(exact, decided.length),
  coverage: ratio(decided.length, rows.length),
  tagPrecision: ratio(rows.reduce((sum, row) => sum + row.tagHit, 0), rows.reduce((sum, row) => sum + row.tagPredicted, 0)),
  tagRecall: ratio(rows.reduce((sum, row) => sum + row.tagHit, 0), rows.reduce((sum, row) => sum + row.tagExpected, 0)),
  objectPrecision: ratio(rows.reduce((sum, row) => sum + row.objectHit, 0), rows.reduce((sum, row) => sum + row.objectPredicted, 0)),
  objectRecall: ratio(rows.reduce((sum, row) => sum + row.objectHit, 0), rows.reduce((sum, row) => sum + row.objectExpected, 0)),
  hospital: rows.filter(row => row.hospital).length,
  invalidRaw: rows.reduce((sum, row) => sum + row.invalid.length, 0),
  p50Ms: percentile(rows.map(row => row.ms).filter(Boolean), 0.5),
  p95Ms: percentile(rows.map(row => row.ms).filter(Boolean), 0.95),
  captionMap: captionRows.length ? {
    note: "Official describe prompt mapped with the frozen keyword rules. Separate from the JSON instruction score.",
    images: captionRows.length,
    decided: captionDecided.length,
    exact: captionRows.filter(row => row.verdict === "exact").length,
    adjacent: captionRows.filter(row => row.verdict === "adjacent").length,
    wrong: captionRows.filter(row => row.verdict === "wrong").length,
    unclassified: captionRows.filter(row => row.verdict === "unclassified").length,
    placePrecision: ratio(captionRows.filter(row => row.verdict === "exact").length, captionDecided.length),
    coverage: ratio(captionDecided.length, captionRows.length),
  } : null,
};
const out = new URL(`./score-${which}-${splitName}.json`, import.meta.url);
writeFileSync(out, JSON.stringify({ summary, rows }, null, 2));
console.log(JSON.stringify(summary));
console.log("wrote", out.pathname);
