/* 炮火阵地 · 渲染层：世界（天空/地形/单位/弹丸/粒子）+ HUD + 菜单 + 胜负 + 帮助。
 * 全部程序化绘制，零素材；按钮布局由 buttons() 单一来源提供，input 命中检测共用。 */
AG.View = (function () {
  var util = AG.Util;
  var W = 1280, H = 800;

  var FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", monospace';

  /* —— 按钮 —— */
  function difficultyLabel(game) {
    var d = (typeof AG.AI !== 'undefined' && AG.AI.DIFFICULTIES)
      ? AG.AI.DIFFICULTIES[game.difficulty] : null;
    return d ? d.name : '老兵';
  }

  function menuButtons(game) {
    return [
      { id: 'diff', x: W / 2 - 150, y: 322, w: 300, h: 44, label: 'AI 难度：' + difficultyLabel(game) + ' ▸' },
      { id: 'start', x: W / 2 - 150, y: 382, w: 300, h: 52, label: '开始游戏（对抗 AI）' },
      { id: 'two', x: W / 2 - 150, y: 442, w: 300, h: 52, label: '双人热座（P1/P2 轮流）' },
      { id: 'demo', x: W / 2 - 150, y: 502, w: 300, h: 52, label: '观看 AI 演示' },
      { id: 'settings', x: W / 2 - 150, y: 562, w: 300, h: 52, label: '设 置' },
      { id: 'help', x: W / 2 - 150, y: 622, w: 300, h: 52, label: '操作说明' }
    ];
  }
  function overButtons() {
    return [
      { id: 'again', x: W / 2 - 320, y: 560, w: 300, h: 56, label: '再来一局' },
      { id: 'menu', x: W / 2 + 20, y: 560, w: 300, h: 56, label: '返回主菜单' }
    ];
  }
  function hudButtons(game) {
    return [
      { id: 'mute', x: W - 56, y: 12, w: 40, h: 40, label: game.muted ? '🔇' : '🔊' },
      { id: 'helpbtn', x: W - 104, y: 12, w: 40, h: 40, label: '?' }
    ];
  }
  /* 设置面板（主菜单与暂停态共用同一行为面）：音量/静音/难度/地形偏好/音乐 */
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
    return [
      { id: 'vol', x: W / 2 - 170, y: 268, w: 340, h: 52, label: '音量：' + Math.round(vol * 100) + '% ▸' },
      { id: 'mute', x: W / 2 - 170, y: 330, w: 340, h: 52, label: '静音：' + (game.muted ? '开' : '关') + ' ▸' },
      { id: 'diff', x: W / 2 - 170, y: 392, w: 340, h: 52, label: 'AI 难度：' + difficultyLabel(game) + ' ▸' },
      { id: 'theme', x: W / 2 - 170, y: 454, w: 340, h: 52, label: '地形偏好：' + themePrefLabel(game) + ' ▸' },
      { id: 'music', x: W / 2 - 170, y: 516, w: 340, h: 52,
        label: '音乐：' + ((typeof AG.Audio !== 'undefined' && AG.Audio.musicEnabled && AG.Audio.musicEnabled()) ? '开' : '关') + ' ▸' },
      { id: 'back', x: W / 2 - 170, y: 590, w: 340, h: 52, label: '返回' }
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
  function buttons(game) {
    if (game.state === 'menu') {
      return game.settingsOpen ? settingsButtons(game) : menuButtons(game);
    }
    if (game.state === 'gameover') return overButtons().concat(hudButtons(game));
    /* play 态：暂停面板 / 暂停中的设置面板 / 常规 HUD */
    if (game.paused) {
      return game.settingsOpen ? settingsButtons(game) : pauseButtons(game);
    }
    return hudButtons(game);
  }
  function buttonAt(game, mx, my) {
    var list = buttons(game);
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) return b;
    }
    return null;
  }

  /* —— 通用绘制小件 —— */
  function drawButton(ctx, b, hot, t) {
    var hovered = hot && hot.id === b.id;
    ctx.save();
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    var grad = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
    if (hovered) {
      grad.addColorStop(0, '#3d5a80');
      grad.addColorStop(1, '#2c4368');
    } else {
      grad.addColorStop(0, '#2b3a55');
      grad.addColorStop(1, '#1e2a40');
    }
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = hovered ? '#7fb0e8' : '#4a5d80';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = hovered ? '#ffffff' : '#d6e2f5';
    ctx.font = '600 20px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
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

  /* —— 天空与远景 —— */
  var CLOUDS = [
    { x: 140, y: 110, s: 1.3, spd: 6 },
    { x: 560, y: 180, s: 0.9, spd: 10 },
    { x: 940, y: 90, s: 1.1, spd: 8 }
  ];
  var STARS = [];
  for (var si = 0; si < 60; si++) {
    STARS.push({ x: util.rand(0, W), y: util.rand(0, 300), r: util.rand(0.5, 1.6), tw: util.rand(0, Math.PI * 2) });
  }
  var RIDGE = (function () {
    var pts = [];
    for (var x = 0; x <= W; x += 32) {
      pts.push({ x: x, y: 470 + Math.sin(x * 0.006) * 40 + Math.sin(x * 0.017 + 2) * 22 });
    }
    return pts;
  })();

  /* 天空静态部分（渐变 + 月亮 + 远山）缓存为离屏位图——每帧只需一次 blit，
   * 星星闪烁与云保持动态。 */
  var skyCache = null;
  function ensureSkyCache(ctx) {
    if (skyCache) return;
    skyCache = document.createElement('canvas');
    skyCache.width = W;
    skyCache.height = H;
    var c = skyCache.getContext('2d');
    var grad = c.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#141c33');
    grad.addColorStop(0.45, '#2b3d5f');
    grad.addColorStop(0.75, '#4d5d80');
    grad.addColorStop(1, '#8d8aa0');
    c.fillStyle = grad;
    c.fillRect(0, 0, W, H);
    /* 月亮 */
    c.fillStyle = 'rgba(240, 240, 220, 0.9)';
    c.beginPath();
    c.arc(1080, 120, 34, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(43, 61, 95, 1)';
    c.beginPath();
    c.arc(1064, 110, 30, 0, Math.PI * 2);
    c.fill();
    /* 远山剪影 */
    c.fillStyle = 'rgba(24, 32, 52, 0.55)';
    c.beginPath();
    c.moveTo(0, H);
    for (var r = 0; r < RIDGE.length; r++) c.lineTo(RIDGE[r].x, RIDGE[r].y);
    c.lineTo(W, H);
    c.closePath();
    c.fill();
  }

  function drawSky(ctx, game) {
    ensureSkyCache(ctx);
    ctx.drawImage(skyCache, 0, 0);

    /* 星（闪烁） */
    for (var i = 0; i < STARS.length; i++) {
      var s = STARS[i];
      var tw = 0.4 + 0.6 * Math.abs(Math.sin(game.time * 0.8 + s.tw));
      ctx.fillStyle = 'rgba(220, 230, 255, ' + (0.5 * tw).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    /* 云（随风缓漂） */
    var drift = 8 + game.wind * 1.6;
    for (var c = 0; c < CLOUDS.length; c++) {
      var cl = CLOUDS[c];
      var cx = ((cl.x + game.time * cl.spd + drift * game.time * 0.3) % (W + 360)) - 180;
      drawCloud(ctx, cx, cl.y, cl.s);
    }
  }

  function drawCloud(ctx, x, y, s) {
    ctx.save();
    ctx.fillStyle = 'rgba(200, 210, 235, 0.16)';
    ctx.beginPath();
    ctx.arc(x, y, 36 * s, 0, Math.PI * 2);
    ctx.arc(x + 40 * s, y + 6 * s, 28 * s, 0, Math.PI * 2);
    ctx.arc(x - 38 * s, y + 10 * s, 24 * s, 0, Math.PI * 2);
    ctx.arc(x + 8 * s, y - 16 * s, 26 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWindStreaks(ctx, game) {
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

  function drawTank(ctx, tank, terrain, isActive, game) {
    var gy = tankGroundY(tank, terrain);
    var x = tank.x, y = gy;
    var col = tank.color;

    ctx.save();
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
    /* 炮管 */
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

    /* 受击白闪 */
    if (tank.flash > 0) {
      ctx.globalAlpha = Math.min(1, tank.flash * 4);
      ctx.fillStyle = '#ffffff';
      roundRect(ctx, x - 24, y - 26, 48, 26, 6);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    /* 头顶 HP 条 + 名字 */
    var hw = 56, hp = Math.max(0, tank.hp) / tank.maxHp;
    ctx.fillStyle = 'rgba(10, 14, 22, 0.6)';
    roundRect(ctx, x - hw / 2 - 2, y - 52, hw + 4, 10, 3);
    ctx.fill();
    ctx.fillStyle = hp > 0.5 ? '#67d474' : (hp > 0.25 ? '#e8c35a' : '#e06a5a');
    roundRect(ctx, x - hw / 2, y - 50, hw * hp, 6, 2);
    ctx.fill();
    ctx.font = '600 12px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = tank.dead ? '#8a93a5' : '#e8eef8';
    ctx.fillText(tank.name, x, y - 56);

    /* 当前行动方指示箭头（上下浮动） */
    if (isActive && !tank.dead) {
      var bob = Math.sin(game.time * 5) * 4;
      ctx.fillStyle = '#ffd27d';
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 78 + bob);
      ctx.lineTo(x + 8, y - 78 + bob);
      ctx.lineTo(x, y - 68 + bob);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /* —— 弹丸与粒子 —— */
  function drawProjectiles(ctx, game) {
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
      /* 弹体发光 */
      var glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, wp.radius * 3);
      glow.addColorStop(0, wp.coreColor);
      glow.addColorStop(0.4, 'rgba(255, 200, 120, 0.35)');
      glow.addColorStop(1, 'rgba(255, 200, 120, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, wp.radius * 3, 0, Math.PI * 2);
      ctx.fill();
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
        ctx.fillStyle = '#9aa3b2';
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size * (1.6 - lt * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'debris') {
        ctx.globalAlpha = lt;
        ctx.fillStyle = '#5d4430';
        ctx.fillRect(e.x - e.size / 2, e.y - e.size / 2, e.size, e.size * 1.3);
      } else if (e.kind === 'flash') {
        ctx.globalAlpha = lt * 0.9;
        var g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.size);
        g.addColorStop(0, 'rgba(255,255,240,1)');
        g.addColorStop(0.5, 'rgba(255,200,110,0.7)');
        g.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'ring') {
        ctx.globalAlpha = lt * 0.7;
        ctx.strokeStyle = e.color + lt.toFixed(3) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size * (1 - lt) + 8, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.kind === 'text') {
        ctx.globalAlpha = Math.min(1, lt * 1.6);
        /* 飘字字号随命中等级分层（e.textSize 由反馈层写入，缺省 20=历史样式） */
        ctx.font = '700 ' + (e.textSize || 20) + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillStyle = e.color;
        ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.lineWidth = 3;
        ctx.strokeText(e.text, e.x, e.y);
        ctx.fillText(e.text, e.x, e.y);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /* —— HUD —— */
  function drawHud(ctx, game) {
    var t0 = game.tanks[0], t1 = game.tanks[1];
    ctx.save();
    /* 顶栏 */
    ctx.fillStyle = 'rgba(8, 12, 20, 0.62)';
    ctx.fillRect(0, 0, W, 64);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, 64, W, 1);

    /* 左：玩家 */
    drawHudSide(ctx, 24, t0, game, false);
    /* 右：AI */
    drawHudSide(ctx, W - 24, t1, game, true);
    /* 中：风 */
    drawWindGauge(ctx, W / 2, 32, game.wind);
    /* 回合横幅 */
    if (game.banner && game.banner.t < game.banner.dur) {
      var bt = game.banner;
      var alpha = bt.t < 0.25 ? bt.t / 0.25 : (bt.t > bt.dur - 0.3 ? (bt.dur - bt.t) / 0.3 : 1);
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.font = '700 22px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffd27d';
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 4;
      ctx.strokeText(bt.text, W / 2, 74);
      ctx.fillText(bt.text, W / 2, 74);
      ctx.globalAlpha = 1;
    }

    /* 底栏 */
    ctx.fillStyle = 'rgba(8, 12, 20, 0.62)';
    ctx.fillRect(0, H - 44, W, 44);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, H - 44, W, 1);

    var active = game.tanks[game.turn];
    ctx.textBaseline = 'middle';
    /* 左：角度/力度（当前行动方） */
    ctx.font = '600 15px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#aebbd3';
    ctx.fillText('角度', 24, H - 26);
    ctx.font = '700 20px ' + FONT;
    ctx.fillStyle = '#e8eef8';
    ctx.fillText(active.barrel.angle.toFixed(0) + '°', 70, H - 26);
    ctx.font = '600 15px ' + FONT;
    ctx.fillStyle = '#aebbd3';
    ctx.fillText('力度', 140, H - 26);
    ctx.font = '700 20px ' + FONT;
    ctx.fillStyle = '#e8eef8';
    ctx.fillText(active.barrel.power.toFixed(0), 184, H - 26);
    /* 力度条 */
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(230, H - 30, 110, 9);
    ctx.fillStyle = '#ffd27d';
    ctx.fillRect(230, H - 30, 110 * (active.barrel.power / 100), 9);

    /* 中：弹种与道具（当前行动方的存量） */
    var wpn = AG.Weapons.get(active.weaponIdx);
    ctx.textAlign = 'center';
    ctx.font = '600 15px ' + FONT;
    ctx.fillStyle = '#aebbd3';
    ctx.fillText('弹种 [1-5]', W / 2 - 130, H - 26);
    ctx.font = '700 17px ' + FONT;
    ctx.fillStyle = wpn.coreColor;
    var ammoTxt = entAmmoText(active, wpn);
    ctx.fillText(wpn.name + ' ' + ammoTxt, W / 2 + 6, H - 26);
    /* 道具存量 */
    ctx.font = '600 14px ' + FONT;
    ctx.fillStyle = '#aebbd3';
    var itemTxt = '道具 [Q/E] ' + itemsText(active);
    ctx.fillText(itemTxt, W / 2 + 148, H - 26);

    /* 右：键位提示 */
    ctx.textAlign = 'right';
    ctx.font = '500 13px ' + FONT;
    ctx.fillStyle = '#8a94a8';
    ctx.fillText('← → 角度 · ↑ ↓ 力度 · 空格/拖拽 发射 · Q/E 道具 · M 静音 · H 帮助 · R 重开 · P 暂停', W - 116, H - 26);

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

  function drawHudSide(ctx, anchorX, tank, game, rightAlign) {
    var active = game.tanks[game.turn] === tank;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = '700 16px ' + FONT;
    ctx.textAlign = rightAlign ? 'right' : 'left';
    var nameX = rightAlign ? anchorX - 96 : anchorX + 96;
    var highlight = active ? '#ffd27d' : (tank.dead ? '#8a93a5' : '#d6e2f5');
    ctx.fillStyle = highlight;
    ctx.fillText(actorHudName(game, tank), nameX, 22);
    /* HP 条 */
    var bw = 180, bx = rightAlign ? anchorX - bw : anchorX;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, bx, 36, bw, 14, 4);
    ctx.fill();
    var hp = Math.max(0, tank.hp) / tank.maxHp;
    ctx.fillStyle = tank.idx === 0 ? '#4fa3e3' : '#e06a5a';
    roundRect(ctx, bx, 36, bw * hp, 14, 4);
    ctx.fill();
    ctx.font = '600 12px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0d1219';
    ctx.fillText('HP ' + Math.max(0, Math.ceil(tank.hp)) + '/' + tank.maxHp, bx + bw / 2, 44);
    /* 行动方描边 */
    if (active) {
      ctx.strokeStyle = 'rgba(255, 210, 125, 0.9)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, bx - 3, 33, bw + 6, 20, 5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWindGauge(ctx, cx, cy, wind) {
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = '700 16px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#aebbd3';
    ctx.fillText('风', cx - 92, cy);
    var maxLen = 70;
    var len = Math.abs(wind) / 10 * maxLen;
    var dir = wind >= 0 ? 1 : -1;
    ctx.strokeStyle = Math.abs(wind) > 6 ? '#ffcf6e' : '#9fe08a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - dir * len / 2, cy);
    ctx.lineTo(cx + dir * len / 2, cy);
    ctx.stroke();
    /* 箭头 */
    ctx.beginPath();
    ctx.moveTo(cx + dir * len / 2, cy);
    ctx.lineTo(cx + dir * (len / 2 - 7), cy - 5);
    ctx.lineTo(cx + dir * (len / 2 - 7), cy + 5);
    ctx.closePath();
    ctx.fillStyle = Math.abs(wind) > 6 ? '#ffcf6e' : '#9fe08a';
    ctx.fill();
    ctx.font = '700 15px ' + FONT;
    ctx.fillStyle = '#e8eef8';
    ctx.fillText((wind > 0 ? '→ ' : wind < 0 ? '← ' : '· ') + Math.abs(wind).toFixed(1), cx + 96, cy);
    ctx.restore();
  }

  function drawHelp(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(5, 8, 14, 0.82)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd27d';
    ctx.font = '700 30px ' + FONT;
    ctx.textBaseline = 'top';
    ctx.fillText('操作说明', W / 2, 150);
    var rows = [
      ['← →  或  A D', '调整射击角度'],
      ['↑ ↓  或  W S', '调整发射力度'],
      ['1 - 5', '切换弹种（标准/重锤/集束/散射/钻地）'],
      ['Q / E', '使用道具：修复包 / 护盾（消耗本回合）'],
      ['空格 或 回车', '发射'],
      ['鼠标拖拽', '从炮台拖出方向与力度，松开发射'],
      ['P 或 Esc', '暂停 / 继续（对局中；面板在位先关面板）'],
      ['M', '静音 / 取消静音'],
      ['H', '打开 / 关闭本说明'],
      ['R', '重开一局'],
      ['Esc（菜单/胜负）', '回到主菜单']
    ];
    ctx.font = '500 17px ' + FONT;
    for (var i = 0; i < rows.length; i++) {
      var y = 196 + i * 30;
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
    ctx.fillText('弹道受重力与风力影响 — 善用高弧与侧风。提示：也可炸断敌方脚下地形。', W / 2, 548);
    ctx.fillStyle = '#ffd27d';
    ctx.fillText('双人热座：主菜单入口或 index.html?two=1，P1/P2 严格轮流操作，任一方 HP 归零判负。', W / 2, 580);
    ctx.fillText('AI 难度（新兵/老兵/精英）与音量/地形偏好/音乐在设置面板调整（自动保存）。', W / 2, 606);
    ctx.fillText('按 H 或点击任意处关闭', W / 2, 640);
    ctx.restore();
  }

  /* —— 菜单 / 胜负 —— */
  function drawMenu(ctx, game) {
    drawSky(ctx, game);
    /* 装饰地形剪影 */
    if (game.menuTerrain) {
      ctx.drawImage(game.menuTerrain.cache, 0, 0);
    }
    drawWindStreaks(ctx, game);

    ctx.save();
    ctx.textAlign = 'center';
    /* 标题 */
    var t = game.time;
    var bob = Math.sin(t * 1.2) * 6;
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 72px ' + FONT;
    var grad = ctx.createLinearGradient(0, 150, 0, 250);
    grad.addColorStop(0, '#ffd27d');
    grad.addColorStop(1, '#e8875a');
    ctx.fillStyle = grad;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 8;
    ctx.strokeText('炮 火 阵 地', W / 2, 230 + bob);
    ctx.fillText('炮 火 阵 地', W / 2, 230 + bob);
    ctx.font = '600 18px ' + FONT;
    ctx.fillStyle = '#9fb2d0';
    ctx.fillText('ARTILLERY DUEL · 重力 · 风力 · 弹坑 · 智能敌手', W / 2, 268 + bob);

    /* 按钮（设置面板打开时改画设置面板） */
    var hot = game.mouse.overButton;
    if (game.settingsOpen) {
      drawSettingsPanel(ctx, game);
    } else {
      var list = menuButtons(game);
      for (var i = 0; i < list.length; i++) {
        drawButton(ctx, list[i], hot);
      }
    }
    ctx.font = '500 14px ' + FONT;
    ctx.fillStyle = '#76839b';
    ctx.fillText('纯本地运行 · 零依赖 · 声音可按 M 静音 · 双人局可用 ?two=1 直达', W / 2, 700);
    ctx.restore();
  }

  /* —— 设置面板（主菜单 / 暂停态共用绘制面；按钮面 settingsButtons 单一来源） —— */
  function drawSettingsPanel(ctx, game) {
    ctx.save();
    ctx.fillStyle = 'rgba(5, 8, 14, 0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd27d';
    ctx.font = '700 32px ' + FONT;
    ctx.textBaseline = 'top';
    ctx.fillText('设 置', W / 2, 170);
    ctx.font = '500 14px ' + FONT;
    ctx.fillStyle = '#8a94a8';
    ctx.fillText('调整立即生效并自动保存（本机浏览器存储）', W / 2, 216);
    var hot = game.mouse.overButton;
    var list = settingsButtons(game);
    for (var i = 0; i < list.length; i++) {
      drawButton(ctx, list[i], hot);
    }
    ctx.restore();
  }

  /* —— 暂停面板（对局冻结画面之上的遮罩 + 四动作按钮） —— */
  function drawPausePanel(ctx, game) {
    ctx.save();
    ctx.fillStyle = 'rgba(5, 8, 14, 0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd27d';
    ctx.font = '900 54px ' + FONT;
    ctx.textBaseline = 'alphabetic';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 7;
    ctx.strokeText('已 暂 停', W / 2, 270);
    ctx.fillText('已 暂 停', W / 2, 270);
    ctx.font = '500 15px ' + FONT;
    ctx.fillStyle = '#aebbd3';
    ctx.fillText('P 或 Esc 继续 · 对局时间与计时器已全部冻结', W / 2, 300);
    if (game.settingsOpen) {
      drawSettingsPanel(ctx, game);
    } else {
      var hot = game.mouse.overButton;
      var list = pauseButtons(game);
      for (var i = 0; i < list.length; i++) {
        drawButton(ctx, list[i], hot);
      }
    }
    ctx.restore();
  }

  function drawGameOver(ctx, game) {
    /* 先画定格战场 */
    drawWorld(ctx, game);
    ctx.save();
    ctx.fillStyle = 'rgba(5, 8, 14, 0.55)';
    ctx.fillRect(0, 0, W, H);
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
    ctx.fillStyle = (win || demo || two) ? '#ffd27d' : '#e06a5a';
    ctx.strokeText(title, W / 2, 300);
    ctx.fillText(title, W / 2, 300);

    ctx.font = '600 20px ' + FONT;
    ctx.fillStyle = '#d6e2f5';
    var s = game.stats;
    var sub = two
      ? '历经 ' + game.round + ' 回合 · P1 发射 ' + s.shots[0] + ' 次（命中 ' + s.hits[0] + '）· P2 发射 ' + s.shots[1] + ' 次（命中 ' + s.hits[1] + '）'
      : '历经 ' + game.round + ' 回合 · 你发射 ' + s.shots[0] + ' 次（命中 ' + s.hits[0] + '）· AI 发射 ' + s.shots[1] + ' 次（命中 ' + s.hits[1] + '）';
    ctx.fillText(sub, W / 2, 350);

    if (!demo) {
      var list = overButtons();
      var hot = game.mouse.overButton;
      for (var i = 0; i < list.length; i++) {
        drawButton(ctx, list[i], hot);
      }
    }
    ctx.font = '500 14px ' + FONT;
    ctx.fillStyle = '#8a94a8';
    if (demo) ctx.fillText('演示局即将自动开始下一局…', W / 2, 660);
    ctx.restore();
  }

  /* —— 世界（对局中） —— */
  function drawWorld(ctx, game) {
    drawSky(ctx, game);
    drawWindStreaks(ctx, game);
    if (game.terrain) {
      ctx.drawImage(game.terrain.cache, 0, 0);
    }
    /* 拖拽预览轨迹 */
    if (game.preview && game.preview.samples) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 235, 180, 0.85)';
      var sm = game.preview.samples;
      for (var i = 0; i < sm.length; i++) {
        ctx.beginPath();
        ctx.arc(sm[i].x, sm[i].y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    for (var i = 0; i < game.tanks.length; i++) {
      drawTank(ctx, game.tanks[i], game.terrain, game.turn === i && game.state === 'play', game);
    }
    drawProjectiles(ctx, game);
    drawEffects(ctx, game);
    drawAimGauge(ctx, game);
  }

  /* 炮口准星短线（当前行动方是玩家时，指示发射方向；双人局双方回合均显示） */
  function drawAimGauge(ctx, game) {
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
    ctx.strokeStyle = 'rgba(255, 210, 125, 0.8)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 210, 125, 0.9)';
    ctx.beginPath();
    ctx.arc((x0 + x1) / 2, (y0 + y1) / 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function render(game, ctx) {
    ctx.save();
    /* 屏幕震动 */
    if (game.shake > 0.3) {
      ctx.translate(util.rand(-game.shake, game.shake), util.rand(-game.shake, game.shake));
    }
    if (game.state === 'menu') {
      drawMenu(ctx, game);
    } else if (game.state === 'gameover') {
      drawGameOver(ctx, game);
    } else {
      drawWorld(ctx, game);
      drawHud(ctx, game);
      if (game.paused) drawPausePanel(ctx, game); /* 冻结画面之上暂停遮罩/面板 */
    }
    ctx.restore();
    /* 帮助浮层覆盖全部状态（含菜单与对局） */
    if (game.help) drawHelp(ctx);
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
    actorHudName: actorHudName
  };
})();
