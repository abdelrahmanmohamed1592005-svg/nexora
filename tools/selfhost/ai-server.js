// Run the AI gateway on YOUR OWN server (next to your own model), with no Vercel time limit.
//   AI_CORS_ORIGIN=https://your-site.vercel.app OPENAI_BASE_URL=http://localhost:11434/v1 OPENAI_MODEL=qwen2.5:7b-instruct \
//   SUPABASE_URL=... SUPABASE_ANON_KEY=... AI_TIMEOUT_MS=300000 node tools/selfhost/ai-server.js
// Then set aiUrl in config.js to https://your-server/api/ai
'use strict';
const http = require('http');
const handler = require('../../api/ai.js');
const PORT = parseInt(process.env.PORT, 10) || 8787;
http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url !== '/api/ai') { res.writeHead(404).end('not found'); return; }
  let raw = '';
  req.on('data', (c) => { raw += c; if (raw.length > 200000) req.destroy(); });
  req.on('end', async () => {
    let body = null; if (raw) { try { body = JSON.parse(raw); } catch (e) { /* handler answers 400 */ } }
    const headers = {}; let code = 200;
    const shim = {
      setHeader: (k, v) => { headers[k] = v; },
      status(c) { code = c; return this; },
      json(o) { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json' }, headers)); res.end(JSON.stringify(o)); return this; },
      end() { res.writeHead(code, headers); res.end(); }
    };
    try { await handler({ method: req.method, headers: req.headers, body }, shim); }
    catch (e) { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: 'server' })); }
  });
}).listen(PORT, () => console.log('Nexora AI gateway on :' + PORT));
