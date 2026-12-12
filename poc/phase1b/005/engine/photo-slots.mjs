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
  if (pending.revision != null && incoming.revision != null && incoming.revision !== pending.revision) return { ok: false, reason: "stale_revision" };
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

const CONFIRM_VALUES = {
  "q.hw": ["byMe", "together", "byOther"],
  "q.shooter": ["other", "self", "unknown"],
  "q.album": ["few", "many", "uncounted"],
  "q.face": ["lensSmile", "smileAway", "lensSerious", "other"],
  "q.ct": ["me", "notMe"],
  "q.shooter2": ["father", "mother", "family", "studio", "unknown", "undisclosed"],
};

export function confirmationComplete(slot, binding, context = {}) {
  if (!slot || !binding) return false;
  if (binding.status === "skipped" && !slot.required) return true;
  if (binding.status !== "bound" || !binding.photoId) return false;
  const childCount = context.childCount ?? 1;
  const needed = requiredConfirmations(slot, { hw: binding.confirmation?.["q.hw"], childCount });
  const answers = binding.confirmation ?? {};
  if (!needed.every(id => answers[id] != null && answers[id] !== "")) return false;
  for (const id of needed) {
    const allowed = CONFIRM_VALUES[id];
    if (allowed && !allowed.includes(answers[id])) return false;
    if (id === "q.childrenInPhoto") {
      if (answers[id] === "unknown") return false;
      const ids = String(answers[id]).split(",").filter(Boolean);
      if (!ids.length) return false;
    }
  }
  if (slot.id === "slot.homework" && answers["q.hw"] === "together") {
    if (!["yes", "no", "unknown"].includes(answers.togetherBoth)) return false;
  }
  if (slot.childBinding === "focus" && childCount > 1 && !focusChildInPhoto(binding, context.focusChildId, childCount)) return false;
  return true;
}

export function acceptPackageWrite(stored, expectedRevision) {
  const current = Number(stored?.revision ?? stored?.pkg?.revision ?? 0);
  if (stored && expectedRevision != null && current !== Number(expectedRevision)) return { ok: false, reason: "stale_revision", revision: current };
  if (!stored && expectedRevision != null && Number(expectedRevision) !== 0) return { ok: false, reason: "stale_revision", revision: 0 };
  return { ok: true, revision: current + 1 };
}

export function focusChildInPhoto(binding, focusChildId, childCount) {
  if (childCount <= 1) return true;
  const ids = binding?.childIds ?? [];
  if (binding?.confirmation?.["q.childrenInPhoto"] === "unknown") return false;
  return ids.includes(focusChildId);
}

export function storyFirstGateDecision(row, photosPresent) {
  if (!row || typeof row !== "object") return "absent";
  const pkg = row.pkg ?? row;
  if ((row.schemaKind && row.schemaKind !== "story-first") && pkg.schemaKind !== "story-first") return "corrupt";
  if (pkg.schemaKind && pkg.schemaKind !== "story-first") return "corrupt";
  if (pkg.engineVersion && pkg.engineVersion !== "sf-0.1.0") return "corrupt";
  if (!Array.isArray(pkg.slots) || !Array.isArray(pkg.slotBindings ?? row.slotBindings)) return "corrupt";
  const slots = pkg.slots ?? [];
  const bindings = pkg.slotBindings ?? row.slotBindings ?? [];
  const reached = pkg.reachedSlots ?? [];
  const present = photosPresent instanceof Set ? photosPresent : new Set(photosPresent ?? []);
  const known = new Set(slots.map(item => item.id));
  for (const binding of bindings) {
    if (binding?.slotId && !known.has(binding.slotId)) return "corrupt";
    if (binding?.photoId && binding.status === "bound" && !present.has(binding.photoId)) return "absent";
  }
  let waiting = false;
  for (const slotId of reached) {
    const slot = slots.find(item => item.id === slotId);
    if (!slot) return "corrupt";
    if (!slot.required || slot.reuseOf || slot.held) continue;
    const binding = bindings.find(item => item.slotId === slotId);
    if (binding?.status === "skipped") return "corrupt";
    if (!binding || binding.status === "unbound" || binding.status === "paused" || binding.status === "failed" || !binding.photoId) {
      waiting = true;
      continue;
    }
    if (binding.status !== "bound") return "corrupt";
    if (!present.has(binding.photoId)) return "absent";
  }
  return waiting ? "waiting" : "ok";
}

export function completeGate(pkg, photosPresent) {
  const present = photosPresent instanceof Set ? photosPresent : new Set(photosPresent ?? []);
  if (!pkg || pkg.schemaKind !== "story-first") return { ok: false, reason: "schema" };
  if (pkg.engineVersion !== "sf-0.1.0") return { ok: false, reason: "engine" };
  if (!Array.isArray(pkg.slots) || !Array.isArray(pkg.slotBindings)) return { ok: false, reason: "corrupt" };
  const sceneId = pkg.progress?.sceneId;
  if (sceneId !== "E1" && sceneId !== "done") return { ok: false, reason: "not_ended" };
  const bindings = pkg.slotBindings ?? [];
  const known = new Set(pkg.slots.map(item => item.id));
  for (const binding of bindings) {
    if (binding?.slotId && !known.has(binding.slotId)) return { ok: false, reason: "bad_slot", slotId: binding.slotId };
  }
  const bound = bindings.filter(item => item.status === "bound" && item.photoId);
  if (!bound.length) return { ok: false, reason: "photo_required" };
  if (pkg.synthetic && !pkg.devFixture) return { ok: false, reason: "synthetic_forbidden" };
  const context = { childCount: pkg.childCount ?? 1, focusChildId: pkg.focusChildId };
  for (const slot of pkg.slots) {
    if (!slot?.required || slot.reuseOf || slot.held) continue;
    const binding = bindings.find(item => item.slotId === slot.id);
    if (!binding || binding.status !== "bound" || !binding.photoId) return { ok: false, reason: "required_unbound", slotId: slot.id };
    if (!confirmationComplete(slot, binding, context)) return { ok: false, reason: "confirmation", slotId: slot.id };
    if (!present.has(binding.photoId)) return { ok: false, reason: "photo_missing", slotId: slot.id };
  }
  for (const item of bound) {
    if (!present.has(item.photoId)) return { ok: false, reason: "photo_missing", slotId: item.slotId };
    const slot = pkg.slots.find(entry => entry.id === item.slotId);
    if (slot && !slot.reuseOf && item.status === "bound" && !confirmationComplete(slot, item, context) && slot.confirm?.length) {
      return { ok: false, reason: "confirmation", slotId: item.slotId };
    }
  }
  return { ok: true };
}
