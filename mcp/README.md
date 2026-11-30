# MCP 設定例

Devin の MCP サーバー設定。`mcp_config.example.json` をコピーして使う。

## 配置先

| スコープ | パス |
|---|---|
| プロジェクト | `<repo>/.devin/mcp_config.json` |
| グローバル | `%APPDATA%\devin\mcp_config.json` |

## 収録しているサーバー例

| サーバー | 用途 | 必要なもの |
|---|---|---|
| `context7` | ライブラリ・フレームワークの最新ドキュメント検索 | なし（npx のみ） |
| `brave-search` | Web検索（Brave Search API） | `BRAVE_API_KEY`（要APIキー取得） |
| `fetch` | URLのコンテンツ取得をMCP経由で | `uvx`（Python環境） |
| `deepwiki` | GitHubリポジトリのドキュメントQ&A（"how does X work in repo Y"） | なし（リモートHTTP） |

## 注意

- `brave-search` は APIキーが必要: https://brave.com/search/api/
- MCP サーバーは外部コマンドを実行するため、信頼できるものだけ入れる
- 権限で `mcp__<server>__*` の allow/deny が使える（例: `"allow": ["mcp__context7__*"]`）
- 設定後は `/mcp` で接続状態を確認
