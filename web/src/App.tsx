import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { advance, choose, createSession, openChapter, openFinale, openHidden, present } from "../../poc/phase1b/005/engine/play.mjs";
import { STAGE_LABEL, clueLabel, memoryIndex, type Entry, type MemoryCard } from "./catalog";
import { assetUrl, chapterDirection, directionFor, roleFor, titleDirection } from "./direction";
import { Projection } from "./projection";
import { createAudio } from "./audio";
import { Onboarding } from "./onboarding";
import { StoryFirstPath } from "./story-first-harness";
import { legacyPackageGate as packageGate, samePrivacyTab } from "./privacy";
import { PLAYTESTS } from "./playtests";
import { deleteSave, loadSettings, readSave, resumeSave, saveProgress, storeSettings, type Settings } from "./save";
import { photoUrlsFor, releasePhotoUrls, vaultGate } from "./vault";

type Screen = "title" | "library" | "settings" | "play" | "profile" | "storyfirst";
type Session = ReturnType<typeof createSession>;
type View = ReturnType<typeof present>;
type Overlay = "log" | "pause" | null;
type Beat = {
  kind: string; text?: string; speaker?: string; label?: string; clue?: string; caption?: string; record?: string;
  cases?: Array<{ date?: string; place?: string; label?: string }>;
  credits?: { entries?: Array<MemoryCard & { memoryId: string }> };
  prompt?: string;
};

const audio = createAudio();
function devLibraryRequested() {
  return new URLSearchParams(window.location.search).has("dev") && window.location.hash === "#library";
}
function devStoryFirstRequested() {
  return new URLSearchParams(window.location.search).has("dev") && window.location.hash === "#story-first";
}
const readMessages = {
  empty: "이어할 기록이 없습니다.",
  mismatch: "이 기기에서 실행할 수 없는 작품 규격입니다. 기존 기록은 보존되어 있습니다.",
  corrupt: "저장 기록이 손상되었습니다. 기존 기록은 보존되어 있습니다.",
  access: "브라우저 저장소에 접근할 수 없습니다.",
  retired: "지운 정보가 들어간 작품이라 이어할 수 없습니다.",
  uncertain: "개인정보 철회 기록을 확인하지 못해 이 기기의 작품을 열지 않습니다.",
  absent: "이 기기에 작품과 사진이 함께 남아 있지 않아 열지 않습니다.",
};
const writeMessages = {
  access: "이 브라우저에 현재 진행을 저장할 수 없습니다.",
  quota: "저장 공간이 부족합니다. 마지막 저장 기록은 보존되어 있습니다.",
  conflict: "다른 탭에서 저장 기록이 바뀌었습니다. 이 탭의 진행은 저장되지 않습니다.",
  retired: "지운 정보가 들어간 진행은 저장하지 않습니다.",
  uncertain: "개인정보 철회 기록을 확인하지 못해 진행을 저장하지 않습니다.",
  stale: "다른 곳에서 기록이 지워져 이 진행은 저장하지 않습니다.",
  absent: "이 기기에 작품과 사진이 함께 남아 있지 않아 진행을 저장하지 않습니다.",
};

function Mark({ ending = false }: { ending?: boolean }) {
  return <span role="img" className={`wordmark ${ending ? "wordmark-ending" : ""}`} aria-label={ending ? "NOW HERE" : "NOWHERE"}><span>NOW</span><span>HERE</span></span>;
}
function Sigil() {
  return <span className="sigil" aria-hidden="true"><i /><i /><i /></span>;
}
function MenuButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button className="menu-button" type="button" onClick={onClick}><span>{children}</span><span aria-hidden="true">↗</span></button>;
}

function Modal({ title, onClose, children, log = false }: { title: string; onClose: () => void; children: ReactNode; log?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} className={`sheet ${log ? "sheet-log" : ""}`} aria-label={title} onCancel={event => { event.preventDefault(); onClose(); }}>
      <div className="sheet-head"><h2>{title}</h2><button type="button" className="utility" onClick={onClose}>닫기</button></div>
      {children}
    </dialog>
  );
}

