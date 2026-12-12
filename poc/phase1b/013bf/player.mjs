import { Score } from "./audio.mjs";
import { CHAPTERS, META, NODES, STORY, interpolate } from "./story.mjs";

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
const SAVE_VERSION = 1;
const artMap = {
  table: "assets/table.webp", drawing: "assets/drawing.svg", album: "assets/album-sheet.png",
  "core-photo-phone": "assets/core-photo.png", studio: "assets/studio.webp", timer: "assets/timer-strip.png",
  "moon-result": "assets/moon-sheet.png", "core-painting": "assets/core-painting.png", reverse: "assets/reverse.webp",
  "camera-front": "assets/studio.webp", hall: "assets/hall.webp",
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
let reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

function freshState() {
  return { version: SAVE_VERSION, node: "start", flags: {}, history: [], visited: [], elapsedStarted: Date.now(), chapter: 0 };
}

function safeParse(key) {
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
}

function validSave(save) {
  return save && save.version === SAVE_VERSION && STORY[save.node] && save.flags && Array.isArray(save.history);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
}

function settings() {
  const saved = safeParse(SETTINGS_KEY) || {};
  return { volume: Number.isFinite(saved.volume) ? saved.volume : .72, reduced: typeof saved.reduced === "boolean" ? saved.reduced : reduced, sound: !!saved.sound };
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ volume: score.volume, reduced, sound: score.enabled }));
}

function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { announce.textContent = "이 브라우저에서는 진행을 저장할 수 없습니다."; }
}

function addHistory(node, lines) {
  const signature = `${node.id}:${JSON.stringify(lines)}`;
  if (state.visited.includes(signature)) return;
  state.visited.push(signature);
  const speaker = node.speaker || node.from || (node.type === "document" ? node.title : "서술");
  for (const line of lines) state.history.push({ chapter: node.scene, speaker, text: interpolate(line, state.flags) });
  state.history = state.history.slice(-180);
}

function current() { return STORY[state.node]; }

function setWorld(node) {
  const src = artMap[node.art] || artMap.table;
  if (world.dataset.src !== src) {
    world.dataset.src = src;
    world.style.backgroundImage = `url(${src})`;
  }
  root.dataset.art = node.art || "table";
  root.dataset.type = node.type;
  root.dataset.chapter = String(node.chapter);
  root.dataset.reduced = String(reduced);
}

function syncMusic(node) {
  const cue = musicMap[node.music];
  if (!cue || !score.enabled) return score.sync([]);
  score.sync([{ id: `bed-${cue[0]}`, name: cue[0], at: 0, loop: true, gain: cue[1] }]);
}

function dynamicLines(node) {
  let lines = [...(node.lines || [])];
  const f = state.flags;
  if (node.id === "ch2_result") {
    const trick = {
      mackerel: "‘고등어’의 ‘고’에서 멈춘 사장이 결국 터진다. “고등어가 뭐야, 고등어가!”",
      kimchi: "세상에서 제일 맛없는 ‘김치’ 뒤, 플레이어가 웃자 사장도 따라 웃는다. 두 번째 셔터가 눌린다.",
      sound: "두 번째 ‘뽀오옹’에 사장이 참다가 코로 웃음을 터뜨린다.",
      name: "“지은아.” 이름을 부르는 사이 사장의 굳은 얼굴이 조금 풀린다.",
    }[f.trick];
    if (trick) lines.unshift(trick);
  }
  if (node.id === "ch3_reverse") {
    const call = {
      name: f.callSource === "memory" ? "“서우야, 여기 봐.” 기억난 부름이 낮게 돌아온다." : "“서우야, 여기 봐.” 그랬을 법한 부름을 상상한다.",
      sound: "렌즈 뒤에서 ‘뽀옹’ 하는 소리가 났을 것이다.",
      toy: "휴대전화 위 작은 장난감이 까딱였을 것이다.",
      wait: "아무 말 없이 숨을 고르고 기다렸을 것이다.",
    }[f.call];
    if (call) lines.splice(1, 0, call);
  }
  return lines.map(line => interpolate(line, f));
}

