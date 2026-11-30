#!/usr/bin/env node
// swe-enhance のインストール / オン/オフ切り替え。
// 使い方（プロジェクトルートで実行）:
//   node swe-enhance/toggle.js install        # テンプレートを .devin/ 等に配備
//   node swe-enhance/toggle.js on|off|status
//
// install の配備先:
//   hooks/*.js + hooks.v1.json → .devin/hooks/ , .devin/hooks.v1.json
//   agents/*.md                → .devin/agents/
//   skills/<name>/             → .devin/skills/<name>/
//   rules/AGENTS.md            → ./AGENTS.md（既存なら上書きしない）
//
// オン/オフの仕組み: 有効な設定ファイルを *.off にリネームして無効化する。
//   - AGENTS.md            → AGENTS.md.off
//   - .devin/hooks.v1.json → hooks.v1.json.off
//   - .devin/config.json   → config.json.off  （permissions 無効化）
//   - .devin/agents/       → agents.off/      （サブエージェント無効化）
//   - .devin/skills/<name> → <name>.off/      （各スキル無効化、swe-toggle は除く）
// Devin は *.off を読み込まないため確実に無効化される。

const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const TPL = __dirname; // swe-enhance/ ディレクトリ
const DEVIN = path.join(ROOT, ".devin");
const KEEP_SKILLS = new Set(["swe-toggle"]); // オフでも残すスキル

const exists = (p) => fs.existsSync(p);
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function install() {
  const done = [];
  const skipped = [];

  // hooks: *.js を .devin/hooks/ へ、hooks.v1.json を .devin/ へ
  const hooksSrc = path.join(TPL, "hooks");
  const hooksDst = path.join(DEVIN, "hooks");
  fs.mkdirSync(hooksDst, { recursive: true });
  for (const f of fs.readdirSync(hooksSrc)) {
    if (f.endsWith(".js")) {
      fs.copyFileSync(path.join(hooksSrc, f), path.join(hooksDst, f));
      done.push(`.devin/hooks/${f}`);
    }
  }
  fs.copyFileSync(path.join(hooksSrc, "hooks.v1.json"), path.join(DEVIN, "hooks.v1.json"));
  done.push(".devin/hooks.v1.json");

  // agents
  const agentsSrc = path.join(TPL, "agents");
  const agentsDst = path.join(DEVIN, "agents");
  for (const f of fs.readdirSync(agentsSrc)) {
    if (f.endsWith(".md")) {
      fs.mkdirSync(agentsDst, { recursive: true });
      fs.copyFileSync(path.join(agentsSrc, f), path.join(agentsDst, f));
      done.push(`.devin/agents/${f}`);
    }
  }

  // skills
  const skillsSrc = path.join(TPL, "skills");
  const skillsDst = path.join(DEVIN, "skills");
  for (const name of fs.readdirSync(skillsSrc)) {
    const s = path.join(skillsSrc, name);
    if (isDir(s)) {
      copyDir(s, path.join(skillsDst, name));
      done.push(`.devin/skills/${name}/`);
    }
  }

  // AGENTS.md（既存があれば上書きしない）
  const agentsMd = path.join(ROOT, "AGENTS.md");
  const rulesSrc = path.join(TPL, "rules", "AGENTS.md");
  if (exists(agentsMd)) {
    skipped.push("AGENTS.md（既に存在するためスキップ）");
  } else {
    fs.copyFileSync(rulesSrc, agentsMd);
    done.push("AGENTS.md");
  }

  console.log(`install 完了:\n${done.map((d) => "  + " + d).join("\n")}`);
  if (skipped.length) console.log(`スキップ:\n${skipped.map((s) => "  - " + s).join("\n")}`);
  console.log("※ permissions 設定は permissions/ の例を .devin/config.json に手動でマージしてください");
  console.log("※ 反映は次のセッションから");
}

function toggleFile(off, on, enabled) {
  // enable=true: *.off → 本来の名前 / enable=false: 本来の名前 → *.off
  const from = enabled ? off : on;
  const to = enabled ? on : off;
  if (exists(from) && !exists(to)) {
    fs.renameSync(from, to);
    return `  ${path.basename(from)} → ${path.basename(to)}`;
  }
  return null;
}

