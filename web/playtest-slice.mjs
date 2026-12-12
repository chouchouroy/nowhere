import { cpSync, createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const slices = [
  { root: fileURLToPath(new URL("../poc/phase1b/013b/slice/", import.meta.url)), mount: "/playtest/013b" },
  { root: fileURLToPath(new URL("../poc/phase1b/013bf/", import.meta.url)), mount: "/playtest/013bf" },
];
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".wav": "audio/wav",
};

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
  let rel = decodeURIComponent(url.pathname.slice(mount.length + 1));
  if (!rel || rel.endsWith("/")) rel += "index.html";
  if (rel.includes("\0")) {
    res.statusCode = 400;
    res.end();
    return;
  }
  const file = join(sliceRoot, rel);
  if (!inside(sliceRoot, file) || !existsSync(file) || !statSync(file).isFile()) {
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
  return {
    name: "nowhere-playtest-slice",
    configureServer(server) {
      server.middlewares.use(sliceMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(sliceMiddleware);
    },
    closeBundle() {
      for (const slice of slices) {
        const outDir = fileURLToPath(new URL(`./dist${slice.mount}`, import.meta.url));
        cpSync(slice.root, outDir, { recursive: true });
      }
    },
  };
}
