// node tools/check.js  ->  prints the numbers quoted in the report
const P = require("../poisson.js");
const R = require("../regression.js");
const D = require("../data.js");
const fs = require("fs"), path = require("path");

const lambda = 2, M = 5000, K = 10, T0 = 3;
for (const [method, p] of [["slots", 0.001], ["slots", 0.1], ["exp"], ["uniform"]]) {
  const t0 = Date.now();
  const paths = P.simulate(method, lambda, M, K, T0, 2024, p);
  const g = P.gaps(paths, K), all = g.flat();
  const ks = P.ksStat(all, (t) => P.expCdf(t, lambda));
  console.log(`\n${method}${p ? " p=" + p : ""} (${Date.now() - t0} ms)  gaps n=${all.length} mean ${P.mean(all).toFixed(4)} var ${P.variance(all).toFixed(4)} KS ${ks.toFixed(4)} p ${P.ksPvalue(ks, all.length).toFixed(3)}`);
  console.log("  corr(T1,T2)", P.corr(g.map((v) => v[0]), g.map((v) => v[1])).toFixed(4), " corr(T1,T2) lag-1 pooled",
    P.corr(g.flatMap((v) => v.slice(0, -1)), g.flatMap((v) => v.slice(1))).toFixed(4));
  const s = 0.5, t = 0.5, over = all.filter((v) => v > s);
  console.log("  memoryless: P(T>s+t|T>s)", (over.filter((v) => v > s + t).length / over.length).toFixed(4), " P(T>t)", (all.filter((v) => v > t).length / all.length).toFixed(4), " exact", Math.exp(-lambda * t).toFixed(4));
  for (const k of [1, 2, 3, 5, 10]) {
    const sk = paths.map((a) => a[k - 1]);
    const d = P.ksStat(sk, (x) => P.erlangCdf(x, k, lambda));
    console.log(`  S_${k}: mean ${P.mean(sk).toFixed(4)} (${(k / lambda).toFixed(4)}) var ${P.variance(sk).toFixed(4)} (${(k / lambda ** 2).toFixed(4)}) KS ${d.toFixed(4)} p ${P.ksPvalue(d, M).toFixed(3)}`);
  }
  const counts = paths.map((a) => P.countBy(a, T0)), gof = P.poissonGof(counts, lambda * T0);
  console.log(`  N(${T0}): mean ${P.mean(counts).toFixed(4)} var ${P.variance(counts).toFixed(4)} (${lambda * T0}) chi2 ${gof.x2.toFixed(2)} df ${gof.df} p ${gof.p.toFixed(3)}`);
}

// special functions
console.log("\nerlangCdf(1.3, 3, 2)", P.erlangCdf(1.3, 3, 2), " integral of the density", (() => { let s = 0, h = 1.3 / 2e5; for (let i = 0; i < 2e5; i++) s += P.erlangPdf((i + 0.5) * h, 3, 2) * h; return s; })());
console.log("ksPvalue(0.0061, 50000)", P.ksPvalue(0.0061, 50000), " chi2Sf(11.07, 5)", P.chi2Sf(11.0705, 5));

// regression
function show(name, x, y) {
  const c = R.compare(x, y);
  console.log(`\n${name} n=${c.n} r=${c.r.toPrecision(12)} r^2=${(c.r ** 2).toPrecision(12)}`);
  for (const f of [c.lin, c.quad]) console.log(`  deg ${f.deg}: coef ${f.c.map((v) => v.toPrecision(12)).join(" ")} SSE ${f.sse.toPrecision(12)} R2 ${f.R2.toPrecision(12)} r(y,yhat)^2 ${(f.rYhat ** 2).toPrecision(12)} adj ${f.adjR2.toPrecision(12)}  sums e, ex, ex2, e yhat: ${[f.sumE, f.sumEX, f.sumEX2, f.sumEYh].map((v) => v.toExponential(1)).join(" ")}`);
  console.log(`  partial ${c.partial.toPrecision(12)} F ${c.F.toPrecision(12)} p ${c.pF.toPrecision(6)} vertex ${c.vertex.toPrecision(6)}`);
}
show("cars", D.CARS.speed, D.CARS.dist);
show("Anscombe II", D.ANSCOMBE2.x, D.ANSCOMBE2.y);
const g = R.pairs(R.parseCSV(fs.readFileSync(path.join(__dirname, "..", "galton.csv"), "utf8")), 0, 1, 2);
show("Galton", g.x, g.y);
const xs = [-3, -2, -1, 0, 1, 2, 3];
show("y = x^2", xs, xs.map((v) => v * v));
show("cars shifted by 1e4", D.CARS.speed.map((v) => v + 1e4), D.CARS.dist);
