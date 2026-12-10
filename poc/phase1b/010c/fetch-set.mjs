// Download a fixed Commons rendition set. Search category is provenance, not the label.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../web/.cache/010c/images/", import.meta.url));
mkdirSync(root, { recursive: true });
const extra = process.argv.includes("--more");
const categories = extra ? [
  "Streets", "Railway stations", "Living rooms", "Rainfall", "Snowy landscapes",
  "Playgrounds", "Cafeterias", "Kitchens", "Graduation ceremonies", "Markets in South Korea",
] : [
  "Libraries", "Cafés", "Restaurants", "City streets", "Parks", "Beaches", "Offices",
  "Classrooms", "School playgrounds", "Buses", "Train stations", "Markets",
  "Convenience stores", "Domestic interiors", "Birthday parties", "Snow", "Rain",
  "Night photography", "Food", "Computer screenshots", "Black and white photographs",
  "Streets in Seoul",
];
const sourcePath = fileURLToPath(new URL("./sources.json", import.meta.url));
const allowed = /^(cc-zero|cc0|pd|public-domain|cc-by($|-)|cc-by-sa($|-))/i;
const rows = [];
const seen = new Set();
if (extra && existsSync(sourcePath)) {
  for (const row of JSON.parse(readFileSync(sourcePath, "utf8"))) {
    rows.push(row);
    seen.add(row.title);
  }
}

function splitOf(title) {
  const digest = createHash("sha256").update(title).digest("hex");
  return Number.parseInt(digest.slice(0, 2), 16) < 64 ? "holdout" : "dev";
}

for (const category of categories) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("generator", "categorymembers");
  url.searchParams.set("gcmtitle", `Category:${category}`);
  url.searchParams.set("gcmtype", "file");
  url.searchParams.set("gcmlimit", "12");
  url.searchParams.set("prop", "imageinfo");
  url.searchParams.set("iiprop", "url|size|mime|extmetadata");
  url.searchParams.set("iiurlwidth", "1280");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");
  const response = await fetch(url, { headers: { "User-Agent": "NOWHERE-010C-eval/0.1 (local research; contact local dev)" } });
  if (!response.ok) throw new Error(`${category} ${response.status}`);
  const body = await response.json();
  const pages = Object.values(body.query?.pages ?? {});
  let kept = 0;
  for (const page of pages) {
    if (kept >= 6) break;
    const info = page.imageinfo?.[0];
    const meta = info?.extmetadata ?? {};
    const license = String(meta.LicenseShortName?.value ?? "");
    const mime = info?.mime ?? "";
    const thumb = info?.thumburl;
    if (!thumb || !mime.startsWith("image/jpeg") && !mime.startsWith("image/png")) continue;
    if (!allowed.test(license.toLowerCase().replaceAll(" ", "-"))) continue;
    const title = String(page.title).replace(/^File:/, "");
    if (seen.has(title)) continue;
    seen.add(title);
    const id = createHash("sha256").update(title).digest("hex").slice(0, 16);
    const file = await fetch(thumb, { headers: { "User-Agent": "NOWHERE-010C-eval/0.1 (local research; contact local dev)" } });
    if (!file.ok) continue;
    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.length < 8000) continue;
    const ext = mime.includes("png") ? "png" : "jpg";
    writeFileSync(join(root, `${id}.${ext}`), bytes);
    rows.push({
      id, file: `${id}.${ext}`, title, category, split: splitOf(title),
      sourceUrl: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
      thumbUrl: thumb, license, author: String(meta.Artist?.value ?? "").replace(/<[^>]+>/g, "").slice(0, 180),
      width: info.thumbwidth ?? null, height: info.thumbheight ?? null,
    });
    kept += 1;
  }
  console.log(`${category}: ${kept}`);
}
writeFileSync(sourcePath, JSON.stringify(rows, null, 2));
console.log(`files ${rows.length}`);
