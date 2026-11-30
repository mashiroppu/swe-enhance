// PostToolUse フック (matcher: "^exec$"): exec の連続失敗を検知して介入する。
// SWE は同じコマンドを微調整しながら何度も失敗させがちなので、
// 「全く同じコマンドの連続失敗」は2回、「何らかの失敗の連続」は3回で
// 「アプローチを変えよ」と一度だけ注入する。
// stdin: { session_id, tool_input: { command }, tool_response: { success } }
// 状態は .devin/.execfail-<session_id> に JSON で保持。
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const DEVIN_DIR = path.join(ROOT, ".devin");
const ANY_FAIL_THRESHOLD = 3;
const SAME_FAIL_THRESHOLD = 2;

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let sessionId = "", cmd = "", success = true;
  try {
    const data = JSON.parse(input);
    sessionId = data?.session_id ?? "";
    cmd = (data?.tool_input?.command ?? "").trim().slice(0, 300);
    success = data?.tool_response?.success !== false;
  } catch { process.exit(0); }

  if (!sessionId || !fs.existsSync(DEVIN_DIR)) process.exit(0);
  const stateFile = path.join(DEVIN_DIR, `.execfail-${sessionId}`);

  if (success) {
    try { fs.unlinkSync(stateFile); } catch {}
    process.exit(0);
  }

  let state = { count: 0, sameCount: 0, warned: false, lastCmd: "" };
  try { state = JSON.parse(fs.readFileSync(stateFile, "utf8")); } catch {}
  state.count = (state.count || 0) + 1;
  state.sameCount = cmd && cmd === state.lastCmd ? (state.sameCount || 0) + 1 : 1;
  state.lastCmd = cmd;

  const sameStreak = state.sameCount >= SAME_FAIL_THRESHOLD;
  const anyStreak = state.count >= ANY_FAIL_THRESHOLD;
  if ((sameStreak || anyStreak) && !state.warned) {
    state.warned = true;
    fs.writeFileSync(stateFile, JSON.stringify(state));
    const detail = sameStreak
      ? `同一コマンドが${state.sameCount}回連続で失敗しています: \`${cmd.slice(0, 120)}\``
      : `exec コマンドが${state.count}回連続で失敗しています`;
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: `${detail}。同じアプローチの微調整を繰り返すのではなく、前提を疑って別の方法（別コマンド・別ツール・原因の切り分け）を検討してください。`
      }
    }));
  } else {
    fs.writeFileSync(stateFile, JSON.stringify(state));
  }
  process.exit(0);
});
