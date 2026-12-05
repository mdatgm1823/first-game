/* 炮火阵地 · 输入层：意图动作注册表（两层结构）+ 键盘/指针模态绑定。
 *
 * 两层结构（d2：输入动作一等抽象）：
 *   第一层 ACTIONS = 意图动作 → 模态绑定声明（keyboard/touch 各 ≥1，
 *     即每个动作 ≥2 模态可达——diag_touch_reach 锚消费并对照执行层）；
 *   第二层 = 模态绑定执行：键盘经 HOLD_BINDS/TAP_BINDS 查表分发（键位
 *     行为与历史逐字等价——diag_input_keys 全锚为等价性证明），触控经
 *     META_BAR 按钮面（view.buttonAt）+ 径向弧带（view.radialSectorAt）
 *     分发到同一 game 漏斗。
 * 只把意图上报给 game（公开动作漏斗），不直接改游戏内部状态。
 * 指针坐标换算经 gameCoordsFromRect 纯函数（letterbox 感知）——
 * 按钮命中与拖拽瞄准共用同一换算，任意视口比例下落点与所见内容一致。
 * J5 安全区：env(safe-area-inset) 经 CSS 自定义属性桥读取、经
 * safeAreaCanvasCoords 纯函数换算进画布坐标系（几何判据消费面）。 */
