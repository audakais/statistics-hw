"use strict";

// Brownian motion from three noise sources, Geometric Brownian Motion and Ornstein–Uhlenbeck.

(function (root) {

const C = typeof module !== "undefined" && module.exports ? require("./common.js") : root;

// Standardised increments xi (mean 0, variance 1), one per time step of length dt.
//   "gauss":   standard normal (Box–Muller)
//   "poisson": compensated Poisson process of HW9 with rate lambda:
//              xi = (N(dt) − lambda dt) / sqrt(lambda dt), N(dt) ~ Poisson(lambda dt)
//   "walk":    ±1 with probability 1/2 each (simple random walk)
function noise(kind, u, dt, lambda) {
  if (kind === "gauss") return C.normalGen(u);
  if (kind === "walk") return () => (u() < 0.5 ? -1 : 1);
  const mu = lambda * dt, e = Math.exp(-mu), sd = Math.sqrt(mu);
  return () => {
    // Poisson count by inversion of its CDF
    const v = u();
    let k = 0, p = e, F = p;
    while (v > F && k < 10000) { k++; p *= mu / k; F += p; }
    return (k - mu) / sd;
  };
}

// Simulates M paths of both processes on the grid 0, dt, ..., T, driven by the SAME increments.
//   GBM  dS = mu S dt + sigma S dW:        exact  S += S·exp((mu − sigma²/2) dt + sigma sqrt(dt) xi)
//                                          Euler  S += S·(mu dt + sigma sqrt(dt) xi)
//   OU   dX = theta (m − X) dt + s dW:     exact  X = m + (X − m) e^(−theta dt) + s sqrt((1 − e^(−2 theta dt)) / (2 theta)) xi
//                                          Euler  X += theta (m − X) dt + s sqrt(dt) xi
// Returns, for every grid point, all M values (for statistics) and the full paths of the first `keep` paths.
function simulate(p) {
  const { M, T, steps, noiseKind, lambda, seed, keep = 25 } = p;
  const dt = T / steps, u = C.rng(seed), xi = noise(noiseKind, u, dt, lambda);
  const sq = Math.sqrt(dt);
  const gDrift = (p.mu - p.sigma ** 2 / 2) * dt, gVol = p.sigma * sq;
  const a = Math.exp(-p.theta * dt), oVol = p.s * Math.sqrt((1 - a * a) / (2 * p.theta));
  const gbm = [], ou = [], gbmE = [], ouE = [], W = [];
  for (let k = 0; k <= steps; k++) { gbm.push(new Float64Array(M)); ou.push(new Float64Array(M)); gbmE.push(new Float64Array(M)); ouE.push(new Float64Array(M)); W.push(new Float64Array(M)); }
  for (let j = 0; j < M; j++) {
    let S = p.S0, X = p.X0, SE = p.S0, XE = p.X0, w = 0;
    gbm[0][j] = S; ou[0][j] = X; gbmE[0][j] = SE; ouE[0][j] = XE; W[0][j] = 0;
    for (let k = 1; k <= steps; k++) {
      const z = xi();
      w += sq * z;
      S *= Math.exp(gDrift + gVol * z);
      X = p.m + (X - p.m) * a + oVol * z;
      SE *= 1 + p.mu * dt + gVol * z;
      XE += p.theta * (p.m - XE) * dt + p.s * sq * z;
      gbm[k][j] = S; ou[k][j] = X; gbmE[k][j] = SE; ouE[k][j] = XE; W[k][j] = w;
    }
  }
  return { dt, gbm, ou, gbmE, ouE, W };
}

// ---------------------------------------------------------------- theory

const gbmTheory = (p, t) => {
  const mean = p.S0 * Math.exp(p.mu * t);
  return {
    mean,
    sd: mean * Math.sqrt(Math.expm1(p.sigma ** 2 * t)),
    q: (z) => p.S0 * Math.exp((p.mu - p.sigma ** 2 / 2) * t + p.sigma * Math.sqrt(t) * z), // quantile at the normal quantile z
    pUp: C.normCdf(((p.mu - p.sigma ** 2 / 2) * Math.sqrt(t)) / p.sigma), // P(S_t > S_0)
  };
};

const ouTheory = (p, t) => {
  const mean = p.m + (p.X0 - p.m) * Math.exp(-p.theta * t);
  const sd = p.s * Math.sqrt(-Math.expm1(-2 * p.theta * t) / (2 * p.theta));
  return { mean, sd, q: (z) => mean + sd * z };
};

const api = { noise, simulate, gbmTheory, ouTheory };
if (typeof module !== "undefined" && module.exports) module.exports = api;
else Object.assign(root, api);

})(this);
