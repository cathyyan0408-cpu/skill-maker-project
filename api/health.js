// Temporary diagnostic: reports whether the Claude API key reached this deployment.
// Never returns the key or any part of it. Remove this file once the site works.

export default function handler(req, res) {
  const k = process.env.ANTHROPIC_API_KEY;
  const key =
    k === undefined
      ? "missing"
      : k.trim() === ""
        ? "empty"
        : {
            present: true,
            startsWithSkAnt: k.trim().replace(/^["']/, "").startsWith("sk-ant-"),
            hasSpacesOrQuotesAroundIt: /^[\s"']|[\s"']$/.test(k),
            includesVariableName: k.includes("ANTHROPIC_API_KEY") || k.includes("="),
          };

  // Names only (never values) of variables that look like a misnamed key.
  const similarNames = Object.keys(process.env).filter(
    (n) => n !== "ANTHROPIC_API_KEY" && /anthropic|claude|api.?key/i.test(n)
  );

  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ vercelEnvironment: process.env.VERCEL_ENV ?? "unknown", ANTHROPIC_API_KEY: key, similarNames });
}
