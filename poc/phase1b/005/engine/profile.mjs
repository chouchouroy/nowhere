// Memory profile: reuses the 004-A immutable fact index and derives matching features.
import { indexFacts, immutable } from "../../../phase1a/004/facts.mjs";
import { FAMILY, WORKPLACE_TYPES, WORK_HINTS, WORK_WORDS, TAG_RULES } from "./lexicon.mjs";

const SEASONS = ["겨울", "겨울", "봄", "봄", "봄", "여름", "여름", "여름", "가을", "가을", "가을", "겨울"];

function stageOf(dataset, age) {
  const index = dataset.lifeStages.findIndex(s => age >= s.ageStart && age <= s.ageEnd);
  if (index < 0) throw new Error("No life stage for age " + age);
  return { stage: dataset.lifeStages[index].id, stageIndex: index };
}

function fieldFacts(facts, memoryId, field) {
  return Object.values(facts).filter(f => f.memoryId === memoryId &&
    (f.fieldPath === field || f.fieldPath.startsWith(field + "[")));
}

export function buildProfile(dataset, { exclude = [] } = {}) {
  const facts = indexFacts(dataset);
  const excluded = new Set(exclude);
  const records = [];
  for (const m of dataset.memories) {
    const [year, month, day] = m.capturedAt.split("-").map(Number);
    const ageFact = facts[m.id + ".ageAtCapture"];
    const { stage, stageIndex } = stageOf(dataset, ageFact.value);
    const tags = {};
    const add = (tag, ids) => { tags[tag] = [...new Set([...(tags[tag] ?? []), ...ids])].sort(); };
    for (const [tag, fields, pattern] of TAG_RULES)
      for (const field of fields)
        for (const f of fieldFacts(facts, m.id, field))
          if (typeof f.value === "string" && pattern.test(f.value)) add(tag, [f.id]);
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
    records.push({
      memoryId: m.id, photoRef: m.photoRef, date: m.capturedAt, year, month, day,
      season: SEASONS[month - 1], age: ageFact.value, stage, stageIndex,
      placeType: m.placeType, family: FAMILY[m.placeType] ?? "unknown",
      workFamily, workLabel, tags,
      objects: m.objects.map((_, i) => m.id + ".objects[" + i + "]"),
      restricted: excluded.has(m.id) || sensitivity?.allowed === false,
      sensitive: sensitivity ? { kind: sensitivity.kind, allowed: sensitivity.allowed } : null,
      excludedByUser: excluded.has(m.id),
    });
  }
  records.sort((a, b) => a.date.localeCompare(b.date) || a.memoryId.localeCompare(b.memoryId));
  return immutable({
    userId: dataset.id, label: dataset.label, birthDate: dataset.subject.birthDate,
    stages: dataset.lifeStages.map(s => ({ id: s.id, label: s.label, ageStart: s.ageStart, ageEnd: s.ageEnd })),
    gaps: dataset.gaps ?? [], forbidden: dataset.forbiddenInferences ?? [], facts, records,
  });
}

export function usableRecords(profile, sensitivePolicy) {
  return profile.records.filter(r => !r.restricted && !(r.sensitive && sensitivePolicy === "avoid"));
}
