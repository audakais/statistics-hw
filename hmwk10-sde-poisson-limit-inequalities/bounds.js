"use strict";

// Exact tails of some distributions, against the bounds of Markov, Chebyshev, Cantelli and Chernoff.

(function (root) {

const C = typeof module !== "undefined" && module.exports ? require("./common.js") : root;

const poisPmf = (k, l) => Math.exp(-l + k * Math.log(l) - C.lnFact(k));
// P(Poisson(l) >= a) for real a (the variable takes integer values)
function poisSfGe(a, l) {
  const k0 = Math.max(0, Math.ceil(a - 1e-12));
  let s = 0;
  for (let k = 0; k < k0; k++) s += poisPmf(k, l);
  return Math.max(0, 1 - s);
}
// P(Poisson(l) <= b)
function poisCdf(b, l) {
  if (b < 0) return 0;
  let s = 0;
  for (let k = 0; k <= Math.floor(b + 1e-12); k++) s += poisPmf(k, l);
  return Math.min(1, s);
}

// Each law: mean, sd, nonneg, P(X >= a), P(|X − mean| >= k sd), P(X − mean >= k sd), log of E e^(tX) where finite.
const LN_S = 1; // lognormal: log X ~ N(0, 1)
const LAWS = {
  exp: {
    label: "Exponential(1)", mean: 1, sd: 1, nonneg: true,
    ge: (a) => (a <= 0 ? 1 : Math.exp(-a)),
    two: (k) => Math.exp(-(1 + k)) + (k < 1 ? -Math.expm1(-(1 - k)) : 0),
    up: (k) => Math.exp(-(1 + k)),
    lmgf: (t) => (t < 1 ? -Math.log(1 - t) : Infinity), tmax: 1,
  },
  unif: {
    label: "Uniform(0, 1)", mean: 0.5, sd: Math.sqrt(1 / 12), nonneg: true,
    ge: (a) => (a <= 0 ? 1 : Math.max(0, 1 - a)),
    two: (k) => Math.max(0, 1 - 2 * k * Math.sqrt(1 / 12)),
    up: (k) => Math.max(0, 0.5 - k * Math.sqrt(1 / 12)),
    lmgf: (t) => (t === 0 ? 0 : Math.log(Math.expm1(t) / t)), tmax: Infinity,
  },
  pois: {
    label: "Poisson(4)", mean: 4, sd: 2, nonneg: true,
    ge: (a) => poisSfGe(a, 4),
    two: (k) => poisSfGe(4 + 2 * k, 4) + poisCdf(4 - 2 * k, 4),
    up: (k) => poisSfGe(4 + 2 * k, 4),
    lmgf: (t) => 4 * Math.expm1(t), tmax: Infinity,
  },
  lognorm: {
    label: "Lognormal (log X ~ N(0, 1))", mean: Math.exp(LN_S / 2), sd: Math.sqrt(Math.expm1(LN_S) * Math.exp(LN_S)), nonneg: true,
    ge: (a) => (a <= 0 ? 1 : C.normSf(Math.log(a))),
    two(k) { const hi = this.mean + k * this.sd, lo = this.mean - k * this.sd; return C.normSf(Math.log(hi)) + (lo > 0 ? C.normCdf(Math.log(lo)) : 0); },
    up(k) { return C.normSf(Math.log(this.mean + k * this.sd)); },
    lmgf: (t) => (t <= 0 ? 0 : Infinity), tmax: 0,
  },
  normal: {
    label: "Normal(0, 1)", mean: 0, sd: 1, nonneg: false,
    ge: null,
    two: (k) => 2 * C.upperNormal(k),
    up: (k) => C.upperNormal(k),
    lmgf: (t) => t * t / 2, tmax: Infinity,
  },
};

// two-point law where Markov is an equality at a0: X = a0 with probability m/a0, else 0 (mean m)
const markovExtremal = (m, a0) => ({ label: `X = ${a0} w.p. ${m}/${a0}, else 0`, mean: m, ge: (a) => (a <= 0 ? 1 : a <= a0 ? m / a0 : 0) });
// three-point law where Chebyshev is an equality at k0: X = ±k0 with probability 1/(2 k0²) each, 0 otherwise (mean 0, sd 1)
const chebExtremal = (k0) => ({ label: `X = ±${k0} w.p. 1/(2·${k0}²) each, else 0`, mean: 0, sd: 1, two: (k) => (k <= k0 ? 1 / (k0 * k0) : 0) });

// bounds
const markov = (m, a) => Math.min(1, m / a);
const chebyshev = (k) => Math.min(1, 1 / (k * k));
const cantelli = (k) => 1 / (1 + k * k);
// Chernoff: P(X >= a) <= min over t > 0 of exp(log E e^(tX) − t a), by a fine search over t
function chernoff(law, a) {
  if (!(law.tmax > 0)) return 1;
  let best = 0;
  const top = Number.isFinite(law.tmax) ? law.tmax : 20;
  for (let i = 1; i < 4000; i++) {
    const t = (top * i) / 4000, v = law.lmgf(t) - t * a;
    if (Number.isFinite(v) && v < best) best = v;
  }
  return Math.exp(best);
}

const api = { LAWS, poisPmf, poisSfGe, poisCdf, markovExtremal, chebExtremal, markov, chebyshev, cantelli, chernoff };
if (typeof module !== "undefined" && module.exports) module.exports = api;
else Object.assign(root, api);

})(this);