export function App() {
  const [screen, setScreen] = useState<Screen>(() => devStoryFirstRequested() ? "storyfirst" : devLibraryRequested() ? "library" : "title");
  const [settingsBack, setSettingsBack] = useState<Screen>("title");
  const [settings, setSettings] = useState(loadSettings);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [notice, setNotice] = useState("");
  const [saveWarning, setSaveWarning] = useState("");
  const [choice, selectChoice] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ item: Entry; raw: string | null | undefined } | null>(null);
  const [resuming, setResuming] = useState(false);
  const [deleteRecord, setDeleteRecord] = useState<string | null>(null);
  const [hasSave, setHasSave] = useState(() => {
    const read = readSave();
    return !read.ok || read.raw !== null;
  });
  const [tick, setTick] = useState(0);
  const [samples, setSamples] = useState<Entry[] | null>(null);
  const reduced = useRef(window.matchMedia("(prefers-reduced-motion: reduce)"));
  const saveChain = useRef(Promise.resolve());
  const expectedSave = useRef<string | null | undefined>(undefined);
  const choiceTimer = useRef<number | undefined>(undefined);
  const root = useRef<HTMLElement>(null);
  const progressButton = useRef<HTMLButtonElement>(null);
  const entryRef = useRef<Entry | null>(null);
  entryRef.current = entry;
  const focusProgress = useRef(false);
  const nextChoice = useRef(false);
  const opening = useRef(false);
  const view = session ? present(session) : null;
  const showing = screen === "play" && view && entry;
  const beat = view?.presented as Beat | null;
  const memories = useMemo(() => entry ? memoryIndex(entry.pkg) : new Map<string, MemoryCard>(), [entry]);
  const direction = showing ? directionFor(entry, view) : titleDirection;
  const quiet = Boolean(overlay || (screen === "settings" && settingsBack === "play") || direction.sound === "silence");
  const sound = quiet ? "silence" : direction.sound;
  const score = quiet ? undefined : direction.score;
  const isReveal = showing && !view.pendingChoice && beat?.kind === "record";

  useEffect(() => {
    audio.configure(settings);
    document.documentElement.style.setProperty("--text-scale", String(settings.textScale));
  }, [settings]);
  useEffect(() => { audio.cue(sound, score); }, [sound, score]);
  useEffect(() => {
    if (overlay || screen !== "play") audio.clearFoley();
  }, [screen, overlay]);
  useEffect(() => {
    const reactToStorage = () => {
      const read = readSave();
      setHasSave(!read.ok || read.raw !== null || Boolean(session));
    };
    document.addEventListener("visibilitychange", audio.sync);
    window.addEventListener("storage", reactToStorage);
    return () => {
      document.removeEventListener("visibilitychange", audio.sync);
      window.removeEventListener("storage", reactToStorage);
    };
  }, [session]);
  useEffect(() => () => window.clearTimeout(choiceTimer.current), []);
  useEffect(() => {
    if (screen !== "library") return;
    let live = true;
    void import("./catalog-samples").then(mod => { if (live) setSamples(mod.CATALOG); });
    return () => { live = false; };
  }, [screen]);
  useEffect(() => {
    if (focusProgress.current) {
      focusProgress.current = false;
      if (view?.pendingChoice) root.current?.querySelector<HTMLButtonElement>(".choices button")?.focus();
      else (progressButton.current ?? root.current?.querySelector<HTMLButtonElement>(".chapter-node:enabled, .discovery button, .ended button"))?.focus();
    }
  }, [tick, view?.pendingChoice]);

  function persist(item: Entry, next: Session) {
    if (expectedSave.current === undefined) return;
    saveChain.current = saveChain.current.then(async () => {
      const result = await saveProgress(item, next, expectedSave.current ?? null);
      if (result.ok) {
        expectedSave.current = result.raw;
        setSaveWarning("");
      } else {
        setSaveWarning(writeMessages[result.reason]);
        if (item.local && (result.reason === "retired" || result.reason === "stale" || result.reason === "uncertain" || result.reason === "absent")) {
          releasePhotoUrls();
          setEntry(null);
          setSession(null);
          setConfirm(null);
          setScreen("title");
          setNotice(writeMessages[result.reason]);
        }
      }
    });
  }

  function navigate(target: Screen) {
    audio.unlock();
    setNotice("");
    setScreen(target);
  }

  function begin(item: Entry, raw: string | null | undefined, restored?: Session) {
    audio.unlock();
    const next = restored ?? createSession(item.pkg, item.story, { paced: true });
    expectedSave.current = raw;
    setHasSave(true);
    setSaveWarning(raw === undefined ? writeMessages.access : "");
    setEntry(item);
    setSession(next);
    setOverlay(null);
    setConfirm(null);
    setResuming(Boolean(restored));
    navigate("play");
    focusProgress.current = true;
    setTick(n => n + 1);
    if (!restored) persist(item, next);
    if (!restored) {
      const first = directionFor(item, present(next));
      if (first.foley) audio.foley(first.foley);
    }
  }

  function hasPhoto(item: Entry) {
    const ids = item.pkg.records ?? [];
    return ids.length > 0 && ids.every(id => item.photoUrls?.[id]);
  }

  async function startIfAllowed(item: Entry, raw: string | null | undefined, restored?: Session) {
    if (item.local) {
      const gate = await packageGate(item.pkg.hash);
      if (gate !== "ok" || !hasPhoto(item)) {
        releasePhotoUrls();
        setConfirm(null);
        setEntry(null);
        setSession(null);
        setNotice(readMessages[gate === "ok" ? "absent" : gate]);
        setScreen("title");
        return;
      }
    }
    begin(item, raw, restored);
  }

  async function openOnce(action: () => Promise<void>) {
    if (opening.current) return;
    opening.current = true;
    try { await action(); }
    finally { opening.current = false; }
  }

  async function resumeGame() {
    audio.unlock();
    if (entry && session) {
      if (entry.local) {
        const photoUrls = await photoUrlsFor(entry.pkg.records ?? []);
        await startIfAllowed({ ...entry, photoUrls }, expectedSave.current, session);
      } else {
        setResuming(true);
        navigate("play");
      }
      return;
    }
    const resumed = await resumeSave();
    if (!resumed.ok) { setNotice(readMessages[resumed.reason]); return; }
    const photoUrls = resumed.entry.local ? await photoUrlsFor(resumed.entry.pkg.records ?? []) : resumed.entry.photoUrls;
    await startIfAllowed({ ...resumed.entry, photoUrls }, resumed.raw, resumed.session);
  }

  async function playPrepared(item: Entry) {
    const gate = await packageGate(item.pkg.hash);
    if (gate !== "ok") { setNotice(readMessages[gate]); return; }
    const photoUrls = await photoUrlsFor(item.pkg.records ?? []);
    await vaultGate("openPrepared");
    const again = await packageGate(item.pkg.hash);
    const next = { ...item, photoUrls };
    if (again !== "ok" || !hasPhoto(next)) { releasePhotoUrls(); setNotice(readMessages[again === "ok" ? "absent" : again]); return; }
    const existing = readSave();
    if (existing.ok && existing.raw !== null) setConfirm({ item: next, raw: existing.raw });
    else if (session) setConfirm({ item: next, raw: existing.ok ? null : undefined });
    else begin(next, existing.ok ? null : undefined);
  }

  function releaseLocalPlay() {
    if (entry?.local) {
      setEntry(null);
      setSession(null);
    }
    const read = readSave();
    setHasSave(read.ok && Boolean(read.raw));
  }

  async function eraseLocal() {
    const read = readSave();
    if (!read.ok) return { ok: false as const, reason: "access" as const };
    if (read.raw) {
      try {
        const file = JSON.parse(read.raw) as { kind?: string };
        if (file.kind === "local" && !deleteSave(read.raw)) return { ok: false as const, reason: "conflict" as const };
      } catch {
        return { ok: false as const, reason: "access" as const };
      }
    }
    releasePhotoUrls();
    releaseLocalPlay();
    return { ok: true as const };
  }

  async function withdrawSaves(hashes: string[]) {
    const read = readSave();
    if (!read.ok) return { ok: false as const };
    if (!read.raw || hashes.length === 0) return { ok: true as const };
    try {
      const file = JSON.parse(read.raw) as { kind?: string; packageHash?: string };
      if (file.kind === "local" && file.packageHash && hashes.includes(file.packageHash)) {
        if (!deleteSave(read.raw)) return { ok: false as const };
        releasePhotoUrls();
        releaseLocalPlay();
      } else if (entry?.local && hashes.includes(entry.pkg.hash)) {
        releasePhotoUrls();
        releaseLocalPlay();
      }
      return { ok: true as const };
    } catch {
      return { ok: false as const };
    }
  }

  function startNew(item: Entry) {
    const existing = readSave();
    if (existing.ok && existing.raw !== null) setConfirm({ item, raw: existing.raw });
    else if (session) setConfirm({ item, raw: existing.ok ? null : undefined });
    else begin(item, existing.ok ? null : undefined);
  }

  function run(action: (state: Session) => unknown, effect?: "choice" | "transition") {
    if (!entry || !session) return;
    const before = directionFor(entry, present(session));
    audio.unlock();
    audio.clearFoley();
    action(session);
    const next = present(session);
    const after = directionFor(entry, next);
    audio.cue(after.sound, after.score);
    persist(entry, session);
    setResuming(false);
    focusProgress.current = true;
    setTick(n => n + 1);
    if ((next.presented as Beat | null)?.kind === "title" && !after.score) audio.accent("final");
    else if (after.foley) audio.foley(after.foley);
    else if (!before.score && !after.score && effect === "choice" && after.sound !== "silence") audio.accent("choice");
    else if (!before.score && !after.score && after.sound !== "silence" && (effect || before.asset !== after.asset || next.phase === "map")) audio.accent("transition");
  }

  function pick(id: string) {
    if (nextChoice.current) return;
    nextChoice.current = true;
    selectChoice(id);
    const apply = () => {
      run(s => choose(s, id), "choice");
      nextChoice.current = false;
      selectChoice(null);
    };
    if (settings.reduceMotion || reduced.current.matches) apply();
    else choiceTimer.current = window.setTimeout(apply, 170);
  }

  function openSettings(back: Screen) {
    setSettingsBack(back);
    setOverlay(null);
    navigate("settings");
  }

  useEffect(() => {
    if (!showing) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !overlay && !nextChoice.current) setOverlay("pause");
      if ((event.key === " " || event.key === "Enter") && event.target === document.body && !overlay && !event.repeat) {
        event.preventDefault();
        progressButton.current?.click();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showing, overlay]);

  useEffect(() => {
    function drop(notice: string) {
      releasePhotoUrls();
      window.clearTimeout(choiceTimer.current);
      nextChoice.current = false;
      selectChoice(null);
      setOverlay(null);
      setEntry(null);
      setSession(null);
      setConfirm(null);
      setNotice(notice);
      setScreen("title");
    }
    function onStorage(event: StorageEvent) {
      if (event.key !== "nowhere.retired.v1" && event.key !== "nowhere.play.v1") return;
      const current = entryRef.current;
      if (!current?.local) return;
      void packageGate(current.pkg.hash).then(gate => {
        if (gate !== "ok" && entryRef.current === current) drop(readMessages[gate]);
      });
    }
    const channel = new BroadcastChannel("nowhere.privacy");
    channel.onmessage = (event: MessageEvent<{ hashes?: string[]; hold?: boolean; tab?: string }>) => {
      if (samePrivacyTab(event.data?.tab)) return;
      const hashes = Array.isArray(event.data?.hashes) ? event.data.hashes : [];
      const hold = Boolean(event.data?.hold);
      setConfirm(current => {
        if (current?.item.local && (hold || hashes.includes(current.item.pkg.hash))) return null;
        return current;
      });
      const current = entryRef.current;
      if (current?.local && (hold || hashes.includes(current.pkg.hash))) drop(hold ? "다른 곳에서 기록이 지워졌습니다." : readMessages.retired);
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      channel.close();
    };
  }, []);

  return (
    <main ref={root} className={`screen ${settings.reduceMotion ? "reduce-motion" : ""} ${screen !== "play" ? "menu-screen" : ""}`}
      onPointerDown={audio.unlock} onKeyDown={event => { if (!event.repeat) audio.unlock(); }}>
      <Projection direction={direction} speaker={showing && beat?.kind === "dialogue" ? roleFor(entry, beat.speaker) : undefined} title={screen === "title"} />
      {screen === "title" && (
        <section className="title-screen">
          <Sigil />
          <div className="title-content">
            <h1><Mark /></h1>
            <nav className="title-menu" aria-label="타이틀 메뉴">
              <MenuButton onClick={() => navigate("profile")}>새 게임</MenuButton>
              <MenuButton onClick={() => void openOnce(resumeGame)}>이어하기{hasSave && <i className="saved-dot" aria-hidden="true" />}</MenuButton>
              <MenuButton onClick={() => openSettings("title")}>설정</MenuButton>
              {new URLSearchParams(window.location.search).has("dev") && <MenuButton onClick={() => navigate("library")}>개발용 샘플</MenuButton>}
              {new URLSearchParams(window.location.search).has("dev") && <MenuButton onClick={() => navigate("storyfirst")}>Story-first 검증</MenuButton>}
            </nav>
            {notice && <p role="status" className="notice">{notice}</p>}
          </div>
          <span className="format-line" aria-hidden="true" />
        </section>
      )}
      {screen === "profile" && <Onboarding onBack={() => navigate("title")} onSamples={() => navigate("library")}
        onErase={eraseLocal} onWithdraw={withdrawSaves} onPlay={item => openOnce(() => playPrepared(item))} />}
      {screen === "storyfirst" && new URLSearchParams(window.location.search).has("dev") && <StoryFirstPath onBack={() => navigate("title")} />}
      {screen === "library" && (
        <section className="foyer library-foyer">
          <FoyerHeader onBack={() => navigate("title")} />
          <div className="foyer-inner">
            <h1>작품 선택</h1>
            {import.meta.env.NOWHERE_PLAYTEST && <section className="playtest-shelf" aria-label="신규 시안">
              <h2>신규 시안</h2>
              <p className="section-note">개발 단계 플레이테스트. 프로필, 사진, 저장 기록에는 연결되지 않습니다.</p>
              <div className="playtest-list">
                {PLAYTESTS.map(item => <a key={item.id} href={item.href} data-playtest={item.id}>
                  <span className="playtest-mark">시안</span>
                  <span><b>{item.title}</b><small>{item.note}</small></span>
                  <span aria-hidden="true">↗</span>
                </a>)}
              </div>
            </section>}
            <p className="section-note">개발용 합성 기록</p>
            <div className="library-list">
              {(samples ?? []).map(item => <button key={item.id} type="button" data-entry={item.id} onClick={() => startNew(item)}>
                <span className="library-id">{item.user}{item.comparison ? " / 비교" : ""}</span><span>{item.title}</span><span aria-hidden="true">↗</span>
              </button>)}
            </div>
            {hasSave && <button className="utility record-delete" type="button" onClick={() => {
              const saved = readSave();
              if (!saved.ok) setNotice(readMessages.access);
              else if (saved.raw === null) setNotice(readMessages.empty);
              else setDeleteRecord(saved.raw);
            }}>저장 기록 삭제</button>}
            {notice && <p role="status" className="notice">{notice}</p>}
          </div>
        </section>
      )}
      {screen === "settings" && (
        <section className="foyer">
          <FoyerHeader onBack={() => navigate(settingsBack)} />
          <div className="foyer-inner">
            <h1>설정</h1>
            <SettingsPanel settings={settings} onChange={next => {
              setSettings(next);
              audio.configure(next);
              audio.unlock();
              setNotice(storeSettings(next) ? "" : "설정이 이 세션에만 적용됩니다.");
            }} />
            {notice && <p role="status" className="notice">{notice}</p>}
          </div>
        </section>
      )}
      {showing && (
        <section className={`play-shell ${view.phase === "map" ? "is-map" : ""} ${beat?.kind === "title" || view.phase === "ended" ? "is-finale" : ""} ${isReveal ? "is-reveal" : ""}`}
          data-phase={view.phase} data-beat={beat?.kind ?? ""} data-scene={view.presented?.scene ?? undefined}
          data-resuming={resuming || undefined}>
          <header className="play-head">
            <div className="play-identity"><Sigil /><div><p>{entry.title}</p>
              {(direction.place || direction.time) && <small>{[direction.place, direction.time].filter(Boolean).join(" / ")}</small>}
            </div></div>
            <div className="play-actions">
              <button className="utility" type="button" onClick={() => setOverlay("log")} disabled={Boolean(choice)}>기록</button>
              <button className="utility" type="button" onClick={() => setOverlay("pause")} disabled={Boolean(choice)}>멈춤</button>
            </div>
          </header>
          {saveWarning && <p className="save-warning" role="status">{saveWarning}</p>}
          {view.phase === "map" ? (
            <ChapterMap entry={entry} view={view} onOpen={slot => run(s => openChapter(s, slot), "transition")}
              onHidden={() => run(openHidden, "transition")} onFinale={() => run(openFinale, "transition")} />
          ) : view.phase === "ended" ? (
            <div className="ended"><Mark ending /><MenuButton onClick={() => navigate("title")}>타이틀로</MenuButton></div>
          ) : (
            <>
              {!isReveal && <div className="stage-space" onClick={() => { if (!view.pendingChoice) run(advance); }} aria-hidden="true" />}
              {beat?.kind === "title" && <div key={tick} className="ending-sequence"><Mark ending /></div>}
              <div className={`reading reading-${beat?.kind ?? "empty"}`}>
                {resuming && <p className="resume-label">이어하는 장면</p>}
                {view.pendingChoice ? <div key={tick} className={`choices ${choice ? "choices-picked" : ""}`}>
                  <h2>{view.pendingChoice.prompt}</h2>
                  {view.pendingChoice.options.map((option: { id: string; label: string }, index: number) =>
                    <button key={option.id} data-option={option.id} data-picked={choice === option.id} type="button" disabled={Boolean(choice)} onClick={() => pick(option.id)}>
                      <span className="choice-index" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span><span>{option.label}</span><span aria-hidden="true">↗</span>
                    </button>)}
                </div> : beat?.kind !== "title" && <div className="beat-live" aria-live="polite">
                  <div key={tick} className="beat">{beat && <BeatView beat={beat} entry={entry} memories={memories} photos={entry.photoUrls} />}</div>
                </div>}
                {!view.pendingChoice && <button ref={progressButton} className="continue" type="button" onClick={() => run(advance)}>
                  {beat?.kind === "title" ? "마치기" : "계속"} <span aria-hidden="true">⌄</span>
                </button>}
              </div>
            </>
          )}
          {overlay === "pause" && <Modal title="멈춤" onClose={() => setOverlay(null)}>
            <nav><MenuButton onClick={() => setOverlay(null)}>계속 플레이</MenuButton>
              <MenuButton onClick={() => setOverlay("log")}>기록</MenuButton>
              <MenuButton onClick={() => openSettings("play")}>설정</MenuButton>
              <MenuButton onClick={() => { setOverlay(null); navigate("title"); }}>타이틀로</MenuButton>
            </nav>
          </Modal>}
          {overlay === "log" && <Modal log title="기록" onClose={() => setOverlay(null)}>
            {view.log.length === 0 && <p className="section-note">아직 읽은 장면이 없습니다.</p>}
            <div className="log-lines">{(view.log as Beat[]).flatMap((item, index) => {
              const text = item.label || item.text || item.caption || item.prompt || (item.kind === "clue" ? clueLabel(entry.story, item.clue ?? "") : "");
              return text ? [<p key={index}><span>{item.speaker ?? (item.kind === "chosen" ? "선택" : "")}</span>{text}</p>] : [];
            })}</div>
          </Modal>}
        </section>
      )}
      {deleteRecord !== null && <Modal title="저장 기록을 삭제할까요?" onClose={() => setDeleteRecord(null)}>
        <p className="confirm-copy">이 브라우저에서 이어할 수 있는 진행 기록을 지웁니다.</p>
        <MenuButton onClick={() => {
          if (deleteSave(deleteRecord)) {
            if (entry?.local) releasePhotoUrls();
            setSession(null);
            setEntry(null);
            setHasSave(false);
            setNotice("저장 기록을 삭제했습니다.");
          } else setNotice("기록을 삭제할 수 없습니다. 저장 상태를 다시 확인해 주세요.");
          setDeleteRecord(null);
        }}>기록 삭제</MenuButton>
      </Modal>}
      {confirm && <Modal title="새 게임을 시작할까요?" onClose={() => {
        if (confirm.item.local) releasePhotoUrls();
        setConfirm(null);
      }}>
        <p className="confirm-copy">새 게임을 시작하면 기존 진행이 이 작품의 새 기록으로 바뀝니다.</p>
        <MenuButton onClick={() => { void openOnce(async () => {
          const read = readSave();
          if (read.ok && read.raw === confirm.raw) await startIfAllowed(confirm.item, read.raw);
          else if (!read.ok && confirm.raw === undefined) await startIfAllowed(confirm.item, undefined);
          else {
            setConfirm(null);
            setNotice("저장 기록이 바뀌었습니다. 작품을 다시 선택해 주세요.");
          }
        }); }}>새 게임 시작</MenuButton>
      </Modal>}
    </main>
  );
}

