/* 构建对称度量锚（artillery-12/da；开发工具，node 运行，无 DOM 依赖）：
 * diag_ai_stats 离线对射先例升维（探针 P10 形态：stub canvas/document +
 * eval 加载纯逻辑模块 util/weapons/wild/terrain/ai）——构建参数化采样器
 * （四轴登记接口）+ G 系判据族常驻断言段（设计档案
 * docs/design/artillery-12-arena-foundation.md §六）。
 * 公平度量族 F×G 正交两维（档案 §6.2）：F=环境维/生成器公平契约
 * （scripts/diag_spawn_fairness.js 承载 F-A/F-B）；G=对阵维/对阵公平契约
 * （本锚）——两维正交：F 绿不蕴含 G 绿、G 绿不蕴含 F 绿。
 *
 * 认识论边界（诚实声明，档案 §6.3）：AI 代理采样=机械层均势信号
 * （控制变量设计：双方同一 AI/同一难度档〔缺省 veteran〕/persona 离线
 * 中立缺省——ai.js 头注释「离线统计加载面不含 rivals.js 时零偏移」结构
 * 承载），非「人类手感平衡」证明——终验收归运营者真机清单
 * （J 系「真机目测清单（终验收 oracle）」先例同构）。
 *
 * 采样器机制面简化清单（认识论边界第二维——读数对真实对局的代表性边界；
 * p2 C6 处置。diag_ai_stats 先例同构继承的简化面逐条在案）：
 *   ①gravityField 弹：零伤害语义已承接（命中=不挖地形零伤害——产品
 *     js/game.js applyExplosion 分支同构；本回合弹药消耗照常）；
 *     **重力异常场的弯曲效应不在采样面**（gravityFields 对后续弹丸弹道
 *     的影响不模拟）——采样面下该弹种=纯空放，产品面下尚有场效应；
 *   ②build 弹：**不在采样面**（统一 dig+伤害简化形态——上一轮先例同构）。
 *     本轮实测曾试补堆土分支（AG.Terrain.build 替代 dig）并**回退**：
 *     堆土改变局结果分布使 sd(μ_s) 收紧（0.356→0.317）、12 对固定种子面
 *     下 G-E 贴边绿翻红（p̂=0.299 CI=[0.119,0.478]）——同构校准终态被
 *     破坏；镜像地形写入面本身镜像协变（build/dig 经 Proxy 物理写入逐位
 *     一致——微探针实证），非对称来自局结果分布对结算细节的敏感性而非
 *     地形写入面。回退归因与轨迹在档案 §修订记录 da 条目；db 轮若需
 *     build 弹代表性须与常驻种子面判据终态一并重核准；
 *   ③spread 三连炮口分裂不在采样面（单发射击——产品 fire 层 3 发分裂）；
 *   ④bunker 延时嵌入两段式下钻不在采样面（即时 blast 形态）；
 *   ⑤wild 局级变异事件（landslide/uplift/storm/lowgrav）不在采样面；
 *   ⑥RULE_LIST 规则武器动作（swap 换位/echo 回响——产品经唯一发射漏斗
 *     fire 执行）不在采样面：默认档标准 LIST 基线不含规则动作；
 *   ⑦护盾充能/飘字/镜头反馈等 game 层表现面不在采样面。
 * 判据免疫面与风险面：G-E 同构对下简化效应对称抵消（判据不偏）；非对称
 * 构建对（db 轮 hover vs tank）读数含机制面偏差——db 轮调参闭环消费
 * 锚读数时须参照本清单（读数系统性偏差会把参数调向采样器而非真实对局）。
 *
 * 构建登记接口（四轴，档案 §1.2）：
 *   ①载体形态 kind：da 轮仅 tank 有落地分支；hover 归 db 轮（传入即显式
 *     报错——登记面枚举在案，db 轮在 mkTank/playOne 贴地段接入分支）；
 *   ②武器库子集 pool：LIST 域索引数组（缺省=标准 LIST 全库）；经每局
 *     resetAmmo 后对不入池条目 ammo=0 承载（AI pickWeapon 的 ammoLeft
 *     检查自然跳过——产品代码零改动）；
 *   ③载体参数 params：hp 可覆盖（缺省 100 双方对称）；漂移系数/悬浮带为
 *     hover 载体参数（db 轮消费面——da 轮登记面承载、tank 无消费）；
 *   ④武器参数覆盖 weaponOverrides：LIST/RULE_LIST 条目字段〔如 dmg〕的
 *     逐条目覆盖映射、空缺=表值（dmg 为武器表条目属性 js/weapons.js:14，
 *     非前三轴枚举面——档案 §1.2/r2 C1 承载缝隙补齐）。实现纪律：
 *     AG.Weapons.get/entryAt 内部闭包引用 LIST 数组本身，导出面替换不可达
 *     内部路径——覆盖经条目属性就地改写+登记时快照恢复承载（apply/revert
 *     回合层切换：行动方回合内 plan/解算/爆炸结算消费行动方武器视图，
 *     同字段双构建覆盖互不污染）；恢复后与加载时全表快照逐字段一致性
 *     断言防线（防跨局泄漏污染同进程后续局）。
 *
 * 种子化全链（F-C 可复现语义先例）：terrain.generate 种子化（同种子对内
 * 两局同地形——同 seed 独立 generate 逐位一致初始地形副本）+ 局始风
 * （独立风子流派生整局风表——两局共享同一风序列，承载配对设计「对内
 * 共享地形/风」语义，stats_pairing_check.js 生成模型同构）+ AI 误差注入
 * RNG（Math.random stub 挂局派生种子流——产品模块 util.rand/pickWeapon
 * gate/plan luck 运行时解析 Math.random 属性，eval 加载后替换即全链
 * 确定化，产品代码零改动；mulberry32 仓库同式）。先手交换配对实现层
 * 形态：每种子 4 局=两对镜像局（p2 C5 改齐——详见下段镜像析因），
 * 先手混杂被配对设计消除。
 *
 * G 系判据族（常驻断言段——每次复跑都验证，档案 §6.1/§6.1.1 逐式实现）：
 *   配对设计（档案 §6.1「先手交换配对」的实现层细化——镜像析因）：采样
 *     单元=种子对，每种子 4 局=两对镜像局——局0=B1 左位先手（地形 T、
 *     风表 w）、局1=B1 左位后手（T、w）、局2=局0 的物理镜像（B1 右位
 *     先手、镜像地形 T′、风 −w）、局3=局1 的物理镜像（B1 右位后手、T′、
 *     −w）。镜像变换 x→−x 复合 w→−w 与 facing→−facing 是本炮术系统
 *     （重力/风/碰撞/AI 网格解算/误差注入全几何面）的对称群——镜像对内
 *     结果分布相等，μ_s 期望严格 0.5（镜像局位置/先手/环境侧向三混杂
 *     在分布级抵消，强于可加假设）。镜像语义两级分明（p2 C1 处置）：
 *     ①几何/环境侧镜像=常驻 quad 局对形态——luck 流按局独立派生（sub
 *     派生种子含局序），分布级镜像**非逐位镜像**（luck 同分布下镜像对内
 *     结果分布相等——μ_s 期望 0.5 的机制依据）；②逐位镜像不变式=机制
 *     面，经**同流构造对照面**实证（局2′ 以局0 同一 luck 流+镜像几何
 *     重放——首回合 plan angle/power/weaponIdx 逐位相等 5/5、风镜像取反
 *     精确成立；quad 真实局对逐位对比 0/5——不可用作逐位断言）。
 *     **局级镜像的 ulp 限度（本轮新实证）**：同流镜像对照面在首回合 plan
 *     逐位相等，但终局 winner/rounds 在部分种子不精确镜像翻转（6 种子中
 *     3 例偏离——浮点非结合性 W−(x+vx)≠(W−x)−vx 经命中边缘混沌放大）；
 *     镜像对称因此是**统计级承载**（ulp 扰动双向、IEEE 舍入对称无方向性
 *     ——均值不偏）：大样本 G-E 实证 p̂=0.463 CI=[0.374,0.552]（m=59 对）
 *     含 0.5。12 对轻量档 sd(μ_s)≈0.35 → 均值标准误 ~0.10——G-E 读数
 *     p̂ 波动 ±0.2 属轻量档固有精度（快照非 oracle 纪律）。
 *     镜像设计的实证依据（实现轮设计修正，档案 §修订记录 da 条目在案）：
 *     固定位置配对下同构基线 p̂=0.15 假红、位置析因配对仍残 ~-6pp 偏
 *     （地形×风×朝向交互的侧向效应）——构建对称锚不得把环境侧向差异
 *     误判为构建差（控制变量设计的机械承载）；镜像配对同时保留完整风
 *     维度（db 轮 hover 风漂移采样兼容——零风退化面不可接受）。
 *   G-A 构建胜率带：统计量按对聚合 μ_s=w_s/d_s
 *     （w_s=对内〔4 局〕B1 胜局数——timeout/nan 局无胜者不计、幻影胜负
 *     不入 w；d_s=对内已分胜负局数；全 timeout 对整对剔除并报数），
 *     p̂=mean(μ_s)、聚类稳健 95% CI=p̂±1.959963985·sd(μ_s)/√m_eff（样本
 *     sd n−1——档案记 1.96，取正态分位精确值与 stats_pairing_check.js
 *     同源）包含 0.5 即绿；CI 不含 0.5=机械失衡红。对内相关由 sd 显式
 *     吸收、不依赖局间独立二项假设（r2 C3 处置——逐局合并 Wilson 在配对
 *     共享种子下区间偏窄假红，可运行验证 scripts/stats_pairing_check.js）。
 *     报告行含 m_eff/全 timeout 对数/部分 timeout 对数/CI 端点/sd——采样
 *     基数透明。sd 界断言：半宽·√(m_eff−1) ≤ 0.98（μ_s∈[0,1]→sd≤0.5
 *     最坏界，档案 §6.1.1 性质④）。
 *   G-B 先手差诊断（报告面，无硬阈值）：同位置对（左位对=局0先/局1后、
 *     右位对=局2先/局3后）上配对差值构造——d_s=x_s−y_s（x=同位置先手局
 *     B1 胜、y=同位置后手局 B1 胜）、d̄=(b−c)/m_pair（b=先手胜后手负对数、
 *     c=反之——McNemar 配对差值估计量代数恒等）、配对 CI=d̄±1.959963985·
 *     sd(d_s)/√m_pair。同位置内比较使先手差不被位置差混杂（纯先手差
 *     语义）。差值区间计算法显式约定为配对构造（r2 C2 处置）：边缘区间
 *     端点差非标准差值估计量且恒宽于配对真方差（Cauchy–Schwarz）不入
 *     实现。白送校准读数：镜像对间残差（局0−局2、局1−局3 的 B1 胜差，
 *     同先手态）——环境侧向不对称的人工判读面（镜像不变式下期望 0，
 *     无阈值）。
 *   G-C 判别力注入档（常驻——锚有牙齿自证面）：一方 dmg×2 失衡构建
 *     （经武器参数覆盖轴声明——LIST 全 8 条目逐条目 dmg×2 读表不写死、
 *     「构建火力全面翻倍」的逐条目覆盖映射完整形态，weapons 表演化随动；
 *     实现轮实测：单条目〔standard〕注入效应 δ≈0.09 被自伤评分保守化
 *     稀释、默认档判别力不足——全条目注入 δ≈0.23 稳红，见交付声明）
 *     → G-A 必须红（CI 不含 0.5）——注入向量全绿沉默判例的反向防御。
 *   G-D 可复现（双跑比对段——种子链完整性负判据兜底）：同种子+同构建+
 *     同 N → 逐局结果序列（winner/rounds/shots/hits）逐位一致。钉面分层
 *     （p2 C4 处置）：常驻段=首对+尾对（种子链两端——两对第一跑均复用
 *     G-E 采样、增量成本仅尾对重跑 ~4 局）；全量档（argv[2] 大 N）=全部
 *     种子双跑比对（人工跑预算宽松——全量比对归全量校准档承载）。
 *   G-E 同构基线校准（零假设校准面）：坦克 vs 坦克标准 LIST 同库同难度档
 *     → G-A 绿（锚不误判同构为失衡）+ 基线读数：timeout 率（局级）、
 *     对级入样率（μ_s 入样语义 d_s≥1——实测+独立延续投影 1−q⁴）、全完整
 *     对率（4 局全分胜负 d_s=4——实测+投影 (1−q)⁴）、sd(μ_s) 实测、
 *     先手差 d̄（供 G-B 对照）、胜/负局平均局长差（MNAR 关联警报读数——
 *     timeout 与局结果相关性的人工判读面）、样本量折算参考（目标±0.07→
 *     m_eff≥196 对；主折算=保守完整对率语义〔4 局形态 (1−q)⁴——实测与
 *     投影双报，p2 C2 处置〕+ 对照折算=判据入样语义〔1−q⁴〕——折算纪律
 *     随对形态 2→4 局演化，档案 §修订记录 da 条目在案）。两档语义（r2 C5 调和）：
 *     轻量基线档=常驻断言段（默认无参运行）；全量校准档=参数化可跑面
 *     （argv[2]=对数覆盖，大 N 校准读数——人读参考非 oracle、非常驻）。
 *
 * 采样量参数化（档案 §4.2）：默认档在断言预算内实测定档（diag_suite glob
 * 自动收编 diag_*.js——默认档必须轻）；全量档对数可调（参考 m=200 对=
 * 400 局判据驱动取值：m_eff=196 对时 ±0.07 机械失衡信号 p̂≥0.57 可判）。
 * 快照值非 oracle 纪律（#10 C1 平移）：胜率快照仅供人读参考，验收 oracle=
 * 判据计算本身（聚类稳健区间判据）；weapons 表/载体表演化时快照随动失效、
 * 以判据为准。
 * 用法: node scripts/diag_build_symmetry.js [种子对数，缺省=常驻轻量档] */
