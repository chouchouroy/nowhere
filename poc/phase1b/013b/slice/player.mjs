import { Score } from "./audio.mjs";
import { callBeats, modes, paint, photo, photoAlt, story, times } from "./story.mjs";

const $ = selector => document.querySelector(selector);
const root = $("#player"), world = $("#world"), content = $("#content"), fx = $("#effects");
const sound = $("#sound"), pause = $("#pause"), settings = $("#settings");
const volume = $("#volume"), motion = $("#motion"), announce = $("#announce");
const mediaMotion = matchMedia("(prefers-reduced-motion: reduce)");
const score = new Score();
const embedded = location.pathname.includes("/playtest/013b");
const button = (text, action, kind = "primary") => `<button type="button" class="${kind}" data-action="${action}">${text}</button>`;
const icon = `<span class="reel-icon" aria-hidden="true">✦</span>`;
const img = (src, cls = "", alt = "") => `<img class="${cls}" src="${src}" alt="${alt}">`;
const loopGain = { home: .38, studio: .37, hall: .42, park: .59 };
const caption = { bell: "〔문에 달린 종소리〕", paper: "〔종이가 스치는 소리〕", shutter: "〔휴대전화 셔터〕",
  "studio-shutter": "〔카메라 셔터〕" };

let stage = "title", mode = new URLSearchParams(location.search).get("version") === "B" ? "B" : "A", branch = "", elapsed = 0, bedTime = 0, bedId = 0, serial = 0;
let paused = false, focusTime = 0, pointer = null, reverseReady = false, endingStep = "";
let soundPref = false, reduced = mediaMotion.matches, motionEdited = false, worldKey = "";
let focusRelease = 0, lastPointerDown = 0;
let last = performance.now(), wasHidden = document.hidden;

function syncMotion() {
  root.dataset.motion = reduced ? "reduced" : "full";
  motion.checked = reduced;
  for (const input of content.querySelectorAll("[data-motion-toggle]")) input.checked = reduced;
  paintFrame();
}

function syncAudioUI() {
  const failed = soundPref && (score.status === "blocked" || score.status === "partial");
  sound.textContent = !soundPref ? "소리 끔" : failed ? "소리 다시 켜기" : "소리 켬";
  sound.setAttribute("aria-pressed", String(soundPref));
  $("#audio-status").textContent = !soundPref ? "현재 음소거" :
    ({ blocked: "소리를 켜지 못했습니다. 소리 다시 켜기를 눌러 주세요.",
      partial: "일부 음원을 받지 못했습니다. 소리 다시 켜기를 눌러 주세요. 자막은 계속 나옵니다.",
      loading: "음원 준비 중…", ready: "소리 재생 가능" }[score.status] ?? "");
  $("#audio-retry").hidden = !failed;
}

function setSound(on) {
  soundPref = on;
  if (on) {
    void score.enable().then(() => {
      syncAudioUI();
      syncScore();
      if (soundPref && ["blocked", "partial"].includes(score.status)) announce.textContent = $("#audio-status").textContent;
    });
  } else score.disable();
  syncAudioUI();
  syncScore();
}

function syncScore() {
  if (paused || document.hidden) return score.sync([]);
  const scene = story[stage];
  const cues = [];
  if (scene?.bed) cues.push({ id: `bed-${bedId}`, name: scene.bed, at: bedTime / 1000, loop: true, gain: loopGain[scene.bed] });
  const cue = stage === "inspect" ? callBeats[branch].cue : scene?.cue;
  if (cue) cues.push({ id: `cue-${serial}`, name: cue, at: elapsed / 1000, gain: stage === "inspect" ? .79 : .67 });
  if (stage === "ending" && elapsed >= times.dissolve)
    cues.push({ id: `end-${serial}`, name: "ending", at: (elapsed - times.dissolve) / 1000, gain: .91 });
  score.sync(cues);
}

const finder = () => `<div class="finder" aria-hidden="true">
  <i></i><i></i><i></i><i></i>
  <div class="target"><span></span></div><div class="finder-tag"><b></b> <span>초점 조절</span></div>
  <div class="finder-meter"><span></span></div>
</div>`;

function print(source, cls = "", alt = photoAlt) {
  return `<figure class="print ${cls}">${img(source, "", alt)}<figcaption aria-hidden="true">✦</figcaption></figure>`;
}

