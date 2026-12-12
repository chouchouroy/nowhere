import { dialogue } from "./dialogue.mjs";

export const META = {
  title: "사진의 반대편 — 완결편",
  child: "서우",
  role: "아빠",
  guardian: "아버님",
  date: "2024년 4월 6일",
  age: "다섯",
  place: "아파트 놀이터",
  memo: "벚꽃이 다 지기 전에 한 번 더 미끄럼틀을 탔다.",
};

const n = (id, chapter, scene, type, data = {}) => ({ id, chapter, scene, type, ...data });
const go = (label = "계속") => [{ label }];

export const NODES = [
  n("start", 0, "시작", "notice", {
    beat: "M1–M28",
    title: "사진에서 시작되는 사흘",
    lines: [
      "이 이야기는 당신이 찍은 사진 한 장에서 시작합니다.",
      "숙제, 그림, 사진관, 그리고 사흘 동안의 일은 지어낸 이야기입니다.",
      "화면의 아이와 모든 인물은 테스트를 위해 만든 허구의 인물이며, 사진에 대해 직접 확인한 것만 사실로 씁니다.",
    ],
    choices: [
      { label: "소리와 함께 시작하기", set: { sound: true }, next: "ch1_home" },
      { label: "소리 없이 시작하기", set: { sound: false }, next: "ch1_home" },
    ],
  }),

  n("ch1_home", 1, "수요일 밤 — 가방 속의 숙제", "dialogue", {
    time: "수요일 밤 11:42", art: "table", music: "home", beat: "M1",
    speaker: "서술", lines: [
      "서우는 방에서 자고 있다. 오늘은 책 두 권 만에 잠들었다.",
      "빨래는 내일 개기로 한다. 유치원 가방만 확인하고 자면 된다.",
      "지퍼를 열자 접힌 종이 한 장과 둘둘 만 도화지가 나온다.",
    ],
    choices: [
      { label: "접힌 종이부터", set: { bagFirst: "notice" }, next: "ch1_notice" },
      { label: "도화지부터", set: { bagFirst: "drawing" }, next: "ch1_drawing_first" },
    ],
  }),
  n("ch1_drawing_first", 1, "수요일 밤 — 가방 속의 숙제", "dialogue", {
    art: "drawing", music: "home", beat: "M2", speaker: "서술",
    lines: ["도화지를 펴자 웃는 사람들과 얼굴에 붙은 까만 카메라가 먼저 보인다.", "그림 안쪽에 종이가 한 장 끼어 있다."], next: "ch1_notice",
  }),
  n("ch1_notice", 1, "수요일 밤 — 가방 속의 숙제", "document", {
    art: "table", music: "home", beat: "M1", title: "햇살반 가정통신문", subtitle: "「우리 가족을 소개합니다」 복도 전시",
    lines: [
      "이번 주에 아이들이 ‘우리 가족’ 그림을 그렸어요.",
      "얼굴을 먼저 그리고, 가족이 늘 들고 있는 물건을 색종이로 오려 붙였답니다.",
      "그림 옆에 나란히 걸 인화한 가족사진(4×6) 한 장을 금요일 등원할 때 그림과 함께 보내 주세요.",
      "가족이 함께 나온 사진이면 더 좋아요 ♡",
      "금요일 오후 3시 40분, 하원하실 때 복도에서 함께 봐요.",
      "햇살반 담임 윤소정",
    ], next: "ch1_drawing",
  }),
  n("ch1_drawing", 1, "수요일 밤 — 가방 속의 숙제", "inspect", {
    art: "drawing", music: "home", beat: "M2", title: "서우의 그림",
    intro: [
      "초록색 바닥에 사람들이 나란히 서 있다. 귀퉁이의 해는 선글라스를 썼다.",
      "가운데 입이 제일 큰 사람이 서우다. 사람들 손에는 색종이로 오린 물건이 하나씩 붙어 있다.",
      "다른 사람은 숟가락과 우산을 손에 들었는데, ‘아빠’라고 쓴 사람만 까만 색종이 카메라를 얼굴에 붙였다.",
      "색종이 가운데 흰 크레파스 동그라미가 있고, 노란 선이 여러 줄 서우 쪽으로 뻗는다.",
      "노란 선이 카메라에서 서우 쪽으로 뻗는다. 까만 색종이 아래 끝은 들떠 있다.",
    ],
    spots: [
      ["해", "이 그림에서 제일 멋을 부린 건 선글라스를 쓴 해다."],
      ["서우", "입이 얼굴의 반이다. 웃는 건지 소리를 지르는 건지 모르겠다. 둘 다일 것이다."],
      ["노란 선", "해에서 나오는 선과 똑같다."],
      ["들뜬 끝", "밑에 뭔가 그려져 있는 것 같은데, 스탠드 불빛으로는 보이지 않는다."],
    ],
    choices: [
      { label: "웃음이 터진다", set: { react: "laugh" }, next: "ch1_album" },
      { label: "조금 찔린다", set: { react: "sting" }, next: "ch1_album" },
      { label: "그림을 찍는다", set: { react: "photo" }, next: "ch1_album" },
    ],
  }),
  n("ch1_album", 1, "수요일 밤 — 가방 속의 숙제", "gallery", {
    art: "album", music: "home", beat: "M3 M4", title: "휴대전화 사진첩",
    lines: ["가족이 함께 나온 사진. 4×6 인화. 금요일까지.", "휴대전화 사진첩을 연다. 서우. 서우. 또 서우. 같이 나온 사진을 찾으려고 한참 넘긴다.", "손가락이 한참 내려가도 당신은 거의 나오지 않는다. 가끔 나오는 건 이마, 아니면 팔 한쪽이다.", "이 이야기의 질문에 대한 답은 이 이야기 안에서만 쓴다."],
    choices: [
      { label: "함께 나온 사진은 거의 없다", set: { album: "few" }, next: "ch1_key" },
      { label: "꽤 있다", set: { album: "many" }, next: "ch1_key" },
      { label: "세어 본 적 없다", set: { album: "unknown" }, next: "ch1_key" },
    ],
  }),
  n("ch1_key", 1, "수요일 밤 — 가방 속의 숙제", "photoPick", {
    art: "album", music: "home", beat: "M4", title: "그림을 보고 떠오른 날",
    lines: ["사진첩을 훑은 뒤 한 장 앞에서 손가락이 멈춘다.", "2024년 4월 6일. 서우가 다섯 살 무렵, 아파트 놀이터.", "그날의 메모. “벚꽃이 다 지기 전에 한 번 더 미끄럼틀을 탔다.”"],
    choices: [{ label: "이 사진을 핵심 사진으로 고른다", set: { keyPhoto: "playground", face: "camera-laugh" }, next: "ch1_selfie" }],
  }),
  n("ch1_selfie", 1, "수요일 밤 — 가방 속의 숙제", "choice", {
    art: "core-photo-phone", music: "home", beat: "M4 M5", title: "가족이 함께 나온 사진",
    lines: ["렌즈를 똑바로 보며 웃는 서우. 렌즈 뒤에는 당신이 있었다. 이 사진은 당신이 찍었으니까.", "그림과 똑같다. 웃는 서우, 그리고 카메라.", "이 사진이면 그림과는 딱 맞는다. 대신 ‘가족이 함께’는 아니다. 같이 나온 사진을 지금이라도 찍을 수 있을까."],
    choices: [
      { label: "자정의 셀카를 찍어 본다", set: { selfie: "tried" }, next: "ch1_decision" },
      { label: "자는 아이를 깨우지 않는다", set: { selfie: "skip" }, next: "ch1_decision" },
    ],
  }),
  n("ch1_decision", 1, "수요일 밤 — 가방 속의 숙제", "dialogue", {
    art: "table", music: "home", beat: "M5", speaker: "서술",
    lines: [
      "집에는 프린터가 없다. 아파트 상가 1층 사진관에 내일 하원 전에 들르기로 한다.",
      "매일 지나다니면서 한 번도 들어간 적 없는 곳이다. 내일 오후, 서우를 데리러 가기 전에 들르기로 한다.",
      "그림은 접지 않고 식탁 위에 펴 둔다. 까만 색종이 아래 끝이 스탠드 불빛에 살짝 들려 있다.",
    ], next: "ch2_exterior",
  }),

  n("ch2_exterior", 2, "목요일 오후 — 봄날사진관", "document", {
    time: "목요일 오후 4:10", art: "studio", music: "studio", beat: "M6", title: "봄날사진관 유리문",
    lines: ["38년 동안 감사했습니다.", "상가 재건축으로 이달 말일까지만 영업합니다. — 봄날사진관", "셀프 인화기 고장. 사장님께 말씀하세요."], next: "ch2_timer",
  }),
  n("ch2_timer", 2, "목요일 오후 — 봄날사진관", "sequence", {
    art: "timer", music: "studio", beat: "M7", title: "삑. 삑. 삑삑삑삑—",
    lines: [
      "문을 닫는 줄은 몰랐다. 하긴, 들어와 본 적이 없으니까.",
      "카메라 쪽에서 낚시 조끼를 입은 남자가 의자를 향해 뛰어간다.",
      "바닥의 상자에 발이 걸린다. 철컥. 플래시.",
      "남자는 의자 옆 바닥에 주저앉아 있고, 의자에는 아무도 없다.",
      "카메라 뒷면 화면을 확대하자 텅 빈 나무 의자와 오른쪽 끝의 흐릿한 팔 하나만 보인다.",
      "“괜찮아요. 오늘만 열세 번째라 익숙해.”",
    ], next: "ch2_counter",
  }),
  n("ch2_counter", 2, "목요일 오후 — 봄날사진관", "dialogue", {
    art: "studio", portrait: "moon-neutral", music: "studio", beat: "M8 M9", speaker: "문 사장",
    lines: [
      "“인화? 한 장 뽑으러 사진관까지 왔어요? 폰을 주면 어떡해요. 보내야지.”",
      "카운터의 ‘사진 보내실 곳’ 번호로 사진을 보낸다. 사장은 안경을 올려 쓰고 모니터를 오래 들여다본다.",
      "사장은 사진을 오래 보고 묻는다. “애가 렌즈를 딱 보네. 이거 찍을 때 뭐라고 했어요?”",
      "“애들은 그냥은 렌즈 안 봐요. 이름을 부르든, 이상한 소리를 내든, 뭘 해야 보지.”",
      "대답이 떠오르지 않는다. “기억이 안 나네요.” “다들 그래요. 찍은 사람은 그걸 기억 못 해.”",
      "사장은 대수롭지 않게 말하고 인화기 버튼을 누른다. 기계가 웅 하고 돈다.",
      "인화기는 예열에 이십 분이 걸린다. 다섯 시에 서우를 데리러 가야 하지만 기다리기로 한다.",
    ], next: "ch2_chat",
  }),
  n("ch2_chat", 2, "목요일 오후 — 봄날사진관", "dialogue", {
    art: "studio", portrait: "moon-soft", music: "studio", beat: "M10 M11", speaker: "문 사장",
    lines: [
      "사장은 카운터 옆에서 테이프를 꺼내 상자를 접는다. 찍찍 소리가 가게를 채운다.",
      "“상가를 새로 짓는대요. 나가래서 나가는 거지.”",
      "“낚시는 쉬는 월요일에 가니까 재밌었던 거예요. 매일 가면 그게 출근이지.” 사장은 웃지 않고 농담한다.",
      "아까부터 궁금했던 걸 묻는다. “아까 그거, 사장님 사진 찍으시던 거예요?” 테이프 소리가 멈춘다. “다 봤어요?” “다 봤어요.”",
      "플레이어가 셀프타이머를 묻자 사장은 딸이 가게와 가족 사진으로 앨범을 만든다고 말한다.",
      "“마지막 장에는 찍은 사람 사진이 있어야 된대. 내일 아침까지 보내래요. 남은 다 찍어 주는데, 나를 찍어 줄 사람이 없어.”",
      "“여기서 찍으시면 되잖아요. 사진관인데.” “그러니까.”",
      "“삼십팔 년을 했는데 내 사진이 없어요. 저 벽에 딱 한 장 있나. 찾아 봐요.”",
    ], next: "ch2_wall",
  }),
  n("ch2_wall", 2, "목요일 오후 — 봄날사진관", "inspect", {
    art: "studio", portrait: "moon-neutral", music: "studio", beat: "M12", title: "사진 벽",
    intro: ["돌잔치, 졸업, 결혼, 증명사진이 벽을 덮고 있다. 하나만 골라도 진행할 수 있다."],
    spots: [
      ["돌잔치", "“저 집 애가 한 시간을 울었어요. 저게 울음 그친 그 일 초야.”"],
      ["졸업사진", "“맨 뒷줄 왼쪽, 눈 감았지. 원래 그렇게 생겼대.”"],
      ["증명사진", "“저 양반은 다섯 번 왔어요. 여섯 번째 붙었어. 사진 때문은 아니었고.”"],
      ["결혼사진", "신랑 신부 뒤 유리창 안에 커다란 카메라를 든 젊은 남자가 비친다."],
    ],
    choices: [
      { label: "결혼사진 — 유리창 속 남자", set: { wall: "wedding" }, next: "ch2_trace" },
      { label: "다른 액자를 골라 본다", set: { wall: "wrong" }, next: "ch2_trace" },
    ],
  }),
  n("ch2_trace", 2, "목요일 오후 — 봄날사진관", "choice", {
    art: "core-photo-phone", portrait: "moon-neutral", music: "studio", beat: "M12 M13", title: "찍는 사람의 흔적",
    lines: [
      "결혼사진 유리창 속 스물아홉 살 사장은 카메라 뒤에서 입을 크게 벌리고 있다.",
      "“서른네 해 전이에요. 나 스물아홉. 저 신랑보다 어렸어.” 젊은 남자는 무언가 외치는 중이다.",
      "뭐라고 했는지 묻자 사장은 신부에게 턱을 당기라고 했을 거라며 자기도 기억하지 못한다.",
      "“찍는 사람도 사진 어디엔가 조금씩 묻어요. 당신 사진도 한번 봐요.”",
    ],
    choices: [
      { label: "바닥에 내 그림자가 있다", set: { trace: "shadow" }, next: "ch2_message" },
      { label: "어딘가에 내가 비쳐 있다", set: { trace: "reflection" }, next: "ch2_message" },
      { label: "손끝이나 발끝이 걸려 있다", set: { trace: "edge" }, next: "ch2_message" },
      { label: "아무것도 없다", set: { trace: "none" }, next: "ch2_message" },
    ],
  }),
  n("ch2_message", 2, "목요일 오후 — 봄날사진관", "message", {
    art: "studio", portrait: "moon-awkward", music: "studio", beat: "M14", from: "지은",
    messages: ["아빠 사진은??", "셀카 말고. 증명사진 말고.", "차렷 금지"], next: "ch2_focus",
  }),
  n("ch2_focus", 2, "목요일 오후 — 봄날사진관", "focus", {
    art: "studio", portrait: "moon-rigid", music: "silence", beat: "M15", title: "사장을 웃게 만들기",
    lines: ["사장은 아이 사진을 보더니 부탁한다. “한 장만 찍어 줄래요? 내가 다 맞춰 놓을게.”", "청회색 배경천 앞 의자에 앉은 사장의 어깨가 귀까지 올라가 있다. 입은 일자다."],
    next: "ch2_trick",
  }),
  n("ch2_trick", 2, "목요일 오후 — 봄날사진관", "choice", {
    art: "studio", portrait: "moon-rigid", music: "silence", beat: "M15 M16", title: "렌즈 옆에서",
    lines: ["초점이 맞는다. 굳은 얼굴이 아주 선명하다. 이대로 누르면 ‘차렷 금지’ 소리를 또 듣겠다."],
    choices: [
      { label: "하나 둘 셋 하면 ‘고등어’", set: { trick: "mackerel" }, next: "ch2_result" },
      { label: "‘김치’ 하세요", set: { trick: "kimchi" }, next: "ch2_result" },
      { label: "렌즈 옆에서 뽀옹", set: { trick: "sound" }, next: "ch2_result" },
      { label: "따님 이름을 불러 보세요", set: { trick: "name" }, next: "ch2_result" },
    ],
  }),
  n("ch2_result", 2, "목요일 오후 — 봄날사진관", "dialogue", {
    art: "moon-result", portrait: "moon-laugh", music: "studio", beat: "M15 M16", speaker: "문 사장",
    variants: true,
    lines: [
      "사장은 결국 웃음을 터뜨리고, 셔터가 눌린다.",
      "카메라 뒤로 온 사장은 찍힌 화면을 말없이 오래 들여다본다.",
      "찍힌 사진을 한참 들여다본다. “내가 이렇게 웃네.”",
      "그리고 고개를 들어 묻는다. “근데 당신은 찍으면서 왜 웃어요?”",
      "그제야 입꼬리가 아직 올라가 있다는 걸 안다.",
    ], next: "ch2_book",
  }),
  n("ch2_book", 2, "목요일 오후 — 봄날사진관", "choice", {
    art: "studio", portrait: "moon-soft", music: "studio", beat: "M17", title: "내일 아침 일곱 시 반",
    lines: [
      "“이거 그냥 내면 숙제 반만 한 거네. 가족사진이라며.”",
      "사장은 내일 7시 30분에 둘이 오면 한 장 찍어 주겠다고 한다. 9시에 이삿짐 차가 오기 전이어야 한다.",
      "“애 옷 예쁘게 입히지 마요. 평소처럼. 평소가 제일 잘 나와.” 사장은 봉투에 ‘7:30’이라고 쓴 메모를 붙인다.",
      "가게 시계는 4시 52분. 서우를 데리러 갈 시간이다.",
    ],
    choices: [
      { label: "갈게요", set: { book: "go" }, next: "ch3_table" },
      { label: "그 시간에 일어날지 모르겠어요", set: { book: "unsure" }, next: "ch3_table" },
    ],
  }),

  n("ch3_table", 3, "목요일 밤 — 렌즈 뒤에서", "dialogue", {
    time: "목요일 밤 10:50", art: "table", music: "home", beat: "M18", speaker: "서술",
    lines: ["저녁을 먹이고, 씻기고, 책 세 권. 서우는 세 권째 중간에 잠들었다.", "식탁에서 인화 사진을 꺼낸다. 사장이 물었던 말이 떠오른다. 이거 찍을 때 뭐라고 했어요?"], next: "ch3_focus",
  }),
  n("ch3_focus", 3, "목요일 밤 — 렌즈 뒤에서", "focus", {
    art: "core-painting", music: "park", source: "상상", beat: "M19", title: "다시 그려 보는 그날",
    lines: ["손바닥만 한 종이에 그날이 들어 있다. 휴대전화로 볼 때와 느낌이 다르다.", "2024년 4월 6일, 아파트 놀이터. 사진 밖은 상상이다.", "그날 당신은 이 앞에서 휴대전화를 들고 있었다. 흐린 회화 속에서 셔터를 누르기 직전, 렌즈 뒤의 당신은 뭘 했을까."], next: "ch3_source",
  }),
  n("ch3_source", 3, "목요일 밤 — 렌즈 뒤에서", "choice", {
    art: "core-painting", music: "memory", source: "상상", beat: "M19", title: "그날 렌즈 뒤에서 한 일",
    choices: [
      { label: "기억난다 — 이름을 불렀다", set: { callSource: "memory", call: "name" }, next: "ch3_reverse" },
      { label: "기억난다 — 이상한 소리를 냈다", set: { callSource: "memory", call: "sound" }, next: "ch3_reverse" },
      { label: "기억난다 — 장난감을 올렸다", set: { callSource: "memory", call: "toy" }, next: "ch3_reverse" },
      { label: "기억난다 — 말없이 기다렸다", set: { callSource: "memory", call: "wait" }, next: "ch3_reverse" },
      { label: "기억나지 않는다 — 그랬을 법한 일을 상상한다", set: { callSource: "imagined" }, next: "ch3_imagine" },
    ],
  }),
  n("ch3_imagine", 3, "목요일 밤 — 렌즈 뒤에서", "choice", {
    art: "core-painting", music: "imagined", source: "상상", beat: "M19", title: "그랬을 법한 일",
    lines: ["정말 그랬는지는 모른다. 이 선택은 기억이 아니라 이야기 속 상상으로만 남는다."],
    choices: [
      { label: "이름을 불렀을 것 같다", set: { call: "name" }, next: "ch3_reverse" },
      { label: "이상한 소리를 냈을 것 같다", set: { call: "sound" }, next: "ch3_reverse" },
      { label: "장난감을 올렸을 것 같다", set: { call: "toy" }, next: "ch3_reverse" },
      { label: "말없이 기다렸을 것 같다", set: { call: "wait" }, next: "ch3_reverse" },
    ],
  }),
  n("ch3_reverse", 3, "목요일 밤 — 렌즈 뒤에서", "cinema", {
    art: "reverse", music: "silence", source: "상상", beat: "M19", delay: 2000,
    lines: ["휴대전화 셔터. 화면이 잠깐 하얗게 번진다.", "이번엔 렌즈 앞, 서우가 서 있던 낮은 눈높이다.", "휴대전화 뒤에 사람이 있다. 얼굴은 반쯤 가렸는데도 접힌 눈가와 크게 벌어진 입이 보인다.", "꽤 바보 같은 웃는 얼굴이다."], next: "ch3_phone",
  }),
  n("ch3_phone", 3, "목요일 밤 — 렌즈 뒤에서", "dialogue", {
    art: "table", music: "silence", beat: "M20 M21", speaker: "서술",
    lines: ["거실로 돌아와 사진을 내려놓는다.", "꺼진 휴대전화 화면에 비친 얼굴은 평소 얼굴이다.", "그림의 들뜬 색종이 아래에도, 통신문대로라면 먼저 그린 얼굴이 있다."],
    choices: [
      { label: "색종이를 그대로 둔다", set: { flap: "leave" }, next: "ch4_childhood" },
      { label: "아주 조금 들춰 본다", set: { flap: "peek" }, next: "ch4_childhood" },
    ],
  }),

  n("ch4_childhood", 4, "목요일 자정 — 어릴 적 사진", "choice", {
    time: "목요일 밤 11:58", art: "table", music: "imagined", source: "상상", title: "어릴 적 사진", beat: "O1",
    lines: ["잠이 오지 않는다. 사장이 물었던 게 생각난다. 어릴 때 사진은 누가 찍었을까.", "1993년, 당신이 다섯 살 무렵인 것으로 설정한 테스트용 유년 사진이다."],
    choices: [
      { label: "아빠 — 확실하다", set: { shooter: "아빠", shooterCertainty: "certain" }, next: "ch4_pose" },
      { label: "엄마 — 확실하다", set: { shooter: "엄마", shooterCertainty: "certain" }, next: "ch4_pose" },
      { label: "아마 엄마나 아빠", set: { shooter: "엄마나 아빠", shooterCertainty: "guess" }, next: "ch4_pose" },
      { label: "모르겠다", set: { shooter: "", shooterCertainty: "unknown" }, next: "ch4_pose" },
    ],
  }),
  n("ch4_pose", 4, "목요일 자정 — 어릴 적 사진", "choice", {
    art: "reverse", music: "imagined", source: "상상", title: "렌즈 앞의 당신", beat: "O1",
    lines: ["카메라 뒤에서 누군가 뭔가 부른다. 무슨 말인지는 들리지 않는다.", "어린아이 눈높이에서 올려다본다. 카메라가 얼굴을 가린 사람을 실제 부모와 닮게 그리지 않는다.", "사진 속 당신이 어디를 보고 있었는지는 사진에 남아 있다. 그 앞의 일은 아무도 찍지 않았다."],
    choices: [
      { label: "렌즈를 본다", set: { childPose: "lens" }, next: "ch5_route" },
      { label: "딴 데를 본다", set: { childPose: "away" }, next: "ch5_route" },
      { label: "카메라 뒤 사람을 부른다", set: { childPose: "call" }, next: "ch5_route" },
    ],
  }),
  n("ch5_route", 5, "금요일 아침", "route", { route: state => state.book === "go" ? "ch5a_arrival" : "ch5b_late" }),
  n("ch5a_arrival", 5, "금요일 아침 — 일곱 시 반", "dialogue", {
    time: "금요일 오전 7:30", art: "studio", portrait: "moon-morning", music: "studio", beat: "M22", speaker: "문 사장",
    lines: ["서우는 반쯤 자면서 짝짝이 양말을 신고 왔다. 사장은 어제보다 면도가 깔끔하다.", "사장은 금 간 휴대전화를 들었다 놨다 하다 말한다. “딸이 답장했어. 이거 봐요.”"], next: "ch5_reply",
  }),
  n("ch5_reply", 5, "금요일 아침 — 일곱 시 반", "message", {
    art: "moon-result", portrait: "moon-soft", music: "studio", beat: "M22", from: "지은",
    messages: ["아빠 이거 누가 찍었어?? 표정 뭐야ㅋㅋㅋ", "이 얼굴 진짜 오랜만이다", "나 어릴 때 아빠가 나 찍을 때 맨날 이 얼굴이었잖아", "근데 사진엔 하나도 없어서 나만 아는 얼굴인 줄 알았네", "마지막 장에 이거 넣을게. 찍어 준 분 성함 알려줘."],
    choices: [
      { label: "‘서우 아빠’라고 적어 주세요", set: { credit: "role" }, next: "ch5_after_credit" },
      { label: "그냥 ‘손님’이라고 해 주세요", set: { credit: "guest" }, next: "ch5_after_credit" },
    ],
  }),
  n("ch5_after_credit", 5, "금요일 아침", "route", { route: state => state.book === "go" ? "ch5a_camera" : "ch5b_finish" }),
  n("ch5a_camera", 5, "금요일 아침 — 일곱 시 반", "cinema", {
    art: "camera-front", portrait: "moon-soft", music: "silence", beat: "M23",
    lines: [
      "정면의 커다란 까만 카메라가 이쪽을 본다. 아래 가장자리에 서우의 정수리만 걸린다.",
      "어제는 저 뒤에 있었다. 앞에서 보니 생각보다 크고, 생각보다 까맣다.",
      "까만 네모에 동그란 렌즈. 그림 속 당신 얼굴과 똑같다. 몸이 굳는다.",
      "손을 어디에 둬야 할지 모르겠다. 어제 사장이 왜 그렇게 앉아 있었는지 알 것 같다.",
      "카메라 뒤의 사장이 어제 당신이 쓴 방법을 그대로 돌려준다.",
      "웃음이 터지고, 아래에서 작은 웃음소리가 하나 더 들린다. 철컥.",
      "사진 속 두 형체는 흔들렸고 둘 다 입을 크게 벌리고 있다. 사장은 말한다. “됐어. 이게 제일 잘 나왔어.”",
    ], next: "ch6_school",
  }),
  n("ch5b_late", 5, "금요일 아침 — 늦잠", "choice", {
    time: "금요일 오전 8:20", art: "table", music: "home", beat: "M24", title: "등원까지 한 시간 십 분",
    lines: ["알람은 울렸지만 서우는 일어나지 않았다. 일곱 시 반은 지났다.", "9시 30분 등원 마감까지 한 시간 십 분. 그림과 어제 뽑은 사진을 챙긴다."],
    choices: [
      { label: "사진 뒷면에 쓴다", set: { end: "back" }, next: "ch5b_shop" },
      { label: "현관에서 둘이 셀카를 찍는다", set: { end: "selfie" }, next: "ch5b_shop" },
    ],
  }),
  n("ch5b_shop", 5, "금요일 아침 — 늦잠", "dialogue", {
    time: "금요일 오전 8:45", art: "studio", portrait: "moon-morning", music: "studio", beat: "M24", speaker: "문 사장",
    lines: [
      "등원길 상가 앞에서 사장이 상자에 테이프를 붙이고 있다. “아침에 안 왔네.”",
      "현관 셀카를 골랐다면 사장이 5분 만에 인화한다. 사진은 8시 50분에 따뜻하게 나온다.",
      "사장이 말한다. “아, 그리고 딸이 답장했어. 이거 봐요.”",
    ], next: "ch5_reply",
  }),
  n("ch5b_finish", 5, "금요일 아침 — 늦잠", "dialogue", {
    time: "금요일 오전 8:52", art: "studio", portrait: "moon-soft", music: "studio", beat: "M24", speaker: "문 사장",
    lines: ["뒷면을 쓴 사진 또는 방금 인화한 현관 셀카를 챙긴다.", "“가요. 9시 반까지라며. 아직 안 늦었어.”"], next: "ch6_school",
  }),

  n("ch6_school", 6, "금요일 아침 — 햇살반", "dialogue", {
    time: state => state.book === "go" ? "금요일 오전 8:55" : "금요일 오전 9:05", art: "hall", portrait: "teacher", music: "silence", beat: "M25", speaker: "윤 선생님",
    lines: ["낮은 신발장과 실내화, ‘햇살반’ 팻말. 통신문 맨 밑에 이름이 있던 윤 선생님이 사진과 그림을 받는다.", "“사진 가져오셨어요? 그림도요. 감사합니다.” 봉투에 두 장이 있으면 그림 옆에는 한 장만 걸 수 있다고 말한다.", "플레이어가 고른 사진을 직접 건넨다.", "“다른 친구들은 다 손에 붙였는데 서우는 계속 얼굴에 붙이더라고요. 풀이 모자라 위에만 붙었어요. 오후 전시 전에 테이프로 붙여 놓을게요.”", "서우가 교실로 들어가며 한 번 손을 흔든다. “이따 세 시 사십 분이에요. 꼭 보러 오세요.”"],
    choices: [
      { label: "오늘 아침 흔들린 사진을 건다", when: state => state.book === "go", set: { hang: "morning" }, next: "ch7_hall" },
      { label: "그날 사진을 걸고 뒷면에 쓴다", when: state => state.book === "go", set: { hang: "back" }, next: "ch7_hall" },
      { label: "뒷면을 쓴 사진을 낸다", when: state => state.book !== "go" && state.end === "back", set: { hang: "back" }, next: "ch7_hall" },
      { label: "현관 셀카를 낸다", when: state => state.book !== "go" && state.end === "selfie", set: { hang: "selfie" }, next: "ch7_hall" },
    ],
  }),

  n("ch7_hall", 7, "금요일 오후 — 복도 전시", "choice", {
    time: "금요일 오후 3:40", art: "hall", portrait: "teacher", music: "hall", beat: "M26", title: "아이 눈높이의 전시",
    lines: ["하원 시간보다 조금 일찍 왔다. 복도 벽이 그림과 사진 스무 쌍으로 꽉 찼다.", "그림마다 숟가락, 우산, 운전대, 휴대전화가 들려 있다. 휴대전화가 유난히 많다.", "사진은 대부분 아이 혼자고, 몇 장에는 찍은 사람의 팔이나 어깨가 반쯤 걸려 있다. 팔을 쭉 뻗고 찍은 사람들이다."],
    choices: [
      { label: "옆의 지호 그림을 본다", set: { neighbor: "see" }, next: "ch7_neighbor" },
      { label: "바로 서우 그림으로 간다", set: { neighbor: "skip" }, next: "ch7_flap" },
    ],
  }),
  n("ch7_neighbor", 7, "금요일 오후 — 복도 전시", "choice", {
    art: "hall", portrait: "jiho", music: "hall", beat: "O4", title: "지호 아빠",
    lines: ["소파에 누워 휴대전화를 든 사람 그림 아래 ‘지호’라고 적혀 있다.", "옆 남자가 멋쩍게 웃는다. “저게 저예요. 소파랑 휴대폰. 억울한데 반박을 못 하겠네요.”", "남자는 서우 그림을 보고 말한다. “그래도 그쪽은 뭘 찍기라도 하잖아요. 저는 그냥 누워 있잖아요.”"],
    choices: [
      { label: "저는 오늘 아침에 찍혔어요", set: { neighborReply: "morning" }, next: "ch7_flap" },
      { label: "저희 집도 사진엔 애밖에 없어요", set: { neighborReply: "album" }, next: "ch7_flap" },
      { label: "웃고 만다", set: { neighborReply: "laugh" }, next: "ch7_flap" },
    ],
  }),
  n("ch7_flap", 7, "금요일 오후 — 복도 전시", "cinema", {
    art: "drawing", music: "hall", beat: "M26",
    lines: [
      "서우 그림 옆에는 플레이어가 고른 사진이 걸려 있다. 색종이 위에는 선생님이 붙인 투명 테이프 한 줄, 아래 끝은 그대로다.",
      "교실 문이 열리고 아이들이 쏟아져 나오자 문바람이 분다.",
      "까만 색종이 아래 끝이 들린다. 밑에는 동그란 얼굴, 위로 크게 휜 입, 접힌 눈이 있다.",
      "웃는 얼굴이다. 그림 속 다른 사람들처럼. 그 위에 카메라를 붙인 것이다.",
      "다른 사람은 아무도 못 본 채 색종이가 다시 내려앉는다.",
    ], next: "ch7_final",
  }),
  n("ch7_final", 7, "금요일 오후 — 복도 전시", "choice", {
    art: "hall", music: "hall", beat: "M27", title: "서우가 달려온다",
    lines: ["손이 저절로 휴대전화로 간다."],
    choices: [
      { label: "찍는다", set: { final: "shoot" }, next: "ending" },
      { label: "휴대전화를 넣고 두 팔을 벌린다", set: { final: "hug" }, next: "ending" },
      { label: "휴대전화를 서우에게 건넨다", set: { final: "hand" }, next: "ending" },
    ],
  }),

  n("ending", 8, "엔딩 및 크레딧", "ending", { art: "core-painting", music: "ending", beat: "M28" }),
];

