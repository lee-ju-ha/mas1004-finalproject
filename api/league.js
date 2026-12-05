// /api/league  GET: 모든 유저 결과로 만든 구단별 승·무·패, POST: 경기 결과 하나 기록
const { upstash, handle } = require('./_league.js');

module.exports = async (req, res) => {
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress;
  try {
    const [status, json] = await handle(upstash(), req.method, body, ip);
    res.setHeader('Cache-Control', 'no-store');
    res.status(status).json(json);
  } catch (e) {
    console.error('[league]', e.message);
    res.status(200).json({ ok: false, error: 'store failed' }); // 200으로 답해 화면은 순위표만 숨김
  }
};