function drawing() {
  return `<figure class="drawing" role="img" aria-label="크레파스 가족 그림. 아빠 얼굴 위에 검은 색종이 카메라가 붙어 있다.">
    ${img("assets/drawing.svg")}<div class="paper-flap"><span></span></div>
    <span class="crayon-label" aria-hidden="true">아 빠</span>
  </figure>`;
}

function prop(key) {
  if (key === "notice") return `<div class="notice prop"><small>햇살반 · 가정통신문</small><strong>우리 가족을<br>소개합니다</strong><span>금요일 등원까지 · 인화 사진 한 장</span></div>`;
  if (key === "drawing") return `<div class="prop prop-drawing">${drawing()}</div>`;
  if (key === "print") return `<div class="prop prop-print"><div class="envelope"></div>${print(photo, "small-print")}</div>`;
  if (key === "portrait") return `<div class="prop prop-portrait">${print("assets/studio.webp", "small-print", "허구의 문 사장 인화 컷. 안경을 머리에 얹고 미소 짓는 사람.")}</div>`;
  if (key === "hall") return `<div class="prop prop-hall">${drawing()}${print(photo, "hall-print")}</div>`;
  return "";
}

function renderWorld() {
  const scene = story[stage];
  const key = stage === "ending" || stage === "title" ? stage : `${scene?.art}:${scene?.prop}:${scene?.finder}`;
  if (key === worldKey) return;
  worldKey = key;
  if (stage === "ending") {
    world.innerHTML = `<figure class="ending-frame">${img(modes[mode], `ending-paint variant-${mode}`, "")}
      ${img(photo, "ending-real", photoAlt)}</figure>`;
  } else if (stage === "title") {
    world.innerHTML = `${img("assets/table.webp", "backdrop title-back")}
      <div class="title-shade"></div><div class="title-emblem" aria-hidden="true"><div><i></i><i></i><i></i><i></i><b></b></div></div>`;
  } else if (stage === "call" || scene?.art === "memory") {
    world.innerHTML = `${img(modes[mode], "memory-bleed")}<div class="memory-window">${img(modes[mode], `memory-image variant-${mode}`, photoAlt)}
      <div class="memory-light"></div>${finder()}</div>`;
  } else if (scene?.art) {
    const alt = stage === "reverse" ? "아이 눈높이에서 올려다본 허구의 어른이 휴대전화 뒤에서 환하게 웃는다." : "";
    world.innerHTML = `${img(`assets/${scene.art}.webp`, `backdrop art-${scene.art}`, alt)}
      ${scene.finder ? finder() : ""}${prop(scene.prop)}`;
  } else world.replaceChildren();
}

function title() {
  return `<section class="title-content" aria-labelledby="heading">
    <p class="eyebrow">${icon} 한 장의 사진에 관한 단편</p>
    <h1 id="heading">사진의<br>반대편<span class="title-period">.</span></h1>
    <p class="title-sub">금요일까지, 그림 옆에 걸 사진 한 장.</p>
    <div class="mode-pick" role="group" aria-label="재생 버전">
      ${Object.keys(modes).map(v => `<button data-action="mode-${v}" aria-pressed="${v === mode}" type="button">버전 ${v}</button>`).join("")}
      ${button("비교 보기", "compare", "text-button")}
    </div>
    <div class="actions title-actions">
      ${button("소리와 함께 시작", "start-sound")}
      ${button("소리 없이 시작", "start-silent", "secondary")}
      ${embedded ? button("작품 선택으로", "library", "text-button") : ""}
    </div>
    <label class="inline-setting"><input data-motion-toggle type="checkbox"${reduced ? " checked" : ""}> 동작 줄이기</label>
    <p class="edition">공개 사진 한 장을 썼습니다. 사진 밖의 인물과 사건은 허구입니다.<br>배경은 사전 제작 시안이며 개인 사진 자동 변환이 아닙니다.</p>
  </section>`;
}

