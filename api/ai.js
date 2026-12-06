// Nexora AI gateway (Vercel serverless). ONE endpoint, many model providers.
//
//   POST /api/ai   Authorization: Bearer <Supabase user JWT>
//   { "task": "course_outline" | "lesson", "input": { ... } }
//
// Providers are tried in order (env AI_PROVIDERS, default "anthropic,gemini,openai"):
//   anthropic -> Claude via the official SDK        (ANTHROPIC_API_KEY, optional ANTHROPIC_MODEL / ANTHROPIC_EFFORT)
//   gemini    -> Google Gemini (REST)               (GEMINI_API_KEY, optional GEMINI_MODEL)
//   openai    -> ANY OpenAI-compatible host: this is how Meta's Llama models (Together, Groq, OpenRouter, a
//                self-hosted vLLM/Ollama/llama.cpp...) plug in. (OPENAI_BASE_URL + OPENAI_MODEL, and OPENAI_API_KEY only if the host needs one:
//                a model you run yourself needs NO key)
// A provider without a key is skipped. Every answer is validated against the task's schema; an invalid or failed
// answer is retried once with the error, then the next provider is tried. Nothing is stored here: the caller
// saves drafts in the database, where RLS and the publish gate (a human admin) apply.
'use strict';

/* ------------------------------ schemas ------------------------------ */
const STR = (min, max) => ({ type: 'string', minLength: min, maxLength: max });
const SCHEMAS = {
  course_outline: {
    type: 'object', additionalProperties: false, required: ['title', 'summary', 'objectives', 'lessons'],
    properties: {
      title: STR(3, 140), summary: STR(20, 900),
      objectives: { type: 'array', minItems: 3, maxItems: 6, items: STR(5, 200) },
      lessons: {
        type: 'array', minItems: 3, maxItems: 10,
        items: { type: 'object', additionalProperties: false, required: ['title', 'objectives'],
          properties: { title: STR(3, 160), objectives: { type: 'array', minItems: 1, maxItems: 4, items: STR(5, 200) } } }
      }
    }
  },
  lesson: {
    type: 'object', additionalProperties: false, required: ['content_md', 'quiz'],
    properties: {
      content_md: STR(300, 12000),
      quiz: {
        type: 'array', minItems: 3, maxItems: 6,
        items: { type: 'object', additionalProperties: false, required: ['q', 'options', 'answer', 'explanation'],
          properties: { q: STR(5, 300), options: { type: 'array', minItems: 4, maxItems: 4, items: STR(1, 200) },
            answer: { type: 'integer', minimum: 0, maximum: 3 }, explanation: STR(5, 400) } }
      }
    }
  }
};

// Small JSON-schema subset validator (type, required, additionalProperties, min/max, items) + semantic checks.
function validate(v, s, path = '$') {
  const err = (m) => { throw new Error(path + ': ' + m); };
  if (s.type === 'object') {
    if (!v || typeof v !== 'object' || Array.isArray(v)) err('expected object');
    for (const k of s.required || []) if (!(k in v)) err('missing "' + k + '"');
    for (const k of Object.keys(v)) { if (s.properties[k]) validate(v[k], s.properties[k], path + '.' + k); else if (s.additionalProperties === false) err('unexpected "' + k + '"'); }
  } else if (s.type === 'array') {
    if (!Array.isArray(v)) err('expected array');
    if (v.length < (s.minItems || 0) || v.length > (s.maxItems ?? 1e9)) err('length ' + v.length + ' out of range');
    v.forEach((x, i) => validate(x, s.items, path + '[' + i + ']'));
  } else if (s.type === 'string') {
    if (typeof v !== 'string') err('expected string');
    if (v.length < (s.minLength || 0) || v.length > (s.maxLength ?? 1e9)) err('string length ' + v.length + ' out of range');
  } else if (s.type === 'integer') {
    if (!Number.isInteger(v) || v < s.minimum || v > s.maximum) err('expected integer ' + s.minimum + '..' + s.maximum);
  }
  return v;
}
function semantic(task, out) {
  if (task === 'lesson') {
    out.quiz.forEach((q, i) => {
      if (new Set(q.options.map((o) => o.trim().toLowerCase())).size !== 4) throw new Error('quiz[' + i + ']: options must be distinct');
    });
  }
  return out;
}

