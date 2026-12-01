// node tools/check.js  ->  prints the numbers quoted in the report
const C = require("../correlation.js");
const D = require("../data.js");
const g = (v) => v.toPrecision(15);

function show(name, x, y) {
  const s = C.analyse(x, y), w = C.welford(x, y);
  console.log(name, "n =", s.n, "\n  means", g(s.mx), g(s.my), " sd (n-1)", g(Math.sqrt(s.Sxx / (s.n - 1))), g(Math.sqrt(s.Syy / (s.n - 1))));
  console.log("  Sxx Syy Sxy", g(s.Sxx), g(s.Syy), g(s.Sxy), "  welford", g(w.Sxx), g(w.Syy), g(w.Sxy));
  console.log("  y on x:", g(s.yx.a), g(s.yx.b), "  x on y:", g(s.xy.a), g(s.xy.b));
  console.log("  r", g(s.r), " geometric mean", g(s.geo), " difference", (s.r - s.geo).toExponential(1), " sse", g(s.sse));
  return s;
}

const t = C.parseCSV(D.GALTON_CSV), { x, y } = C.pairs(t, 0, 1, 2);
const s = show("Galton", x, y);
show("small example", D.SMALL.x, D.SMALL.y);
for (const k of Object.keys(D.ANSCOMBE)) show("Anscombe " + k, D.ANSCOMBE[k].x, D.ANSCOMBE[k].y);

console.log("\nGalton 2/3, 1/3 ->", Math.sqrt(2 / 9), " r^2", s.r ** 2, " 1/b'", 1 / s.xy.b, " Sxx/Syy", s.Sxx / s.Syy);
for (const v of [72.5, 64.5]) console.log("parent", v, "deviation", v - s.mx, "predicted child", s.yx.a + s.yx.b * v, "deviation", s.yx.b * (v - s.mx));
for (const v of [72.2, 64.2]) console.log("child", v, "deviation", v - s.my, "predicted parent", s.xy.a + s.xy.b * v, "deviation", s.xy.b * (v - s.my));

console.log("\nzero correlation, n = 2000");
for (const k of Object.keys(C.CASES)) {
  const c = C.sampleCase(k, 2000, 5), sq = (v) => v.map((q) => q * q);
  console.log(" ", k, "r(X,Y)", C.pearson(c.x, c.y).toFixed(4), " r(X²,Y²)", C.pearson(sq(c.x), sq(c.y)).toFixed(4), "exact", C.CASES[k].rho2.toFixed(4));
}
for (const n of [10, 100, 1000]) { const q = C.spreadOfR(n, 2000, 8); console.log("  n", n, "mean r", q.mean.toFixed(4), "sd r", q.sd.toFixed(4), "1/sqrt(n-1)", (1 / Math.sqrt(n - 1)).toFixed(4)); }
for (const rho of [-0.8, 0, 0.6]) { const c = C.bivariate(rho, 200, 3); console.log("  rho", rho, "r", C.pearson(c.x, c.y).toFixed(4)); }

// numerical stability: the same points far from the origin
const far = C.analyse(D.SMALL.x.map((v) => v + 1e8), D.SMALL.y.map((v) => v + 1e8));
console.log("\nsmall example shifted by 1e8: b", far.yx.b, "b'", far.xy.b, "r", far.r, "geo", far.geo);
