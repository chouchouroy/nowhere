// Fixed vocabulary that turns recorded memory fields into story-matching features.
// In the product a local photo pipeline would emit placeType/objects/visual; here the
// synthetic fields stand in for that output. Every tag keeps the fact ids it came from.

export const LEXICON_VERSION = "0.1.0";

export const FAMILY = Object.freeze({
  library: "library", convenience_store: "shop", warehouse: "warehouse",
  bus: "transit", station: "transit", school_festival: "festival", school_gym: "school",
  classroom: "school", schoolyard: "school", beach: "leisure", street: "street",
  hospital_corridor: "medical", home: "home", print_shop: "workshop",
  radio_booth: "broadcast", market: "market", unspecified: "unknown",
  park: "park", cafe: "cafe", restaurant: "cafe", office: "office",
});

// Places where a person can be staff rather than a visitor.
export const WORKPLACE_TYPES = Object.freeze(new Set(
  ["library", "warehouse", "print_shop", "radio_booth", "convenience_store", "market"]));

// Workplace named inside a user's own statement. Order matters: first match wins.
export const WORK_HINTS = Object.freeze([
  ["warehouse", /물류창고|창고/], ["library", /도서관/], ["broadcast", /라디오|방송/],
  ["workshop", /인쇄소/], ["shop", /편의점/], ["market", /장터|시장/],
]);

const WORK_WORDS = /근무|실습|일하|일한다|자원봉사|일을/;

// [tag, fields searched, pattern]. Fields are memory field paths of indexFacts().
export const TAG_RULES = Object.freeze([
  ["night", ["visual", "situation"], /야간|밤|어둡/],
  ["rain", ["visual", "situation"], /비 오는|빗물|비가 /],
  ["wet", ["visual"], /젖은/],
  ["snow", ["objects"], /^눈$/],
  ["time_record", ["objects"], /도장|승차권|시간표|대출 카드/],
  ["countable", ["objects"], /손목띠|승차권|입장권|전단지/],
  ["printed", ["objects"], /전단지|대본|종이 조각|잉크/],
  ["sound_item", ["objects"], /이어폰|헤드폰|레코드/],
  ["meal", ["objects"], /라면|삼각김밥|캔커피|우유갑/],
  ["break", ["situation"], /휴식|식사/],
  ["pair", ["visual"], /두 개/],
  ["festival", ["userStatement", "placeType"], /축제|school_festival/],
]);

export { WORK_WORDS };

// Variant themes that collide with a user's forbidden inferences.
export const THEME_CONFLICTS = Object.freeze({
  accident: ["accident", "injury"],
  medical: ["illness", "injury", "death"],
  death: ["death", "parent_death"],
  romance: ["marriage"],
  childbirth: ["childbirth"],
  military: ["military"],
  university: ["university"],
  poverty: ["poverty_tragedy", "bankruptcy"],
  crime_by_user: ["prison"],
});
