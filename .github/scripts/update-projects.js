// Builds GitSkins-style SVG cards from your live GitHub data and updates README.md.
// Runs inside GitHub Actions — no outside card services needed.
const fs = require("fs");
const path = require("path");

const USER = process.env.GH_USER || "channsreypich";
const COUNT = Number(process.env.PROJECT_COUNT || 3);
const TOKEN = process.env.GITHUB_TOKEN;
const README = process.env.README_PATH || "README.md";
const OUT = process.env.ASSETS_DIR || "assets";

// ── colours ──────────────────────────────────────────────
const C = {
  bg: "#0d1b1e", panel: "#10262a", border: "#3d8f80", inner: "#2a6a60",
  title: "#d9fff3", accent: "#7ee8c9", text: "#c9d1d9", muted: "#8aa8a2",
  track: "#24403f", purple: "#8b7cf6", blue: "#5b8def",
};
const FONT = `font-family="'Segoe UI', -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif"`;

// ── data ─────────────────────────────────────────────────
const QUERY = `
query($login: String!) {
  user(login: $login) {
    followers { totalCount }
    pinnedItems(first: 6, types: REPOSITORY) {
      nodes { ... on Repository { name } }
    }
    repositories(first: 100, privacy: PUBLIC, isFork: false, ownerAffiliations: OWNER,
                 orderBy: { field: PUSHED_AT, direction: DESC }) {
      totalCount
      nodes {
        name description stargazerCount isArchived
        primaryLanguage { name color }
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name color } }
        }
      }
    }
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { contributionCount date } }
      }
    }
  }
}`;

async function fetchUser() {
  if (process.env.MOCK_FILE) return JSON.parse(fs.readFileSync(process.env.MOCK_FILE, "utf8"));
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: QUERY, variables: { login: USER } }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data.user;
}

// ── helpers ──────────────────────────────────────────────
const esc = (s) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function wrap(text, max, lines) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const out = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max) {
      out.push(cur.trim());
      cur = w;
      if (out.length === lines) break;
    } else cur += " " + w;
  }
  if (out.length < lines && cur.trim()) out.push(cur.trim());
  if (out.length === lines && words.join(" ").length > out.join(" ").length) {
    out[lines - 1] = out[lines - 1].replace(/.{0,2}$/, "") + "…";
  }
  return out;
}

// Outer frame shared by every card (glow + double border, like GitSkins)
function frame(w, h, body, mark = true) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ${FONT}>
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1c4a45"/><stop offset="0.55" stop-color="#112b2e"/><stop offset="1" stop-color="#22385a"/>
    </linearGradient>
    <radialGradient id="glow1" cx="0.22" cy="0" r="0.45">
      <stop offset="0" stop-color="#5fd3b5" stop-opacity="0.35"/><stop offset="1" stop-color="#5fd3b5" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="0.95" cy="1" r="0.4">
      <stop offset="0" stop-color="#6b7fd6" stop-opacity="0.35"/><stop offset="1" stop-color="#6b7fd6" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="24" fill="url(#bg)" stroke="${C.border}" stroke-width="1.5"/>
  <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="24" fill="url(#glow1)"/>
  <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="24" fill="url(#glow2)"/>
${body}
  ${mark ? `<text x="${w - 20}" y="${h - 12}" text-anchor="end" font-size="11" font-weight="600" fill="${C.muted}" opacity="0.8">@${esc(USER)}</text>` : ""}
</svg>`;
}

const panel = (x, y, w, h, r = 18) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${C.panel}" fill-opacity="0.75" stroke="${C.inner}" stroke-width="1.2"/>`;

