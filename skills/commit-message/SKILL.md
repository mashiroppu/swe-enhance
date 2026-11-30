---
name: commit-message
description: git の変更内容から規約に沿ったコミットメッセージを生成する
allowed-tools:
  - exec
  - read
---

現在の git diff / git status を確認し、以下の規約でコミットメッセージを提案する。

規約:
- 1行目: 変更の種類 + 要約（例: `feat:`, `fix:`, `refactor:`, `docs:`）
- 本文: なぜその変更が必要かを簡潔に
- 50文字以内を目安、専門用語は避ける

提案後、ユーザーが承認したら `git add` と `git commit` まで実行する。
