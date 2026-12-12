import { PHOTOS, characterFor, photoFor, roleFor } from "./story.mjs";

const img = (src, alt = "") => `<img draggable="false" src="${src}" alt="${alt}">`;
const spot = (id, name, x, y) => `<button type="button" class="art-spot" data-act="${id}" style="--x:${x}%;--y:${y}%" aria-label="${name}" title="${name}"></button>`;
const stage = (inner, kind = "") => `<div class="art-stage ${kind}">${inner}</div><p class="art-response" aria-live="polite"></p>`;
const control = (id, label, css = "secondary") => `<button type="button" class="${css}" data-act="${id}">${label}</button>`;
const surface = (id, label, art, css = "") => `<button class="art-surface ${css}" data-act="${id}" aria-label="${label}">${art}</button>`;

export function avatar(flags, past = false, photographed = false) {
  const { col, row, age } = characterFor(flags, past);
  return `<span class="parent-avatar ${photographed ? "photographed" : ""}" style="--ax:${col * 100 / 3}%;--ay:${row * 100}%" role="img" aria-label="가상 인물 · ${flags.look === "f" ? "여성형" : "남성형"} ${age}대"></span>`;
}

export function moonPrint(flags, rigid = false) {
  const pos = rigid ? "100% 0%" : { mackerel: "50% 100%", kimchi: "0% 100%", sound: "50% 0%", name: "100% 100%" }[flags.trick] || "50% 100%";
  return `<span class="moon-print" style="--expression:${pos}" role="img" aria-label="촬영한 문 사장 사진"></span>`;
}

function familyPrint(flags, kind) {
  if (kind === "back") return img(photoFor(flags).original, "선택한 놀이터 인화 사진");
  return `<span class="family-print ${kind}" role="img" aria-label="${kind === "selfie" ? "현관 셀카를 다시 그린 컷" : "사진관에서 흔들린 가족사진을 다시 그린 컷"}">${avatar(flags, false, true)}<span class="family-child"></span></span>`;
}

export function submittedPrint(flags) { return familyPrint(flags, flags.hang ?? "back"); }

export function lastPrint(flags) {
  if (flags.final === "hug") return '<span class="blank-print" role="img" aria-label="찍지 않은 사진"></span>';
  if (flags.final === "shoot") return '<span class="running-print" role="img" aria-label="달려오는 아이를 다시 그린 흔들린 사진"></span>';
  return `<span class="hand-print">${avatar(flags, false, true)}</span>`;
}

const remembered = { name: "그날 서우의 이름을 불렀어요.", sound: "그날 이상한 소리를 냈어요. 뽀옹.", toy: "그날 휴대전화 위에 장난감을 올렸어요.", wait: "그날 아무 말 없이 기다렸어요." };
export function backNote(flags) {
  return `<div class="photo-back"><p>찍은 사람 · ${roleFor(flags)}</p><p>${flags.callSource === "memory" ? remembered[flags.call] ?? "" : "이날 제가 뭐라고 했는지는 기억이 안 나요."}</p><p>사진엔 없지만 저도 같이 있었어요.</p></div>`;
}

function drawing(flags, mode) {
  const full = mode === "exhibit";
  const picture = `<div class="drawing-prop">${img("assets/drawing.svg", "서우의 가족 그림")}<span class="scribble spoon">🥄</span><span class="scribble umbrella">☂</span><span class="camera-paper"><i></i></span><span class="role-scribble">${roleFor(flags)}</span>${full ? '<i class="drawing-tape"></i>' : ""}${mode === "drawing" ? [spot("sun", "선글라스를 쓴 해 살펴보기", 85, 17), spot("child", "서우의 웃는 얼굴 살펴보기", 53, 54), spot("family", "가족이 든 물건 살펴보기", 73, 70), spot("camera", "카메라 색종이 살펴보기", 28, 39)].join("") : ""}${spot("flap", "색종이 아래 끝 들춰 보기", 29, 51)}</div>`;
  return stage(picture + (full ? surface("exhibit-photo", "전시 사진 확대", submittedPrint(flags), "exhibit-print") : ""), full ? "exhibit-stage" : "");
}

const galleryButtons = () => PHOTOS.map((photo, i) => surface(`photo-${i}`, photo.title, img(photo.original, photo.title), "thumbnail")).join("");
export function gallery() {
  return `<div class="album-phone"><div class="photo-swipe">${img(PHOTOS[0].original, PHOTOS[0].title)}</div><div class="album-bar">${control("prev", "이전 사진")}${control("zoom", "확대")}${control("next", "다음 사진")}</div><p class="album-caption"></p><div class="photo-roll" aria-label="합성 사진 썸네일">${galleryButtons()}</div></div>`;
}

export function reversal(flags) {
  const photo = photoFor(flags);
  return `<div class="turntable" tabindex="0" aria-label="사진의 반대편. 왼쪽과 오른쪽 방향키로 전환"><div class="turn-track"><div class="turn-view">${img(photo.painting, "놀이터에서 웃는 서우")}</div><div class="turn-view turn-middle">${img("assets/park-pan.jpg", "")}</div><div class="turn-view turn-back">${img("assets/park-pan.jpg", "")}${avatar(flags, true)}</div></div></div><div class="turn-controls">${control("turn", "반대편 보기")}<p class="art-response" aria-live="polite">왼쪽으로 밀어 서우가 서 있던 쪽을 바라본다.</p></div>`;
}