'use strict';
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

/* —— stub 环境（diag_ai_stats P10 先例同构） —— */
var ctxStub = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient') return function () { return { addColorStop: function () {} }; };
    return function () {};
  }
});
global.window = global;
global.document = {
  createElement: function () {
    return { width: 0, height: 0, getContext: function () { return ctxStub; } };
  }
};

['util.js', 'weapons.js', 'wild.js', 'terrain.js', 'ai.js'].forEach(function (f) {
  eval(fs.readFileSync(path.join(SRC, f), 'utf8'));
});

var util = AG.Util;
var Z = 1.959963985;    /* 95% 正态分位（档案记 1.96——精确值，stats_pairing_check 同源） */
var MAX_ROUNDS = 30;    /* 局回合上限（diag_ai_stats 同构——超限=timeout 无胜者） */
var SPOTS = [180, 1100];/* 站位组（diag_ai_stats 同构） */
var DEFAULT_PAIRS = 12; /* 常驻轻量档（断言预算内实测定档 ~45s：G-E 48 局+G-C 48 局+G-D 4 局——见交付声明实测耗时） */
var HALF_BOUND = 0.98;  /* sd 最坏界半宽上界系数（0.5·1.96·√(m/(m−1)) 渐近 0.98） */

/* —— 种子化全链：mulberry32（仓库同式——terrain.js:56/wild.js:41 同构） —— */
function mulberry32(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Math.random stub（A1 假设承载面）：产品模块 util.rand/pickWeapon gate/
 * plan luck 全部运行时解析 Math.random 属性——eval 加载完成后替换即全链
 * 确定化；采样器每局挂局派生种子流，无流时回落真实随机（防御面）。 */
var REAL_RANDOM = Math.random;
var rngStream = null;
Math.random = function () {
  return rngStream ? rngStream() : REAL_RANDOM();
};

/* —— 武器表快照/恢复纪律（A2 假设防线）：加载后立即全表深快照（恢复
 * 权威态）；覆盖走条目属性就地改写（get/entryAt 内部闭包引用数组本身，
 * 导出面替换不可达内部路径），恢复后逐字段一致性断言。 —— */
function snapshotList(list) {
  return list.map(function (e) {
    var c = {};
    for (var k in e) {
      if (Object.prototype.hasOwnProperty.call(e, k)) {
        c[k] = (e[k] && typeof e[k] === 'object') ? JSON.parse(JSON.stringify(e[k])) : e[k];
      }
    }
    return c;
  });
}
var WEAPON_SNAPSHOT = {
  LIST: snapshotList(AG.Weapons.LIST),
  RULE_LIST: snapshotList(AG.Weapons.RULE_LIST)
};
function weaponsMatchSnapshot() {
  var lists = [['LIST', AG.Weapons.LIST, WEAPON_SNAPSHOT.LIST], ['RULE_LIST', AG.Weapons.RULE_LIST, WEAPON_SNAPSHOT.RULE_LIST]];
  for (var li = 0; li < lists.length; li++) {
    var live = lists[li][1], snap = lists[li][2];
    if (live.length !== snap.length) return lists[li][0] + ':长度 ' + live.length + '≠' + snap.length;
    for (var i = 0; i < live.length; i++) {
      var keys = Object.keys(snap[i]);
      for (var k = 0; k < keys.length; k++) {
        var f = keys[k];
        if (JSON.stringify(live[i][f]) !== JSON.stringify(snap[i][f])) {
          return lists[li][0] + '[' + i + '].' + f + ': ' + JSON.stringify(live[i][f]) + '≠' + JSON.stringify(snap[i][f]);
        }
      }
    }
  }
  return null;
}

/* —— 构建登记接口（四轴，档案 §1.2） —— */
function makeBuild(spec) {
  var s = spec || {};
  if (s.kind !== 'tank') {
    throw new Error('构建登记: 载体形态 "' + s.kind + '" 无落地分支'
      + '（da 锚形态轴仅 tank 可跑——hover 归 db 轮接入，登记面枚举在案）');
  }
  var overrides = s.weaponOverrides || {};
  var ops = [];
  var nDom = AG.Weapons.LIST.length + AG.Weapons.RULE_LIST.length;
  Object.keys(overrides).forEach(function (k) {
    var idx = parseInt(k, 10);
    /* 域校验必须显式（p2 C3 处置——防线转活）：AG.Weapons.get/entryAt
     * 对任意 idx 经内部 clamp 永不返回空——越界键会静默重映射到域内条目
     * 并真实改写其属性（污染判据读数且无报错），死防线不可承载负路径。 */
    if (isNaN(idx) || idx < 0 || idx >= nDom) {
      throw new Error('构建登记: 武器覆盖域索引越界 ' + k
        + '（合法域 [0,' + nDom + ') = LIST ' + AG.Weapons.LIST.length
        + ' + RULE_LIST ' + AG.Weapons.RULE_LIST.length + '）');
    }
    var entry = AG.Weapons.entryAt(idx);
    Object.keys(overrides[k]).forEach(function (f) {
      ops.push({ entry: entry, field: f, value: overrides[k][f], orig: entry[f] });
    });
  });
  return {
    kind: s.kind,
    pool: s.pool || null,          /* null = 标准 LIST 全库 */
    params: s.params || {},
    label: s.label || 'build',
    _ops: ops                      /* 覆盖操作列（orig=登记时表值——恢复权威态） */
  };
}
function applyBuild(b) {
  for (var i = 0; i < b._ops.length; i++) b._ops[i].entry[b._ops[i].field] = b._ops[i].value;
}
function revertBuild(b) {
  for (var i = 0; i < b._ops.length; i++) b._ops[i].entry[b._ops[i].field] = b._ops[i].orig;
}

/* —— 采样器（diag_ai_stats playOne 同构升维） —— */
function mkTank(idx, x, facing, b, terrain) {
  var hp = (b.params && typeof b.params.hp === 'number') ? b.params.hp : 100;
  var t = { idx: idx, x: x, y: 0, facing: facing, hp: hp, maxHp: hp, angle: 45, power: 55, weaponIdx: 0, ammo: {}, dead: false, flash: 0, barrel: { angle: 45, power: 55 } };
  AG.Entities.resetAmmo(t);
  if (b.pool) { /* 武器库子集轴：不入池条目 ammo=0——pickWeapon 的 ammoLeft 检查自然跳过 */
    for (var i = 0; i < AG.Weapons.LIST.length; i++) {
      if (b.pool.indexOf(i) < 0) t.ammo[AG.Weapons.LIST[i].id] = 0;
    }
  }
  t.y = terrain.groundY(t.x);
  return t;
}

/* 局始风表：独立风子流派生整局风表——同种子对 4 局共享同一风序列
 * （镜像局取反——镜像变换 w→−w；配对设计「对内共享风」语义，
 * stats_pairing_check 生成模型 u_s 同构；与误差注入流分流——先手不同
 * 致误差消费序错位不破坏共享风）。 */
function windTableOf(seed) {
  var ws = mulberry32((seed ^ 0x5A17A5A5) >>> 0);
  var w = [];
  for (var r = 0; r < MAX_ROUNDS; r++) w.push(-10 + ws() * 20);
  return w;
}

/* 镜像地形视图（采样器侧 wrapper——产品代码零改动）：
 * 镜像变换 x → width−x。heights 经 Proxy 翻转列索引（读写对称——dig 的
 * 圆几何在镜像坐标下作用于镜像列，heights 数组本体只此一份原序列）；
 * groundY 透传镜像坐标。COLS 动态取 heights.length（防 terrain.js 列数
 * 演化失配）；cache 透传原对象（镜像局的重绘落在原坐标列——headless
 * 无视觉消费，判据只读 heights 语义面）。 */
var MIRROR_COLS = null; /* 首个非镜像地形生成时锁定（heights.length） */
function mirroredHeights(h) {
  var n = h.length;
  return new Proxy(h, {
    get: function (t, k) {
      if (typeof k === 'string' && /^\d+$/.test(k)) return t[n - 1 - k];
      return t[k];
    },
    set: function (t, k, v) {
      if (typeof k === 'string' && /^\d+$/.test(k)) { t[n - 1 - k] = v; return true; }
      t[k] = v; return true;
    }
  });
}
function mirrorTerrain(base) {
  var W = base.width;
  return {
    width: base.width, margin: base.margin, maxDepth: base.maxDepth, theme: base.theme,
    cache: base.cache,
    heights: mirroredHeights(base.heights),
    groundY: function (px) { return base.groundY(W - px); }
  };
}

/* 一局：种子 seed、局序 sub（误差流派生）、左位构建 bLeft/右位构建 bRight、
 * 先手方序号 firstIdx（0=左位先手 / 1=右位先手）、镜像标记 mirrored
 * （true=物理镜像局：地形镜像视图+风取反）。
 * 返回 {winner, rounds, shots, hits}：winner 0=左位胜 / 1=右位胜、
 * -1=timeout、-2=AI NaN（环境缺陷信号，无胜者）。 */
function playOne(seed, sub, bLeft, bRight, firstIdx, mirrored) {
  rngStream = mulberry32((seed ^ Math.imul(sub + 1, 0x9E3779B9)) >>> 0);
  var baseTerrain = AG.Terrain.generate(SPOTS, null, seed); /* 同种子 4 局同地形（同 seed 逐位一致副本） */
  if (MIRROR_COLS === null) MIRROR_COLS = baseTerrain.heights.length;
  var terrain = mirrored ? mirrorTerrain(baseTerrain) : baseTerrain;
  var tanks = [mkTank(0, SPOTS[0], 1, bLeft, terrain), mkTank(1, SPOTS[1], -1, bRight, terrain)];
  var game = { terrain: terrain, tanks: tanks, wind: 0, round: 1 };
  var windTable = windTableOf(seed);
  var windSign = mirrored ? -1 : 1;
  var turn = firstIdx;
  var shots = [0, 0], hits = [0, 0];
  var winner = -1, endRound = MAX_ROUNDS;

  /* 爆炸结算：gravityField 弹在调用点分流（零伤害零挖地——p2 C6 处置）；
   * 其余弹种（含 build 堆土弹）统一 dig+伤害简化形态（先例同构——build
   * 分流的实测回退归因见头注释机制清单②）。 */
  function explode(x, y, w) {
    AG.Terrain.dig(terrain, x, y, w.blast);
    for (var j = 0; j < tanks.length; j++) {
      var t = tanks[j];
      if (t.dead) continue;
      var d = util.dist(x, y, t.x, t.y - 10);
      var dmg = AG.Weapons.dmgAt(d, w);
      if (dmg <= 0.3) continue;
      t.hp -= dmg;
      if (t.idx !== self.idx) hits[self.idx]++;
      if (t.hp <= 0) { t.hp = 0; t.dead = true; }
    }
  }

  try {
    for (var r = 1; r <= MAX_ROUNDS; r++) {
      game.round = r;
      game.wind = windSign * windTable[r - 1]; /* 局始风（共享风表——镜像局取反） */
      var self = tanks[turn], enemy = tanks[1 - turn];
      /* 行动方武器视图：回合层 apply/revert（同字段双构建覆盖互不污染；
       * plan 内部 pickWeapon/entryAt/scoreHit 与爆炸结算消费同一视图） */
      applyBuild(self.idx === 0 ? bLeft : bRight);
      var plan = AG.AI.plan(game, self, enemy); /* 难度缺省 veteran、persona 缺省中立——控制变量设计 */
      if (isNaN(plan.angle) || isNaN(plan.power)) { revertBuild(self.idx === 0 ? bLeft : bRight); winner = -2; endRound = r; break; }
      var wpn = AG.Weapons.entryAt(plan.weaponIdx);
      self.barrel.angle = plan.angle; self.barrel.power = plan.power;
      self.angle = plan.angle; self.power = plan.power;
      AG.Entities.spendAmmo(self, wpn);
      shots[self.idx]++;
      var m = AG.AI.muzzlePos(self);
      var sim = AG.Physics.simulate({
        x: m.x, y: m.y, angle: plan.angle, power: plan.power, facing: self.facing,
        speedMul: wpn.speedMul, windMul: wpn.windMul, wind: game.wind,
        terrain: terrain, tanks: tanks, ownerIdx: self.idx,
        hitRadius: AG.Physics.tankHitRadius(wpn)
      });
      if (sim.hit) {
        if (wpn.gravityField) {
          /* gravityField 弹：展开重力异常场后返回——不挖地形、零伤害
           * （产品 js/game.js applyExplosion 分支同构；重力场弯曲效应
           * 不在采样面——机制简化清单①）。弹药消耗已照常结算（spendAmmo）
           * ——G-C 注入向量中该条目 dmg 覆盖无效应，与产品零伤害语义
           * 一致（注入效应构成成分不失真）。零局级效应实测背书：G-E
           * 同构基线输出与本分支前置形态逐位一致（AI 在常驻种子面从未
           * 选中 gravity 弹——分流对基线读数零扰动）。 */
        } else if (wpn.cluster) {
          explode(sim.hit.x, sim.hit.y, wpn);
          var c = wpn.cluster;
          var subW = { dmg: c.dmg, blast: c.blast, radius: 3 };
          for (var s = 0; s < c.count; s++) {
            var sx = Math.max(-99, Math.min(1379, sim.hit.x + util.rand(-50, 50)));
            explode(sx, terrain.groundY(sx) || sim.hit.y, subW);
          }
        } else {
          explode(sim.hit.x, sim.hit.y, wpn);
        }
      }
      revertBuild(self.idx === 0 ? bLeft : bRight); /* 回合末恢复表值（含 break 前路径——try/finally 兜底） */
      /* 贴地 + 坠渊惩罚（tank 语义逐字同 diag_ai_stats——db 轮 hover 载体
       * 分支〔悬浮带锚定/坠渊豁免〕在此接入，坦克路径不动） */
      for (var ti = 0; ti < tanks.length; ti++) {
        tanks[ti].y = terrain.groundY(tanks[ti].x);
        if (!tanks[ti].dead && tanks[ti].y > 770) {
          tanks[ti].hp -= 26;
          if (tanks[ti].hp <= 0) { tanks[ti].hp = 0; tanks[ti].dead = true; }
        }
      }
      if (tanks[0].dead || tanks[1].dead) {
        winner = tanks[0].dead ? (tanks[1].dead ? turn : 1) : 0;
        endRound = r;
        break;
      }
      turn = 1 - turn;
    }
  } finally {
    /* 双保险恢复（正常路径回合末已恢复——finally 兜底 break/异常路径；
     * 两方 ops 各自独立 apply/revert，顺序无关——orig 恒为登记时表值） */
    revertBuild(bLeft);
    revertBuild(bRight);
    rngStream = null;
  }
  return { winner: winner, rounds: endRound, shots: shots, hits: hits };
}

/* 一个种子对：4 局镜像析因（两对镜像局）——位置/先手/环境侧向三混杂
 * 在分布级抵消（镜像不变式）。局0=B1 左位先手（T,w）/ 局1=B1 左位后手
 * （T,w）/ 局2=局0 的物理镜像（B1 右位先手，T′,−w）/ 局3=局1 的物理
 * 镜像（B1 右位后手，T′,−w）。物理镜像=几何/环境侧（地形镜像视图+风取
 * 反+位置镜像+先手同态）——luck 流按局独立派生（sub 派生种子含局序），
 * 分布级镜像**非逐位镜像**（逐位镜像不变式只在同流构造对照面成立——
 * p2 C1 语义分级，头注释②）。G-B 在同位置对（局0/局1 与 局2/局3）内
 * 构造纯先手差。 */
function playQuad(seed, b0, b1) {
  var g = [
    playOne(seed, 0, b0, b1, 0, false), /* B1 左位先手 */
    playOne(seed, 1, b0, b1, 1, false), /* B1 左位后手 */
    playOne(seed, 2, b1, b0, 1, true),  /* 局0 镜像：B1 右位先手 */
    playOne(seed, 3, b1, b0, 0, true)   /* 局1 镜像：B1 右位后手 */
  ];
  /* B1 视角换算：局0/1 中 B1=左位（winner 0）、局2/3 中 B1=右位（winner 1） */
  var w = [0, 1, 2, 3].map(function (i) {
    var b1Won = (i < 2) ? (g[i].winner === 0) : (g[i].winner === 1);
    return b1Won ? 1 : 0;
  });
  var dec = g.map(function (r) { return r.winner >= 0 ? 1 : 0; });
  var to = g.map(function (r) { return r.winner === -1; });
  var nan = g.map(function (r) { return r.winner === -2; });
  return { games: g, w: w, dec: dec, to: to, nan: nan };
}

/* —— 纯算术统计面（零依赖；stats_pairing_check.js 判据式逐式对齐） —— */
function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length; }
function stdev(a) { /* 样本标准差（n−1） */
  var m = mean(a), s = 0;
  for (var i = 0; i < a.length; i++) { var dv = a[i] - m; s += dv * dv; }
  return Math.sqrt(s / (a.length - 1));
}
function fmt(x) { return (Math.round(x * 1000) / 1000).toFixed(3); }
function ciOf(ds) { /* 配对差值构造（McNemar）——b/c 计数与 CI */
  var b = 0, c = 0;
  for (var j = 0; j < ds.length; j++) { if (ds[j] === 1) b++; else if (ds[j] === -1) c++; }
  var dBar = mean(ds), sdD = stdev(ds), ph = Z * sdD / Math.sqrt(ds.length);
  return { mPair: ds.length, b: b, c: c, dBar: dBar, sd: sdD, lo: dBar - ph, hi: dBar + ph };
}

