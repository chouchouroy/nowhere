import { Score } from "./audio.mjs";
import { CHAPTERS, META, NODES, STORY, PHOTOS, interpolate, photoFor, roleFor } from "./story.mjs";
import { PEOPLE, replyMessages } from "./dialogue.mjs";
import { backNote, bindSwipe, gallery, installGallery, lastPrint, moonPrint, props, reversal, submittedPrint } from "./interactions.mjs";

const $ = selector => document.querySelector(selector);
const root = $("#player");
const world = $("#world");
const content = $("#content");
const progress = $("#progress i");
const chapterNumber = $("#chapter-number");
const chapterTitle = $("#chapter-title");
const announce = $("#announce");
const menu = $("#menu");
const historyDialog = $("#history");
const historyList = $("#history-list");
const soundButton = $("#sound");
const audioStatus = $("#audio-status");
const score = new Score();
const SAVE_KEY = "nowhere.013bf.save.v1";
const SETTINGS_KEY = "nowhere.013bf.settings.v1";
const SAVE_VERSION = 2;
const artMap = {
  table: "assets/table.webp", drawing: "assets/drawing.svg", album: "assets/album-sheet.png",
  "core-photo-phone": "assets/core-photo.png", studio: "assets/studio.webp", timer: "assets/timer-strip.png",
  "moon-result": "assets/moon-sheet.png", "core-painting": "assets/core-painting.png", reverse: "assets/reverse.webp",
  "camera-front": "assets/camera-front.jpg", hall: "assets/hall.webp",
};
const musicMap = { home: ["home", .34], studio: ["studio", .34], park: ["park", .43], memory: ["memory", .42], imagined: ["imagined", .38], hall: ["hall", .38], ending: ["ending", .48] };

let state = freshState();
let locked = false;
let revealing = false;
let revealTimer = 0;
let focusValue = 0;
let focusStart = 0;
let endingPage = 0;
let endingTimer = 0;
let endRemaining = 0;
let endDue = 0;
let draftPhoto;
let reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

function freshState() {
  return { version: SAVE_VERSION, node: "start", frame: 0, flags: {}, history: [], visited: [], elapsedStarted: Date.now(), chapter: 0, endingPage: 0 };
}

function safeParse(key) {
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
}

function validSave(save) {
  return save && [1, SAVE_VERSION].includes(save.version) && Object.hasOwn(STORY, save.node) &&
    save.flags && Object.getPrototypeOf(save.flags) === Object.prototype &&
    Array.isArray(save.visited) && save.visited.every(item => typeof item === "string") &&
    Array.isArray(save.history) && save.history.every(item => item && ["chapter", "speaker", "text"].every(key => typeof item[key] === "string"));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
}

function settings() {
  const saved = safeParse(SETTINGS_KEY) || {};
  return { volume: Number.isFinite(saved.volume) ? saved.volume : .72, reduced: typeof saved.reduced === "boolean" ? saved.reduced : reduced, sound: !!saved.sound };
}

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ volume: score.volume, reduced, sound: score.enabled })); }
  catch { announce.textContent = "소리와 화면 설정을 저장할 수 없습니다."; }
}

function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { announce.textContent = "이 브라우저에서는 진행을 저장할 수 없습니다."; }
}

function addHistory(node, lines, speaker = "서술", id = state.frame) {
  const signature = `${node.id}:${id}:${speaker}:${JSON.stringify(lines)}`;
  if (state.visited.includes(signature)) return;
  state.visited.push(signature);
  for (const line of lines) state.history.push({ chapter: node.scene, speaker, text: interpolate(line, state.flags) });
  state.history = state.history.slice(-180);
}

function current() { return STORY[state.node]; }

function setWorld(node) {
  const selected = photoFor(state.flags);
  const src = node.art === "core-painting" ? selected.painting : node.art === "core-photo-phone" ? selected.original : artMap[node.art] || artMap.table;
  if (world.dataset.src !== src) {
    world.dataset.src = src;
    world.style.backgroundImage = `url(${src})`;
    if (!reduced) world.animate([{ opacity: .35 }, { opacity: 1 }], { duration: 290 });
  }
  root.dataset.art = node.art || "table";
  root.dataset.type = node.type;
  root.dataset.chapter = String(node.chapter);
  root.dataset.reduced = String(reduced);
}

function syncMusic(node) {
  const cue = musicMap[node.music];
  if (!cue || !score.enabled || isPaused()) return score.sync([]);
  score.sync([{ id: `bed-${cue[0]}`, name: cue[0], at: 0, loop: true, gain: cue[1] }]);
}

