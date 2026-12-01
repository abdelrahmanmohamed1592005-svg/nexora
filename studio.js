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
  var app = null;
  function setType(t, keep) {
    cfg.type = t; cfg.id = 'studio-' + t;
    if (!keep) { cfg.name = TYPES[t].name; cfg.icon = TYPES[t].i; cfg.modules = TYPES[t].mods.map(function (m) { return { key: m[0], label: m[1] || '' }; }); }
  }
  var qt = new URLSearchParams(location.search).get('type'); if (qt && TYPES[qt]) setType(qt);
  if (!cfg.modules.length) setType(cfg.type);
  function save() { try { localStorage.setItem('nx-studio', JSON.stringify(cfg)); } catch (e) {} }
  function has(k) { return cfg.modules.some(function (m) { return m.key === k; }); }
  function draw() { app = NxApp($('stPrev'), cfg); save(); }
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
  ui(); draw();
})();