function sceneContent() {
  const scene = story[stage];
  if (stage === "enter") return `<div class="source-tag">사진 밖은 상상</div>`;
  if (stage === "shutter") return `<div class="source-tag">다시 그려 보는 그날</div><div class="solo-caption">${caption.shutter}</div>`;
  if (stage === "reverse" && !reverseReady) return `<div class="source-tag">상상 · 사진의 반대편</div>`;
  const data = stage === "inspect" ? callBeats[branch] : scene;
  const lines = data.lines ?? [];
  const info = stage === "focus" ? "초점이 멈춰도 다시 이어서 맞출 수 있어요." : scene.note;
  const speaker = scene.voice ? `<span class="voice">${scene.voice}</span>` : "";
  const stageCaption = data.caption ?? caption[scene.cue];
  const controls = scene.action ? button(scene.action[0], scene.action[1])
    : scene.choices ? scene.choices.map(([text, value]) => button(text, `call-${value}`, "secondary")).join("")
    : stage === "focus" ? `${button("길게 눌러 초점 맞추기", "hold")}${button("한 번 탭으로 맞추기", "tap-focus", "secondary")}` : "";
  return `${data.source ? `<div class="source-tag">${data.source}</div>` : ""}
    <section class="dialogue" aria-labelledby="heading">
      <div class="dialogue-meta"><h2 class="eyebrow" id="heading" tabindex="-1">${scene.place}</h2>${speaker}</div>
      <p class="lines ${speaker ? "spoken" : ""}">${lines.map(line => `<span>${line}</span>`).join("")}</p>
      ${info ? `<p class="hint">${info}</p>` : ""}
      ${stageCaption ? `<p class="cue">${stageCaption}</p>` : ""}
      ${controls ? `<div class="actions">${controls}</div>` : ""}
    </section>`;
}

function comparison() {
  return `<section class="comparison" aria-labelledby="heading">
    <div class="comparison-head"><div><p class="eyebrow">동일한 공개 사진 · 동일한 연출</p>
    <h1 id="heading" tabindex="-1">인화지 대조</h1></div>${button("타이틀로", "title", "secondary")}</div>
    <p>각 원판은 1280 × 853입니다. 대본과 소리는 두 버전에서 바뀌지 않습니다.</p>
    <div class="contact-sheet">
      ${[[paint, "A", "사전 제작 회화 배경"], [photo, "B", "T0 기억 처리"], [photo, "—", "엔딩 · 표시용 원본"]].map(([src, v, label]) =>
        `<figure><div class="contact-image ${v === "B" ? "contact-t0" : ""}">${img(src, "", photoAlt)}</div>
        <figcaption><b>${v}</b> ${label}</figcaption></figure>`).join("")}
    </div>
    <p class="hint">사진 TylerMascola · Wikimedia Commons · CC0 1.0</p>
    <p class="hint">T0는 색·빛·초점 연출입니다. 양쪽 모두 자동 화풍 변환 테스트는 아닙니다.</p>
  </section>`;
}

function ending() {
  return `<section class="ending" aria-label="엔딩">
    <div id="end-caption"></div>
    <div class="end-controls">
      <span class="eyebrow"><i></i> 엔딩</span>
      ${button("다시 보기", "replay", "utility")}
      ${button("건너뛰기", "skip", "utility")}
      <div class="end-meter" aria-hidden="true"><span></span></div>
    </div>
  </section>`;
}

function finish() {
  return `<section class="finish" aria-labelledby="heading">
    <p class="eyebrow">${icon} 마지막 인화</p>
    <h1 id="heading" tabindex="-1">사진의 반대편</h1>
    <p>NOW <span>HERE</span></p>
    <div class="actions">${button("같은 사진 다시 보기", "replay")}${button("타이틀로", "title", "secondary")}
      ${button("비교 보기", "compare", "text-button")}${embedded ? button("작품 선택으로", "library", "text-button") : ""}</div>
  </section>`;
}

function render({ moveFocus = false } = {}) {
  root.dataset.stage = stage;
  root.dataset.version = mode;
  root.dataset.branch = branch;
  const scene = story[stage];
  $("#slate-label").textContent = stage === "ending" ? "마지막 인화" :
    scene ? `${scene.reel}  /  ${scene.label}` : stage === "compare" ? "비교실" : "단편 시안";
  pause.hidden = !scene && stage !== "ending";
  renderWorld();
  content.innerHTML = ({ title, compare: comparison, ending, finish }[stage] ?? sceneContent)();
  fx.classList.toggle("flash", stage === "shutter");
  if (moveFocus) {
    const target = $("#heading");
    if (target) {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
    } else if (stage === "ending") pause.focus({ preventScroll: true });
  }
  paintFrame();
}

