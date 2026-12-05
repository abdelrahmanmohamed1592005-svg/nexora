// Build a fine-tuning dataset (JSONL, chat format) from HUMAN-APPROVED courses only.
// Uses the exact same system prompt / task prompts as api/ai.js, so the tuned model learns the real task.
//   SUPABASE_URL=... SUPABASE_SERVICE_KEY=... node tools/finetune/export-dataset.cjs > nexora-sft.jsonl
// Only courses that are published AND have a reviewer are exported; every example is re-validated against the schema.
'use strict';
const { _internals: I } = require('../../api/ai.js');
async function get(path) {
  const url = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_KEY;
  const r = await fetch(url + '/rest/v1' + path, { headers: { apikey: key, Authorization: 'Bearer ' + key } });
  if (!r.ok) throw new Error('http ' + r.status + ' for ' + path); return r.json();
}
function examples(course, lessons, keys) {
  const out = [], lang = course.lang === 'en' ? 'en' : 'ar', sys = I.SYSTEM(lang);
  const ex = (user, obj, schema, task) => {
    try { I.semantic(task, I.validate(obj, schema)); } catch (e) { return; }      // never train on data that fails our own rules
    out.push({ messages: [{ role: 'system', content: sys }, { role: 'user', content: user }, { role: 'assistant', content: JSON.stringify(obj) }] });
  };
  const titles = lessons.map((l) => l.title);
  ex(I.PROMPTS.course_outline({ topic: course.title, audience: 'learners', level: course.level, lessons: lessons.length }),
    { title: course.title, summary: course.summary, objectives: course.objectives || [], lessons: lessons.map((l) => ({ title: l.title, objectives: l.objectives || [] })) }, I.SCHEMAS.course_outline, 'course_outline');
  for (const l of lessons) {
    const k = keys[l.id]; if (!k || !Array.isArray(l.quiz) || l.quiz.length !== k.answers.length) continue;
    ex(I.PROMPTS.lesson({ course_title: course.title, lesson_title: l.title, objectives: l.objectives, outline: titles, index: l.idx, level: course.level }),
      { content_md: l.content_md, quiz: l.quiz.map((q, i) => ({ q: q.q, options: q.options, answer: k.answers[i], explanation: (k.explanations || [])[i] || '-' })) }, I.SCHEMAS.lesson, 'lesson');
  }
  return out;
}
async function main(getter = get) {
  const courses = await getter('/courses?select=*&status=eq.published&reviewed_by=not.is.null');
  const lines = [];
  for (const c of courses) {
    const lessons = await getter('/lessons?select=*&course_id=eq.' + c.id + '&order=idx');
    const ks = await getter('/quiz_keys?select=*&lesson_id=in.(' + lessons.map((l) => l.id).join(',') + ')'); const keys = {}; ks.forEach((k) => { keys[k.lesson_id] = k; });
    examples(c, lessons, keys).forEach((e) => lines.push(JSON.stringify(e)));
  }
  return lines;
}
module.exports = { examples, main };
if (require.main === module) main().then((l) => { process.stdout.write(l.join('\n') + '\n'); console.error(l.length + ' examples exported'); }, (e) => { console.error(e.message); process.exit(1); });
