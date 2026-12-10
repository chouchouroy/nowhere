// Life profile and photo facts. Absence is not a negative fact. No family is inferred from a picture.

export const LIFE_STAGES = Object.freeze([
  { id: "childhood", label: "유년", ageStart: 0, ageEnd: 9 },
  { id: "teens", label: "10대", ageStart: 10, ageEnd: 19 },
  { id: "twenties", label: "20대", ageStart: 20, ageEnd: 29 },
  { id: "thirties", label: "30대", ageStart: 30, ageEnd: 39 },
  { id: "forties", label: "40대", ageStart: 40, ageEnd: 49 },
  { id: "fifties", label: "50대", ageStart: 50, ageEnd: 59 },
  { id: "sixties", label: "60대", ageStart: 60, ageEnd: 69 },
  { id: "seventies", label: "70대", ageStart: 70, ageEnd: 79 },
  { id: "eighties", label: "80대", ageStart: 80, ageEnd: 89 },
]);

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** @returns {{ id: string, birthDate: string | null, name: string | null, honorific: string | null, address: string | null, marriage: { state: string, year: number | null, name: string | null }, children: { state: string, people: { id?: string, name: string | null, birthYear: number | null }[] }, places: { id?: string, label: string }[], jobs: { id?: string, label: string, year: number | null }[], interests: { id?: string, label: string }[], declined: { honorific: boolean, marriage: boolean, children: boolean, places: boolean, jobs: boolean, interests: boolean }, consent: Record<string, string>, relationships: { id: string, name: string | null, kind: string, status: string, startedYear: number | null, marriedYear: number | null, endedYear: number | null, use: string }[] }} */
export function blankLife(id = "local-user") {
  return {
    id, birthDate: null, name: null, honorific: null, address: null,
    marriage: { state: "not_provided", year: null, name: null },
    children: { state: "not_provided", people: [] },
    places: [], jobs: [], interests: [],
    declined: { honorific: false, marriage: false, children: false, places: false, jobs: false, interests: false },
    consent: blankConsent(),
    relationships: /** @type {{ id: string, name: string | null, kind: string, status: string, startedYear: number | null, marriedYear: number | null, endedYear: number | null, use: string }[]} */ ([]),
  };
}

// Optional relationship history. It is never inferred from a missing spouse, a missing photo, or a deleted name.
export const RELATIONSHIP_STATUSES = Object.freeze(["unanswered", "current", "past", "separated", "divorced", "parted"]);

// Story themes that touch real relationships. Nothing is granted by default.
// Only "granted" lets a theme into story selection. "not_asked" and "refused" both keep it out.
export const CONSENT_THEMES = Object.freeze(["parents", "partner", "children", "separation"]);
export function blankConsent() {
  return Object.fromEntries(CONSENT_THEMES.map(theme => [theme, "not_asked"]));
}

export function parseDay(value) {
  const match = typeof value === "string" ? value.match(DAY) : null;
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day, iso: value };
}

export function validateBirth(value, today) {
  const day = parseDay(value);
  const now = parseDay(today);
  if (!day || !now) return { ok: false, reason: "invalid" };
  if (day.iso > now.iso || day.year < 1900) return { ok: false, reason: "range" };
  return { ok: true, day };
}

export function ageOn(birth, on) {
  const start = parseDay(birth), end = parseDay(on);
  if (!start || !end || end.iso < start.iso) return null;
  let age = end.year - start.year;
  if (end.month < start.month || (end.month === start.month && end.day < start.day)) age -= 1;
  return age;
}

export function stageForAge(age) {
  if (!Number.isFinite(age) || age < 0) return null;
  return LIFE_STAGES.find(stage => age >= stage.ageStart && age <= stage.ageEnd)?.id ?? null;
}

// File modification time is never a capture date. A year is not promoted to a month and day.
/** @param {{ exifDate?: string | null, birthDate?: string | null, today: string, mtime?: string | null }} input */
export function interpretCapture(input) {
  const { exifDate = null, birthDate, today, mtime = null } = input;
  void mtime;
  if (exifDate == null || exifDate === "") return { capturedAt: null, dateUncertainty: "missing", ownLife: false, age: null, stage: null };
  const yearOnly = typeof exifDate === "string" && /^\d{4}$/.test(exifDate);
  if (yearOnly) return { capturedAt: exifDate, dateUncertainty: "year", ownLife: false, age: null, stage: null };
  const day = parseDay(String(exifDate).slice(0, 10));
  const now = parseDay(today);
  if (!day || !now) return { capturedAt: null, dateUncertainty: "invalid", ownLife: false, age: null, stage: null };
  if (day.iso > now.iso) return { capturedAt: day.iso, dateUncertainty: "future", ownLife: false, age: null, stage: null };
  if (birthDate && day.iso < birthDate) return { capturedAt: day.iso, dateUncertainty: "before_birth", ownLife: false, age: null, stage: null };
  const age = birthDate ? ageOn(birthDate, day.iso) : null;
  return { capturedAt: day.iso, dateUncertainty: "exact", ownLife: age != null, age, stage: stageForAge(age) };
}

