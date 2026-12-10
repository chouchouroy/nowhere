import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const context = await chromium.launchPersistentContext(join(tmpdir(), "nowhere-siglip-probe"), { executablePath: edge, headless: true });
const page = await context.newPage();
await page.goto("http://127.0.0.1:5173/");
const file = JSON.parse(readFileSync(join(root, "poc/phase1b/010c/sources.json"), "utf8"))[5];
const bytes = [...readFileSync(join(root, "web/.cache/010c/images", file.file))];
const result = await page.evaluate(async bytes => {
  const { probeSiglip } = await import("/src/dev-eval.ts");
  return probeSiglip(bytes);
}, bytes);
console.log(JSON.stringify(result).slice(0, 2000));
await context.close();