/* ------------------------------ prompts ------------------------------ */
const LANGS = { ar: 'Arabic (clear Modern Standard Arabic, simple wording; keep technical terms in English where people use them)', en: 'English' };
const SYSTEM = (lang) => [
  'You are a curriculum designer and teacher for Nexora Academy (AI, cybersecurity, data and digital skills).',
  'Write in ' + (LANGS[lang] || LANGS.en) + '.',
  'Teach practically: short explanations, concrete examples, small exercises the learner can do alone.',
  'Never invent statistics, citations, URLs, laws, prices, company names or certifications. If you are unsure of a fact, leave it out or say it depends.',
  'Do not claim the course is accredited or internationally recognised.',
  'For security topics teach DEFENCE and awareness only; no step-by-step attack instructions.',
  'For health, legal or financial topics give general education only and tell the learner to consult a qualified professional.',
  'Return ONLY the JSON object requested. No markdown fences, no commentary.'
].join('\n');
const clip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);
const PROMPTS = {
  course_outline: (i) => 'Design a course outline.\nTopic: ' + clip(i.topic, 200) + '\nAudience: ' + clip(i.audience || 'beginners', 200) +
    '\nLevel: ' + clip(i.level || 'beginner', 20) + '\nNumber of lessons: ' + Math.min(Math.max(parseInt(i.lessons, 10) || 5, 3), 10) +
    '\nEach lesson must build on the previous one and be completable in about 20-30 minutes.\nJSON keys: title, summary, objectives[], lessons[{title, objectives[]}].',
  lesson: (i) => 'Write lesson ' + (parseInt(i.index, 10) || 1) + ' of the course "' + clip(i.course_title, 140) + '".\nLesson title: ' + clip(i.lesson_title, 160) +
    '\nLearning objectives: ' + (Array.isArray(i.objectives) ? i.objectives.slice(0, 4).map((x) => clip(x, 200)).join(' | ') : '') +
    '\nFull lesson list (for continuity): ' + (Array.isArray(i.outline) ? i.outline.slice(0, 10).map((x) => clip(x, 120)).join(' | ') : '') +
    '\nLevel: ' + clip(i.level || 'beginner', 20) +
    '\nContent: Markdown, 400-900 words, with headings, a worked example and a short practice exercise.' +
    '\nQuiz: 3-5 multiple-choice questions, exactly 4 distinct options each, one correct option; "answer" is the 0-based index of the correct option; add a one-sentence explanation. Vary the position of the correct option.' +
    '\nJSON keys: content_md, quiz[{q, options[4], answer, explanation}].'
};

