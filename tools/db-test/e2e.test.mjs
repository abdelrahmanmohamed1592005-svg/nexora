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
await db.exec(fs.readFileSync(path.join(root, 'db/schema.sql'), 'utf8'));
async function sql(role, sub, q, p = []) {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub','${sub || ''}',false)`);
  try { return (await db.query(q, p)).rows; } finally { await db.exec('reset role'); }
}
const filt = (qs) => {
  const w = [], p = [];
  for (const [k, v] of qs) {
    if (['select', 'order', 'limit'].includes(k)) continue;
    const m = v.match(/^(eq|is)\.(.*)$/); if (!m) continue;
    if (m[1] === 'is' && m[2] === 'null') w.push(`${k} is null`); else { p.push(m[2]); w.push(`${k} = $${p.length}`); }
  }
  return [w.length ? ' where ' + w.join(' and ') : '', p];
};
async function shim(route) {
  const req = route.request(), u = new URL(req.url()), m = req.method(), body = req.postData() ? JSON.parse(req.postData()) : null;
  const auth = (req.headers()['authorization'] || '').replace('Bearer ', '');
  const sub = auth.startsWith('tok_') ? auth.slice(4) : null; const role = sub ? 'authenticated' : 'anon';
  const J = (o, s = 200) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
  try {
    if (u.pathname === '/auth/v1/signup' || u.pathname === '/auth/v1/token') {
      let id; const ex = (await db.query('select id from auth.users where email=$1', [body.email])).rows[0];
      if (u.pathname.endsWith('signup')) { if (ex) return J({ message: 'User already registered' }, 422); id = crypto.randomUUID(); await db.query('insert into auth.users values ($1,$2)', [id, body.email]); }
      else { if (!ex) return J({ error_description: 'Invalid login credentials' }, 400); id = ex.id; }
      return J({ access_token: 'tok_' + id, refresh_token: 'r', expires_in: 3600, user: { id, email: body.email } });
    }
    const t = u.pathname.replace('/rest/v1/', '');
    if (t === 'organizations' && m === 'GET') return J(await sql(role, sub, 'select id,name,type,config,is_public from organizations order by created_at desc'));
    if (t === 'organizations' && m === 'POST') return J(await sql(role, sub, `insert into organizations (name,type,config) values ($1,$2,$3) returning *`, [body.name, body.type, JSON.stringify(body.config)]), 201);
    if (t === 'organizations' && m === 'PATCH') { const [w, p] = filt(u.searchParams); await sql(role, sub, `update organizations set is_public=$${p.length + 1}${w}`, [...p, body.is_public]); return route.fulfill({ status: 204, body: '' }); }
    if (t === 'records' && m === 'GET') { const [w, p] = filt(u.searchParams); return J(await sql(role, sub, `select id,data from records${w} order by created_at desc, id limit 1000`, p)); }
    if (t === 'records' && m === 'POST') return J(await sql(role, sub, `insert into records (org_id,module,data) values ($1,$2,$3) returning id,data`, [body.org_id, body.module, JSON.stringify(body.data)]), 201);
    if (t === 'rpc/soft_delete_record') { await sql(role, sub, 'select soft_delete_record($1)', [body._id]); return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }); }
    if (t === 'rpc/public_org_summary') return J((await sql(role, sub, 'select public_org_summary($1) s', [body._org]))[0].s);
    return J({ message: 'unhandled ' + m + ' ' + t }, 404);
  } catch (e) { return J({ message: e.message }, 400); }
}
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
await ctx.route('https://proj.supabase.co/**', shim);
const errs = []; let ok = 0, bad = 0; const T = (n, c) => { c ? ok++ : bad++; console.log((c ? 'PASS ' : 'FAIL ') + n); };
async function open(p) {
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.route('http://nexora.test/**', r => {
    const u = new URL(r.request().url()); let f = path.join(root, u.pathname === '/' ? 'index.html' : u.pathname);
    if (u.pathname === '/config.js') return r.fulfill({ contentType: 'text/javascript', body: "window.NX_CONFIG={supabaseUrl:'https://proj.supabase.co',anonKey:'anon'};" });
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    const ext = path.extname(f);
    r.fulfill({ body: fs.readFileSync(f), contentType: { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json' }[ext] || 'application/octet-stream' });
  });
  await pg.route('**/api/**', r => r.fulfill({ json: { ok: true, ai: false } }));
  await pg.goto('http://nexora.test/' + p); await pg.waitForTimeout(700); return pg;
}
const reveal = (pg) => pg.evaluate(() => document.querySelectorAll('.reveal').forEach(e => e.classList.add('visible')));
let pg = await open('studio.html'); await reveal(pg);
T('cloud panel shows login form', await pg.isVisible('#cEmail'));
await pg.fill('#cEmail', 'owner@a.com'); await pg.fill('#cPass', 'secret123'); await pg.click('[data-c=up]'); await pg.waitForTimeout(800);
T('signed in', (await pg.textContent('#stCloudBody')).includes('owner@a.com'));
await pg.click('[data-t=charity]'); await pg.fill('#stName', 'Al-Amal'); await pg.click('[data-c=create]'); await pg.waitForTimeout(1000);
const orgs = await db.query('select id,name,type from organizations'); T('org row created', orgs.rows.length === 1 && orgs.rows[0].name === 'Al-Amal');
const orgId = orgs.rows[0].id;
T('owner membership via trigger', (await db.query('select role from memberships where org_id=$1', [orgId])).rows[0]?.role === 'owner');
await pg.evaluate(() => document.querySelector('#stPrev [data-a=seed]').click()); await pg.waitForTimeout(3000);
const cnt = (await db.query('select count(*)::int c from records where org_id=$1', [orgId])).rows[0].c; T('seed saved to database (' + cnt + ' rows)', cnt >= 15);
await pg.evaluate(() => document.querySelector('#stPrev [data-v=donations]').click());
await pg.fill('#stPrev [name=f0]', 'Zed Donor'); await pg.fill('#stPrev [name=f1]', '777'); await pg.click('#stPrev .nx-form button'); await pg.waitForTimeout(800);
T('manual add persisted', (await db.query(`select count(*)::int c from records where org_id=$1 and data->'r'->>0='Zed Donor'`, [orgId])).rows[0].c === 1);
await pg.screenshot({ path: out + '-cloud.png' });
await pg.close(); pg = await open('studio.html'); await reveal(pg);
T('session persisted after reload', (await pg.textContent('#stCloudBody')).includes('owner@a.com'));
await pg.click('[data-c=open]'); await pg.waitForTimeout(1500);
await pg.evaluate(() => document.querySelector('#stPrev [data-v=donations]').click());
T('rows load from database', (await pg.textContent('#stPrev tbody')).includes('Zed Donor'));
const before = (await db.query('select count(*)::int c from records where org_id=$1 and deleted_at is null', [orgId])).rows[0].c;
await pg.click('#stPrev .nx-x'); await pg.waitForTimeout(900);
const after = (await db.query('select count(*)::int c from records where org_id=$1 and deleted_at is null', [orgId])).rows[0].c;
T('remove = soft delete in database', after === before - 1 && (await db.query('select count(*)::int c from records where org_id=$1 and deleted_at is not null', [orgId])).rows[0].c === 1);
await pg.check('#cPub'); await pg.waitForTimeout(800);
T('is_public updated', (await db.query('select is_public from organizations where id=$1', [orgId])).rows[0].is_public === true);
const tp = await open('transparency.html?org=' + orgId); await tp.waitForTimeout(900);
const ttxt = await tp.textContent('#trOut'); console.log('  board:', ttxt.replace(/\s+/g, ' ').slice(0, 160));
T('public board shows aggregates', ttxt.includes('Al-Amal'));
await tp.screenshot({ path: out + '-board.png' });
const ctx2 = await b.newContext({ viewport: { width: 1366, height: 900 } });
await ctx2.route('https://proj.supabase.co/**', shim);
const pg2 = await ctx2.newPage(); pg2.on('pageerror', e => errs.push(e.message));
await pg2.route('http://nexora.test/**', r => {
  const u = new URL(r.request().url()); let f = path.join(root, u.pathname === '/' ? 'index.html' : u.pathname);
  if (u.pathname === '/config.js') return r.fulfill({ contentType: 'text/javascript', body: "window.NX_CONFIG={supabaseUrl:'https://proj.supabase.co',anonKey:'anon'};" });
  if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
  const ext = path.extname(f); r.fulfill({ body: fs.readFileSync(f), contentType: { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }[ext] || 'application/octet-stream' });
});
await pg2.route('**/api/**', r => r.fulfill({ json: { ok: true, ai: false } }));
await pg2.goto('http://nexora.test/studio.html'); await pg2.waitForTimeout(700); await reveal(pg2);
await pg2.fill('#cEmail', 'other@b.com'); await pg2.fill('#cPass', 'secret123'); await pg2.click('[data-c=up]'); await pg2.waitForTimeout(1000);
T('other user sees no organizations (RLS)', !(await pg2.textContent('#stCloudBody')).includes('Al-Amal') && !(await pg2.$('#cOrg')));
T('no page errors', errs.length === 0); if (errs.length) console.log(errs);
console.log(`${ok} passed, ${bad} failed`); await b.close(); process.exit(bad ? 1 : 0);