// ── cards ────────────────────────────────────────────────
function highlightsCard({ topLang, repoCount, featured, stars, activeDays }) {
  const W = 840, H = 200, tw = 248, gap = 16, x0 = 28, y0 = 62, th = 100;
  const tiles = [
    [topLang, `${repoCount} public repositories`, C.accent],
    [featured, "Featured project", "#5fc6d3"],
    ["Impact", `${stars} stars · ${activeDays} active days`, C.blue],
  ];
  const body = tiles
    .map(([t, s, bar], i) => {
      const x = x0 + i * (tw + gap);
      const title = t.length > 22 ? t.slice(0, 21) + "…" : t;
      return `  ${panel(x, y0, tw, th)}
  <rect x="${x}" y="${y0 + 22}" width="4" height="${th - 44}" rx="2" fill="${bar}"/>
  <text x="${x + 24}" y="${y0 + 44}" font-size="19" font-weight="800" fill="${C.title}">${esc(title)}</text>
  <text x="${x + 24}" y="${y0 + 72}" font-size="14" fill="${C.accent}">${esc(s)}</text>`;
    })
    .join("\n");
  return frame(W, H, `  <text x="30" y="42" font-size="13" font-weight="800" letter-spacing="5" fill="${C.accent}">HIGHLIGHTS</text>\n${body}`);
}

function projectCard(repo) {
  const W = 300, H = 160;
  const lines = wrap(repo.description || "A project built and shared in public.", 32, 2);
  const lang = repo.primaryLanguage;
  const name = repo.name.length > 22 ? repo.name.slice(0, 21) + "…" : repo.name;
  const body = `  ${panel(12, 12, W - 24, H - 24, 16)}
  <text x="30" y="50" font-size="19" font-weight="800" fill="${C.title}">${esc(name)}</text>
${lines.map((l, i) => `  <text x="30" y="${78 + i * 19}" font-size="13.5" fill="${C.text}">${esc(l)}</text>`).join("\n")}
  ${lang ? `<circle cx="35" cy="${H - 35}" r="5" fill="${lang.color || C.accent}"/>
  <text x="47" y="${H - 30}" font-size="13" fill="${C.muted}">${esc(lang.name)}</text>` : ""}
  <text x="${lang ? 150 : 30}" y="${H - 30}" font-size="13" fill="${C.muted}">★ ${repo.stargazerCount}</text>`;
  return frame(W, H, body, false);
}

function signalCard({ stars, contributions, repos, followers }) {
  const W = 840, H = 230, tw = 182, gap = 14, x0 = 28, y0 = 92;
  const items = [
    ["Stars", stars, C.accent, 50],
    ["Contributions", contributions, C.purple, 500],
    ["Repos", repos, C.blue, 100],
    ["Followers", followers, "#5fc6d3", 50],
  ];
  const body = items
    .map(([label, val, color, max], i) => {
      const x = x0 + i * (tw + gap);
      const fill = Math.max(8, Math.min(1, val / max) * (tw - 44));
      return `  ${panel(x, y0, tw, 110)}
  <text x="${x + 22}" y="${y0 + 30}" font-size="13" font-weight="700" letter-spacing="1.5" fill="${C.accent}">${label}</text>
  <text x="${x + 22}" y="${y0 + 72}" font-size="38" font-weight="800" fill="${color}">${val}</text>
  <rect x="${x + 22}" y="${y0 + 86}" width="${tw - 44}" height="6" rx="3" fill="${C.track}"/>
  <rect x="${x + 22}" y="${y0 + 86}" width="${fill}" height="6" rx="3" fill="${color}"/>`;
    })
    .join("\n");
  return frame(W, H, `  <text x="30" y="52" font-size="28" font-weight="800" fill="${C.title}">Profile Signal</text>
  <text x="32" y="76" font-size="13" font-weight="600" letter-spacing="1.5" fill="${C.accent}">Live GitHub stats, refreshed daily</text>
  <circle cx="810" cy="30" r="5" fill="${C.accent}"/>
${body}`);
}

