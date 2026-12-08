// Removes emails, links and numbers from text before it leaves the browser.
// The server imports this same file and runs it again as a second line of defense.
//
// Numbers: any run of 4+ digits (phone, account, card, ID numbers) and anything
// phone-shaped is removed. Kept on purpose:
//   - short numbers of 1-3 digits, because habit counts ("5+ times") are what we analyze
//   - years (1900-2099, and ranges like 2026-2027), unless they sit inside a phone-shaped run
//   - money amounts ($25.50, $1,500, €40, 200 USD, 50 dollars)

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const URL_WITH_SCHEME = /\b(?:https?:\/\/|ftp:\/\/|www\.)[^\s<>"')\]]+/gi;
const BARE_DOMAIN =
  /\b(?:[a-z0-9-]+\.)+(?:com|org|net|io|ai|co|edu|gov|app|dev|me|us|uk|ca|de|info|biz|xyz|ly|gg|so|tv)\b(?:\/[^\s<>"')\]]*)?/gi;
const PHONE_LIKE = /(?:\+?\d[\d\s().-]{6,}\d)/g;
const LONG_DIGITS = /\d[\d,._-]{3,}\d|\d{4,}/g;

const CURRENCY = new RegExp(
  [
    // symbol first: $25.50, $1,500, € 40, $2.5m
    String.raw`[$€£¥]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|mm|bn|million|billion)\b)?`,
    // amount first: 200 USD, 1,500 dollars, 50k euros
    String.raw`\b\d[\d,]*(?:\.\d+)?\s?(?:k\s?)?(?:usd|eur|gbp|cad|rmb|cny|jpy|dollars?|euros?|pounds?|bucks|yuan)\b`,
  ].join("|"),
  "gi"
);
// A year (or year range) that is not glued to other digits, so "555-2025" in a phone number is not kept.
const YEAR = /(?<![\d+][\s().\-]?)\b(?:19|20)\d{2}(?:\s?[–-]\s?(?:19|20)?\d{2})?\b(?![\s().\-]?\d)/g;

export function sanitize(text) {
  let out = String(text ?? "")
    .replace(EMAIL, "[email removed]")
    .replace(URL_WITH_SCHEME, "[link removed]")
    .replace(BARE_DOMAIN, "[link removed]");

  // Set years and money aside so the number rules below can't touch them.
  const kept = [];
  const hold = (m) => `${toLetters(kept.push(m) - 1)}`;
  out = out.replace(CURRENCY, hold).replace(YEAR, hold);

  out = out
    .replace(PHONE_LIKE, (m) => (m.replace(/\D/g, "").length >= 4 ? "[number removed]" : m))
    .replace(LONG_DIGITS, "[number removed]");

  return out.replace(/([a-z]+)/g, (_, k) => kept[fromLetters(k)]);
}

// Placeholder indexes are letters, not digits, so the number rules never see them.
function toLetters(n) {
  let s = "";
  do { s = String.fromCharCode(97 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return s;
}
function fromLetters(s) {
  let n = 0;
  for (const c of s) n = n * 26 + (c.charCodeAt(0) - 96);
  return n - 1;
}
