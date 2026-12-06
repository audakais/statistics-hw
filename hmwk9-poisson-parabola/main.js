"use strict";

// Page logic: every number in the tables and charts is computed here, from poisson.js and regression.js.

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
const f3 = (v) => minus(v.toFixed(3)), f4 = (v) => minus(v.toFixed(4));
const pfmt = (p) => (p === 0 ? "&lt; 1e−15" : p < 1e-4 ? minus(p.toExponential(1)) : p.toFixed(4));
const tickFmt = (v) => minus(+v.toPrecision(6));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const sub = (k) => String(k).replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[d]);
const flag = (p) => (p < 0.05 ? ` <span class="flag">p &lt; 0.05</span>` : "");

// ================================================================ Exercise 1: simulation

const M = 5000, KMAX = 10, T0 = 3, KS = [1, 2, 3, 5, 10];
let sim = null;
let method = () => "slots", gapView = () => "pdf", arrView = () => "pdf", kSel = () => "3";

const METHOD_P = { slots: 0.001, coarse: 0.1 };

function runSim() {
  const lambda = Number($("lambda").value), seed = Math.max(0, Math.floor(Number($("seed").value) || 0));
  const m = method(), t0 = performance.now();
  const paths = simulate(m === "coarse" ? "slots" : m, lambda, M, KMAX, T0, seed, METHOD_P[m] || 0.001);
  const g = gaps(paths, KMAX);
  sim = { lambda, paths, g, all: g.flat(), counts: paths.map((s) => countBy(s, T0)) };
  $("simStatus").textContent = `${M} paths, ${sim.all.length} gaps, ${(performance.now() - t0).toFixed(0)} ms`;
  drawPaths();
  drawGaps();
  drawArrivals();
  drawCounts();
}

function drawPaths() {
  const { lambda, paths } = sim, tmax = 6 / lambda;
  const p = new Plot($("pathChart"), 260);
  const ymax = Math.ceil(lambda * tmax * 1.6);
  p.begin({ min: 0, max: tmax }, { min: 0, max: ymax });
  p.axes(niceTicks(0, tmax, 6), niceTicks(0, ymax, 5), tickFmt, tickFmt, "time t");
  const show = paths.slice(0, 6);
  show.forEach((s, i) => {
    const pts = [[0, 0]];
    let n = 0;
    for (const t of s) { if (t > tmax) break; pts.push([t, n]); n++; pts.push([t, n]); }
    pts.push([tmax, n]);
    p.line(pts, css("--s1"), 1.6, null, 0.4 + 0.1 * i);
  });
  p.line([[0, 0], [tmax, lambda * tmax]], css("--s2"), 2, [6, 4]);
  p.hover = (px) => {
    const t = p.invX(px);
    if (t < 0 || t > tmax) return null;
    return `t = ${t.toFixed(2)}\nN(t) on the 6 paths: ${show.map((s) => countBy(s, t)).join(", ")}\nE N(t) = λt = ${(lambda * t).toFixed(2)}`;
  };
  legend($("pathLegend"), [["N(t) on six simulated paths", css("--s1")], ["E N(t) = λt", css("--s2"), "dash"]]);
}

