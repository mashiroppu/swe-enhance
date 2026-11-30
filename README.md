# SWE Enhance — SWE モデル特化 Devin 強化設定ライブラリ

SWE モデル（swe-1-6-fast）専用にチューニングした Devin CLI / Desktop 強化設定のテンプレート集。Claude 等の他モデルは使わない前提。
必要なものをコピーして使う。

## 構成

```
swe-enhance/
├── README.md            ← このファイル
├── rules/               ← 常時注入する指示（AGENTS.md / グローバルルール）
├── hooks/               ← ライフサイクルフック（プロンプト注入・安全ガード・終了時チェック）
├── agents/              ← カスタムサブエージェント定義
├── skills/              ← スキル定義（SKILL.md）
├── mcp/                 ← MCPサーバー設定例（Web検索強化など）
├── permissions/         ← config.json の permissions 設定例
└── toggle.js            ← enhance 全体のオン/オフ切り替えスクリプト

profiles/
└── swe.md               ← SWE モデル特化の推奨設定・モデル運用ガイド
```

## 導入方法

| 対象 | プロジェクト単位 | 全体（グローバル） |
|---|---|---|
| ルール | `<repo>/AGENTS.md` | `%APPDATA%\devin\config.json` の `rules`、または Windsurf の `global_rules.md` |
| フック | `<repo>/.devin/hooks.v1.json` | `%APPDATA%\devin\config.json` の `"hooks"` キー |
| サブエージェント | `<repo>/.devin/agents/<name>.md` | `%APPDATA%\devin\agents\<name>.md` |
| スキル | `<repo>/.devin/skills/<name>/SKILL.md` | `%APPDATA%\devin\skills\<name>\SKILL.md` |
| 権限 | `<repo>/.devin/config.json` | `%APPDATA%\devin\config.json` |

グローバルパス（Windows）: `%APPDATA%\devin\` = `C:\Users\<you>\AppData\Roaming\devin\`

## オン/オフ切り替え

```bash
# プロジェクトルートで実行
node swe-enhance/toggle.js status   # 状態確認
node swe-enhance/toggle.js off      # 全部無効化
node swe-enhance/toggle.js on       # 全部有効化
```

**仕組み**: 有効なファイルを `*.off` にリネームして無効化する（Devin は `.off` を読み込まない）。

| 対象 | 無効化されるもの |
|---|---|
| `AGENTS.md` → `AGENTS.md.off` | 常時ルール |
| `.devin/hooks.v1.json` → `.off` | 全フック（品質注入・安全ガード・終了チェック） |
| `.devin/config.json` → `.off` | permissions 設定 |
| `.devin/agents/` → `agents.off/` | カスタムサブエージェント全て |
| `.devin/skills/<name>` → `<name>.off/` | 各スキル（`swe-toggle` のみ残る） |

- 反映は**次のセッションから**
- オフにしても `swe-toggle` スキルは残るので、「enhanceをつけて」で復帰可能
- 手動で戻す場合は `*.off` を元の名前にリネームするだけ

## 各設定の効果

### rules/ — 常時ルール

「計画→実装→レビュー→報告」のワークフローを毎回強制する。
Plan モードの承認ステップは無いが、品質の土台になる。

### hooks/ — ライフサイクルフック

| ファイル | イベント | 役割 |
|---|---|---|
| `quality-gate.js` | UserPromptSubmit | 毎回のプロンプトに常時ルールを注入 |
| `command-guard.js` | PreToolUse (exec) | `rm -rf`・`sudo`・`git push --force` 等を物理ブロック。Bypass モードでも有効 |
| `stop-verify.js` | Stop | 終了前にテスト実行・diff レビュー・リスク報告を一度だけ促す（無限ループ防止済み） |

ルールより確実に毎回効く（AGENTS.md は長いと読み飛ばされることがある）。

```bash
# 動作確認
node .devin/hooks/quality-gate.js </dev/null
node .devin/hooks/command-guard.js <<< '{"tool_input":{"command":"rm -rf /"}}'
```

読み込み確認はセッション内で `/hooks`。

### agents/ — カスタムサブエージェント

| ファイル | 用途 |
|---|---|
| `deep-search.md` | 網羅的なコードベース調査（読み取り専用） |
| `reviewer.md` | diff のコードレビュー専用 |
| `test-runner.md` | テストスイート実行と結果レポート |
| `docs-writer.md` | コードに合わせたドキュメント更新（日英両対応） |

使い方: 「deep-search サブエージェントで〜を調べて」と指示、または AGENTS.md のルールで自動選択。

### permissions/ — 権限設定

`config.json` の `permissions` セクションに記述。

- `allow-project.json` — よく使うコマンドを事前許可（プロンプト削減）
- `locked-down.json` — 書き込みは必ず確認、危険コマンドは deny（堅牢重視）

構文: `Read(glob)` / `Write(glob)` / `Exec(prefix)` / `Fetch(pattern)` / ツール名

### skills/ — スキル

特定タスクの手順を SKILL.md にまとめ、`/スキル名` または自動呼び出しで実行。

| スキル | 用途 |
|---|---|
| `deep-research` | Web検索→情報源の実読→横断検証→構造化レポート。最新情報・比較・根拠が必要な質問向け |
| `commit-message` | git diff から規約に沿ったコミットメッセージを生成 |

### mcp/ — MCPサーバー設定例

Web検索・ドキュメント参照を強化するMCPサーバーの設定例。
`mcp_config.example.json` を `.devin/mcp_config.json`（プロジェクト）または `%APPDATA%\devin\mcp_config.json`（グローバル）にコピーして使う。
context7（ライブラリdocs検索・キー不要）/ brave-search（要APIキー）/ fetch を収録。詳細は `mcp/README.md`。

## 組み合わせ例

**品質重視フル構成（このプロジェクトに適用済み）**
- `rules/AGENTS.md` + `hooks/quality-gate.js` でワークフロー強制（バグ予測・予防込み）
- `hooks/command-guard.js` で危険コマンドを物理ブロック
- `hooks/stop-verify.js` で終了前の検証を強制
- `agents/` の4種（deep-search / reviewer / test-runner / docs-writer）
- `.devin/config.json` の permissions で定型コマンドを事前許可
- 必要に応じて `/plan` で計画承認、`Alt+T` で思考レベル上げ

**速度重視**
- 権限モードを `/accept-edits` or `/bypass`
- ルール・フックは最小限に
