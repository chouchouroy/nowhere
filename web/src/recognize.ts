// Isolated experiment path. A normal new game does not import this module and does not call loadVision.
// Image recognition is behind this module. Import, selection, fact sources, and assembly do not load the model.
// Cache keys include the model version. A user's confirmation stays on the photo record, not in this cache.
// The 300MB guard in the current loader is a limit of this build, not a final product requirement.

import { readCache, saveCache, vaultGate } from "./vault";
import { VISION_VERSION, loadVision } from "./vision";

export { VISION_VERSION };

export type Observation = {
  placeType?: string;
  placeLabel?: string;
  explicitTags?: string[];
  objects?: { value: string; source: string }[];
  decided?: boolean;
};

export function userLocked(edit: {
  placeSource?: string;
  tags?: { source?: string }[];
  objects?: { source?: string }[];
  note?: string;
  excluded?: boolean;
} | undefined) {
  if (!edit) return false;
  if (edit.placeSource === "user_confirmed" || edit.excluded) return true;
  if ((edit.note ?? "").trim()) return true;
  if ((edit.tags ?? []).some(tag => tag.source === "user_confirmed")) return true;
  return (edit.objects ?? []).some(item => item.source === "user_confirmed");
}

export async function recognizePhotos(input: {
  ids: string[];
  blobFor: (id: string) => Blob | undefined;
  epoch: number;
  alive: () => boolean;
  onProgress: (progress: { label: string; done: number; total: number }) => void;
}): Promise<
  | { ok: true; observations: Record<string, Observation>; modelUnavailable: boolean }
  | { ok: false; reason: "cancelled" | "stale" | "save" }
> {
  const observations: Record<string, Observation> = {};
  let missing = false;
  for (const id of input.ids) {
    if (!input.alive()) return { ok: false, reason: "cancelled" };
    const cached = await readCache(`${id}:${VISION_VERSION}`) as Observation | null;
    if (cached) observations[id] = cached;
    else missing = true;
  }
  let vision: Awaited<ReturnType<typeof loadVision>> = null;
  if (missing) {
    input.onProgress({ label: "인식 모델을 준비하고 있습니다", done: 0, total: 1 });
    vision = await loadVision(state => { if (input.alive()) input.onProgress({ label: "인식 모델을 받고 있습니다", done: state.loaded, total: state.total }); });
    if (!input.alive()) return { ok: false, reason: "cancelled" };
  }
  let seen = 0;
  for (const id of input.ids) {
    if (!input.alive()) return { ok: false, reason: "cancelled" };
    seen += 1;
    input.onProgress({ label: "대표 사진을 보고 있습니다", done: seen, total: input.ids.length });
    if (observations[id]) continue;
    const blob = input.blobFor(id);
    if (!blob || !vision) continue;
    const observation = await vision(blob);
    if (!input.alive()) return { ok: false, reason: "cancelled" };
    await vaultGate("beforeCacheWrite");
    if (!input.alive()) return { ok: false, reason: "cancelled" };
    const saved = await saveCache(`${id}:${VISION_VERSION}`, observation, input.epoch);
    if (!input.alive()) return { ok: false, reason: "cancelled" };
    if (!saved.ok) return { ok: false, reason: saved.reason === "stale" ? "stale" : "save" };
    observations[id] = observation;
  }
  return { ok: true, observations, modelUnavailable: missing && !vision };
}
