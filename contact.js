// Vercel serverless function: contact / registration / newsletter forms.
// Delivery (set at least one in Vercel -> Settings -> Environment Variables):
//   RESEND_API_KEY + CONTACT_TO   -> email via Resend (optional CONTACT_FROM, must be a verified sender)
//   CONTACT_WEBHOOK_URL           -> JSON POST (Google Apps Script, Zapier, Make, Slack/Discord-compatible, etc.)
//   SUPABASE_URL + SUPABASE_SERVICE_KEY -> store every submission in the `leads` table (see db/schema.sql)
// Nothing is stored by this function and no secret reaches the browser.
'use strict';

const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 60000);
  if (arr.length >= 5) { hits.set(ip, arr); return true; }
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return false;
}
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;
  try { return new URL(o).host === req.headers.host; } catch (e) { return false; }
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function post(url, opts) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 12000);
  try { return await fetch(url, Object.assign({ signal: ctl.signal }, opts)); } finally { clearTimeout(t); }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method' });
  if (!sameOrigin(req)) return res.status(403).json({ ok: false, error: 'forbidden' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b !== 'object') return res.status(400).json({ ok: false, error: 'invalid' });
  if (b.website) return res.status(200).json({ ok: true }); // honeypot: silently drop bots

  const ip = String((req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket.remoteAddress || 'x').trim();
  if (limited(ip)) return res.status(429).json({ ok: false, error: 'rate' });

  const type = ['contact', 'register', 'newsletter'].includes(b.type) ? b.type : 'contact';
  const d = {
    type,
    name: clip(b.name, 100), email: clip(b.email, 160), phone: clip(b.phone, 30),
    topic: clip(b.topic, 80), intent: clip(b.intent, 160), message: clip(b.message, type === 'register' ? 1000 : 2000)
  };
  if (!EMAIL.test(d.email) || (type !== 'newsletter' && d.name.length < 2) || (type === 'contact' && d.message.length < 3))
    return res.status(400).json({ ok: false, error: 'invalid' });

  const key = process.env.RESEND_API_KEY, to = process.env.CONTACT_TO, hook = process.env.CONTACT_WEBHOOK_URL;
  const dbUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/(rest|auth)\/v1.*$/, '').replace(/\/+$/, ''), dbKey = process.env.SUPABASE_SERVICE_KEY;
  const useDb = !!(dbUrl && dbKey), useMail = !!(key && to);
  if (!useDb && !useMail && !hook) return res.status(200).json({ ok: false, error: 'not_configured' });

  const subject = '[Nexora] ' + ({ contact: 'رسالة تواصل', register: 'تسجيل جديد', newsletter: 'اشتراك نشرة' }[type]) + (d.name && d.name !== '-' ? ' - ' + d.name : '');
  const rows = [['النوع', type], ['الاسم', d.name], ['البريد', d.email], ['الهاتف', d.phone], ['الموضوع', d.topic], ['البرنامج/الزر', d.intent], ['الرسالة', d.message]].filter(r => r[1]);
  try {
    let ok = false;
    // 1) Database (source of truth): service key stays on the server, never reaches the browser.
    if (useDb) {
      try {
        const r = await post(dbUrl + '/rest/v1/leads', {
          method: 'POST',
          headers: Object.assign({ 'Content-Type': 'application/json', apikey: dbKey, Prefer: 'return=minimal' }, /^eyJ/.test(dbKey) ? { Authorization: 'Bearer ' + dbKey } : {}),   // new-style secret keys (sb_secret_...) use apikey only
          body: JSON.stringify({ kind: type, name: d.name, email: d.email, phone: d.phone, topic: d.topic, intent: d.intent, message: d.message })
        });
        ok = r.ok || ok;
      } catch (e) { /* fall through to email/webhook */ }
    }
    // 2) Email notification (also acts as a fallback if the database call failed).
    if (useMail) {
      try {
        const r = await post('https://api.resend.com/emails', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          body: JSON.stringify({
            from: process.env.CONTACT_FROM || 'Nexora <onboarding@resend.dev>',
            to: to.split(',').map(s => s.trim()).filter(Boolean),
            reply_to: d.email, subject,
            html: '<div dir="rtl" style="font-family:sans-serif"><table cellpadding="6">' + rows.map(r => '<tr><td><b>' + esc(r[0]) + '</b></td><td>' + esc(r[1]).replace(/\n/g, '<br>') + '</td></tr>').join('') + '</table></div>'
          })
        });
        ok = r.ok || ok;
      } catch (e) { /* ignore */ }
    }
    // 3) Webhook only if nothing else worked.
    if (!ok && hook) {
      const r = await post(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ subject, text: subject + '\n' + rows.map(r => r[0] + ': ' + r[1]).join('\n'), at: new Date().toISOString() }, d)) });
      ok = r.ok;
    }
    return res.status(200).json(ok ? { ok: true } : { ok: false, error: 'upstream' });
  } catch (e) { return res.status(200).json({ ok: false, error: 'upstream' }); }
};
