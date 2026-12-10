// 게임 서버: 정적 파일 제공 + AI(BAZE API Gateway) 호출 대행.
// API 키는 .env의 BAZE_API_KEY에서만 읽고, 브라우저로는 절대 보내지 않는다.
// 실행: npm start  →  http://localhost:8080
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

loadEnv(path.join(__dirname, '.env'));
const { askModel, validate, MODEL } = require('./api/_baze.js');
const league = require('./api/_league.js');
const retired = require('./api/_retired.js');
const leagueStore = league.upstash() || league.memoryStore(); // 로컬에서는 메모리에 (껐다 켜면 사라짐)
const PORT = Number(process.env.PORT) || 8080;
const API_KEY = process.env.BAZE_API_KEY || '';

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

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
  if (url.pathname === '/api/league') {
    let body = null;
    if (req.method === 'POST') { try { body = JSON.parse(await readBody(req)); } catch (e) {} }
    try { const [status, json] = await league.handle(leagueStore, req.method, body, req.socket.remoteAddress); return send(res, status, json); }
    catch (e) { console.error('[league]', e.message); return send(res, 502, { ok: false }); }
  }
  if (url.pathname === '/api/retired') {
    let body = null;
    if (req.method === 'POST') { try { body = JSON.parse(await readBody(req)); } catch (e) {} }
    try { const [status, json] = await retired.handle(leagueStore, req.method, body, req.socket.remoteAddress); return send(res, status, json); }
    catch (e) { console.error('[retired]', e.message); return send(res, 502, { ok: false }); }
  }
  if (req.method === 'POST' && url.pathname === '/api/chat') {
    if (!API_KEY) return send(res, 503, { error: 'BAZE_API_KEY가 .env에 없어요' });
    try {
      const p = validate(JSON.parse(await readBody(req)));
      if (!p) return send(res, 400, { error: 'bad request' });
      const text = await askModel(p.system, p.user, p.maxTokens);
      return send(res, 200, { text });
    } catch (e) {
      console.error('[AI]', e.message);
      return send(res, 502, { error: 'AI 호출 실패' });
    }
  }
  // 정적 파일
  let file = path.normalize(path.join(__dirname, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname)));
  const rel = path.relative(__dirname, file);
  if (rel.startsWith('..') || rel.startsWith('.') || rel.startsWith('node_modules')) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); // /game2 → game2/index.html
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`⚾ Clutch Time: http://localhost:${PORT}`);
    console.log(API_KEY ? `AI 연결됨 (모델 ${MODEL})` : 'AI 키 없음: .env에 BAZE_API_KEY를 넣으면 AI 문장이 나와요. 지금은 기본 문장으로 진행돼요.');
  });
}
module.exports = { server };
