# SWE Enhance — SWE モデル特化 Devin 強化設定ライブラリ

SWE モデル（swe-1-6-fast）専用にチューニングした Devin CLI / Desktop 強化設定のテンプレート集。Claude 等の他モデルは使わない前提。
必要なものをコピーして使う。

## 前提条件

- **Node.js のインストールが必須**。`toggle.js` と全フック（`hooks/*.js`）は Node.js で動作する。`node` コマンドが PATH に無い環境ではフックは全て失敗する（サイレントに無効化されるのではなくエラーになる）。
  - Windows: [nodejs.org](https://nodejs.org/) から LTS 版インストーラを実行、または zip 版を展開して PATH に追加
  - 確認: `node --version` がバージョンを返せばOK

## 構成

```
swe-enhance/
├── README.md            ← このファイル
├── rules/               ← 常時注入する指示（AGENTS.md / グローバルルール）
├── hooks/               ← ライフサイクルフック（プロンプト注入・安全ガード・終了時チェック等）
├── agents/              ← カスタムサブエージェント定義
├── skills/              ← スキル定義（SKILL.md）
├── mcp/                 ← MCPサーバー設定例（Web検索強化など）
├── permissions/         ← config.json の permissions 設定例
└── toggle.js            ← install / enhance 全体のオン/オフ切り替えスクリプト

profiles/
└── swe.md               ← SWE モデル特化の推奨設定・モデル運用ガイド

tests/
└── hooks.test.js        ← フックのテストスイート（node --test tests/）
```

## 導入方法

### 一括インストール（推奨）

プロジェクトルートで実行:

```bash
node swe-enhance/toggle.js install
```

`.devin/hooks/`・`.devin/agents/`・`.devin/skills/`・`hooks.v1.json`・`AGENTS.md`（未存在時のみ）を自動配備する。
permissions 設定は `permissions/` の例を `.devin/config.json` に手動マージする。

### 手動でコピーする場合

| 対象 | プロジェクト単位 | 全体（グローバル） |
|---|---|---|
| ルール | `<repo>/AGENTS.md` | `%APPDATA%\devin\config.json` の `rules`、または Windsurf の `global_rules.md` |
| フック | `<repo>/.devin/hooks.v1.json` + `.devin/hooks/*.js` | `%APPDATA%\devin\config.json` の `"hooks"` キー |
| サブエージェント | `<repo>/.devin/agents/<name>.md` | `%APPDATA%\devin\agents\<name>.md` |
| スキル | `<repo>/.devin/skills/<name>/SKILL.md` | `%APPDATA%\devin\skills\<name>\SKILL.md` |
| 権限 | `<repo>/.devin/config.json` | `%APPDATA%\devin\config.json` |

グローバルパス（Windows）: `%APPDATA%\devin\` = `C:\Users\<you>\AppData\Roaming\devin\`

## オン/オフ切り替え

```bash
# プロジェクトルートで実行
node swe-enhance/toggle.js status   # 各コンポーネントの状態を一覧
node swe-enhance/toggle.js off      # 全部無効化
node swe-enhance/toggle.js on       # 全部有効化
```

**仕組み**: 有効なファイルを `*.off` にリネームして無効化する（Devin は `.off` を読み込まない）。

| 対象 | 無効化されるもの |
|---|---|
| `AGENTS.md` → `AGENTS.md.off` | 常時ルール |
| `.devin/hooks.v1.json` → `.off` | 全フック（品質注入・安全ガード・終了チェック等） |
| `.devin/config.json` → `.off` | permissions 設定 |
| `.devin/agents/` → `agents.off/` | カスタムサブエージェント全て |
| `.devin/skills/<name>` → `<name>.off/` | 各スキル（`swe-toggle` のみ残る） |

- 反映は**次のセッションから**
- オフにしても `swe-toggle` スキルは残るので、「enhanceをつけて」で復帰可能
- 手動で戻す場合は `*.off` を元の名前にリネームするだけ

## 各設定の効果

### rules/ — 常時ルール

「計画→実装→レビュー→報告」のワークフローを毎回強制する。
「理解と思考の質」セクションで、意図を読む・言い換える・既存の美意識に調和する・体験として考える、を常時ルール化。
Plan モードの承認ステップは無いが、品質の土台になる。

### hooks/ — ライフサイクルフック

| ファイル | イベント | 役割 |
|---|---|---|
| `quality-gate.js` | UserPromptSubmit | 毎回のプロンプトに常時ルールを注入 |
| `session-context.js` | SessionStart | プロジェクト概要（stack・scripts・git branch）を起動時に注入 |
| `reinject-rules.js` | PostCompaction | コンテキスト圧縮後に常時ルールを再注入（圧縮で忘れない） |
| `command-guard.js` | PreToolUse (exec) | `rm -rf`・`sudo`・`git push --force` 等を物理ブロック。`npm install` に `--save-exact` を自動付与。Bypass モードでも有効 |
| `permission-gate.js` | PermissionRequest (exec) | git status/diff・ファイル閲覧・`npm test` 等の安全な読み取り系コマンドを自動承認（確認プロンプト削減） |
| `auto-check.js` | PostToolUse (edit/write) | JS/Python/JSON の構文チェック・prettier自動整形・セッションdirtyマーカー作成 |
| `exec-watch.js` | PostToolUse (exec) | 同一コマンド2連敗 or 失敗3連続で「アプローチを変えよ」と介入（空回り防止） |
| `stop-verify.js` | Stop | 編集があったセッションのみ検証を実行（`npm test`/`lint` 優先、無ければテストファイル走査）。失敗時は block |
| `session-end.js` | SessionEnd | セッションのマーカー類を掃除（.devin/ の肥大化防止） |
| `shared-rules.js` | — | quality-gate / reinject-rules 共通のルール文 |

ルールより確実に毎回効く（AGENTS.md は長いと読み飛ばされることがある）。

```bash
# 動作確認
node .devin/hooks/quality-gate.js </dev/null
node .devin/hooks/command-guard.js <<< '{"tool_input":{"command":"rm -rf /"}}'
```

読み込み確認はセッション内で `/hooks`。

### tests/ — フックのテスト

```bash
node --test tests/
```

全フックの入出力（ブロック判定・approve・状態ファイル）を `node:test` で検証。フックを改造したら必ず実行すること。

### agents/ — カスタムサブエージェント

| ファイル | 用途 |
|---|---|
| `deep-search.md` | 網羅的なコードベース調査（読み取り専用） |
| `reviewer.md` | diff のコードレビュー専用 |
| `test-runner.md` | テストスイート実行と結果レポート |
| `test-writer.md` | 変更に対するテストの新規作成・更新（実行まで行う） |
| `docs-writer.md` | コードに合わせたドキュメント更新（日英両対応） |
| `debugger.md` | バグの根本原因分析（再現→切り分け→仮説ランキング。修正はしない） |
| `security-auditor.md` | セキュリティ監査（インジェクション・秘密情報・認証不備など） |
| `design-critic.md` | UX・ゲームフィール・一貫性の批評（体験の質を見る） |

使い方: 「deep-search サブエージェントで〜を調べて」と指示、または AGENTS.md のルールで自動選択。

### permissions/ — 権限設定

`config.json` の `permissions` セクションに記述。

- `allow-project.json` — よく使うコマンドを事前許可（プロンプト削減）
- `locked-down.json` — 書き込みは必ず確認、危険コマンドは deny（堅牢重視）
- `ci.json` — CI/自動化向け。テスト・ビルド・lint は許可、commit/push/install は確認

構文: `Read(glob)` / `Write(glob)` / `Exec(prefix)` / `Fetch(pattern)` / ツール名

### skills/ — スキル

特定タスクの手順を SKILL.md にまとめ、`/スキル名` または自動呼び出しで実行。

| スキル | 用途 |
|---|---|
| `deep-research` | Web検索→情報源の実読→横断検証→構造化レポート。最新情報・比較・根拠が必要な質問向け |
| `commit-message` | git diff から規約に沿ったコミットメッセージを生成 |
| `health-check` | テスト→diffレビュー→影響範囲調査をサブエージェントで回し統合レポート |
| `bugfix` | バグ修正の定型フロー（再現確立→原因切り分け→修正→検証） |
| `handoff` | 作業状態を `.devin/handoff.md` に書き出し、セッション間の引き継ぎを可能にする |
| `deep-think` | 構造化思考プロトコル（言い換え→発散→洞察→収束）。設計判断・トレードオフ検討向け |
| `swe-toggle` | enhance 設定のオン/オフ切り替え（オフ状態でも残る） |

### mcp/ — MCPサーバー設定例

Web検索・ドキュメント参照を強化するMCPサーバーの設定例。
`mcp_config.example.json` を `.devin/mcp_config.json`（プロジェクト）または `%APPDATA%\devin\mcp_config.json`（グローバル）にコピーして使う。
context7（ライブラリdocs検索・キー不要）/ brave-search（要APIキー）/ fetch / deepwiki（GitHub repo のドキュメントQ&A・リモートHTTP）を収録。詳細は `mcp/README.md`。

## 組み合わせ例

**品質重視フル構成（このプロジェクトに適用済み）**
- `rules/AGENTS.md` + `hooks/quality-gate.js` でワークフロー強制（バグ予測・予防込み）。コード変更タスクは計画提示→ユーザー承認まで実装禁止（Planモード相当を全セッションで強制）
- `hooks/command-guard.js` で危険コマンドを物理ブロック
- `hooks/stop-verify.js` で終了前にテストを実際に実行
- `hooks/auto-check.js` + `reinject-rules.js` + `session-context.js` で編集時検証・圧縮後復元・起動時コンテキスト
- `agents/` の6種（deep-search / reviewer / test-runner / docs-writer / debugger / security-auditor）
- `.devin/config.json` の permissions で定型コマンドを事前許可
- 必要に応じて `/plan` で計画承認、`Alt+T` で思考レベル上げ

**速度重視**
- 権限モードを `/accept-edits` or `/bypass`
- ルール・フックは最小限に（`node swe-enhance/toggle.js off` で一括無効化も可）
