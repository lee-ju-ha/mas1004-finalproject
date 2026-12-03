// 게임 서버: 정적 파일 제공 + AI(BAZE API Gateway) 호출 대행.
// API 키는 .env의 BAZE_API_KEY에서만 읽고, 브라우저로는 절대 보내지 않는다.
// 실행: npm start  →  http://localhost:8080
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { buildPrompt } = require('./js/prompts.js');

loadEnv(path.join(__dirname, '.env'));
const PORT = Number(process.env.PORT) || 8080;
const API_KEY = process.env.BAZE_API_KEY || '';
const MODEL = process.env.BAZE_MODEL || 'claude-sonnet-5';
const API_URL = 'https://factchat-cloud.mindlogic.ai/v1/gateway/chat/completions/';
const TIMEOUT_MS = 20000;

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

async function askModel(system, user, maxTokens) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL, max_tokens: maxTokens, temperature: 0.9,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      }),
    });
    if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = await res.json();
    const text = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!text) throw new Error('empty response');
    return String(text).trim();
  } finally { clearTimeout(timer); }
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const KINDS = ['commentary', 'match-reason', 'coach'];

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 200000) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function send(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/health') return send(res, 200, { ai: Boolean(API_KEY), model: MODEL });
  if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
    const kind = url.pathname.slice(5);
    if (!KINDS.includes(kind)) return send(res, 404, { error: 'unknown' });
    if (!API_KEY) return send(res, 503, { error: 'BAZE_API_KEY가 .env에 없어요' });
    try {
      const payload = JSON.parse(await readBody(req));
      const p = buildPrompt(kind, payload);
      const text = await askModel(p.system, p.user, p.maxTokens);
      return send(res, 200, { text });
    } catch (e) {
      console.error(`[AI ${kind}]`, e.message);
      return send(res, 502, { error: 'AI 호출 실패' });
    }
  }
  // 정적 파일
  let file = path.normalize(path.join(__dirname, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname)));
  const rel = path.relative(__dirname, file);
  if (rel.startsWith('..') || rel.startsWith('.env') || rel.startsWith('.git') || rel.startsWith('node_modules')) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`⚾ 스프링캠프: http://localhost:${PORT}`);
    console.log(API_KEY ? `AI 연결됨 (모델 ${MODEL})` : 'AI 키 없음: .env에 BAZE_API_KEY를 넣으면 AI 문장이 나와요. 지금은 기본 문장으로 진행돼요.');
  });
}
module.exports = { server, askModel };
