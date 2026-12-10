"use strict";

// Page logic: every number in the charts and tables is computed here, from common.js, sde.js,
// multinomial.js and bounds.js.

const tableHTML = (head, body) =>
  `<div class="table-wrap"><table class="defs num-table"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>` +
  body.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("") + "</tbody></table></div>";

function segment(el, onChange) {
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    el.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    onChange(b.dataset.v);
  });
  return () => el.querySelector("button.on").dataset.v;
}

const minus = (s) => String(s).replace(/-/g, "−");
const f2 = (v) => minus(v.toFixed(2)), f3 = (v) => minus(v.toFixed(3)), f4 = (v) => minus(v.toFixed(4));
const pfmt = (p) => (p === 0 ? "&lt; 1e−15" : p < 1e-4 ? minus(p.toExponential(1)) : p.toFixed(4));
const tickFmt = (v) => minus(+v.toPrecision(6));
const flag = (p) => (p < 0.05 ? ` <span class="flag">p &lt; 0.05</span>` : "");
const sci = (v) => (v === 0 ? "0" : v < 1e-3 ? minus(v.toExponential(2)) : v.toFixed(4));

// ================================================================ Part 1: GBM and OU

const T = 5, STEPS = 500, MPATHS = 2000, SHOW = 25, Z95 = normQuantile(0.95);
let noiseKind = () => "gauss", run = null;

function params() {
  const v = (id) => Number($(id).value);
  return {
    S0: 100, mu: v("mu"), sigma: v("sigma"), X0: 100, m: v("ouM"), theta: v("theta"), s: v("ouS"),
    T, steps: STEPS, M: MPATHS, lambda: 400, seed: Math.max(0, Math.floor(v("seed") || 0)), noiseKind: noiseKind(),
  };
}

function showParams(p) {
  $("muOut").textContent = f2(p.mu);
  $("sigmaOut").textContent = f2(p.sigma);
  $("thetaOut").textContent = f2(p.theta);
  $("ouMOut").textContent = p.m;
  $("ouSOut").textContent = p.s;
}

function runSDE() {
  const p = params();
  showParams(p);
  const t0 = performance.now();
  run = { p, r: simulate(p) };
  $("sdeStatus").textContent = `${MPATHS} paths × ${STEPS} steps, ${(performance.now() - t0).toFixed(0)} ms`;
  drawSDE();
}

const times = Array.from({ length: STEPS + 1 }, (_, k) => (k * T) / STEPS);
const every = (k) => k % 5 === 0 || k === STEPS;

// paths, theoretical band and mean, empirical mean
function processChart(el, values, theory, opts) {
  const lo = [], hi = [], mid = [], mean = [], emp = [];
  times.forEach((t, k) => {
    if (!every(k)) return;
    const th = theory(t);
    lo.push(th.q(-Z95)); hi.push(th.q(Z95)); mid.push([t, th.q(0)]); mean.push([t, th.mean]);
    emp.push([t, globalThis.mean(values[k])]);
  });
  const xs = times.filter((_, k) => every(k));
  let ymax = Math.max(...hi), ymin = Math.min(...lo);
  for (let j = 0; j < SHOW; j++) for (let k = 0; k <= STEPS; k += 5) { ymax = Math.max(ymax, values[k][j]); ymin = Math.min(ymin, values[k][j]); }
  if (opts.cap) ymax = Math.min(ymax, opts.cap);
  const pad = (ymax - ymin) * 0.04;
  const p = new Plot(el, 300);
  p.begin({ min: 0, max: T }, { min: Math.max(opts.floor ?? -Infinity, ymin - pad), max: ymax + pad });
  p.axes(niceTicks(0, T, 5), niceTicks(p.y.min, p.y.max, 5), tickFmt, tickFmt, "time t");
  p.band(xs, lo, hi, css("--s2"), 0.14);
  for (let j = 0; j < SHOW; j++) {
    const pts = [];
    for (let k = 0; k <= STEPS; k++) pts.push([times[k], values[k][j]]);
    p.line(pts, css("--s1"), 1, null, 0.35);
  }
  p.line(mean, css("--s3"), 2.4);
  p.line(mid, css("--s2"), 2, [6, 4]);
  p.dots(emp.filter((_, i) => i % 10 === 0), css("--s4"), 3.5);
  p.hover = (px) => {
    const t = p.invX(px);
    if (t < 0 || t > T) return null;
    const k = Math.round((t / T) * STEPS), th = theory(times[k]);
    const s = Float64Array.from(values[k]).sort();
    return `t = ${times[k].toFixed(2)}\nmean      ${fmt(globalThis.mean(values[k]))}  (theory ${fmt(th.mean)})\n` +
      `median    ${fmt(quantile(s, 0.5))}  (theory ${fmt(th.q(0))})\n5% – 95%  ${fmt(quantile(s, 0.05))} – ${fmt(quantile(s, 0.95))}  (theory ${fmt(th.q(-Z95))} – ${fmt(th.q(Z95))})`;
  };
}