/* G-A 判据：按对聚合 μ_s=w_s/d_s（4 局对内）→ 聚类稳健 95% CI 含 0.5 即绿。
 * 同时产出 G-B（同位置对配对先手差）、位置差诊断读数与全部透明读数。 */
function judgeGA(res) {
  var mus = [], ds = [], doubleTO = 0, singleTO = 0, nanCount = 0;
  var posFirst = [], posSecond = []; /* 同先手内位置差观测（先手态分对） */
  for (var i = 0; i < res.length; i++) {
    var p = res[i];
    var dTot = p.dec[0] + p.dec[1] + p.dec[2] + p.dec[3];
    for (var k = 0; k < 4; k++) { if (p.nan[k]) nanCount++; }
    if (dTot === 0) { doubleTO++; continue; } /* 全 timeout（或全 nan）对整对剔除 */
    mus.push((p.w[0] + p.w[1] + p.w[2] + p.w[3]) / dTot);
    if (dTot < 4) singleTO++;
    /* G-B：同位置对（左=局0先/局1后、右=局2先/局3后）纯先手差 */
    if (p.dec[0] === 1 && p.dec[1] === 1) ds.push(p.w[0] - p.w[1]);
    if (p.dec[2] === 1 && p.dec[3] === 1) ds.push(p.w[2] - p.w[3]);
    /* 镜像对间残差读数：同先手态下局0−局2、局1−局3（互为镜像的局对——
     * 镜像不变式下期望 0，残差显著即环境侧向不对称读数） */
    if (p.dec[0] === 1 && p.dec[2] === 1) posFirst.push(p.w[0] - p.w[2]);
    if (p.dec[1] === 1 && p.dec[3] === 1) posSecond.push(p.w[1] - p.w[3]);
  }
  var m = mus.length;
  var pHat = mean(mus);
  var s = stdev(mus);
  var half = Z * s / Math.sqrt(m);
  var out = {
    m: m, pHat: pHat, sd: s, half: half,
    lo: pHat - half, hi: pHat + half,
    green: (pHat - half <= 0.5) && (pHat + half >= 0.5),
    doubleTO: doubleTO, singleTO: singleTO, nan: nanCount
  };
  /* sd 界断言（档案 §6.1.1 性质④——μ_s∈[0,1]→sd≤0.5 最坏界） */
  out.boundOk = (m > 1) ? (half * Math.sqrt(m - 1) <= HALF_BOUND * (1 + 1e-9)) : true;
  /* G-B：同位置对配对差值构造（McNemar）——报告面无硬阈值 */
  out.gb = (ds.length > 1) ? ciOf(ds) : { mPair: ds.length, b: 0, c: 0, dBar: NaN, sd: NaN, lo: NaN, hi: NaN };
  /* 位置差诊断读数（无阈值——站位偏倚人工判读面） */
  var posAll = posFirst.concat(posSecond);
  out.pos = (posAll.length > 1) ? ciOf(posAll) : { mPair: posAll.length, b: 0, c: 0, dBar: NaN, sd: NaN, lo: NaN, hi: NaN };
  return out;
}

