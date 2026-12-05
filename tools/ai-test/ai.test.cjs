// Gateway tests with fake providers (no network, no keys). Run: node tools/ai-test/ai.test.cjs
process.chdir(__dirname + '/../..');
const h = require('../../api/ai.js'); const I = h._internals;
let ok = 0, bad = 0; const T = (n, c) => { c ? ok++ : bad++; console.log((c ? 'PASS ' : 'FAIL ') + n); };
const good = { outline: { title: 'Cyber Safety Basics', summary: 'A short practical course on staying safe online.', objectives: ['Spot phishing', 'Use strong passwords', 'Enable two-step verification'], lessons: [ { title: 'Phishing', objectives: ['Recognise scams'] }, { title: 'Passwords', objectives: ['Build strong ones'] }, { title: 'Two-step', objectives: ['Turn it on'] } ] },
  lesson: { content_md: '# Phishing\n' + 'Learn to spot suspicious messages. '.repeat(20), quiz: [1, 2, 3].map((i) => ({ q: 'Question ' + i + '?', options: ['A' + i, 'B' + i, 'C' + i, 'D' + i], answer: i % 4, explanation: 'Because reasons ' + i })) } };
function mockRes() { return { h: {}, setHeader() {}, status(c) { this.c = c; return this; }, json(j) { this.j = j; return this; } }; }
async function call(body, headers = {}, method = 'POST') { const r = mockRes(); await h({ method, headers: Object.assign({ host: 'x', authorization: 'Bearer tok' }, headers), body }, r); return r; }
function env(o) { for (const k of ['ANTHROPIC_API_KEY','GEMINI_API_KEY','OPENAI_BASE_URL','OPENAI_API_KEY','OPENAI_MODEL','AI_PROVIDERS','AI_ALLOWED_EMAILS','SUPABASE_URL','SUPABASE_ANON_KEY']) delete process.env[k]; Object.assign(process.env, o); }
global.fetch = async (u, o) => u.includes('/auth/v1/user') ? ((o.headers.Authorization === 'Bearer tok') ? { ok: true, json: async () => ({ id: 'u1', email: 'Ed@Nexora.org' }) } : { ok: false }) : { ok: false, status: 500, json: async () => ({}) };
(async () => {
  // validator
  T('validator accepts a good outline', !!I.validate(good.outline, I.SCHEMAS.course_outline));
  T('validator rejects extra keys', (() => { try { I.validate({ ...good.outline, x: 1 }, I.SCHEMAS.course_outline); return false; } catch (e) { return true; } })());
  T('validator rejects too few lessons', (() => { try { I.validate({ ...good.outline, lessons: good.outline.lessons.slice(0, 1) }, I.SCHEMAS.course_outline); return false; } catch (e) { return true; } })());
  T('semantic check rejects duplicate options', (() => { const l = JSON.parse(JSON.stringify(good.lesson)); l.quiz[0].options = ['same', 'same', 'x', 'y']; try { I.semantic('lesson', l); return false; } catch (e) { return true; } })());
  T('extractJson handles fenced output', I.extractJson('```json\n{"a":1}\n```').a === 1);
  // gateway guards
  env({}); let r = await call({ task: 'course_outline', input: { topic: 'x' } }); T('no provider configured -> no_provider', r.j.error === 'no_provider');
  env({ GEMINI_API_KEY: 'k' }); r = await call({ task: 'course_outline', input: { topic: 'x' } }); T('auth not configured -> 503', r.c === 503 && r.j.error === 'auth_not_configured');
  env({ GEMINI_API_KEY: 'k', SUPABASE_URL: 'https://p.supabase.co', SUPABASE_ANON_KEY: 'a' });
  r = await call({ task: 'course_outline', input: { topic: 'x' } }, { authorization: 'Bearer wrong' }); T('bad token -> 401', r.c === 401);
  r = await call({ task: 'course_outline', input: { topic: 'x' } }, { authorization: '' }); T('missing token -> 401', r.c === 401);
  r = await call({ task: 'drop table', input: {} }); T('unknown task -> 400', r.c === 400);
  r = await call({ task: 'course_outline', input: { topic: '   ' } }); T('empty topic -> 400', r.c === 400);
  r = await call({ task: 'course_outline', input: { topic: 'x' } }, { origin: 'https://evil.com' }); T('cross-origin refused', r.c === 403);
  r = await call(null, {}, 'GET'); T('GET reports ai available + tasks', r.j.ai === true && r.j.tasks.includes('lesson'));
  env({ GEMINI_API_KEY: 'k', SUPABASE_URL: 'https://p.supabase.co', SUPABASE_ANON_KEY: 'a', AI_ALLOWED_EMAILS: 'someone@else.org' });
  r = await call({ task: 'course_outline', input: { topic: 'x' } }); T('email allowlist enforced', r.c === 403 && r.j.error === 'not_allowed');
  // provider chain
  env({ GEMINI_API_KEY: 'k', ANTHROPIC_API_KEY: 'k', SUPABASE_URL: 'https://p.supabase.co', SUPABASE_ANON_KEY: 'a', AI_ALLOWED_EMAILS: 'ed@nexora.org' });
  const calls = []; h._providers.anthropic = async (a) => { calls.push('anthropic'); return { text: 'sorry I cannot', model: 'm1' }; };
  h._providers.gemini = async (a) => { calls.push('gemini'); return { text: '```json\n' + JSON.stringify(good.outline) + '\n```', model: 'g1' }; };
  r = await call({ task: 'course_outline', input: { topic: 'Cyber safety', lang: 'en' } });
  T('bad first provider -> retried then falls through to next', r.j.ok && r.j.provider === 'gemini' && calls.join() === 'anthropic,anthropic,gemini');
  T('response flags AI-generated + validated output', r.j.ai_generated === true && r.j.output.lessons.length === 3);
  let seen = ''; h._providers.anthropic = async (a) => { seen = a.user; return seen.includes('rejected') ? { text: JSON.stringify(good.lesson), model: 'm2' } : { text: '{"content_md":"short","quiz":[]}', model: 'm2' }; };
  r = await call({ task: 'lesson', input: { course_title: 'C', lesson_title: 'L', index: 1, objectives: ['o'], outline: ['L'] } });
  T('invalid answer is retried WITH the error and then accepted', r.j.ok && r.j.provider === 'anthropic' && seen.includes('rejected'));
  h._providers.anthropic = async () => { throw new Error('http 500'); }; h._providers.gemini = async () => ({ text: 'nope', model: 'g' });
  r = await call({ task: 'course_outline', input: { topic: 'x' } }); T('all providers failing -> ai_failed with reasons', r.j.error === 'ai_failed' && r.j.tried.length >= 4);
  h._providers.anthropic = async () => null; h._providers.gemini = async () => ({ text: JSON.stringify(good.outline), model: 'g' });
  r = await call({ task: 'course_outline', input: { topic: 'x' } }); T('unconfigured provider is skipped', r.j.ok && r.j.provider === 'gemini');
  // rate limit (10/min)
  let last; for (let i = 0; i < 12; i++) last = await call({ task: 'course_outline', input: { topic: 'x' } }); T('per-user rate limit (429)', last.c === 429);

  // ---- self-hosted model: NO API key, OpenAI-compatible server (Ollama / llama.cpp / vLLM)
  env({ OPENAI_BASE_URL: 'http://localhost:11434/v1', OPENAI_MODEL: 'qwen2.5:7b-instruct', SUPABASE_URL: 'https://p.supabase.co', SUPABASE_ANON_KEY: 'a', AI_PROVIDERS: 'openai' });
  h._providers.openai = require('../../api/ai.js')._providers.openai;
  const seenReq = []; const realFetch = global.fetch;
  global.fetch = async (u, o) => { if (u.includes('/auth/v1/user')) return { ok: true, json: async () => ({ id: 'u2', email: 'x@y.z' }) }; seenReq.push({ u, h: o.headers, b: JSON.parse(o.body) }); return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(good.outline) } }] }) }; };
  r = await call({ task: 'course_outline', input: { topic: 'x' } });
  T('self-hosted model works with NO api key', r.j.ok && r.j.provider === 'openai' && r.j.model === 'qwen2.5:7b-instruct');
  T('no Authorization header is sent when there is no key', seenReq.length === 1 && !seenReq[0].h.Authorization && seenReq[0].u === 'http://localhost:11434/v1/chat/completions');
  global.fetch = realFetch;
  // ---- CORS for a gateway hosted separately from the site
  env({ OPENAI_BASE_URL: 'http://localhost:11434/v1', OPENAI_MODEL: 'm', SUPABASE_URL: 'https://p.supabase.co', SUPABASE_ANON_KEY: 'a', AI_CORS_ORIGIN: 'https://site.vercel.app' });
  r = await call(null, { origin: 'https://site.vercel.app' }, 'OPTIONS'); T('preflight from the configured site is allowed', r.c === 204);
  r = await call(null, { origin: 'https://evil.com' }, 'OPTIONS'); T('preflight from any other origin is refused', r.c === 403);
  console.log(`\n${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
