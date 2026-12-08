// Real-device facts. Model output stays a model estimate and is not labeled as a visual observation.
import { immutable } from "../../../phase1a/004/facts.mjs";

export function indexUserDevice(dataset) {
  const facts = {};
  function add(record, fieldPath, value, source) {
    if (value == null || value === "") return;
    const id = record.id + "." + fieldPath;
    if (Object.hasOwn(facts, id)) throw new Error("Duplicate fact " + id);
    facts[id] = { id, memoryId: record.id, fieldPath, value, source,
      confidence: record.confidence ?? null, dateUncertainty: record.dateUncertainty ?? null,
      confirmed: source === "user_stated" || source === "user_confirmed",
      policy: structuredClone(record.sensitivity ?? {}), photoRef: record.photoRef ?? null };
  }
  (dataset.subject?.userStatements ?? []).forEach((statement, index) => add({ id: "subject" }, "userStatements[" + index + "]", statement, "user_stated"));
  for (const statement of dataset.lifeStatements ?? []) add({ id: "life" }, statement.field, statement.value, statement.source ?? "user_stated");
  for (const memory of dataset.memories ?? []) {
    if (memory.sensitivity?.photoExcluded) continue;
    const source = memory.fieldSources ?? {};
    add(memory, "capturedAt", memory.capturedAt, source.capturedAt ?? "unknown");
    add(memory, "ageAtCapture", memory.ageAtCapture, "derived");
    add(memory, "placeType", memory.placeType, source.placeType ?? "model_estimate");
    add(memory, "placeLabel", memory.placeLabel, source.placeLabel ?? source.placeType ?? "model_estimate");
    add(memory, "visual", memory.visual, source.visual ?? "model_estimate");
    add(memory, "situation", memory.situation, source.situation ?? "model_estimate");
    add(memory, "userStatement", memory.userStatement, "user_stated");
    (memory.objects ?? []).forEach((object, index) => {
      const value = object && typeof object === "object" ? object.value : object;
      const objectSource = object && typeof object === "object" ? object.source : (source.objects ?? "model_estimate");
      add(memory, "objects[" + index + "]", value, objectSource);
    });
    for (const tag of memory.explicitTags ?? []) add(memory, "tag." + tag, tag, memory.tagSources?.[tag] ?? source.tags ?? "model_estimate");
  }
  return immutable(facts);
}
