// SessionEnd フック: セッション終了時にこのセッションのマーカーを掃除する。
// あわせて古いマーカー（7日以上）も掃除して .devin/ が肥大化するのを防ぐ。
// stdin: { session_id, reason }
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const DEVIN_DIR = path.join(ROOT, ".devin");
const STALE_MS = 7 * 24 * 60 * 60 * 1000;

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let sessionId = "";
  try { sessionId = JSON.parse(input)?.session_id ?? ""; } catch {}
  if (!fs.existsSync(DEVIN_DIR)) process.exit(0);

  const now = Date.now();
  for (const f of fs.readdirSync(DEVIN_DIR)) {
    const isSessionMarker =
      (sessionId && (f === `.dirty-${sessionId}` || f === `.execfail-${sessionId}`)) ||
      f.startsWith(".dirty-") || f.startsWith(".execfail-");
    if (!isSessionMarker) continue;
    const p = path.join(DEVIN_DIR, f);
    try {
      const st = fs.statSync(p);
      // このセッションのもの、または7日以上前のものを削除
      if (f.endsWith(`-${sessionId}`) || now - st.mtimeMs > STALE_MS) fs.unlinkSync(p);
    } catch {}
  }
  process.exit(0);
});
