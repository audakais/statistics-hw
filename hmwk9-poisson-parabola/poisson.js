"use strict";

// Poisson process: three ways to simulate it, the theoretical laws, and goodness-of-fit statistics.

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

// log Gamma: shift the argument above 20, then the Stirling series (as in HW7)
function lnGamma(x) {
  let shift = 0;
  while (x < 20) { shift += Math.log(x); x += 1; }
  const z2 = 1 / (x * x);
  const series = (1 / 12 - z2 * (1 / 360 - z2 * (1 / 1260 - z2 / 1680))) / x;
  return (x - 0.5) * Math.log(x) - x + 0.5 * Math.log(2 * Math.PI) + series - shift;
}

const poissonPmf = (k, mu) => Math.exp(-mu + k * Math.log(mu) - lnGamma(k + 1));

// ---------------------------------------------------------------- simulation

// Each path is simulated until it has at least kMax arrivals and has passed time tMin.
// Returns the arrival times of every path.
//   "slots":   time cut into slots of width dt, each slot has an arrival with probability p = lambda dt,
//              independently. The number of empty slots before the next arrival is geometric, so it is
//              drawn directly: this is the same Bernoulli process, without looping over empty slots.
//   "exp":     cumulative sums of independent Exponential(lambda) gaps.
//   "uniform": in each window of length H, N ~ Poisson(lambda H) points placed uniformly and sorted.
function simulate(method, lambda, M, kMax, tMin, seed, slotP = 0.001) {
  const u = rng(seed), paths = [];
  const dt = slotP / lambda, logq = Math.log1p(-slotP);
  const H = Math.max(tMin, (kMax + 8 * Math.sqrt(kMax)) / lambda);
  for (let m = 0; m < M; m++) {
    const s = [];
    if (method === "uniform") {
      for (let w = 0; s.length < kMax || w * H < tMin; w++) {
        // N by inversion of the Poisson CDF
        const mu = lambda * H, v = u();
        let k = 0, pk = Math.exp(-mu), cdf = pk;
        while (v > cdf && k < 10000) { k++; pk *= mu / k; cdf += pk; }
        const pts = [];
        for (let i = 0; i < k; i++) pts.push(w * H + H * u());
        pts.sort((a, b) => a - b);
        for (const p of pts) s.push(p);
      }
    } else {
      let t = 0, slot = 0;
      while (s.length < kMax || t <= tMin) {
        if (method === "exp") t += -Math.log(1 - u()) / lambda;
        else { slot += Math.floor(Math.log(1 - u()) / logq) + 1; t = slot * dt; }
        s.push(t);
      }
    }
    paths.push(s);
  }
  return paths;
}

// the first k gaps T_1, ..., T_k of each path
function gaps(paths, k) {
  return paths.map((s) => s.slice(0, k).map((t, i) => t - (i ? s[i - 1] : 0)));
}

const countBy = (s, t) => { let n = 0; while (n < s.length && s[n] <= t) n++; return n; };

// ---------------------------------------------------------------- theoretical laws

const expCdf = (t, lambda) => (t <= 0 ? 0 : 1 - Math.exp(-lambda * t));
const expPdf = (t, lambda) => (t < 0 ? 0 : lambda * Math.exp(-lambda * t));

// Erlang(k, lambda) = Gamma(k, lambda): density, and CDF = P(N(t) >= k)
function erlangPdf(t, k, lambda) {
  if (t <= 0) return k === 1 ? lambda : 0;
  return Math.exp(Math.log(lambda) + (k - 1) * Math.log(lambda * t) - lambda * t - lnGamma(k));
}
function erlangCdf(t, k, lambda) {
  if (t <= 0) return 0;
  const x = lambda * t;
  let term = Math.exp(-x), sum = term;
  for (let j = 1; j < k; j++) { term *= x / j; sum += term; }
  return Math.max(0, 1 - sum);
}

// ---------------------------------------------------------------- statistics

const mean = (v) => v.reduce((s, t) => s + t, 0) / v.length;
const variance = (v) => { const m = mean(v); return v.reduce((s, t) => s + (t - m) ** 2, 0) / (v.length - 1); };
function corr(x, y) {
  const mx = mean(x), my = mean(y);
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < x.length; i++) { a += (x[i] - mx) * (y[i] - my); b += (x[i] - mx) ** 2; c += (y[i] - my) ** 2; }
  return a / Math.sqrt(b * c);
}

// Kolmogorov-Smirnov distance between the empirical CDF of a sample and a continuous CDF
function ksStat(sample, cdf) {
  const s = Float64Array.from(sample).sort(), n = s.length;
  let d = 0;
  for (let i = 0; i < n; i++) {
    const F = cdf(s[i]);
    d = Math.max(d, (i + 1) / n - F, F - i / n);
  }
  return d;
}

// asymptotic p-value, with Stephens' correction of the argument for finite n
function ksPvalue(d, n) {
  const sn = Math.sqrt(n), x = (sn + 0.12 + 0.11 / sn) * d;
  if (x < 0.2) return 1;
  let sum = 0;
  for (let k = 1; k <= 100; k++) {
    const term = Math.exp(-2 * k * k * x * x);
    sum += (k % 2 ? 1 : -1) * term;
    if (term < 1e-17) break;
  }
  return Math.min(1, Math.max(0, 2 * sum));
}

// P(Z > z) for z >= 0 (the method of HW5)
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

// upper tail of the chi-square law with integer df (closed form, as in HW6)
function chi2Sf(x, k) {
  if (!(x > 0)) return 1;
  const h = x / 2, lh = Math.log(h);
  let q, a, lgam;
  if (k % 2 === 0) { q = 0; a = 0; lgam = 0; } else { q = 2 * upperNormal(Math.sqrt(x)); a = 0.5; lgam = Math.log(Math.sqrt(Math.PI)); }
  for (; a < k / 2; a++) { lgam += Math.log(a === 0 ? 1 : a); q += Math.exp(a * lh - h - lgam); }
  return Math.min(1, q);
}

// chi-square goodness of fit of counts to Poisson(mu); cells merged until every expected count is >= 5
function poissonGof(counts, mu) {
  const n = counts.length, maxK = Math.max(...counts);
  const obs = new Array(maxK + 1).fill(0);
  for (const c of counts) obs[c]++;
  const cells = [];
  let o = 0, e = 0, from = 0;
  for (let k = 0; k <= maxK; k++) {
    o += obs[k]; e += n * poissonPmf(k, mu);
    if (e >= 5) { cells.push({ from, to: k, o, e }); o = 0; e = 0; from = k + 1; }
  }
  // the leftover counts join the last cell, which takes the whole upper tail k >= its first value
  const last = cells[cells.length - 1];
  last.to = Infinity;
  last.o += o;
  last.e = n - cells.slice(0, -1).reduce((s, c) => s + c.e, 0);
  const x2 = cells.reduce((s, c) => s + (c.o - c.e) ** 2 / c.e, 0);
  return { obs, cells, x2, df: cells.length - 1, p: chi2Sf(x2, cells.length - 1) };
}

const api = { rng, lnGamma, poissonPmf, simulate, gaps, countBy, expCdf, expPdf, erlangPdf, erlangCdf, mean, variance, corr, ksStat, ksPvalue, chi2Sf, poissonGof };
if (typeof module !== "undefined" && module.exports) module.exports = api;
else Object.assign(root, api);

})(this);
