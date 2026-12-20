#!/usr/bin/env python3
"""Run MarginLens (marginlens.js, sidepanel.js and the bookmarklet) against a minimal DOM.

Reuses the parser and DOM shim from dom_test.py (dukpy).
Run: python3 tests/marginlens_test.py
"""
import json
import os
import sys
import urllib.parse

import dukpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dom_test import Builder, serialize, SHIM  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT_SRC = os.path.join(os.path.dirname(ROOT), "marginlens-extension-src", "marginlens-extension")
PAGE = os.path.join(ROOT, "marginlens", "index.html")
SIDE = os.path.join(EXT_SRC, "sidepanel.html")
PAGE_JS = os.path.join(ROOT, "marginlens", "marginlens.js")
SIDE_JS = os.path.join(EXT_SRC, "sidepanel.js")


def build(page_path, js_path):
    src = open(page_path, encoding="utf-8").read()
    b = Builder()
    b.feed(src)
    nodes = serialize(b.root)
    js = SHIM.replace("__DATA__", json.dumps(nodes))
    body = open(js_path, encoding="utf-8").read()
    return js + "\n" + body


def run(page, js_path, script):
    interp = dukpy.JSInterpreter()
    interp.evaljs(build(page, js_path))
    return interp.evaljs(script)


CALC_SCRIPT = r"""
(function () {
  var out = {};
  out.profit = __get('ml-result');
  out.label = __get('ml-result-label');
  out.vat = __get('ml-vat-out');
  out.net = __get('ml-net');
  out.fee = __get('ml-fee-out');
  out.ad = __get('ml-ad-out');
  out.costs = __get('ml-costs-out');
  out.margin = __get('ml-margin');
  out.markup = __get('ml-markup');
  out.breakEven = __get('ml-breakeven');
  out.monthly = __get('ml-monthly-profit');
  out.revenue = __get('ml-monthly-revenue');
  out.rows = __query(-1, 'td', true).length;
  out.head = __get('ml-table-head');
  out.note = __get('ml-note');

  __set('ml-price', 10000);
  out.loss = __get('ml-result');
  out.lossClass = __getClass('ml-result');
  out.lossMargin = __get('ml-margin');
  out.lossMarginClass = __getClass('ml-margin');
  out.lossNote = __get('ml-note');

  __set('ml-price', 17000);
  out.thinMargin = __get('ml-margin');
  out.thinClass = __getClass('ml-margin');
  out.thinNote = __get('ml-note');

  __set('ml-price', 29900);
  __set('ml-fee', 20);
  out.fee20 = __get('ml-result');
  out.fee20Margin = __get('ml-margin');
  out.fee20Class = __getClass('ml-margin');
  __set('ml-fee', 10);

  __set('ml-ad', 5);
  out.ad5 = __get('ml-result');
  out.ad5Out = __get('ml-ad-out');
  __set('ml-ad', 0);

  __set('ml-orders', 50);
  out.halfMonthly = __get('ml-monthly-profit');
  out.halfRevenue = __get('ml-monthly-revenue');
  __set('ml-orders', 100);

  __checkRadio('ml-mode-target');
  out.targetPrice = __get('ml-result');
  out.targetLabel = __get('ml-result-label');
  out.targetMargin = __get('ml-margin');
  out.targetHead = __get('ml-table-head');
  __set('ml-target', 30);
  __set('ml-fee', 100);
  out.impossible = __get('ml-result');
  out.impossibleNote = __get('ml-note');
  __set('ml-fee', 10);

  __checkRadio('ml-mode-price');
  return out;
})()
"""


