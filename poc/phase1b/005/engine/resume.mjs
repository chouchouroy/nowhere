// A new story in the library does not invalidate a package that was already assembled.
// The saved story version, and its content hash when one was stored, decide resume.

/** @param {{ storyVersion: string, storedStoryVersion: string, storyHash?: string | null, storedStoryHash?: string | null, engineVersion: string, storedEngineVersion: string }} input */
export function resumeDecision(input) {
  const { storyVersion, storedStoryVersion, storyHash = null, storedStoryHash = null, engineVersion, storedEngineVersion } = input;
  if (storedEngineVersion !== engineVersion) return "mismatch";
  if (storedStoryVersion !== storyVersion) return "mismatch";
  if (storedStoryHash && storedStoryHash !== storyHash) return "mismatch";
  return "ok";
}
