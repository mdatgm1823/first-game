# 合入对账留痕补正 · first-game-artillery-6-r0

> 本文件是第六编排 r0 善后轮的留痕补正工件：更正 merge commit 5dfc372
> message 内一处文件计数笔误（r1 Challenger C1，P2 pending 的处置）。
> 已入历史的 merge commit 不重写——重写已 pin 的历史成本大于收益，
> 对账结论本身正确且可机械复核；以本文件承载正确计数与机械复核判据。

## 笔误位置与正确值

merge commit 5dfc372 message「冲突处置」节写：

> s2 自分叉点 d511123 的 16 个改动文件与 main 侧同期改动文件（docs/ 3 文件）零重叠（comm 对账为空）

其中「docs/ 3 文件」为计数笔误：分叉点 d511123 到 ca426ee（合并时 main
tip）的 main 侧改动实际为 **4 个 docs 文件**：

- docs/backlog/game-evolution.md
- docs/orchestrations/first-game-artillery-5-record.md
- docs/orchestrations/first-game-artillery-6-plan.json
- docs/orchestrations/first-game-artillery-6-record.md

机械源：`git diff --name-only d511123 ca426ee`（恰 4 行，与上列清单
逐行一致）。

## 对账结论不受影响

零重叠对账结论本身正确：s2 侧 16 文件
（`git diff --name-only d511123 first-game-artillery-5-s2`）与上列
main 侧 4 文件零交集（comm 对账为空），零冲突即处置结论。r1 Challenger
已独立复核对账为空、AC1 全判据复核通过——本笔误仅留痕文本内计数失实，
不影响合入正确性（s2 侧 16 文件在合并结果 HEAD 中与 s2 tip 逐位一致，
`git diff first-game-artillery-5-s2 HEAD` 对 16 文件为空）。

## 处置留痕

- 来源：r1 Challenger C1（P2 pending，2026-12-05）——「留痕忠实性缺口」
- 处置：以本文件补正计数与清单（修正已入历史的 merge message 成本大于
  收益，Challenger 判词同款；对账面机械可复核，留痕补正落仓库工件）
- 复核判据：本文件「笔误位置与正确值」节清单恰 4 条，且与
  `git diff --name-only d511123 ca426ee` 输出逐行一致
