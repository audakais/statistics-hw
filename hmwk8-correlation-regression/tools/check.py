# python tools/check.py  ->  exact check of the page's results with rational arithmetic (standard library only)
import csv, os, math
from fractions import Fraction as F

here = os.path.dirname(os.path.abspath(__file__))
rows = [(F(r["parent"]), F(r["child"]), int(r["freq"])) for r in csv.DictReader(open(os.path.join(here, "..", "galton.csv")))]

def solve(data):
    """both regressions from the normal equations (Cramer's rule on raw sums), r^2 from its definition"""
    n = sum(f for _, _, f in data)
    sx = sum(x * f for x, _, f in data); sy = sum(y * f for _, y, f in data)
    sxx = sum(x * x * f for x, _, f in data); syy = sum(y * y * f for _, y, f in data)
    sxy = sum(x * y * f for x, y, f in data)
    def line(su, sv, suu, suv):
        det = n * suu - su * su
        return (sv * suu - su * suv) / det, (n * suv - su * sv) / det
    a, b = line(sx, sy, sxx, sxy)
    a2, b2 = line(sy, sx, syy, sxy)
    mx, my = sx / n, sy / n
    Sxx = sum((x - mx) ** 2 * f for x, _, f in data)
    Syy = sum((y - my) ** 2 * f for _, y, f in data)
    Sxy = sum((x - mx) * (y - my) * f for x, y, f in data)
    sse = sum((y - a - b * x) ** 2 * f for x, y, f in data)
    r2 = Sxy ** 2 / (Sxx * Syy)
    return dict(n=n, mx=mx, my=my, Sxx=Sxx, Syy=Syy, Sxy=Sxy, a=a, b=b, a2=a2, b2=b2, r2=r2, sse=sse)

def show(name, data):
    s = solve(data)
    r = math.copysign(math.sqrt(s["r2"]), s["Sxy"])
    print(name, "n =", s["n"])
    print("  means", "%.15g %.15g" % (s["mx"], s["my"]), " sd (n-1)", "%.15g %.15g" % (math.sqrt(s["Sxx"] / (s["n"] - 1)), math.sqrt(s["Syy"] / (s["n"] - 1))))
    print("  Sxx Syy Sxy", "%.15g %.15g %.15g" % (s["Sxx"], s["Syy"], s["Sxy"]))
    print("  y on x:", "%.15g %.15g" % (s["a"], s["b"]), "  x on y:", "%.15g %.15g" % (s["a2"], s["b2"]))
    print("  r", "%.15g" % r, " sse", "%.15g" % s["sse"])
    print("  b * b' == r^2 exactly:", s["b"] * s["b2"] == s["r2"], "  SSE == Syy (1 - r^2) exactly:", s["sse"] == s["Syy"] * (1 - s["r2"]))

show("Galton", rows)
show("Galton without open classes", [t for t in rows if 64 < t[0] < 73 and F("61.7") < t[1] < F("73.7")])
show("small example", [(F(x), F(y), 1) for x, y in zip([1, 2, 3, 4, 5], [10, 8, 7, 7, 3])])
X = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5]
A = {"I": (X, "8.04 6.95 7.58 8.81 8.33 9.96 7.24 4.26 10.84 4.82 5.68"),
     "II": (X, "9.14 8.14 8.74 8.77 9.26 8.10 6.13 3.10 9.13 7.26 4.74"),
     "III": (X, "7.46 6.77 12.74 7.11 7.81 8.84 6.08 5.39 8.15 6.42 5.73"),
     "IV": ([8] * 7 + [19] + [8] * 3, "6.58 5.76 7.71 8.84 8.47 7.04 5.25 12.50 5.56 7.91 6.89")}
for k, (x, y) in A.items():
    show("Anscombe " + k, [(F(u), F(v), 1) for u, v in zip(x, y.split())])
