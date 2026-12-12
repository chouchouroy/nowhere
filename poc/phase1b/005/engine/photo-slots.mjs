// Story-first photo slot contracts. Photos are user-selected. Faces are never identified.

export const SLOT_STATUSES = Object.freeze(["unbound", "bound", "skipped", "paused", "failed"]);

export const PHOTO_SLOTS_013SF = Object.freeze([
  {
    id: "slot.homework", storyId: "ms-013sf", sceneId: "S1", purpose: "homework", subject: "child",
    childBinding: "focus", required: true, minCount: 1, maxCount: 1, reuseOf: null,
    confirm: ["q.hw", "q.shooter", "q.album", "q.face", "q.childrenInPhoto"],
    laterConfirm: ["q.trace", "q.place", "q.call", "q.back"],
    branches: ["familyTogether", "childOnly", "hardToFind", "pickAgain"],
    derivatives: ["phoneScreen", "monitor", "printFrame", "focus", "viewfinder", "grade", "none"],
    finale: true, freezeAt: "S1-end", perspectives: ["P", "GEN"],
  },
  {
    id: "slot.print", storyId: "ms-013sf", sceneId: "S3", purpose: "print", subject: "child",
    childBinding: "focus", required: false, minCount: 0, maxCount: 1, reuseOf: "slot.homework",
    confirm: [], branches: [], derivatives: ["printFrame", "monitor"], finale: false, perspectives: ["P", "GEN"],
  },
  {
    id: "slot.memory", storyId: "ms-013sf", sceneId: "S4", purpose: "memory", subject: "child",
    childBinding: "focus", required: false, minCount: 0, maxCount: 1, reuseOf: "slot.homework",
    confirm: [], branches: [], derivatives: ["focus", "viewfinder"], finale: false, perspectives: ["P", "GEN"],
  },
  {
    id: "slot.exhibit", storyId: "ms-013sf", sceneId: "S7", purpose: "exhibit", subject: "child",
    childBinding: "focus", required: false, minCount: 0, maxCount: 1, reuseOf: "slot.homework",
    confirm: [], branches: [], derivatives: ["printFrame"], finale: false, perspectives: ["P", "GEN"],
  },
  {
    id: "slot.credit", storyId: "ms-013sf", sceneId: "E1", purpose: "credit", subject: "child",
    childBinding: "focus", required: false, minCount: 0, maxCount: 1, reuseOf: "slot.homework",
    confirm: [], branches: [], derivatives: ["none"], finale: true, perspectives: ["P", "GEN"],
  },
  {
    id: "slot.childTook", storyId: "ms-013sf", sceneId: "S8", purpose: "takenByChild", subject: "self",
    childBinding: "any", required: false, minCount: 0, maxCount: 1, reuseOf: null,
    confirm: ["q.ct", "q.tookBy"], branches: ["skippedOptional", "pickAgain"],
    derivatives: ["phoneScreen", "none"], finale: true, freezeAt: "S8-childTook", perspectives: ["P", "GEN"],
  },
  {
    id: "slot.childhood", storyId: "ms-013sf", sceneId: "S8", purpose: "childhood", subject: "self",
    childBinding: null, required: false, minCount: 0, maxCount: 1, reuseOf: null,
    confirm: ["q.shooter2"], branches: ["skippedOptional", "elsewhere"],
    derivatives: ["sepia", "film", "viewfinder", "none"], finale: true, freezeAt: "S8-childhood",
    perspectives: ["P", "GEN"], requiresConsent: "parents", offerPickFirst: true,
  },
  {
    id: "slot.seen", storyId: "ms-013sf", sceneId: "S8-C", purpose: "memory", subject: "self",
    childBinding: null, required: true, minCount: 1, maxCount: 1, reuseOf: null,
    confirm: ["q.seenKind", "q.shooter2"], branches: ["pickAgain", "captureNow"],
    derivatives: ["sepia", "film", "grade", "none"], finale: true, freezeAt: "S8-C",
    perspectives: ["C"], held: true,
  },
]);

export function slotsForPerspective(perspective, { parentsGranted = false } = {}) {
  return PHOTO_SLOTS_013SF.filter(slot => {
    if (!slot.perspectives.includes(perspective) && !(perspective === "GEN" && slot.perspectives.includes("P"))) return false;
    if (slot.id === "slot.childhood" && !parentsGranted) return false;
    if (slot.held) return false;
    return true;
  }).map(slot => ({ ...slot }));
}

export function bindingOf(pkg, slotId) {
  return (pkg?.slotBindings ?? []).find(item => item.slotId === slotId) ?? null;
}