// histogram or empirical CDF of a sample against a theoretical density / CDF
function fitChart(el, sample, pdf, cdf, xmax, view, xLabel) {
  const p = new Plot(el, 270);
  if (view === "pdf") {
    const bins = 50, w = xmax / bins, cnt = new Array(bins).fill(0);
    for (const v of sample) if (v < xmax) cnt[Math.floor(v / w)]++;
    const dens = cnt.map((k) => k / (sample.length * w));
    const curve = [];
    for (let i = 0; i <= 300; i++) { const t = (i / 300) * xmax; curve.push([t, pdf(t)]); }
    const ymax = Math.max(...dens, ...curve.map((c) => c[1])) * 1.08;
    p.begin({ min: 0, max: xmax }, { min: 0, max: ymax });
    p.axes(niceTicks(0, xmax, 6), niceTicks(0, ymax, 4), tickFmt, tickFmt, xLabel);
    p.bars(dens.map((d, k) => ({ x0: k * w, x1: (k + 1) * w, y: d })), css("--s1"));
    p.line(curve, css("--s2"), 2);
    p.hover = (px) => {
      const k = Math.floor(p.invX(px) / w);
      if (k < 0 || k >= bins) return null;
      const a = k * w, b = a + w;
      return `[${a.toFixed(3)}, ${b.toFixed(3)})\nobserved ${(cnt[k] / sample.length).toFixed(4)}\ntheory   ${(cdf(b) - cdf(a)).toFixed(4)}`;
    };
  } else {
    const s = Float64Array.from(sample).sort(), n = s.length;
    p.begin({ min: 0, max: xmax }, { min: 0, max: 1 });
    p.axes(niceTicks(0, xmax, 6), [0, 0.25, 0.5, 0.75, 1], tickFmt, tickFmt, xLabel);
    const emp = [[0, 0]];
    const step = Math.max(1, Math.floor(n / 600));
    for (let i = 0; i < n; i += step) emp.push([s[i], (i + 1) / n]);
    emp.push([xmax, s.filter((v) => v <= xmax).length / n]);
    const curve = [];
    for (let i = 0; i <= 300; i++) { const t = (i / 300) * xmax; curve.push([t, cdf(t)]); }
    p.line(curve, css("--s2"), 4, null, 0.5);
    p.line(emp, css("--s1"), 1.6);
    p.hover = (px) => {
      const t = p.invX(px);
      if (t < 0 || t > xmax) return null;
      let lo = 0, hi = n;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (s[mid] <= t) lo = mid + 1; else hi = mid; }
      return `t = ${t.toFixed(3)}\nempirical CDF ${(lo / n).toFixed(4)}\ntheory        ${cdf(t).toFixed(4)}`;
    };
  }
}

function drawGaps() {
  const { lambda, all, g } = sim;
  fitChart($("gapChart"), all, (t) => expPdf(t, lambda), (t) => expCdf(t, lambda), 5 / lambda, gapView(), "interarrival time");
  legend($("gapLegend"), [[gapView() === "pdf" ? "histogram of the simulated gaps" : "empirical CDF", css("--s1")],
    [gapView() === "pdf" ? "density λ e^(−λt)" : "CDF 1 − e^(−λt)", css("--s2")]]);
  const d = ksStat(all, (t) => expCdf(t, lambda)), p = ksPvalue(d, all.length);
  const T1 = g.map((v) => v[0]), T2 = g.map((v) => v[1]), Tk = g.map((v) => v[KMAX - 1]);
  const s = 0.5 / lambda, t = 0.5 / lambda, over = all.filter((v) => v > s);
  $("gapTable").innerHTML = tableHTML(["quantity", "simulation", "theory"], [
    ["mean", f4(mean(all)), f4(1 / lambda)],
    ["variance", f4(variance(all)), f4(1 / lambda ** 2)],
    ["mean of T<sub>1</sub>; of T<sub>10</sub>", `${f4(mean(T1))}; ${f4(mean(Tk))}`, f4(1 / lambda)],
    ["P(T &gt; s + t | T &gt; s), s = t = 0.5/λ", f4(over.filter((v) => v > s + t).length / over.length), f4(Math.exp(-lambda * t))],
    ["P(T &gt; t)", f4(all.filter((v) => v > t).length / all.length), f4(Math.exp(-lambda * t))],
    ["corr(T<sub>1</sub>, T<sub>2</sub>)", f4(corr(T1, T2)), "0"],
    ["Kolmogorov–Smirnov distance D", f4(d), "p-value " + pfmt(p) + flag(p)],
  ]);
}

