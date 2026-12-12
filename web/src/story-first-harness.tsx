import { useEffect, useMemo, useRef, useState } from "react";
import { blankLife, normalizeLife } from "../../poc/phase1b/005/engine/life.mjs";
import { acceptPickResult, bindingOf } from "../../poc/phase1b/005/engine/photo-slots.mjs";
import {
  addConfirmation,
  assembleDevFixture,
  assemblePartial,
  bindSlot,
  checkComplete,
  childhoodOfferAllowed,
  evaluateStoryFirst,
  freezePlayed,
  pauseRequired,
  rankStoryFirst,
  reachSlot,
  reuseSlot,
  setProgress,
  skipOptional,
  syncRow,
} from "../../poc/phase1b/005/engine/story-first.mjs";
import { OnboardingFlow } from "./onboarding-flow";
import { inspectPickedFile, pickFailureMessage, pickPhotoFromSystem } from "./photo-pick";
import { PhotoSlotView } from "./scene/PhotoSlotView";
import { saveLifeAndRetire, forgetPhoto, packageGate } from "./privacy";
import { resumeStoryFirst, saveStoryFirstAtomic, sweepOrphanDisplays } from "./story-first-save";
import { listPhotoRows, photoUrlsFor, readEpoch, readPhoto, readProfile } from "./vault";
import "./story-first.css";

type Life = ReturnType<typeof blankLife>;
type SlotBinding = { slotId: string; photoId?: string | null; status?: string; childIds?: string[]; confirmation?: Record<string, string> };
type StoryPkg = {
  perspective?: string;
  reachedSlots?: string[];
  slotBindings?: SlotBinding[];
  boundPhotos?: string[];
  progress?: { sceneId?: string; paused?: boolean; completed?: boolean };
  focusChildId?: string | null;
};
type Row = { hash: string; schemaKind?: string; boundPhotos?: string[]; pkg: StoryPkg; slotBindings?: SlotBinding[] };
type Phase = "load" | "onboard" | "match" | "play" | "paused" | "done";

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const MATCH_REASON: Record<string, string> = {
  children_consent: "자녀 주제 동의가 없어 이 작품을 고르지 않습니다.",
  child_view_held: "자녀 관점은 아직 일반 추천에 열지 않습니다.",
  twins_unsupported: "쌍둥이나 같은 반은 이 작품에서 고르지 않습니다.",
  unsupported_age: "이 연령대에 맞는 저작 작품이 없습니다.",
  elementary_held: "초등 저학년 판은 별도 확인 전까지 고르지 않습니다.",
  age_unknown: "나이를 추정하지 않아 이 작품을 고르지 않습니다.",
  focus_required: "이야기의 중심이 될 아이를 골라 주세요.",
  profile_incomplete: "필수 정보가 아직 없습니다.",
};

const HW = [
  { id: "byMe", label: "내가 찍은 아이 사진이다" },
  { id: "together", label: "가족이 함께 나온 사진이다" },
  { id: "byOther", label: "아이 사진인데, 다른 사람이 찍었다" },
  { id: "repick", label: "다른 사진을 고를래" },
];