function drawSDE() {
  const { p, r } = run;
  // Brownian motion
  const b = new Plot($("bmChart"), 220), wmax = 3 * Math.sqrt(T);
  b.begin({ min: 0, max: T }, { min: -wmax, max: wmax });
  b.axes(niceTicks(0, T, 5), niceTicks(-wmax, wmax, 6), tickFmt, tickFmt, "time t");
  const xs = times.filter((_, k) => every(k));
  b.band(xs, xs.map((t) => -2 * Math.sqrt(t)), xs.map((t) => 2 * Math.sqrt(t)), css("--s2"), 0.14);
  for (let j = 0; j < 12; j++) b.line(times.map((t, k) => [t, r.W[k][j]]), css("--s1"), 1, null, 0.5);
  b.hover = (px) => {
    const t = b.invX(px);
    if (t < 0 || t > T) return null;
    const k = Math.round((t / T) * STEPS), w = r.W[k];
    return `t = ${times[k].toFixed(2)}\nvariance of W_t over ${MPATHS} paths ${fmt(variance(w))}  (theory ${fmt(times[k])})`;
  };
  legend($("bmLegend"), [["W(t), 12 paths", css("--s1")], ["± 2√t", css("--s2")]]);

  processChart($("gbmChart"), r.gbm, (t) => gbmTheory(p, t), { floor: 0, cap: gbmTheory(p, T).q(2.3) });
  processChart($("ouChart"), r.ou, (t) => ouTheory(p, t), {});
  const items = [["25 simulated paths", css("--s1")], ["theoretical 5%–95% band", css("--s2")], ["theoretical mean", css("--s3")],
    ["theoretical median", css("--s2"), "dash"], ["simulated mean (dots)", css("--s4")]];
  legend($("gbmLegend"), items);
  legend($("ouLegend"), items);

  // same noise: the first three paths of each process
  const c = new Plot($("cmpChart"), 280);
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < 3; j++) for (let k = 0; k <= STEPS; k++) { lo = Math.min(lo, r.gbm[k][j], r.ou[k][j]); hi = Math.max(hi, r.gbm[k][j], r.ou[k][j]); }
  const pd = (hi - lo) * 0.05;
  c.begin({ min: 0, max: T }, { min: lo - pd, max: hi + pd });
  c.axes(niceTicks(0, T, 5), niceTicks(lo - pd, hi + pd, 5), tickFmt, tickFmt, "time t");
  const dashes = [null, [6, 3], [2, 3]];
  for (let j = 0; j < 3; j++) {
    c.line(times.map((t, k) => [t, r.gbm[k][j]]), css("--s1"), 1.8, dashes[j]);
    c.line(times.map((t, k) => [t, r.ou[k][j]]), css("--s4"), 1.8, dashes[j]);
  }
  c.hover = (px) => {
    const t = c.invX(px);
    if (t < 0 || t > T) return null;
    const k = Math.round((t / T) * STEPS);
    return `t = ${times[k].toFixed(2)}\n` + [0, 1, 2].map((j) => `noise ${j + 1}:  GBM ${fmt(r.gbm[k][j])}   OU ${fmt(r.ou[k][j])}`).join("\n");
  };
  legend($("cmpLegend"), [["GBM", css("--s1")], ["OU", css("--s4")], ["same line style = same noise", css("--muted"), "dash"]]);

  // standard deviation in time
  const v = new Plot($("sdChart"), 240);
  const sdG = times.map((t, k) => [t, Math.sqrt(variance(r.gbm[k]))]), sdO = times.map((t, k) => [t, Math.sqrt(variance(r.ou[k]))]);
  const top = Math.max(gbmTheory(p, T).sd, ...sdG.map((q) => q[1])) * 1.05;
  v.begin({ min: 0, max: T }, { min: 0, max: top });
  v.axes(niceTicks(0, T, 5), niceTicks(0, top, 5), tickFmt, tickFmt, "time t");
  v.line(times.map((t) => [t, gbmTheory(p, t).sd]), css("--s1"), 4, null, 0.35);
  v.line(times.map((t) => [t, ouTheory(p, t).sd]), css("--s4"), 4, null, 0.35);
  v.line(sdG, css("--s1"), 1.5);
  v.line(sdO, css("--s4"), 1.5);
  v.line([[0, p.s / Math.sqrt(2 * p.theta)], [T, p.s / Math.sqrt(2 * p.theta)]], css("--muted"), 1, [4, 4]);
  v.hover = (px) => {
    const t = v.invX(px);
    if (t < 0 || t > T) return null;
    const k = Math.round((t / T) * STEPS);
    return `t = ${times[k].toFixed(2)}\nsd GBM ${fmt(sdG[k][1])}  (theory ${fmt(gbmTheory(p, times[k]).sd)})\nsd OU  ${fmt(sdO[k][1])}  (theory ${fmt(ouTheory(p, times[k]).sd)})`;
  };
  legend($("sdLegend"), [["GBM: simulated (thin), theory (thick)", css("--s1")], ["OU: simulated (thin), theory (thick)", css("--s4")], ["OU stationary sd s/√(2θ)", css("--muted"), "dash"]]);

  // table at time T
  const g = gbmTheory(p, T), o = ouTheory(p, T), ST = r.gbm[STEPS], XT = r.ou[STEPS];
  const sG = Float64Array.from(ST).sort(), sO = Float64Array.from(XT).sort();
  const dG = ksStat(Array.from(ST, (x) => (Math.log(x / p.S0) - (p.mu - p.sigma ** 2 / 2) * T) / (p.sigma * Math.sqrt(T))), normCdf);
  const dO = ksStat(Array.from(XT, (x) => (x - o.mean) / o.sd), normCdf);
  const pG = ksPvalue(dG, MPATHS), pO = ksPvalue(dO, MPATHS);
  const both = (a, b) => `${a} <span class="muted">(${b})</span>`;
  $("sdeTable").innerHTML = tableHTML([`at t = ${T}`, "GBM: simulated (theory)", "OU: simulated (theory)"], [
    ["mean", both(f2(mean(ST)), f2(g.mean)), both(f2(mean(XT)), f2(o.mean))],
    ["standard deviation", both(f2(Math.sqrt(variance(ST))), f2(g.sd)), both(f2(Math.sqrt(variance(XT))), f2(o.sd))],
    ["median", both(f2(quantile(sG, 0.5)), f2(g.q(0))), both(f2(quantile(sO, 0.5)), f2(o.q(0)))],
    ["5% and 95% quantiles", both(`${f2(quantile(sG, 0.05))}, ${f2(quantile(sG, 0.95))}`, `${f2(g.q(-Z95))}, ${f2(g.q(Z95))}`), both(`${f2(quantile(sO, 0.05))}, ${f2(quantile(sO, 0.95))}`, `${f2(o.q(-Z95))}, ${f2(o.q(Z95))}`)],
    ["P(above the start value 100)", both(f3(ST.filter((x) => x > 100).length / MPATHS), f3(g.pUp)), both(f3(XT.filter((x) => x > 100).length / MPATHS), f3(normSf((100 - o.mean) / o.sd)))],
    ["KS test of the law at t = 5", `lognormal: D = ${f4(dG)}, p = ${pfmt(pG)}${flag(pG)}`, `normal: D = ${f4(dO)}, p = ${pfmt(pO)}${flag(pO)}`],
    ["Euler scheme: mean |exact − Euler| at t = 5", f3(mean(Array.from(ST, (x, i) => Math.abs(x - r.gbmE[STEPS][i])))), f3(mean(Array.from(XT, (x, i) => Math.abs(x - r.ouE[STEPS][i]))))],
  ]);
}