function status() {
  const checks = [
    ["AGENTS.md", exists(path.join(ROOT, "AGENTS.md")) && !exists(path.join(ROOT, "AGENTS.md.off"))],
    ["hooks.v1.json", exists(path.join(DEVIN, "hooks.v1.json")) && !exists(path.join(DEVIN, "hooks.v1.json.off"))],
    ["config.json (permissions)", exists(path.join(DEVIN, "config.json")) && !exists(path.join(DEVIN, "config.json.off"))],
    ["agents/", isDir(path.join(DEVIN, "agents"))],
  ];
  const skillsDir = path.join(DEVIN, "skills");
  if (isDir(skillsDir)) {
    const names = new Set();
    for (const e of fs.readdirSync(skillsDir, { withFileTypes: true })) {
      if (e.isDirectory()) names.add(e.name.replace(/\.off$/, ""));
    }
    for (const name of names) {
      if (KEEP_SKILLS.has(name)) continue;
      checks.push([`skills/${name}`, isDir(path.join(skillsDir, name))]);
    }
  }
  console.log("enhance 状態:");
  for (const [name, on] of checks) console.log(`  ${on ? "ON " : "off"}  ${name}`);
}

function main() {
  const cmd = (process.argv[2] || "status").toLowerCase();

  if (cmd === "install") { install(); return; }
  if (cmd === "status") { status(); return; }
  if (!["on", "off"].includes(cmd)) {
    console.log("usage: node swe-enhance/toggle.js install|on|off|status");
    process.exit(1);
  }

  const enable = cmd === "on";
  const changed = [];

  // AGENTS.md
  let r = toggleFile(
    path.join(ROOT, "AGENTS.md.off"),
    path.join(ROOT, "AGENTS.md"),
    enable
  );
  if (r) changed.push(r);

  // .devin/hooks.v1.json
  r = toggleFile(
    path.join(DEVIN, "hooks.v1.json.off"),
    path.join(DEVIN, "hooks.v1.json"),
    enable
  );
  if (r) changed.push(r);

  // .devin/config.json (permissions)
  r = toggleFile(
    path.join(DEVIN, "config.json.off"),
    path.join(DEVIN, "config.json"),
    enable
  );
  if (r) changed.push(r);

  // .devin/agents ディレクトリごと
  const agentsOn = path.join(DEVIN, "agents");
  const agentsOff = path.join(DEVIN, "agents.off");
  if (enable && exists(agentsOff) && !exists(agentsOn)) {
    fs.renameSync(agentsOff, agentsOn);
    changed.push("  agents.off/ → agents/");
  } else if (!enable && exists(agentsOn) && !exists(agentsOff)) {
    fs.renameSync(agentsOn, agentsOff);
    changed.push("  agents/ → agents.off/");
  }

  // .devin/skills/<name> を個別に（swe-toggle は残す）
  // <name> と <name>.off の両方を同一スキルとして扱い、状態に応じて改名する
  const skillsDir = path.join(DEVIN, "skills");
  if (isDir(skillsDir)) {
    const bases = new Set();
    for (const entry of fs.readdirSync(skillsDir)) {
      const base = entry.replace(/\.off$/, "");
      if (KEEP_SKILLS.has(base)) continue;
      if (isDir(path.join(skillsDir, entry))) bases.add(base);
    }
    for (const base of bases) {
      const desired = enable ? base : `${base}.off`;
      // 現在の実体（base か base.off のどちらか存在する方）
      const hasOn = isDir(path.join(skillsDir, base));
      const hasOff = isDir(path.join(skillsDir, `${base}.off`));
      const current = hasOn ? base : `${base}.off`;
      if (!hasOn && !hasOff) continue;
      const curDir = path.join(skillsDir, current);
      const dstDir = path.join(skillsDir, desired);
      if (current === desired || exists(dstDir)) continue;
      fs.renameSync(curDir, dstDir);
      changed.push(`  skills/${current} → skills/${desired}`);
    }
  }

  console.log(changed.length ? `enhance: ${cmd.toUpperCase()}\n${changed.join("\n")}` : `enhance: 変更なし（既に ${cmd} の状態）`);
  console.log("※ 反映は次のセッションから（現在のセッションは起動時の設定で動作）");
}

main();
