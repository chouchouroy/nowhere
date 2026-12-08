// Regression: the 009 engine must assemble the committed 005 packages (runs/v0.2.0) with identical chapters and frames.
//   node regress-005.mjs
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadUsers } from "../005/run.mjs";
import { loadLibrary, hashOf } from "../005/engine/library.mjs";
import { matchStory } from "../005/engine/match.mjs";
import { assemble, assignmentCovers } from "../005/engine/assemble.mjs";
import { verifyPackage } from "../005/engine/verify.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, "..", "005", "runs", "v0.2.0", "packages");
const library = loadLibrary(join(HERE, "..", "005", "library"));
const users = Object.fromEntries(loadUsers().map(u => [u.key, u]));
const rows = [];
for (const file of readdirSync(DIR).filter(f => f.endsWith(".json")).sort()) {
  const old = JSON.parse(readFileSync(join(DIR, file), "utf8"));
  const [key] = file.split("-");
  const story = library.stories.find(s => s.id === old.storyId);
  const profile = users[key].profile;
  const match = matchStory(story, profile, { presentYear: old.presentYear, variantsPresent: true,
    covers: b => assignmentCovers({ story, variantsDoc: library.variants[story.id], profile, bindings: b, presentYear: old.presentYear }) });
  const pkg = assemble({ story, variantsDoc: library.variants[story.id], profile, match: { ...match, bindings: old.match.bindings }, seed: old.seed, presentYear: old.presentYear, library });
  const v = verifyPackage(pkg, story, profile, { presentYear: old.presentYear });
  const same = hashOf(pkg.chapters) === hashOf(old.chapters) && hashOf(pkg.frame) === hashOf(old.frame);
  rows.push({ file, storyId: old.storyId, chaptersAndFrameIdentical: same, verified: v.ok, oldEngine: old.engineVersion, newEngine: pkg.engineVersion,
    newKeys: Object.keys(pkg).filter(k => !(k in old)) });
}
const out = process.argv[2] ? resolve(process.argv[2]) : join(HERE, "runs", "v0.3.0");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "regression-005.json"), JSON.stringify(rows, null, 1) + "\n");
console.log(rows.map(r => `${r.file} identical=${r.chaptersAndFrameIdentical} verified=${r.verified} new=${r.newKeys}`).join("\n"));
if (rows.some(r => !r.chaptersAndFrameIdentical || !r.verified)) process.exit(1);
