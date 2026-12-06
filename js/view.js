/* 炮火阵地 · 渲染层（暮光战线 TWILIGHT FRONT 视觉管线 · 原生分辨率直绘）：
 * 「世界是模型，界面是仪器」两 pass 分层管线——
 *   世界 pass：地形/单位/弹丸/粒子/氛围/远山以物理分辨率矢量直接绘入主
 *     画布（逻辑坐标系 1280×800 经 setTransform 映射物理像素，镜头三窗+
 *     shake 变换作用于世界变换——逻辑与全部绘制调用零迁移）；世界缓存
 *     （地形/天空）随适配物理分辨率预渲染（resize 低频事件重建）。
 *   界面 pass：顶栏/现场 HUD 文字/菜单/面板/帮助/径向轮文字全分辨率暮光
 *     精绘，直接画在主画布（文字物理分辨率光栅化——可读性自保）。
 * 〔artillery-9-s1 渲染管线重定标〕低清像素缓冲 pixelBuf / 调色板量化
 * quantizePass / 常驻 bloom 链 bloomPass 三段退役（F1 块化/F2 量化坍缩/
 * F4 辉光雾/F5 缩放采样/F6 读回往返逐项拔除——调查固化档案
 * docs/design/artillery-7-hi-def.md §四）；canvas 物理分辨率 =
 * 视口 CSS × dprEff（设备像素 1:1 优先 + 物理面积上限 8.4M 兜底——
 * computeCanvasMetrics 纯函数，与 gameCoordsFromRect 构成 contain 互逆对），
 * 1:1 域内重采样环节在数学上不存在（无低清缓冲→无 blit→无 CSS 缩放插值）；
 * 「强调/能量感」职责由常驻 bloom 迁移到手绘径向光晕盘（radial-gradient
 * 圆盘 + lighter 合成，零缓冲零读回零缩放；POSTFX.tierGlow/weaponGlow
 * 令牌表保留、glowAlpha 分层语义不变——消费面迁移为光晕盘参数）。
 * 拟真现场 HUD（炮手的手）：量角器弧/蓄力环/径向反馈轮/弹种徽标/键位幽灵
 * 渐进披露——生命周期状态由 game 侧固定步长时钟逻辑步推进（fieldHud），
 * 渲染只经 fieldHudState 公开纯函数读取（禁 rAF 驱动逻辑）；现场元素随
 * 镜头变换与世界层对位（运镜语法），文字本身保持全分辨率矢量精绘。
 * 动效面：按钮 hover/按下过渡（缩放 + 辉光呼吸，状态由 game 挂固定步长时钟
 * 推进、渲染只读取）、标题入场演出（逐字滑入 + 辉光脉冲，进度由 titleProgress
 * 纯函数承载）。全部程序化绘制，零素材；按钮布局由 buttons() 单一来源提供，
 * input 命中检测共用。 */
