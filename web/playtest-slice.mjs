import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const commonFiles = ["index.html", "screen.css", "player.mjs", "audio.mjs", "story.mjs"];
const slices = [
  { root: fileURLToPath(new URL("../poc/phase1b/013b/slice/", import.meta.url)), mount: "/playtest/013b", files: commonFiles },
  { root: fileURLToPath(new URL("../poc/phase1b/013bf/", import.meta.url)), mount: "/playtest/013bf", files: [...commonFiles, "dialogue.mjs", "interactions.mjs"], assets: new Set([
    "core-photo.png", "core-painting.png", "photo-slide.jpg", "painting-slide.jpg", "family-panels.png",
    "park-pan.jpg", "camera-front.jpg", "wall-frame.jpg", "child-poses.jpg", "family-portraits.jpg", "album-sheet.png", "moon-sheet.png", "cast-sheet.png",
    "timer-strip.png", "table.webp", "studio.webp", "hall.webp", "reverse.webp", "drawing.svg", "iris.svg",
  ]) },
];
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".wav": "audio/wav",
};
const audioNames = new Set(["bell", "ending", "hall", "home", "imagined", "memory", "paper", "park", "shutter", "studio-shutter", "studio"]);
const supportedArt = new Set([".svg", ".png", ".jpg", ".jpeg", ".webp"]);

function runtimeFile(slice, rel) {
  if (slice.files.includes(rel)) return true;
  const [, asset] = /^assets\/([^/]+)$/.exec(rel) ?? [];
  if (asset) return slice.assets ? slice.assets.has(asset) : supportedArt.has(extname(asset));
  const [, audio] = /^assets\/audio\/([a-z-]+)\.wav$/.exec(rel) ?? [];
  return audioNames.has(audio);
}

export function previewIncludesPlaytests(env = process.env) {
  return env.VERCEL_ENV === "preview" && env.NOWHERE_013BF_PREVIEW === "1";
}

export function previewIncludesEpisode(env = process.env) {
  return env.VERCEL_ENV === "preview" && env.NOWHERE_013SF_PREVIEW === "1";
}

export function copyPlaytestRuntime(destination, enabled) {
  if (!enabled) return;
  for (const slice of slices) {
    const folders = ["assets", "assets/audio"];
    const files = [...slice.files, ...folders.flatMap(folder =>
      readdirSync(join(slice.root, folder), { withFileTypes: true }).filter(item => item.isFile()).map(item => `${folder}/${item.name}`))];
    for (const rel of files.filter(file => runtimeFile(slice, file))) {
      const target = join(destination, slice.mount, rel);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(slice.root, rel), target);
    }
  }
}

function inside(root, file) {
  const base = normalize(root);
  const target = normalize(file);
  return target === base || target.startsWith(base.endsWith(sep) ? base : base + sep);
}

function sliceMiddleware(req, res, next) {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const slice = slices.find(item => url.pathname === item.mount || url.pathname.startsWith(`${item.mount}/`));
  if (!slice) return next();
  const { root: sliceRoot, mount } = slice;
  if (url.pathname === mount) {
    res.statusCode = 302;
    res.setHeader("Location", `${mount}/${url.search}`);
    res.end();
    return;
  }
  let rel;
  try { rel = decodeURIComponent(url.pathname.slice(mount.length + 1)); }
  catch { res.statusCode = 400; res.end(); return; }
  if (!rel || rel.endsWith("/")) rel += "index.html";
  if (rel.includes("\0")) {
    res.statusCode = 400;
    res.end();
    return;
  }
  const file = join(sliceRoot, rel);
  if (!runtimeFile(slice, rel) || !inside(sliceRoot, file) || !existsSync(file) || !statSync(file).isFile()) {
    res.statusCode = 404;
    res.end();
    return;
  }
  res.statusCode = 200;
  res.setHeader("Content-Type", types[extname(file)] ?? "application/octet-stream");
  res.setHeader("Cache-Control", "no-cache");
  createReadStream(file).pipe(res);
}

export function playtestSlice() {
  let outDir;
  let enabled;
  return {
    name: "nowhere-playtest-slice",
    configureServer(server) {
      server.middlewares.use(sliceMiddleware);
    },
    config(_, { command }) {
      enabled = command === "build" && previewIncludesPlaytests();
      return { define: { "import.meta.env.NOWHERE_PLAYTEST": JSON.stringify(enabled || command === "serve") } };
    },
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      copyPlaytestRuntime(outDir, enabled);
      if (previewIncludesEpisode() && existsSync(join(outDir, "index.html"))) {
        const entry = join(outDir, "playtest/013sf/index.html");
        mkdirSync(dirname(entry), { recursive: true });
        copyFileSync(join(outDir, "index.html"), entry);
      }
    },
  };
}