/** @param {unknown} value @param {string} today @param {{ min?: number, notBefore?: number | null }} [bounds] */
export function validateYear(value, today, bounds = {}) {
  const { min = 1900, notBefore = null } = bounds;
  if (value == null || value === "") return { ok: true, year: null };
  const year = Number(value);
  const now = Number(String(today).slice(0, 4));
  if (!Number.isInteger(year) || year < min || year > now) return { ok: false, reason: "range", year: null };
  if (notBefore != null && year < notBefore) return { ok: false, reason: "before", year: null };
  return { ok: true, year };
}

export function lifeSignals(life) {
  const children = life?.children ?? { state: "not_provided", people: [] };
  const declined = life?.declined ?? {};
  return {
    nameProvided: Boolean(life?.name),
    honorificProvided: Boolean(life?.honorific || life?.address),
    honorificDeclined: Boolean(declined.honorific),
    marriageProvided: life?.marriage?.state === "provided",
    marriageNotApplicable: life?.marriage?.state === "not_applicable",
    marriageDeclined: life?.marriage?.state === "declined" || Boolean(declined.marriage),
    childrenProvided: children.state === "provided",
    childrenNotApplicable: children.state === "not_applicable",
    childrenDeclined: children.state === "declined" || Boolean(declined.children),
    childCount: children.state === "provided" ? children.people.length : null,
    placesProvided: (life?.places ?? []).length > 0,
    placesDeclined: Boolean(declined.places),
    jobsProvided: (life?.jobs ?? []).length > 0,
    jobsDeclined: Boolean(declined.jobs),
    interestsProvided: (life?.interests ?? []).some(item => (item.label ?? item)),
    interestsDeclined: Boolean(declined.interests),
  };
}

function keyOf(item, index) {
  return item?.id ?? String(index);
}

function lifeStatements(life, today) {
  const out = [];
  const birthYear = Number(String(life.birthDate ?? "").slice(0, 4));
  const notBefore = Number.isInteger(birthYear) ? birthYear : null;
  const declined = life.declined ?? {};
  if (life.name) out.push({ field: "name", value: life.name, source: "user_stated" });
  const honorific = life.honorific || life.address;
  if (honorific && !declined.honorific) out.push({ field: "honorific", value: honorific, source: "user_stated" });
  if (life.marriage?.state === "provided" && !declined.marriage) {
    const year = validateYear(life.marriage.year, today, { notBefore });
    if (year.ok && year.year != null) out.push({ field: "marriage.year", value: year.year, source: "user_stated" });
    if (life.marriage.name) out.push({ field: "marriage.name", value: life.marriage.name, source: "user_stated" });
  }
  if (life.children?.state === "provided" && !declined.children) {
    life.children.people.forEach((child, index) => {
      const key = keyOf(child, index);
      if (child.name) out.push({ field: "child[" + key + "].name", value: child.name, source: "user_stated" });
      const year = validateYear(child.birthYear, today, { notBefore });
      if (year.ok && year.year != null) out.push({ field: "child[" + key + "].birthYear", value: year.year, source: "user_stated" });
    });
  }
  if (!declined.jobs) {
    (life.jobs ?? []).forEach((job, index) => {
      const key = keyOf(job, index);
      if (job.label) out.push({ field: "job[" + key + "].label", value: job.label, source: "user_stated" });
      const year = validateYear(job.year, today, { notBefore });
      if (year.ok && year.year != null) out.push({ field: "job[" + key + "].year", value: year.year, source: "user_stated" });
    });
  }
  if (!declined.interests) {
    (life.interests ?? []).forEach((interest, index) => {
      const value = typeof interest === "string" ? interest : interest.label;
      if (value) out.push({ field: "interest[" + keyOf(interest, index) + "]", value, source: "user_stated" });
    });
  }
  if (!declined.places) {
    (life.places ?? []).forEach((place, index) => {
      if (place.label) out.push({ field: "place[" + keyOf(place, index) + "]", value: place.label, source: "user_stated" });
    });
  }
  for (const theme of CONSENT_THEMES) {
    if (life.consent?.[theme] === "granted") out.push({ field: "consent." + theme, value: "granted", source: "user_stated" });
  }
  for (const rel of life.relationships ?? []) {
    if (rel?.use !== "granted" || !RELATIONSHIP_STATUSES.includes(rel.status) || rel.status === "unanswered") continue;
    const key = rel.id || "0";
    out.push({ field: "relationship[" + key + "].status", value: rel.status, source: "user_stated" });
    if (rel.name) out.push({ field: "relationship[" + key + "].name", value: rel.name, source: "user_stated" });
    for (const part of ["startedYear", "marriedYear", "endedYear"]) {
      const year = validateYear(rel[part], today, { notBefore });
      if (year.ok && year.year != null) out.push({ field: "relationship[" + key + "]." + part, value: year.year, source: "user_stated" });
    }
  }
  return out;
}

