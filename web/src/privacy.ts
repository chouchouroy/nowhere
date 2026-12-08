import { readRetired } from "../../poc/phase1b/005/engine/guard.mjs";
import { deleteMatchingPackages, forgetStoredPhoto } from "./vault";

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

// Hashes of packages withdrawn because a photo or a life fact they used was removed or changed.
// Written before the package row is deleted, so a failed deletion still cannot be resumed.
const RETIRED_KEY = "nowhere.retired.v1";
export function retiredState() {
  try { return readRetired(localStorage.getItem(RETIRED_KEY)); }
  catch { return readRetired(null, true); }
}
export function retiredHashes(): Set<string> {
  const state = retiredState();
  return state.ok ? new Set(state.hashes) : new Set();
}
function markRetired(hashes: string[]) {
  try {
    const state = retiredState();
    if (!state.ok) return false;
    localStorage.setItem(RETIRED_KEY, JSON.stringify([...new Set([...state.hashes, ...hashes])]));
    return true;
  } catch { return false; }
}
function sealUncertain() {
  try { localStorage.setItem(RETIRED_KEY, "\"unreadable\""); return true; }
  catch { return false; }
}
export function clearRetired() {
  try { localStorage.removeItem(RETIRED_KEY); return true; } catch { return false; }
}

export async function retireWhere(match: (bound: BoundLife, photos: string[], row: Row) => boolean) {
  const removed = await deleteMatchingPackages(item => {
    const row = item as Row;
    const photos = row.boundPhotos ?? row.pkg?.records ?? [];
    return match(row.boundLife ?? {}, photos, row);
  });
  if (!removed.ok) return { ok: false as const, retired: [] as string[], reason: removed.reason, partial: false };
  if (!removed.value.length) return { ok: true as const, retired: [] as string[] };
  if (!markRetired(removed.value)) {
    sealUncertain();
    return { ok: false as const, retired: removed.value, reason: "retired-list" as const, partial: true };
  }
  return { ok: true as const, retired: removed.value };
}

// Precise withdrawal (NOWHERE-009). A package lists every life fact id it used (pkg.lifeRefs).
// changedLifeRefs(before, after) gives the ids that changed or disappeared; any package using one is retired.
// Packages saved before 009 have no lifeRefs; for them the value-based rule in retireWhere's callers still applies.
export async function retireLifeRefs(changed: string[]) {
  if (!changed.length) return { ok: true as const, retired: [] as string[] };
  const ids = new Set(changed);
  return retireWhere((_bound, _photos, row) => (row.pkg?.lifeRefs ?? []).some(ref => ids.has(ref)));
}

export async function forgetPhoto(id: string) {
  const removed = await forgetStoredPhoto(id);
  if (!removed.ok) return { ok: false as const, retired: [] as string[], reason: removed.reason, partial: false };
  if (removed.value.length && !markRetired(removed.value)) {
    sealUncertain();
    return { ok: false as const, retired: removed.value, reason: "retired-list" as const, partial: true };
  }
  return { ok: true as const, retired: removed.value };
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