def main():
    failures = []

    def check(name, got, want):
        if got != want:
            failures.append(f"{name}: got {got!r}, expected {want!r}")
            print(f"  FAIL {name}: {got!r} != {want!r}")
        else:
            print(f"  ok   {name} = {got!r}")

    for label, page, js_path in [("page", PAGE, PAGE_JS), ("sidepanel", SIDE, SIDE_JS)]:
        print(f"MarginLens {label}")
        r = run(page, js_path, CALC_SCRIPT)
        check(f"{label}: profit per order", r["profit"], "₩12,192")
        check(f"{label}: result label", r["label"], "주문당 수익")
        check(f"{label}: VAT inside price", r["vat"], "₩2,718")
        check(f"{label}: net sales", r["net"], "₩27,182")
        check(f"{label}: commission", r["fee"], "₩2,990")
        check(f"{label}: ad spend", r["ad"], "₩0")
        check(f"{label}: costs", r["costs"], "₩12,000")
        check(f"{label}: margin", r["margin"], "44.9%")
        check(f"{label}: markup", r["markup"], "135.5%")
        check(f"{label}: break-even", r["breakEven"], "₩14,831")
        check(f"{label}: monthly profit", r["monthly"], "₩1,219,182")
        check(f"{label}: monthly revenue", r["revenue"], "₩2,990,000")
        check(f"{label}: comparison rows (5 rates x 3 cells)", r["rows"], 15)
        check(f"{label}: loss is red", "is-loss" in (r["lossClass"] or ""), True)
        check(f"{label}: loss value", r["loss"], "−₩3,909")
        check(f"{label}: loss margin", r["lossMargin"], "-43.0%")
        check(f"{label}: loss margin class", "is-loss" in (r["lossMarginClass"] or ""), True)
        check(f"{label}: loss note", "손해" in r["lossNote"], True)
        check(f"{label}: thin margin value", r["thinMargin"], "11.4%")
        check(f"{label}: thin margin warn class", r["thinClass"], "v is-warn")
        check(f"{label}: thin margin note", "15% 미만" in r["thinNote"], True)
        check(f"{label}: 20% commission profit", r["fee20"], "₩9,202")
        check(f"{label}: 20% commission margin", r["fee20Margin"], "33.9%")
        check(f"{label}: 20% commission ok class", r["fee20Class"], "v is-ok")
        check(f"{label}: 5% ad spend", r["ad5"], "₩10,697")
        check(f"{label}: 5% ad spend out", r["ad5Out"], "₩1,495")
        check(f"{label}: 50 orders monthly", r["halfMonthly"], "₩609,591")
        check(f"{label}: 50 orders revenue", r["halfRevenue"], "₩1,495,000")
        check(f"{label}: target price", r["targetPrice"], "₩22,400")
        check(f"{label}: target label", r["targetLabel"], "목표 판매가 (부가세 포함)")
        check(f"{label}: target margin kept", r["targetMargin"], "30.1%")
        check(f"{label}: impossible target guarded", r["impossible"], "계산 불가")
        check(f"{label}: impossible target note", "목표 마진을 만들지 못" in r["impossibleNote"], True)

    # Reset button on the page
    print("MarginLens reset button")
    reset_script = r"""
    (function () {
      __set('ml-price', 10000);
      __click(document.getElementById('ml-reset').i);
      return { price: document.getElementById('ml-price').value, profit: __get('ml-result') };
    })()
    """
    rr = run(PAGE, PAGE_JS, reset_script)
    check("reset restores price", rr["price"], "29900")
    check("reset restores profit", rr["profit"], "₩12,192")

    # Bookmarklet embedded in the page
    print("MarginLens bookmarklet")
    page_html = open(PAGE, encoding="utf-8").read()
    marker = '<code id="ml-bm-code">'
    start = page_html.index(marker) + len(marker)
    url = page_html[start:page_html.index("</code>", start)]
    assert url.startswith("javascript:"), url[:40]
    code = urllib.parse.unquote(url[len("javascript:"):])
    for price, cost, want_profit, want_margin, want_be in [
        ("29900", "9000", "₩15192", "55.9%", "₩11124"),
        ("10000", "9000", "-₩909", "-10.0%", "₩11124"),
    ]:
        it = dukpy.JSInterpreter()
        it.evaljs(
            "var __answers=['%s','%s']; var prompt=function(){return __answers.shift()};"
            "var __out=''; var alert=function(s){__out=s};" % (price, cost)
        )
        it.evaljs(code)
        out = it.evaljs("__out")
        check(f"bookmarklet {price}/{cost} profit", want_profit in out, True)
        check(f"bookmarklet {price}/{cost} margin", want_margin in out, True)
        check(f"bookmarklet {price}/{cost} break-even", want_be in out, True)

    # Bookmarklet link and code block carry the same javascript: URL
    check("bookmarklet link matches code", url in page_html.split('<code id="ml-bm-code">')[0], True)

    print()
    if failures:
        print(f"{len(failures)} failure(s)")
        return 1
    print("OK — all MarginLens checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
