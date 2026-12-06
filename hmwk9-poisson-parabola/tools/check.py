# python tools/check.py  ->  exact least-squares fits with rational arithmetic (standard library only)
import csv, os, re, math
from fractions import Fraction as F

here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, "..", "data.js"), encoding="utf8").read()
arr = lambda name: [F(v) for v in re.search(name + r": \[([^\]]*)\]", src).group(1).split(",")]

def solve(A, b):
    """Gauss-Jordan elimination, exact"""
    n = len(A); M = [row[:] + [b[i]] for i, row in enumerate(A)]
    for c in range(n):
        p = next(r for r in range(c, n) if M[r][c] != 0); M[c], M[p] = M[p], M[c]
        for r in range(n):
            if r != c and M[r][c] != 0:
                f = M[r][c] / M[c][c]; M[r] = [u - f * v for u, v in zip(M[r], M[c])]
    return [M[i][n] / M[i][i] for i in range(n)]

def fit(x, y, w, deg):
    S = lambda k: sum(wi * xi ** k for xi, wi in zip(x, w))
    T = lambda k: sum(wi * xi ** k * yi for xi, yi, wi in zip(x, y, w))
    return solve([[S(i + j) for j in range(deg + 1)] for i in range(deg + 1)], [T(i) for i in range(deg + 1)])

def report(name, x, y, w=None):
    w = w or [1] * len(x); n = sum(w); my = sum(wi * yi for yi, wi in zip(y, w)) / n
    sst = sum(wi * (yi - my) ** 2 for yi, wi in zip(y, w))
    mx = sum(wi * xi for xi, wi in zip(x, w)) / n
    sxx = sum(wi * (xi - mx) ** 2 for xi, wi in zip(x, w)); sxy = sum(wi * (xi - mx) * (yi - my) for xi, yi, wi in zip(x, y, w))
    r2 = sxy ** 2 / (sxx * sst)
    out = {}
    for deg in (1, 2):
        c = fit(x, y, w, deg)
        yh = [sum(ck * xi ** k for k, ck in enumerate(c)) for xi in x]
        sse = sum(wi * (yi - h) ** 2 for yi, h, wi in zip(y, yh, w))
        R2 = 1 - sse / sst
        # squared correlation between y and fitted values
        mh = sum(wi * h for h, wi in zip(yh, w)) / n
        c_yh = sum(wi * (yi - my) * (h - mh) for yi, h, wi in zip(y, yh, w))
        v_h = sum(wi * (h - mh) ** 2 for h, wi in zip(yh, w))
        ryh2 = c_yh ** 2 / (sst * v_h) if v_h else None  # undefined when the fitted values are constant
        out[deg] = (c, sse, R2)
        print(f"{name} deg {deg}: coef", ["%.12g" % v for v in c], "SSE %.12g R2 %.12g" % (sse, R2), " R2 == r(y,yhat)^2:", "undefined" if ryh2 is None else R2 == ryh2)
    print(f"  n {n}  r^2 %.12g  linear R2 == r^2: {out[1][2] == r2}" % r2)
    sse1, sse2 = out[1][1], out[2][1]
    Fst = (sse1 - sse2) / (sse2 / (n - 3)) if sse2 else math.inf; p2 = 1 - sse2 / sse1
    print("  partial r^2(y, x^2 | x) %.12g   check R2q == r2 + (1-r2) p2: %s   F %.12g   adj R2 lin %.12g quad %.12g"
          % (p2, out[2][2] == r2 + (1 - r2) * p2, Fst, 1 - (1 - out[1][2]) * (n - 1) / (n - 2), 1 - (1 - out[2][2]) * (n - 1) / (n - 3)))

report("cars", arr("speed"), arr("dist"))
src2 = src[src.index("ANSCOMBE2"):]
report("Anscombe II", [F(v) for v in re.search(r"x: \[([^\]]*)\]", src2).group(1).split(",")], [F(v) for v in re.search(r"y: \[([^\]]*)\]", src2).group(1).split(",")])
g = [(F(r["parent"]), F(r["child"]), int(r["freq"])) for r in csv.DictReader(open(os.path.join(here, "..", "galton.csv")))]
report("Galton", [t[0] for t in g], [t[1] for t in g], [t[2] for t in g])
# symmetric design: x = -3..3, y = x^2 exactly: r = 0, parabola R2 = 1
report("y = x^2", [F(v) for v in range(-3, 4)], [F(v * v) for v in range(-3, 4)])