// ================================================================ Part 2: multinomial -> Poisson

const NS = [20, 50, 100, 1000, 10000, 100000];
let nSel = () => "50";

function renderMult() {
  const l1 = Number($("lam1").value), l2 = Number($("lam2").value), L = l1 + l2, n = Number(nSel());
  $("lam1Out").textContent = l1;
  $("lam2Out").textContent = l2;
  // marginal of X1: Binomial(n, l1/n) against Poisson(l1)
  const kmax = Math.ceil(l1 + 4 * Math.sqrt(l1) + 3);
  const bin = [], poi = [];
  for (let k = 0; k <= kmax; k++) { bin.push(binomPmf(k, n, l1 / n)); poi.push(poissonPmf(k, l1)); }
  const ymax = Math.max(...bin, ...poi) * 1.1;
  const p = new Plot($("multChart"), 240);
  p.begin({ min: -0.5, max: kmax + 0.5 }, { min: 0, max: ymax });
  p.axes(niceTicks(0, kmax, 8), niceTicks(0, ymax, 4), tickFmt, tickFmt, "x = number of events of type 1");
  p.bars(bin.map((v, k) => ({ x0: k - 0.4, x1: k + 0.4, y: v })), css("--s1"));
  p.dots(poi.map((v, k) => [k, v]), css("--s2"), 4);
  p.hover = (px) => {
    const k = Math.round(p.invX(px));
    if (k < 0 || k > kmax) return null;
    return `x = ${k}\nmultinomial marginal ${bin[k].toFixed(5)}\nPoisson(${l1})       ${poi[k].toFixed(5)}`;
  };
  legend($("multLegend"), [[`P(X₁ = x), multinomial with n = ${n}`, css("--s1")], [`Poisson(${l1})`, css("--s2")]]);

  // distance against n
  const tv = NS.map((m) => tvExact(m, L));
  const q = new Plot($("tvChart"), 240);
  const ymin = Math.min(...tv) / 2, ytop = Math.max(1, (L * L) / NS[0]) * 1.5;
  q.begin({ min: NS[0] / 1.5, max: NS[NS.length - 1] * 1.5, log: true }, { min: ymin, max: ytop, log: true });
  q.axes(logTicks(10, 1e5), logTicks(ymin, ytop), pow10Fmt, pow10Fmt, "n (log scale)");
  q.line(NS.map((m) => [m, Math.min(1, (L * L) / m)]), css("--s3"), 2, [6, 4]);
  q.line(NS.map((m, i) => [m, tv[i]]), css("--s1"), 2);
  q.dots(NS.map((m, i) => [m, tv[i]]), css("--s1"), 4);
  q.hover = (px) => {
    const m = NS.reduce((a, b) => (Math.abs(Math.log(b) - Math.log(q.invX(px))) < Math.abs(Math.log(a) - Math.log(q.invX(px))) ? b : a));
    const i = NS.indexOf(m);
    return `n = ${m}\ndistance ${sci(tv[i])}\nLe Cam bound ${sci(Math.min(1, (L * L) / m))}`;
  };
  legend($("tvLegend"), [["total variation distance (exact)", css("--s1")], ["bound min(1, Λ²/n)", css("--s3"), "dash"]]);

  $("tvTable").innerHTML = tableHTML(["n", "d<sub>TV</sub> (exact)", "n · d<sub>TV</sub>", "bound Λ²/n", "corr(X₁, X₂)", "Var X₁ (Poisson: λ₁)"], NS.map((m, i) => {
    const p1 = l1 / m, p2 = l2 / m;
    return [m, sci(tv[i]), (m * tv[i]).toFixed(4), sci((L * L) / m), minus((-Math.sqrt((p1 * p2) / ((1 - p1) * (1 - p2)))).toFixed(4)), (l1 * (1 - p1)).toFixed(4)];
  }));

  const t0 = performance.now();
  const reps = 20000, x = sampleMultinomial(n, [l1, l2], reps, 3);
  const dt = performance.now() - t0;
  const p1 = l1 / n, p2 = l2 / n;
  $("multSim").textContent =
    `${reps} simulated draws with n = ${n} (${dt.toFixed(0)} ms)\n` +
    `X₁: mean ${f3(mean(x[0]))} (${l1})   variance ${f3(variance(x[0]))} (exact ${f3(l1 * (1 - p1))}, Poisson ${l1})\n` +
    `X₂: mean ${f3(mean(x[1]))} (${l2})   variance ${f3(variance(x[1]))} (exact ${f3(l2 * (1 - p2))}, Poisson ${l2})\n` +
    `corr(X₁, X₂) ${f3(corr(x[0], x[1]))}   (exact ${f3(-Math.sqrt((p1 * p2) / ((1 - p1) * (1 - p2))))}, Poisson limit 0)`;
}

