// Vercel serverless function for POST /api/skills. Shares its logic with the local server.
import { processSkillsRequest } from "../lib/skills.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  // Vercel parses JSON bodies when the request sends Content-Type: application/json.
  let payload = req.body;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch {
      return res.status(400).json({ error: "Bad request." });
    }
  }

  const { status, body } = await processSkillsRequest(payload);
  return res.status(status).json(body);
}
