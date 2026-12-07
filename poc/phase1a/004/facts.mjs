export function immutable(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.values(value).forEach(immutable);
    Object.freeze(value);
  }
  return value;
}

export function indexFacts(dataset) {
  if (dataset.synthetic !== true) throw new Error("Synthetic inputs only");
  const facts = {};
  function add(record, fieldPath, value, source) {
    if (value == null) return;
    const id = record.id + "." + fieldPath;
    if (Object.hasOwn(facts, id)) throw new Error("Duplicate fact " + id);
    facts[id] = { id, memoryId: record.id, fieldPath, value, source,
      confidence: record.confidence ?? null, dateUncertainty: record.dateUncertainty ?? null,
      policy: structuredClone(record.sensitivity ?? {}), photoRef: record.photoRef ?? null };
  }
  dataset.subject.userStatements.forEach((s,i) => add({id:"subject"}, "userStatements["+i+"]", s, "user_stated"));
  for (const m of dataset.memories) {
    if (m.sensitivity?.photoExcluded) continue;
    add(m, "capturedAt", m.capturedAt, "photo_metadata");
    add(m, "ageAtCapture", m.ageAtCapture, "derived");
    add(m, "placeType", m.placeType, "record_category");
    add(m, "placeLabel", m.placeLabel, "record_label");
    add(m, "visual", m.visual, "visual_observation");
    add(m, "situation", m.situation, "interpretation");
    add(m, "userStatement", m.userStatement, "user_stated");
    m.objects.forEach((object,i) => add(m, "objects["+i+"]", object, "visual_observation"));
  }
  return immutable(facts);
}

// Tags describe affordances for fiction. They never assert an unrecorded meeting or identity.
const evidenceFamilies = [
  ["credential", /스티커|손목띠|회원증|조끼|승차권|대출 카드/],
  ["medium", /전단지|대본|도장|카드|시간표|레코드|승차권|종이 조각/],
  ["sound", /이어폰|헤드폰|음반|레코드/],
  ["work", /근무|실습|일하기|일한다|자원봉사/],
];

export function relations(facts) {
  const list = Object.values(facts);
  const pairs = [];
  function match(kind, left, right) {
    if (left.memoryId === right.memoryId) return;
    const ids = [left.id,right.id].sort();
    pairs.push({key: kind + "/" + ids.join("+"), kind, factIds: ids});
  }
  const places = list.filter(f => f.fieldPath === "placeType" && f.value !== "unspecified");
  for (const [i,a] of places.entries()) for (const b of places.slice(i+1))
    if (a.value === b.value) match("revisit",a,b);
  for (const [kind,re] of evidenceFamilies) {
    const eligible = list.filter(f => f.memoryId !== "subject" &&
      (f.fieldPath.startsWith("objects[") || f.fieldPath === "userStatement") && re.test(f.value));
    for (const [i,a] of eligible.entries()) for (const b of eligible.slice(i+1)) match(kind,a,b);
  }
  return immutable(pairs);
}

export function anchorMenu(facts) {
  const all = relations(facts);
  const stageOf = id => Math.floor(facts[facts[id].memoryId+".ageAtCapture"].value / 10);
  const crossStage = all.filter(a => stageOf(a.factIds[0]) !== stageOf(a.factIds[1]));
  return immutable([...new Set(crossStage.map(a => a.kind))].map(kind => crossStage.find(a => a.kind === kind)));
}
