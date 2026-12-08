// A new story, or a newer version of the same story, does not replace a package that was already assembled.
// Resume plays the saved package. Only an engine-version change is treated as incompatible.

/** @param {{ storyVersion?: string, storedStoryVersion?: string, storyHash?: string | null, storedStoryHash?: string | null, engineVersion: string, storedEngineVersion: string }} input */
export function resumeDecision(input) {
  const { engineVersion, storedEngineVersion } = input;
  if (storedEngineVersion !== engineVersion) return "mismatch";
  return "ok";
}
