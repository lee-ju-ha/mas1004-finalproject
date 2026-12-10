// 영구결번: 은퇴한 선수를 모든 유저가 함께 보는 목록에 올린다. 저장소는 리그 순위와 같은 Upstash Redis.
// 구단마다 등번호 0~99, 같은 구단·같은 번호는 한 명만 (HSETNX로 먼저 온 사람만 저장)
const { TEAM_IDS } = require('./_league.js');
const { badName } = require('../js/season.js');
const KEY = 'retired:v1';
const POSITIONS = ['pitcher', 'infielder', 'outfielder', 'catcher'];
const RATE_MAX = 3; // 한 IP당 10분에 3번까지

const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
// 보낸 은퇴 기록 검사. 맞으면 정리된 값, 아니면 null
function validate(b) {
  if (!b || typeof b !== 'object') return null;
  const name = String(b.name || '').trim().slice(0, 10);
  if (!name || badName(name)) return null;
  if (!TEAM_IDS.includes(b.team) || !int(b.number, 0, 99) || !POSITIONS.includes(b.position)) return null;
  const r = b.record || {};
  if (![r.W, r.D, r.L].every(x => int(x, 0, 9999)) || r.W + r.D + r.L !== b.games || !int(b.games, 1, 9999)) return null;
  const rate = String(b.rate || '-').slice(0, 6), look = String(b.look || '').slice(0, 10);
  if (!/^(-|\.\d{3}|1\.000|\d{1,3}\.\d{2})$/.test(rate)) return null;
  return { name, team: b.team, number: b.number, position: b.position, games: b.games, record: { W: r.W, D: r.D, L: r.L }, rate, look,
    date: new Date().toISOString().slice(0, 10) };
}
// { kia: [{number, name, ...}, ...], ... } 번호 순
function toList(raw) {
  const teams = Object.fromEntries(TEAM_IDS.map(t => [t, []]));
  for (const v of Object.values(raw)) { try { const e = JSON.parse(v); if (teams[e.team]) teams[e.team].push(e); } catch (err) {} }
  for (const t of TEAM_IDS) teams[t].sort((a, b) => a.number - b.number);
  return teams;
}
// GET → 목록, POST → 은퇴 등록. 저장소 없으면 503
async function handle(store, method, body, ip) {
  if (!store) return [503, { ok: false, error: 'no store' }];
  if (method === 'GET') return [200, { ok: true, teams: toList(await store.hgetallRaw(KEY)) }];
  if (method !== 'POST') return [405, { ok: false }];
  const e = validate(body);
  if (!e) return [400, { ok: false, error: 'bad entry' }];
  if ((await store.rate(`ret:${ip || 'unknown'}`)) > RATE_MAX) return [429, { ok: false, error: 'too many' }];
  const saved = await store.hsetnx(KEY, `${e.team}:${e.number}`, JSON.stringify(e));
  const teams = toList(await store.hgetallRaw(KEY));
  return saved ? [200, { ok: true, entry: e, teams }] : [409, { ok: false, error: 'taken', teams }];
}

module.exports = { validate, toList, handle, KEY };