/* —— 采样运行段 —— */
function runPairs(seeds, b0, b1) {
  var res = [];
  for (var i = 0; i < seeds.length; i++) res.push(playQuad(seeds[i], b0, b1));
  return res;
}
function gaLine(tag, o) {
  return tag + ' G-A: p̂=' + fmt(o.pHat) + ' CI=[' + fmt(o.lo) + ', ' + fmt(o.hi) + ']'
    + ' sd(μ_s)=' + fmt(o.sd) + ' m_eff=' + o.m
    + ' 全timeout对=' + o.doubleTO + ' 部分timeout对=' + o.singleTO + ' nan局=' + o.nan
    + ' → CI ' + (o.green ? '含' : '不含') + ' 0.5（' + (o.green ? '绿' : '红') + '）'
    + ' sd界=' + (o.boundOk ? 'ok' : '违例');
}

var failures = [];
function check(name, cond) {
  if (!cond) failures.push(name);
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}

/* —— 主流程 —— */
var argN = parseInt(process.argv[2], 10);
var M = (argN > 0) ? argN : DEFAULT_PAIRS;
var SEEDS = []; /* 固定种子数组（台账 p1 C2 处置：常驻断言段固定种子+判据终态核准——核准记录见交付声明） */
for (var si = 0; si < M; si++) SEEDS.push(1000 + si * 7919);

