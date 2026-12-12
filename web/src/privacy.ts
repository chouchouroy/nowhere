import { localResume, readRetired } from "../../poc/phase1b/005/engine/guard.mjs";
import { changedLifeRefs } from "../../poc/phase1b/005/engine/life.mjs";
import { packagePhotoIds } from "../../poc/phase1b/005/engine/import-policy.mjs";
import { storyFirstGateDecision } from "../../poc/phase1b/005/engine/photo-slots.mjs";
import { boundPhotosPlayable, commitProfile, deleteMatchingPackages, forgetStoredPhoto, raiseHold, readPackage, readPhoto, readWithdrawal, retireBoundPhoto, vaultGate, type PackageRow } from "./vault";

type BoundLife = {
  name?: string | null;
  honorific?: string | null;
  places?: string[];
  jobs?: string[];
  interests?: string[];
  children?: string[];
  marriageName?: string | null;
};

type Row = { hash?: string; boundPhotos?: string[]; boundLife?: BoundLife; pkg?: { hash?: string; records?: string[]; lifeRefs?: string[] } };

// localStorage mirror of package hashes withdrawn with a photo or a life fact.
// The authoritative record is the IndexedDB journal written in the same transaction as the delete.
const RETIRED_KEY = "nowhere.retired.v1";
const tabId = crypto.randomUUID();
export function samePrivacyTab(tab: unknown) {
  return tab === tabId;
}
export function retiredState() {
  try { return readRetired(localStorage.getItem(RETIRED_KEY)); }
  catch { return readRetired(null, true); }
}
export function retiredHashes(): Set<string> {
  const state = retiredState();
  return state.ok ? new Set(state.hashes) : new Set();
}
async function markRetired(hashes: string[]) {
  try {
    const state = retiredState();
    if (!state.ok) return false;
    await vaultGate("markRetiredWrite");
    localStorage.setItem(RETIRED_KEY, JSON.stringify([...new Set([...state.hashes, ...hashes])]));
    return true;
  } catch { return false; }
}
function announce(hashes: string[], hold = false) {
  try {
    const channel = new BroadcastChannel("nowhere.privacy");
    channel.postMessage({ hashes, hold, tab: tabId });
    channel.close();
  } catch { /* A missed notice still leaves the IndexedDB journal in place. */ }
}
export function clearRetired() {
  try { localStorage.removeItem(RETIRED_KEY); return true; } catch { return false; }
}

function hashesToRetire(stored: unknown, next: unknown, packages: PackageRow[], today: string, removed?: { kind: keyof BoundLife; value: string }) {
  const changed = stored ? changedLifeRefs(stored, next, today) : [];
  const retire: string[] = [];
  for (const row of packages) {
    const hash = row?.hash ?? row?.pkg?.hash;
    if (!hash) continue;
    const refs = row?.pkg?.lifeRefs;
    if (Array.isArray(refs) && refs.length) {
      if (refs.some(id => changed.includes(id))) retire.push(hash);
      continue;
    }
    if (!changed.length && !removed?.value) continue;
    if (changed.length) { retire.push(hash); continue; }
    const list = removed ? row?.boundLife?.[removed.kind] : undefined;
    if (Array.isArray(list) ? list.includes(removed?.value ?? "") : list === removed?.value) retire.push(hash);
  }
  return retire;
}

export async function saveLifeAndRetire(epoch: number, next: unknown, today: string, removed?: { kind: keyof BoundLife; value: string }) {
  const result = await commitProfile(epoch, (stored, packages) => ({ life: next, retire: hashesToRetire(stored, next, packages, today, removed) }));
  if (!result.ok) return { ok: false as const, reason: result.reason, retired: [] as string[], epoch };
  if (result.value.retired.length) {
    await markRetired(result.value.retired);
    announce(result.value.retired);
  }
  return { ok: true as const, epoch: result.value.epoch, retired: result.value.retired };
}

export async function legacyPackageGate(hash: string): Promise<"ok" | "retired" | "uncertain" | "absent"> {
  const gate = await packageGate(hash);
  if (gate === "waiting" || gate === "corrupt") return "absent";
  return gate;
}

