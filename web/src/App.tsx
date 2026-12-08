import { useEffect, useMemo, useState } from "react";
import { advance, choose, createSession, openChapter, openFinale, openHidden, present } from "../../poc/phase1b/005/engine/play.mjs";
import { Backdrop } from "./backdrops";
import { CATALOG, STAGE_LABEL, clueLabel, findEntry, memoryIndex, type Entry } from "./catalog";
import { createAudio, kindFor } from "./audio";
import { moodFrom } from "./mood";
import { clearSave, DEFAULT_SETTINGS, loadSettings, readSave, resumeSave, saveProgress, storeSettings, type Settings } from "./save";

type Screen = "title" | "dev" | "settings" | "play" | "notice";
type Session = ReturnType<typeof createSession>;
type Beat = {
  kind?: string; text?: string; speaker?: string; label?: string; scene?: string | null; clue?: string;
  caption?: string; record?: string; cases?: Array<{ date?: string; place?: string; label?: string }>;
  credits?: { entries?: Array<{ memoryId: string; date?: string; age?: number; place?: string; visual?: string; photoRef?: string }> };
  prompt?: string;
};

const audio = createAudio();

function lastCue(log: Beat[]) {
  for (let i = log.length - 1; i >= 0; i--) if (log[i].kind === "cue" && log[i].text) return log[i].text as string;
  return "";
}

export function App() {
  const [screen, setScreen] = useState<Screen>("title");
  const [notice, setNotice] = useState("");
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [overlay, setOverlay] = useState<"none" | "log" | "pause">("none");
  const [tick, setTick] = useState(0);

  useEffect(() => { setSettings(loadSettings()); }, []);
  useEffect(() => { audio.configure(settings); document.documentElement.style.setProperty("--text-scale", String(settings.textScale)); }, [settings]);

  const view = session ? present(session) : null;
  const memories = useMemo(() => entry ? memoryIndex(entry.pkg) : new Map(), [entry]);

  function refresh() { setTick(n => n + 1); }
  function persist(next = session, current = entry) {
    if (next && current) saveProgress(current, next);
  }
  function playBeat(next: Session) {
    const shown = present(next);
    audio.play(kindFor(shown.presented, shown.phase));
  }
  function begin(item: Entry, restored?: Session) {
    const next = restored ?? createSession(item.pkg, item.story, { paced: true });
    setEntry(item);
    setSession(next);
    setOverlay("none");
    setScreen("play");
    persist(next, item);
    playBeat(next);
    refresh();
  }

  return (
    <main className="screen">
      <Backdrop mood={screen === "play" ? moodFrom(`${lastCue(view?.log ?? [])} ${view?.presented?.text ?? ""}`) : "dusk"} reduce={settings.reduceMotion} />
      {screen === "title" && <Title onNew={() => setScreen("dev")} onContinue={() => {
        const resumed = resumeSave();
        if (!resumed.ok) {
          setNotice(resumed.reason === "mismatch" ? "저장과 지금 패키지의 버전이 달라 이어하지 않습니다." : "이어할 기록이 없습니다.");
          setScreen("notice");
          return;
        }
        begin(resumed.entry, resumed.session);
      }} onSettings={() => setScreen("settings")} />}
      {screen === "notice" && <Notice text={notice} onBack={() => setScreen("title")} />}
      {screen === "settings" && <SettingsScreen settings={settings} onChange={next => { setSettings(next); storeSettings(next); }} onBack={() => setScreen(session ? "play" : "title")} />}
      {screen === "dev" && <DevGate onStart={begin} onBack={() => setScreen("title")} />}
      {screen === "play" && entry && session && view && (
        <Stage key={tick} entry={entry} session={session} view={view} memories={memories} overlay={overlay}
          setOverlay={setOverlay} onSettings={() => { setOverlay("none"); setScreen("settings"); }} onTitle={() => { setOverlay("none"); setScreen("title"); }}
          onAdvance={() => {
            if (view.pendingChoice) return;
            advance(session);
            persist();
            playBeat(session);
            refresh();
          }}
          onChoose={id => { choose(session, id); persist(); playBeat(session); refresh(); }}
          onOpen={slot => { openChapter(session, slot); persist(); playBeat(session); refresh(); }}
          onHidden={() => { openHidden(session); persist(); playBeat(session); refresh(); }}
          onFinale={() => { openFinale(session); persist(); playBeat(session); refresh(); }}
        />
      )}
    </main>
  );
}

