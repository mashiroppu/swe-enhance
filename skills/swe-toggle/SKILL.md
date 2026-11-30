---
name: swe-toggle
description: swe-enhance 設定群（AGENTS.md・hooks・agents・skills・permissions）のオン/オフを切り替える。ユーザーが「enhanceを切って/つけて」「設定をオフにして」等と言った時に使う。
allowed-tools:
  - exec
---

プロジェクトルートで以下を実行する:

- 状態確認: `node swe-enhance/toggle.js status`
- オフ: `node swe-enhance/toggle.js off`
- オン: `node swe-enhance/toggle.js on`

実行後、結果をユーザーに報告する。反映は次のセッションからであること、オフにすると AGENTS.md のルール・全フック・カスタムエージェント・スキル（このスキルを除く）・権限設定が無効になることを伝える。

このスキル自身はオフ状態でも使える（オフにしても swe-toggle は残る設計）。