function stackCard(langs) {
  const W = 840, rowH = 36, H = 110 + langs.length * rowH;
  const barX = 300, barW = 500;
  const rows = langs
    .map((l, i) => {
      const y = 104 + i * rowH;
      return `  <circle cx="40" cy="${y - 5}" r="6" fill="${l.color}"/>
  <text x="56" y="${y}" font-size="16" font-weight="700" fill="${C.title}">${esc(l.name)}</text>
  <text x="250" y="${y}" text-anchor="end" font-size="15" font-weight="700" fill="${l.color}">${l.pct}%</text>
  <rect x="${barX}" y="${y - 10}" width="${barW}" height="9" rx="4.5" fill="${C.track}"/>
  <rect x="${barX}" y="${y - 10}" width="${Math.max(6, (l.pct / 100) * barW)}" height="9" rx="4.5" fill="${l.color}"/>`;
    })
    .join("\n");
  return frame(W, H, `  <text x="30" y="50" font-size="28" font-weight="800" fill="${C.title}">Language Stack</text>
  <text x="32" y="74" font-size="13" font-weight="600" letter-spacing="1.5" fill="${C.accent}">Code-weighted across public repositories</text>
  <text x="810" y="50" text-anchor="end" font-size="15" font-weight="700" fill="${C.accent}">&gt; stack.scan _</text>
${rows}`);
}

function activityCard(weeks, total) {
  const cell = 12, gap = 3, x0 = 28, y0 = 92;
  const W = Math.max(840, x0 * 2 + weeks.length * (cell + gap) - gap);
  const H = y0 + 7 * (cell + gap) + 36;
  const shades = ["#1d3436", "#2b6b60", "#3f9583", "#5bbfa6", "#7ee8c9"];
  const level = (n) => (n === 0 ? 0 : n < 2 ? 1 : n < 4 ? 2 : n < 7 ? 3 : 4);
  const cells = weeks
    .map((w, wi) =>
      w.contributionDays
        .map((d) => {
          const dow = new Date(d.date + "T00:00:00Z").getUTCDay();
          return `<rect x="${x0 + wi * (cell + gap)}" y="${y0 + dow * (cell + gap)}" width="${cell}" height="${cell}" rx="2.5" fill="${shades[level(d.contributionCount)]}"><title>${d.date}: ${d.contributionCount}</title></rect>`;
        })
        .join("")
    )
    .join("\n  ");
  const legend = shades
    .map((s, i) => `<rect x="${W - 150 + i * 17}" y="40" width="12" height="12" rx="2.5" fill="${s}"/>`)
    .join("");
  return frame(W, H, `  <text x="30" y="50" font-size="28" font-weight="800" fill="${C.title}">Contribution Activity</text>
  <text x="32" y="74" font-size="13" font-weight="600" letter-spacing="1" fill="${C.accent}">${total} contributions in the last year</text>
  <text x="${W - 158}" y="51" text-anchor="end" font-size="12" fill="${C.text}">Less</text>${legend}
  <text x="${W - 60}" y="51" font-size="12" fill="${C.text}">More</text>
  ${cells}`);
}

function heroCard({ avatar, tags }) {
  const W = 840, H = 250;
  const pills = tags
    .map((t, i) => `<rect x="${36 + i * 118}" y="180" width="106" height="32" rx="16" fill="${C.panel}" stroke="${C.border}" stroke-width="1.2"/>
  <text x="${36 + i * 118 + 53}" y="201" text-anchor="middle" font-size="14" font-weight="700" fill="${C.title}">${esc(t)}</text>`)
    .join("\n  ");
  const img = avatar
    ? `<clipPath id="av"><circle cx="110" cy="96" r="62"/></clipPath>
  <image href="${avatar}" x="48" y="34" width="124" height="124" clip-path="url(#av)" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="110" cy="96" r="62" fill="${C.panel}"/>`;
  return frame(W, H, `  ${panel(18, 18, W - 36, H - 36, 22)}
  ${img}
  <circle cx="110" cy="96" r="64" fill="none" stroke="${C.accent}" stroke-width="3"/>
  <text x="200" y="66" font-size="16" font-weight="700" letter-spacing="4" fill="${C.accent}">@${esc(USER)}</text>
  <text x="198" y="120" font-size="50" font-weight="800" letter-spacing="-1.5" fill="${C.title}">${esc(process.env.DISPLAY_NAME || USER)}</text>
  <text x="200" y="152" font-size="19" fill="${C.accent}">${esc(process.env.TAGLINE || "Developer and Analyzer")}</text>
  <circle cx="740" cy="96" r="62" fill="none" stroke="${C.inner}" stroke-opacity="0.5"/>
  <circle cx="740" cy="96" r="5" fill="${C.accent}"/>
  ${pills}`);
}

