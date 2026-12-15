#!/usr/bin/env python3
"""Reference implementation of the Korea net salary calculator (2026 rules).

Used to cross-check the JavaScript in assets/js/tools.js and to fill the static
fallback table on the page. Kept in tests/ so the numbers on the page can be
reproduced without a browser.

Rates (2026):
  National pension 9.5% total, employee 4.75%; base salary capped at 6,590,000
  (floor 410,000), 1 July 2026 - 30 June 2027.
  Health insurance 7.19% total, employee 3.595%.
  Long-term care 13.14% of the health premium (0.9448% of pay), half each.
  Employment insurance (unemployment benefit) 1.8% total, employee 0.9%.
Income tax: 소득세법 제47조 (work deduction), 제50조 (basic deduction 1.5m),
제52조 (insurance premium deduction), 제55조 (rates), 제59조 (wage-earner credit),
제59조의4 (standard credit 130,000). Local income tax 10% of the income tax.
"""

NPS_RATE = 0.0475
NPS_HI = 6590000
NPS_LO = 410000
HEALTH_RATE = 0.03595
LTC_RATE = 0.1314
EMP_RATE = 0.009

BRACKETS = [
    (14000000, 0.06, 0),
    (50000000, 0.15, 1260000),
    (88000000, 0.24, 5760000),
    (150000000, 0.35, 15440000),
    (300000000, 0.38, 19940000),
    (500000000, 0.40, 25940000),
    (1000000000, 0.42, 35940000),
    (float("inf"), 0.45, 65940000),
]


def floor10(v):
    return int(v // 10 * 10)


def work_deduction(gross):
    if gross <= 5000000:
        d = gross * 0.70
    elif gross <= 15000000:
        d = 3500000 + (gross - 5000000) * 0.40
    elif gross <= 45000000:
        d = 7500000 + (gross - 15000000) * 0.15
    elif gross <= 100000000:
        d = 12000000 + (gross - 45000000) * 0.05
    else:
        d = 14750000 + (gross - 100000000) * 0.02
    return min(d, 20000000)


def bracket(base):
    for up, rate, prog in BRACKETS:
        if base <= up:
            return rate, prog
    return 0.45, 65940000


def credit_limit(gross):
    if gross <= 33000000:
        return 740000
    if gross <= 70000000:
        return max(740000 - (gross - 33000000) * 0.008, 660000)
    if gross <= 120000000:
        return max(660000 - (gross - 70000000) * 0.5, 500000)
    return max(500000 - (gross - 120000000) * 0.5, 200000)


def credit_amount(computed):
    if computed <= 1300000:
        return computed * 0.55
    return 715000 + (computed - 1300000) * 0.30


def insurance(monthly_gross, non_taxable):
    taxable = max(0.0, monthly_gross - non_taxable)
    base = min(max(taxable // 1000 * 1000, NPS_LO), NPS_HI)
    nps = floor10(base * NPS_RATE)
    health = floor10(taxable * HEALTH_RATE)
    ltc = floor10(health * LTC_RATE)
    emp = floor10(taxable * EMP_RATE)
    return {"nps": nps, "health": health, "ltc": ltc, "emp": emp}


def tax(monthly_gross, non_taxable, dependents):
    """Returns a dict with the settled annual income tax and the local tax."""
    ins = insurance(monthly_gross, non_taxable)
    gross = max(0.0, monthly_gross - non_taxable) * 12      # 총급여
    wd = work_deduction(gross)
    income = max(0.0, gross - wd)                            # 근로소득금액
    personal = 1500000 * dependents
    pension = ins["nps"] * 12
    premiums = (ins["health"] + ins["ltc"] + ins["emp"]) * 12

    def compute(ded_premiums, standard_credit):
        base = max(0.0, income - personal - pension - (premiums if ded_premiums else 0))
        rate, prog = bracket(base)
        calc = max(0.0, base * rate - prog)
        used = min(credit_amount(calc), credit_limit(gross))
        owed = max(0.0, calc - used - (130000 if standard_credit else 0))
        return base, rate, calc, used, owed

    a = compute(True, False)
    b = compute(False, True)
    base, rate, calc, used, owed = a if a[4] <= b[4] else b
    method = "premiums" if a[4] <= b[4] else "standard"
    return {
        "ins": ins,
        "gross": gross,
        "work_deduction": wd,
        "income": income,
        "base": base,
        "rate": rate,
        "computed": calc,
        "credit": used,
        "income_tax": round(owed),
        "local_tax": round(owed * 0.1),
        "method": method,
    }


def net(monthly_gross, non_taxable, dependents):
    t = tax(monthly_gross, non_taxable, dependents)
    ins_total = sum(t["ins"].values())
    monthly = monthly_gross - ins_total - (t["income_tax"] + t["local_tax"]) / 12
    return monthly, ins_total, t


if __name__ == "__main__":
    print("연봉 3,000만 / 1인 / 식대 20만 (참고: 4대보험 223,490 · 세금 22,900)")
    m, _, t = net(3000000, 200000, 1)
    print("  ", {k: v for k, v in t["ins"].items()}, "ins", sum(t["ins"].values()))
    print("   tax/yr", t["income_tax"], "+local", t["local_tax"],
          "→ per month", round((t["income_tax"] + t["local_tax"]) / 12))
    print("   net/month", round(m), "base", t["base"], "rate", t["rate"])

    print("연봉 4,000만 / 1인 / 식대 20만 (참고: 4대보험 304,450 · 세금 93,080 by table)")
    m, _, t = net(40000000 / 12, 200000, 1)
    print("  ", t["ins"], "ins", sum(t["ins"].values()))
    print("   tax/yr", t["income_tax"], "+local", t["local_tax"],
          "→ per month", round((t["income_tax"] + t["local_tax"]) / 12))
    print("   net/month", round(m), "base", t["base"], "rate", t["rate"], t["method"])

    print()
    print("table (1 dependent, 200k meal allowance)")
    for annual in [24e6, 30e6, 36e6, 40e6, 45e6, 50e6, 60e6, 70e6, 80e6, 100e6, 150e6]:
        m, ins, t = net(annual / 12, 200000, 1)
        print(f"  {int(annual/10000):>5,}만  gross/mo {round(annual/12):>10,}  ins {ins:>8,}"
              f"  tax/mo {round((t['income_tax']+t['local_tax'])/12):>8,}"
              f"  net/mo {round(m):>10,}  net/yr {round(m*12):>12,}")
