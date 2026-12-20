/* MarginLens — seller margin & VAT calculator (standalone, no dependencies).
 * Runs on the MarginLens page only; the Chrome side panel bundles its own copy. */
(function () {
  "use strict";

  function $(id) { return document.getElementById(id); }

  function num(el, fallback) {
    if (!el) return fallback;
    var v = parseFloat(String(el.value).replace(/[^0-9.\-]/g, ""));
    return isNaN(v) || !isFinite(v) ? fallback : v;
  }

  function won(v) {
    if (!isFinite(v)) return "–";
    var neg = v < 0;
    return (neg ? "−₩" : "₩") + Math.round(Math.abs(v)).toLocaleString("en-US");
  }

  function pct(v, digits) {
    if (!isFinite(v)) return "–";
    return v.toFixed(typeof digits === "number" ? digits : 1) + "%";
  }

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }

  var ml = $("ml-calc");
  if (!ml) return;

  var STORE_KEY = "marginlens.inputs.v1";
  var FIELD_IDS = ["ml-price", "ml-cogs", "ml-shipping", "ml-fee", "ml-ad", "ml-vat", "ml-orders", "ml-target"];
  var DEFAULTS = {
    "ml-price": "29900", "ml-cogs": "9000", "ml-shipping": "3000", "ml-fee": "10",
    "ml-ad": "0", "ml-vat": "10", "ml-orders": "100", "ml-target": "30"
  };

  function currentMode() {
    var el = document.querySelector('input[name="ml-mode"]:checked');
    return el ? el.value : "price";
  }

  function saveState() {
    try {
      if (typeof localStorage === "undefined" || !localStorage) return;
      var data = { mode: currentMode() };
      for (var i = 0; i < FIELD_IDS.length; i++) {
        var el = $(FIELD_IDS[i]);
        if (el) data[FIELD_IDS[i]] = el.value;
      }
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch (e) { /* storage blocked: the calculator still works */ }
  }

  function restoreState() {
    try {
      if (typeof localStorage === "undefined" || !localStorage) return;
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!data) return;
      for (var i = 0; i < FIELD_IDS.length; i++) {
        var key = FIELD_IDS[i];
        if (typeof data[key] === "string" && data[key] !== "") {
          var el = $(key);
          if (el) el.value = data[key];
        }
      }
      if (data.mode === "target" || data.mode === "price") {
        var on = $(data.mode === "target" ? "ml-mode-target" : "ml-mode-price");
        var off = $(data.mode === "target" ? "ml-mode-price" : "ml-mode-target");
        if (on) on.checked = true;
        if (off) off.checked = false;
      }
    } catch (e) { /* corrupt or blocked storage: keep the page defaults */ }
  }

  function update() {
    var vatPct = Math.min(50, Math.max(0, num($("ml-vat"), 10)));
    var feePct = Math.min(100, Math.max(0, num($("ml-fee"), 0)));
    var adPct = Math.min(100, Math.max(0, num($("ml-ad"), 0)));
    var cogs = Math.max(0, num($("ml-cogs"), 0));
    var shipping = Math.max(0, num($("ml-shipping"), 0));
    var orders = Math.max(0, num($("ml-orders"), 0));
    var target = Math.min(90, Math.max(0, num($("ml-target"), 30)));
    var mode = currentMode();

    var vatRate = vatPct / 100;
    var pctRate = (feePct + adPct) / 100;
    var fixed = cogs + shipping;
    var price = Math.max(0, num($("ml-price"), 0));

    /* Target-margin price: P = C / ((1 - m)/(1 + r) - f - a), rounded up to 100 won. */
    var priceForTarget = function (marginPct, fee) {
      var denom = (1 - marginPct / 100) / (1 + vatRate) - (fee + adPct) / 100;
      if (denom <= 0) return 0;
      return Math.ceil(fixed / denom / 100) * 100;
    };

    var labelEl = $("ml-result-label");
    var resultEl = $("ml-result");
    var subEl = $("ml-result-sub");

    if (mode === "target") {
      price = priceForTarget(target, feePct);
      if (labelEl) labelEl.textContent = "목표 판매가 (부가세 포함)";
      if (subEl) subEl.textContent = "순매출의 " + pct(target, 0) + "를 마진으로 남기는 판매가";
    } else {
      if (labelEl) labelEl.textContent = "주문당 수익";
      if (subEl) subEl.textContent = "부가세·수수료·광고비·원가·배송비를 빼고 남은 돈";
    }

    var vat = price * vatRate / (1 + vatRate);
    var net = price - vat;
    var fee = price * feePct / 100;
    var ad = price * adPct / 100;
    var profit = net - fee - ad - fixed;
    var margin = net > 0 ? (profit / net) * 100 : 0;
    var markup = cogs > 0 ? (profit / cogs) * 100 : 0;
    var breakEven = 0;
    var beDenom = 1 / (1 + vatRate) - pctRate;
    if (beDenom > 0) breakEven = fixed / beDenom;

    var loss = profit < 0;
    if (resultEl) {
      if (mode === "target") {
        resultEl.textContent = price > 0 ? won(price) : "계산 불가";
      } else {
        resultEl.textContent = won(profit);
      }
      resultEl.className = "value" + (loss ? " is-loss" : "");
    }

    setText("ml-vat-out", won(vat));
    setText("ml-net", won(net));
    setText("ml-fee-out", won(fee));
    setText("ml-ad-out", won(ad));
    setText("ml-costs-out", won(fixed));
    setText("ml-margin", net > 0 ? pct(margin) : "–");
    setText("ml-markup", cogs > 0 ? pct(markup) : "–");
    setText("ml-breakeven", breakEven > 0 ? won(breakEven) : "–");
    setText("ml-monthly-profit", won(profit * orders));
    setText("ml-monthly-revenue", won(price * orders));

    var marginEl = $("ml-margin");
    if (marginEl) {
      marginEl.className = "v" + (loss ? " is-loss" : margin < 15 ? " is-warn" : margin >= 20 ? " is-ok" : "");
    }
    var markupEl = $("ml-markup");
    if (markupEl) markupEl.className = "v" + (loss ? " is-loss" : "");

    /* Commission comparison table: 0 / 5 / 10 / 15 / 20% */
    var rates = [0, 5, 10, 15, 20];
    var tableBody = $("ml-table-body");
    if (tableBody) {
      var rows = "";
      for (var i = 0; i < rates.length; i++) {
        var r = rates[i];
        if (mode === "target") {
          var p = priceForTarget(target, r);
          var pv = p * vatRate / (1 + vatRate);
          var pNet = p - pv;
          var pProfit = pNet - p * (r + adPct) / 100 - fixed;
          rows += "<tr><td>" + r + "%</td><td>" + (p > 0 ? won(p) : "–") + "</td><td>" +
            (pNet > 0 && p > 0 ? pct((pProfit / pNet) * 100) : "–") + "</td></tr>";
        } else {
          var feeR = price * r / 100;
          var profitR = net - feeR - ad - fixed;
          rows += "<tr><td>" + r + "%</td><td>" + won(profitR) + "</td><td>" +
            (net > 0 ? pct((profitR / net) * 100) : "–") + "</td></tr>";
        }
      }
      tableBody.innerHTML = rows;
    }
    var tableHead = $("ml-table-head");
    if (tableHead) {
      tableHead.innerHTML = mode === "target"
        ? "<tr><th>수수료</th><th>목표 판매가</th><th>마진율</th></tr>"
        : "<tr><th>수수료</th><th>주문당 수익</th><th>마진율</th></tr>";
    }

    var note = $("ml-note");
    if (note) {
      var warn = false;
      if (mode === "target" && price <= 0) {
        note.textContent = "이 조건에서는 어떤 판매가도 목표 마진을 만들지 못해요. 수수료·광고 비율이 너무 높으니 판매 채널이나 원가를 먼저 바꿔 보세요.";
        warn = true;
      } else if (loss) {
        note.textContent = "이 가격이면 주문당 " + won(-profit) + " 손해예요. 주문이 늘수록 손해도 커지니 가격을 올리거나 원가를 낮춰야 해요.";
        warn = true;
      } else if (margin < 15) {
        note.textContent = "마진이 순매출의 15% 미만이에요. 반품·포장·결제 수수료·내 시간을 감당하기 어려우니 할인 전에 손익분기 판매가를 먼저 확인하세요.";
        warn = true;
      } else if (feePct + adPct > 25) {
        note.textContent = "수수료와 광고비를 합치면 판매가의 4분의 1이 넘어요. 틀린 건 아니지만 원가가 낮아야 성립하는 구조예요.";
      } else {
        note.textContent = "모든 숫자는 위 입력값에 따라 바로 바뀝니다. 수수료를 1%p 올려 보면 주문당 수익이 얼마나 줄어드는지 확인해 보세요.";
      }
      note.className = "note" + (warn ? " note--accent" : "");
    }

    var priceField = $("ml-price-field");
    if (priceField) priceField.style.display = mode === "target" ? "none" : "";
    var targetField = $("ml-target-field");
    if (targetField) targetField.style.display = mode === "target" ? "" : "none";
  }

  var run = function () { update(); saveState(); };
  for (var f = 0; f < FIELD_IDS.length; f++) {
    var el = $(FIELD_IDS[f]);
    if (!el) continue;
    el.addEventListener("input", run);
    el.addEventListener("change", run);
  }
  var modes = document.querySelectorAll('input[name="ml-mode"]');
  for (var m = 0; m < modes.length; m++) {
    modes[m].addEventListener("change", run);
  }

  var resetBtn = $("ml-reset");
  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      for (var i = 0; i < FIELD_IDS.length; i++) {
        var field = $(FIELD_IDS[i]);
        if (field) field.value = DEFAULTS[FIELD_IDS[i]];
      }
      var pm = $("ml-mode-price");
      var tm = $("ml-mode-target");
      if (pm) pm.checked = true;
      if (tm) tm.checked = false;
      run();
    });
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    } catch (e) { /* clipboard unavailable */ }
  }

  var copyBtn = $("ml-bm-copy");
  var codeEl = $("ml-bm-code");
  if (copyBtn && codeEl) {
    copyBtn.addEventListener("click", function () {
      var text = codeEl.textContent;
      var original = copyBtn.textContent;
      var done = function () {
        copyBtn.textContent = "복사됨 ✓";
        setTimeout(function () { copyBtn.textContent = original; }, 1600);
      };
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
      } else {
        fallbackCopy(text);
        done();
      }
    });
  }

  restoreState();
  update();
})();
