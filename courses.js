/* Nexora Academy front-end: catalog, learner, AI course studio, certificate. Needs db.js + a configured database. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var LV = { beginner: 'مبتدئ', intermediate: 'متوسط', advanced: 'متقدم' };
  var db = window.NXdb;
  function off(el) { el.innerHTML = '<p class="legal">قاعدة البيانات غير مفعّلة بعد. أضف إعدادات Supabase في config.js (انظر DATABASE.md) ثم شغّل db/courses.sql.</p>'; }
  /* minimal, safe Markdown (everything is escaped first) */
  function md(src) {
    var lines = esc(src).split('\n'), out = [], list = null, code = false, para = [];
    function inline(t) { return t.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<i>$2</i>'); }
    function flush() { if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; } }
    function closeList() { if (list) { out.push('</' + list + '>'); list = null; } }
    lines.forEach(function (l) {
      if (/^```/.test(l)) { flush(); closeList(); out.push(code ? '</pre>' : '<pre>'); code = !code; return; }
      if (code) { out.push(l + '\n'); return; }
      var m;
      if ((m = l.match(/^(#{1,3})\s+(.*)$/))) { flush(); closeList(); out.push('<h' + (m[1].length + 2) + '>' + inline(m[2]) + '</h' + (m[1].length + 2) + '>'); }
      else if ((m = l.match(/^\s*[-*]\s+(.*)$/))) { flush(); if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push('<li>' + inline(m[1]) + '</li>'); }
      else if ((m = l.match(/^\s*\d+[.)]\s+(.*)$/))) { flush(); if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; } out.push('<li>' + inline(m[1]) + '</li>'); }
      else if (!l.trim()) { flush(); closeList(); }
      else para.push(l.trim());
    });
    flush(); closeList(); if (code) out.push('</pre>');
    return out.join('');
  }
  function msg(el, text, bad) { el.innerHTML = text ? '<p class="st-cmsg' + (bad ? ' bad' : '') + '">' + esc(text) + '</p>' : ''; }
  function errText(e) { return e && e.message ? e.message : 'خطأ غير معروف'; }

  /* ---------- tiny auth box (shared) ---------- */
  function authBox(host, onDone) {
    host.innerHTML = '<div class="card" style="max-width:460px;margin:0 auto"><h3>تسجيل الدخول</h3><div class="st-id" style="grid-template-columns:1fr 1fr"><label>البريد الإلكتروني<input class="input" id="aEmail" type="email" dir="ltr" autocomplete="email"></label><label>كلمة المرور<input class="input" id="aPass" type="password" dir="ltr" autocomplete="current-password"></label></div><div class="st-actions" style="grid-template-columns:1fr 1fr"><button class="btn btn-primary" type="button" id="aIn">دخول</button><button class="btn btn-outline" type="button" id="aUp">حساب جديد</button></div><div id="aMsg"></div></div>';
    function go(kind) {
      var em = $('aEmail').value.trim(), pw = $('aPass').value;
      if (!em || pw.length < 6) return msg($('aMsg'), 'أدخل بريدًا صحيحًا وكلمة مرور من 6 أحرف على الأقل', true);
      msg($('aMsg'), 'جارٍ الاتصال...');
      db[kind](em, pw).then(function (r) { if (r && r.confirm) return msg($('aMsg'), 'تم إنشاء الحساب. أكّد بريدك الإلكتروني ثم سجّل الدخول.'); onDone(); }, function (e) { msg($('aMsg'), errText(e), true); });
    }
    $('aIn').onclick = function () { go('signIn'); }; $('aUp').onclick = function () { go('signUp'); };
  }

  /* ---------- catalog ---------- */
  var cat = $('cList');
  if (cat) {
    if (!db || !db.configured()) off(cat);
    else db.courses().then(function (cs) {
      cat.innerHTML = cs.length ? '<div class="grid grid-3">' + cs.map(function (c) {
        return '<a class="card gate-card reveal visible" href="course.html?id=' + encodeURIComponent(c.id) + '"><span class="p-status st-live">' + esc(LV[c.level] || c.level) + ' · ' + (c.lang === 'en' ? 'English' : 'العربية') + '</span><h3>' + esc(c.title) + '</h3><p>' + esc(c.summary) + '</p>' + (c.ai_generated ? '<small class="legal" style="text-align:start;margin:.4rem 0 0">أُعدّ بمساعدة الذكاء الاصطناعي وراجعه مشرف</small>' : '') + '<span>ابدأ التعلّم ←</span></a>';
      }).join('') + '</div>' : '<p class="legal">لا توجد دورات منشورة بعد. تُنشر الدورة فقط بعد مراجعة بشرية.</p>';
    }, function (e) { msg(cat, errText(e), true); });
  }
  var vf = $('certCheck');
  if (vf) {
    $('certBtn').onclick = function () {
      var code = $('certCode').value.trim(); if (!code) return;
      if (!db || !db.configured()) return off($('certOut'));
      db.verifyCert(code).then(function (v) {
        $('certOut').innerHTML = v && v.valid ? '<div class="form-success show">شهادة صحيحة: <b>' + esc(v.holder) + '</b> أتمّ دورة «' + esc(v.course) + '» بتاريخ ' + esc(String(v.issued_at).slice(0, 10)) + '</div>' : '<div class="form-success show err">لا توجد شهادة بهذا الرمز.</div>';
      }, function (e) { msg($('certOut'), errText(e), true); });
    };
  }

  /* ---------- learner ---------- */
  var lrn = $('lrn');
  if (lrn) {
    var cid = new URLSearchParams(location.search).get('id'), course = null, lessons = [], prog = {}, cur = 0;
    if (!db || !db.configured()) off(lrn);
    else if (!cid) lrn.innerHTML = '<p class="legal">لم يتم تحديد دورة.</p>';
    else { load(); }
  }
  function load() {
    Promise.all([db.course(cid), db.lessons(cid), db.user() ? db.myProgress() : Promise.resolve([])]).then(function (r) {
      course = r[0]; lessons = r[1]; prog = {}; r[2].forEach(function (p) { prog[p.lesson_id] = p; });
      if (!course) { lrn.innerHTML = '<p class="legal">الدورة غير موجودة أو غير منشورة.</p>'; return; }
      draw();
    }, function (e) { msg(lrn, errText(e), true); });
  }
  function done() { return lessons.length && lessons.every(function (l) { return prog[l.id] && prog[l.id].passed; }); }
  function draw() {
    var u = db.user(), passed = lessons.filter(function (l) { return prog[l.id] && prog[l.id].passed; }).length;
    var pct = lessons.length ? Math.round(100 * passed / lessons.length) : 0;
    lrn.innerHTML = '<div class="lr-head"><h2>' + esc(course.title) + '</h2><p class="lead2">' + esc(course.summary) + '</p>' +
      (course.ai_generated ? '<p class="legal" style="text-align:start">أُعدّ هذا المحتوى بمساعدة الذكاء الاصطناعي وراجعه مشرف قبل النشر. تحقّق من المعلومات الحسّاسة من مصادر موثوقة. الشهادة شهادة إتمام من Nexora وليست اعتمادًا أكاديميًا.</p>' : '') +
      '<div class="g-bar"><span style="width:' + pct + '%;background:var(--emerald)"></span></div><small>' + passed + ' من ' + lessons.length + ' دروس مكتملة</small></div>' +
      '<div class="lr-body"><ol class="lr-nav">' + lessons.map(function (l, i) { return '<li><button type="button" data-i="' + i + '" class="' + (i === cur ? 'on' : '') + '">' + (prog[l.id] && prog[l.id].passed ? '✅ ' : '') + esc(l.title) + '</button></li>'; }).join('') + '</ol><div class="lr-main card" id="lrMain"></div></div><div id="lrCert"></div>';
    lrn.querySelectorAll('.lr-nav button').forEach(function (b) { b.onclick = function () { cur = +b.dataset.i; draw(); }; });
    var l = lessons[cur], main = $('lrMain');
    if (!l) { main.innerHTML = '<p>لا توجد دروس بعد.</p>'; return; }
    if (!u) { authBox(main, function () { load(); }); return; }
    var body = '<h3>' + esc(l.title) + '</h3><div class="md">' + md(l.content_md) + '</div>';
    var quiz = Array.isArray(l.quiz) ? l.quiz : [];
    if (quiz.length) {
      body += '<h4 style="margin-top:1.6rem">اختبر نفسك</h4><form id="qz">' + quiz.map(function (q, qi) {
        return '<fieldset class="qq"><legend>' + (qi + 1) + '. ' + esc(q.q) + '</legend>' + q.options.map(function (o, oi) { return '<label><input type="radio" name="q' + qi + '" value="' + oi + '"> ' + esc(o) + '</label>'; }).join('') + '<div class="qx" id="qx' + qi + '"></div></fieldset>';
      }).join('') + '<button class="btn btn-primary" type="submit">تصحيح</button><div id="qr"></div></form>';
    }
    main.innerHTML = body;
    var f = $('qz'); if (!f) return;
    f.onsubmit = function (e) {
      e.preventDefault();
      var ans = quiz.map(function (q, qi) { var c = f.querySelector('input[name=q' + qi + ']:checked'); return c ? +c.value : -1; });
      if (ans.indexOf(-1) > -1) return msg($('qr'), 'أجب عن كل الأسئلة أولًا', true);
      db.enroll(cid).catch(function () {}).then(function () { return db.submitQuiz(l.id, ans); }).then(function (r) {
        r.results.forEach(function (x, qi) { $('qx' + qi).innerHTML = '<span class="' + (x.correct ? 'ok' : 'bad') + '">' + (x.correct ? 'إجابة صحيحة' : 'إجابة خاطئة، الصحيحة: ' + esc(quiz[qi].options[x.answer])) + '</span> ' + esc(x.explanation || ''); });
        $('qr').innerHTML = '<p class="' + (r.passed ? 'ok' : 'bad') + '" style="font-weight:800">النتيجة: ' + r.score + '% ' + (r.passed ? '· اجتزت الدرس' : '· الحد الأدنى 70%، حاول مرة أخرى') + '</p>';
        prog[l.id] = { lesson_id: l.id, score: r.score, passed: r.passed || (prog[l.id] && prog[l.id].passed) };
        if (r.passed) { certUI(); lrn.querySelectorAll('.lr-nav button')[cur].textContent = '✅ ' + l.title; }
      }, function (er) { msg($('qr'), errText(er), true); });
    };
    certUI();
  }
  function certUI() {
    var h = $('lrCert'); if (!h || !done()) return;
    h.innerHTML = '<div class="card sponsor" style="margin-top:1.4rem"><h3>🎓 أتممت الدورة</h3><p>اكتب اسمك كما تريده على الشهادة.</p><div class="g-row"><input id="cName" class="input" maxlength="80" placeholder="الاسم الكامل"><button class="btn btn-primary" id="cGo" type="button">إصدار الشهادة</button></div><div id="cOut"></div></div>';
    $('cGo').onclick = function () {
      var n = $('cName').value.trim(); if (n.length < 2) return msg($('cOut'), 'اكتب اسمك', true);
      db.issueCert(cid, n).then(function (code) { $('cOut').innerHTML = '<p class="form-success show">رمز شهادتك: <b dir="ltr">' + esc(code) + '</b> · <a href="certificate.html?code=' + encodeURIComponent(code) + '" target="_blank" rel="noopener">عرض الشهادة وطباعتها ←</a></p>'; }, function (e) { msg($('cOut'), errText(e), true); });
    };
  }

  /* ---------- certificate page ---------- */
  var cf = $('certView');
  if (cf) {
    var code = new URLSearchParams(location.search).get('code');
    if (!db || !db.configured()) off(cf);
    else if (!code) cf.innerHTML = '<p class="legal">لا يوجد رمز شهادة.</p>';
    else db.verifyCert(code).then(function (v) {
      if (!v || !v.valid) { cf.innerHTML = '<p class="form-success show err">شهادة غير صحيحة.</p>'; return; }
      cf.innerHTML = '<div class="cert"><div class="cert-in"><small>Nexora Academy</small><h2>شهادة إتمام</h2><p>تشهد أكاديمية نيكسورا بأن</p><h3>' + esc(v.holder) + '</h3><p>أتمّ بنجاح دورة</p><h4>«' + esc(v.course) + '»</h4><p class="cd">' + esc(String(v.issued_at).slice(0, 10)) + ' · رمز التحقق <b dir="ltr">' + esc(String(code).toUpperCase()) + '</b></p><p class="cn">شهادة إتمام داخلية من Nexora، وليست اعتمادًا أكاديميًا أو دوليًا.</p></div></div><p style="text-align:center"><button class="btn btn-primary" onclick="window.print()">طباعة / حفظ PDF</button></p>';
    }, function (e) { msg(cf, errText(e), true); });
  }

  /* ---------- AI course studio ---------- */
  var st = $('aiStudio');
  if (st) {
    var S = { orgs: [], org: null, outline: null, lessons: [], model: '', provider: '' };
    if (!db || !db.configured()) off(st); else start();
  }
  function start() {
    if (!db.user()) return authBox($('aiStudio'), start);
    db.orgs().then(function (o) { S.orgs = o; ui(); myList(); }, function (e) { msg($('aiStudio'), errText(e), true); });
  }
  function ui() {
    var s = $('aiStudio');
    s.innerHTML = '<div class="card"><h3>1) فكرة الدورة</h3>' +
      '<div class="st-id" style="grid-template-columns:1fr 1fr"><label>الجهة (الأكاديمية)<select class="input" id="sOrg">' + S.orgs.map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.name) + '</option>'; }).join('') + '</select></label><label>اللغة<select class="input" id="sLang"><option value="ar">العربية</option><option value="en">English</option></select></label>' +
      '<label>الموضوع<input class="input" id="sTopic" maxlength="200" placeholder="مثال: أساسيات الأمن السيبراني للأسرة"></label><label>الجمهور<input class="input" id="sAud" maxlength="200" placeholder="مثال: طلاب جامعيون مبتدئون"></label>' +
      '<label>المستوى<select class="input" id="sLvl"><option value="beginner">مبتدئ</option><option value="intermediate">متوسط</option><option value="advanced">متقدم</option></select></label><label>عدد الدروس<input class="input" id="sN" type="number" min="3" max="10" value="5"></label></div>' +
      (S.orgs.length ? '<button class="btn btn-gradient" id="sGo" type="button">ولّد المخطط بالذكاء الاصطناعي</button>' : '<p class="st-note">لا تملك أي جهة. أنشئ جهة من صفحة Studio أولًا (☁️ حفظ سحابي) لتصير مالكها.</p>') + '<div id="sMsg"></div></div><div id="sOutline"></div><div id="sMine"></div>';
    var go = $('sGo'); if (go) go.onclick = outline;
  }
  function outline() {
    var topic = $('sTopic').value.trim(); if (topic.length < 3) return msg($('sMsg'), 'اكتب موضوع الدورة', true);
    msg($('sMsg'), 'جارٍ توليد المخطط... قد يستغرق حتى دقيقة');
    db.ai('course_outline', { topic: topic, audience: $('sAud').value, level: $('sLvl').value, lang: $('sLang').value, lessons: +$('sN').value || 5 }).then(function (r) {
      if (!r.ok) return msg($('sMsg'), aiErr(r), true);
      S.org = $('sOrg').value; S.outline = r.output; S.model = r.model; S.provider = r.provider; S.lang = $('sLang').value; S.level = $('sLvl').value; S.lessons = [];
      msg($('sMsg'), 'تم توليد المخطط بواسطة ' + r.provider + ' (' + r.model + ')'); outlineUI();
    }, function (e) { msg($('sMsg'), errText(e), true); });
  }
  function aiErr(r) {
    var m = { no_provider: 'لم يُضبط أي مزوّد ذكاء اصطناعي على الخادم (ANTHROPIC_API_KEY أو GEMINI_API_KEY أو OPENAI_*).', unauthorized: 'سجّل الدخول أولًا.', not_allowed: 'حسابك غير مسموح له بالتوليد (AI_ALLOWED_EMAILS).', rate: 'طلبات كثيرة، انتظر دقيقة.', ai_failed: 'فشلت كل المزوّدات: ' + (r.tried || []).join(' | '), auth_not_configured: 'ضبط SUPABASE_URL وSUPABASE_ANON_KEY على الخادم.' };
    return (m[r.error] || ('تعذّر التوليد (' + (r.error || r._status) + ')')) + (r.why ? ' [' + r.why + ']' : '');
  }
  function outlineUI() {
    var o = S.outline;
    $('sOutline').innerHTML = '<div class="card" style="margin-top:1rem"><h3>2) راجع المخطط وعدّله</h3><label class="st-sel">عنوان الدورة<input class="input" id="oTitle" value="' + esc(o.title) + '"></label><label class="st-sel">الملخص<textarea class="input" id="oSum">' + esc(o.summary) + '</textarea></label>' +
      '<ol class="lr-nav">' + o.lessons.map(function (l, i) { return '<li><input class="input oL" data-i="' + i + '" value="' + esc(l.title) + '"><small>' + esc(l.objectives.join(' · ')) + '</small></li>'; }).join('') + '</ol>' +
      '<button class="btn btn-gradient" id="oGo" type="button">ولّد الدروس والاختبارات</button><div id="oMsg"></div></div><div id="sLessons"></div>';
    $('oGo').onclick = lessonsGen;
  }
  function lessonsGen() {
    var o = S.outline; o.title = $('oTitle').value.trim() || o.title; o.summary = $('oSum').value.trim() || o.summary;
    document.querySelectorAll('.oL').forEach(function (i) { o.lessons[+i.dataset.i].title = i.value.trim() || o.lessons[+i.dataset.i].title; });
    $('oGo').disabled = true; S.lessons = [];
    var titles = o.lessons.map(function (l) { return l.title; });
    var chain = Promise.resolve();
    o.lessons.forEach(function (l, i) {
      chain = chain.then(function () {
        msg($('oMsg'), 'جارٍ توليد الدرس ' + (i + 1) + ' من ' + o.lessons.length + '...');
        return db.ai('lesson', { course_title: o.title, lesson_title: l.title, objectives: l.objectives, outline: titles, index: i + 1, level: S.level, lang: S.lang }).then(function (r) {
          if (!r.ok) throw new Error(aiErr(r)); S.lessons.push({ idx: i + 1, title: l.title, objectives: l.objectives, content_md: r.output.content_md, quiz: r.output.quiz });
        });
      });
    });
    chain.then(function () { msg($('oMsg'), 'تم توليد كل الدروس'); lessonsUI(); }, function (e) { $('oGo').disabled = false; msg($('oMsg'), errText(e), true); });
  }
  function lessonsUI() {
    $('sLessons').innerHTML = '<div class="card" style="margin-top:1rem"><h3>3) راجع الدروس (إلزامي قبل الحفظ)</h3><p class="st-note">المحتوى مُولَّد بالذكاء الاصطناعي وقد يحتوي أخطاء. اقرأه وعدّله. الإجابة الصحيحة مظلّلة.</p>' +
      S.lessons.map(function (l, i) {
        return '<details class="faq-item" open><summary>' + (i + 1) + '. ' + esc(l.title) + '</summary><div><textarea class="input lc" data-i="' + i + '" style="min-height:220px">' + esc(l.content_md) + '</textarea>' +
          l.quiz.map(function (q, qi) { return '<fieldset class="qq"><legend>' + esc(q.q) + '</legend>' + q.options.map(function (op, oi) { return '<div class="' + (oi === q.answer ? 'ok' : '') + '">' + (oi === q.answer ? '✔ ' : '○ ') + esc(op) + '</div>'; }).join('') + '<small>' + esc(q.explanation) + '</small></fieldset>'; }).join('') + '</div></details>';
      }).join('') + '<label class="st-chk"><input type="checkbox" id="rvOk"> قرأت المحتوى كاملًا وراجعته بنفسي</label><button class="btn btn-primary" id="svBtn" type="button">حفظ كمسودة</button><div id="svMsg"></div></div>';
    $('svBtn').onclick = save;
  }
  function save() {
    if (!$('rvOk').checked) return msg($('svMsg'), 'أكّد أنك راجعت المحتوى', true);
    document.querySelectorAll('.lc').forEach(function (t) { S.lessons[+t.dataset.i].content_md = t.value; });
    $('svBtn').disabled = true; msg($('svMsg'), 'جارٍ الحفظ...');
    db.createCourse({ org_id: S.org, title: S.outline.title, summary: S.outline.summary, level: S.level, lang: S.lang, ai_generated: true, ai_model: S.provider + ':' + S.model, objectives: S.outline.objectives, status: 'draft' }).then(function (c) {
      return S.lessons.reduce(function (p, l) {
        return p.then(function () {
          return db.addLesson({ course_id: c.id, idx: l.idx, title: l.title, objectives: l.objectives, content_md: l.content_md, quiz: l.quiz.map(function (q) { return { q: q.q, options: q.options }; }) })
            .then(function (row) { return db.addKey({ lesson_id: row.id, answers: l.quiz.map(function (q) { return q.answer; }), explanations: l.quiz.map(function (q) { return q.explanation; }) }); });
        });
      }, Promise.resolve());
    }).then(function () { $('sOutline').innerHTML = ''; msg($('sMsg'), 'تم الحفظ كمسودة. أرسلها للمراجعة من القائمة أدناه، ثم يعتمدها مدير الجهة للنشر.'); myList(); }, function (e) { $('svBtn').disabled = false; msg($('svMsg'), errText(e), true); });
  }
  function myList() {
    db.myCourses().then(function (cs) {
      var el = $('sMine'); if (!el) return;
      var ST = { draft: 'مسودة', review: 'قيد المراجعة', published: 'منشورة', archived: 'مؤرشفة' };
      el.innerHTML = '<div class="card" style="margin-top:1rem"><h3>دوراتي ومراجعتها</h3>' + (cs.length ? '<table class="mt"><tr><th>الدورة</th><th>الحالة</th><th></th></tr>' + cs.map(function (c) {
        return '<tr><td>' + esc(c.title) + (c.ai_generated ? ' 🤖' : '') + '</td><td>' + ST[c.status] + '</td><td>' + (c.status === 'draft' ? '<button class="btn btn-outline btn-sm" data-s="review" data-id="' + esc(c.id) + '">أرسل للمراجعة</button>' : c.status === 'review' ? '<button class="btn btn-primary btn-sm" data-s="published" data-id="' + esc(c.id) + '">نشر (مدير فقط)</button>' : c.status === 'published' ? '<a href="course.html?id=' + encodeURIComponent(c.id) + '">عرض</a>' : '') + '</td></tr>';
      }).join('') + '</table>' : '<p class="st-note">لا توجد دورات بعد.</p>') + '<div id="mMsg"></div></div>';
      el.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () { db.setCourseStatus(b.dataset.id, b.dataset.s).then(function () { myList(); }, function (e) { msg($('mMsg'), /admin|42501|publish/i.test(errText(e)) ? 'النشر يتطلب صلاحية مدير (admin) في الجهة.' : errText(e), true); }); }; });
    }, function () {});
  }
})();
