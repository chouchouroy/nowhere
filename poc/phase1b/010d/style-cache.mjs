export function styleKey({ photoId, fingerprint, styleId, version, longEdge }) {
  return [photoId, fingerprint, styleId, version, String(longEdge)].join("|");
}

export function createStyleCache({ maxBytes }) {
  const items = new Map();
  let used = 0;
  let clock = 0;
  function drop(key) {
    const item = items.get(key);
    if (!item) return;
    used -= item.bytes;
    items.delete(key);
  }
  return {
    put(key, bytes) {
      drop(key);
      if (bytes > maxBytes) return { stored: false, reason: "too_large" };
      while (used + bytes > maxBytes && items.size) {
        let oldest = null;
        for (const [name, item] of items) if (!oldest || item.at < oldest.at) oldest = { name, at: item.at };
        drop(oldest.name);
      }
      items.set(key, { bytes, at: ++clock });
      used += bytes;
      return { stored: true };
    },
    get(key) {
      const item = items.get(key);
      if (!item) return null;
      item.at = ++clock;
      return { bytes: item.bytes };
    },
    dropPhoto(photoId) {
      for (const key of [...items.keys()]) if (key.startsWith(`${photoId}|`)) drop(key);
    },
    clear() {
      items.clear();
      used = 0;
    },
    bytes() { return used; },
    size() { return items.size; },
  };
}