function FoyerHeader({ onBack }: { onBack: () => void }) {
  return <header className="foyer-head"><Mark /><button className="utility" type="button" onClick={onBack}>돌아가기</button></header>;
}

function SettingsPanel({ settings, onChange }: { settings: Settings; onChange: (settings: Settings) => void }) {
  return <div className="settings">
    <label>음소거<input type="checkbox" checked={settings.mute} onChange={event => onChange({ ...settings, mute: event.target.checked })} /></label>
    <label>음량<input type="range" min="0" max="1" step="0.05" value={settings.volume} onChange={event => onChange({ ...settings, volume: Number(event.target.value) })} /><output>{Math.round(settings.volume * 100)}%</output></label>
    <label>글자 크기<input type="range" min="0.85" max="1.35" step="0.05" value={settings.textScale} onChange={event => onChange({ ...settings, textScale: Number(event.target.value) })} /><output>{Math.round(settings.textScale * 100)}%</output></label>
    <label>움직임 줄이기<input type="checkbox" checked={settings.reduceMotion} onChange={event => onChange({ ...settings, reduceMotion: event.target.checked })} /></label>
  </div>;
}

function ChapterMap({ entry, view, onOpen, onHidden, onFinale }: { entry: Entry; view: View; onOpen: (slot: string) => void; onHidden: () => void; onFinale: () => void }) {
  const chapters = entry.pkg.chapters.filter(chapter => !chapter.withdrawn)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const memory = useMemo(() => memoryIndex(entry.pkg), [entry]);
  return (
    <div className="timeline">
      <div className="timeline-heading"><h1>당신의 시간</h1><span>{view.visited.length} / {chapters.length}</span></div>
      <ol className="time-axis">
        {chapters.map(chapter => {
          const direction = chapterDirection(entry, chapter.slot);
          const done = view.visited.includes(chapter.slot);
          const age = STAGE_LABEL[chapter.stage ?? ""];
          const place = memory.get(chapter.memoryId ?? "")?.place ?? direction.place;
          return <li key={chapter.slot}>
            <button type="button" className="chapter-node" data-slot={chapter.slot} disabled={done} onClick={() => onOpen(chapter.slot)}>
              <img src={assetUrl(direction.asset)} alt="" />
              <span className="chapter-year">{chapter.date ? chapter.date.slice(0, 4) : chapter.memoryId ? "날짜 없음" : age}</span>
              <span className="chapter-place">{place ?? age}</span>
              <span className="chapter-status">{done ? "완료" : "플레이 가능"}{age && chapter.date ? ` / ${age}` : ""}</span>
            </button>
          </li>;
        })}
      </ol>
      <div className="discovery">
        {view.hiddenAvailable && !view.hiddenPlayed && <MenuButton onClick={onHidden}>새롭게 발견한 장면</MenuButton>}
        {view.chapters.length === 0 && <MenuButton onClick={onFinale}>엔딩으로</MenuButton>}
      </div>
    </div>
  );
}

