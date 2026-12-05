/* Public transparency board: shows ONLY aggregates returned by public_org_summary(). */
(function () {
  'use strict';
  var out = document.getElementById('trOut'); if (!out) return;
  var id = new URLSearchParams(location.search).get('org');
  function fmt(n) { return Number(n || 0).toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'ar-EG'); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  if (!window.NXdb || !NXdb.configured()) { out.innerHTML = '<p class="legal">قاعدة البيانات غير مفعّلة بعد.</p>'; return; }
  if (!id) { out.innerHTML = '<p class="legal">رابط غير صحيح: لا يوجد معرّف للجهة.</p>'; return; }
  NXdb.publicSummary(id).then(function (s) {
    if (!s) { out.innerHTML = '<p class="legal">هذه الجهة لم تفعّل لوحة الشفافية العامة.</p>'; return; }
    var cards = [['💝', 'إجمالي التبرعات', fmt(s.donations_total) + ' ج.م'], ['🧾', 'إجمالي المصروفات', fmt(s.expenses_total) + ' ج.م'], ['🤲', 'عدد المستفيدين', fmt(s.beneficiaries_count)], ['🙌', 'ساعات التطوع', fmt(s.volunteer_hours)]];
    out.innerHTML = '<h3 style="text-align:center;margin-bottom:1.2rem">' + esc(s.name) + '</h3><div class="grid grid-4">' + cards.map(function (c) { return '<div class="card pillar"><div class="icon-tile tile-blue">' + c[0] + '</div><h3>' + c[2] + '</h3><p>' + c[1] + '</p></div>'; }).join('') + '</div><p class="legal">أرقام مجمّعة فقط، ولا تُعرض أسماء أو سجلات فردية.</p>';
  }, function (e) { out.innerHTML = '<p class="legal">تعذّر التحميل: ' + esc(e.message) + '</p>'; });
})();
