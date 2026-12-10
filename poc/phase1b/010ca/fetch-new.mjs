// A separate confirmation set. Categories are provenance, not labels.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const imageRoot = fileURLToPath(new URL("../../../web/.cache/010ca/images/", import.meta.url));
mkdirSync(imageRoot, { recursive: true });
const prior = JSON.parse(readFileSync(fileURLToPath(new URL("../010c/sources.json", import.meta.url)), "utf8"));
const seen = new Set(prior.map(row => row.title));
const categories = [
  "People of South Korea",
  "Wedding ceremonies",
  "Birthday parties",
  "School children",
  "Night in Seoul",
  "Apartment buildings",
  "Food of Korea",
  "Hiking",
  "Subway stations in South Korea",
  "Family portraits",
  "Blurred photographs",
  "Rain in South Korea",
  "Traditional markets",
  "Screenshots",
  "Playgrounds",
];
const allowed = /^(cc-zero|cc0|pd|public-domain|cc-by($|-)|cc-by-sa($|-))/i;
const rows = [];

for (const category of categories) {
  if (rows.length >= 48) break;
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("generator", "categorymembers");
  url.searchParams.set("gcmtitle", `Category:${category}`);
  url.searchParams.set("gcmtype", "file");
  url.searchParams.set("gcmlimit", "16");
  url.searchParams.set("prop", "imageinfo");
  url.searchParams.set("iiprop", "url|size|mime|extmetadata");
  url.searchParams.set("iiurlwidth", "1280");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");
  const response = await fetch(url, { headers: { "User-Agent": "NOWHERE-010CA-eval/0.1 (local research)" } });
  if (!response.ok) {
    console.log(`${category}: http ${response.status}`);
    continue;
  }
  const body = await response.json();
  const pages = Object.values(body.query?.pages ?? {});
  let kept = 0;
  for (const page of pages) {
    if (kept >= 4 || rows.length >= 48) break;
    const info = page.imageinfo?.[0];
    const meta = info?.extmetadata ?? {};
    const license = String(meta.LicenseShortName?.value ?? "");
    const mime = String(info?.mime ?? "");
    const thumb = info?.thumburl;
    const image = mime.startsWith("image/jpeg") || mime.startsWith("image/png");
    if (!thumb || !image) continue;
    if (!allowed.test(license.toLowerCase().replaceAll(" ", "-"))) continue;
    const title = String(page.title).replace(/^File:/, "");
    if (seen.has(title)) continue;
    seen.add(title);
    const id = createHash("sha256").update(title).digest("hex").slice(0, 16);
    const file = await fetch(thumb, { headers: { "User-Agent": "NOWHERE-010CA-eval/0.1 (local research)" } });
    if (!file.ok) continue;
    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.length < 8000) continue;
    const ext = mime.includes("png") ? "png" : "jpg";
    writeFileSync(join(imageRoot, `${id}.${ext}`), bytes);
    rows.push({
      id,
      file: `${id}.${ext}`,
      title,
      category,
      sourceUrl: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
      thumbUrl: thumb,
      license,
      author: String(meta.Artist?.value ?? "").replace(/<[^>]+>/g, "").slice(0, 180),
      width: info.thumbwidth ?? null,
      height: info.thumbheight ?? null,
    });
    kept += 1;
  }
  console.log(`${category}: ${kept}`);
}
writeFileSync(fileURLToPath(new URL("./sources.json", import.meta.url)), JSON.stringify(rows, null, 2));
console.log("files", rows.length);
