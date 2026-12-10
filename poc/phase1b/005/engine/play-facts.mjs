// Fields a new story may treat as fact when no image model runs.
// A stored model estimate is kept out of the next assembly and out of the confirmation screen.

export const DEFAULT_REVIEW_LIMIT = 3;

export function playableEdit(edit) {
  const placeConfirmed = edit?.placeSource === "user_confirmed" && edit.placeType && edit.placeType !== "unspecified";
  const tags = (edit?.tags ?? []).filter(tag => tag && tag.source === "user_confirmed" && typeof tag.tag === "string" && tag.tag);
  const objects = (edit?.objects ?? []).filter(item => item && item.source === "user_confirmed" && typeof item.value === "string" && item.value);
  return {
    placeType: placeConfirmed ? edit.placeType : "unspecified",
    placeLabel: placeConfirmed ? (edit.placeLabel || "미분류") : "미분류",
    placeSource: placeConfirmed ? "user_confirmed" : "unknown",
    tags,
    objects,
    note: typeof edit?.note === "string" ? edit.note : "",
    excluded: Boolean(edit?.excluded),
    decided: false,
    dismissedTags: Array.isArray(edit?.dismissedTags) ? edit.dismissedTags.filter(tag => typeof tag === "string") : [],
    dismissedObjects: Array.isArray(edit?.dismissedObjects) ? edit.dismissedObjects.filter(value => typeof value === "string") : [],
  };
}

// Photos passed to datasetFrom. Unconfirmed place, tags, and objects become unknown.
export function photoForAssembly(photo, edit) {
  const facts = playableEdit(edit);
  return {
    ...photo,
    placeType: facts.placeType,
    placeLabel: facts.placeLabel,
    placeSource: facts.placeSource,
    placeConfirmed: facts.placeSource === "user_confirmed",
    explicitTags: facts.tags.map(tag => tag.tag),
    tagsConfirmed: facts.tags.length > 0,
    objects: facts.objects,
    userStatement: facts.note || null,
    excluded: facts.excluded || photo.excluded,
    visual: facts.placeSource === "user_confirmed" ? facts.placeLabel : "확인되지 않은 장면",
    situation: null,
    situationSource: "unknown",
  };
}
