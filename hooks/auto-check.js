// PostToolUse フック (matcher: edit|write|notebook_edit)
// 1) JS系の構文チェック (node --check)、Python は py_compile、JSON はパースチェック
// 2) ローカルに prettier があれば自動フォーマット
// 3) セッション dirty マーカーを作成（stop-verify.js が参照）
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const DEVIN_DIR = path.join(ROOT, ".devin");

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let filePath = "", sessionId = "";
  try {
    const data = JSON.parse(input);
    filePath = data?.tool_input?.file_path ?? "";
    sessionId = data?.session_id ?? "";
  } catch { process.exit(0); }

  const notes = [];
  const ext = path.extname(filePath).toLowerCase();
  const exists = fs.existsSync(filePath);

  // 構文チェック（言語別）
  if (exists) {
    if ([".js", ".mjs", ".cjs"].includes(ext)) {
      const chk = spawnSync(process.execPath, ["--check", filePath], { timeout: 15000 });
      if (chk.status !== 0) {
        const err = (chk.stderr || chk.stdout || "").toString().slice(0, 500);
        notes.push(`構文エラーの可能性: ${filePath}\n${err}`);
      }
    } else if (ext === ".py") {
      const chk = spawnSync("python", ["-m", "py_compile", filePath], { timeout: 15000, shell: true });
      if (chk.status !== 0) {
        const err = (chk.stderr || chk.stdout || "").toString().slice(0, 500);
        notes.push(`Python 構文エラーの可能性: ${filePath}\n${err}`);
      }
    } else if (ext === ".json") {
      try {
        JSON.parse(fs.readFileSync(filePath, "utf8"));
      } catch (e) {
        notes.push(`JSON パースエラー: ${filePath}\n${e.message}`);
      }
    }
  }

  // prettier（ローカルインストールがある場合のみ）
  const prettierBin = path.join(ROOT, "node_modules", ".bin", process.platform === "win32" ? "prettier.cmd" : "prettier");
  if (fs.existsSync(prettierBin) && exists) {
    spawnSync(prettierBin, ["--write", filePath], { timeout: 30000, cwd: ROOT });
    notes.push(`prettier でフォーマット済み: ${filePath}`);
  }

  // dirty マーカー（このセッションで編集があった印）
  if (sessionId && fs.existsSync(DEVIN_DIR)) {
    fs.writeFileSync(path.join(DEVIN_DIR, `.dirty-${sessionId}`), String(Date.now()));
  }

  if (notes.length) {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: notes.join("\n")
      }
    }));
  }
  process.exit(0);
});
