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

  /* ---------- 7. Korean public holidays & working days ---------- */
  var wd = $("wd-calc");
  if (wd) {
    var WD_MS = 86400000;
    var WD_MONTH = ["January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"];
    var WD_DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    /* Public holidays for 2026 and 2027: the days named in 관공서의 공휴일에 관한 규정
     * (Presidential Decree No. 36290, in force 1 May 2026) and dated by the 2027
     * 월력요항 published by the Korea AeroSpace Administration on 29 June 2026.
     * Entry: [ISO date, English name, Korean name, kind] where kind "sub" is a
     * substitute holiday (대체공휴일) under Article 3 and "election" is an election day.
     * Sundays are public holidays under Article 2(1) and are handled as weekend days. */
    var WD_HOLIDAYS = {
      "2026": [
        ["2026-01-01", "New Year's Day", "신정", ""],
        ["2026-02-16", "Seollal holiday", "설날 연휴", ""],
        ["2026-02-17", "Seollal (Lunar New Year)", "설날", ""],
        ["2026-02-18", "Seollal holiday", "설날 연휴", ""],
        ["2026-03-01", "Independence Movement Day", "삼일절", ""],
        ["2026-03-02", "Substitute holiday (Independence Movement Day)", "대체공휴일", "sub"],
        ["2026-05-01", "Labour Day", "노동절", ""],
        ["2026-05-05", "Children's Day", "어린이날", ""],
        ["2026-05-24", "Buddha's Birthday", "부처님오신날", ""],
        ["2026-05-25", "Substitute holiday (Buddha's Birthday)", "대체공휴일", "sub"],
        ["2026-06-03", "Local election day", "전국동시지방선거일", "election"],
        ["2026-06-06", "Memorial Day", "현충일", ""],
        ["2026-07-17", "Constitution Day", "제헌절", ""],
        ["2026-08-15", "Liberation Day", "광복절", ""],
        ["2026-08-17", "Substitute holiday (Liberation Day)", "대체공휴일", "sub"],
        ["2026-09-24", "Chuseok holiday", "추석 연휴", ""],
        ["2026-09-25", "Chuseok (Harvest Festival)", "추석", ""],
        ["2026-09-26", "Chuseok holiday", "추석 연휴", ""],
        ["2026-10-03", "National Foundation Day", "개천절", ""],
        ["2026-10-05", "Substitute holiday (National Foundation Day)", "대체공휴일", "sub"],
        ["2026-10-09", "Hangul Day", "한글날", ""],
        ["2026-12-25", "Christmas Day", "기독탄신일", ""]
      ],
      "2027": [
        ["2027-01-01", "New Year's Day", "신정", ""],
        ["2027-02-06", "Seollal holiday", "설날 연휴", ""],
        ["2027-02-07", "Seollal (Lunar New Year)", "설날", ""],
        ["2027-02-08", "Seollal holiday", "설날 연휴", ""],
        ["2027-02-09", "Substitute holiday (Seollal)", "대체공휴일", "sub"],
        ["2027-03-01", "Independence Movement Day", "삼일절", ""],
        ["2027-05-01", "Labour Day", "노동절", ""],
        ["2027-05-03", "Substitute holiday (Labour Day)", "대체공휴일", "sub"],
        ["2027-05-05", "Children's Day", "어린이날", ""],
        ["2027-05-13", "Buddha's Birthday", "부처님오신날", ""],
        ["2027-06-06", "Memorial Day", "현충일", ""],
        ["2027-07-17", "Constitution Day", "제헌절", ""],
        ["2027-07-19", "Substitute holiday (Constitution Day)", "대체공휴일", "sub"],
        ["2027-08-15", "Liberation Day", "광복절", ""],
        ["2027-08-16", "Substitute holiday (Liberation Day)", "대체공휴일", "sub"],
        ["2027-09-14", "Chuseok holiday", "추석 연휴", ""],
        ["2027-09-15", "Chuseok (Harvest Festival)", "추석", ""],
        ["2027-09-16", "Chuseok holiday", "추석 연휴", ""],
        ["2027-10-03", "National Foundation Day", "개천절", ""],
        ["2027-10-04", "Substitute holiday (National Foundation Day)", "대체공휴일", "sub"],
        ["2027-10-09", "Hangul Day", "한글날", ""],
        ["2027-10-11", "Substitute holiday (Hangul Day)", "대체공휴일", "sub"],
        ["2027-12-25", "Christmas Day", "기독탄신일", ""],
        ["2027-12-27", "Substitute holiday (Christmas Day)", "대체공휴일", "sub"]
      ]
    };

    var wdIdx = {};
    (function () {
      for (var y in WD_HOLIDAYS) {
        if (!Object.prototype.hasOwnProperty.call(WD_HOLIDAYS, y)) continue;
        var list = WD_HOLIDAYS[y];
        for (var i = 0; i < list.length; i++) wdIdx[list[i][0]] = list[i];
      }
    })();

    var wdParse = function (str) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || ""));
      if (!m) return null;
      var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
      var ms = Date.UTC(y, mo - 1, d);
      var chk = new Date(ms);
      if (chk.getUTCFullYear() !== y || chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== d) return null;
      return ms;
    };

    var wdIso = function (ms) {
      var d = new Date(ms);
      return d.getUTCFullYear() + "-" +
        (d.getUTCMonth() + 1 < 10 ? "0" : "") + (d.getUTCMonth() + 1) + "-" +
        (d.getUTCDate() < 10 ? "0" : "") + d.getUTCDate();
    };

    var wdMed = function (ms) {
      var d = new Date(ms);
      return d.getUTCDate() + " " + WD_MONTH[d.getUTCMonth()].slice(0, 3) + " " + d.getUTCFullYear();
    };

    var wdLong = function (ms) {
      var d = new Date(ms);
      return WD_DOW[d.getUTCDay()] + " " + d.getUTCDate() + " " +
        WD_MONTH[d.getUTCMonth()] + " " + d.getUTCFullYear();
    };

    /* Count a closed date range. Saturdays count as working days only when asked. */
    var wdStats = function (startMs, endMs, satWork) {
      var out = {
        days: 0, monFri: 0, sat: 0, sun: 0, working: 0,
        weekdayHolidays: 0, satHolidays: 0, sunHolidays: 0, holidays: [], unknown: 0
      };
      for (var t = startMs; t <= endMs; t += WD_MS) {
        var d = new Date(t);
        var dow = d.getUTCDay();
        var year = d.getUTCFullYear();
        var h = wdIdx[wdIso(t)];
        out.days++;
        if (year !== 2026 && year !== 2027) out.unknown++;
        if (dow === 6) out.sat++;
        else if (dow === 0) out.sun++;
        else out.monFri++;
        if (h) {
          out.holidays.push([t, h]);
          if (dow === 0) out.sunHolidays++;
          else if (dow === 6) out.satHolidays++;
          else out.weekdayHolidays++;
        }
        if (((dow >= 1 && dow <= 5) || (dow === 6 && satWork)) && !h) out.working++;
      }
      return out;
    };

    var wdEmpty = function (msg) {
      setText("wd-result", "–");
      setText("wd-result-sub", msg);
      setText("wd-calendar", "–");
      setText("wd-weekdays", "–");
      setText("wd-holiday-days", "–");
      setText("wd-weekend", "–");
      setText("wd-off-days", "–");
      setText("wd-weeks", "–");
    };

    var wdUpdate = function () {
      var satEl = wd.querySelector('input[name="wd-sat"]:checked');
      var satWork = !!(satEl && satEl.value === "yes");
      var startEl = $("wd-start");
      var endEl = $("wd-end");
      var note = $("wd-range-note");
      var start = wdParse(startEl ? startEl.value : "");
      var end = wdParse(endEl ? endEl.value : "");

      if (start === null || end === null) {
        wdEmpty("Enter a start date and an end date");
        if (note) note.textContent = "Both dates are counted: 1 January to 31 January is 31 calendar days.";
        return;
      }
      if (end < start) {
        wdEmpty("The end date is before the start date");
        if (note) note.textContent = "Check the two dates: the range runs from the first date to the second, in that order.";
        return;
      }
      if (Math.round((end - start) / WD_MS) > 3661) {
        wdEmpty("Choose a range of ten years or less");
        if (note) note.textContent = "A longer range is a data problem rather than a date problem — split it into years.";
        return;
      }

      var r = wdStats(start, end, satWork);

      setText("wd-result", int(r.working));
      setText("wd-result-sub", wdMed(start) + " – " + wdMed(end) + " · " + int(r.days) + " calendar days");
      setText("wd-calendar", int(r.days));
      setText("wd-weekdays", int(r.monFri));
      setText("wd-holiday-days", int(satWork ? r.weekdayHolidays + r.satHolidays : r.weekdayHolidays));
      setText("wd-weekend", int(r.sat) + " + " + int(r.sun));
      setText("wd-off-days", int(r.days - r.working));
      setText("wd-weeks", (r.working / 5).toFixed(1) + " weeks");

      var resultEl = $("wd-result");
      if (resultEl) resultEl.className = r.working > 0 ? "value" : "value is-warn";

      if (note) {
        var parts = [];
        var shown = 0;
        for (var i = 0; i < r.holidays.length && shown < 6; i++) {
          parts.push(wdMed(r.holidays[i][0]) + " — " + r.holidays[i][1][1]);
          shown++;
        }
        var text = "";
        if (r.holidays.length === 0) {
          text = "No public holiday falls in this range, so every Monday to Friday in it is a working day" +
            (satWork ? " and so is every Saturday." : ".");
        } else {
          text = r.holidays.length + (r.holidays.length === 1 ? " public holiday falls" : " public holidays fall") +
            " in this range: " + parts.join(" · ");
          if (r.holidays.length > shown) text += " and " + (r.holidays.length - shown) + " more";
          text += ".";
        }
        if (r.unknown > 0) {
          text += " " + int(r.unknown) + " day(s) of this range are outside 2026–2027, so any public holiday there is not counted.";
        }
        if (satWork && r.satHolidays > 0) {
          text += " Saturdays that are public holidays are still days off.";
        }
        note.textContent = text;
      }
    };

    onInput(["wd-start", "wd-end"], wdUpdate);
    var wdSat = wd.querySelectorAll('input[name="wd-sat"]');
    for (var wds = 0; wds < wdSat.length; wds++) {
      wdSat[wds].addEventListener("change", wdUpdate);
      wdSat[wds].addEventListener("input", wdUpdate);
    }
  }

  /* ---------- 8. Korean working days in a whole year ---------- */
  var wdYearSec = $("wd-year-sec");
  if (wdYearSec) {
    var WD_MONTH_NAME = ["January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"];

    var wdYearUpdate = function () {
      var el = wdYearSec.querySelector('input[name="wd-year"]:checked');
      var year = el ? parseInt(el.value, 10) : 2027;
      var start = Date.UTC(year, 0, 1);
      var end = Date.UTC(year, 11, 31);
      var r = wdStats(start, end, false);

      var subs = 0;
      for (var i = 0; i < r.holidays.length; i++) {
        if (r.holidays[i][1][3] === "sub") subs++;
      }

      setText("wd-year-heading", "Working days in " + year);
      setText("wd-year-working", int(r.working));
      setText("wd-year-off", int(r.days - r.working));
      setText("wd-year-holidays", int(r.holidays.length) + " · " + int(r.weekdayHolidays) + " on weekdays");
      setText("wd-year-sub", int(subs) + (subs === 1 ? " substitute holiday" : " substitute holidays"));
      setText("wd-year-share", Math.round((r.working / r.days) * 100) + "% working");

      var body = $("wd-month-body");
      if (body) {
        var html = "";
        for (var m = 0; m < 12; m++) {
          var mStart = Date.UTC(year, m, 1);
          var mEnd = Date.UTC(year, m + 1, 0);
          var mr = wdStats(mStart, mEnd, false);
          html += "<tr><td>" + WD_MONTH_NAME[m] + "</td><td>" + int(mr.days) + "</td><td>" +
            int(mr.sat + mr.sun) + "</td><td>" + int(mr.weekdayHolidays) + "</td><td>" +
            int(mr.working) + "</td></tr>";
        }
        html += "<tr><td><strong>Year</strong></td><td><strong>" + int(r.days) + "</strong></td><td><strong>" +
          int(r.sat + r.sun) + "</strong></td><td><strong>" + int(r.weekdayHolidays) + "</strong></td><td><strong>" +
          int(r.working) + "</strong></td></tr>";
        body.innerHTML = html;
      }

      var note = $("wd-year-note");
      if (note) {
        note.textContent = year + " has " + int(r.holidays.length) + " named public holidays, " +
          int(r.weekdayHolidays) + " of them on a Monday to Friday, and " + int(r.days - r.working) +
          " days off in a five-day week. Sundays are public holidays too, which is why they are counted once, as weekends.";
      }
    };

    var wdYearRadios = wdYearSec.querySelectorAll('input[name="wd-year"]');
    for (var wyr = 0; wyr < wdYearRadios.length; wyr++) {
      wdYearRadios[wyr].addEventListener("change", wdYearUpdate);
      wdYearRadios[wyr].addEventListener("input", wdYearUpdate);
    }
    wdYearUpdate();
  }

  /* ---------- Next public holiday (countdown line) ---------- */
  if (wd || wdYearSec) {
    (function () {
      var now = new Date();
      var today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
      var best = null;
      for (var key in wdIdx) {
        if (!Object.prototype.hasOwnProperty.call(wdIdx, key)) continue;
        var ms = wdParse(key);
        if (ms === null || ms < today) continue;
        if (best === null || ms < best.ms) best = { ms: ms, item: wdIdx[key] };
      }
      if (best) {
        var gap = Math.round((best.ms - today) / WD_MS);
        setText("wd-next", best.item[1] + " (" + best.item[2] + ")");
        setText("wd-next-when", wdLong(best.ms) + (gap === 0 ? " · today" : " · in " + int(gap) + (gap === 1 ? " day" : " days")));
      } else {
        setText("wd-next", "—");
        setText("wd-next-when", "This list covers 2026 and 2027 only");
      }
    })();
  }

  /* ---------- 8. Korea salary after tax (연봉 실수령액) ---------- */
  var ns = $("ns-calc");
  if (ns) {
    /* 2026 rates: NPS 9.5% (employee 4.75%, base capped 6,590,000 from 2026-07-01),
       health 7.19% (employee 3.595%), long-term care 13.14% of the health premium,
       employment insurance 1.8% (employee 0.9%). Payroll rounds each down to 10 won. */
    var NS_NPS = 0.0475, NS_NPS_HI = 6590000, NS_NPS_LO = 410000,
      NS_HEALTH = 0.03595, NS_LTC = 0.1314, NS_EMP = 0.009;
    var NS_BRACKETS = [
      [14000000, 0.06, 0],
      [50000000, 0.15, 1260000],
      [88000000, 0.24, 5760000],
      [150000000, 0.35, 15440000],
      [300000000, 0.38, 19940000],
      [500000000, 0.40, 25940000],
      [1000000000, 0.42, 35940000],
      [Infinity, 0.45, 65940000]
    ];
    var NS_TABLE = [24000000, 30000000, 36000000, 40000000, 45000000,
      50000000, 60000000, 70000000, 80000000, 100000000];

    var nsTen = function (v) { return Math.floor(v / 10) * 10; };

    var nsWon = function (v) {
      if (!isFinite(v)) return "–";
      return (v < 0 ? "−₩" : "₩") + Math.round(Math.abs(v)).toLocaleString("en-US");
    };

    var nsWork = function (g) {
      var d;
      if (g <= 5000000) d = g * 0.7;
      else if (g <= 15000000) d = 3500000 + (g - 5000000) * 0.4;
      else if (g <= 45000000) d = 7500000 + (g - 15000000) * 0.15;
      else if (g <= 100000000) d = 12000000 + (g - 45000000) * 0.05;
      else d = 14750000 + (g - 100000000) * 0.02;
      return Math.min(d, 20000000);
    };

    var nsBracket = function (base) {
      for (var i = 0; i < NS_BRACKETS.length; i++) {
        if (base <= NS_BRACKETS[i][0]) return NS_BRACKETS[i];
      }
      return NS_BRACKETS[NS_BRACKETS.length - 1];
    };

    /* 소득세법 제59조②: the wage-earner credit is capped by 총급여. */
    var nsLimit = function (g) {
      if (g <= 33000000) return 740000;
      if (g <= 70000000) return Math.max(740000 - (g - 33000000) * 0.008, 660000);
      if (g <= 120000000) return Math.max(660000 - (g - 70000000) * 0.5, 500000);
      return Math.max(500000 - (g - 120000000) * 0.5, 200000);
    };

    var nsCreditOf = function (calc) {
      return calc <= 1300000 ? calc * 0.55 : 715000 + (calc - 1300000) * 0.3;
    };

    var nsModel = function (gross, nonTax, dep) {
      var taxable = Math.max(0, gross - nonTax);
      var npsBase = Math.min(Math.max(Math.floor(taxable / 1000) * 1000, NS_NPS_LO), NS_NPS_HI);
      var nps = nsTen(npsBase * NS_NPS);
      var health = nsTen(taxable * NS_HEALTH);
      var ltc = nsTen(health * NS_LTC);
      var emp = nsTen(taxable * NS_EMP);
      var g = taxable * 12;
      var work = nsWork(g);
      var income = Math.max(0, g - work);
      var pension = nps * 12;
      var premiums = (health + ltc + emp) * 12;

      /* Two lawful routes: deduct the health/care/employment premiums you paid, or
         take the 130,000 standard tax credit instead. The lower tax wins. */
      var route = function (usePremiums, useStandard) {
        var base = Math.max(0, income - 1500000 * dep - pension - (usePremiums ? premiums : 0));
        var br = nsBracket(base);
        var calc = Math.max(0, base * br[1] - br[2]);
        var credit = Math.min(nsCreditOf(calc), nsLimit(g));
        var owed = Math.max(0, calc - credit - (useStandard ? 130000 : 0));
        return { base: base, rate: br[1], calc: calc, credit: credit, owed: owed };
      };
      var a = route(true, false);
      var b = route(false, true);
      var pick = a.owed <= b.owed ? a : b;
      var method = a.owed <= b.owed ? "premiums" : "standard";

      return {
        gross: gross,
        taxable: taxable,
        annualGross: g,
        nps: nps, health: health, ltc: ltc, emp: emp,
        insTotal: nps + health + ltc + emp,
        work: work,
        income: income,
        base: pick.base,
        rate: pick.rate,
        calc: pick.calc,
        credit: pick.credit,
        method: method,
        incomeTax: Math.round(pick.owed),
        localTax: Math.round(pick.owed * 0.1),
        capped: Math.floor(taxable / 1000) * 1000 > NS_NPS_HI,
        floored: taxable > 0 && taxable < NS_NPS_LO
      };
    };

    var nsModeNow = function () {
      var el = ns.querySelector('input[name="ns-mode"]:checked');
      return el ? el.value : "annual";
    };

    var nsUpdate = function () {
      var mode = nsModeNow();
      var amount = Math.max(0, num($("ns-amount"), 0));
      var nonTax = Math.max(0, num($("ns-nontax"), 0));
      var dep = Math.max(1, Math.min(6, Math.round(num($("ns-dependents"), 1))));
      var monthlyGross = mode === "annual" ? amount / 12 : amount;
      var resultEl = $("ns-result");
      var subEl = $("ns-result-sub");
      var note = $("ns-note");

      if (monthlyGross <= 0) {
        if (resultEl) resultEl.textContent = "–";
        if (subEl) subEl.textContent = "Enter a salary to start";
        var blank = ["ns-gross", "ns-taxable", "ns-nps", "ns-health", "ns-ltc", "ns-emp",
          "ns-income-tax", "ns-local-tax", "ns-deducted", "ns-annual-net", "ns-base",
          "ns-marginal", "ns-effective"];
        for (var z = 0; z < blank.length; z++) setText(blank[z], "–");
        if (note) note.textContent = "Pension, health, care and employment insurance, then income tax and the 10% local income tax — all at 2026 rates.";
        return;
      }

      var r = nsModel(monthlyGross, nonTax, dep);
      var taxMonthly = (r.incomeTax + r.localTax) / 12;
      var netMonthly = monthlyGross - r.insTotal - taxMonthly;
      var annualGross = monthlyGross * 12;
      var share = annualGross > 0 ? Math.round((netMonthly / monthlyGross) * 1000) / 10 : 0;

      if (resultEl) resultEl.textContent = nsWon(netMonthly);
      if (subEl) {
        subEl.textContent = "a month · " + nsWon(netMonthly * 12) + " a year · " +
          share + "% of " + nsWon(annualGross) + " before tax";
      }

      setText("ns-gross", nsWon(monthlyGross));
      setText("ns-taxable", nsWon(r.taxable));
      setText("ns-nps", "−" + nsWon(r.nps));
      setText("ns-health", "−" + nsWon(r.health));
      setText("ns-ltc", "−" + nsWon(r.ltc));
      setText("ns-emp", "−" + nsWon(r.emp));
      setText("ns-income-tax", "−" + nsWon(r.incomeTax / 12));
      setText("ns-local-tax", "−" + nsWon(r.localTax / 12));
      setText("ns-deducted", "−" + nsWon(r.insTotal + taxMonthly));
      setText("ns-annual-net", nsWon(netMonthly * 12));
      setText("ns-base", nsWon(r.base));
      setText("ns-marginal", Math.round(r.rate * 100) + "%");
      setText("ns-effective", annualGross > 0
        ? (Math.round(((r.incomeTax + r.localTax) / annualGross) * 1000) / 10) + "% of gross"
        : "–");

      if (note) {
        var parts = [];
        if (r.incomeTax + r.localTax === 0) {
          parts.push("At this salary the deductions leave no income tax at all — only the four insurances come off. " +
            "The basic deduction, the pension you pay and the wage-earner credit cover the whole bill.");
        } else if (r.method === "standard") {
          parts.push("At this salary the ₩130,000 standard tax credit saves more than deducting the insurance premiums does, so the estimate takes the credit and leaves the premiums in the tax base.");
        } else {
          parts.push("Deducting the insurance premiums you paid saves more than the ₩130,000 standard tax credit here, so the premiums come out of the tax base and the credit is not used — Korean payroll settles it the same way, whichever is cheaper.");
        }
        if (r.capped) {
          parts.push("National pension is capped: the base stops at ₩6,590,000, so the pension line stays at ₩313,020 however high the salary goes.");
        }
        if (r.floored) {
          parts.push("The pension base is below the ₩410,000 floor, so it is charged on ₩410,000 — ₩19,470 a month.");
        }
        parts.push("Income tax here is the tax for the whole year divided by twelve, which is what the year-end settlement finally charges. Your payslip withholds the 간이세액표 amount instead — a prepayment that can be a little higher or lower.");
        note.textContent = parts.join(" ");
      }

      var body = $("ns-table-body");
      if (body) {
        var html = "";
        for (var t = 0; t < NS_TABLE.length; t++) {
          var annual = NS_TABLE[t];
          var row = nsModel(annual / 12, nonTax, dep);
          var rowTax = (row.incomeTax + row.localTax) / 12;
          var rowNet = annual / 12 - row.insTotal - rowTax;
          html += "<tr><td>" + nsWon(annual) + "</td><td>" + nsWon(annual / 12) + "</td><td>−" +
            nsWon(row.insTotal) + "</td><td>−" + nsWon(rowTax) + "</td><td><strong>" +
            nsWon(rowNet) + "</strong></td><td>" + Math.round((rowNet / (annual / 12)) * 100) + "%</td></tr>";
        }
        body.innerHTML = html;
      }
      setText("ns-table-cap", dep + (dep === 1 ? " dependent" : " dependents") +
        " · " + nsWon(nonTax) + " a month tax free · 2026 rates");
    };

    /* Switching the pay basis keeps the number: it converts instead of resetting. */
    var nsLastMode = nsModeNow();
    var nsModeRadios = ns.querySelectorAll('input[name="ns-mode"]');
    for (var nm = 0; nm < nsModeRadios.length; nm++) {
      nsModeRadios[nm].addEventListener("change", function () {
        var now = nsModeNow();
        if (now !== nsLastMode) {
          var v = Math.max(0, num($("ns-amount"), 0));
          if ($("ns-amount")) {
            $("ns-amount").value = String(now === "monthly" ? Math.round(v / 12) : Math.round(v * 12));
          }
          nsLastMode = now;
        }
        nsUpdate();
      });
    }
    onInput(["ns-amount", "ns-nontax", "ns-dependents"], nsUpdate);
    nsUpdate();
  }

  /* ---------- 9. Korea weekly holiday pay (주휴수당) ---------- */
  var wh = $("wh-calc");
  if (wh) {
    /* 2026 minimum wage 10,320 an hour (MOEL notice 2025-47). A month is 365/7/12 =
       4.345238 weeks; worked and holiday hours are each rounded to the whole hour,
       which is what puts a 40-hour week on the gazetted 209 hours (174 + 35). */
    var WH_M = 365 / 7 / 12;

    var whWon = function (v) {
      if (!isFinite(v)) return "–";
      return (v < 0 ? "−₩" : "₩") + Math.round(Math.abs(v)).toLocaleString("en-US");
    };

    var whNum = function (v) {
      if (!isFinite(v)) return "–";
      var s = (Math.round(v * 10) / 10).toFixed(1);
      return s.slice(-2) === ".0" ? s.slice(0, -2) : s;
    };

    var whHours = function (v) { return whNum(v) + " h"; };

    var whAttended = function () {
      var el = wh.querySelector('input[name="wh-attend"]:checked');
      return !el || el.value !== "no";
    };

    /* paid holiday hours = contracted week ÷ 5, capped at 8 (Labour Standards Act
       art. 55(1); decree art. 30(1) for attendance; art. 18(3) for the 15-hour line). */
    var whModel = function (wage, weekly, days, attended) {
      var holidayHours = (attended && weekly >= 15) ? Math.min(8, weekly / 5) : 0;
      var monthWork = Math.round(weekly * WH_M);
      var monthHoliday = Math.round(holidayHours * WH_M);
      var monthHours = monthWork + monthHoliday;
      return {
        weekly: weekly,
        holidayHours: holidayHours,
        weekWork: weekly * wage,
        weekHoliday: holidayHours * wage,
        monthWork: monthWork,
        monthHoliday: monthHoliday,
        monthHours: monthHours,
        monthTotal: monthHours * wage,
        monthHolidayPay: monthHoliday * wage,
        year: monthHours * wage * 12,
        effHourly: monthWork > 0 ? (monthHours * wage) / monthWork : 0,
        /* the Supreme Court's 2022다291153 route: week ÷ contracted days, floor of 5 */
        rulingHours: weekly >= 15 ? Math.min(8, weekly / Math.max(5, days)) : 0
      };
    };

    var WH_TABLE = [12, 14, 15, 20, 25, 30, 35, 40];

    var whUpdate = function () {
      var wage = Math.max(0, num($("wh-wage"), 0));
      var hoursDay = Math.max(0, Math.min(24, num($("wh-hours"), 0)));
      var days = Math.max(1, Math.min(7, Math.round(num($("wh-days"), 5))));
      var attended = whAttended();
      var resultEl = $("wh-result");
      var subEl = $("wh-result-sub");
      var note = $("wh-note");
      var weekly = hoursDay * days;

      if (wage <= 0 || hoursDay <= 0) {
        if (resultEl) resultEl.textContent = "–";
        if (subEl) subEl.textContent = "Enter an hourly wage and your contracted hours";
        var blank = ["wh-weekhours", "wh-holidayhours", "wh-weekwork", "wh-weekholiday",
          "wh-weektotal", "wh-monthwork", "wh-monthholiday", "wh-monthholidaypay",
          "wh-monthtotal", "wh-effhourly", "wh-year", "wh-status"];
        for (var z = 0; z < blank.length; z++) setText(blank[z], "–");
        if (note) note.textContent = "Enter an hourly wage and the hours your contract sets, and the paid day off appears with the week and the month around it.";
        return;
      }

      var r = whModel(wage, weekly, days, attended);
      var weekTotal = r.weekWork + r.weekHoliday;

      if (resultEl) resultEl.textContent = whWon(r.weekHoliday);
      if (subEl) {
        subEl.textContent = whNum(r.holidayHours) + " paid hours · " + whWon(r.monthHolidayPay) +
          " of the month · " + whWon(weekTotal) + " for a week with the hours worked";
      }

      setText("wh-weekhours", whHours(weekly) + " — " + whNum(hoursDay) + " h × " + days +
        (days === 1 ? " day" : " days"));
      setText("wh-holidayhours", whHours(r.holidayHours));
      setText("wh-weekwork", whWon(r.weekWork));
      setText("wh-weekholiday", whWon(r.weekHoliday));
      setText("wh-weektotal", whWon(weekTotal));
      setText("wh-monthwork", whHours(r.monthWork));
      setText("wh-monthholiday", whHours(r.monthHoliday));
      setText("wh-monthholidaypay", whWon(r.monthHolidayPay));
      setText("wh-monthtotal", whWon(r.monthTotal));
      setText("wh-effhourly", whWon(r.effHourly));
      setText("wh-year", whWon(r.year));

      if (!attended) setText("wh-status", whNum(weekly) + " hours — a day missed");
      else if (weekly < 15) setText("wh-status", whNum(weekly) + " hours — under the 15-hour line");
      else if (weekly > 40) setText("wh-status", whNum(weekly) + " hours — met, first 40 count");
      else setText("wh-status", whNum(weekly) + " hours — met");

      if (note) {
        var parts = [];
        if (!attended) {
          parts.push("You marked a scheduled day you did not work, so this week earns no holiday pay at all — the paid day off is for a week whose scheduled days were all worked, whatever the contract's hours.");
        } else if (weekly < 15) {
          parts.push("A contracted week under 15 hours is outside the paid holiday altogether (article 18(3)), so nothing is owed for this week. The test is the average of the last four weeks, so a short week inside a longer arrangement can still count if the average holds 15.");
        } else {
          parts.push("The paid day off is a fifth of the contracted week — " + whNum(weekly) + " ÷ 5 — and never more than an 8-hour day.");
          if (weekly > 40) {
            parts.push("Hours above 40 are overtime: they carry a 50% premium in a workplace of five or more, but they do not raise the holiday above 8 hours.");
          }
        }
        if (days > 5 && weekly >= 15 && attended) {
          parts.push("A contract that fixes " + days + " days a week points to the Supreme Court's 2025 ruling (2022다291153), which divides the week by the contracted days instead: " +
            whNum(r.rulingHours) + " paid hours and " + whWon(r.rulingHours * wage) + " a week — lower than the proportional figure shown here. Many payroll systems still use the proportional figure; ask yours which it applies.");
        } else if (days < 5 && weekly >= 15 && attended) {
          parts.push("With fewer than five contracted days the 2025 ruling still divides the week by five, so the proportional figure here stands.");
        }
        parts.push("The month is 4.345 weeks (365 ÷ 7 ÷ 12) with hours rounded to the whole — the convention that gives a 40-hour week its 209 hours.");
        note.textContent = parts.join(" ");
      }

      var body = $("wh-table-body");
      if (body) {
        var html = "";
        for (var t = 0; t < WH_TABLE.length; t++) {
          var hours = WH_TABLE[t];
          var row = whModel(wage, hours, 5, true);
          html += "<tr><td>" + hours + " h</td><td>" + whHours(row.holidayHours) + "</td><td>" +
            whWon(row.weekHoliday) + "</td><td>" + whWon(row.weekWork + row.weekHoliday) +
            "</td><td>" + (hours === 40 ? "<strong>" + whWon(row.monthTotal) + "</strong>" : whWon(row.monthTotal)) +
            "</td></tr>";
        }
        body.innerHTML = html;
      }
      setText("wh-table-cap", whWon(wage) + " an hour · 5-day week · paid to the won");
    };

    var whMin = $("wh-minwage");
    if (whMin) {
      whMin.addEventListener("click", function (e) {
        if (e && e.preventDefault) e.preventDefault();
        if ($("wh-wage")) $("wh-wage").value = "10320";
        whUpdate();
      });
    }

    var whRadios = wh.querySelectorAll('input[name="wh-attend"]');
    for (var wr = 0; wr < whRadios.length; wr++) {
      whRadios[wr].addEventListener("change", whUpdate);
    }
    onInput(["wh-wage", "wh-hours", "wh-days"], whUpdate);
    whUpdate();
  }

  /* ---------- 10. Korea annual leave (연차) and the unused-leave allowance ---------- */
  var al = $("al-calc");
  if (al) {
    /* Labour Standards Act art. 60. 15 days for a year at 80% attendance or better (60(1));
       one day for each full month of perfect attendance under a year, 11 at most (60(2));
       one more day for every two years of service past the first, 25 at most (60(4));
       leave lapses a year after it arises unless the employer was at fault (60(7)).
       The allowance is one day's ordinary wage per unused day — for a monthly salary,
       ordinary wage ÷ 209 hours for a 40-hour week (MOEL 1350, 18 Dec 2025) × the day. */
    var AL_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    var AL_FIELDS = ["al-service", "al-basis", "al-cycle", "al-grant", "al-extra", "al-next",
      "al-firstyear", "al-status"];

    var alWon = function (v) {
      if (!isFinite(v)) return "–";
      return (v < 0 ? "−₩" : "₩") + Math.round(Math.abs(v)).toLocaleString("en-US");
    };

    var alNum = function (v) {
      if (!isFinite(v)) return "–";
      var s = (Math.round(v * 10) / 10).toFixed(1);
      return s.slice(-2) === ".0" ? s.slice(0, -2) : s;
    };

    var alDays = function (n) { return alNum(n) + (Math.round(n * 10) / 10 === 1 ? " day" : " days"); };

    var alDate = function (dt) {
      return dt.getDate() + " " + AL_MON[dt.getMonth()] + " " + dt.getFullYear();
    };

    var alParse = function (s) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
      if (!m) return null;
      var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), da = parseInt(m[3], 10);
      var dt = new Date(y, mo - 1, da);
      if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== da) return null;
      return dt;
    };

    var alUTC = function (dt) { return Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()); };
    var alCount = function (a, b) { return Math.round((alUTC(b) - alUTC(a)) / 86400000); };

    var alAddYears = function (dt, n) {
      var y = dt.getFullYear() + n;
      var last = new Date(y, dt.getMonth() + 1, 0).getDate();
      return new Date(y, dt.getMonth(), Math.min(dt.getDate(), last));
    };
    var alAddDays = function (dt, n) {
      return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n);
    };
    var alMonths = function (hire, ref) {
      var m = (ref.getFullYear() - hire.getFullYear()) * 12 + (ref.getMonth() - hire.getMonth());
      if (ref.getDate() < hire.getDate()) m -= 1;
      return Math.max(0, m);
    };

    /* 15 days from the first full year, one more per two years after it, never above 25 */
    var alGrant = function (years) {
      return Math.min(25, 15 + Math.floor((Math.max(1, years) - 1) / 2));
    };

    var alSpan = function (years, months) {
      var parts = [];
      if (years > 0) parts.push(years + (years === 1 ? " year" : " years"));
      if (months > 0) parts.push(months + (months === 1 ? " month" : " months"));
      return parts.length ? parts.join(" ") : "under a month";
    };

    var alToday = function () {
      var t = new Date();
      var mm = t.getMonth() + 1, dd = t.getDate();
      return t.getFullYear() + "-" + (mm < 10 ? "0" : "") + mm + "-" + (dd < 10 ? "0" : "") + dd;
    };

    var alBlank = function (sub, noteText) {
      setText("al-result", "–");
      setText("al-result-sub", sub);
      for (var i = 0; i < AL_FIELDS.length; i++) setText(AL_FIELDS[i], "–");
      setText("al-note", noteText);
    };

    var alUpdate = function () {
      var hireEl = $("al-hire"), refEl = $("al-refer");
      var hire = alParse(hireEl ? hireEl.value : "");
      var ref = alParse(refEl ? refEl.value : "");
      var basisEl = document.querySelector('input[name="al-basis"]:checked');
      var basis = basisEl && basisEl.value === "calendar" ? "calendar" : "hire";

      if (!hire || !ref) {
        alBlank("Enter your hire date and the date to measure the leave at",
          "Put in the two dates and the leave year, the days granted and the next grant all appear here.");
        return;
      }
      var served = alCount(hire, ref);
      if (served < 0) {
        alBlank("The date to measure at is before the hire date",
          "The hire date comes first — swap the two dates and the figure appears.");
        return;
      }

      var months = alMonths(hire, ref);
      var years = Math.floor(months / 12);
      var remMonths = months % 12;
      setText("al-service", int(served) + " days · " + alSpan(years, remMonths));
      setText("al-basis", basis === "calendar" ? "Calendar year (1 Jan – 31 Dec)" : "Your hire date");

      var leaveDays, cycleStart, cycleEnd, extra, firstYear, status, nextStart, nextDays, note;

      if (basis === "calendar" && hire.getFullYear() < ref.getFullYear()) {
        cycleStart = new Date(ref.getFullYear(), 0, 1);
        cycleEnd = new Date(ref.getFullYear(), 11, 31);
        nextStart = new Date(ref.getFullYear() + 1, 0, 1);
        var nextYears = Math.floor(alMonths(hire, nextStart) / 12);
        nextDays = alGrant(nextYears);
        firstYear = "—";
        if (hire.getFullYear() === ref.getFullYear() - 1) {
          var worked = alCount(hire, new Date(hire.getFullYear(), 11, 31)) + 1;
          leaveDays = (15 * worked) / 365;
          extra = "—";
          status = "first calendar year — " + alNum(leaveDays) + " of 15 days";
          note = "Under a calendar year the first grant is proportional: 15 days × the " + int(worked) +
            " days worked in " + hire.getFullYear() + " ÷ 365 = " + alNum(leaveDays) +
            " days. From 1 January " + (ref.getFullYear() + 1) + " the leave becomes a full year's worth. Employers round this figure differently — some up, some to one decimal.";
        } else {
          var yJan = Math.floor(alMonths(hire, cycleStart) / 12);
          leaveDays = alGrant(yJan);
          var addC = leaveDays - 15;
          extra = addC > 0 ? "+" + addC + (addC === 1 ? " day" : " days") + " from service" : "—";
          status = yJan >= 21 ? "25 days — at the cap" :
            yJan >= 3 ? yJan + " years — 15 plus " + addC : yJan + (yJan === 1 ? " year" : " years") + " — 15 days";
          note = "On a calendar-year basis the figure is fixed on 1 January from the service you had then — " +
            alSpan(yJan, 0) + " — and runs to 31 December. The extra day starts in the year you complete three years, and 25 days is the ceiling from 21 years.";
        }
      } else if (years === 0) {
        cycleStart = hire;
        cycleEnd = alAddDays(alAddYears(hire, 1), -1);
        leaveDays = Math.min(11, months);
        extra = "—";
        firstYear = alDays(leaveDays) + " of 11 monthly days";
        status = alDays(leaveDays) + " — one a month";
        nextStart = alAddYears(hire, 1);
        nextDays = 15;
        note = "Under a year, one day arises for each full month of perfect attendance — " + alDays(months) +
          " so far, 11 at most — and those days can be taken only until the first anniversary of the hire date, when the first full year of 15 days begins.";
      } else {
        cycleStart = alAddYears(hire, years);
        cycleEnd = alAddDays(alAddYears(hire, years + 1), -1);
        leaveDays = alGrant(years);
        var add = leaveDays - 15;
        extra = add > 0 ? "+" + add + (add === 1 ? " day" : " days") + " from service" : "—";
        firstYear = "—";
        status = years >= 21 ? "25 days — at the cap" :
          years >= 3 ? years + " years — 15 plus " + add : years + (years === 1 ? " year" : " years") + " — 15 days";
        nextStart = alAddYears(hire, years + 1);
        nextDays = alGrant(years + 1);
        note = years >= 21
          ? "At " + alSpan(years, remMonths) + " the grant has reached the statutory ceiling of 25 days, which it holds from 21 years on."
          : "One day is added for every two full years of service after the first: 16 days from 3 years, 17 from 5, 18 from 7, and 25 from 21 years. The leave year runs from your hire anniversary, and an unused day lapses a year after it arises unless the employer was at fault.";
      }

      var spanSub = years > 0 ? years + (years === 1 ? " year" : " years") + " of service" :
        months > 0 ? months + (months === 1 ? " month" : " months") + " of service" : "under a month of service";
      setText("al-result", alDays(leaveDays));
      setText("al-result-sub", "for the leave year " + alDate(cycleStart) + " – " + alDate(cycleEnd) + " · " + spanSub);
      setText("al-cycle", alDate(cycleStart) + " – " + alDate(cycleEnd));
      setText("al-grant", alDays(leaveDays));
      setText("al-extra", extra);
      setText("al-next", alDate(nextStart) + " · " + alDays(nextDays));
      setText("al-firstyear", firstYear);
      setText("al-status", status);
      setText("al-note", note);
    };

    /* one day's ordinary wage × the days left unused */
    var alPayUpdate = function () {
      if (!$("al-unused")) return;
      var unused = Math.max(0, num($("al-unused"), 0));
      var modeEl = document.querySelector('input[name="al-wage"]:checked');
      var mode = modeEl && modeEl.value === "hourly" ? "hourly" : "monthly";
      var monthly = Math.max(0, num($("al-monthly"), 0));
      var hourlyIn = Math.max(0, num($("al-hourly"), 0));
      var dayHours = Math.min(12, Math.max(1, num($("al-dayhours"), 8)));
      var monthlyField = $("al-monthly-field"), hourlyField = $("al-hourly-field");
      if (monthlyField) monthlyField.style.display = mode === "monthly" ? "" : "none";
      if (hourlyField) hourlyField.style.display = mode === "hourly" ? "" : "none";

      var hourly = mode === "hourly" ? hourlyIn : monthly / 209;
      var noteEl = $("al-pay-note");
      if (!(hourly > 0)) {
        setText("al-pay-result", "–");
        setText("al-pay-sub", "Enter the ordinary wage your contract pays");
        setText("al-pay-hourly", "–");
        setText("al-pay-daily", "–");
        if (noteEl) noteEl.textContent = "Add the wage and the days and the allowance appears — the ordinary wage, not the average wage, unless your workplace's rules say otherwise.";
        return;
      }

      var daily = hourly * dayHours;
      var total = daily * unused;
      setText("al-pay-result", alWon(total));
      setText("al-pay-sub", alDays(unused) + " × " + alWon(daily) + " a day");
      setText("al-pay-hourly", alWon(hourly));
      setText("al-pay-daily", alWon(daily));

      if (noteEl) {
        var parts = [];
        if (mode === "monthly") {
          parts.push("Monthly ordinary wage " + alWon(monthly) + " ÷ 209 hours = " + alWon(hourly) +
            " an hour, × " + alNum(dayHours) + " hours = " + alWon(daily) + " for one day.");
          parts.push("209 is the convention for a 40-hour five-day week: 174 worked hours plus 35 paid weekly holidays.");
          if (dayHours !== 8) {
            parts.push("A " + alNum(dayHours) + "-hour day with a monthly salary assumes the same 209-hour month; if your contract's week is shorter than 40 hours, switch to the hourly mode for an exact figure.");
          }
        } else {
          parts.push("Your hourly ordinary wage " + alWon(hourlyIn) + " × " + alNum(dayHours) +
            " hours = " + alWon(daily) + " for one day. Use this mode when the contract's week is shorter than 40 hours, because the 209-hour divisor assumes a full week.");
        }
        if (unused > 25) {
          parts.push("More than 25 days means days carried across leave years — no single year grants more than 25.");
        }
        parts.push("Where the workplace's rules set average wage instead of ordinary wage, the amount is higher: average wage takes the last three months' pay, bonuses and allowances included.");
        noteEl.textContent = parts.join(" ");
      }
    };

    var alTodayBtn = $("al-today");
    if (alTodayBtn) {
      alTodayBtn.addEventListener("click", function (e) {
        if (e && e.preventDefault) e.preventDefault();
        if ($("al-refer")) $("al-refer").value = alToday();
        alUpdate();
      });
    }

    var alRadios = document.querySelectorAll('input[name="al-basis"]');
    for (var ar = 0; ar < alRadios.length; ar++) alRadios[ar].addEventListener("change", alUpdate);
    var alWageRadios = document.querySelectorAll('input[name="al-wage"]');
    for (var aw = 0; aw < alWageRadios.length; aw++) alWageRadios[aw].addEventListener("change", alPayUpdate);

    if ($("al-refer") && !$("al-refer").value) $("al-refer").value = alToday();
    onInput(["al-hire", "al-refer"], alUpdate);
    onInput(["al-unused", "al-monthly", "al-hourly", "al-dayhours"], alPayUpdate);
  }

  /* ---------- 11. Korea customs duty (해외직구 관세 · 부가세) ---------- */
  var cd = $("cd-calc");
  if (cd) {
    /* The bill, in the order Korea Customs works it out.
       1. Line: self-use goods with a 물품가격 of US$150 or less clear without an import
          declaration and pay nothing (관세법 제94조④, 제241조②3, 시행규칙 제45조②1).
          An express consignment from the United States gets US$200 (FTA 특례법 제29조,
          특송물품 고시 제9조①1); a postal item keeps US$150 whatever the origin.
       2. Over the line the whole parcel is taxed, not the excess: 과세가격 = goods +
          international freight + insurance (CIF) at the customs rate of the day.
       3. 간이세율 (관세법 제81조①, 시행령 제96조·별표2) folds duty and VAT into one rate —
          15% other goods, 18% clothing/footwear/textiles, 19% fur, 21% deer antler —
          and no 10% is added on top (부가세법 제27조⑧).
       4. Declared for import: duty = CIF × the item's rate, VAT = (CIF + duty) × 10%. */
    var CD_FIELDS = ["cd-declared", "cd-limit", "cd-over", "cd-cif-usd", "cd-cif-krw",
      "cd-duty", "cd-vat", "cd-tax", "cd-landed", "cd-rate", "cd-limit-krw"];

    var cdWon = function (v) {
      if (!isFinite(v)) return "–";
      return (v < 0 ? "−₩" : "₩") + Math.round(Math.abs(v)).toLocaleString("en-US");
    };

    var cdUsd = function (v, digits) {
      if (!isFinite(v)) return "–";
      var d = typeof digits === "number" ? digits : 0;
      return "$" + v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
    };

    var cdPct = function (v) {
      if (!isFinite(v)) return "–";
      var s = (Math.round(v * 10) / 10).toFixed(1);
      return (s.slice(-2) === ".0" ? s.slice(0, -2) : s) + "%";
    };

    var cdBlank = function (sub, noteText) {
      setText("cd-result", "–");
      setText("cd-result-sub", sub);
      for (var i = 0; i < CD_FIELDS.length; i++) setText(CD_FIELDS[i], "–");
      setText("cd-note", noteText);
    };

    var cdUpdate = function () {
      var price = num($("cd-price"), -1);
      var ship = Math.max(0, num($("cd-ship"), 0));
      var ins = Math.max(0, num($("cd-ins"), 0));
      var fx = num($("cd-fx"), 0);

      var routeEl = document.querySelector('input[name="cd-origin"]:checked');
      var route = routeEl ? routeEl.value : "other";
      var basisEl = document.querySelector('input[name="cd-basis"]:checked');
      var basis = basisEl ? basisEl.value : "simplified15";
      var dutyRate = Math.max(0, num($("cd-duty-rate"), 13));

      var dutyField = $("cd-duty-field");
      if (dutyField) dutyField.style.display = basis === "item" ? "" : "none";

      if (!(price > 0)) {
        cdBlank("Enter what you paid for the goods in US dollars",
          "The goods' own value decides everything: it is the figure tested against the US$150 line, and the postage is added to it once the parcel is over the line.");
        return;
      }
      if (!(fx > 0)) {
        cdBlank("Enter the exchange rate in won per US dollar",
          "Korea Customs converts the parcel at its own weekly rate. Put a rate in and every won figure appears.");
        return;
      }

      var limit = route === "us-express" ? 200 : 150;
      var limitLabel = route === "us-express" ? "$200 · express from the US"
        : route === "us-post" ? "$150 · post from the US" : "$150 · anywhere else";
      var declared = price;
      var cifUsd = declared + ship + ins;
      var cifKrw = cifUsd * fx;

      setText("cd-declared", cdUsd(declared));
      setText("cd-limit", limitLabel);
      setText("cd-over", declared > limit ? cdUsd(declared - limit) + " over" : cdUsd(limit - declared) + " of room");
      setText("cd-cif-usd", cdUsd(cifUsd));
      setText("cd-cif-krw", cdWon(cifKrw));
      setText("cd-limit-krw", "≈ " + cdWon(limit * fx));

      if (declared <= limit) {
        setText("cd-result", "₩0");
        setText("cd-result-sub", "Under the " + cdUsd(limit) + " line — no duty and no VAT on the goods");
        setText("cd-duty", "₩0");
        setText("cd-vat", "₩0");
        setText("cd-tax", "₩0");
        setText("cd-landed", cdWon(cifKrw));
        setText("cd-rate", "0%");
        setText("cd-note", "The line is tested on the goods' own value, not on the parcel with its postage — " +
          cdUsd(declared) + " of goods with " + cdUsd(ship) + " of postage still clears, and the postage is never refunded, just untaxed. " +
          (route === "us-express"
            ? "The US$200 line is the Korea–US consignment rule; the same order by post is held to US$150."
            : "An express consignment sent from the United States would get US$200 instead of US$150.") +
          " Two conditions ride along: the goods must be for your own use, in a self-use quantity, and anything on the manifest-route exclusion list — food, cosmetics, supplements, medicine, alcohol, tobacco — is declared whatever it costs.");
        return;
      }

      var duty = 0, vat = 0, total = 0, rateLabel = "";
      if (basis === "item") {
        duty = cifKrw * (dutyRate / 100);
        vat = (cifKrw + duty) * 0.1;
        total = duty + vat;
        rateLabel = "item rate " + cdPct(dutyRate) + " duty, then 10% VAT";
        setText("cd-duty", cdWon(duty));
        setText("cd-vat", cdWon(vat));
      } else {
        var simplified = basis === "simplified18" ? 18 : 15;
        total = cifKrw * (simplified / 100);
        rateLabel = "simplified rate " + simplified + "% (duty and VAT together)";
        setText("cd-duty", "in the " + simplified + "% rate");
        setText("cd-vat", "in the " + simplified + "% rate");
      }

      var landed = cifKrw + total;
      setText("cd-result", cdWon(total));
      setText("cd-result-sub", rateLabel + " on " + cdWon(cifKrw));
      setText("cd-tax", cdWon(total));
      setText("cd-landed", cdWon(landed));
      setText("cd-rate", cdPct((total / cifKrw) * 100));

      /* the same parcel on the other routes, so the choice is visible */
      var alt15 = cifKrw * 0.15;
      var alt18 = cifKrw * 0.18;
      var altDuty = cifKrw * (dutyRate / 100);
      var altItem = altDuty + (cifKrw + altDuty) * 0.1;
      setText("cd-note", "Above the " + cdUsd(limit) + " line the whole dutiable value is taxed — goods, postage and insurance — not just the " +
        cdUsd(declared - limit) + " over it. On " + cdWon(cifKrw) + " the routes give " + cdWon(alt15) + " at 15%, " +
        cdWon(alt18) + " at 18%, and " + cdWon(altItem) + " where a " + cdPct(dutyRate) + " tariff line is followed by 10% VAT on the duty-added value. " +
        "Simplified rates belong to postal and 탁송 consignments; a parcel declared for import is rated by its tariff line, and customs will not apply the simplified rate to commercial quantities or high-value goods.");
    };

    var cdRoutes = document.querySelectorAll('input[name="cd-origin"]');
    for (var cr = 0; cr < cdRoutes.length; cr++) cdRoutes[cr].addEventListener("change", cdUpdate);
    var cdBases = document.querySelectorAll('input[name="cd-basis"]');
    for (var cb = 0; cb < cdBases.length; cb++) cdBases[cb].addEventListener("change", cdUpdate);
    onInput(["cd-price", "cd-ship", "cd-ins", "cd-fx", "cd-duty-rate"], cdUpdate);
  }

  /* ---------- 12. Aspect ratio: read it, scale it, crop to it ---------- */
  var ar = $("ar-calc");
  if (ar) {
    /* Pure arithmetic: a ratio is one number divided by the other, and a resize keeps
       that number. The common-ratio list is the set of shapes cameras, players and
       social feeds actually use, so a figure like 1.778 is named 16:9 for you. */
    var AR_COMMON = [[1, 1], [5, 4], [4, 3], [3, 2], [16, 10], [16, 9], [21, 9], [239, 100],
      [4, 5], [2, 3], [3, 4], [9, 16], [1, 2], [5, 8]];

    var arGcd = function (a, b) {
      a = Math.round(Math.abs(a)); b = Math.round(Math.abs(b));
      while (b) { var t = a % b; a = b; b = t; }
      return a || 1;
    };

    var arFmt = function (v, digits) {
      if (!isFinite(v)) return "–";
      var d = typeof digits === "number" ? digits : 0;
      var s = v.toFixed(d);
      if (d > 0) s = s.replace(/\.?0+$/, "");
      return s;
    };

    var arPx = function (v) {
      if (!isFinite(v)) return "–";
      return Math.round(v).toLocaleString("en-US");
    };

    var arDims = function (w, h) { return arPx(w) + " × " + arPx(h) + " px"; };

    var arMegapixels = function (w, h) {
      if (!(w > 0) || !(h > 0)) return "–";
      return arFmt((w * h) / 1000000, 2) + " MP";
    };

    var arClosest = function (dec) {
      var best = null;
      for (var i = 0; i < AR_COMMON.length; i++) {
        var a = AR_COMMON[i][0], b = AR_COMMON[i][1];
        var r = a / b;
        var off = Math.abs(r - dec) / dec;
        if (!best || off < best.off) best = { a: a, b: b, r: r, off: off };
      }
      return best;
    };

    var arLabel = function (a, b) { return a + ":" + b; };

    var arOrientation = function (w, h) {
      if (w === h) return "Square";
      return w > h ? "Landscape (wider than tall)" : "Portrait (taller than wide)";
    };

    var arBlank = function (ids, sub, noteId, noteText) {
      for (var i = 0; i < ids.length; i++) setText(ids[i], "–");
      if (sub) setText(sub, "–");
      if (noteId) setText(noteId, noteText);
    };

    /* --- 12a. what ratio is this? --- */
    var arRead = function () {
      var w = num($("ar-w"), 0), h = num($("ar-h"), 0);
      if (!(w > 0) || !(h > 0)) {
        arBlank(["ar-ratio", "ar-decimal", "ar-megapixels", "ar-orientation", "ar-closest"], null, "ar-note",
          "Put in the width and height in pixels — the ratio, the megapixels and the shape that matches appear here.");
        return;
      }
      var g = arGcd(w, h);
      setText("ar-ratio", arLabel(Math.round(w / g), Math.round(h / g)));
      setText("ar-decimal", arFmt(w / h, 3) + " : 1");
      setText("ar-megapixels", arMegapixels(w, h));
      setText("ar-orientation", arOrientation(w, h));
      var near = arClosest(w / h);
      var offPct = near.off * 100;
      var exact = Math.abs(near.a / near.b - w / h) < 1e-9;
      setText("ar-closest", exact ? arLabel(near.a, near.b) + " — exact"
        : arLabel(near.a, near.b) + " — off by " + arFmt(offPct, 1) + "%");
      setText("ar-note", exact
        ? "Simplified by the greatest common divisor: both sides divide by " + arPx(g) + ", which leaves " + arLabel(Math.round(w / g), Math.round(h / g)) + ". Any multiple of it keeps the same shape — that is what resizing without distortion means."
        : "Reduced in whole numbers this is " + arLabel(Math.round(w / g), Math.round(h / g)) +"; the nearest shape in common use is " + arLabel(near.a, near.b) + ", which differs by " + arFmt(offPct, 1) + "%. Force it to " + arLabel(near.a, near.b) + " and a little is cropped or added.");
    };

    /* --- 12b. resize to a ratio --- */
    var arRatio = function () {
      var a = num($("ar-rw"), 0), b = num($("ar-rh"), 0);
      return a > 0 && b > 0 ? { a: a, b: b, r: a / b } : null;
    };

    var arScale = function (source, value) {
      var ratio = arRatio();
      var wEl = $("ar-neww"), hEl = $("ar-newh");
      if (!ratio) {
        arBlank(["ar-dim", "ar-fit-dim", "ar-fit-bars", "ar-scale-note"], null, null, null);
        setText("ar-scale-note", "Give the ratio as two numbers — 16:9, 4:5, 2.39:1 all work.");
        setText("ar-dim", "–"); setText("ar-fit-dim", "–");
        return;
      }
      if (source === "width") {
        var w = num(wEl, 0);
        if (w > 0 && hEl) hEl.value = String(Math.round(w / ratio.r));
      } else if (source === "height") {
        var h = num(hEl, 0);
        if (h > 0 && wEl) wEl.value = String(Math.round(h * ratio.r));
      } else {
        var w2 = num(wEl, 0);
        if (w2 > 0 && hEl) hEl.value = String(Math.round(w2 / ratio.r));
      }

      var outW = num(wEl, 0), outH = num(hEl, 0);
      setText("ar-dim", outW > 0 && outH > 0 ? arDims(outW, outH) : "–");
      setText("ar-megapixels-out", arMegapixels(outW, outH));

      /* the same ratio fitted inside a box */
      var boxW = num($("ar-box-w"), 0), boxH = num($("ar-box-h"), 0);
      if (boxW > 0 && boxH > 0) {
        var fitW = boxW, fitH = Math.round(boxW / ratio.r);
        if (fitH > boxH) { fitH = boxH; fitW = Math.round(boxH * ratio.r); }
        setText("ar-fit-dim", arDims(fitW, fitH));
        var barX = Math.max(0, Math.round((boxW - fitW) / 2));
        var barY = Math.max(0, Math.round((boxH - fitH) / 2));
        setText("ar-fit-bars", barX === 0 && barY === 0 ? "fills the box"
          : barX > 0 ? arPx(barX) + " px of space at each side" : arPx(barY) + " px of space above and below");
      } else {
        setText("ar-fit-dim", "–");
        setText("ar-fit-bars", "–");
      }

      var ratioText = arLabel(arFmt(ratio.a, 2), arFmt(ratio.b, 2));
      setText("ar-scale-note", "A " + ratioText + " frame is " + arFmt(ratio.r, 3) + " times as wide as it is tall, so " +
        arPx(outW) + " px wide comes to " + arPx(outW / ratio.r) + " px tall. Every pixel keeps its shape; only the count changes. " +
        "Round to the nearest whole pixel and the ratio drifts by a fraction of one percent, which no player or feed shows.");
    };

    /* --- 12c. crop to a ratio --- */
    var arCrop = function () {
      var w = num($("ar-src-w"), 0), h = num($("ar-src-h"), 0);
      var a = num($("ar-crop-rw"), 0), b = num($("ar-crop-rh"), 0);
      if (!(w > 0) || !(h > 0) || !(a > 0) || !(b > 0)) {
        setText("ar-crop-dim", "–");
        setText("ar-crop-cut", "–");
        setText("ar-crop-note", "Give the source size and the ratio you need — the largest crop of that shape appears here.");
        return;
      }
      var target = a / b;
      var source = w / h;
      var cropW, cropH, cutX = 0, cutY = 0;
      if (Math.abs(source - target) < 1e-9) {
        cropW = w; cropH = h;
      } else if (source > target) {
        cropH = h; cropW = Math.round(h * target); cutX = Math.round((w - cropW) / 2);
      } else {
        cropW = w; cropH = Math.round(w / target); cutY = Math.round((h - cropH) / 2);
      }
      setText("ar-crop-dim", arDims(cropW, cropH));
      setText("ar-crop-cut", cropW === w && cropH === h ? "nothing to cut"
        : cutX > 0 ? arPx(cutX) + " px cut from each side" : arPx(cutY) + " px cut from top and bottom");
      setText("ar-crop-note", (cropW === w && cropH === h)
        ? "The source is already " + arLabel(a, b) + ", so a crop keeps all of it."
        : "Centring the " + arLabel(a, b) + " crop on " + arDims(w, h) + " keeps " + arDims(cropW, cropH) +
          " and loses " + (cutX > 0 ? arPx(cutX * 2) + " px of width" : arPx(cutY * 2) + " px of height") +
          ". Off-centre subjects need the crop moved, which this arithmetic cannot see — check the edges before you export.");
    };

    onInput(["ar-w", "ar-h"], arRead);
    onInput(["ar-rw", "ar-rh"], function () { arScale("width"); });
    onInput(["ar-box-w", "ar-box-h"], function () { arScale("none"); });
    onInput(["ar-src-w", "ar-src-h", "ar-crop-rw", "ar-crop-rh"], arCrop);

    /* typing a width sets the height and the other way round, so the two never disagree */
    var arWidthEl = $("ar-neww"), arHeightEl = $("ar-newh");
    if (arWidthEl) arWidthEl.addEventListener("input", function () { arScale("width"); });
    if (arHeightEl) arHeightEl.addEventListener("input", function () { arScale("height"); });
    if (arWidthEl) arScale("width");

    var arPresets = document.querySelectorAll("[data-ar-preset]");
    for (var ap = 0; ap < arPresets.length; ap++) {
      arPresets[ap].addEventListener("click", function (e) {
        if (e && e.preventDefault) e.preventDefault();
        var parts = String(this.getAttribute("data-ar-preset") || "").split(":");
        if (parts.length !== 2) return;
        if ($("ar-rw")) $("ar-rw").value = parts[0];
        if ($("ar-rh")) $("ar-rh").value = parts[1];
        arScale("width");
      });
    }
  }

  /* ---------- 13. Korea loan repayment: equal payment, equal principal, interest only ---------- */
  var ln = $("ln-calc");
  if (ln) {
    /* A month's interest is the balance still owed × the monthly rate. What the payment
       does not cover stays on the balance. Everything else — the three repayment methods,
       the DSR check and the prepayment fee — is built on that one loop. */
    var lnWon = function (v) {
      if (!isFinite(v)) return "–";
      var neg = v < 0;
      return (neg ? "−₩" : "₩") + Math.round(Math.abs(v)).toLocaleString("en-US");
    };

    var lnPct = function (v) {
      if (!isFinite(v)) return "–";
      return (Math.round(v * 10) / 10).toFixed(1) + "%";
    };

    var lnMethod = function () {
      var el = ln.querySelector('input[name="ln-method"]:checked');
      return el ? el.value : "equal";
    };

    var lnPlan = function (P, rate, months, grace, method) {
      var i = rate / 100 / 12;
      var rows = [];
      var bal = P;
      var total = 0;
      var m, interest, principal;

      if (method === "bullet") {
        for (m = 0; m < months; m++) {
          interest = bal * i;
          principal = m === months - 1 ? bal : 0;
          bal = bal - principal;
          total += interest;
          rows.push({ i: interest, p: principal, bal: bal });
        }
        return { rows: rows, interest: total };
      }

      var amort = months - grace;
      var per = amort > 0 ? P / amort : 0;
      var payment = 0;
      if (method === "equal" && amort > 0) {
        payment = i === 0 ? P / amort : P * i / (1 - Math.pow(1 + i, -amort));
      }

      for (m = 0; m < months; m++) {
        interest = bal * i;
        principal = 0;
        if (m >= grace && amort > 0) {
          if (method === "equal") {
            principal = payment - interest;
          } else {
            principal = per;
          }
          if (principal > bal || m === months - 1) principal = bal;
        }
        bal = bal - principal;
        if (bal < 0) bal = 0;
        total += interest;
        rows.push({ i: interest, p: principal, bal: bal });
      }
      return { rows: rows, interest: total };
    };

    var lnSummary = function (P, rate, months, grace, method) {
      var plan = lnPlan(P, rate, months, grace, method);
      var rows = plan.rows;
      var m;
      var monthlyIndex = method === "bullet" ? 0 : Math.min(grace, months - 1);
      var monthly = rows[monthlyIndex] ? rows[monthlyIndex].i + rows[monthlyIndex].p : 0;
      var last = rows.length ? rows[rows.length - 1].i + rows[rows.length - 1].p : 0;
      var y1i = 0, y1p = 0;
      for (m = 0; m < Math.min(12, rows.length); m++) { y1i += rows[m].i; y1p += rows[m].p; }
      return {
        rows: rows,
        months: months,
        monthly: monthly,
        last: last,
        interest: plan.interest,
        total: P + plan.interest,
        share: P > 0 ? plan.interest / P * 100 : 0,
        firstInterest: rows.length ? rows[0].i : 0,
        firstPrincipal: rows.length ? rows[0].p : 0,
        year1Interest: y1i,
        year1Principal: y1p
      };
    };

    var lnMethodName = function (m) {
      return m === "principal" ? "Equal principal" : m === "bullet" ? "Interest only" : "Equal payment";
    };

    var lnRead = function () {
      var P = Math.max(0, num($("ln-amount"), 0));
      var rate = Math.max(0, Math.min(50, num($("ln-rate"), 0)));
      var years = Math.max(0, Math.min(50, num($("ln-years"), 0)));
      var months = Math.round(years * 12);
      var grace = Math.round(Math.max(0, num($("ln-grace"), 0)));
      if (months > 0) grace = Math.min(grace, months - 1);
      else grace = 0;
      return { P: P, rate: rate, years: years, months: months, grace: grace, method: lnMethod() };
    };

    var lnNote = function (q, s) {
      var head = "Every month the interest is the balance still owed × the monthly rate (" +
        (Math.round(q.rate / 12 * 10000) / 10000).toFixed(4) + "%), and what the payment does not cover comes off the principal. ";
      if (q.method === "bullet") {
        return "Only interest is paid until the end, so the balance never moves: " + lnWon(s.monthly) +
          " a month for " + q.months + " months and then the whole " + lnWon(q.P) + " at once. " +
          "It is the cheapest month and the most expensive loan — the interest alone comes to " +
          lnWon(s.interest) + ", " + lnPct(s.share) + " of what was borrowed.";
      }
      if (q.method === "principal") {
        return head + "Equal principal takes the same slice of the loan every month — " + lnWon(s.rows[0].p) +
          " here — so the payment starts high and falls: " + lnWon(s.monthly) + " in the first month down to " +
          lnWon(s.last) + " in the last. The balance drops faster than under equal payment, which is why the interest is " +
          lnWon(s.interest) + " rather than more.";
      }
      return head + "The first month takes " + lnWon(s.firstInterest) + " of interest and only " + lnWon(s.firstPrincipal) +
        " off the balance, so the first year pays " + lnWon(s.year1Interest) + " in interest and " + lnWon(s.year1Principal) +
        " off the loan. The same amount leaves the account for " + q.months + " months; the share that is interest shrinks every month.";
    };

    var lnUpdate = function () {
      var q = lnRead();
      var ids = ["ln-monthly", "ln-monthly-sub", "ln-borrowed", "ln-total-int", "ln-total-paid", "ln-share",
        "ln-first-interest", "ln-first-principal", "ln-last-pay", "ln-year1-interest", "ln-year1-principal",
        "ln-count", "ln-note"];
      var z;
      if (!(q.P > 0) || !(q.months > 0)) {
        for (z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("ln-monthly-sub", "Enter how much you borrow and for how long");
        setText("ln-note", "The plan appears as soon as there is an amount and a term — the rate can be 0%.");
        lnCompare(); lnSchedule(); lnRates(); lnPrepay(); lnDsr();
        return;
      }

      var s = lnSummary(q.P, q.rate, q.months, q.grace, q.method);
      setText("ln-monthly", lnWon(s.monthly));
      var sub;
      if (q.method === "bullet") {
        sub = "interest only each month · " + lnWon(q.P) + " falls due in the last one · interest " +
          lnWon(s.interest) + " (" + lnPct(s.share) + " of the loan)";
      } else if (q.grace > 0) {
        sub = "a month after " + q.grace + " months of interest only · " + lnWon(s.total) + " over " +
          q.years + " years · interest is " + lnPct(s.share) + " of the loan";
      } else {
        sub = "a month · " + lnWon(s.total) + " over " + q.years + " years · interest is " +
          lnPct(s.share) + " of the loan";
      }
      setText("ln-monthly-sub", sub);
      setText("ln-borrowed", lnWon(q.P));
      setText("ln-total-int", lnWon(s.interest));
      setText("ln-total-paid", lnWon(s.total));
      setText("ln-share", lnPct(s.share));
      setText("ln-first-interest", lnWon(s.firstInterest));
      setText("ln-first-principal", lnWon(s.firstPrincipal));
      setText("ln-last-pay", lnWon(s.last));
      setText("ln-year1-interest", lnWon(s.year1Interest));
      setText("ln-year1-principal", lnWon(s.year1Principal));
      setText("ln-count", q.months + " monthly payments");
      setText("ln-note", lnNote(q, s));

      lnCompare(); lnSchedule(); lnRates(); lnPrepay(); lnDsr();
    };

    /* --- 13a. the three methods side by side --- */
    var lnCompare = function () {
      var q = lnRead();
      var ids = ["ln-eq-pay", "ln-eq-int", "ln-eq-total", "ln-eq-share",
        "ln-pr-pay", "ln-pr-int", "ln-pr-total", "ln-pr-share",
        "ln-bl-pay", "ln-bl-int", "ln-bl-total", "ln-bl-share"];
      var z;
      if (!(q.P > 0) || !(q.months > 0)) {
        for (z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("ln-cmp-gap", "–");
        setText("ln-cmp-note", "The comparison appears once there is an amount and a term.");
        return;
      }
      var eq = lnSummary(q.P, q.rate, q.months, q.grace, "equal");
      var pr = lnSummary(q.P, q.rate, q.months, q.grace, "principal");
      var bl = lnSummary(q.P, q.rate, q.months, q.grace, "bullet");
      var set = function (key, s) {
        setText("ln-" + key + "-pay", lnWon(s.monthly));
        setText("ln-" + key + "-int", lnWon(s.interest));
        setText("ln-" + key + "-total", lnWon(s.total));
        setText("ln-" + key + "-share", lnPct(s.share));
      };
      set("eq", eq); set("pr", pr); set("bl", bl);
      setText("ln-cmp-gap", "Equal principal saves " + lnWon(eq.interest - pr.interest) + " of interest over equal payment");
      setText("ln-cmp-note", "Same " + lnWon(q.P) + " at " + q.rate + "% over " + q.years + " years: equal payment costs " +
        lnWon(eq.interest - pr.interest) + " more interest than equal principal, and " + lnWon(bl.interest - eq.interest) +
        " less than paying only interest. Equal principal is cheaper because the balance falls faster, but the first payment is " +
        lnWon(pr.monthly - eq.monthly) + " higher — that is the whole trade.");
    };

    /* --- 13b. year by year --- */
    var lnSchedule = function () {
      var q = lnRead();
      var body = $("ln-schedule-body");
      if (!body) return;
      if (!(q.P > 0) || !(q.months > 0)) {
        body.innerHTML = "";
        setText("ln-schedule-sub", "–");
        setText("ln-schedule-note", "The year-by-year balance appears once there is an amount and a term.");
        return;
      }
      setText("ln-schedule-sub", lnMethodName(q.method) + " on " + lnWon(q.P) + " at " + q.rate + "% over " + q.years + " years");
      var s = lnSummary(q.P, q.rate, q.months, q.grace, q.method);
      var rows = s.rows;
      var years = Math.ceil(rows.length / 12);
      var html = "";
      var y, k, start, end, yi, yp;
      for (y = 0; y < years; y++) {
        start = y * 12;
        end = Math.min(start + 12, rows.length);
        yi = 0; yp = 0;
        for (k = start; k < end; k++) { yi += rows[k].i; yp += rows[k].p; }
        html += "<tr><td>" + (y + 1) + "</td><td>" + lnWon(yi + yp) + "</td><td>" + lnWon(yi) +
          "</td><td>" + lnWon(rows[end - 1].bal) + "</td></tr>";
      }
      body.innerHTML = html;

      var halfMonth = Math.min(rows.length, Math.round(rows.length / 2));
      var halfBal = rows[halfMonth - 1].bal;
      var paidByHalf = 0;
      for (k = 0; k < halfMonth; k++) paidByHalf += rows[k].i;
      setText("ln-schedule-note", "Halfway through — after " + halfMonth + " payments — " + lnWon(halfBal) +
        " is still owed, " + lnPct(q.P > 0 ? halfBal / q.P * 100 : 0) + " of what you borrowed, and " +
        lnWon(paidByHalf) + " of the " + lnWon(s.interest) + " interest has already been paid.");
    };

    /* --- 13c. what a rate move does --- */
    var lnRates = function () {
      var q = lnRead();
      var ids = ["ln-low-label", "ln-low-pay", "ln-low-int", "ln-base-label", "ln-base-pay", "ln-base-int",
        "ln-high-label", "ln-high-pay", "ln-high-int"];
      var z;
      if (!(q.P > 0) || !(q.months > 0)) {
        for (z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("ln-rate-note", "The rate table appears once there is an amount and a term.");
        return;
      }
      var lowRate = Math.max(0, q.rate - 1);
      var highRate = q.rate + 1;
      var low = lnSummary(q.P, lowRate, q.months, q.grace, q.method);
      var base = lnSummary(q.P, q.rate, q.months, q.grace, q.method);
      var high = lnSummary(q.P, highRate, q.months, q.grace, q.method);
      setText("ln-low-label", lowRate + "%");
      setText("ln-low-pay", lnWon(low.monthly));
      setText("ln-low-int", lnWon(low.interest));
      setText("ln-base-label", q.rate + "%");
      setText("ln-base-pay", lnWon(base.monthly));
      setText("ln-base-int", lnWon(base.interest));
      setText("ln-high-label", highRate + "%");
      setText("ln-high-pay", lnWon(high.monthly));
      setText("ln-high-int", lnWon(high.interest));
      setText("ln-rate-note", "One point either way on the same loan: at " + lowRate + "% the month is " +
        lnWon(low.monthly) + ", at " + highRate + "% it is " + lnWon(high.monthly) + ". Over the whole term the interest differs by " +
        lnWon(high.interest - low.interest) + " — why a fixed rate for longer is worth a small premium when the payment is near what you can carry.");
    };

    /* --- 13d. paying it off early --- */
    var lnPrepay = function () {
      var q = lnRead();
      var amount = Math.max(0, num($("ln-prepay-amount"), 0));
      var feeRate = Math.max(0, num($("ln-prepay-rate"), 0));
      var atMonth = Math.round(Math.max(0, num($("ln-prepay-month"), 0)));
      var ids = ["ln-prepay-fee", "ln-prepay-sub", "ln-prepay-balance", "ln-prepay-interest-left", "ln-prepay-note", "ln-prepay-fee-share"];
      var z;
      if (!(q.P > 0) || !(q.months > 0) || !(amount > 0)) {
        for (z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("ln-prepay-sub", "Enter an amount to repay early");
        setText("ln-prepay-note", "The fee appears once there is a loan and an amount.");
        return;
      }
      var s = lnSummary(q.P, q.rate, q.months, q.grace, q.method);
      var rows = s.rows;
      var index = Math.min(atMonth, rows.length);
      var balance = index > 0 ? rows[index - 1].bal : q.P;
      var interestLeft = 0;
      var k;
      for (k = index; k < rows.length; k++) interestLeft += rows[k].i;

      var monthsLeft = Math.max(0, 36 - atMonth);
      var fee = amount * feeRate / 100 * (monthsLeft / 36);
      setText("ln-prepay-fee", lnWon(fee));
      setText("ln-prepay-sub", atMonth >= 36
        ? "nothing — after three years the fee has to be zero"
        : "the fee on " + lnWon(amount) + " repaid " + atMonth + " months in");
      setText("ln-prepay-balance", lnWon(balance));
      setText("ln-prepay-interest-left", lnWon(interestLeft));
      setText("ln-prepay-fee-share", amount > 0 ? lnPct(fee / amount * 100) + " of the sum you repay" : "–");

      var note;
      if (atMonth >= 36) {
        note = "Past the third year no Korean lender may charge a prepayment fee (금융소비자보호법 제20조 제1항 제4호), so the only question left is whether the money earns more where it is.";
      } else {
        note = "The fee is the sum you repay × the fee rate × the months left of the three years ÷ 36 — every bank writes the formula the same way, and none may charge it after 36 months. " +
          "Against a fee of " + lnWon(fee) + " sit the " + lnWon(interestLeft) + " of interest left in this plan";
        if (amount >= balance) note += ", and clearing the balance removes all of that interest — the fee is charged on the " + lnWon(balance) + " outstanding, not on the larger sum.";
        else note += ", so repaying part of the balance is worth doing as long as the fee is the smaller number.";
      }
      setText("ln-prepay-note", note);
    };

    /* --- 13e. DSR: whether a bank can lend it --- */
    var lnDsr = function () {
      var q = lnRead();
      var income = Math.max(0, num($("ln-income"), 0));
      var other = Math.max(0, num($("ln-other"), 0));
      var stressEl = $("ln-stress");
      var stress = stressEl ? Math.max(0, num(stressEl, 0)) : 0;
      var capEl = $("ln-cap");
      var cap = capEl ? num(capEl, 40) : 40;
      var ids = ["ln-dsr-pct", "ln-dsr-sub", "ln-dsr-cap", "ln-dsr-newfy", "ln-dsr-plain", "ln-dsr-max", "ln-dsr-note"];
      var z;
      if (!(q.P > 0) || !(q.months > 0) || !(income > 0)) {
        for (z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("ln-dsr-note", "Enter a yearly income above — the DSR appears once there is a loan to test.");
        return;
      }
      var base = lnSummary(q.P, q.rate, q.months, q.grace, q.method);
      var stressed = lnSummary(q.P, q.rate + stress, q.months, q.grace, q.method);
      var firstYear = base.year1Interest + base.year1Principal;
      var firstYearStress = stressed.year1Interest + stressed.year1Principal;
      var dsr = (firstYear + other) / income * 100;
      var dsrStress = (firstYearStress + other) / income * 100;
      var allowed = income * cap / 100 - other;

      var unit = lnSummary(1000000, q.rate + stress, q.months, q.grace, q.method);
      var unitFirstYear = unit.year1Interest + unit.year1Principal;
      var maxLoan = unitFirstYear > 0 ? allowed / unitFirstYear * 1000000 : 0;
      maxLoan = Math.floor(maxLoan / 10000) * 10000;

      setText("ln-dsr-pct", lnPct(dsrStress));
      setText("ln-dsr-sub", "with the " + stress + "% stress rate added · the cap here is " + cap + "%");
      setText("ln-dsr-plain", lnPct(dsr));
      setText("ln-dsr-cap", lnWon(income * cap / 100) + " a year");
      setText("ln-dsr-newfy", lnWon(firstYearStress));
      setText("ln-dsr-max", allowed > 0
        ? lnWon(Math.max(0, maxLoan))
        : "nothing — the other repayments already use the whole cap");

      var note = "DSR is every loan's principal and interest for a year ÷ your income. Banks are held to 40% and the second-tier lenders to 50%, and the rule bites once your total borrowing passes ₩100,000,000 — below that the ratio is not applied to you. " +
        "The stress rate is not interest you pay: it is added only to that calculation, so this loan at " + q.rate.toFixed(2) + "% is tested as if it cost " + (q.rate + stress).toFixed(2) + "%. ";
      if (q.method === "bullet") {
        note += "Banks do not score an interest-only loan on the interest alone — they spread the principal across the remaining term, so the DSR a branch calculates will be higher than the first-year figure used here.";
      } else {
        note += "The figure used here is the first twelve payments of the plan above; a branch applies the same rule with its own fees and insurance and may weigh the term differently.";
      }
      setText("ln-dsr-note", note);
    };

    var lnMethods = ln.querySelectorAll('input[name="ln-method"]');
    for (var lm = 0; lm < lnMethods.length; lm++) lnMethods[lm].addEventListener("change", lnUpdate);
    onInput(["ln-amount", "ln-rate", "ln-years", "ln-grace"], lnUpdate);
    onInput(["ln-prepay-amount", "ln-prepay-rate", "ln-prepay-month"], lnPrepay);
    onInput(["ln-income", "ln-other", "ln-stress", "ln-cap"], lnDsr);
  }

  /* ---------- 14. Dividend yield, after-tax income, income goal and DRIP compounding ---------- */
  var dv = $("dv-calc");
  if (dv) {
    var dvCur = function () {
      var el = dv.querySelector('input[name="dv-currency"]:checked');
      return el && el.value === "usd" ? "usd" : "krw";
    };

    var dvSym = function () { return dvCur() === "usd" ? "$" : "₩"; };

    var dvMoney = function (v, digits) {
      if (!isFinite(v)) return "–";
      var d = typeof digits === "number" ? digits : 0;
      var neg = v < 0;
      var abs = Math.abs(v);
      var body = d > 0
        ? abs.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })
        : Math.round(abs).toLocaleString("en-US");
      return (neg ? "−" : "") + dvSym() + body;
    };

    var dvRate = function (v) {
      if (!isFinite(v)) return "–";
      return String(Math.round(v * 100) / 100);
    };

    var dvPct = function (v, digits) {
      if (!isFinite(v)) return "–";
      var d = typeof digits === "number" ? digits : 2;
      return (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d) + "%";
    };

    var dvRead = function () {
      return {
        amount: Math.max(0, num($("dv-amount"), 0)),
        price: Math.max(0, num($("dv-price"), 0)),
        dps: Math.max(0, num($("dv-dps"), 0)),
        tax: Math.max(0, Math.min(60, num($("dv-tax"), 15.4)))
      };
    };

    /* --- 14a. Yield, shares and after-tax income --- */
    var dvUpdate = function () {
      setText("dv-amount-affix", dvSym());
      setText("dv-price-affix", dvSym());
      setText("dv-dps-affix", dvSym());

      var q = dvRead();
      var ids = ["dv-yield", "dv-yield-sub", "dv-shares", "dv-invested", "dv-left", "dv-gross",
        "dv-taxed", "dv-net", "dv-month", "dv-netyield"];
      var z;
      if (!(q.amount > 0) || !(q.price > 0)) {
        for (z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("dv-yield-sub", "Enter an amount to invest and a share price");
        setText("dv-note", "The yield is the annual dividend per share divided by the share price — enter a price and the dividend to see it.");
        return;
      }

      var shares = Math.floor(q.amount / q.price + 1e-9);
      var invested = shares * q.price;
      var left = q.amount - invested;
      var y = q.dps / q.price * 100;
      var gross = shares * q.dps;
      var taxAmt = gross * q.tax / 100;
      var net = gross - taxAmt;
      var netYield = y * (1 - q.tax / 100);
      var month = net / 12;

      setText("dv-yield", dvPct(y));
      setText("dv-yield-sub", dvMoney(q.dps) + " a year on a " + dvMoney(q.price) + " share · after tax (" + dvRate(q.tax) + "%), " + dvPct(netYield));
      setText("dv-shares", int(shares) + (shares === 1 ? " share" : " shares"));
      setText("dv-invested", dvMoney(invested));
      setText("dv-left", dvMoney(left));
      setText("dv-gross", dvMoney(gross));
      setText("dv-taxed", dvMoney(-taxAmt) + " (" + dvRate(q.tax) + "%)");
      setText("dv-net", dvMoney(net));
      setText("dv-month", dvMoney(month));
      setText("dv-netyield", dvPct(netYield));

      var note;
      if (!(q.dps > 0)) {
        note = dvMoney(q.price) + " buys " + int(shares) + " shares for " + dvMoney(invested) + ", but a share paying no dividend gives a yield of 0.00% — there is nothing to reinvest. Enter the annual dividend per share.";
      } else {
        var taxLine;
        if (q.tax === 15.4) {
          taxLine = "A Korean listed share is withheld at source at 15.4% — 14% income tax plus 1.4% local income tax. ";
        } else if (q.tax === 15) {
          taxLine = "A US listed share is withheld at 15% by the United States under the Korea–US tax treaty, which covers the Korean 14% so nothing more is taken. ";
        } else if (q.tax === 0) {
          taxLine = "With no tax applied, ";
        } else {
          taxLine = "With " + dvRate(q.tax) + "% withheld, ";
        }
        note = dvMoney(q.price) + " buys " + int(shares) + " shares for " + dvMoney(invested) + " and a dividend of " + dvMoney(q.dps) + " a share pays " + dvMoney(gross) + " a year — a " + dvPct(y) + " yield. " + taxLine + dvMoney(net) + " reaches you (" + dvMoney(month) + " a month, " + dvPct(netYield) + " on the money invested)." + (left > 0 ? " " + dvMoney(left) + " is left over because the calculator buys whole shares only." : "");
      }
      setText("dv-note", note);
    };

    /* --- 14b. The capital behind a monthly income goal --- */
    var dvGoal = function () {
      setText("dv-goal-affix", dvSym());
      var q = dvRead();
      var target = Math.max(0, num($("dv-goal-amount"), 0));
      var ids = ["dv-goal-capital", "dv-goal-sub", "dv-goal-shares", "dv-goal-cost", "dv-goal-gross", "dv-goal-tax"];
      var z;
      var netPerShare = q.dps * (1 - q.tax / 100);
      if (!(target > 0) || !(q.price > 0) || !(netPerShare > 0)) {
        for (z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("dv-goal-note", !(target > 0)
          ? "Enter the monthly dividend income you want after tax."
          : "Enter a share price and a dividend per share above — the capital behind an income cannot be worked out without a yield.");
        return;
      }
      var capital = target * 12 * q.price / netPerShare;
      var shares = Math.ceil(capital / q.price - 1e-9);
      var cost = shares * q.price;
      var grossYear = target * 12 / (1 - q.tax / 100);
      var taxYear = grossYear - target * 12;
      var grossYield = q.dps / q.price * 100;
      var netYield = grossYield * (1 - q.tax / 100);

      setText("dv-goal-capital", dvMoney(capital));
      setText("dv-goal-sub", "to pay " + dvMoney(target) + " a month after tax at a " + dvPct(netYield) + " after-tax yield (" + dvPct(grossYield) + " before tax)");
      setText("dv-goal-shares", int(shares) + (shares === 1 ? " share" : " shares"));
      setText("dv-goal-cost", dvMoney(cost));
      setText("dv-goal-gross", dvMoney(grossYear));
      setText("dv-goal-tax", dvMoney(-taxYear));
      setText("dv-goal-note", "At a " + dvMoney(q.price) + " share price and " + dvMoney(q.dps) + " a year, " + int(shares) + " shares (" + dvMoney(cost) + ") pay " + dvMoney(grossYear) + " a year before tax; " + dvMoney(taxYear) + " is withheld at " + dvRate(q.tax) + "%, leaving " + dvMoney(target) + " a month. The capital is the monthly target × 12 ÷ the after-tax yield, rounded up to whole shares.");
    };

    /* --- 14c. DRIP: dividends reinvested at the year-end price --- */
    var dvDripRun = function (q) {
      var rows = [];
      var price = 1;
      var shares = q.start;
      var dps = q.yieldPct / 100;
      var cash = 0;
      var cum = 0;
      var k, income, net, bought, spentIncome;
      for (k = 1; k <= q.years; k++) {
        income = shares * dps;
        net = income * (1 - q.tax / 100);
        price = price * (1 + q.priceGrowth / 100);
        bought = net / price;
        shares = shares + bought;
        cum = cum + net;
        spentIncome = q.start * dps * (1 - q.tax / 100);
        cash = cash + spentIncome;
        rows.push({
          year: k,
          net: net,
          value: shares * price,
          spent: q.start * price + cash,
          cum: cum
        });
        dps = dps * (1 + q.growth / 100);
      }
      return rows;
    };

    var dvDrip = function () {
      setText("dv-start-affix", dvSym());
      var q = {
        start: Math.max(0, num($("dv-start"), 0)),
        yieldPct: Math.max(0, Math.min(30, num($("dv-start-yield"), 0))),
        growth: Math.max(-20, Math.min(30, num($("dv-growth"), 0))),
        priceGrowth: Math.max(-20, Math.min(30, num($("dv-price-growth"), 0))),
        tax: Math.max(0, Math.min(60, num($("dv-tax-rate"), 15.4))),
        years: Math.round(Math.max(1, Math.min(40, num($("dv-years"), 10))))
      };
      var ids = ["dv-final", "dv-final-sub", "dv-total-net", "dv-last-net", "dv-yoc", "dv-nodrip", "dv-extra", "dv-contrib"];
      var z;
      if (!(q.start > 0)) {
        for (z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("dv-final-sub", "Enter a starting investment");
        setText("dv-drip-note", "Enter the sum you start with, a yield and the years to project.");
        var emptyBody = $("dv-schedule-body");
        if (emptyBody) emptyBody.innerHTML = "";
        setText("dv-schedule-note", "");
        return;
      }

      var rows = dvDripRun(q);
      var first = rows[0];
      var last = rows[rows.length - 1];
      var grownStart = q.start * Math.pow(1 + q.priceGrowth / 100, q.years);
      var contrib = last.value - grownStart;
      var extra = last.value - last.spent;
      var yoc = last.net / q.start * 100;
      var multiple = last.value / q.start;

      setText("dv-final", dvMoney(last.value));
      setText("dv-final-sub", "after " + q.years + (q.years === 1 ? " year" : " years") + " · " + (Math.round(multiple * 100) / 100).toFixed(2) + "× the " + dvMoney(q.start) + " you started with · every dividend reinvested");
      setText("dv-total-net", dvMoney(last.cum));
      setText("dv-last-net", dvMoney(last.net));
      setText("dv-yoc", dvPct(yoc));
      setText("dv-nodrip", dvMoney(last.spent));
      setText("dv-extra", dvMoney(extra));
      setText("dv-contrib", dvMoney(contrib));

      var html = "";
      for (z = 0; z < rows.length; z++) {
        html += "<tr><td>" + rows[z].year + "</td><td>" + dvMoney(rows[z].net) + "</td><td>" + dvMoney(rows[z].value) + "</td><td>" + dvMoney(rows[z].spent) + "</td></tr>";
      }
      var body = $("dv-schedule-body");
      if (body) body.innerHTML = html;
      setText("dv-schedule-sub", "Reinvesting at the year-end price · " + dvRate(q.yieldPct) + "% yield at the start, " + dvRate(q.growth) + "% dividend growth, " + dvRate(q.priceGrowth) + "% price growth, " + dvRate(q.tax) + "% tax");
      setText("dv-schedule-note", "After " + q.years + (q.years === 1 ? " year" : " years") + " the reinvested dividends account for " + dvMoney(contrib) + " of the " + dvMoney(last.value) + " — the part beyond the original " + dvMoney(q.start) + " grown at " + dvRate(q.priceGrowth) + "% a year. In the last year the shares pay " + dvMoney(last.net) + " after tax, against " + dvMoney(first.net) + " in year one.");

      var note = "Each year the dividend is paid on the shares held, " + dvRate(q.tax) + "% is withheld, and the rest buys more shares at the year-end price. ";
      if (!(q.yieldPct > 0)) {
        note += "With a 0% yield there is nothing to reinvest, so the portfolio only follows the " + dvRate(q.priceGrowth) + "% price growth.";
      } else if (q.growth === 0 && q.priceGrowth === 0) {
        note += "With no dividend growth and no price growth this is simple compounding: the yield on what you put in climbs every year as the share count grows, so by year " + q.years + " the annual dividend is " + dvMoney(last.net) + " after tax — " + dvPct(yoc) + " of the " + dvMoney(q.start) + " you started with.";
      } else {
        note += "The dividend per share grows " + dvRate(q.growth) + "% a year and the share price " + dvRate(q.priceGrowth) + "% a year, so by year " + q.years + " the annual dividend is " + dvMoney(last.net) + " after tax — " + dvPct(yoc) + " of the " + dvMoney(q.start) + " you started with. Spending the dividends instead would leave " + dvMoney(last.spent) + ", so reinvesting adds " + dvMoney(extra) + ".";
      }
      setText("dv-drip-note", note);
    };

    var dvRefresh = function () {
      dvUpdate();
      dvGoal();
      dvDrip();
    };

    onInput(["dv-amount", "dv-price", "dv-dps", "dv-tax", "dv-currency-krw", "dv-currency-usd",
      "dv-goal-amount", "dv-start", "dv-start-yield", "dv-growth", "dv-price-growth", "dv-tax-rate", "dv-years"], dvRefresh);
  }

  /* ---------- 15. Break-even point, profit target, start-up payback and volume table ---------- */
  var be = $("be-calc");
  if (be) {
    var beCur = function () {
      var el = be.querySelector('input[name="be-currency"]:checked');
      return el && el.value === "usd" ? "usd" : "krw";
    };

    var beSym = function () { return beCur() === "usd" ? "$" : "₩"; };

    var beMoney = function (v, digits) {
      if (!isFinite(v)) return "–";
      var d = typeof digits === "number" ? digits : 0;
      var neg = v < 0;
      var abs = Math.abs(v);
      var body = d > 0
        ? abs.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })
        : Math.round(abs).toLocaleString("en-US");
      return (neg ? "−" : "") + beSym() + body;
    };

    var bePct = function (v, digits) {
      if (!isFinite(v)) return "–";
      var d = typeof digits === "number" ? digits : 1;
      var s = (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d);
      return s.replace("-", "−") + "%";
    };

    var beUnits = function (n) {
      return int(n) + (n === 1 ? " unit" : " units");
    };

    var beUnitAdj = function (n) {
      return int(n) + "-unit";
    };

    var beArticle = function (pctStr) {
      var s = String(pctStr).replace("−", "");
      return /^(8|11|18)/.test(s) ? "an" : "a";
    };

    var beRead = function () {
      return {
        fixed: Math.max(0, num($("be-fixed"), 0)),
        price: Math.max(0, num($("be-price"), 0)),
        varCost: Math.max(0, num($("be-var"), 0)),
        sales: Math.max(0, num($("be-sales"), 0))
      };
    };

    var beState = function (q) {
      var contrib = q.price - q.varCost;
      var st = { contrib: contrib, ratio: q.price > 0 ? contrib / q.price * 100 : NaN };
      if (!(q.price > 0)) { st.ok = false; st.reason = "price"; return st; }
      if (!(contrib > 0)) { st.ok = false; st.reason = "contrib"; return st; }
      st.ok = true;
      st.beUnits = q.fixed > 0 ? Math.ceil(q.fixed / contrib - 1e-9) : 0;
      st.beRev = st.beUnits * q.price;
      st.revenue = q.sales * q.price;
      st.totalCost = q.fixed + q.sales * q.varCost;
      st.profit = st.revenue - st.totalCost;
      st.margin = st.revenue > 0 ? st.profit / st.revenue * 100 : NaN;
      st.mosUnits = q.sales - st.beUnits;
      st.mosPct = q.sales > 0 ? st.mosUnits / q.sales * 100 : NaN;
      return st;
    };

    /* --- 15a. Break-even point and the profit at your sales volume --- */
    var beUpdate = function () {
      setText("be-fixed-affix", beSym());
      setText("be-price-affix", beSym());
      setText("be-var-affix", beSym());

      var q = beRead();
      var st = beState(q);
      var ids = ["be-units", "be-units-sub", "be-contrib", "be-breakeven-rev", "be-revenue",
        "be-total-cost", "be-profit", "be-margin", "be-mos"];
      var z;
      if (!st.ok) {
        for (z = 0; z < ids.length; z++) setText(ids[z], "–");
        if (st.reason === "price") {
          setText("be-units-sub", "Enter a price per unit");
          setText("be-note", "Enter a price per unit and a variable cost per unit — the break-even point is fixed costs ÷ (price − variable cost).");
        } else {
          setText("be-units-sub", "The price does not cover the variable cost");
          setText("be-note", "A " + beMoney(q.price) + " price against a " + beMoney(q.varCost) + " variable cost leaves " + beMoney(st.contrib) + " toward fixed costs, so no number of sales breaks even. Raise the price above " + beMoney(q.varCost) + ".");
        }
        return;
      }

      setText("be-units", beUnits(st.beUnits));
      if (q.fixed > 0) {
        setText("be-units-sub", "a month to cover " + beMoney(q.fixed) + " of fixed costs · " + beMoney(st.beRev) + " in sales");
      } else {
        setText("be-units-sub", "no fixed costs to cover — every sale adds " + beMoney(st.contrib) + " to profit");
      }
      setText("be-contrib", beMoney(st.contrib) + " (" + bePct(st.ratio) + " of the price)");
      setText("be-breakeven-rev", beMoney(st.beRev));
      setText("be-revenue", beMoney(st.revenue));
      setText("be-total-cost", beMoney(st.totalCost));
      setText("be-profit", beMoney(st.profit));
      setText("be-margin", q.sales > 0 ? bePct(st.margin) : "–");
      setText("be-mos", q.sales <= 0 ? "–" : (st.mosUnits >= 0 ? beUnits(st.mosUnits) : "−" + beUnits(Math.abs(st.mosUnits))) + " (" + bePct(st.mosPct) + ")");

      var note = "Each sale leaves " + beMoney(st.contrib) + " after its " + beMoney(q.varCost) + " variable cost — " + bePct(st.ratio) + " of the " + beMoney(q.price) + " price. ";
      if (q.fixed > 0) {
        note += "Fixed costs of " + beMoney(q.fixed) + " a month take " + beUnits(st.beUnits) + " to cover (" + beMoney(st.beRev) + " in revenue). ";
      } else {
        note += "With no fixed costs there is nothing to cover, so the first sale is profit. ";
      }
      if (q.sales <= 0) {
        note += "At zero sales you lose the whole " + beMoney(q.fixed) + " of fixed costs a month.";
      } else if (st.profit > 0) {
        note += "At " + beUnits(q.sales) + " a month you make " + beMoney(st.profit) + " — " + beArticle(bePct(st.margin)) + " " + bePct(st.margin) + " margin — and sales could fall " + beUnits(st.mosUnits) + " (" + bePct(st.mosPct) + ") before you hit a loss.";
      } else if (st.profit < 0) {
        note += "At " + beUnits(q.sales) + " a month you are " + beUnits(st.beUnits - q.sales) + " short of the " + beUnitAdj(st.beUnits) + " break-even and lose " + beMoney(-st.profit) + " a month. Each extra sale narrows the loss by " + beMoney(st.contrib) + ".";
      } else {
        note += "At " + beUnits(q.sales) + " a month you are exactly at break-even: no profit and no loss.";
      }
      setText("be-note", note);
    };

    /* --- 15b. The sales behind a monthly profit target --- */
    var beTarget = function () {
      setText("be-target-affix", beSym());
      var q = beRead();
      var st = beState(q);
      var target = Math.max(0, num($("be-target-profit"), 0));
      var ids = ["be-target-units", "be-target-sub", "be-target-rev", "be-target-above", "be-target-varcost"];
      var z;
      if (!st.ok) {
        for (z = 0; z < ids.length; z++) setText(ids[z], "–");
        if (st.reason === "price") {
          setText("be-target-sub", "Enter a price and a variable cost per unit above");
          setText("be-target-note", "Enter a price per unit and a variable cost per unit above — the sales behind a profit target are (fixed costs + target profit) ÷ contribution per unit.");
        } else {
          setText("be-target-sub", "Set a price above the variable cost first");
          setText("be-target-note", "A " + beMoney(q.price) + " price against a " + beMoney(q.varCost) + " variable cost leaves nothing toward fixed costs, so no volume reaches a profit. Raise the price above " + beMoney(q.varCost) + ".");
        }
        return;
      }
      if (!(target > 0)) {
        for (z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("be-target-sub", "Enter a monthly profit target above zero");
        setText("be-target-note", "Enter the profit you want to clear in a month — the sales needed are (fixed costs + target profit) ÷ contribution per unit.");
        return;
      }

      var tUnits = Math.ceil((q.fixed + target) / st.contrib - 1e-9);
      var tRev = tUnits * q.price;
      var tVar = tUnits * q.varCost;
      var tAbove = tUnits - st.beUnits;
      setText("be-target-units", beUnits(tUnits));
      setText("be-target-sub", "a month to clear " + beMoney(q.fixed) + " of fixed costs and leave " + beMoney(target) + " — " + beMoney(tRev) + " in sales");
      setText("be-target-rev", beMoney(tRev));
      setText("be-target-above", beUnits(tAbove));
      setText("be-target-varcost", beMoney(tVar));
      setText("be-target-note", "Sales needed = (fixed costs + target profit) ÷ contribution per unit = (" + beMoney(q.fixed) + " + " + beMoney(target) + ") ÷ " + beMoney(st.contrib) + " = " + beUnits(tUnits) + " a month — " + beMoney(tRev) + " in revenue, " + beUnits(tAbove) + " beyond the " + beUnitAdj(st.beUnits) + " break-even. Variable cost at that volume is " + beMoney(tVar) + ", and the " + beMoney(target) + " is what is left after the " + beMoney(q.fixed) + " of fixed costs.");
    };

    /* --- 15c. Payback of a start-up cost --- */
    var bePayback = function () {
      setText("be-invest-affix", beSym());
      var q = beRead();
      var st = beState(q);
      var invest = Math.max(0, num($("be-invest"), 0));
      var ids = ["be-payback", "be-payback-sub", "be-payback-units"];
      var z;
      if (!st.ok) {
        for (z = 0; z < ids.length; z++) setText(ids[z], "–");
        if (st.reason === "price") {
          setText("be-payback-sub", "Enter a price and a variable cost per unit above");
          setText("be-payback-note", "Enter a price, a variable cost per unit and what you put in to start — the payback is that sum ÷ the monthly profit your sales make.");
        } else {
          setText("be-payback-sub", "Set a price above the variable cost first");
          setText("be-payback-note", "No number of sales makes a profit at this price, so the start-up money cannot be paid back. Raise the price above " + beMoney(q.varCost) + ".");
        }
        return;
      }
      if (!(invest > 0)) {
        for (z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("be-payback-sub", "Enter what it cost to start");
        setText("be-payback-note", "Enter the money already put in — equipment, a deposit, stock, a website — and the months to earn it back are that sum ÷ the monthly profit at your sales volume.");
        return;
      }
      if (!(st.profit > 0)) {
        for (z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("be-payback-sub", q.sales > 0 ? "Your sales are below the break-even point" : "Enter the units you sell a month above");
        setText("be-payback-note", q.sales > 0
          ? "At " + beUnits(q.sales) + " a month you are " + beUnits(st.beUnits - q.sales) + " short of the " + beUnitAdj(st.beUnits) + " break-even, so there is no monthly profit yet to pay the " + beMoney(invest) + " back. The payback starts the month sales clear break-even."
          : "At zero sales there is no monthly profit to pay back the " + beMoney(invest) + " — enter the sales you make a month.");
        return;
      }

      var months = invest / st.profit;
      var ceilMonths = Math.ceil(months - 1e-9);
      var totalUnits = Math.ceil(months * q.sales - 1e-9);
      var monthsStr = (Math.round(months * 10) / 10).toFixed(1) + " months";
      setText("be-payback", monthsStr);
      setText("be-payback-sub", "at " + beMoney(st.profit) + " profit a month from " + beUnits(q.sales) + " — back in month " + ceilMonths + " of trading");
      setText("be-payback-units", beUnits(totalUnits));
      setText("be-payback-note", "Months to get the money back = what you put in ÷ the monthly profit at your sales volume = " + beMoney(invest) + " ÷ " + beMoney(st.profit) + " = " + monthsStr + ", so the " + beMoney(invest) + " is back during month " + ceilMonths + " — about " + beUnits(totalUnits) + " sold in all at " + beUnits(q.sales) + " a month. It assumes every month is like the one above; a slower month pushes the payback out, and the profit is before tax.");
    };

    /* --- 15d. Profit at six volumes, from 50% to 200% of your sales --- */
    var beTable = function () {
      var q = beRead();
      var st = beState(q);
      var body = $("be-table-body");
      if (!st.ok) {
        if (body) body.innerHTML = "";
        setText("be-table-sub", st.reason === "price" ? "Enter a price and a variable cost per unit above" : "Set a price above the variable cost first");
        setText("be-table-note", "");
        return;
      }
      if (!(q.sales > 0)) {
        if (body) body.innerHTML = "";
        setText("be-table-sub", "Enter the units you sell a month above");
        setText("be-table-note", "");
        return;
      }
      var pcts = [50, 75, 100, 125, 150, 200];
      var html = "";
      var lastProfit = 0;
      var lastUnits = 0;
      for (var k = 0; k < pcts.length; k++) {
        var units = Math.round(q.sales * pcts[k] / 100);
        var rev = units * q.price;
        var cost = q.fixed + units * q.varCost;
        var profit = rev - cost;
        var margin = rev > 0 ? profit / rev * 100 : NaN;
        if (k === pcts.length - 1) { lastProfit = profit; lastUnits = units; }
        html += "<tr><td>" + pcts[k] + "%</td><td>" + int(units) + "</td><td>" + beMoney(rev) + "</td><td>" + beMoney(cost) + "</td><td>" + beMoney(profit) + "</td><td>" + (rev > 0 ? bePct(margin) : "–") + "</td></tr>";
      }
      if (body) body.innerHTML = html;
      setText("be-table-sub", "At your price, variable cost and fixed costs · six volumes from 50% to 200% of the " + beUnits(q.sales) + " a month you entered");
      setText("be-table-note", "At your " + beUnits(q.sales) + " a month " + (st.profit >= 0 ? "you make " + beMoney(st.profit) : "you lose " + beMoney(-st.profit)) + "; at 200% (" + beUnits(lastUnits) + ") " + (lastProfit >= 0 ? "you make " + beMoney(lastProfit) : "you lose " + beMoney(-lastProfit)) + ". Every unit above the " + beUnitAdj(st.beUnits) + " break-even adds " + beMoney(st.contrib) + " to profit, and before it, " + beMoney(st.contrib) + " a unit is what is still missing.");
    };

    var beRefresh = function () {
      beUpdate();
      beTarget();
      bePayback();
      beTable();
    };

    onInput(["be-fixed", "be-price", "be-var", "be-sales", "be-target-profit", "be-invest",
      "be-currency-krw", "be-currency-usd"], beRefresh);
  }

  /* ---------- 16. Korea household electricity bill (주택용 전기요금 누진제) ---------- */
  var el = $("el-calc");
  if (el) {
    /* KEPCO 주택용 전력 요금표 (2023-05-16 적용, 2026년 동결): 기본요금 · 전력량요금 · 슈퍼유저 */
    var EL_RATES = {
      low:  { base: [910, 1600, 7300], rate: [120.0, 214.6, 307.3], superRate: 736.2 },
      high: { base: [730, 1260, 6060], rate: [105.0, 174.0, 242.3], superRate: 601.3 }
    };
    var EL_CLIMATE = 9.0;
    var EL_VAT = 0.10;
    var EL_FUND = 0.027;
    var EL_MIN_LOW = 1000;

    var elPlan = function () {
      var r = el.querySelector('input[name="el-plan"]:checked');
      return r && r.value === "high" ? "high" : "low";
    };
    var elSeason = function () {
      var r = el.querySelector('input[name="el-season"]:checked');
      if (!r) return "normal";
      return r.value === "summer" ? "summer" : (r.value === "winter" ? "winter" : "normal");
    };
    var elFuel = function () {
      var v = num($("el-fuel"), 5);
      if (!isFinite(v)) v = 5;
      if (v < -5) v = -5;
      if (v > 5) v = 5;
      return v;
    };
    var elUsage = function () {
      var v = num($("el-usage"), 0);
      return isFinite(v) && v > 0 ? v : 0;
    };
    var elTrunc = function (v) { return v < 0 ? Math.ceil(v) : Math.floor(v); };

    var elFmt = function (v, d) {
      var dig = typeof d === "number" ? d : 0;
      var neg = v < 0;
      var abs = Math.abs(v);
      var body = abs.toLocaleString("en-US", { minimumFractionDigits: dig, maximumFractionDigits: dig });
      return (neg ? "−" : "") + body;
    };
    var elWon = function (v, d) {
      if (!isFinite(v)) return "–";
      return (v < 0 ? "−" : "") + "₩" + elFmt(Math.abs(v), d);
    };
    var elRate = function (r) { return "₩" + r.toFixed(1); };
    var elSignedRate = function (f) {
      if (f > 0) return "+₩" + f.toFixed(2);
      if (f < 0) return "−₩" + Math.abs(f).toFixed(2);
      return "₩0.00";
    };
    var elSeasonName = function (s) {
      return s === "summer" ? "summer (Jul–Aug)" : (s === "winter" ? "winter (Dec–Feb)" : "normal months");
    };
    var elPlanName = function (p) { return p === "high" ? "household high-voltage" : "household low-voltage"; };

    /* usage kWh → every line of the KEPCO bill, with KEPCO's own rounding:
       energy · climate · fuel truncated to the won, VAT rounded to the won,
       fund truncated to 10 won, final bill truncated to 10 won. */
    var elCalc = function (usage, plan, season, fuel) {
      var t = EL_RATES[plan];
      var b1 = season === "summer" ? 300 : 200;
      var b2 = season === "summer" ? 450 : 400;
      var superOn = season === "summer" || season === "winter";
      var u1 = Math.min(usage, b1);
      var u2 = Math.min(Math.max(usage - b1, 0), b2 - b1);
      var over = Math.max(usage - b2, 0);
      var uS = superOn ? Math.max(usage - 1000, 0) : 0;
      var u3 = over - uS;
      var tier = usage <= b1 ? 1 : (usage <= b2 ? 2 : 3);
      var base = t.base[tier - 1];
      if (usage <= 0) base = plan === "low" ? t.base[0] : Math.round(t.base[0] * 0.5);
      var energy = Math.floor(u1 * t.rate[0] + u2 * t.rate[1] + u3 * t.rate[2] + uS * t.superRate);
      var climate = Math.floor(usage * EL_CLIMATE);
      var fuelCost = usage > 0 ? elTrunc(usage * fuel) : 0;
      var subtotal = base + energy + climate + fuelCost;
      var minApplied = false;
      if (plan === "low" && subtotal < EL_MIN_LOW) { subtotal = EL_MIN_LOW; minApplied = true; }
      var vat = Math.round(subtotal * EL_VAT);
      var fund = Math.floor(subtotal * EL_FUND / 10) * 10;
      var total = Math.floor((subtotal + vat + fund) / 10) * 10;
      return {
        usage: usage, plan: plan, season: season, fuel: fuel, b1: b1, b2: b2, superOn: superOn,
        u1: u1, u2: u2, u3: u3, uS: uS, tier: tier, base: base, energy: energy, climate: climate,
        fuelCost: fuelCost, subtotal: subtotal, minApplied: minApplied, vat: vat, fund: fund, total: total
      };
    };

    var elUnitCost = function (rate, fuel) {
      return (rate + EL_CLIMATE + fuel) * (1 + EL_VAT + EL_FUND);
    };
    var elNextRate = function (r) {
      var t = EL_RATES[r.plan];
      if (r.usage < r.b1) return t.rate[0];
      if (r.usage < r.b2) return t.rate[1];
      if (r.superOn && r.usage >= 1000) return t.superRate;
      return t.rate[2];
    };

    /* --- 16a. The monthly bill --- */
    var elUpdate = function () {
      var usage = elUsage();
      var plan = elPlan();
      var season = elSeason();
      var fuel = elFuel();
      var r = elCalc(usage, plan, season, fuel);
      var t = EL_RATES[plan];

      if (usage <= 0) {
        setText("el-bill", elWon(r.total));
        setText("el-bill-sub", "a month for 0 kWh · " + (plan === "low" ? "minimum monthly charge" : "zero use — half the tier-1 base fee") + " · " + elPlanName(plan));
        setText("el-base", elWon(r.base));
        setText("el-energy", elWon(0));
        setText("el-energy-detail", "no energy used");
        setText("el-climate", "₩0 (0 kWh × ₩9.0)");
        setText("el-fuelcost", "₩0 (0 kWh × " + elSignedRate(fuel) + ")");
        setText("el-subtotal", elWon(r.subtotal));
        setText("el-vat", elWon(r.vat));
        setText("el-fund", elWon(r.fund));
        setText("el-perkwh", "–");
        setText("el-marginal", "₩" + elUnitCost(t.rate[0], fuel).toFixed(1) + " — the first kWh (tier 1)");
        setText("el-note", "No usage entered — the household low-voltage minimum monthly charge of ₩1,000 (₩1,120 with VAT and the industry fund) is what a zero-use month bills, and household high voltage pays half the tier-1 base fee, ₩365 (₩400 with VAT and fund). Enter the kWh shown on the meter or bill.");
        return;
      }

      var perKwh = r.total / usage;
      var parts = [];
      if (r.u1 > 0) parts.push(int(r.u1) + " kWh × " + elRate(t.rate[0]));
      if (r.u2 > 0) parts.push(int(r.u2) + " kWh × " + elRate(t.rate[1]));
      if (r.u3 > 0) parts.push(int(r.u3) + " kWh × " + elRate(t.rate[2]));
      if (r.uS > 0) parts.push(int(r.uS) + " kWh × " + elRate(t.superRate) + " super-user");
      var detail = parts.join(" + ");
      var nextRate = elNextRate(r);
      var marginal = elUnitCost(nextRate, fuel);
      var marginalTier = (r.superOn && usage >= 1000) ? "super-user" : ("tier " + (usage < r.b1 ? 1 : (usage < r.b2 ? 2 : 3)));

      setText("el-bill", elWon(r.total));
      setText("el-bill-sub", "a month for " + int(usage) + " kWh · tier " + r.tier + (r.uS > 0 ? " + super-user" : "") + " · " + elPlanName(plan));
      setText("el-base", elWon(r.base));
      setText("el-energy", elWon(r.energy));
      setText("el-energy-detail", detail);
      setText("el-climate", elWon(r.climate) + " (" + int(usage) + " kWh × ₩" + EL_CLIMATE.toFixed(1) + ")");
      setText("el-fuelcost", elWon(r.fuelCost) + " (" + int(usage) + " kWh × " + elSignedRate(fuel) + ")");
      setText("el-subtotal", elWon(r.subtotal));
      setText("el-vat", elWon(r.vat));
      setText("el-fund", elWon(r.fund));
      setText("el-perkwh", elWon(perKwh, 1) + " per kWh all in");
      setText("el-marginal", elWon(marginal, 1) + " — the next kWh in " + marginalTier);

      var note = "";
      if (r.uS > 0) {
        note += "The " + int(r.uS) + " kWh above 1,000 are charged at the super-user rate of " + elRate(t.superRate) + " a kWh. ";
      }
      note += "At " + int(usage) + " kWh on the " + elPlanName(plan) + " tariff in " + elSeasonName(season) +
        ", the base fee is " + elWon(r.base) + " (tier " + r.tier + ") and the energy charge is " + elWon(r.energy) + " — " + detail + ". " +
        "Climate (₩" + EL_CLIMATE.toFixed(1) + ") and fuel (" + elSignedRate(fuel) + ") add " + elWon(r.climate) + " + " + elWon(r.fuelCost) +
        ", giving a subtotal of " + elWon(r.subtotal) + ". " +
        "10% VAT of " + elWon(r.vat) + " and the 2.7% industry fund of " + elWon(r.fund) + " make the bill " + elWon(r.total) +
        " — " + elWon(perKwh, 1) + " per kWh.";
      if (r.minApplied && !(usage <= 0)) {
        note += " The ₩1,000 minimum monthly charge lifts the subtotal to ₩1,000.";
      }
      setText("el-note", note);
    };

    /* --- 16b. What the next kWh costs and where the steps are --- */
    var elBoundary = function () {
      var usage = elUsage();
      var plan = elPlan();
      var season = elSeason();
      var fuel = elFuel();
      var r = elCalc(usage, plan, season, fuel);
      var t = EL_RATES[plan];
      var idsV = ["el-boundary-value", "el-boundary-sub", "el-boundary-note"];

      if (usage <= 0) {
        setText("el-boundary-value", "–");
        setText("el-boundary-sub", "Enter the monthly usage in kWh above");
        setText("el-boundary-note", "The base fee is ₩" + t.base[0] + " on " + (plan === "high" ? "high" : "low") + " voltage and the first " + r.b1 + " kWh are charged " + elRate(t.rate[0]) + " a kWh" + (season === "summer" ? " (300 kWh in July–August)" : "") + ".");
        return;
      }

      var nextB = null, targetTier = 0;
      if (r.tier === 1) { nextB = r.b1; targetTier = 2; }
      else if (r.tier === 2) { nextB = r.b2; targetTier = 3; }
      else if (r.superOn && usage <= 1000) { nextB = 1000; targetTier = 4; }

      var lowerB = r.tier === 1 ? 0 : (r.tier === 2 ? r.b1 : r.b2);
      var tierRate = r.tier === 3 && r.superOn && usage >= 1000 ? t.superRate : t.rate[r.tier - 1];

      if (nextB === null) {
        if (r.superOn && usage >= 1000) {
          setText("el-boundary-value", "In the super-user band — every kWh above 1,000 kWh");
        } else {
          setText("el-boundary-value", "Tier 3 — no further step");
        }
      } else {
        var dist = nextB - usage;
        var label = targetTier === 2 ? "step into tier 2" : (targetTier === 3 ? "step into tier 3" : "super-user threshold");
        if (dist <= 0) {
          setText("el-boundary-value", "At the " + int(nextB) + " kWh " + label + " — the next kWh crosses it");
        } else {
          setText("el-boundary-value", int(dist) + " kWh below the " + int(nextB) + " kWh " + label);
        }
      }

      if (r.tier === 1) {
        setText("el-boundary-sub", "Staying at or under " + int(r.b1) + " kWh keeps the base fee at " + elWon(t.base[0]) + " and the rate at " + elRate(t.rate[0]) + " a kWh.");
      } else {
        var lowBill = elCalc(lowerB, plan, season, fuel).total;
        setText("el-boundary-sub", "Dropping back to " + int(lowerB) + " kWh saves " + elWon(r.total - lowBill) + " (that bill would be " + elWon(lowBill) + ").");
      }

      if (nextB !== null && targetTier <= 3) {
        var jump = elCalc(nextB + 1, plan, season, fuel).total - elCalc(nextB, plan, season, fuel).total;
        setText("el-boundary-note", "Crossing " + int(nextB) + " kWh adds " + elWon(jump) + " to that single extra kWh, because the base fee steps from " + elWon(t.base[targetTier - 2]) + " to " + elWon(t.base[targetTier - 1]) + " and the rate from " + elRate(t.rate[targetTier - 2]) + " to " + elRate(t.rate[targetTier - 1]) + ". A kWh in tier " + r.tier + " costs " + elWon(elUnitCost(tierRate, fuel), 1) + " all in (rate + climate + fuel + VAT + fund).");
      } else if (nextB !== null && targetTier === 4) {
        setText("el-boundary-note", "Crossing 1,000 kWh moves every extra kWh to the super-user rate of " + elRate(t.superRate) + " — " + elWon(elUnitCost(t.superRate, fuel), 1) + " with climate, fuel, VAT and the fund. A kWh in tier 3 costs " + elWon(elUnitCost(t.rate[2], fuel), 1) + " all in.");
      } else if (r.superOn && usage >= 1000) {
        setText("el-boundary-note", "The super-user rate of " + elRate(t.superRate) + " applies to every kWh above 1,000 in summer (Jul–Aug) and winter (Dec–Feb): " + elWon(elUnitCost(t.superRate, fuel), 1) + " all in with climate, fuel, VAT and the fund.");
      } else {
        setText("el-boundary-note", "Every extra kWh is charged at " + elRate(t.rate[2]) + " plus ₩" + EL_CLIMATE.toFixed(1) + " climate and " + elSignedRate(fuel) + " fuel — " + elWon(elUnitCost(t.rate[2], fuel), 1) + " with VAT and the fund. Super-user rates apply only above 1,000 kWh in summer (Jul–Aug) and winter (Dec–Feb).");
      }
    };

    /* --- 16c. What an appliance adds --- */
    var elAppliance = function () {
      var watt = Math.max(0, num($("el-appl-watt"), 0));
      var hours = Math.max(0, Math.min(24, num($("el-appl-hours"), 0)));
      var days = Math.max(0, Math.min(31, num($("el-appl-days"), 0)));
      var kwh = watt * hours * days / 1000;
      var usage = elUsage();
      var plan = elPlan();
      var season = elSeason();
      var fuel = elFuel();

      var ids = ["el-appl-kwh", "el-appl-cost", "el-appl-year"];
      if (!(kwh > 0)) {
        for (var z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("el-appl-note", "Enter the appliance's power in watts, how long it runs a day and how many days a month — kWh a month = watts × hours a day × days ÷ 1,000.");
        return;
      }
      var r0 = elCalc(usage, plan, season, fuel);
      var r1 = elCalc(usage + kwh, plan, season, fuel);
      var cost = r1.total - r0.total;
      var simple = kwh * elUnitCost(elNextRate(r0), fuel);

      setText("el-appl-kwh", int(kwh) + " kWh a month");
      setText("el-appl-cost", elWon(cost) + " a month");
      setText("el-appl-year", elWon(cost * 12) + " a year");

      var note = int(watt) + " W for " + elFmt(hours, hours % 1 ? 1 : 0) + " hours a day over " + elFmt(days, days % 1 ? 1 : 0) + " days is " + int(kwh) + " kWh a month. ";
      if (usage <= 0) {
        note += "That is " + elWon(cost) + " a month on its own — " + elWon(cost / kwh, 1) + " per kWh with VAT and the fund.";
      } else {
        note += "On top of your " + int(usage) + " kWh it lifts the bill from " + elWon(r0.total) + " to " + elWon(r1.total) + " — " + elWon(cost) + " more, or " + elWon(cost / kwh, 1) + " per kWh. ";
        note += "At the next kWh's rate (" + elWon(elUnitCost(elNextRate(r0), fuel), 1) + " a kWh) it would be " + elWon(simple);
        var marks = [r0.b1, r0.b2];
        if (r0.superOn) marks.push(1000);
        var crossed = 0;
        for (var m = 0; m < marks.length; m++) {
          if (usage <= marks[m] && usage + kwh > marks[m]) crossed = marks[m];
        }
        if (crossed && cost > simple + 500) {
          note += ", but the extra load crosses the " + int(crossed) + " kWh step, so it costs more.";
        } else {
          note += ".";
        }
      }
      setText("el-appl-note", note);
    };

    /* --- 16d. The bill at eight usages --- */
    var elTable = function () {
      var plan = elPlan();
      var season = elSeason();
      var fuel = elFuel();
      var usage = elUsage();
      var rows = [100, 200, 300, 400, 500, 600, 800, 1000];
      var body = $("el-table-body");
      var html = "";
      var curAt = null;
      for (var k = 0; k < rows.length; k++) {
        var rr = elCalc(rows[k], plan, season, fuel);
        if (curAt === null && usage <= rows[k]) curAt = k;
        html += "<tr><td>" + int(rows[k]) + "</td><td>" + elWon(rr.base) + "</td><td>" + elWon(rr.energy) + "</td><td>" + elWon(rr.climate + rr.fuelCost) + "</td><td>" + elWon(rr.subtotal) + "</td><td>" + elWon(rr.vat + rr.fund) + "</td><td><strong>" + elWon(rr.total) + "</strong></td><td>" + elWon(rr.total / rows[k], 1) + "</td></tr>";
      }
      if (body) body.innerHTML = html;
      setText("el-table-sub", (plan === "high" ? "Household high voltage" : "Household low voltage") + " · " + elSeasonName(season) + " · fuel adjustment " + elSignedRate(fuel) + "/kWh · VAT and fund included");

      if (usage <= 0) {
        setText("el-table-note", "Enter the monthly usage above to see where it sits in this table.");
        return;
      }
      var r = elCalc(usage, plan, season, fuel);
      if (curAt === null) {
        setText("el-table-note", "Your " + int(usage) + " kWh gives " + elWon(r.total) + " — above the 1,000 kWh row (" + elWon(elCalc(1000, plan, season, fuel).total) + ").");
      } else if (usage === rows[curAt]) {
        setText("el-table-note", "Your " + int(usage) + " kWh gives " + elWon(r.total) + " — the " + int(rows[curAt]) + " kWh row of the table.");
      } else if (curAt === 0) {
        setText("el-table-note", "Your " + int(usage) + " kWh gives " + elWon(r.total) + " — below the 100 kWh row (" + elWon(elCalc(100, plan, season, fuel).total) + ").");
      } else {
        var lo = rows[curAt - 1], hi = rows[curAt];
        setText("el-table-note", "Your " + int(usage) + " kWh gives " + elWon(r.total) + " — between the " + int(lo) + " kWh row (" + elWon(elCalc(lo, plan, season, fuel).total) + ") and the " + int(hi) + " kWh row (" + elWon(elCalc(hi, plan, season, fuel).total) + ").");
      }
    };

    var elRefresh = function () {
      elUpdate();
      elBoundary();
      elAppliance();
      elTable();
    };

    onInput(["el-usage", "el-fuel", "el-plan-low", "el-plan-high", "el-season-normal", "el-season-summer", "el-season-winter",
      "el-appl-watt", "el-appl-hours", "el-appl-days"], elRefresh);
  }

  /* ---------- 17. Korea property acquisition tax (주택 취득세 · 지방교육세 · 농어촌특별세 · 생애최초) ---------- */
  var atc = $("at-calc");
  if (atc) {
    /* 지방세법 [시행 2026-07-01, 법률 제21308호] 제11조①8(1~3% 표준세율), 제13조의2①(중과 8%·12%, 법인 12%),
       제151조①1(지방교육세: 표준세율의 10%, 중과는 과세표준의 0.4%),
       농어촌특별세법 제4조·제5조(85㎡ 초과: 0.2% · 8%는 0.6% · 12%는 1.0%),
       지방세특례제한법 제36조의3(생애최초 200만원·300만원 한도, 12억 이하, 2028-12-31까지).
       모든 세액은 10원 미만 절사(지방회계법 제55조). */
    var AT_EDU_HEAVY = 0.004;
    var AT_RURAL_STD = 0.002;
    var AT_RURAL_8 = 0.006;
    var AT_RURAL_12 = 0.010;
    var AT_FIRST_LIMIT = 1200000000;

    var atCut10 = function (v) { return Math.floor(v / 10) * 10; };
    var atRound10 = function (v) { return Math.round(v / 10) * 10; };
    var atFmt = function (v, d) {
      var dig = typeof d === "number" ? d : 0;
      var abs = Math.abs(v);
      var body = abs.toLocaleString("en-US", { minimumFractionDigits: dig, maximumFractionDigits: dig });
      return (v < 0 ? "−" : "") + body;
    };
    var atWon = function (v, d) {
      if (!isFinite(v)) return "–";
      return (v < 0 ? "−" : "") + "₩" + atFmt(Math.abs(v), d);
    };
    var atRateStr = function (pct) { return String(Math.round(pct * 10000) / 10000) + "%"; };
    var atHouseLabel = function (h) {
      return h === "1" ? "1 home" : (h === "2" ? "2 homes" : (h === "3" ? "3 homes" : "4+ homes"));
    };
    var atRadio = function (name, dflt) {
      var r = document.querySelector('input[name="' + name + '"]:checked');
      return r ? r.value : dflt;
    };
    var atPrice = function () {
      var v = num($("at-price"), 70000);
      if (!isFinite(v) || v < 0) v = 0;
      if (v > 100000000) v = 100000000;
      return Math.round(v) * 10000;
    };

    /* 6억 이하 1%, 9억 초과 3%, 그 사이는 (취득가액 × 2 ÷ 3억원 − 3) × 1/100을 소수점 넷째자리까지 반올림 */
    var atStdRate = function (price) {
      if (price <= 600000000) return 1;
      if (price > 900000000) return 3;
      return Math.round((price * 2 / 300000000 - 3) * 10000) / 10000;
    };
    var atRateOf = function (price, houses, region, owner, temp2) {
      if (owner === "corp") return 12;
      if (houses === "4") return 12;
      if (houses === "3") return region === "reg" ? 12 : 8;
      if (houses === "2") {
        if (region === "reg" && temp2 !== "yes") return 8;
        return atStdRate(price);
      }
      return atStdRate(price);
    };
    var atIsHeavy = function (pct) { return pct === 8 || pct === 12; };
    var atTax = function (price, pct, area) {
      var bp = Math.round(pct * 10000);
      var acq = atCut10(price * bp / 1000000);
      var edu = atIsHeavy(pct) ? atCut10(price * AT_EDU_HEAVY) : atCut10(acq / 10);
      var rural = 0;
      if (area === "gt") {
        rural = atCut10(price * (pct === 12 ? AT_RURAL_12 : (pct === 8 ? AT_RURAL_8 : AT_RURAL_STD)));
      }
      return { pct: pct, acq: acq, edu: edu, rural: rural, total: acq + edu + rural };
    };
    var atState = function () {
      return {
        price: atPrice(),
        houses: atRadio("at-houses", "1"),
        region: atRadio("at-region", "reg"),
        owner: atRadio("at-owner", "person"),
        area: atRadio("at-area", "le"),
        temp2: atRadio("at-temp", "no")
      };
    };

    /* --- 17a. The acquisition tax bill --- */
    var atUpdate = function () {
      var st = atState();
      var price = st.price;
      var ids = ["at-total", "at-total-sub", "at-rate", "at-acq", "at-edu", "at-rural", "at-eff"];
      if (!(price > 0)) {
        for (var z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("at-total-sub", "Enter the purchase price above");
        setText("at-note", "Enter the price you are paying for the home, in 만원 (₩700,000,000 is 70,000). The calculator then shows the acquisition tax, the local education tax and — above 85㎡ — the rural special tax.");
        return;
      }
      var pct = atRateOf(price, st.houses, st.region, st.owner, st.temp2);
      var t = atTax(price, pct, st.area);
      var eff = t.total / price * 100;
      var sub = st.owner === "corp"
        ? "법인 (corporation) · " + (st.region === "reg" ? "조정대상지역" : "outside 조정대상지역")
        : atHouseLabel(st.houses) + " · " + (st.region === "reg" ? "조정대상지역" : "outside 조정대상지역");
      sub += " · " + (st.area === "gt" ? "over 85㎡" : "85㎡ or less") + " · " + atRateStr(pct);

      setText("at-total", atWon(t.total));
      setText("at-total-sub", sub);
      setText("at-rate", atRateStr(pct));
      setText("at-acq", atWon(t.acq));
      setText("at-edu", atWon(t.edu));
      if (st.area === "gt") {
        setText("at-rural", atWon(t.rural) + " (" + (pct === 12 ? "1.0%" : (pct === 8 ? "0.6%" : "0.2%")) + " of the price)");
      } else {
        setText("at-rural", "₩0 (not charged — 85㎡ or less)");
      }
      setText("at-eff", atFmt(eff, 2) + "% of the price");

      var prefix = "";
      if (st.owner !== "corp" && st.houses === "2" && st.region === "reg" && st.temp2 === "yes") {
        prefix = "일시적 2주택 exception: the 8% heavy rate is waived as long as the old home is sold within 3 years (2 years if both homes are in a 조정대상지역); if it is not, the difference and a penalty are collected. ";
      }
      var head;
      if (st.owner === "corp") {
        head = "A corporation (법인) pays a flat 12% on any home it buys: 4% standard + 2% × 400% (지방세법 제13조의2).";
      } else if (pct === 12) {
        head = "With this household holding " + atHouseLabel(st.houses) + (st.region === "reg" ? " and buying in a 조정대상지역" : "") + ", the heavy rate is 12%: 4% standard + 2% × 400%.";
      } else if (pct === 8) {
        head = "A " + (st.houses === "2" ? "second" : "third") + " home " + (st.region === "reg" ? "in a 조정대상지역" : "outside a 조정대상지역") + " is charged the heavy rate of 8%: 4% standard + 2% × 200%.";
      } else if (price <= 600000000) {
        head = "At ₩" + atFmt(price) + " the home is at or under ₩600 million, so the standard 1–3% rate is 1%.";
      } else if (price > 900000000) {
        head = "Above ₩900 million the standard 1–3% rate is 3%.";
      } else {
        head = "At ₩" + atFmt(price) + " the price is between ₩600 million and ₩900 million, so the rate is (" + atFmt(price) + " × 2 ÷ 300,000,000 − 3) × 1/100 = " + atRateStr(pct) + ", rounded to four decimal places.";
      }
      var sur;
      if (atIsHeavy(pct)) {
        sur = "Acquisition tax is " + atWon(t.acq) + " and the local education tax is 0.4% of the price (" + atWon(t.edu) + ").";
      } else {
        sur = "Acquisition tax is " + atWon(t.acq) + " and the local education tax is 10% of it (" + atWon(t.edu) + ").";
      }
      var ruralTxt = st.area === "gt"
        ? "Above 85㎡ the rural special tax (농어촌특별세) adds " + atWon(t.rural) + "."
        : "Up to 85㎡ the rural special tax (농어촌특별세) is not charged.";
      setText("at-note", prefix + head + " " + sur + " " + ruralTxt + " The total is " + atWon(t.total) + " — " + atFmt(eff, 2) + "% of the price. File and pay within 60 days of the 취득일.");
    };

    /* --- 17b. 생애최초 first-time buyer relief --- */
    var atFirst = function () {
      var price = atPrice();
      var area = atRadio("at-area", "le");
      var kind = atRadio("at-first", "200");
      var ids = ["at-first-total", "at-first-total-sub", "at-first-cap", "at-first-acq", "at-first-relief",
        "at-first-acq-after", "at-first-edu", "at-first-rural", "at-first-saved"];
      if (!(price > 0)) {
        for (var z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("at-first-total-sub", "Enter the purchase price above");
        setText("at-first-note", "Enter the price above to see the 생애최초 relief — up to ₩2,000,000 of acquisition tax (₩3,000,000 for a small 공동주택, 도시형 생활주택, qualifying 다가구 part or a home in an 인구감소지역) on a home of ₩1.2 billion or less.");
        return;
      }
      var cap = kind === "300" ? 3000000 : 2000000;
      var pct = atStdRate(price);
      var t = atTax(price, pct, area);
      var capLabel = atWon(cap) + (kind === "300" ? " (small 공동주택 · 도시형 · 다가구 · 인구감소지역)" : " (general home)");

      if (price > AT_FIRST_LIMIT) {
        setText("at-first-total", atWon(t.total));
        setText("at-first-total-sub", atWon(price) + " · over ₩1.2 billion — no 생애최초 relief · 1-home rate " + atRateStr(pct));
        setText("at-first-cap", "not available — the relief stops at ₩1.2 billion");
        setText("at-first-acq", atWon(t.acq));
        setText("at-first-relief", "₩0");
        setText("at-first-acq-after", atWon(t.acq));
        setText("at-first-edu", atWon(t.edu));
        setText("at-first-rural", area === "gt" ? atWon(t.rural) : "₩0 (85㎡ or less)");
        setText("at-first-saved", "₩0");
        setText("at-first-note", "The 생애최초 relief is limited to a 취득당시가액 of ₩1.2 billion or less (지방세특례제한법 제36조의3). At " + atWon(price) + " the full tax applies: " + atWon(t.acq) + " acquisition tax and " + atWon(t.edu) + " local education tax" + (area === "gt" ? " plus " + atWon(t.rural) + " rural special tax" : "") + " — " + atWon(t.total) + " at the 1-home rate of " + atRateStr(pct) + ".");
        return;
      }

      var relief = Math.min(t.acq, cap);
      var ratio = t.acq > 0 ? relief / t.acq : 0;
      var eduRed = t.acq > 0 ? atRound10(t.edu * relief / t.acq) : 0;
      if (eduRed > t.edu) eduRed = t.edu;
      var eduAfter = t.edu - eduRed;
      var acqAfter = t.acq - relief;
      var ruralExtra = area === "gt" ? atCut10(relief * 0.2) : 0;
      var ruralTotal = t.rural + ruralExtra;
      var totalAfter = acqAfter + eduAfter + ruralTotal;
      var saved = t.total - totalAfter;

      setText("at-first-total", atWon(totalAfter));
      setText("at-first-total-sub", atWon(price) + " · cap " + atWon(cap) + " · 1-home rate " + atRateStr(pct));
      setText("at-first-cap", capLabel);
      setText("at-first-acq", atWon(t.acq));
      setText("at-first-relief", relief > 0 ? "−" + atWon(relief) : "₩0");
      setText("at-first-acq-after", atWon(acqAfter));
      setText("at-first-edu", atWon(eduAfter) + " (" + atWon(t.edu) + " less " + atWon(eduRed) + ")");
      setText("at-first-rural", area === "gt"
        ? atWon(ruralTotal) + " (" + atWon(t.rural) + " + " + atWon(ruralExtra) + " on the relieved tax)"
        : "₩0 (85㎡ or less)");
      setText("at-first-saved", atWon(saved));

      var note;
      if (relief >= t.acq) {
        note = "At " + atWon(price) + " the 1-home acquisition tax is " + atWon(t.acq) + " (rate " + atRateStr(pct) + "), at or under the " + atWon(cap) + " cap — so the acquisition tax is waived in full, and the " + atWon(t.edu) + " local education tax with it. ";
      } else {
        note = "At " + atWon(price) + " the 1-home acquisition tax is " + atWon(t.acq) + " (rate " + atRateStr(pct) + "); the relief is the smaller of that and the " + atWon(cap) + " cap, so " + atWon(relief) + " comes off the acquisition tax and the same ratio (" + atFmt(ratio * 100, 2) + "%) comes off the " + atWon(t.edu) + " local education tax — " + atWon(eduRed) + ". ";
      }
      note += area === "gt"
        ? "Above 85㎡ the rural special tax is " + atWon(t.rural) + " on the purchase plus 20% of the relieved tax (" + atWon(ruralExtra) + "). "
        : "Up to 85㎡ no rural special tax is charged. ";
      note += "The total is " + atWon(totalAfter) + " — " + atWon(saved) + " less than without the relief. Requires that neither you nor your spouse has ever owned a home, that you will live in it, that you are not a minor and that you buy as an individual; the relief runs for homes acquired by 31 December 2028 and is clawed back if the home is sold, gifted or rented within 3 years.";
      setText("at-first-note", note);
    };

    /* --- 17c. The same home by household home count and area --- */
    var atCompare = function () {
      var price = atPrice();
      var area = atRadio("at-area", "le");
      var body = $("at-compare-body");
      if (!(price > 0)) {
        if (body) body.innerHTML = "";
        setText("at-compare-sub", "Enter the purchase price above");
        setText("at-compare-note", "The table shows the total tax on the same home under every household home count, inside and outside a 조정대상지역.");
        return;
      }
      var hs = ["1", "2", "3", "4"];
      var gets = {};
      var html = "";
      for (var i = 0; i < hs.length; i++) {
        var a = atTax(price, atRateOf(price, hs[i], "reg", "person", "no"), area);
        var b = atTax(price, atRateOf(price, hs[i], "other", "person", "no"), area);
        gets[hs[i]] = { a: a, b: b };
        html += "<tr><td>" + atHouseLabel(hs[i]) + "</td><td>" + atRateStr(a.pct) + "</td><td><strong>" + atWon(a.total) + "</strong></td><td>" + atRateStr(b.pct) + "</td><td><strong>" + atWon(b.total) + "</strong></td></tr>";
      }
      if (body) body.innerHTML = html;
      setText("at-compare-sub", "Individual · " + atWon(price) + " · " + (area === "gt" ? "over 85㎡ · 농어촌특별세 included" : "85㎡ or less") + " · no relief · no temporary-2-home exception");
      var note = "At " + atWon(price) + " a first home costs " + atWon(gets["1"].a.total) + " in either area. ";
      note += "A second home in a 조정대상지역 is " + atRateStr(gets["2"].a.pct) + " — " + atWon(gets["2"].a.total) + " — while outside it stays at " + atWon(gets["2"].b.total) + "; ";
      note += "a third home is " + atWon(gets["3"].a.total) + " inside and " + atWon(gets["3"].b.total) + " outside, and a fourth home or a corporation pays " + atRateStr(gets["4"].a.pct) + " — " + atWon(gets["4"].a.total) + " — anywhere. ";
      note += area === "gt"
        ? "농어촌특별세 (0.2% · 0.6% · 1.0%) is already in these totals. "
        : "Up to 85㎡ no 농어촌특별세 is charged; over 85㎡ it adds 0.2% at 1–3%, 0.6% at 8% and 1.0% at 12%. ";
      note += "A temporary second home (old home sold within 3 years, 2 years if both are in 조정대상지역) keeps the 1-home rate, and a home with a 시가표준액 of ₩100 million or less (₩200 million outside the capital region) does not count.";
      setText("at-compare-note", note);
    };

    /* --- 17d. One home, at nine prices --- */
    var atEok = function (v) { return String(v / 100000000) + "억"; };
    var atPriceTable = function () {
      var rows = [300000000, 500000000, 600000000, 700000000, 800000000, 900000000, 1000000000, 1200000000, 1500000000];
      var body = $("at-price-body");
      var html = "";
      for (var i = 0; i < rows.length; i++) {
        var p = rows[i];
        var pct = atStdRate(p);
        var lo = atTax(p, pct, "le");
        var hi = atTax(p, pct, "gt");
        html += "<tr><td>" + atEok(p) + "</td><td>" + atRateStr(pct) + "</td><td>" + atWon(lo.acq) + "</td><td>" + atWon(lo.edu) + "</td><td><strong>" + atWon(lo.total) + "</strong></td><td>" + atWon(hi.total) + "</td></tr>";
      }
      if (body) body.innerHTML = html;

      var price = atPrice();
      if (!(price > 0)) {
        setText("at-price-note", "Enter the price above to see which row of the table is yours.");
        return;
      }
      var pctIn = atStdRate(price);
      var cur = atTax(price, pctIn, "le");
      var curHi = atTax(price, pctIn, "gt");
      var note;
      if (price < rows[0]) {
        note = "Your " + atWon(price) + " is below the 3억 row: at the 1% rate it is " + atWon(cur.total) + " at 85㎡ or less and " + atWon(curHi.total) + " above 85㎡.";
      } else if (price > rows[rows.length - 1]) {
        note = "Your " + atWon(price) + " is above the 15억 row: above ₩900 million the rate is a flat 3%, so " + atWon(cur.total) + " at 85㎡ or less and " + atWon(curHi.total) + " above 85㎡.";
      } else {
        var idx = -1;
        for (var j = 0; j < rows.length; j++) if (rows[j] === price) idx = j;
        if (idx >= 0) {
          note = "Your " + atWon(price) + " is the " + atEok(price) + " row: " + atWon(cur.total) + " at 85㎡ or less and " + atWon(curHi.total) + " above 85㎡.";
        } else {
          var prev = rows[0], next = rows[rows.length - 1];
          for (var m = 0; m < rows.length; m++) if (rows[m] < price) prev = rows[m];
          for (var n = rows.length - 1; n >= 0; n--) if (rows[n] > price) next = rows[n];
          note = "Your " + atWon(price) + " sits between the " + atEok(prev) + " row and the " + atEok(next) + " row: at " + atRateStr(pctIn) + " it is " + atWon(cur.total) + " at 85㎡ or less and " + atWon(curHi.total) + " above 85㎡.";
        }
      }
      setText("at-price-note", note);
    };

    var atRefresh = function () {
      atUpdate();
      atFirst();
      atCompare();
      atPriceTable();
    };

    onInput(["at-price", "at-houses-1", "at-houses-2", "at-houses-3", "at-houses-4",
      "at-region-reg", "at-region-other", "at-owner-person", "at-owner-corp",
      "at-area-le", "at-area-gt", "at-temp-no", "at-temp-yes",
      "at-first-200", "at-first-300"], atRefresh);
  }

  /* ---------- 18. Korea part-time pay (알바 급여: 주휴 · 연장 · 야간 · 휴일 → 최저임금 → 실수령) ---------- */
  var ptc = $("pt-calc");
  if (ptc) {
    /* Labour Standards Act [시행 2026-12-10, 법률 제21784호]:
       제56조① 연장근로 50% 이상 가산 · ② 휴일근로 8시간 이내 50% / 8시간 초과 100% · ③ 야간(22:00~06:00) 50% 이상,
       제53조① 연장근로 1주 12시간 한도, 제11조②·시행령 제7조 별표1(상시 4명 이하 사업장 제56조 미적용),
       제55조①·시행령 제30조①(주휴: 1주 소정근로일 개근), 제18조③(4주 평균 15시간 미만 제외).
       최저임금: 2026년 10,320원·월 2,156,880원(고용노동부 고시 제2025-47호), 2027년 10,700원·월 2,236,300원(제2026-60호).
       60시간 미만 단시간근로자: 국민연금법 시행령 제2조4호, 국민건강보험법 시행령 제9조1호,
       고용보험법 시행령 제3조①(②1호 3개월 이상 계속 근로는 적용).
       사업소득 원천징수 3.3% = 소득세 3% + 지방소득세 0.3% (소득세법 제127조①3, 국세청 안내).
       2026 요율: 국민연금 4.75%(기준소득월액 410,000~6,590,000), 건강보험 3.595%,
       장기요양 = 건강보험료의 13.14%, 고용보험 0.9%. A month is 365/7/12 = 4.345 weeks, hours rounded to the whole
       (the convention that puts a 40-hour week on 209 hours: 174 worked + 35 holiday). */
    var PT_M = 365 / 7 / 12;
    var PT_MIN26 = 10320, PT_MIN27 = 10700;
    var PT_NPS = 0.0475, PT_NPS_HI = 6590000, PT_NPS_LO = 410000,
      PT_HEALTH = 0.03595, PT_LTC = 0.1314, PT_EMP = 0.009;
    var PT_BRACKETS = [
      [14000000, 0.06, 0],
      [50000000, 0.15, 1260000],
      [88000000, 0.24, 5760000],
      [150000000, 0.35, 15440000],
      [300000000, 0.38, 19940000],
      [500000000, 0.40, 25940000],
      [1000000000, 0.42, 35940000],
      [Infinity, 0.45, 65940000]
    ];

    var ptWon = function (v) {
      if (!isFinite(v)) return "–";
      return (v < 0 ? "−₩" : "₩") + Math.round(Math.abs(v)).toLocaleString("en-US");
    };
    var ptNum = function (v) {
      if (!isFinite(v)) return "–";
      var s = (Math.round(v * 10) / 10).toFixed(1);
      return s.slice(-2) === ".0" ? s.slice(0, -2) : s;
    };
    var ptHours = function (v) { return ptNum(v) + " h"; };
    var ptFloor10 = function (v) { return Math.floor(v / 10) * 10; };
    var ptShare = function (v) { return Math.round(v * 1000) / 10; };
    var ptNeg = function (v) { return v > 0.5 ? "−" + ptWon(v) : "₩0"; };
    var ptRadio = function (name, dflt) {
      var r = document.querySelector('input[name="' + name + '"]:checked');
      return r ? r.value : dflt;
    };

    var ptState = function () {
      return {
        wage: Math.max(0, num($("pt-wage"), 0)),
        dayHours: Math.max(0, Math.min(24, num($("pt-day-hours"), 0))),
        days: Math.max(1, Math.min(7, Math.round(num($("pt-days"), 5)))),
        ot: Math.max(0, Math.min(60, num($("pt-overtime"), 0))),
        night: Math.max(0, Math.min(60, num($("pt-night"), 0))),
        hw: Math.max(0, Math.min(24, num($("pt-holiday"), 0))),
        five: ptRadio("pt-size", "5") !== "small",
        attended: ptRadio("pt-attend", "yes") !== "no"
      };
    };

    /* One week plus its month. Premiums (article 56) apply in a workplace of five or more;
       the weekly holiday pay (article 55(1)) applies in every workplace. */
    var ptModel = function (st) {
      var wage = st.wage;
      var contract = st.dayHours * st.days;
      /* Hours already past the 8-hour day or the 40-hour week count as overtime. */
      var contractOT = Math.max(Math.max(0, st.dayHours - 8) * st.days, Math.max(0, contract - 40));
      var otTotal = contractOT + st.ot;
      var hh = (st.attended && contract >= 15) ? Math.min(8, contract / 5) : 0;
      var prem = st.five ? 1 : 0;
      var hwLo = Math.min(st.hw, 8), hwHi = Math.max(0, st.hw - 8);

      var base = (contract + st.ot + st.hw) * wage;
      var otPay = otTotal * 0.5 * wage * prem;
      var nightPay = st.night * 0.5 * wage * prem;
      var hwPay = (hwLo * 0.5 + hwHi * 1.0) * wage * prem;
      var holidayPay = hh * wage;
      var weekTotal = base + otPay + nightPay + hwPay + holidayPay;
      var hours = contract + st.ot + st.hw;
      var eff = hours > 0 ? weekTotal / hours : 0;

      var mContract = Math.round(contract * PT_M);
      var mOT = Math.round(otTotal * PT_M);
      var mNight = Math.round(st.night * PT_M);
      var mHWlo = Math.round(hwLo * PT_M);
      var mHWhi = Math.round(hwHi * PT_M);
      var mHoliday = Math.round(hh * PT_M);
      var monthBase = (mContract + mOT + mHWlo + mHWhi) * wage;
      var monthOT = mOT * 0.5 * wage * prem;
      var monthNight = mNight * 0.5 * wage * prem;
      var monthHW = (mHWlo * 0.5 + mHWhi * 1.0) * wage * prem;
      var monthHolidayPay = mHoliday * wage;
      var monthTotal = monthBase + monthOT + monthNight + monthHW + monthHolidayPay;

      return {
        contract: contract, contractOT: contractOT, otTotal: otTotal, holidayHours: hh,
        hwLo: hwLo, hwHi: hwHi, base: base, otPay: otPay, nightPay: nightPay, hwPay: hwPay,
        holidayPay: holidayPay, weekTotal: weekTotal, hours: hours, eff: eff,
        mContract: mContract, mOT: mOT, mNight: mNight, mHWlo: mHWlo, mHWhi: mHWhi, mHoliday: mHoliday,
        monthOT: monthOT, monthNight: monthNight, monthHW: monthHW, monthHolidayPay: monthHolidayPay,
        monthTotal: monthTotal, monthHours: mContract + mOT + mHWlo + mHWhi + mHoliday
      };
    };

    /* --- 18a. This week's pay --- */
    var ptUpdate = function (st) {
      var resultEl = $("pt-total"), subEl = $("pt-total-sub"), note = $("pt-note");
      var blank = ["pt-contract", "pt-hours", "pt-base", "pt-ot", "pt-nightpay", "pt-hwpay",
        "pt-holidaypay", "pt-month", "pt-eff", "pt-status"];
      if (!(st.wage > 0) || !(st.dayHours > 0)) {
        if (resultEl) resultEl.textContent = "–";
        if (subEl) subEl.textContent = "Enter an hourly wage and your contracted hours";
        for (var z = 0; z < blank.length; z++) setText(blank[z], "–");
        if (note) note.textContent = "Enter an hourly wage and the hours your contract sets; overtime, night and holiday hours are added on top of it.";
        return;
      }
      var r = ptModel(st);

      if (resultEl) resultEl.textContent = ptWon(r.weekTotal);
      if (subEl) {
        subEl.textContent = ptHours(r.hours) + " worked · " + ptWon(r.monthTotal) +
          " a month · " + ptWon(r.eff) + " an hour effectively";
      }
      setText("pt-contract", ptHours(r.contract) + " — " + ptNum(st.dayHours) + " h × " + st.days +
        (st.days === 1 ? " day" : " days"));
      setText("pt-hours", ptHours(r.hours));
      setText("pt-base", ptWon(r.base));
      setText("pt-ot", ptWon(r.otPay));
      setText("pt-nightpay", ptWon(r.nightPay));
      setText("pt-hwpay", ptWon(r.hwPay));
      setText("pt-holidaypay", ptWon(r.holidayPay));
      setText("pt-month", ptWon(r.monthTotal));
      setText("pt-eff", ptWon(r.eff));

      if (!st.attended) setText("pt-status", ptNum(r.contract) + " hours — a day missed");
      else if (r.contract < 15) setText("pt-status", ptNum(r.contract) + " hours — under the 15-hour line");
      else if (r.contract > 40) setText("pt-status", ptNum(r.contract) + " hours — met, first 40 count");
      else setText("pt-status", ptNum(r.contract) + " hours — met");

      if (note) {
        var parts = [];
        if (!st.attended) {
          parts.push("You marked a scheduled day you did not work, so this week earns no weekly holiday pay (주휴수당) — the paid day off needs every scheduled day worked.");
        } else if (r.contract < 15) {
          parts.push("A contracted week under 15 hours is outside the paid weekly holiday (article 18(3)), so no 주휴수당 is added for this week.");
        } else {
          parts.push("Weekly holiday pay is a fifth of the contracted week — " + ptNum(r.contract) + " ÷ 5" +
            (r.contract / 5 > 8 ? ", capped at 8 hours" : "") + " — so " + ptHours(r.holidayHours) + " × " + ptWon(st.wage) +
            " = " + ptWon(r.holidayPay) + " a week.");
        }
        if (r.contractOT > 0) {
          parts.push("Your contract already runs past the 8-hour day or the 40-hour week: " + ptHours(r.contractOT) +
            " of the contracted hours count as overtime and carry the premium.");
        }
        if (st.five) {
          if (r.otTotal > 0) parts.push("Overtime: " + ptHours(r.otTotal) + " at wage × 1.5 — the 50% premium is " + ptWon(r.otPay) + " on top of the base pay.");
          if (st.night > 0) parts.push("Night work (22:00–06:00) adds 50% to every hour actually worked then: " + ptWon(r.nightPay) + ". An hour that is both overtime and night pays 200%.");
          if (st.hw > 0) parts.push("Holiday work pays 150% for the first 8 hours and 200% beyond 8 hours: " + ptWon(r.hwPay) + " on top of the base hour.");
          if (r.otTotal > 12) parts.push("More than 12 hours of overtime in a week is past the limit of article 53(1): even by agreement the week can go to 12 hours of overtime only.");
        } else {
          parts.push("With fewer than five employees the 50% and 100% premiums of article 56 do not apply — overtime, night and holiday hours are paid at the plain hourly rate — but the weekly holiday pay of article 55(1) and the minimum wage still are. A contract can be more generous than the law.");
        }
        parts.push("A month is 4.345 weeks (365 ÷ 7 ÷ 12) with hours rounded to the whole — the convention that puts a 40-hour week on 209 hours.");
        note.textContent = parts.join(" ");
      }
    };

    /* --- 18b. The minimum wage check --- */
    var ptMin = function (st) {
      var ids = ["pt-min-verdict", "pt-min-sub", "pt-min-gap26", "pt-min-gap27", "pt-min-monthly", "pt-min-short"];
      if (!(st.wage > 0)) {
        for (var z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("pt-min-note", "Enter your hourly wage above, and the calculator sets it against the 2026 minimum of ₩10,320 an hour (₩2,156,880 a month on 209 hours) and the 2027 minimum of ₩10,700 (₩2,236,300).");
        return;
      }
      var w = st.wage;
      var g26 = Math.round(w - PT_MIN26), g27 = Math.round(w - PT_MIN27);
      var verdict;
      if (g26 > 0) verdict = ptWon(g26) + " above the 2026 minimum";
      else if (g26 < 0) verdict = ptWon(-g26) + " below the 2026 minimum";
      else verdict = "Exactly the 2026 minimum";
      setText("pt-min-verdict", verdict);
      setText("pt-min-sub", ptWon(w) + " an hour · " + ptWon(w * 209) + " for a 209-hour month");
      setText("pt-min-gap26", g26 === 0 ? "₩0 — at the minimum" : (g26 > 0 ? "+" + ptWon(g26) + " / h" : "−" + ptWon(-g26) + " / h"));
      setText("pt-min-gap27", g27 === 0 ? "₩0 — at the minimum" : (g27 > 0 ? "+" + ptWon(g27) + " / h" : "−" + ptWon(-g27) + " / h"));
      setText("pt-min-monthly", ptWon(w * 209));
      var shortWeek = g26 < 0 ? (-g26) * st.dayHours * st.days : 0;
      setText("pt-min-short", shortWeek > 0 ? ptWon(shortWeek) + " a week" : "₩0");

      var note;
      if (g26 > 0) {
        note = "Your " + ptWon(w) + " an hour is " + ptWon(g26) + " above the 2026 minimum wage (Ministry of Employment and Labour notice 2025-47: ₩10,320 an hour, ₩2,156,880 a month on 209 hours)";
        note += g27 > 0 ? ", and " + ptWon(g27) + " above the 2027 minimum of ₩10,700 (notice 2026-60: ₩2,236,300 a month)."
          : (g27 < 0 ? ", though from 1 January 2027 the minimum rises 3.7% to ₩10,700 and your rate would be " + ptWon(-g27) + " under it." : ", and exactly the 2027 minimum of ₩10,700 from 1 January 2027.");
      } else if (g26 < 0) {
        note = "Your " + ptWon(w) + " an hour is " + ptWon(-g26) + " below the 2026 minimum wage of ₩10,320 (notice 2025-47) — a shortfall of " +
          ptWon(-g26 * st.dayHours * st.days) + " a week at " + ptHours(st.dayHours * st.days) + " and " + ptWon(-g26 * 209) +
          " a month at 209 hours. The minimum is a floor that no agreement can go under; unpaid wages can be claimed at the labour office (1350) with three years of back pay.";
      } else {
        note = "Your " + ptWon(w) + " an hour is exactly the 2026 minimum wage (Ministry of Employment and Labour notice 2025-47: ₩10,320 an hour, ₩2,156,880 a month on 209 hours). From 1 January 2027 the minimum rises 3.7% to ₩10,700 an hour and ₩2,236,300 a month (notice 2026-60), so this rate would be " + ptWon(-g27) + " under it.";
      }
      note += " The test is the hourly rate for the contracted hour: the weekly holiday pay sits on top for hourly workers, and a monthly salary's 209 hours already count 35 holiday hours at that rate.";
      setText("pt-min-note", note);
    };

    /* --- 18c. Net pay: the same wage-earner tax model as the salary calculator --- */
    var ptWork = function (g) {
      var d;
      if (g <= 5000000) d = g * 0.7;
      else if (g <= 15000000) d = 3500000 + (g - 5000000) * 0.4;
      else if (g <= 45000000) d = 7500000 + (g - 15000000) * 0.15;
      else if (g <= 100000000) d = 12000000 + (g - 45000000) * 0.05;
      else d = 14750000 + (g - 100000000) * 0.02;
      return Math.min(d, 20000000);
    };
    var ptBracket = function (base) {
      for (var i = 0; i < PT_BRACKETS.length; i++) if (base <= PT_BRACKETS[i][0]) return PT_BRACKETS[i];
      return PT_BRACKETS[PT_BRACKETS.length - 1];
    };
    var ptCreditLimit = function (g) {
      if (g <= 33000000) return 740000;
      if (g <= 70000000) return Math.max(740000 - (g - 33000000) * 0.008, 660000);
      if (g <= 120000000) return Math.max(660000 - (g - 70000000) * 0.5, 500000);
      return Math.max(500000 - (g - 120000000) * 0.5, 200000);
    };
    var ptCreditOf = function (calc) {
      return calc <= 1300000 ? calc * 0.55 : 715000 + (calc - 1300000) * 0.3;
    };
    var ptAnnualTax = function (g, pension, premiums) {
      var income = Math.max(0, g - ptWork(g));
      var route = function (usePremiums, useStandard) {
        var base = Math.max(0, income - 1500000 - pension - (usePremiums ? premiums : 0));
        var br = ptBracket(base);
        var calc = Math.max(0, base * br[1] - br[2]);
        var credit = Math.min(ptCreditOf(calc), ptCreditLimit(g));
        return Math.max(0, calc - credit - (useStandard ? 130000 : 0));
      };
      var a = route(true, false), b = route(false, true);
      return Math.min(a, b);
    };

    var ptNet = function (st) {
      var mode = ptRadio("pt-ded", "four");
      var ids = ["pt-net-result", "pt-net-sub", "pt-net-gross", "pt-net-nps", "pt-net-health",
        "pt-net-ltc", "pt-net-emp", "pt-net-tax", "pt-net-local", "pt-net-deduct", "pt-net-week"];
      var body = $("pt-net-table-body");
      if (!(st.wage > 0) || !(st.dayHours > 0)) {
        for (var z = 0; z < ids.length; z++) setText(ids[z], "–");
        if (body) body.innerHTML = "";
        setText("pt-net-table-cap", "Enter an hourly wage above");
        setText("pt-net-note", "Enter your hourly wage and hours above, and the take-home appears here — the four insurances for an employee, 3.3% for business income, or nothing withheld.");
        return;
      }
      var r = ptModel(st);
      var gross = r.monthTotal;

      /* employee: four insurances, only once the contracted month reaches 60 hours */
      var eligible = r.mContract >= 60;
      var nps = 0, health = 0, ltc = 0, emp = 0, floored = false, capped = false;
      if (eligible) {
        var npsBase = Math.floor(gross / 1000) * 1000;
        floored = npsBase < PT_NPS_LO;
        capped = npsBase > PT_NPS_HI;
        npsBase = Math.min(Math.max(npsBase, PT_NPS_LO), PT_NPS_HI);
        nps = ptFloor10(npsBase * PT_NPS);
        health = ptFloor10(gross * PT_HEALTH);
        ltc = ptFloor10(health * PT_LTC);
        emp = ptFloor10(gross * PT_EMP);
      }
      var ins = nps + health + ltc + emp;
      var owed = ptAnnualTax(gross * 12, nps * 12, (health + ltc + emp) * 12);
      var incomeTax = Math.round(owed);
      var local = Math.round(owed * 0.1);
      var taxMonth = (incomeTax + local) / 12;
      var fourDeduct = ins + taxMonth;
      var fourNet = gross - fourDeduct;

      var bizIncome = Math.round(gross * 0.03), bizLocal = Math.round(gross * 0.003);
      var bizDeduct = bizIncome + bizLocal;
      var bizNet = gross - bizDeduct;

      setText("pt-net-gross", ptWon(gross));

      if (mode === "four") {
        setText("pt-net-result", ptWon(fourNet));
        setText("pt-net-sub", "after " + ptWon(ins) + " of insurances and " + ptWon(taxMonth) +
          " of income tax — " + ptShare(fourNet / gross) + "% of " + ptWon(gross));
        setText("pt-net-nps", eligible ? ptNeg(nps) : "₩0 (under 60 h)");
        setText("pt-net-health", eligible ? ptNeg(health) : "₩0 (under 60 h)");
        setText("pt-net-ltc", eligible ? ptNeg(ltc) : "₩0 (under 60 h)");
        setText("pt-net-emp", eligible ? ptNeg(emp) : "₩0 (under 60 h)");
        setText("pt-net-tax", ptNeg(incomeTax / 12));
        setText("pt-net-local", ptNeg(local / 12));
        setText("pt-net-deduct", ptNeg(fourDeduct));
        setText("pt-net-week", ptWon(fourNet / PT_M));
      } else if (mode === "biz") {
        setText("pt-net-result", ptWon(bizNet));
        setText("pt-net-sub", "after 3.3% withholding of " + ptWon(bizDeduct) + " — " + ptShare(bizNet / gross) + "% of " + ptWon(gross));
        setText("pt-net-nps", "—");
        setText("pt-net-health", "—");
        setText("pt-net-ltc", "—");
        setText("pt-net-emp", "—");
        setText("pt-net-tax", "−" + ptWon(bizIncome) + " (3%)");
        setText("pt-net-local", "−" + ptWon(bizLocal) + " (0.3%)");
        setText("pt-net-deduct", "−" + ptWon(bizDeduct));
        setText("pt-net-week", ptWon(bizNet / PT_M));
      } else {
        setText("pt-net-result", ptWon(gross));
        setText("pt-net-sub", "nothing withheld — the whole " + ptWon(gross) + " a month");
        setText("pt-net-nps", "—");
        setText("pt-net-health", "—");
        setText("pt-net-ltc", "—");
        setText("pt-net-emp", "—");
        setText("pt-net-tax", "₩0");
        setText("pt-net-local", "₩0");
        setText("pt-net-deduct", "₩0");
        setText("pt-net-week", ptWon(gross / PT_M));
      }

      if (body) {
        body.innerHTML =
          "<tr><td>Employee — 4대보험 + income tax</td><td>−" + ptWon(fourDeduct) + "</td><td><strong>" + ptWon(fourNet) + "</strong></td><td>" + ptShare(fourNet / gross) + "%</td></tr>" +
          "<tr><td>Business income — 3.3% withheld</td><td>−" + ptWon(bizDeduct) + "</td><td>" + ptWon(bizNet) + "</td><td>" + ptShare(bizNet / gross) + "%</td></tr>" +
          "<tr><td>Nothing withheld</td><td>₩0</td><td>" + ptWon(gross) + "</td><td>100%</td></tr>";
      }
      setText("pt-net-table-cap", "Monthly pay " + ptWon(gross) + " (" + ptTimeMonth(r) + ") · the same month under each way of being paid");

      var note;
      if (mode === "four") {
        if (!eligible) {
          note = "Your contracted month is " + ptNum(r.mContract) + " h — under 60 hours a month. A part-timer contracted below 60 hours a month is outside the National Pension (국민연금법 시행령 제2조4호) and outside health insurance and long-term care (국민건강보험법 시행령 제9조1호), so only income tax is shown. Employment insurance is excluded under 60 hours a month too, but from the first day once you have worked there three months or more it applies (고용보험법 시행령 제3조). 산재보험 is paid by the employer alone.";
        } else {
          note = "The four insurances come off the monthly pay: national pension 4.75% (" + ptWon(nps) + "), health 3.595% (" + ptWon(health) +
            "), long-term care 13.14% of the health premium (" + ptWon(ltc) + ") and employment insurance 0.9% (" + ptWon(emp) +
            "). 산재보험 is paid by the employer alone. Income tax is the year-end settlement's tax on twelve months of this pay, after the pension, the basic deduction and the wage-earner credit, divided by twelve — " +
            ptWon(incomeTax / 12) + " plus " + ptWon(local / 12) + " local income tax. A payslip withholds the 간이세액표 amount instead, which can be a little higher or lower and is settled in February.";
          if (floored) note += " The pension base is below the ₩410,000 floor, so it is charged on ₩410,000.";
          if (capped) note += " The pension base stops at the ₩6,590,000 cap.";
          note += " No tax-free meal allowance is assumed.";
        }
      } else if (mode === "biz") {
        note = "3.3% is withheld on 사업소득 (business income) — 3% income tax (" + ptWon(bizIncome) + ") plus 0.3% local income tax (" + ptWon(bizLocal) +
          ") — for freelancers, tutors, insurance agents and other 인적용역 work contracted as a service rather than a wage. It is a prepayment: the income goes on the May 종합소득세 return and the final tax depends on expenses and other income. Whether you are a worker or a business is decided by how the work is actually done, not by the label on the contract.";
      } else {
        note = "Nothing is withheld — cash pay, a one-day job, or an employer who takes nothing out. Income tax and the insurances can still be owed later: the year-end settlement (연말정산) or the May return works them out, and employee contributions can be collected afterwards.";
      }
      setText("pt-net-note", note);
    };

    var ptTimeMonth = function (r) {
      var bits = [];
      if (r.mContract > 0) bits.push(r.mContract + " contracted h");
      if (r.mOT > 0) bits.push(r.mOT + " overtime h");
      if (r.mHoliday > 0) bits.push(r.mHoliday + " holiday h");
      if (r.mHWlo + r.mHWhi > 0) bits.push((r.mHWlo + r.mHWhi) + " holiday-work h");
      return bits.length ? bits.join(" + ") + " = " + r.monthHours + " h" : r.monthHours + " h";
    };

    /* --- 18d. What one hour of each kind pays, at your wage --- */
    var ptRate = function (st) {
      var body = $("pt-rate-body");
      var w = st.wage;
      if (!(w > 0)) {
        if (body) body.innerHTML = "";
        setText("pt-rate-title", "Enter an hourly wage above");
        setText("pt-rate-cap", "The table follows the hourly wage you enter.");
        setText("pt-rate-note", "Each row is one hour's pay at your wage. In a workplace with fewer than five employees the premiums of article 56 do not apply; the weekly holiday pay of article 55(1) still does.");
        return;
      }
      var rows = [
        ["Contracted hour (소정근로)", w, w, "100%"],
        ["Overtime (연장)", w * 1.5, w, "wage + 50%"],
        ["Night (야간, 22:00–06:00)", w * 1.5, w, "wage + 50%"],
        ["Overtime at night (연장 + 야간)", w * 2, w, "wage + 50% + 50%"],
        ["Holiday work, first 8 h (휴일)", w * 1.5, w, "wage + 50%"],
        ["Holiday work, beyond 8 h", w * 2, w, "wage + 100%"]
      ];
      var html = "";
      for (var i = 0; i < rows.length; i++) {
        html += "<tr><td>" + rows[i][0] + "</td><td><strong>" + ptWon(rows[i][1]) + "</strong></td><td>" + ptWon(rows[i][2]) + "</td><td>" + rows[i][3] + "</td></tr>";
      }
      if (body) body.innerHTML = html;
      setText("pt-rate-title", "At " + ptWon(w) + " an hour, 5 or more employees");
      setText("pt-rate-cap", "Your wage of " + ptWon(w) + " · each premium is added on top of the base hour, so overtime pays 1.5 × the wage");
      setText("pt-rate-note", "Each row is one hour's pay. In a workplace with fewer than five employees the premiums of article 56 do not apply — every hour is paid the plain hourly rate — but the weekly holiday pay of article 55(1) and the minimum wage still do. Overtime is limited to 12 hours a week by agreement (article 53(1)). The holiday row assumes one holiday; over two holidays the first 8 hours of each are paid at 150%.");
    };

    var ptRefresh = function () {
      var st = ptState();
      ptUpdate(st);
      ptMin(st);
      ptNet(st);
      ptRate(st);
    };

    var ptMinBtn = $("pt-minwage");
    if (ptMinBtn) {
      ptMinBtn.addEventListener("click", function (e) {
        if (e && e.preventDefault) e.preventDefault();
        if ($("pt-wage")) $("pt-wage").value = "10320";
        ptRefresh();
      });
    }
    var ptMin27Btn = $("pt-minwage27");
    if (ptMin27Btn) {
      ptMin27Btn.addEventListener("click", function (e) {
        if (e && e.preventDefault) e.preventDefault();
        if ($("pt-wage")) $("pt-wage").value = "10700";
        ptRefresh();
      });
    }

    onInput(["pt-wage", "pt-day-hours", "pt-days", "pt-overtime", "pt-night", "pt-holiday",
      "pt-size-5", "pt-size-small", "pt-attend-yes", "pt-attend-no",
      "pt-ded-4", "pt-ded-3", "pt-ded-0"], ptRefresh);
  }

  /* ---------- 19. Korea property tax (재산세) and comprehensive real estate tax (종합부동산세) ---------- */
  var prc = $("pr-calc");
  if (prc) {
    /* 지방세법 [시행 2026-07-01, 법률 제21308호]
         제110조: 과세표준 = 시가표준액(공시가격) × 공정시장가액비율 (③ 과세표준상한 = 직전 과세표준 상당액 + 5%)
         제111조①3나목 주택 표준세율: 6천만원 이하 0.1% / 6천만~1.5억 6만원 + 0.15% /
           1.5억~3억 19만5천원 + 0.25% / 3억 초과 57만원 + 0.4%
         제111조의2① 1세대 1주택 특례세율(공시가격 9억원 이하): 0.05% / 3만원 + 0.1% /
           12만원 + 0.2% / 42만원 + 0.35%
         제112조①1 도시지역분 0.14%, 제151조①1 지방교육세 = 재산세액의 20%
         제115조 주택 재산세 7월·9월 각 1/2 (납부할 세액 20만원 이하 7월 일시납)
       지방세법 시행령 [시행 2026-12-03, 대통령령 제36878호] 제109조①2:
         주택 60%; 2026년 1세대 1주택(공시가격 9억 초과 포함) 3억 이하 43% · 3~6억 44% · 6억 초과 45%
       종합부동산세법 [시행 2026-01-01, 법률 제21224호]
         제8조: 공시가격 합산 − 9억원(1세대 1주택 12억원) → × 60%
         제9조①: 2주택 이하 0.5~2.7%, 3주택 이상 12억 초과부터 2.0~5.0%
         제9조③ 재산세 공제, 제9조⑤~⑨ 1세대 1주택 고령자(60/65/70세 20/30/40%)·장기보유(5/10/15년 20/40/50%) 합계 80% 한도
         제10조의2 공동명의 1주택자 특례(각자 9억 공제, 지정 1명에게 세액공제)
       시행령 제2조의4: 종부세 공정시장가액비율 60%; 제4조의3: 공제할 재산세액
       농어촌특별세법 제5조①8호: 종부세액의 20%, 제9조①: 분납(250만원 초과)
       세액은 10원 미만 절사. */
    var PR_EOK = 100000000;
    var PR_JB2 = [[300000000, 0.005, 0], [600000000, 0.007, 600000], [1200000000, 0.010, 2400000],
      [2500000000, 0.013, 6000000], [5000000000, 0.015, 11000000], [9400000000, 0.020, 36000000],
      [Infinity, 0.027, 101800000]];
    var PR_JB3 = [[300000000, 0.005, 0], [600000000, 0.007, 600000], [1200000000, 0.010, 2400000],
      [2500000000, 0.020, 14400000], [5000000000, 0.030, 39400000], [9400000000, 0.040, 89400000],
      [Infinity, 0.050, 183400000]];

    var prF10 = function (v) { return Math.floor(v / 10) * 10; };
    var prComma = function (v, d) {
      var dig = typeof d === "number" ? d : 0;
      return v.toLocaleString("en-US", { minimumFractionDigits: dig, maximumFractionDigits: dig });
    };
    var prWon = function (v, d) {
      if (!isFinite(v)) return "–";
      return (v < 0 ? "−" : "") + "₩" + prComma(Math.abs(v), d);
    };
    var prRatePct = function (r) { return (Math.round(r * 1000) / 10).toFixed(1) + "%"; };
    var prEok = function (v) { return String(v / PR_EOK) + "억"; };
    var prRadio = function (name, dflt) {
      var r = document.querySelector('input[name="' + name + '"]:checked');
      return r ? r.value : dflt;
    };
    var prManwon = function (id, dflt) {
      var v = num($(id), dflt);
      if (!isFinite(v) || v < 0) v = 0;
      if (v > 5000000) v = 5000000;
      return Math.round(v) * 10000;
    };

    /* --- 19a. 재산세 (property tax) --- */
    var prRatioAuto = function (price, one) {
      if (one) return price <= 300000000 ? 0.43 : (price <= 600000000 ? 0.44 : 0.45);
      return 0.60;
    };
    var prRatioBand = function (price, one) {
      if (!one) return "not a 1세대 1주택 home";
      if (price <= 300000000) return "1세대 1주택, up to ₩300m";
      if (price <= 600000000) return "1세대 1주택, ₩300m–₩600m";
      return "1세대 1주택, over ₩600m";
    };
    var prPropCalc = function (price, one, mode) {
      var ratio = (mode && mode !== "auto") ? (parseFloat(mode) / 100) : prRatioAuto(price, one);
      var base = Math.round(price * ratio);
      var special = one && price <= 900000000;
      var tax;
      if (special) {
        if (base <= 60000000) tax = base * 0.0005;
        else if (base <= 150000000) tax = 30000 + (base - 60000000) * 0.001;
        else if (base <= 300000000) tax = 120000 + (base - 150000000) * 0.002;
        else tax = 420000 + (base - 300000000) * 0.0035;
      } else {
        if (base <= 60000000) tax = base * 0.001;
        else if (base <= 150000000) tax = 60000 + (base - 60000000) * 0.0015;
        else if (base <= 300000000) tax = 195000 + (base - 150000000) * 0.0025;
        else tax = 570000 + (base - 300000000) * 0.004;
      }
      tax = prF10(tax);
      var urban = prF10(base * 0.0014);
      var edu = prF10(tax * 0.20);
      var total = tax + urban + edu;
      var july = total <= 200000 ? total : prF10(total / 2);
      var sep = total - july;
      return { ratio: ratio, base: base, special: special, tax: tax, urban: urban, edu: edu, total: total, july: july, sep: sep };
    };
    var prRateText = function (base, special) {
      var tag = special ? "special" : "standard";
      if (base <= 60000000) return (special ? "0.05%" : "0.1%") + " — " + tag + " bracket up to ₩60m";
      if (base <= 150000000) return (special ? "0.1%" : "0.15%") + " — " + tag + " bracket ₩60m–₩150m (" + (special ? "₩30,000 + 0.1%" : "₩60,000 + 0.15%") + " of the excess)";
      if (base <= 300000000) return (special ? "0.2%" : "0.25%") + " — " + tag + " bracket ₩150m–₩300m (" + (special ? "₩120,000 + 0.2%" : "₩195,000 + 0.25%") + " of the excess)";
      return (special ? "0.35%" : "0.4%") + " — " + tag + " top bracket, over ₩300m (" + (special ? "₩420,000 + 0.35%" : "₩570,000 + 0.4%") + " of the excess)";
    };
    var prArith = function (base, special) {
      if (special) {
        if (base <= 60000000) return prWon(base) + " × 0.05%";
        if (base <= 150000000) return "₩30,000 + 0.1% of " + prWon(base - 60000000);
        if (base <= 300000000) return "₩120,000 + 0.2% of " + prWon(base - 150000000);
        return "₩420,000 + 0.35% of " + prWon(base - 300000000);
      }
      if (base <= 60000000) return prWon(base) + " × 0.1%";
      if (base <= 150000000) return "₩60,000 + 0.15% of " + prWon(base - 60000000);
      if (base <= 300000000) return "₩195,000 + 0.25% of " + prWon(base - 150000000);
      return "₩570,000 + 0.4% of " + prWon(base - 300000000);
    };

    var prUpdate = function () {
      var price = prManwon("pr-price", 50000);
      var one = prRadio("pr-one", "yes") === "yes";
      var mode = $("pr-ratio") ? $("pr-ratio").value : "auto";
      if (!mode) mode = "auto";
      var ids = ["pr-total", "pr-total-sub", "pr-base", "pr-ratio-used", "pr-rate", "pr-tax", "pr-urban",
        "pr-edu", "pr-july", "pr-sep", "pr-eff"];
      if (!(price > 0)) {
        for (var z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("pr-total-sub", "Enter the 공시가격 above");
        setText("pr-note", "Enter the 공시가격 — the published value of the home, in 만원 (₩500,000,000 is 50000). The calculator then shows the tax base, the 재산세, 도시지역분 and 지방교육세, and the July and September bills.");
        return;
      }
      var r = prPropCalc(price, one, mode);
      setText("pr-total", prWon(r.total));
      setText("pr-total-sub", prWon(price) + " published value · " + (one ? "1세대 1주택" : "not 1세대 1주택") + " · " + Math.round(r.ratio * 100) + "% ratio · " + (r.special ? "special rate" : "standard rate"));
      setText("pr-base", prWon(r.base));
      var ratioTxt;
      if (mode === "auto") ratioTxt = Math.round(r.ratio * 100) + "% — " + prRatioBand(price, one);
      else ratioTxt = Math.round(r.ratio * 100) + "% — manual (automatic 2026: " + Math.round(prRatioAuto(price, one) * 100) + "%)";
      setText("pr-ratio-used", ratioTxt);
      setText("pr-rate", prRateText(r.base, r.special));
      setText("pr-tax", prWon(r.tax));
      setText("pr-urban", prWon(r.urban));
      setText("pr-edu", prWon(r.edu));
      setText("pr-july", prWon(r.july));
      setText("pr-sep", prWon(r.sep));
      setText("pr-eff", prComma(r.total / price * 100, 2) + "%");

      var note = "Tax base " + prWon(r.base) + " = " + prWon(price) + " × " + Math.round(r.ratio * 100) + "%. ";
      if (mode !== "auto") note += "The ratio is set by hand at " + Math.round(r.ratio * 100) + "% (the automatic 2026 rule would give " + Math.round(prRatioAuto(price, one) * 100) + "%). ";
      if (r.special) {
        note += "At or under ₩900,000,000 a 1세대 1주택 home uses the special rate of 지방세법 제111조의2: " + prArith(r.base, true) + " = " + prWon(r.tax) + ". ";
      } else if (one) {
        note += "The 공시가격 is over ₩900,000,000, so the 1세대 1주택 special rate stops and the standard rate applies: " + prArith(r.base, false) + " = " + prWon(r.tax) + ". ";
      } else {
        note += "Not a 1세대 1주택 home, so the standard rate applies: " + prArith(r.base, false) + " = " + prWon(r.tax) + ". ";
      }
      note += "Add 도시지역분 0.14% (" + prWon(r.urban) + ") and 지방교육세 20% of the property tax (" + prWon(r.edu) + ") for " + prWon(r.total) + ". ";
      if (r.sep === 0) note += "The bill is ₩200,000 or less, so it is charged in a single July bill (16–31 July).";
      else note += "It is billed in two halves: " + prWon(r.july) + " in July (16–31 July) and " + prWon(r.sep) + " in September (16–30 September).";
      note += " The year-on-year 세부담상한, the 5% 과세표준상한 and any council rate adjustment are not applied here.";
      setText("pr-note", note);
    };

    /* --- 19b. 종합부동산세 (comprehensive real estate tax) --- */
    var prJbTable = function (three) { return three ? PR_JB3 : PR_JB2; };
    var prJbGrossOf = function (base, three) {
      var t = prJbTable(three);
      for (var i = 0; i < t.length; i++) {
        if (base <= t[i][0]) return Math.round(base * t[i][1] - t[i][2]);
      }
      return 0;
    };
    var prJbRateText = function (base, three) {
      var t = prJbTable(three);
      var lower = 0;
      for (var i = 0; i < t.length; i++) {
        var cap = t[i][0], rate = t[i][1], cut = t[i][2];
        if (base <= cap) {
          var pct = prRatePct(rate);
          if (lower === 0) return pct + " — up to " + prWon(cap);
          var at = Math.round(lower * rate - cut);
          return pct + " — over " + prWon(lower) + (isFinite(cap) ? " up to " + prWon(cap) : "") + " (" + prWon(at) + " + " + pct + " of the excess)";
        }
        lower = cap;
      }
      return "–";
    };
    var prJbCalc = function (price, kind, age, hold, joint) {
      var three = kind === "three";
      var useJoint = joint && kind === "one";
      var qRatio = prRatioAuto(price, kind === "one");
      var creditRate = kind === "one" ? Math.min(80, age + hold) : 0;
      if (useJoint) {
        var share = price / 2;
        var exEach = Math.max(0, share - 900000000);
        var baseEach = Math.round(exEach * 0.60);
        var grossEach = baseEach > 0 ? prJbGrossOf(baseEach, false) : 0;
        var dedEach = baseEach > 0 ? Math.round(baseEach * qRatio * 0.004) : 0;
        if (dedEach > grossEach) dedEach = grossEach;
        var netEach = Math.max(0, grossEach - dedEach);
        var credit = Math.round(netEach * creditRate / 100);
        var taxOne = Math.max(0, netEach - credit);
        var taxJ = netEach > 0 ? (prF10(taxOne) + prF10(netEach)) : 0;
        var ruralJ = prF10(taxJ * 0.20);
        return {
          joint: true, deduct: 900000000, excess: exEach, base: baseEach * 2, baseEach: baseEach,
          rateText: baseEach > 0 ? prJbRateText(baseEach, false) : "—", gross: grossEach * 2, grossEach: grossEach,
          ptDed: dedEach * 2, ptDedEach: dedEach, creditRate: creditRate, credit: credit,
          tax: taxJ, rural: ruralJ, total: taxJ + ruralJ, share: share
        };
      }
      var deduct = kind === "one" ? 1200000000 : 900000000;
      var excess = Math.max(0, price - deduct);
      var base = Math.round(excess * 0.60);
      if (base <= 0) {
        return { joint: false, deduct: deduct, excess: 0, base: 0, rateText: "—", gross: 0, ptDed: 0,
          creditRate: 0, credit: 0, tax: 0, rural: 0, total: 0 };
      }
      var gross = prJbGrossOf(base, three);
      /* 공제할 재산세액 = 과세표준 × 재산세 공정시장가액비율 × 0.4% (표준세율 고지 단일 주택 가정) */
      var ptDed = Math.round(base * qRatio * 0.004);
      if (ptDed > gross) ptDed = gross;
      var creditN = Math.round((gross - ptDed) * creditRate / 100);
      var tax = prF10(Math.max(0, gross - ptDed - creditN));
      var rural = prF10(tax * 0.20);
      return { joint: false, deduct: deduct, excess: excess, base: base, rateText: prJbRateText(base, three),
        gross: gross, ptDed: ptDed, creditRate: creditRate, credit: creditN, tax: tax, rural: rural, total: tax + rural };
    };

    var prJbUpdate = function () {
      var price = prManwon("pr-jb-price", 150000);
      var kind = prRadio("pr-jb-type", "one");
      var age = parseFloat($("pr-jb-age") ? $("pr-jb-age").value : "0") || 0;
      var hold = parseFloat($("pr-jb-hold") ? $("pr-jb-hold").value : "0") || 0;
      var joint = prRadio("pr-jb-own", "sole") === "joint";
      var ids = ["pr-jb-total", "pr-jb-total-sub", "pr-jb-deduct", "pr-jb-excess", "pr-jb-base", "pr-jb-rate",
        "pr-jb-gross", "pr-jb-ptded", "pr-jb-credit", "pr-jb-tax", "pr-jb-rural", "pr-jb-split"];
      if (!(price > 0)) {
        for (var z = 0; z < ids.length; z++) setText(ids[z], "–");
        setText("pr-jb-total-sub", "Enter the total 공시가격 above");
        setText("pr-jb-note", "Enter the combined 공시가격 of the homes you owned on 1 June, in 만원 (₩1,500,000,000 is 150000).");
        return;
      }
      var r = prJbCalc(price, kind, age, hold, joint);
      var qRatio = prRatioAuto(price, kind === "one");
      var label = (joint && kind === "one") ? "1세대 1주택 · 공동명의 50:50" : (kind === "one" ? "1세대 1주택" : (kind === "three" ? "3 homes or more" : "2 homes or fewer"));

      setText("pr-jb-total", prWon(r.total));
      setText("pr-jb-total-sub", "종합부동산세 " + prWon(r.tax) + " + 농어촌특별세 " + prWon(r.rural) + " · " + prWon(price) + " published value · " + label);

      if (r.joint) {
        setText("pr-jb-deduct", prWon(r.deduct) + " each (공동명의)");
        setText("pr-jb-excess", prWon(r.excess) + " each");
        setText("pr-jb-base", prWon(r.base) + " (" + prWon(r.baseEach) + " each)");
        setText("pr-jb-rate", r.rateText);
        setText("pr-jb-gross", prWon(r.gross) + " (" + prWon(r.grossEach) + " each)");
        setText("pr-jb-ptded", r.ptDed > 0 ? "−" + prWon(r.ptDed) + " (" + prWon(r.ptDedEach) + " each)" : "₩0");
      } else {
        setText("pr-jb-deduct", prWon(r.deduct) + (kind === "one" ? " (1세대 1주택)" : ""));
        setText("pr-jb-excess", prWon(r.excess));
        setText("pr-jb-base", prWon(r.base));
        setText("pr-jb-rate", r.rateText);
        setText("pr-jb-gross", prWon(r.gross));
        setText("pr-jb-ptded", r.base > 0 ? "−" + prWon(r.ptDed) : "₩0");
      }

      if (kind !== "one") setText("pr-jb-credit", "₩0 — only a 1세대 1주택 owner gets it");
      else if (r.creditRate > 0) setText("pr-jb-credit", "−" + prWon(r.credit) + " (" + r.creditRate + "% = " + age + "% age + " + hold + "% holding)");
      else setText("pr-jb-credit", "₩0 — no credit at this age or holding period");
      setText("pr-jb-tax", prWon(r.tax));
      setText("pr-jb-rural", prWon(r.rural));

      var splitTxt;
      if (r.tax <= 2500000) splitTxt = "Not available — 종부세 is ₩2,500,000 or less";
      else if (r.tax <= 5000000) splitTxt = "Up to " + prWon(r.tax - 2500000) + " by 15 June 2027";
      else splitTxt = "Up to " + prWon(prF10(r.tax / 2)) + " (half) by 15 June 2027";
      setText("pr-jb-split", splitTxt);

      var note;
      if (r.joint) {
        if (r.baseEach <= 0) {
          note = "공동명의 50:50: each spouse's share is " + prWon(r.share) + " — at or below the ₩900,000,000 deduction, so there is no 종부세. ";
        } else {
          note = "공동명의 50:50: each spouse's share is " + prWon(r.share) + " − ₩900,000,000 = " + prWon(r.excess) + "; × 60% = " + prWon(r.baseEach) + " tax base; " + r.rateText + " → " + prWon(r.grossEach) + " each. ";
          note += "The property-tax credit is " + prWon(r.ptDedEach) + " each (" + prWon(r.baseEach) + " × " + Math.round(qRatio * 100) + "% × 0.4%), leaving " + prWon(r.grossEach - r.ptDedEach) + " each. ";
          if (r.creditRate > 0) note += "The age + holding credit (" + age + "% + " + hold + "% = " + r.creditRate + "%) goes on one designated spouse: −" + prWon(r.credit) + ". ";
          else note += "One spouse may claim the age and long-holding credit under the 공동명의 1주택자 특례; at this age and holding period it is 0%. ";
          note += "종부세 " + prWon(r.tax) + " + 농어촌특별세 20% (" + prWon(r.rural) + ") = " + prWon(r.total) + ", due 1–15 December. ";
        }
        note += "The 공동명의 1주택자 특례 (종합부동산세법 제10조의2) is claimed by application to the district tax office.";
      } else if (r.base <= 0) {
        note = "At " + prWon(price) + " the deduction of " + prWon(r.deduct) + (kind === "one" ? " (1세대 1주택)" : "") + " leaves nothing over — no 종부세. ";
        note += (kind === "one" ? "A 1세대 1주택 household pays 종부세 only above ₩1,200,000,000 of combined 공시가격." : "A taxpayer other than a 1세대 1주택 household pays 종부세 only above ₩900,000,000 of combined 공시가격.") + " ";
        note += "The 재산세 above still applies.";
        if (joint && kind !== "one") note += " The 공동명의 special applies only to a 1세대 1주택 household, so this is the sole-owner result.";
      } else {
        var sched = kind === "three" ? "3 homes or more schedule" : ("2 homes or fewer schedule" + (kind === "one" ? " (1세대 1주택)" : ""));
        note = prWon(price) + " − " + prWon(r.deduct) + (kind === "one" ? " (1세대 1주택 deduction)" : "") + " = " + prWon(r.excess) + "; × 60% = " + prWon(r.base) + " tax base. " + sched + ": " + r.rateText + " → " + prWon(r.gross) + ". ";
        note += "The property tax already charged on that part — " + prWon(r.base) + " × " + Math.round(qRatio * 100) + "% × 0.4% = " + prWon(r.ptDed) + " — comes off (재산세 공제). ";
        if (kind !== "one") note += "The age and long-holding credits apply only to a 1세대 1주택 owner. ";
        else if (r.creditRate > 0) note += "The age + holding credit is " + r.creditRate + "% (" + age + "% age + " + hold + "% holding): −" + prWon(r.credit) + ". ";
        else note += "No age or holding credit at this age and holding period. ";
        note += "종부세 " + prWon(r.tax) + " + 농어촌특별세 20% (" + prWon(r.rural) + ") = " + prWon(r.total) + ", due 1–15 December.";
        if (joint && kind !== "one") note += " The 공동명의 special applies only to a 1세대 1주택 household, so this is the sole-owner result.";
      }
      setText("pr-jb-note", note);
    };

    /* --- 19c. One year at twelve published values (3억 to 25억) --- */
    var prCompare = function () {
      var body = $("pr-compare-body");
      var rows = [300000000, 400000000, 500000000, 600000000, 700000000, 800000000, 900000000,
        1000000000, 1200000000, 1500000000, 2000000000, 2500000000];
      var html = "";
      for (var i = 0; i < rows.length; i++) {
        var p = rows[i];
        var a = prPropCalc(p, true, "auto");
        var b = prPropCalc(p, false, "auto");
        var ja = prJbCalc(p, "one", 0, 0, false);
        var jb = prJbCalc(p, "two", 0, 0, false);
        html += "<tr><td>" + prEok(p) + "</td><td>" + prWon(a.total) + "</td><td>" + prWon(ja.total) + "</td><td><strong>" + prWon(a.total + ja.total) + "</strong></td><td>" + prWon(b.total) + "</td><td>" + prWon(jb.total) + "</td><td>" + prWon(b.total + jb.total) + "</td></tr>";
      }
      if (body) body.innerHTML = html;

      var note = "Below ₩900,000,000 a 1세대 1주택 home pays the special rate on the 43–45% ratio: ₩500,000,000 costs ₩620,000 against ₩1,104,000 for a second home. 종부세 starts above ₩1,200,000,000 for a 1세대 1주택 home and above ₩900,000,000 for anyone else — ₩691,200 at ₩1.5 billion and ₩2,275,200 at ₩2 billion with no age or holding credit. Above ₩900,000,000 the 1세대 1주택 special rate stops, so its 재산세 steps up to the standard schedule while the ratio stays at 45%.";
      var price = prManwon("pr-price", 50000);
      if (price > 0) {
        for (var j = 0; j < rows.length; j++) {
          if (rows[j] === price) { note += " Your ₩" + prComma(price) + " is the " + prEok(price) + " row."; break; }
        }
      }
      setText("pr-compare-note", note);
    };

    var prRefresh = function () {
      prUpdate();
      prJbUpdate();
      prCompare();
    };

    onInput(["pr-price", "pr-one-yes", "pr-one-no", "pr-ratio",
      "pr-jb-price", "pr-jb-type-one", "pr-jb-type-two", "pr-jb-type-three",
      "pr-jb-age", "pr-jb-hold", "pr-jb-own-sole", "pr-jb-own-joint"], prRefresh);
  }
  /* ---------- 20. Image compressor & converter (WEBP · JPG · PNG, browser-only) ---------- */
  var ic = $("ic-app");
  if (ic) {
    var IC_MAX_FILES = 20;
    var IC_MAX_BYTES = 25 * 1024 * 1024;
    var IC_TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", bmp: "image/bmp" };
    var IC_DOS_TIME = 0x6000; /* 12:00:00 — fixed so the ZIP is byte-for-byte reproducible */
    var IC_DOS_DATE = 0x5D9C; /* 2026-12-28: ((2026-1980)<<9) | (12<<5) | 28 */

    var icExtOf = function (name) {
      var s = String(name || "");
      var dot = s.lastIndexOf(".");
      if (dot < 0 || dot === s.length - 1) return "";
      return s.slice(dot + 1).toLowerCase();
    };

    var icAllowedMime = function (m) {
      return m === "image/jpeg" || m === "image/png" || m === "image/webp" || m === "image/gif" || m === "image/bmp" || m === "image/x-ms-bmp";
    };

    var icMimeFor = function (name, type) {
      var t = String(type || "").toLowerCase();
      if (t && icAllowedMime(t)) return t === "image/x-ms-bmp" ? "image/bmp" : t;
      return IC_TYPES[icExtOf(name)] || "";
    };

    var icFormatBytes = function (n) {
      if (!isFinite(n) || n < 0) return "–";
      if (n < 1024) return Math.round(n) + " B";
      if (n < 1024 * 1024) return n < 10240 ? (n / 1024).toFixed(1) + " KB" : Math.round(n / 1024) + " KB";
      return (n / 1024 / 1024).toFixed(1) + " MB";
    };

    var icOutExt = function (choice, srcExt) {
      if (choice === "original") return srcExt || "png";
      return choice === "jpeg" ? "jpg" : choice;
    };

    var icOutName = function (name, choice) {
      var s = String(name || "image");
      if (choice === "original") return s;
      var dot = s.lastIndexOf(".");
      var base = dot > 0 ? s.slice(0, dot) : s;
      return base + "." + icOutExt(choice, icExtOf(s));
    };

    var icFit = function (w, h, maxW, maxH) {
      var nw = w, nh = h;
      if (maxW > 0 && nw > maxW) { nh = Math.max(1, Math.round(nh * maxW / nw)); nw = maxW; }
      if (maxH > 0 && nh > maxH) { nw = Math.max(1, Math.round(nw * maxH / nh)); nh = maxH; }
      nw = Math.max(1, Math.round(nw));
      nh = Math.max(1, Math.round(nh));
      return { w: nw, h: nh, scaled: nw !== w || nh !== h };
    };

    var icSavings = function (orig, out) {
      if (!orig || orig <= 0) return 0;
      return Math.round((1 - out / orig) * 100);
    };

    var icQuality = function (choice, q) {
      if (choice !== "webp" && choice !== "jpeg") return undefined;
      var v = parseInt(q, 10);
      if (isNaN(v)) v = 80;
      v = Math.max(10, Math.min(100, v));
      return v / 100;
    };

    var icValidate = function (files, existing) {
      var accepted = [], rejected = [], count = existing || 0;
      for (var i = 0; i < files.length; i++) {
        var f = files[i];
        if (!f) continue;
        if (count >= IC_MAX_FILES) { rejected.push({ name: f.name, reason: "more than 20 files" }); continue; }
        if (!icMimeFor(f.name, f.type)) { rejected.push({ name: f.name, reason: "not a JPG, PNG, WEBP, GIF or BMP" }); continue; }
        if (!(f.size > 0)) { rejected.push({ name: f.name, reason: "empty file" }); continue; }
        if (f.size > IC_MAX_BYTES) { rejected.push({ name: f.name, reason: "larger than 25 MB" }); continue; }
        accepted.push(f);
        count += 1;
      }
      return { accepted: accepted, rejected: rejected };
    };

    var icUtf8 = function (str) {
      var s = String(str);
      var out = [];
      for (var i = 0; i < s.length; i++) {
        var c = s.charCodeAt(i);
        if (c < 0x80) { out.push(c); }
        else if (c < 0x800) { out.push(0xC0 | (c >> 6), 0x80 | (c & 0x3F)); }
        else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) {
          var c2 = s.charCodeAt(i + 1);
          if (c2 >= 0xDC00 && c2 <= 0xDFFF) {
            i += 1;
            var cp = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
            out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
          } else { out.push(0xEF, 0xBF, 0xBD); }
        } else if (c >= 0xD800 && c <= 0xDFFF) { out.push(0xEF, 0xBF, 0xBD); }
        else { out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F)); }
      }
      return new Uint8Array(out);
    };

    /* CRC-32 (IEEE 802.3 / ZIP), little-endian bytes in, unsigned int out. */
    var icCrc32 = function (bytes) {
      var crc = 0xFFFFFFFF;
      for (var i = 0; i < bytes.length; i++) {
        var c = (crc ^ bytes[i]) & 0xFF;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        crc = (crc >>> 8) ^ c;
      }
      return (crc ^ 0xFFFFFFFF) >>> 0;
    };

    var icUniqueName = function (name, used) {
      var candidate = name, dot, base, ext, n = 2;
      while (used[candidate]) {
        dot = name.lastIndexOf(".");
        base = dot > 0 ? name.slice(0, dot) : name;
        ext = dot > 0 ? name.slice(dot) : "";
        candidate = base + "-" + n + ext;
        n += 1;
      }
      used[candidate] = true;
      return candidate;
    };

    /* Builds an uncompressed ZIP ("stored" entries, always valid) with UTF-8 names. */
    var icZipStore = function (entries) {
      var w16 = function (arr, off, v) { arr[off] = v & 255; arr[off + 1] = (v >>> 8) & 255; };
      var w32 = function (arr, off, v) {
        arr[off] = v & 255; arr[off + 1] = (v >>> 8) & 255;
        arr[off + 2] = (v >>> 16) & 255; arr[off + 3] = (v >>> 24) & 255;
      };
      var put = function (arr, off, src) { for (var j = 0; j < src.length; j++) arr[off + j] = src[j]; };

      var used = {};
      var parts = [];
      var central = [];
      var offset = 0, cdSize = 0, i, j;
      for (i = 0; i < entries.length; i++) {
        var name = icUniqueName(String(entries[i].name || ("file-" + (i + 1))), used);
        var nb = icUtf8(name);
        var data = entries[i].data;
        var crc = icCrc32(data);

        var lh = new Uint8Array(30 + nb.length);
        w32(lh, 0, 0x04034b50);            /* local file header signature */
        w16(lh, 4, 20);                    /* version needed */
        w16(lh, 6, 0x0800);                /* general purpose flag: UTF-8 name */
        w16(lh, 8, 0);                     /* method: 0 = stored */
        w16(lh, 10, IC_DOS_TIME);
        w16(lh, 12, IC_DOS_DATE);
        w32(lh, 14, crc);
        w32(lh, 18, data.length);          /* compressed size */
        w32(lh, 22, data.length);          /* uncompressed size */
        w16(lh, 26, nb.length);
        w16(lh, 28, 0);                    /* extra length */
        put(lh, 30, nb);

        var cen = new Uint8Array(46 + nb.length);
        w32(cen, 0, 0x02014b50);           /* central directory signature */
        w16(cen, 4, 20);                   /* version made by */
        w16(cen, 6, 20);                   /* version needed */
        w16(cen, 8, 0x0800);
        w16(cen, 10, 0);
        w16(cen, 12, IC_DOS_TIME);
        w16(cen, 14, IC_DOS_DATE);
        w32(cen, 16, crc);
        w32(cen, 20, data.length);
        w32(cen, 24, data.length);
        w16(cen, 28, nb.length);
        w16(cen, 30, 0);                   /* extra */
        w16(cen, 32, 0);                   /* comment */
        w16(cen, 34, 0);                   /* disk number */
        w16(cen, 36, 0);                   /* internal attributes */
        w32(cen, 38, 0);                   /* external attributes */
        w32(cen, 42, offset);              /* offset of local header */
        put(cen, 46, nb);

        parts.push(lh);
        parts.push(data);
        central.push(cen);
        offset += lh.length + data.length;
        cdSize += cen.length;
      }

      var eocd = new Uint8Array(22);
      w32(eocd, 0, 0x06054b50);            /* end of central directory */
      w16(eocd, 4, 0);
      w16(eocd, 6, 0);
      w16(eocd, 8, entries.length);
      w16(eocd, 10, entries.length);
      w32(eocd, 12, cdSize);
      w32(eocd, 16, offset);
      w16(eocd, 20, 0);

      var out = new Uint8Array(offset + cdSize + 22);
      var p = 0;
      for (j = 0; j < parts.length; j++) { out.set(parts[j], p); p += parts[j].length; }
      for (j = 0; j < central.length; j++) { out.set(central[j], p); p += central[j].length; }
      out.set(eocd, p);
      return out;
    };

    /* Exported pure helpers (tests in tests/dom_test.py use window.ToolDeckIC). */
    if (typeof window !== "undefined") {
      window.ToolDeckIC = {
        maxFiles: IC_MAX_FILES, maxBytes: IC_MAX_BYTES,
        extOf: icExtOf, mimeFor: icMimeFor, formatBytes: icFormatBytes,
        outExt: icOutExt, outName: icOutName, fit: icFit, savings: icSavings,
        quality: icQuality, validate: icValidate, utf8: icUtf8, crc32: icCrc32, zipStore: icZipStore
      };
    }

    /* ---- page wiring ---- */
    var icFormatSel = $("ic-format");
    var icQualityEl = $("ic-quality");
    var icMaxWEl = $("ic-maxw");
    var icMaxHEl = $("ic-maxh");
    var icFilesEl = $("ic-files");
    var icDropEl = $("ic-drop");
    var icResultsEl = $("ic-results");
    var icZipEl = $("ic-zip");
    var icClearEl = $("ic-clear");
    var icStore = [];
    var icQueue = [];
    var icBusy = false;
    var icCount = 0;

    var icOptions = function () {
      return {
        format: icFormatSel ? icFormatSel.value : "webp",
        quality: icQualityEl ? parseInt(icQualityEl.value, 10) : 80,
        maxW: icMaxWEl ? Math.max(0, parseInt(icMaxWEl.value, 10) || 0) : 0,
        maxH: icMaxHEl ? Math.max(0, parseInt(icMaxHEl.value, 10) || 0) : 0
      };
    };

    var icEsc = function (s) {
      return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    };

    var icUpdateSummary = function () {
      var src = 0, out = 0;
      for (var i = 0; i < icStore.length; i++) { src += icStore[i].srcSize; out += icStore[i].size; }
      if (icStore.length) {
        var pct = icSavings(src, out);
        setText("ic-summary", icStore.length + " file" + (icStore.length === 1 ? "" : "s") + ": " +
          icFormatBytes(src) + " → " + icFormatBytes(out) + " (" +
          (pct >= 0 ? pct + "% smaller" : Math.abs(pct) + "% larger") + ")");
      } else {
        setText("ic-summary", "");
      }
      if (icZipEl) icZipEl.hidden = icStore.length === 0;
    };

    var icAddCard = function (item) {
      if (!icResultsEl) return;
      var url = URL.createObjectURL(item.blob);
      var pct = icSavings(item.srcSize, item.size);
      var diff = pct >= 0 ? "−" + pct + "%" : "+" + Math.abs(pct) + "%";
      var card = document.createElement("article");
      card.className = "ic-card";
      card.innerHTML = '<img class="ic-thumb" alt="" src="' + url + '">' +
        '<div class="ic-meta"><strong class="ic-name">' + icEsc(item.name) + "</strong>" +
        '<span class="ic-sizes">' + icFormatBytes(item.srcSize) + " → " + icFormatBytes(item.size) + " (" + diff + ") · " + item.w + "×" + item.h + "</span>" +
        (item.note ? '<span class="ic-note">' + icEsc(item.note) + "</span>" : "") + "</div>" +
        '<a class="btn btn--ghost ic-dl" href="' + url + '" download="' + icEsc(item.name) + '">Download</a>';
      if (pct < 0) {
        var warn = document.createElement("span");
        warn.className = "ic-note";
        warn.textContent = "larger than the original — choose Keep the original format, or lower the quality";
        card.querySelector(".ic-meta").appendChild(warn);
      }
      icResultsEl.appendChild(card);
      icStore.push(item);
      icUpdateSummary();
    };

    var icAddErrorCard = function (file, message) {
      if (!icResultsEl) return;
      var card = document.createElement("article");
      card.className = "ic-card";
      card.innerHTML = '<div class="ic-meta"><strong class="ic-name">' + icEsc(file.name) + "</strong>" +
        '<span class="ic-note">Skipped: ' + icEsc(message) + "</span></div>";
      icResultsEl.appendChild(card);
    };

    var icLoadImg = function (file) {
      return new Promise(function (resolve, reject) {
        var url = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () { resolve({ src: img, w: img.naturalWidth, h: img.naturalHeight, revoke: url }); };
        img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("could not be read as an image")); };
        img.src = url;
      });
    };

    var icLoad = function (file) {
      if (typeof createImageBitmap === "function") {
        var p;
        try {
          p = createImageBitmap(file, { imageOrientation: "from-image" });
        } catch (e) {
          return icLoadImg(file);
        }
        if (p && typeof p.then === "function") {
          return p.then(function (bmp) {
            return { src: bmp, w: bmp.width, h: bmp.height, revoke: null, close: function () { if (bmp.close) bmp.close(); } };
          }, function () { return icLoadImg(file); });
        }
      }
      return icLoadImg(file);
    };

    var icEncode = function (canvas, mime, q) {
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (blob) {
          if (!blob) { reject(new Error("the browser could not encode this image")); return; }
          resolve(blob);
        }, mime, q);
      });
    };

    var icProcessOne = function (file) {
      var o = icOptions();
      var srcMime = icMimeFor(file.name, file.type) || "image/png";
      var srcExt = icExtOf(file.name) || "png";
      var copyOriginal = o.format === "original" && o.maxW === 0 && o.maxH === 0;
      return icLoad(file).then(function (img) {
        var fit = icFit(img.w, img.h, o.maxW, o.maxH);
        var name = icOutName(file.name, o.format);
        if (copyOriginal) {
          var iw = img.w, ih = img.h;
          if (img.close) img.close();
          if (img.revoke) URL.revokeObjectURL(img.revoke);
          return { name: name, blob: file, srcSize: file.size, size: file.size, w: iw, h: ih, note: "kept as is — no re-encode" };
        }
        var outMime = o.format === "original" ? srcMime : IC_TYPES[o.format];
        if (o.format === "original" && (srcExt === "gif" || srcExt === "bmp")) outMime = "image/png";
        var canvas = document.createElement("canvas");
        canvas.width = fit.w;
        canvas.height = fit.h;
        var ctx = canvas.getContext("2d");
        if (outMime === "image/jpeg") { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, fit.w, fit.h); }
        ctx.drawImage(img.src, 0, 0, fit.w, fit.h);
        if (img.close) img.close();
        if (img.revoke) URL.revokeObjectURL(img.revoke);
        var qChoice = o.format === "original" ? (outMime === "image/png" ? "png" : "jpeg") : o.format;
        var q = icQuality(qChoice, o.quality);
        return icEncode(canvas, outMime, q).then(function (blob) {
          return {
            name: name, blob: blob, srcSize: file.size, size: blob.size, w: fit.w, h: fit.h,
            note: fit.scaled ? "resized to " + fit.w + "×" + fit.h : ""
          };
        });
      });
    };

    var icRejectedNote = "";
    var icPump = function () {
      if (icBusy || !icQueue.length) return;
      icBusy = true;
      var file = icQueue.shift();
      var next = function () {
        icBusy = false;
        if (icQueue.length) { icPump(); return; }
        var done = icStore.length ? icStore.length + " image" + (icStore.length === 1 ? "" : "s") + " ready to download." : "";
        setText("ic-status", (done + (done && icRejectedNote ? " " : "") + icRejectedNote).replace(/^$/, "Nothing to add."));
      };
      icProcessOne(file).then(function (item) {
        icAddCard(item);
        next();
      }, function (err) {
        icAddErrorCard(file, err && err.message ? err.message : "processing failed");
        next();
      });
    };

    var icHandleFiles = function (list) {
      if (!list || !list.length) return;
      var incoming = [];
      for (var i = 0; i < list.length; i++) incoming.push(list[i]);
      var res = icValidate(incoming, icCount);
      icCount += res.accepted.length;
      for (var j = 0; j < res.accepted.length; j++) icQueue.push(res.accepted[j]);
      var msg = "";
      icRejectedNote = "";
      if (res.accepted.length) msg += res.accepted.length + " image" + (res.accepted.length === 1 ? "" : "s") + " queued…";
      if (res.rejected.length) {
        var names = [];
        for (var k = 0; k < res.rejected.length; k++) names.push(res.rejected[k].name + " — " + res.rejected[k].reason);
        icRejectedNote = "Skipped: " + names.join("; ");
        msg += (msg ? " " : "") + icRejectedNote;
      }
      setText("ic-status", msg || "Nothing to add.");
      icPump();
    };

    if (icQualityEl) {
      var icQualityLabel = function () { setText("ic-quality-val", String(icQualityEl.value)); };
      icQualityEl.addEventListener("input", icQualityLabel);
      icQualityEl.addEventListener("change", icQualityLabel);
      icQualityLabel();
    }

    if (icFilesEl) {
      icFilesEl.addEventListener("change", function () {
        icHandleFiles(icFilesEl.files);
        icFilesEl.value = "";
      });
    }

    if (icDropEl) {
      icDropEl.addEventListener("dragover", function (e) {
        if (e && e.preventDefault) e.preventDefault();
        icDropEl.className = "ic-drop is-over";
      });
      icDropEl.addEventListener("dragleave", function () { icDropEl.className = "ic-drop"; });
      icDropEl.addEventListener("drop", function (e) {
        if (e && e.preventDefault) e.preventDefault();
        icDropEl.className = "ic-drop";
        if (e && e.dataTransfer && e.dataTransfer.files) icHandleFiles(e.dataTransfer.files);
      });
    }

    if (document.addEventListener) {
      document.addEventListener("paste", function (e) {
        if (!e || !e.clipboardData || !e.clipboardData.files || !e.clipboardData.files.length) return;
        icHandleFiles(e.clipboardData.files);
      });
    }

    if (icClearEl) {
      icClearEl.addEventListener("click", function () {
        icQueue.length = 0;
        icStore.length = 0;
        icRejectedNote = "";
        icCount = 0;
        if (icResultsEl) icResultsEl.innerHTML = "";
        setText("ic-status", "No images yet. Choose or drop files above.");
        setText("ic-summary", "");
        if (icZipEl) icZipEl.hidden = true;
      });
    }

    if (icZipEl) {
      icZipEl.addEventListener("click", function () {
        if (!icStore.length) return;
        var entries = [];
        for (var i = 0; i < icStore.length; i++) entries.push({ name: icStore[i].name, data: null });
        var fail = function () { setText("ic-status", "Could not read a file for the ZIP. Try downloading it on its own."); };
        var finish = function () {
          var bytes = icZipStore(entries);
          var blob = new Blob([bytes], { type: "application/zip" });
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = "tooldeck-images.zip";
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        };
        var readNext = function (idx) {
          if (idx >= icStore.length) { finish(); return; }
          var blob = icStore[idx].blob;
          if (blob.arrayBuffer) {
            blob.arrayBuffer().then(function (ab) {
              entries[idx].data = new Uint8Array(ab);
              readNext(idx + 1);
            }, fail);
          } else {
            var fr = new FileReader();
            fr.onload = function () { entries[idx].data = new Uint8Array(fr.result); readNext(idx + 1); };
            fr.onerror = fail;
            fr.readAsArrayBuffer(blob);
          }
        };
        readNext(0);
      });
    }
  }

  /* ---------- 21. UTM link builder (campaign URLs for Google Analytics 4, browser-only) ---------- */
  var ut = $("ut-app");
  if (ut) {
    var UT_FIELDS = ["source", "medium", "campaign", "term", "content", "id"];
    var UT_NAME = {
      source: "utm_source", medium: "utm_medium", campaign: "utm_campaign",
      term: "utm_term", content: "utm_content", id: "utm_id"
    };
    var UT_MEDIUM_WORDS = ["cpc", "ppc", "paidsearch", "paid_search", "email", "newsletter", "social", "paid_social", "referral", "display", "banner", "affiliate", "video", "qr", "sms", "push", "podcast", "print"];
    var UT_HOST_RE = /^(localhost|(\d{1,3}\.){3}\d{1,3}|\[[0-9a-fA-F:]+\]|([a-zA-Z0-9\u00A1-\uFFFF-]+\.)+[a-zA-Z0-9\u00A1-\uFFFF-]{2,})$/;

    var utTrim = function (v) { return String(v === undefined || v === null ? "" : v).replace(/^\s+|\s+$/g, ""); };

    /* RFC 3986 encoding: encodeURIComponent plus the four characters it leaves bare. */
    var utEnc = function (v) {
      return encodeURIComponent(String(v)).replace(/[!'()*]/g, function (c) {
        return "%" + c.charCodeAt(0).toString(16).toUpperCase();
      });
    };

    var utDec = function (v) {
      var s = String(v).replace(/\+/g, " ");
      try { return decodeURIComponent(s); } catch (e) { return s; }
    };

    /* Splits a URL into its base, its non-UTM query parts, the UTM values it already
     * carries, and the #fragment. Pure string work (no URL object) so dom_test.py can call it. */
    var utParse = function (raw) {
      var s = utTrim(raw);
      if (!s) return { ok: false, error: "Enter the page URL you want to track (for example https://example.com/page)." };
      var addedProtocol = false;
      var scheme = s.match(/^([a-zA-Z][a-zA-Z0-9+.\-]*):\/\//);
      if (!scheme) {
        if (/^[a-zA-Z][a-zA-Z0-9+.\-]*:(?!\d)/.test(s)) {
          return { ok: false, error: "Only http:// and https:// links can carry UTM parameters." };
        }
        s = "https://" + s;
        addedProtocol = true;
      } else if (!/^https?$/i.test(scheme[1])) {
        return { ok: false, error: "Only http:// and https:// links can carry UTM parameters." };
      }

      var hash = "";
      var hAt = s.indexOf("#");
      if (hAt >= 0) { hash = s.slice(hAt); s = s.slice(0, hAt); }
      var query = "";
      var qAt = s.indexOf("?");
      if (qAt >= 0) { query = s.slice(qAt + 1); s = s.slice(0, qAt); }

      if (/\s/.test(s)) return { ok: false, error: "That does not look like a web address — check for spaces or a missing domain." };
      var m = s.match(/^https?:\/\/([^\/?#]+)(\/.*)?$/i);
      if (!m) return { ok: false, error: "That does not look like a web address — check for spaces or a missing domain." };
      var hostname = m[1].replace(/:\d+$/, "");
      if (!UT_HOST_RE.test(hostname)) {
        return { ok: false, error: "That does not look like a web address — check for spaces or a missing domain." };
      }
      var base = s;

      var kept = [];      /* non-UTM query parts, kept verbatim */
      var utmList = [];   /* UTM parts already in the link, in order */
      var utmMap = {};    /* utm name -> raw value */
      if (query) {
        var parts = query.split("&");
        for (var i = 0; i < parts.length; i++) {
          var part = parts[i];
          if (!part) continue;
          var eq = part.indexOf("=");
          var key = eq >= 0 ? part.slice(0, eq) : part;
          var kd = utDec(key).toLowerCase();
          if (kd.indexOf("utm_") === 0) {
            if (utmMap[kd] === undefined) {
              utmMap[kd] = eq >= 0 ? part.slice(eq + 1) : "";
              utmList.push({ name: kd, part: part });
            }
          } else {
            kept.push(part);
          }
        }
      }
      return { ok: true, error: "", base: base, kept: kept, utmList: utmList, utmMap: utmMap, hash: hash, addedProtocol: addedProtocol };
    };

    /* Builds the campaign link from { url, source, medium, campaign, term, content, id }. */
    var utBuild = function (o) {
      o = o || {};
      var p = utParse(o.url);
      if (!p.ok) {
        return { ok: false, url: "", error: p.error, errors: [p.error], warnings: [], meta: "", params: [], filled: 0 };
      }
      var warnings = [], params = [], replaced = [], i;
      var vals = {};
      for (i = 0; i < UT_FIELDS.length; i++) vals[UT_FIELDS[i]] = utTrim(o[UT_FIELDS[i]]);
      if (p.addedProtocol) warnings.push("No http:// or https:// at the start — https:// was added.");

      var filled = 0;
      for (i = 0; i < UT_FIELDS.length; i++) {
        var f = UT_FIELDS[i], v = vals[f], nm = UT_NAME[f];
        if (!v) continue;
        filled += 1;
        if (/[A-Z]/.test(v)) {
          warnings.push(nm + " has uppercase letters (\"" + v + "\"). GA4 is case-sensitive — utm_source=google and utm_source=Google are two different values, so use lowercase.");
        }
        if (/\s/.test(v)) {
          warnings.push(nm + " contains a space (" + nm + "=" + v + " → " + nm + "=" + utEnc(v) + "). A hyphen reads better in reports: " + v.replace(/\s+/g, "-") + ".");
        }
        if (/[^\x20-\x7E]/.test(v)) {
          warnings.push(nm + " has non-English characters — they are percent-encoded in the link and stay that way in reports.");
        }
        params.push(nm + " = " + v);
      }

      if (filled === 0) {
        warnings.push("No UTM values filled in yet — this is the plain link.");
      } else {
        if (!vals.source || !vals.medium) warnings.push("Set utm_source and utm_medium: GA4 uses them to attribute the visit. Missing ones show as (not set).");
        if (!vals.campaign) warnings.push("Set utm_campaign as well — Google's URL builder guidance is to set source, medium and campaign together.");
      }
      if (vals.medium && UT_MEDIUM_WORDS.indexOf(vals.medium.toLowerCase()) === -1) {
        warnings.push("utm_medium=\"" + vals.medium + "\" is not one of the common values (cpc, email, social, referral, display …). It still works, but GA4's default channel groups may not recognise the channel.");
      }

      var out = [];
      for (i = 0; i < p.kept.length; i++) out.push(p.kept[i]);

      var used = {}, keptUtm = 0;
      for (i = 0; i < UT_FIELDS.length; i++) {
        var key = UT_FIELDS[i], name = UT_NAME[key], val = vals[key];
        if (val) {
          out.push(name + "=" + utEnc(val));
          used[name] = true;
          if (p.utmMap[name] !== undefined) replaced.push(name);
        } else if (p.utmMap[name] !== undefined) {
          out.push(name + "=" + p.utmMap[name]);
          used[name] = true;
          keptUtm += 1;
        }
      }
      for (i = 0; i < p.utmList.length; i++) {
        if (!used[p.utmList[i].name]) { out.push(p.utmList[i].part); keptUtm += 1; }
      }

      var url = p.base + (out.length ? "?" + out.join("&") : "") + p.hash;

      var metaParts = [];
      if (filled) metaParts.push(filled + " UTM parameter" + (filled === 1 ? "" : "s") + " set");
      if (p.kept.length) {
        var kk = [];
        for (i = 0; i < p.kept.length && i < 4; i++) {
          var pe = p.kept[i].indexOf("=");
          kk.push(pe >= 0 ? p.kept[i].slice(0, pe) : p.kept[i]);
        }
        metaParts.push(p.kept.length + " existing query parameter" + (p.kept.length === 1 ? "" : "s") + " kept (" + kk.join(", ") + (p.kept.length > 4 ? ", …" : "") + ")");
      }
      if (replaced.length) {
        metaParts.push(replaced.length + " old UTM value" + (replaced.length === 1 ? "" : "s") + " replaced (" + replaced.join(", ") + ")");
      }
      if (keptUtm) metaParts.push(keptUtm + " existing UTM value" + (keptUtm === 1 ? "" : "s") + " kept from the link");
      if (p.hash) metaParts.push("the " + p.hash + " fragment stays at the end");
      var meta = metaParts.length ? metaParts.join(" · ") : "No UTM parameters yet — the plain link.";

      return { ok: true, url: url, error: "", errors: [], warnings: warnings, meta: meta, params: params, filled: filled };
    };

    /* One page URL per line -> one built link per line. */
    var utBulk = function (text, o) {
      o = o || {};
      var lines = String(text === undefined || text === null ? "" : text).split(/\r?\n/);
      var res = [];
      for (var i = 0; i < lines.length; i++) {
        var line = utTrim(lines[i]);
        if (!line) continue;
        var b = utBuild({ url: line, source: o.source, medium: o.medium, campaign: o.campaign, term: o.term, content: o.content, id: o.id });
        res.push({ line: line, ok: b.ok, url: b.ok ? b.url : "", error: b.ok ? "" : b.error });
      }
      return res;
    };

    /* Exported pure helpers (tests in tests/dom_test.py use window.ToolDeckUT). */
    if (typeof window !== "undefined") {
      window.ToolDeckUT = { fields: UT_FIELDS, name: UT_NAME, enc: utEnc, dec: utDec, parse: utParse, build: utBuild, bulk: utBulk };
    }

    /* ---- page wiring ---- */
    var UT_INPUTS = ["ut-url", "ut-source", "ut-medium", "ut-campaign", "ut-term", "ut-content", "ut-id"];
    var UT_KEYS = { url: "ut-url", source: "ut-source", medium: "ut-medium", campaign: "ut-campaign", term: "ut-term", content: "ut-content", id: "ut-id" };
    var utLastBulk = [];

    var utRead = function () {
      var o = {};
      for (var k in UT_KEYS) {
        var el = $(UT_KEYS[k]);
        o[k] = el ? String(el.value || "") : "";
      }
      return o;
    };

    var utEsc = function (s) {
      return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    };

    var utRender = function () {
      var r = utBuild(utRead());
      var outEl = $("ut-output");
      if (outEl) outEl.textContent = r.ok ? r.url : "–";
      setText("ut-errors", r.ok ? "" : r.error);
      setText("ut-warnings", r.ok ? r.warnings.join(" ") : "");
      setText("ut-meta", r.ok ? r.meta : "Nothing to build yet.");
      setText("ut-params", r.ok ? r.params.join(" · ") : "");
      var copyBtn = $("ut-copy");
      if (copyBtn) copyBtn.disabled = !r.ok;
    };

    var utCopyFallback = function (text, done) {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand && document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok && done) done();
      } catch (e) { /* nothing else to try */ }
    };

    var utCopy = function (text, btn, doneText) {
      if (!text || text === "–") return;
      var done = function () {
        if (!btn) return;
        var old = btn.textContent;
        btn.textContent = doneText || "Copied!";
        setTimeout(function () { btn.textContent = old; }, 1500);
      };
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { utCopyFallback(text, done); });
      } else {
        utCopyFallback(text, done);
      }
    };

    var utRenderBulk = function () {
      var o = utRead();
      var textEl = $("ut-bulk-in");
      var list = utBulk(textEl ? textEl.value : "", o);
      utLastBulk = list;
      var okCount = 0, bad = 0, html = "";
      for (var i = 0; i < list.length; i++) {
        if (list[i].ok) {
          okCount += 1;
          html += '<div class="ut-bulk-row"><span class="ut-bulk-url">' + utEsc(list[i].url) + "</span></div>";
        } else {
          bad += 1;
          html += '<div class="ut-bulk-row"><span class="ut-bulk-bad">' + utEsc(list[i].line) + " — " + utEsc(list[i].error) + "</span></div>";
        }
      }
      var out = $("ut-bulk-out");
      if (out) out.innerHTML = html;
      setText("ut-bulk-status", list.length
        ? okCount + " link" + (okCount === 1 ? "" : "s") + " built" + (bad ? " · " + bad + " skipped" : "") + "."
        : "No page URLs yet — paste one URL per line.");
    };

    for (var ui = 0; ui < UT_INPUTS.length; ui++) {
      var utEl = $(UT_INPUTS[ui]);
      if (utEl) { utEl.addEventListener("input", utRender); utEl.addEventListener("change", utRender); }
    }

    var utClearBtn = $("ut-clear");
    if (utClearBtn) {
      utClearBtn.addEventListener("click", function () {
        for (var i = 0; i < UT_INPUTS.length; i++) {
          var e2 = $(UT_INPUTS[i]);
          if (e2) e2.value = "";
        }
        utRender();
      });
    }

    var utCopyBtn = $("ut-copy");
    if (utCopyBtn) {
      utCopyBtn.addEventListener("click", function () {
        var outEl = $("ut-output");
        utCopy(outEl ? outEl.textContent : "", utCopyBtn, "Copied!");
      });
    }

    var utBulkBtn = $("ut-bulk-btn");
    if (utBulkBtn) utBulkBtn.addEventListener("click", utRenderBulk);

    var utBulkIn = $("ut-bulk-in");
    if (utBulkIn) utBulkIn.addEventListener("change", utRenderBulk);

    var utBulkCopyBtn = $("ut-bulk-copy");
    if (utBulkCopyBtn) {
      utBulkCopyBtn.addEventListener("click", function () {
        var urls = [];
        for (var i = 0; i < utLastBulk.length; i++) if (utLastBulk[i].ok) urls.push(utLastBulk[i].url);
        if (urls.length) utCopy(urls.join("\n"), utBulkCopyBtn, "Copied!");
      });
    }

    utRender();
  }

  /* ---------- 22. JSON formatter, validator & diff (browser-only, no library) ---------- */
  var jf = $("jf-app");
  if (jf) {
    var JF_MAX_DEPTH = 200;

    var jfIsArray = function (v) { return Object.prototype.toString.call(v) === "[object Array]"; };

    var jfTypeOf = function (v) {
      if (v === null) return "null";
      if (jfIsArray(v)) return "array";
      var t = typeof v;
      if (t === "object") return "object";
      return t;
    };

    var jfKeys = function (o) {
      var ks = [];
      for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ks.push(k);
      return ks;
    };

    var jfLineCol = function (text, pos) {
      var line = 1, col = 1;
      var n = pos > text.length ? text.length : pos;
      for (var i = 0; i < n; i++) {
        if (text.charAt(i) === "\n") { line += 1; col = 1; } else { col += 1; }
      }
      return { line: line, column: col };
    };

    /* Strict RFC 8259 parser. Returns {ok:true, value} or {ok:false, error, line, column, position}. */
    var jfParse = function (src) {
      var text = String(src === undefined || src === null ? "" : src);
      var bom = false;
      if (text.charCodeAt(0) === 0xFEFF) { text = text.slice(1); bom = true; }
      var len = text.length;
      var i = 0;
      var dups = [];

      var err = function (pos, message) {
        var lc = jfLineCol(text, pos);
        return { ok: false, empty: false, error: message, position: pos, line: lc.line, column: lc.column, bom: bom, dups: [] };
      };
      var thrown = function (pos, message) { return { __jf: true, pos: pos, message: message }; };

      var ws = function () {
        while (i < len) {
          var c = text.charCodeAt(i);
          if (c === 32 || c === 9 || c === 10 || c === 13) i += 1; else break;
        }
      };
      var isDigit = function (c) { return c >= 48 && c <= 57; };
      var showChar = function (ch) {
        if (ch === "\n") return "\\n";
        if (ch === "\r") return "\\r";
        if (ch === "\t") return "\\t";
        return ch;
      };

      var pString = function () {
        i += 1;
        var out = "";
        while (true) {
          if (i >= len) throw thrown(i, "Unterminated string — a closing double quote is missing.");
          var ch = text.charAt(i);
          var code = text.charCodeAt(i);
          if (ch === "\"") { i += 1; return out; }
          if (ch === "\\") {
            if (i + 1 >= len) throw thrown(i, "Unterminated string — a closing double quote is missing.");
            var nx = text.charAt(i + 1);
            if (nx === "\"" || nx === "\\" || nx === "/") { out += nx; i += 2; }
            else if (nx === "b") { out += "\b"; i += 2; }
            else if (nx === "f") { out += "\f"; i += 2; }
            else if (nx === "n") { out += "\n"; i += 2; }
            else if (nx === "r") { out += "\r"; i += 2; }
            else if (nx === "t") { out += "\t"; i += 2; }
            else if (nx === "u") {
              var hex = text.slice(i + 2, i + 6);
              if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw thrown(i, "Invalid \\u escape — four hex digits are needed, as in \\u00e9.");
              out += String.fromCharCode(parseInt(hex, 16));
              i += 6;
            } else {
              throw thrown(i, "Invalid escape \\" + nx + " in a string — only \\\" \\\\ \\/ \\b \\f \\n \\r \\t and \\uXXXX are allowed.");
            }
          } else if (code < 32) {
            if (ch === "\n" || ch === "\r") throw thrown(i, "A line break inside a string — write \\n instead of pressing Enter.");
            throw thrown(i, "Unescaped control character inside a string — write it as an escape such as \\t or \\u0009.");
          } else { out += ch; i += 1; }
        }
      };

      var pNumber = function () {
        var start = i;
        if (text.charAt(i) === "-") i += 1;
        if (i >= len) throw thrown(i, "Invalid number — a digit is expected after the minus sign.");
        if (text.charAt(i) === "0") {
          i += 1;
          if (i < len && isDigit(text.charCodeAt(i))) throw thrown(start, "Invalid number — a leading zero is not allowed (write 0.5, not 00.5).");
        } else if (text.charCodeAt(i) >= 49 && text.charCodeAt(i) <= 57) {
          while (i < len && isDigit(text.charCodeAt(i))) i += 1;
        } else {
          throw thrown(i, "Invalid number — a digit is expected here.");
        }
        if (text.charAt(i) === ".") {
          i += 1;
          if (!(i < len && isDigit(text.charCodeAt(i)))) throw thrown(i, "Invalid number — a digit must follow the decimal point.");
          while (i < len && isDigit(text.charCodeAt(i))) i += 1;
        }
        if (text.charAt(i) === "e" || text.charAt(i) === "E") {
          i += 1;
          if (text.charAt(i) === "+" || text.charAt(i) === "-") i += 1;
          if (!(i < len && isDigit(text.charCodeAt(i)))) throw thrown(i, "Invalid number — a digit must follow the exponent (as in 1e5).");
          while (i < len && isDigit(text.charCodeAt(i))) i += 1;
        }
        return Number(text.slice(start, i));
      };

      var pWord = function (word, value) {
        if (text.slice(i, i + word.length) === word) { i += word.length; return value; }
        throw thrown(i, "Unexpected character \"" + showChar(text.charAt(i)) + "\" — a JSON value is an object, an array, a string, a number, true, false or null (all lowercase).");
      };

      var pValue, pObject, pArray;

      pObject = function (depth) {
        i += 1;
        var obj = {};
        var count = 0;
        ws();
        if (text.charAt(i) === "}") { i += 1; return obj; }
        while (true) {
          ws();
          if (i >= len) throw thrown(i, "Unexpected end of input — a closing \"}\" is missing.");
          var ch = text.charAt(i);
          if (ch === "}") throw thrown(i, "Trailing comma before \"}\" — JSON does not allow a comma after the last property.");
          if (ch !== "\"") {
            throw thrown(i, "Expected a double-quoted property name, found \"" + showChar(ch) + "\" — JSON keys must be wrapped in double quotes.");
          }
          var keyAt = i;
          var key = pString();
          if (Object.prototype.hasOwnProperty.call(obj, key)) {
            var klc = jfLineCol(text, keyAt);
            dups.push({ key: key, line: klc.line, column: klc.column });
          }
          ws();
          if (i >= len) throw thrown(i, "Unexpected end of input — a colon is missing after the property name.");
          if (text.charAt(i) !== ":") {
            throw thrown(i, "Expected a colon after the property name \"" + key + "\", found \"" + showChar(text.charAt(i)) + "\".");
          }
          i += 1;
          var val = pValue(depth + 1);
          if (key === "__proto__") Object.defineProperty(obj, key, { value: val, enumerable: true, writable: true, configurable: true });
          else obj[key] = val;
          count += 1;
          ws();
          if (i >= len) throw thrown(i, "Unexpected end of input — a closing \"}\" is missing.");
          var nx = text.charAt(i);
          if (nx === ",") { i += 1; continue; }
          if (nx === "}") { i += 1; return obj; }
          throw thrown(i, "Expected a comma or \"}\" after the property value, found \"" + showChar(nx) + "\"" + (nx === "/" ? " — JSON does not allow comments." : "."));
        }
      };

      pArray = function (depth) {
        i += 1;
        var arr = [];
        ws();
        if (text.charAt(i) === "]") { i += 1; return arr; }
        while (true) {
          ws();
          if (i >= len) throw thrown(i, "Unexpected end of input — a closing \"]\" is missing.");
          if (text.charAt(i) === "]") throw thrown(i, "Trailing comma before \"]\" — JSON does not allow a comma after the last item.");
          arr.push(pValue(depth + 1));
          ws();
          if (i >= len) throw thrown(i, "Unexpected end of input — a closing \"]\" is missing.");
          var nx = text.charAt(i);
          if (nx === ",") { i += 1; continue; }
          if (nx === "]") { i += 1; return arr; }
          throw thrown(i, "Expected a comma or \"]\" after the array item, found \"" + showChar(nx) + "\"" + (nx === "/" ? " — JSON does not allow comments." : "."));
        }
      };

      pValue = function (depth) {
        if (depth > JF_MAX_DEPTH) throw thrown(i, "Nesting is too deep — more than " + JF_MAX_DEPTH + " levels of brackets.");
        ws();
        if (i >= len) throw thrown(i, "Unexpected end of input — a value is missing.");
        var ch = text.charAt(i);
        if (ch === "{") return pObject(depth);
        if (ch === "[") return pArray(depth);
        if (ch === "\"") return pString();
        if (ch === "-" || isDigit(text.charCodeAt(i))) return pNumber();
        if (ch === "t") return pWord("true", true);
        if (ch === "f") return pWord("false", false);
        if (ch === "n") return pWord("null", null);
        if (ch === "'") throw thrown(i, "Unexpected single quote — JSON strings must use double quotes.");
        if (ch === "/") throw thrown(i, "Unexpected character \"/\" — JSON does not allow comments.");
        if (ch === "+" || ch === ".") throw thrown(i, "Invalid number — a JSON number does not start with \"" + ch + "\".");
        throw thrown(i, "Unexpected character \"" + showChar(ch) + "\" — a JSON value is an object, an array, a string, a number, true, false or null (all lowercase).");
      };

      try {
        ws();
        if (i >= len) {
          return { ok: false, empty: true, error: "The input is empty — paste or type JSON to format or validate.", position: 0, line: 1, column: 1, bom: bom, dups: [] };
        }
        var value = pValue(0);
        ws();
        if (i < len) {
          var rest = text.slice(i, i + 24);
          if (rest.length > 24) rest = rest.slice(0, 24) + "…";
          throw thrown(i, "Unexpected text after the JSON value: \"" + showChar(rest.charAt(0)) + rest.slice(1) + "\" — a JSON document holds exactly one value (check for a semicolon, a stray comma or a second document).");
        }
        return { ok: true, value: value, empty: false, error: "", position: -1, line: 0, column: 0, bom: bom, dups: dups };
      } catch (e) {
        if (e && e.__jf) return err(e.pos, e.message);
        throw e;
      }
    };

    var jfIndentOf = function (indent) {
      if (indent === "tab" || indent === "\t") return "\t";
      var n = parseInt(indent, 10);
      if (!n || n < 0) return "";
      if (n > 10) n = 10;
      var s = "";
      for (var i = 0; i < n; i++) s += " ";
      return s;
    };

    var jfSer = function (v, ind, sort, pad) {
      if (v === null) return "null";
      var t = typeof v;
      if (t === "string") return JSON.stringify(v);
      if (t === "number") return isFinite(v) ? JSON.stringify(v) : "null";
      if (t === "boolean") return v ? "true" : "false";
      if (t === "undefined") return "null";
      var childPad = pad + ind;
      var i, parts = [];
      if (jfIsArray(v)) {
        if (!v.length) return "[]";
        for (i = 0; i < v.length; i++) parts.push(jfSer(v[i], ind, sort, childPad));
        if (!ind) return "[" + parts.join(",") + "]";
        return "[\n" + childPad + parts.join(",\n" + childPad) + "\n" + pad + "]";
      }
      var ks = jfKeys(v);
      if (sort) ks.sort();
      if (!ks.length) return "{}";
      for (i = 0; i < ks.length; i++) {
        parts.push(JSON.stringify(ks[i]) + (ind ? ": " : ":") + jfSer(v[ks[i]], ind, sort, childPad));
      }
      if (!ind) return "{" + parts.join(",") + "}";
      return "{\n" + childPad + parts.join(",\n" + childPad) + "\n" + pad + "}";
    };

    var jfFormat = function (value, indent, sort) {
      var ind = jfIndentOf(typeof indent === "number" ? String(indent) : indent);
      return jfSer(value, ind, !!sort, "");
    };

    var jfMinify = function (value, sort) { return jfSer(value, "", !!sort, ""); };

    var jfStats = function (value) {
      var s = { keys: 0, arrays: 0, values: 0, depth: 0, topKeys: null, topItems: null, type: jfTypeOf(value) };
      if (s.type === "array") s.topItems = value.length;
      else if (s.type === "object") s.topKeys = jfKeys(value).length;
      var walk = function (v, d) {
        if (jfIsArray(v)) {
          s.arrays += 1;
          if (d + 1 > s.depth) s.depth = d + 1;
          for (var i = 0; i < v.length; i++) walk(v[i], d + 1);
        } else if (v !== null && typeof v === "object") {
          var ks = jfKeys(v);
          s.keys += ks.length;
          if (d + 1 > s.depth) s.depth = d + 1;
          for (var j = 0; j < ks.length; j++) walk(v[ks[j]], d + 1);
        } else {
          s.values += 1;
        }
      };
      walk(value, 0);
      return s;
    };

    var jfPlural = function (n, one, many) { return n + " " + (n === 1 ? one : many); };

    var jfSummary = function (value) {
      var s = jfStats(value);
      var head;
      if (s.type === "object") head = "Object with " + jfPlural(s.topKeys, "key", "keys");
      else if (s.type === "array") head = "Array with " + jfPlural(s.topItems, "item", "items");
      else if (s.type === "string") head = "A single string";
      else if (s.type === "number") head = "A single number";
      else if (s.type === "boolean") head = "A single boolean";
      else head = "null";
      var parts = [head];
      if (s.keys && s.keys !== s.topKeys) parts.push(jfPlural(s.keys, "key", "keys") + " in all");
      if (s.arrays) parts.push(jfPlural(s.arrays, "array", "arrays"));
      if (s.values) parts.push(jfPlural(s.values, "value", "values"));
      if (s.depth > 1) parts.push("depth " + s.depth);
      return parts.join(" · ");
    };

    /* Escapes raw text into JSON string content (no surrounding quotes). */
    var jfEscape = function (text) {
      var s = JSON.stringify(String(text === undefined || text === null ? "" : text));
      return s.slice(1, s.length - 1);
    };

    /* Turns \n, \t, \" and \uXXXX back into characters. A complete quoted JSON string is unwrapped. */
    var jfUnescape = function (text) {
      var s = String(text === undefined || text === null ? "" : text);
      var quoted = false;
      var t = s.replace(/^\s+|\s+$/g, "");
      if (t.length >= 2 && t.charAt(0) === "\"" && t.charAt(t.length - 1) === "\"") {
        var valid = true;
        try { JSON.parse(t); } catch (e) { valid = false; }
        if (valid) { s = t.slice(1, t.length - 1); quoted = true; }
      }
      var out = "", count = 0, bad = [];
      var map = { "\"": "\"", "\\": "\\", "/": "/", "b": "\b", "f": "\f", "n": "\n", "r": "\r", "t": "\t" };
      for (var i = 0; i < s.length; i++) {
        var ch = s.charAt(i);
        if (ch !== "\\") { out += ch; continue; }
        if (i + 1 >= s.length) { out += "\\"; bad.push("\\"); break; }
        var nx = s.charAt(i + 1);
        if (nx === "u") {
          var hex = s.slice(i + 2, i + 6);
          if (/^[0-9a-fA-F]{4}$/.test(hex)) { out += String.fromCharCode(parseInt(hex, 16)); i += 5; count += 1; continue; }
          out += "\\u"; bad.push("\\u" + hex); i += 1; continue;
        }
        if (Object.prototype.hasOwnProperty.call(map, nx)) { out += map[nx]; i += 1; count += 1; continue; }
        out += "\\" + nx; bad.push("\\" + nx); i += 1;
      }
      return { text: out, count: count, bad: bad, quoted: quoted };
    };

    var jfExcerpt = function (text, line, column) {
      var src = String(text === undefined || text === null ? "" : text);
      var lines = src.split(/\r?\n/);
      var idx = line - 1;
      if (idx < 0) idx = 0;
      if (idx >= lines.length) idx = lines.length - 1;
      var row = lines[idx] === undefined ? "" : lines[idx];
      var col0 = column - 1;
      if (col0 < 0) col0 = 0;
      var width = 72;
      var start = 0;
      if (row.length > width) {
        start = col0 - 30;
        if (start < 0) start = 0;
        if (start + width > row.length) start = row.length - width;
        if (start < 0) start = 0;
      }
      var shown = row.slice(start, start + width);
      var lead = start > 0 ? "…" : "";
      var trail = start + width < row.length ? "…" : "";
      var caret = lead.length + (col0 - start);
      var spaces = "";
      for (var i = 0; i < caret; i++) spaces += " ";
      var display = (lead + shown + trail).replace(/\t/g, " ");
      return "line " + line + ", column " + column + "\n" + display + "\n" + spaces + "^";
    };

    var jfPreview = function (v) {
      if (v === undefined) return "(missing)";
      var s;
      try { s = JSON.stringify(v); } catch (e) { s = String(v); }
      if (s === undefined) s = String(v);
      if (s.length > 72) s = s.slice(0, 69) + "…";
      return s;
    };

    var jfIdentRe = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
    var jfChildPath = function (path, key) {
      if (jfIdentRe.test(key)) return path + "." + key;
      return path + "[" + JSON.stringify(key) + "]";
    };

    var jfDiff = function (a, b) {
      var changes = [];
      var cap = 500;
      var overflow = false;
      var push = function (c) {
        if (changes.length >= cap) { overflow = true; return; }
        changes.push(c);
      };
      var walk = function (x, y, path) {
        if (jfIsArray(x) && jfIsArray(y)) {
          var n = Math.max(x.length, y.length);
          for (var i = 0; i < n; i++) {
            if (i >= y.length) push({ path: path + "[" + i + "]", kind: "removed", from: x[i], to: undefined, fromText: jfPreview(x[i]), toText: "" });
            else if (i >= x.length) push({ path: path + "[" + i + "]", kind: "added", from: undefined, to: y[i], fromText: "", toText: jfPreview(y[i]) });
            else walk(x[i], y[i], path + "[" + i + "]");
          }
          return;
        }
        if (jfTypeOf(x) === "object" && jfTypeOf(y) === "object") {
          var kx = jfKeys(x), ky = jfKeys(y), j;
          for (j = 0; j < kx.length; j++) {
            var k = kx[j];
            var p = jfChildPath(path, k);
            if (!Object.prototype.hasOwnProperty.call(y, k)) push({ path: p, kind: "removed", from: x[k], to: undefined, fromText: jfPreview(x[k]), toText: "" });
            else walk(x[k], y[k], p);
          }
          for (j = 0; j < ky.length; j++) {
            if (!Object.prototype.hasOwnProperty.call(x, ky[j])) {
              push({ path: jfChildPath(path, ky[j]), kind: "added", from: undefined, to: y[ky[j]], fromText: "", toText: jfPreview(y[ky[j]]) });
            }
          }
          return;
        }
        var tx = jfTypeOf(x), ty = jfTypeOf(y);
        if (tx === ty && x === y) return;
        push({ path: path, kind: "changed", from: x, to: y, typeChanged: tx !== ty, fromType: tx, toType: ty, fromText: jfPreview(x), toText: jfPreview(y) });
      };
      walk(a, b, "$");
      var counts = { added: 0, removed: 0, changed: 0 };
      for (var c = 0; c < changes.length; c++) counts[changes[c].kind] += 1;
      return { changes: changes, added: counts.added, removed: counts.removed, changed: counts.changed, total: changes.length, overflow: overflow };
    };

    var jfDiffText = function (res) {
      if (!res.total) return "No differences — the two documents are equal.";
      var parts = [];
      if (res.added) parts.push(res.added + " added");
      if (res.removed) parts.push(res.removed + " removed");
      if (res.changed) parts.push(res.changed + " changed");
      return jfPlural(res.total, "difference", "differences") + " — " + parts.join(", ") + "." + (res.overflow ? " (showing the first " + res.changes.length + ")" : "");
    };

    /* Exported pure helpers (tests in tests/dom_test.py use window.ToolDeckJF). */
    if (typeof window !== "undefined") {
      window.ToolDeckJF = {
        parse: jfParse, format: jfFormat, minify: jfMinify, esc: jfEscape, unesc: jfUnescape,
        diff: jfDiff, diffText: jfDiffText, stats: jfStats, summary: jfSummary, excerpt: jfExcerpt,
        lineCol: jfLineCol, preview: jfPreview, childPath: jfChildPath
      };
    }

    /* ---- page wiring ---- */
    var jfEsc = function (s) {
      return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    };
    var jfLastOutput = "";
    var jfLastKind = "json";
    var jfLastBase = "formatted";

    var jfReadSort = function () { var e = $("jf-sort"); return !!(e && e.value === "on"); };
    var jfReadIndent = function () { var e = $("jf-indent"); return e ? String(e.value || "2") : "2"; };

    var jfDupNote = function (dups) {
      if (!dups || !dups.length) return "";
      var d = dups[0];
      return "Duplicate key \"" + d.key + "\" at line " + d.line + ", column " + d.column + " — the later value replaces the earlier one." + (dups.length > 1 ? " (" + dups.length + " duplicate keys in all)" : "");
    };

    var jfChangeNote = function (before, after) {
      if (!before) return before + " → " + after + " characters";
      var pct = Math.round((after - before) / before * 100);
      return before + " → " + after + " characters (" + (pct > 0 ? "+" : "") + pct + "%)";
    };

    var jfSetOut = function (text) {
      var outEl = $("jf-out");
      if (outEl) outEl.value = text;
      jfLastOutput = text;
    };
    var jfClearError = function () { setText("jf-err", ""); };

    var jfShowError = function (text, r, prefix) {
      setText("jf-status", (prefix || "") + "Invalid JSON · line " + r.line + ", column " + r.column + " — " + r.error);
      setText("jf-err", r.empty ? "" : jfExcerpt(text, r.line, r.column));
      var outEl = $("jf-out");
      if (outEl) outEl.value = "";
      jfLastOutput = "";
      setText("jf-meta", r.empty ? "" : "The output was cleared — fix the spot marked above and try again.");
    };

    var jfRunFormat = function (minify) {
      var inEl = $("jf-in");
      var text = inEl ? inEl.value : "";
      var r = jfParse(text);
      if (!r.ok) { jfShowError(text, r, minify ? "Minify · " : "Format · "); return; }
      var out = minify ? jfMinify(r.value, jfReadSort()) : jfFormat(r.value, jfReadIndent(), jfReadSort());
      jfSetOut(out);
      jfLastKind = "json";
      jfLastBase = minify ? "minified" : "formatted";
      jfClearError();
      setText("jf-status", (minify ? "Valid JSON — minified." : "Valid JSON — formatted.") + (r.bom ? " (A byte-order mark at the start was ignored.)" : ""));
      var meta = jfSummary(r.value) + " · " + jfChangeNote(text.length, out.length);
      var dn = jfDupNote(r.dups);
      if (dn) meta += " · " + dn;
      setText("jf-meta", meta);
    };

    var jfRunValidate = function () {
      var inEl = $("jf-in");
      var text = inEl ? inEl.value : "";
      var r = jfParse(text);
      if (!r.ok) { jfShowError(text, r, "Validate · "); return; }
      jfClearError();
      setText("jf-status", "Valid JSON." + (r.bom ? " A byte-order mark at the start was ignored." : ""));
      var meta = jfSummary(r.value) + " · " + text.length + " characters";
      var dn = jfDupNote(r.dups);
      if (dn) meta += " · " + dn;
      setText("jf-meta", meta);
    };

    var jfRunEscape = function () {
      var inEl = $("jf-in");
      var text = inEl ? inEl.value : "";
      var out = jfEscape(text);
      jfSetOut(out);
      jfLastKind = "text";
      jfLastBase = "escaped";
      jfClearError();
      setText("jf-status", "Escaped as JSON string content — paste it inside a pair of double quotes in your JSON.");
      setText("jf-meta", jfChangeNote(text.length, out.length) + " · the surrounding quotes are not included");
    };

    var jfRunUnescape = function () {
      var inEl = $("jf-in");
      var text = inEl ? inEl.value : "";
      var r = jfUnescape(text);
      jfSetOut(r.text);
      jfLastKind = "text";
      jfLastBase = "unescaped";
      jfClearError();
      var st = "Unescaped — " + jfPlural(r.count, "escape sequence", "escape sequences") + " decoded" + (r.quoted ? " (the surrounding quotes were removed)" : "") + ".";
      if (r.bad.length) st += " " + r.bad.length + " sequence" + (r.bad.length === 1 ? " was" : "s were") + " left as written (" + r.bad.slice(0, 3).join(", ") + ") — not valid JSON escapes.";
      setText("jf-status", st);
      setText("jf-meta", jfChangeNote(text.length, r.text.length));
    };

    var JF_SAMPLE = "{\"order\":{\"id\":1042,\"customer\":\"\uAE40\uBBFC\uC218\",\"items\":[{\"sku\":\"A-10\",\"qty\":2,\"price\":12900},{\"sku\":\"B-02\",\"qty\":1,\"price\":4500}],\"paid\":true,\"note\":null},\"coupon\":\"NEW-2027\",\"total\":30300}";

    var jfRunSample = function () {
      var inEl = $("jf-in");
      if (inEl) inEl.value = JF_SAMPLE;
      jfRunFormat(false);
    };

    var jfShowTab = function (name) {
      var isDiff = name === "diff";
      var pf = $("jf-panel-format"), pd = $("jf-panel-diff");
      if (pf) { pf.hidden = isDiff; pf.className = isDiff ? "jf-hidden" : ""; }
      if (pd) { pd.hidden = !isDiff; pd.className = isDiff ? "" : "jf-hidden"; }
      var bf = $("jf-tab-format"), bd = $("jf-tab-diff");
      if (bf) { bf.className = "jf-tab" + (isDiff ? "" : " is-active"); bf.setAttribute("aria-selected", isDiff ? "false" : "true"); }
      if (bd) { bd.className = "jf-tab" + (isDiff ? " is-active" : ""); bd.setAttribute("aria-selected", isDiff ? "true" : "false"); }
    };

    var jfRunDiff = function () {
      var aEl = $("jf-a"), bEl = $("jf-b");
      var ta = aEl ? aEl.value : "";
      var tb = bEl ? bEl.value : "";
      var ra = jfParse(ta), rb = jfParse(tb);
      var outEl = $("jf-diff-out");
      if (!ra.ok) {
        setText("jf-diff-summary", "A is not valid JSON.\n" + jfExcerpt(ta, ra.line, ra.column) + "\n" + ra.error);
        if (outEl) outEl.innerHTML = "";
        return;
      }
      if (!rb.ok) {
        setText("jf-diff-summary", "B is not valid JSON.\n" + jfExcerpt(tb, rb.line, rb.column) + "\n" + rb.error);
        if (outEl) outEl.innerHTML = "";
        return;
      }
      var res = jfDiff(ra.value, rb.value);
      var rows = "";
      for (var i = 0; i < res.changes.length; i++) {
        var c = res.changes[i];
        var label = c.kind === "added" ? "+ added" : (c.kind === "removed" ? "- removed" : "~ changed");
        var detail;
        if (c.kind === "added") detail = "<code>" + jfEsc(c.toText) + "</code>";
        else if (c.kind === "removed") detail = "<code>" + jfEsc(c.fromText) + "</code>";
        else detail = "<code>" + jfEsc(c.fromText) + "</code> → <code>" + jfEsc(c.toText) + "</code>" + (c.typeChanged ? " <span class=\"jf-type\">(" + jfEsc(c.fromType) + " → " + jfEsc(c.toType) + ")</span>" : "");
        rows += "<div class=\"jf-diff-row jf-diff-row--" + c.kind + "\"><span class=\"jf-badge\">" + label + "</span> <code class=\"jf-path\">" + jfEsc(c.path) + "</code> " + detail + "</div>";
      }
      if (outEl) outEl.innerHTML = rows;
      setText("jf-diff-summary", jfDiffText(res));
    };

    var jfCopyFallback = function (text, done) {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand && document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok && done) done();
      } catch (e) { /* nothing else to try */ }
    };

    var jfCopy = function (text, btn) {
      if (!text) return;
      var done = function () {
        if (!btn) return;
        var old = btn.textContent;
        btn.textContent = "Copied!";
        setTimeout(function () { btn.textContent = old; }, 1500);
      };
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { jfCopyFallback(text, done); });
      } else {
        jfCopyFallback(text, done);
      }
    };

    var jfDownload = function () {
      if (!jfLastOutput) return;
      var name = jfLastBase + (jfLastKind === "json" ? ".json" : ".txt");
      var blob = new Blob([jfLastOutput], { type: jfLastKind === "json" ? "application/json" : "text/plain" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    };

    var jfBind = function (id, fn) {
      var el = $(id);
      if (el) el.addEventListener("click", fn);
    };

    jfBind("jf-format", function () { jfRunFormat(false); });
    jfBind("jf-minify", function () { jfRunFormat(true); });
    jfBind("jf-validate", jfRunValidate);
    jfBind("jf-escape", jfRunEscape);
    jfBind("jf-unescape", jfRunUnescape);
    jfBind("jf-sample", jfRunSample);
    jfBind("jf-diff-btn", jfRunDiff);
    jfBind("jf-tab-format", function () { jfShowTab("format"); });
    jfBind("jf-tab-diff", function () { jfShowTab("diff"); });
    jfBind("jf-swap", function () {
      var aEl = $("jf-a"), bEl = $("jf-b");
      if (!aEl || !bEl) return;
      var tmp = aEl.value;
      aEl.value = bEl.value;
      bEl.value = tmp;
      jfRunDiff();
    });
    jfBind("jf-copy", function () { jfCopy(jfLastOutput, $("jf-copy")); });
    jfBind("jf-download", jfDownload);

    jfShowTab("format");
  }
})();
