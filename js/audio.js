/* 炮火阵地 · WebAudio 合成音效（零素材、惰性初始化、可静音）
 * AudioContext 只在首次用户手势时创建；headless / 无手势环境绝不触碰，
 * 所有节点操作包裹 try/catch，任何音频故障都不允许影响游戏逻辑。 */
AG.Audio = (function () {
  var ctx = null;
  var master = null;
  var muted = false;

  function ensure() {
    if (muted) return;
    if (!ctx) {
      try {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        ctx = new Ctor();
        master = ctx.createGain();
        master.gain.value = 0.5;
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

  var api = {
    ensure: ensure,
    isMuted: function () { return muted; },
    toggleMute: function () {
      muted = !muted;
      if (!muted) ensure();
      return muted;
    },

    /* —— 具体音效 —— */
    shoot: function () {
      noise(0.18, 0.5, 1400);
      tone(180, 60, 0.22, 0.4, 'triangle');
    },
    explode: function (big) {
      var s = big ? 1.4 : 1;
      noise(0.55 * s, 0.75, 900);
      tone(110, 32, 0.5 * s, 0.5, 'sine');
      tone(240, 60, 0.18, 0.25, 'square');
    },
    hitTank: function () {
      tone(900, 500, 0.12, 0.35, 'square');
      tone(1300, 800, 0.08, 0.2, 'sine', 0.04);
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
