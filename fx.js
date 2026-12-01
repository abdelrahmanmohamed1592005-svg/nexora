/* Nexora FX: motion, theme, particles, forms. Progressive enhancement: site works without it. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;

  /* theme */
  var tb = $('themeBtn');
  if (tb) tb.addEventListener('click', function () {
    var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('nx-theme', next); } catch (e) {}
  });
  if (!root.dataset.theme && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches && !localStorage.getItem('nx-theme')) { /* keep light by default */ }

  /* year */
  if ($('yr')) $('yr').textContent = new Date().getFullYear();

  /* hero headline: split latin word into letters */
  document.querySelectorAll('[data-split]').forEach(function (el) {
    var t = el.textContent; el.setAttribute('aria-label', t); el.textContent = '';
    t.split('').forEach(function (c, i) {
      var s = document.createElement('span'); s.className = 'ch'; s.setAttribute('aria-hidden', 'true');
      s.textContent = c; s.style.animationDelay = (0.15 + i * 0.07) + 's'; el.appendChild(s);
    });
  });

  /* scroll: progress, to-top, active link */
  var prog = $('fxProgress'), top = $('toTop');
  var links = [].slice.call(document.querySelectorAll('.nav-links a[href^="#"]'));
  var secs = links.map(function (a) { return document.querySelector(a.getAttribute('href')); });
  var ticking = false;
  function onScroll() {
    var h = document.documentElement.scrollHeight - innerHeight;
    if (prog) prog.style.transform = 'scaleX(' + (h > 0 ? scrollY / h : 0) + ')';
    if (top) top.classList.toggle('on', scrollY > 700);
    var cur = -1;
    secs.forEach(function (s, i) { if (s && s.getBoundingClientRect().top < innerHeight * 0.35) cur = i; });
    links.forEach(function (a, i) { a.classList.toggle('active', i === cur); });
    ticking = false;
  }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();
  if (top) top.addEventListener('click', function () { scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); });

  /* mobile menu aria */
  var mb = $('menuBtn'), nl = $('navLinks');
  if (mb && nl) {
    mb.addEventListener('click', function () { mb.setAttribute('aria-expanded', nl.classList.contains('open')); });
    nl.addEventListener('click', function () { mb.setAttribute('aria-expanded', 'false'); });
  }

  /* stagger reveal inside grids */
  document.querySelectorAll('.grid, .stat-row, .counter-grid, .counts-3, .pkg-grid, .fund-split, .quarters, .job-stats, .cv-cards, .vol-areas').forEach(function (g) {
    [].slice.call(g.children).forEach(function (c, i) { if (c.classList.contains('reveal')) c.style.setProperty('--d', (i * 0.08) + 's'); });
  });

  /* tilt + glare on cards (pointer devices) */
  if (!reduce && matchMedia('(hover:hover)').matches) {
    document.querySelectorAll('.card').forEach(function (c) {
      var g = document.createElement('span'); g.className = 'glare'; g.setAttribute('aria-hidden', 'true'); c.appendChild(g);
      if (c.closest('.g-panel, .qarar-spot, dialog, .form-card')) return;
      c.classList.add('tilt');
      c.addEventListener('pointermove', function (e) {
        var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        c.style.setProperty('--ry', ((x - 0.5) * 8).toFixed(2) + 'deg');
        c.style.setProperty('--rx', ((0.5 - y) * 8).toFixed(2) + 'deg');
        c.style.setProperty('--ty', '-5px');
        c.style.setProperty('--mx', (x * 100) + '%'); c.style.setProperty('--my', (y * 100) + '%');
      });
      c.addEventListener('pointerleave', function () { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); c.style.setProperty('--ty', '0'); });
    });
  }

  /* cursor glow + magnetic buttons */
  var cur = $('fxCursor');
  if (cur && !reduce && matchMedia('(hover:hover)').matches) {
    var tx = 0, ty = 0, cx = 0, cy = 0;
    addEventListener('pointermove', function (e) { tx = e.clientX; ty = e.clientY; cur.classList.add('on'); }, { passive: true });
    (function loop() { cx += (tx - cx) * 0.12; cy += (ty - cy) * 0.12; cur.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0)'; requestAnimationFrame(loop); })();
    document.querySelectorAll('.btn-primary, .btn-gradient, .btn-outline').forEach(function (b) {
      b.addEventListener('pointermove', function (e) {
        var r = b.getBoundingClientRect();
        b.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * 0.18) + 'px,' + ((e.clientY - r.top - r.height / 2) * 0.28) + 'px)';
      });
      b.addEventListener('pointerleave', function () { b.style.transform = ''; });
    });
  }

  /* hero particle network */
  var cv = $('fxCanvas');
  if (cv && !reduce) {
    var ctx = cv.getContext('2d'), W, H, dpr = Math.min(devicePixelRatio || 1, 2), P = [], mouse = { x: -999, y: -999 }, run = true;
    function size() {
      var r = cv.getBoundingClientRect(); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.min(90, Math.floor(W * H / 14000)); P = [];
      for (var i = 0; i < n; i++) P.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .35, vy: (Math.random() - .5) * .35, r: Math.random() * 1.6 + .6 });
    }
    size(); addEventListener('resize', size);
    cv.parentNode.addEventListener('pointermove', function (e) { var r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
    cv.parentNode.addEventListener('pointerleave', function () { mouse.x = mouse.y = -999; });
    new IntersectionObserver(function (en) { run = en[0].isIntersecting; if (run) frame(); }).observe(cv);
    function frame() {
      if (!run) return;
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < P.length; i++) {
        var a = P[i]; a.x += a.vx; a.y += a.vy;
        if (a.x < 0 || a.x > W) a.vx *= -1; if (a.y < 0 || a.y > H) a.vy *= -1;
        var dm = Math.hypot(a.x - mouse.x, a.y - mouse.y);
        if (dm < 140) { a.x += (a.x - mouse.x) / dm * 1.2; a.y += (a.y - mouse.y) / dm * 1.2; }
        ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, 6.283); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fill();
        for (var j = i + 1; j < P.length; j++) {
          var b = P[j], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 120) { ctx.strokeStyle = 'rgba(160,210,255,' + (0.28 * (1 - d / 120)) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
        }
        if (dm < 160) { ctx.strokeStyle = 'rgba(90,240,181,' + (0.5 * (1 - dm / 160)) + ')'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke(); }
      }
      requestAnimationFrame(frame);
    }
    frame();
  }

  /* hero parallax on chips */
  var hero = $('hero');
  if (hero && !reduce) addEventListener('scroll', function () {
    var y = Math.min(scrollY, innerHeight); var c = hero.querySelector('.fx-chips');
    if (c) c.style.transform = 'translateY(' + (y * 0.18) + 'px)';
  }, { passive: true });

  /* tabs aria */
  [['.g-tabs', '.g-tab'], ['#libTabs', '.tab'], ['#yearTabs', '.year-tab']].forEach(function (p) {
    var wrap = document.querySelector(p[0]); if (!wrap) return;
    wrap.setAttribute('role', 'tablist');
    function sync() { wrap.querySelectorAll(p[1]).forEach(function (t) { t.setAttribute('role', 'tab'); t.setAttribute('aria-selected', t.classList.contains('active')); }); }
    sync(); wrap.addEventListener('click', function () { setTimeout(sync, 0); });
  });

  /* toast */
  var tt;
  function toast(msg, err) {
    var t = $('toast'); if (!t) return; t.textContent = msg; t.classList.toggle('err', !!err); t.classList.add('on');
    clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('on'); }, 3800);
  }

  window.NXtoast = toast;
  /* forms -> /api/contact */
  function send(form, out, btn) {
    var fd = {}; new FormData(form).forEach(function (v, k) { fd[k] = String(v); });
    if (!fd.name && form.id === 'newsForm') fd.name = '-';
    var orig = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'جارٍ الإرسال...'; }
    function show(msg, err) { if (out) { out.textContent = msg; out.className = 'form-success show' + (err ? ' err' : ''); } toast(msg, err); }
    return fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fd) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j }; }); })
      .then(function (x) {
        if (x.j && x.j.ok) { show('تم الإرسال بنجاح. شكرًا لك!'); form.reset(); return true; }
        var e = x.j && x.j.error;
        show(e === 'rate' ? 'محاولات كثيرة، جرّب بعد دقيقة.' : e === 'invalid' ? 'راجع البيانات: الاسم والبريد والرسالة مطلوبة بشكل صحيح.' :
          e === 'not_configured' ? 'خدمة الإرسال غير مفعّلة بعد على الخادم، ولم يتم إرسال بياناتك.' : 'تعذّر الإرسال الآن، حاول لاحقًا.', true);
        return false;
      })
      .catch(function () { show('تعذّر الاتصال بالخادم، ولم يتم إرسال بياناتك.', true); return false; })
      .then(function (ok) { if (btn) { btn.disabled = false; btn.textContent = orig; } return ok; });
  }
  var cf = $('contactForm');
  if (cf) cf.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!cf.checkValidity()) { cf.reportValidity(); return; }
    send(cf, $('formSuccess'), cf.querySelector('button[type=submit]'));
  });
  var nf = $('newsForm');
  if (nf) nf.addEventListener('submit', function (e) {
    e.preventDefault();
    var fd = document.createElement('form');
    var em = nf.querySelector('[name=email]').value;
    fd.innerHTML = '<input name="type" value="newsletter"><input name="name" value="newsletter"><input name="email"><input name="website">';
    fd.querySelector('[name=email]').value = em; fd.querySelector('[name=website]').value = nf.querySelector('[name=website]').value;
    send(fd, null, nf.querySelector('button')).then(function (ok) { if (ok) nf.reset(); });
  });

  /* registration dialog for call-to-action buttons */
  var dlg = $('regDialog'), rf = $('regForm');
  var INTENTS = {
    'notify-book': ['أبلغني عند إتاحة الكتب', 'الكتب قيد الإعداد. اترك بريدك وسنُعلمك عند نشرها.'],
    'job': ['سجّل اهتمامك بالتوظيف', 'الوظائف المعروضة نماذج توضيحية. سجّل لنُبلغك عند فتح باب التقديم الفعلي.'],
    'cv-builder': ['أداة CV Builder', 'الأداة قيد التطوير. سنُبلغك عند إطلاقها.'],
    'cv-review': ['طلب مراجعة CV', 'سجّل طلبك وسنتواصل معك عند تفعيل الخدمة.'],
    'business': ['استشارة لعملك', 'أخبرنا عن نشاطك وسنقترح عليك المنصة والحلول المناسبة.'],
    'charity': ['استشارة لجهة خيرية / مستشفى', 'أخبرنا عن جهتك واحتياجها وسنرتّب لك حلًا مناسبًا مع مراعاة الخصوصية.'],
    'sponsor': ['ارعَ رقمنة جهة خيرية', 'نربط رجال الأعمال والشركات بالجهات التي تحتاج منصة رقمية.'],
    'platform': ['اطلب تنفيذ منصتك', 'سنحوّل نموذج Studio الذي بنيته إلى نظام حقيقي بحسب احتياجك.'],
    'register': ['سجّل معنا', 'اترك بياناتك وسنتواصل معك بخصوص هذا البرنامج.']
  };
  function openReg(intent, label, msg) {
    if (!dlg || typeof dlg.showModal !== 'function') { location.hash = '#contact'; return; }
    var m = INTENTS[intent] || INTENTS.register;
    $('regTitle').textContent = m[0]; $('regSub').textContent = m[1];
    $('regIntent').value = intent + (label ? ' | ' + label : '');
    $('regOut').className = 'form-success'; $('regOut').textContent = ''; $('rMsg').value = msg || '';
    dlg.showModal(); setTimeout(function () { $('rName').focus(); }, 60);
  }
  window.NXopenReg = openReg;
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-intent]');
    if (b) { e.preventDefault(); var card = b.closest('.card'); openReg(b.dataset.intent, card && card.querySelector('h3') ? card.querySelector('h3').textContent.trim() : ''); return; }
    var a = e.target.closest('a.btn[href$="#contact"]');
    if (a && !a.dataset.intent && !a.closest('#contact')) {
      var card2 = a.closest('.card, .pkg, .intl-box, .why-strip');
      var lbl = (card2 && card2.querySelector('h3, h4') ? card2.querySelector('h3, h4').textContent.trim() : '') + ' / ' + a.textContent.trim();
      if (/سجل|سجّل|قدم|تقدم|انضم|كن|تطوع|ادعم|افحص|حمّل|شارك/.test(a.textContent)) { e.preventDefault(); openReg('register', lbl); }
    }
    if (e.target === dlg) dlg.close();
    var act = e.target.closest('[data-act]');
    if (act) {
      var card3 = act.closest('.job-card');
      if (act.dataset.act === 'save') { var p = act.getAttribute('aria-pressed') === 'true'; act.setAttribute('aria-pressed', !p); act.textContent = p ? 'حفظ' : 'محفوظ ✓'; toast(p ? 'أُزيل من المحفوظات' : 'تم الحفظ على هذا المتصفح'); }
      if (act.dataset.act === 'share') {
        var data = { title: 'Nexora - ' + (card3.querySelector('h3').textContent), url: location.href.split('#')[0] + '#jobs' };
        if (navigator.share) navigator.share(data).catch(function () {});
        else if (navigator.clipboard) navigator.clipboard.writeText(data.url).then(function () { toast('تم نسخ الرابط'); });
      }
    }
  });
  if ($('regX')) $('regX').addEventListener('click', function () { dlg.close(); });
  if (rf) rf.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!rf.checkValidity()) { rf.reportValidity(); return; }
    send(rf, $('regOut'), $('regSubmit')).then(function (ok) { if (ok) setTimeout(function () { dlg.close(); }, 1400); });
  });

  /* jobs search button */
  if ($('jobSearchBtn')) $('jobSearchBtn').addEventListener('click', function () { $('jobSearch').dispatchEvent(new Event('input')); });

  /* contact topic from deep link */
  var tp = new URLSearchParams(location.search).get('topic');
  if (tp && $('contactTopic')) [].slice.call($('contactTopic').options).forEach(function (o) { if (o.value === tp) o.selected = true; });
  /* finders: pick needs -> recommended solutions -> open registration */
  document.querySelectorAll('[data-finder]').forEach(function (fd) {
    var out = fd.querySelector('.finder-out'), go = fd.querySelector('.finder-go'), intent = fd.dataset.finder;
    function upd() {
      var rec = [].slice.call(fd.querySelectorAll('input:checked')).map(function (i) { return i.dataset.rec; });
      out.innerHTML = rec.length ? '<b>نقترح لك:</b><ul>' + rec.map(function (r) { return '<li>' + r.replace(/[<&>]/g, '') + '</li>'; }).join('') + '</ul>' : 'اختر ما يناسبك لنقترح عليك الحل.';
      go.disabled = !rec.length; fd._rec = rec;
    }
    fd.addEventListener('change', upd); upd();
    go.addEventListener('click', function () { openReg(intent, '', 'احتياجاتي:\n- ' + fd._rec.join('\n- ')); });
  });

  /* command palette (Ctrl/Cmd+K) */
  (function(){
    var pal=$('pal');if(!pal||typeof pal.showModal!=='function')return;
    var items = [].slice.call(document.querySelectorAll('.nav-links a[href]')).map(function (a) { return { t: '↗ ' + a.textContent.trim(), href: a.getAttribute('href') }; });
    [].slice.call(document.querySelectorAll('section[id]')).forEach(function (s) { var h = s.querySelector('h2'); if (h) items.push({ t: h.textContent.replace(/\s+/g, ' ').trim(), href: '#' + s.id }); });
    var ul=$('palList'),inp=$('palIn'),sel=0,shown=[];
    function render(){
      var q=inp.value.trim().toLowerCase();
      shown=items.filter(function(x){return !q||x.t.toLowerCase().indexOf(q)>-1});
      sel=Math.min(sel,Math.max(shown.length-1,0));
      ul.innerHTML=shown.map(function(x,i){return '<li role="option"'+(i===sel?' class="on"':'')+' data-i="'+i+'">'+x.t.replace(/[<&>]/g,'')+'</li>'}).join('')||'<li class="none">لا نتائج</li>';
    }
    function go(i){var x=shown[i];if(!x)return;pal.close();if(x.href.charAt(0)==='#'){var el=document.getElementById(x.href.slice(1));if(el)el.scrollIntoView({behavior:reduce?'auto':'smooth'})}else location.href=x.href}
    function open(){sel=0;inp.value='';render();pal.showModal();inp.focus()}
    addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();pal.open?pal.close():open()}});
    if($('kBtn'))$('kBtn').addEventListener('click',open);
    inp.addEventListener('input',function(){sel=0;render()});
    inp.addEventListener('keydown',function(e){
      if(e.key==='ArrowDown'){e.preventDefault();sel=Math.min(sel+1,shown.length-1);render()}
      else if(e.key==='ArrowUp'){e.preventDefault();sel=Math.max(sel-1,0);render()}
      else if(e.key==='Enter'){e.preventDefault();go(sel)}
    });
    ul.addEventListener('click',function(e){var li=e.target.closest('li[data-i]');if(li){go(+li.dataset.i)}});
    pal.addEventListener('click',function(e){if(e.target===pal)pal.close()});
  })();

  /* service worker (offline shell) */
  if('serviceWorker' in navigator && location.protocol.indexOf('http')===0) addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){})});
})();
