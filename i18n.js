/* Nexora i18n: Arabic (default) <-> English. Dictionary-based DOM translation with a MutationObserver for dynamic content. */
(function () {
  'use strict';
  var root = document.documentElement, DICT = null, REV = null, lang = 'ar', obs = null, busy = false;
  var orig = new WeakMap(), ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'content'];
  var AR = /[؀-ۿ]/;
  function norm(s) { return s.replace(/\s+/g, ' ').trim(); }
  function look(k) { return DICT && Object.prototype.hasOwnProperty.call(DICT, k) ? DICT[k] : null; }
  function tr(s) {
    var k = norm(s), v = look(k), m;
    if (v != null) return v;
    if ((m = k.match(/^([\d,٬٫.]+) ج\.م$/))) return m[1] + ' EGP';
    if ((m = k.match(/^النتيجة: (\d+) من (\d+)$/))) return 'Score: ' + m[1] + ' of ' + m[2];
    if ((m = k.match(/^رسالة (\d+) من (\d+)$/))) return 'Message ' + m[1] + ' of ' + m[2];
    if ((m = k.match(/^(\d+) من (\d+)$/))) return m[1] + ' of ' + m[2];
    if ((m = k.match(/^ظهرت هذه الكلمة ([\d,٬]+) مرة في تسريبات معروفة\.$/))) return 'This password appeared ' + m[1] + ' times in known leaks.';
    if ((m = k.match(/^قوة تقريبية: (\d+) (بت من.*)$/))) { var r = look(m[2]); if (r) return 'Approximate strength: ' + m[1] + ' ' + r; }
    if ((m = k.match(/^(.*) (\(تعذّر الوصول للمرشد الذكي الآن، هذه إجابة جاهزة\.\))$/))) { var a = tr(m[1]), b = look(m[2]); if (a && b) return a + ' ' + b; }
    if (k.indexOf(' · ') > -1) { var parts = k.split(' · ').map(tr); if (parts.every(Boolean)) return parts.join(' · '); }
    if ((m = k.match(/^([^\u0600-\u06FFA-Za-z0-9]+\s)(.+)$/)) && (m[1].length < 8)) { var z = tr(m[2]); if (z) return m[1] + z; }
    if ((m = k.match(/^(.+): (\d+)$/))) { var q = tr(m[1]); if (q) return q + ': ' + m[2]; }
    if ((m = k.match(/^(.+?) \((.+)\)$/))) { var x = tr(m[1]), y = tr(m[2]); if (x && y) return x + ' (' + y + ')'; }
    if ((m = k.match(/^(.+?)\s*[:：]\s*(.+)$/)) && look(m[1] + ':')) return look(m[1] + ':') + ' ' + (tr(m[2]) || m[2]);
    return null;
  }
  function doText(n) {
    var v = n.nodeValue;
    if (!AR.test(v)) return;
    var t = tr(v); if (!t) return;
    if (!orig.has(n)) orig.set(n, v);
    var lead = v.match(/^\s*/)[0], trail = v.match(/\s*$/)[0];
    n.nodeValue = lead + t + trail;
  }
  function doEl(el) {
    ATTRS.forEach(function (a) {
      if (!el.hasAttribute || !el.hasAttribute(a)) return;
      if (a === 'content' && el.tagName !== 'META') return;
      var v = el.getAttribute(a); if (!AR.test(v)) return;
      var t = tr(v); if (!t) return;
      if (!el.__nx) el.__nx = {}; if (!(a in el.__nx)) el.__nx[a] = v;
      el.setAttribute(a, t);
    });
  }
  function walk(node) {
    if (node.nodeType === 3) { doText(node); return; }
    if (node.nodeType !== 1) return;
    var tag = node.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE') return;
    doEl(node);
    if (tag === 'TEXTAREA') return;
    for (var c = node.firstChild; c; c = c.nextSibling) walk(c);
  }
  function restore(node) {
    if (node.nodeType === 3) { if (orig.has(node)) { node.nodeValue = orig.get(node); orig.delete(node); } return; }
    if (node.nodeType !== 1) return;
    if (node.__nx) { for (var a in node.__nx) node.setAttribute(a, node.__nx[a]); node.__nx = null; }
    for (var c = node.firstChild; c; c = c.nextSibling) restore(c);
  }
  function title() {
    if (lang === 'en') { var t = tr(document.title); if (t) { if (!document.__t) document.__t = document.title; document.title = t; } }
    else if (document.__t) { document.title = document.__t; document.__t = null; }
  }
  function observe() {
    if (obs) obs.disconnect();
    obs = new MutationObserver(function (muts) {
      if (busy || lang !== 'en') return; busy = true;
      muts.forEach(function (m) {
        if (m.type === 'characterData') doText(m.target);
        else if (m.type === 'attributes') doEl(m.target);
        else m.addedNodes.forEach(walk);
      });
      busy = false;
    });
    obs.observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['placeholder', 'aria-label', 'title'] });
  }
  function apply(l) {
    lang = l; root.lang = l; root.dir = l === 'en' ? 'ltr' : 'rtl'; root.dataset.lang = l;
    try { localStorage.setItem('nx-lang', l); } catch (e) {}
    busy = true;
    if (l === 'en') { walk(document.documentElement); title(); } else { restore(document.documentElement); title(); }
    busy = false;
    var b = document.getElementById('langBtn'); if (b) { b.textContent = l === 'en' ? 'ع' : 'EN'; b.setAttribute('aria-label', l === 'en' ? 'التبديل إلى العربية' : 'Switch to English'); b.title = b.getAttribute('aria-label'); }
    if (l === 'en') observe(); else if (obs) obs.disconnect();
    window.dispatchEvent(new CustomEvent('nx-lang', { detail: l }));
  }
  function load(cb) {
    if (DICT) return cb();
    fetch('/i18n-en.json', { cache: 'force-cache' }).then(function (r) { return r.json(); }).then(function (j) {
      DICT = j; REV = {}; for (var k in j) REV[j[k]] = k; cb();
    }).catch(function () { var t = document.getElementById('toast'); if (t) { t.textContent = 'Could not load translation'; t.classList.add('on', 'err'); } });
  }
  window.NXi18n = { get lang() { return lang; }, t: function (s) { return lang === 'en' ? (tr(s) || s) : s; }, r: function (s) { return REV && REV[s] || s; } };
  function set(l) { if (l === 'en') load(function () { apply('en'); }); else apply('ar'); }
  document.addEventListener('click', function (e) { if (e.target.closest('#langBtn')) set(lang === 'en' ? 'ar' : 'en'); });
  var saved = null; try { saved = localStorage.getItem('nx-lang'); } catch (e) {}
  if (saved === 'en') { window.addEventListener('DOMContentLoaded', function () { set('en'); }); if (document.readyState !== 'loading') set('en'); }
})();