function portraitMarkup(name) {
  if (!name) return "";
  const cast = name === "teacher" || name === "jiho";
  return `<div class="portrait ${escapeHtml(name)} ${cast ? "cast" : "moon"}" role="img" aria-label="${name === "teacher" ? "윤 선생님" : name === "jiho" ? "지호 아빠" : "문 사장"}"></div>`;
}

function basePanel(node, body, actions = "", frame) {
  const source = node.source ? `<span class="source">〔${escapeHtml(node.source)}〕</span>` : "";
  const portrait = frame ? frame.portrait : node.portrait;
  return `${portraitMarkup(portrait)}<article class="panel ${escapeHtml(node.type)} ${node.interaction || ""} ${frame?.kind || ""}">${source}<div class="meta"><span>${escapeHtml(node.time ? interpolate(node.time, state.flags) : node.scene)}</span></div>${node.title ? `<h1>${escapeHtml(interpolate(node.title, state.flags))}</h1>` : ""}${body}<div class="actions">${actions}</div></article>`;
}

function paragraphs(lines, speaker) {
  return `<div class="lines">${speaker && speaker !== "서술" ? `<strong class="speaker">${escapeHtml(speaker)}</strong>` : ""}${lines.map(line => `<p>${escapeHtml(line)}</p>`).join("")}</div>`;
}

function actionButtons(choices = [], fallbackNext) {
  const available = choices.filter(choice => !choice.when || choice.when(state.flags));
  if (!available.length && fallbackNext) return `<button class="primary" data-next="${escapeHtml(fallbackNext)}">계속</button>`;
  return available.map((choice, index) => `<button class="${index ? "secondary" : "primary"}" data-choice="${choices.indexOf(choice)}">${escapeHtml(interpolate(choice.label, state.flags))}</button>`).join("");
}

function renderDocument(node, lines) {
  const paper = `<div class="paper"><p class="paper-title">${escapeHtml(node.title || "")}</p>${node.subtitle ? `<p class="paper-subtitle">${escapeHtml(node.subtitle)}</p>` : ""}${lines.map(line => `<p>${escapeHtml(line)}</p>`).join("")}</div>`;
  return basePanel(node, paper, actionButtons(node.choices, node.next));
}

function renderInspect(node, lines) {
  return basePanel(node, `${props(node.interaction, state.flags)}${paragraphs(lines)}`, actionButtons(node.choices, node.next));
}

function renderGallery(node, lines) {
  return basePanel(node, `${gallery()}${paragraphs(lines)}`, actionButtons(node.choices, node.next));
}

function renderPhotoPick(node, lines) {
  return basePanel(node, `${gallery()}${paragraphs(lines)}`, '<button class="primary" data-act="pick">이 사진 고르기</button>');
}

function renderMessage(node, frame, lines) {
  const lead = frame && state.frame < node.frames(state.flags).length;
  if (lead) return basePanel(node, paragraphs(lines, PEOPLE[frame.speaker]), '<button class="primary" data-line>계속</button>', frame);
  return basePanel(node, '<button class="phone-closed" data-act="message" aria-label="휴대전화 메시지 열기">문 사장의 휴대전화 <span>새 메시지</span></button>', "");
}

function renderFocus(node, lines, frame) {
  focusValue = 0;
  const scene = node.id === "ch3_focus" ? `style="--focus:0;--finder:url('${photoFor(state.flags).painting}')"` : 'style="--focus:0"';
  return basePanel(node, `${paragraphs(lines, frame ? PEOPLE[frame.speaker] : undefined)}<div class="viewfinder" ${scene}>${node.id === "ch2_focus" ? moonPrint({ trick: "kimchi" }, true) : ""}<i></i><i></i><i></i><i></i><span class="focus-target">＋</span><div class="focus-meter"><b></b></div><p>길게 눌러 초점 맞추기</p></div>`, `<button class="secondary" data-focus-tap>탭으로 초점 맞추기</button><button class="primary" data-focus-next="${escapeHtml(node.next)}" disabled>초점이 맞으면 계속</button>`, frame);
}

function endingFacts() {
  const f = state.flags;
  const photo = photoFor(f);
  const trace = photo.shadow && f.trace === "shadow" ? `특별 출연 ${roleFor(f)}의 그림자` : "";
  const call = f.callSource === "memory" ? `그날의 부름 ${f.call === "name" ? "“서우야, 여기 봐”" : f.call === "sound" ? "이상한 소리 ‘뽀옹’" : f.call === "toy" ? "휴대전화 위 장난감" : "말없이 기다림"}` : "";
  return [photo.date, META.place, `“${photo.memo}”`, `출연 ${META.child}`, `촬영 ${roleFor(f)}`, trace, call].filter(Boolean);
}