function Title({ onNew, onContinue, onSettings }: { onNew: () => void; onContinue: () => void; onSettings: () => void }) {
  return (
    <section className="veil title-screen">
      <h1 className="logo">NOWHERE</h1>
      <nav className="menu">
        <button type="button" onClick={onNew}>새 게임</button>
        <button type="button" onClick={onContinue}>이어하기</button>
        <button type="button" onClick={onSettings}>설정</button>
      </nav>
    </section>
  );
}

function Notice({ text, onBack }: { text: string; onBack: () => void }) {
  return (
    <section className="veil">
      <p className="logo">NOWHERE</p>
      <p className="note">{text}</p>
      <button type="button" className="text-button" onClick={onBack}>돌아간다</button>
    </section>
  );
}

function SettingsScreen({ settings, onChange, onBack }: { settings: Settings; onChange: (s: Settings) => void; onBack: () => void }) {
  return (
    <section className="veil">
      <p className="logo">NOWHERE</p>
      <div className="settings">
        <label>음소거 <input type="checkbox" checked={settings.mute} onChange={e => onChange({ ...settings, mute: e.target.checked })} /></label>
        <label>음량 <input type="range" min="0" max="1" step="0.05" value={settings.volume} onChange={e => onChange({ ...settings, volume: Number(e.target.value) })} /></label>
        <label>글자 <input type="range" min="0.85" max="1.35" step="0.05" value={settings.textScale} onChange={e => onChange({ ...settings, textScale: Number(e.target.value) })} /></label>
        <label>움직임 줄이기 <input type="checkbox" checked={settings.reduceMotion} onChange={e => onChange({ ...settings, reduceMotion: e.target.checked })} /></label>
      </div>
      <p className="note">재생할 권리 있는 음원이 없어 소리는 나지 않습니다. 음량과 음소거만 남깁니다.</p>
      <button type="button" className="text-button" onClick={onBack}>돌아간다</button>
    </section>
  );
}

function DevGate({ onStart, onBack }: { onStart: (entry: Entry) => void; onBack: () => void }) {
  const save = readSave();
  const entry = save ? findEntry(save.entryId) : null;
  return (
    <section className="veil">
      <p className="logo">NOWHERE</p>
      <p className="note">개발용 합성 기록입니다. 제품의 온보딩이 아닙니다.</p>
      <div className="dev-list">
        {CATALOG.map(item => (
          <button type="button" key={item.id} onClick={() => onStart(item)}>
            <span className="year">{item.user}{item.comparison ? " · 비교" : ""}</span>
            {item.title}
          </button>
        ))}
        <button type="button" onClick={() => { clearSave(); location.reload(); }}>저장 상태 초기화</button>
        <button type="button" onClick={onBack}>타이틀</button>
      </div>
      {save && (
        <pre className="dev-panel">{[
          `package ${save.entryId} ${save.storyId} ${save.storyVersion}`,
          `phase ${save.session.phase} slot ${save.session.slot ?? "-"} scene ${save.session.presented?.scene ?? "-"}`,
          `clues ${(save.session.local?.clues ?? []).join(", ") || "-"}`,
          `flags ${JSON.stringify(save.session.local?.flags ?? {})}`,
          `chapters ${Object.entries(save.session.chapters ?? {}).map(([id, ch]) => id + ":" + JSON.stringify((ch as { choices?: unknown }).choices ?? {})).join(" | ") || "-"}`,
          `hidden ${save.session.hiddenPlayed ? "played" : "no"} ended ${save.session.ended ? "yes" : "no"}`,
          entry ? `hash ${entry.pkg.hash.slice(0, 12)}` : "unknown entry",
        ].join("\n")}</pre>
      )}
    </section>
  );
}