function portraitMarkup(name) {
  if (!name) return "";
  const cast = name === "teacher" || name === "jiho";
  return `<div class="portrait ${escapeHtml(name)} ${cast ? "cast" : "moon"}" role="img" aria-label="${name === "teacher" ? "윤 선생님" : name === "jiho" ? "지호 아빠" : "문 사장"}"></div>`;
}

function basePanel(node, body, actions = "") {
  const source = node.source ? `<span class="source">〔${escapeHtml(node.source)}〕</span>` : "";
  const beat = node.beat ? `<span class="beat" aria-label="필수 비트 ${escapeHtml(node.beat)}">${escapeHtml(node.beat)}</span>` : "";
  return `${portraitMarkup(node.portrait)}<article class="panel ${escapeHtml(node.type)}">${source}<div class="meta"><span>${escapeHtml(node.time ? interpolate(node.time, state.flags) : node.scene)}</span>${beat}</div>${node.title ? `<h1>${escapeHtml(interpolate(node.title, state.flags))}</h1>` : ""}${body}<div class="actions">${actions}</div><p class="tap-hint">화면을 한 번 눌러 문장을 완성한 뒤 진행하세요.</p></article>`;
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
  const spots = node.spots.map(([label, result], index) => `<button class="hotspot" data-spot="${index}">${escapeHtml(interpolate(label, state.flags))}</button>`).join("");
  return basePanel(node, `${paragraphs(lines)}<div class="hotspots" aria-label="살펴볼 곳">${spots}</div><p id="inspect-result" class="inspect-result">원하는 곳만 살펴보고 언제든 진행할 수 있습니다.</p>`, actionButtons(node.choices, node.next));
}

function renderGallery(node, lines) {
  return basePanel(node, `${paragraphs(lines)}<div class="album-grid" aria-label="허구 아이의 합성 사진첩"><i></i><i></i><i></i><i></i></div>`, actionButtons(node.choices, node.next));
}

function renderPhotoPick(node, lines) {
  return basePanel(node, `${paragraphs(lines)}<div class="photo-candidate"><img src="assets/core-photo.png" alt="카메라를 보며 웃는 허구 아이와 촬영자 그림자가 있는 합성 놀이터 사진"><div><b>테스트용 합성 사진</b><span>실제 인물·가족·기억이 아닙니다</span></div></div>`, actionButtons(node.choices, node.next));
}

function renderMessage(node) {
  const messages = node.messages.map(message => `<li>${escapeHtml(interpolate(message, state.flags))}</li>`).join("");
  const lines = node.messages.map(message => interpolate(message, state.flags));
  addHistory(node, lines);
  return basePanel(node, `<div class="phone"><div class="phone-head"><span class="avatar">귤</span><strong>${escapeHtml(node.from)}</strong></div><ol>${messages}</ol></div>`, actionButtons(node.choices, node.next));
}

function renderFocus(node, lines) {
  focusValue = 0;
  return basePanel(node, `${paragraphs(lines)}<div class="viewfinder" style="--focus:0"><i></i><i></i><i></i><i></i><span class="focus-target">＋</span><div class="focus-meter"><b></b></div><p>길게 눌러 초점 맞추기</p></div>`, `<button class="secondary" data-focus-tap>탭으로 초점 맞추기</button><button class="primary" data-focus-next="${escapeHtml(node.next)}" disabled>초점이 맞으면 계속</button>`);
}

function endingFacts() {
  const f = state.flags;
  const trace = { shadow: "특별 출연 아빠의 그림자", reflection: "특별 출연 어딘가에 비친 아빠", edge: "특별 출연 아빠의 손끝", none: "" }[f.trace];
  const call = f.callSource === "memory" ? `그날의 부름 ${f.call === "name" ? "“서우야, 여기 봐”" : f.call === "sound" ? "이상한 소리 ‘뽀옹’" : f.call === "toy" ? "휴대전화 위 장난감" : "말없이 기다림"}` : "";
  return [META.date, META.place, `“${META.memo}”`, `출연 ${META.child}`, `촬영 ${META.role}`, trace, call].filter(Boolean);
}

