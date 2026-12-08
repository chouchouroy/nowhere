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

type Row = { hash?: string; boundPhotos?: string[]; boundLife?: BoundLife; pkg?: { hash?: string; records?: string[] } };

function rows(value: unknown[]) {
  return value.filter(item => item && typeof item === "object") as Row[];
}

export async function retireWhere(match: (bound: BoundLife, photos: string[]) => boolean) {
  const listed = await listPackages();
  const retired: string[] = [];
  for (const item of rows(listed)) {
    const photos = item.boundPhotos ?? item.pkg?.records ?? [];
    if (!match(item.boundLife ?? {}, photos)) continue;
    const hash = item.hash ?? item.pkg?.hash;
    if (!hash) continue;
    const removed = await deletePackage(hash);
    if (!removed.ok) return { ok: false as const, retired, reason: removed.reason };
    retired.push(hash);
  }
  return { ok: true as const, retired };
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
