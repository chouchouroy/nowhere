import { useRef, useState } from "react";
import { personalize } from "../../poc/phase1b/005/engine/personalize.mjs";
import { blankLife, datasetFrom, interpretCapture, validateBirth } from "../../poc/phase1b/005/engine/life.mjs";
import { analysisBudget, chooseRepresentatives } from "../../poc/phase1b/005/engine/select.mjs";
import { buildProfile } from "../../poc/phase1b/005/engine/profile.mjs";
import { library } from "./bundle";
import { localEntry, type Entry } from "./catalog";
import { inspectFile, type PhotoDraft } from "./photos";
import { clearVault, listPackages, readCache, saveCache, savePackage, savePhoto, saveProfile } from "./vault";
import { VISION_VERSION, loadVision } from "./vision";

type Life = ReturnType<typeof blankLife>;
type Step = "birth" | "more" | "photos" | "result";
type Progress = { label: string; done: number; total: number } | null;

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="quiet-field"><span>{label}</span>{children}</label>;
}

export function Onboarding({ onPlay, onSamples, onBack, onErase }: {
  onPlay: (entry: Entry) => void;
  onSamples: () => void;
  onBack: () => void;
  onErase: () => Promise<void> | void;
}) {
  const [step, setStep] = useState<Step>("birth");
  const [life, setLife] = useState<Life>(() => blankLife("local-" + crypto.randomUUID()));
  const [drafts, setDrafts] = useState<PhotoDraft[]>([]);
  const [progress, setProgress] = useState<Progress>(null);
  const [notice, setNotice] = useState("");
  const [modelNote, setModelNote] = useState("");
  const [storyTitle, setStoryTitle] = useState("");
  const [prepared, setPrepared] = useState<Entry | null>(null);
  const stop = useRef(false);
  const stamp = today();
  const ready = drafts.filter(item => item.status === "ready");
  const years = ready.map(item => item.capturedAt?.slice(0, 4)).filter((year): year is string => Boolean(year)).sort();

  function update(patch: Partial<Life>) {
    setLife(current => ({ ...current, ...patch }));
  }

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    stop.current = false;
    const list = [...files];
    setProgress({ label: "사진을 읽고 있습니다", done: 0, total: list.length });
    const next: PhotoDraft[] = [];
    for (let index = 0; index < list.length; index++) {
      if (stop.current) break;
      next.push(await inspectFile(list[index], life.birthDate ?? "", stamp));
      setProgress({ label: "사진을 읽고 있습니다", done: index + 1, total: list.length });
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    setDrafts(current => {
      const seen = new Set(current.map(item => item.id));
      return [...current, ...next.filter(item => !seen.has(item.id))];
    });
    setProgress(null);
  }

  function setCapture(id: string, value: string) {
    const when = interpretCapture({ exifDate: value, birthDate: life.birthDate ?? "", today: stamp });
    setDrafts(current => current.map(item => item.id === id ? {
      ...item, capturedAt: when.capturedAt, dateUncertainty: when.dateUncertainty, dateSource: when.dateUncertainty === "exact" ? "user_confirmed" : "missing",
      stage: when.stage, age: when.age, ownLife: when.ownLife,
    } : item));
  }

  async function assemble() {
    stop.current = false;
    setNotice("");
    setPrepared(null);
    const usable = drafts.filter(item => item.status === "ready" && item.blob);
    const selected = chooseRepresentatives(usable.map(item => ({
      id: item.id, hash: item.hash, phash: item.phash, stage: item.stage ?? undefined, capturedAt: item.capturedAt ?? undefined, sharpness: item.sharpness,
    })));
    setProgress({ label: "인식 모델을 준비하고 있습니다", done: 0, total: 1 });
    const vision = await loadVision(state => setProgress({ label: "인식 모델을 받고 있습니다", done: state.loaded, total: state.total }));
    if (!vision) setModelNote("이 브라우저에서 사진 인식 모델을 열지 못했습니다. 촬영 날짜와 직접 확인한 정보만 사용합니다.");
    const observations = new Map<string, Awaited<ReturnType<NonNullable<typeof vision>>>>();
    let seen = 0;
    for (const id of selected.analyzed) {
      if (stop.current) { setProgress(null); return; }
      const draft = usable.find(item => item.id === id);
      seen += 1;
      setProgress({ label: "대표 사진을 보고 있습니다", done: seen, total: selected.analyzed.length });
      if (!vision || !draft?.blob) continue;
      const key = `${id}:${VISION_VERSION}`;
      const cached = await readCache(key);
      const observation = cached ?? await vision(draft.blob);
      if (!cached) await saveCache(key, observation);
      observations.set(id, observation);
    }
    for (const draft of usable) {
      const saved = await savePhoto({
        id: draft.id, blob: draft.blob as Blob,
        meta: { id: draft.id, name: draft.name, capturedAt: draft.capturedAt ?? null, dateUncertainty: draft.dateUncertainty ?? "missing" },
      });
      if (!saved.ok) {
        setNotice(saved.reason === "quota" ? "저장 공간이 부족합니다. 사진 수를 줄여 다시 시도해 주세요." : "이 브라우저에 사진을 저장할 수 없습니다.");
        setProgress(null);
        return;
      }
    }
    const stored = await saveProfile(life);
    if (!stored.ok) {
      setNotice(stored.reason === "quota" ? "저장 공간이 부족합니다." : "프로필을 이 기기에 저장할 수 없습니다.");
      setProgress(null);
      return;
    }
    const photos = usable.map(draft => {
      const observation = observations.get(draft.id);
      return {
        id: draft.id,
        capturedAt: draft.capturedAt,
        dateSource: draft.dateSource ?? "missing",
        placeType: observation?.placeType ?? "unspecified",
        placeLabel: observation?.placeLabel ?? "미분류",
        visual: observation?.visual ?? "확인되지 않은 장면",
        explicitTags: observation?.explicitTags ?? [],
        objects: observation?.objects ?? [],
        sensitivity: observation?.sensitive ?? null,
        placeSource: observation ? "model_estimate" : "unknown",
        excluded: false,
      };
    });
    let profile;
    try { profile = buildProfile(datasetFrom({ life, photos, today: stamp })); }
    catch { setNotice("생년월일을 확인해 주세요."); setProgress(null); return; }
    const previous = await listPackages();
    const history = previous.map(item => {
      const row = item as { storyId?: string; twist?: string };
      return { storyId: row.storyId, twist: row.twist };
    }).filter(item => item.storyId);
    const result = personalize({ library, profile, presentYear: Number(stamp.slice(0, 4)), history });
    setProgress(null);
    if (!result.pkg || !result.story) {
      setStoryTitle("");
      setStep("result");
      return;
    }
    await savePackage(result.pkg.hash, { hash: result.pkg.hash, storyId: result.story.id, twist: result.story.taxonomy?.twist ?? null, pkg: result.pkg });
    setPrepared(localEntry(result.pkg, result.story));
    setStoryTitle(result.story.title);
    setStep("result");
  }

  return <section className="foyer" data-screen="profile">
    <header className="foyer-head"><span className="wordmark" aria-label="NOWHERE"><span>NOW</span><span>HERE</span></span>
      <button className="utility" type="button" onClick={onBack}>돌아가기</button></header>
    <div className="foyer-inner">
      {step === "birth" && <>
        <h1>당신의 시간</h1>
        <p className="section-note">이름과 생일만 적어도 됩니다. 사진과 적은 내용은 이 기기에만 있습니다.</p>
        <div className="quiet-form">
          <Field label="이름 또는 별명"><input value={life.name ?? ""} onChange={event => update({ name: event.target.value || null })} autoComplete="nickname" /></Field>
          <Field label="생년월일"><input type="date" value={life.birthDate ?? ""} onChange={event => update({ birthDate: event.target.value || null })} required /></Field>
        </div>
        <button className="menu-button" type="button" onClick={() => {
          const birth = validateBirth(life.birthDate ?? "", stamp);
          if (!birth.ok) { setNotice("생년월일을 확인해 주세요."); return; }
          setNotice("");
          setStep("more");
        }}><span>다음</span><span aria-hidden="true">↗</span></button>
      </>}
      {step === "more" && <>
        <h1>더 알고 싶은 것</h1>
        <p className="section-note">적지 않아도 됩니다. 많이 적을수록 좋은 이야기가 생긴다는 뜻은 아닙니다.</p>
        <details className="fold"><summary>배우자 및 결혼</summary>
          <button className="utility" type="button" onClick={() => update({ marriage: { state: "not_applicable", year: null, name: null } })}>해당 없음</button>
          <Field label="결혼한 해"><input inputMode="numeric" value={life.marriage.year ?? ""} onChange={event => update({ marriage: { state: "provided", year: event.target.value ? Number(event.target.value) : null, name: life.marriage.name } })} /></Field>
          <Field label="이름 또는 별명"><input value={life.marriage.name ?? ""} onChange={event => update({ marriage: { state: "provided", year: life.marriage.year, name: event.target.value || null } })} /></Field>
        </details>
        <details className="fold"><summary>자녀</summary>
          <button className="utility" type="button" onClick={() => update({ children: { state: "not_applicable", people: [] } })}>해당 없음</button>
          {life.children.people.map((child, index) => <div key={index} className="quiet-form">
            <Field label="이름 또는 별명"><input value={child.name ?? ""} onChange={event => {
              const people = life.children.people.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value || null } : item);
              update({ children: { state: "provided", people } });
            }} /></Field>
            <Field label="태어난 해"><input inputMode="numeric" value={child.birthYear ?? ""} onChange={event => {
              const people = life.children.people.map((item, itemIndex) => itemIndex === index ? { ...item, birthYear: event.target.value ? Number(event.target.value) : null } : item);
              update({ children: { state: "provided", people } });
            }} /></Field>
          </div>)}
          <button className="utility" type="button" onClick={() => update({ children: { state: "provided", people: [...life.children.people, { name: null, birthYear: null }] } })}>한 명 더</button>
        </details>
        <details className="fold"><summary>살아온 곳</summary>
          <Field label="지역"><input onKeyDown={event => {
            if (event.key !== "Enter") return;
            const value = event.currentTarget.value.trim();
            if (!value) return;
            update({ places: [...life.places, { label: value }] });
            event.currentTarget.value = "";
          }} placeholder="입력 후 Enter" /></Field>
        </details>
        <details className="fold"><summary>직업과 일상</summary>
          <Field label="하던 일"><input onKeyDown={event => {
            if (event.key !== "Enter") return;
            const value = event.currentTarget.value.trim();
            if (!value) return;
            update({ jobs: [...life.jobs, { label: value, year: null }] });
            event.currentTarget.value = "";
          }} placeholder="입력 후 Enter" /></Field>
        </details>
        <details className="fold"><summary>좋아하는 것</summary>
          <Field label="취미"><input onKeyDown={event => {
            if (event.key !== "Enter") return;
            const value = event.currentTarget.value.trim();
            if (!value) return;
            update({ interests: [...life.interests, value] });
            event.currentTarget.value = "";
          }} placeholder="입력 후 Enter" /></Field>
        </details>
        <button className="menu-button" type="button" onClick={() => setStep("photos")}><span>사진으로</span><span aria-hidden="true">↗</span></button>
        <button className="utility" type="button" onClick={() => setStep("photos")}>건너뛰기</button>
      </>}
      {step === "photos" && <>
        <h1>사진</h1>
        <p className="section-note">고른 사진만 읽습니다. 기기 전체의 사진 보관함은 열지 않습니다.</p>
        <label className="menu-button file-pick">사진 고르기<input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp,.heic" multiple onChange={event => { void addFiles(event.target.files); event.target.value = ""; }} /></label>
        <label className="utility file-pick">폴더<input type="file" multiple onChange={event => { void addFiles(event.target.files); event.target.value = ""; }} {...{ webkitdirectory: "", directory: "" }} /></label>
        <p className="section-note">{ready.length}장{years.length ? ` / ${years[0]}–${years[years.length - 1]}` : ""} / 분석 후보 {Math.min(ready.length, analysisBudget(ready.length))}장</p>
        {drafts.some(item => item.status !== "ready") && <p className="section-note">열 수 없는 파일 {drafts.filter(item => item.status !== "ready").length}개는 건너뜁니다.</p>}
        {drafts.some(item => item.dateUncertainty && item.dateUncertainty !== "exact") && <p className="section-note">날짜를 확인할 수 없는 사진이 있습니다. 비워 두면 이야기 선정에 쓰지 않습니다.</p>}
        <ul className="photo-list">{drafts.map(item => <li key={item.id}>
          <span>{item.name}</span>
          {item.status === "ready" && item.dateUncertainty !== "exact" && <input type="date" aria-label="촬영 날짜" onChange={event => setCapture(item.id, event.target.value)} />}
          <button className="utility" type="button" onClick={() => setDrafts(current => current.filter(photo => photo.id !== item.id))}>빼기</button>
        </li>)}</ul>
        {progress && <p role="status" className="section-note">{progress.label} {progress.done} / {progress.total}</p>}
        <button className="menu-button" type="button" disabled={!ready.length || Boolean(progress)} onClick={() => { void assemble(); }}><span>이야기를 찾는다</span><span aria-hidden="true">↗</span></button>
        {progress && <button className="utility" type="button" onClick={() => { stop.current = true; }}>취소</button>}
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
      <button className="utility" type="button" onClick={onSamples}>개발용 샘플</button>
      <button className="utility" type="button" onClick={async () => { await clearVault(); await onErase(); setDrafts([]); setPrepared(null); setNotice("이 기기의 프로필과 사진을 지웠습니다."); }}>이 기기의 기록 지우기</button>
    </div>
  </section>;
}
