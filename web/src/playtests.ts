export type PlaytestLink = {
  id: string;
  title: string;
  note: string;
  href: string;
};

// Dev-only prototypes. Add a link here to show another slice on the ?dev library screen.
export const PLAYTESTS: PlaytestLink[] = [
  {
    id: "013bf",
    title: "사진의 반대편 — 완결편",
    note: "완결편 · 사진과 그림을 직접 살펴보기",
    href: "/playtest/013bf/",
  },
  {
    id: "013b-a",
    title: "사진의 반대편 — A 시안",
    note: "같은 대본 · 사전 제작 회화 배경",
    href: "/playtest/013b/?version=A",
  },
  {
    id: "013b-b",
    title: "사진의 반대편 — B 시안",
    note: "같은 대본 · T0 기준선",
    href: "/playtest/013b/?version=B",
  },
];