const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x));
function paintFrame() {
  if (["enter", "focus", "call", "inspect", "shutter"].includes(stage)) {
    const fraction = stage === "enter" ? 0 : stage === "focus" ? clamp(focusTime / times.focus) :
      stage === "call" ? 1 : stage === "shutter" ? 1.75 : 1 + .75 * clamp(elapsed / 1050);
    const v = reduced ? (fraction < 1 ? 0 : fraction < 1.5 ? 1 : 1.75) : fraction;
    world.style.setProperty("--blur", `${Math.max(.65, 12 - v * 6.7)}px`);
    world.style.setProperty("--focus", `${clamp(fraction)}`);
    world.style.setProperty("--optical", stage === "enter" && !reduced ? `${.70 + .30 * Math.sin(clamp(elapsed / 1000) * Math.PI / 2)}` : "1");
    const tag = world.querySelector(".finder-tag span");
    const message = fraction < 1 ? "초점 조절" : "초점 고정";
    if (tag && tag.textContent !== message) tag.textContent = message;
  }
  if (stage === "hall" || stage === "hallAfter")
    world.style.setProperty("--lift", !reduced && stage === "hall" ? `${clamp((elapsed-times.paper)/690) * 114}deg` : stage === "hallAfter" ? "114deg" : "0deg");
  if (stage !== "ending") return;
  const fade = reduced ? Number(elapsed >= times.endingFade) : clamp((elapsed - times.endingFade) / 1600);
  const reveal = reduced ? Number(elapsed >= times.original) : clamp((elapsed - times.dissolve) / (times.original - times.dissolve));
  const frame = world.querySelector(".ending-frame");
  frame.style.setProperty("--fade", `${elapsed >= times.credits ? 0 : fade}`);
  frame.style.setProperty("--reveal", `${reveal}`);
  frame.querySelector(".ending-real").setAttribute("aria-hidden", String(elapsed < times.original || elapsed >= times.credits));
  content.style.setProperty("--ending-progress", `${elapsed / times.end}`);
  const step = elapsed >= times.post ? "post" : elapsed >= times.credits ? "credits" : elapsed >= times.photographer ? "photographer" :
    elapsed >= times.location ? "location" : elapsed >= times.original ? "original" : "";
  root.dataset.ending = step;
  if (step === endingStep) return;
  endingStep = step;
  const selection = branch === "memory" ? "이야기 속 기억 · 이름을 부름" : "이야기 속에서 상상해 본 부름";
  const copy = {
    "": "",
    original: `<div class="photo-caption"><p class="eyebrow">사진 속</p><p>붉은 지붕, 파란 미끄럼틀.</p></div>`,
    location: `<div class="photo-caption"><p class="eyebrow">사진 속 · 장소</p><p>아파트 단지의 놀이터</p></div>`,
    photographer: `<div class="photo-caption"><p class="eyebrow">사진 속</p><p><span>촬영</span> TylerMascola</p></div>`,
    credits: `<div class="credits-sheet"><p class="eyebrow">마지막 인화</p><h2>사진의 반대편</h2>
      <div><h3>사진 속</h3><p>촬영 <strong>TylerMascola</strong></p><p>아파트 단지의 놀이터</p></div>
      <div><h3>이야기 속 · 지어낸 사람과 일</h3><p>봄날사진관 문 사장 · 햇살반의 그림</p><p>${selection}</p></div></div>`,
    post: `<div class="post-card">${img("assets/reverse.webp", "", "기울어진 허구의 마지막 인화: 입가에 웃음이 남은 어른")}
      <p class="eyebrow">이야기 속 · 마지막 한 컷</p></div>`,
  };
  $("#end-caption").innerHTML = copy[step];
  if (step) announce.textContent = $("#end-caption").textContent.trim();
}

function go(next, moveFocus = true) {
  if (story[stage]?.bed !== story[next]?.bed) { bedTime = 0; bedId++; }
  if (stage === "focus") pointer = null;
  stage = next;
  elapsed = 0;
  serial++;
  reverseReady = false;
  endingStep = "_";
  if (next === "title") {
    branch = "";
    focusTime = 0;
    announce.textContent = "";
  }
  render({ moveFocus });
  syncScore();
}

function setPaused(value) {
  if (paused === value) return;
  paused = value;
  root.classList.toggle("stopped", value || document.hidden);
  pointer = null;
  last = performance.now();
  if (value) {
    settings.showModal();
    $("#resume").focus();
  } else if (settings.open) settings.close();
  syncScore();
}

function advanceFrame(now) {
  const dt = Math.max(0, now - last);
  last = now;
  if (!paused && !document.hidden) {
    elapsed += dt;
    bedTime += dt;
    if (stage === "focus" && pointer !== null) {
      focusTime = Math.min(times.focus, focusTime + dt);
    }
    if (stage === "reverse" && !reverseReady && elapsed >= times.reverseSilence) {
      reverseReady = true;
      render({ moveFocus: true });
    }
    if (story[stage]?.auto && elapsed >= story[stage].auto[0]) go(story[stage].auto[1]);
    if (stage === "ending" && elapsed >= times.end) go("finish");
    paintFrame();
    syncScore();
  }
  requestAnimationFrame(advanceFrame);
}

