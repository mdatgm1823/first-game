/* 炮火阵地 · 设置持久化（localStorage，全防御式读写）
 * 字段：volume（音量 0..1）/ muted（静音）/ difficulty（AI 难度档）/
 * theme（地形偏好：random 或主题 id）/ music（合成 BGM 开关）/
 * persona（对手人格：neutral 缺省中立或可选人格 id）/
 * trajectory（弹道预览作弊开关〔artillery-9-s1〕：缺省 false——opt-in
 * 教学工具，档案 §八张力裁决）。
 * 存储不可用（隐私模式/被禁用/抛异常/JSON 损坏/字段非法）一律静默降级
 * 默认值，绝不把异常抛出到游戏逻辑；load() 每次实际读存储（无缓存层），
 * save() 写入失败时仅放弃持久化（本会话内设置仍然生效）。 */
AG.Settings = (function () {
  var KEY = 'artillery-duel-settings-v1';

  var DEFAULTS = {
    volume: 0.5,
    muted: false,
    difficulty: 'veteran',
    theme: 'random',
    music: true,
    persona: 'neutral',
    trajectory: false
  };

  /* 音量离散档（设置面板循环按钮与机械锚共用同一序列） */
  var VOLUME_STEPS = [0, 0.25, 0.5, 0.75, 1];

  /* 合法值域（逐字段校验，非法字段落默认——防止手改存储注入坏状态） */
  var DIFFICULTY_IDS = ['rookie', 'veteran', 'elite'];
  var THEME_IDS = ['random', 'grassland', 'desert', 'snow'];
  /* 人格合法值域（与 AG.Rivals 人格表同源；加载时模块在位——表滞后
   * 也不会错：非法 id 由 DEFAULTS.persona 兜底） */
  var PERSONA_IDS = ['neutral', 'ember', 'frost', 'tomb'];

  /* 读环境存储面：任何形态的不可用（未定义/读写抛异常）返回 null */
  function storage() {
    try {
      var s = (typeof window !== 'undefined') && window.localStorage;
      if (!s || typeof s.getItem !== 'function' || typeof s.setItem !== 'function') return null;
      return s;
    } catch (e) {
      return null;
    }
  }

  function normalize(out, raw) {
    var v = raw && typeof raw === 'object' ? raw : {};
    out.volume = (typeof v.volume === 'number' && isFinite(v.volume) && v.volume >= 0 && v.volume <= 1)
      ? v.volume : DEFAULTS.volume;
    out.muted = (typeof v.muted === 'boolean') ? v.muted : DEFAULTS.muted;
    out.difficulty = (DIFFICULTY_IDS.indexOf(v.difficulty) >= 0) ? v.difficulty : DEFAULTS.difficulty;
    out.theme = (THEME_IDS.indexOf(v.theme) >= 0) ? v.theme : DEFAULTS.theme;
    out.music = (typeof v.music === 'boolean') ? v.music : DEFAULTS.music;
    out.persona = (PERSONA_IDS.indexOf(v.persona) >= 0) ? v.persona : DEFAULTS.persona;
    out.trajectory = (typeof v.trajectory === 'boolean') ? v.trajectory : DEFAULTS.trajectory;
    return out;
  }

  /* 读取：默认值打底 → 存储覆盖。全程 try/catch，永不抛出。 */
  function load() {
    var out = {};
    normalize(out, null);
    var s = storage();
    if (!s) return out;
    try {
      var text = s.getItem(KEY);
      if (!text) return out;
      var raw = JSON.parse(text);
      normalize(out, raw);
    } catch (e) { /* JSON 损坏/读取异常：保持默认 */ }
    return out;
  }

  /* 合并写入：patch 与当前存储值合并后整体持久化。写失败静默（返回 false）。 */
  function save(patch) {
    var merged = {};
    var current = load();
    for (var k in current) merged[k] = current[k];
    var p = patch && typeof patch === 'object' ? patch : {};
    for (var k2 in p) merged[k2] = p[k2];
    normalize(merged, merged); /* 写入前同样过合法值域校验 */
    var s = storage();
    if (!s) return false;
    try {
      s.setItem(KEY, JSON.stringify(merged));
      return true;
    } catch (e) {
      return false;
    }
  }

  function defaults() {
    var out = {};
    normalize(out, null);
    return out;
  }

  return {
    KEY: KEY,
    DEFAULTS: DEFAULTS,
    VOLUME_STEPS: VOLUME_STEPS,
    DIFFICULTY_IDS: DIFFICULTY_IDS,
    THEME_IDS: THEME_IDS,
    PERSONA_IDS: PERSONA_IDS,
    load: load,
    save: save,
    defaults: defaults
  };
})();
