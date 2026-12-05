// E2E: AI course studio -> human review -> publish -> learner -> server-graded quiz -> certificate -> public verify.
// Real PostgreSQL (PGlite) with the real schema + RLS behind a small PostgREST-style shim; the AI endpoint is mocked.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs'; import path from 'path';
const { chromium } = require('playwright');
const root = process.argv[2], out = process.argv[3];
const db = new PGlite();
await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
 create schema auth; create table auth.users (id uuid primary key, email text unique);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
 grant usage on schema auth to anon, authenticated, service_role; grant usage on schema public to anon, authenticated, service_role;
 grant execute on function auth.uid() to anon, authenticated, service_role;`);
for (const f of ['schema.sql', 'courses.sql']) await db.exec(fs.readFileSync(path.join(root, 'db', f), 'utf8'));
async function sql(role, sub, q, p = []) {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub','${sub || ''}',false)`);
  try { return (await db.query(q, p)).rows; } finally { await db.exec('reset role'); }
}
const ident = (s) => { if (!/^[a-z_]+$/.test(s)) throw new Error('bad ident ' + s); return s; };
const filt = (qs, p) => {
  const w = [];
  for (const [k, v] of qs) {
    if (['select', 'order', 'limit'].includes(k)) continue;
    const m = v.match(/^(eq|neq|is)\.(.*)$/); if (!m) continue;
    if (m[1] === 'is') w.push(`${ident(k)} is null`); else { p.push(m[2]); w.push(`${ident(k)} ${m[1] === 'eq' ? '=' : '<>'} $${p.length}`); }
  }
  return w.length ? ' where ' + w.join(' and ') : '';
};
const val = (v) => (v !== null && typeof v === 'object') ? JSON.stringify(v) : v;
async function shim(route) {
  const req = route.request(), u = new URL(req.url()), m = req.method(), body = req.postData() ? JSON.parse(req.postData()) : null;
  const auth = (req.headers()['authorization'] || '').replace('Bearer ', '');
  const sub = auth.startsWith('tok_') ? auth.slice(4) : null; const role = sub ? 'authenticated' : 'anon';
  const J = (o, s = 200) => route.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) });
  try {
    if (u.pathname === '/auth/v1/signup' || u.pathname === '/auth/v1/token') {
      let id; const ex = (await db.query('select id from auth.users where email=$1', [body.email])).rows[0];
      if (u.pathname.endsWith('signup')) { if (ex) return J({ message: 'User already registered' }, 422); id = crypto.randomUUID(); await db.query('insert into auth.users values ($1,$2)', [id, body.email]); }
      else { if (!ex) return J({ error_description: 'Invalid login credentials' }, 400); id = ex.id; }
      return J({ access_token: 'tok_' + id, refresh_token: 'r', expires_in: 3600, user: { id, email: body.email } });
    }
    const t = u.pathname.replace('/rest/v1/', '');
    if (t.startsWith('rpc/')) {
      const fn = t.slice(4);
      if (fn === 'submit_quiz') return J((await sql(role, sub, 'select submit_quiz($1::uuid,$2::int[]) r', [body._lesson, '{' + body._answers.join(',') + '}']))[0].r);
      if (fn === 'issue_certificate') return J((await sql(role, sub, 'select issue_certificate($1::uuid,$2) r', [body._course, body._name]))[0].r);
      if (fn === 'verify_certificate') return J((await sql(role, sub, 'select verify_certificate($1) r', [body._code]))[0].r);
      return J({ message: 'unhandled rpc' }, 404);
    }
    const table = ident(t);
    if (m === 'GET') {
      const p = []; const w = filt(u.searchParams, p); const sel = u.searchParams.get('select') || '*';
      const cols = sel === '*' ? '*' : sel.split(',').map(ident).join(',');
      const ord = u.searchParams.get('order'); let o = '';
      if (ord) { const [c, d] = ord.split('.'); o = ` order by ${ident(c)} ${d === 'desc' ? 'desc' : 'asc'}`; }
      return J(await sql(role, sub, `select ${cols} from ${table}${w}${o}`, p));
    }
    if (m === 'POST') {
      const ks = Object.keys(body).map(ident); const vals = ks.map((k) => val(body[k]));
      const q = `insert into ${table} (${ks.join(',')}) values (${ks.map((_, i) => '$' + (i + 1)).join(',')})`;
      const pref = req.headers()['prefer'] || '';
      if (pref.includes('ignore-duplicates')) { await sql(role, sub, q + ' on conflict do nothing', vals); return route.fulfill({ status: 201, body: '' }); }
      if (pref.includes('return=minimal')) { await sql(role, sub, q, vals); return route.fulfill({ status: 201, body: '' }); }
      return J(await sql(role, sub, q + ' returning *', vals), 201);
    }
    if (m === 'PATCH') {
      const ks = Object.keys(body).map(ident); const vals = ks.map((k) => val(body[k])); const p = [...vals];
      const w = filt(u.searchParams, p);
      await sql(role, sub, `update ${table} set ${ks.map((k, i) => `${k}=$${i + 1}`).join(',')}${w}`, p); return route.fulfill({ status: 204, body: '' });
    }
    return J({ message: 'unhandled' }, 404);
  } catch (e) { return J({ message: e.message }, 400); }
}
const OUTLINE = { title: 'Online Safety Basics', summary: 'A short practical course on staying safe online, step by step.', objectives: ['Spot phishing', 'Use strong passwords', 'Turn on two-step verification'], lessons: [
  { title: 'Spotting phishing', objectives: ['Recognise scam messages'] }, { title: 'Strong passwords', objectives: ['Build strong passwords'] }, { title: 'Two-step verification', objectives: ['Enable 2FA'] }] };