content.addEventListener("pointerdown", event => {
  lastPointerDown = event.timeStamp;
  const hold = event.target.closest('[data-action="hold"]');
  if (stage !== "focus" || !hold || event.button !== 0 || !event.isPrimary) return;
  pointer = event.pointerId;
  hold.setPointerCapture(pointer);
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  content.addEventListener(type, event => {
    if (pointer !== event.pointerId) return;
    pointer = null;
    // Keep the focus control under the finger until pointerup. Otherwise its
    // synthesized click can select a branch on the new screen.
    if (type === "pointerup" && stage === "focus" && focusTime >= times.focus) {
      focusRelease = event.timeStamp;
      go("call");
    }
  });
}
content.addEventListener("contextmenu", event => {
  if (event.target.closest('[data-action="hold"]')) event.preventDefault();
});
content.addEventListener("click", event => {
  const a = event.target.closest("[data-action]")?.dataset.action;
  if (!a || paused) return;
  if (stage === "call" && event.detail > 0 && focusRelease && lastPointerDown <= focusRelease) return;
  if (a.startsWith("mode-") && stage === "title") {
    mode = a.slice(-1);
    root.dataset.version = mode;
    for (const item of content.querySelectorAll('[data-action^="mode-"]'))
      item.setAttribute("aria-pressed", String(item.dataset.action === a));
    if (embedded) {
      const url = new URL(location.href);
      url.searchParams.set("version", mode);
      history.replaceState(null, "", url);
    }
    syncScore();
  } else if (a === "library") leaveToLibrary();
  else if (a.startsWith("start-") && stage === "title") {
    setSound(a === "start-sound");
    go("notice");
  } else if (stage === "focus" && (a === "tap-focus" || (a === "hold" && event.detail === 0))) {
    go("call");
  } else if (stage === "call" && a.startsWith("call-")) {
    branch = a.slice(5);
    go("inspect");
  } else if (a === "skip" && stage === "ending") go("finish");
  else if (a === "replay" && ["ending", "finish"].includes(stage)) go("ending");
  else if (a === "compare" || a === "title") go(a);
  else if (story[stage]?.action?.[1] === a) go(a);
});
content.addEventListener("change", event => {
  if (!event.target.matches("[data-motion-toggle]")) return;
  motionEdited = true;
  reduced = event.target.checked;
  syncMotion();
});
mediaMotion.addEventListener("change", () => { if (!motionEdited) { reduced = mediaMotion.matches; syncMotion(); } });
motion.addEventListener("change", () => { motionEdited = true; reduced = motion.checked; syncMotion(); });
function leaveToLibrary() {
  score.disable();
  soundPref = false;
  syncAudioUI();
  location.assign("/?dev#library");
}
sound.addEventListener("click", () => {
  if (soundPref && (score.status === "blocked" || score.status === "partial")) setSound(true);
  else setSound(!soundPref);
});
volume.addEventListener("input", () => score.setVolume(Number(volume.value) / 100));
pause.addEventListener("click", () => setPaused(true));
$("#resume").addEventListener("click", () => {
  if (soundPref) {
    try { score.prime(); } catch { score.status = "blocked"; syncAudioUI(); }
  }
  setPaused(false);
});
$("#restart").addEventListener("click", () => { go("title"); setPaused(false); $("#heading").focus(); });
$("#audio-retry").addEventListener("click", () => setSound(true));
$("#library").addEventListener("click", () => leaveToLibrary());
$("#library").hidden = !embedded;
settings.addEventListener("cancel", event => { event.preventDefault(); setPaused(false); });
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !paused && !pause.hidden && !event.repeat) { event.preventDefault(); setPaused(true); }
});
document.addEventListener("visibilitychange", () => {
  if (wasHidden === document.hidden) return;
  wasHidden = document.hidden;
  last = performance.now();
  pointer = null;
  root.classList.toggle("stopped", paused || wasHidden);
  syncScore();
});

for (const name of ["playground.jpg", "memory.webp", "reverse.webp", "studio.webp", "hall.webp", "drawing.svg"])
  new Image().src = `assets/${name}`;
render();
syncMotion();
syncAudioUI();
requestAnimationFrame(advanceFrame);
