/* 统计形状验证（artillery-12/p1 设计轮 r2——上一轮质疑 C2/C3/C4 的可运行判据）：
 * 验证构建对称锚 G 系（diag_build_symmetry.js 设计轮统计构造）的三项选择：
 *   ①G-A（C3）：先手交换配对采样（每种子两局、先手互换）下，
 *     逐局合并 Wilson 区间依赖「局间独立」二项假设——对内共享种子（地形/风）
 *     产生正相关时区间偏窄、覆盖低于名义 95%（假红方向，锚更易误判）；
 *     按种子对聚合的聚类稳健区间（μ_s=w_s/d_s、CI=p̂±1.96·sd(μ_s)/√m_eff）
 *     以 sd 显式吸收对内相关——覆盖恢复名义。
 *   ②G-B（C2）：先手差诊断的差值区间显式约定为配对构造——
 *     d̄=(b−c)/m_pair（McNemar 配对差值估计量）、CI=d̄±1.96·sd(d_s)/√m_pair；
 *     两边缘区间端点差非标准差值估计量且恒宽于配对真方差
 *     （Cauchy–Schwarz：Var(x−y)≤(σx+σy)²）——覆盖虚高、诊断钝化。
 *   ③C4：局级 timeout 折算对级完整率——聚类半宽上界 1.96·sd≤0.98/√m_eff
 *     （μ_s∈{0,0.5,1}→sd≤0.5 最坏界），样本量按有效对数 m_eff 计。
 * 生成模型：种子对 s 内共享效应 u_s=±h（等概率，承载「对内共享地形/风」）；
 *   先手局 x_s~Bern(clamp01(0.5+δ+κ+u_s))，后手局 y_s~Bern(clamp01(0.5+δ−κ+u_s))；
 *   δ=构建差效应（H0=0）、κ=先手优势、q=局级 timeout 概率（独立）。
 *   E[x]−E[y]=2κ（G-B 真差）；E[(x+y)/2]=0.5+δ（G-A 真胜率；H0=0.5）。
 * 用法: node scripts/stats_pairing_check.js
 * （纯算术模拟，无产品模块依赖；确定性种子逐位可复现；exit 0=全部声明成立）
 * 不入 diag_suite glob（非 diag_*.js）——设计期推导验证面，非运行期断言。 */
'use strict';
var R = 3000; // Monte Carlo 重复数（覆盖估计 SE≈0.4pp）
var Z = 1.959963985; // 95% 正态分位

function mulberry32(seed) { // 与 js/terrain.js 同式——仓库 RNG 纪律一致
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length; }
function stdev(a) { // 样本标准差（n−1）
  var m = mean(a), s = 0;
  for (var i = 0; i < a.length; i++) { var d = a[i] - m; s += d * d; }
  return Math.sqrt(s / (a.length - 1));
}
function wilson(p, n) { // Wilson 95% 区间 {cen, half}
  var z2 = Z * Z;
  var cen = (p + z2 / (2 * n)) / (1 + z2 / n);
  var half = (Z / (1 + z2 / n)) * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n));
  return { cen: cen, half: half };
}

/* 一对种子两局生成：返回 {x, y, dx, dy}（dx/dy=该局 timeout 标记） */
function simPair(rng, delta, kappa, h, q) {
  var u = rng() < 0.5 ? -h : h;
  var pA = clamp01(0.5 + delta + kappa + u);
  var pB = clamp01(0.5 + delta - kappa + u);
  return {
    x: rng() < pA ? 1 : 0,
    y: rng() < pB ? 1 : 0,
    dx: rng() < q ? 1 : 0,
    dy: rng() < q ? 1 : 0
  };
}