async function fetchAvatar() {
  if (process.env.MOCK_FILE) return null;
  try {
    const res = await fetch(`https://github.com/${USER}.png?size=200`);
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:${res.headers.get("content-type") || "image/png"};base64,${buf.toString("base64")}`;
  } catch { return null; }
}

// ── main ─────────────────────────────────────────────────
function replaceBetween(text, tag, content, inline = false) {
  const re = new RegExp(`(<!-- ${tag}:START -->)[\\s\\S]*?(<!-- ${tag}:END -->)`);
  if (!re.test(text)) return text; // marker missing → leave as is
  return text.replace(re, inline ? `$1${content}$2` : `$1\n${content}\n$2`);
}

(async () => {
  const u = await fetchUser();
  const repos = u.repositories.nodes.filter(
    (r) => !r.isArchived && r.name.toLowerCase() !== USER.toLowerCase()
  );

  // pick projects: pinned first, then most recently pushed
  const byName = Object.fromEntries(repos.map((r) => [r.name, r]));
  const picked = [];
  for (const n of [...u.pinnedItems.nodes.map((p) => p && p.name), ...repos.map((r) => r.name)]) {
    if (n && byName[n] && !picked.includes(byName[n])) picked.push(byName[n]);
    if (picked.length === COUNT) break;
  }

  // languages, weighted by code size
  const sizes = {};
  for (const r of repos)
    for (const e of r.languages.edges) {
      sizes[e.node.name] ??= { size: 0, color: e.node.color || C.accent };
      sizes[e.node.name].size += e.size;
    }
  const totalSize = Object.values(sizes).reduce((a, b) => a + b.size, 0) || 1;
  const langs = Object.entries(sizes)
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 5)
    .map(([name, v]) => ({ name, color: v.color, pct: Math.max(1, Math.round((v.size / totalSize) * 100)) }));

  const cal = u.contributionsCollection.contributionCalendar;
  const days = cal.weeks.flatMap((w) => w.contributionDays);
  const stars = repos.reduce((a, r) => a + r.stargazerCount, 0);
  const activeDays = days.filter((d) => d.contributionCount > 0).length;

  fs.mkdirSync(OUT, { recursive: true });
  const write = (f, s) => fs.writeFileSync(path.join(OUT, f), s);

  write("hero.svg", heroCard({ avatar: await fetchAvatar(), tags: langs.slice(0, 4).map((l) => l.name) }));
  write("highlights.svg", highlightsCard({
    topLang: langs[0]?.name || "Code", repoCount: u.repositories.totalCount,
    featured: picked[0]?.name || "—", stars, activeDays,
  }));
  write("signal.svg", signalCard({
    stars, contributions: cal.totalContributions, repos: u.repositories.totalCount, followers: u.followers.totalCount,
  }));
  write("stack.svg", stackCard(langs));
  write("activity.svg", activityCard(cal.weeks, cal.totalContributions));
  picked.forEach((r, i) => write(`project-${i + 1}.svg`, projectCard(r)));

  let readme = fs.readFileSync(README, "utf8");
  const cards = picked
    .map((r, i) => `  <a href="https://github.com/${USER}/${r.name}"><img src="${OUT}/project-${i + 1}.svg" width="32%" alt="${esc(r.name)}" /></a>`)
    .join("\n");
  readme = replaceBetween(readme, "PROJECTS", `<p align="center">\n${cards}\n</p>`);
  fs.writeFileSync(README, readme);

  console.log("Projects:", picked.map((r) => r.name).join(", "));
  console.log("Languages:", langs.map((l) => `${l.name} ${l.pct}%`).join(", "));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
