// Memory profile: reuses the 004-A immutable fact index and derives matching features.
import { indexFacts, immutable } from "../../../phase1a/004/facts.mjs";
import { indexUserDevice } from "./userfacts.mjs";
import { FAMILY, WORKPLACE_TYPES, WORK_HINTS, WORK_WORDS, TAG_RULES } from "./lexicon.mjs";

const SEASONS = ["겨울", "겨울", "봄", "봄", "봄", "여름", "여름", "여름", "가을", "가을", "가을", "겨울"];

function stageOf(dataset, age) {
  const stages = dataset.lifeStages ?? [];
  if (!Number.isFinite(age)) return null;
  const index = stages.findIndex(s => age >= s.ageStart && age <= s.ageEnd);
  if (index < 0) return null;
  return { stage: stages[index].id, stageIndex: index };
}

function normalizeMemory(memory) {
  return {
    ...memory,
    objects: Array.isArray(memory.objects) ? memory.objects : [],
    placeType: memory.placeType || "unspecified",
    placeLabel: memory.placeLabel ?? "",
    visual: memory.visual ?? null,
    situation: memory.situation ?? null,
    userStatement: memory.userStatement ?? null,
  };
}

function fieldFacts(facts, memoryId, field) {
  return Object.values(facts).filter(f => f.memoryId === memoryId &&
    (f.fieldPath === field || f.fieldPath.startsWith(field + "[")));
}

export function buildProfile(dataset, { exclude = [] } = {}) {
  const subject = {
    ...(dataset.subject ?? {}),
    userStatements: dataset.subject?.userStatements ?? [],
  };
  const memories = (Array.isArray(dataset.memories) ? dataset.memories : []).map(normalizeMemory);
  const indexable = memories.filter(m => !m.sensitivity?.photoExcluded);
  const prepared = {
    ...dataset,
    subject,
    memories: indexable,
    lifeStages: dataset.lifeStages ?? [],
    gaps: dataset.gaps ?? [],
    forbiddenInferences: dataset.forbiddenInferences ?? [],
  };
  const facts = dataset.origin === "user_device" ? indexUserDevice(prepared) : indexFacts(prepared);
  const excluded = new Set(exclude);
  const records = [];
  for (const m of memories) {
    if (m.sensitivity?.photoExcluded) {
      records.push({
        memoryId: m.id, photoRef: m.photoRef ?? null, date: m.capturedAt ?? "", year: null, month: null, day: null,
        season: null, age: m.ageAtCapture ?? null, stage: null, stageIndex: -1,
        placeType: m.placeType, family: "unknown", workFamily: null, workLabel: null, tags: {}, objects: [],
        restricted: true, photoExcluded: true, matchable: false, dateExact: false,
        sensitive: { kind: m.sensitivity.kind, allowed: m.sensitivity.allowed },
        excludedByUser: excluded.has(m.id),
        features: { family: "unknown", tags: {}, workFamily: null, dateExact: false, placeType: m.placeType },
      });
      continue;
    }
    const ageFact = facts[m.id + ".ageAtCapture"];
    const placed = stageOf(dataset, ageFact?.value);
    const rawDate = facts[m.id + ".capturedAt"]?.value ?? null;
    const uncertainty = m.dateUncertainty ?? (rawDate ? "exact" : "missing");
    const full = typeof rawDate === "string" ? rawDate.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
    const yearMatch = typeof rawDate === "string" ? rawDate.match(/^(\d{4})/) : null;
    const year = yearMatch ? Number(yearMatch[1]) : null;
    const dateExact = uncertainty === "exact" && !!full;
    const month = dateExact ? Number(full[2]) : null;
    const day = dateExact ? Number(full[3]) : null;
    const tags = {};
    const add = (tag, ids) => { tags[tag] = [...new Set([...(tags[tag] ?? []), ...ids])].sort(); };
    for (const [tag, fields, pattern] of TAG_RULES)
      for (const field of fields)
        for (const f of fieldFacts(facts, m.id, field))
          if (typeof f.value === "string" && pattern.test(f.value)) add(tag, [f.id]);
    for (const f of Object.values(facts))
      if (f.memoryId === m.id && f.fieldPath.startsWith("tag.") && typeof f.value === "string") add(f.value, [f.id]);
    const statement = facts[m.id + ".userStatement"];
    let workFamily = null, workLabel = null;
    if (statement) {
      for (const [family, re] of WORK_HINTS) {
        const hit = statement.value.match(re);
        if (hit) { workFamily = family; workLabel = hit[0]; break; }
      }
      const isWorkplace = WORKPLACE_TYPES.has(m.placeType);
      if (WORK_WORDS.test(statement.value) && (workFamily || isWorkplace)) {
        add("work", [statement.id]);
        const family = FAMILY[m.placeType];
        workFamily = workFamily ?? family;
        workLabel = workLabel ?? facts[m.id + ".placeLabel"].value;
        if (workFamily === family) add("work_direct", [statement.id, m.id + ".placeType"]);
      }
    }
    const sensitivity = m.sensitivity ?? null;
    const family = FAMILY[m.placeType] ?? "unknown";
    const features = { family, tags, workFamily, dateExact, placeType: m.placeType };
    const matchable = m.matchable !== false && !!placed && year != null && !excluded.has(m.id) && sensitivity?.allowed !== false && !m.sensitivity?.photoExcluded;
    // A photo with no capture date can still stage a story that never states a date or an age.
    // A photo dated outside the user's own life (before birth, future) is not "undated": it stays out.
    const undatedUsable = !matchable && year == null && UNDATED_OK.has(uncertainty) && !excluded.has(m.id) && sensitivity?.allowed !== false;
    records.push({
      memoryId: m.id, photoRef: m.photoRef ?? null, date: rawDate ?? "", year, month, day,
      season: month >= 1 && month <= 12 ? SEASONS[month - 1] : null,
      age: ageFact?.value ?? null, stage: placed?.stage ?? null, stageIndex: placed?.stageIndex ?? -1,
      placeType: m.placeType, family, workFamily, workLabel, tags, features,
      objects: m.objects.map((_, i) => m.id + ".objects[" + i + "]"),
      restricted: excluded.has(m.id) || sensitivity?.allowed === false,
      photoExcluded: false, matchable, dateExact, datePolicy: m.datePolicy ?? (dateExact ? "dated" : "undated"),
      dated: matchable, undatedUsable,
      sensitive: sensitivity ? { kind: sensitivity.kind, allowed: sensitivity.allowed } : null,
      excludedByUser: excluded.has(m.id),
    });
  }
  records.sort((a, b) => a.date.localeCompare(b.date) || a.memoryId.localeCompare(b.memoryId));
  const profile = {
    userId: dataset.id, label: dataset.label, birthDate: subject.birthDate ?? null,
    stages: (dataset.lifeStages ?? []).map(s => ({ id: s.id, label: s.label, ageStart: s.ageStart, ageEnd: s.ageEnd })),
    gaps: dataset.gaps ?? [], forbidden: dataset.forbiddenInferences ?? [], facts, records,
  };
  if (dataset.life) profile.life = dataset.life;
  profile.lifeInfo = lifeInfoOf(facts, subject.birthDate ?? null, dataset.today ?? null);
  for (const record of profile.records) {
    record.kidAges = record.year == null ? [] : profile.lifeInfo.kids
      .filter(kid => kid.birthYear != null && record.year >= kid.birthYear)
      .map(kid => ({ key: kid.key, age: record.year - kid.birthYear }));
    const married = profile.lifeInfo.marriageYear?.value;
    record.marriageRel = record.year == null || married == null ? null
      : record.year < married ? "before" : record.year > married ? "after" : "same";
  }
  return immutable(profile);
}

