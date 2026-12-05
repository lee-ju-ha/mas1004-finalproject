const { MODEL } = require('./_baze.js');
const { upstash } = require('./_league.js');
// league: 리그 순위 저장소(Upstash)가 연결됐는지. ?check 를 붙이면 실제로 한 번 읽어 보고 결과(에러 문구)를 알려 줌. 키 값은 보내지 않음
module.exports = async (req, res) => {
  const store = upstash(), out = { ai: Boolean(process.env.BAZE_API_KEY), model: MODEL, league: Boolean(store) };
  if (store && /[?&]check\b/.test(req.url || '')) {
    try { await store.hgetall(); out.leagueRead = 'ok'; } catch (e) { out.leagueRead = String(e.message).slice(0, 120); }
  }
  res.status(200).json(out);
};
