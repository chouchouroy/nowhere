// Story-first selection and partial packages. Does not rewrite match, personalize, or assemble.
import { hashOf } from "./content.mjs";
import { childAgeBand, childrenAreSiblings, focusChild, lifeFactMap, normalizeLife } from "./life.mjs";
import { PHOTO_SLOTS_013SF, bindingOf, completeGate, confirmationComplete, focusChildInPhoto, slotsForPerspective } from "./photo-slots.mjs";

export const STORY_FIRST_ENGINE = "sf-0.1.0";
export const STORY_FIRST_SCHEMA = "story-first";
export const STORY_013SF_ID = "ms-013sf";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function lifeRefsFor(life, today) {
  return Object.keys(lifeFactMap(life, today)).sort();
}

export function evaluateStoryFirst(life, { today = "2026-12-12" } = {}) {
  const profile = normalizeLife(life);
  const people = profile.children?.people ?? [];
  const state = profile.children?.state;
  const childrenConsent = profile.consent?.children;
  const parentsConsent = profile.consent?.parents;
  const base = { storyId: STORY_013SF_ID, title: "사진의 반대편", storyVersion: "0.1.0" };

  if (!profile.birthDate) return { ...base, supported: false, held: false, perspective: null, reason: "profile_incomplete" };
  if (childrenConsent === "refused" || childrenConsent === "withdrawn") {
    return { ...base, supported: false, held: false, perspective: null, reason: "children_consent" };
  }
  if (childrenConsent !== "granted") {
    return { ...base, supported: false, held: false, perspective: null, reason: "children_consent" };
  }
  if (state !== "provided" || !people.length) {
    return { ...base, supported: false, held: true, perspective: "C", reason: "child_view_held" };
  }
  if (people.some(child => child.twinOrSameClass) || profile.children?.twinRelation === "yes") {
    return { ...base, supported: false, held: false, perspective: null, reason: "twins_unsupported" };
  }
  if (people.length > 1 && profile.children?.twinRelation === "unknown") {
    return { ...base, supported: false, held: false, perspective: null, reason: "twins_unconfirmed" };
  }
  const focus = focusChild(profile);
  if (people.length > 1 && !focus) {
    return { ...base, supported: false, held: false, perspective: null, reason: "focus_required" };
  }
  const child = focus ?? people[0];
  const band = childAgeBand(child, today);
  if (band === "preschool") {
    const perspective = parentsConsent === "granted" ? "GEN" : "P";
    return {
      ...base, supported: true, held: false, perspective, reason: null,
      focusChildId: child.id, childSiblings: childrenAreSiblings(profile),
      userSiblings: profile.siblings,
    };
  }
  if (band === "elementary" && (child.grade === 1 || child.grade === 2)) {
    return { ...base, supported: false, held: true, perspective: "P", reason: "elementary_held", focusChildId: child.id };
  }
  if (band === "unknown" || band === "undisclosed" || !band) {
    return { ...base, supported: false, held: false, perspective: null, reason: "age_unknown", focusChildId: child.id };
  }
  return { ...base, supported: false, held: false, perspective: null, reason: "unsupported_age", focusChildId: child.id, ageBand: band };
}

export function rankStoryFirst(stories, life, options = {}) {
  const list = Array.isArray(stories) && stories.length ? stories : [{ id: STORY_013SF_ID }];
  const ranked = [];
  for (const story of list) {
    if (story?.id && story.id !== STORY_013SF_ID && story.storyId !== STORY_013SF_ID) continue;
    const result = evaluateStoryFirst(life, options);
    if (result.supported) ranked.push({ ...result, story });
  }
  return ranked;
}

export function noSuitableWork(life, options = {}) {
  const result = evaluateStoryFirst(life, options);
  return result.supported ? null : result;
}

