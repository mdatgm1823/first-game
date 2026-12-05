/* 炮火阵地 · 对手人格系统「宿敌登场 THE RIVAL」（暮光军语命名纪律表见本表头
 * 与 docs/design/artillery-4-audio-narrative.md §四.③）：
 * 人格 = 风格层（行为偏移选项面 × 反应台词 × 身份），难度 = 精度层
 * （js/ai.js DIFFICULTIES 误差注入参数逐字不变）——两层正交不混义。
 *
 * —— 命名纪律表（军衔 × 代号，暮光军语：军衔词取现实军制、代号取暮光
 *    世界观意象；难度层沿用既有军衔名「新兵/老兵/精英」不动） ——
 *   上尉 · 烬桥  （ember）   桥与火的意象；激进重锤偏好
 *   中尉 · 霜刃  （frost）   霜与刀的意象；风系弹幕偏好
 *   少校 · 静墓  （tomb）    墓与工事的意象；压制与工事偏好
 *   中立缺省（neutral）：无军衔无代号（零偏移零台词）——未建档的对手
 *   不被拟人化是纪律的一部分：沉默的误差函数就是中立人格的全部。
 * 变奏与台词语气同按暮光军语生成（audio.js 头注释；短句、无线电口吻、
 * 克制幽默）。
 *
 * 结构纪律：
 *   - 本模块不在 diag_ai_stats / diag_difficulty 的加载面上；AG.AI.plan
 *     经「第 5 参缺省 + AG.Rivals 存在性检查」双重中立防线——AI 离线统计
 *     与缺省对局路径在本模块缺位时结构上不可波及（windMul/gravity 先例）。
 *   - 台词与偏移确定性：事件 + 局内计数器驱动（game.radioState），禁
 *     Math.random 驱动台词选择与策略偏移——同事件序同台词序机械可判。
 *   - 人格偏移仅在 pve / timed / wild（pve 规则叠加）局生效；demo / two
 *     恒中立（activeDifficulty 的 mode 语义同款）。
 *   - 静音 / 无手势 / 音频异常不影响台词文本面：radio 横幅是纯文本状态面
 *     （AG.Game 固定步长时钟逻辑步推进），blip 是可选听觉面。 */