export async function packageGate(hash: string): Promise<"ok" | "retired" | "uncertain" | "absent" | "waiting" | "corrupt"> {
  const journal = await readWithdrawal();
  if (!journal.ok) return "uncertain";
  if (journal.value.hold || journal.value.hashes.includes(hash)) return "retired";
  const local = localResume(retiredState(), hash);
  if (local !== "ok") return local;
  const row = await readPackage(hash);
  if (!row.ok) return "uncertain";
  if (!row.value) return "absent";
  const storyFirst = (row.value as { schemaKind?: string; pkg?: { schemaKind?: string } }).schemaKind === "story-first"
    || (row.value as { pkg?: { schemaKind?: string } }).pkg?.schemaKind === "story-first";
  if (storyFirst) {
    const ids = packagePhotoIds(row.value);
    const presentIds = new Set<string>();
    for (const id of ids) {
      const photo = await readPhoto(id);
      const edit = photo?.meta && typeof photo.meta.edit === "object" && photo.meta.edit ? photo.meta.edit as { excluded?: boolean } : undefined;
      if (photo?.blob && edit?.excluded !== true) presentIds.add(id);
    }
    if (ids.length) {
      const playable = await boundPhotosPlayable(ids);
      if (!playable.ok) return "uncertain";
    }
    const decision = storyFirstGateDecision(row.value, presentIds);
    if (decision === "waiting" || decision === "ok" || decision === "corrupt") return decision;
    return "absent";
  }
  const ids = packagePhotoIds(row.value);
  if (!ids.length) return "absent";
  const present = await boundPhotosPlayable(ids);
  if (!present.ok) return "uncertain";
  if (!present.value) return "absent";
  return "ok";
}

export async function beginErase() {
  const held = await raiseHold();
  if (!held.ok) return held;
  announce([], true);
  return held;
}

export async function retireWhere(match: (bound: BoundLife, photos: string[], row: Row) => boolean) {
  const removed = await deleteMatchingPackages(item => {
    const row = item as Row;
    const photos = packagePhotoIds(row);
    return match((row.boundLife ?? {}) as BoundLife, photos, row);
  });
  if (!removed.ok) return { ok: false as const, retired: [] as string[], reason: removed.reason, partial: false as const };
  if (removed.value.length) {
    await markRetired(removed.value);
    announce(removed.value);
  }
  return { ok: true as const, retired: removed.value, partial: false as const };
}

// Precise withdrawal (NOWHERE-009). A package lists every life fact id it used (pkg.lifeRefs).
// changedLifeRefs(before, after) gives the ids that changed or disappeared; any package using one is retired.
// Packages saved before 009 have no lifeRefs; for them the value-based rule in retireWhere's callers still applies.
export async function retireLifeRefs(changed: string[]) {
  if (!changed.length) return { ok: true as const, retired: [] as string[] };
  const ids = new Set(changed);
  return retireWhere((_bound, _photos, row) => (row.pkg?.lifeRefs ?? []).some(ref => ids.has(ref)));
}

export async function excludePhoto(id: string, expectedEpoch?: number) {
  const removed = await retireBoundPhoto(id, expectedEpoch);
  if (!removed.ok) return { ok: false as const, retired: [] as string[], epoch: expectedEpoch ?? 0, reason: removed.reason, partial: false as const };
  if (removed.value.retired.length) {
    await markRetired(removed.value.retired);
    announce(removed.value.retired);
  }
  return { ok: true as const, retired: removed.value.retired, epoch: removed.value.epoch, partial: false as const };
}

export async function forgetPhoto(id: string) {
  const removed = await forgetStoredPhoto(id);
  if (!removed.ok) return { ok: false as const, retired: [] as string[], reason: removed.reason, partial: false as const };
  if (removed.value.length) {
    await markRetired(removed.value);
    announce(removed.value);
  }
  return { ok: true as const, retired: removed.value, partial: false as const };
}

export function boundLifeOf(life: {
  name?: string | null;
  honorific?: string | null;
  address?: string | null;
  marriage?: { name?: string | null };
  children?: { people?: { name?: string | null }[] };
  places?: { label?: string }[];
  jobs?: { label?: string }[];
  interests?: { label?: string }[];
}): BoundLife {
  return {
    name: life.name ?? null,
    honorific: life.honorific || life.address || null,
    places: (life.places ?? []).map(item => item.label).filter((item): item is string => Boolean(item)),
    jobs: (life.jobs ?? []).map(item => item.label).filter((item): item is string => Boolean(item)),
    interests: (life.interests ?? []).map(item => item.label).filter((item): item is string => Boolean(item)),
    children: (life.children?.people ?? []).map(item => item.name).filter((item): item is string => Boolean(item)),
    marriageName: life.marriage?.name ?? null,
  };
}