export function assemblePartial({ life, match, today = "2026-12-12", packageId, devFixture = false } = {}) {
  const profile = normalizeLife(life);
  const decision = match ?? evaluateStoryFirst(profile, { today });
  const perspective = decision.perspective ?? "P";
  const parentsGranted = profile.consent?.parents === "granted";
  const slots = slotsForPerspective(perspective === "GEN" ? "GEN" : perspective, { parentsGranted });
  const createdAt = today;
  const id = packageId ?? hashOf({ storyId: STORY_013SF_ID, lifeId: profile.id, createdAt, perspective });
  const slotBindings = slots.filter(slot => !slot.reuseOf).map(slot => ({
    slotId: slot.id, photoId: null, childIds: [], confirmation: {}, laterConfirmations: {},
    source: null, boundAtScene: null, frozen: false, status: "unbound", derivativeShown: "none",
  }));
  const pkg = {
    schemaKind: STORY_FIRST_SCHEMA,
    schemaVersion: 1,
    storyId: STORY_013SF_ID,
    storyVersion: "0.1.0",
    engineVersion: STORY_FIRST_ENGINE,
    perspective,
    focusChildId: decision.focusChildId ?? focusChild(profile)?.id ?? null,
    slots,
    slotBindings,
    reachedSlots: [],
    playedSceneIds: [],
    frozenScenes: {},
    frozenSlots: [],
    flags: {},
    storyInputs: {},
    appliedRequestIds: [],
    childCount: (profile.children?.people ?? []).length,
    revision: 0,
    progress: { sceneId: "start", page: 0, paused: false, completed: false, mode: "dialogue" },
    lifeRefs: lifeRefsFor(profile, today),
    records: [],
    hash: "",
    synthetic: false,
    devFixture: Boolean(devFixture),
    createdAt,
    packageId: id,
  };
  pkg.hash = hashOf({ schemaKind: pkg.schemaKind, storyId: pkg.storyId, packageId: id, createdAt });
  return {
    hash: pkg.hash,
    schemaKind: STORY_FIRST_SCHEMA,
    storyId: pkg.storyId,
    storyVersion: pkg.storyVersion,
    engineVersion: pkg.engineVersion,
    pkg,
    boundPhotos: [],
    boundLife: {
      children: (profile.children?.people ?? []).map(child => child.id).filter(Boolean),
    },
    slotBindings,
    createdAt,
    packageId: id,
    revision: 0,
  };
}

export function assembleDevFixture({ life, today = "2026-12-12", packageId } = {}) {
  const profile = normalizeLife(life);
  const row = assemblePartial({
    life: profile,
    today,
    packageId,
    devFixture: true,
    match: {
      perspective: profile.consent?.parents === "granted" ? "GEN" : "P",
      focusChildId: focusChild(profile)?.id ?? profile.children?.people?.[0]?.id ?? null,
    },
  });
  row.pkg.devFixture = true;
  return row;
}

function replaceBinding(pkg, binding) {
  const next = clone(pkg);
  next.slotBindings = [...(next.slotBindings ?? []).filter(item => item.slotId !== binding.slotId), binding];
  next.boundPhotos = [...new Set(next.slotBindings.filter(item => item.photoId && item.status === "bound").map(item => item.photoId))];
  return next;
}

export function reachSlot(pkg, slotId) {
  const next = clone(pkg);
  next.reachedSlots = [...new Set([...(next.reachedSlots ?? []), slotId])];
  return next;
}