function renderEnding() {
  clearTimeout(endingTimer);
  const f = state.flags;
  const pages = [
    `<section class="end-page painting"><p class="eyebrow">다시 그려 본 그날</p><img src="assets/core-painting.png" alt="핵심 합성 사진과 같은 구도의 회화풍 기억 장면"><h1>사진의 반대편</h1></section>`,
    `<section class="end-page original"><p class="eyebrow">테스트용 합성 사진 원본</p><img src="assets/core-photo.png" alt="허구 아이가 웃고 촬영자 그림자가 보이는 합성 사진 원본"><p>실제 인물·가족·기억이 아닙니다.</p></section>`,
    `<section class="end-page facts"><p class="eyebrow">이 사진에서 확인한 것</p>${endingFacts().map(item => `<p>${escapeHtml(item)}</p>`).join("")}</section>`,
    `<section class="end-page credits"><p class="eyebrow">CREDITS</p><h1>사진의 반대편</h1><div><h2>사진 속</h2><p>출연 ${META.child}</p><p>촬영 ${META.role}</p><h2>이야기 속, 지어낸 사람과 일</h2><p>봄날사진관 문태식 · 문지은(메시지)</p><p>햇살반 담임 윤소정 · 지호 아빠</p><p>수요일 밤부터 금요일 오후까지</p>${f.callSource === "imagined" ? "<p>다시 그려 본 그날의 부름 〔상상〕</p>" : ""}<p>모든 인물과 사건, 표시 사진은 테스트용 허구·합성 자료입니다.</p></div></section>`,
    `<section class="end-page post"><p class="eyebrow">〔허구 · 그달 말일〕</p><div class="notice-card"><div class="moon-photo"></div><h2>38년 동안 감사했습니다.</h2><p>봄날사진관 문태식</p><small>사진 ${f.credit === "role" ? "서우 아빠" : "어느 손님"}</small></div></section>`,
    `<section class="end-page final"><img src="assets/iris.svg" alt=""><h1>NOWHERE</h1><p>NOW HERE</p><p>${f.final === "shoot" ? "달려오는 작은 형체가 흔들린 사진." : f.final === "hug" ? "찍지 않은 사진." : "기울어진 화면 속, 활짝 웃는 어른 얼굴 반쪽."}</p></section>`,
  ];
  const body = `<div class="ending-stage">${pages[endingPage]}</div><div class="end-nav"><button class="secondary" data-end-replay>다시 보기</button><button class="secondary" data-end-skip>건너뛰기</button><button class="primary" data-end-next>${endingPage === pages.length - 1 ? "같은 사진 다시 보기" : "다음"}</button></div>`;
  content.innerHTML = body;
  root.dataset.ending = String(endingPage);
  if (!reduced && endingPage < pages.length - 1) endingTimer = setTimeout(() => { endingPage += 1; renderEnding(); }, endingPage === 0 ? 4200 : 5200);
  bindEnding(pages.length);
}

function bindEnding(pageCount) {
  $("[data-end-replay]")?.addEventListener("click", () => { endingPage = 0; renderEnding(); });
  $("[data-end-skip]")?.addEventListener("click", () => { endingPage = pageCount - 1; renderEnding(); });
  $("[data-end-next]")?.addEventListener("click", () => { endingPage = endingPage === pageCount - 1 ? 1 : endingPage + 1; renderEnding(); });
}

function resolveRoutes(node) {
  let next = node;
  let guard = 0;
  while (next?.type === "route" && guard++ < 6) next = STORY[next.route(state.flags)];
  return next;
}

function render() {
  clearTimeout(endingTimer);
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
  const lines = dynamicLines(node);
  if (node.type !== "message") addHistory(node, lines);
  if (node.type === "document") content.innerHTML = renderDocument(node, lines);
  else if (node.type === "inspect") content.innerHTML = renderInspect(node, lines);
  else if (node.type === "gallery") content.innerHTML = renderGallery(node, lines);
  else if (node.type === "photoPick") content.innerHTML = renderPhotoPick(node, lines);
  else if (node.type === "message") content.innerHTML = renderMessage(node);
  else if (node.type === "focus") content.innerHTML = renderFocus(node, lines);
  else content.innerHTML = basePanel(node, paragraphs(lines, node.speaker), actionButtons(node.choices, node.next));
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
  announce.textContent = `${interpolate(choice.label, state.flags)} 선택`;
  setTimeout(() => { locked = false; render(); }, reduced ? 0 : 130);
}

