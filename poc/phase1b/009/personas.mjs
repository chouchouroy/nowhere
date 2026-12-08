// NOWHERE-009 authoring personas. Hand-written to exercise scene branches while writing.
// These are NOT a generalization cohort: the author wrote them alongside the stories.
// The independent cohort is cohort-009.mjs, written after the library hash was frozen.
import { blankLife, datasetFrom } from "../005/engine/life.mjs";
import { buildProfile } from "../005/engine/profile.mjs";

export const TODAY = "2026-12-08";

function life(id, patch) {
  const base = blankLife(id);
  return { ...base, ...patch, consent: { ...base.consent, ...(patch.consent ?? {}) }, declined: { ...base.declined, ...(patch.declined ?? {}) } };
}
const photo = (id, capturedAt, placeType, placeLabel, extra = {}) => ({
  id, capturedAt, placeType, placeLabel, visual: placeType === "unspecified" ? "확인되지 않은 장면" : placeLabel,
  dateSource: capturedAt ? "photo_metadata" : "missing", explicitTags: [], objects: [], ...extra,
});

export const PERSONAS = [
  { key: "P1", note: "생일만. 최근 카페 사진 한 장", life: life("p1", { birthDate: "1991-03-14" }),
    photos: [photo("p1-cafe", "2025-10-02", "cafe", "카페")] },
  { key: "P2", note: "이름, 호칭, 취미. 날짜 없는 집 사진 한 장", life: life("p2", { birthDate: "1984-07-30", name: "윤서", honorific: "윤아", interests: [{ id: "i1", label: "뜨개질" }] }),
    photos: [photo("p2-home", null, "home", "집")] },
  { key: "P3", note: "미분류 사진 한 장, 날짜 있음. 직업과 살아온 곳", life: life("p3", { birthDate: "1979-11-02", jobs: [{ id: "j1", label: "버스 기사", year: 2004 }], places: [{ id: "pl1", label: "목포" }, { id: "pl2", label: "인천" }] }),
    photos: [photo("p3-x", "2016-05-21", "unspecified", "미분류")] },
  { key: "P4", note: "여러 생애 구간. 유년 학교와 집, 10대 거리, 30대 공원", life: life("p4", { birthDate: "1993-02-11", name: "도하", interests: [{ id: "i1", label: "자전거" }] }),
    photos: [photo("p4-yard", "2001-05-04", "schoolyard", "학교 운동장"), photo("p4-home", "1997-12-24", "home", "집"),
      photo("p4-street", "2009-09-12", "street", "거리"), photo("p4-park", "2024-04-20", "park", "공원"), photo("p4-meal", "2023-01-08", "restaurant", "음식점", { explicitTags: ["meal"] })] },
  { key: "P5", note: "배우자와 자녀, 해당 동의. 결혼 전 카페와 거리, 결혼 뒤 바닷가와 집 식사", life: life("p5", {
      birthDate: "1986-06-09", name: "현우", marriage: { state: "provided", year: 2014, name: "지원" },
      children: { state: "provided", people: [{ id: "c1", name: "봄", birthYear: 2017 }, { id: "c2", name: "솔", birthYear: 2021 }] },
      consent: { partner: "granted", children: "granted" } }),
    photos: [photo("p5-cafe", "2010-03-03", "cafe", "카페"), photo("p5-street", "2012-11-20", "street", "거리"),
      photo("p5-beach", "2019-08-01", "beach", "바닷가"), photo("p5-home", "2022-02-05", "home", "집", { explicitTags: ["meal"] }),
      photo("p5-park", "2024-05-05", "park", "공원")] },
  { key: "P6", note: "부모 주제 동의. 유년 집 사진", life: life("p6", { birthDate: "1990-08-20", consent: { parents: "granted" } }),
    photos: [photo("p6-home", "1993-01-15", "home", "집"), photo("p6-market", "2018-06-02", "market", "시장")] },
  { key: "P7", note: "자녀 정보는 있으나 동의 없음", life: life("p7", { birthDate: "1982-01-01", children: { state: "provided", people: [{ id: "k", name: "하람", birthYear: 2012 }] } }),
    photos: [photo("p7-park", "2016-04-04", "park", "공원")] },
  { key: "P8", note: "1960년대생, 부모 동의, 이름 없음, 날짜 없는 시장 사진", life: life("p8", { birthDate: "1964-04-04", consent: { parents: "granted" } }),
    photos: [photo("p8-market", null, "market", "시장"), photo("p8-yard", "1972-03-02", "schoolyard", "학교 운동장")] },
  { key: "P9", note: "이별 주제 동의 (보류 작품 확인용)", life: life("p9", { birthDate: "1980-02-02", consent: { separation: "granted" } }),
    photos: [photo("p9-street", "2015-10-10", "street", "거리"), photo("p9-home", "2019-03-03", "home", "집")] },
  { key: "P10", note: "아기 자녀, 자녀 동의, 집 사진", life: life("p10", { birthDate: "1995-05-05", children: { state: "provided", people: [{ id: "b", name: null, birthYear: 2025 }] }, consent: { children: "granted" } }),
    photos: [photo("p10-home", "2026-03-01", "home", "집")] },
  { key: "P11", note: "2000년대생, 부모 동의, 디지털카메라 시절 공원 사진", life: life("p11", { birthDate: "2003-09-09", consent: { parents: "granted" } }),
    photos: [photo("p11-park", "2007-10-03", "park", "공원")] },
  { key: "P12", note: "2010년생, 부모 동의, 휴대전화 시절 거리 사진", life: life("p12", { birthDate: "2010-01-20", consent: { parents: "granted" } }),
    photos: [photo("p12-street", "2016-07-07", "street", "거리")] },
  { key: "P13", note: "이름 없이 생년만 준 자녀 하나, 자녀 동의, 공원과 날짜 없는 집", life: life("p13", { birthDate: "1988-12-12", children: { state: "provided", people: [{ id: "k1", name: null, birthYear: 2015 }] }, consent: { children: "granted" } }),
    photos: [photo("p13-park", "2024-09-09", "park", "공원"), photo("p13-home", null, "home", "집")] },
  { key: "P14", note: "결혼 연도만, 배우자 이름 없음, 배우자 동의. 결혼 전 역 사진 한 장, 결혼 뒤 집", life: life("p14", { birthDate: "1975-10-10", marriage: { state: "provided", year: 2001, name: null }, consent: { partner: "granted" } }),
    photos: [photo("p14-station", "1998-02-14", "station", "역"), photo("p14-home", "2010-06-06", "home", "집")] },
];

export function personaProfile(persona) {
  return buildProfile(datasetFrom({ life: persona.life, photos: persona.photos, today: TODAY }));
}
