/* Nexora Platform Studio: pick a business type + modules, preview a working platform live, export it as a standalone HTML app. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  if (!$('stPrev') || typeof NxApp !== 'function') return;
  var MODS = { bookings: ['📅', 'الحجوزات'], customers: ['👥', 'العملاء'], inventory: ['📦', 'المخزون'], beneficiaries: ['🤲', 'المستفيدون'], donations: ['💝', 'التبرعات'], expenses: ['🧾', 'المصروفات'], patients: ['🏥', 'المرضى والمواعيد'], orders: ['🛒', 'الطلبات'], tasks: ['✅', 'المهام'], staff: ['🧑‍💼', 'الموظفون'], volunteers: ['🙌', 'المتطوعون'] };
  var TYPES = {
    hotel: { i: '🏨', n: 'فندق / ضيافة', name: 'فندقي', mods: [['bookings', 'الحجوزات'], ['customers', 'النزلاء'], ['inventory'], ['tasks', 'التشغيل اليومي'], ['staff'], ['expenses']] },
    hospital: { i: '🏥', n: 'مستشفى / عيادة', name: 'مستشفاي', mods: [['patients'], ['inventory', 'الأدوية والمستلزمات'], ['staff', 'الكوادر'], ['donations', 'تبرعات المستشفى'], ['tasks'], ['expenses']] },
    charity: { i: '🤲', n: 'جمعية خيرية', name: 'جمعيتي', mods: [['beneficiaries'], ['donations'], ['volunteers'], ['inventory', 'المخازن والعينيات'], ['expenses'], ['tasks']] },
    store: { i: '🛍️', n: 'متجر / تجارة', name: 'متجري', mods: [['orders'], ['inventory'], ['customers'], ['expenses'], ['staff']] },
    school: { i: '🏫', n: 'مدرسة / أكاديمية', name: 'مدرستي', mods: [['customers', 'الطلاب'], ['staff', 'المعلمون'], ['bookings', 'الحصص والمواعيد'], ['tasks'], ['expenses']] },
    custom: { i: '🧩', n: 'نشاط آخر (ابنِ بنفسك)', name: 'منصتي', mods: [['customers'], ['tasks'], ['expenses']] }
  };
  var cfg = { id: 'studio-store', name: 'متجري', icon: '🛍️', color: '#0a5cff', type: 'store', modules: [] };
  try { var sv = JSON.parse(localStorage.getItem('nx-studio') || 'null'); if (sv && sv.type && TYPES[sv.type]) cfg = sv; } catch (e) {}
  var app = null, cloud = { org: null, orgs: [], msg: '' };
  function setType(t, keep) {
    cfg.type = t; cfg.id = 'studio-' + t;
    if (!keep) { cfg.name = TYPES[t].name; cfg.icon = TYPES[t].i; cfg.modules = TYPES[t].mods.map(function (m) { return { key: m[0], label: m[1] || '' }; }); }
  }
  var qt = new URLSearchParams(location.search).get('type'); if (qt && TYPES[qt]) setType(qt);
  if (!cfg.modules.length) setType(cfg.type);
  function save() { try { localStorage.setItem('nx-studio', JSON.stringify(cfg)); } catch (e) {} }
  function has(k) { return cfg.modules.some(function (m) { return m.key === k; }); }
  function draw() {
    var c = cfg;
    if (cloud.org && window.NXdb) c = Object.assign({}, cfg, { id: 'cloud-' + cloud.org.id, name: cloud.org.name, store: NXdb.store(cloud.org.id) });
    app = NxApp($('stPrev'), c); save();
  }
  /* ---------- cloud (database) panel ---------- */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cmsg(m, bad) { cloud.msg = m ? '<p class="st-cmsg' + (bad ? ' bad' : '') + '">' + esc(m) + '</p>' : ''; cloudUI(); }
  function cloudUI() {
    var b = $('stCloudBody'); if (!b) return;
    if (!window.NXdb || !NXdb.configured()) { b.innerHTML = '<p class="st-note">قاعدة البيانات غير مفعّلة بعد. أضف إعدادات Supabase في ملف config.js (الخطوات في DATABASE.md) لتفعيل الحفظ السحابي والحسابات.</p>'; return; }
    var u = NXdb.user();
    if (!u) {
      b.innerHTML = '<div class="st-id" style="grid-template-columns:1fr 1fr"><label>البريد الإلكتروني<input class="input" id="cEmail" type="email" autocomplete="email" dir="ltr"></label><label>كلمة المرور<input class="input" id="cPass" type="password" autocomplete="current-password" dir="ltr"></label></div><div class="st-actions" style="grid-template-columns:1fr 1fr"><button class="btn btn-primary" data-c="in" type="button">دخول</button><button class="btn btn-outline" data-c="up" type="button">حساب جديد</button></div>' + cloud.msg;
      return;
    }
    b.innerHTML = '<p>مسجّل باسم: <b dir="ltr">' + esc(u.email || '') + '</b> <button class="btn btn-outline btn-sm" data-c="out" type="button">خروج</button></p>' +
      (cloud.org ? '<p class="st-ok">☁️ تعمل الآن على: <b>' + esc(cloud.org.name) + '</b></p><label class="st-chk"><input type="checkbox" id="cPub"' + (cloud.org.is_public ? ' checked' : '') + '> لوحة شفافية عامة (تعرض مجاميع فقط)</label>' + (cloud.org.is_public ? '<p><a href="transparency.html?org=' + encodeURIComponent(cloud.org.id) + '" target="_blank" rel="noopener">رابط لوحة الشفافية ←</a></p>' : '') + '<button class="btn btn-outline" data-c="local" type="button">العودة للوضع المحلي</button>' :
        '<div class="st-actions"><button class="btn btn-gradient" data-c="create" type="button">إنشاء منصة سحابية من الإعداد الحالي</button></div>' +
        (cloud.orgs.length ? '<label class="st-sel">أو افتح منصة موجودة<select class="input" id="cOrg">' + cloud.orgs.map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.name) + '</option>'; }).join('') + '</select></label><button class="btn btn-outline" data-c="open" type="button">فتح</button>' : '')) + cloud.msg;
  }
  function loadOrgs() { return NXdb.orgs().then(function (o) { cloud.orgs = o; cloudUI(); }, function (e) { cmsg(e.message, true); }); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-c]'); if (!b || !window.NXdb) return;
    var a = b.dataset.c;
    if (a === 'in' || a === 'up') {
      var em = $('cEmail').value.trim(), pw = $('cPass').value;
      if (!em || pw.length < 6) return cmsg('أدخل بريدًا صحيحًا وكلمة مرور من 6 أحرف على الأقل', true);
      cmsg('جارٍ الاتصال...');
      NXdb[a === 'in' ? 'signIn' : 'signUp'](em, pw).then(function (r) { if (r && r.confirm) return cmsg('تم إنشاء الحساب. أكّد بريدك الإلكتروني ثم سجّل الدخول.'); cmsg(''); loadOrgs(); }, function (er) { cmsg(er.message, true); });
    } else if (a === 'out') { NXdb.signOut(); cloud.org = null; cloud.orgs = []; cloudUI(); draw(); }
    else if (a === 'create') {
      cmsg('جارٍ إنشاء المنصة...');
      NXdb.createOrg({ name: cfg.name, type: cfg.type, config: cfg }).then(function (o) { cloud.org = o; cmsg(''); draw(); }, function (er) { cmsg(er.message, true); });
    } else if (a === 'open') { var id = $('cOrg').value; cloud.org = cloud.orgs.filter(function (o) { return o.id === id; })[0] || null; cloudUI(); draw(); }
    else if (a === 'local') { cloud.org = null; cloudUI(); draw(); }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'cPub' && cloud.org) NXdb.setPublic(cloud.org.id, e.target.checked).then(function () { cloud.org.is_public = e.target.checked; cloudUI(); }, function (er) { cmsg(er.message, true); });
  });
  function ui() {
    $('stTypes').innerHTML = Object.keys(TYPES).map(function (k) { return '<button type="button" class="st-type' + (cfg.type === k ? ' on' : '') + '" data-t="' + k + '"><span>' + TYPES[k].i + '</span><b>' + TYPES[k].n + '</b></button>'; }).join('');
    $('stMods').innerHTML = Object.keys(MODS).map(function (k) { return '<label class="st-mod"><input type="checkbox" data-m="' + k + '"' + (has(k) ? ' checked' : '') + '> ' + MODS[k][0] + ' ' + MODS[k][1] + '</label>'; }).join('');
    $('stName').value = cfg.name; $('stIcon').value = cfg.icon; $('stColor').value = cfg.color;
    $('stCount').textContent = cfg.modules.length;
  }
  $('stTypes').addEventListener('click', function (e) { var b = e.target.closest('[data-t]'); if (!b) return; setType(b.dataset.t); ui(); draw(); });
  $('stMods').addEventListener('change', function (e) {
    var k = e.target.dataset.m; if (!k) return;
    if (e.target.checked) { if (!has(k)) cfg.modules.push({ key: k, label: '' }); } else cfg.modules = cfg.modules.filter(function (m) { return m.key !== k; });
    if (!cfg.modules.length) { cfg.modules.push({ key: k, label: '' }); e.target.checked = true; }
    $('stCount').textContent = cfg.modules.length; draw();
  });
  $('stName').addEventListener('input', function () { cfg.name = this.value.slice(0, 40) || 'منصتي'; draw(); });
  $('stIcon').addEventListener('input', function () { cfg.icon = this.value.slice(0, 4) || '🏢'; draw(); });
  $('stColor').addEventListener('input', function () { cfg.color = this.value; draw(); });
  function bump() { try { localStorage.setItem('nx-built', String((+localStorage.getItem('nx-built') || 0) + 1)); } catch (e) {} if (window.NXcircle) window.NXcircle(); }
  $('stExport').addEventListener('click', function () {
    var json = JSON.stringify(cfg).replace(/</g, '\\u003c');
    var html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + cfg.name.replace(/[<>&"]/g, '') + '</title><style>body{margin:0;padding:1rem;background:#e9edf5}</style></head><body><div id="app"></div><script>' + NxApp.toString() + '\nNxApp(document.getElementById("app"),' + json + ');<\/script></body></html>';
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' })); a.download = 'platform-' + cfg.type + '.html'; a.click();
    bump(); if (window.NXtoast) window.NXtoast('تم تصدير منصتك كملف HTML يعمل بمفرده');
  });
  $('stCopy').addEventListener('click', function () {
    var t = JSON.stringify(cfg, null, 2);
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { window.NXtoast && window.NXtoast('تم نسخ إعداد المنصة'); }, function () { window.NXtoast && window.NXtoast('تعذّر النسخ', true); });
  });
  $('stRequest').addEventListener('click', function () {
    var msg = 'طلب تنفيذ منصة حقيقية\nالنوع: ' + TYPES[cfg.type].n + '\nالاسم: ' + cfg.name + '\nالوحدات: ' + cfg.modules.map(function (m) { return m.label || MODS[m.key][1]; }).join('، ');
    if (window.NXopenReg) window.NXopenReg('platform', cfg.name, msg);
  });
  $('stReset').addEventListener('click', function () { setType(cfg.type); ui(); draw(); });
  window.addEventListener('nx-lang', function (e) {
    var I = window.NXi18n; if (!I) return;
    var cur = TYPES[cfg.type];
    if (cfg.name === cur.name || cfg.name === I.t(cur.name) || cfg.name === I.r(cur.name)) { cfg.name = e.detail === 'en' ? I.t(cur.name) : cur.name; }
    ui(); draw();
  });
  ui(); draw(); cloudUI(); if (window.NXdb && NXdb.configured() && NXdb.user()) loadOrgs();
})();
