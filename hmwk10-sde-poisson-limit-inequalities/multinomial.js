"use strict";

// Multinomial(n; lambda_1/n, ..., lambda_k/n, rest) against independent Poisson(lambda_i).

(function (root) {

const C = typeof module !== "undefined" && module.exports ? require("./common.js") : root;

// log of the ratio  multinomial pmf / product of Poisson pmfs  at a point with total s = x_1 + ... + x_k.
// The ratio only depends on s:  [n!/((n−s)! n^s)] (1 − L/n)^(n−s) e^L, written with log1p for accuracy.
function logRatio(s, n, L) {
  if (s > n) return -Infinity;
  let r = 0;
  for (let j = 0; j < s; j++) r += Math.log1p(-j / n);
  return r + (n - s) * Math.log1p(-L / n) + L;
}

// pmf of the k independent Poisson(lambda_i) at the point x
function logPoissonProduct(x, lams) {
  let r = 0;
  for (let i = 0; i < x.length; i++) r += -lams[i] + x[i] * Math.log(lams[i]) - C.lnFact(x[i]);
  return r;
}

// Exact total variation distance for k = 2 categories (plus "no event"):
//   d = (1/2) sum over (x1, x2) of |multinomial − Poisson product|.
// Since the ratio only depends on s, the sum over the points with x1 + x2 = s is
//   P(Poisson(L) = s) |ratio(s) − 1|,  so d = (1/2) sum_s Poi(L)(s) |ratio(s) − 1|  (+ Poisson mass beyond n).
// This holds for any k, not only 2.
function tvExact(n, L) {
  let d = 0, tail = 1;
  const top = Math.min(n, Math.ceil(L + 40 * Math.sqrt(L) + 60));
  for (let s = 0; s <= top; s++) {
    const lp = -L + s * Math.log(L) - C.lnFact(s), q = Math.exp(lp);
    tail -= q;
    d += q * Math.abs(Math.expm1(logRatio(s, n, L)));
  }
  // points with s > top: multinomial and Poisson masses there are both below the remaining Poisson tail (or 0 when s > n)
  return 0.5 * (d + Math.max(0, tail) + (top < n ? multTail(n, L, top) : 0));
}

// P(Binomial(n, L/n) > top): the multinomial mass with total above top
function multTail(n, L, top) {
  const p = L / n;
  let lp = n * Math.log1p(-p), s = 0;
  for (let k = 0; k <= top; k++) { s += Math.exp(lp); lp += Math.log((n - k) / (k + 1)) + Math.log(p / (1 - p)); }
  return Math.max(0, 1 - s);
}

// One multinomial draw by conditional binomials: X1 ~ Bin(n, p1), X2 | X1 ~ Bin(n − X1, p2/(1 − p1)), ...
// Each binomial is drawn by inversion of its CDF, which is fast when the mean is small.
function binomial(u, n, p) {
  if (p <= 0 || n === 0) return 0;
  const v = u();
  let k = 0, pk = Math.exp(n * Math.log1p(-p)), F = pk;
  const r = p / (1 - p);
  while (v > F && k < n) { pk *= ((n - k) / (k + 1)) * r; k++; F += pk; }
  return k;
}
function sampleMultinomial(n, lams, reps, seed) {
  const u = C.rng(seed), out = lams.map(() => new Int32Array(reps));
  for (let r = 0; r < reps; r++) {
    let left = n, rest = 1;
    for (let i = 0; i < lams.length; i++) {
      const p = lams[i] / n, x = binomial(u, left, Math.min(1, p / rest));
      out[i][r] = x; left -= x; rest -= p;
    }
  }
  return out;
}

const binomPmf = (k, n, p) => (k > n ? 0 : Math.exp(C.lnFact(n) - C.lnFact(k) - C.lnFact(n - k) + k * Math.log(p) + (n - k) * Math.log1p(-p)));
const poissonPmf = (k, lam) => Math.exp(-lam + k * Math.log(lam) - C.lnFact(k));

const api = { logRatio, logPoissonProduct, tvExact, multTail, sampleMultinomial, binomPmf, poissonPmf };
if (typeof module !== "undefined" && module.exports) module.exports = api;
else Object.assign(root, api);

})(this);