function drawArrivals() {
  const { lambda, paths } = sim, k = Number(kSel());
  const sk = paths.map((s) => s[k - 1]);
  const xmax = (k + 5 * Math.sqrt(k) + 1) / lambda;
  fitChart($("arrChart"), sk, (t) => erlangPdf(t, k, lambda), (t) => erlangCdf(t, k, lambda), xmax, arrView(), `arrival time S${sub(k)}`);
  legend($("arrLegend"), [[arrView() === "pdf" ? `histogram of S${sub(k)} over ${M} paths` : "empirical CDF", css("--s1")],
    [arrView() === "pdf" ? `Erlang(${k}, λ) density` : `Erlang(${k}, λ) CDF`, css("--s2")]]);
  $("arrTable").innerHTML = tableHTML(["k", "mean", "k/λ", "variance", "k/λ²", "KS distance D", "p-value"], KS.map((j) => {
    const v = paths.map((s) => s[j - 1]);
    const d = ksStat(v, (t) => erlangCdf(t, j, lambda)), p = ksPvalue(d, v.length);
    return [j, f4(mean(v)), f4(j / lambda), f4(variance(v)), f4(j / lambda ** 2), f4(d), pfmt(p) + flag(p)];
  }));
}

function drawCounts() {
  const { lambda, counts } = sim, mu = lambda * T0, gof = poissonGof(counts, mu);
  const kmax = Math.max(gof.obs.length - 1, Math.ceil(mu + 4 * Math.sqrt(mu)));
  const obs = Array.from({ length: kmax + 1 }, (_, k) => (gof.obs[k] || 0) / counts.length);
  const pmf = obs.map((_, k) => poissonPmf(k, mu));
  const ymax = Math.max(...obs, ...pmf) * 1.1;
  const p = new Plot($("countChart"), 240);
  p.begin({ min: -0.5, max: kmax + 0.5 }, { min: 0, max: ymax });
  p.axes(niceTicks(0, kmax, 8), niceTicks(0, ymax, 4), tickFmt, tickFmt, `N(${T0}) = number of arrivals in [0, ${T0}]`);
  p.bars(obs.map((v, k) => ({ x0: k - 0.4, x1: k + 0.4, y: v })), css("--s1"));
  p.dots(pmf.map((v, k) => [k, v]), css("--s2"), 4);
  p.hover = (px) => {
    const k = Math.round(p.invX(px));
    if (k < 0 || k > kmax) return null;
    return `k = ${k}\nobserved   ${obs[k].toFixed(4)}\nPoisson pmf ${pmf[k].toFixed(4)}`;
  };
  legend($("countLegend"), [["observed proportion", css("--s1")], [`Poisson(λ·${T0}) probabilities`, css("--s2")]]);
  $("countOut").textContent =
    `mean ${mean(counts).toFixed(4)}   variance ${variance(counts).toFixed(4)}   (both λt = ${mu})\n` +
    `chi-square ${gof.x2.toFixed(2)} on ${gof.df} df (${gof.cells.length} cells, expected counts ≥ 5), p-value ${pfmt(gof.p)}`;
}

// ================================================================ Exercise 2: line and parabola

const galtonData = pairs(parseCSV(GALTON_CSV), 0, 1, 2);

function simulatedData() {
  const c = Number($("curv").value), m = Number($("centre").value);
  const u = rng(77), n = 60, x = [], y = [];
  for (let i = 0; i < n; i++) {
    const xi = m - 2 + (4 * i) / (n - 1);
    // normal noise with sd 0.5, Box–Muller
    const e = 0.5 * Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
    x.push(xi);
    y.push(1 + 0.5 * xi + c * xi * xi + e);
  }
  return { x, y };
}

const DATASETS = {
  cars: { get: () => ({ x: CARS.speed, y: CARS.dist }), xl: "speed (mph)", yl: "stopping distance (ft)" },
  ans: { get: () => ANSCOMBE2, xl: "x", yl: "y" },
  galton: { get: () => galtonData, xl: "mid-parent height (in)", yl: "child height (in)" },
  sim: { get: simulatedData, xl: "x", yl: "y" },
};
let dataset = () => "cars";

function extent(v, margin = 0.06) {
  let lo = Infinity, hi = -Infinity;
  for (const t of v) { if (t < lo) lo = t; if (t > hi) hi = t; }
  const m = (hi - lo || 1) * margin;
  return { min: lo - m, max: hi + m };
}

const poly = (c) => c.map((v, k) => (k === 0 ? val(v) : `${v < 0 ? "−" : "+"} ${val(Math.abs(v))}${k === 1 ? " x" : " x²"}`)).join(" ");
const val = (v) => minus(Math.abs(v) >= 1e4 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(4) : v.toPrecision(6).replace(/\.?0+$/, ""));