AG.Rivals = (function () {
  var util = AG.Util;

  /* —— 人格表（≥3 可选 + 缺省中立；每人格三类字段：身份 / 行为偏移 / 台词表） ——
   * weaponMul：AG.AI.pickWeapon 各弹种触发概率乘数（缺省表 = 零偏移 =
   *   既有行为逐位一致；仅对既有概率门槛做乘法，clamp ≤ 0.95 防恒真）；
   * itemUse：道具倾向 { kind: 'repair'|'shield', ratio }（HP 占比 ≤ ratio
   *   且每局一次时 plan 输出道具决策；无 itemUse 字段 = 无倾向，恒 null）；
   * blipRatio：radio blip 音高比（blip 频率 = AG.Audio.MOTIF[0] × blipRatio
   *   ——对手的声音是主题曲的一部分：动机材料移调，人格间可区分）。 */
  var NEUTRAL_ID = 'neutral';
  var PERSONAS = {
    ember: {
      id: 'ember',
      rank: '上尉', code: '烬桥',
      motto: '桥烧起来了，仗就好打了。',
      weaponMul: { 1: 2.2, 4: 1.2, 5: 0.5, 7: 0.3 },
      itemUse: null, /* 激进人格无道具倾向：进攻是最好的防守 */
      blipRatio: 1.0, /* 220.00（动机基频原位） */
      lines: {
        greet: [
          '烬桥就位。桥烧起来，仗就好打了。',
          '无线电确认：目标在射程里等着。',
          '开局一炮定调——听我的。'
        ],
        hit: [
          '看见了？这就是宣言。',
          '命中。下一发更暖。',
          '记录在案：敌方冒烟。'
        ],
        miss: [
          '风抢了我的弹。',
          '偏差修正中——下一轮补上。',
          '落点偏了，热身而已。'
        ],
        crit: [
          '好炮法。记下了。',
          '……打得漂亮，我会还回来。',
          '装甲在叫，我还在。'
        ],
        desperate: [
          '弹架见底，桥快烧完了。',
          '最后一次齐射——都听我口令。',
          '别以为冒烟就是赢。'
        ],
        taunt: [
          '桥烧完了，戏也散了。',
          '下回带够弹药再来。',
          '烬桥谢幕——你该鼓掌。'
        ],
        concede: [
          '……撤。桥留给你了。',
          '这一炮算你的。',
          '记住了，下次我先开火。'
        ]
      }
    },
    frost: {
      id: 'frost',
      rank: '中尉', code: '霜刃',
      motto: '风是我的炮队。',
      weaponMul: { 2: 1.9, 5: 1.7, 3: 1.3, 4: 0.4, 7: 0.5 },
      itemUse: { kind: 'shield', ratio: 0.6 }, /* 六成血即上盾（每局一次） */
      blipRatio: 1.498307, /* 329.63（动机基频上移纯五度：2^(7/12)） */
      lines: {
        greet: [
          '霜刃上线。风是我的炮队。',
          '读好风再开炮——我先读完了。',
          '频道已接通，保持安静。'
        ],
        hit: [
          '风替我瞄准。',
          '中弹点很干净，谢谢。',
          '命中确认，风没说谎。'
        ],
        miss: [
          '风转向了，不是我的错。',
          '霜还没凝住——再来。',
          '偏了半度，记入修正表。'
        ],
        crit: [
          '……穿甲入骨，好胆量。',
          '霜裂了一道，人还在。',
          '记下你的弹道了。'
        ],
        desperate: [
          '霜要化了……还差一发。',
          '频道杂音变大了，都正常。',
          '刀快断了，手还稳。'
        ],
        taunt: [
          '霜收走了战场，晚安。',
          '你的引擎在结冰。',
          '风停了，仗也完了。'
        ],
        concede: [
          '霜化了……撤向下一道谷。',
          '你比风快，这一局认。',
          '频道关闭。后会有的。'
        ]
      }
    },
    tomb: {
      id: 'tomb',
      rank: '少校', code: '静墓',
      motto: '每一炮都该有个位置。',
      weaponMul: { 4: 1.9, 7: 2.4, 6: 1.2, 1: 0.7, 2: 0.4 },
      itemUse: { kind: 'repair', ratio: 0.35 }, /* 三成半血修复（每局一次） */
      blipRatio: 1.189207, /* 261.63（动机基频上移小三度：2^(3/12)） */
      lines: {
        greet: [
          '静墓就位。每一炮都该有个位置。',
          '地形即弹药——开工。',
          '无线电检查：一切按图施工。'
        ],
        hit: [
          '按图纸命中。',
          '目标入土，位置正确。',
          '命中。进度正常。'
        ],
        miss: [
          '土层比预报的厚。',
          '误差已归档，下一发修正。',
          '位置不对——重测。'
        ],
        crit: [
          '爆破记录已更新。',
          '工事裂了，图纸还在。',
          '好穿透力，写进档案。'
        ],
        desperate: [
          '图纸撑不住了……最后一道工事。',
          '弹药清单快划完了。',
          '别庆祝，土还会塌。'
        ],
        taunt: [
          '工程验收：合格——我的胜局。',
          '战场已平整完毕。',
          '静墓收工，战场归档。'
        ],
        concede: [
          '……图纸作废。撤。',
          '这一局，土站在你那边。',
          '验收未通过。下局重来。'
        ]
      }
    }
  };
  var PERSONA_ORDER = ['ember', 'frost', 'tomb'];
  var RADIO_CATEGORIES = ['greet', 'hit', 'miss', 'crit', 'desperate', 'taunt', 'concede'];

  /* 台词横幅驻留（game.banner 同构形状；推进挂 game 固定步长时钟逻辑步） */
  var RADIO_DUR = 2.2;

  function normalize(id) {
    return PERSONAS[id] ? id : NEUTRAL_ID;
  }

  /* 当前对局实际生效的人格（纯函数，game.updateAI / 机械锚 / 触发器共用）：
   * pve / timed（与 wild = pve 规则叠加）局读取玩家所选人格；demo 与双人局
   * 恒中立（activeDifficulty 的 mode 语义同款——所选人格不得影响演示与
   * 双人热座）。缺省未选 = 中立。 */
  function activePersona(game) {
    if (game && (game.mode === 'pve' || game.mode === 'timed' || game.mode === 'wild')) {
      return normalize(game.persona);
    }
    return NEUTRAL_ID;
  }

  /* 人格选项面（plan 第 5 参消费）：未知 / 缺省 / 中立 → null（零偏移，
   * 调用侧据此走既有行为逐位一致路径）。 */
  function personaOf(id) {
    return PERSONAS[normalize(id)] || null;
  }

  /* radio blip 频率（人格专属音高 = MOTIF 动机材料基频 × 人格移调比；
   * 中立恒 null——零台词零 blip）。人格间频率互异（机械锚面）。 */
  function blipFreqOf(id) {
    var p = personaOf(id);
    if (!p || p.id === NEUTRAL_ID) return null;
    return AG.Audio.MOTIF[0] * p.blipRatio;
  }

  /* 行为偏移一：弹种权重（pickWeapon 概率乘数选项面；中立 / 无表 → null） */
  function weaponMulOf(id) {
    var p = personaOf(id);
    return (p && p.weaponMul) ? p.weaponMul : null;
  }

  /* 行为偏移二：道具倾向（纯函数输出道具决策供 updateAI 消费执行；
   * 条件 = 人格有倾向 + 本局未用过 + HP 占比 ≤ 阈值 + 存量 > 0；
   * 输出 = AG.Items 索引（0 修复 / 1 盾）或 null。game.rivalItemUsed 容错
   * undefined（离线统计的裸 game 对象视为未用——但离线路径恒不传人格）。 */
  function itemChoiceOf(id, tank, game) {
    var p = personaOf(id);
    if (!p || !p.itemUse || !tank || tank.dead) return null;
    var used = (game && game.rivalItemUsed && game.rivalItemUsed[tank.idx]) || false;
    if (used) return null;
    if (tank.hp > tank.maxHp * p.itemUse.ratio) return null;
    var idx = p.itemUse.kind === 'repair' ? 0 : 1;
    var item = AG.Items.get(idx);
    if (AG.Entities.itemsLeft(tank, item) <= 0) return null;
    return idx;
  }

  /* —— 台词系统（反应层） ——
   * speak：触发器统一入口。确定性选择 = 类目局内计数器（game.radioState）
   * 对台词表长度取模——同事件序同台词序；非中立人格且类目表非空才发声，
   * 其余路径（中立 / demo / two / 未知类目）零台词零横幅零 blip。
   * 文本面先行（radio 横幅），blip 后行（内部 ready 门禁：静音 / 无手势 /
   * 音频异常时静默跳过——文本面不受影响）。 */
  function radioStateOf(game) {
    if (!game.radioState) {
      game.radioState = {};
      for (var i = 0; i < RADIO_CATEGORIES.length; i++) {
        game.radioState[RADIO_CATEGORIES[i]] = 0;
      }
    }
    return game.radioState;
  }

  function speak(game, category) {
    var pid = activePersona(game);
    var p = personaOf(pid);
    if (!p || p.id === NEUTRAL_ID) return null;
    var lines = p.lines[category];
    if (!lines || lines.length === 0) return null;
    var st = radioStateOf(game);
    var text = lines[st[category] % lines.length];
    st[category] += 1;
    game.radio = { text: text, t: 0, dur: RADIO_DUR };
    var freq = blipFreqOf(pid);
    if (freq !== null && AG.Audio.blip) {
      try { AG.Audio.blip(freq); } catch (e) { /* 音频故障不影响文本面 */ }
    }
    return text;
  }

  return {
    NEUTRAL_ID: NEUTRAL_ID,
    PERSONAS: PERSONAS,
    PERSONA_ORDER: PERSONA_ORDER,
    RADIO_CATEGORIES: RADIO_CATEGORIES,
    RADIO_DUR: RADIO_DUR,
    activePersona: activePersona,
    normalize: normalize,
    personaOf: personaOf,
    blipFreqOf: blipFreqOf,
    weaponMulOf: weaponMulOf,
    itemChoiceOf: itemChoiceOf,
    speak: speak
  };
})();
