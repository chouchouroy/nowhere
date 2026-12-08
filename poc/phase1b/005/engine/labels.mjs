// Closed labels for a local image model. English prompts stay inside the model.
// Korean strings are display copy. A similarity score is not a probability of a life fact.

export const TAXONOMY_VERSION = "0.1.0";
export const MODEL_ID = "Xenova/clip-vit-base-patch32";
export const MODEL_DTYPE = "q8";

export const PLACES = Object.freeze([
  { id: "home", prompt: "a photo inside a home", placeType: "home", ko: "집" },
  { id: "classroom", prompt: "a photo of a classroom", placeType: "classroom", ko: "교실" },
  { id: "schoolyard", prompt: "a photo of a school playground", placeType: "schoolyard", ko: "학교 운동장" },
  { id: "school_gym", prompt: "a photo of a school gymnasium", placeType: "school_gym", ko: "체육관" },
  { id: "library", prompt: "a photo inside a library", placeType: "library", ko: "도서관" },
  { id: "park", prompt: "a photo of a park", placeType: "park", ko: "공원" },
  { id: "cafe", prompt: "a photo inside a cafe", placeType: "cafe", ko: "카페" },
  { id: "restaurant", prompt: "a photo inside a restaurant", placeType: "restaurant", ko: "음식점" },
  { id: "office", prompt: "a photo of an office", placeType: "office", ko: "사무실" },
  { id: "warehouse", prompt: "a photo inside a warehouse", placeType: "warehouse", ko: "물류창고" },
  { id: "street", prompt: "a photo of a city street", placeType: "street", ko: "거리" },
  { id: "bus", prompt: "a photo on a city bus", placeType: "bus", ko: "버스" },
  { id: "station", prompt: "a photo of a train station", placeType: "station", ko: "역" },
  { id: "beach", prompt: "a photo of a beach", placeType: "beach", ko: "바닷가" },
  { id: "market", prompt: "a photo of an outdoor market", placeType: "market", ko: "시장" },
  { id: "convenience_store", prompt: "a photo inside a convenience store", placeType: "convenience_store", ko: "편의점" },
  { id: "print_shop", prompt: "a photo inside a print shop", placeType: "print_shop", ko: "인쇄소" },
  { id: "radio_booth", prompt: "a photo of a radio studio", placeType: "radio_booth", ko: "라디오 부스" },
  { id: "hospital_corridor", prompt: "a photo of a hospital corridor", placeType: "hospital_corridor", ko: "병원으로 보이는 복도", sensitive: { kind: "medical", allowed: false } },
  { id: "unspecified", prompt: "a photograph", placeType: "unspecified", ko: "미분류" },
]);

export const OBJECTS = Object.freeze([
  { id: "book", prompt: "a photo of a book", ko: "책" },
  { id: "bag", prompt: "a photo of a bag", ko: "가방" },
  { id: "bicycle", prompt: "a photo of a bicycle", ko: "자전거" },
  { id: "car", prompt: "a photo of a car", ko: "자동차" },
  { id: "toy", prompt: "a photo of a toy", ko: "장난감" },
  { id: "food", prompt: "a photo of food", ko: "음식" },
  { id: "cup", prompt: "a photo of a cup", ko: "컵" },
  { id: "letter", prompt: "a photo of a handwritten letter", ko: "편지" },
  { id: "ticket", prompt: "a photo of a paper ticket", ko: "티켓" },
  { id: "instrument", prompt: "a photo of a musical instrument", ko: "악기" },
  { id: "sports", prompt: "a photo of sports equipment", ko: "운동용품" },
  { id: "album", prompt: "a photo of a photo album", ko: "사진첩" },
  { id: "none", prompt: "a photo without a distinctive object", ko: "특정한 사물 없음" },
]);

export const SITUATIONS = Object.freeze([
  { id: "rain", prompt: "a photo taken in the rain", tag: "rain", ko: "비" },
  { id: "snow", prompt: "a photo of snow", tag: "snow", ko: "눈" },
  { id: "night", prompt: "a photo taken at night", tag: "night", ko: "밤" },
  { id: "day", prompt: "a photo taken in daylight", tag: null, ko: "낮" },
  { id: "meal", prompt: "a photo of people eating a meal", tag: "meal", ko: "식사로 보이는 장면" },
  { id: "travel", prompt: "a photo of travel", tag: null, ko: "이동으로 보이는 장면" },
  { id: "event", prompt: "a photo of a gathering or event", tag: null, ko: "행사로 보이는 장면" },
  { id: "ordinary", prompt: "an ordinary everyday photo", tag: null, ko: "일상적인 풍경" },
]);

const byId = list => Object.fromEntries(list.map(item => [item.id, item]));
export const PLACE_BY_ID = Object.freeze(byId(PLACES));

function share(scores, alreadyShare = false) {
  if (alreadyShare) {
    const total = scores.reduce((sum, item) => sum + item.score, 0) || 1;
    return scores.map(item => ({ ...item, share: item.score / total }));
  }
  const shifted = scores.map(item => Math.exp(item.score - Math.max(...scores.map(row => row.score))));
  const total = shifted.reduce((sum, value) => sum + value, 0) || 1;
  return scores.map((item, index) => ({ ...item, share: shifted[index] / total }));
}

export function choosePlace(scores, { margin = 0.12, alreadyShare = false } = {}) {
  const ranked = share(scores, alreadyShare).sort((a, b) => b.share - a.share);
  const [top, second] = ranked;
  const place = PLACE_BY_ID[top?.id];
  const distinct = top && (!second || top.share - second.share >= margin) && top.id !== "unspecified";
  if (!place || !distinct) return { placeType: "unspecified", placeLabel: "미분류", tags: [], objects: [], sensitive: null, similarity: top?.share ?? 0, decided: false };
  return {
    placeType: place.placeType, placeLabel: place.ko, tags: [], objects: [],
    sensitive: place.sensitive ?? null, similarity: top.share, decided: true, labelId: place.id,
  };
}

export function chooseObjects(scores, { margin = 0.08, alreadyShare = false } = {}) {
  const ranked = share(scores, alreadyShare).sort((a, b) => b.share - a.share);
  const none = ranked.find(item => item.id === "none");
  return ranked.filter(item => item.id !== "none" && (!none || item.share - none.share >= margin)).map(item => item.id);
}

export function chooseSituations(scores, { margin = 0.08, alreadyShare = false } = {}) {
  const ranked = share(scores, alreadyShare).sort((a, b) => b.share - a.share);
  const ordinary = ranked.find(item => item.id === "ordinary");
  return ranked
    .filter(item => item.id !== "ordinary" && item.id !== "day" && (!ordinary || item.share - ordinary.share >= margin))
    .map(item => SITUATIONS.find(row => row.id === item.id)?.tag)
    .filter(Boolean);
}

export function readObservation(placeScores, objectScores, situationScores, options = {}) {
  const place = choosePlace(placeScores, options);
  const objects = chooseObjects(objectScores, options).map(id => OBJECTS.find(item => item.id === id)).filter(Boolean);
  const tags = [...new Set([...place.tags, ...chooseSituations(situationScores, options)])];
  return {
    placeType: place.placeType,
    placeLabel: place.placeLabel,
    visual: place.decided ? place.placeLabel : "확인되지 않은 장면",
    explicitTags: tags,
    objects: objects.map(item => ({ value: item.ko, source: "model_estimate" })),
    sensitive: place.sensitive,
    similarity: place.similarity,
    decided: place.decided,
    scoreKind: "similarity",
  };
}