function advance(next) {
  if (locked || !next) return;
  locked = true;
  state.node = next;
  setTimeout(() => { locked = false; render(); }, reduced ? 0 : 100);
}

function bindNode(node) {
  content.onclick = event => {
    if (revealing && !event.target.closest("button")) { finishReveal(); return; }
    const choiceButton = event.target.closest("[data-choice]");
    if (choiceButton) return choose(node, node.choices[Number(choiceButton.dataset.choice)]);
    const nextButton = event.target.closest("[data-next]");
    if (nextButton) return advance(nextButton.dataset.next);
    const spot = event.target.closest("[data-spot]");
    if (spot) {
      const result = node.spots[Number(spot.dataset.spot)]?.[1];
      $("#inspect-result").textContent = interpolate(result, state.flags);
      spot.classList.add("seen");
    }
    if (event.target.closest("[data-focus-tap]")) completeFocus();
    const focusNext = event.target.closest("[data-focus-next]");
    if (focusNext && !focusNext.disabled) advance(focusNext.dataset.focusNext);
  };
  const finder = $(".viewfinder");
  if (finder) {
    finder.addEventListener("pointerdown", event => { focusStart = performance.now(); finder.setPointerCapture(event.pointerId); });
    finder.addEventListener("pointerup", event => { focusValue = Math.min(1, focusValue + (performance.now() - focusStart) / 850); updateFocus(); });
    finder.addEventListener("pointercancel", () => { focusStart = 0; });
  }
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
    score.prime();
    await score.enable();
    soundButton.setAttribute("aria-pressed", "true");
    soundButton.textContent = "소리 켬";
    audioStatus.textContent = score.status === "ready" ? "소리 재생 가능" : "일부 음원만 재생 가능합니다.";
    saveSettings();
    syncMusic(current());
  } catch {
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
  root.dataset.type = "title";
  world.style.backgroundImage = "url(assets/core-painting.png)";
  const saved = safeParse(SAVE_KEY);
  const resume = validSave(saved);
  content.innerHTML = `<section class="title-card"><p class="eyebrow">NOWHERE · COMPLETE PLAYTEST</p><h1>사진의<br>반대편</h1><p class="title-copy">수요일 밤의 숙제에서 금요일 오후의 사진까지.</p><p class="synthetic">모든 인물과 표시 사진은 테스트용 허구·합성 자료입니다.</p><div class="title-actions">${resume ? "<button class='primary' data-title='resume'>이어하기</button>" : ""}<button class="${resume ? "secondary" : "primary"}" data-title="new">처음부터</button><a class="secondary button-link" href="/?dev#library">작품 선택</a></div></section>`;
  content.querySelector("[data-title='resume']")?.addEventListener("click", () => { state = saved; render(); });
  content.querySelector("[data-title='new']")?.addEventListener("click", () => { state = freshState(); endingPage = 0; persist(); render(); });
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
$("#pause").addEventListener("click", () => { score.sync([]); menu.showModal(); });
$("#resume").addEventListener("click", event => { event.preventDefault(); menu.close(); syncMusic(current()); });
$("#history-open").addEventListener("click", event => { event.preventDefault(); menu.close(); openHistory(); });
$("#history-close").addEventListener("click", () => historyDialog.close());
$("#restart").addEventListener("click", event => { event.preventDefault(); menu.close(); state = freshState(); endingPage = 0; persist(); render(); });
$("#save-delete").addEventListener("click", event => { event.preventDefault(); localStorage.removeItem(SAVE_KEY); menu.close(); state = freshState(); renderTitle(); announce.textContent = "완결편 진행 기록만 삭제했습니다."; });
$("#volume").addEventListener("input", event => { score.setVolume(Number(event.target.value) / 100); saveSettings(); });
$("#motion").addEventListener("change", event => { reduced = event.target.checked; saveSettings(); root.dataset.reduced = String(reduced); });
document.addEventListener("visibilitychange", () => { if (document.hidden) score.sync([]); else if (!menu.open && !historyDialog.open) syncMusic(current()); });

const initial = settings();
score.setVolume(initial.volume);
$("#volume").value = String(Math.round(initial.volume * 100));
reduced = initial.reduced;
$("#motion").checked = reduced;
renderTitle();
