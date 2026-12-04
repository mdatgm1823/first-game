# first-game-artillery-2 · 完成度盘点（规划轮审读留痕）

日期：2026-12-05（UTC+8 深夜）。标尺：「高完成度网页版 Artillery Game」。
对象：迭代分支 first-game-artillery-2-p1 起点树（= 已交付 commit 95fb530 内容）。
盘点方式 = 实玩观测（demo 机械面）+ 全量代码审读（js/ 共 2179 行 + index.html + scripts/），
差距条目全部给出机械证据或 file:line 审读依据。

## 一、当前交付健康度（实玩/机械观测留痕）

- `sh scripts/smoke_demo.sh 900000` → `DEMO_SMOKE_OK rounds=29 player_wins=5 ai_wins=9`，
  零未捕获异常、零资源缺失，完整循环（开局→互射→胜负→自动续局）机械可观测。
- `node scripts/diag_ai_stats.js 16` → `first_mover_wins=7 second_mover_wins=9 timeout=0 nan=0,
  avg_rounds=13.8, shots=221, hits=95, hit_rate=43%`：双方都可能赢、无死局、无 NaN。
- `node scripts/diag_fire_guard.js` / `node scripts/diag_behavior_anchors.js` → 全过
  （弹药防线、风力→弹道、命中→挖掘、拖拽→发射参数链条均有锚）。
- `node --check js/*.js` 全部通过。
- 结论：基础面完整且健康，剩余差距全部在「内容深度 / 手感 juice / 体验完整性」三个产品维度。

## 二、差距清单（G1–G10，按价值排序，逐条有据）

| # | 维度 | 差距 | 证据（审读留痕 / 实验留痕） |
| --- | --- | --- | --- |
| G1 | 体验完整性 | 窗口/分辨率适配错位：非 16:10 视口下点击/拖拽坐标系统性偏移，letterbox 无感知 | 实验（/tmp 探针页, chrome-headless-shell）：1000×800 视口 `rect=1000x800` 而 `contentScale=0.7813`（内容实际 1000×625，上下 letterbox 87.5px）；`object-fit: contain`（index.html:23）生效于 canvas 绘制，但 `toGameCoords`（js/input.js:77-83）按元素全矩形换算 → 点击内容顶缘映射为 y≈87 而非 0；1600×800 视口左右 letterbox 各 160px 同理。全库无 resize 处理（grep `resize\|matchMedia\|devicePixelRatio` 零命中） |
| G2 | 体验完整性 | 设置零持久化：静音/音量/操作习惯刷新即丢，无音量调节 | grep `localStorage\|sessionStorage` 全库零命中；`AG.Audio` master 音量硬编码 0.5（js/audio.js:17），无音量面 |
| G3 | 体验完整性 | 无暂停：对局中 Esc 直接回菜单弃局，无 pause 状态 | js/input.js:33-37（Esc → `game.toMenu()`）；js/game.js 状态机仅 `menu/play/gameover`（js/game.js:12-13），无暂停相位 |
| G4 | 内容深度 | 模式单一：仅 PvE + AI 演示，无同屏双人热座（炮术游戏经典形态） | `startGame(demo)` 唯一入口（js/game.js:64-100）；`isAITurn()` 非 demo 即 AI 固定执黑（js/game.js:110-112） |
| G5 | 内容深度 | AI 难度无分层：新手与高手面对同一条误差曲线 | 误差公式固定（js/ai.js:114-116：`rand(0.8,2.6)+round*0.1` 等），无档位输入 |
| G6 | 内容深度 | 地形单主题：只有草皮/泥土一种风格，重开局只有形状差异 | 调色板硬编码（js/terrain.js:96-106），`generate` 无主题参数 |
| G7 | 内容深度 | 武器/道具池浅：仅 3 弹种、零道具 | `AG.Weapons.LIST` 3 项（js/weapons.js:7-36）；无道具系统（全库无 Items/Perks 模块） |
| G8 | 手感 juice | 命中反馈无层次：直击/近炸/擦过同一种反馈，无 hit-stop、无击杀慢镜头 | 结算公式单一（js/game.js:180-192：白闪+飘字+震动均与等级无关）；`beginDeathSequence` 无时间缩放（js/game.js:202-212）；主循环恒定 1/60 步长无 timeScale 通道（js/game.js:563-564） |
| G9 | 手感 juice | 音效无分层、无环境声、无音乐：爆炸单层合成，菜单/对局静默 | `explode` 单 noise+双 tone（js/audio.js:100-105）；无 wind 环境层、无 BGM（js/audio.js 全文审读） |
| G10 | 平衡数据 | 平衡性数据薄：只有汇总胜负/命中率，无分弹种/难度分布 | `diag_ai_stats.js` 输出仅 first/second/timeout/hit_rate（脚本审读）；新武器道具与难度分档后无观测面 |

## 三、切片映射（恰 2 轮，边界互斥不漏）

- **i1 = first-game-artillery-2-i1（内容与模式深化）**：G4、G5、G6、G7、G10
  ——同屏双人热座、AI 难度三档、地形主题池、武器/道具池扩充、平衡性观测扩展。
- **i2 = first-game-artillery-2-i2（手感打磨与体验收口）**：G1、G2、G3、G8、G9
  ——letterbox 感知适配修复、设置持久化+设置面板、暂停菜单、命中反馈分层（hit-stop/击杀演出）、音效分层+风声+BGM。

边界判据：i1 动「可玩内容」（模式/难度/地形/武器道具/平衡观测面），i2 动「表现与体验」
（输入映射/持久化/暂停/反馈层次/音频）。两集合与 G1–G10 的并集恰好互斥覆盖；
依赖方向单一（i1 引入的难度档位会被 i2 的设置持久化引用，i2 在后收口）。

## 四、机械观测面约定（两轮共用）

- 冒烟沿用已实证模板：`scripts/smoke_file.sh` / `smoke_http.sh` / `smoke_demo.sh`（回归底线）。
- 新增行为各配零依赖 diag 锚（stub canvas/document + 泵帧形状，沿用
  `scripts/diag_behavior_anchors.js` / `diag_ai_stats.js` 已实证模板）：
  i1 → `diag_two_player.js`、`diag_difficulty.js`、`diag_terrain_themes.js`、
  `diag_weapons_pool.js`、`diag_balance.js`、`smoke_two_player.sh`；
  i2 → `diag_viewport.js`、`diag_settings.js`、`diag_pause.js`、`diag_juice.js`、`diag_audio_layers.js`。
- 断言零依赖：/bin/sh 单命令，脚本内不引第三方库；产品代码不为断言加后门
  （测试锚只经由产品公开面/纯函数重构面驱动）。
- demo 面约定不变：`index.html?demo=1` + 控制台 `[demo]` 前缀逐局输出；
  双人面新增 `?two=1` + `[two]` 前缀逐回合输出（新增观测面，不改 demo 约定）。