export function bindSlot(pkg, input) {
  const slot = (pkg.slots ?? PHOTO_SLOTS_013SF).find(item => item.id === input.slotId);
  if (!slot) return { ok: false, reason: "unknown_slot", pkg };
  if (slot.reuseOf) return { ok: false, reason: "reuse_slot", pkg };
  const current = bindingOf(pkg, slot.id);
  if (current?.frozen || (pkg.frozenSlots ?? []).includes(slot.id)) return { ok: false, reason: "frozen", pkg };
  if ((pkg.playedSceneIds ?? []).includes(slot.sceneId) && current?.frozen) return { ok: false, reason: "played", pkg };
  if (input.requestId && (pkg.appliedRequestIds ?? []).includes(input.requestId)) return { ok: false, reason: "duplicate", pkg };

  const childCount = input.childCount ?? 1;
  const childIds = Array.isArray(input.childIds) ? input.childIds : [];
  if (input.photoId && childCount > 1 && slot.childBinding === "focus" && !focusChildInPhoto({ childIds, confirmation: input.confirmation }, pkg.focusChildId, childCount)) {
    return { ok: false, reason: "focus_missing", pkg };
  }

  if (current?.status === "bound" && input.requestSeq != null && current.requestSeq != null && input.requestSeq < current.requestSeq) {
    return { ok: false, reason: "stale_request", pkg };
  }
  if (current?.status === "bound" && current.photoId && input.photoId && input.requestId && current.requestId && input.requestId !== current.requestId && input.replace !== true && (pkg.frozenSlots ?? []).includes(slot.id)) {
    return { ok: false, reason: "frozen", pkg };
  }

  const binding = {
    slotId: slot.id,
    photoId: input.skip ? null : input.photoId ?? null,
    childIds,
    confirmation: { ...(input.confirmation ?? {}) },
    laterConfirmations: current?.laterConfirmations ?? {},
    source: input.skip ? null : input.source ?? "picker",
    boundAtScene: input.sceneId ?? slot.sceneId,
    frozen: false,
    status: input.skip ? "skipped" : input.pause ? "paused" : input.photoId ? "bound" : "unbound",
    derivativeShown: input.derivativeShown ?? "none",
    requestId: input.requestId ?? null,
    requestSeq: input.requestSeq ?? null,
  };
  if (slot.required && binding.status === "skipped") return { ok: false, reason: "required_skip", pkg };
  if (binding.confirmation?.["q.album"] === "few" && input.autoAlbum) {
    return { ok: false, reason: "album_unconfirmed", pkg };
  }
  if (binding.status === "bound" && !confirmationComplete(slot, binding, { childCount, focusChildId: pkg.focusChildId })) {
    return { ok: false, reason: "confirmation", pkg };
  }
  if (input.source === "vault-reuse" && input.excluded) return { ok: false, reason: "excluded", pkg };

  let next = replaceBinding(pkg, binding);
  if (slot.freezeAt && slot.freezeAt !== "S1-end" && (binding.status === "bound" || binding.status === "skipped")) next = freezeSlot(next, slot.id);
  next.reachedSlots = [...new Set([...(next.reachedSlots ?? []), slot.id])];
  if (input.requestId) next.appliedRequestIds = [...new Set([...(next.appliedRequestIds ?? []), input.requestId])];
  if (input.flags) next.flags = { ...(next.flags ?? {}), ...input.flags };
  next.slotBindings = next.slotBindings;
  return { ok: true, pkg: next, rowPatch: { boundPhotos: next.boundPhotos, slotBindings: next.slotBindings } };
}

export function reuseSlot(pkg, reuseId, derivativeShown = "none") {
  const slot = (pkg.slots ?? []).find(item => item.id === reuseId);
  if (!slot?.reuseOf) return { ok: false, reason: "not_reuse", pkg };
  const source = bindingOf(pkg, slot.reuseOf);
  if (!source?.photoId || source.status !== "bound") return { ok: false, reason: "source_unbound", pkg };
  const binding = {
    slotId: slot.id,
    photoId: source.photoId,
    childIds: [...(source.childIds ?? [])],
    confirmation: { ...(source.confirmation ?? {}) },
    laterConfirmations: { ...(source.laterConfirmations ?? {}) },
    source: "reuse",
    boundAtScene: slot.sceneId,
    frozen: Boolean(source.frozen),
    status: "bound",
    derivativeShown,
    reuseOf: slot.reuseOf,
  };
  const next = replaceBinding(pkg, binding);
  next.reachedSlots = [...new Set([...(next.reachedSlots ?? []), slot.id])];
  return { ok: true, pkg: next, photoId: source.photoId };
}

export function addConfirmation(pkg, slotId, confirmation, meta = {}) {
  const current = bindingOf(pkg, slotId);
  if (!current) return { ok: false, reason: "unbound", pkg };
  const next = clone(pkg);
  const later = { ...(current.laterConfirmations ?? {}) };
  for (const [key, value] of Object.entries(confirmation ?? {})) {
    if (later[key] !== undefined) continue;
    later[key] = { value, source: meta.source ?? "scene", sceneId: meta.sceneId ?? null, frozen: true };
  }
  next.slotBindings = next.slotBindings.map(item => item.slotId === slotId ? { ...item, laterConfirmations: later } : item);
  return { ok: true, pkg: next };
}

