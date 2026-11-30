// PreToolUse hook (matcher: "exec"): ブロック対象コマンドを物理的に止める安全網。
// 権限モードが Bypass でもこのフックは適用される。
// stdin: { tool_name, tool_input: { command } } / stdout: {"decision":"block",...}

const BLOCKED = [
  { re: /\brm\s+-[a-zA-Z]*[rf]/i, why: "再帰的/強制削除 (rm -rf)" },
  { re: /\bRemove-Item\b[^|;&]*-Recurse[^|;&]*-Force/i, why: "PowerShell 強制再帰削除" },
  { re: /\bsudo\b/, why: "権限昇格 (sudo)" },
  { re: /\b(format|mkfs|diskpart)\b/i, why: "ディスク破壊コマンド" },
  { re: /\bdd\b[^|;&]*\bof=/i, why: "dd によるデバイス直接書き込み" },
  { re: /\b(shutdown|halt|reboot|poweroff)\b/i, why: "システム停止系コマンド" },
  { re: /\bgit\s+push\b[^|;&]*(--force|-f\b|--delete)/i, why: "git push --force / --delete" },
  { re: /\bgit\s+reset\s+--hard/i, why: "git reset --hard（未コミット変更の消失）" },
  { re: /\bgit\s+clean\s+-[a-zA-Z]*f/i, why: "git clean -f（未追跡ファイル削除）" },
  { re: /\b(curl|wget|iwr|irm)\b[^|]*\|\s*(sudo\s+)?(bash|sh|pwsh|powershell|iex|Invoke-Expression)\b/i, why: "パイプによるリモートスクリプト即時実行" },
];

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let cmd = "";
  try {
    cmd = JSON.parse(input)?.tool_input?.command ?? "";
  } catch {
    process.exit(0); // パース失敗時は干渉しない
  }
  const hit = BLOCKED.find((b) => b.re.test(cmd));
  if (hit) {
    process.stdout.write(JSON.stringify({
      decision: "block",
      reason: `安全ガードによりブロック: ${hit.why} — コマンド: ${cmd.slice(0, 200)}`,
    }));
  }
  process.exit(0);
});
