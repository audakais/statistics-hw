"use strict";

// Shared numerical tools: random numbers, the normal law, log Gamma, sample statistics.

(function (root) {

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

// P(Z > z) for z >= 0, the method of HW5: Taylor series below 2, Laplace continued fraction above
const INV_SQRT2PI = 0.3989422804014327;
function upperNormal(z) {
  const pdf = INV_SQRT2PI * Math.exp(-0.5 * z * z);
  if (z < 2) {
    const x2 = z * z;
    let term = z, sum = z;
    for (let k = 1; k < 1000; k++) { term *= x2 / (2 * k + 1); sum += term; if (term <= 1e-17 * sum) break; }
    return 0.5 - pdf * sum;
  }
  let f = z, C = z, D = 0;
  for (let j = 1; j < 5000; j++) {
    D = 1 / (z + j * D); C = z + j / C;
    const delta = C * D; f *= delta;
    if (Math.abs(delta - 1) < 1e-16) break;
  }
  return pdf / f;
}
const normCdf = (x) => (x >= 0 ? 1 - upperNormal(x) : upperNormal(-x));
const normSf = (x) => (x >= 0 ? upperNormal(x) : 1 - upperNormal(-x));

// quantile by bisection on the CDF
function normQuantile(p) {
  let lo = -40, hi = 40;
  for (let i = 0; i < 200; i++) { const m = 0.5 * (lo + hi); if (normCdf(m) < p) lo = m; else hi = m; }
  return 0.5 * (lo + hi);
}

// log Gamma: shift the argument above 20, then the Stirling series (as in HW7)
function lnGamma(x) {
  let shift = 0;
  while (x < 20) { shift += Math.log(x); x += 1; }
  const z2 = 1 / (x * x);
  const series = (1 / 12 - z2 * (1 / 360 - z2 * (1 / 1260 - z2 / 1680))) / x;
  return (x - 0.5) * Math.log(x) - x + 0.5 * Math.log(2 * Math.PI) + series - shift;
}
const lnFact = (k) => lnGamma(k + 1);

const mean = (v) => { let s = 0; for (const t of v) s += t; return s / v.length; };
const variance = (v) => { const m = mean(v); let s = 0; for (const t of v) s += (t - m) ** 2; return s / (v.length - 1); };
function corr(x, y) {
  const mx = mean(x), my = mean(y);
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < x.length; i++) { a += (x[i] - mx) * (y[i] - my); b += (x[i] - mx) ** 2; c += (y[i] - my) ** 2; }
  return a / Math.sqrt(b * c);
}
function quantile(sorted, q) {
  const h = (sorted.length - 1) * q, i = Math.floor(h);
  return i + 1 < sorted.length ? sorted[i] + (h - i) * (sorted[i + 1] - sorted[i]) : sorted[i];
}

// Kolmogorov–Smirnov distance to a continuous CDF, and its asymptotic p-value (as in HW9)
function ksStat(sample, cdf) {
  const s = Float64Array.from(sample).sort(), n = s.length;
  let d = 0;
  for (let i = 0; i < n; i++) { const F = cdf(s[i]); d = Math.max(d, (i + 1) / n - F, F - i / n); }
  return d;
}
function ksPvalue(d, n) {
  const sn = Math.sqrt(n), x = (sn + 0.12 + 0.11 / sn) * d;
  if (x < 0.2) return 1;
  let sum = 0;
  for (let k = 1; k <= 100; k++) { const t = Math.exp(-2 * k * k * x * x); sum += (k % 2 ? 1 : -1) * t; if (t < 1e-17) break; }
  return Math.min(1, Math.max(0, 2 * sum));
}

const api = { rng, normalGen, upperNormal, normCdf, normSf, normQuantile, lnGamma, lnFact, mean, variance, corr, quantile, ksStat, ksPvalue };
if (typeof module !== "undefined" && module.exports) module.exports = api;
else Object.assign(root, api);

})(this);