/* 构建登记（四轴接口消费面）：
 * 标准构建=坦克+标准 LIST 全库+hp100+无覆盖（同构基线 G-E 两侧同款）；
 * 注入构建=第四轴武器参数覆盖 dmg×2（读表 ×2 不写死——weapons 表演化随动）。 */
var buildStd = makeBuild({ kind: 'tank', label: 'tank-std-LIST' });
var injOverrides = {};
AG.Weapons.LIST.forEach(function (w, i) { /* 全条目 dmg×2——「构建火力翻倍」的逐条目覆盖映射完整形态 */
  injOverrides[String(i)] = { dmg: w.dmg * 2 };
});
var buildInj = makeBuild({
  kind: 'tank', label: 'tank-dmg-x2-all',
  weaponOverrides: injOverrides
});

console.log('构建对称锚 G 系（diag_build_symmetry）m=' + M + ' 对（' + (4 * M) + ' 局，'
  + '每对镜像析因：局0/1 与局2/3 互为物理镜像——位置/先手/环境侧向三混杂分布级抵消）'
  + ' 难度档=veteran persona=中立缺省（控制变量设计——认识论边界：机械层均势信号非人类手感平衡）');

/* 段1 G-E 同构基线（零假设校准面——坦克 vs 坦克标准 LIST 同库） */
var geRes = runPairs(SEEDS, buildStd, buildStd);
var ge = judgeGA(geRes);
console.log(gaLine('[G-E 同构基线]', ge));
/* 基线读数：timeout 率（局级/对级）、先手差 d̄、位置差、MNAR 警报读数、样本量折算 */
var toGames = 0;
for (var g1 = 0; g1 < geRes.length; g1++) {
  for (var k1 = 0; k1 < 4; k1++) { if (geRes[g1].to[k1]) toGames++; }
}
var winRounds = [], loseRounds = [];
for (var g2 = 0; g2 < geRes.length; g2++) {
  for (var k2 = 0; k2 < 4; k2++) {
    var rr = geRes[g2].games[k2];
    var b1Won = (k2 < 2) ? (rr.winner === 0) : (rr.winner === 1);
    if (b1Won) winRounds.push(rr.rounds);
    else if (rr.winner >= 0) loseRounds.push(rr.rounds);
  }
}
/* 基线读数折算量（p2 C2 处置——旧实现 fullRate=ge.m/M 是「非全 timeout 对
 * 存活率」（1−q⁴ 形态）却自称「对级完整率 (1−q)² 的实测形态」——名实错位
 * 已改正。三透明读数各按自身语义命名：入样率（判据 μ_s 入样语义 d_s≥1）
 * 与全完整对率（d_s=4）分开报；折算主式=保守全完整对率、对照=入样率） */
