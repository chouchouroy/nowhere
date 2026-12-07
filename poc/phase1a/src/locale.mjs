export function canonicalFingerprint(pkg) {
  return JSON.stringify({
    chapters: (pkg.chapters || []).map((chapter) => ({
      id: chapter.id,
      scenes: (chapter.scenes || []).map((scene) => ({
        id: scene.id,
        memoryIds: scene.memoryIds || [],
        nextSceneId: scene.nextSceneId || null,
        choices: (scene.choices || []).map((choice) => ({
          id: choice.id,
          nextSceneId: choice.nextSceneId || null,
          effectKind: choice.effectKind || null,
        })),
      })),
    })),
    timeline: (pkg.timeline || []).map((event) => ({
      id: event.id,
      year: event.year,
      age: event.age,
      kind: event.kind,
      memoryIds: event.memoryIds || [],
    })),
    foreshadowing: (pkg.foreshadowing || []).map((item) => ({
      id: item.id,
      plantSceneId: item.plantSceneId,
      payoffSceneId: item.payoffSceneId,
      status: item.status,
    })),
    unlock: pkg.hidden?.unlock || null,
    titleDevice: pkg.ending?.titleDevice || null,
    credits: pkg.ending?.creditMemoryIds || [],
  });
}

export function attachKoreanDisplay(pkg, localized) {
  const before = canonicalFingerprint(pkg);
  const next = structuredClone(pkg);
  next.workingLocale = next.workingLocale || "en";
  next.displayLocale = "ko";
  next.display = { ...(next.display || {}), ko: localized };
  const after = canonicalFingerprint(next);
  return { pkg: next, unchanged: before === after };
}

export function missingDisplayIds(pkg, localized) {
  const missing = [];
  if (!localized?.prologue) missing.push("prologue");
  if (!localized?.ending) missing.push("ending");
  for (const chapter of pkg.chapters || []) {
    for (const scene of chapter.scenes || []) {
      if (!localized?.scenes?.[scene.id]?.prose) missing.push(scene.id);
      for (const choice of scene.choices || []) {
        if (!localized?.choices?.[choice.id]?.text) missing.push(choice.id);
      }
    }
  }
  for (const scene of pkg.hidden?.scenes || []) {
    if (!localized?.scenes?.[scene.id]?.prose) missing.push(scene.id);
  }
  return missing;
}