export function StoryFirstPath({ onBack }: { onBack: () => void }) {
  const [phase, setPhase] = useState<Phase>("load");
  const [life, setLife] = useState<Life>(() => blankLife());
  const [row, setRow] = useState<Row | null>(null);
  const [notice, setNotice] = useState("");
  const [scene, setScene] = useState("start");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [pendingPhoto, setPendingPhoto] = useState<{ id: string; blob: Blob; meta: Record<string, unknown> } | null>(null);
  const [confirmStep, setConfirmStep] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [childIds, setChildIds] = useState<string[]>([]);
  const [reuseList, setReuseList] = useState<{ id: string; name: string }[]>([]);
  const [derivative, setDerivative] = useState("none");
  const pending = useRef<{ requestId: string; epoch: number; slotId: string; sceneId: string; leftScene?: boolean; frozen?: boolean; withdrawn?: boolean; applied?: boolean } | null>(null);
  const epochRef = useRef(0);
  const match = useMemo(() => evaluateStoryFirst(life, { today: today() }), [life]);

  useEffect(() => {
    void (async () => {
      const profile = await readProfile();
      if (profile.ok && profile.value) setLife(normalizeLife(profile.value) as Life);
      const resumed = await resumeStoryFirst();
      if (resumed.ok && resumed.row) {
        const stored = resumed.row as unknown as Row;
        setRow(stored);
        setScene(stored.pkg?.progress?.sceneId ?? "start");
        setPhase(stored.pkg?.progress?.paused ? "paused" : stored.pkg?.progress?.completed ? "done" : "play");
        const ids = stored.boundPhotos ?? stored.pkg?.boundPhotos ?? [];
        setUrls(await photoUrlsFor(ids));
        return;
      }
      setPhase("onboard");
    })();
  }, []);

  async function persist(next: Row, photo?: { id: string; blob: Blob; meta: Record<string, unknown> } | null, sceneId = scene) {
    const clock = await readEpoch();
    if (!clock.ok) { setNotice("저장소에 접근할 수 없습니다."); return false; }
    epochRef.current = clock.value;
    const saved = await saveStoryFirstAtomic({
      epoch: clock.value,
      hash: next.hash,
      row: syncRow(next, next.pkg),
      photo: photo ?? undefined,
      progress: next.pkg.progress,
      sceneId,
    });
    if (!saved.ok) {
      setNotice(saved.reason === "quota" ? "저장 공간이 부족합니다. 마지막 저장 기록은 보존되어 있습니다." : "저장하지 못했습니다. 진행을 확정하지 않습니다.");
      return false;
    }
    setRow(next);
    setScene(sceneId);
    if (photo) setUrls(current => ({ ...current, [photo.id]: URL.createObjectURL(photo.blob) }));
    else {
      const ids = next.pkg.slotBindings?.filter(item => item.photoId).map(item => item.photoId as string) ?? [];
      if (ids.length) setUrls(await photoUrlsFor(ids));
    }
    return true;
  }

  async function finishOnboarding(nextLife: Life) {
    const clock = await readEpoch();
    if (!clock.ok) { setNotice("정보를 저장하지 못했습니다."); return; }
    const saved = await saveLifeAndRetire(clock.value, nextLife, today());
    if (!saved.ok) { setNotice("정보를 저장하지 못했습니다."); return; }
    setLife(nextLife);
    setPhase("match");
  }

  async function startPartial(devFixture = false) {
    const ranked = rankStoryFirst([{ id: "ms-013sf" }], life, { today: today() });
    if (!ranked.length && !devFixture) {
      setNotice("지금 조건에 맞는 작품이 없습니다.");
      return;
    }
    const next = (devFixture
      ? assembleDevFixture({ life, today: today(), packageId: "dev-" + crypto.randomUUID() } as { today?: string; packageId?: string })
      : assemblePartial({ life, match: ranked[0], today: today(), packageId: crypto.randomUUID() } as { today?: string; packageId?: string })) as unknown as Row;
    const started = setProgress(reachSlot(next.pkg, "slot.homework"), { sceneId: "S1", paused: false }) as StoryPkg;
    const packed = syncRow({ ...next, pkg: started }, started) as unknown as Row;
    const ok = await persist(packed, null, "S1");
    if (ok) { setPhase("play"); setNotice(""); }
  }

  async function openPicker(slotId: string) {
    const clock = await readEpoch();
    if (!clock.ok || !row) return;
    const requestId = crypto.randomUUID();
    pending.current = { requestId, epoch: clock.value, slotId, sceneId: scene };
    const picked = await pickPhotoFromSystem();
    const currentEpoch = await readEpoch();
    const incoming = { requestId, epoch: clock.value, slotId, sceneId: scene };
    const gate = acceptPickResult(pending.current, incoming);
    if (!gate.ok || !currentEpoch.ok || currentEpoch.value !== clock.value) {
      setNotice("사진을 다시 골라 주세요.");
      if (pendingPhoto) await sweepOrphanDisplays();
      return;
    }
    if (picked.kind !== "selected" || !picked.file) {
      setNotice(pickFailureMessage(picked.kind, picked.distinguishable));
      return;
    }
    const inspected = await inspectPickedFile(picked.file, life.birthDate ?? "", today());
    if (inspected.kind !== "ready" || !inspected.draft?.blob) {
      setNotice(inspected.reason ?? pickFailureMessage(inspected.kind, inspected.distinguishable));
      return;
    }
    const later = acceptPickResult(pending.current, incoming);
    if (!later.ok) { setNotice("사진을 다시 골라 주세요."); return; }
    setPendingPhoto({
      id: inspected.draft.id,
      blob: inspected.draft.blob,
      meta: { ...inspected.draft, blob: undefined, storyFirst: true, displayCopy: "jpeg-1600" },
    });
    setAnswers({});
    setChildIds(life.children.people.length === 1 && life.children.people[0]?.id ? [life.children.people[0].id] : []);
    setConfirmStep(slotId === "slot.homework" ? "q.hw" : slotId === "slot.childTook" ? "q.ct" : "q.shooter2");
    setUrls(current => ({ ...current, [inspected.draft!.id]: URL.createObjectURL(inspected.draft!.blob!) }));
  }

  async function reuseStored(slotId: string, photoId: string) {
    const photo = await readPhoto(photoId);
    if (!photo?.blob || !row) { setNotice("이전에 둔 사진을 열 수 없습니다."); return; }
    setPendingPhoto({ id: photo.id, blob: photo.blob, meta: { ...photo.meta, storyFirst: true } });
    setConfirmStep(slotId === "slot.homework" ? "q.hw" : slotId === "slot.childTook" ? "q.ct" : "q.shooter2");
    setUrls(current => ({ ...current, [photo.id]: URL.createObjectURL(photo.blob) }));
  }

  async function showReuseChoices() {
    const listed = await listPhotoRows();
    if (!listed.ok) { setReuseList([]); return; }
    setReuseList(listed.value.filter(item => item.blob).map(item => ({ id: item.id, name: String(item.meta?.name ?? item.id) })));
  }

  async function commitBind(slotId: string, extra: Record<string, string> = {}) {
    if (!row || !pendingPhoto) return;
    const confirmation = { ...answers, ...extra };
    if (confirmation["q.hw"] === "repick" || confirmation["q.ct"] === "repick") {
      setPendingPhoto(null);
      setConfirmStep(null);
      setNotice("다른 사진을 골라 주세요.");
      return;
    }
    const bound = bindSlot(row.pkg, {
      slotId,
      photoId: pendingPhoto.id,
      childIds,
      confirmation,
      source: "picker",
      sceneId: scene,
      requestId: pending.current?.requestId,
      childCount: life.children.people.length,
    });
    if (!bound.ok) {
      setNotice(bound.reason === "focus_missing" ? "숙제에는 중심 아이가 나온 사진이 필요합니다." : "사진을 연결하지 못했습니다.");
      return;
    }
    if (pending.current) pending.current.applied = true;
    const packed = syncRow({ ...row, pkg: bound.pkg }, bound.pkg) as unknown as Row;
    const ok = await persist(packed, pendingPhoto, scene);
    if (!ok) return;
    setPendingPhoto(null);
    setConfirmStep(null);
    setNotice("사진을 연결했습니다.");
  }

  async function pauseSlot(slotId: string) {
    if (!row) return;
    const paused = pauseRequired(row.pkg, slotId);
    const packed = syncRow({ ...row, pkg: setProgress(paused, { sceneId: scene, paused: true }) }, paused) as unknown as Row;
    const ok = await persist(packed, null, scene);
    if (ok) setPhase("paused");
  }

  async function skipSlot(slotId: string) {
    if (!row) return;
    const skipped = skipOptional(row.pkg, slotId);
    if (!skipped.ok) { setNotice("이 사진은 건너뛸 수 없습니다."); return; }
    const packed = syncRow({ ...row, pkg: skipped.pkg }, skipped.pkg) as unknown as Row;
    await persist(packed, null, scene);
  }

  async function goScene(nextScene: string, derivativeName = "none") {
    if (!row) return;
    let pkg = row.pkg;
    if (scene === "S1") pkg = freezePlayed(pkg, "S1");
    if (nextScene === "S2" || nextScene === "S3") {
      const reused = reuseSlot(pkg, "slot.print", nextScene === "S2" ? "monitor" : "printFrame");
      if (reused.ok) pkg = reused.pkg;
    }
    if (nextScene === "S4") {
      const reused = reuseSlot(pkg, "slot.memory", "focus");
      if (reused.ok) pkg = reused.pkg;
    }
    if (nextScene === "S7") {
      const reused = reuseSlot(pkg, "slot.exhibit", "printFrame");
      if (reused.ok) pkg = reused.pkg;
    }
    if (nextScene === "E1") {
      const reused = reuseSlot(pkg, "slot.credit", "none");
      if (reused.ok) pkg = reused.pkg;
    }
    if (nextScene === "S8") pkg = reachSlot(pkg, "slot.childTook");
    pkg = setProgress(pkg, { sceneId: nextScene, paused: false });
    const packed = syncRow({ ...row, pkg }, pkg) as unknown as Row;
    const ok = await persist(packed, null, nextScene);
    if (ok) setDerivative(derivativeName);
  }

  async function finish() {
    if (!row) return;
    const ids = new Set((row.pkg.slotBindings ?? []).filter(item => item.photoId && item.status === "bound").map(item => item.photoId as string));
    const gate = checkComplete(row.pkg, ids);
    if (!gate.ok) { setNotice(gate.reason === "photo_required" ? "완결하려면 실제 사진이 한 장 이상 연결되어 있어야 합니다." : "도달한 필수 사진이 아직 연결되지 않았습니다."); return; }
    const pkg = setProgress(freezePlayed(row.pkg, scene), { sceneId: "done", completed: true });
    const packed = syncRow({ ...row, pkg }, pkg) as unknown as Row;
    const ok = await persist(packed, null, "done");
    if (ok) setPhase("done");
  }

  async function withdrawParents() {
    if (!row) return;
    const nextLife = { ...life, consent: { ...life.consent, parents: "withdrawn" } };
    const clock = await readEpoch();
    if (!clock.ok) return;
    const saved = await saveLifeAndRetire(clock.value, nextLife, today());
    setLife(nextLife);
    if (saved.ok && saved.retired.includes(row.hash)) {
      setNotice("동의를 철회해 이 작품은 이어지지 않습니다.");
      setRow(null);
      setPhase("match");
    } else {
      const gate = await packageGate(row.hash);
      if (gate !== "ok") { setNotice("동의를 철회해 이 작품은 이어지지 않습니다."); setPhase("match"); }
    }
  }

  async function deleteBound() {
    const homework = row ? bindingOf(row.pkg, "slot.homework") : null;
    if (!homework?.photoId) return;
    const removed = await forgetPhoto(homework.photoId);
    if (removed.ok) {
      setNotice("사진을 지웠습니다. 연결된 작품은 이어지지 않습니다.");
      setRow(null);
      setPhase("match");
    }
  }

  const homework = row ? bindingOf(row.pkg, "slot.homework") : null;
  const homeworkUrl = pendingPhoto ? urls[pendingPhoto.id] : homework?.photoId ? urls[homework.photoId] : null;
  const people = life.children?.people ?? [];

  if (phase === "load") return <section className="sf-harness"><p className="sf-status">불러오는 중</p></section>;
  if (phase === "onboard") return (
    <>
      {notice && <p className="sf-status" role="alert">{notice}</p>}
      <OnboardingFlow initial={life} onBack={onBack} onComplete={next => void finishOnboarding(next)} />
    </>
  );

  return (
    <section className="sf-harness" data-phase={phase} data-scene={scene}>
      <header className="sf-harness-head">
        <button className="utility" type="button" onClick={onBack}>타이틀로</button>
        <p className="sf-progress-label">개발용 검증</p>
      </header>
      <div className="sf-harness-body">
        <p className="sf-harness-banner">개발용 검증 화면입니다. 장면과 연출은 임시이며, 실제 작품 화면이 아닙니다.</p>
        {phase === "match" && (
          <>
            <h1>작품 선정</h1>
            <p className="sf-status" data-match={match.supported ? "supported" : match.reason}>
              {match.supported ? `관점 ${match.perspective} · 사진 없이 시작할 수 있습니다.` : (MATCH_REASON[match.reason ?? ""] ?? "지금 조건에 맞는 작품이 없습니다.")}
            </p>
            {match.supported && <button className="sf-primary" type="button" data-action="start" onClick={() => void startPartial(false)}>사진 없이 시작</button>}
            {!match.supported && <button className="sf-primary" type="button" data-action="fixture" onClick={() => void startPartial(true)}>슬롯 계약 검증용 부분 패키지</button>}
            <div className="sf-actions">
              <button type="button" onClick={() => setPhase("onboard")}>정보 다시 보기</button>
              <button type="button" data-action="resume" onClick={() => void resumeStoryFirst().then(async result => {
                if (!result.ok) { setNotice("이어할 기록이 없습니다."); return; }
                setRow(result.row as unknown as Row);
                setScene((result.row as unknown as Row).pkg?.progress?.sceneId ?? "S1");
                setPhase("play");
              })}>이어하기</button>
            </div>
          </>
        )}
        {(phase === "play" || phase === "paused") && row && (
          <>
            <h1>{scene === "start" ? "시작" : scene}</h1>
            <p className="sf-status">부분 패키지 · {row.pkg.perspective} · 도달 슬롯 {(row.pkg.reachedSlots ?? []).join(", ") || "없음"}</p>
            {scene === "S1" && (
              <>
                <div className="sf-phone" aria-label="게임 속 휴대전화">
                  <p>휴대전화</p>
                  <button type="button" data-action="open-phone" onClick={() => void openPicker("slot.homework")}>사진첩 열기</button>
                  <button type="button" data-action="reuse-open" onClick={() => void showReuseChoices()}>이전에 둔 사진에서 고르기</button>
                  <button type="button" data-action="pause" onClick={() => void pauseSlot("slot.homework")}>오늘은 그만 두고 저장</button>
                </div>
                {reuseList.length > 0 && (
                  <div className="sf-reuse">
                    {reuseList.map(item => <button key={item.id} type="button" onClick={() => void reuseStored("slot.homework", item.id)}>{item.name}</button>)}
                  </div>
                )}
                {homeworkUrl && <PhotoSlotView photoUrl={homeworkUrl} derivative="phoneScreen" />}
                {confirmStep === "q.hw" && HW.map(item => (
                  <button key={item.id} type="button" className="sf-choice" data-answer={item.id} onClick={() => {
                    setAnswers(current => ({ ...current, "q.hw": item.id }));
                    if (item.id === "repick") { setPendingPhoto(null); setConfirmStep(null); return; }
                    setConfirmStep(item.id === "together" ? "q.shooter" : people.length > 1 ? "q.childrenInPhoto" : "q.album");
                  }}>{item.label}</button>
                ))}
                {confirmStep === "q.shooter" && ["other", "self", "unknown"].map(id => (
                  <button key={id} type="button" className="sf-choice" data-answer={id} onClick={() => {
                    setAnswers(current => ({ ...current, "q.shooter": id }));
                    setConfirmStep("q.togetherBoth");
                  }}>{id === "other" ? "다른 사람이 찍어 줬다" : id === "self" ? "내가 팔을 뻗어 찍었다" : "기억나지 않는다"}</button>
                ))}
                {confirmStep === "q.togetherBoth" && ["yes", "no", "unknown"].map(id => (
                  <button key={id} type="button" className="sf-choice" data-answer={"together-" + id} onClick={() => {
                    setAnswers(current => ({ ...current, togetherBoth: id }));
                    setConfirmStep(people.length > 1 ? "q.childrenInPhoto" : "q.album");
                  }}>{id === "yes" ? "중심 아이와 내가 함께 나왔다" : id === "no" ? "함께 나오지 않았다" : "잘 모르겠다"}</button>
                ))}
                {confirmStep === "q.childrenInPhoto" && (
                  <div>
                    {people.map((child, index) => (
                      <button key={child.id ?? index} type="button" className="sf-choice" data-child={child.id} onClick={() => setChildIds(current => current.includes(child.id!) ? current.filter(id => id !== child.id) : [...current, child.id!])}>
                        {child.name || `${index + 1}번째 아이`}{childIds.includes(child.id!) ? " · 선택됨" : ""}
                      </button>
                    ))}
                    <button type="button" className="sf-choice" onClick={() => { setAnswers(current => ({ ...current, "q.childrenInPhoto": childIds.join(",") || "unknown" })); setConfirmStep("q.album"); }}>이 아이들로 확인</button>
                    <button type="button" className="sf-choice" onClick={() => { setAnswers(current => ({ ...current, "q.childrenInPhoto": "unknown" })); setConfirmStep("q.album"); }}>모르겠다</button>
                  </div>
                )}
                {confirmStep === "q.album" && ["few", "many", "uncounted"].map(id => (
                  <button key={id} type="button" className="sf-choice" data-answer={"album-" + id} onClick={() => { setAnswers(current => ({ ...current, "q.album": id })); setConfirmStep("q.face"); }}>
                    {id === "few" ? "거의 없었다" : id === "many" ? "꽤 있었다" : "세어 본 적 없다"}
                  </button>
                ))}
                {confirmStep === "q.face" && ["lensSmile", "smileAway", "lensSerious", "other"].map(id => (
                  <button key={id} type="button" className="sf-choice" data-answer={"face-" + id} onClick={() => void commitBind("slot.homework", { "q.face": id })}>
                    {id === "lensSmile" ? "카메라를 보며 웃고 있다" : id === "smileAway" ? "다른 데를 보며 웃고 있다" : id === "lensSerious" ? "웃지 않고 카메라를 본다" : "다른 데 푹 빠져 있거나, 잘 보이지 않는다"}
                  </button>
                ))}
                {homework?.status === "bound" && <button className="sf-primary" type="button" data-action="to-s2" onClick={() => void goScene("S2", "monitor")}>다음 장면으로</button>}
              </>
            )}
            {(scene === "S2" || scene === "S3" || scene === "S4" || scene === "S7") && (
              <>
                <PhotoSlotView photoUrl={homework?.photoId ? urls[homework.photoId] : null} derivative={scene === "S2" ? "monitor" : scene === "S4" ? "focus" : "printFrame"} />
                {scene === "S4" && (
                  <div className="sf-actions">
                    {["shadow", "reflection", "edge", "none"].map(id => (
                      <button key={id} type="button" data-answer={"trace-" + id} onClick={() => {
                        if (!row) return;
                        const next = addConfirmation(row.pkg, "slot.homework", { "q.trace": id }, { source: "S4", sceneId: "S4" });
                        if (next.ok) void persist(syncRow({ ...row, pkg: next.pkg }, next.pkg) as unknown as Row, null, "S4");
                      }}>{id === "shadow" ? "그림자가 있다" : id === "reflection" ? "어딘가에 비쳐 있다" : id === "edge" ? "손끝이나 발끝이 걸려 있다" : "찾지 못했다"}</button>
                    ))}
                  </div>
                )}
                <div className="sf-actions">
                  {scene === "S2" && <button type="button" data-action="to-s3" onClick={() => void goScene("S3", "printFrame")}>인화 장면</button>}
                  {scene === "S3" && <button type="button" data-action="to-s4" onClick={() => void goScene("S4", "focus")}>회상 장면</button>}
                  {scene === "S4" && <button type="button" data-action="to-s7" onClick={() => void goScene("S7", "printFrame")}>전시 장면</button>}
                  {scene === "S7" && <button type="button" data-action="to-s8" onClick={() => void goScene("S8")}>이후 장면</button>}
                </div>
              </>
            )}
            {scene === "S8" && (
              <>
                <p className="sf-status">선택 슬롯은 건너뛸 수 있습니다.</p>
                <div className="sf-phone" aria-label="선택 사진">
                  <button type="button" data-action="child-took" onClick={() => void openPicker("slot.childTook")}>아이가 찍은 사진 찾아보기</button>
                  <button type="button" data-action="skip-child-took" onClick={() => void skipSlot("slot.childTook")}>아이가 찍은 사진 건너뛰기</button>
                  {childhoodOfferAllowed(life, row.pkg.perspective) && (
                    <>
                      <button type="button" data-action="childhood" onClick={() => void openPicker("slot.childhood")}>어릴 적 사진 찾아보기</button>
                      <button type="button" data-action="skip-childhood" onClick={() => void skipSlot("slot.childhood")}>어릴 적 사진 없음</button>
                      <button type="button" data-action="stop-childhood" onClick={() => void skipSlot("slot.childhood")}>그만 찾는다</button>
                    </>
                  )}
                </div>
                {pendingPhoto && confirmStep === "q.ct" && ["me", "notMe", "repick"].map(id => (
                  <button key={id} type="button" className="sf-choice" onClick={() => void commitBind("slot.childTook", { "q.ct": id })}>
                    {id === "me" ? "아이가 찍었다. 내가 나온다" : id === "notMe" ? "아이가 찍었다. 내가 안 나온다" : "다른 사진이다. 다시 고를래"}
                  </button>
                ))}
                {pendingPhoto && confirmStep === "q.shooter2" && ["father", "mother", "family", "studio", "unknown", "undisclosed"].map(id => (
                  <button key={id} type="button" className="sf-choice" onClick={() => void commitBind("slot.childhood", { "q.shooter2": id })}>
                    {id === "father" ? "아빠 — 확실하다" : id === "mother" ? "엄마 — 확실하다" : id === "family" ? "다른 가족 — 확실하다" : id === "studio" ? "사진관이나 학교" : id === "unknown" ? "모르겠다" : "말하지 않을래요"}
                  </button>
                ))}
                <button className="sf-primary" type="button" data-action="to-ending" onClick={() => void goScene("E1", "none")}>완결 확인으로</button>
              </>
            )}
            {scene === "E1" && (
              <>
                <PhotoSlotView photoUrl={homework?.photoId ? urls[homework.photoId] : null} derivative="none" unfiltered />
                <p className="sf-status">필터 없는 1600px JPEG 표시본입니다.</p>
                <button className="sf-primary" type="button" data-action="complete" onClick={() => void finish()}>완결 조건 확인</button>
              </>
            )}
            {phase === "paused" && <button className="sf-primary" type="button" data-action="continue" onClick={() => setPhase("play")}>이어서 고르기</button>}
            <div className="sf-dev-tools">
              <button type="button" data-action="save" onClick={() => row && void persist(row, null, scene)}>지금 저장</button>
              <button type="button" data-action="withdraw" onClick={() => void withdrawParents()}>부모 주제 동의 철회</button>
              <button type="button" data-action="delete-photo" onClick={() => void deleteBound()}>연결 사진 삭제</button>
              <button type="button" onClick={() => { setDerivative("mono"); }}>흑백 표시</button>
              <button type="button" onClick={() => { setDerivative("sepia"); }}>세피아 표시</button>
              <button type="button" onClick={() => { setDerivative("none"); }}>필터 없는 표시본</button>
            </div>
            {derivative !== "none" && homework?.photoId && <PhotoSlotView photoUrl={urls[homework.photoId]} derivative={derivative} />}
          </>
        )}
        {phase === "done" && (
          <>
            <h1>완결 조건 통과</h1>
            <PhotoSlotView photoUrl={homework?.photoId ? urls[homework.photoId] : null} unfiltered />
            <p className="sf-status">실제 사진이 연결된 상태로 저장되어 있습니다.</p>
          </>
        )}
        {notice && <p className="sf-status" role="status">{notice}</p>}
      </div>
    </section>
  );
}
