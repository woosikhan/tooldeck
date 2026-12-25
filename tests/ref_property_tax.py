#!/usr/bin/env python3
"""Reference implementation of the Korea property tax (재산세) and comprehensive
real estate tax (종합부동산세) calculator logic, used to check the JS in tools.js
and to generate the static comparison-table fallback.

Legal basis (2026, as checked 25 Dec 2026):
  * 지방세법 [시행 2026-07-01, 법률 제21308호] 제110조 (과세표준 = 공시가격 × 공정시장가액비율),
    제111조①3나목 (주택 표준세율), 제111조의2① (1세대 1주택 특례세율, 공시가격 9억 이하),
    제112조①1 (도시지역분 0.14%), 제151조①1 (지방교육세 = 재산세액의 20%), 제115조 (7월·9월 1/2)
  * 지방세법 시행령 [시행 2026-12-03, 대통령령 제36878호] 제109조①2 (공정시장가액비율:
    주택 60%; 2026년 1세대 1주택 43%/44%/45%)
  * 종합부동산세법 [시행 2026-01-01, 법률 제21224호] 제8조 (기본공제 9억, 1세대 1주택 12억),
    제9조① (세율), ③ (재산세 공제), ⑤~⑨ (고령자·장기보유 세액공제, 합계 80% 한도)
  * 종합부동산세법 시행령 제2조의4 (공정시장가액비율 60%), 제4조의2·제4조의3 (재산세 공제 산식)
  * 농어촌특별세법 제5조①8호 (종부세액의 20%), 제9조① (분납)
"""

EOK = 100_000_000


