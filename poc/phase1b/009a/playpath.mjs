// Dev helper: assemble one story for one persona and play a fixed choice path with the real play engine.
//   node playpath.mjs MS15 P11 word=meal,help=try,say=good
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { compileLibrary } from "../005/run.mjs";
import { loadLibrary } from "../005/engine/library.mjs";
import { matchStory } from "../005/engine/match.mjs";
import { assemble, assignmentCovers } from "../005/engine/assemble.mjs";
import { createSession, openChapter, openFinale, advance, choose } from "../005/engine/play.mjs";
import { ALL_PERSONAS, profileOf, TODAY } from "./personas.mjs";
const HERE = dirname(fileURLToPath(import.meta.url));
const LIB = join(HERE, "..", "005", "library");
const [id, key, path = "", orderArg = ""] = process.argv.slice(2);
compileLibrary(LIB);
const library = loadLibrary(LIB);
const story = library.stories.find(s => s.id === id);
const persona = ALL_PERSONAS.find(p => p.key === key);
const profile = profileOf(persona);
const match = matchStory(story, profile, { presentYear: 2026, variantsPresent: true,
  covers: b => assignmentCovers({ story, variantsDoc: library.variants[id], profile, bindings: b, presentYear: 2026 }) });
const pkg = assemble({ story, variantsDoc: library.variants[id], profile, match, seed: "nowhere-009-seed-0", presentYear: 2026, library, today: TODAY });
const picks = Object.fromEntries(path.split(",").filter(Boolean).map(s => s.split("=")));
const s = createSession(pkg, story);
const drive = st => { let g = 0; while (st.pendingChoice && g++ < 200) { const c = st.pendingChoice; const o = picks[c.id] ?? c.options[0].id; choose(s, o); st = { pendingChoice: s.pendingChoice }; } };
drive({ pendingChoice: s.pendingChoice });
const order = orderArg ? orderArg.split(",").map(slot => pkg.chapters.find(c => c.slot === slot)) : pkg.chapters;
for (const ch of order) { openChapter(s, ch.slot); drive({ pendingChoice: s.pendingChoice }); }
openFinale(s); drive({ pendingChoice: s.pendingChoice });
for (const e of s.log) console.log((e.kind === "dialogue" ? `${e.speaker}: ${e.text}` : e.kind === "chosen" ? `  ▶ [${e.choiceId}] ${e.label}` : e.kind === "narration" ? e.text : e.kind === "cue" ? `~ ${e.text}` : `[${e.kind}] ${e.record ?? e.prompt ?? ""}`).replace(/[⟨⟩]/g, ""));