function renderEnding() {
  clearTimeout(endingTimer);
  const f = state.flags;
  const photo = photoFor(f);
  const pages = [
    `<section class="end-page painting"><p class="eyebrow">다시 그려 본 그날</p><img src="${photo.painting}" alt="선택한 사진의 회화 장면"><h1>사진의 반대편</h1></section>`,
    `<section class="end-page original"><img src="${photo.original}" alt="선택한 테스트용 합성 사진 원본"><p>테스트용 합성 사진</p></section>`,
    `<section class="end-page facts"><p class="eyebrow">이 사진에서 확인한 것</p>${endingFacts().map(item => `<p>${escapeHtml(item)}</p>`).join("")}</section>`,
    ...PHOTOS.filter(item => item !== photo).map(item => `<section class="end-page original"><img src="${item.original}" alt="같은 날 찍은 테스트용 합성 사진"><p>${item.date} · ${item.title} · 촬영 ${roleFor(f)}</p></section>`),
    `<section class="end-page credits"><h1>사진의 반대편</h1><div><h2>사진 속</h2><p>출연 ${META.child}</p><p>촬영 ${roleFor(f)}</p><h2>이야기 속, 지어낸 사람과 일</h2><p>봄날사진관 문태식 · 문지은(메시지)</p><p>햇살반 담임 윤소정 · 지호 아빠</p><p>수요일 밤부터 금요일 오후까지</p>${f.callSource === "imagined" ? "<p>다시 그려 본 그날의 부름 〔상상〕</p>" : ""}<p>모든 인물, 사건, 사진은 테스트용 허구·합성 자료입니다.</p></div></section>`,
    `<section class="end-page post"><p class="eyebrow">〔허구 · 그달 말일〕</p><div class="notice-card">${moonPrint(f)}<h2>38년 동안 감사했습니다.</h2><p>봄날사진관 문태식</p><small>사진 ${f.credit === "role" ? `서우 ${roleFor(f)}` : "어느 손님"}</small></div></section>`,
    `<section class="end-page post"><p class="eyebrow">복도에 걸었던 사진</p><div class="notice-card">${f.hang === "back" ? backNote(f) : submittedPrint(f)}</div></section>`,
    `<section class="end-page final"><div class="last-image">${lastPrint(f)}</div><h1>NOWHERE</h1><p>NOW HERE</p>${f.final === "hug" ? "<p>찍지 않은 사진.</p>" : ""}</section>`,
  ];
  endingPage = Math.max(0, Math.min(pages.length - 1, endingPage));
  state.endingPage = endingPage;
  persist();
  const body = `<div class="ending-stage">${pages[endingPage]}</div><div class="end-nav"><button class="secondary" data-end-replay>다시 보기</button><button class="secondary" data-end-skip>건너뛰기</button><button class="primary" data-end-next>${endingPage === pages.length - 1 ? "타이틀로" : "다음"}</button></div>`;
  content.innerHTML = body;
  root.dataset.ending = String(endingPage);
  endRemaining = endingPage >= 4 ? 0 : endingPage === 0 ? 4200 : endingPage === 2 ? 8500 : 5500;
  resumeEnding();
  bindEnding(pages.length);
}

function bindEnding(pageCount) {
  $("[data-end-replay]")?.addEventListener("click", () => { endingPage = 0; renderEnding(); });
  $("[data-end-skip]")?.addEventListener("click", () => { endingPage = pageCount - 1; renderEnding(); });
  $("[data-end-next]")?.addEventListener("click", () => {
    if (endingPage === pageCount - 1) return renderTitle();
    endingPage += 1;
    renderEnding();
  });
}

function isPaused() { return menu.open || historyDialog.open || document.hidden; }
function pausePlayback() {
  if (endingTimer) endRemaining = Math.max(1, endDue - performance.now());
  clearTimeout(endingTimer);
  endingTimer = 0;
  score.pause();
}
function resumeEnding() {
  if (!endRemaining || isPaused() || reduced || root.dataset.type !== "ending") return;
  clearTimeout(endingTimer);
  endDue = performance.now() + endRemaining;
  endingTimer = setTimeout(() => { endingTimer = 0; endingPage += 1; renderEnding(); }, endRemaining);
}
function resumePlayback() {
  if (isPaused()) return;
  if (root.dataset.type !== "title") score.resume().then(() => { if (!isPaused()) syncMusic(current()); });
  resumeEnding();
}

function resolveRoutes(node) {
  let next = node;
  let guard = 0;
  while (next?.type === "route" && guard++ < 6) next = STORY[next.route(state.flags)];
  return next;
}