export function sourceBinding(pkg, slot) {
  if (!slot) return null;
  if (slot.reuseOf) return bindingOf(pkg, slot.reuseOf);
  return bindingOf(pkg, slot.id);
}

export function acceptPickResult(pending, incoming) {
  if (!pending) return { ok: false, reason: "no_request" };
  if (!incoming) return { ok: false, reason: "empty" };
  if (incoming.requestId !== pending.requestId) return { ok: false, reason: "stale_request" };
  if (incoming.epoch !== pending.epoch) return { ok: false, reason: "stale_epoch" };
  if (incoming.slotId !== pending.slotId) return { ok: false, reason: "slot_mismatch" };
  if (pending.sceneId && incoming.sceneId && incoming.sceneId !== pending.sceneId) return { ok: false, reason: "scene_mismatch" };
  if (pending.leftScene) return { ok: false, reason: "scene_left" };
  if (pending.frozen) return { ok: false, reason: "frozen" };
  if (pending.withdrawn) return { ok: false, reason: "withdrawn" };
  if (pending.applied) return { ok: false, reason: "duplicate" };
  return { ok: true };
}

export function classifyPickFailure(error) {
  const name = error && typeof error === "object" ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return { kind: "denied", distinguishable: true };
  if (name === "AbortError") return { kind: "cancelled", distinguishable: true };
  return { kind: "unselected", distinguishable: false };
}

export function requiredConfirmations(slot, { hw, childCount = 1 } = {}) {
  if (!slot) return [];
  const ids = [...(slot.confirm ?? [])];
  return ids.filter(id => {
    if (id === "q.shooter") return hw === "together";
    if (id === "q.childrenInPhoto" || id === "q.tookBy") return childCount > 1;
    if (id === "q.album" && hw === "childOnly") return true;
    return true;
  });
}

export function confirmationComplete(slot, binding, context = {}) {
  if (!slot || !binding) return false;
  if (binding.status === "skipped" && !slot.required) return true;
  if (binding.status !== "bound" || !binding.photoId) return false;
  const needed = requiredConfirmations(slot, { hw: binding.confirmation?.["q.hw"], childCount: context.childCount ?? 1 });
  return needed.every(id => binding.confirmation?.[id] != null && binding.confirmation[id] !== "");
}

export function focusChildInPhoto(binding, focusChildId, childCount) {
  if (childCount <= 1) return true;
  const ids = binding?.childIds ?? [];
  if (binding?.confirmation?.["q.childrenInPhoto"] === "unknown") return false;
  return ids.includes(focusChildId);
}

export function storyFirstGateDecision(row, photosPresent) {
  if (!row) return "absent";
  const pkg = row.pkg ?? row;
  const slots = pkg.slots ?? [];
  const bindings = pkg.slotBindings ?? row.slotBindings ?? [];
  const reached = pkg.reachedSlots ?? [];
  const present = photosPresent instanceof Set ? photosPresent : new Set(photosPresent ?? []);
  for (const slotId of reached) {
    const slot = slots.find(item => item.id === slotId);
    if (!slot?.required || slot.reuseOf) continue;
    const binding = bindings.find(item => item.slotId === slotId);
    if (!binding || binding.status !== "bound" || !binding.photoId) return "absent";
    if (!present.has(binding.photoId)) return "absent";
  }
  for (const binding of bindings) {
    if (binding?.photoId && binding.status === "bound" && !present.has(binding.photoId)) return "absent";
  }
  return "ok";
}

export function completeGate(pkg, photosPresent) {
  const present = photosPresent instanceof Set ? photosPresent : new Set(photosPresent ?? []);
  const bindings = pkg?.slotBindings ?? [];
  const bound = bindings.filter(item => item.status === "bound" && item.photoId);
  if (!bound.length) return { ok: false, reason: "photo_required" };
  if (pkg?.synthetic && !pkg?.devFixture) return { ok: false, reason: "synthetic_forbidden" };
  const slots = pkg?.slots ?? [];
  for (const slotId of pkg?.reachedSlots ?? []) {
    const slot = slots.find(item => item.id === slotId);
    if (!slot?.required || slot.reuseOf) continue;
    const binding = bindings.find(item => item.slotId === slotId);
    if (!binding || binding.status !== "bound" || !binding.photoId) return { ok: false, reason: "required_unbound", slotId };
    if (!present.has(binding.photoId)) return { ok: false, reason: "photo_missing", slotId };
  }
  for (const item of bound) {
    if (!present.has(item.photoId)) return { ok: false, reason: "photo_missing", slotId: item.slotId };
  }
  return { ok: true };
}
