"use strict";

// Page logic: every number in the tables and charts is computed here, from the functions in correlation.js.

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
const val = (v) => minus(fmt(v, 4));
const line = (l, u) => `${val(l.a)} ${l.b < 0 ? "−" : "+"} ${val(Math.abs(l.b))} ${u}`;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

function extent(v, margin = 0.06) {
  let lo = Infinity, hi = -Infinity;
  for (const t of v) { if (t < lo) lo = t; if (t > hi) hi = t; }
  const m = (hi - lo || 1) * margin;
  return { min: lo - m, max: hi + m };
}

const tickFmt = (v) => minus(+v.toPrecision(6));

// y = a + b x as it is; x = a' + b' y drawn in the same (x, y) plane
function drawBothLines(p, s, x, y) {
  p.line([[x.min, s.yx.a + s.yx.b * x.min], [x.max, s.yx.a + s.yx.b * x.max]], css("--s3"), 2.2);
  p.line([[s.xy.a + s.xy.b * y.min, y.min], [s.xy.a + s.xy.b * y.max, y.max]], css("--s4"), 2.2, [8, 4]);
}

const LINES = () => [["y on x (vertical residuals)", css("--s3")], ["x on y (horizontal residuals)", css("--s4"), "dash"]];

function nearest(p, x, y, px, py) {
  let best = -1, d = 144;
  for (let i = 0; i < x.length; i++) {
    const q = (p.X(x[i]) - px) ** 2 + (p.Y(y[i]) - py) ** 2;
    if (q < d) { d = q; best = i; }
  }
  return best;
}

function scatter(container, height, xs, ys, s, opts = {}) {
  const x = opts.x || extent(xs), y = opts.y || extent(ys);
  const p = new Plot(container, height);
  p.begin(x, y, { l: opts.small ? 30 : 46, r: 12, t: 10, b: 30 });
  p.axes(niceTicks(x.min, x.max, opts.small ? 4 : 7), niceTicks(y.min, y.max, 5), tickFmt, tickFmt, opts.xLabel || "x");
  const r = opts.r || 3;
  p.clip((c) => {
    c.globalAlpha = opts.alpha || 0.75;
    c.fillStyle = css("--s2");
    for (let i = 0; i < xs.length; i++) { c.beginPath(); c.arc(p.X(xs[i]), p.Y(ys[i]), r, 0, 2 * Math.PI); c.fill(); }
  });
  if (s) drawBothLines(p, s, x, y);
  p.hover = (px, py) => {
    const i = nearest(p, xs, ys, px, py);
    return i < 0 ? null : `x = ${fmt(xs[i])}, y = ${fmt(ys[i])}`;
  };
  return p;
}

// ================================================================ 01 sign of the products

const SQUARE = { min: -3.5, max: 3.5 };

function renderSigns() {
  const rho = Number($("rho").value);
  $("rhoOut").textContent = minus(rho.toFixed(2));
  const { x, y } = bivariate(rho, 200, 3), s = deviations(x, y), r = pearson(x, y);
  const p = new Plot($("signChart"), 340);
  p.begin(SQUARE, SQUARE);
  p.axes(niceTicks(-3, 3, 6), niceTicks(-3, 3, 6), tickFmt, tickFmt, "x");
  p.line([[s.mx, -4], [s.mx, 4]], css("--muted"), 1.5, [4, 4]);
  p.line([[-4, s.my], [4, s.my]], css("--muted"), 1.5, [4, 4]);
  let pos = 0, neg = 0, np = 0;
  p.clip((c) => {
    for (let i = 0; i < x.length; i++) {
      const q = (x[i] - s.mx) * (y[i] - s.my), px = p.X(x[i]), py = p.Y(y[i]);
      if (q >= 0) { pos += q; np++; } else neg += q;
      c.fillStyle = css(q >= 0 ? "--s2" : "--s3");
      c.beginPath();
      if (q >= 0) c.arc(px, py, 3.5, 0, 2 * Math.PI); else c.rect(px - 3, py - 3, 6, 6);
      c.fill();
    }
  });
  p.hover = (px, py) => {
    const i = nearest(p, x, y, px, py);
    return i < 0 ? null : `deviations ${fmt(x[i] - s.mx)} and ${fmt(y[i] - s.my)}\nproduct ${fmt((x[i] - s.mx) * (y[i] - s.my))}`;
  };
  legend($("signLegend"), [["positive product (circles)", css("--s2")], ["negative product (squares)", css("--s3")]]);
  $("signOut").textContent =
    `${np} positive products, sum = ${fmt(pos)}\n${200 - np} negative products, sum = ${minus(fmt(neg))}\n` +
    `Sxy = ${minus(fmt(s.Sxy))}    Sxx = ${fmt(s.Sxx)}    Syy = ${fmt(s.Syy)}\nr = Sxy / √(Sxx Syy) = ${f4(r)}`;
}