function render() {
  clearTimeout(endingTimer);
  endingTimer = 0;
  let node = resolveRoutes(current());
  if (!node) return renderRecovery();
  if (state.node !== node.id) state.node = node.id;
  state.chapter = node.chapter;
  setWorld(node);
  syncMusic(node);
  chapterNumber.textContent = node.chapter ? `CHAPTER ${node.chapter}` : "PROLOGUE";
  chapterTitle.textContent = CHAPTERS[node.chapter] || node.scene;
  const index = NODES.findIndex(item => item.id === node.id);
  progress.style.width = `${Math.max(2, ((index + 1) / NODES.length) * 100)}%`;
  if (node.type === "ending") {
    persist();
    renderEnding();
    return;
  }
  const frames = node.frames?.(state.flags);
  state.frame = Math.max(0, Math.min(Number.isInteger(state.frame) ? state.frame : 0, frames?.length ?? 0));
  const frame = frames?.[state.frame];
  const lines = (frame ? [frame.text] : node.lines || node.intro || []).map(line => interpolate(line, state.flags)).filter(Boolean);
  const previousCount = state.visited.length;
  if (lines.length && (node.type !== "message" || frame)) addHistory(node, lines, frame ? PEOPLE[frame.speaker] : node.type === "document" ? node.title : "서술");
  const caption = frame && { bell: "문 종소리", timer: "셀프타이머 소리", printer: "인화기 소리", message: "휴대전화 진동", paper: "종이 소리", "studio-shutter": "셔터 소리", shutter: "셔터 소리", honk: "뽀옹" }[frame.sound];
  if (caption && previousCount !== state.visited.length) score.effect(frame.sound);
  if (node.type === "document") content.innerHTML = renderDocument(node, lines);
  else if (node.type === "inspect") content.innerHTML = renderInspect(node, lines);
  else if (node.type === "gallery") content.innerHTML = renderGallery(node, lines);
  else if (node.type === "photoPick") content.innerHTML = renderPhotoPick(node, lines);
  else if (node.type === "message") content.innerHTML = renderMessage(node, frame, lines);
  else if (node.type === "reverse") content.innerHTML = basePanel(node, reversal(state.flags), `<button class="primary" data-next="${node.next}" ${state.flags.sawReverse ? "" : "disabled"}>거실로 돌아가기</button>`);
  else if (node.type === "focus" && (!frame || state.frame === frames.length - 1)) content.innerHTML = renderFocus(node, lines, frame);
  else {
    const intermediate = frame && state.frame < frames.length - 1;
    const extra = ["timer", "shutter", "result", "morning", "last", "handed"].includes(node.interaction) || !intermediate ? props(node.interaction, state.flags, state.frame) : "";
    let actions = intermediate ? '<button class="primary" data-line>계속</button>' : actionButtons(node.choices, node.next);
    if (node.interaction === "shutter" && !intermediate) actions = "";
    if (["submit", "final", "flap"].includes(node.interaction) && !intermediate) actions = node.interaction === "flap" ? '<button class="secondary" data-act="leave-flap">그대로 두고 가방에 넣기</button>' : "";
    if (["bag", "envelope", "late"].includes(node.interaction) && !intermediate) actions = `<div class="after-prop" hidden>${actions}</div>`;
    if (node.interaction === "exhibit") actions = `<div class="after-prop" ${state.flags.exhibitSeen ? "" : "hidden"}>${actions}</div>`;
    content.innerHTML = basePanel(node, `${extra}${paragraphs(lines, frame ? PEOPLE[frame.speaker] : node.speaker)}`, actions, frame);
  }
  if (caption) $(".panel .meta")?.insertAdjacentHTML("beforeend", `<span class="cue-caption">〔${caption}〕</span>`);
  startReveal();
  bindNode(node);
  persist();
}

function startReveal() {
  clearTimeout(revealTimer);
  revealing = !reduced;
  content.classList.toggle("revealing", revealing);
  if (revealing) revealTimer = setTimeout(finishReveal, 520);
}

function finishReveal() {
  revealing = false;
  content.classList.remove("revealing");
}

function choose(node, choice) {
  if (locked || !choice) return;
  locked = true;
  if (choice.set?.sound === true) enableSound();
  if (choice.set?.sound === false) disableSound();
  Object.assign(state.flags, choice.set || {});
  state.node = choice.next || node.next;
  state.frame = 0;
  announce.textContent = `${interpolate(choice.label, state.flags)} 선택`;
  setTimeout(() => { locked = false; render(); }, reduced ? 0 : 130);
}

function advance(next) {
  if (locked || !next) return;
  locked = true;
  state.node = next;
  state.frame = 0;
  setTimeout(() => { locked = false; render(); }, reduced ? 0 : 100);
}

