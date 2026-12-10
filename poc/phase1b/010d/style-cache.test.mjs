import assert from "node:assert/strict";
import test from "node:test";
import { createStyleCache, styleKey } from "./style-cache.mjs";

test("style cache keys the display fingerprint and drops a photo without touching another", () => {
  const cache = createStyleCache({ maxBytes: 100 });
  const first = styleKey({ photoId: "a", fingerprint: "f1", styleId: "paint", version: "k1", longEdge: 1600 });
  const again = styleKey({ photoId: "a", fingerprint: "f1", styleId: "paint", version: "k1", longEdge: 1600 });
  const other = styleKey({ photoId: "b", fingerprint: "f1", styleId: "paint", version: "k1", longEdge: 1600 });
  assert.equal(first, again);
  assert.equal(cache.put(first, 40).stored, true);
  assert.equal(cache.put(first, 40).stored, true);
  assert.equal(cache.size(), 1);
  assert.equal(cache.put(other, 40).stored, true);
  cache.dropPhoto("a");
  assert.equal(cache.get(first), null);
  assert.equal(cache.get(other).bytes, 40);
});

test("style cache evicts the oldest entry and refuses one object larger than the cap", () => {
  const cache = createStyleCache({ maxBytes: 100 });
  cache.put("a|1", 40);
  cache.put("b|1", 40);
  cache.get("a|1");
  cache.put("c|1", 40);
  assert.equal(cache.get("b|1"), null);
  assert.equal(cache.get("a|1").bytes, 40);
  assert.equal(cache.get("c|1").bytes, 40);
  assert.equal(cache.put("d|1", 101).stored, false);
  assert.equal(cache.get("a|1").bytes, 40);
});
