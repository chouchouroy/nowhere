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

/** @returns {{ id: string, birthDate: string | null, name: string | null, address: string | null, marriage: { state: string, year: number | null, name: string | null }, children: { state: string, people: { name: string | null, birthYear: number | null }[] }, places: { label: string }[], jobs: { label: string, year: number | null }[], interests: string[] }} */
export function blankLife(id = "local-user") {
  return {
    id, birthDate: null, name: null, address: null,
    marriage: { state: "not_provided", year: null, name: null },
    children: { state: "not_provided", people: [] },
    places: [], jobs: [], interests: [],
  };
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

export function lifeSignals(life) {
  const children = life?.children ?? { state: "not_provided", people: [] };
  return {
    nameProvided: Boolean(life?.name),
    addressProvided: Boolean(life?.address),
    marriageProvided: life?.marriage?.state === "provided",
    childrenProvided: children.state === "provided",
    childrenNotApplicable: children.state === "not_applicable",
    childCount: children.state === "provided" ? children.people.length : null,
    jobsProvided: (life?.jobs ?? []).length > 0,
    interestsProvided: (life?.interests ?? []).length > 0,
  };
}

function lifeStatements(life) {
  const out = [];
  if (life.name) out.push({ field: "name", value: life.name, source: "user_stated" });
  if (life.address) out.push({ field: "address", value: life.address, source: "user_stated" });
  if (life.marriage?.state === "provided") {
    if (life.marriage.year != null) out.push({ field: "marriage.year", value: life.marriage.year, source: "user_stated" });
    if (life.marriage.name) out.push({ field: "marriage.name", value: life.marriage.name, source: "user_stated" });
  }
  if (life.children?.state === "provided") {
    life.children.people.forEach((child, index) => {
      if (child.name) out.push({ field: "child[" + index + "].name", value: child.name, source: "user_stated" });
      if (child.birthYear != null) out.push({ field: "child[" + index + "].birthYear", value: child.birthYear, source: "user_stated" });
    });
  }
  for (const job of life.jobs ?? []) {
    out.push({ field: "job", value: job.label, source: "user_stated" });
    if (job.year != null) out.push({ field: "job.year", value: job.year, source: "user_stated" });
  }
  for (const interest of life.interests ?? []) out.push({ field: "interest", value: interest, source: "user_stated" });
  for (const place of life.places ?? []) out.push({ field: "place", value: place.label, source: "user_stated" });
  return out;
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
      explicitTags: own ? (photo.explicitTags ?? []) : [],
      fieldSources: {
        capturedAt: confirmed ? "user_confirmed" : (when.dateUncertainty === "exact" ? "photo_metadata" : "unknown"),
        placeType: photo.placeConfirmed ? "user_confirmed" : placeSource,
        placeLabel: photo.placeConfirmed ? "user_confirmed" : placeSource,
        visual: photo.placeConfirmed ? "user_confirmed" : placeSource,
        situation: photo.situation ? placeSource : "unknown",
        tags: photo.placeConfirmed ? "user_confirmed" : placeSource,
        objects: placeSource,
      },
      sensitivity: photo.sensitivity ?? null,
      matchable: own && when.dateUncertainty === "exact" && !photo.excluded,
    };
  });
  return {
    origin: "user_device",
    synthetic: false,
    id: life.id,
    label: life.name || "당신",
    subject: { name: life.name, birthDate: life.birthDate, userStatements: life.name ? [life.name] : [] },
    life, lifeStatements: lifeStatements(life),
    lifeStages: stages, gaps: [], forbiddenInferences: ["illness", "death", "crime", "family_identity"],
    memories,
  };
}