function advanceLine() {
  if (locked) return;
  locked = true;
  state.frame += 1;
  render();
  $(".panel [data-line], .panel [data-next], .panel [data-act]")?.focus({ preventScroll: true });
  setTimeout(() => { locked = false; }, 210);
}

function bindNode(node) {
  if ($(".album-phone")) installGallery($(".album-phone"), Math.max(0, PHOTOS.findIndex(photo => photo.id === draftPhoto?.id || photo.id === state.flags.keyPhoto)), photo => { draftPhoto = photo; });
  const turntable = $(".turntable");
  if (turntable) bindTurn(turntable);
  const flap = $('[data-act="flap"]');
  if (flap) bindFlap(flap, node);
  if (node.interaction === "shutter" && state.frame < node.frames(state.flags).length - 1) {
    const firstExposure = state.flags.trick === "kimchi" && state.frame === 1 && !state.flags.firstExposure;
    $("[data-act='shutter']").disabled = !firstExposure;
    if (firstExposure) $("[data-line]").remove();
  }
  if (node.interaction === "exhibit" && !state.flags.exhibitSeen && !reduced) $(".camera-paper").animate([{ transform: "rotateX(0)" }, { transform: "rotateX(66deg)" }, { transform: "rotateX(0)" }], { duration: 950 });
  content.onclick = event => {
    if (locked) return;
    if (revealing && !event.target.closest("button")) { finishReveal(); return; }
    const choiceButton = event.target.closest("[data-choice]");
    if (choiceButton) return choose(node, node.choices[Number(choiceButton.dataset.choice)]);
    const nextButton = event.target.closest("[data-next]");
    if (nextButton) return advance(nextButton.dataset.next);
    if (event.target.closest("[data-line]")) return advanceLine();
    const prop = event.target.closest("[data-act]");
    if (prop) return useProp(node, prop.dataset.act, prop);
    if (event.target.closest("[data-focus-tap]")) completeFocus();
    const focusNext = event.target.closest("[data-focus-next]");
    if (focusNext && !focusNext.disabled) advance(focusNext.dataset.focusNext);
  };
  const finder = $(".viewfinder");
  if (finder) {
    finder.addEventListener("pointerdown", event => { focusStart = performance.now(); finder.setPointerCapture(event.pointerId); });
    finder.addEventListener("pointerup", event => { if (focusStart) focusValue = Math.min(1, focusValue + Math.max(.35, (performance.now() - focusStart) / 850)); focusStart = 0; updateFocus(); });
    finder.addEventListener("pointercancel", () => { focusStart = 0; });
  }
}

function flash(sound = "shutter") {
  score.effect(sound);
  announce.textContent = "찰칵 · 셔터 소리";
  if (!reduced) root.animate([{ filter: "brightness(1.7)" }, { filter: "brightness(1)" }], { duration: 190 });
}

function revealProp(text) {
  const response = $(".art-response");
  if (response) response.textContent = text;
  $(".after-prop")?.removeAttribute("hidden");
}

function bindFlap(button, node) {
  let down;
  button.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    down = event.clientY;
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener("pointermove", event => {
    if (down === undefined) return;
    $(".drawing-prop")?.style.setProperty("--lift", `${Math.min(65, Math.max(0, (down - event.clientY) * 2))}deg`);
  });
  button.addEventListener("pointercancel", () => { down = undefined; $(".drawing-prop")?.style.removeProperty("--lift"); });
  button.addEventListener("pointerup", event => {
    if (down === undefined) return;
    const opened = Math.abs(event.clientY - down) > 16;
    down = undefined;
    if (opened) useProp(node, "flap", button);
    else $(".drawing-prop")?.style.removeProperty("--lift");
  });
}

