// swe-enhance hooks のテストスイート。
// 実行: node --test tests/  （プロジェクトルート=swe-enhance/ で）
// 各フックは stdin に JSON を受けて stdout に JSON を返す設計なので、
// spawnSync で実際にプロセスを起動して入出力を検証する。
const { test } = require("node:test");
const assert = require("node:assert");
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const HOOKS = path.join(__dirname, "..", "hooks");

function runHook(name, payload, opts = {}) {
  const r = spawnSync(process.execPath, [path.join(HOOKS, name)], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    timeout: 30000,
    env: { ...process.env, ...(opts.env || {}) },
    cwd: opts.cwd || HOOKS,
  });
  let json = null;
  try { json = JSON.parse((r.stdout || "").trim()); } catch {}
  return { status: r.status, stdout: r.stdout || "", json, stderr: r.stderr || "" };
}

function tmpProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "swe-hook-test-"));
  fs.mkdirSync(path.join(dir, ".devin"), { recursive: true });
  return dir;
}

// ---------- quality-gate / reinject-rules ----------
test("quality-gate: 常時ルールを注入する", () => {
  const r = runHook("quality-gate.js", {});
  assert.ok(r.json?.hookSpecificOutput?.additionalContext?.includes("計画"));
});

test("reinject-rules: 圧縮後にルールを再注入する", () => {
  const r = runHook("reinject-rules.js", {});
  const ctx = r.json?.hookSpecificOutput?.additionalContext ?? "";
  assert.ok(ctx.includes("圧縮"));
  assert.ok(ctx.includes("計画"));
});

// ---------- command-guard ----------
test("command-guard: rm -rf をブロック", () => {
  const r = runHook("command-guard.js", { tool_input: { command: "rm -rf /" } });
  assert.equal(r.json?.decision, "block");
});

test("command-guard: git push --force をブロック", () => {
  const r = runHook("command-guard.js", { tool_input: { command: "git push --force origin main" } });
  assert.equal(r.json?.decision, "block");
});

test("command-guard: 安全なコマンドは素通り", () => {
  const r = runHook("command-guard.js", { tool_input: { command: "git status" } });
  assert.equal(r.stdout.trim(), "");
});

test("command-guard: npm install に --save-exact を付与", () => {
  const r = runHook("command-guard.js", { tool_input: { command: "npm install lodash" } });
  assert.ok(r.json?.hookSpecificOutput?.updatedInput?.command.includes("--save-exact"));
});

// ---------- permission-gate ----------
test("permission-gate: git status を自動承認", () => {
  const r = runHook("permission-gate.js", { tool_input: { command: "git status" } });
  assert.equal(r.json?.decision, "approve");
});

test("permission-gate: git push は承認しない", () => {
  const r = runHook("permission-gate.js", { tool_input: { command: "git push origin main" } });
  assert.equal(r.json, null);
  assert.equal(r.stdout.trim(), "");
});

test("permission-gate: 連結コマンドは承認しない", () => {
  const r = runHook("permission-gate.js", { tool_input: { command: "git status && del x" } });
  assert.equal(r.json, null);
});

// ---------- exec-watch ----------
function failExec(dir, session, cmd = "npm run build") {
  return runHook("exec-watch.js",
    { session_id: session, tool_input: { command: cmd }, tool_response: { success: false } },
    { cwd: dir, env: { DEVIN_PROJECT_DIR: dir } });
}

test("exec-watch: 同一コマンド2連敗で警告", () => {
  const dir = tmpProject();
  failExec(dir, "s1");
  const r = failExec(dir, "s1");
  assert.ok(r.json?.hookSpecificOutput?.additionalContext?.includes("連続で失敗"));
  fs.rmSync(dir, { recursive: true, force: true });
});

test("exec-watch: 成功で状態リセット", () => {
  const dir = tmpProject();
  failExec(dir, "s2"); failExec(dir, "s2"); failExec(dir, "s2");
  runHook("exec-watch.js",
    { session_id: "s2", tool_input: { command: "ok" }, tool_response: { success: true } },
    { cwd: dir, env: { DEVIN_PROJECT_DIR: dir } });
  assert.ok(!fs.existsSync(path.join(dir, ".devin", ".execfail-s2")));
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---------- session-context ----------
test("session-context: package.json があれば概要を注入", () => {
  const dir = tmpProject();
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "my-proj", scripts: { test: "node --test" } }));
  const r = runHook("session-context.js", {}, { cwd: dir, env: { DEVIN_PROJECT_DIR: dir } });
  assert.ok(r.json?.hookSpecificOutput?.additionalContext?.includes("my-proj"));
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---------- session-end ----------
test("session-end: 古いマーカーを削除し新しいものは残す", () => {
  const dir = tmpProject();
  const old = path.join(dir, ".devin", ".execfail-old");
  const fresh = path.join(dir, ".devin", ".execfail-other");
  fs.writeFileSync(old, "x"); fs.writeFileSync(fresh, "x");
  const past = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
  fs.utimesSync(old, past, past);
  runHook("session-end.js", { session_id: "sx", reason: "exit" }, { cwd: dir, env: { DEVIN_PROJECT_DIR: dir } });
  assert.ok(!fs.existsSync(old));
  assert.ok(fs.existsSync(fresh)); // 別セッション・新しいものは残る
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---------- stop-verify ----------
test("stop-verify: 編集なしは許可", () => {
  const dir = tmpProject();
  const r = runHook("stop-verify.js", { session_id: "s1", stop_hook_active: false }, { cwd: dir, env: { DEVIN_PROJECT_DIR: dir } });
  assert.equal(r.stdout.trim(), "");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("stop-verify: 編集あり＆検証手段なしはブロック", () => {
  const dir = tmpProject();
  fs.writeFileSync(path.join(dir, ".devin", ".dirty-s1"), "1");
  const r = runHook("stop-verify.js", { session_id: "s1", stop_hook_active: false }, { cwd: dir, env: { DEVIN_PROJECT_DIR: dir } });
  assert.equal(r.json?.decision, "block");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("stop-verify: 失敗テストがあるとブロック", () => {
  const dir = tmpProject();
  fs.writeFileSync(path.join(dir, ".devin", ".dirty-s1"), "1");
  fs.writeFileSync(path.join(dir, "test_fail.js"), "process.exit(1);");
  const r = runHook("stop-verify.js", { session_id: "s1", stop_hook_active: false }, { cwd: dir, env: { DEVIN_PROJECT_DIR: dir } });
  assert.equal(r.json?.decision, "block");
  assert.ok(r.json?.reason?.includes("test_fail.js"));
  fs.rmSync(dir, { recursive: true, force: true });
});

test("stop-verify: パスするテストは許可", () => {
  const dir = tmpProject();
  fs.writeFileSync(path.join(dir, ".devin", ".dirty-s1"), "1");
  fs.writeFileSync(path.join(dir, "test_ok.js"), "process.exit(0);");
  const r = runHook("stop-verify.js", { session_id: "s1", stop_hook_active: false }, { cwd: dir, env: { DEVIN_PROJECT_DIR: dir } });
  assert.ok(r.json?.hookSpecificOutput?.additionalContext?.includes("パス"));
  fs.rmSync(dir, { recursive: true, force: true });
});
