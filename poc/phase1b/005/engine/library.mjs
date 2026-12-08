import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

export function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object")
    return "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + canonical(value[k])).join(",") + "}";
  return JSON.stringify(value);
}

export const sha256 = text => createHash("sha256").update(text).digest("hex");
export const hashOf = value => sha256(canonical(value));
// Text with line endings normalized, so a CRLF checkout reproduces the same hashes.
export const readText = path => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

export function loadLibrary(dir) {
  const storyDir = join(dir, "stories"), variantDir = join(dir, "variants");
  const stories = readdirSync(storyDir).filter(f => f.endsWith(".json")).sort()
    .map(f => JSON.parse(readFileSync(join(storyDir, f), "utf8")));
  const variants = {};
  for (const s of stories) {
    const file = join(variantDir, s.id + ".json");
    variants[s.id] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  }
  const files = {};
  for (const s of stories) {
    files["stories/" + s.id + ".json"] = sha256(readText(join(storyDir, s.id + ".json")));
    if (variants[s.id]) files["variants/" + s.id + ".json"] = sha256(readText(join(variantDir, s.id + ".json")));
  }
  return { stories, variants, files, hash: hashOf(files) };
}