function Stage(props: {
  entry: Entry; session: Session; view: ReturnType<typeof present>; memories: Map<string, { date?: string; place?: string; visual?: string; age?: number }>;
  overlay: "none" | "log" | "pause"; setOverlay: (v: "none" | "log" | "pause") => void;
  onSettings: () => void; onTitle: () => void; onAdvance: () => void; onChoose: (id: string) => void;
  onOpen: (slot: string) => void; onHidden: () => void; onFinale: () => void;
}) {
  const { view, entry } = props;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") props.setOverlay(props.overlay === "none" ? "pause" : "none");
      if ((event.key === " " || event.key === "Enter") && props.overlay === "none" && !view.pendingChoice && view.phase !== "map") {
        event.preventDefault();
        props.onAdvance();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props, view.pendingChoice, view.phase]);

  if (view.phase === "map") return <ChapterMap {...props} />;
  const beat = view.presented as Beat | null;
  const cue = beat?.kind === "cue" ? "" : lastCue(view.log as Beat[]);
  return (
    <section className="veil" onClick={() => { if (props.overlay === "none" && !view.pendingChoice) props.onAdvance(); }}>
      <header className="topbar">
        <p className="cue">{cue}</p>
        <button type="button" onClick={event => { event.stopPropagation(); props.setOverlay(props.overlay === "pause" ? "none" : "pause"); }}>멈춤</button>
      </header>
      <div className="stage">
        <div className="column">
          {beat?.kind === "title" ? <TitleSequence /> : beat ? <BeatView beat={beat} entry={entry} memories={props.memories} /> : null}
          {view.pendingChoice && (
            <div className="choices">
              <p className="speaker">{view.pendingChoice.prompt}</p>
              {view.pendingChoice.options.map(option => (
                <button type="button" key={option.id} onClick={() => props.onChoose(option.id)}>{option.label}</button>
              ))}
            </div>
          )}
        </div>
      </div>
      <footer className="stage-footer">
        <button type="button" onClick={event => { event.stopPropagation(); props.setOverlay("log"); }}>기록</button>
        {!view.pendingChoice && view.phase !== "ended" && <span className="continue">탭하여 계속</span>}
      </footer>
      {props.overlay === "log" && <Log log={view.log as Beat[]} story={entry.story} onClose={() => props.setOverlay("none")} />}
      {props.overlay === "pause" && <Pause onLog={() => props.setOverlay("log")} onSettings={props.onSettings} onTitle={props.onTitle} onClose={() => props.setOverlay("none")} />}
    </section>
  );
}

function BeatView({ beat, entry, memories }: { beat: Beat; entry: Entry; memories: Map<string, { date?: string; place?: string; visual?: string; age?: number }> }) {
  if (beat.kind === "dialogue") return <><p className="speaker">{beat.speaker}</p><p className="line">{beat.text}</p></>;
  if (beat.kind === "narration") return <p className="line">{beat.text}</p>;
  if (beat.kind === "cue") return <p className="line quiet">{beat.text}</p>;
  if (beat.kind === "clue") return <p className="line">{clueLabel(entry.story, beat.clue ?? "")}</p>;
  if (beat.kind === "record") {
    const card = memories.get(beat.record ?? "");
    return (
      <article className="card">
        <p className="meta">{beat.caption}</p>
        <p className="line">{card?.visual ?? ""}</p>
        <div className="frame">합성 기록<br />사진 파일 없음</div>
        <p className="meta">{[card?.date, card?.place].filter(Boolean).join(" · ")}</p>
      </article>
    );
  }
  if (beat.kind === "caselist") return (
    <div>{(beat.cases ?? []).map(item => <p className="case" key={`${item.date}-${item.place}`}>{item.date} · {item.place}<br />{item.label}</p>)}</div>
  );
  if (beat.kind === "credits") return (
    <div>{(beat.credits?.entries ?? []).map(item => (
      <article className="credit" key={item.memoryId}>
        <p className="meta">{item.date} · {item.age}세 · {item.place}</p>
        <p className="line">{item.visual}</p>
        <div className="frame">합성 기록<br />{item.photoRef}<br />사진 파일 없음</div>
      </article>
    ))}</div>
  );
  return null;
}

