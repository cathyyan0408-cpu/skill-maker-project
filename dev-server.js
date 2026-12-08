// Local development server (npm start): serves public/ and POST /api/skills.
// On Vercel this file isn't used: public/ is served as static files and
// api/skills.js handles the API. Both share lib/skills.js.

import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { processSkillsRequest } from "./lib/skills.js";

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "public");
const MAX_BODY_BYTES = 200_000;

async function handleSkills(req, res) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > MAX_BODY_BYTES) return sendJson(res, 413, { error: "That text is too long." });
  }
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return sendJson(res, 400, { error: "Bad request." });
  }
  const { status, body } = await processSkillsRequest(payload);
  sendJson(res, status, body);
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

async function serveStatic(req, res) {
  let urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (urlPath.endsWith("/")) urlPath += "index.html";
  const filePath = path.normalize(path.join(PUBLIC_DIR, urlPath));
  if (!filePath.startsWith(PUBLIC_DIR)) return send(res, 403, "Forbidden");
  try {
    const data = await readFile(filePath);
    res.writeHead(200, { "Content-Type": TYPES[path.extname(filePath)] || "application/octet-stream" });
    res.end(data);
  } catch {
    send(res, 404, "Not found");
  }
}

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}
function send(res, status, text) {
  res.writeHead(status, { "Content-Type": "text/plain" });
  res.end(text);
}

http
  .createServer((req, res) => {
    if (req.method === "POST" && req.url === "/api/skills") return handleSkills(req, res);
    if (req.method === "GET") return serveStatic(req, res);
    send(res, 405, "Method not allowed");
  })
  .listen(PORT, () => {
    console.log(`Skill Maker running at http://localhost:${PORT}`);
    if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
      console.warn(
        "Warning: ANTHROPIC_API_KEY is not set. \"Find my skills\" will fail until you add it to .env and restart."
      );
    }
  });