// ================================================================ 02 the minimisation

let fitMode = () => "yx";

function renderFit() {
  const vertical = fitMode() === "yx", s = analyse(SMALL.x, SMALL.y);
  const u = vertical ? SMALL.x : SMALL.y, v = vertical ? SMALL.y : SMALL.x;
  const best = vertical ? s.yx : s.xy;
  const a = Number($("fitA").value), b = Number($("fitB").value);
  $("fitAOut").textContent = minus(a.toFixed(2));
  $("fitBOut").textContent = minus(b.toFixed(2));
  const x = { min: 0, max: 6 }, y = { min: 0, max: 13 };
  const p = new Plot($("fitChart"), 320);
  p.begin(x, y);
  p.axes(niceTicks(0, 6, 6), niceTicks(0, 12, 6), tickFmt, tickFmt, "x");
  const col = css(vertical ? "--s3" : "--s4"), dash = vertical ? null : [8, 4];
  const at = (t) => a + b * t;
  if (vertical) p.line([[0, at(0)], [6, at(6)]], col, 2.2); else p.line([[at(0), 0], [at(13), 13]], col, 2.2, dash);
  for (let i = 0; i < u.length; i++) {
    const X = SMALL.x[i], Y = SMALL.y[i];
    p.line(vertical ? [[X, Y], [X, at(X)]] : [[X, Y], [at(Y), Y]], css("--muted"), 1.5, [3, 3]);
  }
  p.dots(SMALL.x.map((t, i) => [t, SMALL.y[i]]), css("--s2"), 5);
  p.hover = (px, py) => {
    const i = nearest(p, SMALL.x, SMALL.y, px, py);
    return i < 0 ? null : `(${SMALL.x[i]}, ${SMALL.y[i]})\nresidual ${fmt(v[i] - at(u[i]))}`;
  };
  legend($("fitLegend"), [["data", css("--s2")], [vertical ? "your line y = a + b x" : "your line x = a′ + b′ y", col, vertical ? "" : "dash"], ["residuals", css("--muted"), "dash"]]);
  const q = sse(u, v, a, b), qmin = sse(u, v, best.a, best.b);
  const Suu = vertical ? s.Sxx : s.Syy, mu = vertical ? s.mx : s.my, mv = vertical ? s.my : s.mx;
  const tidy = (v) => (v < 1e-20 ? 0 : v); // rounding error left at the minimum
  const t1 = tidy(s.n * (mv - a - b * mu) ** 2), t2 = tidy(Suu * (b - best.b) ** 2);
  $("fitOut").textContent =
    `Q of your line           ${fmt(q, 4)}\n` +
    `= n (mean error)²        ${fmt(t1, 4)}\n` +
    `+ S (slope error)²       ${fmt(t2, 4)}\n` +
    `+ minimum of Q           ${fmt(qmin, 4)}\n\n` +
    `least-squares solution: ${vertical ? "y = " + line(best, "x") : "x = " + line(best, "y")}`;
}

function setFitRanges() {
  const v = fitMode() === "yx";
  const set = (id, min, max, value) => { const e = $(id); e.min = min; e.max = max; e.value = value; };
  set("fitA", 0, v ? 16 : 12, v ? 8 : 5);
  set("fitB", v ? -4 : -2, v ? 2 : 1, 0);
}

