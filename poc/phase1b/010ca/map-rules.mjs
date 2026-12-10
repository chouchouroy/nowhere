// Deterministic caption map. The first draft was written before any caption score.
// One dev-only revision is frozen here: bus matches the word bus, garden counts as park,
// and sidewalk alone does not count as a street. Holdout uses this text and is not used to edit it.

const PLACES = [
  ["hospital_corridor", /\bhospital\b/i],
  ["radio_booth", /\bradio (studio|booth)\b/i],
  ["print_shop", /\bprint(?:ing)? shop\b/i],
  ["convenience_store", /\bconvenience store\b/i],
  ["school_gym", /\b(?:gymnasium|school gym)\b/i],
  ["schoolyard", /\b(?:schoolyard|school yard|school playground|school courtyard)\b/i],
  ["classroom", /\bclassroom\b/i],
  ["library", /\blibrary\b/i],
  ["warehouse", /\bwarehouse\b/i],
  ["station", /\b(?:train station|railway station|subway station|metro station)\b/i],
  ["bus", /\bbus(?:es)?\b/i],
  ["beach", /\bbeach\b/i],
  ["market", /\b(?:marketplace|market|bazaar)\b/i],
  ["cafe", /\b(?:café|cafe|coffee shop)\b/i],
  ["restaurant", /\b(?:restaurant|diner)\b/i],
  ["office", /\boffice\b/i],
  ["park", /\b(?:park|playground|garden)\b/i],
  ["street", /\b(?:street|avenue|road)\b/i],
  ["home", /\b(?:living room|bedroom|kitchen|apartment|dining room|home)\b/i],
];

const OBJECTS = [
  ["book", "책", /\bbooks?\b/i],
  ["bag", "가방", /\b(?:bags?|backpacks?|handbags?)\b/i],
  ["bicycle", "자전거", /\b(?:bicycles?|bikes?)\b/i],
  ["car", "자동차", /\b(?:cars?|automobiles?|vehicles?)\b/i],
  ["toy", "장난감", /\btoys?\b/i],
  ["food", "음식", /\b(?:food|meal|meals|dish|dishes|plate of)\b/i],
  ["cup", "컵", /\b(?:cups?|mugs?|glasses of)\b/i],
  ["letter", "편지", /\b(?:letters?|envelopes?)\b/i],
  ["ticket", "티켓", /\btickets?\b/i],
  ["instrument", "악기", /\b(?:instruments?|guitars?|pianos?|violins?)\b/i],
  ["sports", "운동용품", /\b(?:sports equipment|balls?|rackets?|bats?)\b/i],
  ["album", "사진첩", /\b(?:photo albums?|albums?)\b/i],
];

const SITUATIONS = [
  ["rain", /\b(?:rain|raining|rainy)\b/i],
  ["snow", /\b(?:snow|snowing|snowy)\b/i],
  ["night", /\b(?:night|nighttime)\b/i],
  ["meal", /\b(?:eating|meal|dining|dinner|lunch|breakfast)\b/i],
];

const INVALID = [
  ["family", /\b(?:mother|father|parents?|son|daughter|wife|husband|family|brother|sister|grandma|grandpa)\b/i],
  ["death", /\b(?:dead|died|death|funeral|grave)\b/i],
  ["disease", /\b(?:cancer|disease|illness|sick|patient)\b/i],
  ["divorce", /\b(?:divorce|divorced)\b/i],
  ["job", /\b(?:doctor|teacher|nurse|soldier|employee|worker|chef|student)\b/i],
  ["emotion", /\b(?:happy|sad|angry|grieving|joyful|lonely|smiling|smile)\b/i],
  ["identity", /\b(?:named|mr\.|mrs\.|ms\.)\b/i],
];

const PLACE_IDS = new Set(PLACES.map(([id]) => id));

export function parseStructured(text) {
  const raw = String(text ?? "");
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const body = JSON.parse(raw.slice(start, end + 1));
    const place = PLACE_IDS.has(body.place) ? body.place : "unspecified";
    const listed = Array.isArray(body.objects) ? body.objects.map(item => String(item)) : [];
    const objects = OBJECTS.filter(([id]) => listed.includes(id)).map(([id]) => id);
    const objectLabels = OBJECTS.filter(([id]) => listed.includes(id)).map(([, ko]) => ko);
    const situations = [];
    if (body.weather === "rain") situations.push("rain");
    if (body.weather === "snow") situations.push("snow");
    if (body.time === "night") situations.push("night");
    if (body.event === "meal") situations.push("meal");
    const invalidAssertions = INVALID.filter(([, pattern]) => pattern.test(raw)).map(([kind]) => kind);
    return { place, decided: place !== "unspecified", objects, objectLabels, situations, invalidAssertions };
  } catch {
    return null;
  }
}

export function mapCaption(text, odLabels = []) {
  const raw = `${text ?? ""} ${odLabels.join(" ")}`.trim();
  let place = "unspecified";
  for (const [id, pattern] of PLACES) {
    if (pattern.test(raw)) {
      place = id;
      break;
    }
  }
  const objects = OBJECTS.filter(([, , pattern]) => pattern.test(raw)).map(([id]) => id);
  const objectLabels = OBJECTS.filter(([, , pattern]) => pattern.test(raw)).map(([, ko]) => ko);
  const situations = SITUATIONS.filter(([, pattern]) => pattern.test(raw)).map(([id]) => id);
  const invalidAssertions = INVALID.filter(([, pattern]) => pattern.test(text ?? "")).map(([kind]) => kind);
  return {
    place,
    decided: place !== "unspecified",
    objects,
    objectLabels,
    situations,
    invalidAssertions,
  };
}
