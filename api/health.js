const { MODEL } = require('./_baze.js');
const { upstash } = require('./_league.js');
// league: 리그 순위 저장소(Upstash)가 연결됐는지 (키 값은 보내지 않음)
module.exports = (req, res) => res.status(200).json({ ai: Boolean(process.env.BAZE_API_KEY), model: MODEL, league: Boolean(upstash()) });
