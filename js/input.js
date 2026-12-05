/* 炮火阵地 · 输入层：键盘（持续键 + 热键）与指针（按钮点击 + 拖拽瞄准）。
 * 只把意图上报给 game（AG.Game.handle*），不直接改游戏内部状态。
 * 指针坐标换算经 gameCoordsFromRect 纯函数（letterbox 感知）——
 * 按钮命中与拖拽瞄准共用同一换算，任意视口比例下落点与所见内容一致。 */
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
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].indexOf(k) >= 0) {
        e.preventDefault();
      }
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') held.left = true;
      if (k === 'ArrowRight' || k === 'd' || k === 'D') held.right = true;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') held.up = true;
      if (k === 'ArrowDown' || k === 's' || k === 'S') held.down = true;

      if (k === 'm' || k === 'M') {
        game.toggleMute();
        return;
      }
      if (k === 'h' || k === 'H') {
        if (game.state === 'play') game.toggleHelp();
        return;
      }
      /* 暂停键：对局中 P 或 Esc 进入暂停；暂停态再按恢复。
       * Esc 优先级：帮助在位先关帮助；设置面板在位先关面板（与帮助叠加态
       * 惯例同型——面板优先、下层语义不动作）；对局态切暂停；其余回主菜单。
       * P 在任一面板在位时忽略（避免暂停态叠加设置面板时 P 恢复对局
       * 却把面板状态残留进对局态）。 */
      if (k === 'p' || k === 'P') {
        if (game.state === 'play' && !game.help && !game.settingsOpen) game.togglePause();
        return;
      }
      if (k === 'Escape') {
        if (game.help) {
          game.toggleHelp();
        } else if (game.settingsOpen) {
          game.buttonClick('back'); /* 面板在位先关面板（与按钮面同一行为面） */
        } else if (game.state === 'play') {
          game.togglePause();
        } else {
          game.toMenu();
        }
        return;
      }
      if (game.state === 'menu') {
        if (k === ' ' || k === 'Enter') game.startGame(false);
        return;
      }
      if (game.state === 'gameover') {
        if (k === ' ' || k === 'Enter') game.startGame(game.mode);
        return;
      }
      if (game.state === 'play') {
        if (game.paused) return; /* 暂停态吞掉全部游戏键（面板按钮接管动作） */
        if (k === ' ') { game.firePressed(); return; }
        if (k === 'Enter') { game.firePressed(); return; }
        if (k === 'r' || k === 'R') { game.startGame(game.mode); return; }
        if (k === '1') { game.selectWeapon(0); return; }
        if (k === '2') { game.selectWeapon(1); return; }
        if (k === '3') { game.selectWeapon(2); return; }
        if (k === '4') { game.selectWeapon(3); return; }
        if (k === '5') { game.selectWeapon(4); return; }
        /* i2 新弹种键位（索引 5-7 = 反弹/重力/工程），与 1-5 同一漏斗 */
        if (k === '6') { game.selectWeapon(5); return; }
        if (k === '7') { game.selectWeapon(6); return; }
        if (k === '8') { game.selectWeapon(7); return; }
        /* 活局规则武器键位（索引 8/9 = 换位炮/回响炮；仅活局模式入池，
         * 缺省模式 selectWeapon 池门禁拒绝——同一漏斗） */
        if (k === '9') { game.selectWeapon(8); return; }
        if (k === '0') { game.selectWeapon(9); return; }
        if (k === 'q' || k === 'Q') { game.useItem(0); return; }
        if (k === 'e' || k === 'E') { game.useItem(1); return; }
      }
    });

    window.addEventListener('keyup', function (e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') held.left = false;
      if (k === 'ArrowRight' || k === 'd' || k === 'D') held.right = false;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') held.up = false;
      if (k === 'ArrowDown' || k === 's' || k === 'S') held.down = false;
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
      var btn = view.buttonAt(game, p.x, p.y);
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
    gameCoordsFromRect: gameCoordsFromRect
  };
})();
