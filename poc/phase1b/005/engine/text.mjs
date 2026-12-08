// Korean particles, dates and token resolution. Record values are inserted verbatim.

const DIGIT_HAS_FINAL = { 0: true, 1: true, 2: false, 3: true, 4: false, 5: false, 6: true, 7: true, 8: true, 9: false };
const DIGIT_FINAL_L = { 1: true, 7: true, 8: true };

function finalInfo(word) {
  const ch = [...String(word).trim()].pop() ?? "";
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const jong = (code - 0xac00) % 28;
    return { has: jong !== 0, rieul: jong === 8 };
  }
  if (/\d/.test(ch)) return { has: DIGIT_HAS_FINAL[ch], rieul: !!DIGIT_FINAL_L[ch] };
  return { has: false, rieul: false };
}

const PAIRS = { 은: ["은", "는"], 는: ["은", "는"], 이: ["이", "가"], 가: ["이", "가"], 을: ["을", "를"], 를: ["을", "를"],
  과: ["과", "와"], 와: ["과", "와"], 이나: ["이나", "나"], 나: ["이나", "나"], 이에요: ["이에요", "예요"], 예요: ["이에요", "예요"],
  이라는: ["이라는", "라는"], 라는: ["이라는", "라는"], 으로: ["으로", "로"], 로: ["으로", "로"], 아: ["아", "야"], 야: ["아", "야"] };

export function josa(word, particle) {
  const pair = PAIRS[particle];
  if (!pair) throw new Error("Unknown particle " + particle);
  const { has, rieul } = finalInfo(word);
  if (pair[0] === "으로") return word + (has && !rieul ? "으로" : "로");
  return word + (has ? pair[0] : pair[1]);
}

export const formatDate = (y, m, d) => `${y}년 ${m}월 ${d}일`;

export function dayAfter(isoDate) {
  const t = new Date(isoDate + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + 1);
  return formatDate(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

// ctx: { refs: {rec, rec2, early, late, "@slot": record}, facts, ages: {name: n} }
// Returns { value, refs: [factIds], derived: bool }
export function resolvePath(path, ctx) {
  if (path.startsWith("age.")) {
    const v = ctx.ages?.[path.slice(4)];
    if (v == null) throw new Error("Unknown age " + path);
    return { value: String(v), refs: [], derived: true };
  }
  if (path.startsWith("years:")) {
    const [, a, b] = path.split(":");
    const ra = ctx.refs[a], rb = ctx.refs[b];
    if (!ra || !rb) throw new Error("Unbound ref in " + path);
    return { value: String(Math.abs(rb.year - ra.year)), refs: [ra.memoryId + ".capturedAt", rb.memoryId + ".capturedAt"], derived: true };
  }
  const dot = path.indexOf(".");
  const refName = path.slice(0, dot), field = path.slice(dot + 1);
  const r = ctx.refs[refName];
  if (!r) throw new Error("Unbound ref " + refName);
  const f = id => ctx.facts[r.memoryId + "." + id];
  const derived = (value, ids) => ({ value: String(value), refs: ids, derived: true });
  switch (field) {
    case "date": return derived(formatDate(r.year, r.month, r.day), [r.memoryId + ".capturedAt"]);
    case "dayAfter": return derived(dayAfter(r.date), [r.memoryId + ".capturedAt"]);
    case "year": return derived(r.year, [r.memoryId + ".capturedAt"]);
    case "month": return derived(r.month, [r.memoryId + ".capturedAt"]);
    case "day": return derived(r.day, [r.memoryId + ".capturedAt"]);
    case "season": return derived(r.season, [r.memoryId + ".capturedAt"]);
    case "age": return derived(r.age, [r.memoryId + ".ageAtCapture"]);
    case "workLabel": {
      if (!r.workLabel) throw new Error("No work label for " + r.memoryId);
      return derived(r.workLabel, r.tags.work ?? []);
    }
  }
  const id = field.startsWith("objects.") ? "objects[" + field.slice(8) + "]" : field;
  const fact = f(id);
  if (!fact) throw new Error("Missing fact " + r.memoryId + "." + id);
  return { value: fact.value, refs: [fact.id], derived: false };
}

const TOKEN = /\{\{([^}|]+)(?:\|([^}]+))?\}\}/g;

export function fillText(text, ctx) {
  const refs = [];
  const out = text.replace(TOKEN, (_, path, particle) => {
    const { value, refs: ids } = resolvePath(path.trim(), ctx);
    refs.push(...ids);
    const tail = particle ? josa(value, particle.trim()).slice(value.length) : "";
    return "⟨" + value + "⟩" + tail;
  });
  return { text: out, refs: [...new Set(refs)] };
}

export function templateText(text) {
  return text.replace(TOKEN, (_, path, particle) => "〔" + path.trim() + (particle ? "|" + particle.trim() : "") + "〕");
}
