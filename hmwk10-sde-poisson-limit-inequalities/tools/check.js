// node tools/check.js  ->  prints the numbers quoted in the report
const C = require("../common.js"), S = require("../sde.js"), M = require("../multinomial.js"), B = require("../bounds.js");

// ---- GBM and OU
const P = { S0: 100, mu: 0.08, sigma: 0.3, X0: 100, m: 100, theta: 1.5, s: 30, T: 5, steps: 500, M: 2000, lambda: 400, seed: 10 };
for (const noiseKind of ["gauss", "poisson", "walk"]) {
  const t0 = Date.now(), r = S.simulate({ ...P, noiseKind });
  const last = P.steps, g = S.gbmTheory(P, P.T), o = S.ouTheory(P, P.T);
  const ST = r.gbm[last], XT = r.ou[last];
  const lz = Array.from(ST, (v) => (Math.log(v / P.S0) - (P.mu - P.sigma ** 2 / 2) * P.T) / (P.sigma * Math.sqrt(P.T)));
  const oz = Array.from(XT, (v) => (v - o.mean) / o.sd);
  const dg = C.ksStat(lz, C.normCdf), dou = C.ksStat(oz, C.normCdf);
  console.log(`\n${noiseKind} (${Date.now() - t0} ms)`);
  console.log(`  GBM T=5: mean ${C.mean(ST).toFixed(2)} (${g.mean.toFixed(2)}) sd ${Math.sqrt(C.variance(ST)).toFixed(2)} (${g.sd.toFixed(2)}) median ${C.quantile(Float64Array.from(ST).sort(), 0.5).toFixed(2)} (${g.q(0).toFixed(2)}) P(S>S0) ${(ST.filter((v) => v > P.S0).length / P.M).toFixed(3)} (${g.pUp.toFixed(3)}) KS ${dg.toFixed(4)} p ${C.ksPvalue(dg, P.M).toFixed(3)}`);
  console.log(`  Euler GBM mean ${C.mean(r.gbmE[last]).toFixed(2)} (theory of the scheme ${(P.S0 * (1 + P.mu * r.dt) ** P.steps).toFixed(2)}) min ${Math.min(...r.gbmE[last]).toFixed(3)}  mean|exact-Euler| ${C.mean(Array.from(ST, (v, i) => Math.abs(v - r.gbmE[last][i]))).toFixed(3)}`);
  console.log(`  OU T=5: mean ${C.mean(XT).toFixed(2)} (${o.mean.toFixed(2)}) sd ${Math.sqrt(C.variance(XT)).toFixed(3)} (${o.sd.toFixed(3)} stationary ${(P.s / Math.sqrt(2 * P.theta)).toFixed(3)}) KS ${dou.toFixed(4)} p ${C.ksPvalue(dou, P.M).toFixed(3)}  Euler sd ${Math.sqrt(C.variance(r.ouE[last])).toFixed(3)} (scheme ${(P.s * Math.sqrt(P.steps ? r.dt / (1 - (1 - P.theta * r.dt) ** 2) : 0)).toFixed(3)})`);
  const k1 = 300, h = 50; // t = 3 and t + 0.5
  console.log(`  OU corr(X_3, X_3.5) ${C.corr(r.ou[k1], r.ou[k1 + h]).toFixed(4)} (e^-0.75 = ${Math.exp(-P.theta * 0.5).toFixed(4)})  GBM corr of log-returns ${C.corr(Array.from(r.gbm[k1], (v, i) => Math.log(v / r.gbm[k1 - h][i])), Array.from(r.gbm[k1 + h], (v, i) => Math.log(v / r.gbm[k1][i]))).toFixed(4)}`);
  console.log(`  W_T: mean ${C.mean(r.W[last]).toFixed(4)} var ${C.variance(r.W[last]).toFixed(4)} (5)`);
}
const g5 = S.gbmTheory(P, 5);
console.log("\nGBM drift of log", P.mu - P.sigma ** 2 / 2, " P(S_5 < S_0)", (1 - g5.pUp).toFixed(4), " 5%/95%", g5.q(-1.6448536269514722).toFixed(2), g5.q(1.6448536269514722).toFixed(2));
const P2 = { ...P, mu: 0.03, sigma: 0.4 };
console.log("mu=0.03 sigma=0.4: drift of log", P2.mu - P2.sigma ** 2 / 2, " mean at 5", S.gbmTheory(P2, 5).mean.toFixed(2), " median", S.gbmTheory(P2, 5).q(0).toFixed(2), " P(S_5<S_0)", (1 - S.gbmTheory(P2, 5).pUp).toFixed(3), " mean/median at 50", (S.gbmTheory(P2, 50).mean).toFixed(1), S.gbmTheory(P2, 50).q(0).toFixed(2));

// ---- multinomial
for (const n of [20, 50, 100, 1000, 10000, 100000]) console.log("n", n, "TV(2 cats, L=7)", M.tvExact(n, 7).toPrecision(8), "n*TV", (n * M.tvExact(n, 7)).toFixed(4), "Le Cam", (49 / n).toPrecision(4));
const x = M.sampleMultinomial(100, [2, 5], 20000, 3);
console.log("sim n=100: means", C.mean(x[0]).toFixed(4), C.mean(x[1]).toFixed(4), "vars", C.variance(x[0]).toFixed(4), C.variance(x[1]).toFixed(4), "corr", C.corr(x[0], x[1]).toFixed(4), "exact corr", (-Math.sqrt((0.02 * 0.05) / (0.98 * 0.95))).toFixed(4));

// ---- inequalities
for (const k of [1.5, 2, 3]) console.log("k", k, Object.entries(B.LAWS).map(([key, L]) => `${key} ${L.two(k).toFixed(4)}`).join(" "), " cheb", B.chebyshev(k).toFixed(4), " cantelli", B.cantelli(k).toFixed(4), " normal one-sided", B.LAWS.normal.up(k).toFixed(4));
for (const a of [2, 4, 8]) console.log("a", a, Object.entries(B.LAWS).filter(([, L]) => L.nonneg).map(([key, L]) => `${key} ${L.ge(a).toFixed(4)} markov ${B.markov(L.mean, a).toFixed(4)}`).join(" | "));
console.log("Poisson(4) P(X>=10)", B.LAWS.pois.ge(10).toExponential(3), "markov", (0.4).toFixed(3), "cheb one-sided via two", (4 / 36).toFixed(4), "cantelli", (4 / (4 + 36)).toFixed(4), "chernoff", B.chernoff(B.LAWS.pois, 10).toExponential(3), "closed form", Math.exp(-4 + 10 - 10 * Math.log(10 / 4)).toExponential(3));
console.log("normal P(X>=3)", C.upperNormal(3).toExponential(3), "chernoff", B.chernoff(B.LAWS.normal, 3).toExponential(3), "e^-4.5", Math.exp(-4.5).toExponential(3));
