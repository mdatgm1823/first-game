# 炮火阵地 · Artillery Duel

网页版回合制炮击对战：弹道受重力与风力影响，命中造成伤害并炸出可破坏地形弹坑，先削减对方 HP 者胜。支持单人对抗 AI（三档难度）、同屏双人热座与 AI 演示三种模式。

## 运行

零构建、零依赖、零网络：直接用浏览器打开仓库根 `index.html`（file:// 直开即可），或任意静态服务器：

```sh
python3 -m http.server 8000
# 访问 http://localhost:8000/
```

任意窗口尺寸/分辨率下均可玩：画布按 `object-fit: contain` 居中（letterbox 区域不遮挡内容），指针坐标经 letterbox 感知换算，点击/拖拽落点与所见内容一致。

## 玩法

- 回合制：你与 AI 轮流射击，每回合风力随机刷新。
- 调整角度与力度发射；弹道为抛物线并受风横向推拉。
- 命中或近炸都会破坏地形（挖出弹坑）；把对手炸下悬崖、或削空其 HP 即获胜。
- 五种弹种：标准炮弹（无限）、重锤弹（慢速重弹、受风小、伤害巨大、限量 3）、集束弹（命中后分裂 5 枚子弹二次爆炸、限量 2）、三连散射（炮口分裂 3 发扇形弹幕、限量 4）、钻地弹（钻入地表延时引爆、弹坑巨大、限量 2）。
- 两种道具（各限量 1，使用消耗本回合）：修复包（Q，恢复 30 HP）、护盾（E，下次受击伤害减半）。
- 地形主题池：草地 / 荒漠 / 雪原（缺省每局随机，可在设置中固定偏好；配色与起伏形态互异，挖掘/贴地行为一致）。
- AI 难度三档：新兵 / 老兵 / 精英（仅作用于玩家局的 AI 误差分级，精英最准）。
- **命中四级反馈**：擦过 / 近炸 / 直击 / 击杀的反馈逐级增强——震幅分层、飘字样式与字号分层、命中音高上行；直击触发短顿帧（hit-stop），击杀触发慢镜头演出后恢复原速。
- **设置持久化**：音量 / 静音 / AI 难度 / 地形偏好 / 音乐开关自动保存到本机浏览器存储（隐私模式等存储不可用时静默回落默认值，零异常）。
- **音效分层**：爆炸按威力分层（低频冲击 + 噪声碎裂 + 回声尾）、环境风声随风力调制、菜单与对局各有程序化合成 BGM；静音一键全关，音量设置全局生效。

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
| P 或 Esc | 暂停 / 继续（对局中；暂停面板：继续 / 重开 / 回主菜单 / 设置；设置面板在位时先关面板不切换暂停） |
| M | 静音 / 取消静音（WebAudio 合成音效） |
| H | 游戏内操作说明 |
| R | 重开一局（保持当前模式） |
| Esc（菜单/胜负面） | 回到主菜单 |

## 设置面板

主菜单「设置」或对局中暂停面板「设置」打开：音量（5 档）/ 静音 / AI 难度 / 地形偏好 / 音乐开关。全部调整立即生效并自动保存；面板按钮走与游戏按钮同一命中面。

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
node scripts/diag_input_keys.js          # 键盘面接线机械锚：经 Input 层真实 keydown 监听器逐键驱动（开局/弹种/道具/重开/胜负面再来一局/暂停切换）
node scripts/diag_two_player.js          # 双人热座机械锚：入口接线 / 严格轮流（含非本回合方拒绝负路径）/ 胜负 / [two] 观测面 / HUD 操作者标识
node scripts/diag_difficulty.js          # AI 难度三档机械锚：菜单入口 / 生效范围 / 命中率单调分级（大样本）/ updateAI→plan 难度接线
node scripts/diag_terrain_themes.js      # 地形主题池机械锚：描述表互异 / 生成/挖掘/压平跨主题一致
node scripts/diag_weapons_pool.js        # 武器道具池机械锚：池盘点 / 三路径漏斗防线 / 道具防线与护盾实弹 / HUD 存量文本面
node scripts/diag_balance.js             # 平衡性观测：单行 JSON（分弹种使用/伤害期望/各难度档胜率）+ DIAG_OK
node scripts/diag_viewport.js            # 视口适配机械锚：letterbox 感知指针换算纯函数（16:10 恒等 / 竖向 / 横向 letterbox 映射与钳制）+ 按钮命中与拖拽共用同一换算（真实 pointer 监听器驱动）
node scripts/diag_settings.js            # 设置持久化机械锚：全字段往返 / 存储不可用与异常注入静默降级 / 设置面板 buttonAt 命中面逐按钮驱动 / 面板在位 Esc 关面板 / boot 恢复接线
node scripts/diag_pause.js               # 暂停菜单机械锚：aim/flight/postfx 三相位时钟冻结 / 面板四动作（继续/重开/回菜单/设置入口）/ 叠加态 Esc/P 语义（面板在位先关面板、零残留）/ 菜单与胜负面负路径 / 暂停态动作拒绝
node scripts/diag_juice.js               # 命中四级反馈机械锚：平地确定性四等级场景对比 hit-stop / 震幅单调 / 慢镜头与恢复原速 / 飘字分层 / 命中音高分层
node scripts/diag_audio_layers.js        # 音效分层机械锚（记录型 stub AudioContext）：无手势零触碰 / 爆炸低频层与碎裂层分档 / 风声单调调制 / BGM 调度与静音全关 / 音量生效面 / 命中音高
```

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
- `js/audio.js` — WebAudio 合成音效（惰性初始化、可静音、音量面；爆炸分层 / 风声环境层 / 合成 BGM / 命中音高分层）
- `js/settings.js` — 设置持久化（localStorage 全防御读写：音量/静音/难度/地形偏好/音乐，异常静默降级）
- `js/terrain.js` — 可破坏地形（1D 高度图 + 弹坑挖掘 + 离屏缓存 + 三主题池）
- `js/weapons.js` — 五弹种定义、道具池（AG.Items）与实体（炮台 / 弹丸 / 粒子 / 飘字，飘字支持等级样式）
- `js/ai.js` — 内置 AI（弹道解算两阶段搜索 + 难度三档误差注入 + 弹种策略）
- `js/view.js` — 渲染（世界 / HUD / 菜单 / 设置面板 / 暂停面板 / 胜负 / 帮助，全程序化绘制）+ 按钮单一来源
- `js/input.js` — 键鼠输入（letterbox 感知指针换算纯函数 `gameCoordsFromRect`：按钮命中与拖拽共用）
- `js/game.js` — 状态机（pve/demo/two 三模式）、回合流转、发射/道具唯一漏斗、命中四级反馈与时间缩放通道、暂停冻结、主循环（固定步长逻辑 + rAF 渲染）
