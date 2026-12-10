// /api/retired  GET: 모든 구단 영구결번 목록, POST: 은퇴 선수 등록 (같은 구단·번호가 이미 있으면 409)
const { upstash } = require('./_league.js');
const { handle } = require('./_retired.js');

module.exports = async (req, res) => {
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress;
  try {
    const [status, json] = await handle(upstash(), req.method, body, ip);
    res.setHeader('Cache-Control', 'no-store');
    res.status(status).json(json);
  } catch (e) {
    console.error('[retired]', e.message);
    res.status(200).json({ ok: false, error: 'store failed' });
  }
};
