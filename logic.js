/* Billing and date rules. No screen or storage code here, so it can be tested alone.
   Money is held in paise/cents (whole numbers) to avoid rounding errors. */
(function (root) {
  'use strict';

  var MILK_ML = 500;

  function pad(n) { return String(n).padStart(2, '0'); }

  // Dates are the phone's local date, written YYYY-MM-DD.
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseKey(k) { var p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2] || 1, 12); }
  function addDays(k, n) { var d = parseKey(k); d.setDate(d.getDate() + n); return dateKey(d); }
  function monthOf(k) { return k.slice(0, 7); }
  function addMonths(m, n) { var d = parseKey(m + '-01'); d.setMonth(d.getMonth() + n); return monthOf(dateKey(d)); }
  function daysInMonth(m) { var p = m.split('-').map(Number); return new Date(p[0], p[1], 0).getDate(); }
  function daysBetween(a, b) { return Math.round((parseKey(b) - parseKey(a)) / 86400000); }

  function emptyState() {
    return { version: 1, settings: null, orders: {}, payments: [], lastBackup: null, firstUse: null };
  }

  function amountOf(o) { return o.milk * o.milkPrice + o.curd * o.curdPrice; }

  // One order per delivery date. Replacing keeps the prices from when it was first placed.
  function placeOrder(state, date, items, source) {
    var old = state.orders[date];
    var s = state.settings;
    var order = {
      date: date,
      milk: items.milk,
      curd: items.curd,
      milkPrice: items.milkPrice != null ? items.milkPrice : old ? old.milkPrice : s.milkPrice,
      curdPrice: items.curdPrice != null ? items.curdPrice : old ? old.curdPrice : s.curdPrice,
      curdGrams: old ? old.curdGrams : s.curdGrams,
      source: source || 'whatsapp'
    };
    if (old) {
      order.prev = Object.assign({}, old);
      delete order.prev.prev;
    }
    state.orders[date] = order;
    return order;
  }

  function removeOrder(state, date) { delete state.orders[date]; }

  // "Didn't send": go back to what was there before the last WhatsApp step.
  function undoOrder(state, date) {
    var o = state.orders[date];
    if (!o) return;
    if (o.prev) state.orders[date] = o.prev;
    else delete state.orders[date];
  }

  function ordersIn(state, month, today) {
    return Object.keys(state.orders).sort()
      .filter(function (k) { return monthOf(k) === month && k <= today; })
      .map(function (k) { return state.orders[k]; });
  }

  function billedUpTo(state, month, today) {
    return Object.keys(state.orders).reduce(function (sum, k) {
      return monthOf(k) <= month && k <= today ? sum + amountOf(state.orders[k]) : sum;
    }, 0);
  }

  function paidWhere(state, test) {
    return state.payments.reduce(function (sum, p) { return test(p.month) ? sum + p.amount : sum; }, 0);
  }

  function monthSummary(state, month, today) {
    var t = { milk: 0, curd: 0, curdGrams: 0, bill: 0 };
    ordersIn(state, month, today).forEach(function (o) {
      t.milk += o.milk;
      t.curd += o.curd;
      t.curdGrams += o.curd * o.curdGrams;
      t.bill += amountOf(o);
    });
    var before = addMonths(month, -1);
    t.litres = t.milk * MILK_ML / 1000;
    t.kg = t.curdGrams / 1000;
    t.previous = billedUpTo(state, before, today) - paidWhere(state, function (m) { return m <= before; });
    t.paid = paidWhere(state, function (m) { return m === month; });
    t.balance = t.previous + t.bill - t.paid;
    return t;
  }

  // What "Mark fully paid" should record: never more than is still owed overall.
  function amountToSettle(state, month, today) {
    var all = billedUpTo(state, '9999-12', today) - paidWhere(state, function () { return true; });
    return Math.max(0, Math.min(monthSummary(state, month, today).balance, all));
  }

  // Past days (not today) with nothing ordered, counted from when the app was first used.
  function daysWithoutOrder(state, month, today) {
    var starts = Object.keys(state.orders);
    if (state.firstUse) starts.push(state.firstUse);
    if (!starts.length) return [];
    var start = starts.sort()[0];
    var out = [];
    for (var d = 1; d <= daysInMonth(month); d++) {
      var k = month + '-' + pad(d);
      if (k >= start && k < today && !state.orders[k]) out.push(k);
    }
    return out;
  }

  function parseMoney(text) {
    var t = String(text).trim();
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
    return Math.round(Number(t) * 100);
  }

  function money(paise, currency) {
    var abs = Math.abs(paise);
    var text = abs % 100 === 0 ? String(abs / 100) : (abs / 100).toFixed(2);
    return (paise < 0 ? '-' : '') + currency + text;
  }

  // WhatsApp needs the full number with country code, digits only.
  function parsePhone(text) {
    var t = String(text).replace(/[\s\-().]/g, '');
    return /^\+[1-9]\d{7,14}$/.test(t) ? t : null;
  }

  function longDate(k) {
    return parseKey(k).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  function itemText(o, grams) {
    var parts = [];
    if (o.milk) parts.push(o.milk + ' x 500 ml full cream milk');
    if (o.curd) parts.push(o.curd + ' x curd (' + grams + ' g)');
    return parts.join(' and ');
  }

  function packs(n) { return n + (n === 1 ? ' pack' : ' packs'); }

  // kind: 'new', 'change' or 'cancel'
  function message(kind, settings, date, items, today) {
    var when = (date === today ? 'today, ' : date === addDays(today, 1) ? 'tomorrow, ' : '') + longDate(date);
    var hello = 'Hello' + (settings.supplier ? ' ' + settings.supplier : '') + ', ';
    if (kind === 'cancel') return hello + 'please cancel my order for ' + when + '. Thank you.';
    var lead = kind === 'change' ? 'please change my order for ' + when + ' to: ' : 'my order for ' + when + ': ';
    return hello + lead + itemText(items, settings.curdGrams) + '. Thank you.';
  }

  function whatsappUrl(phone, text) {
    return 'https://wa.me/' + phone.replace(/\D/g, '') + '?text=' + encodeURIComponent(text);
  }

  function monthName(m) {
    return parseKey(m + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  }

  function billText(state, month, today) {
    var c = state.settings.currency;
    var t = monthSummary(state, month, today);
    var curdDays = ordersIn(state, month, today).filter(function (o) { return o.curd; })
      .map(function (o) { return Number(o.date.slice(8)) + (o.curd > 1 ? ' (x' + o.curd + ')' : ''); });
    var missed = daysWithoutOrder(state, month, today).map(function (k) { return Number(k.slice(8)); });
    return [
      'Milk and curd bill - ' + monthName(month) + (month === monthOf(today) ? ' (so far)' : ''),
      'Milk: ' + packs(t.milk) + ' (' + t.litres + ' L)',
      'Curd: ' + packs(t.curd) + ' (' + t.kg + ' kg)',
      'Curd dates: ' + (curdDays.join(', ') || 'none'),
      'Dates with no order: ' + (missed.join(', ') || 'none'),
      'Month bill: ' + money(t.bill, c),
      'Previous balance: ' + money(t.previous, c),
      'Paid: ' + money(t.paid, c),
      (t.balance < 0 ? 'Credit: ' + money(-t.balance, c) : 'Balance due: ' + money(t.balance, c))
    ].join('\n');
  }

  function csv(state, month, today) {
    var rows = [['Date', 'Status', 'Milk packs', 'Milk litres', 'Curd packs', 'Curd grams', 'Milk price', 'Curd price', 'Amount']];
    var missed = daysWithoutOrder(state, month, today);
    for (var d = 1; d <= daysInMonth(month); d++) {
      var k = month + '-' + pad(d);
      var o = state.orders[k];
      if (o && k <= today) {
        rows.push([k, 'Ordered', o.milk, o.milk * MILK_ML / 1000, o.curd, o.curd * o.curdGrams,
          o.milkPrice / 100, o.curdPrice / 100, amountOf(o) / 100]);
      } else if (missed.indexOf(k) >= 0) {
        rows.push([k, 'No order', 0, 0, 0, 0, '', '', 0]);
      }
    }
    return rows.map(function (r) { return r.join(','); }).join('\r\n') + '\r\n';
  }

  // Checks a backup file and rebuilds it from known fields only. Throws if it is not valid.
  function readBackup(text) {
    var bad = function () { throw new Error('This is not a valid Milk & Curd backup file.'); };
    var raw;
    try { raw = JSON.parse(text); } catch (e) { bad(); }
    if (!raw || raw.version !== 1 || !raw.settings || typeof raw.orders !== 'object' || !raw.orders || !Array.isArray(raw.payments)) bad();
    var whole = function (n) { if (!Number.isInteger(n) || n < 0) bad(); return n; };
    var day = function (k) { if (typeof k !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(k) || dateKey(parseKey(k)) !== k) bad(); return k; };
    var s = raw.settings;
    var state = emptyState();
    state.settings = {
      supplier: String(s.supplier || ''), phone: parsePhone(s.phone) || bad(),
      milkPrice: whole(s.milkPrice), curdPrice: whole(s.curdPrice), curdGrams: whole(s.curdGrams),
      currency: String(s.currency || '₹').slice(0, 4), usualMilk: whole(s.usualMilk)
    };
    var order = function (o, k) {
      if (!o) bad();
      return {
        date: k, milk: whole(o.milk), curd: whole(o.curd), milkPrice: whole(o.milkPrice),
        curdPrice: whole(o.curdPrice), curdGrams: whole(o.curdGrams),
        source: o.source === 'manual' ? 'manual' : 'whatsapp'
      };
    };
    Object.keys(raw.orders).forEach(function (k) { state.orders[day(k)] = order(raw.orders[k], k); });
    state.payments = raw.payments.map(function (p) {
      if (!p || !/^\d{4}-\d{2}$/.test(p.month)) bad();
      return { id: String(p.id), month: p.month, date: day(p.date), amount: whole(p.amount) };
    });
    state.firstUse = raw.firstUse ? day(raw.firstUse) : null;
    state.lastBackup = raw.lastBackup ? day(raw.lastBackup) : null;
    return state;
  }

  function backupDue(state, today) {
    if (!Object.keys(state.orders).length) return false;
    var since = state.lastBackup || state.firstUse;
    return !!since && daysBetween(since, today) >= 30;
  }

  root.MC = {
    dateKey: dateKey, parseKey: parseKey, addDays: addDays, monthOf: monthOf, addMonths: addMonths,
    daysInMonth: daysInMonth, pad: pad, emptyState: emptyState, amountOf: amountOf,
    placeOrder: placeOrder, removeOrder: removeOrder, undoOrder: undoOrder,
    monthSummary: monthSummary, amountToSettle: amountToSettle, daysWithoutOrder: daysWithoutOrder,
    packs: packs, parseMoney: parseMoney, money: money, parsePhone: parsePhone, longDate: longDate, monthName: monthName,
    message: message, whatsappUrl: whatsappUrl, billText: billText, csv: csv,
    readBackup: readBackup, backupDue: backupDue
  };
})(window);