/* 一次 Monte Carlo 重复：返回 G-A（Wilson/聚类）与 G-B（配对/边缘差）的判定 */
function runRep(rng, m, delta, kappa, h, q) {
  var wins = 0, decided = 0;
  var mus = []; // 每对 μ_s=w_s/d_s（d≥1 入样）
  var xs = [], ys = [], ds = []; // 完整对（d=2）的两边缘与逐对差
  for (var s = 0; s < m; s++) {
    var p = simPair(rng, delta, kappa, h, q);
    /* timeout 局无胜者——幻影胜负不计入 w（只计已分胜负局） */
    var w = (p.dx ? 0 : p.x) + (p.dy ? 0 : p.y);
    var d = 2 - p.dx - p.dy;
    wins += w; decided += d;
    if (d > 0) mus.push(w / d);
    if (d === 2) { xs.push(p.x); ys.push(p.y); ds.push(p.x - p.y); }
  }
  /* (a) r1 形态：已分胜负局逐局合并 Wilson——含 0.5 即绿 */
  var pw = wins / decided;
  var wI = wilson(pw, decided);
  var wilsonContains = (wI.cen - wI.half <= 0.5) && (wI.cen + wI.half >= 0.5);
  /* (b) r2 形态：按对聚合聚类稳健区间——含 0.5 即绿 */
  var mb = mean(mus), sd = stdev(mus), mh = Z * sd / Math.sqrt(mus.length);
  var clusterContains = (mb - mh <= 0.5) && (mb + mh >= 0.5);
  var out = {
    wilsonContains: wilsonContains,
    clusterContains: clusterContains,
    clusterRed: !clusterContains,
    clusterHalf: mh,
    mEff: mus.length
  };
  /* sd 界：μ_s∈[0,1] → 样本 sd(n−1)≤0.5·√(n/(n−1)) → 半宽≤0.98/√(m_eff−1) */
  if (mus.length > 1 && mh * Math.sqrt(mus.length - 1) > 0.98 * (1 + 1e-9)) out.boundViolated = true;
  if (ds.length > 1) { /* G-B：真差 2κ */
    var trueD = 2 * kappa;
    var db = mean(ds), sdD = stdev(ds);
    var ph = Z * sdD / Math.sqrt(ds.length);
    out.pairedCovers = (db - ph <= trueD) && (db + ph >= trueD);
    var w1 = wilson(mean(xs), xs.length), w2 = wilson(mean(ys), ys.length);
    var lo = (w1.cen - w1.half) - (w2.cen + w2.half); /* 边缘端点差构造 */
    var hi = (w1.cen + w1.half) - (w2.cen - w2.half);
    out.naiveCovers = (lo <= trueD) && (hi >= trueD);
    out.naiveHalf = (hi - lo) / 2;
  }
  return out;
}

function scenario(name, seed, m, delta, kappa, h, q, gb) {
  var rng = mulberry32(seed);
  var t = { wc: 0, cc: 0, red: 0, pc: 0, nc: 0, halfSum: 0, mEffSum: 0, n: 0, nh: 0, naiveHalfSum: 0, bv: 0 };
  for (var r = 0; r < R; r++) {
    var o = runRep(rng, m, delta, kappa, h, q);
    t.n++;
    if (o.wilsonContains) t.wc++;
    if (o.clusterContains) t.cc++;
    if (o.clusterRed) t.red++;
    if (o.boundViolated) t.bv++;
    t.halfSum += o.clusterHalf;
    t.mEffSum += o.mEff;
    if (gb && o.pairedCovers !== undefined) {
      if (o.pairedCovers) t.pc++;
      if (o.naiveCovers) t.nc++;
      t.nh++;
      t.naiveHalfSum += o.naiveHalf;
    }
  }
  var line = name
    + ' Wilson覆盖=' + (100 * t.wc / t.n).toFixed(1) + '%'
    + ' 聚类覆盖=' + (100 * t.cc / t.n).toFixed(1) + '%'
    + ' 聚类红=' + (100 * t.red / t.n).toFixed(1) + '%'
    + ' 半宽均值=' + (t.halfSum / t.n).toFixed(3)
    + ' m_eff均值=' + (t.mEffSum / t.n).toFixed(0);
  if (gb) line += ' 配对差覆盖=' + (100 * t.pc / Math.max(1, t.nh)).toFixed(1) + '%'
    + ' 边缘端点差覆盖=' + (100 * t.nc / Math.max(1, t.nh)).toFixed(1) + '%'
    + ' 边缘半宽均值=' + (t.naiveHalfSum / Math.max(1, t.nh)).toFixed(3);
  console.log(line);
  return { wc: t.wc / t.n, cc: t.cc / t.n, red: t.red / t.n, pc: t.pc / Math.max(1, t.nh), nc: t.nc / Math.max(1, t.nh), bv: t.bv };
}

var fails = [];
function check(cond, msg) { if (!cond) fails.push(msg); }

console.log('R=' + R + ' 每场景（确定性种子）；H0=true 胜率 0.5；真先手差=2κ');

/* S1–S4：G-A H0 校准（δ=0）——聚类恢复名义、Wilson 随对内相关退化 */
var s1 = scenario('S1 H0基线        m=100 δ=0    κ=0.15 h=0.00 q=0   ', 1101, 100, 0, 0.15, 0, 0, false);
var s2 = scenario('S2 H0正相关      m=100 δ=0    κ=0.15 h=0.30 q=0   ', 1102, 100, 0, 0.15, 0.30, 0, false);
var s3 = scenario('S3 H0强正相关    m=100 δ=0    κ=0.15 h=0.45 q=0   ', 1103, 100, 0, 0.15, 0.45, 0, false);
var s4 = scenario('S4 H0正相关+超时 m=100 δ=0    κ=0.15 h=0.30 q=0.25', 1104, 100, 0, 0.15, 0.30, 0.25, false);
/* S5：注入档判别力（δ=0.3——dmg×2 量级强失衡）——聚类区间保守侧仍必红；
 * S5b：中等注入（δ=0.15）红率为读数面（m=100 下功效 ~90%——中等失衡需更大 m，全量校准档职责） */
