// Same synthetic life as 010-C. The date is assigned, not read from the photo.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { datasetFrom } from "../005/engine/life.mjs";
import { buildProfile } from "../005/engine/profile.mjs";
import { personalize } from "../005/engine/personalize.mjs";
import { loadLibrary } from "../005/engine/library.mjs";

const which = process.argv[2] ?? "florence";
const splitName = process.argv[3] ?? "holdout";
const root = fileURLToPath(new URL("./", import.meta.url));
const scored = JSON.parse(readFileSync(new URL(`./score-${which}-${splitName}.json`, import.meta.url), "utf8"));
const library = loadLibrary(fileURLToPath(new URL("../005/library/", import.meta.url)));
const life = {
  id: "eval-user", birthDate: "1990-05-02", name: null, honorific: null, address: null,
  marriage: { state: "not_provided", year: null, name: null },
  children: { state: "not_provided", people: [] },
  places: [], jobs: [], interests: [],
  declined: { honorific: true, marriage: true, children: true, places: true, jobs: true, interests: true },
  consent: { parents: "refused", partner: "refused", children: "refused", separation: "refused" },
  relationships: [],
};
const stories = {};
let usedPhoto = 0;
for (const row of scored.rows) {
  const photo = {
    id: row.id, capturedAt: "2015-06-01", dateSource: "user_confirmed",
    placeType: row.place, placeLabel: row.place, placeSource: "model_estimate",
    explicitTags: row.situations ?? [], objects: (row.objects ?? []).map(value => ({ value, source: "model_estimate" })),
    visual: row.place, excluded: false,
  };
  const profile = buildProfile(datasetFrom({ life, photos: [photo], today: "2026-12-10" }));
  const result = personalize({ library, profile, presentYear: 2026, history: [], today: "2026-12-10" });
  const story = result.story?.id ?? "none";
  stories[story] = (stories[story] ?? 0) + 1;
  if ((result.story?.boundPhotos ?? result.package?.records ?? []).length) usedPhoto += 1;
}
console.log(JSON.stringify({ which, split: splitName, stories, rows: scored.rows.length, assignedDate: "2015-06-01" }, null, 2));