export function props(name, flags, cursor = 0) {
  const photo = photoFor(flags);
  switch (name) {
    case "bag": return stage(surface("bag", "유치원 가방 열기", '<span class="bag-body"><i></i><b>▸</b></span>'), "bag-stage");
    case "drawing": case "flap": case "exhibit": return drawing(flags, name);
    case "timer": return `<div class="timer-cut" style="--cut:${Math.min(3, Math.max(0, cursor - 1)) * 100 / 3}%" role="img" aria-label="${cursor >= 4 ? "카메라 화면에 찍힌 빈 의자" : "문 사장이 타이머를 켠 카메라에서 의자로 달려간다"}"></div>`;
    case "wall": return stage(img("assets/timer-strip.png") + spot("wedding", "결혼사진 액자", 10, 16) + spot("frame-other", "가족사진 액자", 10, 31) + spot("chair", "빈 의자", 81, 53) + spot("camera-room", "삼각대 카메라", 53, 62), "studio-explore");
    case "trace": return stage(img(photo.original, photo.title) + (photo.shadow ? spot("shadow", "바닥 그림자 확대", 68, 79) : ""));
    case "shutter": return `<div class="capture-view">${moonPrint(flags, flags.trick === "kimchi" && cursor < 5)}${control("shutter", "셔터", "shutter-button")}</div>`;
    case "result": return moonPrint(flags);
    case "envelope": return stage(surface("envelope", "봉투에서 인화 사진 꺼내기", '<span class="envelope"></span>'), "envelope-stage");
    case "late": return flags.end === "back" ? stage(surface("flip", "사진을 뒤집어 뒷면에 쓰기", img(photo.original, photo.title))) : stage(surface("late-shutter", "현관 셀카 찍기", '<span class="selfie-finder"><b>＋</b><small>● 셔터</small></span>'));
    case "morning": return cursor >= 9 ? familyPrint(flags, "morning") : "";
    case "submit": return `<div class="print-options">${flags.book === "go" ? surface("submit-morning", "오늘 아침 사진 건네기", familyPrint(flags, "morning")) : ""}${flags.book !== "go" && flags.end === "selfie" ? surface("submit-selfie", "현관 셀카 건네기", familyPrint(flags, "selfie")) : surface("submit-back", "놀이터 사진 건네기", familyPrint(flags, "back"))}</div>`;
    case "handed": return flags.hang === "back" && cursor === 1 ? backNote(flags) : "";
    case "final": return `<div class="phone-actions"><div class="phone-prop" aria-hidden="true"></div>${control("final-shoot", "● 셔터")}${control("final-hug", "휴대전화 내리기")}${control("final-hand", "서우에게 건네기")}</div>`;
    case "last": return lastPrint(flags);
    default: return "";
  }
}

export function bindSwipe(element, { start, move, end, cancel, keyboard }) {
  let active;
  element.addEventListener("pointerdown", event => {
    if (active || event.button !== 0 || !event.isPrimary) return;
    active = { id: event.pointerId, x: event.clientX, y: event.clientY, axis: null };
    start?.();
  });
  element.addEventListener("pointermove", event => {
    if (active?.id !== event.pointerId) return;
    const dx = event.clientX - active.x;
    const dy = event.clientY - active.y;
    if (!active.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 8) {
      active.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (active.axis === "x") element.setPointerCapture(event.pointerId);
    }
    if (active.axis === "x") move?.(dx);
  });
  function finish(event, canceled) {
    if (active?.id !== event.pointerId) return;
    const gesture = active;
    active = null;
    if (!canceled && gesture.axis === "x") end?.(event.clientX - gesture.x);
    else cancel?.();
  }
  element.addEventListener("pointerup", event => finish(event, false));
  element.addEventListener("pointercancel", event => finish(event, true));
  element.addEventListener("lostpointercapture", event => {
    if (event.target === element) finish(event, true);
  });
  element.addEventListener("pointerleave", event => { if (active?.axis !== "x") finish(event, true); });
  element.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    keyboard?.(event.key === "ArrowLeft" ? 1 : -1);
  });
}

export function installGallery(container, initial, onPhoto) {
  const view = container.querySelector(".photo-swipe");
  const display = view.querySelector("img");
  let index = initial;
  let zoom = false;
  view.tabIndex = 0;
  view.setAttribute("aria-label", "사진. 방향키로 앞뒤 사진 보기");
  function show(newIndex) {
    index = (newIndex + PHOTOS.length) % PHOTOS.length;
    const photo = PHOTOS[index];
    display.src = photo.original;
    display.alt = photo.title;
    zoom = false;
    view.classList.remove("zoomed");
    container.querySelector(".album-caption").textContent = `${photo.title} · ${photo.date} · ${photo.memo}`;
    container.querySelectorAll(".thumbnail").forEach((item, i) => item.setAttribute("aria-pressed", String(i === index)));
    onPhoto(photo);
  }
  container.addEventListener("click", event => {
    const action = event.target.closest("[data-act]")?.dataset.act;
    if (action === "prev") show(index - 1);
    if (action === "next") show(index + 1);
    if (action?.startsWith("photo-")) show(Number(action.slice(6)));
    if (action === "zoom" || event.target === display) {
      zoom = !zoom;
      view.classList.toggle("zoomed", zoom);
      if (event.target === display) {
        const rect = view.getBoundingClientRect();
        display.style.transformOrigin = `${(event.clientX - rect.left) / rect.width * 100}% ${(event.clientY - rect.top) / rect.height * 100}%`;
      }
    }
  });
  bindSwipe(view, { end: dx => { if (Math.abs(dx) > 34) show(index + (dx < 0 ? 1 : -1)); }, keyboard: step => show(index - step) });
  show(index);
}
