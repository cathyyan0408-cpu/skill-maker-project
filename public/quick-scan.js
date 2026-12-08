import { sanitize } from "/sanitize.js";

const $ = (id) => document.getElementById(id);
const answerEl = $("answer");
const redactedEl = $("redacted");
const errorEl = $("form-error");
const findBtn = $("find-btn");

// The only copy of the results, held in memory for downloads. Never saved to storage.
let currentSkills = [];

// ---------- Step 1: copy prompt ----------
$("copy-btn").addEventListener("click", async () => {
  const text = $("prompt-text").textContent;
  const label = $("copy-btn").querySelector("span");
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Fallback for browsers that block the clipboard API (e.g. pages opened from file://)
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    document.body.append(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  label.textContent = "Copied!";
  setTimeout(() => (label.textContent = "Copy prompt"), 2000);
});

// ---------- Step 2: memory tabs ----------
document.querySelectorAll(".tab").forEach((tab) =>
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      $(t.getAttribute("aria-controls")).hidden = !on;
    });
  })
);

// ---------- Step 3: paste, preview redaction, submit ----------
const updatePreview = () => (redactedEl.textContent = sanitize(answerEl.value) || "(nothing pasted yet)");
answerEl.addEventListener("input", updatePreview);
updatePreview();

function showError(msg) {
  errorEl.textContent = msg;
  errorEl.hidden = !msg;
}

findBtn.addEventListener("click", async () => {
  const raw = answerEl.value.trim();
  if (raw.length < 20) return showError("Paste your AI's answer into the box first.");
  if (/i can.?t see your past chats/i.test(raw) && raw.length < 120) {
    return showError("Your AI can't see your past chats yet. Turn on memory (step 2), then run the prompt again.");
  }
  showError("");

  const clean = sanitize(raw); // emails, links and long numbers removed before anything leaves the browser
  setView("loading");

  try {
    const res = await fetch("/api/skills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: clean }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");

    // Got the result: delete the user's input from the page.
    clearInput();

    if (!data.skills?.length) {
      setView("steps");
      return showError(data.message || "We couldn't find any repeated habits in that text. Try running the prompt again with memory turned on.");
    }
    renderResults(data.skills);
    setView("results");
  } catch (err) {
    setView("steps");
    showError(err.message === "Failed to fetch" ? "Couldn't reach the server. Is it running?" : err.message);
  }
});

function clearInput() {
  answerEl.value = "";
  updatePreview();
}

function clearEverything() {
  clearInput();
  currentSkills = [];
  $("habit-cards").replaceChildren();
  showError("");
}

$("restart-btn").addEventListener("click", () => {
  clearEverything();
  setView("steps");
});
// Leaving the page also wipes everything (and nothing was ever written to storage).
addEventListener("pagehide", clearEverything);

function setView(view) {
  $("steps").hidden = view !== "steps";
  $("loading").hidden = view !== "loading";
  $("results").hidden = view !== "results";
  scrollTo({ top: 0, behavior: "smooth" });
}

// ---------- Results ----------
function renderResults(skills) {
  currentSkills = skills;
  $("results-title").textContent =
    skills.length === 1 ? "We found 1 skill you need" : `We found ${skills.length} skills you need`;
  $("results-sub").textContent =
    "Each one comes from something you keep asking for, with the details you keep repeating already built in.";

  const tpl = $("habit-card-tpl");
  const container = $("habit-cards");
  container.replaceChildren();

  skills.forEach((skill, i) => {
    const card = tpl.content.firstElementChild.cloneNode(true);
    card.querySelector(".habit-rank").textContent = `#${i + 1} habit`;
    card.querySelector(".habit-freq").textContent = skill.frequency;
    card.querySelector(".habit-title").textContent = skill.title;
    card.querySelector(".habit-summary").textContent = skill.summary;
    fillList(card.querySelector(".habit-examples"), skill.example_requests.map((e) => `“${e}”`));
    fillList(card.querySelector(".habit-details"), skill.remembered_details);

    const md = buildSkillMd(skill);
    card.querySelector(".skill-preview pre").textContent = md;
    card.querySelector(".dl-btn").addEventListener("click", () => downloadSkillZip(skill));

    const list = card.querySelector(".community-list");
    if (skill.community?.length) {
      for (const c of skill.community) {
        const li = document.createElement("li");
        const a = Object.assign(document.createElement("a"), {
          href: c.url, target: "_blank", rel: "noopener noreferrer", textContent: c.name,
        });
        const meta = document.createElement("span");
        meta.className = "community-meta";
        meta.textContent = ` by ${c.author}${c.stars ? ` · ★ ${formatStars(c.stars)}` : ""}`;
        const desc = document.createElement("p");
        desc.textContent = c.description;
        li.append(a, meta, desc);
        list.append(li);
      }
    } else {
      const li = document.createElement("li");
      li.className = "muted small";
      li.innerHTML = 'No close matches right now. <a target="_blank" rel="noopener noreferrer"></a>';
      const a = li.querySelector("a");
      a.href = "https://skillsmp.com/";
      a.textContent = "Browse SkillsMP";
      list.append(li);
    }
    container.append(card);
  });
}

function fillList(ul, items) {
  ul.replaceChildren(...items.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
}

const formatStars = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));

// ---------- SKILL.md + zip ----------
function buildSkillMd(skill) {
  // JSON strings are valid YAML double-quoted scalars, so this escapes safely.
  return [
    "---",
    `name: ${skill.name}`,
    `description: ${JSON.stringify(skill.description.replace(/\s+/g, " ").trim())}`,
    "---",
    "",
    `# ${skill.title}`,
    "",
    skill.instructions.trim(),
    "",
  ].join("\n");
}

function downloadSkillZip(skill) {
  const zip = makeZip([{ path: `${skill.name}/SKILL.md`, data: new TextEncoder().encode(buildSkillMd(skill)) }]);
  const url = URL.createObjectURL(new Blob([zip], { type: "application/zip" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${skill.name}.zip` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Minimal ZIP writer (stored, no compression). Enough for small text skill files.
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function makeZip(files) {
  const enc = new TextEncoder();
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const chunks = [];
  const central = [];
  let offset = 0;

  for (const f of files) {
    const name = enc.encode(f.path);
    const crc = crc32(f.data);
    const size = f.data.length;

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);       // version needed
    local.setUint16(6, 0x0800, true);   // UTF-8 names
    local.setUint16(8, 0, true);        // stored
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, size, true);
    local.setUint32(22, size, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    chunks.push(new Uint8Array(local.buffer), name, f.data);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true);
    cd.setUint16(12, dosTime, true);
    cd.setUint16(14, dosDate, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, size, true);
    cd.setUint32(24, size, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name);

    offset += 30 + name.length + size;
  }

  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);

  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)]);
}