AG.View = (function () {
  var util = AG.Util;
  var motion = AG.Motion;
  var tokens = AG.Tokens;
  var W = 1280, H = 800;

  var FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", monospace';

  /* —— 按钮（几何面与历史一致：input 命中检测共用） —— */
  function difficultyLabel(game) {
    var d = (typeof AG.AI !== 'undefined' && AG.AI.DIFFICULTIES)
      ? AG.AI.DIFFICULTIES[game.difficulty] : null;
    return d ? d.name : '老兵';
  }

  /* 对手人格 label（难度选择器同构）：中立显示缺省名；可选人格显示
   * 军衔 · 代号（身份层：宿敌可被称呼与记忆）。 */
  function personaLabel(game) {
    var R = AG.Rivals;
    if (!R) return '中立';
    var id = R.normalize(game && game.persona);
    if (id === R.NEUTRAL_ID) return '中立（无档案）';
    var p = R.PERSONAS[id];
    return p ? p.rank + ' · ' + p.code : '中立（无档案）';
  }

  function menuButtons(game) {
    /* 九入口布局（对手人格选择加入——难度选择器同构，插在对局配置区末）：
     * h=42 / 步长 45 紧凑重排（语义不变：id 序 diff→start→timed→wild→
     * two→demo→persona→settings→help；既有按钮相对次序保持——
     * buttons 索引消费面 diag_motion [1]='start' 不破） */
    var y = 288, step = 45, h = 42;
    function btn(id, label) {
      var b = { id: id, x: W / 2 - 150, y: y, w: 300, h: h, label: label };
      y += step;
      return b;
    }
    return [
      btn('diff', 'AI 难度：' + difficultyLabel(game) + ' ▸'),
      btn('start', '开始游戏（对抗 AI）'),
      btn('timed', '限时决斗（' + (tokens.TIMED ? tokens.TIMED.turnSeconds : 15) + ' 秒/回合）'),
      btn('wild', '活局战场（事件 · 规则武器）'),
      btn('two', '双人热座（P1/P2 轮流）'),
      btn('demo', '观看 AI 演示'),
      btn('persona', '对手人格：' + personaLabel(game) + ' ▸'),
      btn('settings', '设 置'),
      btn('help', '操作说明')
    ];
  }
  function overButtons() {
    return [
      { id: 'again', x: W / 2 - 320, y: 560, w: 300, h: 56, label: '再来一局' },
      { id: 'menu', x: W / 2 + 20, y: 560, w: 300, h: 56, label: '返回主菜单' }
    ];
  }
  /* —— 触控一等交互件注册面（d2：J3/J4/J5 人机功效判据的机械承载面，
   * diag_touch_reach 锚消费；常量结构——实例化经纯函数，逐帧零 alloc） ——
   *
   * META_BAR（play 态元操作栏，下半中央带）：
   *   J4 拇指弧带：件中心 y = 689 ≥ 440（=800×0.55）、x 域 ⊂ 下半中央带
   *   [213.33,1066.67]；J3 命中区 98×98 画布px（=0.45 系数律下 44.1 CSS px
   *   触控下限）、相邻边缘间距 27 画布px（=12.15 CSS px 误触防线）；
   *   J5 安全区：y+h=738 ≤ 753.3（最差支持档底 inset 21 CSS px ÷0.45）、
   *   x 域 ⊂ [104.4,1175.6]（左右 inset 47 CSS px ÷0.45）。
   *   弹种/道具两钮为操作者面条件件（人类行动方在场才实例化——与徽标
   *   F5 门禁同语义），隐藏时连续重排、间距恒 27。
   *
   * 顶部 40×40 小钮（mute/helpbtn）= 热区外既有件（J4 条款：等效替代路径
   *   = META_BAR meta.mute / meta.help；指针路径保留——d1 信息架构基线）。 */
  var META_BAR = {
    y: 640, size: 98, gap: 27,
    items: [
      { id: 'meta.pause', label: '暂停' },
      { id: 'meta.wheel', label: '弹种' },
      { id: 'meta.item', label: '道具' },
      { id: 'meta.restart', label: '重开' },
      { id: 'meta.help', label: '帮助' },
      { id: 'meta.mute', label: '声音' }
    ]
  };
  /* meta.wheel / meta.item 的操作者面门禁（activeActor 在场） */
  function metaBarItemLive(game, id) {
    if (id !== 'meta.wheel' && id !== 'meta.item') return true;
    return typeof game.activeActor === 'function' && game.activeActor() !== null;
  }
  /* —— META_BAR 装备舱体语汇（8b-db J11；artillery-9-s1 迁移主 ctx）——
   * 运营者裁定：底部全分辨率大色块直绘（平滑渐变+圆角+描边）与像素世界
   * 层脱节——控制件以异物形态贴在像素世界层上。db 重构为像素层舱体；
   * artillery-9-s1 像素层退役后舱体迁主 ctx 屏幕坐标固定层，块状像素
   * 形态保持（META_UNIT=4 逻辑px 单位=META_ICONS 低清单位——图标表坐标
   * ×UNIT 映射，观感块大小不变；见 drawMetaBarHulls 注），零 fillText
   * 纪律保持。文字标签保持全分辨率 26px J1 关键档 + 暗描边衬底（J2 链）。
   * 命中注册面几何不动（98×98/gap27/y=640——J3/J4/J5 锚原样绿）。
   * footprint 判据（「墙」的成因是连续高对比大面）：每件视觉体 ≤64×52
   * 逻辑px、常态总 visual ≤ legacy 6×98×98=57,624px²
   * 的 45%（=25,930.8；6×64×52=19,968=34.6%——判据是上界不是目标值）。
   * 显著性双态：驻留 dim（暗框+暗里+暗图标——可发现性保留：渲染面在场
   * 不整体淡出）/ 交互 accent 点亮（buttonFx hoverT/pressT 面扩展）。 */
  var META_HULL = {
    w: 64, h: 52,   /* 视觉体尺寸（画布px；J11 footprint 上界） */
    topInset: 4,    /* 舱体顶距命中域顶（y=644） */
    labelDy: 78     /* 标签中心距命中域顶（y=718——26px 文字域 ⊂ [640,738]） */
  };
  /* 块状像素图标表（低清单位坐标，舱体 16×13 内；纯 fillRect 零文字——
   * P4 分层纪律；形态 glance 可辨：暂停=双竖块 / 弹种=轮四象块 / 道具=
   * 十字 / 重开=回转 C 环+箭头块 / 帮助=问号块 / 声音=喇叭+声波块） */
  var META_ICONS = {
    'meta.pause': [[5, 4, 2, 5], [9, 4, 2, 5]],
    'meta.wheel': [[4, 3, 3, 3], [9, 3, 3, 3], [4, 7, 3, 3], [9, 7, 3, 3]],
    'meta.item': [[7, 3, 2, 7], [5, 5, 6, 3]],
    'meta.restart': [[4, 3, 8, 2], [4, 3, 2, 5], [4, 8, 6, 2], [10, 6, 2, 4]],
    'meta.help': [[5, 2, 6, 2], [9, 4, 2, 3], [8, 7, 2, 2], [7, 10, 2, 2]],
    'meta.mute': [[4, 5, 2, 3], [6, 4, 2, 5], [9, 3, 2, 7]]
  };
  /* 展开态 label 状态面（可发现性：同钮 toggle 语义可见——对应弧带展开中
   * 该钮显示「收起」；命中几何与注册面常量不变，label 是实例化换算面） */
  function metaBarLabel(game, id, base) {
    var fh = game.fieldHud;
    if (fh && fh.radial && fh.radial.open) {
      if (id === 'meta.wheel' && fh.radial.kind === 'weapon') return '收起';
      if (id === 'meta.item' && fh.radial.kind === 'item') return '收起';
    }
    return base;
  }
  /* 常量注册面 → 按钮实例（纯函数；条件件隐藏时连续重排） */
  function metaBarButtons(game) {
    var list = [];
    var size = META_BAR.size, gap = META_BAR.gap;
    var live = [];
    var i;
    for (i = 0; i < META_BAR.items.length; i++) {
      if (metaBarItemLive(game, META_BAR.items[i].id)) live.push(META_BAR.items[i]);
    }
    var total = live.length * size + (live.length - 1) * gap;
    var x = (W - total) / 2;
    for (i = 0; i < live.length; i++) {
      list.push({ id: live[i].id, x: x, y: META_BAR.y, w: size, h: size,
        label: metaBarLabel(game, live[i].id, live[i].label) });
      x += size + gap;
    }
    return list;
  }

  /* —— 触控径向弧带几何（弹种/道具展开面：径向轮的拇指弧带适形） ——
   * 扇区沿共同圆心径向排布的大半径浅弧带：圆心沉在画布外下方，扇区带
   * 全部落在 J4 拇指弧带域内（全环轮在「全扇区中心 y≥440 + 轮完整在
   * 画面内 + 扇区命中区≥98 + n≥8」联立下无解——rMid+rOut≤360 画布px
   * 与 rIn≥128 冲突；适形推导见 diag_touch_reach 锚注释与设计档案 §十六）。
   *   J3：径向厚度 = 1160-1062 = 98 画布px；最小弦长（n=10 最挤档）
   *   = 2×1062×sin(2.7°) ≈ 100.1 ≥ 98。
   *   J4：扇区中心（rMid=1111）y ∈ [490.2,587.2] ≥ 440（n=10 档实测；
   *   cy-rMid=489 是带顶点、扇区中心恒偏移 ±w/2 取不到 489）；x ∈
   *   [182.8,1097.2]，画面内三带分类——J4 域判别见 diag_touch_reach T5。
   *   J5：总弧半角 27°——扇区外缘 x=640±1160×sin(27°)=[113.4,1166.6] ⊂
   *   危险区内界 [104.4,1175.6]（最差支持档左右 inset 47 CSS px ÷0.45，
   *   margin 9 画布px）；弧带 y 域 ⊂ [440,654] ≤ 753.3 底安全区内界。
   *   与 META_BAR 命中面不相交（θ≥25.3° 的弧带点 x≥1094 或 ≤186，在
   *   META_BAR x 域外；中间扇区 y≤538 与 META_BAR y=640 净距 ≥27）。 */
  var RADIAL_BAND = {
    cx: 640, cy: 1600,
    rIn: 1062, rOut: 1160,
    halfArc: 27 * Math.PI / 180
  };
  /* 扇区角域（i=0 最左）：φ_i ∈ [-π/2-halfArc+i·w, -π/2-halfArc+(i+1)·w] */
  function radialSectorWidth(n) {
    return (2 * RADIAL_BAND.halfArc) / n;
  }
  /* 扇区命中纯函数（pointerdown 事件路径；展开态才可命中）。
   * 返回 { kind, idx } 或 null——与 drawRadialBand 同一常量推导。 */
  function radialSectorAt(game, x, y) {
    var fh = game && game.fieldHud;
    if (!fh || !fh.radial || !fh.radial.open) return null;
    var n = fh.radial.entries.length;
    if (n <= 0) return null;
    var dx = x - RADIAL_BAND.cx, dy = y - RADIAL_BAND.cy;
    var r = Math.sqrt(dx * dx + dy * dy);
    if (r < RADIAL_BAND.rIn || r > RADIAL_BAND.rOut) return null;
    var phi = Math.atan2(dy, dx);
    var w = radialSectorWidth(n);
    var rel = phi - (-Math.PI / 2 - RADIAL_BAND.halfArc);
    if (rel < 0 || rel >= n * w) return null;
    return { kind: fh.radial.kind, idx: Math.floor(rel / w) };
  }

  function hudButtons(game) {
    /* play 态：META_BAR 触控一等件（下半中央带）+ 顶部小钮（热区外既有
     * 指针路径保留，J4 替代路径=META_BAR 同动作大钮）；gameover 态：仅
     * 顶部小钮（现状）。 */
    var topBtns = [
      { id: 'mute', x: W - 56, y: 12, w: 40, h: 40, label: game.muted ? '🔇' : '🔊' },
      { id: 'helpbtn', x: W - 104, y: 12, w: 40, h: 40, label: '?' }
    ];
    if (game.state !== 'play') return topBtns;
    return metaBarButtons(game).concat(topBtns);
  }
  /* 设置面板（主菜单与暂停态共用同一行为面）：音量/静音/难度/地形偏好/
   * 音乐/弹道预览。〔artillery-9-s1〕新增「弹道预览」作弊开关（opt-in
   * 教学工具——档案 §八；缺省关、持久化经 AG.Settings.save patch
   * trajectory），back 行随步长下移（步距 62 不变、命中面自适应）。 */
  function themePrefLabel(game) {
    var pref = game.settingsView ? game.settingsView.theme : 'random';
    if (pref === 'random') return '随机';
    var list = AG.Terrain.THEMES;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === pref) return list[i].name;
    }
    return '随机';
  }
  function settingsButtons(game) {
    var vol = (typeof AG.Audio !== 'undefined' && AG.Audio.volume) ? AG.Audio.volume() : 0.5;
    var trajOn = !!(game.settingsView && game.settingsView.trajectory);
    return [
      { id: 'vol', x: W / 2 - 170, y: 268, w: 340, h: 52, label: '音量：' + Math.round(vol * 100) + '% ▸' },
      { id: 'mute', x: W / 2 - 170, y: 330, w: 340, h: 52, label: '静音：' + (game.muted ? '开' : '关') + ' ▸' },
      { id: 'diff', x: W / 2 - 170, y: 392, w: 340, h: 52, label: 'AI 难度：' + difficultyLabel(game) + ' ▸' },
      { id: 'theme', x: W / 2 - 170, y: 454, w: 340, h: 52, label: '地形偏好：' + themePrefLabel(game) + ' ▸' },
      { id: 'music', x: W / 2 - 170, y: 516, w: 340, h: 52,
        label: '音乐：' + ((typeof AG.Audio !== 'undefined' && AG.Audio.musicEnabled && AG.Audio.musicEnabled()) ? '开' : '关') + ' ▸' },
      { id: 'trajectory', x: W / 2 - 170, y: 578, w: 340, h: 52, label: '弹道预览：' + (trajOn ? '开' : '关') + ' ▸' },
      { id: 'back', x: W / 2 - 170, y: 640, w: 340, h: 52, label: '返回' }
    ];
  }
  /* 暂停面板四动作：继续 / 重开 / 回主菜单 / 设置入口 */
  function pauseButtons(game) {
    return [
      { id: 'resume', x: W / 2 - 150, y: 330, w: 300, h: 52, label: '继 续' },
      { id: 'restart', x: W / 2 - 150, y: 400, w: 300, h: 52, label: '重开一局' },
      { id: 'pausemenu', x: W / 2 - 150, y: 470, w: 300, h: 52, label: '回主菜单' },
      { id: 'pausesettings', x: W / 2 - 150, y: 540, w: 300, h: 52, label: '设 置' }
    ];
  }
  /* play 态热面按钮缓存（d2 第 2 轮 C3 处置：命中路径零新建——同态复用
   * 同一实例数组，buttonAt 返回的按钮对象跨事件稳定；updateButtonFx 的
   * 逐帧 buttons() 消费同享零 alloc）。键 = game 引用 + 数字签名；签名位
   * 覆盖 hudButtons 的全部逐事件可变依赖：muted（顶部小钮 label）、
   * 操作者门禁（meta.wheel/item 条件件）、settingsOpen（不可达防御位——
   * 未暂停热面行为面保持既有 hudButtons 语义）、弧带开合与 kind（第 3 轮
   * C2 处置：metaBarLabel 展开态换算「收起」消费 fh.radial.open/kind——
   * 签名漏位时缓存命中返回 label 停旧值的实例，与 metaBarButtons 实时
   * 重建不等价；位 8=开合、位 16/32=weapon/item）。菜单/暂停/胜负/设置面板
   * 面为低频交互面，维持每次重建（标签随面板态联动，不在 J6 帧预算面）。 */
  var btnCache = { game: null, sig: -1, list: null };
  function buttons(game) {
    if (game.state === 'menu') {
      return game.settingsOpen ? settingsButtons(game) : menuButtons(game);
    }
    if (game.state === 'gameover') return overButtons().concat(hudButtons(game));
    /* play 态：暂停面板 / 暂停中的设置面板 / 常规 HUD（缓存面） */
    if (game.paused) {
      return game.settingsOpen ? settingsButtons(game) : pauseButtons(game);
    }
    var sig = (game.muted ? 1 : 0)
      | (metaBarItemLive(game, 'meta.wheel') ? 2 : 0)
      | (game.settingsOpen ? 4 : 0)
      | (game.fieldHud && game.fieldHud.radial && game.fieldHud.radial.open ? 8 : 0)
      | (game.fieldHud && game.fieldHud.radial && game.fieldHud.radial.kind === 'weapon' ? 16 : 0)
      | (game.fieldHud && game.fieldHud.radial && game.fieldHud.radial.kind === 'item' ? 32 : 0);
    if (btnCache.game === game && btnCache.sig === sig && btnCache.list) return btnCache.list;
    btnCache.game = game;
    btnCache.sig = sig;
    btnCache.list = hudButtons(game);
    return btnCache.list;
  }
  function buttonAt(game, mx, my) {
    var list = buttons(game);
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) return b;
    }
    return null;
  }

  /* —— 世界主题解析 —— */
  function worldId(game) {
    return (game && game.worldThemeId) || 'grassland';
  }
  function themeOf(game) {
    return tokens.forTheme(worldId(game));
  }

  /* —— 画布适配器（artillery-9-s1 原生分辨率交付的机械承载面） ——
   * computeCanvasMetrics(viewportW, viewportH, dpr)：纯函数——contain 语义
   * 居中 letterbox 换算 cssW/cssH、DPR 策略 = 设备像素 1:1 优先 + 物理面积
   * 上限兜底（cssW×cssH×DPR² ≤ 8.4M 时 dprEff=DPR——1:1 设备像素域，宿主
   * 零插值：iPhone DPR3 全系 2.96–3.16M / iPad 3.15M / 桌面 1080p@DPR2 与
   * 4K@DPR1 8.29M 全部入域；仅物理面积超上限组合〔iMac 5K 级〕钳到上限，
   * dprEff=sqrt(8.4M/(cssW×cssH))——例外域宿主插值显式声明）；k/ox/oy =
   * setTransform 逻辑→物理映射（ox/oy 消化 css 尺寸整数舍入的亚物理px
   * letterbox）。与 AG.Input.gameCoordsFromRect 构成 contain 互逆对
   * （S2 锚 diag_render_native 机械承载：任一支持视口 rect↔逻辑坐标往返
   * 恒等——含 css 尺寸整数舍入的 ≤0.5 逻辑px 舍入界）。
   * 缺省 metrics = 1:1（physW=W/physH=H/k=1/ox=oy=0）——stub 断言环境
   * （无 resize 事件、画布矩形恒 1280×800）与真实宿主未适配首帧行为同形，
   * 既有锚与渲染行为零牵动。 */
  var CANVAS_MAX_AREA = 8.4e6; /* 物理面积上限 px（1:1 域判据——档案 §五丙-2） */
  var metrics = null;
  function defaultMetrics() {
    return { viewportW: W, viewportH: H, dpr: 1, scale: 1,
      cssW: W, cssH: H, dprEff: 1, physW: W, physH: H,
      k: 1, ox: 0, oy: 0, oneToOne: true };
  }
  function computeCanvasMetrics(viewportW, viewportH, dpr) {
    var vW = (typeof viewportW === 'number' && isFinite(viewportW) && viewportW > 0) ? viewportW : W;
    var vH = (typeof viewportH === 'number' && isFinite(viewportH) && viewportH > 0) ? viewportH : H;
    var d = (typeof dpr === 'number' && isFinite(dpr) && dpr > 0) ? dpr : 1;
    var scale = Math.min(vW / W, vH / H);
    var cssW = Math.max(1, Math.round(W * scale));
    var cssH = Math.max(1, Math.round(H * scale));
    var area = cssW * cssH * d * d;
    var oneToOne = area <= CANVAS_MAX_AREA;
    var dprEff = oneToOne ? d : Math.sqrt(CANVAS_MAX_AREA / (cssW * cssH));
    var physW = Math.max(1, Math.round(cssW * dprEff));
    var physH = Math.max(1, Math.round(cssH * dprEff));
    var k = Math.min(physW / W, physH / H);
    return { viewportW: vW, viewportH: vH, dpr: d, scale: scale,
      cssW: cssW, cssH: cssH, dprEff: dprEff, physW: physW, physH: physH,
      k: k, ox: (physW - W * k) / 2, oy: (physH - H * k) / 2, oneToOne: oneToOne };
  }
  /* 世界/天空/vignette 缓存全部随适配物理分辨率重建（resize 低频事件
   * 承载——帧渲染路径零重建，S3 缓存复用锚面）。 */
  function invalidateCaches() {
    skyCacheMap = {};
    vignette = null;
  }
  function applyCanvasMetrics(canvas, viewportW, viewportH, dpr) {
    metrics = computeCanvasMetrics(viewportW, viewportH, dpr);
    try {
      canvas.style.width = metrics.cssW + 'px';
      canvas.style.height = metrics.cssH + 'px';
      canvas.width = metrics.physW;
      canvas.height = metrics.physH;
    } catch (e) { /* 只读宿主/stub：缺省 1:1 已在位（style 与内部分辨率
      * 同源语义由真实宿主承载） */ }
    invalidateCaches();
    return metrics;
  }
  function canvasMetrics() {
    return metrics || defaultMetrics();
  }

  /* —— 通用绘制小件 —— */
  /* opt（可选）：fontPx 覆盖标签字号（META_BAR 触控一等钮 26=J1 关键判读
   * 档——0.45 最差档 11.7 CSS px→0.30°；菜单/面板按钮缺省 20 保持不变）。 */
  function drawButton(ctx, b, hot, t, th, game, opt) {
    var hovered = hot && hot.id === b.id;
    /* 动效状态由 game 挂固定步长时钟推进（game.buttonFx），渲染只读取：
     * hoverT ∈ [0,1] 渐近、pressT 点击脉冲衰减；缩放 + 辉光呼吸可区分。 */
    var fx = (game && game.buttonFx && game.buttonFx[b.id]) || null;
    var h = fx ? motion.clamp01(fx.hoverT) : 0;
    var pr = fx ? motion.clamp01(fx.pressT) : 0;
    var breathe = 0.5 + 0.5 * Math.sin(t * 4);
    var glow = Math.max(h * (0.55 + 0.45 * breathe), pr);
    var scale = 1 + 0.04 * motion.easeOutCubic(h) - 0.03 * pr;
    var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    var accent = (th && th.ui && th.ui.accent) || '#7fb0e8';
    var accentGlow = (th && th.ui && th.ui.accentGlow) || '#ffb84d';
    ctx.save();
    if (scale !== 1) {
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -cy);
    }
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    var grad = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
    grad.addColorStop(0, motion.mixHex('#2b3a55', '#3d5a80', h));
    grad.addColorStop(1, motion.mixHex('#1e2a40', '#2c4368', h));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = motion.mixHex('#4a5d80', accent, glow);
    ctx.lineWidth = 2 + glow * 1.5;
    ctx.stroke();
    if (glow > 0.02) {
      ctx.shadowColor = accentGlow;   /* 辉光呼吸（hover 渐近 / 按下脉冲） */
      ctx.shadowBlur = glow * 16;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = motion.mixHex('#d6e2f5', '#ffffff', Math.max(h, pr));
    ctx.font = '600 ' + (opt && opt.fontPx ? opt.fontPx : 20) + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    if (hovered) { /* 语义参数保留：hot 仍指示输入面 hover（动效另由 hoverT 承载） */
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* —— 确定性伪随机（星表/氛围粒子种子：无状态可复现） —— */
  function hash01(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  /* —— 世界主题天空缓存（per 主题 id 惰性建、复用不逐帧新建） ——
   * 静态部分：天空渐变 stops + 主题天体 + 体积光晕（月晕/日冕）；
   * 星表随缓存生成（确定性 hash）。动态部分（星闪烁/极光/云）逐帧绘制。
   * 缓存位图随适配物理分辨率建（内部 setTransform 缩放、绘制逻辑按逻辑
   * 坐标不变——resize 经 invalidateCaches 清缓存重建）。 */
  var skyCacheMap = {};
  function ensureSky(th) {
    var m = canvasMetrics();
    var entry = skyCacheMap[th.id];
    if (entry) return entry;
    var c = document.createElement('canvas');
    c.width = m.physW;
    c.height = m.physH;
    var g = c.getContext('2d');
    if (g && typeof g.setTransform === 'function') {
      g.setTransform(m.physW / W, 0, 0, m.physH / H, 0, 0);
    }
    var grad = g.createLinearGradient(0, 0, 0, H);
    for (var i = 0; i < th.sky.stops.length; i++) {
      grad.addColorStop(th.sky.stops[i][1], th.sky.stops[i][0]);
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    /* 主题天体 + 体积光晕（三层 radial 光环） */
    var ce = th.celestial;
    for (var hI = 3; hI >= 1; hI--) {
      var rg = g.createRadialGradient(ce.x, ce.y, 0, ce.x, ce.y, ce.haloR * hI / 1.5);
      rg.addColorStop(0, ce.haloColor + (0.3 / hI).toFixed(2) + ')');
      rg.addColorStop(1, ce.haloColor + '0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(ce.x, ce.y, ce.haloR * hI / 1.5, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = ce.kind === 'sun' ? 'rgba(255, 236, 190, 0.98)' : 'rgba(240, 240, 220, 0.92)';
    g.beginPath();
    g.arc(ce.x, ce.y, ce.r, 0, Math.PI * 2);
    g.fill();
    if (ce.bite) { /* 月牙咬口（近似天色圆叠出弦月） */
      g.fillStyle = th.sky.stops[1] ? th.sky.stops[1][0] : th.sky.stops[0][0];
      g.beginPath();
      g.arc(ce.x - ce.r * 0.45, ce.y - ce.r * 0.3, ce.r * 0.86, 0, Math.PI * 2);
      g.fill();
    }
    /* 星表（确定性生成一次，随缓存复用） */
    var stars = null;
    if (th.stars) {
      stars = [];
      for (var s2 = 0; s2 < th.stars.count; s2++) {
        stars.push({
          x: hash01(s2 * 3 + 1) * W,
          y: hash01(s2 * 7 + 5) * 300,
          r: 0.5 + hash01(s2 * 11 + 9) * 1.1,
          tw: hash01(s2 * 13 + 2) * Math.PI * 2
        });
      }
    }
    entry = { canvas: c, stars: stars };
    skyCacheMap[th.id] = entry;
    return entry;
  }

  /* —— 三层视差远山（无状态纯函数 + 互异速度因子） ——
   * 位移量 = -camX * factor；factor 两两不等 ⇒ 同镜头偏移下三层位移量
   * 机械互异（diag_art_tokens 的锚面）。 */
  function ridgeOffset(factor, camX) {
    return -camX * factor;
  }
  function ridgeY(th, layer, x, camX) {
    var r = th.ridges[layer];
    var px = x + ridgeOffset(r.factor, camX);
    return r.baseY + Math.sin(px * r.freq) * r.amp + Math.sin(px * r.freq * 2.3 + layer * 2.1) * r.amp * 0.4;
  }
  function drawRidges(ctx, th, camX) {
    for (var l = 0; l < th.ridges.length; l++) {
      ctx.fillStyle = th.ridges[l].color;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (var x = 0; x <= W; x += 32) {
        ctx.lineTo(x, ridgeY(th, l, x, camX));
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
    }
  }

  /* —— 主题氛围粒子（无状态纯函数：位置 = f(seed, time, wind)） ——
   * 三种运动模式互异（沙尘水平疾驰 / 飘雪下落 + 侧漂 / 萤火悬浮闪烁），
   * 水平漂移速度全部随风力线性调制（atmosVel 公开面）。 */
  function wrap(v, range) {
    return ((v % range) + range) % range;
  }
  function atmosVel(kind, wind) {
    if (kind === 'sand') return { vx: 40 + wind * 14, vy: 0 };
    if (kind === 'snow') return { vx: 10 + wind * 5, vy: 26 };
    return { vx: 4 + wind * 2.2, vy: 0 }; /* firefly */
  }
  function atmosPos(kind, seed, time, wind) {
    var v = atmosVel(kind, wind);
    if (kind === 'sand') {
      return {
        x: wrap(seed.x + v.vx * time, W),
        y: seed.y + Math.sin(time * 2.1 + seed.p) * 8,
        a: 0.5
      };
    }
    if (kind === 'snow') {
      return {
        x: wrap(seed.x + v.vx * time + Math.sin(time * 0.9 + seed.p) * 14, W),
        y: 40 + wrap(seed.y - 40 + v.vy * time, 560),
        a: 0.75
      };
    }
    /* firefly：缓慢漂移 + 悬浮摆动 + 呼吸闪烁 */
    return {
      x: wrap(seed.x + v.vx * time + Math.sin(time * 0.5 + seed.p) * 22, W),
      y: seed.y + Math.sin(time * 0.8 + seed.p * 2) * 16,
      a: 0.25 + 0.6 * Math.abs(Math.sin(time * (0.6 + seed.f) + seed.p))
    };
  }
  function drawAtmos(ctx, th, game) {
    var P = th.particles;
    ctx.save();
    for (var i = 0; i < P.count; i++) {
      var seed = {
        x: hash01(i * 17 + 3) * W,
        y: 60 + hash01(i * 23 + 7) * 480,
        p: hash01(i * 29 + 11) * Math.PI * 2,
        f: hash01(i * 31 + 13)
      };
      var pos = atmosPos(P.kind, seed, game.time, game.wind);
      ctx.globalAlpha = pos.a;
      ctx.fillStyle = P.colors[i % P.colors.length];
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, P.size * (0.7 + 0.6 * ((i % 5) / 5)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /* —— 极光幕（极光冻原专属，波动幕帘 + additive：上缘波动、垂直渐隐，
   * 避免硬边实心带） —— */
  /* 极光上缘波动（公开纯函数：绘制与机械锚共用同一实现）。
   * 相位推进项 time*(0.5+band*0.22) 使固定 x 的 wob 随时间跨零摆动
   * （diag_art_tokens SD3 的符号穿越锚面）；幅度包络项随时间缓变。 */
  function auroraWob(au, band, x, time) {
    return Math.sin(x * 0.004 + time * (0.5 + band * 0.22)) * au.amp
      * (0.6 + 0.4 * Math.sin(x * 0.0013 - time * 0.35));
  }
  function drawAurora(ctx, au, time) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var b = 0; b < au.colors.length; b++) {
      var y0 = au.baseY + b * 30;
      var grad = ctx.createLinearGradient(0, y0 - au.amp, 0, y0 + 170);
      grad.addColorStop(0, au.colors[b] + '0)');
      grad.addColorStop(0.35, au.colors[b] + '0.11)');
      grad.addColorStop(1, au.colors[b] + '0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, y0 + 170);
      for (var x = 0; x <= W; x += 32) {
        ctx.lineTo(x, y0 + auroraWob(au, b, x, time));
      }
      ctx.lineTo(W, y0 + 170);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /* —— 天空动态层 —— */
  var CLOUDS = [
    { x: 140, y: 110, s: 1.3, spd: 6 },
    { x: 560, y: 180, s: 0.9, spd: 10 },
    { x: 940, y: 90, s: 1.1, spd: 8 }
  ];
  function drawCloud(ctx, x, y, s, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 36 * s, 0, Math.PI * 2);
    ctx.arc(x + 40 * s, y + 6 * s, 28 * s, 0, Math.PI * 2);
    ctx.arc(x - 38 * s, y + 10 * s, 24 * s, 0, Math.PI * 2);
    ctx.arc(x + 8 * s, y - 16 * s, 26 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  /* —— 天空动态层时间动态（公开纯函数：绘制与机械锚共用同一实现，
   * diag_art_tokens SD 组锚面）—— */
  /* 星闪烁：0.4..1.0 呼吸（时间项 time*0.8 + 星相位 phase） */
  function starTwinkle(time, phase) {
    return 0.4 + 0.6 * Math.abs(Math.sin(time * 0.8 + phase));
  }
  /* 云漂移：基准风速 8 + wind 调制（drift*time 项），随时间持续右移 */
  function cloudX(cl, time, wind) {
    var drift = 8 + wind * 1.6;
    return ((cl.x + time * cl.spd + drift * time * 0.3) % (W + 360)) - 180;
  }
  function drawSky(ctx, th, game) {
    var entry = ensureSky(th);
    /* 缓存位图物理分辨率、目标域逻辑 W×H（世界变换内 5 参形式——位图
     * 经 setTransform 映射占满逻辑面，物理像素 1:1 无缩放采样） */
    ctx.drawImage(entry.canvas, 0, 0, W, H);
    /* 星（闪烁） */
    if (entry.stars && th.stars) {
      for (var i = 0; i < entry.stars.length; i++) {
        var s = entry.stars[i];
        var tw = starTwinkle(game.time, s.tw);
        ctx.fillStyle = 'rgba(' + th.stars.rgb + ', ' + (0.5 * tw).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    /* 极光幕（波动） */
    if (th.aurora) drawAurora(ctx, th.aurora, game.time);
    /* 云（主题色，随风缓漂） */
    for (var c = 0; c < CLOUDS.length; c++) {
      var cl = CLOUDS[c];
      var cx = cloudX(cl, game.time, game.wind);
      drawCloud(ctx, cx, cl.y, cl.s, th.clouds.color);
    }
  }

  function drawWindStreaks(ctx, game, th) {
    ctx.save();
    ctx.strokeStyle = 'rgba(210, 225, 255, 0.14)';
    ctx.lineWidth = 1.5;
    var dir = game.wind >= 0 ? 1 : -1;
    var len = 6 + Math.abs(game.wind) * 1.8;
    for (var i = 0; i < game.windStreaks.length; i++) {
      var st = game.windStreaks[i];
      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(st.x - dir * len, st.y + Math.sin(game.time * 3 + i) * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* —— 坦克 —— */
  function tankGroundY(tank, terrain) {
    var gy = terrain.groundY(tank.x);
    return gy === null ? tank.y : gy;
  }

  /* —— 回合归属的世界层拟真编码（行动方脚下聚光椭圆 + 呼吸动势）——
   * 意图门（比文字快多少）：视线在战场即见谁行动（glance ≤0.2s 答
   * 「现在谁打」），顶栏简报条文字为双层冗余；聚光主题 accent 色
   * （=行动/agency 色彩语义，入色板量化闭包）。 */
  function drawSpotlight(ctx, tank, y, game, th) {
    ctx.save();
    ctx.globalAlpha = 0.3 + 0.12 * Math.sin(game.time * 4);
    ctx.fillStyle = th.ui.accent;
    ctx.beginPath();
    ctx.ellipse(tank.x, y + 3, 40, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = th.ui.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(tank.x, y + 3, 44, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /* —— 弹种装填形态标识（世界层拟真：弹种=炮口装填标识形态差异）——
   * 意图门（比文字快多少）：glance 认形态知弹种（形态是主编码、色辅
   * 助——P3 形态先于尺寸），徽标（仪器层）仍给名字+存量精确读数，
   * 双层冗余。纯图形零文字（P4 分层纪律：文字不进低清层）。 */
  var LOAD_GLYPHS = {
    standard: 'dot', heavy: 'block', cluster: 'cluster', triple: 'fan',
    bunker: 'spike', bounce: 'chevron', gravity: 'spiral', build: 'brick',
    swap: 'swap', echo: 'echo'
  };
  function drawLoadGlyph(ctx, x, y, wpId, color) {
    var kind = LOAD_GLYPHS[wpId] || 'dot';
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    if (kind === 'dot') {
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'block') {
      ctx.fillRect(x - 4, y - 4, 8, 8);
    } else if (kind === 'cluster') {
      ctx.beginPath(); ctx.arc(x, y + 2, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x - 4, y - 3, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 4, y - 3, 2.2, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'fan') {
      ctx.beginPath();
      ctx.moveTo(x - 5, y + 3); ctx.lineTo(x, y - 5);
      ctx.moveTo(x, y + 3); ctx.lineTo(x, y - 6);
      ctx.moveTo(x + 5, y + 3); ctx.lineTo(x, y - 5);
      ctx.stroke();
    } else if (kind === 'spike') {
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 4); ctx.lineTo(x + 4, y - 4); ctx.lineTo(x, y + 5);
      ctx.closePath(); ctx.fill();
    } else if (kind === 'chevron') {
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 3); ctx.lineTo(x + 2, y); ctx.lineTo(x - 4, y + 3);
      ctx.moveTo(x + 4, y - 3); ctx.lineTo(x - 2, y); ctx.lineTo(x + 4, y + 3);
      ctx.stroke();
    } else if (kind === 'spiral') {
      ctx.beginPath(); ctx.arc(x, y, 5, 0.4, 4.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 2.2, 2.6, 6.6); ctx.stroke();
    } else if (kind === 'brick') {
      ctx.fillRect(x - 5, y, 10, 3);
      ctx.fillRect(x - 3, y - 4, 6, 3);
    } else if (kind === 'swap') {
      ctx.beginPath();
      ctx.moveTo(x - 6, y - 2); ctx.lineTo(x + 6, y - 2);
      ctx.moveTo(x - 6, y + 2); ctx.lineTo(x + 6, y + 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 6, y - 2); ctx.lineTo(x + 2, y - 5);
      ctx.moveTo(x - 6, y + 2); ctx.lineTo(x - 2, y + 5);
      ctx.stroke();
    } else { /* echo：回波双弧 */
      ctx.beginPath(); ctx.arc(x, y, 3, -0.9, 0.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 6, -0.7, 0.7); ctx.stroke();
    }
    ctx.restore();
  }

  function drawTank(ctx, tank, terrain, isActive, game, th) {
    var gy = tankGroundY(tank, terrain);
    var x = tank.x, y = gy;
    var col = tank.color;

    ctx.save();
    /* 回合归属世界层编码：行动方脚下聚光（先画圈再画车体——圈在脚下） */
    if (isActive && !tank.dead) drawSpotlight(ctx, tank, y, game, th);

    /* 损伤=车体姿态：重损车体向受创侧倾斜（HP 比例 → ≤0.09rad≈5°）——
     * glance 辅助通道（与损伤烟同源）。只旋车体块、不旋炮管/炮塔：
     * 显示角度必须与逻辑弹道角严格一致（I3 修正循环的失真防线）。 */
    var hpRatio = Math.max(0, tank.hp) / tank.maxHp;
    var dmgTilt = (1 - hpRatio) * 0.09 * (tank.idx === 0 ? 1 : -1);
    ctx.save();
    if (dmgTilt > 0.004) {
      ctx.translate(x, y - 6);
      ctx.rotate(dmgTilt);
      ctx.translate(-x, -(y - 6));
    }
    /* 履带底盘 */
    ctx.fillStyle = '#2e3542';
    roundRect(ctx, x - 24, y - 12, 48, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#454e60';
    for (var i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(x - 18 + i * 9, y - 6, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    /* 车身 */
    ctx.fillStyle = col;
    roundRect(ctx, x - 18, y - 22, 36, 12, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, x - 18, y - 22, 36, 5, 3);
    ctx.fill();
    ctx.restore();
    /* 炮管（不随损伤姿态旋转——显示角=逻辑弹道角） */
    var a = tank.barrel.angle * Math.PI / 180;
    var bx = x + tank.facing * Math.cos(a) * 34;
    var by = y - 12 - Math.sin(a) * 34;
    ctx.strokeStyle = '#d8dee9';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y - 14);
    ctx.lineTo(bx, by);
    ctx.stroke();
    /* 炮塔圆顶 */
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y - 18, 9, Math.PI, 0);
    ctx.fill();
    /* 弹种装填形态标识（当前行动方炮塔上方——世界层弹种编码） */
    if (isActive && !tank.dead) {
      var wp = AG.Weapons.entryAt(tank.weaponIdx);
      drawLoadGlyph(ctx, x, y - 33, wp.id, wp.coreColor);
    }

    /* 受击白闪 */
    if (tank.flash > 0) {
      ctx.globalAlpha = Math.min(1, tank.flash * 4);
      ctx.fillStyle = '#ffffff';
      roundRect(ctx, x - 24, y - 26, 48, 26, 6);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    /* 头顶信息贴签（名字/HP 条/数字铭牌）不进低清层——由界面 pass
     * drawTankLabels 全分辨率精绘（像素层保持精灵本体纯图形）。 */

    /* 当前行动方指示箭头（上下浮动；主题强调色 = bloom 强调元素） */
    if (isActive && !tank.dead) {
      var bob = Math.sin(game.time * 5) * 4;
      ctx.fillStyle = th.ui.accent;
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 78 + bob);
      ctx.lineTo(x + 8, y - 78 + bob);
      ctx.lineTo(x, y - 68 + bob);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /* —— 风向旗（世界层拟真：风=旗面方向与摆幅）——
   * 意图门（比文字快多少）：旗面指向即风向、摆动幅度∝风速（glance
   * ≤0.2s 答「风往哪边、多大」），风值铭牌/顶栏风值给精确读数（双层
   * 冗余）；环境粒子流向（atmosPos 风∈速度项）为第二拟真通道。锚定
   * 两坦克中点地形（地形塌陷旗随地面下沉——拟真彩蛋），地形穿孔则
   * 不画（旗杆悬空失真防线）。 */
  function drawWindFlag(ctx, game, th) {
    if (!game.tanks || game.tanks.length < 2) return;
    var midX = (game.tanks[0].x + game.tanks[1].x) / 2;
    var gy = game.terrain ? game.terrain.groundY(midX) : null;
    if (gy === null) return;
    var strength = Math.min(1, Math.abs(game.wind) / 10);
    var dir = game.wind >= 0 ? 1 : -1;
    var t = game.time;
    var poleH = 46;
    ctx.save();
    /* 旗杆 */
    ctx.strokeStyle = '#39435a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(midX, gy);
    ctx.lineTo(midX, gy - poleH);
    ctx.stroke();
    /* 旗面：三角旗指向风向；长度∝strength；摆幅∝strength */
    var flap = Math.sin(t * (2.2 + strength * 5)) * (2 + strength * 7);
    var flagLen = 8 + strength * 26;
    var flagH = 6 + strength * 4;
    ctx.fillStyle = th.ui.accent;
    ctx.beginPath();
    ctx.moveTo(midX, gy - poleH);
    ctx.lineTo(midX, gy - poleH + flagH);
    ctx.lineTo(midX + dir * flagLen, gy - poleH + flagH / 2 + flap);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* —— 现场铭牌防遮挡求解（8b-db：J7-J10 判据的机械承载面）——
   * 意图门（P7 信息不压载体）：#7 d1「锚定在信息主体旁」的三件套堆叠
   * （名字 y-78 / HP 条 y-50 / HP 数字 y-36）建在炮塔正上方争议空域，
   * 探针实证（scripts/probe_plate_occlusion.js）车体/炮塔 120/120、炮管
   * 段 120/120、行动方箭头/装填标识/首回合幽灵各 60/60 交叠——任何固定
   * 偏移都落在某遮挡物域内。本轮交付：①三件套合并单排铭牌（名字 18px
   * 次要档 + HP 色带 + 数字 22px 读数档一排——信息不删减、J1 档位逐项
   * 保持）；②遮挡求解器（择位=状态纯函数 J9：候选槽依序搜索、与遮挡
   * 集合交空即定槽）；③回退分级（J10：候选槽全阻塞→微芯片〔名字+数字
   * 紧凑体〕→仍阻塞→铭牌抑制，HP 经顶栏简报条冗余承载——信息不丢失）。
   * 判据（设计档案 §八 8.2）：J7 每帧每活铭牌矩形（外扩 6px）∩ 遮挡
   * 集合 = ∅；J8 双方铭牌两两不交；J9 同状态同槽位。 */
  var FIELD_PLATE = {
    w: 196, h: 30,        /* 单排铭牌（名字域 96 + 色带 30 + 数字域 38 + 内边距） */
    chipW: 152, chipH: 22, /* J10 一级回退：名字+数字紧凑体（色带省略） */
    nameW: 96,            /* 名字段固定域（最长名「上尉 · 烬桥」≈90px） */
    bandW: 30,            /* HP 色带宽（形态承载） */
    expand: 6,            /* J7 外扩（锚判据同值） */
    /* 候选槽（相对坦克锚点 (x, gy) 的铭牌中心偏移；确定性优先序：
     * 近坦克优先——信息跟随注意力；dy 负=上方。覆盖域推导：
     * 正上三带（低带 -68 越过 45°/85° 炮管尖端域、高带 -112、顶带 -160
     * 越过徽标上沿）× 上侧两翼 ±148（键位幽灵列 ±76 @ x∓88 外侧；dy=-58
     * ——徽标本体下缘 gy-90 与 -68 档本体上缘 gy-83 间隙恰 6px=外扩
     * 裕量贴边误封（INJ/锚场景矩阵实证 hidden 5/48），-58 档留 10px
     * 净隙）× 远翼 ±216。地面剪影使脚下域（dy>0）恒不可达——不设下槽。
     * r2 按 C1 处置：原 slots[6] 与 slots[4] 逐位重复（死槽位——同坦
     * 求解循环内遮挡/互斥/地形在两次检查间不变，同矩形必同判：slots[4]
     * 成功则 break、slots[6] 永不可达，失败则必然同败——9 枚声明实际
     * 仅 8 个不同位置，第四翼带缺失使可构造态产生不必要铭牌抑制）；
     * 修正为右翼高带 {148,-112}（与 slots[5] 左翼高带对称）——9 枚
     * 两两不同（锚 J7-pre 断言唯一性防死槽位复发）。 */
    slots: [
      { dx: 0, dy: -68 },
      { dx: 0, dy: -112 },
      { dx: 0, dy: -160 },
      { dx: -148, dy: -68 },
      { dx: 148, dy: -58 },
      { dx: -148, dy: -112 },
      { dx: 148, dy: -112 },
      { dx: -216, dy: -68 },
      { dx: 216, dy: -68 }
    ],
    /* J12 归属引导线触发阈值（da）：铭牌中心距坦克锚水平偏离超此值时
     * 引导线显形（铭牌→坦克锚点短线，绘制与求解同源域——世界坐标段）。
     * 语义锚定=车体横向半径同源（plateOcclusion hull 半宽 26）：中心
     * 水平脱离车体正上域即「铭牌已不在信息主体正上」、归属映射需要
     * 引导承载——非手感拍定（离散槽清单 dx∈{0,±148,±216} 下 (0,148)
     * 区间任意阈值判别等价，取语义面）。近体槽（dx=0）零引导线。 */
    leadThreshold: 26
  };
  /* 遮挡集合（状态纯函数；绘制与 diag_field_plate 锚共用同一实现——
   * D1-C1R 教训防线：锚侧不手写几何表，消费本函数+真实绘制 op 双面复核）。
   * 瞬态豁免清单（锚注释声明面）：弹丸/特效（移动高亮）、蓄力环/径向轮
   * （隐没层操作件——调整窗短，入集合致求解抖动）、行动方箭头 ±4 上下
   * 浮动（瞬态振荡——集合取含浮动全域的固定矩形 [gy-87,gy-59]，择位不随
   * time 抖动）。r2 按 C4 处置：量角器度数文本衬底从「整件豁免」改为
   * 「固定包络入集合」——不透明衬底（α=0.82，绘制序在 drawTankLabels
   * 之后=覆盖铭牌）在瞄准调整窗（每次瞄准的高频窗）内与槽 0 铭牌真实
   * 交叠（45° 档 56×14.6px、85° 档 56×27.2px——「信息不压载体」在窗内
   * 不成立）；原豁免理由（度数文本随 barrel.angle 连续变化、逐帧矩形入
   * 集合致求解抖动）成立，但存在不抖动的替代承载：bg 中心绕量角器锚
   * (gauge.x, gauge.y-14) 以半径 56 转动、角域 = barrel.angle clamp
   * [5°,88°]，全角度×全朝向包络 = [cx-84, cx+84] × [cy-70, cy+10]
   * （推导：中心轨迹 dx ∈ cx±[2.0,55.8]、dy ∈ cy-[4.9,56.0]，bg 半宽
   * 28 / 半高 14，取整外一点收域）——「含振荡全域的固定矩形」先例同款
   * （箭头 ±4 bob），入集合零抖动、J9 保持。力度读数 bg 固定于脚下域
   * （y ∈ [gy, gy+24]），地面剪影恒封脚下、无铭牌槽域冲突——不入集合
   * （判别贡献为零）。 */
  function plateOcclusion(game, ti, sArg, gyArg) {
    var tank = game.tanks[ti];
    var gy = (gyArg !== undefined && gyArg !== null) ? gyArg : tankGroundY(tank, game.terrain);
    var x = tank.x;
    var rects = [
      { tag: 'hull', x1: x - 26, x2: x + 26, y1: gy - 24, y2: gy },          /* 车体（含姿态倾斜余量） */
      { tag: 'turret', x1: x - 10, x2: x + 10, y1: gy - 28, y2: gy - 17 }    /* 炮塔圆顶 */
    ];
    /* 炮管段 bbox（当前瞄准角——真实 barrel.angle；线宽 6 半径 3 + 1 裕量） */
    var f = tank.facing, a = tank.barrel.angle * Math.PI / 180;
    var bx = x + f * Math.cos(a) * 34, by = gy - 12 - Math.sin(a) * 34;
    rects.push({ tag: 'barrel', x1: Math.min(x, bx) - 4, x2: Math.max(x, bx) + 4,
      y1: Math.min(gy - 14, by) - 4, y2: Math.max(gy - 14, by) + 4 });
    var s = sArg || fieldHudState(game);
    var isActive = game.turn === ti && game.state === 'play'; /* 与 drawTank 绘制条件同源 */
    if (isActive && !tank.dead) {
      rects.push({ tag: 'glyph', x1: x - 8, x2: x + 8, y1: gy - 41, y2: gy - 25 });  /* 装填形态标识 */
      rects.push({ tag: 'arrow', x1: x - 9, x2: x + 9, y1: gy - 87, y2: gy - 59 });  /* 行动方箭头（含 bob 全域） */
      if (s.badge && s.badge.visible && s.badge.x === tank.x) {
        rects.push({ tag: 'badge', x1: s.badge.x - 110, x2: s.badge.x + 110,
          y1: s.badge.y - 127, y2: s.badge.y - 89 });                                 /* 常驻弹种徽标 */
      }
    }
    /* 量角器度数文本衬底固定包络（r2 C4 处置：绘制条件 s.gauge.visible &&
     * alpha>0.01 与 drawFieldHud 同源；包络锚 (s.gauge.x, s.gauge.y) 与
     * 绘制同源〔tankAnchor 换算〕——kick 后收尾窗跨相位展示在非行动方
     * 坦克上也逐位正确） */
    if (s.gauge && s.gauge.visible && s.gauge.alpha > 0.01) {
      var gcx = s.gauge.x, gcy = s.gauge.y - 14;
      rects.push({ tag: 'gauge', x1: gcx - 84, x2: gcx + 84, y1: gcy - 70, y2: gcy + 10 });
    }
    /* 键位幽灵（隐没层可见条）：fieldHudState.ghosts 的 x 是坦克
     * 锚点、绘制时做 -facing·88 偏移（drawFieldHud gx 同式）——集合域
     * 必须随 facing 偏移到实际绘制域（缺偏移=与绘制域错位 88px 的漏判
     * 面，锚注入检验 INJ-c 实证后修复）。
     * da 修订（F3 不连续缺陷根治）：入集判据 α>0 连续化——8b 镜像阈
     * α>0.3 与绘制可见性不连续（渐变窗 (0,0.3] 内「求解器视为不存在
     * 而画面仍在显形」——幽灵面板穿过铭牌实机硬伤的机制本体）；fieldHudState
     * 的 visible 判据恒为 a>0，本集合与画面同断（J7′b 判据与绘制同域）。
     * 渐变只改 α 不改矩形——「含振荡全域的固定矩形」先例同款（包络域），
     * α 是状态面非随机项、J9′ 确定性保持。 */
    for (var gi = 0; gi < s.ghosts.length; gi++) {
      var gh = s.ghosts[gi];
      if (!gh.visible || gh.alpha <= 0) continue;
      /* ghost 条目状态面锚坦克点；绘制域 = drawFieldHud 同式：x 偏
       * -facing·88、y 偏 -132+索引×26（行序=数组序，跳过不可见条不改行位） */
      var gx = gh.x - (gh.facing || 1) * 88;
      var gy2 = gh.y - 132 + gi * 26;
      rects.push({ tag: 'ghost', x1: gx - 77, x2: gx + 77, y1: gy2 - 14, y2: gy2 + 14 });
    }
    return rects;
  }
  function rectsOverlap(a, b) {
    return !(a.x2 < b.x1 || b.x2 < a.x1 || a.y2 < b.y1 || b.y2 < a.y1);
  }
  function rectHitsAny(r, rects) {
    for (var i = 0; i < rects.length; i++) if (rectsOverlap(r, rects[i])) return true;
    return false;
  }
  function expandRect(r, m) {
    return { x1: r.x1 - m, x2: r.x2 + m, y1: r.y1 - m, y2: r.y2 + m };
  }
  /* 地形剪影：矩形 x 域逐 px 消费真实 groundY（heights 为 1px 列）——
   * 表面最高点升入矩形域（或矩形整体埋入地表下）即交叠 */
  function terrainHits(rect, terrain) {
    var minY = Infinity;
    for (var px = Math.ceil(rect.x1); px <= Math.floor(rect.x2); px++) {
      var hy = terrain.groundY(px);
      if (hy !== null && hy < minY) minY = hy;
    }
    return minY <= rect.y2;
  }
  function slotRect(anchorX, anchorY, slot, w, h) {
    var cx = anchorX + slot.dx, cy = anchorY + slot.dy;
    return { x1: cx - w / 2, x2: cx + w / 2, y1: cy - h / 2, y2: cy + h / 2, cx: cx, cy: cy };
  }
  /* 可视世界域（r2 按 C2 处置：求解器的视口约束面——原实现隐含「候选槽
   * 恒在可视窗内」未声明假设，出生域右缘坦（x≳1082）使右翼/远右槽部分/
   * 完全出屏时 mode='plate' 而画面零呈现（J10 冗余分级不触发、现场铭牌
   * 语汇零在场而系统报告在场）。换算与 applyCameraTransform 同源：相机
   * 锚点 (W/2, H*0.58) 映射屏幕同点——可视世界域 x = [cx ∓ (W/2)/zoom]
   * （cx=W/2+tx）、y = [cy − (H·0.58)/zoom, cy + (H·0.42)/zoom]（相机锚
   * 非画布中心：上距 464、下距 336——zoom=1 时 [tx,tx+W]×[ty,ty+H]）。
   * camera 缺省（menu 态/无 camera 字段）= 全画布窗。shake 随机项不入域
   * （瞬态振荡——入窗判定取 camera 基准域，同弹丸/箭头浮动豁免纪律，
   * J9 防抖动）。 */
  function plateViewport(game) {
    var cam = (game && game.camera) ? game.camera : null;
    var zoom = (cam && cam.zoom > 0) ? cam.zoom : 1;
    var tx = (cam && cam.x) ? cam.x : 0;
    var ty = (cam && cam.y) ? cam.y : 0;
    var cx = W / 2 + tx, cy = H * 0.58 + ty;
    return {
      x1: cx - (W / 2) / zoom, x2: cx + (W / 2) / zoom,
      y1: cy - (H * 0.58) / zoom, y2: cy + (H * 0.42) / zoom
    };
  }
  function inViewport(r, vp) {
    return r.x1 >= vp.x1 && r.x2 <= vp.x2 && r.y1 >= vp.y1 && r.y2 <= vp.y2;
  }
  /* —— 屏幕投影正变换（da J7′a/J7′c 跨坐标系判据的同源换算面）——
   * 铭牌是世界坐标绘制（applyCameraTransform 之下），META_BAR/顶栏/模态
   * 面板是屏幕坐标固定层（相机 restore 后）——「铭牌压暂停按钮」跨坐标
   * 系遮挡从未建模（F1），根治=世界矩形经相机**正变换**入屏幕域比较。
   * 本函数与 applyCameraTransform 同式同源（D1-C1R 防线纪律——禁手写
   * 第二份换算表）：screen = (world − (W/2+tx, H·0.58+ty))·zoom + (W/2,
   * H·0.58)。cam 取 camera 基准域（zoom/x/y——shake 瞬态不入换算，同
   * plateViewport 纪律：入屏判定取 camera 基准域、J9′ 防抖动）；cam 缺省
   * （menu 态/无 camera 字段）= 恒等（zoom=1/tx=ty=0）。da r2 C2 处置：
   * 换算面保持 camera 基准域不变，shake 瞬态缝隙由消费面 bandHit 判据域
   * 外扩吸收（见下）——换算单一职责不混入随机项。 */
  function worldToScreenRect(r, cam) {
    var zoom = (cam && cam.zoom > 0) ? cam.zoom : 1;
    var tx = (cam && cam.x) ? cam.x : 0;
    var ty = (cam && cam.y) ? cam.y : 0;
    var ax = W / 2, ay = H * 0.58;
    function mx(v) { return (v - ax - tx) * zoom + ax; }
    function my(v) { return (v - ay - ty) * zoom + ay; }
    return { x1: mx(r.x1), x2: mx(r.x2), y1: my(r.y1), y2: my(r.y2) };
  }
  /* 屏幕域带（J7′c 候选槽屏幕域约束参考面）：META_BAR 带=命中域 y 带
   * （y=640、size=98——「屏幕域约束以命中域为固定参考面，控制面不重开」
   * J3/J4/J5 几何不动）；顶栏带=简报条全宽带（h=72——顶部小钮 [12,52]
   * ⊂ 带）。带=全宽 y 条带（x 不设限）：按钮带附近铭牌即使不压钮体也压
   * 住带内标签/空白语汇——信息压信息，禁落整带。
   * da r2 C2 处置（shake 瞬态缝隙根治——判据域外扩吸收 shake 峰值）：
   * 求解换算（worldToScreenRect）取 camera 基准域（shake 瞬态不入域——
   * J9′ 纪律），真实绘制帧铭牌随世界层位移 ±SHAKE_PEAK——求解域与绘制
   * 域差一个瞬态项，低洼站位（gy 678-679 实测 gap 1.0-1.3px）的解在
   * shake 朝下帧瞬时入带（「铭牌压暂停按钮」的运镜帧复发形态）。根治=
   * bandHit 判据域向危险方向外扩 SHAKE_PEAK（metaBar 顶上扩——铭牌下移
   * 危险方向；topBar 底下扩——铭牌上移危险方向；带另一缘不扩：位移反
   * 向时铭牌离开带、无瞬时违约面），shake 峰值帧「任何运镜任何帧不入
   * 带」的清单声称真实成立。求解器把危险窗（[640-PEAK,640) 投影域）
   * 视同带内弃选——解自然迁移高带/翼槽或走 J10′ 分级链，命中注册面
   * 98×98/gap27/y=640 几何不动（J3/J4/J5 原样绿）。 */
  var SCREEN_BANDS = {
    metaBar: { y1: META_BAR.y, y2: META_BAR.y + META_BAR.size },
    topBar: { y1: 0, y2: 72 }
  };
  function bandHit(rs) {
    var m = SCREEN_BANDS.metaBar, t = SCREEN_BANDS.topBar;
    /* 惰性取值（加载序 view 早于 game——调用时全模块已就绪）；缺省 0=
     * 聚合面缺位时退回 camera 基准域（判据收窄由锚面 shake 档拦截——
     * INJ-r 注入向量）。 */
    var shake = (typeof AG.Game !== 'undefined' && AG.Game && AG.Game.SHAKE_PEAK) || 0;
    return (rs.y2 >= m.y1 - shake && rs.y1 <= m.y2) || (rs.y2 >= t.y1 && rs.y1 <= t.y2 + shake);
  }
  /* —— 屏幕域遮挡集合（J7′a 域完备——控制面/顶栏/模态三域，状态纯
   * 函数；求解与 diag_field_plate 锚共用同一实现——D1-C1R 防线）——
   * 控制面域（一等质询面 a 实机硬伤②「铭牌压暂停按钮」）：META_BAR
   * 命中域矩形（metaBarButtons 实例——98×98/gap27/y=640 命中注册面
   * 几何不动）+ 装备舱视觉体域（META_HULL 64×52——真实绘制域，命中域
   * 内居中 topInset 4）；顶栏域：简报条全宽矩形（drawBriefingBar
   * fillRect(0,0,W,72)——顶部小钮 ⊂ 带）；模态面板域：paused/help/
   * settingsOpen/gameover 四态全屏遮罩矩形（各自 fillRect(0,0,W,H)
   * 真实 bbox——模态语汇在场时现场铭牌让位模态交互，J10′ 分级链兜底）。
   * 全部屏幕坐标域与铭牌世界外扩矩形经 worldToScreenRect 正变换后的
   * 投影矩形比较——跨坐标系遮挡建模的根治面（F1）。 */
  function screenOcclusion(game) {
    var rects = [];
    if (!game) return rects;
    var play = game.state === 'play';
    if (play && !game.paused) {
      var btns = metaBarButtons(game);
      for (var i = 0; i < btns.length; i++) {
        rects.push({ tag: 'ctrl.hit', x1: btns[i].x, x2: btns[i].x + btns[i].w,
          y1: btns[i].y, y2: btns[i].y + btns[i].h });
      }
      for (i = 0; i < btns.length; i++) {
        var hx = btns[i].x + (btns[i].w - META_HULL.w) / 2;
        var hy = btns[i].y + META_HULL.topInset;
        rects.push({ tag: 'ctrl.hull', x1: hx, x2: hx + META_HULL.w,
          y1: hy, y2: hy + META_HULL.h });
      }
      rects.push({ tag: 'topbar', x1: 0, x2: W, y1: 0, y2: BRIEF_GEO.h });
    }
    var modal = game.help || game.state === 'gameover' || game.settingsOpen
      || (play && game.paused);
    if (modal) rects.push({ tag: 'modal', x1: 0, x2: W, y1: 0, y2: H });
    return rects;
  }
  /* 求解器（状态纯函数 J9′：输入全部来自 game 状态面，无 time/随机项；
   * 输出分级 J10′：plate → chip → hidden；输出 lead=J12 归属引导线
   * 触发面——|槽心x−坦克x| > leadThreshold）。求解序 ti=0→1、槽序=slots
   * 声明序（近体优先序保持——J7′c 重排只增判据不改槽序）——同状态两次
   * 调用逐位同解。r2 C2：候选槽加视口入窗判据（本体矩形 ⊆ plateViewport
   * ——出屏槽位弃选，全阻塞照常走分级链，禁「mode=plate 而画面零呈现」
   * 的报告在场/画面缺在场错位）。
   * r3 按 C1 处置（判据粒度修正）：入窗判定用铭牌本体矩形、非外扩
   * 扩展矩形——外扩 6px 的语义是遮挡判据的防贴边裕量，不复用为视口
   * 域：扩展域入窗曾使「本体完全入窗（完全可视）仅扩展域出窗 1.2px」
   * 的槽位被过严弃选（seed=20261206 run15 实证——出生域右缘坦
   * t1.x=1167 槽 1 本体 [1069,523..1265,553] 完全入窗〔窗右界 1269.8〕
   * 而扩展域 [1063,517..1271,559] 出窗，被迫改道远翼槽）。本体判据
   * 与渲染面同域（drawTankLabels 绘制本体矩形——本体入窗=画面完全
   * 呈现，判据与所见严格一致）。
   * da（J7′a/J7′c 屏幕域约束——实机硬伤②「铭牌压暂停按钮」判据承载）：
   * 外扩域经 worldToScreenRect 正变换（applyCameraTransform 同源——F1
   * 跨坐标系遮挡建模根治）入屏幕域后：① ∩ screenOcclusion（控制面
   * META_BAR 命中+视觉体/顶栏/模态四态）=∅；② ∩（META_BAR 带∪顶栏带）
   * =∅（bandHit——禁落按钮带上方）。低洼站位（gy≳690）的近体槽投影
   * 落按钮带 → 弃选改道高带/翼槽——「铭牌漂至底部中央远离坦克」的
   * 让位形态由近体优先序+分级链兜底约束（槽序不动、让位仍按近体序）。 */
  function plateLayout(game) {
    var out = [];
    if (!game || !game.tanks) return out;
    var taken = [];
    var vp = plateViewport(game);
    var occS = screenOcclusion(game); /* J7′a 屏幕域集合（控制面/顶栏/模态） */
    var cam = (game.state !== 'menu' && game.camera) ? game.camera : null;
    for (var ti = 0; ti < game.tanks.length; ti++) {
      var tank = game.tanks[ti];
      var gy = tankGroundY(tank, game.terrain);
      var occ = plateOcclusion(game, ti, null, gy);
      var sol = null, i, r;
      for (i = 0; i < FIELD_PLATE.slots.length; i++) {
        r = slotRect(tank.x, gy, FIELD_PLATE.slots[i], FIELD_PLATE.w, FIELD_PLATE.h);
        var re = expandRect(r, FIELD_PLATE.expand);
        var rs = worldToScreenRect(re, cam); /* 外扩域正变换入屏幕域（J7′a/J7′c） */
        if (inViewport(r, vp) && !rectHitsAny(re, occ) && !terrainHits(re, game.terrain)
          && !rectHitsAny(re, taken)
          && !bandHit(rs) && !rectHitsAny(rs, occS)) {
          sol = { mode: 'plate', rect: r, w: FIELD_PLATE.w, h: FIELD_PLATE.h, tankIdx: ti,
            lead: Math.abs(r.cx - tank.x) > FIELD_PLATE.leadThreshold };
          break;
        }
      }
      if (!sol) { /* J10 一级回退：微芯片（名字+数字紧凑体——小矩形重搜同槽清单） */
        for (i = 0; i < FIELD_PLATE.slots.length; i++) {
          r = slotRect(tank.x, gy, FIELD_PLATE.slots[i], FIELD_PLATE.chipW, FIELD_PLATE.chipH);
          var rc = expandRect(r, FIELD_PLATE.expand);
          var rsc = worldToScreenRect(rc, cam);
          if (inViewport(r, vp) && !rectHitsAny(rc, occ) && !terrainHits(rc, game.terrain)
            && !rectHitsAny(rc, taken)
            && !bandHit(rsc) && !rectHitsAny(rsc, occS)) {
            sol = { mode: 'chip', rect: r, w: FIELD_PLATE.chipW, h: FIELD_PLATE.chipH, tankIdx: ti,
              lead: Math.abs(r.cx - tank.x) > FIELD_PLATE.leadThreshold };
            break;
          }
        }
      }
      if (!sol) sol = { mode: 'hidden', rect: null, w: 0, h: 0, tankIdx: ti, lead: false }; /* J10 末级：顶栏简报条冗余承载 */
      if (sol.rect) taken.push(sol.rect); /* J8：已定铭牌入互斥集（外扩域判定） */
      out.push(sol);
    }
    return out;
  }

  /* —— 坦克头顶信息铭牌（界面 pass：世界锚定的仪器层现场铭牌——
   * 单排形态：名字 18px 次要档 + HP 色带 + 数字 22px 读数档一排，
   * 深衬底过 J2；文字不进低清像素层——可读性自保。槽位经 plateLayout
   * 求解（J7′-J10′）——信息不压载体；HP 精确读数仍锚定信息主体旁，
   * 与顶栏简报条构成双层冗余。
   * da J12 归属引导线：lead 解（偏离槽位——中心距坦克锚 > 阈值）先画
   * 铭牌→坦克锚点短线（近侧边中点→锚点，世界坐标段与求解同源域；
   * 主题 accent 虚线——「归属映射零搜索」，视线沿引导线直达坦克），
   * 近体槽（dx=0）零引导线。da J13 满血降权：hp=maxHp 时名字/数字
   * textHi→textMid 一档（满血零信息量故降权——定量读数服务修正循环
   * 恒在场、受击/非满血恢复全亮；HP 色带形态承载不动、信息不删减）。 */
  function drawTankLabels(ctx, game, th) {
    var lay = plateLayout(game);
    for (var ti = 0; ti < game.tanks.length; ti++) {
      var tank = game.tanks[ti];
      var L = lay[ti];
      if (!L || L.mode === 'hidden' || !L.rect) continue;
      var r = L.rect, cy = r.y1 + L.h / 2;
      var hp = Math.max(0, tank.hp) / tank.maxHp;
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      /* J12 归属引导线（先画线后画牌——线端被铭牌衬底收整；瞬态辅助件
       * 豁免同弹丸/箭头纪律——不入遮挡集合：细线非信息块、不占求解域。
       * save/restore 隔离 0.75 透明度——漏恢复会把同坦文本 op 带到 0.75
       * 〔HA2 实证：dim 档 4.28<4.5 违约的机制本体〕） */
      if (L.lead) {
        var gyL = tankGroundY(tank, game.terrain);
        ctx.save();
        AG.__diagHudId = 'plate.lead';
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = th.ui.accent;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(r.cx >= tank.x ? r.x1 : r.x2, cy);
        ctx.lineTo(tank.x, gyL - 30);
        ctx.stroke();
        ctx.setLineDash([]);
        AG.__diagHudId = null;
        ctx.restore();
      }
      /* J13 显形档位：阵亡 textMid（既有）＞满血 dim textMid（J13 新增）
       * ＞非满血全亮 textHi——信息不删减（读数恒在场）。 */
      var dimmed = !tank.dead && tank.hp >= tank.maxHp;
      if (L.mode === 'chip') {
        /* 微芯片（J10 一级回退）：名字+数字紧凑单行（色带省略——HP 读数
         * 由数字承载；衬底同注册面） */
        ctx.fillStyle = hudSpec('plate.name').bg;
        roundRect(ctx, r.x1, r.y1, L.w, L.h, 5);
        ctx.fill();
        ctx.font = hudFont('plate.name');
        ctx.fillStyle = (tank.dead || dimmed) ? th.ui.textMid : th.ui.textHi;
        ctx.fillText(tank.name, r.x1 + 8, cy);
        ctx.font = hudFont('plate.hp');
        ctx.textAlign = 'right';
        ctx.fillStyle = (tank.dead || dimmed) ? th.ui.textMid : th.ui.textHi;
        ctx.fillText(Math.max(0, Math.ceil(tank.hp)) + '', r.x2 - 8, cy);
      } else {
        /* 单排铭牌：衬底 + 名字段 + HP 色带 + 数字段 */
        ctx.fillStyle = hudSpec('plate.name').bg;
        roundRect(ctx, r.x1, r.y1, L.w, L.h, 6);
        ctx.fill();
        /* 名字（次要档 18px；阵亡/满血压暗 textHi→textMid 一档降权且过
         * J2——d1 第 3 轮按 C1 处置语义保留 + da J13 满血降权扩展） */
        ctx.font = hudFont('plate.name');
        ctx.fillStyle = (tank.dead || dimmed) ? th.ui.textMid : th.ui.textHi;
        ctx.fillText(tank.name, r.x1 + 10, cy);
        /* HP 色带（形态承载：三档色与 #7 前一致；hp≤0 只画底槽不画填充） */
        var bandX = r.x1 + 10 + FIELD_PLATE.nameW + 6;
        ctx.fillStyle = 'rgba(10, 14, 22, 0.72)';
        roundRect(ctx, bandX, cy - 6, FIELD_PLATE.bandW, 12, 3);
        ctx.fill();
        ctx.fillStyle = hp > 0.5 ? '#67d474' : (hp > 0.25 ? '#e8c35a' : '#e06a5a');
        if (hp > 0) {
          roundRect(ctx, bandX + 2, cy - 4, (FIELD_PLATE.bandW - 4) * hp, 8, 2);
          ctx.fill();
        }
        /* HP 数字（一般读数 22px——信息主体旁的精确读数） */
        ctx.font = hudFont('plate.hp');
        ctx.textAlign = 'right';
        ctx.fillStyle = (tank.dead || dimmed) ? th.ui.textMid : th.ui.textHi;
        ctx.fillText(Math.max(0, Math.ceil(tank.hp)) + '', r.x2 - 10, cy);
      }
      ctx.restore();
    }
  }

  /* —— 弹丸与粒子 —— */
  /* 弹体光晕盘（强调语法载体〔artillery-9-s1 辉光职责迁移〕）：
   * radial-gradient 圆盘 + lighter 合成——强度随 glowAlpha 机械分层
   * （weaponGlow 表：heavy 0.90 > gravity 0.76 > … > build 0.45 > 基线）。
   * 零缓冲零读回零缩放——常驻 bloom 链退役后的事件强调面。 */
  function drawProjectiles(ctx, game) {
    var ga = glowAlpha(game);
    ctx.save();
    for (var i = 0; i < game.projectiles.length; i++) {
      var p = game.projectiles[i];
      var wp = p.weapon;
      /* 尾迹 */
      for (var j = 1; j < p.trail.length; j++) {
        var alpha = (j / p.trail.length) * 0.7;
        ctx.strokeStyle = wp.trailColor + alpha.toFixed(3) + ')';
        ctx.lineWidth = 1.5 + (j / p.trail.length) * 2;
        ctx.beginPath();
        ctx.moveTo(p.trail[j - 1].x, p.trail[j - 1].y);
        ctx.lineTo(p.trail[j].x, p.trail[j].y);
        ctx.stroke();
      }
      /* 弹体发光（光晕盘：径向渐变 + lighter，alpha 随弹种分层） */
      var glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, wp.radius * 3);
      glow.addColorStop(0, wp.coreColor);
      glow.addColorStop(0.4, 'rgba(255, 200, 120, ' + Math.min(1, ga * 0.5).toFixed(3) + ')');
      glow.addColorStop(1, 'rgba(255, 200, 120, 0)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, wp.radius * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = wp.coreColor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, wp.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawEffects(ctx, game) {
    ctx.save();
    for (var i = 0; i < game.effects.length; i++) {
      var e = game.effects[i];
      var lt = e.life / e.maxLife;
      if (e.kind === 'spark') {
        ctx.globalAlpha = lt;
        ctx.fillStyle = e.color;
        ctx.fillRect(e.x - e.size / 2, e.y - e.size / 2, e.size, e.size);
      } else if (e.kind === 'smoke') {
        ctx.globalAlpha = lt * 0.35;
        /* 色可分化（损伤烟淡/黑烟深——世界层拟真）；爆炸烟缺省色不变 */
        ctx.fillStyle = e.color || '#9aa3b2';
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size * (1.6 - lt * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'debris') {
        ctx.globalAlpha = lt;
        ctx.fillStyle = '#5d4430';
        ctx.fillRect(e.x - e.size / 2, e.y - e.size / 2, e.size, e.size * 1.3);
      } else if (e.kind === 'flash') {
        /* 爆炸光晕盘（强调语法载体）：radial-gradient + lighter——
         * 强度随 glowAlpha 命中等级分层（kill 0.85 > direct 0.66 > …）。 */
        var ga = glowAlpha(game);
        ctx.save();
        ctx.globalAlpha = lt * (0.55 + 0.45 * ga);
        ctx.globalCompositeOperation = 'lighter';
        var g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.size);
        g.addColorStop(0, 'rgba(255,255,240,1)');
        g.addColorStop(0.5, 'rgba(255,200,110,0.7)');
        g.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (e.kind === 'ring') {
        ctx.globalAlpha = lt * 0.7;
        ctx.strokeStyle = e.color + lt.toFixed(3) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size * (1 - lt) + 8, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.kind === 'text') {
        ctx.globalAlpha = Math.min(1, lt * 1.6);
        /* 飘字字号随命中等级分层（e.textSize 由反馈层写入，缺省 20=历史样式）；
         * 击杀飘字（tier=kill）加辉光描边 = bloom 强调元素。 */
        if (e.tier === 'kill') {
          ctx.shadowColor = e.color;
          ctx.shadowBlur = 14;
        }
        ctx.font = '700 ' + (e.textSize || 20) + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillStyle = e.color;
        ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.lineWidth = 3;
        ctx.strokeText(e.text, e.x, e.y);
        ctx.fillText(e.text, e.x, e.y);
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /* —— HUD —— */
  /* —— HUD 注册面（三层信息架构的机械承载表；diag_hud_architecture 锚面）——
   * J1/J2 可锚定判据的注册面：每个 HUD 文字节目一条注册（层/档位/字号/
   * 文字色/衬底），HUD 绘制一律经 hudFont(spec) 消费本表字号——渲染帧
   * 字号集合 ⊆ 注册集合由 diag_hud_architecture 机械盘点（接线完备：
   * 绘制面出现未注册字号即红，注册表死表无接线同样红）。
   * 判据换算表（视角物理，档案 §六；第 2 轮按 C1 实测修正系数律、第 3 轮
   * 按 C3 完备化支持域谓词）：
   *   最差支持视口 contain 系数 = 0.45。支持域 = 系数 ≥0.45 的充要谓词：
   *   横屏 CSS 宽 ≥576 且 CSS 高 ≥360（min(VW/1280, VH/800) ≥ 0.45 ⟺
   *   VW ≥576 ∧ VH ≥360 直接展开，机械可查）；手机横屏纵横比 >1.6 时
   *   contain 系数由 CSS 高度决定（高度项恒为约束项，宽度只影响
   *   letterbox 左右留白）——360/800 = 0.45 是支持域内最差档（800×360
   *   与 640×360 同值），iPhone 横屏 375–428 档 0.4688–0.535 全高于下限。
   *   换算律：画布 px × 0.45 = CSS px。移动持机阅读距离 ≈40cm、判读
   *   视角下限 ≥0.2°（弧长 1.4mm@40cm）、DPR3 @0.06mm/物理px →
   *   0.2° ≈ 1.4mm ≈ 23.3 物理 px ≈ 7.8 CSS px ≈ 17.3 画布 px →
   *   档位取整 18/22/26（对应 0.2°/0.25°/0.3° 视角分层：18×0.45=
   *   8.1 CSS px=24.3 物理 px=1.46mm=0.209°；22→0.255°；26→0.302°）。
   * J1 档位：secondary 次要（事件名/幽灵标签）≥18；reading 一般读数
   *   （HP/风值/弹药存量/操作读数）≥22；critical 关键判读（计时/回合
   *   归属/当前弹种名）≥26。
   * J2 对比度：有效衬底 = rgba 衬底 over 真实渲染域底色（机械 α 合成）→
   *   文字对比度 ≥4.5:1；告急变体（urgentColor）≥3:1。域忠实化（d1 第 2
   *   轮按 C1 处置、第 3 轮按 C1 复审升级为真实绘制坐标收集）：位置域不再
   *   手写几何表——diag_hud_architecture HA2 经 AG.__diagHudId 诊断通道
   *   收集真实渲染帧的文本绘制操作（坐标/文字色/全局 α 逐点真实），场景
   *   矩阵覆盖全部绘制态 × 3 主题；底色档全集 = 三主题天空 stops ∪ 远山
   *   ∪ 同源地形分层色档 ∪ 表层高光（artillery-9-s1 量化退役后为原生
   *   令牌档）；叠层链 = 顶栏全宽衬底层 + 态势区块底两态 + 径向 vignette
   *   + 主题雾（drawFog）按 rgb 随 t 插值作用于文字与衬底两侧〔常驻
   *   bloom 提亮分量随管线退役移除——diag_hud_architecture 链模型同步〕。
   *   有效衬底链纪律（第 3 轮
   *   C1 忠实化配套修复）：brief.name/wheel.ammo 的暗描边（strokeText
   *   = 注册面 spec.bg）是这两条目的 J2 有效衬底——注册 bg 字段必须有
   *   真实消费；plate.name 阵亡态文字色 textMid（压暗一档且过判据）。
   *   text 色三档主题令牌与固定色按最坏主题底色盘点。
   * 三层归属：panel=仪器层（常驻读数铭牌/简报条）；latent=隐没层（操作
   *   参数：调整时淡入、驻留后淡出）。世界层拟真承载（损伤烟/车体姿态/
   *   风旗/装填形态/行动方聚光）是无文字纯形态编码，不入本表（P4 分层
   *   纪律：文字不进世界段；形态编码不占字号档）。 */
  var HUD_SPECS = {
    /* 衬底 α=0.82 的推导（d1 第 2 轮按 C1 处置）：J2 判据域忠实化到真实
     * 渲染链（衬底 over 地形量化底色 → vignette → fog，diag_hud_architecture
     * HA2 同模型）后，α=0.6–0.72 广谱违约（最坏 3.00）；α_min 全域推导
     * 最大 0.789（gauge.power），统一取 0.82 留 margin——主解是对比维
     * （衬底提浓）不是字号放大（禁放大主解裁决）。 */
    /* 顶栏简报条（仪器层） */
    'brief.name':   { layer: 'panel', tier: 'critical',  fontPx: 26, text: 'dynamic', bg: 'rgba(8, 12, 20, 0.82)' },
    'brief.hp':     { layer: 'panel', tier: 'reading',   fontPx: 22, text: 'textHi',  bg: 'rgba(8, 12, 20, 0.82)', urgentColor: '#ff9a8a' },
    'brief.wind':   { layer: 'panel', tier: 'reading',   fontPx: 22, text: 'textHi',  bg: 'rgba(8, 12, 20, 0.82)' },
    'brief.wild':   { layer: 'panel', tier: 'secondary', fontPx: 18, text: 'accent',  bg: 'rgba(8, 12, 20, 0.82)' },
    'brief.banner': { layer: 'panel', tier: 'critical',  fontPx: 26, text: 'accent',  bg: 'rgba(0, 0, 0, 0.82)', urgent: true },
    'brief.radio':  { layer: 'panel', tier: 'secondary', fontPx: 18, text: '#e8a08a', bg: 'rgba(0, 0, 0, 0.82)' },
    'brief.timed':  { layer: 'panel', tier: 'critical',  fontPx: 26, text: 'textMid', bg: 'rgba(8, 12, 20, 0.82)', urgent: true, urgentColor: '#ff9a8a' },
    /* 弹道预览作弊标识（artillery-9-s1；opt-in 开启时 play 态常驻小字签
     * ——作弊态可见性，档案 §八；demo 不显示〔演示保持现状〕） */
    'brief.traj':   { layer: 'panel', tier: 'secondary', fontPx: 18, text: 'accent',  bg: 'rgba(8, 12, 20, 0.82)' },
    /* 世界锚定铭牌（仪器层；衬底 α=0.82 交付档不变——8b 交付面不重开。
     * da J13 dim 档 textMid 的 J2 承载经实测复核：10.57@topLight 最坏
     * 〔0.82 衬底〕富余——首测 4.25<4.5 的观测是 J12 引导线 globalAlpha
     * 漏恢复 bug 的污染〔同坦文本 op 被带到 α=0.75〕，bug 修复后 0.82
     * 原档全绿——提浓决策撤销，见 design 轨迹）。 */
    'plate.name':   { layer: 'panel', tier: 'secondary', fontPx: 18, text: 'textHi',  bg: 'rgba(10, 14, 22, 0.82)' },
    'plate.hp':     { layer: 'panel', tier: 'reading',   fontPx: 22, text: 'textHi',  bg: 'rgba(10, 14, 22, 0.82)' },
    /* META_BAR 装备舱标签（面板语汇：触控元操作栏文字标签——舱体已入像素
     * 层装备舱语汇〔8b-db J11：quantize 前屏幕坐标段纯图形〕，文字保持
     * 全分辨率 J1 关键档 26px + 暗描边衬底〔J2 链 stroke 族——文字不进
     * 低清层纪律保持〕；dim/accent 双态是文字色动势面，J2 判驻留态） */
    'meta.label':   { layer: 'panel', tier: 'critical',  fontPx: 26, text: 'textMid', bg: 'rgba(8, 12, 20, 0.82)' },
    /* 现场弹种徽标（仪器层常驻：当前弹种身份+存量） */
    'badge.name':   { layer: 'panel', tier: 'critical',  fontPx: 26, text: 'textHi',  bg: 'rgba(8, 12, 20, 0.82)' },
    'badge.ammo':   { layer: 'panel', tier: 'reading',   fontPx: 22, text: 'textHi',  bg: 'rgba(8, 12, 20, 0.82)' },
    /* 隐没层操作参数（调整时淡入、驻留后淡出） */
    'ghost.key':    { layer: 'latent', tier: 'secondary', fontPx: 18, text: 'textMid', bg: 'rgba(8, 12, 20, 0.82)' },
    'gauge.angle':  { layer: 'latent', tier: 'reading',   fontPx: 22, text: 'textHi',  bg: 'rgba(8, 12, 20, 0.82)' },
    'gauge.power':  { layer: 'latent', tier: 'reading',   fontPx: 22, text: 'textMid', bg: 'rgba(8, 12, 20, 0.82)' },
    'charge.num':   { layer: 'latent', tier: 'reading',   fontPx: 22, text: 'textHi',  bg: 'rgba(8, 12, 20, 0.82)' },
    'wheel.entry':  { layer: 'latent', tier: 'critical',  fontPx: 26, text: 'textHi',  bg: 'rgba(8, 12, 20, 0.82)' },
    'wheel.ammo':   { layer: 'latent', tier: 'reading',   fontPx: 22, text: 'textHi',  bg: 'rgba(8, 12, 20, 0.82)' }
  };
  /* 诊断通道（机械锚消费，d1 第 3 轮 C1 处置）：最近一次 hudSpec/hudFont
   * 调用的条目 id 写入 AG.__diagHudId——diag_hud_architecture HA2 借此把
   * 真实渲染帧的文本绘制操作归类到注册条目（位置域=真实绘制坐标，替代
   * 手写几何表）。纯赋值，零绘制行为。 */
  function hudSpec(id) {
    var s = HUD_SPECS[id];
    if (!s) throw new Error('HUD 未注册条目: ' + id);
    AG.__diagHudId = id;
    return s;
  }
  function hudFont(id, weight) {
    return (weight || 600) + ' ' + hudSpec(id).fontPx + 'px ' + FONT;
  }
  /* J1 档位下限（机械判据面：diag_hud_architecture 与本表同源消费） */
  var J1_TIERS = { secondary: 18, reading: 22, critical: 26 };

  /* —— 顶栏简报条状态面（公开纯函数：绘制与 diag_hud_architecture 共用）——
   * 三区形态化简报：左/右态势区（行动方点亮态）+ 中央环境区（风向标）。
   * 回合归属的形态承载：active 区块点亮（底色提亮 + accent 描边 + 呼吸
   * 动势）、非行动方压暗——glance 即答「现在谁行动」，文字（名字色/
   * 「◀ 操作中」注记）为双层冗余。 */
  var BRIEF_GEO = {
    h: 72, blockY: 8, blockH: 56, blockW: 436,
    hpBarW: 190, hpBarH: 12, plateW: 190, plateH: 36
  };
  function briefingState(game) {
    var t0 = game.tanks[0], t1 = game.tanks[1];
    function side(tank, isLeft) {
      var active = game.tanks[game.turn] === tank && !tank.dead;
      return {
        tank: tank,
        name: actorHudName(game, tank),
        active: active,
        dead: !!tank.dead,
        hp: Math.max(0, Math.ceil(tank.hp)),
        maxHp: tank.maxHp,
        hpRatio: Math.max(0, tank.hp) / tank.maxHp,
        danger: tank.hp > 0 && tank.hp / tank.maxHp <= 0.25
      };
    }
    var wind = game.wind;
    return {
      h: BRIEF_GEO.h,
      left: side(t0, true),
      right: side(t1, false),
      wind: {
        value: wind,
        dir: wind > 0 ? 1 : (wind < 0 ? -1 : 0),
        strength: Math.min(1, Math.abs(wind) / 10),
        danger: Math.abs(wind) > 6,
        text: (wind > 0 ? '→ ' : wind < 0 ? '← ' : '· ') + Math.abs(wind).toFixed(1)
      }
    };
  }

  /* 简报条文字色（状态面辅助：行动方 accent 强调 / 非行动方 textMid /
   * 阵亡 textLo——层级色机械可判，diag_hud_architecture 盘点对比度面） */
  function briefNameColor(side, th) {
    if (side.dead) return th.ui.textLo;
    return side.active ? th.ui.accent : th.ui.textMid;
  }

  function drawHud(ctx, game, th) {
    ctx.save();
    /* 顶栏简报条（形态化三区，禁「放大现有元素」主解——信息层级/对比/
     * 位置/动势/形态的重组：区块化态势区 + 行动方点亮态 + 风向标形态 +
     * 数字铭牌） */
    var bs = briefingState(game);
    drawBriefingBar(ctx, bs, th, game);

    /* 活局事件提示面（次要档 18px + 衬底铭牌）：本回合生效事件名，
     * 简报带第一行（顶栏下方 y=80） */
    if (AG.Wild.wildOn(game) && game.wildActive) {
      var wildSpec = hudSpec('brief.wild');
      ctx.font = hudFont('brief.wild');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var wildText = '活局 · ' + game.wildActive.name;
      ctx.fillStyle = wildSpec.bg;
      roundRect(ctx, W / 2 - 92, 68, 184, 26, 6);
      ctx.fill();
      ctx.fillStyle = th.ui.accent;
      ctx.fillText(wildText, W / 2, 81);
    }
    /* 弹道预览作弊标识（opt-in 开启时 play 态常驻小字签；demo 不显示
     * ——演示保持现状。位置：右上角 y=84，与顶栏右侧态势区块〔y≤64〕
     * /回合横幅〔y=104 中央〕竖直错位不冲突——作弊态可见性） */
    if (game.settingsView && game.settingsView.trajectory && !game.demo) {
      var trajSpec = hudSpec('brief.traj');
      ctx.font = hudFont('brief.traj');
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      var trajText = '弹道预览 开';
      ctx.fillStyle = trajSpec.bg;
      roundRect(ctx, W - 16 - 104, 72, 104, 24, 6);
      ctx.fill();
      ctx.fillStyle = th.ui.accent;
      ctx.fillText(trajText, W - 24, 84);
    }
    /* 回合横幅（关键判读 26px；暗描边建模为衬底——J2 盘点面） */
    if (game.banner && game.banner.t < game.banner.dur) {
      var bt = game.banner;
      var alpha = bt.t < 0.25 ? bt.t / 0.25 : (bt.t > bt.dur - 0.3 ? (bt.dur - bt.t) / 0.3 : 1);
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.font = hudFont('brief.banner', 700);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = th.ui.accent;
      ctx.strokeStyle = hudSpec('brief.banner').bg;
      ctx.lineWidth = 4;
      ctx.strokeText(bt.text, W / 2, 104);
      ctx.fillText(bt.text, W / 2, 104);
      ctx.globalAlpha = 1;
    }
    /* 对手台词横幅（次要档 18px；简报带低行——驻留计时由 game 侧固定
     * 步长时钟逻辑步推进，渲染只读取；活局 68 / banner 98 / timed
     * 140 / radio 182 竖直错位不冲突） */
    if (game.radio && game.radio.t < game.radio.dur) {
      var rt = game.radio;
      var rAlpha = rt.t < 0.25 ? rt.t / 0.25 : (rt.t > rt.dur - 0.35 ? (rt.dur - rt.t) / 0.35 : 1);
      ctx.globalAlpha = Math.max(0, Math.min(1, rAlpha));
      ctx.font = hudFont('brief.radio');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = hudSpec('brief.radio').text;
      ctx.strokeStyle = hudSpec('brief.radio').bg;
      ctx.lineWidth = 3.5;
      var rText = '◉ ' + rt.text;
      ctx.strokeText(rText, W / 2, 182);
      ctx.fillText(rText, W / 2, 182);
      ctx.globalAlpha = 1;
    }

    /* 底栏已移除（拟真现场 HUD：操作型信息迁移到操作现场——量角器弧/
     * 蓄力环/径向反馈轮/弹种徽标/键位幽灵标签，战场视野归还）。顶栏
     * 形态化简报条承载概览型信息（双方态势/风向/回合归属）。 */

    /* 限时决斗计时条（timedHudState 纯函数承载可见性/比例/告急判定） */
    var tState = timedHudState(game);
    if (tState.visible) drawTimedBar(ctx, game, tState, th);

    ctx.restore();
  }

  /* 道具存量文案（HUD 从实体存量字段直接读取）——公开纯函数面，
   * 机械锚断言其输出（HUD 可见存量的内容锚经由它驱动）。 */
  function itemsText(tank) {
    var parts = [];
    for (var i = 0; i < AG.Items.LIST.length; i++) {
      var it = AG.Items.LIST[i];
      var short = it.id === 'repair' ? '修复' : (it.id === 'shield' ? '盾' : it.name);
      parts.push(short + '×' + AG.Entities.itemsLeft(tank, it));
    }
    return parts.join(' ');
  }

  function entAmmoText(tank, wpn) {
    var left = AG.Entities.ammoLeft(tank, wpn);
    return left === Infinity ? '∞' : '×' + left;
  }

  /* HUD 行动方名字：双人热座 HUD 名字即操作者（P1/P2），当前行动方附
   * 「◀ 操作中」标识——纯函数公开面（绘制与机械锚共用同一实现）。
   * 仅双人局加注，pve/demo 不加（后缀不泄漏进其他模式）。 */
  function actorHudName(game, tank) {
    var active = game.tanks[game.turn] === tank;
    return (game.mode === 'two' && active && !tank.dead)
      ? tank.name + ' ◀ 操作中' : tank.name;
  }

  /* —— 限时决斗 HUD 状态（公开纯函数：绘制与 diag_timed_mode 机械锚共用） ——
   * visible：计时条只在 timed 模式玩家回合 aim 相位可见（AI 回合/其他模式/
   * 非行动相位恒 false——缺省 pve/demo/two 局无计时压力的锚面）；
   * ratio：剩余窗口比例（turnTimer / turnSeconds，钳制 [0,1]）；
   * warn：<25% 告急（turnWarned，每回合至多一次的翻转由 game 面承载）。 */
  function timedHudState(game) {
    var T = tokens.TIMED;
    var visible = !!(game && game.mode === 'timed' && game.state === 'play'
      && game.phase === 'aim'
      && typeof game.isAITurn === 'function' && !game.isAITurn());
    if (!visible) return { visible: false, ratio: 1, warn: false, seconds: 0 };
    var ratio = T.turnSeconds > 0
      ? Math.max(0, Math.min(1, game.turnTimer / T.turnSeconds)) : 0;
    return {
      visible: true,
      ratio: ratio,
      warn: !!game.turnWarned,
      seconds: Math.max(0, game.turnTimer)
    };
  }

  /* —— 顶栏简报条（仪器层形态化承载；状态面 briefingState 同源）——
   * 三区形态：左/右态势区块（行动方点亮态：底色提亮 + accent 描边 +
   * 呼吸动势——回合归属的形态承载）+ 中央风向标（方向/强度点阵/告急
   * 色温）+ 数字铭牌（HP 22 / 风值 22，衬底过 J2）。 */
  function drawBriefingBar(ctx, bs, th, game) {
    var G = BRIEF_GEO;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 20, 0.62)';
    ctx.fillRect(0, 0, W, G.h);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, G.h, W, 1);
    drawBriefBlock(ctx, bs.left, th, game, 16, false);
    drawBriefBlock(ctx, bs.right, th, game, W - 16 - G.blockW, true);
    drawWindVane(ctx, bs.wind, th);
    ctx.restore();
  }

  function drawBriefBlock(ctx, side, th, game, bx, rightAlign) {
    var G = BRIEF_GEO;
    var by = G.blockY;
    ctx.save();
    /* 区块底（行动方点亮态 = 回合归属的形态承载；阵亡压暗） */
    var breathe = 0.5 + 0.5 * Math.sin(game.time * 4);
    if (side.dead) {
      ctx.fillStyle = 'rgba(8, 12, 20, 0.45)';
      roundRect(ctx, bx, by, G.blockW, G.blockH, 10);
      ctx.fill();
    } else if (side.active) {
      ctx.fillStyle = motion.mixHex('#101a2c', th.ui.accent, 0.10);
      roundRect(ctx, bx, by, G.blockW, G.blockH, 10);
      ctx.fill();
      ctx.shadowColor = th.ui.accentGlow;
      ctx.shadowBlur = 6 + 5 * breathe;
      ctx.strokeStyle = th.ui.accent;
      ctx.lineWidth = 2;
      roundRect(ctx, bx, by, G.blockW, G.blockH, 10);
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else {
      ctx.fillStyle = 'rgba(8, 12, 20, 0.45)';
      roundRect(ctx, bx, by, G.blockW, G.blockH, 10);
      ctx.fill();
    }

    /* 名字（关键判读 26px：回合归属载体；行动方 accent 强调 = 文字冗余层。
     * 暗描边 = J2 有效衬底（d1 第 3 轮按 C1 忠实化处置：区块底两态
     * 〔inactive 0.45 / active 提亮〕在 desert 亮沙档上对 dynamic 文字档
     * 广谱不足 4.5，预实验最坏 4.05——对比维修复，形态与 banner/radio
     * 描边式同族；锚面按描边衬底链判定） */
    var nameX = rightAlign ? bx + G.blockW - 16 : bx + 16;
    ctx.font = hudFont('brief.name', 700);
    ctx.textAlign = rightAlign ? 'right' : 'left';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = hudSpec('brief.name').bg;
    ctx.lineWidth = 4;
    ctx.strokeText(side.name, nameX, by + 20);
    ctx.fillStyle = briefNameColor(side, th);
    ctx.fillText(side.name, nameX, by + 20);

    /* HP 色带（形态承载：色带方向读比例——比文字快） */
    var barX = rightAlign ? bx + G.blockW - 16 - G.hpBarW : bx + 16;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, barX, by + 34, G.hpBarW, G.hpBarH, 4);
    ctx.fill();
    var wFill = Math.max(0, G.hpBarW * side.hpRatio);
    if (wFill > 0) {
      ctx.fillStyle = side.tank.idx === 0 ? '#4fa3e3' : '#e06a5a';
      roundRect(ctx, rightAlign ? barX + G.hpBarW - wFill : barX, by + 34, wFill, G.hpBarH, 4);
      ctx.fill();
    }

    /* HP 数字铭牌（一般读数 22px + 衬底；告急 ≤25% 转告急色——J2 urgent 档） */
    var plateX = rightAlign ? bx + 16 : bx + G.blockW - 16 - G.plateW;
    ctx.fillStyle = hudSpec('brief.hp').bg;
    roundRect(ctx, plateX, by + 10, G.plateW, G.plateH, 8);
    ctx.fill();
    ctx.font = hudFont('brief.hp');
    ctx.textAlign = 'center';
    ctx.fillStyle = side.danger ? hudSpec('brief.hp').urgentColor : th.ui.textHi;
    ctx.fillText('HP ' + side.hp + '/' + side.maxHp, plateX + G.plateW / 2, by + 10 + G.plateH / 2 + 1);
    ctx.restore();
  }

  /* 风向标（形态承载：中央零点 + 朝风向延伸的单位点阵 + 箭头；强度=
   * 点阵长度、方向=延伸侧、告急色温 |wind|>6；风值铭牌 22px 冗余层） */
  function drawWindVane(ctx, w, th) {
    var cx = W / 2, cy = 24;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, cx - 70, cy - 3, 140, 6, 3);
    ctx.fill();
    var units = Math.round(Math.abs(w.value));
    var dir = w.dir;
    ctx.fillStyle = w.danger ? '#ffcf6e' : '#9fe08a';
    for (var i = 0; i < units; i++) {
      ctx.beginPath();
      ctx.arc(cx + dir * (8 + i * 12), cy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (dir !== 0 && units > 0) {
      var tipX = cx + dir * (8 + (units - 1) * 12 + 12);
      ctx.beginPath();
      ctx.moveTo(tipX, cy);
      ctx.lineTo(tipX - dir * 9, cy - 6);
      ctx.lineTo(tipX - dir * 9, cy + 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = hudSpec('brief.wind').bg;
    roundRect(ctx, cx - 60, 36, 120, 30, 8);
    ctx.fill();
    ctx.font = hudFont('brief.wind', 700);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = th.ui.textHi;
    ctx.fillText(w.text, cx, 52);
    ctx.restore();
  }

  /* 计时条绘制：简报带中央横条（剩余窗口比例填充）+ 右侧数字铭牌
   * （关键判读 26px）；warn 告急 = 变红 + 宽度脉冲（挂 game.time 的
   * 渲染读取脉冲）。简报带竖直节奏：活局 68 / banner 98 / timed 条
   * 140 / radio 182——互不重叠。 */
  function drawTimedBar(ctx, game, state, th) {
    var bw = 220, bx = W / 2 - 180, by = 140, bh = 12;
    var frac = state.ratio;
    var pulse = state.warn ? 1 + 0.06 * Math.sin(game.time * 12) : 1;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 20, 0.62)';
    roundRect(ctx, bx - 4, by - 4, bw + 8, bh + 8, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    roundRect(ctx, bx, by, bw, bh, 4);
    ctx.fill();
    var fillW = Math.max(0, bw * frac * pulse);
    ctx.fillStyle = state.warn ? '#ff5a4a' : th.ui.accent;
    roundRect(ctx, bx, by, fillW, bh, 4);
    ctx.fill();
    if (state.warn) {
      ctx.shadowColor = '#ff5a4a';
      ctx.shadowBlur = 10 + 6 * Math.sin(game.time * 12);
      roundRect(ctx, bx, by, fillW, bh, 4);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    /* 数字铭牌（关键判读 26px：精确秒读数冗余层——形态条答「剩多少」
     * 的 glance 面，铭牌答「剩几秒」的判读面） */
    var px = bx + bw + 8, pw = 124;
    ctx.fillStyle = hudSpec('brief.timed').bg;
    roundRect(ctx, px, by - 6, pw, bh + 24, 8);
    ctx.fill();
    ctx.font = hudFont('brief.timed', 700);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = state.warn ? hudSpec('brief.timed').urgentColor : th.ui.textMid;
    ctx.fillText('⏱ ' + state.seconds.toFixed(1) + 's', px + pw / 2, by + bh / 2 + 6);
    ctx.restore();
  }

  /* —— 拟真现场 HUD（炮手的手）——
   * 信息时间结构分类的落地：操作型信息出现在注意力已在的现场（炮台旁），
   * 「调整时淡入、静止驻留窗满后淡出」（静态存在原理）；概览型信息留在
   * 顶栏常驻。生命周期状态由 game.fieldHud 承载、固定步长时钟逻辑步推进，
   * 本面（绘制与 diag_field_hud 机械锚共用）只做纯读取换算。 */

  /* 键位幽灵标签渐进披露条目（key = game.fieldHud.ghosts 槽位） */
  var GHOST_KEYS = [
    { key: 'angle', label: '← → 角度' },
    { key: 'power', label: '↑ ↓ 力度' },
    { key: 'fire', label: '空格/拖拽 发射' },
    { key: 'weapon', label: '1-8 弹种' },
    { key: 'item', label: 'Q/E 道具' }
  ];

  /* 生命周期包络（公开纯函数）：t∈[0, fadeIn+hold+fadeOut) 可见；
   * 淡入 easeOutCubic 0→1、驻留 1、淡出线性 1→0；走完 invisible。
   * 端点与单调特征由 diag_pixel_front 令牌盘点面机械锚定。 */
  function hudLifecycle(t, H) {
    var total = H.hudFadeIn + H.hudHold + H.hudFadeOut;
    if (!(t >= 0) || t >= total) return { visible: false, alpha: 0 };
    if (t < H.hudFadeIn) return { visible: true, alpha: motion.easeOutCubic(t / H.hudFadeIn) };
    if (t < H.hudFadeIn + H.hudHold) return { visible: true, alpha: 1 };
    return { visible: true, alpha: Math.max(0, 1 - (t - H.hudFadeIn - H.hudHold) / H.hudFadeOut) };
  }

  /* 现场元素状态面（公开纯函数）：
   * - 徽标/蓄力环/幽灵标签挂「当前人类行动方在场」门禁（操作者面——
   *   demo / AI 回合 / 非对局态全隐藏）；
   * - 量角器/径向轮是「刚发生的操作」的反馈收尾：kick 时锚定触发行动方
   *   坦克（tankIdx），生命周期窗内跨相位展示（发射/用道具后回合推进不
   *   截断反馈——淡出收尾完整），窗毕自熄。 */
  function fieldHudState(game) {
    var HUDT = tokens.HUD;
    var out = {
      visible: false,
      gauge: { visible: false, alpha: 0, angle: 0, power: 0, x: 0, y: 0, facing: 1 },
      charge: { visible: false, ratio: 0, x: 0, y: 0 },
      wheel: { visible: false, alpha: 0, kind: null, entries: [], x: 0, y: 0 },
      radial: { open: false, alpha: 0, kind: null, tankIdx: -1, entries: [] },
      badge: { visible: false, label: '', color: '', ammo: '', x: 0, y: 0, facing: 1 },
      ghosts: []
    };
    if (!game || game.state !== 'play' || game.paused) return out;
    var fh = game.fieldHud;
    if (!fh) return out;
    function tankAnchor(idx) {
      var t = (idx >= 0 && game.tanks[idx]) ? game.tanks[idx] : null;
      if (!t) return null;
      var gy = game.terrain ? game.terrain.groundY(t.x) : null;
      return { tank: t, y: gy === null ? t.y : gy };
    }

    /* 触控径向弧带（展开态）：entries 引用直传（零拷贝——J6：条目数组
     * 仅在展开事件构建，渲染帧只读；diag_touch_reach 断言渲染间引用不变） */
    if (fh.radial && fh.radial.open && fh.radial.entries.length > 0) {
      out.radial.open = true;
      out.radial.alpha = Math.min(1, fh.radial.t / AG.Tokens.MOTION.radialOpen);
      out.radial.kind = fh.radial.kind;
      out.radial.tankIdx = fh.radial.tankIdx;
      out.radial.entries = fh.radial.entries;
    }

    /* 量角器仪器面板：炮管根部角度弧刻度 + 度数文本 + 力度读数 */
    if (fh.gauge.active) {
      var ga = tankAnchor(fh.gauge.tankIdx);
      if (ga) {
        var gl = hudLifecycle(fh.gauge.t, HUDT);
        out.gauge = {
          visible: gl.visible, alpha: gl.alpha,
          angle: ga.tank.barrel.angle, power: ga.tank.barrel.power,
          x: ga.tank.x, y: ga.y, facing: ga.tank.facing
        };
      }
    }

    /* 径向反馈轮：切弹种/用道具的驻留反馈（全部条目 + 存量 + 当前高亮） */
    if (fh.wheel.active && fh.wheel.kind) {
      var wa = tankAnchor(fh.wheel.tankIdx);
      if (wa) {
        var wl = hudLifecycle(fh.wheel.t, HUDT);
        if (wl.visible) {
          var entries = [];
          var i;
          var wt = wa.tank;
          if (fh.wheel.kind === 'weapon') {
            var n = AG.Weapons.count() + (AG.Wild.wildOn(game) ? AG.Weapons.ruleCount() : 0);
            for (i = 0; i < n; i++) {
              var wpn = AG.Weapons.entryAt(i);
              entries.push({
                label: wpn.name,
                ammo: entAmmoText(wt, wpn),
                color: wpn.coreColor,
                key: i < 8 ? String(i + 1) : String((i + 1) % 10),
                current: i === wt.weaponIdx
              });
            }
          } else {
            for (i = 0; i < AG.Items.LIST.length; i++) {
              var it = AG.Items.LIST[i];
              entries.push({
                label: it.name,
                ammo: '×' + AG.Entities.itemsLeft(wt, it),
                color: it.id === 'repair' ? '#8fe08a' : '#9fd0ff',
                key: i === 0 ? 'Q' : 'E',
                current: i === fh.wheel.idx
              });
            }
          }
          out.wheel = {
            visible: true, alpha: wl.alpha,
            kind: fh.wheel.kind, entries: entries,
            x: wt.x, y: wa.y
          };
        }
      }
    }

    /* —— 以下挂当前人类行动方门禁（操作者面；行动方不在场时仅幽灵
     * 标签按最后操作者锚收尾展示） —— */
    var actor = (typeof game.activeActor === 'function') ? game.activeActor() : null;
    var t = (actor !== null) ? game.tanks[actor] : null;
    if (t) {
      var gy = game.terrain ? game.terrain.groundY(t.x) : null;
      var ty = gy === null ? t.y : gy;
      out.visible = true;

      /* 蓄力环：拖拽蓄力时炮口环形进度（力度比例 + 主题 accent 色） */
      var m = AG.AI.muzzlePos(t);
      if (game.drag && game.preview && game.preview.samples && game.preview.samples.length > 0) {
        out.charge = {
          visible: true,
          ratio: motion.clamp01(t.barrel.power / 100),
          x: m.x, y: m.y
        };
      }

      /* 常驻弹种徽标：当前行动方坦克旁当前弹种身份+存量（唯一常驻操作型信息） */
      var cur = AG.Weapons.entryAt(t.weaponIdx);
      out.badge = {
        visible: true,
        label: cur.name, color: cur.coreColor,
        ammo: entAmmoText(t, cur),
        x: t.x, y: ty, facing: t.facing
      };
    }

    /* 键位幽灵标签：渐进披露（1=在场 → 对应操作执行后逐项淡出至 0，单向）；
     * 显示锚=当前人类行动方（无则退最后人类操作者——发射后飞行相位的
     * 淡出收尾仍可见；demo 局无人类操作恒隐藏） */
    var ghostAnchor = (actor !== null) ? actor
      : (fh.ghostTankIdx >= 0 && game.tanks[fh.ghostTankIdx]) ? fh.ghostTankIdx : null;
    if (ghostAnchor !== null) {
      var gt = game.tanks[ghostAnchor];
      var gty = game.terrain ? game.terrain.groundY(gt.x) : null;
      for (var k = 0; k < GHOST_KEYS.length; k++) {
        var gk = GHOST_KEYS[k];
        var a = motion.clamp01(fh.ghosts[gk.key] === undefined ? 1 : fh.ghosts[gk.key]);
        out.ghosts.push({
          key: gk.key, label: gk.label, alpha: a, visible: a > 0,
          x: gt.x, y: gty === null ? gt.y : gty, facing: gt.facing
        });
      }
    }
    return out;
  }

  /* —— 现场 HUD 绘制（界面 pass：相机变换坐标系内、全分辨率矢量精绘；
   * 消费 fieldHudState 同一状态面。隐没层操作参数全部过 J1/J2 判据
   * （字号经 HUD_SPECS 注册面），「调整时淡入、驻留后淡出」生命周期
   * 不变——重定标只动形态与尺寸，不动时间结构） —— */
  function drawFieldHud(ctx, game, th, sArg) {
    var s = sArg || fieldHudState(game);
    if (!s.visible) return;

    /* 常驻弹种徽标（当前行动方坦克上方：色点+当前弹种名〔关键判读
     * 26px〕+存量〔一般读数 22px〕+衬底铭牌——世界锚定的仪器层） */
    if (s.badge.visible) {
      ctx.save();
      ctx.globalAlpha = 0.94;
      var bw = 218, bx = s.badge.x - bw / 2, by = s.badge.y - 126;
      ctx.fillStyle = hudSpec('badge.name').bg;
      roundRect(ctx, bx, by, bw, 36, 8);
      ctx.fill();
      ctx.fillStyle = s.badge.color;
      ctx.beginPath();
      ctx.arc(bx + 14, by + 18, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = hudFont('badge.name', 700);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = th.ui.textHi;
      var shortName = s.badge.label.length > 5 ? s.badge.label.slice(0, 4) : s.badge.label;
      ctx.fillText(shortName, bx + 26, by + 19);
      ctx.font = hudFont('badge.ammo');
      ctx.textAlign = 'right';
      ctx.fillStyle = th.ui.textMid;
      ctx.fillText(s.badge.ammo, bx + bw - 8, by + 19);
      ctx.restore();
    }

    /* 键位幽灵标签（炮台旁竖排渐进披露；淡出单向；锚=条目自带操作者位；
     * 次要档 18px + 衬底——隐没层也过 J2 衬底对比判据） */
    for (var i = 0; i < s.ghosts.length; i++) {
      var g = s.ghosts[i];
      if (!g.visible) continue;
      ctx.save();
      ctx.globalAlpha = g.alpha * 0.9;
      var gx = g.x - g.facing * 88, gy2 = g.y - 132 + i * 26;
      ctx.fillStyle = hudSpec('ghost.key').bg;
      roundRect(ctx, gx - 76, gy2 - 13, 152, 26, 6);
      ctx.fill();
      ctx.font = hudFont('ghost.key');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = th.ui.textMid;
      ctx.fillText(g.label, gx, gy2);
      ctx.restore();
    }

    /* 量角器仪器面板（炮台根部角度弧刻度 + 度数文本〔一般读数 22px〕
     * + 力度读数〔22px〕） */
    if (s.gauge.visible && s.gauge.alpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = s.gauge.alpha;
      var cx = s.gauge.x, cy = s.gauge.y - 14;
      ctx.translate(cx, cy);
      ctx.scale(s.gauge.facing, 1);
      var rad = s.gauge.angle * Math.PI / 180;
      var r0 = 30;
      /* 角度弧（水平基线 → 当前炮管角） */
      ctx.strokeStyle = th.ui.accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r0, 0, -rad, true);
      ctx.stroke();
      /* 刻度（每 15° 短刻度；0/45/90 长刻度） */
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      for (var d = 0; d <= 90; d += 15) {
        var dr = d * Math.PI / 180;
        var tick = (d % 45 === 0) ? 6 : 3.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(dr) * r0, -Math.sin(dr) * r0);
        ctx.lineTo(Math.cos(dr) * (r0 + tick), -Math.sin(dr) * (r0 + tick));
        ctx.stroke();
      }
      ctx.scale(s.gauge.facing, 1);
      /* 度数文本（炮管方向外侧，镜像复位保持文字可读；衬底块过 J2） */
      var dx = cx + s.gauge.facing * Math.cos(rad) * (r0 + 26);
      var dy = cy - Math.sin(rad) * (r0 + 26);
      ctx.fillStyle = hudSpec('gauge.angle').bg;
      roundRect(ctx, dx - 28, dy - 14, 56, 28, 6);
      ctx.fill();
      ctx.font = hudFont('gauge.angle', 700);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = th.ui.textHi;
      ctx.fillText(s.gauge.angle.toFixed(0) + '°', dx, dy);
      /* 力度读数（弧下短条 + 数值：键盘调整力度同样在现场呈现；22px） */
      var pxx = cx + s.gauge.facing * 14, pyy = cy + 26;
      ctx.font = hudFont('gauge.power');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = hudSpec('gauge.power').bg;
      roundRect(ctx, pxx - 4, pyy - 12, 96, 24, 6);
      ctx.fill();
      ctx.fillStyle = th.ui.textMid;
      ctx.fillText('力 ' + s.gauge.power.toFixed(0), pxx + 2, pyy);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(pxx + 62, pyy - 2, 34, 4);
      ctx.fillStyle = th.ui.accent;
      ctx.fillRect(pxx + 62, pyy - 2, 34 * (s.gauge.power / 100), 4);
      ctx.restore();
    }

    /* 蓄力环（炮口环形进度：力度比例 + 主题 accent 色；数字 22px） */
    if (s.charge.visible) {
      ctx.save();
      var cr = 18;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(s.charge.x, s.charge.y, cr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = th.ui.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(s.charge.x, s.charge.y, cr, -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * s.charge.ratio);
      ctx.stroke();
      ctx.fillStyle = hudSpec('charge.num').bg;
      roundRect(ctx, s.charge.x - 20, s.charge.y + cr + 4, 40, 26, 6);
      ctx.fill();
      ctx.font = hudFont('charge.num', 700);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = th.ui.textHi;
      ctx.fillText(Math.round(s.charge.ratio * 100) + '', s.charge.x, s.charge.y + cr + 17);
      ctx.restore();
    }

    /* 径向反馈轮（坦克旁扇区轮：全部条目+存量+当前高亮；驻留后淡出。
     * 轮心当前条目名〔关键判读 26px〕+ 段存量〔一般读数 22px〕） */
    if (s.wheel.visible && s.wheel.alpha > 0.01) {
      var wl = s.wheel;
      ctx.save();
      ctx.globalAlpha = wl.alpha;
      var wcX = wl.x, wcY = wl.y - 64;
      var segN = wl.entries.length;
      var rIn = 30, rOut = 50;
      for (var si = 0; si < segN; si++) {
        var e = wl.entries[si];
        var a0 = -Math.PI / 2 + (si / segN) * Math.PI * 2 - Math.PI * 0.015;
        var a1 = -Math.PI / 2 + ((si + 1) / segN) * Math.PI * 2 + Math.PI * 0.015;
        ctx.beginPath();
        ctx.arc(wcX, wcY, rOut, a0, a1);
        ctx.arc(wcX, wcY, rIn, a1, a0, true);
        ctx.closePath();
        ctx.fillStyle = e.color;
        ctx.globalAlpha = wl.alpha * (e.current ? 0.95 : 0.4);
        ctx.fill();
        if (e.current) {
          ctx.globalAlpha = wl.alpha;
          ctx.strokeStyle = th.ui.accent;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        /* 段存量（径向外沿；暗描边 = J2 有效衬底——d1 第 3 轮按 C1 忠实化
         * 处置：本条目真实绘制无注册衬底块（spec.bg 从未消费），有效底 =
         * 径向轮段色（弹种 coreColor 多彩、α 0.4/0.95 两态）over 世界底——
         * 亮文字对亮段色广谱违约（预实验最坏 1.15），对比维修复 = 暗描边，
         * 形态与 radio/banner 描边式同族；锚面按描边衬底链判定） */
        var mid = -Math.PI / 2 + ((si + 0.5) / segN) * Math.PI * 2;
        ctx.globalAlpha = wl.alpha;
        ctx.font = hudFont('wheel.ammo');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var ammoText = e.ammo === '∞' ? '∞' : e.ammo;
        var ammoX = wcX + Math.cos(mid) * (rOut + 16);
        var ammoY = wcY + Math.sin(mid) * (rOut + 16);
        ctx.strokeStyle = hudSpec('wheel.ammo').bg;
        ctx.lineWidth = 3.5;
        ctx.strokeText(ammoText, ammoX, ammoY);
        ctx.fillStyle = th.ui.textHi;
        ctx.fillText(ammoText, ammoX, ammoY);
      }
      /* 轮心当前条目名（键位提示；衬底块过 J2） */
      var curE = null;
      for (var ci = 0; ci < wl.entries.length; ci++) {
        if (wl.entries[ci].current) curE = wl.entries[ci];
      }
      if (curE) {
        ctx.fillStyle = hudSpec('wheel.entry').bg;
        roundRect(ctx, wcX - 62, wcY - 15, 124, 30, 7);
        ctx.fill();
        ctx.font = hudFont('wheel.entry', 700);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = th.ui.textHi;
        ctx.fillText('[' + curE.key + '] ' + curE.label, wcX, wcY);
      }
      ctx.restore();
    }
  }

  /* —— 触控交互层（屏幕坐标固定层；render play 分支在相机变换 restore 后
   * 调用——命中面 radialSectorAt/buttonAt 与绘制同一坐标系，相机动效窗
   * （camPan amp=14 微运镜 / camKill zoom 1.16 聚焦 / camPulse 脉冲）不产生
   * 命中-绘制错位。d2 第 2 轮 C1 修复的一部分：弧带原在 drawFieldHud 的
   * 相机变换内，运镜/聚焦窗内与屏幕坐标命中面错位（扇区宽 54–67 画布px
   * 量级下 14 画布px 偏移可跨扇区界），本迁移使命中几何=绘制几何逐位同源。
   * 仪器层（徽标/量角器/蓄力环）仍留相机变换内——它们是世界锚定现场件，
   * 与弧带（模态选择器）的坐标系语义不同。 —— */

  /* META_BAR 元操作栏绘制（8b-db 重构：舱体视觉体已入像素层装备舱语汇
   * 〔drawMetaBarHulls——世界 pass quantize 前段〕，本函数只承载文字
   * 标签：全分辨率 26px J1 关键判读档（0.45 最差档 11.7 CSS px → 0.30°）
   * + 暗描边衬底（hudSpec('meta.label').bg——J2 链 stroke 族，文字直落
   * 世界画面时对比度自保）；标签色 dim/accent 双态与舱体点亮同步
   * （buttonFx hoverT/pressT 面扩展）。play 态常驻、暂停态让位暂停面板
   * （与 buttons() 命中分支同语义）；命中注册面几何不动——见 META_BAR
   * 常量注（J3/J4/J5）。 */
  function drawMetaBar(ctx, game, th) {
    if (game.state !== 'play' || game.paused) return;
    var list = metaBarButtons(game);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var fx = game.buttonFx ? game.buttonFx[b.id] : null;
      var lit = fx ? Math.max(motion.clamp01(fx.hoverT), motion.clamp01(fx.pressT)) : 0;
      var lx = b.x + b.w / 2, ly = b.y + META_HULL.labelDy;
      ctx.font = hudFont('meta.label');
      ctx.strokeStyle = hudSpec('meta.label').bg;
      ctx.lineWidth = 4;
      ctx.strokeText(b.label, lx, ly);
      ctx.fillStyle = lit > 0.02 ? th.ui.accent : th.ui.textMid;
      ctx.fillText(b.label, lx, ly);
    }
    ctx.restore();
  }

  /* 触控径向弧带（展开态绘制；META_BAR 弹种/道具钮触发的现场展开面）：
   * 扇区色块+当前高亮（反馈轮同形态）沿 RADIAL_BAND 圆心径向排布，
   * 条目名（critical 26px）与存量（reading 22px）径向错行水平放置——
   * 字号/暗描边衬底经 HUD_SPECS 注册条目（wheel.entry/wheel.ammo）消费
   * （J1 字号档 / J2 有效衬底链继承；J3/J4/J5 几何判据见 RADIAL_BAND 注）。
   * 绘制坐标 = RADIAL_BAND 常量（屏幕坐标）——与 radialSectorAt 命中几何
   * 逐位同源（同一常量推导，锚 T9 断言）。 */
  function drawRadialBand(ctx, game, th, sArg) {
    var s = sArg || fieldHudState(game);
    if (!s.radial.open || s.radial.alpha <= 0.01) return;
    var rd = s.radial;
    var rn = rd.entries.length;
    var rw = radialSectorWidth(rn);
    var rPhi0 = -Math.PI / 2 - RADIAL_BAND.halfArc;
    var rName = RADIAL_BAND.rIn + 34;
    var rAmmo = RADIAL_BAND.rOut - 20;
    ctx.save();
    for (var ri = 0; ri < rn; ri++) {
      var re = rd.entries[ri];
      var ra0 = rPhi0 + ri * rw - 0.008;
      var ra1 = rPhi0 + (ri + 1) * rw + 0.008;
      ctx.beginPath();
      ctx.arc(RADIAL_BAND.cx, RADIAL_BAND.cy, RADIAL_BAND.rOut, ra0, ra1);
      ctx.arc(RADIAL_BAND.cx, RADIAL_BAND.cy, RADIAL_BAND.rIn, ra1, ra0, true);
      ctx.closePath();
      ctx.fillStyle = re.color;
      ctx.globalAlpha = rd.alpha * (re.current ? 0.95 : 0.4);
      ctx.fill();
      if (re.current) {
        ctx.globalAlpha = rd.alpha;
        ctx.strokeStyle = th.ui.accent;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      var rmid = rPhi0 + (ri + 0.5) * rw;
      var namX = RADIAL_BAND.cx + Math.cos(rmid) * rName;
      var namY = RADIAL_BAND.cy + Math.sin(rmid) * rName;
      var ammX = RADIAL_BAND.cx + Math.cos(rmid) * rAmmo;
      var ammY = RADIAL_BAND.cy + Math.sin(rmid) * rAmmo;
      ctx.globalAlpha = rd.alpha;
      ctx.font = hudFont('wheel.entry', 700);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = hudSpec('wheel.entry').bg;
      ctx.lineWidth = 3.5;
      ctx.strokeText(re.label, namX, namY);
      ctx.fillStyle = th.ui.textHi;
      ctx.fillText(re.label, namX, namY);
      ctx.font = hudFont('wheel.ammo');
      ctx.strokeStyle = hudSpec('wheel.ammo').bg;
      ctx.strokeText(re.ammo, ammX, ammY);
      ctx.fillStyle = th.ui.textHi;
      ctx.fillText(re.ammo, ammX, ammY);
    }
    ctx.restore();
  }

  function drawHelp(ctx, th) {
    ctx.save();
    /* da：modal.mask 诊断通道（模态面板域真实 bbox——J7′a 模态四态档
     * 锚面消费；四态遮罩 fillRect 同通道归类） */
    AG.__diagHudId = 'modal.mask';
    ctx.fillStyle = 'rgba(5, 8, 14, 0.82)';
    ctx.fillRect(0, 0, W, H);
    AG.__diagHudId = null;
    ctx.textAlign = 'center';
    ctx.fillStyle = th.ui.accent;
    ctx.font = '700 30px ' + FONT;
    ctx.textBaseline = 'top';
    ctx.fillText('操作说明', W / 2, 130);
    var rows = [
      ['← →  或  A D', '调整射击角度'],
      ['↑ ↓  或  W S', '调整发射力度'],
      ['1 - 8', '切换弹种（标准/重锤/集束/散射/钻地/反弹/重力/工程）'],
      ['9 / 0（活局）', '规则武器：换位炮 / 回响炮（仅活局模式入池）'],
      ['Q / E', '使用道具：修复包 / 护盾（消耗本回合）'],
      ['空格 或 回车', '发射'],
      ['鼠标拖拽', '从炮台拖出方向与力度，松开发射（设置可开全程弹道预览作弊）'],
      ['触控 · 底部操作栏', '暂停 / 弹种 / 道具 / 重开 / 帮助 / 声音（对局中常驻拇指区）'],
      ['触控 · 弹种 / 道具', '点「弹种」或「道具」展开弧形轮，点扇区选择（弧带外点击收起）'],
      ['触控 · 瞄准', '与鼠标拖拽同手势：拖出方向与力度，松开发射'],
      ['P / Esc', '暂停或继续（对局中；面板在位先关面板）；菜单/胜负面 Esc 回主菜单'],
      ['M / R', '静音切换 / 重开一局'],
      ['H', '打开 / 关闭本说明'],
      ['现场仪器', '量角器弧随调整淡入 · 蓄力环显拖拽力度 · 切弹/道具弹出反馈轮 · 键位标注用后逐项淡出'],
      ['对手人格', '主菜单选择（缺省中立）：AI 对手按人格行动、使用道具并发无线电台词'],
      ['暮光主题曲', 'BGM 为同一动机的五支变奏；战况越险配乐越紧（绝境时切换绝境令）'],
      ['环境风声', '你的瞄准回合风声在场（风力渐变可听可修正）；AI 回合与弹丸飞行时风声退为背景床位——紧张感由配乐承载，环境声不骚扰']
    ];
    ctx.font = '500 17px ' + FONT;
    for (var i = 0; i < rows.length; i++) {
      var y = 156 + i * 21; /* 17 行（da 增环境风声行）行距 21、起 156——尾行 y=492 不压底部文本区（518 起） */
      ctx.textAlign = 'right';
      ctx.fillStyle = '#8fd0ff';
      ctx.fillText(rows[i][0], W / 2 - 30, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#d6e2f5';
      ctx.fillText(rows[i][1], W / 2 + 10, y);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8a94a8';
    ctx.font = '500 15px ' + FONT;
    ctx.fillText('弹道受重力与风力影响 — 善用高弧与侧风。提示：也可炸断敌方脚下地形。', W / 2, 518);
    ctx.fillStyle = th.ui.accent;
    ctx.fillText('机制弹：反弹弹触地弹跳一次 / 重力异常弹展开弯曲弹道的力场 / 工程弹堆土造台（挡弹、爬坡）。', W / 2, 546);
    ctx.fillStyle = '#8a94a8';
    ctx.fillText('活局战场：主菜单入口或 index.html?wild=1。每回合可能触发活局事件（塌方/隆起/风暴锁向/低重力窗），', W / 2, 572);
    ctx.fillText('对双方对称生效；换位炮与对手互换位置，回响炮征用对手上回合角度/力度发射标准弹（无记录拒发）。', W / 2, 596);
    ctx.fillText('双人热座：主菜单入口或 index.html?two=1，P1/P2 严格轮流操作，任一方 HP 归零判负。', W / 2, 622);
    ctx.fillText('限时决斗：主菜单入口或 index.html?timed=1，每回合限时行动，超时自动以当前角度/力度发射。', W / 2, 648);
    ctx.fillText('弹道预览（作弊）：设置面板开启后拖拽显示全程弹道虚线+落点标记（教学工具，不影响默认玩法；开启时 HUD 常驻提示）。', W / 2, 674);
    ctx.fillText('AI 难度（新兵/老兵/精英）与音量/地形偏好/音乐/弹道预览在设置面板调整（自动保存）。按 H 或点击任意处关闭', W / 2, 698);
    /* 界面可见版本标识（帮助面同 token 消费——单一事实源） */
    ctx.fillStyle = th.ui.textMid;
    ctx.font = '600 13px ' + FONT;
    ctx.fillText(tokens.versionLabel(), W / 2, 724);
    ctx.restore();
  }

  /* —— 标题入场演出（公开纯函数：进度 → 逐字位移/透明度 + 辉光脉冲） ——
   * 一次性演出后停驻（t 饱和后 chars 全部落位、settled=true）。 */
  function titleProgress(t) {
    var M = tokens.MOTION;
    var chars = [];
    var n = 4; /* 「炮火阵地」四字 */
    for (var i = 0; i < n; i++) {
      var local = motion.clamp01((t - i * M.titleStep) / (M.titleDur * 0.6));
      chars.push({
        ch: '炮火阵地'[i],
        dx: (1 - motion.easeOutCubic(local)) * -34,
        alpha: local
      });
    }
    var pulse = 0.5 + 0.5 * Math.sin(Math.max(0, t) * 2.2);
    var settled = t >= M.titleDur + (n - 1) * M.titleStep;
    return { chars: chars, pulse: pulse, settled: settled };
  }

  /* —— 菜单（世界 pass / 界面 pass 两段拆分） —— */
  /* 世界段（原生分辨率直绘）：天空/远山/氛围/装饰地形剪影/风纹 */
  function drawMenuWorld(ctx, game, th) {
    drawSky(ctx, th, game);
    drawRidges(ctx, th, 0);
    drawAtmos(ctx, th, game);
    /* 装饰地形剪影（主题联动生成；缓存物理分辨率、目标域逻辑 W×H） */
    if (game.menuTerrain) {
      ctx.drawImage(game.menuTerrain.cache, 0, 0, W, H);
    }
    drawWindStreaks(ctx, game, th);
  }
  /* 界面段（全分辨率暮光精绘）：标题入场演出/副标题/按钮/信息行 */
  function drawMenuUI(ctx, game, th) {
    ctx.save();
    ctx.textAlign = 'center';
    /* 标题入场演出：逐字滑入（titleProgress 纯函数承载进度）+ 辉光脉冲 */
    var tp = titleProgress(game.menuTitle ? game.menuTitle.t : 999);
    var bob = Math.sin(game.time * 1.2) * 6;
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 72px ' + FONT;
    var grad = ctx.createLinearGradient(0, 150, 0, 250);
    grad.addColorStop(0, th.ui.accent);
    grad.addColorStop(1, th.ui.accentGlow);
    var charStep = 88;
    var x0 = W / 2 - (tp.chars.length - 1) * charStep / 2;
    for (var i = 0; i < tp.chars.length; i++) {
      var c = tp.chars[i];
      if (c.alpha <= 0) continue;
      ctx.save();
      ctx.globalAlpha = c.alpha;
      ctx.shadowColor = th.ui.accentGlow;
      ctx.shadowBlur = 12 + 14 * tp.pulse; /* 辉光脉冲 */
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 8;
      ctx.strokeText(c.ch, x0 + i * charStep + c.dx, 230 + bob);
      ctx.fillStyle = grad;
      ctx.fillText(c.ch, x0 + i * charStep + c.dx, 230 + bob);
      ctx.restore();
    }
    /* 副标题（演出后段渐显） */
    var subA = motion.clamp01((game.menuTitle ? game.menuTitle.t : 999) - tokens.MOTION.titleDur * 0.8) * 0.9;
    if (subA > 0) {
      ctx.globalAlpha = subA;
      ctx.font = '600 18px ' + FONT;
      ctx.fillStyle = th.ui.textMid;
      ctx.fillText('TWILIGHT FRONT · 炮火阵地 · 重力 · 风力 · 弹坑 · 智能敌手', W / 2, 268 + bob);
      ctx.globalAlpha = 1;
    }

    /* 按钮（设置面板打开时改画设置面板） */
    var hot = game.mouse.overButton;
    if (game.settingsOpen) {
      drawSettingsPanel(ctx, game, th);
    } else {
      var list = menuButtons(game);
      for (var bi = 0; bi < list.length; bi++) {
        drawButton(ctx, list[bi], hot, game.time, th, game);
      }
    }
    ctx.font = '500 14px ' + FONT;
    ctx.textBaseline = 'alphabetic';
    /* 暗色描边：信息行落在量化像素地形的亮色块上时保持可读 */
    ctx.strokeStyle = 'rgba(10, 14, 22, 0.75)';
    ctx.lineWidth = 4;
    ctx.strokeText('暮光战线 · 纯本地运行 · 零依赖 · 声音可按 M 静音 · 双人局可用 ?two=1 直达', W / 2, 708);
    ctx.fillStyle = th.ui.textLo;
    ctx.fillText('暮光战线 · 纯本地运行 · 零依赖 · 声音可按 M 静音 · 双人局可用 ?two=1 直达', W / 2, 708);
    /* 界面可见版本标识（单一事实源 tokens.VERSION 经 versionLabel 消费） */
    ctx.font = '600 13px ' + FONT;
    ctx.strokeText(tokens.versionLabel(), W / 2, 732);
    ctx.fillStyle = th.ui.textMid;
    ctx.fillText(tokens.versionLabel(), W / 2, 732);
    ctx.restore();
  }

  /* —— 设置面板（主菜单 / 暂停态共用绘制面；按钮面 settingsButtons 单一来源） —— */
  function drawSettingsPanel(ctx, game, th) {
    ctx.save();
    AG.__diagHudId = 'modal.mask';
    ctx.fillStyle = 'rgba(5, 8, 14, 0.78)';
    ctx.fillRect(0, 0, W, H);
    AG.__diagHudId = null;
    ctx.textAlign = 'center';
    ctx.fillStyle = th.ui.accent;
    ctx.font = '700 32px ' + FONT;
    ctx.textBaseline = 'top';
    ctx.fillText('设 置', W / 2, 170);
    ctx.font = '500 14px ' + FONT;
    ctx.fillStyle = th.ui.textLo;
    ctx.fillText('调整立即生效并自动保存（本机浏览器存储）', W / 2, 216);
    var hot = game.mouse.overButton;
    var list = settingsButtons(game);
    for (var i = 0; i < list.length; i++) {
      drawButton(ctx, list[i], hot, game.time, th, game);
    }
    ctx.restore();
  }

  /* —— 暂停面板（对局冻结画面之上的遮罩 + 四动作按钮） —— */
  function drawPausePanel(ctx, game, th) {
    ctx.save();
    AG.__diagHudId = 'modal.mask';
    ctx.fillStyle = 'rgba(5, 8, 14, 0.62)';
    ctx.fillRect(0, 0, W, H);
    AG.__diagHudId = null;
    ctx.textAlign = 'center';
    ctx.fillStyle = th.ui.accent;
    ctx.font = '900 54px ' + FONT;
    ctx.textBaseline = 'alphabetic';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 7;
    ctx.strokeText('已 暂 停', W / 2, 270);
    ctx.fillText('已 暂 停', W / 2, 270);
    ctx.font = '500 15px ' + FONT;
    ctx.fillStyle = th.ui.textMid;
    ctx.fillText('P 或 Esc 继续 · 对局时间与计时器已全部冻结', W / 2, 300);
    if (game.settingsOpen) {
      drawSettingsPanel(ctx, game, th);
    } else {
      var hot = game.mouse.overButton;
      var list = pauseButtons(game);
      for (var i = 0; i < list.length; i++) {
        drawButton(ctx, list[i], hot, game.time, th, game);
      }
    }
    ctx.restore();
  }

  /* —— 胜负（界面段；定格战场已由世界 pass 画入像素层） —— */
  function drawGameOverUI(ctx, game, th) {
    ctx.save();
    AG.__diagHudId = 'modal.mask';
    ctx.fillStyle = 'rgba(5, 8, 14, 0.55)';
    ctx.fillRect(0, 0, W, H);
    AG.__diagHudId = null;
    var win = game.winner === 0;
    var demo = game.demo;
    var two = game.mode === 'two';
    var title = two
      ? (game.winner === 0 ? 'P1 获胜 ！' : 'P2 获胜 ！')
      : demo
        ? (game.winner === 0 ? '演示局 · 玩家方获胜' : '演示局 · AI 方获胜')
        : (win ? '胜 利 ！' : '战 败 …');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 64px ' + FONT;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 8;
    ctx.shadowColor = th.ui.accentGlow;
    ctx.shadowBlur = (win || demo || two) ? 22 : 0;
    ctx.fillStyle = (win || demo || two) ? th.ui.accent : '#e06a5a';
    ctx.strokeText(title, W / 2, 300);
    ctx.fillText(title, W / 2, 300);
    ctx.shadowBlur = 0;

    ctx.font = '600 20px ' + FONT;
    ctx.fillStyle = th.ui.textMid;
    var s = game.stats;
    var sub = two
      ? '历经 ' + game.round + ' 回合 · P1 发射 ' + s.shots[0] + ' 次（命中 ' + s.hits[0] + '）· P2 发射 ' + s.shots[1] + ' 次（命中 ' + s.hits[1] + '）'
      : '历经 ' + game.round + ' 回合 · 你发射 ' + s.shots[0] + ' 次（命中 ' + s.hits[0] + '）· AI 发射 ' + s.shots[1] + ' 次（命中 ' + s.hits[1] + '）';
    ctx.fillText(sub, W / 2, 350);

    if (!demo) {
      /* —— 老兵手账区（artillery-11/db；结算面是唯一新增呈现面——菜单页
       * 不加生涯摘要）。本局重叙行（数字→事件重叙，narrate 纯函数输出
       * 取前 3 条）+ 生涯里程碑横幅（newMilestones 列表驱动显形：列表
       * 非空显形、为空不显形——无胜局限定，败局达成百战同样显形）。
       * ledgerResult 缺位（未走采集漏斗的构造态）整体不绘制——旧面板
       * 形态逐字保持。 */
      var lr = game.ledgerResult;
      if (lr && AG.Ledger) {
        var ledgerY = 408;
        ctx.font = '700 15px ' + FONT;
        ctx.fillStyle = th.ui.textMid;
        ctx.fillText('—— 老兵手账 ——', W / 2, ledgerY);
        var lines = AG.Ledger.narrate(lr.curr, lr.match).slice(0, 3);
        ctx.font = '400 14px ' + FONT;
        ctx.fillStyle = th.ui.textMid;
        for (var li = 0; li < lines.length; li++) {
          ctx.fillText(lines[li], W / 2, ledgerY + 26 + li * 22);
        }
        var ms = lr.newMilestones || [];
        if (ms.length > 0) {
          var labels = [];
          for (var mi = 0; mi < ms.length; mi++) {
            var lb = AG.Ledger.milestoneLabel(ms[mi]);
            if (lb) labels.push(lb);
          }
          if (labels.length > 0) {
            ctx.font = '700 16px ' + FONT;
            ctx.fillStyle = th.ui.accent;
            ctx.fillText('★ 生涯里程碑：' + labels.join(' · '),
              W / 2, ledgerY + 26 + lines.length * 22 + 16);
          }
        }
      }
      var list = overButtons();
      var hot = game.mouse.overButton;
      for (var i = 0; i < list.length; i++) {
        drawButton(ctx, list[i], hot, game.time, th, game);
      }
    }
    ctx.font = '500 14px ' + FONT;
    ctx.fillStyle = th.ui.textLo;
    if (demo) ctx.fillText('演示局即将自动开始下一局…', W / 2, 660);
    ctx.restore();
  }

  /* —— 拖拽预览轨迹（弹道预览作弊模式双形态——档案 §八） ——
   * 缺省（settings.trajectory=false）：前 ~0.55s 采样点圆点（截断现状，
   * 行为与历史逐位一致——T1）。
   * 开启（opt-in 作弊）：全程采样虚线（含反弹段折点标记）+ 终点标记
   * （地形命中=落点环 / 坦克直击=准星 / 失联=边界箭头）——世界空间轨迹
   * 随镜头变换对位（drawWorld 相机变换内绘制）。教学工具：不限制次数、
   * 双人热座对称可用、demo 保持现状（aimDrag 侧门禁）。 */
  function drawTrajectoryPreview(ctx, game) {
    var pv = game.preview;
    if (!pv || !pv.samples || pv.samples.length === 0) return;
    if (!pv.full) {
      /* 缺省形态：采样点圆点（截断现状，历史行为逐位一致） */
      ctx.save();
      ctx.fillStyle = 'rgba(255, 235, 180, 0.85)';
      var sm = pv.samples;
      for (var i = 0; i < sm.length; i++) {
        ctx.beginPath();
        ctx.arc(sm[i].x, sm[i].y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }
    ctx.save();
    /* 全程采样虚线 */
    var sm2 = pv.samples;
    ctx.strokeStyle = 'rgba(255, 235, 180, 0.9)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(sm2[0].x, sm2[0].y);
    for (var k = 1; k < sm2.length; k++) ctx.lineTo(sm2[k].x, sm2[k].y);
    ctx.stroke();
    ctx.setLineDash([]);
    /* 反弹段折点标记（小方块：bounceReflect 反弹点，与实弹 p.bouncePts 同源） */
    ctx.fillStyle = 'rgba(255, 235, 180, 0.95)';
    for (var b = 0; b < pv.bouncePts.length; b++) {
      var bp = pv.bouncePts[b];
      ctx.fillRect(bp.x - 4, bp.y - 4, 8, 8);
      ctx.strokeStyle = 'rgba(255, 235, 180, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bp.x - 7, bp.y - 7, 14, 14);
    }
    /* 终点标记（三形态：地形命中=落点环 / 坦克直击=准星 / 失联=边界箭头） */
    var hit = pv.hit;
    if (hit && hit.type === 'terrain') {
      /* 落点环：双环（内实环 + 外虚影环） */
      ctx.strokeStyle = 'rgba(255, 210, 125, 0.95)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(hit.x, hit.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 210, 125, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(hit.x, hit.y, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 210, 125, 0.9)';
      ctx.beginPath();
      ctx.arc(hit.x, hit.y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (hit && hit.type === 'tank') {
      /* 准星：圆环 + 四向刻线 */
      ctx.strokeStyle = 'rgba(255, 122, 105, 0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hit.x, hit.y, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hit.x - 18, hit.y); ctx.lineTo(hit.x - 8, hit.y);
      ctx.moveTo(hit.x + 8, hit.y); ctx.lineTo(hit.x + 18, hit.y);
      ctx.moveTo(hit.x, hit.y - 18); ctx.lineTo(hit.x, hit.y - 8);
      ctx.moveTo(hit.x, hit.y + 8); ctx.lineTo(hit.x, hit.y + 18);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 122, 105, 0.9)';
      ctx.beginPath();
      ctx.arc(hit.x, hit.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      /* 失联（hit=null）：边界箭头——末样本方向出界提示（位置钳画面内） */
      var n = sm2.length;
      var ex = sm2[n - 1].x, ey = sm2[n - 1].y;
      var px = sm2[n - 2] || sm2[0];
      var dx = ex - px.x, dy = ey - px.y;
      var dl = Math.sqrt(dx * dx + dy * dy) || 1;
      dx /= dl; dy /= dl;
      var ax = Math.max(24, Math.min(W - 24, ex));
      var ay = Math.max(24, Math.min(H - 24, ey));
      ctx.strokeStyle = 'rgba(190, 200, 220, 0.9)';
      ctx.fillStyle = 'rgba(190, 200, 220, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ax, ay, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ax + dx * 12, ay + dy * 12);
      ctx.lineTo(ax + dx * 26 - dy * 7, ay + dy * 26 + dx * 7);
      ctx.lineTo(ax + dx * 26 + dy * 7, ay + dy * 26 - dx * 7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /* —— 世界（对局中） —— */
  function drawWorld(ctx, game, th) {
    drawSky(ctx, th, game);
    /* 三层视差远山随镜头偏移平移（互异速度因子） */
    var cam = (game.state !== 'menu' && game.camera) ? game.camera : null;
    drawRidges(ctx, th, cam ? (cam.x || 0) : 0);
    drawAtmos(ctx, th, game);
    drawWindStreaks(ctx, game, th);
    if (game.terrain) {
      /* 缓存位图物理分辨率、目标域逻辑 W×H（世界变换内 5 参形式） */
      ctx.drawImage(game.terrain.cache, 0, 0, W, H);
    }
    /* 风向旗（世界层拟真：风=旗面方向与摆幅——环境物件锚定地形） */
    drawWindFlag(ctx, game, th);
    /* 拖拽预览轨迹（弹道预览作弊模式双形态——见 drawTrajectoryPreview 注） */
    drawTrajectoryPreview(ctx, game);
    for (var ti = 0; ti < game.tanks.length; ti++) {
      drawTank(ctx, game.tanks[ti], game.terrain, game.turn === ti && game.state === 'play', game, th);
    }
    drawGravityFields(ctx, game);
    drawProjectiles(ctx, game);
    drawEffects(ctx, game);
    drawAimGauge(ctx, game, th);
  }

  /* —— 重力异常场绘制（状态面 = game.gravityFields，机械锚读同一状态；
   * 渲染只读取：紫色径向场 + 旋转刻度环 + 寿命淡出，全部程序化） —— */
  function drawGravityFields(ctx, game) {
    if (!game.gravityFields || game.gravityFields.length === 0) return;
    ctx.save();
    for (var i = 0; i < game.gravityFields.length; i++) {
      var f = game.gravityFields[i];
      var fadeIn = Math.min(1, (f.life - f.left) / 0.18);
      var fadeOut = Math.min(1, f.left / 0.5);
      var alpha = Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut))) * 0.55;
      var spin = game.time * 1.6;
      var grad = ctx.createRadialGradient(f.x, f.y, f.radius * 0.12, f.x, f.y, f.radius);
      grad.addColorStop(0, 'rgba(180, 138, 255, ' + (alpha * 0.30).toFixed(3) + ')');
      grad.addColorStop(0.7, 'rgba(150, 110, 230, ' + (alpha * 0.16).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(150, 110, 230, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
      /* 外环 + 内旋刻度（向心旋进感） */
      ctx.strokeStyle = 'rgba(180, 138, 255, ' + (alpha * 0.9).toFixed(3) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius * 0.985, 0, Math.PI * 2);
      ctx.stroke();
      for (var k = 0; k < 6; k++) {
        var a = spin + k * Math.PI / 3;
        var r0 = f.radius * 0.55, r1 = f.radius * 0.78;
        ctx.beginPath();
        ctx.moveTo(f.x + Math.cos(a) * r0, f.y + Math.sin(a) * r0);
        ctx.lineTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* 炮口准星短线（当前行动方是玩家时，指示发射方向；双人局双方回合均显示） */
  function drawAimGauge(ctx, game, th) {
    if (game.state !== 'play' || game.demo) return;
    if (typeof game.activeActor === 'function' && game.activeActor() === null) return;
    var active = game.tanks[game.turn];
    if (!active || active.dead) return;
    var a = active.barrel.angle * Math.PI / 180;
    var f = active.facing;
    var x0 = active.x + f * Math.cos(a) * 40;
    var y0 = active.y - 12 - Math.sin(a) * 40;
    var x1 = active.x + f * Math.cos(a) * 56;
    var y1 = active.y - 12 - Math.sin(a) * 56;
    ctx.save();
    ctx.strokeStyle = th.ui.accent;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.fillStyle = th.ui.accent;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc((x0 + x1) / 2, (y0 + y1) / 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /* —— 辉光强调（光晕盘；缓冲零依赖） ——
   * glowAlpha：光晕盘强度随命中等级 / 在飞弹种机械分层（公开纯函数；
   * 分层语义与常驻 bloom 时代逐位一致——消费面迁移为光晕盘 alpha）。 */
  function glowAlpha(game) {
    var P = tokens.POSTFX;
    var a = P.glowBase;
    var lvl = game && game.juice ? game.juice.lastLevel : null;
    if (lvl && P.tierGlow[lvl] !== undefined) a = P.tierGlow[lvl];
    if (game && game.projectiles && game.projectiles.length > 0) {
      var wp = game.projectiles[game.projectiles.length - 1].weapon;
      var wg = P.weaponGlow[wp.id];
      if (wg !== undefined) a = Math.max(a, wg);
    }
    return a;
  }

  /* —— vignette 暗角叠层（惰性建、随适配物理分辨率重建） —— */
  var vignette = null;
  function ensureVignette() {
    if (vignette) return;
    var m = canvasMetrics();
    vignette = document.createElement('canvas');
    vignette.width = m.physW;
    vignette.height = m.physH;
    var vg = vignette.getContext('2d');
    if (vg && typeof vg.setTransform === 'function') {
      vg.setTransform(m.physW / W, 0, 0, m.physH / H, 0, 0);
    }
    var vgrad = vg.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.sqrt(W * W + H * H) * 0.62);
    vgrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vgrad.addColorStop(1, tokens.POSTFX.vignetteOuter);
    vg.fillStyle = vgrad;
    vg.fillRect(0, 0, W, H);
  }

  /* —— META_BAR 装备舱体（屏幕坐标固定层：主 ctx 逻辑坐标绘制——
   * 〔artillery-9-s1 管线重定标迁移〕原「像素层 quantize 前段」载体随
   * pixelBuf 退役；舱体语汇在本体分辨率下保持块状像素形态：绘制单位
   * UNIT=4 逻辑px（=原低清单位），图标表 META_ICONS 低清单位坐标 ×UNIT
   * 映射——观感块大小与原像素层逐单位一致；配色直接取主题令牌派生
   * （量化退役后无色板收敛——令牌色即暮光语汇本体）。相机变换不作用
   * （restore 后——命中=绘制同坐标系，drawRadialBand 迁移先例）。
   * 纯 fillRect 块状像素形态、零 fillText（P4 分层纪律）。
   * 显著性双态 J11d：驻留 dim（暗框+暗里+暗图标）/ 交互（hoverT/pressT）
   * accent 点亮；dim 态舱体照常在场——不整体淡出（J11e，d2-C1 可发现
   * 性裁决不回退）。 —— */
  var META_UNIT = 4; /* 舱体块状单位（逻辑px；=原 PIXEL.scale 低清单位） */
  function hexToRgbArr(h) {
    var p = parseInt(h.slice(1), 16);
    return [(p >> 16) & 255, (p >> 8) & 255, p & 255];
  }
  function rgbStyle(rgb) {
    return 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
  }
  function scaledStyle(rgb, k) {
    return rgbStyle([Math.round(rgb[0] * k), Math.round(rgb[1] * k), Math.round(rgb[2] * k)]);
  }
  function drawMetaBarHulls(ctx, game, th) {
    if (!game || game.state !== 'play' || game.paused) return;
    var u = META_UNIT;
    var dimBase = hexToRgbArr(th.ui.textLo);
    var accentBase = hexToRgbArr(th.ui.accent);
    var list = metaBarButtons(game);
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var fx = game.buttonFx ? game.buttonFx[b.id] : null;
      var lit = fx ? Math.max(motion.clamp01(fx.hoverT), motion.clamp01(fx.pressT)) : 0;
      var on = lit > 0.02;
      /* 逻辑坐标（命中域内居中；整数化保块状格对齐） */
      var hx = Math.round(b.x + (b.w - META_HULL.w) / 2);
      var hy = Math.round(b.y + META_HULL.topInset);
      var uw = META_HULL.w, uh = META_HULL.h;
      var frameC = on ? rgbStyle(accentBase) : scaledStyle(dimBase, 0.62);
      var bodyC = on ? scaledStyle(accentBase, 0.35) : scaledStyle(dimBase, 0.30);
      var iconC = on ? rgbStyle(accentBase) : scaledStyle(dimBase, 0.85);
      /* da：meta.hull 诊断通道（纯赋值零绘制行为——hudSpec 通道同哲学）：
       * 舱体 fill 族真实 bbox 归类（diag_field_plate 锚「真实 META_BAR
       * 舱体复核」消费——设备域=屏幕坐标，与解屏幕投影交空复核） */
      AG.__diagHudId = 'meta.hull';
      ctx.fillStyle = bodyC;
      ctx.fillRect(hx + u, hy + u, uw - u * 2, uh - u * 2);
      ctx.fillStyle = frameC;
      ctx.fillRect(hx, hy, uw, u);
      ctx.fillRect(hx, hy + uh - u, uw, u);
      ctx.fillRect(hx, hy, u, uh);
      ctx.fillRect(hx + uw - u, hy, u, uh);
      AG.__diagHudId = null;
      var icon = META_ICONS[b.id];
      if (icon) {
        ctx.fillStyle = iconC;
        for (var k = 0; k < icon.length; k++) {
          ctx.fillRect(hx + icon[k][0] * u, hy + icon[k][1] * u,
            icon[k][2] * u, icon[k][3] * u);
        }
      }
    }
  }

  /* —— 氛围雾叠层（主题色，底部渐入） —— */
  function drawFog(ctx, th) {
    var y0 = H * tokens.POSTFX.fogTopFrac;
    var grad = ctx.createLinearGradient(0, y0, 0, H);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, th.fog.bottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, W, H - y0);
  }

  /* —— 状态转场（公开纯函数 transitionMask + 遮罩绘制） ——
   * wipe=径向擦除（孔从中心扩大揭开）、fade=暗场渐显；进度挂固定步长时钟
   * （game.trans，暂停冻结），转场中按钮点击被 game.buttonClick 吞掉。 */
  function transitionMask(game) {
    var tr = game && game.trans;
    if (!tr || !tr.active) return { active: false, kind: null, p: 0, alpha: 0, radius: 0 };
    var p = motion.clamp01(tr.t / (tr.dur || 1));
    var e = motion.easeInOutCubic(p);
    if (tr.kind === 'fade') {
      return { active: true, kind: 'fade', p: p, alpha: 1 - e, radius: 0 };
    }
    return { active: true, kind: 'wipe', p: p, alpha: 0, radius: e };
  }
  function drawTransition(ctx, game) {
    var m = transitionMask(game);
    if (!m.active) return;
    if (m.kind === 'fade') {
      ctx.save();
      ctx.fillStyle = 'rgba(5, 8, 14, ' + m.alpha.toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      return;
    }
    /* 径向擦除：全屏遮罩挖中心圆孔，孔半径随进度扩大 */
    var maxR = Math.sqrt(W * W + H * H) / 2 * 1.05;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.arc(W / 2, H / 2, Math.max(0.01, m.radius * maxR), 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(5, 8, 14, 1)';
    ctx.fill('evenodd');
    ctx.restore();
  }

  /* —— 相机参数（每帧合成一次：shake 随机量对世界 pass 与现场 HUD
   * 两次应用保持同一值——现场元素与像素层运镜逐位对位） —— */
  function cameraParams(game) {
    var zoom = 1, tx = 0, ty = 0;
    if (game.state !== 'menu' && game.camera) {
      zoom = game.camera.zoom || 1;
      tx = game.camera.x || 0;
      ty = game.camera.y || 0;
    }
    if (game.shake > 0.3) {
      tx += util.rand(-game.shake, game.shake);
      ty += util.rand(-game.shake, game.shake);
    }
    return { zoom: zoom, tx: tx, ty: ty };
  }

  function applyCameraTransform(ctx2, cp) {
    if (cp.zoom !== 1 || cp.tx !== 0 || cp.ty !== 0) {
      ctx2.translate(W / 2, H * 0.58);
      ctx2.scale(cp.zoom, cp.zoom);
      ctx2.translate(-W / 2 - cp.tx, -H * 0.58 - cp.ty);
    }
  }

  /* —— 主渲染（两 pass 管线 · 原生分辨率直绘）：
   * 世界 pass：物理分辨率矢量绘制（逻辑坐标 setTransform 映射，镜头变换
   *   作用于世界变换）——零低清缓冲、零量化、零 blit（重采样链不存在）；
   * 界面 pass：HUD/菜单/面板/帮助全分辨率暮光精绘 → vignette → 雾 →
   *   转场 → 帮助。世界/界面分层保留（「世界是模型，界面是仪器」）：
   *   文字全部在界面 pass（世界段零文本——S6 锚面）。 */
  function render(game, ctx) {
    var th = themeOf(game);
    var m = canvasMetrics();
    var cp = cameraParams(game);

    /* —— 物理面全清 + 逻辑坐标映射（适配器在位；缺省 1:1 = 历史行为） —— */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, m.physW, m.physH);
    ctx.setTransform(m.k, 0, 0, m.k, m.ox, m.oy);

    /* —— 世界 pass（物理分辨率矢量绘制；相机变换作用于世界变换） —— */
    ctx.save();
    applyCameraTransform(ctx, cp);
    if (game.state === 'menu') {
      drawMenuWorld(ctx, game, th);
    } else {
      drawWorld(ctx, game, th);
    }
    ctx.restore();
    /* 装备舱体（META_BAR 视觉体）：屏幕坐标固定层（相机 restore 后——
     * 命中=绘制同坐标系；块状像素形态语汇） */
    drawMetaBarHulls(ctx, game, th);

    /* —— 界面 pass（全分辨率暮光精绘） —— */
    if (game.state === 'menu') {
      drawMenuUI(ctx, game, th);
    } else if (game.state === 'gameover') {
      /* 定格战场贴签（与世界层同一相机变换对位）之上胜负面板 */
      ctx.save();
      applyCameraTransform(ctx, cp);
      drawTankLabels(ctx, game, th);
      ctx.restore();
      drawGameOverUI(ctx, game, th);
    } else {
      drawHud(ctx, game, th);
      /* 现场 HUD：与世界层同一相机变换（对位），文字保持全分辨率矢量精绘
       * （状态面单次调用，drawFieldHud/drawRadialBand 共享同一 s——J6） */
      var fhS = fieldHudState(game);
      ctx.save();
      applyCameraTransform(ctx, cp);
      drawTankLabels(ctx, game, th);
      drawFieldHud(ctx, game, th, fhS);
      ctx.restore();
      /* 触控交互层：META_BAR 元操作栏 + 弧带展开面（屏幕坐标固定层，
       * 命中=绘制同坐标系——见 drawMetaBar/drawRadialBand 注） */
      drawMetaBar(ctx, game, th);
      drawRadialBand(ctx, game, th, fhS);
      if (game.paused) drawPausePanel(ctx, game, th); /* 冻结画面之上暂停遮罩/面板 */
    }
    drawVignetteOn(ctx);
    drawFog(ctx, th);
    drawTransition(ctx, game);
    /* 帮助浮层覆盖全部状态（含菜单与对局） */
    if (game.help) drawHelp(ctx, th);
  }
  function drawVignetteOn(ctx) {
    ensureVignette();
    /* 位图物理分辨率、目标域逻辑 W×H（界面 pass 5 参形式） */
    ctx.drawImage(vignette, 0, 0, W, H);
  }

  return {
    W: W,
    H: H,
    render: render,
    buttons: buttons,
    buttonAt: buttonAt,
    /* HUD 文案公开纯函数面（绘制与机械锚共用同一实现） */
    itemsText: itemsText,
    entAmmoText: entAmmoText,
    actorHudName: actorHudName,
    /* 限时决斗 HUD 状态面（可见性/比例/告急——绘制与 diag_timed_mode 共用） */
    timedHudState: timedHudState,
    /* 暮光战线新增公开面（机械锚与绘制共用同一实现） */
    themeOf: themeOf,
    glowAlpha: glowAlpha,
    titleProgress: titleProgress,
    transitionMask: transitionMask,
    atmosVel: atmosVel,
    atmosPos: atmosPos,
    ridgeOffset: ridgeOffset,
    ridgeY: ridgeY,
    /* 天空动态层时间动态（diag_art_tokens SD 组锚面） */
    starTwinkle: starTwinkle,
    cloudX: cloudX,
    auroraWob: auroraWob,
    /* 原生分辨率适配公开面（diag_render_native S2 锚与绘制共用同一实现）：
     * computeCanvasMetrics contain 互逆纯函数（DPR 1:1 优先 + 8.4M 面积
     * 兜底）、applyCanvasMetrics 适配挂载（style 与内部分辨率同源）、
     * canvasMetrics 当前适配指标读取、invalidateCaches 世界缓存重建。 */
    computeCanvasMetrics: computeCanvasMetrics,
    applyCanvasMetrics: applyCanvasMetrics,
    canvasMetrics: canvasMetrics,
    invalidateCaches: invalidateCaches,
    /* 拟真现场 HUD 公开面（diag_field_hud 机械锚与绘制共用同一实现）：
     * fieldHudState 状态面（可见性/比例/内容纯换算）、hudLifecycle 生命周期
     * 包络、GHOST_KEYS 渐进披露条目表。 */
    fieldHudState: fieldHudState,
    hudLifecycle: hudLifecycle,
    GHOST_KEYS: GHOST_KEYS,
    /* 三层信息架构公开面（diag_hud_architecture 机械锚与绘制共用同一实现）：
     * HUD_SPECS 注册面（J1/J2 判据承载表）、J1_TIERS 档位下限、
     * briefingState 顶栏简报条状态面、BRIEF_GEO 简报条几何、
     * LOAD_GLYPHS 弹种装填形态标识表（世界层弹种编码——全弹种覆盖）。 */
    HUD_SPECS: HUD_SPECS,
    J1_TIERS: J1_TIERS,
    briefingState: briefingState,
    BRIEF_GEO: BRIEF_GEO,
    LOAD_GLYPHS: LOAD_GLYPHS,
    /* 触控一等交互件公开面（diag_touch_reach 机械锚与 input 分发共用
     * 同一实现）：META_BAR 元操作栏常量注册面（J3/J4/J5 几何承载）、
     * RADIAL_BAND 弧带几何常量（径向轮适形推导入注释）、radialSectorAt
     * 扇区命中纯函数、metaBarButtons 常量面→按钮实例纯函数、
     * META_HULL/META_ICONS 装备舱体常量（J11 语汇/footprint 承载）。 */
    META_BAR: META_BAR,
    RADIAL_BAND: RADIAL_BAND,
    radialSectorAt: radialSectorAt,
    metaBarButtons: metaBarButtons,
    META_HULL: META_HULL,
    META_ICONS: META_ICONS,
    /* 现场铭牌防遮挡求解公开面（diag_field_plate 机械锚与绘制共用同一
     * 实现，8b-db J7-J10 → da J7′-J10′+J12/J13）：FIELD_PLATE 候选槽/
     * 尺寸/leadThreshold 常量、plateLayout 求解器（状态纯函数——mode:
     * plate/chip/hidden 分级 + lead 引导线触发面）、plateOcclusion 世界域
     * 遮挡集合构造、plateViewport 可视世界域、worldToScreenRect 屏幕投影
     * 正变换（applyCameraTransform 同源）、SCREEN_BANDS 屏幕域带参考面、
     * screenOcclusion 屏幕域遮挡集合（控制面/顶栏/模态三域）——锚侧消费
     * 同一实现（D1-C1R 防线）。 */
    FIELD_PLATE: FIELD_PLATE,
    plateLayout: plateLayout,
    plateOcclusion: plateOcclusion,
    plateViewport: plateViewport,
    worldToScreenRect: worldToScreenRect,
    SCREEN_BANDS: SCREEN_BANDS,
    screenOcclusion: screenOcclusion
  };
})();