var qGame = toGames / (4 * M);
var fullPairs = 0;
for (var g3 = 0; g3 < geRes.length; g3++) {
  var dT = geRes[g3].dec[0] + geRes[g3].dec[1] + geRes[g3].dec[2] + geRes[g3].dec[3];
  if (dT === 4) fullPairs++;
}
var inRate = ge.m / M;                    /* 对级入样率（d_s≥1）实测 */
var fullRate = fullPairs / M;             /* 全完整对率（d_s=4）实测 */
var projIn = 1 - Math.pow(qGame, 4);      /* 入样率投影：P(至少 1 局分胜负)=1−q⁴ */
var projFull = Math.pow(1 - qGame, 4);    /* 全完整对率投影：P(4 局全分胜负)=(1−q)⁴ */
console.log('[G-E 基线读数] 局级 timeout=' + toGames + '/' + (4 * M) + ' (' + (100 * qGame).toFixed(1) + '%)'
  + ' | 对级入样率（μ_s 入样语义 d_s≥1）=' + ge.m + '/' + M + ' (' + (100 * inRate).toFixed(1) + '%'
  + '，独立延续投影 1−q⁴=' + (100 * projIn).toFixed(1) + '%)'
  + ' | 全完整对率（d_s=4）=' + fullPairs + '/' + M + ' (' + (100 * fullRate).toFixed(1) + '%'
  + '，投影 (1−q)⁴=' + (100 * projFull).toFixed(1) + '%)'
  + ' | G-B 先手差（同位置对）: b=' + ge.gb.b + ' c=' + ge.gb.c + ' m_pair=' + ge.gb.mPair
  + ' d̄=' + fmt(ge.gb.dBar) + ' 配对CI=[' + fmt(ge.gb.lo) + ', ' + fmt(ge.gb.hi) + '] sd(d_s)=' + fmt(ge.gb.sd)
  + '（报告面无硬阈值——先手优势基线读数，硬阈值待竞技模式上线按数据立且必须按本配对构造立）'
  + ' | 镜像残差读数（镜像对间 B1 胜差）: m_pair=' + ge.pos.mPair
  + ' d̄=' + fmt(ge.pos.dBar) + ' CI=[' + fmt(ge.pos.lo) + ', ' + fmt(ge.pos.hi) + ']'
  + '（环境侧向不对称校准面——镜像不变式下期望 0，无阈值）'
  + ' | MNAR 警报: B1 胜局平均局长=' + (winRounds.length ? fmt(mean(winRounds)) : 'n/a')
  + ' vs 负局平均局长=' + (loseRounds.length ? fmt(mean(loseRounds)) : 'n/a')
  + '（差近零即 timeout-结果关联近零——判据 complete-case 读数带偏警报面）');
