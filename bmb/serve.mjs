import { createServer as createHttpServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createReadout } from "./js/readout.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const port = Number(process.env.PORT || 8767);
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

function readEnvFile(text) {
  const values = {};
  text.split("\n").forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) return;
    const index = trimmed.indexOf("=");
    values[trimmed.slice(0, index).trim()] = trimmed.slice(index + 1).trim();
  });
  return values;
}

async function loadLocalEnv() {
  try {
    const text = await readFile(new URL("./.env", import.meta.url), "utf8");
    return readEnvFile(text);
  } catch {
    return {};
  }
}

const localEnv = await loadLocalEnv();
const apiKey = process.env.GEMINI_API_KEY || localEnv.GEMINI_API_KEY || "";
const model = process.env.GEMINI_MODEL || localEnv.GEMINI_MODEL || "gemini-3.5-flash-lite";

function filePathFromUrl(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  let relative = decoded.replace(/^\/+/, "");
  if (relative.endsWith("/")) relative += "index.html";
  const full = normalize(join(root, relative));
  const rootPrefix = root.endsWith(sep) ? root : root + sep;
  if (full !== root && !full.startsWith(rootPrefix)) return null;
  return full;
}

function sendJson(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  if (text.length > 4000) throw new Error("too-large");
  return JSON.parse(text);
}

async function handler(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  if (url.pathname === "/api/readout") {
    if (request.method !== "POST") {
      sendJson(response, 405, { ok: false, reason: "method" });
      return;
    }
    try {
      const result = await createReadout(await readJson(request), { apiKey, model, fetch });
      sendJson(response, result.status, result.body);
    } catch {
      sendJson(response, 400, { ok: false, reason: "request" });
    }
    return;
  }

  if (url.pathname === "/" || url.pathname === "/bmb" || url.pathname === "/phase2" || url.pathname === "/phase2/") {
    response.writeHead(302, { Location: "/bmb/" });
    response.end();
    return;
  }

  let full = filePathFromUrl(url.pathname);
  if (!full) {
    response.writeHead(400);
    response.end("bad path");
    return;
  }
  try {
    const info = await stat(full);
    if (info.isDirectory()) full = join(full, "index.html");
    else if (!info.isFile()) throw new Error("not a file");
    const body = await readFile(full);
    response.writeHead(200, {
      "Content-Type": CONTENT_TYPES[extname(full)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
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
  console.log(`${useHttps ? "https" : "http"}://${host}:${port}/bmb/`);
}

if (useHttps) {
  const key = await readFile(new URL("../phase1/key.pem", import.meta.url));
  const cert = await readFile(new URL("../phase1/cert.pem", import.meta.url));
  await listen(createHttpsServer({ key, cert }, handler));
} else {
  await listen(createHttpServer(handler));
}
