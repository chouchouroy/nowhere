import aMs01 from "../../poc/phase1b/005/runs/v0.2.0/packages/A-MS01.json";
import bMs07 from "../../poc/phase1b/005/runs/v0.2.0/packages/B-MS07.json";
import cMs04 from "../../poc/phase1b/005/runs/v0.2.0/packages/C-MS04.json";
import aMs07 from "../../poc/phase1b/005/runs/v0.2.0/packages/A-MS07.json";
import ms01 from "../../poc/phase1b/005/library/stories/MS01.json";
import ms04 from "../../poc/phase1b/005/library/stories/MS04.json";
import ms07 from "../../poc/phase1b/005/library/stories/MS07.json";
import s009P1MS21 from "../../poc/phase1b/009/runs/v0.3.0/compare/no-clue-choice-P1-MS21.json";
import s009P4MS22 from "../../poc/phase1b/009/runs/v0.3.0/compare/multi-stage-P4-MS22.json";
import s009P6MS14 from "../../poc/phase1b/009/runs/v0.3.0/compare/same-work-P6-MS14.json";
import s009P12MS14 from "../../poc/phase1b/009/runs/v0.3.0/compare/same-work-P12-MS14.json";
import s009P5MS18 from "../../poc/phase1b/009/runs/v0.3.0/compare/family-info-P5-MS18.json";
import s009P13MS16 from "../../poc/phase1b/009/runs/v0.3.0/compare/family-info-P13-MS16.json";
import s009P2MS11 from "../../poc/phase1b/009/runs/v0.3.0/compare/same-work-P2-MS11.json";
import s009P4MS12 from "../../poc/phase1b/009/runs/v0.3.0/compare/same-user-P4-MS12.json";
import s009P1MS13 from "../../poc/phase1b/009/runs/v0.3.0/compare/single-photo-P1-MS13.json";
import stMS11 from "../../poc/phase1b/005/library/stories/MS11.json";
import stMS12 from "../../poc/phase1b/005/library/stories/MS12.json";
import stMS13 from "../../poc/phase1b/005/library/stories/MS13.json";
import stMS14 from "../../poc/phase1b/005/library/stories/MS14.json";
import stMS16 from "../../poc/phase1b/005/library/stories/MS16.json";
import stMS18 from "../../poc/phase1b/005/library/stories/MS18.json";
import stMS21 from "../../poc/phase1b/005/library/stories/MS21.json";
import stMS22 from "../../poc/phase1b/005/library/stories/MS22.json";
import s009aFA2MS23 from "../../poc/phase1b/009a/runs/v0.4.0/flagships/MS23-FA2.json";
import s009aFB1MS24 from "../../poc/phase1b/009a/runs/v0.4.0/flagships/MS24-FB1.json";
import s009aFC1MS25 from "../../poc/phase1b/009a/runs/v0.4.0/flagships/MS25-FC1.json";
import s009aFD1MS26 from "../../poc/phase1b/009a/runs/v0.4.0/flagships/MS26-FD1.json";
import stMS23 from "../../poc/phase1b/005/library/stories/MS23.json";
import stMS24 from "../../poc/phase1b/005/library/stories/MS24.json";
import stMS25 from "../../poc/phase1b/005/library/stories/MS25.json";
import stMS26 from "../../poc/phase1b/005/library/stories/MS26.json";

export type Entry = {
  id: string;
  user: string;
  title: string;
  comparison: boolean;
  pkg: Package;
  story: Story;
  local?: boolean;
  photoUrls?: Record<string, string>;
};

type Package = {
  hash: string;
  storyId: string;
  storyVersion: string;
  engineVersion: string;
  userLabel: string;
  title: string;
  hiddenUnlock: unknown;
  chapters: Chapter[];
  frame?: Record<string, unknown>;
  records?: string[];
  libraryHash?: string | null;
};

type Chapter = {
  slot: string;
  withdrawn?: boolean;
  stage?: string | null;
  date?: string;
  memoryId?: string;
  beats?: { variant?: string; blocks?: unknown[] }[];
};

type Story = {
  id: string;
  title: string;
  hiddenUnlock?: unknown;
  clues?: Record<string, { label?: string }>;
  slots?: { id: string }[];
};

export const STAGE_LABEL: Record<string, string> = {
  childhood: "유년", teens: "10대", twenties: "20대", thirties: "30대",
  forties: "40대", fifties: "50대", sixties: "60대", seventies: "70대", eighties: "80대",
};