var s5 = scenario('S5 注入档δ=0.30  m=100 δ=0.30 κ=0.15 h=0.30 q=0   ', 1105, 100, 0.30, 0.15, 0.30, 0, false);
var s5b = scenario('S5b 中注入读数   m=100 δ=0.15 κ=0.15 h=0.30 q=0   ', 1109, 100, 0.15, 0.15, 0.30, 0, false);
/* S6/S7：G-B 配对差值 vs 边缘端点差（真差 2κ=0.4） */
var s6 = scenario('S6 G-B独立边缘   m=100 δ=0    κ=0.20 h=0.00 q=0   ', 1106, 100, 0, 0.20, 0, 0, true);
var s7 = scenario('S7 G-B共享地形   m=100 δ=0    κ=0.20 h=0.30 q=0   ', 1107, 100, 0, 0.20, 0.30, 0, true);
/* S8：C4 折算读数 m=200、q=0.25 */
var s8 = scenario('S8 H0折算读数    m=200 δ=0    κ=0.15 h=0.30 q=0.25', 1108, 200, 0, 0.15, 0.30, 0.25, false);

/* 判据组（先运行后标定——确定性种子下逐位稳定） */
[ [s1,'S1'],[s2,'S2'],[s3,'S3'],[s4,'S4'],[s8,'S8'] ].forEach(function (e) {
  check(e[0].cc >= 0.93 && e[0].cc <= 0.975, e[1] + ' 聚类覆盖偏离名义: ' + e[0].cc);
});
check(s2.wc < s1.wc - 0.025, 'S2 Wilson 未退化于 S1: ' + s1.wc + '→' + s2.wc);
check(s2.wc < 0.94, 'S2 Wilson 覆盖未低于 0.94: ' + s2.wc);
check(s3.wc < s1.wc - 0.05, 'S3 Wilson 未显著退化于 S1: ' + s1.wc + '→' + s3.wc);
check(s5.red >= 0.98, 'S5 注入档（δ=0.3）聚类红不足 98%: ' + s5.red);
check(s1.bv + s2.bv + s3.bv + s4.bv + s5.bv + s5b.bv + s8.bv === 0, 'sd 界被违反（半宽上界 0.98/√(m_eff−1)）');
[ [s6,'S6'],[s7,'S7'] ].forEach(function (e) {
  check(e[0].pc >= 0.93 && e[0].pc <= 0.975, e[1] + ' 配对差覆盖偏离名义: ' + e[0].pc);
});
check(s7.nc >= 0.985, 'S7 边缘端点差覆盖未虚高（钝化不显）: ' + s7.nc);
check(s6.nc >= 0.985, 'S6 边缘端点差覆盖未虚高（钝化不显）: ' + s6.nc);

/* C4 折算推导行（纯算术）：目标半宽 ±0.07 → m_eff≥(0.98/0.07)²≈196 对；
 * 局级 timeout q 独立延续 → 对级完整率 (1−q)² → 折算 m≥196/(1−q)²。
 * q=0.25（上一轮 Challenger 实测 12 局 3 timeout 保守档）→ m≥349 对；
 * q=1/12（本轮 Builder 实测 12 局 1 timeout）→ m≥225 对。 */
var needMEff = Math.pow(0.98 / 0.07, 2);
console.log('C4 折算: 目标±0.07→m_eff>=' + Math.ceil(needMEff) + ' 对'
  + '; q=0.25→m>=' + Math.ceil(needMEff / 0.5625)
  + ' 对; q=1/12→m>=' + Math.ceil(needMEff / Math.pow(11 / 12, 2)) + ' 对');

if (fails.length) {
  console.log('STATS_CHECK_FAIL: ' + fails.join(' | '));
  process.exit(1);
}
console.log('STATS_CHECK_OK: 聚类稳健区间恢复名义覆盖（S1–S4/S8）、Wilson 对内正相关下反保守（S2/S3 假红方向）、'
  + '注入档判别力保持（S5）、G-B 配对构造贴合名义而边缘端点差恒钝化（S6/S7）——C2/C3/C4 统计形状修正成立');
