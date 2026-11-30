// Stop hook: エージェントが終了しようとした時に一度だけ検証を促す。
// stop_hook_active=true（既に一度介入済み）なら何もしない → 無限ループ防止。
// stdin: { stop_hook_active } / stdout: {"decision":"block","reason":...}

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let active = false;
  try {
    active = JSON.parse(input)?.stop_hook_active === true;
  } catch {}
  if (active) process.exit(0);

  process.stdout.write(JSON.stringify({
    decision: "block",
    reason: "終了前チェック: テスト/lint/ビルドを実行しましたか？ git diff の自己レビューと『残っているリスク』の報告を済ませてから終了してください。検証不要な場合（質問への回答のみ等）はその旨を一言述べて終了してください。",
  }));
  process.exit(0);
});
