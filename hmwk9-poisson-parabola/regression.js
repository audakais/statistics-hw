"use strict";

// Least-squares polynomials (line and parabola) and the coefficient of determination.

(function (root) {

// ---------------------------------------------------------------- data (as in HW8)

function parseCSV(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length);
  if (!lines.length) return { header: [], rows: [] };
  const sep = ["\t", ";", ","].find((s) => lines[0].includes(s)) || ",";
  const split = (l) => l.split(sep).map((s) => s.trim().replace(/^"(.*)"$/, "$1"));
  return { header: split(lines[0]), rows: lines.slice(1).map(split) };
}

const num = (s) => (s === undefined || s === "" ? NaN : Number(s));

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

// ---------------------------------------------------------------- least squares

// Gaussian elimination with partial pivoting
function solve(A, b) {
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-13) throw new Error("singular system");
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
    x[i] = s / M[i][i];
  }
  return x;
}

// Polynomial of degree deg by least squares. The normal equations are solved in u = (x - m)/h,
// which keeps the matrix well conditioned (x and x² are almost collinear when x is far from 0);
// the coefficients are then converted back to powers of x.
function polyfit(x, y, deg) {
  const n = x.length;
  const m = x.reduce((s, v) => s + v, 0) / n;
  const h = Math.max(...x.map((v) => Math.abs(v - m))) || 1;
  const u = x.map((v) => (v - m) / h);
  const S = new Array(2 * deg + 1).fill(0), T = new Array(deg + 1).fill(0);
  for (let i = 0; i < n; i++) {
    let p = 1;
    for (let k = 0; k <= 2 * deg; k++) { S[k] += p; if (k <= deg) T[k] += p * y[i]; p *= u[i]; }
  }
  const A = [];
  for (let i = 0; i <= deg; i++) A.push(S.slice(i, i + deg + 1));
  const g = solve(A, T); // coefficients in powers of u
  // sum_k g_k ((x - m)/h)^k  ->  sum_j c_j x^j
  const c = new Array(deg + 1).fill(0);
  for (let k = 0; k <= deg; k++) {
    let binom = 1;
    for (let j = 0; j <= k; j++) {
      c[j] += g[k] * binom * Math.pow(-m, k - j) / Math.pow(h, k);
      binom = (binom * (k - j)) / (j + 1);
    }
  }
  return c;
}

const evalPoly = (c, x) => c.reduceRight((s, ck) => s * x + ck, 0);

function corr(x, y) {
  const n = x.length, mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n;
  let a = 0, b = 0, d = 0;
  for (let i = 0; i < n; i++) { a += (x[i] - mx) * (y[i] - my); b += (x[i] - mx) ** 2; d += (y[i] - my) ** 2; }
  return b > 0 && d > 0 ? a / Math.sqrt(b * d) : NaN;
}

// one fit and its sums of squares
function fitStats(x, y, deg) {
  const c = polyfit(x, y, deg), n = x.length;
  const my = y.reduce((s, v) => s + v, 0) / n;
  const yh = x.map((v) => evalPoly(c, v));
  let sse = 0, sst = 0, ssr = 0, sumE = 0, sumEX = 0, sumEX2 = 0, sumEYh = 0;
  for (let i = 0; i < n; i++) {
    const e = y[i] - yh[i];
    sse += e * e; sst += (y[i] - my) ** 2; ssr += (yh[i] - my) ** 2;
    sumE += e; sumEX += e * x[i]; sumEX2 += e * x[i] * x[i]; sumEYh += e * yh[i];
  }
  const p = deg; // number of terms besides the intercept
  return {
    deg, c, yh, sse, sst, ssr, sumE, sumEX, sumEX2, sumEYh,
    R2: 1 - sse / sst,
    adjR2: 1 - (sse / (n - p - 1)) / (sst / (n - 1)),
    rYhat: corr(y, yh),
  };
}

// ---------------------------------------------------------------- F test for the x² term

function lnGamma(x) {
  let shift = 0;
  while (x < 20) { shift += Math.log(x); x += 1; }
  const z2 = 1 / (x * x);
  const series = (1 / 12 - z2 * (1 / 360 - z2 * (1 / 1260 - z2 / 1680))) / x;
  return (x - 0.5) * Math.log(x) - x + 0.5 * Math.log(2 * Math.PI) + series - shift;
}

// continued fraction for the incomplete beta function (modified Lentz), as in HW7
function betaCF(a, b, x) {
  const TINY = 1e-300, qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - (qab * x) / qap;
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 1000; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c; if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d; h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c; if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return h;
}

function betaCdf(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return (bt * betaCF(a, b, x)) / a;
  return 1 - (bt * betaCF(b, a, 1 - x)) / b;
}

// P(F > f) for F with (d1, d2) degrees of freedom: I_{d2/(d2 + d1 f)}(d2/2, d1/2)
const fSf = (f, d1, d2) => (f <= 0 ? 1 : betaCdf(d2 / (d2 + d1 * f), d2 / 2, d1 / 2));

// line against parabola on the same data
function compare(x, y) {
  const n = x.length, lin = fitStats(x, y, 1), quad = fitStats(x, y, 2);
  const r = corr(x, y);
  const partial = Math.max(0, 1 - quad.sse / lin.sse); // squared partial correlation of y and x² given x
  const F = ((lin.sse - quad.sse) / 1) / (quad.sse / (n - 3));
  return { n, r, lin, quad, partial, F, pF: fSf(F, 1, n - 3), vertex: -quad.c[1] / (2 * quad.c[2]) };
}

const api = { parseCSV, pairs, solve, polyfit, evalPoly, corr, fitStats, betaCdf, fSf, compare };
if (typeof module !== "undefined" && module.exports) module.exports = api;
else Object.assign(root, api);

})(this);
