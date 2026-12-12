import { ageOn } from "../../../poc/phase1b/005/engine/life.mjs";

export const youthVisuals = {
  neutral: { views:["youth-neutral-front","youth-neutral-side","youth-neutral-back"], frame:"neutral", shutter:"" },
  film: { views:["yard-front","yard-side","yard-back"], frame:"film", shutter:"studio-shutter" },
  compact: { views:["youth-compact-front","youth-compact-side","youth-compact-back"], frame:"compact", shutter:"shutter" },
} as const;

export type YouthEra = keyof typeof youthVisuals;

// Read the date on the selected display record. A missing or inconsistent date cannot
// be recovered from the current age, the scene's subject, or the import date.
export function youthEra(birthDate:string,meta:Record<string,unknown>):YouthEra {
  const date=meta.capturedAt;
  if(typeof date!=="string" || !["exif","user_confirmed","takeout_photo_taken"].includes(String(meta.dateSource))) return "neutral";
  const age=ageOn(birthDate,date);
  if(age===null || age>12) return "neutral";
  const year=Number(date.slice(0,4));
  if(year>=1985 && year<=1999) return "film";
  if(year>=2000 && year<=2008) return "compact";
  return "neutral";
}

export function visualsFor(era:string|undefined) {
  return era==="film" ? youthVisuals.film : era==="compact" ? youthVisuals.compact : youthVisuals.neutral;
}