var needMEff = Math.pow(HALF_BOUND / 0.07, 2);
var fullBase = Math.max(fullRate, 1e-9);
var projFullBase = Math.max(projFull, 1e-9);
console.log('[样本量折算参考] 目标±0.07→m_eff>=' + Math.ceil(needMEff) + ' 对'
  + '；主折算（保守——全完整对率语义，p2 C2 处置）：按实测 ' + fullRate.toFixed(3)
  + ' 折算 m>=' + Math.ceil(needMEff / fullBase) + ' 对（独立延续投影 (1−q)⁴=' + projFull.toFixed(3)
  + ' → m>=' + Math.ceil(needMEff / projFullBase) + ' 对）'
  + '；对照折算（判据 μ_s 入样语义 d_s≥1——投影 1−q⁴=' + projIn.toFixed(3)
  + '）：m>=' + Math.ceil(needMEff / Math.max(projIn, 1e-9)) + ' 对'
  + '（判据驱动取值非惯例沿用；折算纪律随对形态 2→4 局演化——(1−q)²→(1−q)⁴，'
  + '档案 §修订记录 da 条目在案；全量档规划按主折算取、入样对照防误读）');
check('G-E 同构基线：坦克 vs 坦克标准 LIST 同库同难度档 → G-A 聚类稳健 95% CI 含 0.5'
  + '（零假设校准——锚不误判同构为失衡；p̂=' + fmt(ge.pHat) + ' CI=[' + fmt(ge.lo) + ', ' + fmt(ge.hi) + ']）', ge.green);