function bindTurn(view) {
  let side = state.flags.sawReverse ? 1 : 0;
  const track = view.querySelector(".turn-track");
  const button = $('[data-act="turn"]');
  const response = $(".turn-controls .art-response");
  const messages = {
    name: "“서우야, 여기 봐.”",
    sound: "렌즈 옆에서 작은 ‘뽀옹’ 소리가 났다.",
    toy: "휴대전화 위에서 작은 장난감이 까딱였다.",
    wait: "아무 말 없이 기다렸다.",
  };
  function paint(value) {
    track.style.setProperty("--pan", String(value));
    view.style.setProperty("--depth", String(Math.sin(value * Math.PI)));
    world.style.backgroundPosition = `${50 + value * 18}% 50%`;
  }
  function settle(value, reveal = true) {
    side = value;
    view.classList.remove("dragging");
    paint(side);
    button.textContent = side ? "사진 앞으로 돌아가기" : "반대편 보기";
    view.dataset.side = side ? "back" : "front";
    response.textContent = side ? "서우의 눈높이 · 상상" : `${state.flags.callSource === "memory" ? "이야기 속 기억" : "상상"} · ${messages[state.flags.call] || messages.wait} 왼쪽으로 밀어 본다.`;
    if (side && reveal && !state.flags.sawReverse) {
      flash();
      state.flags.sawReverse = true;
      $(".panel [data-next]").disabled = false;
      addHistory(current(), ["휴대전화 너머로 웃고 있는 내가 보였다."], "상상", "reverse");
      persist();
    }
  }
  bindSwipe(view, {
    move: dx => {
      if (reduced) return;
      view.classList.add("dragging");
      paint(Math.max(0, Math.min(1, side - dx / view.clientWidth)));
    },
    end: dx => settle(Math.abs(dx) >= Math.min(88, view.clientWidth * .23) ? Number(dx < 0) : side),
    cancel: () => settle(side, false),
    keyboard: step => settle(Number(step > 0)),
  });
  button.onclick = () => settle(1 - side);
  settle(side, false);
}

function useProp(node, action, button) {
  const f = state.flags;
  const drawing = $(".drawing-prop");
  if (["sun", "child", "family", "camera"].includes(action)) {
    const detail = { sun: ["85% 17%", "선글라스까지 썼다. 제일 멋을 부린 건 해다."], child: ["53% 54%", "입이 얼굴의 반이다. 웃는 건지 소리를 지르는 건지. 둘 다일 것이다."], family: ["73% 70%", "숟가락과 우산은 손에 꼭 쥐고 있다."], camera: ["28% 39%", "까만 색종이 가운데 흰 동그라미가 있다. 노란 선이 서우 쪽으로 뻗었다."] }[action];
    drawing.style.transformOrigin = detail[0];
    if (!reduced) drawing.animate([{ transform: "scale(1)" }, { transform: "scale(1.25)" }, { transform: "scale(1)" }], { duration: 650 });
    revealProp(detail[1]);
    return;
  }
  if (action === "flap" || action === "leave-flap") {
    if (action === "leave-flap") { f.flap = "leave"; return advance(node.next); }
    drawing.style.setProperty("--lift", node.interaction === "exhibit" ? "145deg" : "48deg");
    drawing.classList.toggle("full-flap", node.interaction === "exhibit");
    score.effect("paper");
    if (node.interaction === "drawing") { f.earlyPeek = true; persist(); }
    if (node.interaction === "exhibit") { f.exhibitSeen = true; persist(); }
    revealProp(node.interaction === "exhibit" ? "웃는 얼굴이다. 그 위에 카메라를 붙였다." : "틈으로 크레파스 선이 조금 보였다.");
    if (node.interaction === "flap") {
      f.flap = "peek";
      persist();
      $(".actions").innerHTML = `<button class="primary" data-next="${node.next}">색종이를 놓고 그림 말기</button>`;
    }
    return;
  }
  if (action === "pick") {
    f.keyPhoto = (draftPhoto ?? PHOTOS[0]).id;
    f.face = "camera-laugh";
    return advance(node.next);
  }
  if (action === "bag") {
    button.classList.add("opened");
    score.effect("paper");
    return revealProp("지퍼 안에 접힌 종이와 둘둘 만 도화지가 있었다.");
  }
  if (action === "envelope") {
    const src = photoFor(f).original;
    button.outerHTML = `<button class="art-surface" data-act="print-turn" aria-label="인화 사진 뒤집기"><img src="${src}" alt="봉투에서 꺼낸 인화 사진"></button>`;
    score.effect("paper");
    return revealProp("아직 ‘7:30’ 메모가 봉투에 붙어 있었다.");
  }
  if (action === "print-turn") {
    button.classList.toggle("print-turned");
    button.innerHTML = button.classList.contains("print-turned") ? '<span class="photo-back">7:30</span>' : `<img src="${photoFor(f).original}" alt="인화 사진">`;
    return;
  }
  if (action === "wedding") {
    $(".art-stage").innerHTML = '<img src="assets/wall-frame.jpg" alt="신랑 신부 뒤편 유리창이 보이는 결혼사진"><button class="art-spot" data-act="reflection" style="--x:84%;--y:57%" aria-label="유리창에 비친 사람 확대"></button><button class="secondary wall-return" data-act="return-wall">액자 벽으로</button>';
    return revealProp("유리창에 뭔가 비쳤다.");
  }
  if (action === "return-wall") return render();
  if (["reflection", "shadow", "frame-other", "chair", "camera-room", "exhibit-photo"].includes(action)) {
    const detail = {
      reflection: "유리창에 젊은 사람이 카메라를 들고 서 있었다.", shadow: "바닥에 팔을 들어 휴대전화를 든 그림자가 있었다.",
      "frame-other": "문 사장: 저 집 애가 한 시간을 울었어요. 저게 울음 그친 그 일 초야.", chair: "넘어지기 직전까지 달렸는데 의자는 텅 비어 있었다.",
      "camera-room": "카메라 뒤에 아직 타이머 화면이 켜져 있었다.", "exhibit-photo": f.hang === "back" ? "놀이터 사진이 앞면만 보이게 걸려 있었다." : "아침에 건넨 사진이었다.",
    }[action];
    const stage = $(".art-stage");
    const detailImage = stage.querySelector("img");
    if (detailImage && !reduced && action !== "exhibit-photo") {
      detailImage.style.transformOrigin = `${button.style.getPropertyValue("--x")} ${button.style.getPropertyValue("--y")}`;
      detailImage.animate([{ transform: "scale(1)" }, { transform: "scale(1.8)" }, { transform: "scale(1)" }], { duration: 900 });
    }
    if (action === "exhibit-photo") button.classList.toggle("expanded");
    return revealProp(detail);
  }
  if (action === "message") {
    const messages = node.id === "ch5_reply" ? replyMessages(f.trick) : node.messages;
    addHistory(node, messages, "지은", "chat");
    if (node.id === "ch5_reply") addHistory(node, ["보낸 사진 · 어제 찍은 문 사장"], "문 사장", "attachment");
    persist();
    score.effect("message");
    button.outerHTML = `<div class="phone"><div class="phone-head"><span class="avatar">귤</span><strong>지은</strong></div><ol>${node.id === "ch5_reply" ? `<li class="outbound">${moonPrint(f)}<small>문 사장</small></li>` : ""}${messages.map(message => `<li><small>지은</small>${escapeHtml(message)}</li>`).join("")}</ol></div>`;
    $(".actions").innerHTML = actionButtons([], node.next);
    return;
  }
  if (action === "shutter") {
    if (button.disabled) return;
    flash("studio-shutter");
    if (f.trick === "kimchi" && state.frame === 1) { f.firstExposure = true; return advanceLine(); }
    return advance(node.next);
  }
  if (action === "flip") {
    button.outerHTML = backNote(f);
    score.effect("paper");
    return revealProp("사진 뒷면에 적었다.");
  }
  if (action === "late-shutter") {
    flash();
    button.classList.add("captured");
    button.innerHTML = submittedPrint({ ...f, hang: "selfie" });
    return revealProp("둘 다 반쯤 잘리고 신발 한 짝이 나왔다. 상가에 들러 인화해야겠다.");
  }
  if (action.startsWith("submit-")) {
    const choice = node.choices.find(item => item.set.hang === action.slice(7) && item.when(f));
    return choose(node, choice);
  }
  if (action.startsWith("final-")) return choose(node, node.choices.find(choice => choice.set.final === action.slice(6)));
}