function RecordCard({ item, scene }: { item?: MemoryCard; scene?: string }) {
  const [failed, setFailed] = useState(false);
  const localPhoto = item?.photoUrl && /^(blob:|data:image\/(?:webp|png|jpeg);base64,)/i.test(item.photoUrl) ? item.photoUrl : null;
  const place = recordLabel(item?.place);
  const visual = recordLabel(item?.visual);
  return (
    <figure className="memory-card">
      <div className="memory-image">
        {localPhoto && !failed ? <img src={localPhoto} alt="이야기에 연결된 사진" onError={() => setFailed(true)} />
          : <><Sigil /><span>사진 없음</span></>}
      </div>
      <figcaption>
        <div className="memory-date">{[item?.date, item?.age != null ? `${item.age}세` : undefined, place].filter(Boolean).join(" / ")}</div>
        {visual && visual !== place && <p>{visual}</p>}
        {scene && <span className="memory-scene">지나온 장면 / {scene}</span>}
      </figcaption>
    </figure>
  );
}

function recordLabel(label?: string) {
  return label === "미분류" || label === "확인되지 않은 장면" ? undefined : label;
}

function shown(item: MemoryCard | undefined, entry: Entry, photos?: Record<string, string>) {
  if (!item) return undefined;
  const ref = item.photoRef;
  const bound = ref && entry.pkg.records?.includes(ref) ? photos?.[ref] : undefined;
  return { ...item, photoUrl: entry.local ? bound : bound ?? item.photoUrl };
}

