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

// A partial date prints only the precision the record has: "2011년", "2016년 8월". It never fills in a month or a day.
export const formatDate = (y, m, d) => m == null ? `${y}년` : d == null ? `${y}년 ${m}월` : `${y}년 ${m}월 ${d}일`;

export function dayAfter(isoDate) {
  const t = new Date(isoDate + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + 1);
  return formatDate(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

// ctx: { refs: {rec, rec2, early, late, "@slot": record}, facts, ages: {name: n} }
// Returns { value, refs: [factIds], derived: bool }
const DATE_FIELDS = new Set(["date", "dayAfter", "year", "month", "day", "season", "age", "yearsAgo"]);

function ageAt(birthDate, today) {
  const b = String(birthDate ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/), t = String(today ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!b || !t) return null;
  let age = Number(t[1]) - Number(b[1]);
  if (Number(t[2]) < Number(b[2]) || (Number(t[2]) === Number(b[2]) && Number(t[3]) < Number(b[3]))) age -= 1;
  return age;
}

// Values the user stated in the profile. Each comes with the fact id that a withdrawal looks for.
function resolveLife(path, ctx) {
  const info = ctx.life ?? {};
  const need = (item, what) => { if (!item || item.value == null) throw new Error("No life value for " + what); return item; };
  const value = (item, what) => { const it = need(item, what); return { value: String(it.value), refs: [it.ref], derived: false }; };
  const [head, field, extra] = path.split(".");
  if (head === "life") {
    if (!["name", "honorific", "call", "interest", "job", "place"].includes(field)) throw new Error("Unknown life field " + path);
    return value(info[field], path);
  }
  if (head === "spouse" && field === "name") return value(info.spouseName, path);
  if (head === "marriage" && field === "year") return { ...value(info.marriageYear, path), derived: true };
  // 009-A: years from a dated record to the stated marriage year. Only for records before the marriage year.
  if (head === "marriage" && field === "after") {
    const m = need(info.marriageYear, path), rec = ctx.refs.rec;
    if (!rec || rec.year == null) throw new Error("No dated record for " + path);
    const gap = Number(m.value) - rec.year;
    if (!(gap > 0)) throw new Error("Record is not before the marriage year for " + path);
    return { value: String(gap), refs: [m.ref, rec.memoryId + ".capturedAt"], derived: true };
  }
  if (head === "kid") {
    const kid = ctx.kid;
    if (!kid) throw new Error("No child bound for " + path);
    if (field === "name") return value(kid.name, path);
    if (field === "age") {
      const rec = ctx.refs.rec;
      if (!rec || rec.year == null || kid.birthYear == null) throw new Error("No dated record for " + path);
      return { value: String(rec.year - kid.birthYear), refs: [kid.birthRef, rec.memoryId + ".capturedAt"], derived: true };
    }
    if (field === "birthYear") return { value: String(need({ value: kid.birthYear, ref: kid.birthRef }, path).value), refs: [kid.birthRef], derived: true };
    // 009-A: the year the user was the child's age in this record. Birth year plus that age; no month is implied.
    if (field === "myYear") {
      const rec = ctx.refs.rec;
      if (!rec || rec.year == null || kid.birthYear == null) throw new Error("No dated record for " + path);
      if (!info.birthYear) throw new Error("No birth year for " + path);
      return { value: String(info.birthYear + (rec.year - kid.birthYear)), refs: ["subject.birthDate", kid.birthRef, rec.memoryId + ".capturedAt"], derived: true };
    }
    throw new Error("Unknown kid field " + path);
  }
  if (head === "me") {
    const now = ageAt(info.birthDate, ctx.today ?? info.today);
    if (field === "birthYear") return { value: String(need({ value: info.birthYear }, path).value), refs: ["subject.birthDate"], derived: true };
    if (now == null) throw new Error("No birth date or today for " + path);
    if (field === "ageNow") return { value: String(now), refs: ["subject.birthDate"], derived: true };
    if (field === "later") return { value: String(now + Number(extra)), refs: ["subject.birthDate"], derived: true };
    throw new Error("Unknown me field " + path);
  }
  return null;
}

export function resolvePath(path, ctx) {
  const life = resolveLife(path, ctx);
  if (life) return life;
  if (path.startsWith("age.")) {
    const v = ctx.ages?.[path.slice(4)];
    if (v == null) throw new Error("Unknown age " + path);
    return { value: String(v), refs: [], derived: true };
  }
  if (path.startsWith("years:")) {
    const [, a, b] = path.split(":");
    const ra = ctx.refs[a], rb = ctx.refs[b];
    if (!ra || !rb) throw new Error("Unbound ref in " + path);
    if (ra.year == null || rb.year == null) throw new Error("Undated record in " + path);
    return { value: String(Math.abs(rb.year - ra.year)), refs: [ra.memoryId + ".capturedAt", rb.memoryId + ".capturedAt"], derived: true };
  }
  const dot = path.indexOf(".");
  const refName = path.slice(0, dot), field = path.slice(dot + 1);
  const r = ctx.refs[refName];
  if (!r) throw new Error("Unbound ref " + refName);
  const f = id => ctx.facts[r.memoryId + "." + id];
  if (DATE_FIELDS.has(field) && (r.year == null || (field !== "year" && field !== "yearsAgo" && field !== "age" && field !== "date" && r.month == null)))
    throw new Error("Undated record has no " + field + ": " + r.memoryId);
  if ((field === "day" || field === "dayAfter") && r.day == null) throw new Error("Record has no day: " + r.memoryId);
  const derived = (value, ids) => ({ value: String(value), refs: ids, derived: true });
  switch (field) {
    case "date": return derived(formatDate(r.year, r.month, r.day), [r.memoryId + ".capturedAt"]);
    case "dayAfter": return derived(dayAfter(r.date), [r.memoryId + ".capturedAt"]);
    case "year": return derived(r.year, [r.memoryId + ".capturedAt"]);
    case "month": return derived(r.month, [r.memoryId + ".capturedAt"]);
    case "day": return derived(r.day, [r.memoryId + ".capturedAt"]);
    case "season": return derived(r.season, [r.memoryId + ".capturedAt"]);
    case "age": return derived(r.age, [r.memoryId + ".ageAtCapture"]);
    case "yearsAgo": return derived((ctx.presentYear ?? 2026) - r.year, [r.memoryId + ".capturedAt"]);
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