function completeFocus() { focusValue = 1; updateFocus(); }
function updateFocus() {
  const finder = $(".viewfinder");
  if (!finder) return;
  finder.style.setProperty("--focus", String(focusValue));
  const next = $("[data-focus-next]");
  if (next && focusValue >= .75) { next.disabled = false; next.textContent = "초점이 맞았다"; }
}

async function enableSound() {
  try {
    if (!await score.enable()) throw new Error("Audio unavailable");
    soundButton.setAttribute("aria-pressed", "true");
    soundButton.textContent = "소리 켬";
    audioStatus.textContent = score.status === "ready" ? "소리 재생 가능" : "일부 음원만 재생 가능합니다.";
    saveSettings();
    if (root.dataset.type !== "title") syncMusic(current());
  } catch {
    score.disable();
    soundButton.setAttribute("aria-pressed", "false");
    soundButton.textContent = "소리 다시 켜기";
    audioStatus.textContent = "브라우저가 재생을 막았습니다. 소리 버튼을 다시 눌러 주세요.";
  }
}

function disableSound() {
  score.disable();
  soundButton.setAttribute("aria-pressed", "false");
  soundButton.textContent = "소리 끔";
  audioStatus.textContent = "소리가 꺼져 있습니다. 사건 효과는 화면 자막으로 표시됩니다.";
  saveSettings();
}

