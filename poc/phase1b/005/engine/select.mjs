// Representative selection. Photos that are not chosen stay on the device. They are not deleted.

export function hamming(left, right) {
  let value = BigInt("0x" + left) ^ BigInt("0x" + right);
  let count = 0;
  while (value) {
    count += Number(value & 1n);
    value >>= 1n;
  }
  return count;
}

export function dHash(gray, width = 9, height = 8) {
  let bits = "";
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width - 1; x++) bits += gray[y * width + x] < gray[y * width + x + 1] ? "1" : "0";
  }
  return BigInt("0b" + bits).toString(16).padStart(16, "0");
}

export function laplacianVariance(gray, width, height) {
  let sum = 0, sumSq = 0, count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const center = gray[y * width + x];
      const value = gray[y * width + x - 1] + gray[y * width + x + 1] + gray[(y - 1) * width + x] + gray[(y + 1) * width + x] - 4 * center;
      sum += value;
      sumSq += value * value;
      count++;
    }
  }
  if (!count) return 0;
  const mean = sum / count;
  return sumSq / count - mean * mean;
}

export function analysisBudget(count) {
  if (count <= 12) return count;
  if (count <= 100) return 24;
  if (count <= 500) return 36;
  return 48;
}

function precisionOf(item) {
  if (item.timePrecision) return item.timePrecision;
  const value = String(item.capturedAt ?? "");
  if (/T\d{2}:\d{2}/.test(value)) return "instant";
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return "day";
  if (/^\d{4}$/.test(value)) return "year";
  return "missing";
}

function instantMs(item) {
  if (precisionOf(item) !== "instant") return null;
  const value = Date.parse(item.capturedAt ?? "");
  return Number.isFinite(value) ? value : null;
}

export function groupPhotos(items, { hashDistance = 8, burstMs = 10 * 60 * 1000, separateMs = 30 * 24 * 60 * 60 * 1000 } = {}) {
  const groups = [];
  const exact = new Map();
  for (const item of items) {
    if (item.hash && exact.has(item.hash)) {
      exact.get(item.hash).items.push(item);
      exact.get(item.hash).reason = "file";
      continue;
    }
    let joined = null;
    const when = instantMs(item);
    if (item.phash && when != null) {
      for (const group of groups) {
        const lead = group.items[0];
        const other = instantMs(lead);
        if (!lead.phash || other == null || hamming(lead.phash, item.phash) > hashDistance) continue;
        const gap = Math.abs(when - other);
        if (gap > separateMs || gap > burstMs) continue;
        joined = group;
        break;
      }
    }
    if (joined) {
      joined.items.push(item);
      joined.reason = joined.reason === "file" ? "file" : "burst";
    } else {
      const group = { id: "g" + groups.length, items: [item], reason: "single" };
      groups.push(group);
      if (item.hash) exact.set(item.hash, group);
    }
  }
  return groups.map(group => ({
    ...group,
    representative: [...group.items].sort((a, b) => (b.sharpness ?? 0) - (a.sharpness ?? 0) || a.id.localeCompare(b.id))[0].id,
  }));
}

export function chooseRepresentatives(items, options = {}) {
  const groups = groupPhotos(items, options);
  const budget = Math.min(options.budget ?? analysisBudget(items.length), groups.length);
  const leads = groups.map(group => items.find(item => item.id === group.representative));
  const buckets = new Map();
  for (const item of leads) {
    const key = item.stage || "undated";
    buckets.set(key, [...(buckets.get(key) ?? []), item]);
  }
  for (const list of buckets.values()) list.sort((a, b) => String(a.capturedAt ?? "").localeCompare(String(b.capturedAt ?? "")) || a.id.localeCompare(b.id));
  const picked = [];
  const keys = [...buckets.keys()].sort();
  while (picked.length < budget) {
    let grew = false;
    for (const key of keys) {
      const list = buckets.get(key);
      if (!list.length || picked.length >= budget) continue;
      const index = key === "undated" ? 0 : Math.floor((list.length - 1) / 2);
      picked.push(list.splice(index, 1)[0]);
      grew = true;
    }
    if (!grew) break;
  }
  const ids = new Set(picked.map(item => item.id));
  return {
    groups, budget, analyzed: picked.map(item => item.id),
    held: items.filter(item => !ids.has(item.id)).map(item => item.id),
  };
}
