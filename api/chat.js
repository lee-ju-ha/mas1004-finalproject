const { askModel, validate } = require('./_baze.js');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!process.env.BAZE_API_KEY) return res.status(503).json({ error: 'no key' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const p = validate(body);
  if (!p) return res.status(400).json({ error: 'bad request' });
  try {
    res.status(200).json({ text: await askModel(p.system, p.user, p.maxTokens) });
  } catch (e) {
    console.error('[AI]', e.message);
    res.status(502).json({ error: 'AI 호출 실패' });
  }
};