// ================================================================ 03 the two lines as rho changes

function renderAngle() {
  const rho = Number($("rho2").value);
  $("rho2Out").textContent = minus(rho.toFixed(2));
  const { x, y } = bivariate(rho, 200, 3), s = analyse(x, y);
  scatter($("angleChart"), 340, x, y, s, { x: SQUARE, y: SQUARE, alpha: 0.6 });
  legend($("angleLegend"), [["simulated pairs", css("--s2")], ...LINES()]);
  const sx = Math.sqrt(s.Sxx / s.n), sy = Math.sqrt(s.Syy / s.n);
  const angle = Math.atan(((1 - s.r ** 2) / Math.abs(s.r)) * ((sx * sy) / (sx * sx + sy * sy))) * 180 / Math.PI;
  $("angleOut").textContent =
    `b  = ${f4(s.yx.b)}    slope of y on x in the plane:  b    = ${f3(s.yx.b)}\n` +
    `b′ = ${f4(s.xy.b)}    slope of x on y in the plane:  1/b′ = ${f3(1 / s.xy.b)}\n` +
    `sign(b) √(b b′) = ${f4(s.geo)}    r = ${f4(s.r)}    r² = b b′ = ${f4(s.yx.b * s.xy.b)}\n` +
    `angle between the two lines: ${angle.toFixed(1)}°`;
}

// ================================================================ verification table, used by sections 04, 06 and 07

function verification(s, xn, yn) {
  const gap = Math.abs(s.r - s.geo);
  return tableHTML(["quantity", "how it is computed", "value"], [
    ["n", "", s.n],
    ["means", `${xn}; ${yn}`, `${val(s.mx)}; ${val(s.my)}`],
    ["standard deviations (n − 1)", `${xn}; ${yn}`, `${val(Math.sqrt(s.Sxx / (s.n - 1)))}; ${val(Math.sqrt(s.Syy / (s.n - 1)))}`],
    ["y on x: a, b", "normal equations", `${val(s.yx.a)}; ${minus(s.yx.b.toPrecision(10))}`],
    ["x on y: a′, b′", "normal equations, roles exchanged", `${val(s.xy.a)}; ${minus(s.xy.b.toPrecision(10))}`],
    ["r", "mean product of the z-scores", `<strong>${minus(s.r.toPrecision(10))}</strong>`],
    ["sign(b) √(b b′)", "geometric mean of b and b′", `<strong>${minus(s.geo.toPrecision(10))}</strong>`],
    ["difference", "", gap < 1e-12 ? (gap === 0 ? "0" : minus(gap.toExponential(1))) + " ✓" : minus(gap.toExponential(2))],
    ["R² = 1 − Q<sub>min</sub>/S<sub>yy</sub>", "from the residuals of y on x", (1 - s.sse / s.Syy).toFixed(6)],
    ["r²", "", (s.r ** 2).toFixed(6)],
  ]);
}

// ================================================================ 04 Galton

const galtonTable = parseCSV(GALTON_CSV);
const galton = pairs(galtonTable, 0, 1, 2);

function groupMeans(key, value) {
  const m = new Map();
  key.forEach((k, i) => { const e = m.get(k) || [0, 0]; e[0] += value[i]; e[1]++; m.set(k, e); });
  return [...m].map(([k, [t, c]]) => ({ k, mean: t / c, c }));
}