function renderTitle() {
  clearTimeout(endingTimer);
  endingTimer = 0;
  score.sync([]);
  root.dataset.type = "title";
  delete world.dataset.src;
  chapterTitle.textContent = "사진의 반대편";
  chapterNumber.textContent = "";
  world.style.backgroundImage = "url(assets/core-painting.png)";
  const saved = safeParse(SAVE_KEY);
  const resume = validSave(saved);
  content.innerHTML = `<section class="title-card"><h1>사진의<br>반대편</h1><p class="synthetic">모든 인물과 사진은 테스트용 허구·합성 자료입니다.</p><div class="look-settings"><label>가상 인물 <select id="look"><option value="">기본 인물</option><option value="m">남성형</option><option value="f">여성형</option></select></label><label>연령대 <select id="age"><option value="20">20대</option><option value="30" selected>30대</option><option value="40">40대</option><option value="50">50대 이상</option></select></label></div><div class="title-actions">${resume ? "<button class='primary' data-title='resume'>이어하기</button>" : ""}<button class="${resume ? "secondary" : "primary"}" data-title="new">처음부터</button><a class="secondary button-link" href="/?dev#library">작품 선택</a></div></section>`;
  if (saved && !resume) $(".synthetic").insertAdjacentText("beforeend", " 이전 기록을 읽을 수 없습니다. 새로 시작할 수 있습니다.");
  content.querySelector("[data-title='resume']")?.addEventListener("click", () => {
    state = { ...freshState(), ...saved, version: SAVE_VERSION };
    if (saved.version === 1) state.history = [];
    endingPage = Number.isInteger(state.endingPage) ? state.endingPage : 0;
    if (settings().sound) enableSound();
    render();
  });
  content.querySelector("[data-title='new']")?.addEventListener("click", () => {
    if (resume && !window.confirm("현재 완결편 진행을 지우고 새로 시작할까요?")) return;
    state = freshState();
    state.flags = { look: $("#look").value, age: Number($("#age").value) };
    draftPhoto = undefined;
    endingPage = 0;
    persist();
    render();
  });
}

function renderRecovery() {
  content.innerHTML = `<article class="panel"><h1>저장 기록을 열 수 없습니다</h1><p>호환되지 않거나 손상된 완결편 기록입니다. 기존 일반 게임과 013-B 시안 기록에는 영향이 없습니다.</p><div class="actions"><button class="primary" data-recover>완결편을 처음부터</button></div></article>`;
  $("[data-recover]").addEventListener("click", () => { localStorage.removeItem(SAVE_KEY); state = freshState(); render(); });
}

function openHistory() {
  historyList.innerHTML = state.history.map(item => `<li><span>${escapeHtml(item.chapter)}</span><strong>${escapeHtml(item.speaker)}</strong><p>${escapeHtml(item.text)}</p></li>`).join("") || "<li>아직 기록된 대화가 없습니다.</li>";
  historyDialog.showModal();
  historyList.scrollTop = historyList.scrollHeight;
}

soundButton.addEventListener("click", () => score.enabled ? disableSound() : enableSound());
score.onError = () => {
  disableSound();
  soundButton.textContent = "소리 다시 켜기";
  audioStatus.textContent = "음원을 읽지 못했습니다. 소리 버튼을 다시 눌러 주세요.";
};
$("#pause").addEventListener("click", () => { pausePlayback(); menu.showModal(); });
$("#resume").addEventListener("click", event => { event.preventDefault(); menu.close(); });
$("#history-open").addEventListener("click", event => { event.preventDefault(); openHistory(); menu.close(); });
$("#history-close").addEventListener("click", () => historyDialog.close());
for (const modal of [menu, historyDialog]) modal.addEventListener("close", resumePlayback);
$("#restart").addEventListener("click", event => { event.preventDefault(); menu.close(); renderTitle(); });
$("#save-delete").addEventListener("click", event => {
  event.preventDefault();
  if (!window.confirm("이 브라우저에 저장된 완결편 진행을 삭제할까요?")) return;
  try { localStorage.removeItem(SAVE_KEY); } catch { announce.textContent = "저장 기록을 삭제할 수 없습니다."; return; }
  menu.close(); state = freshState(); renderTitle(); announce.textContent = "완결편 진행 기록만 삭제했습니다.";
});
$("#volume").addEventListener("input", event => { score.setVolume(Number(event.target.value) / 100); saveSettings(); });
$("#motion").addEventListener("change", event => { reduced = event.target.checked; saveSettings(); root.dataset.reduced = String(reduced); });
document.addEventListener("visibilitychange", () => { if (document.hidden) pausePlayback(); else resumePlayback(); });

const initial = settings();
score.setVolume(initial.volume);
$("#volume").value = String(Math.round(initial.volume * 100));
reduced = initial.reduced;
$("#motion").checked = reduced;
renderTitle();
