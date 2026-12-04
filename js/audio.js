/* 炮火阵地 · WebAudio 合成音效（零素材、惰性初始化、可静音、音量可调）
 * AudioContext 只在首次用户手势时创建；headless / 无手势环境绝不触碰，
 * 所有节点操作包裹 try/catch，任何音频故障都不允许影响游戏逻辑。
 * i2 分层面：
 *   - 爆炸三层：低频冲击层（<80Hz，仅威力档出现）+ 噪声碎裂层（随威力增强）
 *     + 可选回声尾（威力档）；威力参数 level（1=小档 / 1.4=大档，兼容布尔签名）。
 *   - 环境风声：循环噪声 + 带通，增益与滤波频率随风力强度单调调制。
 *   - 合成 BGM：菜单 / 对局两套程序化音序（每帧 tick 推进相位调度音符，
 *     挂在游戏固定步长时钟路径上——暂停冻结时调度随之停走）。
 *   - 命中音高随等级分层（graze/near/direct/kill 单调上行）。 */
AG.Audio = (function () {
  var ctx = null;
  var master = null;
  var muted = false;
  var volume = 0.5;        // 生效音量（master 未创建时为待生效值，ensure 时套用）
  var musicOn = true;
  var amb = null;          // 风声环境层 {src, filter, gain}
  var music = { state: null, phase: 0, step: 0 };

  function ensure() {
    if (muted) return;
    if (!ctx) {
      try {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        ctx = new Ctor();
        master = ctx.createGain();
        master.gain.value = volume;
        master.connect(ctx.destination);
      } catch (e) {
        ctx = null;
        master = null;
        return;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      try {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () { /* 无手势被拒，忽略 */ });
      } catch (e) { /* 忽略 */ }
    }
  }

  function ready() {
    return !muted && ctx && master;
  }

  /* 单音：type 波形、扫频 f0→f1、时长 dur、音量 vol */
  function tone(f0, f1, dur, vol, type, delay) {
    if (!ready()) return;
    try {
      var t0 = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, f0), t0);
      if (f1 && f1 !== f0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      }
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (e) { /* 音频故障不影响游戏 */ }
  }

  /* 噪声爆发：低通滤波 + 衰减包络（爆炸 / 发射的质感来源） */
  function noise(dur, vol, cutoff, delay) {
    if (!ready()) return;
    try {
      var t0 = ctx.currentTime + (delay || 0);
      var n = Math.max(1, Math.floor(ctx.sampleRate * dur));
      var buf = ctx.createBuffer(1, n, ctx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < n; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / n);
      }
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(cutoff, t0);
      filt.frequency.exponentialRampToValueAtTime(Math.max(40, cutoff * 0.25), t0 + dur);
      var g = ctx.createGain();
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filt);
      filt.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    } catch (e) { /* 忽略 */ }
  }

  /* —— 音量 / 静音 / 音乐开关（设置面板与持久化共用面） —— */
  function clampVolume(v) {
    if (typeof v !== 'number' || !isFinite(v)) return volume;
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }
  function setVolume(v) {
    volume = clampVolume(v);
    if (master) {
      try { master.gain.value = volume; } catch (e) { /* 忽略 */ }
    }
    return volume;
  }
  function setMuted(m) {
    muted = !!m;
    if (!muted) ensure();
  }
  function setMusic(on) {
    musicOn = !!on;
    if (!musicOn) {
      music.state = null; /* 关闭即放弃当前音序相位，重开后从头起 */
    }
  }

  /* —— 合成 BGM（菜单 / 对局两套音序；调度挂在游戏固定步长时钟上：
   * 每帧 tick 推进相位、到拍即调度一个短音——暂停冻结时游戏 update 短路、
   * tickMusic 不被调用，BGM 自然停走；静音 / 无手势时零节点创建。） —— */
  var MUSIC_PATTERNS = {
    menu: [220.0, 277.18, 329.63, 415.30, 329.63, 277.18], /* 明亮琶音 */
    play: [174.61, 220.0, 261.63, 220.0, 207.65, 174.61]   /* 低沉推进 */
  };
  function tickMusic(stateName, dt) {
    if (!ready() || !musicOn) return;
    var pat = MUSIC_PATTERNS[stateName];
    if (!pat) return;
    try {
      if (music.state !== stateName) {
        music.state = stateName;
        music.phase = 0;
        music.step = 0;
      }
      music.phase += dt;
      var beat = stateName === 'menu' ? 0.42 : 0.5;
      while (music.phase >= beat) {
        music.phase -= beat;
        var f = pat[music.step % pat.length];
        music.step += 1;
        tone(f, f, beat * 1.7, stateName === 'menu' ? 0.05 : 0.04, 'triangle');
      }
    } catch (e) { /* 忽略 */ }
  }

  /* —— 环境风声：循环噪声 + 带通；增益与滤波频率随风力强度（0..1）单调调制 —— */
  function updateWind(wind) {
    if (!ready()) return;
    try {
      if (!amb) {
        var n = Math.max(1, Math.floor(ctx.sampleRate * 2));
        var buf = ctx.createBuffer(1, n, ctx.sampleRate);
        var data = buf.getChannelData(0);
        for (var i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
        var src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        var filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 320;
        filt.Q.value = 0.8;
        var g = ctx.createGain();
        g.gain.value = 0;
        src.connect(filt);
        filt.connect(g);
        g.connect(master);
        src.start(0);
        amb = { src: src, filter: filt, gain: g };
      }
      var strength = Math.min(1, Math.abs(wind) / 10); /* 0..1 单调 */
      amb.gain.gain.value = 0.015 + strength * 0.085;
      amb.filter.frequency.value = 320 + strength * 780;
    } catch (e) { /* 忽略 */ }
  }

  /* —— 命中音高分层：graze/near/direct/kill 单调上行（缺省 near=历史基线） —— */
  var HIT_PITCH = { graze: 700, near: 900, direct: 1120, kill: 1380 };
  function hitPitch(level) {
    return HIT_PITCH[HIT_PITCH[level] !== undefined ? level : 'near'];
  }

  var api = {
    ensure: ensure,
    isMuted: function () { return muted; },
    toggleMute: function () {
      muted = !muted;
      if (!muted) ensure();
      return muted;
    },
    setMuted: setMuted,
    setVolume: setVolume,
    volume: function () { return volume; },
    setMusic: setMusic,
    musicEnabled: function () { return musicOn; },
    updateWind: updateWind,
    tickMusic: tickMusic,

    /* —— 具体音效 —— */
    shoot: function () {
      noise(0.18, 0.5, 1400);
      tone(180, 60, 0.22, 0.4, 'triangle');
    },
    /* 爆炸分层：level=威力（1=小档 / 1.4=大档，兼容旧布尔签名）。
     * 低频冲击层（58Hz→24Hz，<80Hz）仅威力档出现；噪声碎裂层
     * cutoff/vol 随威力增强；威力档附回声尾。 */
    explode: function (power) {
      var lvl = power === true ? 1.4 : (power === false || power === undefined || typeof power !== 'number') ? 1 : power;
      /* 碎裂层（噪声）：cutoff 与音量随威力增强 */
      noise(0.55 * lvl, 0.45 + 0.25 * lvl, 620 + 320 * lvl);
      /* 中低频体（历史双层保持） */
      tone(110, 32, 0.5 * lvl, 0.5, 'sine');
      tone(240, 60, 0.18, 0.25, 'square');
      /* 低频冲击层：仅威力档（<80Hz 起振） */
      if (lvl >= 1.2) {
        tone(58, 24, 0.8, 0.65, 'sine');
        /* 回声尾：延迟重播的低音量碎裂 */
        noise(0.5, 0.16, 420, 0.28);
      }
    },
    hitTank: function (level) {
      var f = hitPitch(level);
      tone(f, f * 0.55, 0.12, 0.35, 'square');
      tone(f * 1.44, f * 0.9, 0.08, 0.2, 'sine', 0.04);
    },
    move: function () {
      tone(340, 340, 0.03, 0.08, 'square');
    },
    click: function () {
      tone(660, 440, 0.06, 0.18, 'square');
    },
    weaponSwitch: function () {
      tone(420, 640, 0.09, 0.16, 'triangle');
    },
    turnChange: function () {
      tone(300, 450, 0.14, 0.15, 'sine');
    },
    victory: function () {
      var seq = [392, 523, 659, 784];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], seq[i], 0.28, 0.3, 'triangle', i * 0.16);
      }
    },
    defeat: function () {
      var seq = [392, 330, 262, 196];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], seq[i] * 0.97, 0.32, 0.3, 'triangle', i * 0.18);
      }
    }
  };

  return api;
})();
