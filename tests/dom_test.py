#!/usr/bin/env python3
"""Run assets/js/tools.js against a minimal DOM built from the real HTML pages.

No browser is available in this environment, so this harness parses each tool page,
builds the element tree in Duktape (via dukpy), loads tools.js unchanged, and checks
that the calculators produce the expected strings. It also exercises the preset
buttons, the jeonse direction switch and the character counter's limit warnings.

Run: python3 tests/dom_test.py
"""
import json
import os
import re
import sys
from html.parser import HTMLParser

import dukpy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS_PATH = os.path.join(ROOT, "assets", "js", "tools.js")
VOID = {"meta", "link", "br", "hr", "img", "input", "source", "wbr"}


class Node:
    __slots__ = ("tag", "attrs", "kids", "parent", "text")

    def __init__(self, tag, attrs, parent):
        self.tag = tag
        self.attrs = attrs
        self.kids = []
        self.parent = parent
        self.text = ""


class Builder(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("#document", {}, None)
        self.cur = self.root

    def handle_starttag(self, tag, attrs):
        node = Node(tag, {k: (v if v is not None else "") for k, v in attrs}, self.cur)
        self.cur.kids.append(node)
        if tag not in VOID:
            self.cur = node

    def handle_startendtag(self, tag, attrs):
        node = Node(tag, {k: (v if v is not None else "") for k, v in attrs}, self.cur)
        self.cur.kids.append(node)

    def handle_endtag(self, tag):
        node = self.cur
        while node is not self.root and node.tag != tag:
            node = node.parent
        if node is not self.root:
            self.cur = node.parent

    def handle_data(self, data):
        self.cur.text += data


def serialize(root):
    nodes = []

    def walk(n, parent_idx):
        idx = len(nodes)
        txt = " ".join(n.text.split())
        value = n.attrs.get("value", "")
        nodes.append({
            "tag": n.tag,
            "id": n.attrs.get("id", ""),
            "cls": n.attrs.get("class", ""),
            "attrs": n.attrs,
            "text": txt,
            "value": value,
            "parent": parent_idx,
        })
        for k in n.kids:
            walk(k, idx)

    walk(root, -1)
    return nodes


SHIM = r"""
var window = {};
var __NODES__ = __DATA__;

/* Duktape ignores toLocaleString(locale, options); emulate en-US for the tests. */
Number.prototype.toLocaleString = function (loc, opts) {
  opts = opts || {};
  var min = opts.minimumFractionDigits || 0;
  var max = (opts.maximumFractionDigits === undefined) ? Math.max(min, 3) : opts.maximumFractionDigits;
  var n = Number(this);
  if (isNaN(n) || !isFinite(n)) return String(n);
  var neg = n < 0;
  n = Math.abs(n);
  var fixed = n.toFixed(max);
  var bits = fixed.split('.');
  var intp = bits[0];
  var frac = bits[1] || '';
  while (frac.length > min && frac.charAt(frac.length - 1) === '0') frac = frac.substring(0, frac.length - 1);
  var out = '';
  var cnt = 0;
  for (var i = intp.length - 1; i >= 0; i--) {
    out = intp.charAt(i) + out;
    cnt++;
    if (cnt % 3 === 0 && i > 0) out = ',' + out;
  }
  if (frac.length) out += '.' + frac;
  return (neg ? '-' : '') + out;
};
var __listeners = {};

function NodeRef(i) { this.i = i; }
NodeRef.prototype = {
  get node() { return __NODES__[this.i]; },
  get id() { return this.node.id; },
  get value() { return this.node.value; },
  set value(v) { this.node.value = String(v); },
  get textContent() { return this.node.text; },
  set textContent(v) { this.node.text = String(v); },
  get innerHTML() { return this.node.html || ''; },
  set innerHTML(v) { this.node.html = String(v); },
  get className() { return this.node.cls; },
  set className(v) { this.node.cls = String(v); },
  get style() { if (!this.node.style) this.node.style = {}; return this.node.style; },
  getAttribute: function (k) { var a = this.node.attrs[k]; return a === undefined ? null : a; },
  setAttribute: function (k, v) { this.node.attrs[k] = String(v); },
  addEventListener: function (ev, fn) {
    var key = this.i + ':' + ev;
    (__listeners[key] = __listeners[key] || []).push({ fn: fn, node: this });
  },
  focus: function () {},
  select: function () {},
  querySelector: function (sel) { var r = __query(this.i, sel, false); return r.length ? r[0] : null; },
  querySelectorAll: function (sel) { return __query(this.i, sel, true); }
};

function __attrEq(node, sel) {
  var m = sel.match(/^([a-z0-9]*)\[([a-zA-Z\-]+)="([^"]*)"\]$/);
  if (m) {
    if (m[1] && node.tag !== m[1]) return false;
    return node.attrs[m[2]] === m[3];
  }
  return null;
}

function __match(node, sel) {
  var checked = false;
  if (sel.slice(-8) === ':checked') { checked = true; sel = sel.slice(0, -8); }
  var ok;
  if (sel.charAt(0) === '[') {
    var inner = sel.slice(1, -1);
    var eqi = inner.indexOf('="');
    if (eqi !== -1) {
      var key = inner.slice(0, eqi);
      var val = inner.slice(eqi + 2, -1);
      ok = node.attrs[key] === val;
    } else {
      ok = Object.prototype.hasOwnProperty.call(node.attrs, inner);
    }
  } else if (sel.charAt(0) === '.') {
    var wanted = sel.slice(1).split('.');
    var have = ' ' + node.cls + ' ';
    ok = true;
    for (var w = 0; w < wanted.length; w++) {
      if (have.indexOf(' ' + wanted[w] + ' ') === -1) { ok = false; break; }
    }
  } else {
    var eq = __attrEq(node, sel);
    if (eq !== null) { ok = eq; }
    else { ok = node.tag === sel; }
  }
  if (!ok) return false;
  if (checked) return Object.prototype.hasOwnProperty.call(node.attrs, 'checked');
  return true;
}

function __isDescendant(idx, start) {
  if (start < 0) return true;
  var cur = __NODES__[idx].parent;
  while (cur !== -1) {
    if (cur === start) return true;
    cur = __NODES__[cur].parent;
  }
  return false;
}

function __collect(start, sel, out) {
  for (var i = 0; i < __NODES__.length; i++) {
    var n = __NODES__[i];
    if (n.parent === -1) continue;
    if (!__isDescendant(i, start)) continue;
    if (__match(n, sel)) out.push(new NodeRef(i));
  }
  return out;
}

function __query(startIdx, sel, all) {
  var res = __collect(startIdx, sel, []);
  return all ? res : res.slice(0, 1);
}

var document = {
  getElementById: function (id) {
    for (var i = 0; i < __NODES__.length; i++) if (__NODES__[i].id === id) return new NodeRef(i);
    return null;
  },
  querySelector: function (sel) { var r = __query(-1, sel, true); return r.length ? r[0] : null; },
  querySelectorAll: function (sel) { return __query(-1, sel, true); },
  createElement: function () { return { style: {}, setAttribute: function () {} }; },
  head: { appendChild: function () {} },
  body: { classList: { add: function () {} } }
};

function __fire(id, ev) {
  var el = document.getElementById(id);
  __fireOn(el.i, ev);
}

function __fireOn(idx, ev) {
  var key = idx + ':' + ev;
  var list = __listeners[key] || [];
  for (var i = 0; i < list.length; i++) {
    var fn = list[i].fn;
    var node = new NodeRef(idx);
    fn.call(node, { preventDefault: function () {}, target: node });
  }
}

function __click(idx) {
  var key = idx + ':click';
  var list = __listeners[key] || [];
  for (var i = 0; i < list.length; i++) {
    var node = new NodeRef(idx);
    list[i].fn.call(node, { preventDefault: function () {}, target: node });
  }
}

function __clickSelector(sel) {
  var r = __query(-1, sel, true);
  if (!r.length) throw new Error('no element for ' + sel);
  __click(r[0].i);
}

function __set(id, v) {
  document.getElementById(id).value = v;
  __fire(id, 'input');
}

function __get(id) {
  var el = document.getElementById(id);
  return el ? el.textContent : null;
}

function __getClass(id) {
  var el = document.getElementById(id);
  return el ? el.className : null;
}

function __checkRadio(id) {
  var el = document.getElementById(id);
  var name = el.node.attrs.name;
  for (var i = 0; i < __NODES__.length; i++) {
    var n = __NODES__[i];
    if (n.tag === 'input' && n.attrs.name === name) delete n.attrs.checked;
  }
  el.node.attrs.checked = '';
  __fire(id, 'change');
}
"""


def build(page_path):
    src = open(page_path, encoding="utf-8").read()
    b = Builder()
    b.feed(src)
    nodes = serialize(b.root)
    js = SHIM.replace("__DATA__", json.dumps(nodes))
    tools = open(JS_PATH, encoding="utf-8").read()
    return js + "\n" + tools


def run(page, script):
    interp = dukpy.JSInterpreter()
    interp.evaljs(build(page))
    return interp.evaljs(script)


def main():
    failures = []

    def check(name, got, want):
        if got != want:
            failures.append(f"{name}: got {got!r}, expected {want!r}")
            print(f"  FAIL {name}: {got!r} != {want!r}")
        else:
            print(f"  ok   {name} = {got!r}")

    # ---- YouTube ----
    yt_page = os.path.join(ROOT, "youtube-rpm-calculator", "index.html")
    script = """
    (function () {
      var out = {};
      out.monthly = __get('yt-monthly');
      out.daily = __get('yt-daily');
      out.yearly = __get('yt-yearly');
      out.perView = __get('yt-per-view');
      out.needed = __get('yt-views-needed');
      out.neededDay = __get('yt-views-day');
      __clickSelector('[data-rpm="9.00"]');
      out.presetRpm = document.getElementById('yt-rpm').value;
      out.presetMonthly = __get('yt-monthly');
      __set('yt-views', 1000000);
      out.million = __get('yt-monthly');
      return out;
    })()
    """
    print("YouTube calculator")
    r = run(yt_page, script)
    check("monthly", r["monthly"], "$250.00")
    check("daily", r["daily"], "$8.22")
    check("yearly", r["yearly"], "$3,000")
    check("per view", r["perView"], "$0.00250")
    check("views for $500", r["needed"], "200,000")
    check("views/day for $500", r["neededDay"], "6,579")
    check("preset sets rpm", r["presetRpm"], "9.00")
    check("preset monthly", r["presetMonthly"], "$900.00")
    check("1M views at $9", r["million"], "$9,000.00")

    # ---- Freelance ----
    fr_page = os.path.join(ROOT, "freelance-rate-calculator", "index.html")
    script = """
    (function () {
      var out = {};
      out.rate = __get('fr-rate');
      out.revenue = __get('fr-revenue');
      out.tax = __get('fr-tax-out');
      out.expenses = __get('fr-expenses-out');
      out.hours = __get('fr-hours-year');
      out.day = __get('fr-day');
      out.week = __get('fr-week');
      out.month = __get('fr-month');
      out.breakEven = __get('fr-break-even');
      __set('fr-hours', 15);
      out.rate15 = __get('fr-rate');
      __set('fr-tax', 30);
      __set('fr-hours', 0);
      out.zeroHours = __get('fr-rate');
      return out;
    })()
    """
    print("Freelance calculator")
    r = run(fr_page, script)
    check("hourly rate", r["rate"], "$82 / hr")
    check("revenue", r["revenue"], "$94,286")
    check("tax", r["tax"], "$28,286")
    check("expenses", r["expenses"], "$6,000")
    check("billable hours", r["hours"], "1,150 h")
    check("day rate", r["day"], "$656")
    check("week rate", r["week"], "$2,050")
    check("month billing", r["month"], "$7,857")
    check("break-even", r["breakEven"], "$7")
    check("rate at 15 h", r["rate15"], "$137 / hr")
    check("zero hours guarded (no NaN)", r["zeroHours"].startswith("$") and "NaN" not in r["zeroHours"], True)

    # ---- Korea jeonse ----
    kr_page = os.path.join(ROOT, "korea-jeonse-calculator", "index.html")
    script = """
    (function () {
      var out = {};
      out.result = __get('kr-result');
      out.diff = __get('kr-diff');
      out.annual = __get('kr-annual-rent');
      out.twoYear = __get('kr-two-year');
      out.rate = __get('kr-rate-out');
      out.tableRows = __query(-1, 'td', true).length;
      __checkRadio('kr-mode-deposit');
      out.depositMode = __get('kr-result');
      out.label = __get('kr-result-label');
      out.diffLabel = __get('kr-diff-label');
      __checkRadio('kr-mode-rent');
      __set('kr-rate', 4.5);
      out.at45 = __get('kr-result');
      return out;
    })()
    """
    print("Korea jeonse converter")
    r = run(kr_page, script)
    check("monthly rent", r["result"], "₩1,093,750 / month")
    check("deposit gap", r["diff"], "₩250,000,000 (2억 5,000만)")
    check("annual rent", r["annual"], "₩13,125,000")
    check("two-year cost", r["twoYear"], "₩76,250,000 (7,625만)")
    check("rate shown", r["rate"], "5.25%")
    check("reverse deposit", r["depositMode"], "₩48,571,429")
    check("reverse label", r["label"], "Deposit for that monthly rent")
    check("reverse diff label", r["diffLabel"], "Deposit difference")
    check("rent at 4.5%", r["at45"], "₩937,500 / month")

    # ---- Character counter ----
    cc_page = os.path.join(ROOT, "character-counter", "index.html")
    script = """
    (function () {
      var out = {};
      __set('cc-text', 'Hello world. This is a test!\\n\\nSecond paragraph here.');
      out.chars = __get('cc-chars');
      out.words = __get('cc-words');
      out.sentences = __get('cc-sentences');
      out.paragraphs = __get('cc-paragraphs');
      out.read = __get('cc-read');
      var long = '';
      for (var i = 0; i < 400; i++) long += 'a';
      __set('cc-text', long);
      out.over = __query(-1, '.count.over', true).length;
      __set('cc-text', '');
      out.emptyWords = __get('cc-words');
      out.emptySentences = __get('cc-sentences');
      return out;
    })()
    """
    print("Character counter")
    r = run(cc_page, script)
    check("chars", r["chars"], "52")
    check("words", r["words"], "9")
    check("sentences", r["sentences"], "3")
    check("paragraphs", r["paragraphs"], "2")
    check("reading time", r["read"], "1 min")
    check("over-limit warnings", r["over"], 6)
    check("empty words", r["emptyWords"], "0")
    check("empty sentences", r["emptySentences"], "0")

    print("Margin and VAT calculator")
    mg_page = os.path.join(ROOT, "margin-vat-calculator", "index.html")
    script = """
    (function () {
      var out = {};
      out.profit = __get('mg-result');
      out.vat = __get('mg-vat-out');
      out.net = __get('mg-net-sales');
      out.fee = __get('mg-fee-out');
      out.costs = __get('mg-costs-out');
      out.margin = __get('mg-margin');
      out.markup = __get('mg-markup');
      out.breakEven = __get('mg-break-even');
      out.monthly = __get('mg-monthly-profit');
      out.revenue = __get('mg-monthly-revenue');
      __set('mg-price', 19900);
      out.cheap = __get('mg-result');
      __set('mg-price', 29900);
      __set('mg-fee', 20);
      out.fee20 = __get('mg-result');
      __set('mg-fee', 10);
      __set('mg-price', 10000);
      out.loss = __get('mg-result');
      out.lossClass = __getClass('mg-margin');
      __set('mg-price', 29900);
      __checkRadio('mg-mode-target');
      out.targetPrice = __get('mg-result');
      out.targetLabel = __get('mg-result-label');
      out.targetMargin = __get('mg-margin');
      __checkRadio('mg-mode-price');
      return out;
    })()
    """
    r = run(mg_page, script)
    check("profit per order", r["profit"], "₩12,192")
    check("VAT inside price", r["vat"], "₩2,718")
    check("net sales", r["net"], "₩27,182")
    check("commission", r["fee"], "₩2,990")
    check("costs", r["costs"], "₩12,000")
    check("margin", r["margin"], "44.9%")
    check("markup", r["markup"], "135.5%")
    check("break-even price", r["breakEven"], "₩14,831")
    check("monthly profit", r["monthly"], "₩1,219,182")
    check("monthly revenue", r["revenue"], "₩2,990,000")
    check("profit at 19,900", r["cheap"], "₩4,101")
    check("profit at 20% commission", r["fee20"], "₩9,202")
    check("loss at 10,000", r["loss"], "−₩3,909")
    check("loss styled as warn", r["lossClass"], "v is-warn")
    check("target mode price", r["targetPrice"], "₩22,400")
    check("target mode label", r["targetLabel"], "Price to charge (VAT included)")
    check("target mode margin", r["targetMargin"], "30.1%")

    print("Korea severance pay calculator")
    sv_page = os.path.join(ROOT, "korea-severance-calculator", "index.html")
    script = """
    (function () {
      var out = {};
      out.result = __get('sv-result');
      out.days = __get('sv-days');
      out.leave = __get('sv-leave-date');
      out.window = __get('sv-window');
      out.total = __get('sv-wage-total');
      out.daily = __get('sv-daily');
      out.used = __get('sv-daily-used');
      out.perYear = __get('sv-per-year');
      out.status = __get('sv-status');
      out.statusClass = __getClass('sv-status');
      out.tableRows = __query(-1, 'td', true).length;
      __set('sv-hire', '2026-06-01');
      out.shortResult = __get('sv-result');
      out.shortSub = __get('sv-result-sub');
      out.shortStatus = __get('sv-status');
      __set('sv-hire', '2024-03-01');
      __set('sv-bonus', 4000000);
      out.bonusTotal = __get('sv-wage-total');
      out.bonusResult = __get('sv-result');
      __set('sv-bonus', 0);
      __checkRadio('sv-mode-payslip');
      __set('sv-payslip-total', 6000000);
      out.payslipDaily = __get('sv-daily');
      out.payslipResult = __get('sv-result');
      __checkRadio('sv-mode-monthly');
      __set('sv-payslip-total', 8400000);
      __set('sv-ordinary', 150000);
      out.ordinaryUsed = __get('sv-daily-used');
      out.ordinaryResult = __get('sv-result');
      __set('sv-ordinary', 0);
      __set('sv-hire', '');
      out.noDate = __get('sv-result');
      return out;
    })()
    """
    r = run(sv_page, script)
    check("severance", r["result"], "₩7,774,628")
    check("service", r["days"], "1,036 days · 2 years 10 months")
    check("leaving date", r["leave"], "1 Jan 2027")
    check("wage window", r["window"], "1 Oct 2026 – 31 Dec 2026 · 92 days")
    check("wage total", r["total"], "₩8,400,000")
    check("daily average wage", r["daily"], "₩91,304")
    check("daily wage used", r["used"], "average wage")
    check("each year", r["perYear"], "₩2,739,130")
    check("eligible", r["status"], "Yes — over one year")
    check("eligible styled ok", r["statusClass"], "v is-ok")
    check("table cells", r["tableRows"], 15)
    check("under one year pays nothing", r["shortResult"], "₩0")
    check("under one year sub", r["shortSub"], "No statutory severance under one year of service")
    check("under one year status", r["shortStatus"], "No — under one year")
    check("bonus adds 3/12", r["bonusTotal"], "₩9,400,000")
    check("bonus raises severance", r["bonusResult"], "₩8,700,179")
    check("payslip daily wage", r["payslipDaily"], "₩65,217")
    check("payslip severance", r["payslipResult"], "₩5,553,306")
    check("ordinary wage floor applied", r["ordinaryUsed"], "ordinary wage ₩150,000")
    check("ordinary wage severance", r["ordinaryResult"], "₩12,772,603")
    check("missing date guarded", r["noDate"], "–")

    print("Korea working days & public holidays calculator")
    wd_page = os.path.join(ROOT, "korea-working-days-calculator", "index.html")
    script = """
    (function () {
      var out = {};
      out.result = __get('wd-result');
      out.sub = __get('wd-result-sub');
      out.days = __get('wd-calendar');
      out.weekdays = __get('wd-weekdays');
      out.hol = __get('wd-holiday-days');
      out.weekend = __get('wd-weekend');
      out.off = __get('wd-off-days');
      out.weeks = __get('wd-weeks');
      out.monthCells = document.getElementById('wd-month-body').querySelectorAll('td').length;
      out.yearHeading = __get('wd-year-heading');
      out.yearWorking = __get('wd-year-working');
      out.yearOff = __get('wd-year-off');
      out.yearHol = __get('wd-year-holidays');
      out.yearSub = __get('wd-year-sub');
      out.yearShare = __get('wd-year-share');
      out.next = __get('wd-next');
      out.nextWhen = __get('wd-next-when');
      __checkRadio('wd-year-2026');
      out.y26 = __get('wd-year-working');
      out.y26off = __get('wd-year-off');
      out.y26hol = __get('wd-year-holidays');
      out.y26sub = __get('wd-year-sub');
      out.y26heading = __get('wd-year-heading');
      __checkRadio('wd-year-2027');
      __set('wd-end', '2027-06-30');
      out.h1 = __get('wd-result');
      out.h1sub = __get('wd-result-sub');
      out.h1hol = __get('wd-holiday-days');
      out.h1weekend = __get('wd-weekend');
      out.h1off = __get('wd-off-days');
      out.h1weeks = __get('wd-weeks');
      __checkRadio('wd-sat-yes');
      out.sat = __get('wd-result');
      out.satHol = __get('wd-holiday-days');
      out.satOff = __get('wd-off-days');
      __checkRadio('wd-sat-no');
      __set('wd-start', '2027-04-01');
      __set('wd-end', '2027-04-30');
      out.apr = __get('wd-result');
      out.aprHol = __get('wd-holiday-days');
      out.aprNote = __get('wd-range-note');
      __set('wd-start', '2027-05-01');
      __set('wd-end', '2027-04-01');
      out.reversed = __get('wd-result');
      out.reversedSub = __get('wd-result-sub');
      __set('wd-start', '');
      out.empty = __get('wd-result');
      __set('wd-start', '2028-01-01');
      __set('wd-end', '2028-01-31');
      out.unknownNote = __get('wd-range-note');
      return out;
    })()
    """
    r = run(wd_page, script)
    check("2027 working days", r["result"], "246")
    check("range sub", r["sub"], "1 Jan 2027 – 31 Dec 2027 · 365 calendar days")
    check("calendar days", r["days"], "365")
    check("Monday to Friday", r["weekdays"], "261")
    check("weekday holidays", r["hol"], "15")
    check("weekend split", r["weekend"], "52 + 52")
    check("days off", r["off"], "119")
    check("five-day weeks", r["weeks"], "49.2 weeks")
    check("month table cells", r["monthCells"], 65)
    check("year heading", r["yearHeading"], "Working days in 2027")
    check("year working days", r["yearWorking"], "246")
    check("year days off", r["yearOff"], "119")
    check("year holidays", r["yearHol"], "24 · 15 on weekdays")
    check("year substitutes", r["yearSub"], "7 substitute holidays")
    check("year share", r["yearShare"], "67% working")
    check("2026 working days", r["y26"], "245")
    check("2026 days off", r["y26off"], "120")
    check("2026 holidays", r["y26hol"], "22 · 16 on weekdays")
    check("2026 substitutes", r["y26sub"], "4 substitute holidays")
    check("2026 heading", r["y26heading"], "Working days in 2026")
    check("next holiday set", len(r["next"]) > 0 and len(r["nextWhen"]) > 0, True)
    check("2027 H1 working days", r["h1"], "122")
    check("2027 H1 sub", r["h1sub"], "1 Jan 2027 – 30 Jun 2027 · 181 calendar days")
    check("2027 H1 weekday holidays", r["h1hol"], "7")
    check("2027 H1 weekend split", r["h1weekend"], "26 + 26")
    check("2027 H1 days off", r["h1off"], "59")
    check("2027 H1 weeks", r["h1weeks"], "24.4 weeks")
    check("Saturday counted", r["sat"], "146")
    check("Saturday holidays stay off", r["satHol"], "9")
    check("Saturday days off", r["satOff"], "35")
    check("April 2027 working days", r["apr"], "22")
    check("April 2027 holidays", r["aprHol"], "0")
    check("April 2027 note", r["aprNote"].startswith("No public holiday falls in this range"), True)
    check("reversed dates guarded", r["reversed"], "–")
    check("reversed dates message", r["reversedSub"], "The end date is before the start date")
    check("empty date guarded", r["empty"], "–")
    check("outside 2026-2027 flagged", "outside 2026" in r["unknownNote"], True)

    print("Korea salary after tax calculator")
    ns_page = os.path.join(ROOT, "korea-net-salary-calculator", "index.html")
    script = """
    (function () {
      var out = {};
      out.result = __get('ns-result');
      out.sub = __get('ns-result-sub');
      out.gross = __get('ns-gross');
      out.taxable = __get('ns-taxable');
      out.nps = __get('ns-nps');
      out.health = __get('ns-health');
      out.ltc = __get('ns-ltc');
      out.emp = __get('ns-emp');
      out.tax = __get('ns-income-tax');
      out.local = __get('ns-local-tax');
      out.deducted = __get('ns-deducted');
      out.annualNet = __get('ns-annual-net');
      out.base = __get('ns-base');
      out.marginal = __get('ns-marginal');
      out.effective = __get('ns-effective');
      out.cap = __get('ns-table-cap');
      out.table = document.getElementById('ns-table-body').innerHTML;
      __set('ns-dependents', '2');
      out.dep2 = __get('ns-result');
      out.dep2tax = __get('ns-income-tax');
      __set('ns-dependents', '1');
      __set('ns-nontax', '0');
      out.noAllow = __get('ns-result');
      __set('ns-nontax', '200000');
      __checkRadio('ns-mode-monthly');
      out.modeValue = document.getElementById('ns-amount').value;
      out.modeResult = __get('ns-result');
      __set('ns-amount', '2000000');
      out.lowResult = __get('ns-result');
      out.lowNote = __get('ns-note');
      __set('ns-amount', '8333333');
      out.capped = __get('ns-nps');
      __checkRadio('ns-mode-annual');
      out.backValue = document.getElementById('ns-amount').value;
      __set('ns-amount', '0');
      out.zero = __get('ns-result');
      out.zeroSub = __get('ns-result-sub');
      return out;
    })()
    """
    r = run(ns_page, script)
    check("take-home a month", r["result"], "₩2,912,440")
    check("take-home sub", r["sub"],
          "a month · ₩34,949,281 a year · 87.4% of ₩40,000,000 before tax")
    check("monthly gross", r["gross"], "₩3,333,333")
    check("taxable pay", r["taxable"], "₩3,133,333")
    check("national pension", r["nps"], "−₩148,810")
    check("health insurance", r["health"], "−₩112,640")
    check("long-term care", r["ltc"], "−₩14,800")
    check("employment insurance", r["emp"], "−₩28,200")
    check("income tax a month", r["tax"], "−₩105,858")
    check("local income tax", r["local"], "−₩10,586")
    check("total taken off", r["deducted"], "−₩420,893")
    check("take-home for the year", r["annualNet"], "₩34,949,281")
    check("tax base", r["base"], "₩21,556,600")
    check("marginal rate", r["marginal"], "15%")
    check("tax on gross", r["effective"], "3.5% of gross")
    check("table caption", r["cap"], "1 dependent · ₩200,000 a month tax free · 2026 rates")
    check("table has ₩30m row", "₩2,245,120" in r["table"], True)
    check("table has ₩100m row", "₩6,587,100" in r["table"], True)
    check("table has 10 rows", r["table"].count("<tr>"), 10)
    check("two dependents", r["dep2"], "₩2,933,065")
    check("two dependents tax", r["dep2tax"], "−₩87,108")
    check("no tax-free allowance", r["noAllow"], "₩2,866,406")
    check("mode switch converts", r["modeValue"], "3333333")
    check("mode switch keeps result", r["modeResult"].startswith("₩2,912,4"), True)
    check("24m take-home", r["lowResult"], "₩1,810,821")
    check("standard credit chosen", "standard tax credit" in r["lowNote"], True)
    check("pension capped", r["capped"], "−₩313,020")
    check("mode switch back multiplies", r["backValue"], "99999996")
    check("zero salary guarded", r["zero"], "–")
    check("zero salary message", r["zeroSub"], "Enter a salary to start")

    # ---- Weekly holiday pay (주휴수당) ----
    wh_page = os.path.join(ROOT, "korea-weekly-holiday-pay-calculator", "index.html")
    script = """
    (function () {
      var out = {};
      out.result = __get('wh-result');
      out.sub = __get('wh-result-sub');
      out.weekhours = __get('wh-weekhours');
      out.holidayhours = __get('wh-holidayhours');
      out.weekwork = __get('wh-weekwork');
      out.weekholiday = __get('wh-weekholiday');
      out.weektotal = __get('wh-weektotal');
      out.monthwork = __get('wh-monthwork');
      out.monthholiday = __get('wh-monthholiday');
      out.monthholidaypay = __get('wh-monthholidaypay');
      out.monthtotal = __get('wh-monthtotal');
      out.effhourly = __get('wh-effhourly');
      out.year = __get('wh-year');
      out.status = __get('wh-status');
      out.note = __get('wh-note');
      out.table = document.getElementById('wh-table-body').innerHTML;
      out.cap = __get('wh-table-cap');
      __set('wh-hours', '5'); __set('wh-days', '4');
      out.p20 = __get('wh-result');
      out.p20month = __get('wh-monthtotal');
      out.p20status = __get('wh-status');
      out.p20note = __get('wh-note');
      __set('wh-hours', '4'); __set('wh-days', '3');
      out.short = __get('wh-result');
      out.shortStatus = __get('wh-status');
      out.shortNote = __get('wh-note');
      __set('wh-hours', '8'); __set('wh-days', '6');
      out.over = __get('wh-result');
      out.overStatus = __get('wh-status');
      out.overNote = __get('wh-note');
      __set('wh-hours', '6');
      out.sixday = __get('wh-result');
      out.sixdayMonth = __get('wh-monthtotal');
      out.sixdayNote = __get('wh-note');
      __set('wh-hours', '8'); __set('wh-days', '5');
      __checkRadio('wh-attend-no');
      out.absent = __get('wh-result');
      out.absentStatus = __get('wh-status');
      out.absentNote = __get('wh-note');
      __checkRadio('wh-attend-yes');
      __set('wh-wage', '5000');
      out.lowWage = __get('wh-result');
      __fireOn(document.getElementById('wh-minwage').i, 'click');
      out.minValue = document.getElementById('wh-wage').value;
      out.minResult = __get('wh-result');
      __set('wh-wage', '0');
      out.zero = __get('wh-result');
      out.zeroSub = __get('wh-result-sub');
      return out;
    })()
    """
    print("\nWeekly holiday pay calculator")
    r = run(wh_page, script)
    check("holiday pay a week", r["result"], "₩82,560")
    check("weekly holiday sub", r["sub"],
          "8 paid hours · ₩361,200 of the month · ₩495,360 for a week with the hours worked")
    check("contracted week", r["weekhours"], "40 h — 8 h × 5 days")
    check("holiday hours", r["holidayhours"], "8 h")
    check("pay for hours worked", r["weekwork"], "₩412,800")
    check("holiday line a week", r["weekholiday"], "₩82,560")
    check("week in total", r["weektotal"], "₩495,360")
    check("hours a month", r["monthwork"], "174 h")
    check("holiday hours a month", r["monthholiday"], "35 h")
    check("holiday pay a month", r["monthholidaypay"], "₩361,200")
    check("month in total", r["monthtotal"], "₩2,156,880")
    check("hourly with holiday", r["effhourly"], "₩12,396")
    check("year in total", r["year"], "₩25,882,560")
    check("15-hour test met", r["status"], "40 hours — met")
    check("note on the fifth", "fifth of the contracted week" in r["note"], True)
    check("table 20h row", "₩1,073,280" in r["table"], True)
    check("table 12h row pays nothing", "<td>12 h</td><td>0 h</td><td>₩0</td>" in r["table"], True)
    check("table rows", r["table"].count("<tr>"), 8)
    check("table caption", r["cap"], "₩10,320 an hour · 5-day week · paid to the won")
    check("20 hour week", r["p20"], "₩41,280")
    check("20 hour month", r["p20month"], "₩1,073,280")
    check("20 hour status", r["p20status"], "20 hours — met")
    check("under five days keeps the fifth", "divides the week by five" in r["p20note"], True)
    check("12 hours pays nothing", r["short"], "₩0")
    check("12 hour status", r["shortStatus"], "12 hours — under the 15-hour line")
    check("12 hour note", "outside the paid holiday altogether" in r["shortNote"], True)
    check("48 hours pays the cap", r["over"], "₩82,560")
    check("48 hour status", r["overStatus"], "48 hours — met, first 40 count")
    check("overtime note", "do not raise the holiday above 8 hours" in r["overNote"], True)
    check("six-day 36 hours", r["sixday"], "₩74,304")
    check("six-day month", r["sixdayMonth"], "₩1,929,840")
    check("six-day ruling figure", "6 paid hours and ₩61,920 a week" in r["sixdayNote"], True)
    check("absence removes the week", r["absent"], "₩0")
    check("absence status", r["absentStatus"], "40 hours — a day missed")
    check("absence note", "earns no holiday pay at all" in r["absentNote"], True)
    check("lower wage", r["lowWage"], "₩40,000")
    check("minimum wage button", r["minValue"], "10320")
    check("minimum wage button restores", r["minResult"], "₩82,560")
    check("zero wage guarded", r["zero"], "–")
    check("zero wage message", r["zeroSub"], "Enter an hourly wage and your contracted hours")

    # ---- Annual leave (연차) and the unused-leave allowance ----
    al_page = os.path.join(ROOT, "korea-annual-leave-calculator", "index.html")
    script = """
    (function () {
      var out = {};
      function grab() {
        return {
          result: __get('al-result'), sub: __get('al-result-sub'), service: __get('al-service'),
          basis: __get('al-basis'), cycle: __get('al-cycle'), grant: __get('al-grant'),
          extra: __get('al-extra'), next: __get('al-next'), first: __get('al-firstyear'),
          status: __get('al-status'), note: __get('al-note')
        };
      }
      __set('al-hire', '2023-03-01'); __set('al-refer', '2026-12-16');
      out.def = grab();
      __set('al-hire', '2026-03-01');
      out.firstYear = grab();
      __set('al-hire', '2005-12-16');
      out.cap = grab();
      __checkRadio('al-basis-calendar');
      out.calCap = grab();
      __set('al-hire', '2021-03-01'); __set('al-refer', '2022-06-01');
      out.prop = grab();
      __set('al-refer', '2026-12-16');
      out.cal = grab();
      __checkRadio('al-basis-hire');
      __set('al-hire', '2026-12-16');
      out.sameDay = grab();
      __set('al-hire', '2027-01-01');
      out.reversed = grab();
      __set('al-hire', '');
      out.empty = grab();
      __set('al-hire', '2023-03-01'); __set('al-refer', '2026-12-16');
      out.pay = {
        result: __get('al-pay-result'), sub: __get('al-pay-sub'), hourly: __get('al-pay-hourly'),
        daily: __get('al-pay-daily'), note: __get('al-pay-note'),
        monthlyShown: document.getElementById('al-monthly-field').style.display
      };
      __checkRadio('al-wage-hourly');
      out.hourlyMode = {
        result: __get('al-pay-result'), daily: __get('al-pay-daily'),
        hourlyShown: document.getElementById('al-hourly-field').style.display,
        monthlyShown: document.getElementById('al-monthly-field').style.display
      };
      __set('al-hourly', '15000');
      out.hourly = { result: __get('al-pay-result'), sub: __get('al-pay-sub'), daily: __get('al-pay-daily') };
      __set('al-unused', '0');
      out.zeroDays = __get('al-pay-result');
      __set('al-unused', '15');
      __set('al-hourly', '0');
      out.noWage = __get('al-pay-result');
      out.noWageSub = __get('al-pay-sub');
      __set('al-hourly', '15000');
      __set('al-unused', '30');
      out.over = __get('al-pay-result');
      out.overNote = __get('al-pay-note');
      __set('al-unused', '15');
      __fireOn(document.getElementById('al-today').i, 'click');
      out.today = document.getElementById('al-refer').value;
      return out;
    })()
    """
    print("\nAnnual leave calculator")
    r = run(al_page, script)
    check("leave this year", r["def"]["result"], "16 days")
    check("leave sub", r["def"]["sub"],
          "for the leave year 1 Mar 2026 – 28 Feb 2027 · 3 years of service")
    check("service length", r["def"]["service"], "1,386 days · 3 years 9 months")
    check("basis label", r["def"]["basis"], "Your hire date")
    check("leave year", r["def"]["cycle"], "1 Mar 2026 – 28 Feb 2027")
    check("granted days", r["def"]["grant"], "16 days")
    check("service bonus", r["def"]["extra"], "+1 day from service")
    check("next grant", r["def"]["next"], "1 Mar 2027 · 16 days")
    check("first-year field idle", r["def"]["first"], "—")
    check("three years status", r["def"]["status"], "3 years — 15 plus 1")
    check("note on the two-year step", "every two full years" in r["def"]["note"], True)
    check("first-year days", r["firstYear"]["result"], "9 days")
    check("first-year counter", r["firstYear"]["first"], "9 days of 11 monthly days")
    check("first-year status", r["firstYear"]["status"], "9 days — one a month")
    check("first-year next grant", r["firstYear"]["next"], "1 Mar 2027 · 15 days")
    check("first-year note", "9 days so far, 11 at most" in r["firstYear"]["note"], True)
    check("21 years at the cap", r["cap"]["result"], "25 days")
    check("cap status", r["cap"]["status"], "25 days — at the cap")
    check("cap bonus days", r["cap"]["extra"], "+10 days from service")
    check("cap note", "statutory ceiling of 25 days" in r["cap"]["note"], True)
    check("calendar years counted at 1 Jan", r["calCap"]["result"], "24 days")
    check("calendar cycle", r["calCap"]["cycle"], "1 Jan 2026 – 31 Dec 2026")
    check("calendar basis label", r["calCap"]["basis"], "Calendar year (1 Jan – 31 Dec)")
    check("calendar service status", r["calCap"]["status"], "20 years — 15 plus 9")
    check("calendar next grant", r["calCap"]["next"], "1 Jan 2027 · 25 days")
    check("first calendar year proportional", r["prop"]["result"], "12.6 days")
    check("proportional status", r["prop"]["status"], "first calendar year — 12.6 of 15 days")
    check("proportional note", "306 days worked in 2021 ÷ 365 = 12.6 days" in r["prop"]["note"], True)
    check("proportional next grant", r["prop"]["next"], "1 Jan 2023 · 15 days")
    check("calendar year in service", r["cal"]["result"], "16 days")
    check("calendar in-service status", r["cal"]["status"], "4 years — 15 plus 1")
    check("calendar next rises", r["cal"]["next"], "1 Jan 2027 · 17 days")
    check("same day", r["sameDay"]["result"], "0 days")
    check("same day sub", "under a month of service" in r["sameDay"]["sub"], True)
    check("reversed dates guarded", r["reversed"]["result"], "–")
    check("reversed dates message", r["reversed"]["sub"], "The date to measure at is before the hire date")
    check("empty date guarded", r["empty"]["result"], "–")
    check("empty date message", r["empty"]["sub"],
          "Enter your hire date and the date to measure the leave at")
    check("allowance", r["pay"]["result"], "₩1,722,488")
    check("allowance sub", r["pay"]["sub"], "15 days × ₩114,833 a day")
    check("ordinary hourly wage", r["pay"]["hourly"], "₩14,354")
    check("one day's ordinary wage", r["pay"]["daily"], "₩114,833")
    check("monthly field shown", r["pay"]["monthlyShown"], "")
    check("dividend note", "÷ 209 hours" in r["pay"]["note"], True)
    check("hourly mode total", r["hourlyMode"]["result"], "₩1,800,000")
    check("hourly mode day", r["hourlyMode"]["daily"], "₩120,000")
    check("hourly field shown", r["hourlyMode"]["hourlyShown"], "")
    check("monthly field hidden", r["hourlyMode"]["monthlyShown"], "none")
    check("hourly mode sub", r["hourly"]["sub"], "15 days × ₩120,000 a day")
    check("no unused days", r["zeroDays"], "₩0")
    check("no wage guarded", r["noWage"], "–")
    check("no wage message", r["noWageSub"], "Enter the ordinary wage your contract pays")
    check("more than 25 days", r["over"], "₩3,600,000")
    check("carried-days note", "carried across leave years" in r["overNote"], True)
    check("today button", len(r["today"]) == 10 and r["today"][4] == "-", True)

    # ---- Customs duty (해외직구 관세 · 부가세) ----
    cd_page = os.path.join(ROOT, "korea-customs-duty-calculator", "index.html")
    script = """
    (function () {
      var out = {};
      function grab() {
        return {
          result: __get('cd-result'), sub: __get('cd-result-sub'), declared: __get('cd-declared'),
          limit: __get('cd-limit'), over: __get('cd-over'), cifUsd: __get('cd-cif-usd'),
          cifKrw: __get('cd-cif-krw'), duty: __get('cd-duty'), vat: __get('cd-vat'),
          tax: __get('cd-tax'), landed: __get('cd-landed'), rate: __get('cd-rate'),
          limitKrw: __get('cd-limit-krw'), note: __get('cd-note'),
          dutyShown: document.getElementById('cd-duty-field').style.display
        };
      }
      out.def = grab();
      __set('cd-price', '180'); __set('cd-ship', '20'); __checkRadio('cd-origin-us-express');
      out.usExpress = grab();
      __checkRadio('cd-origin-us-post');
      out.usPost = grab();
      __checkRadio('cd-origin-other');
      out.otherOver = grab();
      __set('cd-price', '250'); __set('cd-ship', '25'); __checkRadio('cd-basis-18');
      out.clothing = grab();
      __checkRadio('cd-basis-item');
      out.item = grab();
      __set('cd-duty-rate', '0');
      out.zeroDuty = grab();
      __set('cd-duty-rate', '13'); __checkRadio('cd-basis-15');
      __set('cd-price', '150');
      out.atLine = grab();
      __set('cd-price', '');
      out.noPrice = grab();
      __set('cd-price', '250'); __set('cd-fx', '0');
      out.noFx = grab();
      __set('cd-fx', '1350');
      return out;
    })()
    """
    r = run(cd_page, script)
    check("duty on the default order", r["def"]["result"], "₩55,688")
    check("duty sub line", r["def"]["sub"], "simplified rate 15% (duty and VAT together) on ₩371,250")
    check("goods value tested", r["def"]["declared"], "$250")
    check("line for anywhere else", r["def"]["limit"], "$150 · anywhere else")
    check("over the line by", r["def"]["over"], "$100 over")
    check("CIF in dollars", r["def"]["cifUsd"], "$275")
    check("CIF in won", r["def"]["cifKrw"], "₩371,250")
    check("duty inside the simplified rate", r["def"]["duty"], "in the 15% rate")
    check("VAT inside the simplified rate", r["def"]["vat"], "in the 15% rate")
    check("total tax", r["def"]["tax"], "₩55,688")
    check("parcel and tax", r["def"]["landed"], "₩426,938")
    check("tax share of CIF", r["def"]["rate"], "15%")
    check("the line in won", r["def"]["limitKrw"], "≈ ₩202,500")
    check("duty field hidden on the simplified rate", r["def"]["dutyShown"], "none")
    check("whole parcel wording", "not just the $100 over it" in r["def"]["note"], True)
    check("other routes shown", "₩90,214" in r["def"]["note"], True)
    check("US express clears", r["usExpress"]["result"], "₩0")
    check("US express line", r["usExpress"]["limit"], "$200 · express from the US")
    check("US express sub", r["usExpress"]["sub"], "Under the $200 line — no duty and no VAT on the goods")
    check("US express room left", r["usExpress"]["over"], "$20 of room")
    check("US express CIF", r["usExpress"]["cifKrw"], "₩270,000")
    check("US post held to 150", r["usPost"]["limit"], "$150 · post from the US")
    check("US post taxed", r["usPost"]["result"], "₩40,500")
    check("US post over by", r["usPost"]["over"], "$30 over")
    check("other origin keeps the 150 line", r["otherOver"]["result"], "₩40,500")
    check("clothing simplified 18%", r["clothing"]["result"], "₩66,825")
    check("clothing rate label", r["clothing"]["sub"], "simplified rate 18% (duty and VAT together) on ₩371,250")
    check("item duty", r["item"]["duty"], "₩48,263")
    check("item VAT on duty-added value", r["item"]["vat"], "₩41,951")
    check("item total", r["item"]["result"], "₩90,214")
    check("item landed", r["item"]["landed"], "₩461,464")
    check("item effective rate", r["item"]["rate"], "24.3%")
    check("duty field shown with the item rate", r["item"]["dutyShown"], "")
    check("zero duty line", r["zeroDuty"]["result"], "₩37,125")
    check("zero duty VAT only", r["zeroDuty"]["rate"], "10%")
    check("exactly at the line clears", r["atLine"]["result"], "₩0")
    check("exactly at the line has no room", r["atLine"]["over"], "$0 of room")
    check("no price guarded", r["noPrice"]["result"], "–")
    check("no price message", r["noPrice"]["sub"], "Enter what you paid for the goods in US dollars")
    check("no rate guarded", r["noFx"]["result"], "–")
    check("no rate message", r["noFx"]["sub"], "Enter the exchange rate in won per US dollar")

    # ---- Aspect ratio (resize, fit, crop) ----
    ar_page = os.path.join(ROOT, "aspect-ratio-calculator", "index.html")
    script = """
    (function () {
      var out = {};
      function read() {
        return {
          ratio: __get('ar-ratio'), decimal: __get('ar-decimal'), mp: __get('ar-megapixels'),
          orient: __get('ar-orientation'), closest: __get('ar-closest'), note: __get('ar-note')
        };
      }
      function scale() {
        return {
          dim: __get('ar-dim'), mp: __get('ar-megapixels-out'), fit: __get('ar-fit-dim'),
          bars: __get('ar-fit-bars'), note: __get('ar-scale-note'),
          w: document.getElementById('ar-neww').value, h: document.getElementById('ar-newh').value
        };
      }
      function crop() {
        return { dim: __get('ar-crop-dim'), cut: __get('ar-crop-cut'), note: __get('ar-crop-note') };
      }
      out.read = read();
      __set('ar-w', '1080'); __set('ar-h', '1350');
      out.portrait = read();
      __set('ar-w', '1927'); __set('ar-h', '1080');
      out.odd = read();
      __set('ar-w', '0');
      out.noSize = read();
      __set('ar-w', '1920'); __set('ar-h', '1080');

      out.scale = scale();
      __set('ar-neww', '1280');
      out.smaller = scale();
      __set('ar-newh', '1440');
      out.fromHeight = scale();
      __clickSelector('[data-ar-preset="4:5"]');
      out.preset = scale();
      __set('ar-box-w', '1080'); __set('ar-box-h', '1350');
      out.filled = scale();
      __set('ar-rw', '0');
      out.noRatio = scale();
      __set('ar-rw', '16'); __set('ar-rh', '9');
      __set('ar-box-h', '1080');

      out.crop = crop();
      __set('ar-src-w', '1080'); __set('ar-src-h', '1920');
      __set('ar-crop-rw', '1'); __set('ar-crop-rh', '1');
      out.squareCrop = crop();
      __set('ar-src-w', '1920'); __set('ar-src-h', '1080');
      __set('ar-crop-rw', '16'); __set('ar-crop-rh', '9');
      out.sameShape = crop();
      __set('ar-src-h', '0');
      out.noSource = crop();
      return out;
    })()
    """
    r = run(ar_page, script)
    check("16:9 read out of 1920 x 1080", r["read"]["ratio"], "16:9")
    check("decimal ratio", r["read"]["decimal"], "1.778 : 1")
    check("megapixels", r["read"]["mp"], "2.07 MP")
    check("orientation", r["read"]["orient"], "Landscape (wider than tall)")
    check("nearest common ratio", r["read"]["closest"], "16:9 — exact")
    check("gcd note", "both sides divide by 120" in r["read"]["note"], True)
    check("portrait 4:5", r["portrait"]["ratio"], "4:5")
    check("portrait decimal", r["portrait"]["decimal"], "0.8 : 1")
    check("portrait megapixels", r["portrait"]["mp"], "1.46 MP")
    check("portrait orientation", r["portrait"]["orient"], "Portrait (taller than wide)")
    check("odd size keeps its own ratio", r["odd"]["ratio"], "1927:1080")
    check("odd size names the nearest shape", r["odd"]["closest"], "16:9 — off by 0.4%")
    check("no size guarded", r["noSize"]["ratio"], "–")
    check("16:9 at 1920 wide", r["scale"]["dim"], "1,920 × 1,080 px")
    check("height follows width", r["scale"]["h"], "1080")
    check("scaled megapixels", r["scale"]["mp"], "2.07 MP")
    check("fit inside a square", r["scale"]["fit"], "1,080 × 608 px")
    check("letterbox bars", r["scale"]["bars"], "236 px of space above and below")
    check("scale note", "1,920 px wide comes to 1,080 px tall" in r["scale"]["note"], True)
    check("1280 wide gives 720", r["smaller"]["dim"], "1,280 × 720 px")
    check("1280 wide megapixels", r["smaller"]["mp"], "0.92 MP")
    check("height drives the width", r["fromHeight"]["dim"], "2,560 × 1,440 px")
    check("height field followed", r["fromHeight"]["w"], "2560")
    check("4:5 preset", r["preset"]["dim"], "2,560 × 3,200 px")
    check("4:5 preset height", r["preset"]["h"], "3200")
    check("boxes that match fill", r["filled"]["bars"], "fills the box")
    check("boxes that match", r["filled"]["fit"], "1,080 × 1,350 px")
    check("no ratio guarded", r["noRatio"]["dim"], "–")
    check("no ratio message", r["noRatio"]["note"], "Give the ratio as two numbers — 16:9, 4:5, 2.39:1 all work.")
    check("4:5 crop of a landscape frame", r["crop"]["dim"], "864 × 1,080 px")
    check("crop sides cut", r["crop"]["cut"], "528 px cut from each side")
    check("crop note counts both sides", "loses 1,056 px of width" in r["crop"]["note"], True)
    check("square crop of a portrait frame", r["squareCrop"]["dim"], "1,080 × 1,080 px")
    check("square crop cuts top and bottom", r["squareCrop"]["cut"], "420 px cut from top and bottom")
    check("same shape needs no crop", r["sameShape"]["cut"], "nothing to cut")
    check("no source guarded", r["noSource"]["dim"], "–")

    # ---- Korea loan repayment (equal payment, equal principal, interest only) ----
    ln_page = os.path.join(ROOT, "korea-loan-calculator", "index.html")
    script = """
    (function () {
      var out = {};
      function snap() {
        return {
          monthly: __get('ln-monthly'), sub: __get('ln-monthly-sub'),
          borrowed: __get('ln-borrowed'), int: __get('ln-total-int'), total: __get('ln-total-paid'),
          share: __get('ln-share'), fi: __get('ln-first-interest'), fp: __get('ln-first-principal'),
          last: __get('ln-last-pay'), y1i: __get('ln-year1-interest'), y1p: __get('ln-year1-principal'),
          count: __get('ln-count'), note: __get('ln-note')
        };
      }
      function cmp() {
        return {
          eqPay: __get('ln-eq-pay'), eqInt: __get('ln-eq-int'), eqTotal: __get('ln-eq-total'), eqShare: __get('ln-eq-share'),
          prPay: __get('ln-pr-pay'), prInt: __get('ln-pr-int'), prTotal: __get('ln-pr-total'), prShare: __get('ln-pr-share'),
          blPay: __get('ln-bl-pay'), blInt: __get('ln-bl-int'), blTotal: __get('ln-bl-total'), blShare: __get('ln-bl-share'),
          gap: __get('ln-cmp-gap'), note: __get('ln-cmp-note')
        };
      }
      function rates() {
        return {
          lowLabel: __get('ln-low-label'), lowPay: __get('ln-low-pay'), lowInt: __get('ln-low-int'),
          baseLabel: __get('ln-base-label'), basePay: __get('ln-base-pay'), baseInt: __get('ln-base-int'),
          highLabel: __get('ln-high-label'), highPay: __get('ln-high-pay'), highInt: __get('ln-high-int'),
          note: __get('ln-rate-note')
        };
      }
      function prepay() {
        return {
          fee: __get('ln-prepay-fee'), sub: __get('ln-prepay-sub'), balance: __get('ln-prepay-balance'),
          left: __get('ln-prepay-interest-left'), share: __get('ln-prepay-fee-share'), note: __get('ln-prepay-note')
        };
      }
      function dsr() {
        return {
          pct: __get('ln-dsr-pct'), sub: __get('ln-dsr-sub'), plain: __get('ln-dsr-plain'),
          cap: __get('ln-dsr-cap'), newfy: __get('ln-dsr-newfy'), max: __get('ln-dsr-max'), note: __get('ln-dsr-note')
        };
      }
      function schedule() { return document.getElementById('ln-schedule-body').innerHTML; }
      function scheduleSub() { return __get('ln-schedule-sub'); }

      __set('ln-stress', '1.5');
      __set('ln-cap', '40');
      out.base = snap();
      out.cmp = cmp();
      out.rates = rates();
      out.prepay = prepay();
      out.dsr = dsr();
      out.schedule = schedule();
      out.scheduleSub = scheduleSub();

      __checkRadio('ln-method-principal');
      out.principal = snap();
      out.scheduleSubPrincipal = scheduleSub();
      out.cmpPrincipal = cmp();
      __checkRadio('ln-method-bullet');
      out.bullet = snap();
      __checkRadio('ln-method-equal');

      __set('ln-grace', '12');
      out.grace = snap();
      __set('ln-grace', '0');

      __set('ln-rate', '0');
      out.zero = snap();
      __set('ln-rate', '4.5');

      __set('ln-years', '20');
      out.twenty = snap();
      __set('ln-years', '30');

      __set('ln-amount', '0');
      out.noAmount = snap();
      out.noCmp = cmp();
      out.noSchedule = schedule();
      __set('ln-amount', '300000000');

      __set('ln-prepay-month', '36');
      out.prepayAfter = prepay();
      __set('ln-prepay-month', '12');
      __set('ln-prepay-amount', '0');
      out.prepayNoAmount = prepay();
      __set('ln-prepay-amount', '100000000');

      __set('ln-stress', '3');
      out.dsrMetro = dsr();
      __set('ln-stress', '1.5');
      __set('ln-cap', '50');
      out.dsrSecond = dsr();
      __set('ln-cap', '40');
      __set('ln-income', '0');
      out.dsrNoIncome = dsr();
      return out;
    })()
    """
    r = run(ln_page, script)
    check("equal payment a month", r["base"]["monthly"], "₩1,520,056")
    check("equal payment sub line", r["base"]["sub"],
          "a month · ₩547,220,135 over 30 years · interest is 82.4% of the loan")
    check("borrowed echoed", r["base"]["borrowed"], "₩300,000,000")
    check("equal payment total interest", r["base"]["int"], "₩247,220,135")
    check("equal payment total repaid", r["base"]["total"], "₩547,220,135")
    check("interest share of the loan", r["base"]["share"], "82.4%")
    check("first month interest", r["base"]["fi"], "₩1,125,000")
    check("first month principal", r["base"]["fp"], "₩395,056")
    check("last month payment", r["base"]["last"], "₩1,520,056")
    check("year one interest", r["base"]["y1i"], "₩13,400,991")
    check("year one principal", r["base"]["y1p"], "₩4,839,680")
    check("payment count", r["base"]["count"], "360 monthly payments")
    check("monthly rate written out", "0.3750%" in r["base"]["note"], True)
    check("equal payment note explains the split", "₩395,056 off the balance" in r["base"]["note"], True)

    check("comparison equal payment", r["cmp"]["eqPay"], "₩1,520,056")
    check("comparison equal principal payment", r["cmp"]["prPay"], "₩1,958,333")
    check("comparison equal principal interest", r["cmp"]["prInt"], "₩203,062,500")
    check("comparison equal principal total", r["cmp"]["prTotal"], "₩503,062,500")
    check("comparison equal principal share", r["cmp"]["prShare"], "67.7%")
    check("comparison interest only payment", r["cmp"]["blPay"], "₩1,125,000")
    check("comparison interest only interest", r["cmp"]["blInt"], "₩405,000,000")
    check("comparison interest only total", r["cmp"]["blTotal"], "₩705,000,000")
    check("comparison interest only share", r["cmp"]["blShare"], "135.0%")
    check("comparison names the gap", "₩44,157,635 more interest" in r["cmp"]["note"], True)
    check("comparison names the first payment gap", "₩438,277 higher" in r["cmp"]["note"], True)

    check("rate one point lower", r["rates"]["lowLabel"], "3.5%")
    check("rate one point lower payment", r["rates"]["lowPay"], "₩1,347,134")
    check("rate one point lower interest", r["rates"]["lowInt"], "₩184,968,263")
    check("rate as entered", r["rates"]["baseLabel"], "4.5%")
    check("rate one point higher payment", r["rates"]["highPay"], "₩1,703,367")
    check("rate one point higher interest", r["rates"]["highInt"], "₩313,212,121")
    check("rate note counts the difference", "₩128,243,859" in r["rates"]["note"], True)

    check("prepayment fee", r["prepay"]["fee"], "₩466,667")
    check("prepayment fee share", r["prepay"]["share"], "0.5% of the sum you repay")
    check("balance after a year", r["prepay"]["balance"], "₩295,160,320")
    check("interest still to come", r["prepay"]["left"], "₩233,819,144")
    check("fee after three years is zero", r["prepayAfter"]["fee"], "₩0")
    check("fee after three years says so", r["prepayAfter"]["sub"], "nothing — after three years the fee has to be zero")
    check("prepayment with no amount guarded", r["prepayNoAmount"]["fee"], "–")

    check("DSR with the stress rate", r["dsr"]["pct"], "43.2%")
    check("DSR without the stress rate", r["dsr"]["plain"], "36.5%")
    check("DSR cap in money", r["dsr"]["cap"], "₩20,000,000 a year")
    check("first year tested at the stress rate", r["dsr"]["newfy"], "₩21,583,819")
    check("largest loan the cap allows", r["dsr"]["max"], "₩277,980,000")
    check("DSR sub names the stress rate", "1.5% stress rate" in r["dsr"]["sub"], True)
    check("mortgage stress rate raises the DSR", r["dsrMetro"]["pct"], "50.3%")
    check("mortgage stress rate lowers the limit", r["dsrMetro"]["max"], "₩238,360,000")
    check("second-tier cap allows more", r["dsrSecond"]["max"], "₩347,480,000")
    check("no income guarded", r["dsrNoIncome"]["pct"], "–")

    check("equal principal a month", r["principal"]["monthly"], "₩1,958,333")
    check("equal principal last payment", r["principal"]["last"], "₩836,458")
    check("equal principal total interest", r["principal"]["int"], "₩203,062,500")
    check("equal principal first principal", r["principal"]["fp"], "₩833,333")
    check("equal principal year one principal", r["principal"]["y1p"], "₩10,000,000")
    check("equal principal note", "same slice of the loan every month" in r["principal"]["note"], True)
    check("interest only a month", r["bullet"]["monthly"], "₩1,125,000")
    check("interest only balloon", r["bullet"]["last"], "₩301,125,000")
    check("interest only total interest", r["bullet"]["int"], "₩405,000,000")
    check("interest only sub line", r["bullet"]["sub"],
          "interest only each month · ₩300,000,000 falls due in the last one · interest ₩405,000,000 (135.0% of the loan)")
    check("interest only year one principal is nothing", r["bullet"]["y1p"], "₩0")

    check("grace period payment", r["grace"]["monthly"], "₩1,544,980")
    check("grace period total interest", r["grace"]["int"], "₩251,153,026")
    check("grace period starts with no principal", r["grace"]["fp"], "₩0")
    check("grace period sub line", r["grace"]["sub"],
          "a month after 12 months of interest only · ₩551,153,026 over 30 years · interest is 83.7% of the loan")

    check("0% loan pays the principal only", r["zero"]["monthly"], "₩833,333")
    check("0% loan has no interest", r["zero"]["int"], "₩0")
    check("0% loan share", r["zero"]["share"], "0.0%")
    check("20 year payment", r["twenty"]["monthly"], "₩1,897,948")
    check("20 year total interest", r["twenty"]["int"], "₩155,507,551")
    check("no amount guarded", r["noAmount"]["monthly"], "–")
    check("no amount message", r["noAmount"]["sub"], "Enter how much you borrow and for how long")
    check("no amount comparison guarded", r["noCmp"]["eqPay"], "–")
    check("no amount schedule cleared", r["noSchedule"], "")

    check("comparison headline", r["cmp"]["gap"], "Equal principal saves ₩44,157,635 of interest over equal payment")
    check("schedule sub names the plan", r["scheduleSub"], "Equal payment on ₩300,000,000 at 4.5% over 30 years")
    check("schedule sub follows the method", r["scheduleSubPrincipal"], "Equal principal on ₩300,000,000 at 4.5% over 30 years")
    check("schedule has a row a year", r["schedule"].count("<tr>"), 30)
    check("schedule year one", "<tr><td>1</td><td>₩18,240,671</td><td>₩13,400,991</td><td>₩295,160,320</td></tr>" in r["schedule"], True)
    check("schedule last year clears the balance", "<tr><td>30</td><td>₩18,240,671</td><td>₩436,944</td><td>₩0</td></tr>" in r["schedule"], True)

    # ---- Dividend yield, income goal and DRIP (배당수익률 · 배당금 재투자) ----
    dv_page = os.path.join(ROOT, "dividend-yield-calculator", "index.html")
    script = """
    (function () {
      var out = {};
      function snap() {
        return {
          y: __get('dv-yield'), ysub: __get('dv-yield-sub'), shares: __get('dv-shares'),
          inv: __get('dv-invested'), left: __get('dv-left'), gross: __get('dv-gross'),
          taxed: __get('dv-taxed'), net: __get('dv-net'), month: __get('dv-month'),
          nety: __get('dv-netyield'), note: __get('dv-note'),
          goalCap: __get('dv-goal-capital'), goalSub: __get('dv-goal-sub'),
          goalShares: __get('dv-goal-shares'), goalCost: __get('dv-goal-cost'),
          goalGross: __get('dv-goal-gross'), goalTax: __get('dv-goal-tax'), goalNote: __get('dv-goal-note'),
          final: __get('dv-final'), finalSub: __get('dv-final-sub'), total: __get('dv-total-net'),
          lastNet: __get('dv-last-net'), yoc: __get('dv-yoc'), nodrip: __get('dv-nodrip'),
          extra: __get('dv-extra'), contrib: __get('dv-contrib'), dripNote: __get('dv-drip-note'),
          schedSub: __get('dv-schedule-sub'), schedNote: __get('dv-schedule-note')
        };
      }
      function schedule() { return document.getElementById('dv-schedule-body').innerHTML; }

      out.base = snap();
      out.sched = schedule();
      out.krwAffix = __get('dv-amount-affix');

      __checkRadio('dv-currency-usd');
      out.usd = snap();
      __checkRadio('dv-currency-krw');

      __set('dv-tax', '15');
      out.usTax = snap();
      __set('dv-tax', '0');
      out.noTax = snap();
      __set('dv-tax', '15.4');

      __set('dv-price', '0');
      out.noPrice = snap();
      __set('dv-price', '50000');

      __set('dv-amount', '10000050');
      out.odd = snap();
      __set('dv-amount', '10000000');

      __set('dv-dps', '0');
      out.noDps = snap();
      __set('dv-dps', '1500');

      __set('dv-goal-amount', '0');
      out.noGoal = snap();
      __set('dv-goal-amount', '500000');

      __set('dv-years', '1');
      out.oneYear = snap();
      out.oneSched = schedule();
      __set('dv-years', '10');

      __set('dv-growth', '0');
      __set('dv-price-growth', '0');
      out.flat = snap();
      __set('dv-growth', '3');
      __set('dv-price-growth', '4');

      __set('dv-tax-rate', '15');
      out.usDripTax = snap();
      __set('dv-tax-rate', '15.4');

      __set('dv-start-yield', '0');
      out.zeroYield = snap();
      __set('dv-start-yield', '3');

      __set('dv-start', '0');
      out.noStart = snap();
      out.noStartSched = schedule();
      __set('dv-start', '10000000');

      __set('dv-years', '30');
      out.thirty = snap();
      out.thirtySched = schedule();
      return out;
    })()
    """
    r = run(dv_page, script)
    check("dividend yield", r["base"]["y"], "3.00%")
    check("yield sub line", r["base"]["ysub"], "₩1,500 a year on a ₩50,000 share · after tax (15.4%), 2.54%")
    check("shares bought", r["base"]["shares"], "200 shares")
    check("amount invested", r["base"]["inv"], "₩10,000,000")
    check("nothing left in cash", r["base"]["left"], "₩0")
    check("gross annual dividend", r["base"]["gross"], "₩300,000")
    check("Korean dividend tax withheld", r["base"]["taxed"], "−₩46,200 (15.4%)")
    check("after-tax annual dividend", r["base"]["net"], "₩253,800")
    check("after-tax monthly dividend", r["base"]["month"], "₩21,150")
    check("after-tax yield", r["base"]["nety"], "2.54%")
    check("yield note names the withholding", "15.4% — 14% income tax plus 1.4% local income tax" in r["base"]["note"], True)
    check("currency affix is won", r["krwAffix"], "₩")

    check("US tax on the same share", r["usTax"]["taxed"], "−₩45,000 (15%)")
    check("US after-tax annual dividend", r["usTax"]["net"], "₩255,000")
    check("US after-tax yield", r["usTax"]["nety"], "2.55%")
    check("US note names the treaty", "Korea–US tax treaty" in r["usTax"]["note"], True)
    check("no-tax dividend", r["noTax"]["net"], "₩300,000")
    check("no-tax monthly dividend", r["noTax"]["month"], "₩25,000")

    check("USD switch changes the symbol", r["usd"]["net"], "$253,800")
    check("USD switch keeps the yield", r["usd"]["y"], "3.00%")

    check("whole shares leave cash", r["odd"]["left"], "₩50")
    check("leftover cash is explained", "₩50 is left over" in r["odd"]["note"], True)
    check("zero dividend yields nothing", r["noDps"]["y"], "0.00%")
    check("zero dividend note", "paying no dividend" in r["noDps"]["note"], True)
    check("no price guarded", r["noPrice"]["y"], "–")
    check("no price message", r["noPrice"]["ysub"], "Enter an amount to invest and a share price")
    check("no price goal guarded", r["noPrice"]["goalCap"], "–")
    check("no price goal message", "cannot be worked out without a yield" in r["noPrice"]["goalNote"], True)

    check("capital for ₩500,000 a month", r["base"]["goalCap"], "₩236,406,619")
    check("goal sub names the after-tax yield", r["base"]["goalSub"], "to pay ₩500,000 a month after tax at a 2.54% after-tax yield (3.00% before tax)")
    check("goal shares rounded up", r["base"]["goalShares"], "4,729 shares")
    check("goal share cost", r["base"]["goalCost"], "₩236,450,000")
    check("goal gross dividend", r["base"]["goalGross"], "₩7,092,199")
    check("goal tax", r["base"]["goalTax"], "−₩1,092,199")
    check("goal with US tax", r["usTax"]["goalCap"], "₩235,294,118")
    check("goal with no tax", r["noTax"]["goalCap"], "₩200,000,000")
    check("goal with no dividend guarded", r["noDps"]["goalCap"], "–")
    check("goal with no target guarded", r["noGoal"]["goalCap"], "–")

    check("DRIP final value", r["base"]["final"], "₩18,649,989")
    check("DRIP sub line", r["base"]["finalSub"], "after 10 years · 1.86× the ₩10,000,000 you started with · every dividend reinvested")
    check("DRIP dividends received", r["base"]["total"], "₩3,259,709")
    check("DRIP last-year dividend", r["base"]["lastNet"], "₩408,097")
    check("DRIP yield on cost", r["base"]["yoc"], "4.08%")
    check("spending the dividends instead", r["base"]["nodrip"], "₩17,711,975")
    check("what reinvesting adds", r["base"]["extra"], "₩938,014")
    check("value from reinvested dividends", r["base"]["contrib"], "₩3,847,546")
    check("DRIP note", "reinvesting adds ₩938,014" in r["base"]["dripNote"], True)
    check("DRIP schedule has a row a year", r["sched"].count("<tr>"), 10)
    check("DRIP schedule year one", "<tr><td>1</td><td>₩253,800</td><td>₩10,653,800</td><td>₩10,653,800</td></tr>" in r["sched"], True)
    check("DRIP schedule last year", "<tr><td>10</td><td>₩408,097</td><td>₩18,649,989</td><td>₩17,711,975</td></tr>" in r["sched"], True)
    check("DRIP schedule sub", r["base"]["schedSub"], "Reinvesting at the year-end price · 3% yield at the start, 3% dividend growth, 4% price growth, 15.4% tax")
    check("DRIP schedule note", "₩3,847,546 of the ₩18,649,989" in r["base"]["schedNote"], True)

    check("DRIP one year", r["oneYear"]["final"], "₩10,653,800")
    check("DRIP one year adds nothing yet", r["oneYear"]["extra"], "₩0")
    check("DRIP one year has one row", r["oneSched"].count("<tr>"), 1)
    check("DRIP flat dividend and price", r["flat"]["final"], "₩12,848,381")
    check("DRIP flat last-year dividend", r["flat"]["lastNet"], "₩318,021")
    check("DRIP flat note explains simple compounding", "simple compounding" in r["flat"]["dripNote"], True)
    check("DRIP at the US 15% tax", r["usDripTax"]["final"], "₩18,670,139")
    check("DRIP at the US tax last-year dividend", r["usDripTax"]["lastNet"], "₩410,427")
    check("DRIP with a 0% yield", r["zeroYield"]["final"], "₩14,802,443")
    check("DRIP with a 0% yield pays nothing", r["zeroYield"]["total"], "₩0")
    check("DRIP with a 0% yield note", "nothing to reinvest" in r["zeroYield"]["dripNote"], True)
    check("DRIP with no starting sum guarded", r["noStart"]["final"], "–")
    check("DRIP with no starting sum clears the table", r["noStartSched"], "")
    check("DRIP thirty years", r["thirty"]["final"], "₩61,013,456")
    check("DRIP thirty years has thirty rows", r["thirtySched"].count("<tr>"), 30)
    check("DRIP thirty years final dividend", r["thirty"]["lastNet"], "₩1,104,742")

    # ---- Break-even point, profit target, payback and volume table (손익분기점 계산기) ----
    be_page = os.path.join(ROOT, "break-even-calculator", "index.html")
    script = """
    (function () {
      var out = {};
      function snap() {
        return {
          units: __get('be-units'), unitsSub: __get('be-units-sub'), contrib: __get('be-contrib'),
          beRev: __get('be-breakeven-rev'), revenue: __get('be-revenue'), totalCost: __get('be-total-cost'),
          profit: __get('be-profit'), margin: __get('be-margin'), mos: __get('be-mos'), note: __get('be-note'),
          tUnits: __get('be-target-units'), tSub: __get('be-target-sub'), tRev: __get('be-target-rev'),
          tAbove: __get('be-target-above'), tVar: __get('be-target-varcost'), tNote: __get('be-target-note'),
          pay: __get('be-payback'), paySub: __get('be-payback-sub'), payUnits: __get('be-payback-units'), payNote: __get('be-payback-note'),
          tableSub: __get('be-table-sub'), tableNote: __get('be-table-note'),
          affix: __get('be-fixed-affix') + __get('be-price-affix') + __get('be-var-affix') + '/' + __get('be-target-affix') + '/' + __get('be-invest-affix')
        };
      }
      function table() { return document.getElementById('be-table-body').innerHTML; }

      out.base = snap(); out.table = table();

      __checkRadio('be-currency-usd');
      out.usd = snap(); out.usdTable = table();
      __checkRadio('be-currency-krw');

      __set('be-price', '0');
      out.noPrice = snap(); out.noPriceTable = table();
      __set('be-price', '20000');

      __set('be-var', '20000');
      out.zeroContrib = snap(); out.zeroContribTable = table();
      __set('be-var', '25000');
      out.negContrib = snap();
      __set('be-var', '12000');

      __set('be-fixed', '0');
      out.noFixed = snap(); out.noFixedTable = table();
      __set('be-fixed', '2000000');

      __set('be-sales', '100');
      out.below = snap(); out.belowTable = table();
      __set('be-sales', '0');
      out.zeroSales = snap(); out.zeroSalesTable = table();
      __set('be-sales', '400');

      __set('be-fixed', '2500000');
      out.fixed25 = snap(); out.fixed25Table = table();
      __set('be-fixed', '2100000');
      out.oddFixed = snap();
      __set('be-fixed', '2000000');

      __set('be-target-profit', '0');
      out.noTarget = snap();
      __set('be-target-profit', '1000000');

      __set('be-invest', '0');
      out.noInvest = snap();
      __set('be-invest', '10000000');

      __set('be-sales', '200');
      out.belowPay = snap(); out.belowPayTable = table();
      __set('be-sales', '400');

      __set('be-price', '22000');
      out.price22 = snap();
      __set('be-price', '20000');

      __set('be-var', '11000');
      out.var11 = snap();
      __set('be-var', '12000');

      __set('be-invest', '500000');
      out.quickPay = snap();
      __set('be-invest', '10000000');

      return out;
    })()
    """
    r = run(be_page, script)

    check("break-even units", r["base"]["units"], "250 units")
    check("break-even sub line", r["base"]["unitsSub"], "a month to cover ₩2,000,000 of fixed costs · ₩5,000,000 in sales")
    check("contribution per unit", r["base"]["contrib"], "₩8,000 (40.0% of the price)")
    check("break-even revenue", r["base"]["beRev"], "₩5,000,000")
    check("sales at your volume", r["base"]["revenue"], "₩8,000,000")
    check("total costs at your volume", r["base"]["totalCost"], "₩6,800,000")
    check("profit at your volume", r["base"]["profit"], "₩1,200,000")
    check("profit margin", r["base"]["margin"], "15.0%")
    check("margin of safety", r["base"]["mos"], "150 units (37.5%)")
    check("break-even note", "Fixed costs of ₩2,000,000 a month take 250 units to cover (₩5,000,000 in revenue)" in r["base"]["note"], True)
    check("break-even note margin article", "a 15.0% margin" in r["base"]["note"], True)
    check("currency affixes", r["base"]["affix"], "₩₩₩/₩/₩")

    check("volume table has six rows", r["table"].count("<tr>"), 6)
    check("volume table 50% row", "<tr><td>50%</td><td>200</td><td>₩4,000,000</td><td>₩4,400,000</td><td>−₩400,000</td><td>−10.0%</td></tr>" in r["table"], True)
    check("volume table 150% row", "<tr><td>150%</td><td>600</td><td>₩12,000,000</td><td>₩9,200,000</td><td>₩2,800,000</td><td>23.3%</td></tr>" in r["table"], True)
    check("volume table 200% row", "<tr><td>200%</td><td>800</td><td>₩16,000,000</td><td>₩11,600,000</td><td>₩4,400,000</td><td>27.5%</td></tr>" in r["table"], True)
    check("volume table sub", r["base"]["tableSub"], "At your price, variable cost and fixed costs · six volumes from 50% to 200% of the 400 units a month you entered")
    check("volume table note", "at 200% (800 units) you make ₩4,400,000" in r["base"]["tableNote"], True)

    check("sales for ₩1,000,000 profit", r["base"]["tUnits"], "375 units")
    check("target sub line", r["base"]["tSub"], "a month to clear ₩2,000,000 of fixed costs and leave ₩1,000,000 — ₩7,500,000 in sales")
    check("target revenue", r["base"]["tRev"], "₩7,500,000")
    check("target above break-even", r["base"]["tAbove"], "125 units")
    check("target variable cost", r["base"]["tVar"], "₩4,500,000")
    check("target note", "125 units beyond the 250-unit break-even" in r["base"]["tNote"], True)

    check("payback months", r["base"]["pay"], "8.3 months")
    check("payback sub line", r["base"]["paySub"], "at ₩1,200,000 profit a month from 400 units — back in month 9 of trading")
    check("payback units in total", r["base"]["payUnits"], "3,334 units")
    check("payback note", "= ₩10,000,000 ÷ ₩1,200,000 = 8.3 months" in r["base"]["payNote"], True)

    check("USD switch changes the profit symbol", r["usd"]["profit"], "$1,200,000")
    check("USD switch changes the fixed-cost line", "$2,000,000" in r["usd"]["unitsSub"], True)
    check("USD switch changes the affixes", r["usd"]["affix"], "$$$/$/$")
    check("USD switch changes the target revenue", r["usd"]["tRev"], "$7,500,000")
    check("USD switch changes the table", "<tr><td>50%</td><td>200</td><td>$4,000,000</td><td>$4,400,000</td><td>−$400,000</td><td>−10.0%</td></tr>" in r["usdTable"], True)

    check("zero price guarded", r["noPrice"]["units"], "–")
    check("zero price message", r["noPrice"]["unitsSub"], "Enter a price per unit")
    check("zero price clears the stats", r["noPrice"]["profit"], "–")
    check("zero price note", "Enter a price per unit and a variable cost per unit" in r["noPrice"]["note"], True)
    check("zero price target guarded", r["noPrice"]["tUnits"], "–")
    check("zero price target message", r["noPrice"]["tSub"], "Enter a price and a variable cost per unit above")
    check("zero price payback guarded", r["noPrice"]["pay"], "–")
    check("zero price table cleared", r["noPriceTable"], "")
    check("zero price table sub", r["noPrice"]["tableSub"], "Enter a price and a variable cost per unit above")

    check("price equal to variable cost guarded", r["zeroContrib"]["units"], "–")
    check("price equal to variable cost message", r["zeroContrib"]["unitsSub"], "The price does not cover the variable cost")
    check("price equal to variable cost note", "leaves ₩0 toward fixed costs" in r["zeroContrib"]["note"], True)
    check("price equal to variable cost target message", r["zeroContrib"]["tSub"], "Set a price above the variable cost first")
    check("price equal to variable cost payback note", "No number of sales makes a profit at this price" in r["zeroContrib"]["payNote"], True)
    check("price equal to variable cost table cleared", r["zeroContribTable"], "")
    check("price below variable cost note", "leaves −₩5,000 toward fixed costs" in r["negContrib"]["note"], True)
    check("price below variable cost target note", "leaves nothing toward fixed costs" in r["negContrib"]["tNote"], True)

    check("no fixed costs break even at zero", r["noFixed"]["units"], "0 units")
    check("no fixed costs sub line", r["noFixed"]["unitsSub"], "no fixed costs to cover — every sale adds ₩8,000 to profit")
    check("no fixed costs revenue", r["noFixed"]["beRev"], "₩0")
    check("no fixed costs profit", r["noFixed"]["profit"], "₩3,200,000")
    check("no fixed costs margin", r["noFixed"]["margin"], "40.0%")
    check("no fixed costs margin of safety", r["noFixed"]["mos"], "400 units (100.0%)")
    check("no fixed costs note", "With no fixed costs there is nothing to cover" in r["noFixed"]["note"], True)
    check("no fixed costs target units", r["noFixed"]["tUnits"], "125 units")
    check("no fixed costs payback", r["noFixed"]["pay"], "3.1 months")
    check("no fixed costs payback sub", r["noFixed"]["paySub"], "at ₩3,200,000 profit a month from 400 units — back in month 4 of trading")
    check("no fixed costs payback units", r["noFixed"]["payUnits"], "1,250 units")
    check("no fixed costs table stays at 40%", r["noFixedTable"].count("40.0%"), 6)

    check("below break-even profit", r["below"]["profit"], "−₩1,200,000")
    check("below break-even margin", r["below"]["margin"], "−60.0%")
    check("below break-even margin of safety", r["below"]["mos"], "−150 units (−150.0%)")
    check("below break-even note", "150 units short of the 250-unit break-even and lose ₩1,200,000" in r["below"]["note"], True)
    check("below break-even payback guarded", r["below"]["pay"], "–")
    check("below break-even payback message", r["below"]["paySub"], "Your sales are below the break-even point")
    check("below break-even payback note", "no monthly profit yet" in r["below"]["payNote"], True)
    check("below break-even table has six rows", r["belowTable"].count("<tr>"), 6)
    check("below break-even table 50% row", "<tr><td>50%</td><td>50</td><td>₩1,000,000</td><td>₩2,600,000</td><td>−₩1,600,000</td><td>−160.0%</td></tr>" in r["belowTable"], True)
    check("below break-even table note", "you lose ₩1,200,000; at 200% (200 units) you lose ₩400,000" in r["below"]["tableNote"], True)

    check("zero sales revenue", r["zeroSales"]["revenue"], "₩0")
    check("zero sales total cost", r["zeroSales"]["totalCost"], "₩2,000,000")
    check("zero sales profit", r["zeroSales"]["profit"], "−₩2,000,000")
    check("zero sales margin guarded", r["zeroSales"]["margin"], "–")
    check("zero sales safety guarded", r["zeroSales"]["mos"], "–")
    check("zero sales note", "At zero sales you lose the whole ₩2,000,000" in r["zeroSales"]["note"], True)
    check("zero sales payback message", r["zeroSales"]["paySub"], "Enter the units you sell a month above")
    check("zero sales payback note", "At zero sales there is no monthly profit" in r["zeroSales"]["payNote"], True)
    check("zero sales table cleared", r["zeroSalesTable"], "")
    check("zero sales table sub", r["zeroSales"]["tableSub"], "Enter the units you sell a month above")

    check("higher fixed costs round break-even up", r["fixed25"]["units"], "313 units")
    check("higher fixed costs break-even revenue", r["fixed25"]["beRev"], "₩6,260,000")
    check("higher fixed costs profit", r["fixed25"]["profit"], "₩700,000")
    check("higher fixed costs margin", r["fixed25"]["margin"], "8.8%")
    check("higher fixed costs safety", r["fixed25"]["mos"], "87 units (21.8%)")
    check("higher fixed costs note article", "an 8.8% margin" in r["fixed25"]["note"], True)
    check("higher fixed costs target units", r["fixed25"]["tUnits"], "438 units")
    check("higher fixed costs target revenue", r["fixed25"]["tRev"], "₩8,760,000")
    check("higher fixed costs target above", r["fixed25"]["tAbove"], "125 units")
    check("higher fixed costs payback", r["fixed25"]["pay"], "14.3 months")
    check("higher fixed costs payback units", r["fixed25"]["payUnits"], "5,715 units")
    check("higher fixed costs table 75% row", "<tr><td>75%</td><td>300</td><td>₩6,000,000</td><td>₩6,100,000</td><td>−₩100,000</td><td>−1.7%</td></tr>" in r["fixed25Table"], True)

    check("odd fixed costs round break-even up", r["oddFixed"]["units"], "263 units")
    check("odd fixed costs break-even revenue", r["oddFixed"]["beRev"], "₩5,260,000")
    check("odd fixed costs safety", r["oddFixed"]["mos"], "137 units (34.3%)")
    check("odd fixed costs target units", r["oddFixed"]["tUnits"], "388 units")

    check("zero profit target guarded", r["noTarget"]["tUnits"], "–")
    check("zero profit target message", r["noTarget"]["tSub"], "Enter a monthly profit target above zero")
    check("zero profit target note", "Enter the profit you want to clear in a month" in r["noTarget"]["tNote"], True)
    check("zero profit target leaves the break-even alone", r["noTarget"]["units"], "250 units")

    check("zero start-up cost guarded", r["noInvest"]["pay"], "–")
    check("zero start-up cost message", r["noInvest"]["paySub"], "Enter what it cost to start")
    check("zero start-up cost note", "months to earn it back are that sum ÷ the monthly profit" in r["noInvest"]["payNote"], True)

    check("sales below break-even payback guarded", r["belowPay"]["pay"], "–")
    check("sales below break-even payback message", r["belowPay"]["paySub"], "Your sales are below the break-even point")
    check("sales below break-even payback units guarded", r["belowPay"]["payUnits"], "–")
    check("sales below break-even payback note", "50 units short" in r["belowPay"]["payNote"], True)
    check("sales below break-even table 100% row", "<tr><td>100%</td><td>200</td><td>₩4,000,000</td><td>₩4,400,000</td><td>−₩400,000</td><td>−10.0%</td></tr>" in r["belowPayTable"], True)
    check("sales below break-even table note", "at 200% (400 units) you make ₩1,200,000" in r["belowPay"]["tableNote"], True)

    check("higher price lowers break-even units", r["price22"]["units"], "200 units")
    check("higher price raises contribution", r["price22"]["contrib"], "₩10,000 (45.5% of the price)")
    check("higher price target units", r["price22"]["tUnits"], "300 units")
    check("higher price profit", r["price22"]["profit"], "₩2,000,000")
    check("higher price margin", r["price22"]["margin"], "22.7%")
    check("higher price payback", r["price22"]["pay"], "5.0 months")

    check("lower variable cost lowers break-even units", r["var11"]["units"], "223 units")
    check("lower variable cost raises contribution", r["var11"]["contrib"], "₩9,000 (45.0% of the price)")
    check("lower variable cost target units", r["var11"]["tUnits"], "334 units")
    check("lower variable cost target above", r["var11"]["tAbove"], "111 units")

    check("small start-up cost pays back inside a month", r["quickPay"]["pay"], "0.4 months")
    check("small start-up cost payback sub", r["quickPay"]["paySub"], "at ₩1,200,000 profit a month from 400 units — back in month 1 of trading")
    check("small start-up cost payback units", r["quickPay"]["payUnits"], "167 units")

    # ---- Korea household electricity bill (주택용 전기요금 누진제) ----
    el_page = os.path.join(ROOT, "korea-electricity-bill-calculator", "index.html")
    el_script = """
    (function () {
      var out = {};
      function snap() {
        return {
          bill: __get('el-bill'), billSub: __get('el-bill-sub'), base: __get('el-base'),
          energy: __get('el-energy'), detail: __get('el-energy-detail'), climate: __get('el-climate'),
          fuelcost: __get('el-fuelcost'), subtotal: __get('el-subtotal'), vat: __get('el-vat'),
          fund: __get('el-fund'), perkwh: __get('el-perkwh'), marginal: __get('el-marginal'), note: __get('el-note'),
          bval: __get('el-boundary-value'), bsub: __get('el-boundary-sub'), bnote: __get('el-boundary-note'),
          akwh: __get('el-appl-kwh'), acost: __get('el-appl-cost'), ayear: __get('el-appl-year'), anote: __get('el-appl-note'),
          tsub: __get('el-table-sub'), tnote: __get('el-table-note')
        };
      }
      function table() { return document.getElementById('el-table-body').innerHTML; }

      out.base = snap(); out.baseTable = table();

      __checkRadio('el-plan-high');
      out.high = snap(); out.highTable = table();
      __checkRadio('el-plan-low');

      __set('el-usage', '450');
      __checkRadio('el-season-summer');
      out.summer450 = snap();

      __set('el-usage', '300');
      out.summer300 = snap(); out.summer300Table = table();
      __checkRadio('el-season-normal');

      __checkRadio('el-season-winter');
      __set('el-usage', '1200');
      out.winter1200 = snap();
      __set('el-usage', '1000');
      out.winter1000 = snap();
      __set('el-usage', '1001');
      out.winter1001 = snap();
      __checkRadio('el-season-normal');
      __set('el-usage', '350');

      __set('el-fuel', '0');
      out.fuel0 = snap();
      __set('el-fuel', '-5');
      out.fuelM5 = snap();
      __set('el-fuel', '5.0');

      __set('el-usage', '0');
      out.zeroLow = snap();
      __checkRadio('el-plan-high');
      out.zeroHigh = snap();
      __checkRadio('el-plan-low');

      __set('el-usage', '100');
      out.appl100 = snap();
      __set('el-appl-watt', '0');
      out.applZero = snap();
      __set('el-appl-watt', '1500');

      __set('el-usage', '300');
      out.t300note = __get('el-table-note');
      __set('el-usage', '350');

      return out;
    })()
    """
    r = run(el_page, el_script)

    check("electricity base bill", r["base"]["bill"], "₩70,640")
    check("electricity base sub line", r["base"]["billSub"], "a month for 350 kWh · tier 2 · household low-voltage")
    check("electricity base fee", r["base"]["base"], "₩1,600")
    check("electricity energy charge", r["base"]["energy"], "₩56,190")
    check("electricity energy breakdown", r["base"]["detail"], "200 kWh × ₩120.0 + 150 kWh × ₩214.6")
    check("electricity climate fee", r["base"]["climate"], "₩3,150 (350 kWh × ₩9.0)")
    check("electricity fuel adjustment", r["base"]["fuelcost"], "₩1,750 (350 kWh × +₩5.00)")
    check("electricity subtotal", r["base"]["subtotal"], "₩62,690")
    check("electricity VAT", r["base"]["vat"], "₩6,269")
    check("electricity fund", r["base"]["fund"], "₩1,690")
    check("electricity all-in unit price", r["base"]["perkwh"], "₩201.8 per kWh all in")
    check("electricity next kWh", r["base"]["marginal"], "₩257.6 — the next kWh in tier 2")
    check("electricity note energy line", "the energy charge is ₩56,190 — 200 kWh × ₩120.0 + 150 kWh × ₩214.6." in r["base"]["note"], True)
    check("electricity note bill line", "make the bill ₩70,640 — ₩201.8 per kWh." in r["base"]["note"], True)
    check("electricity boundary value", r["base"]["bval"], "50 kWh below the 400 kWh step into tier 3")
    check("electricity boundary saving", r["base"]["bsub"], "Dropping back to 200 kWh saves ₩39,420 (that bill would be ₩31,220).")
    check("electricity boundary jump note", r["base"]["bnote"], "Crossing 400 kWh adds ₩6,780 to that single extra kWh, because the base fee steps from ₩1,600 to ₩7,300 and the rate from ₩214.6 to ₩307.3. A kWh in tier 2 costs ₩257.6 all in (rate + climate + fuel + VAT + fund).")
    check("electricity appliance kWh", r["base"]["akwh"], "180 kWh a month")
    check("electricity appliance cost", r["base"]["acost"], "₩66,380 a month")
    check("electricity appliance year", r["base"]["ayear"], "₩796,560 a year")
    check("electricity appliance note", "it lifts the bill from ₩70,640 to ₩137,020 — ₩66,380 more, or ₩368.8 per kWh." in r["base"]["anote"], True)
    check("electricity appliance crossing note", "crosses the 400 kWh step" in r["base"]["anote"], True)
    check("electricity table sub", r["base"]["tsub"], "Household low voltage · normal months · fuel adjustment +₩5.00/kWh · VAT and fund included")
    check("electricity table note", r["base"]["tnote"], "Your 350 kWh gives ₩70,640 — between the 300 kWh row (₩57,760) and the 400 kWh row (₩83,530).")
    check("electricity table has eight rows", r["baseTable"].count("<tr>"), 8)
    check("electricity table 400 kWh row", "<tr><td>400</td><td>₩1,600</td><td>₩66,920</td><td>₩5,600</td><td>₩74,120</td><td>₩9,412</td><td><strong>₩83,530</strong></td><td>₩208.8</td></tr>" in r["baseTable"], True)
    check("electricity table exact 300 kWh note", r["t300note"], "Your 300 kWh gives ₩57,760 — the 300 kWh row of the table.")

    check("electricity high voltage bill", r["high"]["bill"], "₩60,010")
    check("electricity high voltage sub", r["high"]["billSub"], "a month for 350 kWh · tier 2 · household high-voltage")
    check("electricity high voltage base", r["high"]["base"], "₩1,260")
    check("electricity high voltage energy", r["high"]["energy"], "₩47,100")
    check("electricity high voltage breakdown", r["high"]["detail"], "200 kWh × ₩105.0 + 150 kWh × ₩174.0")
    check("electricity high voltage next kWh", r["high"]["marginal"], "₩211.9 — the next kWh in tier 2")
    check("electricity high voltage boundary saving", r["high"]["bsub"], "Dropping back to 200 kWh saves ₩32,370 (that bill would be ₩27,640).")
    check("electricity high voltage boundary jump", r["high"]["bnote"], "Crossing 400 kWh adds ₩5,690 to that single extra kWh, because the base fee steps from ₩1,260 to ₩6,060 and the rate from ₩174.0 to ₩242.3. A kWh in tier 2 costs ₩211.9 all in (rate + climate + fuel + VAT + fund).")
    check("electricity high voltage table sub", r["high"]["tsub"], "Household high voltage · normal months · fuel adjustment +₩5.00/kWh · VAT and fund included")
    check("electricity high voltage table 400 kWh row", "<tr><td>400</td><td>₩1,260</td><td>₩55,800</td><td>₩5,600</td><td>₩62,660</td><td>₩7,956</td><td><strong>₩70,610</strong></td><td>₩176.5</td></tr>" in r["highTable"], True)

    check("electricity summer 450 kWh bill", r["summer450"]["bill"], "₩85,740")
    check("electricity summer 450 kWh sub", r["summer450"]["billSub"], "a month for 450 kWh · tier 2 · household low-voltage")
    check("electricity summer 450 kWh breakdown", r["summer450"]["detail"], "300 kWh × ₩120.0 + 150 kWh × ₩214.6")
    check("electricity summer 450 kWh base", r["summer450"]["base"], "₩1,600")
    check("electricity summer 450 kWh boundary", r["summer450"]["bval"], "At the 450 kWh step into tier 3 — the next kWh crosses it")
    check("electricity summer 450 kWh saving", r["summer450"]["bsub"], "Dropping back to 300 kWh saves ₩39,420 (that bill would be ₩46,320).")
    check("electricity summer 450 kWh jump", "Crossing 450 kWh adds ₩6,790 to that single extra kWh, because the base fee steps from ₩1,600 to ₩7,300 and the rate from ₩214.6 to ₩307.3." in r["summer450"]["bnote"], True)
    check("electricity summer table sub", r["summer450"]["tsub"], "Household low voltage · summer (Jul–Aug) · fuel adjustment +₩5.00/kWh · VAT and fund included")
    check("electricity summer table note", r["summer450"]["tnote"], "Your 450 kWh gives ₩85,740 — between the 400 kWh row (₩72,860) and the 500 kWh row (₩110,280).")

    check("electricity summer 300 kWh bill", r["summer300"]["bill"], "₩46,320")
    check("electricity summer 300 kWh tier", r["summer300"]["billSub"], "a month for 300 kWh · tier 1 · household low-voltage")
    check("electricity summer 300 kWh boundary", r["summer300"]["bval"], "At the 300 kWh step into tier 2 — the next kWh crosses it")
    check("electricity summer 300 kWh boundary sub", r["summer300"]["bsub"], "Staying at or under 300 kWh keeps the base fee at ₩910 and the rate at ₩120.0 a kWh.")
    check("electricity summer 300 kWh jump", "Crossing 300 kWh adds ₩1,040 to that single extra kWh, because the base fee steps from ₩910 to ₩1,600 and the rate from ₩120.0 to ₩214.6. A kWh in tier 1 costs ₩151.0 all in" in r["summer300"]["bnote"], True)
    check("electricity summer 300 kWh table note", r["summer300"]["tnote"], "Your 300 kWh gives ₩46,320 — the 300 kWh row of the table.")

    check("electricity winter 1200 kWh bill", r["winter1200"]["bill"], "₩476,310")
    check("electricity winter 1200 kWh sub", r["winter1200"]["billSub"], "a month for 1,200 kWh · tier 3 + super-user · household low-voltage")
    check("electricity winter 1200 kWh energy", r["winter1200"]["energy"], "₩398,540")
    check("electricity winter 1200 kWh breakdown", r["winter1200"]["detail"], "200 kWh × ₩120.0 + 200 kWh × ₩214.6 + 600 kWh × ₩307.3 + 200 kWh × ₩736.2 super-user")
    check("electricity winter 1200 kWh climate", r["winter1200"]["climate"], "₩10,800 (1,200 kWh × ₩9.0)")
    check("electricity winter 1200 kWh fuel", r["winter1200"]["fuelcost"], "₩6,000 (1,200 kWh × +₩5.00)")
    check("electricity winter 1200 kWh subtotal", r["winter1200"]["subtotal"], "₩422,640")
    check("electricity winter 1200 kWh VAT", r["winter1200"]["vat"], "₩42,264")
    check("electricity winter 1200 kWh fund", r["winter1200"]["fund"], "₩11,410")
    check("electricity winter 1200 kWh per kWh", r["winter1200"]["perkwh"], "₩396.9 per kWh all in")
    check("electricity winter 1200 kWh next kWh", r["winter1200"]["marginal"], "₩845.5 — the next kWh in super-user")
    check("electricity winter 1200 kWh note super-user", r["winter1200"]["note"].startswith("The 200 kWh above 1,000 are charged at the super-user rate of ₩736.2 a kWh."), True)
    check("electricity winter 1200 kWh note season", "in winter (Dec–Feb), the base fee is ₩7,300 (tier 3)" in r["winter1200"]["note"], True)
    check("electricity winter 1200 kWh boundary", r["winter1200"]["bval"], "In the super-user band — every kWh above 1,000 kWh")
    check("electricity winter 1200 kWh saving", r["winter1200"]["bsub"], "Dropping back to 400 kWh saves ₩392,780 (that bill would be ₩83,530).")
    check("electricity winter 1200 kWh boundary note", r["winter1200"]["bnote"], "The super-user rate of ₩736.2 applies to every kWh above 1,000 in summer (Jul–Aug) and winter (Dec–Feb): ₩845.5 all in with climate, fuel, VAT and the fund.")

    check("electricity winter 1000 kWh bill", r["winter1000"]["bill"], "₩307,220")
    check("electricity winter 1000 kWh boundary", r["winter1000"]["bval"], "At the 1,000 kWh super-user threshold — the next kWh crosses it")
    check("electricity winter 1000 kWh boundary note", r["winter1000"]["bnote"], "Crossing 1,000 kWh moves every extra kWh to the super-user rate of ₩736.2 — ₩845.5 with climate, fuel, VAT and the fund. A kWh in tier 3 costs ₩362.1 all in.")

    check("electricity winter 1001 kWh bill", r["winter1001"]["bill"], "₩308,060")
    check("electricity winter 1001 kWh breakdown", r["winter1001"]["detail"], "200 kWh × ₩120.0 + 200 kWh × ₩214.6 + 600 kWh × ₩307.3 + 1 kWh × ₩736.2 super-user")
    check("electricity winter 1001 kWh subtotal", r["winter1001"]["subtotal"], "₩273,350")
    check("electricity winter 1001 kWh saving", r["winter1001"]["bsub"], "Dropping back to 400 kWh saves ₩224,530 (that bill would be ₩83,530).")

    check("electricity fuel 0 bill", r["fuel0"]["bill"], "₩68,670")
    check("electricity fuel 0 line", r["fuel0"]["fuelcost"], "₩0 (350 kWh × ₩0.00)")
    check("electricity fuel 0 subtotal", r["fuel0"]["subtotal"], "₩60,940")
    check("electricity fuel 0 VAT", r["fuel0"]["vat"], "₩6,094")
    check("electricity fuel 0 fund", r["fuel0"]["fund"], "₩1,640")
    check("electricity fuel -5 bill", r["fuelM5"]["bill"], "₩66,690")
    check("electricity fuel -5 line", r["fuelM5"]["fuelcost"], "−₩1,750 (350 kWh × −₩5.00)")
    check("electricity fuel -5 subtotal", r["fuelM5"]["subtotal"], "₩59,190")
    check("electricity fuel -5 VAT", r["fuelM5"]["vat"], "₩5,919")
    check("electricity fuel -5 fund", r["fuelM5"]["fund"], "₩1,590")

    check("electricity zero low voltage bill", r["zeroLow"]["bill"], "₩1,120")
    check("electricity zero low voltage sub", r["zeroLow"]["billSub"], "a month for 0 kWh · minimum monthly charge · household low-voltage")
    check("electricity zero low voltage base", r["zeroLow"]["base"], "₩910")
    check("electricity zero low voltage subtotal", r["zeroLow"]["subtotal"], "₩1,000")
    check("electricity zero low voltage VAT", r["zeroLow"]["vat"], "₩100")
    check("electricity zero low voltage fund", r["zeroLow"]["fund"], "₩20")
    check("electricity zero low voltage detail", r["zeroLow"]["detail"], "no energy used")
    check("electricity zero low voltage per kWh", r["zeroLow"]["perkwh"], "–")
    check("electricity zero low voltage marginal", r["zeroLow"]["marginal"], "₩151.0 — the first kWh (tier 1)")
    check("electricity zero low voltage boundary", r["zeroLow"]["bval"], "–")
    check("electricity zero low voltage boundary sub", r["zeroLow"]["bsub"], "Enter the monthly usage in kWh above")
    check("electricity zero low voltage boundary note", r["zeroLow"]["bnote"], "The base fee is ₩910 on low voltage and the first 200 kWh are charged ₩120.0 a kWh.")
    check("electricity zero low voltage table note", r["zeroLow"]["tnote"], "Enter the monthly usage above to see where it sits in this table.")
    check("electricity zero use appliance cost", r["zeroLow"]["acost"], "₩27,080 a month")
    check("electricity zero use appliance year", r["zeroLow"]["ayear"], "₩324,960 a year")
    check("electricity zero use appliance note", r["zeroLow"]["anote"].endswith("That is ₩27,080 a month on its own — ₩150.4 per kWh with VAT and the fund."), True)

    check("electricity zero high voltage bill", r["zeroHigh"]["bill"], "₩400")
    check("electricity zero high voltage sub", r["zeroHigh"]["billSub"], "a month for 0 kWh · zero use — half the tier-1 base fee · household high-voltage")
    check("electricity zero high voltage base", r["zeroHigh"]["base"], "₩365")
    check("electricity zero high voltage VAT", r["zeroHigh"]["vat"], "₩37")
    check("electricity zero high voltage fund", r["zeroHigh"]["fund"], "₩0")

    check("electricity appliance at 100 kWh kWh", r["appl100"]["akwh"], "180 kWh a month")
    check("electricity appliance at 100 kWh bill", r["appl100"]["bill"], "₩16,120")
    check("electricity appliance at 100 kWh cost", r["appl100"]["acost"], "₩36,490 a month")
    check("electricity appliance at 100 kWh year", r["appl100"]["ayear"], "₩437,880 a year")
    check("electricity appliance at 100 kWh note", r["appl100"]["anote"], "1,500 W for 4 hours a day over 30 days is 180 kWh a month. On top of your 100 kWh it lifts the bill from ₩16,120 to ₩52,610 — ₩36,490 more, or ₩202.7 per kWh. At the next kWh's rate (₩151.0 a kWh) it would be ₩27,183, but the extra load crosses the 200 kWh step, so it costs more.")
    check("electricity appliance zero watt kwh", r["applZero"]["akwh"], "–")
    check("electricity appliance zero watt cost", r["applZero"]["acost"], "–")
    check("electricity appliance zero watt year", r["applZero"]["ayear"], "–")
    check("electricity appliance zero watt note", r["applZero"]["anote"].startswith("Enter the appliance's power in watts"), True)

    # ---- Korea property acquisition tax (주택 취득세 · 지방교육세 · 농어촌특별세 · 생애최초) ----
    at_page = os.path.join(ROOT, "korea-acquisition-tax-calculator", "index.html")
    at_script = """
    (function () {
      var out = {};
      function snap() {
        return {
          total: __get('at-total'), sub: __get('at-total-sub'), rate: __get('at-rate'), acq: __get('at-acq'),
          edu: __get('at-edu'), rural: __get('at-rural'), eff: __get('at-eff'), note: __get('at-note'),
          ftotal: __get('at-first-total'), fsub: __get('at-first-total-sub'), fcap: __get('at-first-cap'),
          facq: __get('at-first-acq'), frelief: __get('at-first-relief'), fafter: __get('at-first-acq-after'),
          fedu: __get('at-first-edu'), frural: __get('at-first-rural'), fsaved: __get('at-first-saved'), fnote: __get('at-first-note'),
          csub: __get('at-compare-sub'), cnote: __get('at-compare-note'),
          psub: __get('at-price-sub'), pnote: __get('at-price-note')
        };
      }
      function cmp() { return document.getElementById('at-compare-body').innerHTML; }
      function ptab() { return document.getElementById('at-price-body').innerHTML; }

      out.base = snap(); out.baseCompare = cmp(); out.basePrice = ptab();

      __checkRadio('at-houses-2');
      out.twoReg = snap();
      __checkRadio('at-temp-yes');
      out.twoRegTemp = snap();
      __checkRadio('at-temp-no');
      __checkRadio('at-region-other');
      out.twoOther = snap();
      __checkRadio('at-houses-3');
      __checkRadio('at-region-reg');
      out.threeReg = snap();
      __checkRadio('at-region-other');
      out.threeOther = snap();
      __checkRadio('at-houses-4');
      out.fourOther = snap();
      __checkRadio('at-owner-corp');
      out.corp = snap();
      __checkRadio('at-owner-person');
      __checkRadio('at-region-reg');
      __checkRadio('at-houses-1');

      __checkRadio('at-area-gt');
      out.gt = snap(); out.gtCompare = cmp();
      __checkRadio('at-first-300');
      out.gt300 = snap();
      __checkRadio('at-area-le');
      out.le300 = snap();
      __checkRadio('at-first-200');
      out.baseFirst = snap();

      __set('at-price', '50000');
      out.p5 = snap(); out.p5Compare = cmp();
      __set('at-price', '20000');
      out.p2 = snap();
      __set('at-price', '30000');
      out.p3 = snap();
      __set('at-price', '65000');
      out.p65 = snap();
      __set('at-price', '80000');
      out.p8 = snap();
      __set('at-price', '90000');
      out.p9 = snap();
      __set('at-price', '100000');
      out.p10 = snap();
      __set('at-price', '120000');
      out.p12 = snap();
      __set('at-price', '130000');
      out.p13 = snap();
      __set('at-price', '150000');
      out.p15 = snap();
      __set('at-price', '160000');
      out.p16 = snap();
      __set('at-price', '0');
      out.zero = snap(); out.zeroCompare = cmp(); out.zeroPrice = ptab();
      __set('at-price', '70000');
      return out;
    })()
    """
    r = run(at_page, at_script)

    check("acquisition base total", r["base"]["total"], "₩12,833,590")
    check("acquisition base sub line", r["base"]["sub"], "1 home · 조정대상지역 · 85㎡ or less · 1.6667%")
    check("acquisition base rate", r["base"]["rate"], "1.6667%")
    check("acquisition base tax", r["base"]["acq"], "₩11,666,900")
    check("acquisition base local education tax", r["base"]["edu"], "₩1,166,690")
    check("acquisition base rural tax line", r["base"]["rural"], "₩0 (not charged — 85㎡ or less)")
    check("acquisition base effective rate", r["base"]["eff"], "1.83% of the price")
    check("acquisition base note formula", "(700,000,000 × 2 ÷ 300,000,000 − 3) × 1/100 = 1.6667%, rounded to four decimal places" in r["base"]["note"], True)
    check("acquisition base note total", "The total is ₩12,833,590 — 1.83% of the price. File and pay within 60 days of the 취득일." in r["base"]["note"], True)
    check("acquisition compare sub", r["base"]["csub"], "Individual · ₩700,000,000 · 85㎡ or less · no relief · no temporary-2-home exception")
    check("acquisition compare has four rows", r["baseCompare"].count("<tr>"), 4)
    check("acquisition compare 2 homes row", "<tr><td>2 homes</td><td>8%</td><td><strong>₩58,800,000</strong></td><td>1.6667%</td><td><strong>₩12,833,590</strong></td></tr>" in r["baseCompare"], True)
    check("acquisition compare 3 homes row", "<tr><td>3 homes</td><td>12%</td><td><strong>₩86,800,000</strong></td><td>8%</td><td><strong>₩58,800,000</strong></td></tr>" in r["baseCompare"], True)
    check("acquisition compare note", "A second home in a 조정대상지역 is 8% — ₩58,800,000 — while outside it stays at ₩12,833,590" in r["base"]["cnote"], True)
    check("acquisition compare note temporary home", "A temporary second home (old home sold within 3 years, 2 years if both are in 조정대상지역) keeps the 1-home rate" in r["base"]["cnote"], True)
    check("acquisition price table has nine rows", r["basePrice"].count("<tr>"), 9)
    check("acquisition price table 7억 row", "<tr><td>7억</td><td>1.6667%</td><td>₩11,666,900</td><td>₩1,166,690</td><td><strong>₩12,833,590</strong></td><td>₩14,233,590</td></tr>" in r["basePrice"], True)
    check("acquisition price table 8억 row", "<tr><td>8억</td><td>2.3333%</td><td>₩18,666,400</td><td>₩1,866,640</td><td><strong>₩20,533,040</strong></td><td>₩22,133,040</td></tr>" in r["basePrice"], True)
    check("acquisition price note exact row", r["base"]["pnote"], "Your ₩700,000,000 is the 7억 row: ₩12,833,590 at 85㎡ or less and ₩14,233,590 above 85㎡.")
    check("acquisition base first-time total", r["base"]["ftotal"], "₩10,633,590")
    check("acquisition base first-time sub", r["base"]["fsub"], "₩700,000,000 · cap ₩2,000,000 · 1-home rate 1.6667%")
    check("acquisition base first-time cap", r["base"]["fcap"], "₩2,000,000 (general home)")
    check("acquisition base first-time acq", r["base"]["facq"], "₩11,666,900")
    check("acquisition base first-time relief", r["base"]["frelief"], "−₩2,000,000")
    check("acquisition base first-time acq after", r["base"]["fafter"], "₩9,666,900")
    check("acquisition base first-time edu", r["base"]["fedu"], "₩966,690 (₩1,166,690 less ₩200,000)")
    check("acquisition base first-time rural", r["base"]["frural"], "₩0 (85㎡ or less)")
    check("acquisition base first-time saved", r["base"]["fsaved"], "₩2,200,000")
    check("acquisition base first-time note ratio", "the same ratio (17.14%) comes off the ₩1,166,690 local education tax — ₩200,000" in r["base"]["fnote"], True)

    check("acquisition 2 homes regulated total", r["twoReg"]["total"], "₩58,800,000")
    check("acquisition 2 homes regulated sub", r["twoReg"]["sub"], "2 homes · 조정대상지역 · 85㎡ or less · 8%")
    check("acquisition 2 homes regulated rate", r["twoReg"]["rate"], "8%")
    check("acquisition 2 homes regulated tax", r["twoReg"]["acq"], "₩56,000,000")
    check("acquisition 2 homes regulated edu", r["twoReg"]["edu"], "₩2,800,000")
    check("acquisition 2 homes regulated eff", r["twoReg"]["eff"], "8.40% of the price")
    check("acquisition 2 homes regulated note", r["twoReg"]["note"].startswith("A second home in a 조정대상지역 is charged the heavy rate of 8%: 4% standard + 2% × 200%."), True)

    check("acquisition temporary 2nd home total", r["twoRegTemp"]["total"], "₩12,833,590")
    check("acquisition temporary 2nd home rate", r["twoRegTemp"]["rate"], "1.6667%")
    check("acquisition temporary 2nd home note", r["twoRegTemp"]["note"].startswith("일시적 2주택 exception: the 8% heavy rate is waived as long as the old home is sold within 3 years (2 years if both homes are in a 조정대상지역)"), True)

    check("acquisition 2 homes outside total", r["twoOther"]["total"], "₩12,833,590")
    check("acquisition 2 homes outside sub", r["twoOther"]["sub"], "2 homes · outside 조정대상지역 · 85㎡ or less · 1.6667%")

    check("acquisition 3 homes regulated total", r["threeReg"]["total"], "₩86,800,000")
    check("acquisition 3 homes regulated rate", r["threeReg"]["rate"], "12%")
    check("acquisition 3 homes regulated tax", r["threeReg"]["acq"], "₩84,000,000")
    check("acquisition 3 homes regulated edu", r["threeReg"]["edu"], "₩2,800,000")
    check("acquisition 3 homes regulated eff", r["threeReg"]["eff"], "12.40% of the price")
    check("acquisition 3 homes regulated note", r["threeReg"]["note"].startswith("With this household holding 3 homes and buying in a 조정대상지역, the heavy rate is 12%: 4% standard + 2% × 400%."), True)

    check("acquisition 3 homes outside total", r["threeOther"]["total"], "₩58,800,000")
    check("acquisition 3 homes outside rate", r["threeOther"]["rate"], "8%")
    check("acquisition 3 homes outside note", r["threeOther"]["note"].startswith("A third home outside a 조정대상지역 is charged the heavy rate of 8%: 4% standard + 2% × 200%."), True)

    check("acquisition 4 homes outside total", r["fourOther"]["total"], "₩86,800,000")
    check("acquisition 4 homes outside sub", r["fourOther"]["sub"], "4+ homes · outside 조정대상지역 · 85㎡ or less · 12%")
    check("acquisition 4 homes outside note", r["fourOther"]["note"].startswith("With this household holding 4+ homes, the heavy rate is 12%"), True)

    check("acquisition corporation total", r["corp"]["total"], "₩86,800,000")
    check("acquisition corporation sub", r["corp"]["sub"], "법인 (corporation) · outside 조정대상지역 · 85㎡ or less · 12%")
    check("acquisition corporation note", r["corp"]["note"].startswith("A corporation (법인) pays a flat 12% on any home it buys: 4% standard + 2% × 400% (지방세법 제13조의2)."), True)

    check("acquisition over 85 total", r["gt"]["total"], "₩14,233,590")
    check("acquisition over 85 sub", r["gt"]["sub"], "1 home · 조정대상지역 · over 85㎡ · 1.6667%")
    check("acquisition over 85 rural tax", r["gt"]["rural"], "₩1,400,000 (0.2% of the price)")
    check("acquisition over 85 eff", r["gt"]["eff"], "2.03% of the price")
    check("acquisition over 85 note", "Above 85㎡ the rural special tax (농어촌특별세) adds ₩1,400,000." in r["gt"]["note"], True)
    check("acquisition over 85 compare sub", r["gt"]["csub"], "Individual · ₩700,000,000 · over 85㎡ · 농어촌특별세 included · no relief · no temporary-2-home exception")
    check("acquisition over 85 compare 2 homes row", "<tr><td>2 homes</td><td>8%</td><td><strong>₩63,000,000</strong></td><td>1.6667%</td><td><strong>₩14,233,590</strong></td></tr>" in r["gtCompare"], True)
    check("acquisition over 85 compare 3 homes row", "<tr><td>3 homes</td><td>12%</td><td><strong>₩93,800,000</strong></td><td>8%</td><td><strong>₩63,000,000</strong></td></tr>" in r["gtCompare"], True)
    check("acquisition over 85 compare note", "농어촌특별세 (0.2% · 0.6% · 1.0%) is already in these totals." in r["gt"]["cnote"], True)
    check("acquisition over 85 first-time total", r["gt"]["ftotal"], "₩12,433,590")
    check("acquisition over 85 first-time rural", r["gt"]["frural"], "₩1,800,000 (₩1,400,000 + ₩400,000 on the relieved tax)")
    check("acquisition over 85 first-time saved", r["gt"]["fsaved"], "₩1,800,000")
    check("acquisition over 85 first-time note", "the rural special tax is ₩1,400,000 on the purchase plus 20% of the relieved tax (₩400,000)" in r["gt"]["fnote"], True)

    check("acquisition 300 cap total", r["gt300"]["ftotal"], "₩11,533,590")
    check("acquisition 300 cap label", r["gt300"]["fcap"], "₩3,000,000 (small 공동주택 · 도시형 · 다가구 · 인구감소지역)")
    check("acquisition 300 cap relief", r["gt300"]["frelief"], "−₩3,000,000")
    check("acquisition 300 cap edu", r["gt300"]["fedu"], "₩866,690 (₩1,166,690 less ₩300,000)")
    check("acquisition 300 cap rural", r["gt300"]["frural"], "₩2,000,000 (₩1,400,000 + ₩600,000 on the relieved tax)")
    check("acquisition 300 cap saved", r["gt300"]["fsaved"], "₩2,700,000")
    check("acquisition 300 cap 85 total", r["le300"]["ftotal"], "₩9,533,590")
    check("acquisition 300 cap 85 sub", r["le300"]["fsub"], "₩700,000,000 · cap ₩3,000,000 · 1-home rate 1.6667%")
    check("acquisition 300 cap 85 note ratio", "the same ratio (25.71%) comes off" in r["le300"]["fnote"], True)
    check("acquisition back to 200 cap", r["baseFirst"]["ftotal"], "₩10,633,590")

    check("acquisition 5억 total", r["p5"]["total"], "₩5,500,000")
    check("acquisition 5억 rate", r["p5"]["rate"], "1%")
    check("acquisition 5억 eff", r["p5"]["eff"], "1.10% of the price")
    check("acquisition 5억 note", r["p5"]["note"].startswith("At ₩500,000,000 the home is at or under ₩600 million, so the standard 1–3% rate is 1%."), True)
    check("acquisition 5억 compare 2 homes row", "<tr><td>2 homes</td><td>8%</td><td><strong>₩42,000,000</strong></td><td>1%</td><td><strong>₩5,500,000</strong></td></tr>" in r["p5Compare"], True)
    check("acquisition 5억 first-time total", r["p5"]["ftotal"], "₩3,300,000")
    check("acquisition 5억 first-time edu", r["p5"]["fedu"], "₩300,000 (₩500,000 less ₩200,000)")
    check("acquisition 2억 total", r["p2"]["total"], "₩2,200,000")
    check("acquisition 2억 first-time total", r["p2"]["ftotal"], "₩0")
    check("acquisition 2억 first-time relief", r["p2"]["frelief"], "−₩2,000,000")
    check("acquisition 2억 first-time after", r["p2"]["fafter"], "₩0")
    check("acquisition 2억 first-time edu", r["p2"]["fedu"], "₩0 (₩200,000 less ₩200,000)")
    check("acquisition 2억 first-time saved", r["p2"]["fsaved"], "₩2,200,000")
    check("acquisition 2억 first-time note", "at or under the ₩2,000,000 cap — so the acquisition tax is waived in full, and the ₩200,000 local education tax with it." in r["p2"]["fnote"], True)
    check("acquisition 2억 price note below the table", r["p2"]["pnote"], "Your ₩200,000,000 is below the 3억 row: at the 1% rate it is ₩2,200,000 at 85㎡ or less and ₩2,600,000 above 85㎡.")
    check("acquisition 3억 first-time total", r["p3"]["ftotal"], "₩1,100,000")
    check("acquisition 3억 first-time acq after", r["p3"]["fafter"], "₩1,000,000")
    check("acquisition 3억 first-time edu", r["p3"]["fedu"], "₩100,000 (₩300,000 less ₩200,000)")
    check("acquisition 6.5억 rate", r["p65"]["rate"], "1.3333%")
    check("acquisition 6.5억 tax", r["p65"]["acq"], "₩8,666,450")
    check("acquisition 6.5억 edu", r["p65"]["edu"], "₩866,640")
    check("acquisition 6.5억 total", r["p65"]["total"], "₩9,533,090")
    check("acquisition 6.5억 first-time total", r["p65"]["ftotal"], "₩7,333,090")
    check("acquisition 6.5억 first-time edu", r["p65"]["fedu"], "₩666,640 (₩866,640 less ₩200,000)")
    check("acquisition 6.5억 price note", r["p65"]["pnote"], "Your ₩650,000,000 sits between the 6억 row and the 7억 row: at 1.3333% it is ₩9,533,090 at 85㎡ or less and ₩10,833,090 above 85㎡.")
    check("acquisition 8억 rate", r["p8"]["rate"], "2.3333%")
    check("acquisition 8억 tax", r["p8"]["acq"], "₩18,666,400")
    check("acquisition 8억 edu", r["p8"]["edu"], "₩1,866,640")
    check("acquisition 8억 total", r["p8"]["total"], "₩20,533,040")
    check("acquisition 8억 eff", r["p8"]["eff"], "2.57% of the price")
    check("acquisition 8억 first-time total", r["p8"]["ftotal"], "₩18,333,040")
    check("acquisition 9억 total", r["p9"]["total"], "₩29,700,000")
    check("acquisition 9억 note formula reaches 3%", r["p9"]["note"].startswith("At ₩900,000,000 the price is between ₩600 million and ₩900 million, so the rate is (900,000,000 × 2 ÷ 300,000,000 − 3) × 1/100 = 3%, rounded to four decimal places."), True)
    check("acquisition 9억 eff", r["p9"]["eff"], "3.30% of the price")
    check("acquisition 10억 total", r["p10"]["total"], "₩33,000,000")
    check("acquisition 10억 first-time total", r["p10"]["ftotal"], "₩30,800,000")
    check("acquisition 10억 price note", r["p10"]["pnote"], "Your ₩1,000,000,000 is the 10억 row: ₩33,000,000 at 85㎡ or less and ₩35,000,000 above 85㎡.")
    check("acquisition 12억 total", r["p12"]["total"], "₩39,600,000")
    check("acquisition 12억 first-time total", r["p12"]["ftotal"], "₩37,400,000")
    check("acquisition 12억 first-time relief", r["p12"]["frelief"], "−₩2,000,000")
    check("acquisition 13억 total", r["p13"]["total"], "₩42,900,000")
    check("acquisition 13억 first-time total is full tax", r["p13"]["ftotal"], "₩42,900,000")
    check("acquisition 13억 first-time sub", r["p13"]["fsub"], "₩1,300,000,000 · over ₩1.2 billion — no 생애최초 relief · 1-home rate 3%")
    check("acquisition 13억 first-time cap", r["p13"]["fcap"], "not available — the relief stops at ₩1.2 billion")
    check("acquisition 13억 first-time relief", r["p13"]["frelief"], "₩0")
    check("acquisition 13억 first-time saved", r["p13"]["fsaved"], "₩0")
    check("acquisition 13억 first-time note", r["p13"]["fnote"].startswith("The 생애최초 relief is limited to a 취득당시가액 of ₩1.2 billion or less (지방세특례제한법 제36조의3)."), True)
    check("acquisition 15억 total", r["p15"]["total"], "₩49,500,000")
    check("acquisition 15억 price note", r["p15"]["pnote"], "Your ₩1,500,000,000 is the 15억 row: ₩49,500,000 at 85㎡ or less and ₩52,500,000 above 85㎡.")
    check("acquisition 16억 total", r["p16"]["total"], "₩52,800,000")
    check("acquisition 16억 price note above the table", r["p16"]["pnote"], "Your ₩1,600,000,000 is above the 15억 row: above ₩900 million the rate is a flat 3%, so ₩52,800,000 at 85㎡ or less and ₩56,000,000 above 85㎡.")

    check("acquisition zero price total", r["zero"]["total"], "–")
    check("acquisition zero price sub", r["zero"]["sub"], "Enter the purchase price above")
    check("acquisition zero price note", r["zero"]["note"].startswith("Enter the price you are paying for the home, in 만원"), True)
    check("acquisition zero price first-time total", r["zero"]["ftotal"], "–")
    check("acquisition zero price first-time note", r["zero"]["fnote"].startswith("Enter the price above to see the 생애최초 relief"), True)
    check("acquisition zero price compare cleared", r["zeroCompare"], "")
    check("acquisition zero price compare sub", r["zero"]["csub"], "Enter the purchase price above")
    check("acquisition zero price note", r["zero"]["pnote"], "Enter the price above to see which row of the table is yours.")
    check("acquisition zero price still lists the price table", r["zeroPrice"].count("<tr>"), 9)

    # ---- Korea part-time pay (알바 급여: 주휴 · 연장 · 야간 · 휴일 + 최저임금 + 실수령) ----
    pt_page = os.path.join(ROOT, "korea-part-time-pay-calculator", "index.html")
    pt_script = """
    (function () {
      var out = {};
      function snap() {
        return {
          total: __get('pt-total'), sub: __get('pt-total-sub'), contract: __get('pt-contract'),
          hours: __get('pt-hours'), base: __get('pt-base'), ot: __get('pt-ot'), night: __get('pt-nightpay'),
          hw: __get('pt-hwpay'), hh: __get('pt-holidaypay'), month: __get('pt-month'), eff: __get('pt-eff'),
          status: __get('pt-status'), note: __get('pt-note')
        };
      }
      function netsnap() {
        return { result: __get('pt-net-result'), sub: __get('pt-net-sub'), gross: __get('pt-net-gross'),
          nps: __get('pt-net-nps'), health: __get('pt-net-health'), ltc: __get('pt-net-ltc'), emp: __get('pt-net-emp'),
          tax: __get('pt-net-tax'), local: __get('pt-net-local'), deduct: __get('pt-net-deduct'),
          week: __get('pt-net-week'), note: __get('pt-net-note') };
      }
      function minsnap() {
        return { v: __get('pt-min-verdict'), sub: __get('pt-min-sub'), g26: __get('pt-min-gap26'), g27: __get('pt-min-gap27'),
          monthly: __get('pt-min-monthly'), short: __get('pt-min-short'), note: __get('pt-min-note') };
      }
      out.base = snap(); out.baseNet = netsnap(); out.baseMin = minsnap();
      out.baseTable = document.getElementById('pt-net-table-body').innerHTML;
      out.baseRate = document.getElementById('pt-rate-body').innerHTML;
      out.baseCap = __get('pt-net-table-cap');
      out.baseRateTitle = __get('pt-rate-title');
      out.baseRateCap = __get('pt-rate-cap');
      out.baseRateNote = __get('pt-rate-note');

      __set('pt-overtime', '8');  out.ot8 = snap(); out.ot8Net = netsnap();
      __set('pt-overtime', '0'); __set('pt-night', '5'); out.night5 = snap();
      __set('pt-night', '0'); __set('pt-holiday', '8'); out.hw8 = snap();
      __set('pt-holiday', '10'); out.hw10 = snap();
      __set('pt-holiday', '0'); __set('pt-overtime', '5'); __set('pt-night', '3'); out.ot5n3 = snap();
      __set('pt-overtime', '8'); __set('pt-night', '5'); __set('pt-holiday', '8');
      __checkRadio('pt-size-small'); out.small = snap();
      __checkRadio('pt-size-5');
      __set('pt-overtime', '0'); __set('pt-night', '0'); __set('pt-holiday', '0');
      __set('pt-day-hours', '4'); out.h20 = snap(); out.h20Net = netsnap();
      __set('pt-day-hours', '6'); out.h30 = snap(); out.h30Net = netsnap();
      __set('pt-day-hours', '3'); out.h15 = snap(); out.h15Net = netsnap();
      __set('pt-day-hours', '7'); __set('pt-days', '2'); out.h14 = snap(); out.h14Net = netsnap();
      __set('pt-day-hours', '8'); __set('pt-days', '5'); __checkRadio('pt-attend-no'); out.absent = snap();
      __checkRadio('pt-attend-yes');
      __set('pt-days', '6'); __set('pt-overtime', '2'); out.h48ot2 = snap();
      __set('pt-day-hours', '10'); __set('pt-days', '4'); __set('pt-overtime', '0'); out.h10x4 = snap();
      __set('pt-day-hours', '8'); __set('pt-days', '5');
      __set('pt-day-hours', '2'); out.low = snap(); out.lowNet = netsnap();
      __set('pt-day-hours', '8');

      __checkRadio('pt-ded-3'); out.biz = netsnap();
      __checkRadio('pt-ded-0'); out.none = netsnap();
      __checkRadio('pt-ded-4');

      __set('pt-wage', '10700'); out.w10700 = snap(); out.w10700Min = minsnap();
      out.w10700Rate = document.getElementById('pt-rate-body').innerHTML;
      __set('pt-wage', '10000'); out.w10000Min = minsnap();
      __set('pt-wage', '12000'); out.w12000Min = minsnap();
      __set('pt-wage', '0'); out.zero = snap(); out.zeroMin = minsnap(); out.zeroNet = netsnap();
      out.zeroRate = document.getElementById('pt-rate-body').innerHTML;
      out.zeroTable = document.getElementById('pt-net-table-body').innerHTML;
      __set('pt-wage', '10320'); __set('pt-day-hours', '0'); out.zeroHours = snap();
      __set('pt-day-hours', '8');
      __click(document.getElementById('pt-minwage27').i); out.btn27 = document.getElementById('pt-wage').value;
      __click(document.getElementById('pt-minwage').i); out.btn26 = document.getElementById('pt-wage').value;
      out.afterBtn = snap();
      return out;
    })()
    """
    r = run(pt_page, pt_script)

    check("part-time base total", r["base"]["total"], "₩495,360")
    check("part-time base sub", r["base"]["sub"], "40 h worked · ₩2,156,880 a month · ₩12,384 an hour effectively")
    check("part-time base contract", r["base"]["contract"], "40 h — 8 h × 5 days")
    check("part-time base hours", r["base"]["hours"], "40 h")
    check("part-time base pay", r["base"]["base"], "₩412,800")
    check("part-time base overtime premium", r["base"]["ot"], "₩0")
    check("part-time base night premium", r["base"]["night"], "₩0")
    check("part-time base holiday premium", r["base"]["hw"], "₩0")
    check("part-time base weekly holiday pay", r["base"]["hh"], "₩82,560")
    check("part-time base month", r["base"]["month"], "₩2,156,880")
    check("part-time base effective hourly", r["base"]["eff"], "₩12,384")
    check("part-time base status", r["base"]["status"], "40 hours — met")
    check("part-time base note weekly holiday", r["base"]["note"].startswith("Weekly holiday pay is a fifth of the contracted week — 40 ÷ 5 — so 8 h × ₩10,320 = ₩82,560 a week."), True)
    check("part-time base note month convention", "A month is 4.345 weeks (365 ÷ 7 ÷ 12)" in r["base"]["note"], True)

    check("part-time base net result", r["baseNet"]["result"], "₩1,924,485")
    check("part-time base net sub", r["baseNet"]["sub"], "after ₩209,530 of insurances and ₩22,865 of income tax — 89.2% of ₩2,156,880")
    check("part-time base net gross", r["baseNet"]["gross"], "₩2,156,880")
    check("part-time base net pension", r["baseNet"]["nps"], "−₩102,410")
    check("part-time base net health", r["baseNet"]["health"], "−₩77,530")
    check("part-time base net long-term care", r["baseNet"]["ltc"], "−₩10,180")
    check("part-time base net employment", r["baseNet"]["emp"], "−₩19,410")
    check("part-time base net income tax", r["baseNet"]["tax"], "−₩20,786")
    check("part-time base net local tax", r["baseNet"]["local"], "−₩2,079")
    check("part-time base net deducted", r["baseNet"]["deduct"], "−₩232,395")
    check("part-time base net week", r["baseNet"]["week"], "₩442,895")
    check("part-time base net note pension", "national pension 4.75% (₩102,410)" in r["baseNet"]["note"], True)
    check("part-time base net note accident insurance", "산재보험 is paid by the employer alone." in r["baseNet"]["note"], True)
    check("part-time base net note meal allowance", r["baseNet"]["note"].endswith("No tax-free meal allowance is assumed."), True)

    check("part-time base min verdict", r["baseMin"]["v"], "Exactly the 2026 minimum")
    check("part-time base min sub", r["baseMin"]["sub"], "₩10,320 an hour · ₩2,156,880 for a 209-hour month")
    check("part-time base min gap 2026", r["baseMin"]["g26"], "₩0 — at the minimum")
    check("part-time base min gap 2027", r["baseMin"]["g27"], "−₩380 / h")
    check("part-time base min monthly", r["baseMin"]["monthly"], "₩2,156,880")
    check("part-time base min shortfall", r["baseMin"]["short"], "₩0")
    check("part-time base min note 2027", "From 1 January 2027 the minimum rises 3.7% to ₩10,700 an hour and ₩2,236,300 a month (notice 2026-60), so this rate would be ₩380 under it." in r["baseMin"]["note"], True)

    check("part-time net table has three rows", r["baseTable"].count("<tr>"), 3)
    check("part-time net table employee row", "<tr><td>Employee — 4대보험 + income tax</td><td>−₩232,395</td><td><strong>₩1,924,485</strong></td><td>89.2%</td></tr>" in r["baseTable"], True)
    check("part-time net table business row", "<tr><td>Business income — 3.3% withheld</td><td>−₩71,177</td><td>₩2,085,703</td><td>96.7%</td></tr>" in r["baseTable"], True)
    check("part-time net table none row", "<tr><td>Nothing withheld</td><td>₩0</td><td>₩2,156,880</td><td>100%</td></tr>" in r["baseTable"], True)
    check("part-time net table caption", r["baseCap"], "Monthly pay ₩2,156,880 (174 contracted h + 35 holiday h = 209 h) · the same month under each way of being paid")

    check("part-time rate title", r["baseRateTitle"], "At ₩10,320 an hour, 5 or more employees")
    check("part-time rate caption", r["baseRateCap"], "Your wage of ₩10,320 · each premium is added on top of the base hour, so overtime pays 1.5 × the wage")
    check("part-time rate table has six rows", r["baseRate"].count("<tr>"), 6)
    check("part-time rate overtime row", "<tr><td>Overtime (연장)</td><td><strong>₩15,480</strong></td><td>₩10,320</td><td>wage + 50%</td></tr>" in r["baseRate"], True)
    check("part-time rate night row", "<tr><td>Night (야간, 22:00–06:00)</td><td><strong>₩15,480</strong></td><td>₩10,320</td><td>wage + 50%</td></tr>" in r["baseRate"], True)
    check("part-time rate overtime-at-night row", "<tr><td>Overtime at night (연장 + 야간)</td><td><strong>₩20,640</strong></td><td>₩10,320</td><td>wage + 50% + 50%</td></tr>" in r["baseRate"], True)
    check("part-time rate holiday over eight hours row", "<tr><td>Holiday work, beyond 8 h</td><td><strong>₩20,640</strong></td><td>₩10,320</td><td>wage + 100%</td></tr>" in r["baseRate"], True)
    check("part-time rate note fewer than five", "In a workplace with fewer than five employees the premiums of article 56 do not apply" in r["baseRateNote"], True)

    check("part-time overtime 8 total", r["ot8"]["total"], "₩619,200")
    check("part-time overtime 8 sub", r["ot8"]["sub"], "48 h worked · ₩2,698,680 a month · ₩12,900 an hour effectively")
    check("part-time overtime 8 base", r["ot8"]["base"], "₩495,360")
    check("part-time overtime 8 premium", r["ot8"]["ot"], "₩41,280")
    check("part-time overtime 8 holiday", r["ot8"]["hh"], "₩82,560")
    check("part-time overtime 8 month", r["ot8"]["month"], "₩2,698,680")
    check("part-time overtime 8 effective", r["ot8"]["eff"], "₩12,900")
    check("part-time overtime 8 note", "Overtime: 8 h at wage × 1.5 — the 50% premium is ₩41,280 on top of the base pay." in r["ot8"]["note"], True)
    check("part-time overtime 8 net result", r["ot8Net"]["result"], "₩2,377,416")
    check("part-time overtime 8 net sub", r["ot8Net"]["sub"], "after ₩262,180 of insurances and ₩59,084 of income tax — 88.1% of ₩2,698,680")
    check("part-time overtime 8 net pension", r["ot8Net"]["nps"], "−₩128,150")
    check("part-time overtime 8 net income tax", r["ot8Net"]["tax"], "−₩53,713")
    check("part-time overtime 8 net deducted", r["ot8Net"]["deduct"], "−₩321,264")

    check("part-time night 5 total", r["night5"]["total"], "₩521,160")
    check("part-time night 5 premium", r["night5"]["night"], "₩25,800")
    check("part-time night 5 month", r["night5"]["month"], "₩2,270,400")
    check("part-time night 5 effective", r["night5"]["eff"], "₩13,029")
    check("part-time night 5 note", "Night work (22:00–06:00) adds 50% to every hour actually worked then: ₩25,800." in r["night5"]["note"], True)

    check("part-time holiday 8 total", r["hw8"]["total"], "₩619,200")
    check("part-time holiday 8 premium", r["hw8"]["hw"], "₩41,280")
    check("part-time holiday 8 hours", r["hw8"]["hours"], "48 h")
    check("part-time holiday 8 base", r["hw8"]["base"], "₩495,360")
    check("part-time holiday 8 note", "Holiday work pays 150% for the first 8 hours and 200% beyond 8 hours: ₩41,280 on top of the base hour." in r["hw8"]["note"], True)

    check("part-time holiday 10 total", r["hw10"]["total"], "₩660,480")
    check("part-time holiday 10 premium", r["hw10"]["hw"], "₩61,920")
    check("part-time holiday 10 base", r["hw10"]["base"], "₩516,000")
    check("part-time holiday 10 hours", r["hw10"]["hours"], "50 h")
    check("part-time holiday 10 month", r["hw10"]["month"], "₩2,884,440")
    check("part-time holiday 10 effective", r["hw10"]["eff"], "₩13,210")

    check("part-time overtime 5 night 3 total", r["ot5n3"]["total"], "₩588,240")
    check("part-time overtime 5 night 3 base", r["ot5n3"]["base"], "₩464,400")
    check("part-time overtime 5 night 3 overtime premium", r["ot5n3"]["ot"], "₩25,800")
    check("part-time overtime 5 night 3 night premium", r["ot5n3"]["night"], "₩15,480")
    check("part-time overtime 5 night 3 hours", r["ot5n3"]["hours"], "45 h")
    check("part-time overtime 5 night 3 month", r["ot5n3"]["month"], "₩2,564,520")
    check("part-time overtime 5 night 3 effective", r["ot5n3"]["eff"], "₩13,072")

    check("part-time under five total", r["small"]["total"], "₩660,480")
    check("part-time under five base", r["small"]["base"], "₩577,920")
    check("part-time under five overtime premium", r["small"]["ot"], "₩0")
    check("part-time under five night premium", r["small"]["night"], "₩0")
    check("part-time under five holiday premium", r["small"]["hw"], "₩0")
    check("part-time under five holiday pay", r["small"]["hh"], "₩82,560")
    check("part-time under five hours", r["small"]["hours"], "56 h")
    check("part-time under five month", r["small"]["month"], "₩2,879,280")
    check("part-time under five effective", r["small"]["eff"], "₩11,794")
    check("part-time under five note", "With fewer than five employees the 50% and 100% premiums of article 56 do not apply" in r["small"]["note"], True)

    check("part-time 20 h total", r["h20"]["total"], "₩247,680")
    check("part-time 20 h holiday pay", r["h20"]["hh"], "₩41,280")
    check("part-time 20 h sub", r["h20"]["sub"], "20 h worked · ₩1,073,280 a month · ₩12,384 an hour effectively")
    check("part-time 20 h status", r["h20"]["status"], "20 hours — met")
    check("part-time 20 h note", "20 ÷ 5 — so 4 h × ₩10,320 = ₩41,280 a week." in r["h20"]["note"], True)
    check("part-time 20 h net result", r["h20Net"]["result"], "₩969,030")
    check("part-time 20 h net deducted", r["h20Net"]["deduct"], "−₩104,250")
    check("part-time 20 h net income tax", r["h20Net"]["tax"], "₩0")
    check("part-time 20 h net pension", r["h20Net"]["nps"], "−₩50,960")

    check("part-time 30 h total", r["h30"]["total"], "₩371,520")
    check("part-time 30 h holiday pay", r["h30"]["hh"], "₩61,920")
    check("part-time 30 h month", r["h30"]["month"], "₩1,609,920")
    check("part-time 30 h net result", r["h30Net"]["result"], "₩1,443,800")
    check("part-time 30 h net deducted", r["h30Net"]["deduct"], "−₩166,120")
    check("part-time 30 h net income tax", r["h30Net"]["tax"], "−₩8,864")
    check("part-time 30 h net local tax", r["h30Net"]["local"], "−₩886")

    check("part-time 15 h total", r["h15"]["total"], "₩185,760")
    check("part-time 15 h holiday pay", r["h15"]["hh"], "₩30,960")
    check("part-time 15 h status", r["h15"]["status"], "15 hours — met")
    check("part-time 15 h net result", r["h15Net"]["result"], "₩726,800")
    check("part-time 15 h net deducted", r["h15Net"]["deduct"], "−₩78,160")

    check("part-time 14 h total", r["h14"]["total"], "₩144,480")
    check("part-time 14 h holiday pay", r["h14"]["hh"], "₩0")
    check("part-time 14 h status", r["h14"]["status"], "14 hours — under the 15-hour line")
    check("part-time 14 h note", r["h14"]["note"].startswith("A contracted week under 15 hours is outside the paid weekly holiday (article 18(3))"), True)
    check("part-time 14 h net result", r["h14Net"]["result"], "₩568,390")
    check("part-time 14 h net pension (61 h month is over 60)", r["h14Net"]["nps"], "−₩29,870")
    check("part-time 14 h net deducted", r["h14Net"]["deduct"], "−₩61,130")

    check("part-time absence total", r["absent"]["total"], "₩412,800")
    check("part-time absence holiday pay", r["absent"]["hh"], "₩0")
    check("part-time absence status", r["absent"]["status"], "40 hours — a day missed")
    check("part-time absence month", r["absent"]["month"], "₩1,795,680")
    check("part-time absence note", r["absent"]["note"].startswith("You marked a scheduled day you did not work, so this week earns no weekly holiday pay (주휴수당)"), True)

    check("part-time 48 h contract total", r["h48ot2"]["total"], "₩650,160")
    check("part-time 48 h contract line", r["h48ot2"]["contract"], "48 h — 8 h × 6 days")
    check("part-time 48 h overtime premium", r["h48ot2"]["ot"], "₩51,600")
    check("part-time 48 h base", r["h48ot2"]["base"], "₩516,000")
    check("part-time 48 h status", r["h48ot2"]["status"], "48 hours — met, first 40 count")
    check("part-time 48 h note contract overtime", "Your contract already runs past the 8-hour day or the 40-hour week: 8 h of the contracted hours count as overtime and carry the premium." in r["h48ot2"]["note"], True)
    check("part-time 48 h note ten overtime hours", "Overtime: 10 h at wage × 1.5 — the 50% premium is ₩51,600" in r["h48ot2"]["note"], True)

    check("part-time 10 x 4 total", r["h10x4"]["total"], "₩536,640")
    check("part-time 10 x 4 contract line", r["h10x4"]["contract"], "40 h — 10 h × 4 days")
    check("part-time 10 x 4 overtime premium", r["h10x4"]["ot"], "₩41,280")
    check("part-time 10 x 4 note daily overtime", "8 h of the contracted hours count as overtime" in r["h10x4"]["note"], True)
    check("part-time 10 x 4 month", r["h10x4"]["month"], "₩2,698,680")

    check("part-time 10 h total", r["low"]["total"], "₩103,200")
    check("part-time 10 h holiday pay", r["low"]["hh"], "₩0")
    check("part-time 10 h status", r["low"]["status"], "10 hours — under the 15-hour line")
    check("part-time 10 h net result", r["lowNet"]["result"], "₩443,760")
    check("part-time 10 h net pension", r["lowNet"]["nps"], "₩0 (under 60 h)")
    check("part-time 10 h net health", r["lowNet"]["health"], "₩0 (under 60 h)")
    check("part-time 10 h net income tax", r["lowNet"]["tax"], "₩0")
    check("part-time 10 h net deducted", r["lowNet"]["deduct"], "₩0")
    check("part-time 10 h net note 60-hour line", r["lowNet"]["note"].startswith("Your contracted month is 43 h — under 60 hours a month."), True)
    check("part-time 10 h net note employment insurance", "from the first day once you have worked there three months or more it applies (고용보험법 시행령 제3조)" in r["lowNet"]["note"], True)

    check("part-time business net result", r["biz"]["result"], "₩2,085,703")
    check("part-time business net sub", r["biz"]["sub"], "after 3.3% withholding of ₩71,177 — 96.7% of ₩2,156,880")
    check("part-time business net pension", r["biz"]["nps"], "—")
    check("part-time business net income tax", r["biz"]["tax"], "−₩64,706 (3%)")
    check("part-time business net local tax", r["biz"]["local"], "−₩6,471 (0.3%)")
    check("part-time business net deducted", r["biz"]["deduct"], "−₩71,177")
    check("part-time business net note", r["biz"]["note"].startswith("3.3% is withheld on 사업소득 (business income)"), True)

    check("part-time none withheld result", r["none"]["result"], "₩2,156,880")
    check("part-time none withheld sub", r["none"]["sub"], "nothing withheld — the whole ₩2,156,880 a month")
    check("part-time none withheld deducted", r["none"]["deduct"], "₩0")

    check("part-time 2027 wage total", r["w10700"]["total"], "₩513,600")
    check("part-time 2027 wage holiday pay", r["w10700"]["hh"], "₩85,600")
    check("part-time 2027 wage month", r["w10700"]["month"], "₩2,236,300")
    check("part-time 2027 wage effective", r["w10700"]["eff"], "₩12,840")
    check("part-time 2027 verdict", r["w10700Min"]["v"], "₩380 above the 2026 minimum")
    check("part-time 2027 gap 2026", r["w10700Min"]["g26"], "+₩380 / h")
    check("part-time 2027 gap 2027", r["w10700Min"]["g27"], "₩0 — at the minimum")
    check("part-time 2027 min monthly", r["w10700Min"]["monthly"], "₩2,236,300")
    check("part-time 2027 min note", "exactly the 2027 minimum of ₩10,700 from 1 January 2027" in r["w10700Min"]["note"], True)
    check("part-time 2027 rate overtime row", "<tr><td>Overtime (연장)</td><td><strong>₩16,050</strong></td><td>₩10,700</td><td>wage + 50%</td></tr>" in r["w10700Rate"], True)

    check("part-time below minimum verdict", r["w10000Min"]["v"], "₩320 below the 2026 minimum")
    check("part-time below minimum gap 2026", r["w10000Min"]["g26"], "−₩320 / h")
    check("part-time below minimum gap 2027", r["w10000Min"]["g27"], "−₩700 / h")
    check("part-time below minimum monthly", r["w10000Min"]["monthly"], "₩2,090,000")
    check("part-time below minimum shortfall", r["w10000Min"]["short"], "₩12,800 a week")
    check("part-time below minimum note", "a shortfall of ₩12,800 a week at 40 h and ₩66,880 a month at 209 hours" in r["w10000Min"]["note"], True)

    check("part-time above minimum verdict", r["w12000Min"]["v"], "₩1,680 above the 2026 minimum")
    check("part-time above minimum gap 2027", r["w12000Min"]["g27"], "+₩1,300 / h")
    check("part-time above minimum monthly", r["w12000Min"]["monthly"], "₩2,508,000")
    check("part-time above minimum note", "and ₩1,300 above the 2027 minimum of ₩10,700 (notice 2026-60: ₩2,236,300 a month)." in r["w12000Min"]["note"], True)

    check("part-time zero wage total", r["zero"]["total"], "–")
    check("part-time zero wage sub", r["zero"]["sub"], "Enter an hourly wage and your contracted hours")
    check("part-time zero wage contract", r["zero"]["contract"], "–")
    check("part-time zero wage note", r["zero"]["note"].startswith("Enter an hourly wage and the hours your contract sets"), True)
    check("part-time zero wage min verdict", r["zeroMin"]["v"], "–")
    check("part-time zero wage net result", r["zeroNet"]["result"], "–")
    check("part-time zero wage rate cleared", r["zeroRate"], "")
    check("part-time zero wage table cleared", r["zeroTable"], "")
    check("part-time zero hours total", r["zeroHours"]["total"], "–")
    check("part-time zero hours sub", r["zeroHours"]["sub"], "Enter an hourly wage and your contracted hours")
    check("part-time 2027 button sets the wage", r["btn27"], "10700")
    check("part-time 2026 button sets the wage", r["btn26"], "10320")
    check("part-time back at the 2026 minimum total", r["afterBtn"]["total"], "₩495,360")

    # ---- Korea property tax (재산세) and comprehensive real estate tax (종합부동산세) ----
    pr_page = os.path.join(ROOT, "korea-property-tax-calculator", "index.html")
    pr_script = """
    (function () {
      var out = {};
      function snap() {
        return { total: __get('pr-total'), sub: __get('pr-total-sub'), base: __get('pr-base'),
          ratio: __get('pr-ratio-used'), rate: __get('pr-rate'), tax: __get('pr-tax'), urban: __get('pr-urban'),
          edu: __get('pr-edu'), july: __get('pr-july'), sep: __get('pr-sep'), eff: __get('pr-eff'), note: __get('pr-note') };
      }
      function jbsnap() {
        return { total: __get('pr-jb-total'), sub: __get('pr-jb-total-sub'), ded: __get('pr-jb-deduct'),
          exc: __get('pr-jb-excess'), base: __get('pr-jb-base'), rate: __get('pr-jb-rate'), gross: __get('pr-jb-gross'),
          ptd: __get('pr-jb-ptded'), credit: __get('pr-jb-credit'), tax: __get('pr-jb-tax'), rural: __get('pr-jb-rural'),
          split: __get('pr-jb-split'), note: __get('pr-jb-note') };
      }
      out.base = snap();
      out.baseJb = jbsnap();
      out.baseTable = document.getElementById('pr-compare-body').innerHTML;
      out.baseCnote = __get('pr-compare-note');

      __set('pr-price', '60000'); out.p600 = snap();
      __set('pr-price', '90000'); out.p900 = snap();
      __set('pr-price', '100000'); out.p1000 = snap();
      __set('pr-price', '30000'); out.p300 = snap();
      __set('pr-price', '50000'); __checkRadio('pr-one-no'); out.p500notOne = snap();
      __checkRadio('pr-one-yes'); out.backOne = snap();
      __set('pr-ratio', '60'); out.ratio60 = snap();
      __set('pr-ratio', '45'); __set('pr-price', '30000'); out.ratio45 = snap();
      __set('pr-ratio', 'auto'); __set('pr-price', '10000'); out.p100 = snap();
      __set('pr-price', '20000'); out.p200 = snap();
      __set('pr-price', '25000'); out.p250 = snap();
      __set('pr-price', '0'); out.zero = snap();
      __set('pr-price', '50000'); out.restored = snap();

      __set('pr-jb-price', '130000'); out.jb13 = jbsnap();
      __set('pr-jb-price', '120000'); out.jb12 = jbsnap();
      __set('pr-jb-price', '200000'); out.jb20 = jbsnap();
      __set('pr-jb-age', '30'); __set('pr-jb-hold', '40'); out.jb20credit = jbsnap();
      __set('pr-jb-age', '40'); __set('pr-jb-hold', '50'); out.jb20cap = jbsnap();
      __set('pr-jb-age', '0'); __set('pr-jb-hold', '0');
      __set('pr-jb-price', '250000'); out.jb25 = jbsnap();
      __set('pr-jb-price', '300000'); out.jb30 = jbsnap();
      __set('pr-jb-price', '500000'); out.jb50 = jbsnap();
      __checkRadio('pr-jb-type-two'); __set('pr-jb-price', '150000'); out.jb15two = jbsnap();
      __set('pr-jb-price', '300000'); out.jb30two = jbsnap();
      __checkRadio('pr-jb-type-three'); out.jb30three = jbsnap();
      __set('pr-jb-price', '200000'); out.jb20three = jbsnap();
      __checkRadio('pr-jb-type-one');
      __checkRadio('pr-jb-own-joint'); __set('pr-jb-price', '200000'); out.jb20joint = jbsnap();
      __set('pr-jb-price', '150000'); out.jb15joint = jbsnap();
      __checkRadio('pr-jb-type-two'); out.jb15jointTwo = jbsnap();
      __checkRadio('pr-jb-type-one'); __checkRadio('pr-jb-own-sole');
      __set('pr-jb-price', '0'); out.jbZero = jbsnap();
      __set('pr-jb-price', '150000'); out.jbRestored = jbsnap();

      __set('pr-price', '80000'); out.cnote800 = __get('pr-compare-note');
      __set('pr-price', '65000'); out.cnote650 = __get('pr-compare-note');
      __set('pr-price', '50000');
      out.tableAfter = document.getElementById('pr-compare-body').innerHTML;
      return out;
    })()
    """
    r = run(pr_page, pr_script)

    check("property tax base total", r["base"]["total"], "₩620,000")
    check("property tax base sub", r["base"]["sub"], "₩500,000,000 published value · 1세대 1주택 · 44% ratio · special rate")
    check("property tax base tax base", r["base"]["base"], "₩220,000,000")
    check("property tax base ratio label", r["base"]["ratio"], "44% — 1세대 1주택, ₩300m–₩600m")
    check("property tax base rate", r["base"]["rate"], "0.2% — special bracket ₩150m–₩300m (₩120,000 + 0.2% of the excess)")
    check("property tax base 본세", r["base"]["tax"], "₩260,000")
    check("property tax base urban", r["base"]["urban"], "₩308,000")
    check("property tax base edu", r["base"]["edu"], "₩52,000")
    check("property tax base july", r["base"]["july"], "₩310,000")
    check("property tax base sep", r["base"]["sep"], "₩310,000")
    check("property tax base eff", r["base"]["eff"], "0.12%")
    check("property tax base note", r["base"]["note"], "Tax base ₩220,000,000 = ₩500,000,000 × 44%. At or under ₩900,000,000 a 1세대 1주택 home uses the special rate of 지방세법 제111조의2: ₩120,000 + 0.2% of ₩70,000,000 = ₩260,000. Add 도시지역분 0.14% (₩308,000) and 지방교육세 20% of the property tax (₩52,000) for ₩620,000. It is billed in two halves: ₩310,000 in July (16–31 July) and ₩310,000 in September (16–30 September). The year-on-year 세부담상한, the 5% 과세표준상한 and any council rate adjustment are not applied here.")

    check("property tax 6억 total", r["p600"]["total"], "₩787,200")
    check("property tax 6억 base", r["p600"]["base"], "₩264,000,000")
    check("property tax 6억 본세", r["p600"]["tax"], "₩348,000")
    check("property tax 6억 urban", r["p600"]["urban"], "₩369,600")
    check("property tax 6억 edu", r["p600"]["edu"], "₩69,600")
    check("property tax 6억 july", r["p600"]["july"], "₩393,600")
    check("property tax 6억 sep", r["p600"]["sep"], "₩393,600")
    check("property tax 6억 eff", r["p600"]["eff"], "0.13%")
    check("property tax 6억 note", "₩120,000 + 0.2% of ₩114,000,000 = ₩348,000." in r["p600"]["note"], True)

    check("property tax 9억 total", r["p900"]["total"], "₩1,512,000")
    check("property tax 9억 base", r["p900"]["base"], "₩405,000,000")
    check("property tax 9억 ratio", r["p900"]["ratio"], "45% — 1세대 1주택, over ₩600m")
    check("property tax 9억 rate", r["p900"]["rate"], "0.35% — special top bracket, over ₩300m (₩420,000 + 0.35% of the excess)")
    check("property tax 9억 본세", r["p900"]["tax"], "₩787,500")
    check("property tax 9억 urban", r["p900"]["urban"], "₩567,000")
    check("property tax 9억 edu", r["p900"]["edu"], "₩157,500")
    check("property tax 9억 july", r["p900"]["july"], "₩756,000")
    check("property tax 9억 eff", r["p900"]["eff"], "0.17%")
    check("property tax 9억 still special", "₩420,000 + 0.35% of ₩105,000,000 = ₩787,500." in r["p900"]["note"], True)

    check("property tax 10억 total", r["p1000"]["total"], "₩2,034,000")
    check("property tax 10억 base", r["p1000"]["base"], "₩450,000,000")
    check("property tax 10억 sub", r["p1000"]["sub"], "₩1,000,000,000 published value · 1세대 1주택 · 45% ratio · standard rate")
    check("property tax 10억 rate", r["p1000"]["rate"], "0.4% — standard top bracket, over ₩300m (₩570,000 + 0.4% of the excess)")
    check("property tax 10억 본세", r["p1000"]["tax"], "₩1,170,000")
    check("property tax 10억 urban", r["p1000"]["urban"], "₩630,000")
    check("property tax 10억 edu", r["p1000"]["edu"], "₩234,000")
    check("property tax 10억 july", r["p1000"]["july"], "₩1,017,000")
    check("property tax 10억 eff", r["p1000"]["eff"], "0.20%")
    check("property tax 10억 note special stops", "The 공시가격 is over ₩900,000,000, so the 1세대 1주택 special rate stops and the standard rate applies: ₩570,000 + 0.4% of ₩150,000,000 = ₩1,170,000." in r["p1000"]["note"], True)

    check("property tax 3억 total", r["p300"]["total"], "₩299,400")
    check("property tax 3억 base", r["p300"]["base"], "₩129,000,000")
    check("property tax 3억 ratio", r["p300"]["ratio"], "43% — 1세대 1주택, up to ₩300m")
    check("property tax 3억 rate", r["p300"]["rate"], "0.1% — special bracket ₩60m–₩150m (₩30,000 + 0.1% of the excess)")
    check("property tax 3억 본세", r["p300"]["tax"], "₩99,000")
    check("property tax 3억 july", r["p300"]["july"], "₩149,700")

    check("property tax 5억 second home total", r["p500notOne"]["total"], "₩1,104,000")
    check("property tax 5억 second home sub", r["p500notOne"]["sub"], "₩500,000,000 published value · not 1세대 1주택 · 60% ratio · standard rate")
    check("property tax 5억 second home base", r["p500notOne"]["base"], "₩300,000,000")
    check("property tax 5억 second home ratio", r["p500notOne"]["ratio"], "60% — not a 1세대 1주택 home")
    check("property tax 5억 second home rate", r["p500notOne"]["rate"], "0.25% — standard bracket ₩150m–₩300m (₩195,000 + 0.25% of the excess)")
    check("property tax 5억 second home 본세", r["p500notOne"]["tax"], "₩570,000")
    check("property tax 5억 second home urban", r["p500notOne"]["urban"], "₩420,000")
    check("property tax 5억 second home edu", r["p500notOne"]["edu"], "₩114,000")
    check("property tax 5억 second home july", r["p500notOne"]["july"], "₩552,000")
    check("property tax 5억 second home eff", r["p500notOne"]["eff"], "0.22%")
    check("property tax 5억 second home note", "Not a 1세대 1주택 home, so the standard rate applies: ₩195,000 + 0.25% of ₩150,000,000 = ₩570,000." in r["p500notOne"]["note"], True)

    check("property tax back to one home total", r["backOne"]["total"], "₩620,000")

    check("property tax manual 60% total", r["ratio60"]["total"], "₩924,000")
    check("property tax manual 60% ratio label", r["ratio60"]["ratio"], "60% — manual (automatic 2026: 44%)")
    check("property tax manual 60% base", r["ratio60"]["base"], "₩300,000,000")
    check("property tax manual 60% 본세", r["ratio60"]["tax"], "₩420,000")
    check("property tax manual 60% urban", r["ratio60"]["urban"], "₩420,000")
    check("property tax manual 60% edu", r["ratio60"]["edu"], "₩84,000")
    check("property tax manual 60% july", r["ratio60"]["july"], "₩462,000")
    check("property tax manual 60% note", "The ratio is set by hand at 60% (the automatic 2026 rule would give 44%)." in r["ratio60"]["note"], True)
    check("property tax manual 60% still special rate", "₩120,000 + 0.2% of ₩150,000,000 = ₩420,000." in r["ratio60"]["note"], True)

    check("property tax manual 45% total", r["ratio45"]["total"], "₩315,000")
    check("property tax manual 45% ratio label", r["ratio45"]["ratio"], "45% — manual (automatic 2026: 43%)")
    check("property tax manual 45% base", r["ratio45"]["base"], "₩135,000,000")
    check("property tax manual 45% 본세", r["ratio45"]["tax"], "₩105,000")
    check("property tax manual 45% urban", r["ratio45"]["urban"], "₩189,000")
    check("property tax manual 45% edu", r["ratio45"]["edu"], "₩21,000")
    check("property tax manual 45% july", r["ratio45"]["july"], "₩157,500")

    check("property tax 1억 small bill total", r["p100"]["total"], "₩86,000")
    check("property tax 1억 base", r["p100"]["base"], "₩43,000,000")
    check("property tax 1억 rate", r["p100"]["rate"], "0.05% — special bracket up to ₩60m")
    check("property tax 1억 본세", r["p100"]["tax"], "₩21,500")
    check("property tax 1억 urban", r["p100"]["urban"], "₩60,200")
    check("property tax 1억 edu", r["p100"]["edu"], "₩4,300")
    check("property tax 1억 july is the whole bill", r["p100"]["july"], "₩86,000")
    check("property tax 1억 sep zero", r["p100"]["sep"], "₩0")
    check("property tax 1억 single-bill note", "The bill is ₩200,000 or less, so it is charged in a single July bill (16–31 July)." in r["p100"]["note"], True)
    check("property tax 2억 total", r["p200"]["total"], "₩187,600")
    check("property tax 2억 july", r["p200"]["july"], "₩187,600")
    check("property tax 2억 sep zero", r["p200"]["sep"], "₩0")
    check("property tax 2.5억 total", r["p250"]["total"], "₩243,500")
    check("property tax 2.5억 july", r["p250"]["july"], "₩121,750")
    check("property tax 2.5억 sep", r["p250"]["sep"], "₩121,750")
    check("property tax 2.5억 eff", r["p250"]["eff"], "0.10%")

    check("property tax zero total", r["zero"]["total"], "–")
    check("property tax zero sub", r["zero"]["sub"], "Enter the 공시가격 above")
    check("property tax zero base", r["zero"]["base"], "–")
    check("property tax zero rate", r["zero"]["rate"], "–")
    check("property tax zero july", r["zero"]["july"], "–")
    check("property tax zero note", r["zero"]["note"].startswith("Enter the 공시가격 — the published value of the home, in 만원"), True)
    check("property tax restored total", r["restored"]["total"], "₩620,000")

    check("종부세 base total", r["baseJb"]["total"], "₩691,200")
    check("종부세 base sub", r["baseJb"]["sub"], "종합부동산세 ₩576,000 + 농어촌특별세 ₩115,200 · ₩1,500,000,000 published value · 1세대 1주택")
    check("종부세 base deduction", r["baseJb"]["ded"], "₩1,200,000,000 (1세대 1주택)")
    check("종부세 base excess", r["baseJb"]["exc"], "₩300,000,000")
    check("종부세 base tax base", r["baseJb"]["base"], "₩180,000,000")
    check("종부세 base rate", r["baseJb"]["rate"], "0.5% — up to ₩300,000,000")
    check("종부세 base gross", r["baseJb"]["gross"], "₩900,000")
    check("종부세 base property tax credit", r["baseJb"]["ptd"], "−₩324,000")
    check("종부세 base age credit", r["baseJb"]["credit"], "₩0 — no credit at this age or holding period")
    check("종부세 base tax", r["baseJb"]["tax"], "₩576,000")
    check("종부세 base rural", r["baseJb"]["rural"], "₩115,200")
    check("종부세 base installment", r["baseJb"]["split"], "Not available — 종부세 is ₩2,500,000 or less")
    check("종부세 base note", r["baseJb"]["note"], "₩1,500,000,000 − ₩1,200,000,000 (1세대 1주택 deduction) = ₩300,000,000; × 60% = ₩180,000,000 tax base. 2 homes or fewer schedule (1세대 1주택): 0.5% — up to ₩300,000,000 → ₩900,000. The property tax already charged on that part — ₩180,000,000 × 45% × 0.4% = ₩324,000 — comes off (재산세 공제). No age or holding credit at this age and holding period. 종부세 ₩576,000 + 농어촌특별세 20% (₩115,200) = ₩691,200, due 1–15 December.")

    check("종부세 13억 total", r["jb13"]["total"], "₩230,400")
    check("종부세 13억 base", r["jb13"]["base"], "₩60,000,000")
    check("종부세 13억 gross", r["jb13"]["gross"], "₩300,000")
    check("종부세 13억 property tax credit", r["jb13"]["ptd"], "−₩108,000")
    check("종부세 13억 tax", r["jb13"]["tax"], "₩192,000")
    check("종부세 13억 rural", r["jb13"]["rural"], "₩38,400")
    check("종부세 13억 sub", r["jb13"]["sub"], "종합부동산세 ₩192,000 + 농어촌특별세 ₩38,400 · ₩1,300,000,000 published value · 1세대 1주택")

    check("종부세 12억 total", r["jb12"]["total"], "₩0")
    check("종부세 12억 sub", r["jb12"]["sub"], "종합부동산세 ₩0 + 농어촌특별세 ₩0 · ₩1,200,000,000 published value · 1세대 1주택")
    check("종부세 12억 excess", r["jb12"]["exc"], "₩0")
    check("종부세 12억 base", r["jb12"]["base"], "₩0")
    check("종부세 12억 rate", r["jb12"]["rate"], "—")
    check("종부세 12억 gross", r["jb12"]["gross"], "₩0")
    check("종부세 12억 property tax credit", r["jb12"]["ptd"], "₩0")
    check("종부세 12억 note", r["jb12"]["note"], "At ₩1,200,000,000 the deduction of ₩1,200,000,000 (1세대 1주택) leaves nothing over — no 종부세. A 1세대 1주택 household pays 종부세 only above ₩1,200,000,000 of combined 공시가격. The 재산세 above still applies.")

    check("종부세 20억 total", r["jb20"]["total"], "₩2,275,200")
    check("종부세 20억 base", r["jb20"]["base"], "₩480,000,000")
    check("종부세 20억 rate", r["jb20"]["rate"], "0.7% — over ₩300,000,000 up to ₩600,000,000 (₩1,500,000 + 0.7% of the excess)")
    check("종부세 20억 gross", r["jb20"]["gross"], "₩2,760,000")
    check("종부세 20억 property tax credit", r["jb20"]["ptd"], "−₩864,000")
    check("종부세 20억 tax", r["jb20"]["tax"], "₩1,896,000")
    check("종부세 20억 rural", r["jb20"]["rural"], "₩379,200")
    check("종부세 20억 installment", r["jb20"]["split"], "Not available — 종부세 is ₩2,500,000 or less")

    check("종부세 20억 65세 10년 credit line", r["jb20credit"]["credit"], "−₩1,327,200 (70% = 30% age + 40% holding)")
    check("종부세 20억 65세 10년 tax", r["jb20credit"]["tax"], "₩568,800")
    check("종부세 20억 65세 10년 rural", r["jb20credit"]["rural"], "₩113,760")
    check("종부세 20억 65세 10년 total", r["jb20credit"]["total"], "₩682,560")
    check("종부세 20억 65세 10년 sub", r["jb20credit"]["sub"], "종합부동산세 ₩568,800 + 농어촌특별세 ₩113,760 · ₩2,000,000,000 published value · 1세대 1주택")
    check("종부세 20억 65세 10년 note", "The age + holding credit is 70% (30% age + 40% holding): −₩1,327,200." in r["jb20credit"]["note"], True)
    check("종부세 20억 70세 15년 credit capped 80%", r["jb20cap"]["credit"], "−₩1,516,800 (80% = 40% age + 50% holding)")
    check("종부세 20억 70세 15년 tax", r["jb20cap"]["tax"], "₩379,200")
    check("종부세 20억 70세 15년 rural", r["jb20cap"]["rural"], "₩75,840")
    check("종부세 20억 70세 15년 total", r["jb20cap"]["total"], "₩455,040")

    check("종부세 25억 total", r["jb25"]["total"], "₩4,795,200")
    check("종부세 25억 base", r["jb25"]["base"], "₩780,000,000")
    check("종부세 25억 gross", r["jb25"]["gross"], "₩5,400,000")
    check("종부세 25억 property tax credit", r["jb25"]["ptd"], "−₩1,404,000")
    check("종부세 25억 tax", r["jb25"]["tax"], "₩3,996,000")
    check("종부세 25억 installment", r["jb25"]["split"], "Up to ₩1,496,000 by 15 June 2027")
    check("종부세 25억 installment note", "₩780,000,000 × 45% × 0.4% = ₩1,404,000" in r["jb25"]["note"], True)

    check("종부세 30억 total", r["jb30"]["total"], "₩7,747,200")
    check("종부세 30억 base", r["jb30"]["base"], "₩1,080,000,000")
    check("종부세 30억 gross", r["jb30"]["gross"], "₩8,400,000")
    check("종부세 30억 property tax credit", r["jb30"]["ptd"], "−₩1,944,000")
    check("종부세 30억 tax", r["jb30"]["tax"], "₩6,456,000")
    check("종부세 30억 rural", r["jb30"]["rural"], "₩1,291,200")
    check("종부세 30억 installment half", r["jb30"]["split"], "Up to ₩3,228,000 (half) by 15 June 2027")

    check("종부세 50억 total", r["jb50"]["total"], "₩23,443,200")
    check("종부세 50억 base", r["jb50"]["base"], "₩2,280,000,000")
    check("종부세 50억 rate", r["jb50"]["rate"], "1.3% — over ₩1,200,000,000 up to ₩2,500,000,000 (₩9,600,000 + 1.3% of the excess)")
    check("종부세 50억 gross", r["jb50"]["gross"], "₩23,640,000")
    check("종부세 50억 property tax credit", r["jb50"]["ptd"], "−₩4,104,000")
    check("종부세 50억 tax", r["jb50"]["tax"], "₩19,536,000")
    check("종부세 50억 rural", r["jb50"]["rural"], "₩3,907,200")
    check("종부세 50억 installment half", r["jb50"]["split"], "Up to ₩9,768,000 (half) by 15 June 2027")

    check("종부세 15억 2주택 이하 deduction", r["jb15two"]["ded"], "₩900,000,000")
    check("종부세 15억 2주택 이하 total", r["jb15two"]["total"], "₩1,267,200")
    check("종부세 15억 2주택 이하 sub", r["jb15two"]["sub"], "종합부동산세 ₩1,056,000 + 농어촌특별세 ₩211,200 · ₩1,500,000,000 published value · 2 homes or fewer")
    check("종부세 15억 2주택 이하 base", r["jb15two"]["base"], "₩360,000,000")
    check("종부세 15억 2주택 이하 rate", r["jb15two"]["rate"], "0.7% — over ₩300,000,000 up to ₩600,000,000 (₩1,500,000 + 0.7% of the excess)")
    check("종부세 15억 2주택 이하 gross", r["jb15two"]["gross"], "₩1,920,000")
    check("종부세 15억 2주택 이하 property tax credit uses 60%", r["jb15two"]["ptd"], "−₩864,000")
    check("종부세 15억 2주택 이하 no age credit", r["jb15two"]["credit"], "₩0 — only a 1세대 1주택 owner gets it")
    check("종부세 15억 2주택 이하 tax", r["jb15two"]["tax"], "₩1,056,000")
    check("종부세 15억 2주택 이하 note credit line", "The age and long-holding credits apply only to a 1세대 1주택 owner." in r["jb15two"]["note"], True)
    check("종부세 15억 2주택 이하 note credit basis", "₩360,000,000 × 60% × 0.4% = ₩864,000" in r["jb15two"]["note"], True)

    check("종부세 30억 2주택 이하 total", r["jb30two"]["total"], "₩8,827,200")
    check("종부세 30억 2주택 이하 tax", r["jb30two"]["tax"], "₩7,356,000")
    check("종부세 30억 3주택 이상 total", r["jb30three"]["total"], "₩9,331,200")
    check("종부세 30억 3주택 이상 sub", r["jb30three"]["sub"], "종합부동산세 ₩7,776,000 + 농어촌특별세 ₩1,555,200 · ₩3,000,000,000 published value · 3 homes or more")
    check("종부세 30억 3주택 이상 rate", r["jb30three"]["rate"], "2.0% — over ₩1,200,000,000 up to ₩2,500,000,000 (₩9,600,000 + 2.0% of the excess)")
    check("종부세 30억 3주택 이상 gross", r["jb30three"]["gross"], "₩10,800,000")
    check("종부세 30억 3주택 이상 tax", r["jb30three"]["tax"], "₩7,776,000")
    check("종부세 30억 3주택 이상 rural", r["jb30three"]["rural"], "₩1,555,200")
    check("종부세 20억 3주택 이상 total", r["jb20three"]["total"], "₩3,139,200")
    check("종부세 20억 3주택 이상 rate", r["jb20three"]["rate"], "1.0% — over ₩600,000,000 up to ₩1,200,000,000 (₩3,600,000 + 1.0% of the excess)")
    check("종부세 20억 3주택 이상 property tax credit", r["jb20three"]["ptd"], "−₩1,584,000")

    check("종부세 공동명의 20억 total", r["jb20joint"]["total"], "₩460,800")
    check("종부세 공동명의 20억 sub", r["jb20joint"]["sub"], "종합부동산세 ₩384,000 + 농어촌특별세 ₩76,800 · ₩2,000,000,000 published value · 1세대 1주택 · 공동명의 50:50")
    check("종부세 공동명의 20억 deduction", r["jb20joint"]["ded"], "₩900,000,000 each (공동명의)")
    check("종부세 공동명의 20억 excess", r["jb20joint"]["exc"], "₩100,000,000 each")
    check("종부세 공동명의 20억 base", r["jb20joint"]["base"], "₩120,000,000 (₩60,000,000 each)")
    check("종부세 공동명의 20억 rate", r["jb20joint"]["rate"], "0.5% — up to ₩300,000,000")
    check("종부세 공동명의 20억 gross", r["jb20joint"]["gross"], "₩600,000 (₩300,000 each)")
    check("종부세 공동명의 20억 property tax credit", r["jb20joint"]["ptd"], "−₩216,000 (₩108,000 each)")
    check("종부세 공동명의 20억 tax", r["jb20joint"]["tax"], "₩384,000")
    check("종부세 공동명의 20억 rural", r["jb20joint"]["rural"], "₩76,800")
    check("종부세 공동명의 20억 note", r["jb20joint"]["note"], "공동명의 50:50: each spouse's share is ₩1,000,000,000 − ₩900,000,000 = ₩100,000,000; × 60% = ₩60,000,000 tax base; 0.5% — up to ₩300,000,000 → ₩300,000 each. The property-tax credit is ₩108,000 each (₩60,000,000 × 45% × 0.4%), leaving ₩192,000 each. One spouse may claim the age and long-holding credit under the 공동명의 1주택자 특례; at this age and holding period it is 0%. 종부세 ₩384,000 + 농어촌특별세 20% (₩76,800) = ₩460,800, due 1–15 December. The 공동명의 1주택자 특례 (종합부동산세법 제10조의2) is claimed by application to the district tax office.")
    check("종부세 공동명의 15억 total", r["jb15joint"]["total"], "₩0")
    check("종부세 공동명의 15억 excess", r["jb15joint"]["exc"], "₩0 each")
    check("종부세 공동명의 15억 base", r["jb15joint"]["base"], "₩0 (₩0 each)")
    check("종부세 공동명의 15억 rate", r["jb15joint"]["rate"], "—")
    check("종부세 공동명의 15억 property tax credit", r["jb15joint"]["ptd"], "₩0")
    check("종부세 공동명의 15억 note", r["jb15joint"]["note"].startswith("공동명의 50:50: each spouse's share is ₩750,000,000 — at or below the ₩900,000,000 deduction, so there is no 종부세."), True)
    check("종부세 공동명의 with 2주택 type falls back to sole", r["jb15jointTwo"]["total"], "₩1,267,200")
    check("종부세 공동명의 with 2주택 note", r["jb15jointTwo"]["note"].endswith(" The 공동명의 special applies only to a 1세대 1주택 household, so this is the sole-owner result."), True)

    check("종부세 zero total", r["jbZero"]["total"], "–")
    check("종부세 zero sub", r["jbZero"]["sub"], "Enter the total 공시가격 above")
    check("종부세 zero base", r["jbZero"]["base"], "–")
    check("종부세 zero note", r["jbZero"]["note"], "Enter the combined 공시가격 of the homes you owned on 1 June, in 만원 (₩1,500,000,000 is 150000).")
    check("종부세 restored total", r["jbRestored"]["total"], "₩691,200")
    check("종부세 restored tax", r["jbRestored"]["tax"], "₩576,000")
    check("종부세 restored credit line", r["jbRestored"]["credit"], "₩0 — no credit at this age or holding period")

    check("property tax comparison table has twelve rows", r["baseTable"].count("<tr>"), 12)
    check("property tax comparison row 3억", "<tr><td>3억</td><td>₩299,400</td><td>₩0</td><td><strong>₩299,400</strong></td><td>₩576,000</td><td>₩0</td><td>₩576,000</td></tr>" in r["baseTable"], True)
    check("property tax comparison row 9억", "<tr><td>9억</td><td>₩1,512,000</td><td>₩0</td><td><strong>₩1,512,000</strong></td><td>₩2,592,000</td><td>₩0</td><td>₩2,592,000</td></tr>" in r["baseTable"], True)
    check("property tax comparison row 10억", "<tr><td>10억</td><td>₩2,034,000</td><td>₩0</td><td><strong>₩2,034,000</strong></td><td>₩2,964,000</td><td>₩187,200</td><td>₩3,151,200</td></tr>" in r["baseTable"], True)
    check("property tax comparison row 12억", "<tr><td>12억</td><td>₩2,592,000</td><td>₩0</td><td><strong>₩2,592,000</strong></td><td>₩3,708,000</td><td>₩561,600</td><td>₩4,269,600</td></tr>" in r["baseTable"], True)
    check("property tax comparison row 15억", "<tr><td>15억</td><td>₩3,429,000</td><td>₩691,200</td><td><strong>₩4,120,200</strong></td><td>₩4,824,000</td><td>₩1,267,200</td><td>₩6,091,200</td></tr>" in r["baseTable"], True)
    check("property tax comparison row 20억", "<tr><td>20억</td><td>₩4,824,000</td><td>₩2,275,200</td><td><strong>₩7,099,200</strong></td><td>₩6,684,000</td><td>₩3,139,200</td><td>₩9,823,200</td></tr>" in r["baseTable"], True)
    check("property tax comparison row 25억", "<tr><td>25억</td><td>₩6,219,000</td><td>₩4,795,200</td><td><strong>₩11,014,200</strong></td><td>₩8,544,000</td><td>₩5,875,200</td><td>₩14,419,200</td></tr>" in r["baseTable"], True)
    check("property tax comparison note names the 5억 row", r["baseCnote"].endswith(" Your ₩500,000,000 is the 5억 row."), True)
    check("property tax comparison note 8억 row", r["cnote800"].endswith(" Your ₩800,000,000 is the 8억 row."), True)
    check("property tax comparison note between rows", r["cnote650"].endswith("while the ratio stays at 45%."), True)
    check("property tax comparison table unchanged after edits", r["tableAfter"], r["baseTable"])

    with open(pr_page, encoding="utf-8") as _fh:
        _raw = _fh.read()
    _m = re.search(r'<tbody id="pr-compare-body">(.*?)</tbody>', _raw, re.S)
    _static_rows = re.findall(r'<tr>.*?</tr>', _m.group(1)) if _m else []
    check("property tax static fallback matches the JS table", _static_rows, re.findall(r'<tr>.*?</tr>', r["baseTable"]))
    for _id, _key in (("pr-total", "total"), ("pr-total-sub", "sub"), ("pr-base", "base"), ("pr-ratio-used", "ratio"),
                      ("pr-rate", "rate"), ("pr-tax", "tax"), ("pr-urban", "urban"), ("pr-edu", "edu"),
                      ("pr-july", "july"), ("pr-sep", "sep"), ("pr-eff", "eff"), ("pr-note", "note")):
        _sm = re.search(r'id="' + _id + r'"[^>]*>(.*?)</', _raw, re.S)
        check("property tax static " + _id + " matches the JS default", _sm.group(1) if _sm else None, r["base"][_key])
    for _id, _key in (("pr-jb-total", "total"), ("pr-jb-total-sub", "sub"), ("pr-jb-deduct", "ded"), ("pr-jb-excess", "exc"),
                      ("pr-jb-base", "base"), ("pr-jb-rate", "rate"), ("pr-jb-gross", "gross"), ("pr-jb-ptded", "ptd"),
                      ("pr-jb-credit", "credit"), ("pr-jb-tax", "tax"), ("pr-jb-rural", "rural"),
                      ("pr-jb-split", "split"), ("pr-jb-note", "note")):
        _sm = re.search(r'id="' + _id + r'"[^>]*>(.*?)</', _raw, re.S)
        check("property tax static " + _id + " matches the JS default", _sm.group(1) if _sm else None, r["baseJb"][_key])
    _cm = re.search(r'id="pr-compare-note"[^>]*>(.*?)</', _raw, re.S)
    check("property tax static pr-compare-note matches the JS default", _cm.group(1) if _cm else None, r["baseCnote"])
    _sub = re.search(r'id="pr-compare-sub"[^>]*>(.*?)</', _raw, re.S)
    check("property tax comparison caption present", "1세대 1주택 column" in (_sub.group(1) if _sub else ""), True)

    # ---- 20. Image compressor & converter (pure helpers + page init) ----
    ic_page = os.path.join(ROOT, "image-compressor-converter", "index.html")
    ic_script = r"""
    (function () {
      var T = window.ToolDeckIC;
      var out = {};
      out.hasApi = !!T;
      out.status = __get('ic-status');
      out.qlabel = __get('ic-quality-val');
      __set('ic-quality', '40'); out.qlabel2 = __get('ic-quality-val');
      __set('ic-quality', '80');
      out.mimeJpg = T.mimeFor('photo.JPG', 'image/jpeg');
      out.mimeWebp = T.mimeFor('a.webp', '');
      out.mimeTxt = T.mimeFor('notes.txt', 'text/plain');
      out.mimeBmp = T.mimeFor('x.bmp', 'image/x-ms-bmp');
      out.fb1 = T.formatBytes(512); out.fb2 = T.formatBytes(1536); out.fb3 = T.formatBytes(345000); out.fb4 = T.formatBytes(4404019);
      out.n1 = T.outName('IMG_0001.JPG', 'webp'); out.n2 = T.outName('shot.png', 'jpeg'); out.n3 = T.outName('shot.png', 'original'); out.n4 = T.outName('noext', 'png');
      var f1 = T.fit(4000, 3000, 1920, 0); out.fit1 = [f1.w, f1.h, f1.scaled];
      var f2 = T.fit(4000, 3000, 1920, 1080); out.fit2 = [f2.w, f2.h, f2.scaled];
      var f3 = T.fit(1000, 800, 0, 0); out.fit3 = [f3.w, f3.h, f3.scaled];
      var f4 = T.fit(500, 500, 1920, 1080); out.fit4 = [f4.w, f4.h, f4.scaled];
      var f5 = T.fit(3000, 1000, 0, 500); out.fit5 = [f5.w, f5.h, f5.scaled];
      out.s1 = T.savings(4200000, 400000); out.s2 = T.savings(1000, 1500); out.s3 = T.savings(0, 10);
      out.q1 = T.quality('webp', 80); out.q2 = String(T.quality('png', 80)); out.q3 = T.quality('jpeg', 5); out.q4 = T.quality('webp', 150);
      var files = [
        { name: 'a.jpg', type: 'image/jpeg', size: 1000 },
        { name: 'b.txt', type: 'text/plain', size: 10 },
        { name: 'c.png', type: '', size: 0 },
        { name: 'd.webp', type: 'image/webp', size: 26 * 1024 * 1024 },
        { name: 'e.gif', type: 'image/gif', size: 500 }
      ];
      var v = T.validate(files, 0);
      out.vAcc = v.accepted.length; out.vRej = v.rejected.length;
      out.vR0 = v.rejected[0].reason; out.vR1 = v.rejected[1].reason; out.vR2 = v.rejected[2].reason;
      out.vLimit = T.validate(files, 19).accepted.length;
      out.crc = T.crc32(T.utf8('123456789'));
      out.helloCrc = T.crc32(T.utf8('hello'));
      var u = T.utf8('한글');
      out.uLen = u.length; out.u0 = u[0];
      var z = T.zipStore([{ name: 'a.txt', data: T.utf8('hello') }, { name: 'b.txt', data: T.utf8('world!') }]);
      out.zLen = z.length;
      out.zSig = [z[0], z[1], z[2], z[3]];
      out.zVer = z[4]; out.zFlag = z[6] + z[7] * 256;
      out.zCrc = z[14] + z[15] * 256 + z[16] * 65536 + z[17] * 16777216;
      out.zSize = z[18];
      var nm = ''; for (var i = 0; i < 5; i++) nm += String.fromCharCode(z[30 + i]); out.zName = nm;
      out.zCdSig = [z[81], z[82], z[83], z[84]];
      var e = z.length - 22; out.zEocd = [z[e], z[e + 1], z[e + 2], z[e + 3]]; out.zCount = z[e + 10];
      var z2 = T.zipStore([{ name: 'a.txt', data: T.utf8('x') }, { name: 'a.txt', data: T.utf8('y') }]);
      var nm2 = ''; for (var j = 0; j < 7; j++) nm2 += String.fromCharCode(z2[66 + j]); out.zDup = nm2;
      return out;
    })()
    """
    r = run(ic_page, ic_script)

    check("image compressor helpers exported", r["hasApi"], True)
    check("image compressor initial status", r["status"], "No images yet. Choose or drop files above.")
    check("image compressor quality label default", r["qlabel"], "80")
    check("image compressor quality label follows the slider", r["qlabel2"], "40")
    check("image compressor mime jpeg", r["mimeJpg"], "image/jpeg")
    check("image compressor mime webp from extension", r["mimeWebp"], "image/webp")
    check("image compressor mime rejects text", r["mimeTxt"], "")
    check("image compressor mime bmp alias", r["mimeBmp"], "image/bmp")
    check("image compressor bytes B", r["fb1"], "512 B")
    check("image compressor bytes small KB", r["fb2"], "1.5 KB")
    check("image compressor bytes KB", r["fb3"], "337 KB")
    check("image compressor bytes MB", r["fb4"], "4.2 MB")
    check("image compressor output name webp", r["n1"], "IMG_0001.webp")
    check("image compressor output name jpg", r["n2"], "shot.jpg")
    check("image compressor output name original", r["n3"], "shot.png")
    check("image compressor output name no extension", r["n4"], "noext.png")
    check("image compressor fit width only", r["fit1"], [1920, 1440, True])
    check("image compressor fit inside both limits", r["fit2"], [1440, 1080, True])
    check("image compressor fit no limits", r["fit3"], [1000, 800, False])
    check("image compressor fit never enlarges", r["fit4"], [500, 500, False])
    check("image compressor fit height only", r["fit5"], [1500, 500, True])
    check("image compressor savings 4.2MB to 400KB", r["s1"], 90)
    check("image compressor savings negative when bigger", r["s2"], -50)
    check("image compressor savings zero source", r["s3"], 0)
    check("image compressor quality webp 80", r["q1"], 0.8)
    check("image compressor quality ignored for png", r["q2"], "undefined")
    check("image compressor quality clamped low", r["q3"], 0.1)
    check("image compressor quality clamped high", r["q4"], 1)
    check("image compressor validate accepted", r["vAcc"], 2)
    check("image compressor validate rejected", r["vRej"], 3)
    check("image compressor reject unsupported text file", r["vR0"], "not a JPG, PNG, WEBP, GIF or BMP")
    check("image compressor reject empty", r["vR1"], "empty file")
    check("image compressor reject over 25 MB", r["vR2"], "larger than 25 MB")
    check("image compressor validate respects the 20-file limit", r["vLimit"], 1)
    check("image compressor crc32 check value", r["crc"], 0xCBF43926)
    check("image compressor utf8 korean length", r["uLen"], 6)
    check("image compressor utf8 korean first byte", r["u0"], 237)
    check("image compressor zip total length", r["zLen"], 205)
    check("image compressor zip local header signature", r["zSig"], [80, 75, 3, 4])
    check("image compressor zip version needed", r["zVer"], 20)
    check("image compressor zip utf-8 flag", r["zFlag"], 0x0800)
    check("image compressor zip crc field", r["zCrc"], r["helloCrc"])
    check("image compressor zip stored size", r["zSize"], 5)
    check("image compressor zip first name", r["zName"], "a.txt")
    check("image compressor zip central signature", r["zCdSig"], [80, 75, 1, 2])
    check("image compressor zip eocd signature", r["zEocd"], [80, 75, 5, 6])
    check("image compressor zip entry count", r["zCount"], 2)
    check("image compressor zip duplicate name renamed", r["zDup"], "a-2.txt")

    # ---- 21. UTM link builder (pure helpers + page wiring) ----
    ut_page = os.path.join(ROOT, "utm-link-builder", "index.html")
    ut_script = r"""
    (function () {
      var T = window.ToolDeckUT;
      var out = {};
      out.hasApi = !!T;
      out.initialOut = __get('ut-output');
      out.initialErr = __get('ut-errors');
      out.initialMeta = __get('ut-meta');
      var b1 = T.build({ url: 'https://example.com/store/new-year', source: 'instagram', medium: 'social', campaign: '2027-new-year-sale', content: 'story-cta' });
      out.b1 = [b1.ok, b1.url, b1.meta, b1.warnings.length, b1.params.join('|')];
      var b2 = T.build({ url: 'https://example.com/sale?ref=partner&utm_source=old&utm_medium=social#top', source: 'newsletter', medium: 'email', campaign: '2027-new-year-sale' });
      out.b2 = [b2.ok, b2.url, b2.meta];
      var b3 = T.build({ url: 'example.com/page', source: 'q', medium: 'qr', campaign: 'c1' });
      out.b3 = [b3.ok, b3.url, b3.warnings[0]];
      var b4 = T.build({ url: '' });
      out.b4 = [b4.ok, b4.error, b4.url];
      var b5 = T.build({ url: 'https://not a url' });
      out.b5 = [b5.ok, b5.error];
      var b6 = T.build({ url: 'ftp://example.com/file' });
      out.b6 = [b6.ok, b6.error];
      var b7 = T.build({ url: 'https://example.com/x', source: 'Instagram Story', medium: 'Social', campaign: 'c1' });
      out.b7 = [b7.url, b7.warnings.length, b7.warnings[0], b7.warnings[1], b7.warnings[2]];
      var b8 = T.build({ url: 'https://example.com/x', source: 'a', medium: 'email', campaign: '' });
      out.b8 = [b8.url, b8.warnings[0]];
      var b9 = T.build({ url: 'https://example.com/x?utm_source=keep&utm_medium=email' });
      out.b9 = [b9.url, b9.meta, b9.warnings[0]];
      var b10 = T.build({ url: 'https://example.com/x', source: '\uB274\uC2A4\uB808\uD130', medium: 'email', campaign: 'c1' });
      out.b10 = [b10.url, b10.warnings[0]];
      out.b11 = T.build({ url: 'https://example.com/x', source: 'a', medium: 'email', campaign: 'c1', term: 'k', content: 'ct', id: '42' }).url;
      var b12 = T.build({ url: 'https://example.com/x?utm_source_platform=sa360&utm_term=shoes', source: 'a', medium: 'email', campaign: 'c1' });
      out.b12 = [b12.url, b12.meta];
      var b13 = T.build({ url: 'https://example.com/x', source: 'a', medium: 'newsletter-ish', campaign: 'c1' });
      out.b13 = b13.warnings[0];
      out.enc = [T.enc('a b'), T.enc("!'()*"), T.enc('\uD55C\uAE00'), T.enc('a-b_c.d~')];
      out.dec = T.dec('a%20b+c');
      var bl = T.bulk('https://a.com/1\n\nhttps://b.com/2\nbad url here', { source: 'insta', medium: 'social', campaign: 'c1' });
      out.bulkLen = bl.length;
      out.bulk0 = [bl[0].ok, bl[0].url];
      out.bulk1 = [bl[1].ok, bl[1].url];
      out.bulk2 = [bl[2].ok, bl[2].error];
      __set('ut-url', 'https://example.com/p');
      out.o1 = __get('ut-output');
      out.m1 = __get('ut-meta');
      __set('ut-source', 'newsletter'); __set('ut-medium', 'email'); __set('ut-campaign', 'c1');
      out.o2 = __get('ut-output');
      out.w2 = __get('ut-warnings');
      out.m2 = __get('ut-meta');
      out.p2 = __get('ut-params');
      __set('ut-source', 'Newsletter');
      out.w3 = __get('ut-warnings');
      __set('ut-url', 'javascript:alert(1)');
      out.e4 = __get('ut-errors'); out.o4 = __get('ut-output');
      __click(document.getElementById('ut-clear').i);
      out.o5 = __get('ut-output'); out.e5 = __get('ut-errors'); out.m5 = __get('ut-meta');
      out.clearedUrl = document.getElementById('ut-url').value;
      __set('ut-source', 'insta'); __set('ut-medium', 'social'); __set('ut-campaign', 'c1');
      out.bs0 = __get('ut-bulk-status');
      __set('ut-bulk-in', 'https://a.com/1\nhttps://b.com/2');
      __click(document.getElementById('ut-bulk-btn').i);
      out.bs1 = __get('ut-bulk-status');
      out.bh = document.getElementById('ut-bulk-out').innerHTML;
      return JSON.stringify(out);
    })()
    """
    r = json.loads(run(ut_page, ut_script))

    check("utm helpers exported", r["hasApi"], True)
    check("utm initial output", r["initialOut"], "–")
    check("utm initial error", r["initialErr"], "Enter the page URL you want to track (for example https://example.com/page).")
    check("utm initial meta", r["initialMeta"], "Nothing to build yet.")
    check("utm build basic ok", r["b1"][0], True)
    check("utm build basic url", r["b1"][1], "https://example.com/store/new-year?utm_source=instagram&utm_medium=social&utm_campaign=2027-new-year-sale&utm_content=story-cta")
    check("utm build basic meta", r["b1"][2], "4 UTM parameters set")
    check("utm build basic no warnings", r["b1"][3], 0)
    check("utm build basic params", r["b1"][4], "utm_source = instagram|utm_medium = social|utm_campaign = 2027-new-year-sale|utm_content = story-cta")
    check("utm build keeps ref, replaces old utm, keeps hash", r["b2"][1], "https://example.com/sale?ref=partner&utm_source=newsletter&utm_medium=email&utm_campaign=2027-new-year-sale#top")
    check("utm build meta lists kept, replaced, hash", r["b2"][2], "3 UTM parameters set · 1 existing query parameter kept (ref) · 2 old UTM values replaced (utm_source, utm_medium) · the #top fragment stays at the end")
    check("utm build adds https", r["b3"][1], "https://example.com/page?utm_source=q&utm_medium=qr&utm_campaign=c1")
    check("utm build protocol warning", r["b3"][2], "No http:// or https:// at the start — https:// was added.")
    check("utm build empty url fails", r["b4"][0], False)
    check("utm build empty url error", r["b4"][1], "Enter the page URL you want to track (for example https://example.com/page).")
    check("utm build empty url has no link", r["b4"][2], "")
    check("utm build rejects spaces in host", r["b5"], [False, "That does not look like a web address — check for spaces or a missing domain."])
    check("utm build rejects other schemes", r["b6"], [False, "Only http:// and https:// links can carry UTM parameters."])
    check("utm build encodes space as %20", r["b7"][0], "https://example.com/x?utm_source=Instagram%20Story&utm_medium=Social&utm_campaign=c1")
    check("utm build warns uppercase, space, uppercase", r["b7"][1], 3)
    check("utm build uppercase warning", r["b7"][2], "utm_source has uppercase letters (\"Instagram Story\"). GA4 is case-sensitive — utm_source=google and utm_source=Google are two different values, so use lowercase.")
    check("utm build space warning suggests hyphen", r["b7"][3], "utm_source contains a space (utm_source=Instagram Story → utm_source=Instagram%20Story). A hyphen reads better in reports: Instagram-Story.")
    check("utm build medium uppercase warning", r["b7"][4], "utm_medium has uppercase letters (\"Social\"). GA4 is case-sensitive — utm_source=google and utm_source=Google are two different values, so use lowercase.")
    check("utm build missing campaign url", r["b8"][0], "https://example.com/x?utm_source=a&utm_medium=email")
    check("utm build missing campaign warning", r["b8"][1], "Set utm_campaign as well — Google's URL builder guidance is to set source, medium and campaign together.")
    check("utm build no fields keeps existing link", r["b9"][0], "https://example.com/x?utm_source=keep&utm_medium=email")
    check("utm build no fields meta", r["b9"][1], "2 existing UTM values kept from the link")
    check("utm build no fields warning", r["b9"][2], "No UTM values filled in yet — this is the plain link.")
    check("utm build percent-encodes Korean", r["b10"][0], "https://example.com/x?utm_source=%EB%89%B4%EC%8A%A4%EB%A0%88%ED%84%B0&utm_medium=email&utm_campaign=c1")
    check("utm build non-English warning", r["b10"][1], "utm_source has non-English characters — they are percent-encoded in the link and stay that way in reports.")
    check("utm build order source medium campaign term content id", r["b11"], "https://example.com/x?utm_source=a&utm_medium=email&utm_campaign=c1&utm_term=k&utm_content=ct&utm_id=42")
    check("utm build keeps unknown utm_ params", r["b12"][0], "https://example.com/x?utm_source=a&utm_medium=email&utm_campaign=c1&utm_term=shoes&utm_source_platform=sa360")
    check("utm build counts kept utm_ params", r["b12"][1], "3 UTM parameters set · 2 existing UTM values kept from the link")
    check("utm build unknown medium warning", r["b13"], "utm_medium=\"newsletter-ish\" is not one of the common values (cpc, email, social, referral, display …). It still works, but GA4's default channel groups may not recognise the channel.")
    check("utm enc space", r["enc"][0], "a%20b")
    check("utm enc sub-delimiters", r["enc"][1], "%21%27%28%29%2A")
    check("utm enc korean", r["enc"][2], "%ED%95%9C%EA%B8%80")
    check("utm enc leaves unreserved", r["enc"][3], "a-b_c.d~")
    check("utm dec plus and percent", r["dec"], "a b c")
    check("utm bulk skips blank lines", r["bulkLen"], 3)
    check("utm bulk first link", r["bulk0"], [True, "https://a.com/1?utm_source=insta&utm_medium=social&utm_campaign=c1"])
    check("utm bulk second link", r["bulk1"], [True, "https://b.com/2?utm_source=insta&utm_medium=social&utm_campaign=c1"])
    check("utm bulk bad line reported", r["bulk2"], [False, "That does not look like a web address — check for spaces or a missing domain."])
    check("utm dom plain link before fields", r["o1"], "https://example.com/p")
    check("utm dom plain link meta", r["m1"], "No UTM parameters yet — the plain link.")
    check("utm dom link after fields", r["o2"], "https://example.com/p?utm_source=newsletter&utm_medium=email&utm_campaign=c1")
    check("utm dom no warnings for clean values", r["w2"], "")
    check("utm dom meta after fields", r["m2"], "3 UTM parameters set")
    check("utm dom params line", r["p2"], "utm_source = newsletter · utm_medium = email · utm_campaign = c1")
    check("utm dom warning shows in the page", r["w3"], "utm_source has uppercase letters (\"Newsletter\"). GA4 is case-sensitive — utm_source=google and utm_source=Google are two different values, so use lowercase.")
    check("utm dom rejects javascript scheme", r["e4"], "Only http:// and https:// links can carry UTM parameters.")
    check("utm dom shows dash for bad url", r["o4"], "–")
    check("utm dom clear resets output", r["o5"], "–")
    check("utm dom clear resets url field", r["clearedUrl"], "")
    check("utm dom clear shows the initial error", r["e5"], "Enter the page URL you want to track (for example https://example.com/page).")
    check("utm dom clear resets meta", r["m5"], "Nothing to build yet.")
    check("utm dom bulk initial status", r["bs0"], "No page URLs yet — paste one URL per line.")
    check("utm dom bulk status", r["bs1"], "2 links built.")
    check("utm dom bulk renders links", "utm_source=insta&amp;utm_medium=social&amp;utm_campaign=c1" in r["bh"], True)
    check("utm dom bulk renders one row per line", r["bh"].count("ut-bulk-row"), 2)

    # ---- 22. JSON formatter, validator & diff (pure helpers + page wiring) ----
    jf_page = os.path.join(ROOT, "json-formatter-validator", "index.html")
    jf_script = r"""
    (function () {
      var T = window.ToolDeckJF;
      var out = {};
      out.hasApi = !!T;
      function pe(s) { var r = T.parse(s); return r.ok ? ["OK", T.minify(r.value)] : [r.line, r.column, r.error]; }
      var p1 = T.parse('{"b":1,"a":[true,null,"x"]}');
      out.p1 = [p1.ok, p1.dups.length, T.minify(p1.value)];
      out.fmt2 = T.format(p1.value, "2", false);
      out.fmtTab = T.format(p1.value, "tab", false);
      out.fmtSort = T.format(p1.value, "2", true);
      out.fmt4 = T.format(p1.value, 4, false);
      out.sum1 = T.summary(p1.value);
      out.trailingObj = pe('{"a": 1,}');
      out.trailingArr = pe('[1, 2,]');
      out.single = pe("{'a': 1}");
      out.unquoted = pe('{name: "a"}');
      out.comment = pe('{"a": 1 // hi\n}');
      out.missingComma = pe('{"a": 1 "b": 2}');
      out.badEscape = pe('{"p": "C:\\Users"}');
      out.rawNewline = pe('{"a": "line1\nline2"}');
      out.leadingZero = pe('{"a": 01}');
      out.plus = pe('{"a": +5}');
      out.nan = pe('{"a": NaN}');
      out.trailingText = pe('{"a":1}}');
      out.twoDocs = pe('{"a":1}{"b":2}');
      out.empty = pe('');
      out.wsOnly = pe('   \n  ');
      out.unterminated = pe('{"a": "abc');
      out.unterminatedObj = pe('{"a": 1');
      out.unterminatedArr = pe('[1, 2');
      out.colon = pe('{"a" 1}');
      var bomR = T.parse('\uFEFF{"a":1}');
      out.bom = [bomR.ok, bomR.bom];
      var deepText = '';
      for (var di = 0; di < 205; di++) deepText += '[';
      var deepR = T.parse(deepText);
      out.deep = [deepR.ok, deepR.error];
      var dupR = T.parse('{"x":1,"x":2}');
      out.dup = [T.minify(dupR.value), dupR.dups[0].key, dupR.dups[0].line, dupR.dups[0].column];
      var protoR = T.parse('{"__proto__": {"a": 1}, "b": 2}');
      out.proto = [protoR.ok, T.minify(protoR.value)];
      var numR = T.parse('{"a":1.0,"b":1e2,"c":-0,"d":9007199254740993}');
      out.nums = T.minify(numR.value);
      out.sumArr = T.summary([1, 2, 3]);
      out.sumPrim = T.summary(5);
      out.sumEmpty = T.summary({});
      out.sumStr = T.summary('hi');
      var e1 = T.parse('{\n  "a": 1,\n}');
      out.e1 = [e1.line, e1.column, e1.position];
      out.excerpt1 = T.excerpt('{\n  "a": 1,\n}', e1.line, e1.column);
      out.esc = [T.esc('He said "hi"\nline2'), T.esc('a\\b\tc')];
      var u1 = T.unesc('He said \\"hi\\"\\nline2');
      out.unesc1 = [u1.text, u1.count, u1.bad.length, u1.quoted];
      var u2 = T.unesc('"a\\nb"');
      out.unesc2 = [u2.text, u2.count, u2.quoted];
      var u3 = T.unesc('\\uD55C\\uAE00 \\x \\q \\u12');
      out.unesc3 = [u3.text, u3.count, u3.bad];
      var A = T.parse('{"plan":"starter","seats":3,"price":9,"features":["a","b"],"old":true}').value;
      var B = T.parse('{"plan":"starter","seats":5,"price":9,"currency":"USD","features":["a","b","c"]}').value;
      var df = T.diff(A, B);
      out.diffCounts = [df.total, df.added, df.removed, df.changed, df.overflow];
      out.diffRows = df.changes.map(function (c) { return c.kind + ' ' + c.path; });
      out.diffVal = [df.changes[0].fromText, df.changes[0].toText];
      out.diffText = T.diffText(df);
      out.sameText = T.diffText(T.diff(A, A));
      var ty = T.diff({ v: 1 }, { v: '1' });
      out.typeChange = [ty.total, ty.changed, ty.changes[0].typeChanged, ty.changes[0].fromType, ty.changes[0].toType, ty.changes[0].fromText, ty.changes[0].toText];
      var nm = T.diff({ 'a b': 1, k: { n: 1 } }, { 'a b': 2, k: { n: 2 } });
      out.paths = nm.changes.map(function (c) { return c.path; });
      out.child = [T.childPath('$', 'seat'), T.childPath('$', 'unit price'), T.childPath('$.a', 'b_c')];
      /* ---- page wiring ---- */
      out.initStatus = __get('jf-status');
      out.initOut = document.getElementById('jf-out').value;
      out.initMeta = __get('jf-meta');
      out.initPanel = __getClass('jf-panel-diff');
      __set('jf-in', '{"b":2,"a":1}');
      __click(document.getElementById('jf-format').i);
      out.fmtOut = document.getElementById('jf-out').value;
      out.fmtStatus = __get('jf-status');
      out.fmtMeta = __get('jf-meta');
      document.getElementById('jf-indent').value = '4';
      __click(document.getElementById('jf-format').i);
      out.fmt4Out = document.getElementById('jf-out').value;
      out.fmt4Meta = __get('jf-meta');
      document.getElementById('jf-sort').value = 'on';
      __click(document.getElementById('jf-format').i);
      out.sortOut = document.getElementById('jf-out').value;
      __click(document.getElementById('jf-minify').i);
      out.minOut = document.getElementById('jf-out').value;
      out.minStatus = __get('jf-status');
      out.minMeta = __get('jf-meta');
      __click(document.getElementById('jf-validate').i);
      out.valStatus = __get('jf-status');
      out.valMeta = __get('jf-meta');
      __set('jf-in', '{"a":1,}');
      __click(document.getElementById('jf-format').i);
      out.errStatus = __get('jf-status');
      out.errOut = document.getElementById('jf-out').value;
      out.errPre = __get('jf-err');
      out.errMeta = __get('jf-meta');
      __click(document.getElementById('jf-validate').i);
      out.verrStatus = __get('jf-status');
      __set('jf-in', 'a"b\nc');
      __click(document.getElementById('jf-escape').i);
      out.escOut = document.getElementById('jf-out').value;
      out.escStatus = __get('jf-status');
      out.escMeta = __get('jf-meta');
      __set('jf-in', 'a\\nb');
      __click(document.getElementById('jf-unescape').i);
      out.uneOut = document.getElementById('jf-out').value;
      out.uneStatus = __get('jf-status');
      __set('jf-in', 'x\\q y');
      __click(document.getElementById('jf-unescape').i);
      out.uneBadStatus = __get('jf-status');
      document.getElementById('jf-indent').value = '2';
      document.getElementById('jf-sort').value = 'off';
      __click(document.getElementById('jf-sample').i);
      out.sampleStatus = __get('jf-status');
      out.sampleHead = document.getElementById('jf-out').value.slice(0, 26);
      __set('jf-in', '{"x":1,"x":2}');
      __click(document.getElementById('jf-format').i);
      out.dupMeta = __get('jf-meta');
      out.dupOut = document.getElementById('jf-out').value;
      __click(document.getElementById('jf-tab-diff').i);
      out.tabDiff = [__getClass('jf-panel-diff'), __getClass('jf-panel-format'), document.getElementById('jf-tab-diff').className, document.getElementById('jf-tab-format').className, document.getElementById('jf-tab-diff').getAttribute('aria-selected')];
      out.diffInitial = __get('jf-diff-summary');
      __set('jf-a', '{"plan":"starter","seats":3,"price":9,"features":["a","b"]}');
      __set('jf-b', '{"plan":"starter","seats":5,"price":9,"currency":"USD","features":["a","b","c"]}');
      __click(document.getElementById('jf-diff-btn').i);
      out.diffSummary = __get('jf-diff-summary');
      out.diffHtml = document.getElementById('jf-diff-out').innerHTML;
      out.diffRowCount = out.diffHtml.split('jf-diff-row jf-diff-row--').length - 1;
      __click(document.getElementById('jf-swap').i);
      out.swapA = document.getElementById('jf-a').value;
      out.swapSum = __get('jf-diff-summary');
      __set('jf-a', '{"a":1,}');
      __click(document.getElementById('jf-diff-btn').i);
      out.diffBad = __get('jf-diff-summary');
      out.diffBadHtml = document.getElementById('jf-diff-out').innerHTML;
      __set('jf-a', '{"z":1}');
      __set('jf-b', '{"z":1}');
      __click(document.getElementById('jf-diff-btn').i);
      out.diffSame = __get('jf-diff-summary');
      __click(document.getElementById('jf-tab-format').i);
      out.tabBack = [__getClass('jf-panel-diff'), __getClass('jf-panel-format')];
      return JSON.stringify(out);
    })()
    """
    r = json.loads(run(jf_page, jf_script))

    check("json helpers exported", r["hasApi"], True)
    check("json parse ok and minify round-trips", r["p1"], [True, 0, '{"b":1,"a":[true,null,"x"]}'])
    check("json format 2 spaces", r["fmt2"], '{\n  "b": 1,\n  "a": [\n    true,\n    null,\n    "x"\n  ]\n}')
    check("json format tab", r["fmtTab"], '{\n\t"b": 1,\n\t"a": [\n\t\ttrue,\n\t\tnull,\n\t\t"x"\n\t]\n}')
    check("json format sorted sorts nested keys too", r["fmtSort"], '{\n  "a": [\n    true,\n    null,\n    "x"\n  ],\n  "b": 1\n}')
    check("json format 4 spaces number indent", r["fmt4"], '{\n    "b": 1,\n    "a": [\n        true,\n        null,\n        "x"\n    ]\n}')
    check("json summary counts keys arrays values depth", r["sum1"], "Object with 2 keys · 1 array · 4 values · depth 2")
    check("json trailing comma in object", r["trailingObj"], [1, 9, 'Trailing comma before "}" — JSON does not allow a comma after the last property.'])
    check("json trailing comma in array", r["trailingArr"], [1, 7, 'Trailing comma before "]" — JSON does not allow a comma after the last item.'])
    check("json single quoted key", r["single"], [1, 2, 'Expected a double-quoted property name, found "\'" — JSON keys must be wrapped in double quotes.'])
    check("json unquoted key", r["unquoted"], [1, 2, 'Expected a double-quoted property name, found "n" — JSON keys must be wrapped in double quotes.'])
    check("json comment after value names the comment", r["comment"], [1, 9, 'Expected a comma or "}" after the property value, found "/" — JSON does not allow comments.'])
    check("json missing comma", r["missingComma"], [1, 9, 'Expected a comma or "}" after the property value, found """.'])
    check("json invalid escape", r["badEscape"], [1, 10, r'Invalid escape \U in a string — only \" \\ \/ \b \f \n \r \t and \uXXXX are allowed.'])
    check("json raw line break in string", r["rawNewline"], [1, 13, 'A line break inside a string — write \\n instead of pressing Enter.'])
    check("json leading zero", r["leadingZero"], [1, 7, 'Invalid number — a leading zero is not allowed (write 0.5, not 00.5).'])
    check("json plus sign number", r["plus"], [1, 7, 'Invalid number — a JSON number does not start with "+".'])
    check("json NaN rejected", r["nan"], [1, 7, 'Unexpected character "N" — a JSON value is an object, an array, a string, a number, true, false or null (all lowercase).'])
    check("json trailing text after value", r["trailingText"], [1, 8, 'Unexpected text after the JSON value: "}" — a JSON document holds exactly one value (check for a semicolon, a stray comma or a second document).'])
    check("json two documents rejected", r["twoDocs"], [1, 8, 'Unexpected text after the JSON value: "{"b":2}" — a JSON document holds exactly one value (check for a semicolon, a stray comma or a second document).'])
    check("json empty input message", r["empty"], [1, 1, 'The input is empty — paste or type JSON to format or validate.'])
    check("json whitespace-only input message", r["wsOnly"], [1, 1, 'The input is empty — paste or type JSON to format or validate.'])
    check("json unterminated string", r["unterminated"], [1, 11, 'Unterminated string — a closing double quote is missing.'])
    check("json unterminated object", r["unterminatedObj"], [1, 8, 'Unexpected end of input — a closing "}" is missing.'])
    check("json unterminated array", r["unterminatedArr"], [1, 6, 'Unexpected end of input — a closing "]" is missing.'])
    check("json missing colon", r["colon"], [1, 6, 'Expected a colon after the property name "a", found "1".'])
    check("json byte-order mark is ignored and flagged", r["bom"], [True, True])
    check("json nesting limit at 200 levels", r["deep"], [False, "Nesting is too deep — more than 200 levels of brackets."])
    check("json duplicate key keeps the last value", r["dup"], ['{"x":2}', "x", 1, 8])
    check("json __proto__ key stays an ordinary key", r["proto"], [True, '{"__proto__":{"a":1},"b":2}'])
    check("json numbers are normalised like JSON.stringify", r["nums"], '{"a":1,"b":100,"c":0,"d":9007199254740992}')
    check("json summary of an array", r["sumArr"], "Array with 3 items · 1 array · 3 values")
    check("json summary of a number", r["sumPrim"], "A single number · 1 value")
    check("json summary of an empty object", r["sumEmpty"], "Object with 0 keys")
    check("json summary of a string", r["sumStr"], "A single string · 1 value")
    check("json error line 3 column 1 position 12", r["e1"], [3, 1, 12])
    check("json excerpt shows the line and a caret", r["excerpt1"], 'line 3, column 1\n}\n^')
    check("json escape quotes and newline", r["esc"][0], 'He said \\"hi\\"\\nline2')
    check("json escape backslash and tab", r["esc"][1], 'a\\\\b\\tc')
    check("json unescape three sequences", r["unesc1"], ['He said "hi"\nline2', 3, 0, False])
    check("json unescape unwraps a quoted string", r["unesc2"], ['a\nb', 1, True])
    check("json unescape counts \\u codes and lists bad escapes", r["unesc3"], ['한글 \\x \\q \\u12', 2, ['\\x', '\\q', '\\u12']])
    check("json diff counts", r["diffCounts"], [4, 2, 1, 1, False])
    check("json diff reports paths in order", r["diffRows"], ['changed $.seats', 'added $.features[2]', 'removed $.old', 'added $.currency'])
    check("json diff shows old and new values", r["diffVal"], ["3", "5"])
    check("json diff summary text", r["diffText"], "4 differences — 2 added, 1 removed, 1 changed.")
    check("json diff identical documents", r["sameText"], "No differences — the two documents are equal.")
    check("json diff flags a type change", r["typeChange"], [1, 1, True, "number", "string", "1", '"1"'])
    check("json diff path for a key with a space and a nested key", r["paths"], ['$["a b"]', '$.k.n'])
    check("json child path forms", r["child"], ['$.seat', '$["unit price"]', '$.a.b_c'])
    check("json page initial status", r["initStatus"], "Paste JSON above and choose Format, Minify or Validate.")
    check("json page initial output empty", r["initOut"], "")
    check("json page initial meta empty", r["initMeta"], "")
    check("json page diff panel starts hidden", r["initPanel"], "jf-hidden")
    check("json page format output", r["fmtOut"], '{\n  "b": 2,\n  "a": 1\n}')
    check("json page format status", r["fmtStatus"], "Valid JSON — formatted.")
    check("json page format meta", r["fmtMeta"], "Object with 2 keys · 2 values · 13 → 22 characters (+69%)")
    check("json page 4-space indent output", r["fmt4Out"], '{\n    "b": 2,\n    "a": 1\n}')
    check("json page 4-space indent meta", r["fmt4Meta"], "Object with 2 keys · 2 values · 13 → 26 characters (+100%)")
    check("json page sorted output", r["sortOut"], '{\n    "a": 1,\n    "b": 2\n}')
    check("json page minify output sorted", r["minOut"], '{"a":1,"b":2}')
    check("json page minify status", r["minStatus"], "Valid JSON — minified.")
    check("json page minify meta", r["minMeta"], "Object with 2 keys · 2 values · 13 → 13 characters (0%)")
    check("json page validate status", r["valStatus"], "Valid JSON.")
    check("json page validate meta", r["valMeta"], "Object with 2 keys · 2 values · 13 characters")
    check("json page error status has line and column", r["errStatus"], 'Format · Invalid JSON · line 1, column 8 — Trailing comma before "}" — JSON does not allow a comma after the last property.')
    check("json page error clears the output", r["errOut"], "")
    check("json page error excerpt with caret", r["errPre"], 'line 1, column 8\n{"a":1,}\n       ^')
    check("json page error meta", r["errMeta"], "The output was cleared — fix the spot marked above and try again.")
    check("json page validate-route error prefixes Validate", r["verrStatus"], 'Validate · Invalid JSON · line 1, column 8 — Trailing comma before "}" — JSON does not allow a comma after the last property.')
    check("json page escape output", r["escOut"], 'a\\"b\\nc')
    check("json page escape status", r["escStatus"], "Escaped as JSON string content — paste it inside a pair of double quotes in your JSON.")
    check("json page escape meta", r["escMeta"], "5 → 7 characters (+40%) · the surrounding quotes are not included")
    check("json page unescape output", r["uneOut"], "a\nb")
    check("json page unescape status", r["uneStatus"], "Unescaped — 1 escape sequence decoded.")
    check("json page unescape lists a bad escape", r["uneBadStatus"], "Unescaped — 0 escape sequences decoded. 1 sequence was left as written (\\q) — not valid JSON escapes.")
    check("json page sample loads formatted JSON", r["sampleStatus"], "Valid JSON — formatted.")
    check("json page sample starts with the order object", r["sampleHead"], '{\n  "order": {\n    "id": 1')
    check("json page duplicate key warning in meta", r["dupMeta"], 'Object with 1 key · 1 value · 13 → 12 characters (-8%) · Duplicate key "x" at line 1, column 8 — the later value replaces the earlier one.')
    check("json page duplicate key keeps the last value", r["dupOut"], '{\n  "x": 2\n}')
    check("json page tab switch shows diff panel", r["tabDiff"], ["", "jf-hidden", "jf-tab is-active", "jf-tab", "true"])
    check("json page diff initial summary", r["diffInitial"], "Paste two documents above and choose Compare A and B.")
    check("json page diff summary", r["diffSummary"], "3 differences — 2 added, 1 changed.")
    check("json page diff renders three rows", r["diffRowCount"], 3)
    check("json page diff row markup for a change", r["diffHtml"], '<div class="jf-diff-row jf-diff-row--changed"><span class="jf-badge">~ changed</span> <code class="jf-path">$.seats</code> <code>3</code> → <code>5</code></div><div class="jf-diff-row jf-diff-row--added"><span class="jf-badge">+ added</span> <code class="jf-path">$.features[2]</code> <code>&quot;c&quot;</code></div><div class="jf-diff-row jf-diff-row--added"><span class="jf-badge">+ added</span> <code class="jf-path">$.currency</code> <code>&quot;USD&quot;</code></div>')
    check("json page swap exchanges A and B", r["swapA"], '{"plan":"starter","seats":5,"price":9,"currency":"USD","features":["a","b","c"]}')
    check("json page swap reverses the diff", r["swapSum"], "3 differences — 2 removed, 1 changed.")
    check("json page diff explains invalid A", r["diffBad"], 'A is not valid JSON.\nline 1, column 8\n{"a":1,}\n       ^\nTrailing comma before "}" — JSON does not allow a comma after the last property.')
    check("json page diff clears rows on an error", r["diffBadHtml"], "")
    check("json page diff identical", r["diffSame"], "No differences — the two documents are equal.")
    check("json page tab switch back hides diff panel", r["tabBack"], ["jf-hidden", ""])

    print()
    if failures:
        print(f"{len(failures)} failure(s)")
        return 1
    print("All calculator checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
