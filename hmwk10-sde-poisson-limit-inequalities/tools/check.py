# python tools/check.py  ->  independent values in high precision (standard library only)
from decimal import Decimal as D, getcontext
from fractions import Fraction as F
import math
getcontext().prec = 60

def poisson(s, L):
    return D(L) ** s * (-D(L)).exp() / math.factorial(s)

def tv_multinomial_poisson(n, lams):
    """total variation between Multinomial(n; lam_i/n, rest) and independent Poisson(lam_i), two categories,
    summed over the whole grid of (x1, x2): this does not use the reduction to the total s"""
    l1, l2 = lams; L = l1 + l2
    p1, p2 = F(l1, n), F(l2, n)
    top = 80
    d = D(0); mass_m = D(0); mass_q = D(0)
    for x1 in range(top):
        for x2 in range(top - x1):
            q = poisson(x1, l1) * poisson(x2, l2)
            if x1 + x2 <= n:
                m = F(math.factorial(n), math.factorial(x1) * math.factorial(x2) * math.factorial(n - x1 - x2)) * p1 ** x1 * p2 ** x2 * (1 - p1 - p2) ** (n - x1 - x2)
                m = D(m.numerator) / D(m.denominator)
            else:
                m = D(0)
            d += abs(m - q); mass_m += m; mass_q += q
    # mass outside the grid, where the two terms can only add up to at most (1 - mass_m) + (1 - mass_q)
    rest = (1 - mass_m) + (1 - mass_q)
    return d / 2, rest

for n in (20, 50, 100, 1000):
    tv, rest = tv_multinomial_poisson(n, (2, 5))
    print("n", n, "TV", "%.10g" % tv, " (mass outside the grid < %.1e)" % rest)

# binomial against Poisson, same n: the page says the two distances are equal
for n in (20, 100):
    p = F(7, n)
    tv = sum(abs(D((F(math.comb(n, s)) * p ** s * (1 - p) ** (n - s)).numerator) / D((F(math.comb(n, s)) * p ** s * (1 - p) ** (n - s)).denominator) - poisson(s, 7)) for s in range(n + 1))
    tv += 1 - sum(poisson(s, 7) for s in range(n + 1))
    print("n", n, "TV binomial vs Poisson", "%.10g" % (tv / 2))

# tails used in the inequality tables
erfc = math.erfc
for k in (1.5, 2, 3):
    print("k", k, "normal two-sided %.4f" % erfc(k / math.sqrt(2)), " exp two-sided %.4f" % (math.exp(-(1 + k)) + (1 - math.exp(-(1 - k)) if k < 1 else 0)),
          " lognormal two-sided %.4f" % (0.5 * erfc(math.log(math.exp(0.5) + k * math.sqrt((math.e - 1) * math.e)) / math.sqrt(2))))
pois4 = lambda a: 1 - sum(poisson(j, 4) for j in range(a))
print("Poisson(4): P(X>=8) %.4f  P(X>=10) %.4e  P(X<=0) %.4f" % (pois4(8), pois4(10), poisson(0, 4)))
print("Chernoff Poisson(4), a=10: %.4e" % math.exp(-4 + 10 - 10 * math.log(10 / 4)))