function renderGalton() {
  const s = analyse(galton.x, galton.y);
  const cells = galtonTable.rows.map((r) => r.map(Number));
  const x = { min: 60.8, max: 74.6 }, y = x;
  const p = new Plot($("galtonChart"), 520);
  p.begin(x, y);
  p.axes(niceTicks(62, 74, 6), niceTicks(62, 74, 6), tickFmt, tickFmt, "mid-parent height x (inches); child height y on the vertical axis");
  p.clip((c) => {
    c.fillStyle = css("--s2");
    c.globalAlpha = 0.4;
    for (const [px, py, f] of cells) { c.beginPath(); c.arc(p.X(px), p.Y(py), 2.2 * Math.sqrt(f), 0, 2 * Math.PI); c.fill(); }
  });
  drawBothLines(p, s, x, y);
  const gy = groupMeans(galton.x, galton.y), gx = groupMeans(galton.y, galton.x);
  p.dots(gy.map((g) => [g.k, g.mean]), css("--s3"), 4);
  p.clip((c) => {
    for (const g of gx) {
      const px = p.X(g.mean), py = p.Y(g.k);
      c.fillStyle = css("--panel"); c.fillRect(px - 6, py - 6, 12, 12);
      c.fillStyle = css("--s4"); c.fillRect(px - 4, py - 4, 8, 8);
    }
  });
  p.hover = (px, py) => {
    const near = (a, b) => Math.hypot(p.X(a) - px, p.Y(b) - py) < 9;
    const h1 = gy.find((g) => near(g.k, g.mean));
    if (h1) return `mid-parent ${h1.k}: ${h1.c} children\nmean child height ${h1.mean.toFixed(2)}`;
    const h2 = gx.find((g) => near(g.mean, g.k));
    if (h2) return `child ${h2.k}: ${h2.c} children\nmean mid-parent height ${h2.mean.toFixed(2)}`;
    const i = nearest(p, cells.map((c) => c[0]), cells.map((c) => c[1]), px, py);
    return i < 0 ? null : `mid-parent ${cells[i][0]}, child ${cells[i][1]}\n${cells[i][2]} ${cells[i][2] === 1 ? "child" : "children"}`;
  };
  legend($("galtonLegend"), [["cells of the table (area = frequency)", css("--s2")],
    ["y on x, and mean child height per mid-parent class (dots)", css("--s3")],
    ["x on y, and mean mid-parent height per child class (squares)", css("--s4"), "dash"]]);
  $("galtonOut").innerHTML = verification(s, "mid-parent", "child");
}

// ================================================================ 05 uncorrelated but dependent

const CASE_TITLES = { indep: "(a) independent", square: "(b) Y = X²", disk: "(c) uniform on the disc", sign: "(d) Y = ±X" };

function renderCases() {
  const rows = [], sq = (v) => v.map((t) => t * t);
  for (const key of Object.keys(CASES)) {
    const { x, y } = sampleCase(key, 2000, 5);
    const lim = key === "disk" ? { min: -1.15, max: 1.15 } : SQUARE;
    scatter($("case-" + key), 190, x.slice(0, 1000), y.slice(0, 1000), null,
      { small: true, x: lim, y: key === "square" ? { min: -0.5, max: 8 } : lim, r: 1.5, alpha: 0.6 });
    rows.push([CASE_TITLES[key], "0", f3(pearson(x, y)), f3(CASES[key].rho2), f3(pearson(sq(x), sq(y))), key === "indep" ? "yes" : "no"]);
  }
  $("caseTable").innerHTML = tableHTML(["pair", "ρ(X, Y)", "r, n = 2000", "ρ(X², Y²)", "r of the squares", "independent"], rows);
  $("spreadTable").innerHTML = tableHTML(["n", "mean of r", "sd of r", "1/√(n − 1)"],
    [10, 100, 1000].map((n) => { const q = spreadOfR(n, 2000, 8); return [n, f4(q.mean), f4(q.sd), f4(1 / Math.sqrt(n - 1))]; }));
}

// ================================================================ 06 Anscombe

function renderAnscombe() {
  const rows = [];
  for (const [k, d] of Object.entries(ANSCOMBE)) {
    const s = analyse(d.x, d.y);
    scatter($("ans-" + k), 190, d.x, d.y, s, { small: true, x: { min: 2, max: 20 }, y: { min: 2, max: 14 }, r: 4, alpha: 1 });
    rows.push([k, f3(s.yx.a), f4(s.yx.b), f3(s.xy.a), f4(s.xy.b), f4(s.geo), f4(s.r)]);
  }
  legend($("ansLegend"), LINES());
  $("ansTable").innerHTML = tableHTML(["dataset", "a", "b", "a′", "b′", "√(b b′)", "r"], rows);
}

