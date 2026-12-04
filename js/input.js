/* 炮火阵地 · 输入层：键盘（持续键 + 热键）与指针（按钮点击 + 拖拽瞄准）。
 * 只把意图上报给 game（AG.Game.handle*），不直接改游戏内部状态。 */
AG.Input = (function () {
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
      if (k === 'Escape') {
        if (game.help) game.toggleHelp();
        else game.toMenu();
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
        if (k === ' ') { game.firePressed(); return; }
        if (k === 'Enter') { game.firePressed(); return; }
        if (k === 'r' || k === 'R') { game.startGame(game.mode); return; }
        if (k === '1') { game.selectWeapon(0); return; }
        if (k === '2') { game.selectWeapon(1); return; }
        if (k === '3') { game.selectWeapon(2); return; }
        if (k === '4') { game.selectWeapon(3); return; }
        if (k === '5') { game.selectWeapon(4); return; }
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

    /* —— 指针 —— */
    function toGameCoords(ev) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: (ev.clientX - rect.left) / rect.width * view.W,
        y: (ev.clientY - rect.top) / rect.height * view.H
      };
    }

    /* 人类行动方在场（pve 的 P1 回合 / 双人局的当前操作者回合）才可拖拽瞄准 */
    function humanCanAim() {
      return game.state === 'play' && game.phase === 'aim'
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

  return { init: init };
})();
