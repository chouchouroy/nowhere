import ms01 from "../../poc/phase1b/005/library/stories/MS01.json?raw";
import ms02 from "../../poc/phase1b/005/library/stories/MS02.json?raw";
import ms03 from "../../poc/phase1b/005/library/stories/MS03.json?raw";
import ms04 from "../../poc/phase1b/005/library/stories/MS04.json?raw";
import ms05 from "../../poc/phase1b/005/library/stories/MS05.json?raw";
import ms06 from "../../poc/phase1b/005/library/stories/MS06.json?raw";
import ms07 from "../../poc/phase1b/005/library/stories/MS07.json?raw";
import ms08 from "../../poc/phase1b/005/library/stories/MS08.json?raw";
import ms09 from "../../poc/phase1b/005/library/stories/MS09.json?raw";
import ms10 from "../../poc/phase1b/005/library/stories/MS10.json?raw";
import v01 from "../../poc/phase1b/005/library/variants/MS01.json?raw";
import v04 from "../../poc/phase1b/005/library/variants/MS04.json?raw";
import v07 from "../../poc/phase1b/005/library/variants/MS07.json?raw";
import ms11 from "../../poc/phase1b/005/library/stories/MS11.json?raw";
import ms12 from "../../poc/phase1b/005/library/stories/MS12.json?raw";
import ms13 from "../../poc/phase1b/005/library/stories/MS13.json?raw";
import ms14 from "../../poc/phase1b/005/library/stories/MS14.json?raw";
import ms15 from "../../poc/phase1b/005/library/stories/MS15.json?raw";
import ms16 from "../../poc/phase1b/005/library/stories/MS16.json?raw";
import ms17 from "../../poc/phase1b/005/library/stories/MS17.json?raw";
import ms18 from "../../poc/phase1b/005/library/stories/MS18.json?raw";
import ms19 from "../../poc/phase1b/005/library/stories/MS19.json?raw";
import ms20 from "../../poc/phase1b/005/library/stories/MS20.json?raw";
import ms21 from "../../poc/phase1b/005/library/stories/MS21.json?raw";
import ms22 from "../../poc/phase1b/005/library/stories/MS22.json?raw";
import v11 from "../../poc/phase1b/005/library/variants/MS11.json?raw";
import v12 from "../../poc/phase1b/005/library/variants/MS12.json?raw";
import v13 from "../../poc/phase1b/005/library/variants/MS13.json?raw";
import v14 from "../../poc/phase1b/005/library/variants/MS14.json?raw";
import v15 from "../../poc/phase1b/005/library/variants/MS15.json?raw";
import v16 from "../../poc/phase1b/005/library/variants/MS16.json?raw";
import v17 from "../../poc/phase1b/005/library/variants/MS17.json?raw";
import v18 from "../../poc/phase1b/005/library/variants/MS18.json?raw";
import v19 from "../../poc/phase1b/005/library/variants/MS19.json?raw";
import v20 from "../../poc/phase1b/005/library/variants/MS20.json?raw";
import v21 from "../../poc/phase1b/005/library/variants/MS21.json?raw";
import v22 from "../../poc/phase1b/005/library/variants/MS22.json?raw";
import ms23 from "../../poc/phase1b/005/library/stories/MS23.json?raw";
import v23 from "../../poc/phase1b/005/library/variants/MS23.json?raw";
import ms24 from "../../poc/phase1b/005/library/stories/MS24.json?raw";
import v24 from "../../poc/phase1b/005/library/variants/MS24.json?raw";
import ms25 from "../../poc/phase1b/005/library/stories/MS25.json?raw";
import v25 from "../../poc/phase1b/005/library/variants/MS25.json?raw";
import ms26 from "../../poc/phase1b/005/library/stories/MS26.json?raw";
import v26 from "../../poc/phase1b/005/library/variants/MS26.json?raw";
import { libraryFromSources } from "../../poc/phase1b/005/engine/content.mjs";

const text = (value: string) => value.replace(/\r\n/g, "\n");

export const library = libraryFromSources([
  ["stories/MS01.json", ms01], ["stories/MS02.json", ms02], ["stories/MS03.json", ms03],
  ["stories/MS04.json", ms04], ["stories/MS05.json", ms05], ["stories/MS06.json", ms06],
  ["stories/MS07.json", ms07], ["stories/MS08.json", ms08], ["stories/MS09.json", ms09],
  ["stories/MS10.json", ms10],
  ["variants/MS01.json", v01], ["variants/MS04.json", v04], ["variants/MS07.json", v07],
  // NOWHERE-009. MS20 is held: it is bundled but never recommended or assembled outside a test fixture.
  ["stories/MS11.json", ms11], ["variants/MS11.json", v11],
  ["stories/MS12.json", ms12], ["variants/MS12.json", v12],
  ["stories/MS13.json", ms13], ["variants/MS13.json", v13],
  ["stories/MS14.json", ms14], ["variants/MS14.json", v14],
  ["stories/MS15.json", ms15], ["variants/MS15.json", v15],
  ["stories/MS16.json", ms16], ["variants/MS16.json", v16],
  ["stories/MS17.json", ms17], ["variants/MS17.json", v17],
  ["stories/MS18.json", ms18], ["variants/MS18.json", v18],
  ["stories/MS19.json", ms19], ["variants/MS19.json", v19],
  ["stories/MS20.json", ms20], ["variants/MS20.json", v20],
  ["stories/MS21.json", ms21], ["variants/MS21.json", v21],
  ["stories/MS22.json", ms22], ["variants/MS22.json", v22],
  // NOWHERE-009-A flagships. Each supersedes older works only when it can itself be assembled.
  ["stories/MS23.json", ms23], ["variants/MS23.json", v23],
  ["stories/MS24.json", ms24], ["variants/MS24.json", v24],
  ["stories/MS25.json", ms25], ["variants/MS25.json", v25],
  ["stories/MS26.json", ms26], ["variants/MS26.json", v26],
].map(([path, source]) => ({ path, text: text(source) })));
