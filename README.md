# 炮火阵地 · Artillery Duel

网页版回合制炮击对战：弹道受重力与风力影响，命中造成伤害并炸出可破坏地形弹坑，先削减对方 HP 者胜。支持单人对抗 AI（三档难度）、同屏双人热座与 AI 演示三种模式。

## 运行

零构建、零依赖、零网络：直接用浏览器打开仓库根 `index.html`（file:// 直开即可），或任意静态服务器：

```sh
python3 -m http.server 8000
# 访问 http://localhost:8000/
```

## 玩法

- 回合制：你与 AI 轮流射击，每回合风力随机刷新。
- 调整角度与力度发射；弹道为抛物线并受风横向推拉。
- 命中或近炸都会破坏地形（挖出弹坑）；把对手炸下悬崖、或削空其 HP 即获胜。
- 五种弹种：标准炮弹（无限）、重锤弹（慢速重弹、受风小、伤害巨大、限量 3）、集束弹（命中后分裂 5 枚子弹二次爆炸、限量 2）、三连散射（炮口分裂 3 发扇形弹幕、限量 4）、钻地弹（钻入地表延时引爆、弹坑巨大、限量 2）。
- 两种道具（各限量 1，使用消耗本回合）：修复包（Q，恢复 30 HP）、护盾（E，下次受击伤害减半）。
- 地形主题池：草地 / 荒漠 / 雪原，每局随机（配色与起伏形态互异，挖掘/贴地行为一致）。
- AI 难度三档：新兵 / 老兵 / 精英（主菜单选择，仅作用于玩家局的 AI 误差分级，精英最准）。

## 模式

- **单人对抗 AI**：菜单「开始游戏」。
- **双人热座**：菜单「双人热座」或 `index.html?two=1`。P1/P2 严格轮流亲自操作（非本回合方的操作调用被拒、弹药不动），回合横幅与 HUD 标明当前操作者，任一方 HP 归零判负；对局过程以 `[two]` 前缀逐回合输出到控制台（局开始双方名 / 每回合操作者 / 局结束胜者与统计）。
- **AI 演示**：菜单「观看 AI 演示」或 `index.html?demo=1`，AI vs AI 自动循环，每局结果以 `[demo]` 前缀输出到控制台。

## 操作

| 按键 | 功能 |
| --- | --- |
| ← → 或 A D | 调整角度 |
| ↑ ↓ 或 W S | 调整力度 |
| 1 - 5 | 切换弹种（标准/重锤/集束/散射/钻地） |
| Q / E | 使用道具（修复包 / 护盾，消耗本回合） |
| 空格 / 回车 | 发射 |
| 鼠标拖拽 | 从炮台拖出方向与力度预览轨迹，松开发射 |
| M | 静音 / 取消静音（WebAudio 合成音效） |
| H | 游戏内操作说明 |
| R | 重开一局（保持当前模式） |
| Esc | 回到主菜单 |

## 开发工具

```sh
sh scripts/smoke_file.sh            # file:// 直开冒烟（canvas 挂载 + 零异常）
sh scripts/smoke_http.sh            # http 静态服务冒烟
sh scripts/smoke_demo.sh            # demo 模式完整循环冒烟（[demo] 日志 + 零异常）
sh scripts/smoke_two_player.sh      # 双人热座冒烟（?two=1 + [two] 日志 + 零异常）
sh scripts/smoke_keys.sh            # 键盘面冒烟（合成键事件：菜单回车开局/弹种键 4/道具键 q/重开键 R + 零异常）
node scripts/diag_ai_stats.js 12         # 离线 AI 对战统计（双方胜负分布 / 命中率）
node scripts/diag_fire_guard.js          # 发射弹药防线与 AI 弹种同步的机械锚
node scripts/diag_behavior_anchors.js    # AC 行为防回退锚：风力→弹道 / 命中→地形挖掘 / 拖拽→发射参数
node scripts/diag_input_keys.js          # 键盘面接线机械锚：经 Input 层真实 keydown 监听器逐键驱动（开局/弹种/道具/重开/胜负面再来一局）
node scripts/diag_two_player.js          # 双人热座机械锚：入口接线 / 严格轮流（含非本回合方拒绝负路径）/ 胜负 / [two] 观测面 / HUD 操作者标识
node scripts/diag_difficulty.js          # AI 难度三档机械锚：菜单入口 / 生效范围 / 命中率单调分级（大样本）/ updateAI→plan 难度接线
node scripts/diag_terrain_themes.js      # 地形主题池机械锚：描述表互异 / 生成/挖掘/压平跨主题一致
node scripts/diag_weapons_pool.js        # 武器道具池机械锚：池盘点 / 三路径漏斗防线 / 道具防线与护盾实弹 / HUD 存量文本面
node scripts/diag_balance.js             # 平衡性观测：单行 JSON（分弹种使用/伤害期望/各难度档胜率）+ DIAG_OK
```

## 代码结构

全部为原生 JS（无框架、无构建、经典 script 加载，全局命名空间 `AG`）：

- `js/util.js` — 工具函数与弹道物理（纯函数，实弹 / AI 解算 / 轨迹预览共用）+ `[demo]`/`[two]` 日志通道
- `js/audio.js` — WebAudio 合成音效（惰性初始化、可静音）
- `js/terrain.js` — 可破坏地形（1D 高度图 + 弹坑挖掘 + 离屏缓存 + 三主题池）
- `js/weapons.js` — 五弹种定义、道具池（AG.Items）与实体（炮台 / 弹丸 / 粒子 / 飘字）
- `js/ai.js` — 内置 AI（弹道解算两阶段搜索 + 难度三档误差注入 + 弹种策略）
- `js/view.js` — 渲染（世界 / HUD / 菜单 / 胜负 / 帮助，全程序化绘制）
- `js/input.js` — 键鼠输入
- `js/game.js` — 状态机（pve/demo/two 三模式）、回合流转、发射/道具唯一漏斗、主循环（固定步长逻辑 + rAF 渲染）
