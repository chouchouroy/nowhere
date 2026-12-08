// NOWHERE-009-A personas for the four flagship works. Hand-written by the author to contrast photo count,
// family information, life stage and place. These are NOT an independent cohort: the author wrote them
// alongside the stories. The 009 cohort (../009/cohort-009.mjs) is re-run separately against a re-frozen hash.
import { blankLife, datasetFrom } from "../005/engine/life.mjs";
import { buildProfile } from "../005/engine/profile.mjs";
import { PERSONAS as P009 } from "../009/personas.mjs";

export const TODAY = "2026-12-08";

function life(id, patch) {
  const base = blankLife(id);
  return { ...base, ...patch, consent: { ...base.consent, ...(patch.consent ?? {}) }, declined: { ...base.declined, ...(patch.declined ?? {}) } };
}
const photo = (id, capturedAt, placeType, placeLabel, extra = {}) => ({
  id, capturedAt, placeType, placeLabel, visual: placeType === "unspecified" ? "확인되지 않은 장면" : placeLabel,
  dateSource: capturedAt ? "photo_metadata" : "missing", explicitTags: [], objects: [], ...extra,
});

export const FLAGSHIP_PERSONAS = [
  // A 「청중 한 명」
  { key: "FA1", work: "MS23", note: "사진 한 장. 11세 공원. 생일 말고는 아무 정보 없음",
    life: life("fa1", { birthDate: "1987-04-02" }),
    photos: [photo("fa1-park", "1998-06-14", "park", "공원")] },
  { key: "FA2", work: "MS23", note: "사진 여러 장. 7세 학교, 14세 거리, 30대 집. 이름, 직업, 취미, 살았던 곳",
    life: life("fa2", { birthDate: "1990-09-17", name: "서진", jobs: [{ id: "j1", label: "간호사", year: 2014 }],
      interests: [{ id: "i1", label: "등산" }], places: [{ id: "pl1", label: "대전" }] }),
    photos: [photo("fa2-yard", "1997-11-03", "schoolyard", "학교 운동장"), photo("fa2-street", "2005-08-20", "street", "거리"),
      photo("fa2-home", "2022-03-01", "home", "집")] },
  // B 「말버릇」
  { key: "FB1", work: "MS24", note: "1962년생, 부모 동의, 날짜 없는 시장 사진 한 장",
    life: life("fb1", { birthDate: "1962-12-01", consent: { parents: "granted" } }),
    photos: [photo("fb1-market", null, "market", "시장")] },
  { key: "FB2", work: "MS24", note: "1994년생, 부모 동의, 1세 집 사진과 20대 바닷가 사진",
    life: life("fb2", { birthDate: "1994-05-21", consent: { parents: "granted" } }),
    photos: [photo("fb2-home", "1996-02-11", "home", "집"), photo("fb2-beach", "2019-07-30", "beach", "바닷가")] },
  // C 「키 재기」
  { key: "FC1", work: "MS25", note: "자녀 이름 있음(2014년생), 자녀 동의, 아이 5세 공원 사진, 본인 6세 사진",
    life: life("fc1", { birthDate: "1983-03-03", children: { state: "provided", people: [{ id: "k1", name: "하늘", birthYear: 2014 }] }, consent: { children: "granted" } }),
    photos: [photo("fc1-park", "2019-05-05", "park", "공원"), photo("fc1-me", "1989-09-09", "home", "집")] },
  { key: "FC2", work: "MS25", note: "자녀 이름 없음(2020년생), 자녀 동의, 아이 3세 집 사진 한 장",
    life: life("fc2", { birthDate: "1991-11-11", children: { state: "provided", people: [{ id: "k1", name: null, birthYear: 2020 }] }, consent: { children: "granted" } }),
    photos: [photo("fc2-home", "2023-12-24", "home", "집")] },
  { key: "FC3", work: "MS25", note: "자녀 이름 있음(2008년생), 자녀 동의, 아이 10세 거리 사진",
    life: life("fc3", { birthDate: "1976-07-07", children: { state: "provided", people: [{ id: "k1", name: "도윤", birthYear: 2008 }] }, consent: { children: "granted" } }),
    photos: [photo("fc3-street", "2018-10-10", "street", "거리")] },
  // D 「같은 해, 다른 곳」
  { key: "FD1", work: "MS26", note: "결혼 연도와 배우자 이름, 배우자 동의. 결혼 5년 전 20대 카페 사진 한 장",
    life: life("fd1", { birthDate: "1988-01-15", marriage: { state: "provided", year: 2017, name: "민" }, consent: { partner: "granted" } }),
    photos: [photo("fd1-cafe", "2012-02-02", "cafe", "카페")] },
  { key: "FD2", work: "MS26", note: "결혼 연도만, 이름 없음, 배우자 동의. 결혼 2년 전 10대 학교 사진, 결혼 뒤 공원",
    life: life("fd2", { birthDate: "1979-06-06", marriage: { state: "provided", year: 1999, name: null }, consent: { partner: "granted" } }),
    photos: [photo("fd2-yard", "1997-04-04", "schoolyard", "학교 운동장"), photo("fd2-park", "2003-05-05", "park", "공원")] },
];

export const ALL_PERSONAS = [...FLAGSHIP_PERSONAS, ...P009];

export function profileOf(persona) {
  return buildProfile(datasetFrom({ life: persona.life, photos: persona.photos, today: TODAY }));
}
