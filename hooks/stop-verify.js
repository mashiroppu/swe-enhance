// Stop hook v3: このセッションでファイル編集があった場合、実際に検証を実行する。
// 優先順位:
//   1. package.json の scripts.test / scripts.lint があればそれを実行
//   2. なければ test_*.js / *.test.js 等のテストファイルを走査して実行
//   3. どちらもなければ構文検証と自己レビューを促して終了をブロック（1回限り）
// - 編集なし → そのまま終了を許可
// - stop_hook_active=true（既に介入済み）→ 無限ループ防止のため常に許可
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const DEVIN_DIR = path.join(ROOT, ".devin");
const SKIP_DIRS = new Set(["node_modules", ".git", ".devin", "swe-enhance"]);
const TEST_RE = /(^test_.*\.js$|\.(test|spec)\.(js|mjs|cjs)$)/;
const MAX_TESTS = 10;
const TEST_TIMEOUT = 20000;
const NPM_TEST_TIMEOUT = 60000;
const NPM_LINT_TIMEOUT = 30000;

function findTests(dir, depth, out) {
  if (depth < 0 || out.length >= MAX_TESTS) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (out.length >= MAX_TESTS) return;
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name) && !e.name.startsWith(".")) findTests(path.join(dir, e.name), depth - 1, out);
    } else if (TEST_RE.test(e.name)) {
      out.push(path.join(dir, e.name));
    }
  }
}

function readPkgScripts() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
    return pkg.scripts || {};
  } catch { return {}; }
}

function run(cmd, args, timeout, cwd) {
  const r = spawnSync(cmd, args, { timeout, cwd: cwd || ROOT, shell: true });
  const timedOut = r.error && (r.error.code === "ETIMEDOUT" || r.killed) || r.signal === "SIGTERM";
  const out = ((r.stderr || "") + (r.stdout || "")).toString().slice(-800);
  return { ok: r.status === 0 && !timedOut, timedOut, out };
}

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let sessionId = "", active = false;
  try {
    const data = JSON.parse(input);
    sessionId = data?.session_id ?? "";
    active = data?.stop_hook_active === true;
  } catch {}

  if (active) process.exit(0); // 介入済み → 許可（ループ防止）

  const marker = path.join(DEVIN_DIR, `.dirty-${sessionId}`);
  const dirty = sessionId && fs.existsSync(marker);
  if (!dirty) process.exit(0); // 編集なし → 検証不要

  const scripts = readPkgScripts();
  const failures = [];
  const timeouts = [];
  const passed = [];

  const record = (label, r) => {
    if (r.timedOut) timeouts.push(label);
    else if (r.ok) passed.push(label);
    else failures.push(`--- ${label} ---\n${r.out}`);
  };

  if (scripts.test) {
    // npm test を優先（package.json の正規ルート）
    record("npm test", run("npm", ["test"], NPM_TEST_TIMEOUT));
  } else {
    // テストファイル走査
    const tests = [];
    findTests(ROOT, 3, tests);
    if (tests.length === 0) {
      try { fs.unlinkSync(marker); } catch {}
      process.stdout.write(JSON.stringify({
        decision: "block",
        reason: "このセッションでファイルが編集されましたが、テストファイルも npm test スクリプトも見つかりません。node --check 等で構文検証し、変更内容を自己レビューしてから終了してください。"
      }));
      process.exit(0);
    }
    for (const t of tests) {
      const r = run(process.execPath, [t], TEST_TIMEOUT, path.dirname(t));
      record(path.relative(ROOT, t), r);
    }
  }

  // lint スクリプトがあれば追加で実行（test の有無に関わらず）
  if (scripts.lint && failures.length === 0) {
    record("npm run lint", run("npm", ["run", "lint"], NPM_LINT_TIMEOUT));
  }

  const timeoutNote = timeouts.length
    ? `\nタイムアウトで未検証: ${timeouts.join(", ")}（重いテストは手動で確認してください）`
    : "";

  if (failures.length > 0) {
    process.stdout.write(JSON.stringify({
      decision: "block",
      reason: `検証失敗のため終了をブロック:\n${failures.join("\n").slice(0, 3000)}${timeoutNote}\n\n失敗を修正するか、失敗が既存の問題である根拠を示してから終了してください。`
    }));
  } else {
    try { fs.unlinkSync(marker); } catch {}
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "Stop",
        additionalContext: `検証完了: ${passed.length}件パス${timeouts.length ? `（${timeouts.length}件はタイムアウトで未検証: ${timeouts.join(", ")}）` : ""}。終了前に git diff の自己レビュー（または reviewer サブエージェントの利用）と『残っているリスク』の報告を済ませてください。`
      }
    }));
  }
  process.exit(0);
});
