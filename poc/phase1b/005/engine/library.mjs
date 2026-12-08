import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { libraryFromSources } from "./content.mjs";

export { canonical, sha256, hashOf, libraryFromSources } from "./content.mjs";

// Text with line endings normalized, so a CRLF checkout reproduces the same hashes.
export const readText = path => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

export function loadLibrary(dir) {
  const storyDir = join(dir, "stories"), variantDir = join(dir, "variants");
  const entries = [];
  for (const file of readdirSync(storyDir).filter(name => name.endsWith(".json")).sort()) {
    entries.push({ path: "stories/" + file, text: readText(join(storyDir, file)) });
    const variant = join(variantDir, file);
    if (existsSync(variant)) entries.push({ path: "variants/" + file, text: readText(variant) });
  }
  return libraryFromSources(entries);
}