function PhotoReveal({ item, caption, hash }: { item?: MemoryCard; caption?: string; hash?: string }) {
  const url = item?.photoUrl;
  const [allowed, setAllowed] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!url?.startsWith("blob:") || !hash) return;
    let alive = true;
    let check = 0;
    const verify = async () => {
      const attempt = ++check;
      setAllowed(false);
      try {
        await vaultGate("photoReveal");
        const gate = await packageGate(hash);
        if (!alive || attempt !== check) return;
        setAllowed(gate === "ok");
        if (gate !== "ok") setFailed(true);
      } catch {
        if (alive && attempt === check) setFailed(true);
      }
    };
    const recheck = () => {
      if (!document.hidden) void verify();
      else { check++; setAllowed(false); }
    };
    void verify();
    document.addEventListener("visibilitychange", recheck);
    window.addEventListener("focus", recheck);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", recheck);
      window.removeEventListener("focus", recheck);
    };
  }, [hash, url]);

  const showPhoto = Boolean(allowed && !failed && url);
  return (
    <figure className="photo-reveal" data-reveal={showPhoto ? "photo" : url && !failed ? "waiting" : "unavailable"}>
      <div className="memory-image">
        {showPhoto ? <img src={url} alt="이 장면에 연결된 사진" draggable={false} onError={() => setFailed(true)} />
          : (!url || failed) && <span>사진을 볼 수 없습니다.</span>}
      </div>
      <figcaption>
        {caption && <div className="memory-caption">{caption}</div>}
        {item?.date && <div className="memory-date">{item.date}</div>}
      </figcaption>
    </figure>
  );
}