const LESSON = (i) => ({ content_md: `## Lesson ${i}\nThis is **bold** and *italic* with \`code\`.\n- point one\n- point two\n\n<script>window.__xss=1</script>`, quiz: [
  { q: 'Q1 of lesson ' + i, options: ['wrong a', 'right', 'wrong c', 'wrong d'], answer: 1, explanation: 'Because b is right' },
  { q: 'Q2 of lesson ' + i, options: ['wrong a', 'wrong b', 'wrong c', 'right'], answer: 3, explanation: 'Because d is right' }, { q: 'Q3 of lesson ' + i, options: ['right', 'x', 'y', 'z'], answer: 0, explanation: 'First one' }] });
const aiCalls = [];
const b = await chromium.launch(); const errs = []; let ok = 0, bad = 0; const T = (n, c) => { c ? ok++ : bad++; console.log((c ? 'PASS ' : 'FAIL ') + n); };
async function newCtx() { const c = await b.newContext({ viewport: { width: 1366, height: 1000 } }); await c.route('https://proj.supabase.co/**', shim); return c; }
async function open(ctx, p) {
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => errs.push(e.message));
  await pg.route('http://nexora.test/**', (r) => {
    const u = new URL(r.request().url()); const f = path.join(root, u.pathname === '/' ? 'index.html' : u.pathname);
    if (u.pathname === '/config.js') return r.fulfill({ contentType: 'text/javascript', body: "window.NX_CONFIG={supabaseUrl:'https://proj.supabase.co',anonKey:'anon'};" });
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ body: fs.readFileSync(f), contentType: { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json' }[path.extname(f)] || 'application/octet-stream' });
  });
  await pg.route('**/api/**', (r) => r.fulfill({ json: { ok: true } }));
  await pg.route('**/api/ai', (r) => {
    if (r.request().method() === 'GET') return r.fulfill({ json: { ai: true } });
    const b2 = JSON.parse(r.request().postData()); aiCalls.push(b2.task + ':' + (r.request().headers()['authorization'] || '').slice(0, 11));
    r.fulfill({ json: { ok: true, task: b2.task, provider: 'mock', model: 'mock-1', ai_generated: true, output: b2.task === 'course_outline' ? OUTLINE : LESSON(b2.input.index) } });
  });
  await pg.goto('http://nexora.test/' + p); await pg.waitForTimeout(600); return pg;
}
// ---- admin / editor flow
const ctxA = await newCtx(); let pg = await open(ctxA, 'ai-courses.html');
await pg.fill('#aEmail', 'admin@nexora.org'); await pg.fill('#aPass', 'secret123');
const A = crypto.randomUUID();
// the admin signs up through the UI; then owns an organization (created via Studio in real life)
await pg.click('#aUp'); await pg.waitForTimeout(800);
const adminId = (await db.query(`select id from auth.users where email='admin@nexora.org'`)).rows[0].id;
const orgId = (await sql('authenticated', adminId, `insert into organizations (name,type) values ('Nexora Academy','school') returning id`))[0].id;
await pg.reload(); await pg.waitForTimeout(900);
T('creator page lists the user\'s organization', (await pg.textContent('#sOrg')).includes('Nexora Academy'));
await pg.fill('#sTopic', 'Online safety basics'); await pg.fill('#sAud', 'beginners'); await pg.selectOption('#sLang', 'en'); await pg.fill('#sN', '3');
await pg.click('#sGo'); await pg.waitForTimeout(900);
T('outline generated and editable', (await pg.inputValue('#oTitle')) === 'Online Safety Basics');
await pg.fill('#oTitle', 'Online Safety Basics (reviewed)');
await pg.click('#oGo'); await pg.waitForTimeout(1500);
T('3 lessons generated sequentially', (await pg.$$('.lc')).length === 3 && aiCalls.filter((c) => c.startsWith('lesson')).length === 3);
T('AI calls carry the user token', aiCalls.every((c) => c.includes('Bearer tok_')));
await pg.click('#svBtn'); await pg.waitForTimeout(400);
T('save blocked until reviewer confirms', (await pg.textContent('#svMsg')).includes('راجعت'));
await pg.check('#rvOk'); await pg.click('#svBtn'); await pg.waitForTimeout(1500);
const c1 = (await db.query(`select id,status,ai_generated,ai_model,title from courses`)).rows[0];
T('saved as AI-generated DRAFT', c1.status === 'draft' && c1.ai_generated && c1.ai_model === 'mock:mock-1' && c1.title.includes('reviewed'));
T('lessons + answer keys saved', (await db.query('select count(*)::int c from lessons')).rows[0].c === 3 && (await db.query('select count(*)::int c from quiz_keys')).rows[0].c === 3);
T('answers NOT stored in learner-readable quiz column', !JSON.stringify((await db.query('select quiz from lessons')).rows).includes('answer'));
await pg.waitForTimeout(500);
await pg.click('[data-s=review]'); await pg.waitForTimeout(800);
T('sent to review', (await db.query('select status from courses')).rows[0].status === 'review');
await pg.click('[data-s=published]'); await pg.waitForTimeout(900);
const c2 = (await db.query('select status,reviewed_by,published_at from courses')).rows[0];
T('admin publishes (reviewer + date recorded)', c2.status === 'published' && c2.reviewed_by === adminId && c2.published_at);
await pg.screenshot({ path: out + '-ai-studio.png' });
// ---- learner flow
const ctxB = await newCtx(); const catPg = await open(ctxB, 'courses.html'); await catPg.waitForTimeout(500);
T('catalog (anonymous) lists the published course with AI note', (await catPg.textContent('#cList')).includes('Online Safety Basics') && (await catPg.textContent('#cList')).includes('الذكاء الاصطناعي'));
await catPg.screenshot({ path: out + '-catalog.png' });
const lp = await open(ctxB, 'course.html?id=' + c1.id); await lp.waitForTimeout(500);
T('anonymous learner is asked to sign in', await lp.isVisible('#aEmail'));
await lp.fill('#aEmail', 'learner@x.com'); await lp.fill('#aPass', 'secret123'); await lp.click('#aUp'); await lp.waitForTimeout(1200);
T('lesson content rendered from Markdown', (await lp.innerHTML('.md')).includes('<b>bold</b>') && (await lp.innerHTML('.md')).includes('<li>point one</li>'));
T('script in AI content is NOT executed', (await lp.evaluate(() => window.__xss)) === undefined && !(await lp.innerHTML('.md')).includes('<script'));
const answerLesson = async (right) => {
  const wrong = [0, 0, 1];
  const picks = right ? [1, 3, 0] : wrong;
  for (let i = 0; i < 3; i++) await lp.check(`input[name=q${i}][value="${picks[i]}"]`);
  await lp.click('#qz button[type=submit]'); await lp.waitForTimeout(900);
};
await answerLesson(false);
T('wrong answers: fail + correct answer revealed only AFTER submit', (await lp.textContent('#qr')).includes('الحد الأدنى') && (await lp.textContent('#qx0')).includes('right'));
await answerLesson(true);
T('right answers pass the lesson', (await lp.textContent('#qr')).includes('اجتزت'));
for (let l = 1; l < 3; l++) { await lp.click(`.lr-nav button[data-i="${l}"]`); await lp.waitForTimeout(400); await answerLesson(true); }
T('certificate form appears only after ALL lessons pass', await lp.isVisible('#cName'));
await lp.fill('#cName', 'Learner One'); await lp.click('#cGo'); await lp.waitForTimeout(900);
const code = (await db.query('select code from certificates')).rows[0]?.code;
T('certificate issued by the database', !!code && (await lp.textContent('#cOut')).includes(code));
await lp.screenshot({ path: out + '-learner.png' });
const cp = await open(await newCtx(), 'certificate.html?code=' + code.toLowerCase()); await cp.waitForTimeout(500);
T('certificate publicly verifiable (anonymous)', (await cp.textContent('#certView')).includes('Learner One') && (await cp.textContent('#certView')).includes('Online Safety Basics'));
await cp.screenshot({ path: out + '-certificate.png' });
const vp = await open(await newCtx(), 'courses.html'); await vp.fill('#certCode', 'FAKECODE0000'); await vp.click('#certBtn'); await vp.waitForTimeout(500);
T('fake certificate code rejected', (await vp.textContent('#certOut')).includes('لا توجد'));
T('no page errors', errs.length === 0); if (errs.length) console.log(errs);
console.log(`${ok} passed, ${bad} failed`); await b.close(); process.exit(bad ? 1 : 0);
