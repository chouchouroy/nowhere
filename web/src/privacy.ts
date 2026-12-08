import { deleteCachesByPrefix, deletePackage, deletePhoto, listPackages } from "./vault";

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
export function retiredHashes(): Set<string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(RETIRED_KEY) ?? "[]");
    return new Set(Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
  } catch { return new Set(); }
}
function markRetired(hash: string) {
  try {
    const all = retiredHashes();
    all.add(hash);
    localStorage.setItem(RETIRED_KEY, JSON.stringify([...all]));
    return true;
  } catch { return false; }
}
export function clearRetired() {
  try { localStorage.removeItem(RETIRED_KEY); return true; } catch { return false; }
}

function rows(value: unknown[]) {
  return value.filter(item => item && typeof item === "object") as Row[];
}

export async function retireWhere(match: (bound: BoundLife, photos: string[], row: Row) => boolean) {
  const listed = await listPackages();
  const retired: string[] = [];
  for (const item of rows(listed)) {
    const photos = item.boundPhotos ?? item.pkg?.records ?? [];
    if (!match(item.boundLife ?? {}, photos, item)) continue;
    const hash = item.hash ?? item.pkg?.hash;
    if (!hash) continue;
    const marked = markRetired(hash);
    const removed = await deletePackage(hash);
    if (!removed.ok) return { ok: false as const, retired, reason: removed.reason, blocked: marked };
    retired.push(hash);
  }
  return { ok: true as const, retired };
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
  const retired = await retireWhere((_bound, photos) => photos.includes(id));
  const cache = await deleteCachesByPrefix(id + ":");
  const photo = await deletePhoto(id);
  const ok = retired.ok && cache.ok && photo.ok;
  return { ok, retired: retired.retired, reason: photo.ok ? (cache.ok ? retired.reason : cache.reason) : photo.reason };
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
