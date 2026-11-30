// PostCompaction フック: コンテキスト圧縮後にルールを再注入する。
// 圧縮で AGENTS.md の内容が薄れても、ここで毎回ルールが復活する。
const context = require("./shared-rules.js");

process.stdout.write(JSON.stringify({
  hookSpecificOutput: {
    hookEventName: "PostCompaction",
    additionalContext: "コンテキスト圧縮が行われました。作業ルールを再確認してください:\n" + context
  }
}));
