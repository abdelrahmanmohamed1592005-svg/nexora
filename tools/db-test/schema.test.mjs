import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const db = new PGlite();
const A='11111111-1111-1111-1111-111111111111', B='22222222-2222-2222-2222-222222222222';
await db.exec(`
 create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
 create schema auth;
 create table auth.users (id uuid primary key, email text);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
 grant usage on schema auth to anon, authenticated, service_role; grant usage on schema public to anon, authenticated, service_role;
 grant execute on function auth.uid() to anon, authenticated, service_role;
 insert into auth.users values ('${A}','a@x.com'),('${B}','b@x.com');`);
const sql = fs.readFileSync(process.argv[2],'utf8');
await db.exec(sql); await db.exec(sql);   // idempotency: run twice
console.log('schema applied twice OK');
async function as(user, q, params=[]) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${user}',false)`);
  try { return await db.query(q, params); } finally { await db.exec('reset role'); }
}
let ok=0, bad=0; const t=(n,c)=>{ c?ok++:bad++; console.log((c?'PASS ':'FAIL ')+n); };
const fails = async (q)=>{ try{ await q(); return false }catch(e){ return true } };
// A creates org -> becomes owner via trigger
const org = (await as(A,`insert into organizations (name,type) values ('Al-Amal Charity','charity') returning id`)).rows[0].id;
t('creator becomes owner', (await as(A,`select role from memberships where org_id=$1 and user_id=$2`,[org,A])).rows[0]?.role==='owner');
t('cannot create org as someone else', await fails(()=>as(A,`insert into organizations (name,created_by) values ('Fake Org','${B}')`)));
// records
const rid=(await as(A,`insert into records (org_id,module,data) values ($1,'donations','{"r":["Donor",5000,"Orphans","2026-01-01","cash"]}') returning id`,[org])).rows[0].id;
await as(A,`insert into records (org_id,module,data) values ($1,'donations','{"r":["Co",20000,"Dialysis","2026-01-02","cash"]}')`,[org]);
await as(A,`insert into records (org_id,module,data) values ($1,'expenses','{"r":["Rent",3000,"2026-01-03"]}')`,[org]);
await as(A,`insert into records (org_id,module,data) values ($1,'volunteers','{"r":["Vol",  "Dist", 12]}')`,[org]);
t('owner reads records', (await as(A,`select count(*)::int c from records where org_id=$1 and deleted_at is null`,[org])).rows[0].c===4);
// isolation: B (stranger)
t('stranger sees no org', (await as(B,`select count(*)::int c from organizations`)).rows[0].c===0);
t('stranger sees no records', (await as(B,`select count(*)::int c from records`)).rows[0].c===0);
t('stranger cannot insert record', await fails(()=>as(B,`insert into records (org_id,module,data) values ($1,'tasks','{"r":["x"]}')`,[org])));
// B as viewer
await as(A,`insert into memberships (org_id,user_id,role) values ($1,$2,'viewer')`,[org,B]);
t('viewer reads records', (await as(B,`select count(*)::int c from records where org_id=$1`,[org])).rows[0].c===4);
t('viewer cannot insert', await fails(()=>as(B,`insert into records (org_id,module,data) values ($1,'tasks','{"r":["x"]}')`,[org])));
t('viewer cannot self-promote', (await as(B,`update memberships set role='owner' where org_id=$1 and user_id=$2 returning 1`,[org,B])).rows.length===0);
t('viewer cannot read audit log', (await as(B,`select count(*)::int c from audit_log`)).rows[0].c===0);
// staff
await as(A,`update memberships set role='staff' where org_id=$1 and user_id=$2`,[org,B]);
t('staff can insert', (await as(B,`insert into records (org_id,module,data) values ($1,'tasks','{"r":["call"]}') returning id`,[org])).rows.length===1);
t('staff cannot hard-delete', (await as(B,`delete from records where org_id=$1 returning 1`,[org])).rows.length===0);
await as(B,`select soft_delete_record($1)`,[rid]);
t('staff soft-deletes (rpc)', (await as(A,`select deleted_at from records where id=$1`,[rid])).rows[0].deleted_at!==null);
t('soft-deleted hidden from staff', (await as(B,`select count(*)::int c from records where id=$1`,[rid])).rows[0].c===0);
t('staff cannot restore', await fails(()=>as(B,`select restore_record($1)`,[rid])));
t('stranger cannot soft-delete', await fails(()=>as('33333333-3333-3333-3333-333333333333',`select soft_delete_record($1)`,[rid])));
await as(A,`select restore_record($1)`,[rid]);
t('admin restores', (await as(B,`select count(*)::int c from records where id=$1`,[rid])).rows[0].c===1);
await as(B,`select soft_delete_record($1)`,[rid]);
t('org_id immutable', await fails(()=>as(A,`update records set org_id=gen_random_uuid() where org_id=$1`,[org])));
t('payload size/type check', await fails(()=>as(A,`insert into records (org_id,module,data) values ($1,'tasks','[1]')`,[org])));
t('bad module name rejected', await fails(()=>as(A,`insert into records (org_id,module,data) values ($1,'DROP TABLE','{"r":[]}')`,[org])));
// audit
const aud=(await as(A,`select action,count(*)::int c from audit_log where org_id=$1 group by 1 order by 1`,[org])).rows;
console.log('audit:',JSON.stringify(aud));
t('audit has insert + soft_delete', aud.some(r=>r.action==='insert'&&r.c>=5)&&aud.some(r=>r.action==='soft_delete')&&aud.some(r=>r.action==='restore'));
t('direct audit insert blocked', await fails(()=>as(A,`insert into audit_log (org_id,action) values ($1,'x')`,[org])));
// leads locked
t('leads unreadable by users', await fails(()=>as(A,`select * from leads`)));
await db.exec(`set role service_role; insert into leads (kind,email,name) values ('contact','z@z.com','Z'); reset role;`);
t('service role can write leads', (await db.query(`select count(*)::int c from leads`)).rows[0].c===1);
// public summary
t('private org summary is null', (await db.query(`select public.public_org_summary($1) s`,[org])).rows[0].s===null);
await as(A,`update organizations set is_public=true where id=$1`,[org]);
await db.exec(`set role anon`);
const s=(await db.query(`select public.public_org_summary($1) s`,[org])).rows[0].s; await db.exec('reset role');
console.log('summary:',JSON.stringify(s));
t('anon gets aggregated summary only', s && Number(s.donations_total)===20000 && Number(s.expenses_total)===3000 && Number(s.volunteer_hours)===12);
t('anon cannot read tables', await (async()=>{await db.exec('set role anon');try{await db.query('select * from records');return false}catch(e){return true}finally{await db.exec('reset role')}})());
console.log(`\n${ok} passed, ${bad} failed`); process.exit(bad?1:0);
