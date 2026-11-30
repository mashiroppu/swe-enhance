#!/usr/bin/env node
// swe-enhance のオン/オフ切り替え。
// 使い方（プロジェクトルートで実行）:
//   node swe-enhance/toggle.js on|off|status
//
// 仕組み: 有効な設定ファイルを *.off にリネームして無効化する。
//   - AGENTS.md            → AGENTS.md.off
//   - .devin/hooks.v1.json → hooks.v1.json.off
//   - .devin/config.json   → config.json.off  （permissions 無効化）
//   - .devin/agents/       → agents.off/      （サブエージェント無効化）
//   - .devin/skills/<name> → <name>.off/      （各スキル無効化、swe-toggle は除く）
// Devin は *.off を読み込まないため確実に無効化される。

const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const DEVIN = path.join(ROOT, ".devin");
const KEEP_SKILLS = new Set(["swe-toggle"]); // オフでも残すスキル

const exists = (p) => fs.existsSync(p);
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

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

function main() {
  const cmd = (process.argv[2] || "status").toLowerCase();

  if (cmd === "status") {
    const off = exists(path.join(ROOT, "AGENTS.md.off")) ||
                exists(path.join(DEVIN, "hooks.v1.json.off"));
    console.log(off ? "enhance: OFF" : "enhance: ON");
    return;
  }
  if (!["on", "off"].includes(cmd)) {
    console.log("usage: node swe-enhance/toggle.js on|off|status");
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
