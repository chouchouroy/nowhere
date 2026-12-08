import { sha256 as sha256Text } from "./sha256.mjs";

export function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object")
    return "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + canonical(value[k])).join(",") + "}";
  return JSON.stringify(value);
}

export const sha256 = sha256Text;
export const hashOf = value => sha256(canonical(value));

// entries: { path, text } with text already normalized. The same entries hash the same in Node and the browser.
export function libraryFromSources(entries) {
  const storyEntries = entries.filter(entry => entry.path.startsWith("stories/") && entry.path.endsWith(".json"))
    .sort((a, b) => a.path.localeCompare(b.path));
  const stories = storyEntries.map(entry => JSON.parse(entry.text));
  const byPath = new Map(entries.map(entry => [entry.path, entry.text]));
  const variants = {};
  const files = {};
  for (const entry of storyEntries) {
    const id = entry.path.slice("stories/".length, -".json".length);
    files[entry.path] = sha256(entry.text);
    const variantPath = "variants/" + id + ".json";
    const variantText = byPath.get(variantPath);
    variants[id] = variantText ? JSON.parse(variantText) : null;
    if (variantText) files[variantPath] = sha256(variantText);
  }
  return { stories, variants, files, hash: hashOf(files) };
}