// ================================================================ 07 any dataset

const toCSV = (d) => "x,y\n" + d.x.map((v, i) => `${v},${d.y[i]}`).join("\n");
const PRESETS = { galton: () => GALTON_CSV.trim(), small: () => toCSV(SMALL), ans: () => toCSV(ANSCOMBE.III) };

function fillColumns() {
  const { header } = parseCSV($("ownCsv").value);
  const opts = header.map((h, i) => `<option value="${i}">${esc(h)}</option>`).join("");
  $("ownX").innerHTML = opts;
  $("ownY").innerHTML = opts;
  $("ownF").innerHTML = `<option value="-1">none</option>` + opts;
  if (header.length > 1) $("ownY").value = "1";
  const f = header.findIndex((h) => /^(freq|frequency|count)$/i.test(h));
  $("ownF").value = String(f);
}

function runOwn() {
  const out = $("ownOut"), chart = $("ownChart");
  const fail = (msg) => { out.innerHTML = `<div class="data-block bad">${msg}</div>`; chart.innerHTML = ""; $("ownLegend").innerHTML = ""; };
  const t = parseCSV($("ownCsv").value);
  if (t.header.length < 2) return fail("The data need a header line and at least two columns.");
  const ix = Number($("ownX").value), iy = Number($("ownY").value);
  let d;
  try { d = pairs(t, ix, iy, Number($("ownF").value)); } catch (e) { return fail(esc(e.message)); }
  if (d.x.length < 2) return fail("At least two lines with numbers in both columns are needed.");
  const s = deviations(d.x, d.y);
  const constant = (v) => v.every((q) => q === v[0]);
  if (constant(d.x) || constant(d.y)) return fail("One of the two variables is constant: its variance is zero, so r and at least one of the two lines are not defined.");
  const a = analyse(d.x, d.y), xn = esc(t.header[ix]), yn = esc(t.header[iy]);
  scatter(chart, 340, d.x, d.y, a, { xLabel: `x = ${t.header[ix]};  y = ${t.header[iy]}`, r: 3.5, alpha: s.n > 300 ? 0.35 : 0.85 });
  legend($("ownLegend"), [["data", css("--s2")], ...LINES()]);
  out.innerHTML = `<div class="formula">${yn} = ${line(a.yx, "· " + xn)}\n${xn} = ${line(a.xy, "· " + yn)}</div>` + verification(a, xn, yn) +
    (d.skipped ? `<p class="hint">${d.skipped} ${d.skipped === 1 ? "line" : "lines"} without valid numbers skipped.</p>` : "");
}

function loadPreset() { $("ownCsv").value = PRESETS[$("ownPreset").value](); fillColumns(); runOwn(); }

// ================================================================ start

fitMode = segment($("fitMode"), () => { setFitRanges(); renderFit(); });
$("rho").addEventListener("input", renderSigns);
$("rho2").addEventListener("input", renderAngle);
for (const id of ["fitA", "fitB"]) $(id).addEventListener("input", renderFit);
$("fitBest").addEventListener("click", () => {
  const s = analyse(SMALL.x, SMALL.y), best = fitMode() === "yx" ? s.yx : s.xy;
  $("fitA").value = best.a;
  $("fitB").value = best.b;
  renderFit();
});
$("ownPreset").addEventListener("change", loadPreset);
$("ownCsv").addEventListener("change", fillColumns);
$("ownGo").addEventListener("click", runOwn);

function renderAll() {
  renderSigns(); renderFit(); renderAngle(); renderGalton(); renderCases(); renderAnscombe();
}
setFitRanges();
renderAll();
loadPreset();

let resizeTimer = null, lastWidth = window.innerWidth;
window.addEventListener("resize", () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { renderAll(); runOwn(); }, 150);
});
window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => { renderAll(); runOwn(); });
