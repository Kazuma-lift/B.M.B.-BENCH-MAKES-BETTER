import { createServer as createHttpServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.env.PORT || 8766);
const useHttps = process.argv.includes("--https");
const hostFlag = process.argv.indexOf("--host");
const host = hostFlag >= 0 ? process.argv[hostFlag + 1] : "127.0.0.1";

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
};

function filePathFromUrl(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const full = normalize(join(root, relative));
  if (full !== root && !full.startsWith(root.endsWith(sep) ? root : root + sep)) return null;
  return full;
}

async function handler(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  const full = filePathFromUrl(url.pathname);
  if (!full) {
    response.writeHead(400);
    response.end("bad path");
    return;
  }
  try {
    const info = await stat(full);
    if (!info.isFile()) throw new Error("not a file");
    const body = await readFile(full);
    response.writeHead(200, { "Content-Type": CONTENT_TYPES[extname(full)] || "application/octet-stream" });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end("not found");
  }
}

async function listen(server) {
  await new Promise((resolve) => {
    server.listen(port, host, resolve);
  });
  console.log(`${useHttps ? "https" : "http"}://${host}:${port}/`);
}

if (useHttps) {
  const key = await readFile(new URL("./key.pem", import.meta.url));
  const cert = await readFile(new URL("./cert.pem", import.meta.url));
  await listen(createHttpsServer({ key, cert }, handler));
} else {
  await listen(createHttpServer(handler));
}