export const PHOTOS = [
  { id: "playground", original: "assets/core-photo.png", painting: "assets/core-painting.png", title: "놀이터 한가운데", date: META.date, memo: META.memo, shadow: true, yearsAgo: 2 },
  { id: "slide", original: "assets/photo-slide.jpg", painting: "assets/painting-slide.jpg", title: "미끄럼틀 끝", date: META.date, memo: "미끄럼틀 끝에 앉아 한참 웃었다.", shadow: false, yearsAgo: 2 },
];
export const photoFor = flags => PHOTOS.find(photo => photo.id === flags.keyPhoto) ?? PHOTOS[0];
export const roleFor = flags => flags.look === "f" ? "엄마" : "아빠";
export function characterFor(flags, past = false, photo = photoFor(flags)) {
  const band = [20, 30, 40, 50].includes(flags.age) ? flags.age : 30;
  const gap = past && Number.isFinite(photo?.yearsAgo) ? photo.yearsAgo : 0;
  const age = Math.max(20, Math.min(50, Math.floor((band + 1 - gap) / 10) * 10));
  return { row: flags.look === "f" ? 1 : 0, col: (age - 20) / 10, age };
}

const original = Object.fromEntries(NODES.map(node => [node.id, node]));
function revise(id, update) { Object.assign(original[id], update); }
function insert(id, after, type, data) {
  const parent = original[after];
  NODES.splice(NODES.indexOf(parent) + 1, 0, n(id, parent.chapter, parent.scene, type, { art: parent.art, music: parent.music, ...data }));
}
revise("start", { beat: "", lines: ["화면에 등장하는 사람과 사진은 모두 테스트용 허구·합성 자료입니다.", "선택한 가상 인물과 진행은 이 브라우저에 저장됩니다."] });
revise("ch1_home", { interaction: "bag" });
revise("ch1_drawing", { interaction: "drawing", art: "table", intro: ["초록색 바닥에 사람들이 나란히 서 있었다. 웃는 얼굴들 사이로, 손이 아니라 얼굴에 물건을 붙인 사람이 하나 있었다. 발밑의 글씨는 ‘{{호칭}}’.", "내 얼굴은 카메라였다. 까만 색종이 아래 끝이 조금 들떠 있었다."] });
revise("ch1_album", { interaction: "album" });
revise("ch1_key", { lines: [f => ({ few: "같이 나온 사진은 이마나 팔 한쪽이 걸린 것뿐이었다.", many: "같이 나온 사진도 있었지만, 그림을 보자 내가 찍은 쪽이 떠올랐다.", unknown: "오늘 밤에 사진을 다 셀 수는 없었다." })[f.album], "그림을 보니 떠오르는 날이 있었다."], choices: [], next: "ch1_selfie" });
revise("ch2_timer", { title: "", interaction: "timer" });
revise("ch2_wall", { interaction: "wall" });
revise("ch2_trace", { interaction: "trace", choices: [
  { label: "바닥에 내 그림자가 있다", when: f => photoFor(f).shadow, set: { trace: "shadow" }, next: "ch2_message" },
  { label: "뚜렷한 흔적은 없다", set: { trace: "none" }, next: "ch2_message" },
] });
revise("ch2_message", { interaction: "phone" });
for (const choice of original.ch2_trick.choices) choice.next = "ch2_shutter";
insert("ch2_shutter", "ch2_trick", "shutter", { next: "ch2_result", interaction: "shutter" });
revise("ch2_result", { interaction: "result" });
for (const choice of original.ch2_book.choices) choice.next = "ch2_depart";
insert("ch2_depart", "ch2_book", "dialogue", { next: "ch3_table" });
revise("ch3_table", { interaction: "envelope" });
revise("ch3_reverse", { type: "reverse", lines: [], title: "렌즈 너머", art: "core-painting" });
revise("ch3_phone", { interaction: "flap", art: "table", next: "ch3_alarm", choices: [] });
insert("ch3_alarm", "ch3_phone", "dialogue", { next: "ch5_route", art: "table" });
for (const choice of original.ch5_reply.choices) choice.next = "ch5_after_credit";
const creditChoices = original.ch5_reply.choices;
revise("ch5_reply", { choices: [], next: "ch5_credit", interaction: "phone" });
insert("ch5_credit", "ch5_reply", "choice", { choices: creditChoices, art: "studio" });
revise("ch5a_camera", { interaction: "morning" });
for (const choice of original.ch5b_late.choices) choice.next = "ch5b_prepare";
insert("ch5b_prepare", "ch5b_late", "dialogue", { next: "ch5b_shop", interaction: "late", lines: [f => f.end === "back" ? "신발장 위에서 사진을 뒤집고 펜을 들었다." : "신발을 신다 말고 서우 옆에서 팔을 뻗었다. 화면에 신발 한 짝이 걸렸다."] });
revise("ch6_school", { interaction: "submit" });
for (const choice of original.ch6_school.choices) choice.next = "ch6_handover";
insert("ch6_handover", "ch6_school", "dialogue", { next: "ch7_hall", interaction: "handed" });
for (const choice of original.ch7_neighbor.choices) choice.next = "ch7_neighbor_reply";
original.ch7_neighbor.choices[0].when = f => f.hang === "morning";
original.ch7_neighbor.choices[1].label = f => f.album === "many" ? "저희 집은 같이 나온 게 몇 장 있어요" : "저희 집도 사진엔 애밖에 없어요";
insert("ch7_neighbor_reply", "ch7_neighbor", "dialogue", { next: "ch7_flap" });
revise("ch7_flap", { interaction: "exhibit", art: "hall", lines: [
  f => ({ laugh: "벽에 걸어 놓고 봐도 웃겼다. 카메라가 머리보다 컸다.", sting: "수요일 밤엔 이 카메라가 조금 찔렸다. 복도에 걸린 휴대전화들을 보고 나니 조금 덜했다.", photo: "수요일 밤에 찍어 둔 그림 사진이 아직 휴대전화에 있었다." })[f.react] ?? "",
  "그림 바로 옆에 내가 아침에 건넨 사진이 걸려 있었다. 선생님이 위쪽만 테이프로 붙여 주셨다.", "교실 문이 열리자 아이들이 쏟아져 나왔다. 문바람에 까만 색종이 아래 끝이 들렸다.",
] });
revise("ch7_final", { interaction: "final" });
for (const choice of original.ch7_final.choices) choice.next = "ch7_final_action";
insert("ch7_final_action", "ch7_final", "dialogue", { next: "ending", interaction: "last" });
// The approved childhood branch requires separately sourced childhood material.
for (const id of ["ch4_childhood", "ch4_pose"]) NODES.splice(NODES.indexOf(original[id]), 1);
for (const node of NODES) if (dialogue[node.id]) {
  node.frames = dialogue[node.id];
  delete node.lines;
  delete node.speaker;
}

export const STORY = Object.fromEntries(NODES.map(node => [node.id, node]));
export const CHAPTERS = ["시작", "가방 속의 숙제", "봄날사진관", "렌즈 뒤에서", "어릴 적 사진", "금요일 아침", "햇살반", "복도 전시", "엔딩"];

export function interpolate(value, state) {
  if (typeof value === "function") return value(state);
  return String(value ?? "")
    .replaceAll("{{아이}}", META.child)
    .replaceAll("{{호칭}}", roleFor(state))
    .replaceAll("{{보호자}}", META.guardian)
    .replaceAll("{{key.date}}", photoFor(state).date)
    .replaceAll("{{key.kidAge}}", META.age)
    .replaceAll("{{key.placeLabel}}", META.place)
    .replaceAll("{{key.memo}}", photoFor(state).memo);
}
