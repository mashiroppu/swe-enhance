// UserPromptSubmit フック: 毎回のプロンプトに常時ルールを注入する。
// 使い方: プロジェクトの .devin/hooks/quality-gate.js にコピーし、
//         .devin/hooks.v1.json から呼び出す。
const context = require("./shared-rules.js");

process.stdout.write(JSON.stringify({
  hookSpecificOutput: {
    hookEventName: "UserPromptSubmit",
    additionalContext: context
  }
}));
