// PermissionRequest フック (matcher: "exec"): 明らかに安全な読み取り系コマンドを自動承認する。
// SWE は定型コマンドでいちいち確認を求められると流れが切れるので、
// 「副作用がありえない」コマンドだけをホワイトリストで approve する。
// それ以外は何も出力せず → 通常の権限フローに委ねる。
// stdin: { tool_name, tool_input: { command } } / stdout: {"decision":"approve"}

const SAFE = [
  // git の読み取り系
  /^\s*git\s+(status|diff|log|show|branch|remote\s+-v|rev-parse|ls-files|blame|tag\s+-l|stash\s+list)\b/,
  // ファイル閲覧・一覧
  /^\s*(ls|dir|cat|type|pwd|echo|Get-ChildItem|Get-Content|Get-Item|Test-Path|Get-Location)\b/i,
  // 環境・バージョン確認
  /^\s*(node|npm|npx|python|python3|pip|java|dotnet)\s+(--version|-v|--check)\b/,
  /^\s*where\b/i,
  // 検索系（読み取りのみ）
  /^\s*(find|findstr|grep|rg|fd)\b/i,
  // npm の読み取り系
  /^\s*npm\s+(ls|list|view|outdated|audit\s+--|why|explain)\b/,
  /^\s*npm\s+run\s+(test|lint|build|check)[\s&|]/,
];

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let cmd = "";
  try {
    cmd = JSON.parse(input)?.tool_input?.command ?? "";
  } catch {
    process.exit(0);
  }
  // 連結コマンド（&&, ;, |）は安全側に倒して承認しない
  if (/[;&|]/.test(cmd) && !/^\s*(npm\s+run\s+(test|lint|build|check))/.test(cmd)) {
    process.exit(0);
  }
  if (SAFE.some((re) => re.test(cmd))) {
    process.stdout.write(JSON.stringify({ decision: "approve" }));
  }
  process.exit(0);
});
