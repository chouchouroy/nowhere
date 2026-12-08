// Similar-work detection over taxonomy. A screening aid for editors, not a quality judgment.
export const SIMILARITY_VERSION = "0.1.0";
export const THRESHOLD = 0.35;

function features(story) {
  const t = story.taxonomy;
  return new Set([
    ...t.genre.map(x => "genre:" + x), ...t.devices.map(x => "device:" + x), ...t.mechanics.map(x => "mech:" + x),
    ...t.emotion.map(x => "emotion:" + x), "twist:" + t.twist, "structure:" + t.structure, "role:" + t.protagonistRole,
    "supernatural:" + t.supernatural,
  ]);
}

export function jaccard(a, b) {
  const inter = [...a].filter(x => b.has(x)).length;
  return inter / (a.size + b.size - inter);
}

export function similarityReport(stories) {
  const feats = Object.fromEntries(stories.map(s => [s.id, features(s)]));
  const pairs = [];
  for (let i = 0; i < stories.length; i++) for (let j = i + 1; j < stories.length; j++) {
    const a = stories[i], b = stories[j];
    const score = Math.round(jaccard(feats[a.id], feats[b.id]) * 1000) / 1000;
    const sameTwist = a.taxonomy.twist === b.taxonomy.twist;
    const shared = [...feats[a.id]].filter(x => feats[b.id].has(x)).sort();
    pairs.push({ a: a.id, b: b.id, score, sameTwist, shared, flagged: sameTwist || score >= THRESHOLD });
  }
  pairs.sort((x, y) => y.score - x.score || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
  const count = key => {
    const m = {};
    for (const s of stories) for (const v of [].concat(key(s.taxonomy))) m[v] = (m[v] ?? 0) + 1;
    return m;
  };
  return { version: SIMILARITY_VERSION, threshold: THRESHOLD, pairs, flagged: pairs.filter(p => p.flagged),
    distribution: { twist: count(t => t.twist), structure: count(t => t.structure), devices: count(t => t.devices),
      genre: count(t => t.genre), supernatural: count(t => String(t.supernatural)), protagonistRole: count(t => t.protagonistRole) } };
}
