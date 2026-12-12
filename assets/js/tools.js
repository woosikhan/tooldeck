/* ToolDeck calculators — vanilla JS, no dependencies.
 * Each block runs only when its markup exists on the page. */
(function () {
  "use strict";

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }

  function num(el, fallback) {
    if (!el) return fallback;
    var v = parseFloat(String(el.value).replace(/[^0-9.\-]/g, ""));
    return isNaN(v) || !isFinite(v) ? fallback : v;
  }

  function money(v, digits) {
    if (!isFinite(v)) return "–";
    var d = typeof digits === "number" ? digits : 0;
    return "$" + v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function int(v) {
    if (!isFinite(v)) return "–";
    return Math.round(v).toLocaleString("en-US");
  }

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }

  function onInput(ids, fn) {
    var run = function () { fn(); };
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (!el) continue;
      el.addEventListener("input", run);
      el.addEventListener("change", run);
    }
    fn();
  }

  /* ---------- 1. YouTube / AdSense RPM earnings ---------- */
  var yt = $("yt-calc");
  if (yt) {
    var ytUpdate = function () {
      var views = Math.max(0, num($("yt-views"), 0));
      var rpm = Math.max(0, num($("yt-rpm"), 0));
      var target = Math.max(0, num($("yt-target"), 0));

      var monthly = (views / 1000) * rpm;
      var daily = monthly / 30.4;
      var yearly = monthly * 12;
      var perView = views > 0 ? monthly / views : 0;

      setText("yt-monthly", money(monthly, 2));
      setText("yt-daily", money(daily, 2));
      setText("yt-yearly", money(yearly, 0));
      setText("yt-per-view", money(perView, 5));
      setText("yt-per-1k", money(rpm, 2));

      var needViews = rpm > 0 ? (target / rpm) * 1000 : 0;
      setText("yt-views-needed", rpm > 0 ? int(needViews) : "–");
      setText("yt-views-day", rpm > 0 ? int(needViews / 30.4) : "–");

      var note = $("yt-note");
      if (note) {
        if (rpm > 25) {
          note.textContent = "An RPM above $25 is unrealistically high for most channels — double-check the figure.";
        } else if (views > 0 && views < 1000) {
          note.textContent = "Under 1,000 monthly views the estimate is very sensitive to rounding; treat it as a rough guide.";
        } else {
          note.textContent = "Estimates only. Actual YouTube income depends on audience country, niche, ad formats, season and the Shorts/long-form mix.";
        }
      }
    };
    onInput(["yt-views", "yt-rpm", "yt-target"], ytUpdate);

    var ytPresets = yt.querySelectorAll("[data-rpm]");
    for (var p = 0; p < ytPresets.length; p++) {
      ytPresets[p].addEventListener("click", function (e) {
        e.preventDefault();
        var input = $("yt-rpm");
        if (!input) return;
        input.value = this.getAttribute("data-rpm");
        ytUpdate();
      });
    }
  }

  /* ---------- 2. Freelance hourly rate ---------- */
  var fr = $("fr-calc");
  if (fr) {
    var frUpdate = function () {
      var takeHome = Math.max(0, num($("fr-income"), 0));
      var expenses = Math.max(0, num($("fr-expenses"), 0));
      var taxPct = Math.min(95, Math.max(0, num($("fr-tax"), 0)));
      var hoursWeek = Math.max(0.5, num($("fr-hours"), 1));
      var weeks = Math.min(52, Math.max(1, num($("fr-weeks"), 48)));

      var taxRate = taxPct / 100;
      var revenue = (takeHome + expenses) / (1 - taxRate);
      var billableYear = hoursWeek * weeks;
      var rate = billableYear > 0 ? revenue / billableYear : 0;

      setText("fr-rate", money(rate, 0) + " / hr");
      setText("fr-revenue", money(revenue, 0));
      setText("fr-expenses-out", money(expenses, 0));
      setText("fr-tax-out", money(revenue * taxRate, 0));
      setText("fr-hours-year", int(billableYear) + " h");
      setText("fr-day", money(rate * 8, 0));
      setText("fr-week", money(rate * hoursWeek, 0));
      setText("fr-month", money(revenue / 12, 0));
      setText("fr-break-even", money(billableYear > 0 ? (expenses / (1 - taxRate)) / billableYear : 0, 0));

      var util = $("fr-util");
      if (util) {
        var utilPct = (hoursWeek / 40) * 100;
        util.textContent = Math.round(utilPct) + "% of a 40-hour week is billable";
      }
      var note = $("fr-note");
      if (note) {
        if (hoursWeek > 30) {
          note.textContent = "Above 30 billable hours a week, admin, sales and holidays usually get squeezed out. Many freelancers plan for 20–25.";
        } else if (taxPct < 10) {
          note.textContent = "A tax rate under 10% rarely covers income tax plus self-employment and pension contributions. Check your country's rate.";
        } else {
          note.textContent = "This is the floor rate: every unbillable hour, discount and late payment comes out of it, so quote above it.";
        }
      }
    };
    onInput(["fr-income", "fr-expenses", "fr-tax", "fr-hours", "fr-weeks"], frUpdate);
  }

  /* ---------- 3. Korea jeonse / monthly rent converter ---------- */
  var kr = $("kr-calc");
  if (kr) {
    /* Values are entered in 만원 (10,000 KRW) units. */
    function formatKRW(manwon) {
      if (!isFinite(manwon)) return "–";
      var won = Math.round(manwon * 10000);
      var comma = won.toLocaleString("en-US");
      var eok = Math.floor(won / 100000000);
      var man = Math.floor((won % 100000000) / 10000);
      var rem = won % 10000;
      if (rem !== 0 || (eok === 0 && man === 0)) return "₩" + comma;
      var short = "";
      if (eok > 0) short += eok + "억";
      if (man > 0 || eok === 0) short += (eok > 0 ? " " : "") + man.toLocaleString("en-US") + "만";
      return "₩" + comma + " (" + short + ")";
    }

    var krUpdate = function () {
      var jeonse = Math.max(0, num($("kr-jeonse"), 0));
      var deposit = Math.max(0, num($("kr-deposit"), 0));
      var rent = Math.max(0, num($("kr-rent"), 0));
      var ratePct = Math.max(0.1, num($("kr-rate"), 4));
      var rate = ratePct / 100;
      var modeEl = kr.querySelector('input[name="kr-mode"]:checked');
      var mode = modeEl ? modeEl.value : "to-rent";

      var diff = jeonse - deposit;
      var labelEl = $("kr-result-label");
      var resultEl = $("kr-result");
      var tableBody = $("kr-table-body");

      if (mode === "to-rent") {
        var monthlyManwon = diff > 0 ? (diff * rate) / 12 : 0;
        if (labelEl) labelEl.textContent = "Fair monthly rent";
        if (resultEl) resultEl.textContent = monthlyManwon > 0
          ? "₩" + Math.round(monthlyManwon * 10000).toLocaleString("en-US") + " / month"
          : "₩0 / month";
        setText("kr-diff-label", "Deposit converted to rent");
        setText("kr-annual-rent", formatKRW(monthlyManwon * 12));
        setText("kr-diff", formatKRW(diff));
        setText("kr-two-year", formatKRW(deposit + monthlyManwon * 24));
        setText("kr-yield", ratePct + "% per year");
        setText("kr-rate-out", ratePct + "%");

        if (tableBody) {
          var rows = [4, 4.5, 5, 5.25, 6];
          var html = "";
          for (var i = 0; i < rows.length; i++) {
            var r = rows[i] / 100;
            var m = diff > 0 ? (diff * r) / 12 : 0;
            html += "<tr><td>" + rows[i] + "%</td><td>₩" +
              Math.round(m * 10000).toLocaleString("en-US") + "</td><td>" +
              formatKRW(m * 12) + "</td></tr>";
          }
          tableBody.innerHTML = html;
        }
      } else {
        var neededDeposit = jeonse - (rent * 12) / rate;
        neededDeposit = Math.max(0, neededDeposit);
        if (labelEl) labelEl.textContent = "Deposit for that monthly rent";
        if (resultEl) resultEl.textContent = formatKRW(neededDeposit);
        setText("kr-diff-label", "Deposit difference");
        setText("kr-annual-rent", formatKRW(rent * 12));
        setText("kr-diff", formatKRW(Math.max(0, jeonse - neededDeposit)));
        setText("kr-two-year", formatKRW(neededDeposit + rent * 24));
        setText("kr-yield", ratePct + "% per year");
        setText("kr-rate-out", ratePct + "%");

        if (tableBody) {
          var rates = [4, 4.5, 5, 5.25, 6];
          var rowsHtml = "";
          for (var k = 0; k < rates.length; k++) {
            var rr = rates[k] / 100;
            var rawDep = jeonse - (rent * 12) / rr;
            if (rawDep <= 0) {
              rowsHtml += "<tr><td>" + rates[k] + "%</td><td>–</td><td>rent too high</td></tr>";
              continue;
            }
            rowsHtml += "<tr><td>" + rates[k] + "%</td><td>" +
              "₩" + Math.round(rawDep * 10000).toLocaleString("en-US") + "</td><td>" +
              formatKRW(rawDep) + "</td></tr>";
          }
          tableBody.innerHTML = rowsHtml;
        }
      }

      var head = $("kr-table-head");
      if (head) {
        head.innerHTML = mode === "to-rent"
          ? "<tr><th>Rate</th><th>Monthly rent</th><th>Annual rent</th></tr>"
          : "<tr><th>Rate</th><th>Deposit</th><th>In words</th></tr>";
      }

      var fields = $("kr-rent-field");
      if (fields) fields.style.display = mode === "to-rent" ? "none" : "";
      var depField = $("kr-deposit-field");
      if (depField) depField.style.display = mode === "to-rent" ? "" : "none";
    };
    onInput(["kr-jeonse", "kr-deposit", "kr-rent", "kr-rate"], krUpdate);

    var krModes = kr.querySelectorAll('input[name="kr-mode"]');
    for (var m = 0; m < krModes.length; m++) {
      krModes[m].addEventListener("change", krUpdate);
    }
    var krPresets = kr.querySelectorAll("[data-kr-rate]");
    for (var q = 0; q < krPresets.length; q++) {
      krPresets[q].addEventListener("click", function (e) {
        e.preventDefault();
        var input = $("kr-rate");
        if (!input) return;
        input.value = this.getAttribute("data-kr-rate");
        krUpdate();
      });
    }
  }

  /* ---------- 4. Character & word counter ---------- */
  var cc = $("cc-counter");
  if (cc) {
    var textarea = $("cc-text");
    var countSentences = function (text) {
      if (!text.trim()) return 0;
      var parts = text.replace(/\s+/g, " ").match(/[^.!?。！？…]+[.!?。！？…]+|[^.!?。！？…]+$/g);
      return parts ? parts.length : 0;
    };

    var ccUpdate = function () {
      var text = textarea ? textarea.value : "";
      var chars = text.length;
      var noSpace = text.replace(/\s/g, "").length;
      var words = text.trim() ? text.trim().split(/\s+/).length : 0;
      var sentences = countSentences(text);
      var paragraphs = text.trim() ? text.trim().split(/\n\s*\n/).filter(function (p) { return p.trim(); }).length : 0;

      setText("cc-chars", int(chars));
      setText("cc-chars-nospace", int(noSpace));
      setText("cc-words", int(words));
      setText("cc-sentences", int(sentences));
      setText("cc-paragraphs", int(paragraphs));

      var readMin = chars === 0 ? 0 : Math.max(1, Math.round(words / 200));
      var readCjk = chars === 0 ? 0 : Math.max(1, Math.round(noSpace / 500));
      var speakSec = chars === 0 ? 0 : (words ? Math.round((words / 130) * 60) : Math.round((noSpace / 5.5)));
      setText("cc-read", readMin + " min");
      setText("cc-read-cjk", readCjk + " min");
      setText("cc-speak", speakSec >= 60
        ? Math.floor(speakSec / 60) + "m " + (speakSec % 60) + "s"
        : speakSec + "s");

      var limits = cc.querySelectorAll("[data-limit]");
      for (var i = 0; i < limits.length; i++) {
        var li = limits[i];
        var max = parseInt(li.getAttribute("data-limit"), 10);
        var counter = li.querySelector(".count");
        var isWords = li.getAttribute("data-unit") === "words";
        var used = isWords ? words : chars;
        if (!counter) continue;
        counter.textContent = int(used) + " / " + int(max);
        counter.className = "count" +
          (used > max ? " over" : used > max * 0.9 ? " near" : "");
      }
    };

    if (textarea) {
      textarea.addEventListener("input", ccUpdate);
      ccUpdate();
    }

    var copyBtn = $("cc-copy");
    if (copyBtn && textarea) {
      copyBtn.addEventListener("click", function () {
        var done = function () {
          var original = copyBtn.textContent;
          copyBtn.textContent = "Copied!";
          setTimeout(function () { copyBtn.textContent = original; }, 1600);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(textarea.value).then(done, function () {
            textarea.select();
            document.execCommand("copy");
            done();
          });
        } else {
          textarea.select();
          document.execCommand("copy");
          done();
        }
      });
    }

    var clearBtn = $("cc-clear");
    if (clearBtn && textarea) {
      clearBtn.addEventListener("click", function () {
        textarea.value = "";
        textarea.focus();
        ccUpdate();
      });
    }

    var sampleBtn = $("cc-sample");
    if (sampleBtn && textarea) {
      sampleBtn.addEventListener("click", function () {
        textarea.value = "Small tools, used every day, are the most reliable way to learn how software really works. " +
          "This paragraph is here so you can see the counter move: edit it, paste your own draft, or clear it and start again. " +
          "Short paragraphs keep long pages readable.";
        ccUpdate();
      });
    }
  }

  /* ---------- 5. Margin, VAT and platform fee ---------- */
  var mg = $("mg-calc");
  if (mg) {
    function won(v) {
      if (!isFinite(v)) return "–";
      var neg = v < 0;
      return (neg ? "−₩" : "₩") + Math.round(Math.abs(v)).toLocaleString("en-US");
    }

    function pct(v, digits) {
      if (!isFinite(v)) return "–";
      return v.toFixed(typeof digits === "number" ? digits : 1) + "%";
    }

    var mgUpdate = function () {
      var vatPct = Math.min(50, Math.max(0, num($("mg-vat"), 10)));
      var feePct = Math.min(100, Math.max(0, num($("mg-fee"), 0)));
      var adPct = Math.min(100, Math.max(0, num($("mg-ad"), 0)));
      var cogs = Math.max(0, num($("mg-cogs"), 0));
      var shipping = Math.max(0, num($("mg-shipping"), 0));
      var orders = Math.max(0, num($("mg-orders"), 0));
      var target = Math.min(90, Math.max(0, num($("mg-target-margin"), 30)));
      var modeEl = mg.querySelector('input[name="mg-mode"]:checked');
      var mode = modeEl ? modeEl.value : "price";

      var vatRate = vatPct / 100;
      var pctRate = (feePct + adPct) / 100;
      var fixed = cogs + shipping;
      var price = Math.max(0, num($("mg-price"), 0));

      /* Price for a target margin: P = C / ((1 - m)/(1 + v) - f - a), rounded up to 100 won. */
      var priceForTarget = function (marginPct, fee) {
        var denom = (1 - marginPct / 100) / (1 + vatRate) - (fee + adPct) / 100;
        if (denom <= 0) return 0;
        return Math.ceil(fixed / denom / 100) * 100;
      };

      var labelEl = $("mg-result-label");
      var resultEl = $("mg-result");
      var subEl = $("mg-result-sub");

      if (mode === "target") {
        price = priceForTarget(target, feePct);
        if (labelEl) labelEl.textContent = "Price to charge (VAT included)";
        if (subEl) subEl.textContent = "To keep " + pct(target, 0) + " of net sales after commission, ads and costs";
      } else {
        if (labelEl) labelEl.textContent = "Profit per order";
        if (subEl) subEl.textContent = "After VAT, commission, ad spend and costs";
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

      if (resultEl) {
        if (mode === "target") {
          resultEl.textContent = price > 0 ? won(price) : "–";
        } else {
          resultEl.textContent = won(profit);
        }
      }

      setText("mg-vat-out", won(vat));
      setText("mg-net-sales", won(net));
      setText("mg-fee-out", won(fee));
      setText("mg-ad-out", won(ad));
      setText("mg-costs-out", won(fixed));
      setText("mg-margin", net > 0 ? pct(margin) : "–");
      setText("mg-markup", cogs > 0 ? pct(markup) : "–");
      setText("mg-break-even", breakEven > 0 ? won(breakEven) : "no price works");
      setText("mg-monthly-profit", won(profit * orders));
      setText("mg-monthly-revenue", won(price * orders));

      var marginEl = $("mg-margin");
      if (marginEl) {
        marginEl.className = "v" + (profit < 0 ? " is-warn" : margin >= 20 ? " is-ok" : "");
      }

      /* Fee comparison table */
      var tableBody = $("mg-table-body");
      var tableHead = $("mg-table-head");
      var rates = [0, 5, 10, 15, 20];
      if (tableBody) {
        var rows = "";
        for (var i = 0; i < rates.length; i++) {
          var r = rates[i];
          if (mode === "target") {
            var p = priceForTarget(target, r);
            var pv = p * vatRate / (1 + vatRate);
            var pProfit = (p - pv) - p * (r + adPct) / 100 - fixed;
            rows += "<tr><td>" + r + "%</td><td>" + (p > 0 ? won(p) : "–") + "</td><td>" +
              (p > 0 ? pct((p - pv) > 0 ? (pProfit / (p - pv)) * 100 : 0) : "–") + "</td></tr>";
          } else {
            var feeR = price * r / 100;
            var profitR = net - feeR - ad - fixed;
            rows += "<tr><td>" + r + "%</td><td>" + won(profitR) + "</td><td>" +
              (net > 0 ? pct((profitR / net) * 100) : "–") + "</td></tr>";
          }
        }
        tableBody.innerHTML = rows;
      }
      if (tableHead) {
        tableHead.innerHTML = mode === "target"
          ? "<tr><th>Commission</th><th>Price to charge</th><th>Margin</th></tr>"
          : "<tr><th>Commission</th><th>Profit per order</th><th>Margin</th></tr>";
      }

      var note = $("mg-note");
      if (note) {
        if (profit < 0) {
          note.textContent = "At this price the sale loses " + won(-profit) + " per order. Every extra order adds to the loss — raise the price or cut a cost before selling more.";
        } else if (margin < 15) {
          note.textContent = "A margin under 15% of net sales leaves almost nothing for returns, packaging and payment fees. Check the break-even price above before discounting.";
        } else if (feePct + adPct > 25) {
          note.textContent = "Commission and ads together take more than a quarter of the price. That is not automatically wrong, but the product cost has to be low for it to work.";
        } else {
          note.textContent = "Every figure moves with the inputs above: raise the commission and the profit drops line for line.";
        }
      }

      var priceField = $("mg-price-field");
      if (priceField) priceField.style.display = mode === "target" ? "none" : "";
      var targetField = $("mg-target-field");
      if (targetField) targetField.style.display = mode === "target" ? "" : "none";
    };

    onInput(["mg-price", "mg-cogs", "mg-shipping", "mg-fee", "mg-ad", "mg-vat", "mg-orders", "mg-target-margin"], mgUpdate);

    var mgModes = mg.querySelectorAll('input[name="mg-mode"]');
    for (var mgm = 0; mgm < mgModes.length; mgm++) {
      mgModes[mgm].addEventListener("change", mgUpdate);
    }
  }

  /* ---------- 6. Korea severance pay (퇴직금) ---------- */
  var sv = $("sv-calc");
  if (sv) {
    var DAY_MS = 86400000;
    var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    var svWon = function (v) {
      if (!isFinite(v)) return "–";
      return "₩" + Math.round(v).toLocaleString("en-US");
    };

    var svParse = function (str) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || ""));
      if (!m) return null;
      var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
      var ms = Date.UTC(y, mo - 1, d);
      var chk = new Date(ms);
      if (chk.getUTCFullYear() !== y || chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== d) return null;
      return ms;
    };

    var svDate = function (ms) {
      var d = new Date(ms);
      return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear();
    };

    var svAddMonths = function (ms, n) {
      var d = new Date(ms);
      var m0 = d.getUTCMonth() + n;
      var y = d.getUTCFullYear() + Math.floor(m0 / 12);
      var mm = ((m0 % 12) + 12) % 12;
      var lastDay = new Date(Date.UTC(y, mm + 1, 0)).getUTCDate();
      return Date.UTC(y, mm, Math.min(d.getUTCDate(), lastDay));
    };

    var svDays = function (a, b) { return Math.round((b - a) / DAY_MS); };

    var svService = function (days) {
      var years = Math.floor(days / 365);
      var rest = days - years * 365;
      var months = Math.floor(rest / 30.44);
      if (months > 11) months = 11;
      var out = years + (years === 1 ? " year" : " years");
      if (months > 0) out += " " + months + (months === 1 ? " month" : " months");
      return int(days) + " days · " + out;
    };

    var svUpdate = function () {
      var modeEl = sv.querySelector('input[name="sv-mode"]:checked');
      var mode = modeEl ? modeEl.value : "monthly";
      var monthly = Math.max(0, num($("sv-monthly"), 0));
      var payslip = Math.max(0, num($("sv-payslip-total"), 0));
      var bonus = Math.max(0, num($("sv-bonus"), 0));
      var leavePay = Math.max(0, num($("sv-leave"), 0));
      var ordinary = Math.max(0, num($("sv-ordinary"), 0));

      var hire = svParse($("sv-hire") ? $("sv-hire").value : "");
      var lastDay = svParse($("sv-last") ? $("sv-last").value : "");

      var resultEl = $("sv-result");
      var subEl = $("sv-result-sub");
      var note = $("sv-note");
      var tableBody = $("sv-table-body");

      var threeMonths = mode === "payslip" ? payslip : monthly * 3;
      var wageTotal = threeMonths + bonus * 3 / 12 + leavePay * 3 / 12;

      var resetTable = function () {
        if (!tableBody) return;
        var html = "";
        for (var y = 1; y <= 5; y++) {
          html += "<tr><td>" + y + (y === 1 ? " year" : " years") + "</td><td>" +
            int(y * 365) + "</td><td>–</td></tr>";
        }
        tableBody.innerHTML = html;
      };

      if (hire === null || lastDay === null) {
        if (resultEl) resultEl.textContent = "–";
        if (subEl) subEl.textContent = "Enter your first day and last working day";
        setText("sv-days", "–");
        setText("sv-leave-date", "–");
        setText("sv-window", "–");
        setText("sv-wage-total", svWon(wageTotal));
        setText("sv-daily", "–");
        setText("sv-daily-used", "–");
        setText("sv-per-year", "–");
        setText("sv-status", "–");
        if (note) note.textContent = "Two dates are all this needs: the first day you worked and the last day you worked.";
        resetTable();
        return;
      }

      var leave = lastDay + DAY_MS;            /* leaving date = last working day + 1 */
      var serviceDays = svDays(hire, leave);
      var windowStart = svAddMonths(leave, -3);
      var windowDays = svDays(windowStart, leave);

      if (serviceDays <= 0) {
        if (resultEl) resultEl.textContent = "–";
        if (subEl) subEl.textContent = "The last working day is before the first day";
        setText("sv-days", "–");
        setText("sv-leave-date", svDate(leave));
        setText("sv-window", svDate(windowStart) + " – " + svDate(lastDay) + " · " + int(windowDays) + " days");
        setText("sv-wage-total", svWon(wageTotal));
        setText("sv-daily", "–");
        setText("sv-daily-used", "–");
        setText("sv-per-year", "–");
        setText("sv-status", "–");
        if (note) note.textContent = "Check the two dates: the last working day cannot come before the first day of work.";
        resetTable();
        return;
      }

      var avgDaily = windowDays > 0 ? wageTotal / windowDays : 0;
      var usedDaily = avgDaily;
      var usedOrdinary = ordinary > 0 && ordinary > avgDaily;
      if (usedOrdinary) usedDaily = ordinary;

      var severance = usedDaily * 30 * (serviceDays / 365);
      var eligible = serviceDays >= 365;

      if (resultEl) resultEl.textContent = eligible ? svWon(severance) : "₩0";
      if (subEl) {
        subEl.textContent = eligible
          ? "Before severance income tax, at the statutory floor"
          : "No statutory severance under one year of service";
      }

      setText("sv-days", svService(serviceDays));
      setText("sv-leave-date", svDate(leave));
      setText("sv-window", svDate(windowStart) + " – " + svDate(lastDay) + " · " + int(windowDays) + " days");
      setText("sv-wage-total", svWon(wageTotal));
      setText("sv-daily", svWon(avgDaily));
      setText("sv-daily-used", usedOrdinary ? "ordinary wage " + svWon(usedDaily) : "average wage");
      setText("sv-per-year", svWon(usedDaily * 30));
      setText("sv-status", eligible ? "Yes — over one year" : "No — under one year");

      var statusEl = $("sv-status");
      if (statusEl) statusEl.className = "v" + (eligible ? " is-ok" : " is-warn");

      if (tableBody) {
        var rows = "";
        for (var t = 1; t <= 5; t++) {
          rows += "<tr><td>" + t + (t === 1 ? " year" : " years") + "</td><td>" +
            int(t * 365) + "</td><td>" + svWon(usedDaily * 30 * t) + "</td></tr>";
        }
        tableBody.innerHTML = rows;
      }

      if (note) {
        if (!eligible) {
          var shortDays = 365 - serviceDays;
          note.textContent = "Under one year of continuous service there is no statutory severance (Act Article 4) — " +
            int(shortDays) + " days short of the line. Wages for the days you worked and any unused leave are still owed.";
        } else if (usedOrdinary) {
          note.textContent = "Your ordinary wage is higher than the three-month average, so the law uses it (Labour Standards Act Article 2(2)).";
        } else if (windowDays < 89 || windowDays > 92) {
          note.textContent = "The three-month window covers " + int(windowDays) + " calendar days. Check that the payslip total covers exactly that window.";
        } else {
          note.textContent = "The statutory floor: 30 days of average pay for each year of continuous service. Your contract or company plan can pay more, never less.";
        }
      }

      var monthlyField = $("sv-monthly-field");
      if (monthlyField) monthlyField.style.display = mode === "payslip" ? "none" : "";
      var payslipField = $("sv-payslip-field");
      if (payslipField) payslipField.style.display = mode === "payslip" ? "" : "none";
    };

    onInput(["sv-monthly", "sv-payslip-total", "sv-bonus", "sv-leave", "sv-hire", "sv-last", "sv-ordinary"], svUpdate);

    var svModes = sv.querySelectorAll('input[name="sv-mode"]');
    for (var svm = 0; svm < svModes.length; svm++) {
      svModes[svm].addEventListener("change", svUpdate);
    }
  }
})();