/* ------------------------------ providers ------------------------------ */
const FALLBACK_OK = new Set(['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5']);
async function anthropicProvider({ system, user, schema, maxTokens }) {
  const key = process.env.ANTHROPIC_API_KEY; if (!key) return null;
  const Anthropic = require('@anthropic-ai/sdk'); const Client = Anthropic.default || Anthropic;
  const client = new Client({ apiKey: key, timeout: 55000, maxRetries: 1 });
  const model = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';
  const req = {
    model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }],
    output_config: { effort: process.env.ANTHROPIC_EFFORT || 'medium', format: { type: 'json_schema', schema } }
  };
  // Safety-classifier fallback handled server-side where the model supports it.
  const r = FALLBACK_OK.has(model)
    ? await client.beta.messages.create({ ...req, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
    : await client.messages.create(req);
  if (r.stop_reason === 'refusal') throw new Error('model refused this request');
  if (r.stop_reason === 'max_tokens') throw new Error('output truncated');
  return { text: r.content.filter((b) => b.type === 'text').map((b) => b.text).join(''), model: r.model || model };
}
async function postJson(url, headers, body, ms) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms || parseInt(process.env.AI_TIMEOUT_MS, 10) || 50000);
  try {
    const r = await fetch(url, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, headers), body: JSON.stringify(body), signal: ctl.signal });
    let j = null; try { j = await r.json(); } catch (e) { /* non-JSON error body */ }
    if (!r.ok) throw new Error('http ' + r.status + ((j && j.error && (j.error.message || j.error)) ? ': ' + String(j.error.message || j.error).slice(0, 160) : ''));
    return j;
  } finally { clearTimeout(t); }
}
async function geminiProvider({ system, user, maxTokens }) {
  const key = process.env.GEMINI_API_KEY; if (!key) return null;
  // GEMINI_MODEL may list several models, comma separated: they are tried in order when one is overloaded (503/429) or slow.
  const models = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').split(',').map((m) => m.trim()).filter(Boolean);
  const budget = parseInt(process.env.AI_TIMEOUT_MS, 10) || 50000, each = Math.max(8000, Math.floor(budget / models.length));
  const errs = [];
  for (const model of models) {
    try {
      const j = await postJson('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', { 'x-goog-api-key': key }, {
        systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: maxTokens, responseMimeType: 'application/json' }
      }, each);
      const c = j && j.candidates && j.candidates[0];
      const text = c && c.content && c.content.parts ? c.content.parts.map((p) => p.text || '').join('') : '';
      if (!text) throw new Error('empty answer');
      return { text, model };
    } catch (e) { errs.push(model + ': ' + (e && e.message || e)); }
  }
  throw new Error(errs.join(' | '));
}
async function openaiProvider({ system, user, maxTokens }) {
  const base = (process.env.OPENAI_BASE_URL || '').replace(/\/$/, ''), key = process.env.OPENAI_API_KEY, model = process.env.OPENAI_MODEL;
  if (!base || !model) return null;                        // key is optional: self-hosted models need none
  const auth = key ? { Authorization: 'Bearer ' + key } : {};
  const body = { model, temperature: 0.4, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] };
  let j;
  try { j = await postJson(base + '/chat/completions', auth, Object.assign({ response_format: { type: 'json_object' } }, body)); }
  catch (e) { if (!/http 400/.test(e.message)) throw e; j = await postJson(base + '/chat/completions', auth, body); }   // host without JSON mode
  const text = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  if (!text) throw new Error('empty answer');
  return { text, model };
}
const PROVIDERS = { anthropic: anthropicProvider, gemini: geminiProvider, openai: openaiProvider };

function extractJson(text) {
  let t = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('no JSON object in answer');
  return JSON.parse(t.slice(a, b + 1));
}

async function generate(task, input) {
  const schema = SCHEMAS[task], lang = input && input.lang === 'en' ? 'en' : 'ar';
  const order = (process.env.AI_PROVIDERS || 'anthropic,gemini,openai').split(',').map((s) => s.trim()).filter((s) => module.exports._providers[s]);
  const maxTokens = task === 'lesson' ? 7000 : 3000; const tried = [];
  for (const name of order) {
    let prompt = PROMPTS[task](input || {});
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await module.exports._providers[name]({ system: SYSTEM(lang), user: prompt, schema, maxTokens });
        if (!r) { tried.push(name + ': not configured'); break; }
        const out = semantic(task, validate(extractJson(r.text), schema));
        return { provider: name, model: r.model, output: out, tried };
      } catch (e) {
        tried.push(name + ': ' + String(e.message).slice(0, 140));
        prompt += '\n\nYour previous answer was rejected (' + String(e.message).slice(0, 200) + '). Return a corrected JSON object only.';
      }
    }
  }
  const err = new Error('all providers failed'); err.tried = tried; throw err;
}

