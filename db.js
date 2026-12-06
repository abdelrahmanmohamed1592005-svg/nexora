/* Nexora DB client: tiny Supabase (PostgREST + GoTrue) client with no dependencies.
   Security comes from Row Level Security in db/schema.sql, not from this file. */
(function () {
  'use strict';
  var C = window.NX_CONFIG || {}, KEY = 'nx-session', sess = null;
  try { sess = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  function save() { try { sess ? localStorage.setItem(KEY, JSON.stringify(sess)) : localStorage.removeItem(KEY); } catch (e) {} }
  function configured() { return !!(C.supabaseUrl && C.anonKey); }
  function H(extra, auth) {
    var h = { apikey: C.anonKey, 'Content-Type': 'application/json' };
    // Legacy anon keys are JWTs (eyJ...) and may be sent as Bearer. New-style publishable keys (sb_publishable_...) go in `apikey` only.
    var bearer = (auth !== false && sess && sess.access_token) || (/^eyJ/.test(C.anonKey) ? C.anonKey : '');
    if (bearer) h.Authorization = 'Bearer ' + bearer;
    for (var k in extra) h[k] = extra[k];
    return h;
  }
  function req(method, path, body, extra, auth) {
    if (!configured()) return Promise.reject(new Error('not_configured'));
    return fetch(C.supabaseUrl.replace(/\/$/, '') + path, { method: method, headers: H(extra || {}, auth), body: body == null ? undefined : JSON.stringify(body) })
      .then(function (r) {
        return r.text().then(function (t) {
          var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
          if (!r.ok) { var err = new Error((j && (j.message || j.msg || j.error_description || j.error)) || ('http_' + r.status)); err.status = r.status; throw err; }
          return j;
        });
      });
  }
  function setSession(j) {
    if (j && j.access_token) { sess = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000 - 30000, user: j.user || (sess && sess.user) }; save(); }
    return sess;
  }
  function fresh() {   // refresh the token if it is about to expire
    if (!sess) return Promise.resolve();
    if (Date.now() < sess.expires_at) return Promise.resolve();
    return req('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: sess.refresh_token }, {}, false)
      .then(setSession).catch(function () { sess = null; save(); });
  }
  function rest(method, path, body, extra) { return fresh().then(function () { return req(method, '/rest/v1' + path, body, extra); }); }
  window.NXdb = {
    configured: configured,
    user: function () { return sess && sess.user || null; },
    signUp: function (email, password) { return req('POST', '/auth/v1/signup', { email: email, password: password }, {}, false).then(function (j) { return j.access_token ? setSession(j) : { confirm: true }; }); },
    signIn: function (email, password) { return req('POST', '/auth/v1/token?grant_type=password', { email: email, password: password }, {}, false).then(setSession); },
    signOut: function () { sess = null; save(); return Promise.resolve(); },
    orgs: function () { return rest('GET', '/organizations?select=id,name,type,config,is_public&order=created_at.desc'); },
    createOrg: function (o) { return rest('POST', '/organizations', { name: o.name, type: o.type, config: o.config || {} }, { Prefer: 'return=representation' }).then(function (r) { return r[0]; }); },
    setPublic: function (id, v) { return rest('PATCH', '/organizations?id=eq.' + encodeURIComponent(id), { is_public: !!v }, { Prefer: 'return=minimal' }); },
    list: function (orgId, module) { return rest('GET', '/records?select=id,data&org_id=eq.' + encodeURIComponent(orgId) + '&module=eq.' + encodeURIComponent(module) + '&deleted_at=is.null&order=created_at.desc&limit=1000'); },
    add: function (orgId, module, row) { return rest('POST', '/records', { org_id: orgId, module: module, data: { r: row } }, { Prefer: 'return=representation' }).then(function (r) { return r[0].id; }); },
    remove: function (id) { return rest('POST', '/rpc/soft_delete_record', { _id: id }); },
    publicSummary: function (orgId) { return rest('POST', '/rpc/public_org_summary', { _org: orgId }); },
    /* ---------- Academy (courses) ---------- */
    sessionToken: function () { return sess && sess.access_token || null; },
    courses: function () { return rest('GET', '/courses?select=id,title,summary,level,lang,ai_generated,published_at&status=eq.published&order=published_at.desc&limit=100'); },
    myCourses: function () { return rest('GET', '/courses?select=id,org_id,title,summary,level,lang,status,ai_generated,ai_model,created_at&order=created_at.desc&limit=100'); },
    course: function (id) { return rest('GET', '/courses?select=*&id=eq.' + encodeURIComponent(id)).then(function (r) { return r[0] || null; }); },
    lessons: function (courseId) { return rest('GET', '/lessons?select=id,idx,title,objectives,content_md,quiz&course_id=eq.' + encodeURIComponent(courseId) + '&order=idx'); },
    enroll: function (courseId) { return rest('POST', '/enrollments', { course_id: courseId }, { Prefer: 'resolution=ignore-duplicates,return=minimal' }); },
    myProgress: function () { return rest('GET', '/lesson_progress?select=lesson_id,score,passed,attempts'); },
    submitQuiz: function (lessonId, answers) { return rest('POST', '/rpc/submit_quiz', { _lesson: lessonId, _answers: answers }); },
    issueCert: function (courseId, name) { return rest('POST', '/rpc/issue_certificate', { _course: courseId, _name: name }); },
    verifyCert: function (code) { return rest('POST', '/rpc/verify_certificate', { _code: code }); },
    createCourse: function (c) { return rest('POST', '/courses', c, { Prefer: 'return=representation' }).then(function (r) { return r[0]; }); },
    addLesson: function (l) { return rest('POST', '/lessons', l, { Prefer: 'return=representation' }).then(function (r) { return r[0]; }); },
    addKey: function (k) { return rest('POST', '/quiz_keys', k, { Prefer: 'return=minimal' }); },
    setCourseStatus: function (id, status) { return rest('PATCH', '/courses?id=eq.' + encodeURIComponent(id), { status: status }, { Prefer: 'return=minimal' }); },
    ai: function (task, input) {
      return fresh().then(function () {
        return fetch((C.aiUrl || '/api/ai'), { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (sess && sess.access_token || '') }, body: JSON.stringify({ task: task, input: input }) });
      }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); });
    },
    aiAvailable: function () { return fetch((C.aiUrl || '/api/ai'), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : { ai: false }; }).catch(function () { return { ai: false }; }); },
    /* store object consumed by NxApp (cloud mode) */
    store: function (orgId) {
      return {
        load: function (module) { return window.NXdb.list(orgId, module).then(function (rows) { return rows.map(function (x) { return { id: x.id, r: (x.data && x.data.r) || [] }; }); }); },
        add: function (module, row) { return window.NXdb.add(orgId, module, row); },
        del: function (module, id) { return window.NXdb.remove(id); }
      };
    }
  };
})();
