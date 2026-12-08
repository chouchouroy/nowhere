// Authoring check for the 009-A flagships: compile, match, assemble, verify against every persona.
//   node check.mjs MS23
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { compileLibrary } from "../005/run.mjs";
import { loadLibrary } from "../005/engine/library.mjs";
import { matchStory } from "../005/engine/match.mjs";
import { assemble, assignmentCovers } from "../005/engine/assemble.mjs";
import { verifyPackage } from "../005/engine/verify.mjs";
import { ALL_PERSONAS, profileOf, TODAY } from "./personas.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const LIB = join(HERE, "..", "005", "library");
const [id] = process.argv.slice(2);
compileLibrary(LIB);
const library = loadLibrary(LIB);
const story = library.stories.find(s => s.id === id);
for (const persona of ALL_PERSONAS) {
  const profile = profileOf(persona);
  const match = matchStory(story, profile, { presentYear: 2026, variantsPresent: true,
    covers: b => assignmentCovers({ story, variantsDoc: library.variants[id], profile, bindings: b, presentYear: 2026 }) });
  if (!match.assemblable) { console.log(persona.key.padEnd(4), "-", match.exclusions.map(e => e.code + (e.themes ? ":" + e.themes : e.fields ? ":" + e.fields : "")).join(",")); continue; }
  try {
    const t0 = Date.now();
    const pkg = assemble({ story, variantsDoc: library.variants[id], profile, match, seed: "nowhere-009-seed-0", presentYear: 2026, library, today: TODAY });
    const v = verifyPackage(pkg, story, profile, { presentYear: 2026 });
    console.log(persona.key.padEnd(4), v.ok ? "OK" : "FAIL", JSON.stringify(match.bindings), "err", [...new Set(v.errors.map(e => e.code + (e.choice ? ":" + e.choice : "") + (e.variant ? ":" + e.variant : "") + (e.slot ? ":" + e.slot : "")))].join(",") || 0,
      "warn", [...new Set(v.warnings.map(w => w.code + ":" + (w.choice ?? "")))].join(",") || 0, "life", pkg.lifeRefs.join(","),
      "leaves", v.stats.playLeaves, (Date.now() - t0) + "ms", "variants", pkg.selections.map(s => s.variant).join(" "));
  } catch (error) { console.log(persona.key, "ASSEMBLY ERROR", error.message); }
}