/* ------------------------------ guards ------------------------------ */
const hits = new Map();
function limited(uid) {
  const now = Date.now(), arr = (hits.get(uid) || []).filter((t) => now - t < 86400000);
  const lastMin = arr.filter((t) => now - t < 60000).length;
  if (lastMin >= 10 || arr.length >= 80) { hits.set(uid, arr); return true; }
  arr.push(now); hits.set(uid, arr); if (hits.size > 5000) hits.clear(); return false;
}
async function whoami(token) {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/(rest|auth)\/v1.*$/, '').replace(/\/+$/, ''), anon = (process.env.SUPABASE_ANON_KEY || '').trim();
  if (!url || !anon) return { error: 'auth_not_configured' };
  if (!token) return { error: 'unauthorized' };
  try {
    const r = await fetch(url + '/auth/v1/user', { headers: { apikey: anon, Authorization: 'Bearer ' + token } });
    if (!r.ok) return { error: 'unauthorized', why: r.status };   // why = HTTP status from Supabase (a number only, safe to show)
    const u = await r.json(); return u && u.id ? { id: u.id, email: String(u.email || '').toLowerCase() } : { error: 'unauthorized' };
  } catch (e) { return { error: 'auth_unreachable' }; }
}
function sameOrigin(req) {
  const o = req.headers.origin; if (!o) return true;
  const extra = (process.env.AI_CORS_ORIGIN || '').split(',').map((x) => x.trim()).filter(Boolean);   // site origin(s) when this gateway runs on its own server
  if (extra.includes(o)) return true;
  try { return new URL(o).host === req.headers.host; } catch (e) { return false; }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
  const origin = req.headers.origin;
  if (origin && sameOrigin(req)) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization'); res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS'); }
  if (req.method === 'OPTIONS') { if (!sameOrigin(req)) return res.status(403).json({ ok: false, error: 'forbidden' }); res.status(204); return typeof res.end === 'function' ? res.end() : res.json({}); }
  const configured = order => order.some((n) => ({ anthropic: !!process.env.ANTHROPIC_API_KEY, gemini: !!process.env.GEMINI_API_KEY, openai: !!(process.env.OPENAI_BASE_URL && process.env.OPENAI_MODEL) })[n]);
  const order = (process.env.AI_PROVIDERS || 'anthropic,gemini,openai').split(',').map((s) => s.trim());
  if (req.method === 'GET') return res.status(200).json({ ai: configured(order), tasks: Object.keys(SCHEMAS) });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method' });
  if (!sameOrigin(req)) return res.status(403).json({ ok: false, error: 'forbidden' });
  if (!configured(order)) return res.status(200).json({ ok: false, error: 'no_provider' });
  const auth = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const me = await whoami(auth);
  if (me.error) return res.status(me.error === 'unauthorized' ? 401 : 503).json({ ok: false, error: me.error, why: me.why });
  const allow = (process.env.AI_ALLOWED_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  if (allow.length && !allow.includes(me.email)) return res.status(403).json({ ok: false, error: 'not_allowed' });
  if (limited(me.id)) return res.status(429).json({ ok: false, error: 'rate' });
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || !SCHEMAS[b.task] || !b.input || typeof b.input !== 'object') return res.status(400).json({ ok: false, error: 'bad_request' });
  if (b.task === 'course_outline' && !clip(b.input.topic, 200)) return res.status(400).json({ ok: false, error: 'topic_required' });
  if (b.task === 'lesson' && (!clip(b.input.course_title, 140) || !clip(b.input.lesson_title, 160))) return res.status(400).json({ ok: false, error: 'bad_request' });
  try {
    const r = await generate(b.task, b.input);
    return res.status(200).json({ ok: true, task: b.task, provider: r.provider, model: r.model, ai_generated: true, output: r.output });
  } catch (e) { return res.status(200).json({ ok: false, error: 'ai_failed', tried: e.tried || [] }); }
};
module.exports._providers = PROVIDERS;
module.exports._internals = { validate, extractJson, semantic, SCHEMAS, generate, SYSTEM, PROMPTS };