def floor10(v):
    return int(v // 10 * 10)


def round0(v):
    # JS Math.round for positive numbers: half up
    return int(v + 0.5)


# ---------- 재산세 ----------

def pt_ratio(price, one, mode="auto"):
    """공정시장가액비율. mode: auto | 60 | 45 | 44 | 43"""
    if mode != "auto":
        return int(mode) / 100.0
    if one:
        if price <= 3 * EOK:
            return 0.43
        if price <= 6 * EOK:
            return 0.44
        return 0.45
    return 0.60


def pt_standard_tax(base):
    """지방세법 제111조①3나목 표준세율 → 재산세 본세 (10원 미만 절사)."""
    if base <= 60_000_000:
        t = base * 0.001
    elif base <= 150_000_000:
        t = 60_000 + (base - 60_000_000) * 0.0015
    elif base <= 300_000_000:
        t = 195_000 + (base - 150_000_000) * 0.0025
    else:
        t = 570_000 + (base - 300_000_000) * 0.004
    return floor10(t)


def pt_special_tax(base):
    """지방세법 제111조의2① 1세대 1주택 특례세율 (공시가격 9억 이하)."""
    if base <= 60_000_000:
        t = base * 0.0005
    elif base <= 150_000_000:
        t = 30_000 + (base - 60_000_000) * 0.001
    elif base <= 300_000_000:
        t = 120_000 + (base - 150_000_000) * 0.002
    else:
        t = 420_000 + (base - 300_000_000) * 0.0035
    return floor10(t)


def pt_bracket(base, special):
    """Return the rate (%) of the bracket the base falls in."""
    if base <= 60_000_000:
        return 0.05 if special else 0.1
    if base <= 150_000_000:
        return 0.1 if special else 0.15
    if base <= 300_000_000:
        return 0.2 if special else 0.25
    return 0.35 if special else 0.4


def property_tax(price, one, mode="auto"):
    """Returns dict with base, ratio, special, tax, urban, edu, total, july, sep."""
    ratio = pt_ratio(price, one, mode)
    base = round0(price * ratio)
    special = one and price <= 9 * EOK
    tax = pt_special_tax(base) if special else pt_standard_tax(base)
    urban = floor10(base * 0.0014)
    edu = floor10(tax * 0.20)
    total = tax + urban + edu
    if total <= 200_000:
        july, sep = total, 0
    else:
        july = floor10(total / 2.0)
        sep = total - july
    return {
        "ratio": ratio, "base": base, "special": special, "rate": pt_bracket(base, special),
        "tax": tax, "urban": urban, "edu": edu, "total": total, "july": july, "sep": sep,
    }


# ---------- 종합부동산세 ----------

JB_BRACKETS_2 = [  # 2주택 이하 (및 1세대 1주택): 상한, 세율, 누진공제
    (3 * EOK, 0.005, 0),
    (6 * EOK, 0.007, 600_000),
    (12 * EOK, 0.010, 2_400_000),
    (25 * EOK, 0.013, 6_000_000),
    (50 * EOK, 0.015, 11_000_000),
    (94 * EOK, 0.020, 36_000_000),
    (float("inf"), 0.027, 101_800_000),
]
JB_BRACKETS_3 = [
    (3 * EOK, 0.005, 0),
    (6 * EOK, 0.007, 600_000),
    (12 * EOK, 0.010, 2_400_000),
    (25 * EOK, 0.020, 14_400_000),
    (50 * EOK, 0.030, 39_400_000),
    (94 * EOK, 0.040, 89_400_000),
    (float("inf"), 0.050, 183_400_000),
]


def jb_gross(base, three_or_more):
    table = JB_BRACKETS_3 if three_or_more else JB_BRACKETS_2
    for cap, rate, cut in table:
        if base <= cap:
            return {"rate": rate * 100, "cut": cut, "gross": round0(base * rate - cut)}
    raise ValueError


def jb_calc(price, kind="one", age=0, hold=0, joint=False):
    """kind: one | two | three. age/hold in percent (0/20/30/40, 0/20/40/50)."""
    three = kind == "three"
    deduct = 12 * EOK if kind == "one" else 9 * EOK

    if joint and kind == "one":
        # 공동명의 1주택자 특례 (종부세법 제10조의2): 50:50, 각자 9억 공제, 2주택 이하 세율,
        # 지정 1명에게 고령자·장기보유 공제.
        q_ratio = pt_ratio(price, True)  # 43/44/45 by 공시가격
        share = price / 2.0
        ex = max(0.0, share - 9 * EOK)
        base_each = round0(ex * 0.60)
        g_each = jb_gross(base_each, False)["gross"] if base_each > 0 else 0
        d_each = round0(base_each * q_ratio * 0.004) if base_each > 0 else 0
        net_each = max(0, g_each - d_each)
        credit_rate = min(80, age + hold) / 100.0
        credit = round0(net_each * credit_rate)
        tax = floor10(net_each - credit) + floor10(net_each)
        rural = floor10(tax * 0.20)
        total = tax + rural
        br = jb_gross(base_each, False) if base_each > 0 else {"rate": 0.5, "cut": 0, "gross": 0}
        return {
            "joint": True, "deduct": 9 * EOK, "excess": max(0.0, share - 9 * EOK),
            "base": base_each * 2, "base_each": base_each, "rate": br["rate"], "cut": br["cut"],
            "gross": g_each * 2, "gross_each": g_each, "pt_ded": d_each * 2, "pt_ded_each": d_each,
            "credit_rate": credit_rate * 100, "credit": credit, "tax": tax, "rural": rural, "total": total,
            "share": share,
        }

    excess = max(0.0, price - deduct)
    base = round0(excess * 0.60)
    if base <= 0:
        return {
            "joint": False, "deduct": deduct, "excess": excess, "base": 0, "rate": 0, "cut": 0,
            "gross": 0, "pt_ded": 0, "credit_rate": 0, "credit": 0, "tax": 0, "rural": 0, "total": 0,
        }
    br = jb_gross(base, three)
    gross = br["gross"]
    q_ratio = pt_ratio(price, kind == "one")
    # 공제할 재산세액: 재산세 본세 × (종부세 과세표준 × 재산세 공정시장가액비율 × 0.4%) ÷ 표준세율 산정 재산세
    # (단일 주택·표준세율 고지 가정이면 분모가 상쇄되어 과세표준 × 재산세 공정시장가액비율 × 0.4%)
    if kind == "one" and price <= 9 * EOK:
        actual = pt_special_tax(round0(price * q_ratio))
        std = pt_standard_tax(round0(price * q_ratio))
        num = round0(base * q_ratio * 0.004)
        pt_ded = round0(actual * num / std) if std > 0 else 0
    else:
        pt_ded = round0(base * q_ratio * 0.004)
    pt_ded = min(pt_ded, gross)
    credit_rate = (min(80, age + hold) / 100.0) if kind == "one" else 0.0
    credit = round0((gross - pt_ded) * credit_rate)
    tax = floor10(max(0, gross - pt_ded - credit))
    rural = floor10(tax * 0.20)
    total = tax + rural
    return {
        "joint": False, "deduct": deduct, "excess": excess, "base": base, "rate": br["rate"], "cut": br["cut"],
        "gross": gross, "pt_ded": pt_ded, "credit_rate": credit_rate * 100, "credit": credit,
        "tax": tax, "rural": rural, "total": total,
    }


def won(v):
    return f"₩{int(v):,}"


def eok(v):
    return f"{v // EOK}억"


ROWS = [3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25]

if __name__ == "__main__":
    print("== property tax defaults ==")
    for p, one, mode in [(500_000_000, True, "auto"), (600_000_000, True, "auto"), (900_000_000, True, "auto"),
                         (1_000_000_000, True, "auto"), (500_000_000, False, "auto"), (300_000_000, True, "auto"),
                         (300_000_000, False, "auto")]:
        r = property_tax(p, one, mode)
        print(p, one, mode, r)

    print("== 종부세 ==")
    for p, kind, age, hold, joint in [(1_500_000_000, "one", 0, 0, False), (1_300_000_000, "one", 0, 0, False),
                                       (1_800_000_000, "one", 0, 0, False), (2_000_000_000, "one", 0, 0, False),
                                       (2_000_000_000, "one", 30, 40, False), (2_000_000_000, "one", 40, 50, False),
                                       (2_500_000_000, "one", 0, 0, False), (3_000_000_000, "one", 0, 0, False),
                                       (5_000_000_000, "one", 0, 0, False),
                                       (1_500_000_000, "two", 0, 0, False), (2_000_000_000, "three", 0, 0, False),
                                       (3_000_000_000, "three", 0, 0, False),
                                       (2_000_000_000, "one", 0, 0, True)]:
        r = jb_calc(p, kind, age, hold, joint)
        print(f"{p//EOK}억 {kind} age{age} hold{hold} joint={joint}:", {k: (round(v) if isinstance(v, float) else v) for k, v in r.items()})

    print("== table rows ==")
    html = ""
    for n in ROWS:
        p = n * EOK
        a = property_tax(p, True)
        b = property_tax(p, False)
        ja = jb_calc(p, "one")
        jb = jb_calc(p, "two")
        html += (f'<tr><td>{eok(p)}</td><td>{won(a["total"])}</td><td>{won(ja["total"])}</td>'
                 f'<td><strong>{won(a["total"] + ja["total"])}</strong></td><td>{won(b["total"])}</td>'
                 f'<td>{won(jb["total"])}</td><td>{won(b["total"] + jb["total"])}</td></tr>')
        print(eok(p), won(a["total"]), won(ja["total"]), won(a["total"] + ja["total"]), won(b["total"]), won(jb["total"]), won(b["total"] + jb["total"]))
    print()
    print(html)
