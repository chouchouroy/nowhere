export const photo = "assets/playground.jpg";
export const paint = "assets/memory.webp";
export const photoAlt = "붉은 지붕 아래 파란 미끄럼틀이 있고, 왼쪽에 빈 그네가 있는 아파트 놀이터";
export const modes = Object.freeze({ A: paint, B: photo });
export const times = Object.freeze({
  focus: 1150, inspect: 3200, shutter: 180, reverseSilence: 2000, paper: 1050,
  endingFade: 3000, dissolve: 7500, original: 10500, location: 12800,
  photographer: 17000, credits: 23700, post: 35200, end: 43700,
});

// Neither scripts nor timers are duplicated for A and B. These are selected
// beats from 013-A, adapted to a public location sample with nobody in frame.
export const story = {
  notice: {
    reel: "01", label: "수요일 · 23:42", place: "가방 속의 숙제", art: "table", bed: "home",
    lines: ["금요일 등원까지. 아이가 그린 그림 옆에 걸 사진을 한 장 내야 한다.",
      "식탁 위에 가방에서 꺼낸 통신문과 둘둘 말린 도화지가 놓여 있다."],
    action: ["그림 펼치기", "drawing"], prop: "notice",
  },
  drawing: {
    reel: "01", label: "수요일 · 23:42", place: "가방 속의 숙제", art: "table", bed: "home",
    lines: ["모두 웃는 얼굴인데, 딱 한 사람만 얼굴 자리에 까만 색종이가 붙어 있다.",
      "그 발밑에 삐뚤빼뚤 적혀 있다. 「아빠」. 당신 머리는 카메라다."],
    action: ["한 장 인화하러 가기", "studio"], prop: "drawing", cue: "paper",
  },
  studio: {
    reel: "02", label: "목요일 · 16:10", place: "봄날사진관", art: "studio", bed: "studio", voice: "문 사장",
    lines: ["한 장 인화죠? 이달 말에 문 닫기 전에 딸한테 보낼 내 사진도 한 장 필요한데.",
      "셀프타이머로 열두 장 찍었어요. 여섯 번째는 빈 의자예요. 그게 제일 낫더라니까."],
    action: ["사장의 카메라를 들기", "portrait"], cue: "bell",
  },
  portrait: {
    reel: "02", label: "목요일 · 16:10", place: "봄날사진관", art: "studio", finder: true,
    lines: ["렌즈 너머에서 사장이 바짝 굳는다. 셀프타이머 열두 장 그대로다."],
    action: ["“하나, 둘, 셋 — 고등어!”", "portraitAfter"],
  },
  portraitAfter: {
    reel: "02", label: "목요일 · 16:10", place: "봄날사진관", art: "studio", voice: "문 사장",
    lines: ["고등어가 뭐야, 고등어가! …내가 이렇게 웃네.", "근데 당신은 찍으면서 왜 웃어요?"],
    action: ["인화 봉투 받아 들기", "print"], cue: "studio-shutter", prop: "portrait",
  },
  print: {
    reel: "03", label: "목요일 · 22:50", place: "그날, 렌즈 뒤", art: "table", bed: "home",
    lines: ["밤, 봉투에서 인화지를 꺼낸다. 그날엔 무슨 말을 했더라.",
      "사진 모서리를 잡은 채 오래 본다."],
    action: ["인화지를 들여다보기", "enter"], prop: "print", cue: "paper",
  },
  enter: {
    reel: "03", label: "다시 그려 보는 그날", place: "그날, 렌즈 뒤", art: "memory", bed: "park", finder: true,
    source: "사진 밖은 상상", auto: [1000, "focus"],
  },
  focus: {
    reel: "03", label: "다시 그려 보는 그날", place: "그날, 렌즈 뒤", art: "memory", bed: "park", finder: true,
    source: "사진 밖은 상상", lines: ["흐려서 잘 보이지 않는다."],
  },
  call: {
    reel: "03", label: "다시 그려 보는 그날", place: "그날, 렌즈 뒤", art: "memory", bed: "park", finder: true,
    lines: ["셔터를 누르기 직전, 렌즈 뒤에서 한 일이 기억나나?"],
    choices: [["기억난다  ·  이름을 불렀다", "memory"], ["기억나지 않는다  ·  상상해 본다", "imagined"]],
    note: "시안 속 인물의 기억을 고르는 선택입니다.",
  },
  inspect: {
    reel: "03", label: "다시 그려 보는 그날", place: "그날, 렌즈 뒤", art: "memory", bed: "park", finder: true,
    auto: [times.inspect, "shutter"],
  },
  shutter: {
    reel: "03", label: "셔터", place: "그날, 렌즈 뒤", art: "memory", finder: true,
    cue: "shutter", auto: [times.shutter, "reverse"],
  },
  reverse: {
    reel: "03", label: "렌즈 앞의 눈높이", place: "그날, 렌즈 뒤", art: "reverse",
    source: "상상 · 사진의 반대편", lines: ["휴대전화 뒤에 사람이 있다.",
      "반쯤 가려졌는데도, 웃는 게 다 보인다.", "바보 같은 얼굴이다."],
    action: ["인화지를 내려놓기", "hall"],
  },
  hall: {
    reel: "04", label: "금요일 · 15:40", place: "복도 전시", art: "hall", bed: "hall", prop: "hall",
    lines: ["그림 옆에 인화지를 걸었다. 교실 문이 열리고, 복도에 바람이 지난다."],
    cue: "paper", auto: [times.paper + 2200, "hallAfter"],
  },
  hallAfter: {
    reel: "04", label: "금요일 · 15:40", place: "복도 전시", art: "hall", bed: "hall", prop: "hall",
    lines: ["까만 색종이 아래, 위로 휜 입과 접힌 눈이 잠깐 보인다.",
      "작은 두 손이 휴대전화를 받아 든다. 화면이 기울어 있다. 너무 가깝다."],
    action: ["렌즈 앞에 서기", "ending"],
  },
};

export const callBeats = {
  memory: { source: "시안 속 기억", lines: ["이름을 불렀다. 무슨 말이었는지는 기억나지 않는다.",
    "한 음 올라갔다가 한 음 내려오는 가락만 남았다."], cue: "memory", caption: "〔낮은 허밍 · 여–기〕" },
  imagined: { source: "상상한 부름", lines: ["이름을 불렀다면, 이런 가락이었을까.",
    "그때 정말 그랬는지는 모른다."], cue: "imagined", caption: "〔가벼운 허밍과 건반 · 여–기〕" },
};
