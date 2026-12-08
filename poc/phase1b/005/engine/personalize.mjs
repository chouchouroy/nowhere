// One matching path for the development tools and the browser. No second engine.
import { rankStories, matchStory } from "./match.mjs";
import { assemble, assignmentCovers } from "./assemble.mjs";
import { verifyPackage } from "./verify.mjs";

/** @param {{ library: any, profile: any, presentYear?: number, seed?: string, history?: any[], frozen?: any, played?: any[], today?: string | null, includeHeld?: boolean, only?: string[] | null }} input
 * @returns {any} */
export function personalize(input) {
  const { library, profile, presentYear = 2026, seed = "nowhere-008-seed-0", history = [], frozen = null, played = [], today = null, includeHeld = false, only = null } = input;
  const stories = only ? library.stories.filter(story => only.includes(story.id)) : library.stories;
  const ranked = rankStories(stories, profile, {
    presentYear, history, variants: library.variants, includeHeld,
    coverStory: (story, bindings) => assignmentCovers({
      story, variantsDoc: library.variants[story.id], profile, bindings, presentYear,
    }),
  });
  const attempts = [];
  for (const item of ranked) {
    if (!item.assemblable) continue;
    const story = library.stories.find(candidate => candidate.id === item.storyId);
    const same = frozen?.storyId === story.id;
    const match = matchStory(story, profile, {
      presentYear, history, variantsPresent: true, includeHeld,
      covers: bindings => assignmentCovers({ story, variantsDoc: library.variants[story.id], profile, bindings, presentYear }),
    });
    if (!match.assemblable) continue;
    try {
      const pkg = assemble({
        story, variantsDoc: library.variants[story.id], profile, match, seed, presentYear, library, today,
        frozen: same ? frozen : null, played: same ? played : [],
      });
      const verification = verifyPackage(pkg, story, profile, { presentYear, includeHeld, frozen: same ? frozen : null, played: same ? played : [] });
      if (!verification.ok) {
        attempts.push({ storyId: story.id, ok: false, errors: verification.errors.map(error => error.code) });
        continue;
      }
      return { ranked, story, match, pkg, verification, attempts };
    } catch (error) {
      attempts.push({ storyId: story.id, ok: false, error: String(error.message ?? error) });
    }
  }
  return { ranked, story: null, match: null, pkg: null, verification: null, attempts };
}
