// Authoring check: compile, match, assemble, verify and render one story against the authoring personas.
//   node check.mjs MS11 [--held]
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { compileLibrary } from "../005/run.mjs";
import { loadLibrary } from "../005/engine/library.mjs";
import { matchStory } from "../005/engine/match.mjs";
import { assemble, assignmentCovers } from "../005/engine/assemble.mjs";
import { verifyPackage } from "../005/engine/verify.mjs";
import { renderPackage } from "../005/engine/render.mjs";
import { PERSONAS, personaProfile, TODAY } from "./personas.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const LIB = join(HERE, "..", "005", "library");
const [id, flag] = process.argv.slice(2);
const includeHeld = flag === "--held";
compileLibrary(LIB);
const library = loadLibrary(LIB);
const story = library.stories.find(s => s.id === id);
const out = join(HERE, "runs", "dev");
mkdirSync(out, { recursive: true });
for (const persona of PERSONAS) {
  const profile = personaProfile(persona);
  const match = matchStory(story, profile, { presentYear: 2026, variantsPresent: true, includeHeld,
    covers: b => assignmentCovers({ story, variantsDoc: library.variants[id], profile, bindings: b, presentYear: 2026 }) });
  if (!match.assemblable) { console.log(persona.key, "-", match.exclusions.map(e => e.code + (e.themes ? ":" + e.themes : e.fields ? ":" + e.fields : "")).join(",")); continue; }
  try {
    const pkg = assemble({ story, variantsDoc: library.variants[id], profile, match, seed: "nowhere-009-seed-0", presentYear: 2026, library, today: TODAY });
    const v = verifyPackage(pkg, story, profile, { presentYear: 2026, includeHeld });
    writeFileSync(join(out, `${persona.key}-${id}.md`), renderPackage(pkg, story, profile, v));
    console.log(persona.key, "OK" + (v.ok ? "" : " FAIL"), JSON.stringify(match.bindings), "errors", v.errors.map(e => e.code + (e.choice ? ":" + e.choice : "") + (e.variant ? ":" + e.variant : "")).join(",") || 0,
      "warn", v.warnings.map(w => w.code + ":" + (w.choice ?? "")).join(",") || 0, "life", pkg.lifeRefs.join(","), "variants", pkg.selections.map(s => s.variant.split(".").slice(-1)[0]).join(" "));
  } catch (error) { console.log(persona.key, "ASSEMBLY ERROR", error.message); }
}
