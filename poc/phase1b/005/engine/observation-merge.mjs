// A new model version may replace estimates the user never confirmed.
// A confirmed place, a confirmed tag or object, a dismissal, a note, and exclusion stay.

export function mergeObservation(existing, fresh) {
  if (!existing) return fresh;
  if (existing.modelVersion && fresh?.modelVersion && existing.modelVersion === fresh.modelVersion) return existing;
  const dismissedTags = [...new Set((existing.dismissedTags ?? []).filter(tag => typeof tag === "string"))];
  const dismissedObjects = [...new Set((existing.dismissedObjects ?? []).filter(value => typeof value === "string"))];
  const placeLocked = existing.placeSource === "user_confirmed";
  const userTags = (existing.tags ?? []).filter(tag => tag?.source === "user_confirmed" && !dismissedTags.includes(tag.tag));
  const userTagIds = new Set(userTags.map(tag => tag.tag));
  const modelTags = (fresh?.tags ?? []).filter(tag => tag && !userTagIds.has(tag.tag) && !dismissedTags.includes(tag.tag));
  const userObjects = (existing.objects ?? []).filter(item => item?.source === "user_confirmed" && !dismissedObjects.includes(item.value));
  const userObjectValues = new Set(userObjects.map(item => item.value));
  const modelObjects = (fresh?.objects ?? []).filter(item => item && item.source !== "user_confirmed" && !userObjectValues.has(item.value) && !dismissedObjects.includes(item.value));
  const note = typeof existing.note === "string" && existing.note.trim() ? existing.note : (fresh?.note ?? "");
  return {
    ...fresh,
    placeType: placeLocked ? existing.placeType : fresh?.placeType,
    placeLabel: placeLocked ? existing.placeLabel : fresh?.placeLabel,
    placeSource: placeLocked ? "user_confirmed" : fresh?.placeSource,
    decided: placeLocked ? existing.decided : fresh?.decided,
    tags: [...userTags, ...modelTags],
    objects: [...userObjects, ...modelObjects],
    note,
    excluded: existing.excluded === true,
    dismissedTags,
    dismissedObjects,
    modelVersion: fresh?.modelVersion,
  };
}
