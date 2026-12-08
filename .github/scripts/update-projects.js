// Picks your projects automatically and writes them into README.md.
// Order: pinned repos first, then most recently pushed repos (no forks, no archived, not the profile repo).
const fs = require("fs");

const USER = process.env.GH_USER || "channsreypich";
const COUNT = Number(process.env.PROJECT_COUNT || 3);
const TOKEN = process.env.GITHUB_TOKEN;
const README = process.env.README_PATH || "README.md";

const THEME =
  "bg_color=0f1f22&title_color=7ee8c9&text_color=c9d1d9&icon_color=5fd3b5&border_color=2f6f63";

const QUERY = `
query($login: String!) {
  user(login: $login) {
    pinnedItems(first: 6, types: REPOSITORY) {
      nodes { ... on Repository { name isArchived isPrivate } }
    }
    repositories(first: 30, privacy: PUBLIC, isFork: false, ownerAffiliations: OWNER,
                 orderBy: { field: PUSHED_AT, direction: DESC }) {
      nodes { name isArchived }
    }
  }
}`;

async function fetchRepos() {
  if (process.env.MOCK_DATA) return JSON.parse(process.env.MOCK_DATA);
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: QUERY, variables: { login: USER } }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data.user;
}

function pickProjects(user) {
  const ok = (r) => r && r.name && !r.isArchived && !r.isPrivate && r.name.toLowerCase() !== USER.toLowerCase();
  const names = [];
  for (const r of [...user.pinnedItems.nodes, ...user.repositories.nodes]) {
    if (ok(r) && !names.includes(r.name)) names.push(r.name);
    if (names.length === COUNT) break;
  }
  return names;
}

function render(names) {
  const cards = names
    .map(
      (n) =>
        `  <a href="https://github.com/${USER}/${n}"><img src="https://github-readme-stats.vercel.app/api/pin/?username=${USER}&repo=${encodeURIComponent(n)}&${THEME}" /></a>`
    )
    .join("\n");
  return `<p align="center">\n${cards}\n</p>`;
}

function replaceBetween(text, tag, content, inline = false) {
  const re = new RegExp(`(<!-- ${tag}:START -->)[\\s\\S]*?(<!-- ${tag}:END -->)`);
  if (!re.test(text)) throw new Error(`Markers for ${tag} not found in README`);
  return text.replace(re, inline ? `$1${content}$2` : `$1\n${content}\n$2`);
}

(async () => {
  const names = pickProjects(await fetchRepos());
  if (names.length === 0) return console.log("No repos found, README left unchanged.");
  let readme = fs.readFileSync(README, "utf8");
  readme = replaceBetween(readme, "PROJECTS", render(names));
  readme = replaceBetween(readme, "FEATURED", names[0], true);
  fs.writeFileSync(README, readme);
  console.log("Selected:", names.join(", "));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