export function freezeSlot(pkg, slotId) {
  const next = clone(pkg);
  next.slotBindings = (next.slotBindings ?? []).map(item => item.slotId === slotId || item.reuseOf === slotId ? { ...item, frozen: true } : item);
  next.frozenSlots = [...new Set([...(next.frozenSlots ?? []), slotId])];
  return next;
}

export function freezePlayed(pkg, sceneId) {
  const next = clone(pkg);
  next.playedSceneIds = [...new Set([...(next.playedSceneIds ?? []), sceneId])];
  if (!next.frozenScenes?.[sceneId]) {
    next.frozenScenes = {
      ...(next.frozenScenes ?? {}),
      [sceneId]: {
        slotBindings: clone(next.slotBindings ?? []),
        flags: { ...(next.flags ?? {}) },
        storyInputs: { ...(next.storyInputs ?? {}) },
      },
    };
  }
  if (sceneId === "S1") return freezeSlot(next, "slot.homework");
  return next;
}

export function setProgress(pkg, progress) {
  const next = clone(pkg);
  next.progress = { ...(next.progress ?? {}), ...progress };
  return next;
}

export function pauseRequired(pkg, slotId) {
  const current = bindingOf(pkg, slotId) ?? { slotId, photoId: null, childIds: [], confirmation: {}, status: "unbound" };
  const next = replaceBinding(pkg, { ...current, status: current.status === "bound" ? current.status : "paused" });
  next.progress = { ...(next.progress ?? {}), paused: true };
  next.reachedSlots = [...new Set([...(next.reachedSlots ?? []), slotId])];
  return next;
}

export function skipOptional(pkg, slotId) {
  const slot = (pkg.slots ?? []).find(item => item.id === slotId);
  if (!slot) return { ok: false, reason: "unknown_slot", pkg };
  if (slot.required) return { ok: false, reason: "required_skip", pkg };
  return bindSlot(pkg, { slotId, skip: true, sceneId: slot.sceneId });
}

export function canAdvanceFrom(pkg, slotId) {
  const slot = (pkg.slots ?? []).find(item => item.id === slotId);
  if (!slot?.required) return true;
  const binding = bindingOf(pkg, slotId);
  return binding?.status === "bound" && Boolean(binding.photoId) && confirmationComplete(slot, binding, { childCount: pkg.childCount ?? 1, focusChildId: pkg.focusChildId });
}

export function canReselect(pkg, slotId) {
  const slot = (pkg.slots ?? []).find(item => item.id === slotId);
  const binding = bindingOf(pkg, slotId);
  if (!slot || slot.reuseOf) return false;
  if (binding?.frozen || (pkg.frozenSlots ?? []).includes(slotId)) return false;
  return true;
}

export function playedSceneUnchanged(before, after, sceneId) {
  const left = before?.frozenScenes?.[sceneId];
  const right = after?.frozenScenes?.[sceneId];
  if (!left) return true;
  return JSON.stringify(left) === JSON.stringify(right ?? left);
}

export function checkComplete(pkg, photoIds) {
  return completeGate(pkg, photoIds);
}

export function childhoodOfferAllowed(life, perspective) {
  const profile = normalizeLife(life);
  if (profile.consent?.parents !== "granted") return false;
  return perspective === "P" || perspective === "GEN";
}

export function syncRow(row, pkg) {
  return {
    ...row,
    hash: row.hash ?? pkg.hash,
    schemaKind: STORY_FIRST_SCHEMA,
    pkg,
    boundPhotos: pkg.boundPhotos ?? [...new Set((pkg.slotBindings ?? []).filter(item => item.photoId && item.status === "bound").map(item => item.photoId))],
    slotBindings: pkg.slotBindings,
    revision: row.revision ?? pkg.revision ?? 0,
  };
}