function regressionView(chartEl, resEl, outEl, x, y, xl, yl) {
  const c = compare(x, y);
  const X = extent(x), Y = extent([...y, ...c.quad.yh]);
  const p = new Plot(chartEl, 320);
  p.begin(X, Y);
  p.axes(niceTicks(X.min, X.max, 7), niceTicks(Y.min, Y.max, 5), tickFmt, tickFmt, `x = ${xl};  y = ${yl}`);
  p.clip((ctx) => {
    ctx.globalAlpha = x.length > 300 ? 0.25 : 0.8;
    ctx.fillStyle = css("--s2");
    for (let i = 0; i < x.length; i++) { ctx.beginPath(); ctx.arc(p.X(x[i]), p.Y(y[i]), 3.2, 0, 2 * Math.PI); ctx.fill(); }
  });
  const grid = [];
  for (let i = 0; i <= 200; i++) grid.push(X.min + ((X.max - X.min) * i) / 200);
  p.line(grid.map((t) => [t, evalPoly(c.lin.c, t)]), css("--s3"), 2.2);
  p.line(grid.map((t) => [t, evalPoly(c.quad.c, t)]), css("--s4"), 2.2, [8, 4]);
  p.hover = (px) => {
    const t = p.invX(px);
    if (t < X.min || t > X.max) return null;
    return `x = ${fmt(t)}\nline     ${fmt(evalPoly(c.lin.c, t))}\nparabola ${fmt(evalPoly(c.quad.c, t))}`;
  };

  // residuals of both fits
  const r = new Plot(resEl, 170);
  const e1 = y.map((v, i) => v - c.lin.yh[i]), e2 = y.map((v, i) => v - c.quad.yh[i]);
  const E = extent([...e1, ...e2]);
  r.begin(X, E);
  r.axes(niceTicks(X.min, X.max, 7), niceTicks(E.min, E.max, 4), tickFmt, tickFmt, "residuals against x");
  r.line([[X.min, 0], [X.max, 0]], css("--muted"), 1);
  r.clip((ctx) => {
    ctx.globalAlpha = x.length > 300 ? 0.3 : 0.85;
    for (let i = 0; i < x.length; i++) {
      ctx.fillStyle = css("--s3"); ctx.beginPath(); ctx.arc(r.X(x[i]), r.Y(e1[i]), 2.6, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = css("--s4"); ctx.fillRect(r.X(x[i]) - 2.3, r.Y(e2[i]) - 2.3, 4.6, 4.6);
    }
  });

  const pct = (v) => (Number.isFinite(v) ? v.toFixed(6) : "–");
  outEl.innerHTML = tableHTML(["", "line  y = a + bx", "parabola  y = a + bx + cx²"], [
    ["coefficients", poly(c.lin.c), poly(c.quad.c)],
    ["SSE = Σ e<sub>i</sub>²", val(c.lin.sse), val(c.quad.sse)],
    ["R² = 1 − SSE/SST", `<strong>${pct(c.lin.R2)}</strong>`, `<strong>${pct(c.quad.R2)}</strong>`],
    ["r(x, y)²", pct(c.r ** 2), pct(c.r ** 2)],
    ["r(y, ŷ)²", pct(c.lin.rYhat ** 2), pct(c.quad.rYhat ** 2)],
    ["adjusted R²", pct(c.lin.adjR2), pct(c.quad.adjR2)],
    ["Σ e<sub>i</sub>x<sub>i</sub>² (zero only if c = 0 is optimal)", val(c.lin.sumEX2), val(c.quad.sumEX2)],
  ]) +
  `<div class="data-block mono small">SST = ${val(c.lin.sst)}   n = ${c.n}\n` +
  `squared partial correlation of y and x² given x: ${c.partial.toFixed(6)}\n` +
  `r² + (1 − r²) · partial = ${(c.r ** 2 + (1 - c.r ** 2) * c.partial).toFixed(6)} = R² of the parabola\n` +
  `F test for c = 0: F = ${val(c.F)} on 1 and ${c.n - 3} df, p-value ${pfmt(c.pF)}</div>`;
  return c;
}

function renderRegression() {
  const key = dataset(), d = DATASETS[key], data = d.get();
  $("simControls").style.display = key === "sim" ? "" : "none";
  if (key === "sim") {
    $("curvOut").textContent = minus(Number($("curv").value).toFixed(2));
    $("centreOut").textContent = minus(Number($("centre").value).toFixed(1));
  }
  regressionView($("regChart"), $("resChart"), $("regOut"), data.x, data.y, d.xl, d.yl);
  legend($("regLegend"), [["data", css("--s2")], ["least-squares line", css("--s3")], ["least-squares parabola", css("--s4"), "dash"]]);
  legend($("resLegend"), [["residuals of the line", css("--s3")], ["residuals of the parabola", css("--s4")]]);
}

// ================================================================ any dataset

function fillColumns() {
  const { header } = parseCSV($("ownCsv").value);
  const opts = header.map((h, i) => `<option value="${i}">${esc(h)}</option>`).join("");
  $("ownX").innerHTML = opts;
  $("ownY").innerHTML = opts;
  $("ownF").innerHTML = `<option value="-1">none</option>` + opts;
  if (header.length > 1) $("ownY").value = "1";
  $("ownF").value = String(header.findIndex((h) => /^(freq|frequency|count)$/i.test(h)));
}

function runOwn() {
  const fail = (msg) => {
    $("ownOut").innerHTML = `<div class="data-block bad">${msg}</div>`;
    for (const id of ["ownChart", "ownRes", "ownLegend"]) $(id).innerHTML = "";
  };
  const t = parseCSV($("ownCsv").value);
  if (t.header.length < 2) return fail("The data need a header line and at least two columns.");
  const ix = Number($("ownX").value), iy = Number($("ownY").value);
  let d;
  try { d = pairs(t, ix, iy, Number($("ownF").value)); } catch (e) { return fail(esc(e.message)); }
  if (new Set(d.x).size < 3) return fail("A parabola needs at least three different x values (with fewer, its coefficients are not determined).");
  if (d.x.length < 4) return fail("At least four points are needed, so that SSE/(n − 3) in the F test is defined.");
  if (d.y.every((v) => v === d.y[0])) return fail("y is constant: SST = 0, so R² is not defined.");
  try {
    regressionView($("ownChart"), $("ownRes"), $("ownOut"), d.x, d.y, t.header[ix], t.header[iy]);
  } catch (e) { return fail(esc(e.message)); }
  legend($("ownLegend"), [["data", css("--s2")], ["line", css("--s3")], ["parabola", css("--s4"), "dash"]]);
  if (d.skipped) $("ownOut").insertAdjacentHTML("beforeend", `<p class="hint">${d.skipped} ${d.skipped === 1 ? "line" : "lines"} without valid numbers skipped.</p>`);
}

const toCSV = (x, y, a = "x", b = "y") => `${a},${b}\n` + x.map((v, i) => `${v},${y[i]}`).join("\n");

// ================================================================ start

method = segment($("method"), runSim);
gapView = segment($("gapView"), drawGaps);
arrView = segment($("arrView"), drawArrivals);
kSel = segment($("kSel"), drawArrivals);
dataset = segment($("dataset"), renderRegression);
$("lambda").addEventListener("change", runSim);
$("seed").addEventListener("change", runSim);
$("newSeed").addEventListener("click", () => { $("seed").value = Math.floor(Math.random() * 1e6); runSim(); });
for (const id of ["curv", "centre"]) $(id).addEventListener("input", renderRegression);
$("ownCsv").addEventListener("change", fillColumns);
$("ownGo").addEventListener("click", runOwn);

$("ownCsv").value = toCSV(CARS.speed, CARS.dist, "speed", "dist");
fillColumns();

function renderAll() { runSim(); renderRegression(); runOwn(); }
renderAll();

let resizeTimer = null, lastWidth = window.innerWidth;
window.addEventListener("resize", () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { drawPaths(); drawGaps(); drawArrivals(); drawCounts(); renderRegression(); runOwn(); }, 150);
});
window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => { drawPaths(); drawGaps(); drawArrivals(); drawCounts(); renderRegression(); runOwn(); });
