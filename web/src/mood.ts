const RULES: Array<[RegExp, string]> = [
  [/비 오|빗물|비가 /, "rain"],
  [/새벽|야간|밤|어둡/, "dawn"],
  [/도서관|서고|열람/, "library"],
  [/창고|지게차|셔터/, "warehouse"],
  [/교실/, "classroom"],
  [/운동장/, "yard"],
  [/체육관/, "gym"],
  [/골목|거리|정류장/, "alley"],
  [/라디오|부스|방송|마이크/, "booth"],
  [/인쇄|잉크/, "print"],
  [/복도/, "corridor"],
  [/책상|조정|기록부/, "desk"],
];

export function moodFrom(text: string) {
  for (const [pattern, mood] of RULES) if (pattern.test(text)) return mood;
  return "dusk";
}
