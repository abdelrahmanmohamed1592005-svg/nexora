/* Nexora Platform Runtime.
   NxApp(root, cfg) renders a complete working business platform (dashboard, modules, CRUD, search, CSV export, dark mode, local storage).
   It is ONE self-contained function on purpose: the Studio exports it with NxApp.toString() into a standalone HTML file. */
function NxApp(root, cfg) {
  'use strict';
  var LIB = {
    bookings:{i:'📅',n:'الحجوزات',f:[['العميل','text'],['الخدمة','text'],['التاريخ','date'],['المبلغ','money'],['الحالة','select',['مؤكد','قيد الانتظار','ملغي']]],money:3,st:4,ok:'مؤكد',seed:[['أحمد سمير','حجز أساسي','+1',1800,'مؤكد'],['منى علي','حجز مميز','+2',2600,'قيد الانتظار'],['شركة النور','حجز جماعي','+4',9400,'مؤكد']]},
    customers:{i:'👥',n:'العملاء',f:[['الاسم','text'],['الهاتف','text'],['ملاحظات','text']],seed:[['سارة محمود','01000000001','عميل دائم'],['كريم حسن','01000000002','يفضّل واتساب'],['هبة عادل','01000000003','']]},
    inventory:{i:'📦',n:'المخزون',f:[['الصنف','text'],['الكمية','number'],['حد الطلب','number'],['الوحدة','text']],qty:1,min:2,seed:[['صنف أ',40,10,'قطعة'],['صنف ب',6,10,'علبة'],['صنف ج',120,30,'كجم']]},
    beneficiaries:{i:'🤲',n:'المستفيدون',f:[['الاسم','text'],['الحالة','select',['أسرة','يتيم','مريض','ذو إعاقة','أخرى']],['الاحتياج','text'],['الأولوية','select',['عالية','متوسطة','منخفضة']]],pri:3,seed:[['أسرة الحاج محمد','أسرة','سلة غذائية','عالية'],['طفل - يوسف','يتيم','كفالة تعليمية','متوسطة'],['السيدة فاطمة','مريض','علاج شهري','عالية']]},
    donations:{i:'💝',n:'التبرعات',f:[['المتبرع','text'],['المبلغ','money'],['الحملة','text'],['التاريخ','date'],['النوع','select',['نقدي','عيني']]],money:1,seed:[['فاعل خير',5000,'كفالة أيتام','-1','نقدي'],['شركة الأمل',20000,'جهاز غسيل كلى','-3','نقدي'],['متبرع',0,'ملابس شتوية','-2','عيني']]},
    expenses:{i:'🧾',n:'المصروفات',f:[['البند','text'],['المبلغ','money'],['التاريخ','date']],money:1,seed:[['إيجار',6000,'-5'],['مرتبات',24000,'-3'],['مرافق',2200,'-1']]},
    patients:{i:'🏥',n:'المرضى والمواعيد',f:[['الاسم','text'],['القسم','text'],['الموعد','date'],['الحالة','select',['بانتظار','تمت','ملغاة']]],st:3,ok:'تمت',seed:[['مريض (1)','الباطنة','+1','بانتظار'],['مريض (2)','العظام','+1','بانتظار'],['مريض (3)','الأطفال','0','تمت']]},
    orders:{i:'🛒',n:'الطلبات',f:[['العميل','text'],['المنتج','text'],['المبلغ','money'],['الحالة','select',['جديد','قيد التنفيذ','مكتمل']]],money:2,st:3,ok:'مكتمل',seed:[['علي','منتج أ',450,'مكتمل'],['نورا','منتج ب',1250,'قيد التنفيذ'],['مصطفى','منتج أ',450,'جديد']]},
    tasks:{i:'✅',n:'المهام',f:[['المهمة','text'],['المسؤول','text'],['الموعد','date'],['الحالة','select',['جديد','جارٍ','تم']]],st:3,ok:'تم',seed:[['مراجعة الحسابات','المحاسب','+2','جديد'],['صيانة دورية','الصيانة','+1','جارٍ'],['تدريب الفريق','الموارد','-1','تم']]},
    staff:{i:'🧑‍💼',n:'الموظفون',f:[['الاسم','text'],['الوظيفة','text'],['الهاتف','text']],seed:[['موظف (1)','استقبال','01000000011'],['موظف (2)','محاسبة','01000000012']]},
    volunteers:{i:'🙌',n:'المتطوعون',f:[['الاسم','text'],['المجال','text'],['الساعات','number']],hours:2,seed:[['متطوع (1)','توزيع',12],['متطوع (2)','تصميم',8],['متطوع (3)','دعم تقني',20]]}
  };
  var KEY = 'nx:' + (cfg.id || 'demo');
  var S = { view: 'dash', q: '', data: {}, ids: {}, dark: false, loading: false, msg: '' };
  var store = cfg.store || null;   // optional remote store (cloud mode): {load, add, del}
  try { if (!store) S.data = JSON.parse(localStorage.getItem(KEY) || '{}'); S.dark = localStorage.getItem(KEY + ':dark') === '1'; } catch (e) {}
  var mods = (cfg.modules || []).filter(function (m) { return LIB[m.key]; });
  function save() { try { if (!store) localStorage.setItem(KEY, JSON.stringify(S.data)); localStorage.setItem(KEY + ':dark', S.dark ? '1' : '0'); } catch (e) {} }
  function fail(e) { S.msg = 'تعذّر الحفظ في قاعدة البيانات: ' + (e && e.message ? e.message : ''); render(); }
  function ids(k) { return S.ids[k] || (S.ids[k] = []); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rows(k) { return S.data[k] || (S.data[k] = []); }
  function today(off) { var d = new Date(); d.setDate(d.getDate() + (+off || 0)); return d.toISOString().slice(0, 10); }
  function num(v) { v = parseFloat(v); return isNaN(v) ? 0 : v; }
  function fmt(n) { return Math.round(n).toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'ar-EG'); }
  function label(m) { return m.label || LIB[m.key].n; }
  function kpis() {
    var out = [];
    mods.forEach(function (m) {
      var L = LIB[m.key], r = rows(m.key);
      out.push([L.i, label(m), r.length, 'سجل']);
      if (L.money != null) out.push(['💰', label(m) + ' (المبلغ)', fmt(r.reduce(function (a, x) { return a + num(x[L.money]); }, 0)), cfg.cur || 'ج.م']);
      if (L.qty != null) out.push(['⚠️', 'أصناف تحت حد الطلب', r.filter(function (x) { return num(x[L.qty]) <= num(x[L.min]); }).length, 'صنف']);
      if (L.pri != null) out.push(['🚨', 'حالات أولوية عالية', r.filter(function (x) { return x[L.pri] === 'عالية'; }).length, 'حالة']);
      if (L.hours != null) out.push(['⏱️', 'ساعات التطوع', fmt(r.reduce(function (a, x) { return a + num(x[L.hours]); }, 0)), 'ساعة']);
      if (L.st != null && L.ok) { var d = r.filter(function (x) { return x[L.st] === L.ok; }).length; out.push(['🎯', label(m) + ' (' + L.ok + ')', r.length ? Math.round(d / r.length * 100) + '%' : '0%', '']); }
    });
    return out;
  }
  function chart() {
    var vals = mods.map(function (m) { return [label(m), rows(m.key).length]; }), mx = Math.max.apply(null, vals.map(function (v) { return v[1]; }).concat([1]));
    var w = 100 / Math.max(vals.length, 1);
    return '<svg viewBox="0 0 400 170" class="nx-chart" role="img" aria-label="عدد السجلات لكل وحدة">' + vals.map(function (v, i) {
      var h = v[1] / mx * 110, x = i * (400 / vals.length) + 14, bw = 400 / vals.length - 28;
      return '<rect x="' + x + '" y="' + (130 - h) + '" width="' + bw + '" height="' + h + '" rx="6" fill="var(--a)" opacity=".85"><title>' + esc(v[0]) + ': ' + v[1] + '</title></rect><text x="' + (x + bw / 2) + '" y="' + (122 - h) + '" text-anchor="middle" font-size="11" fill="currentColor">' + v[1] + '</text><text x="' + (x + bw / 2) + '" y="150" text-anchor="middle" font-size="10" fill="currentColor" opacity=".7">' + esc((typeof NXi18n !== 'undefined' ? NXi18n.t(v[0]) : v[0]).slice(0, 14)) + '</text>';
    }).join('') + '</svg>';
  }
  function dash() {
    return '<h2>لوحة التحكم</h2>' + (store ? '<div class="nx-cloud">☁️ متصل بقاعدة البيانات</div>' : '') + '<div class="nx-kpis">' + kpis().map(function (k) { return '<div class="nx-k"><span>' + k[0] + '</span><b>' + esc(k[2]) + '</b><small>' + esc(k[1]) + (k[3] ? ' · ' + esc(k[3]) : '') + '</small></div>'; }).join('') + '</div><div class="nx-card">' + chart() + '</div>' +
      '<div class="nx-card"><b>ابدأ</b><p>استخدم القائمة لإضافة سجلات حقيقية، أو حمّل بيانات تجريبية لمشاهدة المنصة وهي تعمل. البيانات تُحفظ في متصفحك فقط.</p><button class="nx-btn" data-a="seed">تحميل بيانات تجريبية</button> <button class="nx-btn nx-o" data-a="reset">مسح كل البيانات</button></div>';
  }
  function view(k) {
    var m = mods.filter(function (x) { return x.key === k; })[0]; if (!m) return dash();
    var L = LIB[k], r = rows(k), q = S.q.trim().toLowerCase();
    var list = r.map(function (x, i) { return { x: x, i: i }; }).filter(function (o) { return !q || o.x.join(' ').toLowerCase().indexOf(q) > -1; });
    var form = L.f.map(function (f, j) {
      if (f[1] === 'select') return '<label>' + f[0] + '<select name="f' + j + '">' + f[2].map(function (o) { return '<option>' + o + '</option>'; }).join('') + '</select></label>';
      var t = f[1] === 'money' || f[1] === 'number' ? 'number' : f[1];
      return '<label>' + f[0] + '<input name="f' + j + '" type="' + t + '"' + (t === 'number' ? ' step="any" min="0"' : '') + (f[1] === 'text' && j === 0 ? ' required' : '') + '></label>';
    }).join('');
    return '<h2>' + L.i + ' ' + esc(label(m)) + '</h2><form class="nx-form" data-add="' + k + '">' + form + '<button class="nx-btn">إضافة</button></form>' +
      '<div class="nx-bar"><input class="nx-q" placeholder="بحث..." value="' + esc(S.q) + '"><button class="nx-btn nx-o" data-a="csv" data-k="' + k + '">تصدير CSV</button><span>' + list.length + ' من ' + r.length + '</span></div>' +
      '<div class="nx-wrap"><table><thead><tr>' + L.f.map(function (f) { return '<th>' + f[0] + '</th>'; }).join('') + '<th></th></tr></thead><tbody>' +
      (list.length ? list.map(function (o) {
        var low = L.qty != null && num(o.x[L.qty]) <= num(o.x[L.min]);
        return '<tr' + (low ? ' class="low"' : '') + '>' + o.x.map(function (v, j) { return '<td>' + esc(L.f[j][1] === 'money' ? fmt(num(v)) : v) + '</td>'; }).join('') + '<td><button class="nx-x" data-del="' + k + '" data-i="' + o.i + '" aria-label="حذف">✕</button></td></tr>';
      }).join('') : '<tr><td colspan="' + (L.f.length + 1) + '" class="nx-empty">لا توجد سجلات بعد</td></tr>') + '</tbody></table></div>';
  }
  function csv(k) {
    var L = LIB[k], out = [L.f.map(function (f) { return f[0]; })].concat(rows(k));
    var t = '﻿' + out.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv;charset=utf-8' })); a.download = k + '.csv'; a.click();
  }
  function css() {
    return '.nx{--a:' + esc(cfg.color || '#0a5cff') + ';--bg:#f5f7fb;--c:#fff;--t:#1b2433;--m:#6b7788;--b:#e3e8f0;display:grid;grid-template-columns:210px 1fr;min-height:520px;background:var(--bg);color:var(--t);font-family:Cairo,Segoe UI,Tahoma,sans-serif;direction:rtl;text-align:right;border-radius:14px;overflow:hidden}' +
      '.nx.d{--bg:#0d1320;--c:#151d2e;--t:#e8eefb;--m:#93a0b8;--b:#25314a}.nx *{box-sizing:border-box}' +
      '.nx aside{background:var(--c);border-inline-end:1px solid var(--b);padding:1rem .7rem;display:flex;flex-direction:column;gap:.25rem}.nx .brand{display:flex;gap:.6rem;align-items:center;font-weight:900;font-size:1.05rem;padding:.4rem .6rem 1rem}.nx .brand i{font-style:normal;background:var(--a);color:#fff;width:38px;height:38px;border-radius:11px;display:grid;place-items:center;font-size:1.2rem}' +
      '.nx aside button.nv{all:unset;cursor:pointer;padding:.6rem .8rem;border-radius:10px;font-weight:700;color:var(--m);display:flex;gap:.55rem}.nx aside button.nv:hover{background:var(--bg)}.nx aside button.nv.on{background:var(--a);color:#fff}' +
      '.nx main{padding:1.2rem 1.3rem;overflow:auto}.nx h2{margin:0 0 1rem;font-size:1.3rem}.nx-kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:.7rem;margin-bottom:1rem}.nx-k{background:var(--c);border:1px solid var(--b);border-radius:12px;padding:.8rem;display:grid;gap:.1rem}.nx-k span{font-size:1.3rem}.nx-k b{font-size:1.5rem;color:var(--a)}.nx-k small{color:var(--m)}' +
      '.nx-card{background:var(--c);border:1px solid var(--b);border-radius:12px;padding:1rem;margin-bottom:1rem}.nx-chart{width:100%;height:auto;color:var(--t)}.nx-card p{color:var(--m)}' +
      '.nx-btn{cursor:pointer;border:0;background:var(--a);color:#fff;font:inherit;font-weight:800;padding:.55rem 1.1rem;border-radius:10px}.nx-btn.nx-o{background:transparent;color:var(--a);border:1.5px solid var(--a)}' +
      '.nx-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:.6rem;align-items:end;background:var(--c);border:1px solid var(--b);border-radius:12px;padding:.8rem;margin-bottom:.8rem}.nx-form label{display:grid;gap:.2rem;font-size:.82rem;color:var(--m);font-weight:700}' +
      '.nx input,.nx select{font:inherit;padding:.5rem .6rem;border:1px solid var(--b);border-radius:9px;background:var(--bg);color:var(--t);min-width:0}.nx-bar{display:flex;gap:.6rem;align-items:center;margin-bottom:.6rem;flex-wrap:wrap}.nx-bar .nx-q{flex:1;min-width:140px}.nx-bar span{color:var(--m);font-size:.85rem}' +
      '.nx-wrap{overflow:auto;background:var(--c);border:1px solid var(--b);border-radius:12px}.nx table{width:100%;border-collapse:collapse;font-size:.92rem}.nx th{background:var(--bg);color:var(--m);font-size:.8rem;text-align:right;padding:.6rem .8rem}.nx td{padding:.6rem .8rem;border-top:1px solid var(--b)}.nx tr.low td{background:rgba(224,60,60,.1)}.nx-empty{text-align:center;color:var(--m)}.nx-x{all:unset;cursor:pointer;color:#c62828;padding:.2rem .5rem;border-radius:6px}.nx-x:hover{background:rgba(198,40,40,.12)}' +
      '.nx-cloud{color:var(--a);font-weight:700;margin-bottom:.8rem}.nx-err{background:rgba(198,40,40,.12);color:#c62828;border-radius:10px;padding:.6rem .9rem;margin-bottom:.8rem;font-weight:700}.nx .foot{margin-top:auto;font-size:.72rem;color:var(--m);padding:.6rem}.nx .tg{all:unset;cursor:pointer;padding:.5rem .8rem;color:var(--m);font-weight:700}' +
      '@media(max-width:700px){.nx{grid-template-columns:1fr}.nx aside{flex-direction:row;overflow:auto}.nx .brand{padding:.2rem}.nx .foot{display:none}}';
  }
  function put(k, row) {   // add a row locally (and remotely when a store is present)
    rows(k).unshift(row); ids(k).unshift(null);
    if (!store) { save(); render(); return Promise.resolve(); }
    render();
    return store.add(k, row).then(function (id) { var i = rows(k).indexOf(row); if (i > -1) ids(k)[i] = id; }, function (e) { var i = rows(k).indexOf(row); if (i > -1) { rows(k).splice(i, 1); ids(k).splice(i, 1); } fail(e); });
  }
  function drop(k, i) {
    if (!store) { rows(k).splice(i, 1); ids(k).splice(i, 1); save(); render(); return Promise.resolve(); }
    var id = ids(k)[i]; if (!id) return Promise.resolve();
    return store.del(k, id).then(function () { var j = ids(k).indexOf(id); if (j > -1) { rows(k).splice(j, 1); ids(k).splice(j, 1); } S.msg = ''; render(); }, fail);
  }
  function render() {
    root.innerHTML = '<style>' + css() + '</style><div class="nx' + (S.dark ? ' d' : '') + '"><aside><div class="brand"><i>' + esc(cfg.icon || '🏢') + '</i><span>' + esc(cfg.name || 'منصتي') + '</span></div>' +
      '<button class="nv' + (S.view === 'dash' ? ' on' : '') + '" data-v="dash">📊 لوحة التحكم</button>' +
      mods.map(function (m) { return '<button class="nv' + (S.view === m.key ? ' on' : '') + '" data-v="' + m.key + '">' + LIB[m.key].i + ' ' + esc(label(m)) + '</button>'; }).join('') +
      '<button class="tg" data-a="dark">' + (S.dark ? '☀️ فاتح' : '🌙 داكن') + '</button><div class="foot">مبنيّة بواسطة Nexora Platform Studio</div></aside><main>' + (S.msg ? '<div class="nx-err">' + esc(S.msg) + '</div>' : '') + (S.loading ? '<p class="nx-cloud">جارٍ التحميل من قاعدة البيانات...</p>' : (S.view === 'dash' ? dash() : view(S.view))) + '</main></div>';
  }
  root.onclick = function (e) {
    var t = e.target.closest('[data-v],[data-a],[data-del]'); if (!t) return;
    if (t.dataset.v) { S.view = t.dataset.v; S.q = ''; render(); }
    else if (t.dataset.del) { drop(t.dataset.del, +t.dataset.i); }
    else if (t.dataset.a === 'dark') { S.dark = !S.dark; save(); render(); }
    else if (t.dataset.a === 'csv') csv(t.dataset.k);
    else if (t.dataset.a === 'reset') { if (confirm(store ? 'حذف كل سجلات هذه المنصة من قاعدة البيانات؟' : 'مسح كل بيانات هذه المنصة من متصفحك؟')) { if (!store) { S.data = {}; S.ids = {}; save(); render(); } else { var all = []; mods.forEach(function (m) { rows(m.key).forEach(function (x, i) { all.push([m.key, ids(m.key)[i]]); }); }); all.reduce(function (p, a) { return p.then(function () { return a[1] ? store.del(a[0], a[1]) : null; }); }, Promise.resolve()).then(function () { S.data = {}; S.ids = {}; render(); }, fail); } } }
    else if (t.dataset.a === 'seed') { var chain = Promise.resolve(); mods.forEach(function (m) { var L = LIB[m.key]; if (!rows(m.key).length) L.seed.slice().reverse().forEach(function (s) { var row = s.map(function (v, j) { var ty = L.f[j][1]; return ty === 'date' ? today(String(v).replace('+', '')) : v; }); chain = chain.then(function () { return put(m.key, row); }); }); }); }
  };
  root.onsubmit = function (e) {
    var f = e.target.closest('[data-add]'); if (!f) return; e.preventDefault();
    var k = f.dataset.add, L = LIB[k], r = L.f.map(function (fd, j) { var v = f.elements['f' + j].value; return fd[1] === 'money' || fd[1] === 'number' ? num(v) : v.trim().slice(0, 120); });
    if (!String(r[0]).trim() && L.f[0][1] === 'text') return;
    put(k, r);
  };
  root.oninput = function (e) { if (e.target.classList.contains('nx-q')) { S.q = e.target.value; var pos = e.target.selectionStart; render(); var q = root.querySelector('.nx-q'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } } };
  if (store) {
    S.loading = true; render();
    Promise.all(mods.map(function (m) { return store.load(m.key).then(function (rs) { S.data[m.key] = rs.map(function (x) { return x.r; }); S.ids[m.key] = rs.map(function (x) { return x.id; }); }); }))
      .then(function () { S.loading = false; render(); }, function (e) { S.loading = false; fail(e); });
  } else render();
  return { rerender: render };
}
