// UserPromptSubmit フック: 毎回のプロンプトに常時ルールを注入する。
// 使い方: プロジェクトの .devin/hooks/quality-gate.js にコピーし、
//         .devin/hooks.v1.json から呼び出す。

const context = [
  "【常時ルール】コードを変更するタスクでは、実装前に必ず計画（変更ファイル・方針・確認方法・この変更で壊れうるもの）を提示すること。",
  "実装時は既存コードの流儀に合わせ、例外を握りつぶさず、エッジケース（空入力・境界値・null・異常系）を考慮すること。",
  "変更後は git diff で自己レビュー（条件分岐の抜け・型不一致・非同期競合・副作用を重点確認）し、テスト/lint/ビルドで検証してから報告すること。",
  "最後に『何を変えたか』『どう確認したか』『残っているリスクや未検証の点』を簡潔に報告すること。"
].join("\n");

process.stdout.write(JSON.stringify({
  hookSpecificOutput: {
    hookEventName: "UserPromptSubmit",
    additionalContext: context
  }
}));
