import { useEffect, useRef, useState } from "react";
import { personalize } from "../../poc/phase1b/005/engine/personalize.mjs";
import { RELATIONSHIP_STATUSES, blankLife, datasetFrom, interpretCapture, validateBirth, validateYear } from "../../poc/phase1b/005/engine/life.mjs";
import { analysisBudget, chooseRepresentatives } from "../../poc/phase1b/005/engine/select.mjs";
import { buildProfile } from "../../poc/phase1b/005/engine/profile.mjs";
import { OBJECTS, PLACES, SITUATIONS } from "../../poc/phase1b/005/engine/labels.mjs";
import { hashOf } from "../../poc/phase1b/005/engine/content.mjs";
import { boundPhotoGap, photoStartGap } from "../../poc/phase1b/005/engine/import-policy.mjs";
import { verifyPackage } from "../../poc/phase1b/005/engine/verify.mjs";
import { localEntry, type Entry } from "./catalog";
import { browserImportSupport, filesFromList, importImages, readDirectory, type DirHandle, type Incoming } from "./import-photos";
import type { PhotoDraft } from "./photos";
import { beginErase, boundLifeOf, clearRetired, excludePhoto, forgetPhoto, samePrivacyTab, saveLifeAndRetire } from "./privacy";
import { recognizePhotos, VISION_VERSION } from "./recognize";
import { mergeObservation } from "../../poc/phase1b/005/engine/observation-merge.mjs";
import { anyPhotoBlob, clearVault, listPackages, listPhotoRows, readEpoch, readProfile, savePackage, savePhoto, vaultGate } from "./vault";
type Life = ReturnType<typeof blankLife>;
type Step = "birth" | "more" | "photos" | "review" | "result";
type Progress = { label: string; done: number; total: number } | null;
type Edit = {
  placeType: string; placeLabel: string; placeSource: "model_estimate" | "user_confirmed" | "unknown";
  tags: { tag: string; source: "model_estimate" | "user_confirmed" }[];
  objects: { value: string; source: string }[]; note: string; excluded: boolean; decided: boolean; modelVersion?: string;
  dismissedTags: string[]; dismissedObjects: string[];
};
const placeChoices = PLACES.filter(item => item.id !== "unspecified");
const objectChoices = OBJECTS.filter(item => item.id !== "none");
const tagChoices = SITUATIONS.filter(item => item.tag);
// Themes a work may touch. Nothing is assumed from missing information; each theme is off until the user turns it on.
// Separation stays listed but cannot be turned on: its work is held until a relationship-history field and review exist.
const THEMES = [
  { id: "parents", label: "부모", note: "어린 시절 사진 너머의 어른을 상상하는 이야기" },
  { id: "partner", label: "배우자", note: "결혼한 해를 아는 경우에만" },
  { id: "children", label: "자녀", note: "자녀의 태어난 해를 아는 경우에만" },
  { id: "separation", label: "이별", note: "아직 고르는 작품은 없습니다" },
] as const;
const RELATION_LABEL: Record<string, string> = {
  unanswered: "답하지 않음", current: "지금 함께", past: "지난 관계", separated: "별거", divorced: "이혼", parted: "이별",
};
function blankEdit(): Edit {
  return { placeType: "unspecified", placeLabel: "미분류", placeSource: "unknown", tags: [], objects: [], note: "", excluded: false, decided: false, dismissedTags: [], dismissedObjects: [] };
}
function normalizeEdit(raw: Partial<Edit> & { tags?: Array<string | { tag: string; source: "model_estimate" | "user_confirmed" }>; confirmed?: boolean }): Edit {
  const source = raw.confirmed ? "user_confirmed" as const : "model_estimate" as const;
  const tags = (raw.tags ?? []).map(tag => typeof tag === "string" ? { tag, source } : tag);
  const dismissedTags = (raw.dismissedTags ?? []).filter(tag => typeof tag === "string");
  const dismissedObjects = (raw.dismissedObjects ?? []).filter(value => typeof value === "string");
  return { ...blankEdit(), ...raw, tags, dismissedTags, dismissedObjects, placeSource: raw.placeSource ?? (raw.confirmed ? "user_confirmed" : "unknown"), note: raw.note ?? "" };
}

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="quiet-field"><span>{label}</span>{children}</label>;
}
function freshLife() {
  return blankLife("local-" + crypto.randomUUID());
}
function gapNotice(gap: string) {
  if (gap === "excluded") return "모든 사진을 이야기에서 빼 두었습니다. 이야기를 시작하려면 사진 한 장이 필요합니다.";
  if (gap === "metadata") return "사진 파일 없이 기록만 남아 있습니다. 이야기를 시작하려면 사진 한 장이 필요합니다.";
  if (gap === "unusable") return "고른 파일을 사진으로 열지 못했습니다. JPEG, PNG, WebP 한 장이 필요합니다.";
  return "이야기를 시작하려면 사진 한 장이 필요합니다.";
}
const PHOTO_PAGE = 40;