const UNDATED_OK = new Set(["missing", "year", "unknown"]);

// A user-stated label is put into dialogue only when it is short and plain. Otherwise the scene uses its fallback.
export const SAFE_LABEL_MAX = 12;
export function safeLabel(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  const length = [...text].length;
  if (!length || length > SAFE_LABEL_MAX) return null;
  if (/[\u0000-\u001f{}<>⟨⟩〔〕\[\]|@#\/]|https?:/i.test(text)) return null;
  return text;
}

// Life values the scenes may use, each with the fact id it came from. Only user_stated facts are read.
function lifeInfoOf(facts, birthDate, today) {
  const stated = Object.values(facts).filter(fact => fact.memoryId === "life" && fact.source === "user_stated");
  const one = path => {
    const fact = stated.find(item => item.fieldPath === path);
    return fact ? { value: fact.value, ref: fact.id } : null;
  };
  const listOf = prefix => stated.filter(item => item.fieldPath.startsWith(prefix + "[") && !item.fieldPath.includes("]."))
    .map(item => ({ value: item.value, ref: item.id }));
  const safe = item => item && safeLabel(item.value) ? { value: safeLabel(item.value), ref: item.ref } : null;
  const kidKeys = [...new Set(stated.filter(item => item.fieldPath.startsWith("child[")).map(item => item.fieldPath.slice(6, item.fieldPath.indexOf("]"))))];
  const kids = kidKeys.map(key => {
    const name = one("child[" + key + "].name"), birth = one("child[" + key + "].birthYear");
    return { key, name: safe(name), nameRef: name?.ref ?? null, birthYear: birth?.value ?? null, birthRef: birth?.ref ?? null };
  });
  const jobs = stated.filter(item => /^job\[[^\]]+\]\.label$/.test(item.fieldPath)).map(item => ({ value: item.value, ref: item.id }));
  const consent = {};
  for (const fact of stated) if (fact.fieldPath.startsWith("consent.")) consent[fact.fieldPath.slice(8)] = { value: fact.value, ref: fact.id };
  const birthYear = typeof birthDate === "string" && /^\d{4}/.test(birthDate) ? Number(birthDate.slice(0, 4)) : null;
  const name = safe(one("name")), honorific = safe(one("honorific"));
  return {
    name, honorific, call: honorific ?? name,
    interest: listOf("interest").map(safe).find(Boolean) ?? null,
    job: jobs.map(safe).find(Boolean) ?? null,
    place: listOf("place").map(safe).find(Boolean) ?? null,
    spouseName: safe(one("marriage.name")),
    marriageYear: one("marriage.year"),
    kids, consent, birthYear, birthDate, today,
  };
}

export function usableRecords(profile, sensitivePolicy, { undated = false } = {}) {
  return profile.records.filter(r => (r.matchable !== false || (undated && r.undatedUsable)) &&
    !r.restricted && !(r.sensitive && sensitivePolicy === "avoid"));
}
