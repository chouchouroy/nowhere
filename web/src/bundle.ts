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
import { libraryFromSources } from "../../poc/phase1b/005/engine/content.mjs";

const text = (value: string) => value.replace(/\r\n/g, "\n");

export const library = libraryFromSources([
  ["stories/MS01.json", ms01], ["stories/MS02.json", ms02], ["stories/MS03.json", ms03],
  ["stories/MS04.json", ms04], ["stories/MS05.json", ms05], ["stories/MS06.json", ms06],
  ["stories/MS07.json", ms07], ["stories/MS08.json", ms08], ["stories/MS09.json", ms09],
  ["stories/MS10.json", ms10],
  ["variants/MS01.json", v01], ["variants/MS04.json", v04], ["variants/MS07.json", v07],
].map(([path, source]) => ({ path, text: text(source) })));