function BeatView({ beat, entry, memories, photos }: { beat: Beat; entry: Entry; memories: Map<string, MemoryCard>; photos?: Record<string, string> }) {
  switch (beat.kind) {
    case "dialogue": return <><p className="speaker">{beat.speaker}</p><p className="line dialogue">{beat.text}</p></>;
    case "narration": return <p className="line narration">{beat.text}</p>;
    case "cue": return <p className="line cue">{beat.text}</p>;
    case "clue": return <><p className="speaker">발견한 단서</p><p className="line clue">{clueLabel(entry.story, beat.clue ?? "")}</p></>;
    case "record": return <PhotoReveal item={shown(memories.get(beat.record ?? ""), entry, photos)} caption={beat.caption} hash={entry.local ? entry.pkg.hash : undefined} />;
    case "caselist": return <ul className="cases">{(beat.cases ?? []).map((item, i) => <li key={i}><span>{item.date} / {item.place}</span>{item.label}</li>)}</ul>;
    case "credits": return <div className="credits">{(beat.credits?.entries ?? []).map(item => {
      const chapter = entry.pkg.chapters.find(c => c.memoryId === item.memoryId && !c.withdrawn);
      return <RecordCard key={item.memoryId} item={shown(item, entry, photos)} scene={chapter ? chapterDirection(entry, chapter.slot).place : undefined} />;
    })}</div>;
    default: return null;
  }
}