function TitleSequence() {
  return (
    <div className="title-seq">
      <p className="logo">NOWHERE</p>
      <p className="split">NOW HERE</p>
    </div>
  );
}

function ChapterMap(props: {
  entry: Entry; session: Session; view: ReturnType<typeof present>;
  onOpen: (slot: string) => void; onHidden: () => void; onFinale: () => void; setOverlay: (v: "none" | "log" | "pause") => void;
  onSettings: () => void; onTitle: () => void; overlay: "none" | "log" | "pause";
}) {
  const cards = props.entry.pkg.chapters.filter(c => !c.withdrawn).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const done = new Set(Object.keys(props.session.chapters));
  return (
    <section className="veil">
      <header className="topbar">
        <p className="logo">NOWHERE</p>
        <button type="button" onClick={() => props.setOverlay("pause")}>멈춤</button>
      </header>
      <div className="map-list">
        {cards.map(card => {
          return (
            <button type="button" key={card.slot} disabled={done.has(card.slot)} onClick={() => props.onOpen(card.slot)}>
              <span className="year">{card.date?.slice(0, 4)} · {STAGE_LABEL[card.stage ?? ""] ?? card.stage}</span>
              {done.has(card.slot) ? "완료" : "플레이 가능"}
            </button>
          );
        })}
        {props.view.hiddenAvailable && !props.view.hiddenPlayed && <button type="button" onClick={props.onHidden}>이어지는 장면</button>}
        {props.view.chapters.length === 0 && <button type="button" onClick={props.onFinale}>기록을 닫는다</button>}
      </div>
      {props.overlay === "pause" && <Pause onLog={() => props.setOverlay("log")} onSettings={props.onSettings} onTitle={props.onTitle} onClose={() => props.setOverlay("none")} />}
      {props.overlay === "log" && <Log log={props.view.log as Beat[]} story={props.entry.story} onClose={() => props.setOverlay("none")} />}
    </section>
  );
}

function Log({ log, story, onClose }: { log: Beat[]; story: Entry["story"]; onClose: () => void }) {
  return (
    <aside className="sheet" onClick={event => event.stopPropagation()}>
      {log.map((item, index) => (
        <p className="log-line" key={index}>
          {item.kind === "dialogue" && <span className="who">{item.speaker}</span>}
          {item.kind === "chosen" && <span className="who">선택</span>}
          {item.label || item.text || item.caption || (item.kind === "clue" ? clueLabel(story, item.clue ?? "") : "") || (item.kind === "title" ? "NOW HERE" : "") || item.kind}
        </p>
      ))}
      <button type="button" onClick={onClose}>닫는다</button>
    </aside>
  );
}

function Pause({ onLog, onSettings, onTitle, onClose }: { onLog: () => void; onSettings: () => void; onTitle: () => void; onClose: () => void }) {
  return (
    <aside className="sheet" onClick={event => event.stopPropagation()}>
      <div className="menu">
        <button type="button" onClick={onLog}>기록</button>
        <button type="button" onClick={onSettings}>설정</button>
        <button type="button" onClick={onTitle}>타이틀</button>
        <button type="button" onClick={onClose}>돌아간다</button>
      </div>
    </aside>
  );
}