AG.Input = (function () {
  /* —— letterbox 感知指针换算（纯函数，公开面：机械锚与指针路径共用） ——
   * 画布以 CSS object-fit: contain 绘制：内容按 1280:800 比例最大化并居中于
   * 元素矩形内，两侧/上下留 letterbox。按该语义计算内容实际绘制子矩形
   * contentRect，再把客户端坐标线性映射到游戏坐标；落在 letterbox 区的
   * 坐标钳制到内容边缘（游戏 x∈[0,1280] / y∈[0,800]）。
   * 16:10 视口（内容铺满元素）映射恒等，行为与历史一致。 */
  function gameCoordsFromRect(rect, clientX, clientY) {
    var VW = AG.View.W, VH = AG.View.H;
    var rw = (rect && rect.width) || VW;
    var rh = (rect && rect.height) || VH;
    var left = (rect && rect.left) || 0;
    var top = (rect && rect.top) || 0;
    /* contain：min 缩放比，内容子矩形居中 */
    var scale = Math.min(rw / VW, rh / VH);
    var cw = VW * scale;
    var ch = VH * scale;
    var ox = left + (rw - cw) / 2;
    var oy = top + (rh - ch) / 2;
    /* 线性映射 + letterbox 钳制到内容边缘 */
    var gx = AG.Util.clamp((clientX - ox) / scale, 0, VW);
    var gy = AG.Util.clamp((clientY - oy) / scale, 0, VH);
    return { x: gx, y: gy };
  }

  /* —— J5 安全区换算（纯函数，公开面：diag_touch_reach 锚与运行时共用） ——
   * env(safe-area-inset-*) 是 CSS px（宿主视口坐标系）；contain 系数
   * scale = min(VW/1280, VH/800) 下画布 px = CSS px ÷ scale。
   * 最差支持档（横屏 CSS 高 360 → scale=0.45）：底部 inset 21 CSS px
   * （home indicator）→ 46.7 画布px、左右 inset 47 CSS px（刘海）→
   * 104.4 画布px——META_BAR / RADIAL_BAND 注册面几何均落在危险区内界
   * 之上（J5 判据：交互件不进入换算后的危险区）。 */
  function safeAreaCanvasCoords(cssInsets, rect) {
    var VW = AG.View.W, VH = AG.View.H;
    var rw = (rect && rect.width) || VW;
    var rh = (rect && rect.height) || VH;
    var scale = Math.min(rw / VW, rh / VH);
    function cv(v) {
      var n = typeof v === 'number' && isFinite(v) ? v : 0;
      return n / scale;
    }
    return {
      top: cv(cssInsets && cssInsets.top),
      bottom: cv(cssInsets && cssInsets.bottom),
      left: cv(cssInsets && cssInsets.left),
      right: cv(cssInsets && cssInsets.right)
    };
  }

  /* 运行时读取桥：env() 经 CSS 自定义属性桥暴露（index.html :root 定义
   * --sai-*；宿主不支持 env 时 fallback 0px=无危险区）。读取失败/非数
   * 值一律 0——file:// 直开与 stub 环境行为一致。 */
  function readSafeAreaInsetsCss() {
    var zero = { top: 0, bottom: 0, left: 0, right: 0 };
    try {
      if (typeof document === 'undefined' || !document.documentElement) return zero;
      var cs = (typeof window !== 'undefined' && window.getComputedStyle)
        ? window.getComputedStyle(document.documentElement) : null;
      if (!cs || !cs.getPropertyValue) return zero;
      function px(name) {
        var v = parseFloat(cs.getPropertyValue(name));
        return isNaN(v) ? 0 : v;
      }
      return {
        top: px('--sai-top'),
        bottom: px('--sai-bottom'),
        left: px('--sai-left'),
        right: px('--sai-right')
      };
    } catch (err) {
      return zero;
    }
  }

  /* ================================================================
   * 第一层：意图动作注册表（动作一等抽象；模态绑定是第二层声明的落点）
   * 漏斗入口 = game 公开动作面；keyboard/touch 绑定各 ≥1 → 每动作
   * ≥2 模态可达（diag_touch_reach T1 断言注册面完整性 + 漏斗全覆盖，
   * T2 断言 keyboard 绑定与执行层逐键一致）。
   * 域声明：判据域=对局漏斗动作（本表）；菜单/面板 UI 按钮动作的指针
   * 路径天然覆盖触控（pointer 事件同源），其键盘绑定以 menuStart/
   * backOrMenu 条目如实声明（开局/返回是全漏斗动作）。
   * ================================================================ */
  var ACTIONS = {
    aimAdjust: {
      label: '瞄准调整（角度+力度）',
      funnel: ['adjustAngle', 'adjustPower', 'aimDrag'],
      keyboard: ['hold:ArrowLeft/ArrowRight/a/d→adjustAngle', 'hold:ArrowUp/ArrowDown/w/s→adjustPower'],
      touch: ['drag.aim（拖拽瞄准=角度+力度同步，松手转发射）']
    },
    fire: {
      label: '发射',
      funnel: ['firePressed', 'releaseDrag'],
      keyboard: ['Space', 'Enter'],
      touch: ['drag.release（拖拽松手=拖拽发射）']
    },
    selectWeapon: {
      label: '选择弹种',
      funnel: ['selectWeapon'],
      keyboard: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
      touch: ['radial.weapon（META_BAR 弹种钮→径向弧带扇区点选）']
    },
    useItem: {
      label: '使用道具',
      funnel: ['useItem'],
      keyboard: ['q', 'e'],
      touch: ['radial.item（META_BAR 道具钮→径向弧带扇区点选）']
    },
    togglePause: {
      label: '暂停/继续',
      funnel: ['togglePause'],
      keyboard: ['p', 'Escape'],
      touch: ['meta.pause（META_BAR 暂停钮）']
    },
    toggleMute: {
      label: '静音切换',
      funnel: ['toggleMute'],
      keyboard: ['m'],
      touch: ['meta.mute（META_BAR 声音钮）', 'hud.mute（顶部小钮·热区外既有件）']
    },
    toggleHelp: {
      label: '帮助开关',
      funnel: ['toggleHelp'],
      keyboard: ['h'],
      touch: ['meta.help（META_BAR 帮助钮）', 'hud.helpbtn（顶部小钮·热区外既有件）']
    },
    restart: {
      label: '重开一局',
      funnel: ['startGame'],
      keyboard: ['r'],
      touch: ['meta.restart（META_BAR 重开钮）']
    },
    menuStart: {
      label: '开局/再来一局',
      funnel: ['startGame'],
      keyboard: ['Space', 'Enter'],
      touch: ['menu.start/timed/two/wild/demo（主菜单按钮）', 'over.again（胜负面再来一局）']
    },
    backOrMenu: {
      label: '返回/回主菜单',
      funnel: ['toMenu', 'buttonClick'],
      keyboard: ['Escape'],
      touch: ['panel.back（设置面板返回）', 'pause.pausemenu（暂停面板回主菜单）', 'over.menu（胜负面返回主菜单）']
    }
  };

  /* ================================================================
   * 第二层 A：键盘模态绑定（查表执行；键位行为与历史逐字等价）
   * HOLD_BINDS=持续键（held 状态机，_pollHeld 消费）；TAP_BINDS=分立键
   * （按序匹配第一条 keys 含键且 when 成立者，dispatch 到 game 漏斗）。
   * when 谓词表承载历史分支条件（暂停态吞全部游戏键 = playLive 不成立）。
   * ================================================================ */
  var HOLD_BINDS = [
    { keys: ['ArrowLeft', 'a', 'A'], side: 'left' },
    { keys: ['ArrowRight', 'd', 'D'], side: 'right' },
    { keys: ['ArrowUp', 'w', 'W'], side: 'up' },
    { keys: ['ArrowDown', 's', 'S'], side: 'down' }
  ];

  var WHEN = {
    playState: function (g) { return g.state === 'play'; },
    /* P 键的历史分支：任一面板在位时忽略（帮助/设置面板优先、下层语义不动作） */
    playClean: function (g) { return g.state === 'play' && !g.help && !g.settingsOpen; },
    playLive: function (g) { return g.state === 'play' && !g.paused; },
    menuState: function (g) { return g.state === 'menu'; },
    gameoverState: function (g) { return g.state === 'gameover'; }
  };

  var TAP_BINDS = [
    { keys: ['m', 'M'], action: 'toggleMute' },
    { keys: ['h', 'H'], action: 'toggleHelp', when: 'playState' },
    { keys: ['p', 'P'], action: 'togglePause', when: 'playClean' },
    { keys: ['Escape'], special: 'escapeChain' },
    { keys: [' ', 'Enter'], action: 'startGame', args: [false], when: 'menuState' },
    { keys: [' ', 'Enter'], action: 'startGame', argsFn: function (g) { return [g.mode]; }, when: 'gameoverState' },
    { keys: [' ', 'Enter'], action: 'firePressed', when: 'playLive' },
    { keys: ['r', 'R'], action: 'startGame', argsFn: function (g) { return [g.mode]; }, when: 'playLive' },
    { keys: ['1'], action: 'selectWeapon', args: [0], when: 'playLive' },
    { keys: ['2'], action: 'selectWeapon', args: [1], when: 'playLive' },
    { keys: ['3'], action: 'selectWeapon', args: [2], when: 'playLive' },
    { keys: ['4'], action: 'selectWeapon', args: [3], when: 'playLive' },
    { keys: ['5'], action: 'selectWeapon', args: [4], when: 'playLive' },
    { keys: ['6'], action: 'selectWeapon', args: [5], when: 'playLive' },
    { keys: ['7'], action: 'selectWeapon', args: [6], when: 'playLive' },
    { keys: ['8'], action: 'selectWeapon', args: [7], when: 'playLive' },
    /* 活局规则武器键位（索引 8/9 = 换位炮/回响炮；仅活局模式入池，
     * 缺省模式 selectWeapon 池门禁拒绝——同一漏斗） */
    { keys: ['9'], action: 'selectWeapon', args: [8], when: 'playLive' },
    { keys: ['0'], action: 'selectWeapon', args: [9], when: 'playLive' },
    { keys: ['q', 'Q'], action: 'useItem', args: [0], when: 'playLive' },
    { keys: ['e', 'E'], action: 'useItem', args: [1], when: 'playLive' }
  ];

  /* Escape 链（历史分支逐字保留）：帮助在位先关帮助；设置面板在位先关
   * 面板（与帮助叠加态惯例同型——面板优先、下层语义不动作）；对局态切
   * 暂停；其余回主菜单。 */
  function escapeChain(game) {
    if (game.help) {
      game.toggleHelp();
    } else if (game.settingsOpen) {
      game.buttonClick('back'); /* 面板在位先关面板（与按钮面同一行为面） */
    } else if (game.state === 'play') {
      game.togglePause();
    } else {
      game.toMenu();
    }
  }

  function dispatchBind(game, b) {
    if (b.special === 'escapeChain') {
      escapeChain(game);
      return;
    }
    var f = game[b.action];
    if (typeof f !== 'function') return;
    var args = b.argsFn ? b.argsFn(game) : (b.args || []);
    f.apply(game, args);
  }

  /* 需要阻止宿主默认行为的键（页面滚动/快速检索框等） */
  var PREVENT_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '];

  function init(game, canvas) {
    var view = AG.View;
    var held = { left: false, right: false, up: false, down: false };

    /* 首次手势 → 唤醒音频 */
    function gesture() {
      AG.Audio.ensure();
    }
    window.addEventListener('pointerdown', gesture);
    window.addEventListener('keydown', gesture);

    window.addEventListener('keydown', function (e) {
      var k = e.key;
      var i;
      if (PREVENT_KEYS.indexOf(k) >= 0) {
        e.preventDefault();
      }
      for (i = 0; i < HOLD_BINDS.length; i++) {
        if (HOLD_BINDS[i].keys.indexOf(k) >= 0) held[HOLD_BINDS[i].side] = true;
      }
      for (i = 0; i < TAP_BINDS.length; i++) {
        var b = TAP_BINDS[i];
        if (b.keys.indexOf(k) < 0) continue;
        if (b.when && !WHEN[b.when](game)) continue;
        dispatchBind(game, b);
        return;
      }
    });

    window.addEventListener('keyup', function (e) {
      var k = e.key;
      for (var i = 0; i < HOLD_BINDS.length; i++) {
        if (HOLD_BINDS[i].keys.indexOf(k) >= 0) held[HOLD_BINDS[i].side] = false;
      }
    });

    game._pollHeld = function (dt) {
      var step = 0;
      var rate = 1;
      if (held.left) step -= 1;
      if (held.right) step += 1;
      if (step !== 0) game.adjustAngle(step * 46 * dt * rate);
      step = 0;
      if (held.up) step += 1;
      if (held.down) step -= 1;
      if (step !== 0) game.adjustPower(step * 42 * dt * rate);
    };

    /* —— 指针（换算共用 gameCoordsFromRect：按钮命中与拖拽瞄准同一落点面） —— */
    function toGameCoords(ev) {
      var rect = canvas.getBoundingClientRect();
      return gameCoordsFromRect(rect, ev.clientX, ev.clientY);
    }

    /* 人类行动方在场（pve 的 P1 回合 / 双人局的当前操作者回合）才可拖拽瞄准 */
    function humanCanAim() {
      return game.state === 'play' && game.phase === 'aim' && !game.paused
        && typeof game.activeActor === 'function'
        && game.activeActor() !== null;
    }

    canvas.addEventListener('pointermove', function (ev) {
      var p = toGameCoords(ev);
      game.mouse.x = p.x;
      game.mouse.y = p.y;
      if (game.drag && humanCanAim()) {
        game.aimDrag(p.x, p.y);
      } else {
        game.mouse.overButton = view.buttonAt(game, p.x, p.y);
      }
    });

    canvas.addEventListener('pointerdown', function (ev) {
      var p = toGameCoords(ev);
      game.mouse.x = p.x;
      game.mouse.y = p.y;
      /* 触控径向弧带优先（展开态）：扇区命中 → 点选执行对应漏斗；
       * 弧带外点击 → 收起并继续既有分发链（同一次手势可关轮+拖拽瞄准
       * ——展开面不构成任何其它动作的屏障）。 */
      var sec = view.radialSectorAt(game, p.x, p.y);
      if (sec) {
        game.radialPick(sec.idx);
        return;
      }
      var fh = game.fieldHud;
      var openBtn = null;
      if (fh && fh.radial && fh.radial.open) {
        /* 弧带展开态：同款钮（当前展开弧带的 META_BAR 钮，label 实时换算
         * 为「收起」）的本次点击语义=收起——直接关闭并终止分发。不得先
         * closeRadial 再 buttonClick→openRadial：后者 toggle 分支以
         * radial.open===true 为前置，先关轮把前置破坏成恒 false，净效果
         * 变「重新展开+渐入重播」——label 承诺的收起在唯一真实触控路径
         * 上脱钩（第 2 轮 C1 判例）。异款钮/暂停等先关轮再分发（切面/
         * 面板语义），弧带外空白关轮后落入既有链（T3.13 同一次手势关轮
         * +拖拽）。 */
        openBtn = view.buttonAt(game, p.x, p.y);
        if (openBtn && ((openBtn.id === 'meta.wheel' && fh.radial.kind === 'weapon')
          || (openBtn.id === 'meta.item' && fh.radial.kind === 'item'))) {
          game.closeRadial();
          return;
        }
        game.closeRadial();
      }
      var btn = openBtn || view.buttonAt(game, p.x, p.y);
      if (btn) {
        game.buttonClick(btn.id);
        return;
      }
      if (game.help) {
        game.toggleHelp();
        return;
      }
      if (humanCanAim()) {
        game.drag = true;
        game.aimDrag(p.x, p.y);
      }
    });

    window.addEventListener('pointerup', function (ev) {
      if (game.drag) {
        game.drag = false;
        game.releaseDrag();
      }
    });

    /* 阻止双击选区 */
    canvas.addEventListener('dblclick', function (e) { e.preventDefault(); });
  }

  return {
    init: init,
    gameCoordsFromRect: gameCoordsFromRect,
    safeAreaCanvasCoords: safeAreaCanvasCoords,
    readSafeAreaInsetsCss: readSafeAreaInsetsCss,
    /* 两层注册表公开面（diag_touch_reach 机械锚消费）：
     * ACTIONS=意图动作注册表（第一层）、HOLD_BINDS/TAP_BINDS/WHEN=
     * 键盘模态绑定执行表（第二层）。 */
    ACTIONS: ACTIONS,
    HOLD_BINDS: HOLD_BINDS,
    TAP_BINDS: TAP_BINDS,
    WHEN: WHEN
  };
})();