export function Onboarding({ onPlay, onSamples, onBack, onErase, onWithdraw }: {
  onPlay: (entry: Entry) => void;
  onSamples: () => void;
  onBack: () => void;
  onErase: () => Promise<{ ok: boolean } | void> | { ok: boolean } | void;
  onWithdraw: (hashes: string[]) => Promise<{ ok: boolean } | void> | { ok: boolean } | void;
}) {
  const [step, setStep] = useState<Step>("birth");
  const [life, setLife] = useState<Life>(freshLife);
  const [drafts, setDrafts] = useState<PhotoDraft[]>([]);
  const [progress, setProgress] = useState<Progress>(null);
  const [notice, setNotice] = useState("");
  const [modelNote, setModelNote] = useState("");
  const [storyTitle, setStoryTitle] = useState("");
  const [prepared, setPrepared] = useState<Entry | null>(null);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [representatives, setRepresentatives] = useState<string[]>([]);
  const [photoPage, setPhotoPage] = useState(0);
  const [passedOver, setPassedOver] = useState(0);
  const generation = useRef(0);
  const support = useRef(browserImportSupport()).current;
  const folderInput = useRef<HTMLInputElement>(null);
  const savedLife = useRef<Life | null>(null);
  const previews = useRef(new Map<string, string>());
  const stamp = today();
  const ready = drafts.filter(item => item.status === "ready");
  const years = ready.map(item => item.capturedAt?.slice(0, 4)).filter((year): year is string => Boolean(year)).sort();
  const birthYear = Number((life.birthDate ?? "").slice(0, 4));

  useEffect(() => () => {
    generation.current += 1;
    for (const url of previews.current.values()) URL.revokeObjectURL(url);
  }, []);
  useEffect(() => {
    const channel = new BroadcastChannel("nowhere.privacy");
    channel.onmessage = (event: MessageEvent<{ hashes?: string[]; hold?: boolean; tab?: string }>) => {
      if (samePrivacyTab(event.data?.tab)) return;
      generation.current += 1;
      setPrepared(null);
      if (event.data?.hold) {
        savedLife.current = null;
        for (const url of previews.current.values()) URL.revokeObjectURL(url);
        previews.current.clear();
        setDrafts([]);
        setPassedOver(0);
        setEdits({});
        setLife(freshLife());
        setProgress(null);
        setStep("birth");
        setNotice("다른 곳에서 기록이 지워졌습니다.");
      } else if (event.data?.hashes?.length) setNotice("다른 곳에서 개인정보가 철회되어 준비된 작품은 열 수 없습니다.");
    };
    return () => channel.close();
  }, []);
  useEffect(() => {
    const token = ++generation.current;
    void (async () => {
      const stored = await readProfile();
      if (token !== generation.current) return;
      if (!stored.ok) { setNotice("이 기기의 프로필을 읽지 못했습니다. 다시 열어 주세요."); return; }
      if (!stored.value) return;
      const raw = stored.value as Life & { interests?: Array<{ id?: string; label?: string } | string> };
      const loaded = {
        ...freshLife(), ...raw,
        declined: { ...freshLife().declined, ...(raw.declined ?? {}) },
        consent: { ...freshLife().consent, ...(raw.consent ?? {}) },
        relationships: raw.relationships ?? [],
        interests: (raw.interests ?? []).map((item, index) => typeof item === "string" ? { id: "interest-" + index, label: item } : { id: item.id, label: item.label ?? "" }),
      };
      setLife(loaded);
      savedLife.current = loaded;
      const rows = await listPhotoRows();
      if (token !== generation.current) return;
      if (!rows.ok) { setNotice("저장한 사진을 읽지 못했습니다."); return; }
      const restored: Record<string, Edit> = {};
      setDrafts(rows.value.map(row => {
        const meta = row.meta as PhotoDraft & { edit?: Edit };
        if (meta.edit) restored[row.id] = { ...normalizeEdit(meta.edit), modelVersion: meta.edit.modelVersion ?? VISION_VERSION };
        return { ...meta, id: row.id, blob: row.blob, status: "ready" as const, name: String(meta.name ?? "사진") };
      }));
      setEdits(restored);
    })();
  }, []);

  function update(patch: Partial<Life>) {
    setLife(current => ({ ...current, ...patch }));
  }
  function alive(token: number) {
    return token === generation.current;
  }
  function cancel() {
    generation.current += 1;
    setProgress(null);
  }
  function yearNote(value: number | null) {
    const year = validateYear(value, stamp, { notBefore: Number.isInteger(birthYear) ? birthYear : null });
    return year.ok ? "" : "그 해는 생년보다 앞이거나 아직 오지 않았습니다.";
  }

  async function remember(next: Life, removed?: { kind: keyof ReturnType<typeof boundLifeOf>; value: string }, epochAtStart?: number) {
    const token = generation.current;
    let epoch = epochAtStart;
    if (epoch === undefined) {
      const clock = await readEpoch();
      if (!alive(token)) return { ok: false as const, reason: "stale" as const, epoch: 0, retired: [] as string[] };
      if (!clock.ok) {
        setNotice("저장 상태를 확인하지 못해 프로필을 쓰지 않았습니다.");
        return { ...clock, epoch: 0, retired: [] as string[] };
      }
      epoch = clock.value;
    }
    await vaultGate("beforeProfileWrite");
    if (!alive(token)) return { ok: false as const, reason: "stale" as const, epoch, retired: [] as string[] };
    const stored = await saveLifeAndRetire(epoch, next, stamp, removed);
    if (!alive(token)) return { ok: false as const, reason: "stale" as const, epoch, retired: [] as string[] };
    if (!stored.ok) {
      setNotice(stored.reason === "stale" ? "다른 곳에서 기록이 지워져 이 프로필은 저장하지 않았습니다." : stored.reason === "quota" ? "저장 공간이 부족합니다." : "프로필 변경과 작품 철회가 끝나지 않았습니다. 다시 저장해 주세요.");
      return stored;
    }
    savedLife.current = next;
    if (stored.retired.length) {
      const play = await onWithdraw(stored.retired);
      if (alive(token)) setNotice(play && "ok" in play && !play.ok ? "작품은 지웠지만 진행 기록은 남아 있습니다." : "그 정보가 들어간 작품은 이어할 수 없게 지웠습니다.");
    }
    return stored;
  }

  async function addIncoming(items: Incoming[], token = ++generation.current) {
    if (!items.length) { setProgress(null); return; }
    setNotice("");
    let imported: Awaited<ReturnType<typeof importImages>>;
    try { imported = await importImages(items, life.birthDate ?? "", stamp, () => alive(token), progress => { if (alive(token)) setProgress(progress); }); }
    catch { if (alive(token)) { setNotice("사진을 읽지 못했습니다. 다시 골라 주세요."); setProgress(null); } return; }
    if (!alive(token)) { setProgress(null); return; }
    let empty = false;
    setDrafts(current => {
      const seen = new Set(current.map(item => item.id));
      const next = [...current, ...imported.drafts.filter(item => !seen.has(item.id))];
      empty = !next.some(item => item.status === "ready" && item.blob);
      return next;
    });
    setPassedOver(count => count + imported.skipped);
    setProgress(null);
    if (empty) setNotice(gapNotice(photoStartGap({ rejected: imported.drafts.filter(item => item.status !== "ready").length + imported.skipped, metadataOnly: imported.drafts.filter(item => item.status === "ready" && !item.blob).length }) ?? "none"));
  }
  async function addFolder() {
    const picker = (window as Window & { showDirectoryPicker?: () => Promise<DirHandle> }).showDirectoryPicker;
    if (typeof picker !== "function") { folderInput.current?.click(); return; }
    let handle: DirHandle;
    try { handle = await picker(); }
    catch (error) { if ((error as { name?: string }).name !== "AbortError") setNotice("폴더를 열지 못했습니다."); return; }
    const token = ++generation.current;
    setNotice("");
    setProgress({ label: "폴더를 살펴보고 있습니다", done: 0, total: 0 });
    const items = await readDirectory(handle, () => alive(token));
    if (!alive(token)) return;
    await addIncoming(items, token);
  }

  function setCapture(id: string, value: string) {
    const when = interpretCapture({ exifDate: value, birthDate: life.birthDate ?? "", today: stamp });
    setDrafts(current => current.map(item => item.id === id ? {
      ...item, capturedAt: when.capturedAt, capturedClock: null, timePrecision: when.dateUncertainty === "exact" ? "day" : item.timePrecision,
      dateUncertainty: when.dateUncertainty, dateSource: when.dateUncertainty === "exact" ? "user_confirmed" : "missing",
      stage: when.stage, age: when.age, ownLife: when.ownLife,
    } : item));
  }

  async function removeDraft(id: string) {
    const token = generation.current;
    const removed = await forgetPhoto(id);
    if (!alive(token)) return;
    if (!removed.ok) {
      setNotice(removed.partial ? "일부만 지워졌습니다. 빼기를 다시 누르면 나머지를 지웁니다." : "사진을 지우지 못했습니다. 다시 시도해 주세요.");
      return;
    }
    setDrafts(current => current.filter(photo => photo.id !== id));
    if (removed.retired.length) {
      const play = await onWithdraw(removed.retired);
      setNotice(play && "ok" in play && !play.ok ? "사진은 지웠지만 진행 기록은 남아 있습니다." : "그 사진이 들어간 작품은 이어할 수 없게 지웠습니다.");
    }
  }

  async function classify() {
    const token = ++generation.current;
    setNotice("");
    setPrepared(null);
    const withFile = drafts.filter(item => item.status === "ready" && item.blob);
    const usable = withFile.filter(item => !edits[item.id]?.excluded);
    const gap = photoStartGap({
      ready: usable.length,
      excluded: withFile.length - usable.length,
      metadataOnly: drafts.filter(item => item.status === "ready" && !item.blob).length,
      rejected: drafts.filter(item => item.status !== "ready").length,
    });
    if (gap) { setNotice(gapNotice(gap)); setProgress(null); return; }
    const clock = await readEpoch();
    if (!alive(token)) return;
    if (!clock.ok) { setNotice("저장 상태를 확인하지 못해 진행하지 않습니다."); setProgress(null); return; }
    const epochAtStart = clock.value;
    const selected = chooseRepresentatives(usable.map(item => ({
      id: item.id, hash: item.hash, phash: item.phash, stage: item.stage ?? undefined,
      capturedAt: item.timePrecision === "instant" && item.capturedClock ? `${item.capturedAt}T${item.capturedClock}` : item.capturedAt ?? undefined,
      timePrecision: item.timePrecision, sharpness: item.sharpness,
    })));
    setRepresentatives(selected.analyzed);
    const recognized = await recognizePhotos({
      ids: selected.analyzed,
      blobFor: id => usable.find(item => item.id === id)?.blob,
      epoch: epochAtStart,
      alive: () => alive(token),
      onProgress: progress => { if (alive(token)) setProgress(progress); },
    });
    if (!alive(token)) return;
    if (!recognized.ok) {
      if (recognized.reason !== "cancelled") setNotice(recognized.reason === "stale" ? "기록이 지워져 이 분석은 저장하지 않았습니다." : "분석 결과를 저장할 수 없습니다.");
      setProgress(null);
      return;
    }
    if (recognized.modelUnavailable) setModelNote("이 브라우저에서 사진 인식 모델을 열지 못했습니다. 촬영 날짜와 직접 확인한 정보만 사용합니다.");
    const nextEdits: Record<string, Edit> = {};
    for (const [id, observation] of Object.entries(recognized.observations)) {
      nextEdits[id] = {
        placeType: observation.placeType ?? "unspecified", placeLabel: observation.placeLabel ?? "미분류",
        placeSource: observation.placeType && observation.placeType !== "unspecified" ? "model_estimate" : "unknown",
        tags: (observation.explicitTags ?? []).map(tag => ({ tag, source: "model_estimate" as const })),
        objects: (observation.objects ?? []).map(item => ({ ...item, source: item.source || "model_estimate" })),
        note: "", excluded: false, decided: Boolean(observation.decided), modelVersion: VISION_VERSION,
        dismissedTags: [], dismissedObjects: [],
      };
    }
    setEdits(current => {
      const next = { ...current };
      for (const [id, fresh] of Object.entries(nextEdits)) {
        const existing = current[id];
        next[id] = existing ? mergeObservation(existing, fresh) as Edit : fresh;
      }
      return next;
    });
    setProgress(null);
    setStep("review");
  }

  async function commit() {
    const token = ++generation.current;
    setNotice("");
    const clock = await readEpoch();
    if (!alive(token)) return;
    if (!clock.ok) { setNotice("저장 상태를 확인하지 못해 진행하지 않습니다."); return; }
    const epochAtStart = clock.value;
    const usable = drafts.filter(item => item.status === "ready" && item.blob);
    for (const draft of usable) {
      if (!alive(token)) return;
      const saved = await savePhoto({
        id: draft.id, blob: draft.blob as Blob,
        meta: { id: draft.id, name: draft.name, capturedAt: draft.capturedAt ?? null, capturedClock: draft.capturedClock ?? null, timePrecision: draft.timePrecision ?? "missing", dateUncertainty: draft.dateUncertainty ?? "missing", dateSource: draft.dateSource ?? "missing", edit: edits[draft.id] ?? null },
      }, epochAtStart);
      if (!alive(token)) return;
      if (!saved.ok) {
        setNotice(saved.reason === "stale" ? "기록이 지워져 이 사진은 다시 저장하지 않았습니다." : saved.reason === "quota" ? "저장 공간이 부족합니다. 사진 수를 줄여 다시 시도해 주세요." : "이 브라우저에 사진을 저장할 수 없습니다.");
        return;
      }
    }
    const withdrawn: string[] = [];
    for (const draft of usable) {
      if (!edits[draft.id]?.excluded) continue;
      const removed = await excludePhoto(draft.id);
      if (!alive(token)) return;
      if (!removed.ok) {
        setNotice("사진을 이야기에서 빼는 중 저장이 끝나지 않았습니다. 다시 시도해 주세요.");
        return;
      }
      withdrawn.push(...removed.retired);
    }
    if (withdrawn.length) {
      const play = await onWithdraw([...new Set(withdrawn)]);
      if (alive(token)) setNotice(play && "ok" in play && !play.ok ? "사진은 빼 두었지만 진행 기록은 남아 있습니다." : "그 사진이 들어간 작품은 이어할 수 없게 지웠습니다.");
    }
    const clockAfter = await readEpoch();
    if (!alive(token)) return;
    if (!clockAfter.ok) { setNotice("저장 상태를 확인하지 못해 진행하지 않습니다."); return; }
    const profileSaved = await remember(life, undefined, clockAfter.value);
    if (!alive(token)) return;
    if (!profileSaved.ok) {
      if (profileSaved.reason !== "stale") setNotice(profileSaved.reason === "quota" ? "저장 공간이 부족합니다." : "프로필을 이 기기에 저장할 수 없습니다.");
      return;
    }
    const photos = usable.map(draft => {
      const edit = edits[draft.id] ?? blankEdit();
      const tags = edit.tags ?? [];
      return {
        id: draft.id, capturedAt: draft.capturedAt, dateSource: draft.dateSource ?? "missing",
        placeType: edit.placeType, placeLabel: edit.placeLabel,
        visual: edit.placeLabel && edit.placeType !== "unspecified" ? edit.placeLabel : "확인되지 않은 장면",
        explicitTags: tags.map(tag => tag.tag),
        tagSources: Object.fromEntries(tags.map(tag => [tag.tag, tag.source])),
        objects: edit.objects,
        userStatement: edit.note.trim() || null,
        placeConfirmed: edit.placeSource === "user_confirmed",
        tagsConfirmed: false,
        excluded: edit.excluded,
        placeSource: edit.placeSource,
        situationSource: "unknown",
      };
    });
    const included = photos.filter(photo => !photo.excluded);
    const gap = photoStartGap({ ready: included.length, excluded: photos.length - included.length });
    if (gap) { setNotice(gapNotice(gap)); return; }
    let profile;
    try { profile = buildProfile(datasetFrom({ life, photos: included, today: stamp })); }
    catch { setNotice("생년월일을 확인해 주세요."); return; }
    const previous = await listPackages();
    if (!alive(token)) return;
    if (!previous.ok) { setNotice("저장한 작품을 확인하지 못했습니다. 다시 시도해 주세요."); return; }
    const history = previous.value.map(item => {
      const row = item as { storyId?: string; twist?: string };
      return { storyId: row.storyId, twist: row.twist };
    }).filter(item => item.storyId);
    const photoIds = new Set(included.map(photo => photo.id));
    const { library } = await import("./bundle");
    const result = personalize({
      library, profile, presentYear: Number(stamp.slice(0, 4)), history, today: stamp,
      verify: (pkg: { records?: string[] }, story: object, facts: object, options: object) => {
        const base = verifyPackage(pkg, story, facts, options);
        if (!base.ok) return base;
        return boundPhotoGap(pkg.records, photoIds) ? { ok: false, errors: [{ code: "photo_required" }] } : base;
      },
    });
    if (!alive(token)) return;
    if (!result.pkg || !result.story || boundPhotoGap(result.pkg.records, photoIds)) {
      setPrepared(null);
      setStoryTitle("");
      setStep("result");
      return;
    }
    await vaultGate("beforePackageWrite");
    if (!alive(token)) return;
    const present = await anyPhotoBlob(result.pkg.records ?? []);
    if (!alive(token)) return;
    if (!present.ok || !present.value) {
      setPrepared(null);
      setNotice(present.ok ? "사진이 빠져 이 작품은 저장하지 않았습니다." : "사진이 이 기기에 있는지 확인하지 못했습니다.");
      return;
    }
    const stored = await savePackage(result.pkg.hash, {
      hash: result.pkg.hash, storyId: result.story.id, storyVersion: result.story.version, storyHash: hashOf(result.story),
      twist: result.story.taxonomy?.twist ?? null, pkg: result.pkg, boundPhotos: result.pkg.records ?? [], boundLife: boundLifeOf(life),
    }, profileSaved.epoch);
    if (!alive(token)) return;
    if (!stored.ok) {
      setPrepared(null);
      setNotice(stored.reason === "stale" ? "기록이 지워져 이 작품은 저장하지 않았습니다." : stored.reason === "quota" ? "저장 공간이 부족해 작품을 보관하지 못했습니다." : "작품을 이 기기에 저장하지 못했습니다.");
      return;
    }
    setPrepared(localEntry(result.pkg, result.story));
    setStoryTitle(result.story.title);
    setStep("result");
  }

  function editOf(id: string): Edit {
    return edits[id] ?? blankEdit();
  }
  function patchEdit(id: string, patch: Partial<Edit>) {
    setEdits(current => ({ ...current, [id]: { ...editOf(id), ...current[id], ...patch } }));
  }

  async function eraseAll() {
    generation.current += 1;
    const held = await beginErase();
    if (!held.ok) { setNotice("일부를 지우지 못했습니다. 남은 기록이 있을 수 있습니다."); return; }
    const erased = await onErase();
    const playOk = !erased || !("ok" in erased) || erased.ok;
    if (!playOk) { setNotice("일부를 지우지 못했습니다. 남은 기록이 있을 수 있습니다."); return; }
    const cleared = await clearVault();
    if (!cleared.ok || !clearRetired()) { setNotice("일부를 지우지 못했습니다. 남은 기록이 있을 수 있습니다."); return; }
    savedLife.current = null;
    for (const url of previews.current.values()) URL.revokeObjectURL(url);
    previews.current.clear();
    setDrafts([]);
    setPassedOver(0);
    setPrepared(null);
    setEdits({});
    setLife(freshLife());
    setProgress(null);
    setStep("birth");
    setNotice("이 기기의 프로필, 사진, 분석, 작품, 진행을 지웠습니다.");
  }

  function addText(kind: "places" | "jobs" | "interests", value: string, year: number | null = null) {
    const label = value.trim();
    if (!label) return;
    if (kind === "interests") update({ interests: [...life.interests, { id: crypto.randomUUID(), label }], declined: { ...life.declined, interests: false } });
    if (kind === "places") update({ places: [...life.places, { id: crypto.randomUUID(), label }], declined: { ...life.declined, places: false } });
    if (kind === "jobs") {
      if (yearNote(year)) { setNotice(yearNote(year)); return; }
      update({ jobs: [...life.jobs, { id: crypto.randomUUID(), label, year }], declined: { ...life.declined, jobs: false } });
    }
    setNotice("");
  }

  return <section className="foyer" data-screen="profile">
    <header className="foyer-head"><span className="wordmark" aria-label="NOWHERE"><span>NOW</span><span>HERE</span></span>
      <button className="utility" type="button" onClick={onBack}>돌아가기</button></header>
    <div className="foyer-inner">
      {step === "birth" && <>
        <h1>당신의 시간</h1>
        <p className="section-note">생년월일만 적어도 이 화면은 지나갑니다. 이야기를 시작하려면 사진이 한 장 이상 필요합니다. 사진과 적은 내용은 이 기기에만 있습니다.</p>
        <div className="quiet-form">
          <Field label="이름 또는 별명"><input value={life.name ?? ""} onChange={event => update({ name: event.target.value || null })} autoComplete="nickname" /></Field>
          <Field label="생년월일"><input type="date" value={life.birthDate ?? ""} onChange={event => update({ birthDate: event.target.value || null })} required /></Field>
        </div>
        <button className="menu-button" type="button" onClick={() => { void (async () => {
          const birth = validateBirth(life.birthDate ?? "", stamp);
          if (!birth.ok) { setNotice("생년월일을 확인해 주세요."); return; }
          setNotice("");
          const saved = await remember(life);
          if (saved.ok) setStep("more");
        })(); }}><span>다음</span><span aria-hidden="true">↗</span></button>
      </>}
      {step === "more" && <>
        <h1>더 알고 싶은 것</h1>
        <p className="section-note">적지 않아도 됩니다. 많이 적을수록 좋은 이야기가 생긴다는 뜻은 아닙니다.</p>
        <div className="quiet-form">
          <Field label="선호 호칭"><input value={life.honorific ?? ""} onChange={event => update({ honorific: event.target.value || null, declined: { ...life.declined, honorific: false } })} /></Field>
        </div>
        <button className="utility" type="button" onClick={() => { const previous = life.honorific; update({ honorific: null, declined: { ...life.declined, honorific: true } }); void remember({ ...life, honorific: null, declined: { ...life.declined, honorific: true } }, previous ? { kind: "honorific", value: previous } : undefined); }}>호칭은 쓰지 않기</button>
        <details className="fold" open={life.marriage.state !== "not_provided"}><summary>배우자 및 결혼</summary>
          <button className="utility" type="button" onClick={() => update({ marriage: { state: "not_applicable", year: null, name: null } })}>해당 없음</button>
          <button className="utility" type="button" onClick={() => { const previous = life.marriage.name; update({ marriage: { state: "declined", year: null, name: null } }); void remember({ ...life, marriage: { state: "declined", year: null, name: null } }, previous ? { kind: "marriageName", value: previous } : undefined); }}>쓰지 않기</button>
          <Field label="결혼한 해"><input inputMode="numeric" value={life.marriage.year ?? ""} onChange={event => update({ marriage: { state: "provided", year: event.target.value ? Number(event.target.value) : null, name: life.marriage.name } })} /></Field>
          <Field label="이름 또는 별명"><input value={life.marriage.name ?? ""} onChange={event => update({ marriage: { state: "provided", year: life.marriage.year, name: event.target.value || null } })} /></Field>
          {life.marriage.state === "provided" && yearNote(life.marriage.year) && <p className="section-note">{yearNote(life.marriage.year)}</p>}
        </details>
        <details className="fold" open={life.children.state !== "not_provided"}><summary>자녀</summary>
          <button className="utility" type="button" onClick={() => update({ children: { state: "not_applicable", people: [] } })}>해당 없음</button>
          <button className="utility" type="button" onClick={() => update({ children: { state: "declined", people: [] }, declined: { ...life.declined, children: true } })}>쓰지 않기</button>
          {life.children.people.map((child, index) => <div key={child.id ?? index} className="quiet-form">
            <Field label="이름 또는 별명"><input value={child.name ?? ""} onChange={event => {
              const people = life.children.people.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value || null } : item);
              update({ children: { state: "provided", people } });
            }} /></Field>
            <Field label="태어난 해"><input inputMode="numeric" value={child.birthYear ?? ""} onChange={event => {
              const people = life.children.people.map((item, itemIndex) => itemIndex === index ? { ...item, birthYear: event.target.value ? Number(event.target.value) : null } : item);
              update({ children: { state: "provided", people } });
            }} /></Field>
            {yearNote(child.birthYear) && <p className="section-note">{yearNote(child.birthYear)}</p>}
            <button className="utility" type="button" onClick={() => update({ children: { state: "provided", people: life.children.people.filter((_, itemIndex) => itemIndex !== index) } })}>빼기</button>
          </div>)}
          <button className="utility" type="button" onClick={() => update({ children: { state: "provided", people: [...life.children.people, { id: crypto.randomUUID(), name: null, birthYear: null }] } })}>한 명 더</button>
        </details>
        <details className="fold" open={(life.relationships ?? []).length > 0}><summary>관계</summary>
          <p className="section-note">적고 싶을 때만 적습니다. 비워 두어도 다른 이야기는 할 수 있고, 적지 않은 것으로 헤어진 관계를 짐작하지 않습니다.</p>
          {(life.relationships ?? []).map((rel, index) => <div key={rel.id} className="quiet-form">
            <Field label="이름 또는 별명"><input value={rel.name ?? ""} onChange={event => {
              const relationships = life.relationships.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value || null } : item);
              update({ relationships });
            }} /></Field>
            <label className="quiet-field"><span>상태</span>
              <select aria-label="관계 상태" value={rel.status} onChange={event => {
                const relationships = life.relationships.map((item, itemIndex) => itemIndex === index ? { ...item, status: event.target.value } : item);
                update({ relationships });
              }}>{RELATIONSHIP_STATUSES.map(status => <option key={status} value={status}>{RELATION_LABEL[status]}</option>)}</select>
            </label>
            <button className="utility" type="button" aria-pressed={rel.use === "granted"} onClick={() => {
              const use = rel.use === "granted" ? "withdrawn" : "granted";
              const relationships = life.relationships.map((item, itemIndex) => itemIndex === index ? { ...item, use } : item);
              const next = { ...life, relationships };
              update({ relationships });
              void remember(next);
            }}>{rel.use === "granted" ? "이 관계의 이야기를 쓰는 중 / 끄기" : "이 관계의 이야기는 쓰지 않음"}</button>
            <button className="utility" type="button" onClick={() => {
              const relationships = life.relationships.filter((_, itemIndex) => itemIndex !== index);
              const next = { ...life, relationships };
              update({ relationships });
              void remember(next);
            }}>빼기</button>
          </div>)}
          <button className="utility" type="button" onClick={() => update({ relationships: [...(life.relationships ?? []), { id: crypto.randomUUID(), name: null, kind: "partner", status: "unanswered", startedYear: null, marriedYear: null, endedYear: null, use: "not_asked" }] })}>관계 하나 더</button>
        </details>
        <details className="fold" data-fold="themes" open={Object.values(life.consent ?? {}).some(value => value !== "not_asked")}><summary>이야기에 담아도 되는 주제</summary>
          <p className="section-note">켜 둔 주제만 작품에 씁니다. 끄면 그 주제를 쓴 작품은 이어할 수 없게 지웁니다. 꺼 두어도 다른 작품은 할 수 있습니다.</p>
          {THEMES.map(theme => {
            const state = life.consent?.[theme.id] ?? "not_asked";
            const on = state === "granted";
            const label = state === "granted" ? "쓰는 중" : state === "withdrawn" ? "켰다가 끔" : state === "refused" ? "쓰지 않음" : "아직 고르지 않음";
            return <div key={theme.id} className="quiet-form">
              <span>{theme.label} · {label} · <small>{theme.note}</small></span>
              <button className="utility" type="button" data-theme={theme.id} aria-pressed={on} onClick={() => {
                const nextState = on ? "withdrawn" : "granted";
                const next = { ...life, consent: { ...life.consent, [theme.id]: nextState } };
                update({ consent: next.consent });
                void remember(next);
              }}>{on ? "그만 쓴다" : "이 주제를 쓴다"}</button>
              {state === "not_asked" && <button className="utility" type="button" onClick={() => {
                const next = { ...life, consent: { ...life.consent, [theme.id]: "refused" } };
                update({ consent: next.consent });
                void remember(next);
              }}>쓰지 않기</button>}
            </div>;
          })}
        </details>
        <ListFold title="살아온 곳" items={life.places.map(item => item.label)} onAdd={value => addText("places", value)} onRemove={index => {
          const removed = life.places[index];
          const places = life.places.filter((_, itemIndex) => itemIndex !== index);
          update({ places });
          void remember({ ...life, places }, { kind: "places", value: removed.label });
        }} />
        <ListFold title="직업과 일상" items={life.jobs.map(item => item.year ? `${item.label} · ${item.year}` : item.label)} onAdd={value => addText("jobs", value)} onRemove={index => {
          const removed = life.jobs[index];
          const jobs = life.jobs.filter((_, itemIndex) => itemIndex !== index);
          update({ jobs });
          void remember({ ...life, jobs }, { kind: "jobs", value: removed.label });
        }} />
        <ListFold title="좋아하는 것" items={life.interests.map(item => item.label)} onAdd={value => addText("interests", value)} onRemove={index => {
          const removed = life.interests[index];
          const interests = life.interests.filter((_, itemIndex) => itemIndex !== index);
          update({ interests });
          void remember({ ...life, interests }, { kind: "interests", value: removed.label });
        }} />
        <button className="menu-button" type="button" onClick={() => { void (async () => { const saved = await remember(life); if (saved.ok) setStep("photos"); })(); }}><span>사진으로</span><span aria-hidden="true">↗</span></button>
        <button className="utility" type="button" onClick={() => setStep("photos")}>건너뛰기</button>
      </>}
      {step === "photos" && <>
        <h1>사진</h1>
        <p className="section-note">이야기를 시작하려면 사진이 한 장 이상 필요합니다. 날짜가 없거나 장면을 알아보지 못해도, 가족 정보를 적지 않아도, 민감한 주제를 켜지 않아도 맞는 작품이 있으면 플레이할 수 있습니다. 고른 사진만 읽습니다.</p>
        <p className="section-note">{support.subfolders === "walked" ? "폴더를 고르면 하위 폴더까지 살펴봅니다. 폴더를 여러 번 더할 수 있습니다." : support.subfolders === "browser" ? "이 브라우저가 폴더 안의 파일을 보내 주면 하위 폴더의 사진도 읽습니다. 폴더를 여러 번 더할 수 있습니다." : "이 브라우저에서는 폴더 전체를 고를 수 없습니다. 사진 여러 장을 직접 고르세요."} 사진첩의 앨범과 파일 폴더는 다릅니다. 사진 선택기가 앨범을 보여 주면 그 안에서 고른 사진만 받으며, 앨범 전체를 항상 가져오지는 않습니다.</p>
        <p className="section-note">Google Photos 직접 연결은 켜 두지 않았습니다. 공식 허용 사용 사례가 이 게임의 사진 이용으로 확인되지 않았습니다. Takeout으로 받은 폴더는 압축을 푼 뒤 고릅니다. 사진 옆 기록의 촬영 시각만 구분하고, 파일 수정 시각은 촬영일로 쓰지 않습니다.</p>
        <label className="menu-button file-pick">사진 고르기<input data-import="files" type="file" accept="image/jpeg,image/png,image/webp,image/*,.jpg,.jpeg,.png,.webp,.heic" multiple onChange={event => { void addIncoming(filesFromList(event.target.files ?? [])); event.target.value = ""; }} /></label>
        {support.folder && <button className="utility" type="button" onClick={() => { void addFolder(); }}>폴더 더하기</button>}
        <input className="folder-input" data-import="folder" type="file" multiple tabIndex={-1} aria-hidden="true" ref={folderInput} onChange={event => { void addIncoming(filesFromList(event.target.files ?? [])); event.target.value = ""; }} {...{ webkitdirectory: "", directory: "" }} />
        <p className="section-note">{ready.length}장{years.length ? ` / ${years[0]}–${years[years.length - 1]}` : ""} / 대표로 살펴볼 사진 {Math.min(ready.length, analysisBudget(ready.length))}장. 나머지 사진도 지워지지 않습니다.</p>
        {(drafts.some(item => item.status !== "ready") || passedOver > 0) && <p className="section-note">열 수 없는 파일 {drafts.filter(item => item.status !== "ready").length + passedOver}개는 건너뜁니다. 이 화면이 여는 형식은 JPEG, PNG, WebP입니다.</p>}
        {drafts.some(item => /\.(heic|heif)$/i.test(item.name)) && <p className="section-note">HEIC와 HEIF는 이 브라우저가 열지 못하면 건너뜁니다. JPEG, PNG, WebP로 다시 보낼 수 있습니다.</p>}
        {drafts.some(item => item.dateUncertainty && item.dateUncertainty !== "exact") && <p className="section-note">날짜를 확인할 수 없는 사진이 있습니다. 비워 두면 날짜가 필요 없는 작품에만 쓰고, 날짜나 나이를 지어 넣지 않습니다.</p>}
        <ul className="photo-list">{drafts.slice(Math.min(photoPage, Math.max(0, Math.ceil(drafts.length / PHOTO_PAGE) - 1)) * PHOTO_PAGE, Math.min(photoPage, Math.max(0, Math.ceil(drafts.length / PHOTO_PAGE) - 1)) * PHOTO_PAGE + PHOTO_PAGE).map(item => <li key={item.id}>
          <span>{item.name}</span>
          {item.status === "ready" && <input type="date" aria-label="촬영 날짜" value={item.dateUncertainty === "exact" && item.capturedAt ? item.capturedAt : ""} onChange={event => setCapture(item.id, event.target.value)} />}
          <button className="utility" type="button" onClick={() => { void removeDraft(item.id); }}>빼기</button>
        </li>)}</ul>
        {drafts.length > PHOTO_PAGE && <p className="section-note">{drafts.length}장 중 {Math.min(photoPage, Math.ceil(drafts.length / PHOTO_PAGE) - 1) * PHOTO_PAGE + 1}–{Math.min(drafts.length, (Math.min(photoPage, Math.ceil(drafts.length / PHOTO_PAGE) - 1) + 1) * PHOTO_PAGE)}
          <button className="utility" type="button" onClick={() => setPhotoPage(page => Math.max(0, page - 1))}>이전</button>
          <button className="utility" type="button" onClick={() => setPhotoPage(page => Math.min(page + 1, Math.ceil(drafts.length / PHOTO_PAGE) - 1))}>다음</button>
        </p>}
        {progress && <p role="status" className="section-note">{progress.label} {progress.done} / {progress.total}</p>}
        <button className="menu-button" type="button" disabled={!ready.length || Boolean(progress)} onClick={() => { void classify(); }}><span>이야기를 찾는다</span><span aria-hidden="true">↗</span></button>
        {progress && <button className="utility" type="button" onClick={cancel}>취소</button>}
      </>}
      {step === "review" && <>
        <h1>확인할 장면</h1>
        <p className="section-note">대표 사진만 보여 드립니다. 틀린 장소는 고칠 수 있고, 그대로 두어도 됩니다. 이미 적은 이름과 가족 정보는 다시 묻지 않습니다.</p>
        <ul className="photo-list">{representatives.map(id => {
          const draft = drafts.find(item => item.id === id);
          const edit = editOf(id);
          if (!draft?.blob) return null;
          const known = previews.current.get(id);
          const preview = known ?? URL.createObjectURL(draft.blob);
          if (!known) previews.current.set(id, preview);
          return <li key={id} className="review-row" data-review={id}>
            <img src={preview} alt="" className="review-photo" />
            <div>
              <p>{draft.capturedAt || "날짜 없음"}{draft.capturedClock ? ` ${draft.capturedClock}` : ""}{draft.timeZone === "unspecified" && draft.capturedClock ? " · 시간대 미상" : ""}</p>
              <p className="section-note">{edit.placeSource === "user_confirmed" ? "장소는 직접 고친 내용입니다." : edit.decided ? "장소는 모델의 추정입니다." : "장소가 분명하지 않습니다."} 사물과 태그는 직접 고친 것만 확인된 사실입니다.</p>
              <label className="quiet-field"><span>장소</span>
                <select aria-label="장소" value={edit.placeType} onChange={event => {
                  const place = PLACES.find(item => item.placeType === event.target.value);
                  patchEdit(id, { placeType: event.target.value, placeLabel: place?.ko ?? "미분류", placeSource: "user_confirmed" });
                }}>
                  <option value="unspecified">미분류</option>
                  {placeChoices.map(place => <option key={place.id} value={place.placeType}>{place.ko}</option>)}
                </select>
              </label>
              <div className="chips">{tagChoices.map(tag => {
                const tagId = tag.tag;
                if (!tagId) return null;
                const selected = edit.tags.some(item => item.tag === tagId);
                return <button key={tag.id} type="button" className="utility" aria-pressed={selected} onClick={() => {
                  const current = edit.tags.find(item => item.tag === tagId);
                  const tags = selected ? edit.tags.filter(item => item.tag !== tagId) : [...edit.tags, { tag: tagId, source: "user_confirmed" as const }];
                  const dismissedTags = selected
                    ? current?.source === "user_confirmed" ? edit.dismissedTags : [...edit.dismissedTags, tagId]
                    : edit.dismissedTags.filter(item => item !== tagId);
                  patchEdit(id, { tags, dismissedTags });
                }}>{tag.ko}</button>;
              })}</div>
              <p className="section-note">{edit.objects.length ? edit.objects.map(item => item.value).join(", ") : "표시할 사물이 없습니다."}</p>
              <label className="quiet-field"><span>사물 빼기</span>
                <select aria-label="사물 빼기" value="" onChange={event => {
                  const found = edit.objects.find(item => item.value === event.target.value);
                  if (!found) return;
                  const dismissedObjects = found.source === "user_confirmed" ? edit.dismissedObjects : [...edit.dismissedObjects, found.value];
                  patchEdit(id, { objects: edit.objects.filter(item => item.value !== found.value), dismissedObjects });
                }}>
                  <option value="">유지</option>
                  {edit.objects.map(item => <option key={item.value} value={item.value}>{item.value}</option>)}
                </select>
              </label>
              <label className="quiet-field"><span>사물 더하기</span>
                <select aria-label="사물 더하기" value="" onChange={event => {
                  const found = objectChoices.find(item => item.id === event.target.value);
                  if (found && !edit.objects.some(item => item.value === found.ko)) patchEdit(id, { objects: [...edit.objects, { value: found.ko, source: "user_confirmed" }] });
                }}>
                  <option value="">선택</option>
                  {objectChoices.map(item => <option key={item.id} value={item.id}>{item.ko}</option>)}
                </select>
              </label>
              <label className="quiet-field"><span>짧은 기억</span><input aria-label="짧은 기억" value={edit.note} placeholder="비워 두어도 됩니다" onChange={event => patchEdit(id, { note: event.target.value })} /></label>
              <button className="utility" type="button" onClick={() => patchEdit(id, { excluded: !edit.excluded })}>{edit.excluded ? "이야기에 다시 넣기" : "이 장면은 쓰지 않기"}</button>
            </div>
          </li>;
        })}</ul>
        <button className="menu-button" type="button" onClick={() => { void commit(); }}><span>이 확인으로 이야기를 고른다</span><span aria-hidden="true">↗</span></button>
        <button className="utility" type="button" onClick={() => setStep("photos")}>사진으로 돌아간다</button>
      </>}
      {step === "result" && <>
        <h1>{storyTitle || "아직 이야기가 없습니다"}</h1>
        {prepared ? <p className="section-note">이 기억에 맞춰 고른 작품입니다. 점수는 성공 확률이 아닙니다.</p>
          : <p className="section-note">지금 가진 작품 중에는 이 기억에 맞는 이야기가 없습니다. 사진을 더 골라도 이야기가 생긴다고 약속할 수는 없습니다.</p>}
        {modelNote && <p className="section-note">{modelNote}</p>}
        {prepared && <button className="menu-button" type="button" onClick={() => onPlay(prepared)}><span>이야기를 시작한다</span><span aria-hidden="true">↗</span></button>}
        <button className="utility" type="button" onClick={() => setStep("photos")}>사진으로 돌아간다</button>
      </>}
      {notice && <p role="status" className="notice">{notice}</p>}
      <button className="utility" type="button" onClick={() => { void eraseAll(); }}>이 기기의 기록 지우기</button>
    </div>
  </section>;
}

function ListFold({ title, items, onAdd, onRemove }: { title: string; items: string[]; onAdd: (value: string) => void; onRemove: (index: number) => void }) {
  const [value, setValue] = useState("");
  function commit() {
    if (!value.trim()) return;
    onAdd(value);
    setValue("");
  }
  return <details className="fold" open={items.length > 0}>
    <summary>{title}</summary>
    <div className="quiet-form">
      <Field label="추가"><input value={value} onChange={event => setValue(event.target.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); commit(); } }} /></Field>
      <button className="utility" type="button" onClick={commit}>등록</button>
    </div>
    <ul className="photo-list">{items.map((item, index) => <li key={item + index}><span>{item}</span><button className="utility" type="button" onClick={() => onRemove(index)}>빼기</button></li>)}</ul>
  </details>;
}
