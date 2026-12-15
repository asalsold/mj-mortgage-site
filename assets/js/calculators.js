/* MJ Mortgage — calculators
   Canadian conventions: fixed mortgages compound semi-annually. */
(function () {
  'use strict';
  var FA = document.documentElement.getAttribute('lang') === 'fa';

  function fmt(n) {
    if (!isFinite(n)) n = 0;
    var s = '$' + Math.round(n).toLocaleString('en-CA');
    return s;
  }
  /* A minimum is shown rounded UP to the cent, never down. */
  function fmtCentsUp(cents) {
    var c = Math.ceil(cents);
    if (c % 100 === 0) return '$' + (c / 100).toLocaleString('en-CA');
    return '$' + (c / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  /* Persian (۰-۹) and Arabic-Indic (٠-٩) digits and the Persian decimal mark
     become plain ASCII; thousands separators, spaces and a leading $ are
     dropped. */
  function toAscii(raw) {
    return String(raw)
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/٫/g, '.')
      .replace(/[\s$]/g, '');
  }
  /* The whole field must be a plain non-negative number. Anything else
     (a minus sign, 4e6, letters, an ambiguous comma) is NaN, never a silently
     different number. Commas: groups of three digits ("160,000", "۱۶۰٬۰۰۰")
     are thousands; a single comma with one or two digits after it ("4,5",
     "۴،۵") is a decimal comma. maxDecimals limits money to whole cents.
     Amounts above $10 billion are refused (keeps cent arithmetic exact). */
  var MAX_AMOUNT = 1e10;
  function parseAmount(raw, maxDecimals, isRate) {
    var s = toAscii(raw);
    /* a rate has no thousands: "0,025" is ambiguous, so it is refused */
    if (/^\d{1,3}([,\u066C\u060C]\d{3})+(\.\d+)?$/.test(s)) s = isRate ? 'x' : s.replace(/[,\u066C\u060C]/g, '');
    else if (/^\d+[,،]\d{1,2}$/.test(s)) s = s.replace(/[,،]/, '.');
    if (!/^(\d+(\.\d+)?|\.\d+)$/.test(s)) return NaN;
    var dec = s.indexOf('.') < 0 ? 0 : s.length - s.indexOf('.') - 1;
    if (maxDecimals !== undefined && dec > maxDecimals) return NaN;
    var v = parseFloat(s);
    return isFinite(v) && v <= MAX_AMOUNT ? v : NaN;
  }
  function num(id, maxDecimals, isRate) {
    var el = document.getElementById(id);
    if (!el) return NaN;
    return parseAmount(el.value, maxDecimals, isRate);
  }
  /* An optional amount (debts): empty means 0, anything malformed is NaN. */
  function optNum(id, maxDecimals) {
    var el = document.getElementById(id);
    if (!el || toAscii(el.value) === '') return 0;
    return parseAmount(el.value, maxDecimals);
  }
  function set(id, txt) {
    var el = document.getElementById(id);
    if (el) el.textContent = txt;
  }

  /* Federal minimum down payment (FCAC, checked 13 Dec 2026), in integer
     cents so the boundaries are exact: 5% up to $500,000; 5% of the first
     $500,000 + 10% of the rest below $1.5M; 20% at $1.5M or more, where
     mortgage insurance is not available. Minimums round up. */
  var CAP_CENTS = 150000000;           /* $1,500,000 */
  function minDownCents(priceCents) {
    if (priceCents <= 0) return 0;
    if (priceCents <= 50000000) return Math.ceil(priceCents / 20);
    if (priceCents < CAP_CENTS) return 2500000 + Math.ceil((priceCents - 50000000) / 10);
    return Math.ceil(priceCents / 5);
  }
  /* Highest price (cents, rounded down) a down payment can legally support. */
  function maxPriceCentsForDown(downCents) {
    if (downCents <= 0) return 0;
    var uninsured = downCents * 5;
    if (uninsured >= CAP_CENTS) return uninsured;
    var insured = downCents <= 2500000 ? downCents * 20 : 50000000 + (downCents - 2500000) * 10;
    return Math.max(Math.min(insured, CAP_CENTS - 1), uninsured);
  }
  var cents = function (d) { return Math.round(d * 100); };

  /* CMHC premium (% of the loan) by loan-to-value, plus 0.20 points when an
     insured amortization is longer than 25 years (30 years is allowed only
     for first-time buyers and new builds). */
  function premiumPct(loanC, priceC, years) {
    /* compared in integer cents so 10% down is exactly 90% loan-to-value */
    var p = 0;
    if (loanC * 100 > priceC * 90) p = 4.0;
    else if (loanC * 100 > priceC * 85) p = 3.1;
    else if (loanC * 100 > priceC * 80) p = 2.8;
    if (p > 0 && years > 25) p += 0.2;
    return p;
  }
  function isInsured(loanC, priceC) { return loanC * 100 > priceC * 80; }


  /* periodic rate for Canadian semi-annual compounding */
  function periodicRate(annualPct, periodsPerYear) {
    var i = annualPct / 100;
    return Math.pow(1 + i / 2, 2 / periodsPerYear) - 1;
  }
  function payment(principal, annualPct, years, periodsPerYear) {
    if (principal <= 0 || years <= 0) return 0;
    var r = periodicRate(annualPct, periodsPerYear);
    var n = years * periodsPerYear;
    if (r === 0) return principal / n;
    return principal * r / (1 - Math.pow(1 + r, -n));
  }

  var T = FA ? {
    invalid: 'یک عدد معتبر و مثبت وارد کنید (بدون علامت منفی).',
    amort: 'دورهٔ بازپرداخت باید بیشتر از صفر باشد.',
    cap: function (need) { return 'برای خانهٔ ۱٫۵ میلیون دلار یا بیشتر، دست‌کم ۲۰٪ پیش‌پرداخت لازم است (' + need + ') و بیمهٔ وام در دسترس نیست.'; },
    min: function (need) { return 'حداقل پیش‌پرداخت برای این قیمت ' + need + ' است.'; },
    insured30: 'با پیش‌پرداخت کمتر از ۲۰٪، دورهٔ بازپرداخت حداکثر ۳۰ سال است.',
    over25: 'دورهٔ بیش از ۲۵ سال با بیمه فقط برای خریدار بار اول یا خانهٔ نوساز است و حق بیمه ۰٫۲۰٪ بیشتر می‌شود.',
    noDown: 'بدون پیش‌پرداخت نمی‌شود خانه خرید. حداقل ۵٪ قیمت لازم است.',
    byDown: 'این عدد را پیش‌پرداخت شما محدود کرده است، نه درآمدتان.',
    none: 'ندارد', na: 'ندارد', month: ' / ماه',
  } : {
    invalid: 'Enter a valid positive number (no minus sign).',
    amort: 'Amortization must be more than zero years.',
    cap: function (need) { return 'At $1.5M or more, the minimum down payment is 20% (' + need + ') and mortgage insurance is not available.'; },
    min: function (need) { return 'The minimum down payment for this price is ' + need + '.'; },
    insured30: 'With under 20% down, the longest amortization is 30 years.',
    over25: 'An insured amortization over 25 years is only for first-time buyers or new builds, and the premium is 0.20 points higher.',
    noDown: 'A purchase needs a down payment of at least 5% of the price.',
    byDown: 'This figure is limited by your down payment, not your income.',
    none: 'None', na: 'N/A', month: '/month',
  };
  var DASH = '—';

  /* ── 1. PAYMENT ── */
  function clearPayment(note) {
    ['p-out', 'p-loan', 'p-cmhc', 'p-meq', 'p-int'].forEach(function (id) { set(id, DASH); });
    set('p-per', '');
    set('p-note', note);
  }
  function calcPayment() {
    var price = num('p-price', 2);
    var down = optNum('p-down', 2);
    var rate = num('p-rate', undefined, true);
    var years = num('p-amort');
    var freq = parseInt(document.getElementById('p-freq').value, 10);

    if (!(price > 0) || isNaN(down) || !(rate <= 30)) return clearPayment(T.invalid);
    if (!(years > 0)) return clearPayment(T.amort);

    var priceC = cents(price), downC = cents(down);
    var loanC = Math.max(priceC - downC, 0);
    var principal = loanC / 100;
    var needC = minDownCents(priceC);

    /* A purchase below the federal minimum, or under 20% at $1.5M+, cannot
       be financed as entered: say so and show no payment, rather than a
       payment that is lower than any legal version of the same loan. */
    if (downC > priceC) return clearPayment(FA ? 'پیش‌پرداخت بیشتر از قیمت خانه است.' : 'Down payment exceeds the home price.');
    if (downC < needC) {
      return clearPayment(priceC >= CAP_CENTS ? T.cap(fmtCentsUp(needC)) : T.min(fmtCentsUp(needC)));
    }
    var insured = isInsured(loanC, priceC);
    if (insured && years > 30) return clearPayment(T.insured30);

    var pct = insured ? premiumPct(loanC, priceC, years) : 0;
    var premium = principal * pct / 100;
    var total = principal + premium;

    var pay = payment(total, rate, years, freq);
    var monthlyEq = pay * freq / 12;
    var totalPaid = pay * years * freq;
    var interest = totalPaid - total;

    var per = FA
      ? { 12: '/ ماهانه', 26: '/ هر دو هفته', 52: '/ هفتگی' }[freq]
      : { 12: '/month', 26: '/bi-weekly', 52: '/week' }[freq];

    set('p-out', fmt(pay));
    set('p-per', per);
    set('p-loan', fmt(principal));
    set('p-cmhc', premium > 0 ? fmt(premium) : T.none);
    set('p-meq', fmt(monthlyEq));
    set('p-int', fmt(interest));
    set('p-note', insured && years > 25 ? T.over25 : '');
  }

  /* ── 2. AFFORDABILITY (GDS 39 / TDS 44, federal stress test) ── */
  function clearAfford(note) {
    ['a-out', 'a-mort', 'a-pay', 'a-qual'].forEach(function (id) { set(id, DASH); });
    set('a-note', note);
  }
  function calcAfford() {
    var income = num('a-income', 2);        /* annual household income */
    var debts = optNum('a-debts', 2);       /* monthly debt payments */
    var down = optNum('a-down', 2);
    var rate = num('a-rate', undefined, true);
    var years = num('a-amort');

    if (!(income > 0) || isNaN(debts) || isNaN(down) || !(rate <= 30)) return clearAfford(T.invalid);
    if (!(years > 0)) return clearAfford(T.amort);

    var qualRate = Math.max(rate + 2, 5.25);   /* stress-test qualifying rate */
    var mIncome = income / 12;

    /* other housing costs assumption: heat $150 + property tax ~1% of price */
    var HEAT = 150;
    var room = Math.min(mIncome * 0.39, mIncome * 0.44 - debts);
    var capC = maxPriceCentsForDown(cents(down));

    if (capC <= 0) {
      clearAfford(down <= 0 ? T.noDown : T.invalid);
      set('a-qual', qualRate.toFixed(2) + '%');
      return;
    }

    /* The loan a price needs, with the CMHC premium folded in when the down
       payment is under 20% (insured amortization: 30 years at most). */
    var downC = cents(down);
    function loanFor(price) {
      var priceC = cents(price);
      var loanC = Math.max(priceC - downC, 0);
      if (!isInsured(loanC, priceC)) return loanC / 100;
      if (years > 30) return Infinity;
      return loanC / 100 * (1 + premiumPct(loanC, priceC, years) / 100);
    }
    function fits(price) {
      var need = payment(loanFor(price), qualRate, years, 12) + HEAT + price * 0.01 / 12;
      return need <= room;
    }

    /* Largest price (whole dollars) that both the income and the down payment
       allow. Cost rises with price, so a binary search finds it. */
    var lo = 0, hi = Math.floor(capC / 100);
    if (!fits(lo + 1)) lo = 0;
    else if (fits(hi)) lo = hi;
    else {
      while (hi - lo > 1) {
        var mid = Math.floor((lo + hi) / 2);
        if (fits(mid)) lo = mid; else hi = mid;
      }
    }
    var price = lo;
    var limitedByDown = price === Math.floor(capC / 100) && price > 0;
    var mortgage = loanFor(price);
    if (!isFinite(mortgage)) { clearAfford(T.insured30); return; }
    var actualPay = payment(mortgage, rate, years, 12);

    set('a-out', '$' + Math.floor(price).toLocaleString('en-CA'));
    set('a-mort', fmt(mortgage));
    set('a-pay', fmt(actualPay) + T.month);
    set('a-qual', qualRate.toFixed(2) + '%');
    var cutBy30 = years > 30 && !limitedByDown && price > 0 && !isFinite(loanFor(price + 1));
    var priceC = cents(price);
    var over25 = years > 25 && price > 0 && isInsured(Math.max(priceC - downC, 0), priceC);
    var notes = [];
    if (limitedByDown) notes.push(T.byDown);
    if (cutBy30) notes.push(T.insured30);
    if (over25) notes.push(T.over25);
    set('a-note', notes.join(' '));
  }

  /* ── 3. LAND TRANSFER TAX (Ontario + Toronto MLTT + FTB rebates) ── */
  function bracketTax(price, brackets) {
    var tax = 0, prev = 0;
    for (var i = 0; i < brackets.length; i++) {
      var cap = brackets[i][0], pct = brackets[i][1];
      if (price > prev) tax += (Math.min(price, cap) - prev) * pct;
      prev = cap;
      if (price <= cap) break;
    }
    return tax;
  }
  var ON_BRACKETS = [
    [55000, 0.005], [250000, 0.01], [400000, 0.015], [2000000, 0.02], [Infinity, 0.025]
  ];
  /* City of Toronto MLTT, one or two single-family residences, rates in force
     since 1 Apr 2026 (Rates & Fees page, checked 13 Dec 2026). */
  var TO_BRACKETS = [
    [55000, 0.005], [250000, 0.01], [400000, 0.015], [2000000, 0.02], [3000000, 0.025],
    [4000000, 0.044], [5000000, 0.0545], [10000000, 0.065], [20000000, 0.0755], [Infinity, 0.086]
  ];

  function calcLTT() {
    var price = num('l-price', 2);
    if (!(price >= 0)) {
      ['l-out', 'l-on', 'l-to', 'l-reb'].forEach(function (id) { set(id, DASH); });
      return;
    }
    var inToronto = document.getElementById('l-city').value === 'toronto';
    var ftb = document.getElementById('l-ftb').checked;

    var onTax = bracketTax(price, ON_BRACKETS);
    var toTax = inToronto ? bracketTax(price, TO_BRACKETS) : 0;
    var onRebate = ftb ? Math.min(onTax, 4000) : 0;
    var toRebate = (ftb && inToronto) ? Math.min(toTax, 4475) : 0;
    var total = onTax + toTax - onRebate - toRebate;

    set('l-out', fmt(total));
    set('l-on', fmt(onTax));
    set('l-to', inToronto ? fmt(toTax) : T.na);
    set('l-reb', (onRebate + toRebate) > 0 ? '− ' + fmt(onRebate + toRebate) : T.none);
  }

  /* wire up.

     Two instrumentation notes, because this page is an awkward shape to measure.

     bind() calls fn() once at load so each panel shows a result immediately, and
     every field ships pre-filled. That load-time call is not interaction. If it
     were counted, calculator_started would simply equal page views and tell you
     nothing — so only a real input/change event arms anything below.

     And there is no Calculate button here, so "completed" has to be defined
     rather than observed: the moment someone stops changing values. A second and
     a half of quiet after at least one edit, with a usable input still in place.
     Each calculator reports started and completed at most once per page view.

     No amounts are sent. Which calculator, and that is all — the numbers on this
     page are a visitor's income and what they can afford, and they stay here. */
  var SETTLE_MS = 1500;

  function bind(ids, fn, name, guardId) {
    var started = false, completed = false, timer = null;

    function onEdit() {
      fn();

      if (!started) {
        started = true;
        if (window.mjTrack) mjTrack('calculator_started', { calculator: name });
      }

      if (completed) return;
      clearTimeout(timer);
      timer = setTimeout(function () {
        /* A cleared field leaves a $0 result that nobody meant. Guard on the
           input that has to be present for the answer to mean anything — not on
           the output, because $0 land transfer tax is a real answer. */
        var output = document.getElementById(guardId[0] + '-out');
        if (!(num(guardId) > 0) || !output || output.textContent === DASH) return;
        completed = true;
        if (window.mjTrack) mjTrack('calculator_completed', { calculator: name });
      }, SETTLE_MS);
    }

    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', onEdit);
        el.addEventListener('change', onEdit);
      }
    });
    fn();   /* load-time render — deliberately untracked */
  }
  /* Each calculator binds independently now — a standalone page carrying
     only one panel (no p-price on the affordability page, say) used to bind
     nothing at all, because all three were gated behind a single shared
     `p-price` check. Found while splitting the calculators onto their own
     URLs, 21 Sep 2026; fixed here since the hub page's behaviour is
     unchanged either way (all three ids still exist there). */
  if (document.getElementById('p-price')) bind(['p-price', 'p-down', 'p-rate', 'p-amort', 'p-freq'], calcPayment, 'payment', 'p-price');
  if (document.getElementById('a-income')) bind(['a-income', 'a-debts', 'a-down', 'a-rate', 'a-amort'], calcAfford, 'affordability', 'a-income');
  if (document.getElementById('l-price')) bind(['l-price', 'l-city', 'l-ftb'], calcLTT, 'land_transfer', 'l-price');
})();
