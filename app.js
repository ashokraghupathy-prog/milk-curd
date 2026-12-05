(function () {
  'use strict';

  var state;
  var tab = 'today';
  var dayChoice = 'today';
  var draft = null;          // order being prepared on the Today screen
  var viewMonth = null;
  var screen = document.getElementById('screen');
  var tabs = document.getElementById('tabs');
  var sheet = document.getElementById('sheet');

  /* ---------- storage (on this phone only) ---------- */

  var dbPromise;
  function openDb() {
    if (!dbPromise) dbPromise = new Promise(function (resolve, reject) {
      var req = indexedDB.open('milk-curd', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbPromise;
  }
  function load() {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var req = db.transaction('kv').objectStore('kv').get('state');
        req.onsuccess = function () { resolve(req.result || MC.emptyState()); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }
  function save() {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(state, 'state');
        tx.oncomplete = resolve;
        tx.onerror = tx.onabort = function () { reject(tx.error); };
      });
    }).catch(function (e) {
      toast('Could not save on this phone. Please make a backup.');
      throw e;
    });
  }

  /* ---------- small helpers ---------- */

  function today() { return MC.dateKey(new Date()); }
  function cur(paise) { return MC.money(paise, state.settings.currency); }
  function esc(v) {
    return String(v).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
  }
  function el(id) { return document.getElementById(id); }
  function on(root, selector, fn) {
    root.querySelectorAll(selector).forEach(function (node) { node.addEventListener('click', function (e) { fn(node, e); }); });
  }
  var toastTimer;
  function toast(text) {
    var t = el('toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 3500);
  }
  function openSheet(html) {
    sheet.innerHTML = html;
    on(sheet, '[data-close]', function () { sheet.close(); });
    if (!sheet.open) sheet.showModal();
  }
  function confirmSheet(title, body, yes, action) {
    openSheet('<h2>' + esc(title) + '</h2><p>' + esc(body) + '</p>' +
      '<button class="primary" id="yes">' + esc(yes) + '</button><button class="plain" data-close>Go back</button>');
    el('yes').onclick = function () { sheet.close(); action(); };
  }
  function stepper(name, value, label) {
    return '<div class="stepper"><button data-step="' + name + '" data-by="-1" aria-label="Less ' + label + '">−</button>' +
      '<output aria-label="' + label + ' packs">' + value + '</output>' +
      '<button data-step="' + name + '" data-by="1" aria-label="More ' + label + '">+</button></div>';
  }

  /* ---------- navigation ---------- */

  function render() {
    if (!state.settings) { tabs.hidden = true; renderSettings(true); return; }
    tabs.hidden = false;
    tabs.querySelectorAll('button').forEach(function (b) {
      if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    if (tab === 'today') renderToday();
    else if (tab === 'month') renderMonth();
    else renderSettings(false);
  }

  /* ---------- Today ---------- */

  function targetDate() { return dayChoice === 'today' ? today() : MC.addDays(today(), 1); }

  function renderToday() {
    var now = today();
    var date = targetDate();
    var order = state.orders[date];
    if (!draft || draft.date !== date) {
      draft = { date: date, milk: order ? order.milk : state.settings.usualMilk, curd: order ? order.curd : 0 };
    }
    var milkPrice = order ? order.milkPrice : state.settings.milkPrice;
    var curdPrice = order ? order.curdPrice : state.settings.curdPrice;
    var changed = !!order && (order.milk !== draft.milk || order.curd !== draft.curd);
    var empty = draft.milk + draft.curd === 0;
    var month = MC.monthSummary(state, MC.monthOf(now), now);

    var status;
    if (order) {
      status = '<div class="card"><h2>✓ Ordered for ' + dayChoice + '</h2><p>' + order.milk + ' milk, ' + order.curd + ' curd · ' + cur(MC.amountOf(order)) + '</p>' +
        '<button id="cancel">Cancel this order</button>' +
        '<button class="plain" id="undo">' + (order.source === 'manual' ? 'Remove this record' : 'Didn’t send – remove') + '</button></div>';
    } else {
      status = '<div class="notice"><strong>No order yet for ' + dayChoice + '.</strong></div>';
    }

    screen.innerHTML =
      '<h1>Milk &amp; Curd</h1><p class="soft">' + esc(MC.longDate(now)) + '</p>' +
      (MC.backupDue(state, now) ? '<div class="notice">No backup for 30 days or more.<button id="gobackup">Back up now</button></div>' : '') +
      '<div class="choice" role="group" aria-label="Delivery day">' +
      '<button data-day="today" aria-pressed="' + (dayChoice === 'today') + '">Today</button>' +
      '<button data-day="tomorrow" aria-pressed="' + (dayChoice === 'tomorrow') + '">Tomorrow</button></div>' +
      status +
      '<div class="card"><h2>' + (order ? 'Change the order' : 'Your order') + '</h2><p class="soft">Delivery ' + esc(MC.longDate(date)) + '</p>' +
      '<div class="row item"><div>Milk<br><span class="hint">500 ml full cream · ' + cur(milkPrice) + '</span></div>' + stepper('milk', draft.milk, 'milk') + '</div>' +
      '<div class="row item"><div>Curd<br><span class="hint">' + state.settings.curdGrams + ' g · ' + cur(curdPrice) + '</span></div>' +
      (draft.curd ? stepper('curd', draft.curd, 'curd') : '<button class="add" id="addcurd">+ Add curd</button>') + '</div>' +
      '<div class="row"><span>Order total</span><span class="total">' + cur(draft.milk * milkPrice + draft.curd * curdPrice) + '</span></div>' +
      (empty ? '<p class="error">Add milk or curd to order.</p>' :
        '<button class="primary big" id="order">' + (!order ? 'Order on WhatsApp' : changed ? 'Update on WhatsApp' : 'Send again on WhatsApp') + '</button>') +
      '</div>' +
      '<div class="card"><div class="row"><span>This month so far</span><span class="total">' + cur(month.bill) + '</span></div>' +
      '<p class="soft">' + 'Milk: ' + MC.packs(month.milk) + ' (' + month.litres + ' L) · ' + month.curd + ' curd</p></div>';

    on(screen, '[data-day]', function (b) { dayChoice = b.dataset.day; draft = null; render(); });
    on(screen, '[data-step]', function (b) {
      var k = b.dataset.step;
      draft[k] = Math.max(0, Math.min(20, draft[k] + Number(b.dataset.by)));
      render();
    });
    on(screen, '#addcurd', function () { draft.curd = 1; render(); });
    on(screen, '#gobackup', function () { tab = 'settings'; render(); });
    on(screen, '#order', function () {
      var items = { milk: draft.milk, curd: draft.curd };
      var kind = changed ? 'change' : 'new';
      previewMessage(MC.message(kind, state.settings, date, items, today()), function () {
        if (!order || changed) MC.placeOrder(state, date, items, 'whatsapp');
      });
    });
    on(screen, '#cancel', function () {
      previewMessage(MC.message('cancel', state.settings, date, null, today()), function () { MC.removeOrder(state, date); });
    });
    on(screen, '#undo', function () {
      confirmSheet('Remove this?', order.prev ? 'The order goes back to what it was before the last change.' : 'This day will have no order and no charge. No message is sent.', 'Remove', function () {
        MC.undoOrder(state, date);
        draft = null;
        save().then(render);
      });
    });
  }

  // The app only opens WhatsApp. The person taps Send there.
  function previewMessage(text, record) {
    openSheet('<h2>Check your message</h2><div class="message">' + esc(text) + '</div>' +
      '<p class="soft">WhatsApp opens next. Tap Send there.</p>' +
      '<a class="button primary big" id="wa" target="_blank" rel="noopener" href="' + esc(MC.whatsappUrl(state.settings.phone, text)) + '">Continue to WhatsApp</a>' +
      '<button class="plain" data-close>Go back</button>');
    el('wa').addEventListener('click', function () {
      record();
      draft = null;
      save().then(render);
      setTimeout(function () { sheet.close(); }, 0);
    });
  }

  /* ---------- Month ---------- */

  function renderMonth() {
    var now = today();
    var m = viewMonth || MC.monthOf(now);
    var t = MC.monthSummary(state, m, now);
    var cells = '';
    ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].forEach(function (d) { cells += '<span>' + d + '</span>'; });
    var offset = (MC.parseKey(m + '-01').getDay() + 6) % 7;
    for (var i = 0; i < offset; i++) cells += '<span></span>';
    for (var d = 1; d <= MC.daysInMonth(m); d++) {
      var k = m + '-' + MC.pad(d);
      var o = state.orders[k];
      var cls = o ? (o.curd ? 'curd' : 'milk') : k <= now ? 'none' : 'off';
      var say = o ? o.milk + ' milk, ' + o.curd + ' curd' : k <= now ? 'no order' : 'future';
      if (o && k > now) { cls += ' upcoming'; say += ', upcoming'; }
      if (k === now) cls += ' today';
      cells += '<button class="' + cls + '" data-date="' + k + '" aria-label="' + esc(MC.longDate(k) + ': ' + say) + '">' + d + '</button>';
    }
    var payments = state.payments.filter(function (p) { return p.month === m; });

    screen.innerHTML =
      '<div class="monthnav"><button id="prev" aria-label="Previous month">‹</button><h1>' + esc(MC.monthName(m)) + '</h1>' +
      '<button id="next" aria-label="Next month">›</button></div>' +
      '<div class="card">' +
      row('Milk', MC.packs(t.milk) + ' · ' + t.litres + ' L') +
      row('Curd', MC.packs(t.curd) + ' · ' + t.kg + ' kg') +
      row('Month bill', '<span class="total">' + cur(t.bill) + '</span>') +
      row(t.previous < 0 ? 'Earlier credit' : 'Earlier unpaid', cur(Math.abs(t.previous))) +
      row('Paid', cur(t.paid)) +
      row(t.balance < 0 ? 'Credit' : 'Balance due', '<span class="total">' + cur(Math.abs(t.balance)) + '</span>') +
      '</div>' +
      '<div class="card calcard"><div class="cal">' + cells + '</div>' +
      '<div class="key"><span><i class="milk"></i>Milk only</span><span><i class="curd"></i>With curd</span><span><i class="none"></i>No order</span></div>' +
      '<p class="soft" style="margin-top:8px">Tap a day to view or correct it.</p></div>' +
      '<div class="card"><h2>Payments</h2>' +
      (payments.length ? payments.map(function (p) {
        return '<div class="row"><span>' + cur(p.amount) + ' <span class="hint">on ' + esc(MC.longDate(p.date)) + '</span></span>' +
          '<button class="plain" style="width:auto;margin:0" data-del="' + esc(p.id) + '">Remove</button></div>';
      }).join('') : '<p class="soft">No payments recorded for this month.</p>') +
      '<button class="primary" id="pay">Record payment</button><button id="full">Mark fully paid</button></div>' +
      '<div class="card"><h2>Bill</h2><button id="share">Share bill</button><button id="csv">Download day-by-day file (CSV)</button></div>';

    on(screen, '#prev', function () { viewMonth = MC.addMonths(m, -1); render(); });
    on(screen, '#next', function () { viewMonth = MC.addMonths(m, 1); render(); });
    on(screen, '[data-date]', function (b) { openDay(b.dataset.date); });
    on(screen, '#pay', function () { paymentSheet(m); });
    on(screen, '#full', function () {
      var due = MC.amountToSettle(state, m, today());
      if (!due) { toast('Nothing is due for this month.'); return; }
      confirmSheet('Mark fully paid?', 'This records a payment of ' + cur(due) + ' for ' + MC.monthName(m) + '.', 'Record ' + cur(due), function () { addPayment(m, due); });
    });
    on(screen, '[data-del]', function (b) {
      confirmSheet('Remove payment?', 'The balance will go back up.', 'Remove payment', function () {
        state.payments = state.payments.filter(function (p) { return p.id !== b.dataset.del; });
        save().then(render);
      });
    });
    on(screen, '#share', function () { shareBill(MC.billText(state, m, today())); });
    on(screen, '#csv', function () { sendFile('milk-curd-' + m + '.csv', 'text/csv', MC.csv(state, m, today())); });
  }

  function row(label, value) { return '<div class="row"><span>' + label + '</span><span>' + value + '</span></div>'; }

  function addPayment(month, amount) {
    state.payments.push({ id: String(Date.now()) + Math.random().toString(36).slice(2, 6), month: month, date: today(), amount: amount });
    save().then(function () { render(); toast('Payment recorded'); });
  }

  function paymentSheet(month) {
    openSheet('<h2>Payment for ' + esc(MC.monthName(month)) + '</h2>' +
      '<label>Amount paid (' + esc(state.settings.currency) + ')<input id="amount" inputmode="decimal" autocomplete="off"></label>' +
      '<p class="error" id="err" hidden>Enter an amount above zero, such as 500.</p>' +
      '<button class="primary" id="savepay">Save payment</button><button class="plain" data-close>Go back</button>');
    el('savepay').onclick = function () {
      var amount = MC.parseMoney(el('amount').value);
      if (!amount) { el('err').hidden = false; return; }
      sheet.close();
      addPayment(month, amount);
    };
  }

  function openDay(date) {
    var now = today();
    var o = state.orders[date];
    if (date > now) {
      openSheet('<h2>' + esc(MC.longDate(date)) + '</h2><p>' +
        (o ? 'Upcoming order: ' + o.milk + ' milk, ' + o.curd + ' curd. Change it on the Today tab.' : 'Orders can be placed for today or tomorrow on the Today tab.') +
        '</p><button class="primary" data-close>OK</button>');
      return;
    }
    var e = { milk: o ? o.milk : state.settings.usualMilk, curd: o ? o.curd : 0 };
    var milkPrice = (o ? o.milkPrice : state.settings.milkPrice) / 100;
    var curdPrice = (o ? o.curdPrice : state.settings.curdPrice) / 100;
    function draw() {
      openSheet('<h2>' + esc(MC.longDate(date)) + '</h2><p class="soft">' + (o ? 'Recorded order.' : 'No order recorded.') + ' Corrections here send no message.</p>' +
        '<div class="row item"><span>Milk packs</span>' + stepper('milk', e.milk, 'milk') + '</div>' +
        '<div class="row item"><span>Curd packs</span>' + stepper('curd', e.curd, 'curd') + '</div>' +
        '<label>Milk price per pack<input id="mp" inputmode="decimal" value="' + milkPrice + '"></label>' +
        '<label>Curd price per pack<input id="cp" inputmode="decimal" value="' + curdPrice + '"></label>' +
        '<p class="error" id="err" hidden></p>' +
        '<button class="primary" id="saveday">Save this day</button>' +
        (o ? '<button id="removeday">Remove order for this day</button>' : '') +
        '<button class="plain" data-close>Go back</button>');
      on(sheet, '[data-step]', function (b) {
        milkPrice = el('mp').value; curdPrice = el('cp').value;
        var k = b.dataset.step;
        e[k] = Math.max(0, Math.min(20, e[k] + Number(b.dataset.by)));
        draw();
      });
      el('mp').value = milkPrice; el('cp').value = curdPrice;
      el('saveday').onclick = function () {
        var mp = MC.parseMoney(el('mp').value), cp = MC.parseMoney(el('cp').value);
        var problem = mp === null || cp === null ? 'Enter both prices as numbers.' : e.milk + e.curd === 0 ? 'Add milk or curd, or remove the order.' : '';
        if (problem) { el('err').textContent = problem; el('err').hidden = false; return; }
        MC.placeOrder(state, date, { milk: e.milk, curd: e.curd, milkPrice: mp, curdPrice: cp }, 'manual');
        delete state.orders[date].prev;
        draft = null;
        sheet.close();
        save().then(function () { render(); toast('Day saved'); });
      };
      if (o) el('removeday').onclick = function () {
        confirmSheet('Remove this order?', 'This day will have no charge.', 'Remove order', function () {
          MC.removeOrder(state, date);
          draft = null;
          save().then(render);
        });
      };
    }
    draw();
  }

  /* ---------- sharing and files ---------- */

  function shareBill(text) {
    openSheet('<h2>Share bill</h2><div class="message">' + esc(text) + '</div>' +
      (navigator.share ? '<button class="primary" id="sys">Share…</button>' : '') +
      '<a class="button" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(text) + '">Share on WhatsApp</a>' +
      '<button class="plain" data-close>Close</button>');
    if (navigator.share) el('sys').onclick = function () {
      navigator.share({ text: text }).catch(function (e) { if (e.name !== 'AbortError') toast('Sharing did not work. Try WhatsApp.'); });
    };
  }

  // Resolves true if the file was handed over, false if the person cancelled.
  function sendFile(name, type, content) {
    var file = new File([content], name, { type: type });
    var touch = navigator.maxTouchPoints > 0;
    if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file] }).then(function () { return true; }, function (e) {
        if (e.name !== 'AbortError') toast('Could not share the file.');
        return false;
      });
    }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
    return Promise.resolve(true);
  }

  function backup() {
    var copy = Object.assign({}, state, { lastBackup: today() });
    sendFile('milk-curd-backup-' + today() + '.json', 'application/json', JSON.stringify(copy)).then(function (done) {
      if (!done) return;
      state.lastBackup = today();
      save().then(function () { render(); toast('Backup file created'); });
    });
  }

  function restore(file) {
    file.text().then(function (text) {
      var next = MC.readBackup(text);
      var n = Object.keys(next.orders).length;
      confirmSheet('Replace all data?', 'The backup has ' + n + ' orders and ' + next.payments.length + ' payments. Everything now in the app will be overwritten.', 'Replace with backup', function () {
        state = next;
        draft = null;
        save().then(function () { tab = 'today'; render(); toast('Backup restored'); });
      });
    }).catch(function (e) {
      openSheet('<h2>Could not restore</h2><p>' + esc(e.message) + '</p><button class="primary" data-close>OK</button>');
    });
  }

  /* ---------- Settings and first launch ---------- */

  function renderSettings(first) {
    var s = state.settings || { supplier: '', phone: '', milkPrice: null, curdPrice: null, curdGrams: 450, currency: '₹', usualMilk: 1 };
    function field(id, label, value, attrs, hint) {
      return '<label for="' + id + '">' + label + (hint ? '<br><span class="hint">' + hint + '</span>' : '') + '</label>' +
        '<input id="' + id + '" value="' + esc(value) + '" ' + attrs + '>';
    }
    screen.innerHTML =
      '<h1>' + (first ? 'Welcome' : 'Settings') + '</h1>' +
      (first ? '<p class="soft">A few details, then you can place your first order.</p>' : '') +
      '<form class="card" id="form" novalidate>' +
      field('supplier', 'Supplier name', s.supplier, 'autocomplete="off"') +
      field('phone', 'Supplier WhatsApp number', s.phone, 'type="tel" autocomplete="off"', 'Start with + and the country code, for example +91 for India.') +
      field('milkPrice', 'Price of one 500 ml milk pack', s.milkPrice === null ? '' : s.milkPrice / 100, 'inputmode="decimal"') +
      field('curdPrice', 'Price of one curd pack', s.curdPrice === null ? '' : s.curdPrice / 100, 'inputmode="decimal"') +
      field('curdGrams', 'Curd pack size in grams', s.curdGrams, 'inputmode="numeric"') +
      field('usualMilk', 'Usual milk packs a day', s.usualMilk, 'inputmode="numeric"') +
      field('currency', 'Currency symbol', s.currency, 'maxlength="4"') +
      '<p class="error" id="err" role="alert" hidden></p>' +
      '<button class="primary big" type="submit">' + (first ? 'Start ordering' : 'Save settings') + '</button>' +
      (first ? '' : '<p class="hint" style="margin-top:8px">New prices apply to new orders only.</p>') +
      '</form>' +
      '<div class="card"><h2>' + (first ? 'Moving from another phone?' : 'Backup') + '</h2>' +
      (first ? '' : '<p class="soft">Last backup: ' + (state.lastBackup ? esc(MC.longDate(state.lastBackup)) : 'never') + '. Save the file in Files or iCloud Drive.</p><button id="backup">Back up data</button>') +
      '<button id="pick">Restore from a backup</button><input type="file" id="file" accept=".json,application/json" hidden></div>';

    el('form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = function (id) { return el(id).value.trim(); };
      var phone = MC.parsePhone(v('phone'));
      var mp = MC.parseMoney(v('milkPrice')), cp = MC.parseMoney(v('curdPrice'));
      var grams = Number(v('curdGrams')), usual = Number(v('usualMilk'));
      var problem =
        !phone ? 'Enter the WhatsApp number starting with + and the country code.' :
        !mp ? 'Enter the price of one milk pack.' :
        !cp ? 'Enter the price of one curd pack.' :
        !(Number.isInteger(grams) && grams >= 50 && grams <= 5000) ? 'Enter the curd pack size in grams, such as 450.' :
        !(Number.isInteger(usual) && usual >= 0 && usual <= 20) ? 'Enter usual milk packs from 0 to 20.' : '';
      if (problem) { el('err').textContent = problem; el('err').hidden = false; return; }
      state.settings = { supplier: v('supplier'), phone: phone, milkPrice: mp, curdPrice: cp, curdGrams: grams, currency: v('currency') || '₹', usualMilk: usual };
      if (!state.firstUse) state.firstUse = today();
      draft = null;
      save().then(function () {
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
        if (first) tab = 'today';
        render();
        window.scrollTo(0, 0);
        toast('Saved');
      });
    });
    on(screen, '#backup', backup);
    on(screen, '#pick', function () { el('file').click(); });
    el('file').addEventListener('change', function () { if (this.files[0]) restore(this.files[0]); this.value = ''; });
  }

  /* ---------- start ---------- */

  on(tabs, '[data-tab]', function (b) { tab = b.dataset.tab; viewMonth = null; draft = null; render(); window.scrollTo(0, 0); });

  var shownDay = today();
  document.addEventListener('visibilitychange', function () {
    // A new day while the app sat in the background: start fresh.
    if (!document.hidden && state && today() !== shownDay) {
      shownDay = today(); dayChoice = 'today'; draft = null; viewMonth = null;
      if (sheet.open) sheet.close();
      render();
    }
  });

  load().then(function (s) { state = s; render(); }).catch(function () {
    screen.innerHTML = '<h1>Milk &amp; Curd</h1><div class="notice">The app could not read its saved data. Close it and open it again. Private Browsing does not work.</div>';
  });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {
    console.warn('Offline copy could not be set up in this browser.');
  });
})();
