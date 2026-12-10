// 게임2 리그 순위: 모든 유저의 경기 결과를 구단별 승·무·패로 모은다.
// 저장소는 Upstash Redis (Vercel Storage에서 연결하면 환경 변수가 자동으로 들어옴). 없으면 null → 화면은 순위표를 숨김.
// 개인 정보는 받지 않고, 구단 id·결과·점수만 받는다.
const TEAM_IDS = ['kia', 'samsung', 'lg', 'doosan', 'kt', 'ssg', 'lotte', 'hanwha', 'nc', 'kiwoom'];
const KEY = 'league:v1';
const RATE_MAX = 6, RATE_WINDOW = 600; // 한 IP당 10분에 6경기까지

// 보낸 결과가 말이 되는지 검사. 맞으면 정리된 값, 아니면 null
function validate(body) {
  const { team, opponent, result, us, them } = body || {};
  if (!TEAM_IDS.includes(team) || !TEAM_IDS.includes(opponent) || team === opponent) return null;
  if (!['W', 'D', 'L'].includes(result)) return null;
  if (!Number.isInteger(us) || !Number.isInteger(them) || us < 0 || them < 0 || us > 40 || them > 40) return null;
  if ((result === 'W') !== (us > them) || (result === 'L') !== (us < them) || (result === 'D') !== (us === them)) return null;
  return { team, opponent, result, us, them };
}
const OPPOSITE = { W: 'L', L: 'W', D: 'D' };

// Upstash REST 저장소 (설치할 패키지 없음, fetch만 사용)
function upstash() {
  // Vercel이 붙이는 이름은 앞부분(Custom Prefix)에 따라 달라짐: KV_REST_API_URL, STORAGE_KV_REST_API_URL, UPSTASH_REDIS_REST_URL 등
  const find = ends => { const k = Object.keys(process.env).find(n => ends.some(e => n === e || n.endsWith('_' + e)) && process.env[n]); return k ? process.env[k] : ''; };
  const url = find(['KV_REST_API_URL', 'REDIS_REST_URL', 'REST_API_URL']);
  const token = find(['KV_REST_API_TOKEN', 'REDIS_REST_TOKEN', 'REST_API_TOKEN']);
  if (!url || !token) return null;
  const call = async cmds => {
    const res = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds),
    });
    if (!res.ok) throw new Error(`store ${res.status} ${(await res.text()).slice(0, 80)}`);
    const out = await res.json();
    const bad = out.find(r => r && r.error);
    if (bad) throw new Error(`store cmd ${bad.error}`.slice(0, 120));
    return out.map(r => r.result);
  };
  return {
    async hincr(fields) { await call(fields.map(f => ['HINCRBY', KEY, f, 1])); },
    async hgetall() { const [flat] = await call([['HGETALL', KEY]]); const o = {}; for (let i = 0; i + 1 < (flat || []).length; i += 2) o[flat[i]] = Number(flat[i + 1]); return o; },
    async rate(ip) { const [n] = await call([['INCR', `rl:${ip}`], ['EXPIRE', `rl:${ip}`, RATE_WINDOW, 'NX']]); return n; },
    // 영구결번(api/_retired.js)용: 비어 있을 때만 넣기(번호 중복 막기), 전부 읽기
    async hsetnx(key, field, value) { const [n] = await call([['HSETNX', key, field, value]]); return n === 1; },
    async hgetallRaw(key) { const [flat] = await call([['HGETALL', key]]); const o = {}; for (let i = 0; i + 1 < (flat || []).length; i += 2) o[flat[i]] = flat[i + 1]; return o; },
  };
}

// 로컬 실행·테스트용 메모리 저장소
function memoryStore() {
  const h = {}, rl = {}, hk = {};
  return {
    async hincr(fields) { for (const f of fields) h[f] = (h[f] || 0) + 1; },
    async hgetall() { return { ...h }; },
    async rate(ip) { rl[ip] = (rl[ip] || 0) + 1; return rl[ip]; },
    async hsetnx(key, field, value) { const m = hk[key] || (hk[key] = {}); if (field in m) return false; m[field] = value; return true; },
    async hgetallRaw(key) { return { ...(hk[key] || {}) }; },
  };
}

// {"kia:W": 3, ...} → { kia: {W,D,L}, ... }
function toTeams(flat) {
  const teams = {};
  for (const id of TEAM_IDS) teams[id] = { W: flat[`${id}:W`] || 0, D: flat[`${id}:D`] || 0, L: flat[`${id}:L`] || 0 };
  return teams;
}

// GET → 순위 데이터, POST → 결과 기록. 저장소가 없으면 503
async function handle(store, method, body, ip) {
  if (!store) return [503, { ok: false, error: 'no store' }];
  if (method === 'GET') return [200, { ok: true, teams: toTeams(await store.hgetall()) }];
  if (method !== 'POST') return [405, { ok: false }];
  const r = validate(body);
  if (!r) return [400, { ok: false, error: 'bad result' }];
  if ((await store.rate(ip || 'unknown')) > RATE_MAX) return [429, { ok: false, error: 'too many' }];
  await store.hincr([`${r.team}:${r.result}`, `${r.opponent}:${OPPOSITE[r.result]}`]); // 내 구단과 상대 구단 둘 다 기록
  return [200, { ok: true, teams: toTeams(await store.hgetall()) }];
}

module.exports = { TEAM_IDS, validate, upstash, memoryStore, toTeams, handle, RATE_MAX };