// Every life fact the engine could reference, keyed by the fact id a package records ("life.<field>").
/** @param {any} life @param {string} today */
export function lifeFactMap(life, today) {
  const map = {};
  if (life?.birthDate) map["subject.birthDate"] = life.birthDate;
  for (const statement of lifeStatements(life ?? blankLife(), today)) map["life." + statement.field] = statement.value;
  return map;
}

// Fact ids whose value changed or disappeared between two saved profiles.
// A package that recorded any of these ids is retired. Adding a new value retires nothing.
/** @param {any} before @param {any} after @param {string} today */
export function changedLifeRefs(before, after, today) {
  const old = lifeFactMap(before, today), now = lifeFactMap(after, today);
  return Object.keys(old).filter(id => now[id] !== old[id]).sort();
}

/** @param {{ life: any, photos?: any[], today: string }} input */
export function datasetFrom(input) {
  const { life, photos = [], today } = input;
  const birth = validateBirth(life.birthDate, today);
  if (!birth.ok) throw new Error("Birth date required");
  const ageNow = ageOn(life.birthDate, today);
  const stages = LIFE_STAGES.filter(stage => stage.ageStart <= ageNow);
  const memories = photos.filter(photo => !photo.excluded).map(photo => {
    const when = interpretCapture({ exifDate: photo.capturedAt ?? null, birthDate: life.birthDate, today, mtime: photo.mtime ?? null });
    const confirmed = photo.dateSource === "user_confirmed" && when.dateUncertainty === "exact";
    const captureSource = confirmed ? "user_confirmed" : when.dateUncertainty === "exact" && photo.dateSource === "takeout_photo_taken" ? "takeout_photo_taken" : when.dateUncertainty === "exact" ? "photo_metadata" : "unknown";
    const placeSource = photo.placeSource ?? (photo.placeType && photo.placeType !== "unspecified" ? "model_estimate" : "unknown");
    const own = confirmed || when.ownLife;
    return {
      id: photo.id,
      photoRef: photo.id,
      capturedAt: own ? when.capturedAt : null,
      dateUncertainty: own ? when.dateUncertainty : when.dateUncertainty,
      ageAtCapture: own ? when.age : null,
      placeType: photo.placeType || "unspecified",
      placeLabel: photo.placeLabel || "미분류",
      visual: photo.visual || "확인되지 않은 장면",
      situation: photo.situation ?? "확인되지 않음",
      userStatement: photo.userStatement ?? null,
      objects: photo.objects ?? [],
      explicitTags: own ? (photo.explicitTags ?? []).filter(tag => !["work", "work_direct", "family", "spouse", "child"].includes(tag)) : [],
      tagSources: photo.tagSources ?? {},
      fieldSources: {
        capturedAt: captureSource,
        placeType: photo.placeConfirmed ? "user_confirmed" : placeSource,
        placeLabel: photo.placeConfirmed ? "user_confirmed" : placeSource,
        visual: photo.placeConfirmed ? "user_confirmed" : placeSource,
        situation: photo.situationSource ?? (photo.situation ? placeSource : "unknown"),
        tags: photo.tagsConfirmed ? "user_confirmed" : placeSource,
        objects: placeSource,
      },
      sensitivity: photo.sensitivity ?? null,
      matchable: own && when.dateUncertainty === "exact" && !photo.excluded,
      datePolicy: own && when.dateUncertainty === "exact" && !photo.excluded ? "dated" : "undated",
    };
  });
  return {
    origin: "user_device",
    synthetic: false,
    id: life.id,
    label: life.name || "당신",
    subject: { name: life.name, birthDate: life.birthDate, userStatements: life.name ? [life.name] : [] },
    today,
    life, lifeStatements: lifeStatements(life, today),
    lifeStages: stages, gaps: [], forbiddenInferences: ["illness", "death", "crime", "family_identity"],
    memories,
  };
}
