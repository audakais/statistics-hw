"use strict";

// Correlation and least-squares regression. Works both in the page and in node (see tools/check.js).

(function (root) {

// ---------------------------------------------------------------- data

// header line + rows; the separator is a tab, a semicolon or a comma, whichever the header uses
function parseCSV(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length);
  if (!lines.length) return { header: [], rows: [] };
  const sep = ["\t", ";", ","].find((s) => lines[0].includes(s)) || ",";
  const split = (l) => l.split(sep).map((s) => s.trim().replace(/^"(.*)"$/, "$1"));
  return { header: split(lines[0]), rows: lines.slice(1).map(split) };
}

const num = (s) => (s === undefined || s === "" ? NaN : Number(s));

// columns ix, iy (and optionally a frequency column) -> two arrays with one entry per unit
function pairs(table, ix, iy, ifreq = -1) {
  const x = [], y = [];
  let skipped = 0;
  for (const r of table.rows) {
    const u = num(r[ix]), v = num(r[iy]);
    const f = ifreq < 0 ? 1 : num(r[ifreq]);
    if (!Number.isFinite(u) || !Number.isFinite(v) || !Number.isInteger(f) || f < 0) { skipped++; continue; }
    if (x.length + f > 1e6) throw new Error("more than one million units");
    for (let i = 0; i < f; i++) { x.push(u); y.push(v); }
  }
  return { x, y, skipped };
}

// ---------------------------------------------------------------- correlation

const mean = (v) => v.reduce((s, t) => s + t, 0) / v.length;

// sums of squares and products of the deviations from the means
function deviations(x, y) {
  const mx = mean(x), my = mean(y);
  let Sxx = 0, Syy = 0, Sxy = 0;
  for (let i = 0; i < x.length; i++) {
    const dx = x[i] - mx, dy = y[i] - my;
    Sxx += dx * dx; Syy += dy * dy; Sxy += dx * dy;
  }
  return { n: x.length, mx, my, Sxx, Syy, Sxy };
}

// the same quantities in one pass, with Welford's update extended to the products
function welford(x, y) {
  let n = 0, mx = 0, my = 0, Sxx = 0, Syy = 0, Sxy = 0;
  for (let i = 0; i < x.length; i++) {
    n++;
    const dx = x[i] - mx, dy = y[i] - my;
    mx += dx / n;
    my += dy / n;
    Sxx += dx * (x[i] - mx);
    Syy += dy * (y[i] - my);
    Sxy += dx * (y[i] - my);
  }
  return { n, mx, my, Sxx, Syy, Sxy };
}

// r as the average product of the standardised values
function pearson(x, y) {
  const d = deviations(x, y), n = d.n;
  const sx = Math.sqrt(d.Sxx / n), sy = Math.sqrt(d.Syy / n);
  let s = 0;
  for (let i = 0; i < n; i++) s += ((x[i] - d.mx) / sx) * ((y[i] - d.my) / sy);
  return s / n;
}

// ---------------------------------------------------------------- regression

// Least-squares line v = a + b u. It solves the normal equations
//   n a      + (sum u)  b = sum v
//   (sum u)a + (sum u²) b = sum uv
// by Cramer's rule and never uses r. The origin is moved to the first point, which does not
// change b and avoids the cancellation between large raw sums.
function regress(u, v) {
  const n = u.length, u0 = u[0], v0 = v[0];
  let su = 0, sv = 0, suu = 0, suv = 0;
  for (let i = 0; i < n; i++) {
    const p = u[i] - u0, q = v[i] - v0;
    su += p; sv += q; suu += p * p; suv += p * q;
  }
  const det = n * suu - su * su;
  const b = (n * suv - su * sv) / det;
  const a0 = (sv * suu - su * suv) / det;
  return { a: v0 + a0 - b * u0, b };
}

// sum of squared residuals of any line v = a + b u
function sse(u, v, a, b) {
  let s = 0;
  for (let i = 0; i < u.length; i++) s += (v[i] - a - b * u[i]) ** 2;
  return s;
}

// both lines, r, and the geometric mean of the two coefficients with their common sign
function analyse(x, y) {
  const yx = regress(x, y), xy = regress(y, x);
  const geo = Math.sign(yx.b) * Math.sqrt(Math.max(0, yx.b * xy.b));
  return Object.assign(deviations(x, y), { yx, xy, r: pearson(x, y), geo, sse: sse(x, y, yx.a, yx.b) });
}

// ---------------------------------------------------------------- simulation

// mulberry32: small seeded PRNG, so the same run gives the same numbers
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Box–Muller, one value per call
function normalGen(u) {
  let spare = null;
  return () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    const R = Math.sqrt(-2 * Math.log(1 - u())), t = 2 * Math.PI * u();
    spare = R * Math.sin(t);
    return R * Math.cos(t);
  };
}

// n pairs of standard normals with population correlation rho
function bivariate(rho, n, seed) {
  const z = normalGen(rng(seed)), x = [], y = [];
  for (let i = 0; i < n; i++) {
    const p = z(), q = z();
    x.push(p);
    y.push(rho * p + Math.sqrt(1 - rho * rho) * q);
  }
  return { x, y };
}

// four pairs with zero correlation; only the first is independent.
// rho2 is the exact correlation between X² and Y²
const CASES = {
  indep: { rho2: 0, draw: (u, z) => [z(), z()] },
  square: { rho2: Math.sqrt(3) / 2, draw: (u, z) => { const x = z(); return [x, x * x]; } },
  disk: { rho2: -1 / 3, draw: (u) => { const R = Math.sqrt(u()), t = 2 * Math.PI * u(); return [R * Math.cos(t), R * Math.sin(t)]; } },
  sign: { rho2: 1, draw: (u, z) => { const x = z(); return [x, u() < 0.5 ? x : -x]; } },
};

function sampleCase(key, n, seed) {
  const u = rng(seed), z = normalGen(u), x = [], y = [];
  for (let i = 0; i < n; i++) { const [p, q] = CASES[key].draw(u, z); x.push(p); y.push(q); }
  return { x, y };
}

// standard deviation of r over many samples of two independent variables (X exponential, Y uniform)
function spreadOfR(n, reps, seed) {
  const u = rng(seed), rs = [];
  for (let k = 0; k < reps; k++) {
    const x = [], y = [];
    for (let i = 0; i < n; i++) { x.push(-Math.log(1 - u())); y.push(u()); }
    rs.push(pearson(x, y));
  }
  const m = mean(rs);
  return { mean: m, sd: Math.sqrt(rs.reduce((s, v) => s + (v - m) ** 2, 0) / (reps - 1)) };
}

const api = { parseCSV, pairs, mean, deviations, welford, pearson, regress, sse, analyse, rng, normalGen, bivariate, CASES, sampleCase, spreadOfR };
if (typeof module !== "undefined" && module.exports) module.exports = api;
else Object.assign(root, api);

})(this);
