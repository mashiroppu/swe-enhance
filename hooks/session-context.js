// SessionStart フック: セッション開始時にプロジェクトの概要をコンテキスト注入する。
// AGENTS.md や品質ルールとは別に、「このプロジェクトが何者か」を最初に教える。
// 軽量に保つこと（timeout 10秒以内で終わるよう、深い走査はしない）。
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const lines = [];

// package.json の概要（name / scripts）
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  if (pkg.name) lines.push(`package: ${pkg.name}${pkg.version ? `@${pkg.version}` : ""}`);
  if (pkg.scripts && Object.keys(pkg.scripts).length) {
    const scripts = Object.keys(pkg.scripts).slice(0, 12).join(", ");
    lines.push(`npm scripts: ${scripts}`);
  }
} catch {}

// 言語・ツールの手がかり（ルート直下のみ）
const markers = [
  ["package.json", "Node.js"], ["pyproject.toml", "Python"], ["requirements.txt", "Python"],
  ["Cargo.toml", "Rust"], ["go.mod", "Go"], ["pom.xml", "Java/Maven"], ["build.gradle", "Java/Gradle"],
  ["*.csproj", "C#/.NET"], ["Makefile", "Make"], ["docker-compose.yml", "Docker Compose"],
];
const langs = [];
for (const [file, lang] of markers) {
  if (file.includes("*")) {
    try { if (fs.readdirSync(ROOT).some((f) => f.endsWith(file.slice(1)))) langs.push(lang); } catch {}
  } else if (fs.existsSync(path.join(ROOT, file))) langs.push(lang);
}
if (langs.length) lines.push(`stack hints: ${langs.join(", ")}`);

// git の状態（取れれば。git が無い環境ではスキップ）
try {
  const br = spawnSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: ROOT, timeout: 5000, shell: true });
  const branch = (br.stdout || "").toString().trim();
  if (br.status === 0 && branch) lines.push(`git branch: ${branch}`);
} catch {}

// ルート直下のエントリ数（規模感）
try {
  const top = fs.readdirSync(ROOT, { withFileTypes: true });
  const dirs = top.filter((e) => e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules").map((e) => e.name);
  if (dirs.length) lines.push(`top-level dirs: ${dirs.slice(0, 15).join(", ")}`);
} catch {}

if (!lines.length) process.exit(0);

process.stdout.write(JSON.stringify({
  hookSpecificOutput: {
    hookEventName: "SessionStart",
    additionalContext: "【プロジェクト概要】\n" + lines.join("\n")
  }
}));
process.exit(0);
