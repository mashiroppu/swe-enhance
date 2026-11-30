# SWE モデル特化プロファイル

この enhance 一式は **SWE モデル専用** でチューニングしている。
Claude / GPT / Gemini 等の他モデルは使わない前提（サブエージェントも `model: swe` で固定）。

## SWE の特性と対策の対応

| SWE の傾向 | 対策（この enhance での実装） |
|---|---|
| 速いが計画を飛ばしがち | AGENTS.md「計画は省略しない」+ quality-gate フックで毎回注入 |
| テスト・検証を省略しがち | stop-verify フックで終了前チェック、AGENTS.md で検証を完了条件化 |
| 自信満々に間違える | 「曖昧さは推測しない」ルール、deep-search/reviewer サブエージェントで別の目を入れる |
| 長考・停止することがある | `Alt+T` で思考レベルを下げる。頻発するなら `/bug` で報告 |
| 簡単なタスクは十分速い | permissions プリセットで定型コマンドを自動許可し、速さを活かす |

## モデル運用（SWE のみ）

| 状況 | 対応 |
|---|---|
| 通常 | `swe`（最新ファミリーに自動解決） |
| 速さ優先 | `swe-1-6-fast` |
| 長考・停止した | `Alt+T` で思考レベルを下げる → ダメなら `Esc` でキャンセルして再送 |
| 品質が足りないと感じる | 他モデルに逃げず、`Alt+T` で思考レベルを上げる + `/loop` でレビュー強化 |

## SWE で効きやすい enhance コンポーネント

- **効く**: AGENTS.md の計画強制、stop-verify、command-guard、permissions
- **やや過剰かも**: deep-research（Web調査は SWE の守備範囲外。必要時だけ使う）

## サブエージェントのモデル

カスタムサブエージェントは `model:` を書かなければルーター任せ（SWE 以外が選ばれる可能性あり）。
**SWE 専用にするには全エージェントに `model: swe` を明記する** — このライブラリの agents/ は全て `model: swe` 設定済み。

```yaml
---
name: reviewer
description: ...
model: swe   # SWE 固定（ルーターに任せると他モデルが選ばれることがある）
---
```