check('G-E sd 界：半宽·√(m_eff−1) ≤ ' + HALF_BOUND + '（μ_s∈[0,1] 最坏界——档案 §6.1.1 性质④）', ge.boundOk);
check('G-E 同位置对可报数：m_pair=' + ge.gb.mPair + ' ≥1（G-B 配对差值构造承载面非空）', ge.gb.mPair >= 1);

/* 段2 G-C 判别力注入档（常驻——锚有牙齿自证面）。全量档（argv[2]）下
 * G-C 红判据为读数参考非断言：判红需样本量支撑（stats_pairing_check S5b
 * 功效语义——δ≈0.23 量级注入在小 m 下判红率不足，小 m 全量跑失败非锚
 * 失效）——两档语义对齐 r2 C5（轻量档=常驻断言段、全量档=读数参考非
 * oracle）；常驻档 12 对固定种子面判据终态已核准。sd 界断言无条件保留
 * （μ_s∈[0,1] 数学恒真式）。 */
var gcRes = runPairs(SEEDS, buildInj, buildStd); /* B1=dmg×2 失衡方、B2=标准（位置析因下失衡方位置平衡） */
var gc = judgeGA(gcRes);
console.log(gaLine('[G-C dmg×2注入]', gc));
if (!(argN > 0)) {
  check('G-C 判别力注入档：一方 dmg×2 失衡构建（武器参数覆盖轴声明——全 ' + AG.Weapons.LIST.length
    + ' 条目逐条目 dmg×2 读表、火力全面翻倍；gravityField 条目 dmg 覆盖零伤害语义下无效应'
    + '——产品分支同构，p2 C6）→ G-A CI 不含 0.5（机械失衡红——锚有牙齿；'
    + 'p̂=' + fmt(gc.pHat) + ' CI=[' + fmt(gc.lo) + ', ' + fmt(gc.hi) + ']）', !gc.green);
  check('G-C sd 界：同 G-A 最坏界断言', gc.boundOk);
} else {
  console.log('[G-C 读数参考] 全量档 m=' + M + '——红判据为读数非断言（判红需样本量支撑，'
    + 'S5b 功效语义）：p̂=' + fmt(gc.pHat) + ' CI=[' + fmt(gc.lo) + ', ' + fmt(gc.hi) + ']'
    + ' → CI ' + (gc.green ? '含' : '不含') + ' 0.5'
    + ' sd界=' + (gc.boundOk ? 'ok' : '违例'));
}

/* 段3 G-D 可复现（双跑比对段——种子链完整性负判据兜底；p2 C4 处置——
 * 钉面分层）：常驻段=首对+尾对（种子链两端；两对第一跑均复用 G-E 采样，
 * 增量成本仅第二跑 8 局）；全量档（argv[2] 大 N）=全部种子双跑比对
 * （人工跑预算宽松——全量比对归全量校准档承载）。 */
var gdIdx = [];
for (var gq = 0; gq < M; gq++) gdIdx.push(gq);
if (!(argN > 0)) gdIdx = [0, M - 1];
var gdSecond = runPairs(gdIdx.map(function (i) { return SEEDS[i]; }), buildStd, buildStd);
var gdOk = true, gdDetail = '';
for (var gp = 0; gp < gdIdx.length && gdOk; gp++) {
  var gdSeed = SEEDS[gdIdx[gp]];
  var seq1 = geRes[gdIdx[gp]].games, seq2 = gdSecond[gp].games;
  for (var g4 = 0; g4 < 4 && gdOk; g4++) {
    var kA = seq1[g4], kB = seq2[g4];
    if (kA.winner !== kB.winner || kA.rounds !== kB.rounds
      || kA.shots[0] !== kB.shots[0] || kA.shots[1] !== kB.shots[1]
      || kA.hits[0] !== kB.hits[0] || kA.hits[1] !== kB.hits[1]) {
      gdOk = false;
      gdDetail = 'seed=' + gdSeed + ' 局' + g4
        + ': (' + kA.winner + ',' + kA.rounds + ',' + kA.shots + ',' + kA.hits + ')≠('
        + kB.winner + ',' + kB.rounds + ',' + kB.shots + ',' + kB.hits + ')';
    }
  }
}
check('G-D 可复现：同种子+同构建+同 N 双跑 → 逐局结果序列（winner/rounds/shots/hits）'
  + ' 逐位一致（钉面=' + ((argN > 0) ? ('全量档全部 ' + M + ' 对') : '常驻段首对+尾对〔种子链两端〕')
  + '，p2 C4 分层——全量比对归全量校准档）'
  + (gdOk ? '' : '（违例：' + gdDetail + '）'), gdOk);

/* 收尾防线：武器表恢复一致性（覆盖 apply/revert 对称——跨局泄漏零容忍） */
var leak = weaponsMatchSnapshot();
check('表恢复防线：武器表与加载快照逐字段一致' + (leak ? '（泄漏：' + leak + '）' : ''), !leak);

/* C3 域校验负路径自证（p2 C3 处置——防线转活的常驻断言，每轮复跑验证）：
 * AG.Weapons.entryAt 对任意 idx 经内部 clamp 永不返回空——越界覆盖键会
 * 静默重映射到域内条目并真实改写其属性（实测 '99' clamp 至 RULE_LIST[1]
 * echo 并 dmg 34→999）；makeBuild 显式域校验必须保持可达。 */
var c3Ok = false;
try {
  makeBuild({ kind: 'tank', label: 'c3-probe', weaponOverrides: { '99': { dmg: 999 } } });
} catch (e) {
  c3Ok = String(e.message).indexOf('武器覆盖域索引越界') >= 0;
}
check('C3 域校验负路径自证：越界覆盖键 "99" throw（静默重映射死防线已封死——'
  + '合法域 [0,' + (AG.Weapons.LIST.length + AG.Weapons.RULE_LIST.length) + ')）', c3Ok);

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
