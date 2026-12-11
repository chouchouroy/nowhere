import { cpSync, createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const sliceRoot = fileURLToPath(new URL("../poc/phase1b/013b/slice/", import.meta.url));
const mount = "/playtest/013b";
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
  if (url.pathname === mount) {
    res.statusCode = 302;
    res.setHeader("Location", `${mount}/${url.search}`);
    res.end();
    return;
  }
  if (url.pathname !== mount && !url.pathname.startsWith(`${mount}/`)) return next();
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
  const outDir = fileURLToPath(new URL("./dist/playtest/013b", import.meta.url));
  return {
    name: "nowhere-playtest-slice",
    configureServer(server) {
      server.middlewares.use(sliceMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(sliceMiddleware);
    },
    closeBundle() {
      cpSync(sliceRoot, outDir, { recursive: true });
    },
  };
}