// ================================================================ Part 3: inequalities

let lawSel = () => "exp";

function renderBounds() {
  const key = lawSel(), law = LAWS[key];
  // Markov: for the normal law it is applied to |X|, with E|X| = sqrt(2/pi)
  const absNormal = !law.nonneg;
  const m = absNormal ? Math.sqrt(2 / Math.PI) : law.mean;
  const ge = absNormal ? (a) => 2 * upperNormal(a) : (a) => law.ge(a);
  const amax = Math.max(4 * m, law.mean + 4 * law.sd);
  const grid = [];
  for (let i = 1; i <= 300; i++) grid.push((amax * i) / 300);
  const p = new Plot($("markovChart"), 260);
  p.begin({ min: 0, max: amax }, { min: 0, max: 1.02 });
  p.axes(niceTicks(0, amax, 6), [0, 0.25, 0.5, 0.75, 1], tickFmt, tickFmt, absNormal ? "a   (Markov applied to |X|)" : "a");
  p.line(grid.map((a) => [a, markov(m, a)]), css("--s3"), 2, [6, 4]);
  if (!absNormal && law.tmax > 0) p.line(grid.filter((a) => a > law.mean).map((a) => [a, chernoff(law, a)]), css("--s4"), 2, [2, 3]);
  p.line(grid.map((a) => [a, ge(a)]), css("--s1"), 2.2);
  p.hover = (px) => {
    const a = p.invX(px);
    if (a <= 0 || a > amax) return null;
    return `a = ${a.toFixed(2)}\nexact P(${absNormal ? "|X|" : "X"} ≥ a) ${sci(ge(a))}\nMarkov ${absNormal ? "E|X|" : "E X"}/a  ${sci(markov(m, a))}` +
      (!absNormal && law.tmax > 0 && a > law.mean ? `\nChernoff          ${sci(chernoff(law, a))}` : "");
  };
  const items = [[`exact P(${absNormal ? "|X|" : "X"} ≥ a)`, css("--s1")], [`Markov bound ${absNormal ? "E|X|" : "E X"}/a`, css("--s3"), "dash"]];
  if (!absNormal && law.tmax > 0) items.push(["Chernoff bound (a > E X)", css("--s4"), "dash"]);
  legend($("markovLegend"), items);

  // Chebyshev, log scale
  const kg = [];
  for (let i = 0; i <= 300; i++) kg.push(1 + (4 * i) / 300);
  const vals = kg.map((k) => law.two(k));
  const ymin = 1e-4;
  const c = new Plot($("chebChart"), 260);
  c.begin({ min: 1, max: 5 }, { min: ymin, max: 1.2, log: true });
  c.axes([1, 2, 3, 4, 5], logTicks(ymin, 1), String, pow10Fmt, "k (distance from the mean in standard deviations)");
  c.line(kg.map((k) => [k, chebyshev(k)]), css("--s3"), 2, [6, 4]);
  c.line(kg.map((k, i) => [k, Math.max(vals[i], ymin / 2)]), css("--s1"), 2.2);
  c.dots([[2, 0.25]], css("--s4"), 4.5);
  c.hover = (px) => {
    const k = c.invX(px);
    if (k < 1 || k > 5) return null;
    return `k = ${k.toFixed(2)}\nexact P(|X − μ| ≥ kσ) ${sci(law.two(k))}\nChebyshev 1/k²        ${sci(chebyshev(k))}`;
  };
  legend($("chebLegend"), [["exact P(|X − μ| ≥ kσ)", css("--s1")], ["Chebyshev bound 1/k²", css("--s3"), "dash"], ["three-point law with equality at k = 2", css("--s4")]]);

  $("boundTable").innerHTML = tableHTML(["k", "P(|X − μ| ≥ kσ)", "Chebyshev 1/k²", "P(X − μ ≥ kσ)", "Cantelli 1/(1 + k²)", "ratio Chebyshev / exact"], [1.5, 2, 3].map((k) => {
    const e = law.two(k);
    return [k, sci(e), sci(chebyshev(k)), sci(law.up(k)), sci(cantelli(k)), e > 0 ? (chebyshev(k) / e).toFixed(1) : "∞"];
  }));
  $("lawInfo").textContent = `${law.label}:  mean ${fmt(law.mean, 4)}, standard deviation ${fmt(law.sd, 4)}` + (absNormal ? `,  E|X| = √(2/π) = ${fmt(m, 4)}` : "");
}

// ================================================================ start

noiseKind = segment($("noise"), runSDE);
nSel = segment($("nSel"), renderMult);
lawSel = segment($("lawSel"), renderBounds);
for (const id of ["mu", "sigma", "theta", "ouM", "ouS"]) {
  $(id).addEventListener("input", () => showParams(params()));
  $(id).addEventListener("change", runSDE);
}
$("seed").addEventListener("change", runSDE);
$("newSeed").addEventListener("click", () => { $("seed").value = Math.floor(Math.random() * 1e6); runSDE(); });
for (const id of ["lam1", "lam2"]) $(id).addEventListener("input", renderMult);

function renderAll() { runSDE(); renderMult(); renderBounds(); }
renderAll();

let resizeTimer = null, lastWidth = window.innerWidth;
const redraw = () => { drawSDE(); renderMult(); renderBounds(); };
window.addEventListener("resize", () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(redraw, 150);
});
window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", redraw);