export const CATALOG: Entry[] = [
  { id: "A-MS01", user: "A", title: "비가 온 쪽", comparison: false, pkg: aMs01 as Package, story: ms01 as Story },
  { id: "B-MS07", user: "B", title: "야간조", comparison: false, pkg: bMs07 as Package, story: ms07 as Story },
  { id: "C-MS04", user: "C", title: "사과문", comparison: false, pkg: cMs04 as Package, story: ms04 as Story },
  { id: "A-MS07", user: "A", title: "야간조", comparison: true, pkg: aMs07 as Package, story: ms07 as Story },
  // NOWHERE-009 samples: authoring personas P1–P13, assembled by the engine from the library. Not written for these users.
  { id: "009-P1-MS21", user: "P1", title: (stMS21 as Story).title, comparison: true, pkg: s009P1MS21 as Package, story: stMS21 as Story },
  { id: "009-P4-MS22", user: "P4", title: (stMS22 as Story).title, comparison: true, pkg: s009P4MS22 as Package, story: stMS22 as Story },
  { id: "009-P6-MS14", user: "P6", title: (stMS14 as Story).title, comparison: true, pkg: s009P6MS14 as Package, story: stMS14 as Story },
  { id: "009-P12-MS14", user: "P12", title: (stMS14 as Story).title, comparison: true, pkg: s009P12MS14 as Package, story: stMS14 as Story },
  { id: "009-P5-MS18", user: "P5", title: (stMS18 as Story).title, comparison: true, pkg: s009P5MS18 as Package, story: stMS18 as Story },
  { id: "009-P13-MS16", user: "P13", title: (stMS16 as Story).title, comparison: true, pkg: s009P13MS16 as Package, story: stMS16 as Story },
  { id: "009-P2-MS11", user: "P2", title: (stMS11 as Story).title, comparison: true, pkg: s009P2MS11 as Package, story: stMS11 as Story },
  { id: "009-P4-MS12", user: "P4", title: (stMS12 as Story).title, comparison: true, pkg: s009P4MS12 as Package, story: stMS12 as Story },
  { id: "009-P1-MS13", user: "P1", title: (stMS13 as Story).title, comparison: true, pkg: s009P1MS13 as Package, story: stMS13 as Story },
  { id: "009a-FA2-MS23", user: "FA2", title: stMS23.title, comparison: true, pkg: s009aFA2MS23 as Package, story: stMS23 as Story },
  { id: "009a-FB1-MS24", user: "FB1", title: stMS24.title, comparison: true, pkg: s009aFB1MS24 as Package, story: stMS24 as Story },
  { id: "009a-FC1-MS25", user: "FC1", title: stMS25.title, comparison: true, pkg: s009aFC1MS25 as Package, story: stMS25 as Story },
  { id: "009a-FD1-MS26", user: "FD1", title: stMS26.title, comparison: true, pkg: s009aFD1MS26 as Package, story: stMS26 as Story },
];

export function findEntry(id: string) {
  return CATALOG.find(item => item.id === id) ?? null;
}

export function localEntry(pkg: Package, story: Story, photoUrls: Record<string, string> = {}): Entry {
  return {
    id: "local:" + pkg.hash, user: pkg.userLabel || "당신", title: story.title, comparison: false,
    pkg, story, local: true, photoUrls,
  };
}

export function clueLabel(story: Story, id: string) {
  return story.clues?.[id]?.label ?? id;
}

export type MemoryCard = { date?: string; age?: number; place?: string; visual?: string; photoRef?: string; photoUrl?: string };

export function memoryIndex(pkg: Package) {
  const index = new Map<string, MemoryCard>();
  const walk = (blocks: unknown[]) => {
    for (const raw of blocks ?? []) {
      const block = raw as Record<string, unknown>;
      if (Array.isArray(block.caselist)) {
        for (const item of block.caselist as MemoryCard[]) {
          const id = (item as { memoryId?: string }).memoryId;
          if (id) index.set(id, { ...index.get(id), date: item.date, place: item.place });
        }
      }
      const credits = block.credits as { entries?: Array<MemoryCard & { memoryId: string }> } | undefined;
      if (credits?.entries) {
        for (const item of credits.entries) index.set(item.memoryId, { ...index.get(item.memoryId), ...item });
      }
      if (block.choice) for (const option of ((block.choice as { options?: { then?: unknown[] }[] }).options ?? [])) walk(option.then ?? []);
      if (block.if) { walk((block.then as unknown[]) ?? []); walk((block.else as unknown[]) ?? []); }
    }
  };
  for (const chapter of pkg.chapters) for (const beat of chapter.beats ?? []) walk(beat.blocks ?? []);
  for (const part of Object.values(pkg.frame ?? {})) {
    for (const beat of part as { blocks?: unknown[] }[]) walk(beat.blocks ?? []);
  }
  return index;
}
