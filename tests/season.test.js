// 시즌 규칙 테스트 (구단·팀 스코어·전적·순위·시즌 모드·은퇴·영구결번)
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const S = require('../js/season.js');

function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }

test('구단 10개, 상대는 내 구단이 아닌 곳', () => {
  assert.strictEqual(S.TEAMS.length, 10);
  const rng = seeded(1);
  for (let i = 0; i < 200; i++) assert.notStrictEqual(S.pickOpponent('kia', rng), 'kia');
});

test('연습은 체력 단련을 뺀 6종, 추천도 체력 없이', () => {
  assert.deepStrictEqual(S.PRACTICE_ORDER, ['velo', 'control', 'blocking', 'grounder', 'flyball', 'batting']);
  const rec = S.recommend({ velo: 50, control: 50, blocking: 0, grounder: 0, flyball: 0, batting: 10 });
  assert.strictEqual(rec.best, 'pitcher');
  assert.strictEqual(rec.avg.pitcher, 50);
});

test('연습 점수 → 레벨, 체력은 보통으로 고정', () => {
  const p = S.playerFrom('infielder', { batting: 50, grounder: 0 });
  assert.deepStrictEqual(p.levels, { batting: 10, grounder: 1, stamina: S.STAMINA_LEVEL });
});

test('직접 한 경기로 팀 스코어와 승/무/패가 정해진다', () => {
  const rng = seeded(7);
  const tally = { W: 0, D: 0, L: 0 };
  for (const pos of ['pitcher', 'infielder', 'outfielder', 'catcher']) {
    for (let g = 0; g < 150; g++) {
      const live = L.startLiveGame(S.playerFrom(pos, { velo: 30, control: 30, batting: 30, grounder: 30, flyball: 30, blocking: 30 }), rng);
      while (!live.done) { const sp = L.nextPlay(live); L.applyPlay(live, sp.auto ? null : L.autoResult(sp, rng), rng); }
      const game = L.finishLiveGame(live), s = S.teamScore(game, rng);
      assert.ok(s.us.length >= 9 && s.us.length <= 12 && s.us.length === s.them.length);
      assert.strictEqual(s.usRuns, s.us.reduce((a, b) => a + b, 0));
      assert.ok(s.us.every(r => r >= 0) && s.them.every(r => r >= 0));
      if (s.result === 'D') assert.strictEqual(s.us.length, 12);
      if (pos === 'pitcher') {  // 내가 던진 이닝의 실점은 그대로
        const mine = game.events.filter(e => e.type === 'END_INNING');
        for (const e of mine) assert.strictEqual(s.them[e.inning - 1], e.runs);
      }
      tally[s.result]++;
    }
  }
  // 보통 실력이면 승패가 한쪽으로 쏠리지 않는다
  assert.ok(tally.W > 120 && tally.L > 120, JSON.stringify(tally));
});

test('잘하면 더 많이 이긴다 (야수)', () => {
  const rng = seeded(3);
  const win = lv => {
    let w = 0;
    for (let g = 0; g < 300; g++) {
      const live = L.startLiveGame(S.playerFrom('outfielder', { batting: lv, flyball: lv }), rng);
      while (!live.done) { const sp = L.nextPlay(live); L.applyPlay(live, sp.auto ? null : L.autoResult(sp, rng), rng); }
      if (S.teamScore(L.finishLiveGame(live), rng).result === 'W') w++;
    }
    return w;
  };
  assert.ok(win(50) > win(0));
});

test('전적 기록', () => {
  let r = S.newRecord();
  r = S.addResult(r, 'kia', 'lg', { usRuns: 5, themRuns: 3, result: 'W' }, '');
  r = S.addResult(r, 'kia', 'nc', { usRuns: 2, themRuns: 2, result: 'D' }, '');
  r = S.addResult(r, 'lotte', 'kia', { usRuns: 1, themRuns: 4, result: 'L' }, '');
  assert.deepStrictEqual(r.total, { W: 1, D: 1, L: 1 });
  assert.deepStrictEqual(r.teams.kia, { W: 1, D: 1, L: 0 });
  assert.strictEqual(S.recordText(r.total), '1승 1무 1패');
  assert.strictEqual(S.winRate(r.teams.kia), '1.000');
  assert.strictEqual(r.games[0].team, 'lotte');
});

test('리그 순위: 승률 순, 같은 기록은 같은 순위', () => {
  const rows = S.standings({ kia: { W: 3, D: 0, L: 1 }, lg: { W: 1, D: 1, L: 1 }, nc: { W: 3, D: 0, L: 1 } });
  assert.strictEqual(rows.length, 10);
  assert.deepStrictEqual(rows.slice(0, 3).map(r => [r.id, r.rank]), [['kia', 1], ['nc', 1], ['lg', 3]]);
  assert.strictEqual(rows[3].games, 0);
});

test('리그 서버: 결과 검사, 양 팀 기록, 너무 잦은 전송 차단', async () => {
  const LG = require('../api/_league.js');
  assert.deepStrictEqual([...LG.TEAM_IDS].sort(), S.TEAMS.map(t => t.id).sort()); // 화면과 서버의 구단 id가 같아야 함
  assert.strictEqual(LG.validate({ team: 'kia', opponent: 'kia', result: 'W', us: 3, them: 1 }), null);
  assert.strictEqual(LG.validate({ team: 'kia', opponent: 'lg', result: 'W', us: 1, them: 3 }), null);
  assert.strictEqual(LG.validate({ team: 'kia', opponent: 'lg', result: 'D', us: 2, them: 2.5 }), null);
  assert.ok(LG.validate({ team: 'kia', opponent: 'lg', result: 'D', us: 2, them: 2 }));
  assert.strictEqual((await LG.handle(null, 'GET'))[0], 503);
  const store = LG.memoryStore();
  const [st, json] = await LG.handle(store, 'POST', { team: 'kia', opponent: 'lg', result: 'W', us: 5, them: 3 }, '1.1.1.1');
  assert.strictEqual(st, 200);
  assert.deepStrictEqual(json.teams.kia, { W: 1, D: 0, L: 0 });
  assert.deepStrictEqual(json.teams.lg, { W: 0, D: 0, L: 1 });
  for (let i = 1; i < LG.RATE_MAX; i++) await LG.handle(store, 'POST', { team: 'nc', opponent: 'kt', result: 'L', us: 0, them: 1 }, '1.1.1.1');
  assert.strictEqual((await LG.handle(store, 'POST', { team: 'nc', opponent: 'kt', result: 'L', us: 0, them: 1 }, '1.1.1.1'))[0], 429);
  assert.strictEqual((await LG.handle(store, 'POST', { team: 'nc', opponent: 'kt', result: 'L', us: 0, them: 1 }, '2.2.2.2'))[0], 200);
});

test('리그 저장소: 환경 변수 앞부분(STORAGE 등)이 달라도 찾는다', () => {
  const LG = require('../api/_league.js');
  const keep = { ...process.env };
  for (const k of Object.keys(process.env)) if (/REST_(API_)?(URL|TOKEN)$/.test(k)) delete process.env[k];
  assert.strictEqual(LG.upstash(), null);
  process.env.STORAGE_KV_REST_API_URL = 'https://x.upstash.io'; process.env.STORAGE_KV_REST_API_TOKEN = 't';
  assert.ok(LG.upstash());
  delete process.env.STORAGE_KV_REST_API_URL; delete process.env.STORAGE_KV_REST_API_TOKEN;
  process.env.UPSTASH_REDIS_REST_URL = 'https://x.upstash.io'; process.env.UPSTASH_REDIS_REST_TOKEN = 't';
  assert.ok(LG.upstash());
  process.env = keep;
});

test('경기 중 스코어: 계속 갱신되고, 끝나면 결과 화면 스코어와 같다', () => {
  const rng = seeded(11);
  for (const pos of ['pitcher', 'catcher']) for (let g = 0; g < 100; g++) {
    const live = L.startLiveGame(S.playerFrom(pos, { velo: 30, control: 30, batting: 30, blocking: 30 }), rng);
    const board = S.newBoard(live.kind, rng);
    let last = { us: 0, them: 0 };
    while (!live.done) {
      const sp = L.nextPlay(live); L.applyPlay(live, sp.auto ? null : L.autoResult(sp, rng), rng);
      const now = S.liveScore(board, live);
      assert.ok(now.us >= last.us, 'us never goes down');
      assert.match(S.liveScoreText(board, live), /^\d+:\d+$/);
      last = now;
    }
    const fin = S.finishBoard(board, L.finishLiveGame(live), rng);
    if (!fin.extra && pos === 'catcher') assert.deepStrictEqual([fin.usRuns, fin.themRuns], [last.us, last.them]);
    if (pos === 'pitcher') assert.ok(fin.themRuns >= last.them);
  }
});

test('구단마다 선수 색이 정해져 있다', () => {
  for (const t of S.TEAMS) { const c = S.TEAM_COLORS[t.id]; assert.ok(Array.isArray(c) && c.length === 2 && c.every(x => /^#[0-9a-f]{6}$/.test(x)), t.id); }
  assert.deepStrictEqual(S.TEAM_COLORS.kia, S.TEAM_COLORS.ssg);
  assert.notDeepStrictEqual(S.TEAM_COLORS.kt, S.TEAM_COLORS.kia);
});

test('게임1 시즌 모드: 훈련·경기·5경기 리포트 (피로도 없음)', () => {
  const rng = seeded(21);
  let st = S.newCareer('주하', 'kia', 'infielder', null);
  assert.notStrictEqual(st.nextOpp, 'kia');
  for (let d = 0; d < 9; d++) st = S.train(st, ['batting', 'grounder', 'stamina'][d % 3], 35).state; // 휴식일 없이 계속 훈련
  assert.ok(st.xp.batting > 0);
  assert.strictEqual(st.fatigue, 0);
  assert.ok(st.history.every(h => h.xpGain > 0)); // 피로로 경험치가 줄지 않음
  st.levels.batting = 4;
  assert.strictEqual(S.matchSetup(st).levels.batting, 4);
  for (let g = 0; g < 5; g++) {
    assert.strictEqual(S.reportDue(st), false);
    const live = L.startLiveGame(S.matchSetup(st), rng);
    while (!live.done) { const sp = L.nextPlay(live); L.applyPlay(live, sp.auto ? null : L.autoResult(sp, rng), rng); }
    const game = L.finishLiveGame(live), board = S.newBoard(live.kind, rng);
    st = S.recordGame(st, S.finishBoard(board, game, rng), game);
  }
  assert.strictEqual(st.games.length, 5);
  assert.strictEqual(st.fatigue, 0);
  assert.ok(st.games.every(g => typeof g.look === 'string' && g.look));
  assert.strictEqual(st.record.W + st.record.D + st.record.L, 5);
  assert.ok(S.reportDue(st));
  const rep = S.seasonReport(st);
  assert.deepStrictEqual([rep.fromGame, rep.toGame, rep.trainings], [1, 5, 9]);
  const ab = st.games.reduce((a, g) => a + g.stat.ab, 0), h = st.games.reduce((a, g) => a + g.stat.h, 0);
  assert.strictEqual(rep.rate.label, '타율');
  assert.strictEqual(rep.rate.period, (h / ab).toFixed(3).replace(/^0/, ''));
  st = S.addReport(st, rep);
  assert.strictEqual(S.reportDue(st), false);
  assert.ok(S.fallbackSeasonCoach(st, rep).includes('1~5번째') && S.fallbackSeasonCoach(st, rep).includes('타율'));
  const { buildPrompt } = require('../js/prompts.js');
  const p = buildPrompt('season', { state: st, report: rep });
  assert.ok(p.user.includes(`${rep.rec.W}승`) && p.user.includes('지금까지') && p.user.includes(`타율: 이번 5경기 ${rep.rate.period}`));
  const c = buildPrompt('commentary', { state: st, game: { events: [], rating: { label: '무난' }, line: { ab: 0, hits: 0, hr: 0, rbi: 0, bb: 0, nicePlays: 0, errors: 0 } },
    match: { no: 3, myTeam: '광주 호랑이즈', opp: '대구 사자즈', us: 5, them: 3, resultLabel: '승리' } });
  assert.ok(c.user.includes('5:3') && c.user.includes('시즌 3번째'));
});

test('오늘의 닮은꼴: 그 경기 기록으로 KBO 선수를 고른다', () => {
  const { KBO_PLAYERS } = require('../js/data.js');
  const fielder = (line, events = []) => ({ kind: 'fielder', events, rating: { label: '무난' },
    line: { pa: 4, ab: 4, hits: 0, hr: 0, doubles: 0, rbi: 0, bb: 0, k: 0, nicePlays: 0, errors: 0, ...line } });
  const slug = S.todayMatch(fielder({ hits: 3, hr: 2, rbi: 4 }), 'outfielder');
  assert.ok(['구자욱', '레이예스'].includes(slug.player.name), slug.player.name);
  assert.match(slug.hook, /2홈런/);
  const glove = S.todayMatch(fielder({ nicePlays: 2 }, [{ type: 'ROUTINE' }, { type: 'ROUTINE' }]), 'infielder');
  assert.strictEqual(glove.player.name, '정준재');
  const quiet = S.todayMatch(fielder({}), 'catcher');
  assert.strictEqual(quiet.hook, null);
  assert.match(S.fallbackTodayReason({ name: '주하' }, null, quiet), /반등/);
  const k = S.todayMatch({ kind: 'pitcher', events: [], line: { innings: 3, hits: 1, ks: 7, bbs: 0, runs: 0 } }, 'pitcher');
  assert.ok(KBO_PLAYERS.pitcher.includes(k.player) && k.player.profile[0] >= 0.55, k.player.name);
  assert.match(S.fallbackTodayReason({}, null, k), /탈삼진 7개/);
  const { buildPrompt } = require('../js/prompts.js');
  const p = buildPrompt('today', { state: { name: '주하', position: 'outfielder' }, game: fielder({ hits: 3, hr: 2, rbi: 4 }), look: slug,
    match: { no: 2, myTeam: '광주 호랑이즈', opp: '대구 사자즈', us: 6, them: 2, resultLabel: '승리' } });
  assert.ok(p.user.includes(slug.player.name) && p.user.includes('6:2') && p.user.includes('2홈런'));
});

test('평균자책점·타율 계산', () => {
  assert.deepStrictEqual(S.rateStat([{ stat: { ip: 6, r: 2 } }, { stat: { ip: 3, r: 1 } }], 'pitcher'), { label: '평균자책점', value: '3.00' });
  assert.deepStrictEqual(S.rateStat([{ stat: { ab: 4, h: 1 } }, { stat: { ab: 5, h: 2 } }, {}], 'catcher'), { label: '타율', value: '.333' });
  assert.strictEqual(S.rateStat([], 'pitcher').value, '-');
});

test('은퇴: 만렙이면 가능, 통산 기록, 금칙어', () => {
  let st = S.newCareer('주하', 'kia', 'infielder', null, 7);
  assert.strictEqual(st.number, 7);
  assert.strictEqual(S.canRetire(st), false);
  for (const k of Object.keys(st.xp)) st.xp[k] = L.RULES.MAX_XP;
  assert.strictEqual(S.canRetire(st), true);
  st.record = { W: 2, D: 0, L: 1 };
  st.games = [{ look: '김도영', stat: { ab: 4, h: 2 } }, { look: '김도영', stat: { ab: 4, h: 1 } }, { look: '오스틴', stat: { ab: 2, h: 0 } }];
  const e = S.careerEntry(st);
  assert.deepStrictEqual([e.number, e.games, e.rate, e.look, e.team], [7, 3, '.300', '김도영', 'kia']);
  assert.ok(S.badName('개 새 끼') && S.badName('FUCK') && !S.badName('이주하') && !S.badName('김도영'));
  assert.deepStrictEqual([...S.takenNumbers({ kia: [{ number: 7 }, { number: 1 }] }, 'kia')].sort(), [1, 7]);
  assert.strictEqual(S.takenNumbers(null, 'kia').size, 0);
});

test('영구결번 서버: 검사, 같은 구단·번호는 한 명만, 너무 잦은 등록 차단', async () => {
  const R = require('../api/_retired.js'), LG = require('../api/_league.js');
  const store = LG.memoryStore();
  const entry = { name: '주하', team: 'kia', number: 7, position: 'infielder', games: 3, record: { W: 2, D: 0, L: 1 }, rate: '.300', look: '김도영' };
  assert.strictEqual(R.validate({ ...entry, number: 100 }), null);
  assert.strictEqual(R.validate({ ...entry, name: '시발' }), null);
  assert.strictEqual(R.validate({ ...entry, games: 5 }), null); // 전적 합과 경기 수가 다름
  assert.strictEqual(R.validate({ ...entry, rate: '<b>' }), null);
  assert.ok(R.validate({ ...entry, position: 'pitcher', rate: '3.25' }));
  let [code, json] = await R.handle(store, 'POST', entry, 'a');
  assert.strictEqual(code, 200);
  assert.strictEqual(json.teams.kia[0].name, '주하');
  [code] = await R.handle(store, 'POST', { ...entry, name: '다른사람' }, 'b');
  assert.strictEqual(code, 409);
  [code] = await R.handle(store, 'POST', { ...entry, team: 'samsung' }, 'b'); // 다른 구단 7번은 가능
  assert.strictEqual(code, 200);
  [code, json] = await R.handle(store, 'GET', null, 'c');
  assert.deepStrictEqual([json.teams.kia.length, json.teams.samsung.length, json.teams.lg.length], [1, 1, 0]);
  for (let i = 0; i < 3; i++) await R.handle(store, 'POST', { ...entry, number: 10 + i }, 'd');
  [code] = await R.handle(store, 'POST', { ...entry, number: 20 }, 'd');
  assert.strictEqual(code, 429);
  assert.strictEqual((await R.handle(null, 'GET'))[0], 503);
  // 리그 기록과 섞이지 않음
  assert.deepStrictEqual((await store.hgetall())['retired:v1'], undefined);
});

test('코인: 경기로 벌고, 치어리더로 씀 (예전 저장 이어하기)', () => {
  const old = S.newCareer('주하', 'kia', 'infielder', null, 7);
  delete old.coins; delete old.items; delete old.mission; delete old.missionLog;
  let st = S.migrate(old);
  assert.strictEqual(st.coins, 0);
  assert.deepStrictEqual(st.items, { cheer: 0, bat: 0, glove: 0, rosin: 0 });
  assert.strictEqual(S.rest, undefined); // 휴식 코인은 없앰 (12/12)
  assert.throws(() => S.buyItem(st, 'cheer', 10));
  st.coins = 110;
  st = S.buyItem(st, 'cheer', 10);
  assert.strictEqual(st.coins, 10);
  assert.strictEqual(st.items.cheer, 1);
  st.levels.batting = 10;
  const r = S.useItems(st, ['cheer'], 10);
  assert.strictEqual(r.state.items.cheer, 0);
  assert.strictEqual(r.setup.levels.batting, 10); // 최대 레벨에서 멈춤
  assert.strictEqual(r.setup.levels.grounder, st.levels.grounder + 1);
  assert.strictEqual(st.items.cheer, 1); // 원래 상태는 그대로
  assert.throws(() => S.useItems(r.state, ['cheer'], 10)); // 다 씀
  const game = { kind: 'fielder', line: { pa: 4, ab: 4, hits: 2, hr: 0, doubles: 0, rbi: 1, bb: 0, k: 1, nicePlays: 0, errors: 0 }, events: [], rating: { label: '무난한 경기' } };
  const before = st.coins;
  st = S.recordGame(st, { result: 'W', usRuns: 3, themRuns: 1 }, game);
  assert.strictEqual(st.coins, before + S.ECON.GAME_COINS.W);
});

test('미션: 게임이 목표·보상을 정하고, 수락 뒤 경기/훈련으로 성공·실패', () => {
  const rng = seeded(5);
  for (const pos of ['pitcher', 'catcher', 'infielder', 'outfielder']) {
    const st = S.newCareer('주하', 'kia', pos, null, 7);
    for (let i = 0; i < 60; i++) {
      const m = S.pickMission(st, rng);
      assert.ok(m.reward > 0 && typeof m.goal === 'string' && !m.goal.includes('undefined'), m.goal);
      assert.strictEqual(m.accepted, false);
      if (m.scope === 'train') assert.ok(st.levels[m.stat] !== undefined);
      else assert.ok(['all', pos === 'pitcher' ? 'pitcher' : 'fielder'].includes(S.MISSIONS[m.kind].who), pos + m.kind);
      assert.ok(S.fallbackMission(st, m).includes(m.goal));
    }
  }
  let st = S.newCareer('주하', 'kia', 'infielder', null, 7);
  st.mission = S.makeMission('hits', 2, 45);
  const game = { kind: 'fielder', line: { hits: 2, rbi: 0, hr: 0, errors: 0, nicePlays: 0 } };
  // 수락 전에는 결과에 안 들어감
  assert.strictEqual(S.resolveMission(st, { type: 'game', game, score: { result: 'L' } }).outcome, null);
  st = S.acceptMission(st);
  assert.strictEqual(S.resolveMission(st, { type: 'train', stat: 'batting', score: 50 }).outcome, null); // 경기 미션은 훈련으로 안 끝남
  let r = S.resolveMission(st, { type: 'game', game, score: { result: 'L' } });
  assert.deepStrictEqual(r.outcome, { success: true, reward: 45, goal: st.mission.goal });
  assert.strictEqual(r.state.coins, 45);
  assert.strictEqual(r.state.mission, null);
  st.mission = S.makeMission('train', 40, 22, 'grounder'); st = S.acceptMission(st);
  assert.strictEqual(S.resolveMission(st, { type: 'train', stat: 'batting', score: 50 }).outcome, null);
  r = S.resolveMission(st, { type: 'train', stat: 'grounder', score: 38 });
  assert.strictEqual(r.outcome.success, false);
  assert.strictEqual(r.state.coins, 0);
  assert.strictEqual(r.state.missionLog.failed, 1);
  assert.strictEqual(S.economyGuide('pitcher').items.length, 7);
  assert.ok(S.economyGuide('pitcher').items[5].includes('골든 로진') && !S.economyGuide('outfielder').items.join().includes('로진'));
});

test('은퇴 보상: 은퇴한 적 있으면 새 선수에게 코인과 치어리더', () => {
  assert.deepStrictEqual(S.legacyBonus(0), { coins: 0, cheer: 0 });
  const b = S.legacyBonus(1);
  assert.ok(b.coins > 0 && b.cheer > 0);
  const st = S.applyLegacy(S.newCareer('주하', 'kia', 'pitcher', null, 7), b);
  assert.strictEqual(st.coins, b.coins);
  assert.strictEqual(st.items.cheer, b.cheer);
});

test('미션 프롬프트: 목표와 보상이 그대로 들어감', () => {
  const P = require('../js/prompts.js');
  const st = S.newCareer('주하', 'kia', 'pitcher', null, 7);
  const m = S.makeMission('ks', 3, 40);
  const p = P.buildPrompt('mission', { state: st, mission: m, ctx: { opp: '대구 사자즈' } });
  assert.ok(p.user.includes(m.goal) && p.user.includes('40코인'));
});

test('체력 단련 최고 기록', () => {
  let st = S.newCareer('주하', 'kia', 'pitcher', null, 7);
  let r = S.recordBest(st, 4); assert.ok(r.isNew); st = r.state;
  assert.strictEqual(st.best.runner, 4);
  r = S.recordBest(st, 3); assert.ok(!r.isNew); assert.strictEqual(r.state.best.runner, 4);
  r = S.recordBest(st, 12); assert.ok(r.isNew); assert.strictEqual(r.prev, 4);
});

test('골든 장비: 포지션별 종류, 50코인, 한 경기만 해당 능력 +1', () => {
  assert.deepStrictEqual(S.gearFor('infielder'), ['bat', 'glove']);
  assert.deepStrictEqual(S.gearFor('pitcher'), ['glove', 'rosin']);
  assert.deepStrictEqual(S.itemsFor('pitcher'), ['cheer', 'glove', 'rosin']);
  let st = S.newCareer('주하', 'kia', 'catcher', null, 7);
  assert.throws(() => S.buyItem(st, 'bat', 10)); // 코인 부족
  st.coins = 300;
  assert.throws(() => S.buyItem(st, 'rosin', 10)); // 투수용
  st = S.buyItem(S.buyItem(S.buyItem(st, 'bat', 10), 'bat', 10), 'glove', 10);
  assert.strictEqual(st.coins, 150);
  assert.strictEqual(st.items.bat, 2);
  assert.strictEqual(S.matchSetup(st).levels.batting, 1); // 안 쓰면 그대로
  const u = S.useItems(st, ['bat', 'glove'], 10);
  assert.strictEqual(u.setup.levels.batting, 2);
  assert.strictEqual(u.setup.levels.blocking, 2);
  assert.strictEqual(u.setup.levels.stamina, 1);
  assert.deepStrictEqual([u.state.items.bat, u.state.items.glove], [1, 0]);
  let p = S.newCareer('주하', 'kia', 'pitcher', null, 7); p.coins = 300;
  p = S.buyItem(S.buyItem(S.buyItem(p, 'glove', 10), 'rosin', 10), 'cheer', 10);
  const ps = S.useItems(p, ['glove', 'rosin', 'cheer'], 10).setup;
  assert.deepStrictEqual([ps.levels.velo, ps.levels.control, ps.levels.stamina], [3, 3, 2]); // 장비 +1, 치어리더 +1
  for (const pos of ['pitcher', 'catcher', 'infielder', 'outfielder'])
    for (const id of S.itemsFor(pos)) assert.ok(!S.ITEMS[id].desc(pos).includes('undefined'));
  // 잠깐 있던 영구 장비 저장은 1개씩으로 바뀜
  const old = S.newCareer('주하', 'kia', 'pitcher', null, 7); old.gear = { rosin: true }; old.items = { cheer: 2 };
  const m = S.migrate(old);
  assert.deepStrictEqual(m.items, { cheer: 2, bat: 0, glove: 0, rosin: 1 });
  assert.strictEqual(m.gear, undefined);
});

test('계정 레벨: 훈련 10·미션 20·은퇴 100, 100마다 레벨업, 아이템 잠금', () => {
  let acc = S.newAccount();
  assert.deepStrictEqual(S.accountLevel(acc), { level: 1, into: 0, need: 100 });
  for (let i = 0; i < 9; i++) acc = S.addAccountXp(acc, S.ACCOUNT.TRAIN).acc;
  let r = S.addAccountXp(acc, S.ACCOUNT.TRAIN);
  assert.strictEqual(r.levelUp, 2);
  assert.deepStrictEqual(r.unlocked, []);
  r = S.addAccountXp({ xp: 390 }, S.ACCOUNT.MISSION); // 4레벨 → 5레벨
  assert.strictEqual(r.levelUp, 5);
  assert.deepStrictEqual(r.unlocked.sort(), ['bat', 'glove', 'rosin']);
  r = S.addAccountXp({ xp: 850 }, S.ACCOUNT.RETIRE);
  assert.strictEqual(r.levelUp, 10);
  assert.deepStrictEqual(r.unlocked, ['cheer']);
  assert.strictEqual(S.addAccountXp({ xp: 0 }, 50).levelUp, 0);
  // 잠금: 장비 5레벨, 치어리더 10레벨
  let st = S.newCareer('주하', 'kia', 'infielder', null, 7); st.coins = 500;
  assert.throws(() => S.buyItem(st, 'bat', 4));
  st = S.buyItem(st, 'bat', 5);
  assert.throws(() => S.buyItem(st, 'cheer', 9));
  st.items.cheer = 1; // 은퇴 보상으로 받은 치어리더도 10레벨 전에는 못 씀
  assert.throws(() => S.useItems(st, ['cheer'], 9));
  assert.ok(S.useItems(st, ['cheer', 'bat'], 10).setup.levels.batting === 3);
  assert.ok(S.itemLocked('glove', 4) && !S.itemLocked('glove', 5));
});

test('미션: 코치·라이벌이 섞여 나오고, AI 없을 때 문장은 4문장', () => {
  const rng = seeded(9), st = S.newCareer('주하', 'kia', 'infielder', null, 7);
  const froms = new Set();
  for (let i = 0; i < 40; i++) froms.add(S.pickMission(st, rng).from);
  assert.deepStrictEqual([...froms].sort(), ['coach', 'rival']);
  for (const from of ['coach', 'rival']) {
    const m = { ...S.makeMission('hits', 2, 45), from };
    const t = S.fallbackMission(st, m);
    assert.ok(t.includes(m.goal) && t.includes('45코인'));
    if (from === 'rival') assert.ok(t.endsWith('정말 해낼 수 있겠어? 너가 못한다에 45코인 건다.'), t);
    assert.strictEqual(t.split(/[.?!](\s|$)/).filter(x => x && x.trim()).length, 4, t);
  }
  const old = S.newCareer('주하', 'kia', 'infielder', null, 7); old.mission = { ...S.makeMission('win', null, 30) }; delete old.mission.from;
  assert.strictEqual(S.migrate(old).mission.from, 'coach');
  const P = require('../js/prompts.js');
  const p = P.buildPrompt('mission', { state: st, mission: { ...S.makeMission('win', null, 30), from: 'rival' }, ctx: { opp: '대구 사자즈' } });
  assert.ok(p.system.includes('라이벌') && p.user.includes('4문장'));
});

test('닮은꼴 문장: 이름 뒤에 "선수"를 붙이고 조사를 맞춘다', () => {
  const t = '오늘 이주하는 4안타를 쳤습니다. 홈런 3위 오스틴을 떠올리게 합니다. 오스틴 선수는 거포였죠. 이주하와 오스틴이었다.';
  assert.strictEqual(S.addSunsu(t, ['이주하', '오스틴']),
    '오늘 이주하 선수는 4안타를 쳤습니다. 홈런 3위 오스틴 선수를 떠올리게 합니다. 오스틴 선수는 거포였죠. 이주하 선수와 오스틴 선수였다.');
  // 12/22 시즌 리포트 캡처 문장 (과·처럼)
  assert.strictEqual(S.addSunsu('이주하는 땅볼 처리 50/50에 훈련 비중도 39%로 가장 높아, 실수 없는 수비가 돋보이는 박성한과 닮았습니다. 타격도 46/50까지 끌어올려 출루율 3위 박성한처럼 안정적인 공격 기여가 기대됩니다.', ['이주하', '박성한']),
    '이주하 선수는 땅볼 처리 50/50에 훈련 비중도 39%로 가장 높아, 실수 없는 수비가 돋보이는 박성한 선수와 닮았습니다. 타격도 46/50까지 끌어올려 출루율 3위 박성한 선수처럼 안정적인 공격 기여가 기대됩니다.');
  assert.strictEqual(S.addSunsu('김도영은 최고', ['김']), '김도영은 최고'); // 한 글자 이름·다른 단어 속은 건드리지 않음
  assert.strictEqual(S.addSunsu('양의지를 닮았다', ['의지']), '양의지를 닮았다');
});

test('아이템은 확률 UP: 능력치가 만땅이어도 경기 확률 보너스가 붙고 100%는 아니다 (12/22)', () => {
  let st = S.newCareer('주하', 'kia', 'infielder', null, 7); st.coins = 300;
  for (const k of Object.keys(st.levels)) st.levels[k] = L.RULES.MAX_LEVEL;
  st = S.buyItem(S.buyItem(st, 'bat', 10), 'cheer', 10);
  const u = S.useItems(st, ['bat', 'cheer'], 10).setup;
  assert.strictEqual(u.levels.batting, L.RULES.MAX_LEVEL);
  assert.deepStrictEqual(u.luck, { hit: 2, def: 1 });
  assert.strictEqual(S.ITEMS.glove.desc('pitcher'), '이번 경기 삼진 확률 UP');
  assert.strictEqual(S.ITEMS.rosin.desc('pitcher'), '이번 경기 삼진 확률 UP');
  assert.strictEqual(S.ITEMS.bat.desc('infielder'), '이번 경기 안타·홈런 확률 UP');
  assert.strictEqual(S.ITEMS.cheer.desc('pitcher'), '이번 경기 모든 확률 UP');
  // 수비: 공을 놓쳐도(0점) 행운이 터지면 실책이 아니다
  const f = L.startLiveGame(u, () => 0.5);
  while (L.nextPlay(f).game === 'batting') L.applyPlay(f, { kind: 'miss', pts: 0 }, () => 0.99);
  assert.match(L.applyPlay(f, { pts: 0 }, () => 0), /글러브 끝/);
  assert.strictEqual(f.line.errors, 0);
  // 투수: 아이템 없으면 5점 공은 rng 0에서 안타, 삼진 행운이 있으면 삼진
  let p = S.newCareer('주하', 'kia', 'pitcher', null, 7); p.coins = 300;
  p = S.buyItem(S.buyItem(p, 'glove', 10), 'rosin', 10);
  const ps = S.useItems(p, ['glove', 'rosin'], 10).setup;
  assert.deepStrictEqual(ps.luck, { k: 2 });
  const lucky = L.startLiveGame(ps, () => 0.5), plain = L.startLiveGame(S.matchSetup(p), () => 0.5);
  assert.strictEqual(L.applyPlay(lucky, { pts: 5 }, () => 0), '삼진!');
  assert.notStrictEqual(L.applyPlay(plain, { pts: 5 }, () => 0), '삼진!');
  assert.ok(L.LUCK.K * 3 < 1 && L.LUCK.DEF_SAVE * 2 < 1 && L.LUCK.MISS_TO_HIT * 2 < 1); // 어떤 조합도 100%가 아님
});

test('AI 답이 문장 중간에서 끊기면 완성된 문장까지만 쓴다 (12/22)', () => {
  const { finishSentences } = require('../js/prompts.js');
  const cut = '주하야, 지난 경기에서 5타수 5안타 홈런 5방에 7타점까지 몰아치며 정말 완벽하게 해냈어. 타격, 땅볼 처리, 체력 모두 50점';
  assert.deepStrictEqual(finishSentences(cut), { text: '주하야, 지난 경기에서 5타수 5안타 홈런 5방에 7타점까지 몰아치며 정말 완벽하게 해냈어.', cut: true });
  assert.deepStrictEqual(finishSentences('잘했어. 다음도 믿는다!'), { text: '잘했어. 다음도 믿는다!', cut: false });
  assert.strictEqual(finishSentences('정말 해낼 수 있겠냐').cut, false); // 마침표 없이 끝난 완성 문장
  assert.deepStrictEqual(finishSentences('타격 50점'), { text: null, cut: true }); // 완성 문장이 없으면 기본 문장으로
  assert.deepStrictEqual(finishSentences(''), { text: null, cut: false });
  const P = require('../js/prompts.js');
  assert.ok(P.buildPrompt('mission', { state: S.newCareer('주하', 'kia', 'infielder', null, 7), mission: S.makeMission('win', null, 30), ctx: {} }).maxTokens >= 1200);
});

test('아이템 발동: 아이템이 결과를 바꾼 플레이만 lastLuck에 원래 결과와 아이템 이름이 남는다 (12/22)', () => {
  let st = S.newCareer('주하', 'kia', 'infielder', null, 7); st.coins = 300;
  st = S.buyItem(S.buyItem(st, 'bat', 10), 'cheer', 10);
  const setup = S.useItems(st, ['cheer', 'bat'], 10).setup;
  assert.deepStrictEqual(setup.luckItems, { hit: ['bat', 'cheer'], def: ['cheer'] }); // 장비가 치어리더보다 먼저
  const g = L.startLiveGame(setup, () => 0.5);
  while (L.nextPlay(g).auto) L.applyPlay(g, null, () => 0.5);
  assert.match(L.applyPlay(g, { kind: 'hit', pts: 5 }, () => 0), /홈런/);
  assert.deepStrictEqual(g.lastLuck, { item: 'bat', key: 'hit', before: '안타!' });
  L.applyPlay(g, { kind: 'hit', pts: 5 }, () => 0.99); // 보통 안타: 발동 없음
  assert.strictEqual(g.lastLuck, null);
  const plain = L.startLiveGame(S.matchSetup(st), () => 0.5);
  while (L.nextPlay(plain).auto) L.applyPlay(plain, null, () => 0.5);
  L.applyPlay(plain, { kind: 'hit', pts: 5 }, () => 0);
  assert.strictEqual(plain.lastLuck, null); // 아이템 없으면 절대 안 뜸
  let p = S.newCareer('주하', 'kia', 'pitcher', null, 7); p.coins = 300;
  p = S.buyItem(p, 'rosin', 10);
  const pg = L.startLiveGame(S.useItems(p, ['rosin'], 10).setup, () => 0.5);
  assert.strictEqual(L.applyPlay(pg, { pts: 5 }, () => 0), '삼진!');
  assert.deepStrictEqual(pg.lastLuck, { item: 'rosin', key: 'k', before: '딱! 안타성 타구...' });
});

test('아이템 발동 보장: 후반까지 안 터진 아이템은 꼭 발동, 끝까지 못 터지면 돌려준다 (12/22)', () => {
  let st = S.newCareer('주하', 'kia', 'infielder', null, 7); st.coins = 300;
  st = S.buyItem(S.buyItem(st, 'bat', 10), 'cheer', 10);
  const u = S.useItems(st, ['bat', 'cheer'], 10), g = L.startLiveGame(u.setup, () => 0.5);
  g.timeline.forEach(t => { t.walk = false; });
  const never = () => 0.99; // 운으로는 절대 안 터지는 주사위
  const log = [];
  while (!g.done) {
    const sp = L.nextPlay(g), inn = g.timeline[g.step].inning;
    L.applyPlay(g, sp.game === 'batting' ? { kind: 'hit', pts: 5 } : { pts: 7 }, never);
    if (g.lastLuck) log.push([inn, g.lastLuck.item]);
  }
  assert.ok(log.length >= 2 && log.every(([inn]) => inn >= L.LUCK.LATE_INNING)); // 5회 전에는 운이 없으면 안 터짐
  assert.deepStrictEqual(log.slice(0, 2).map(x => x[1]), ['bat', 'cheer']); // 아이템마다 한 번씩
  assert.deepStrictEqual([...g.fired].sort(), ['bat', 'cheer']);
  assert.deepStrictEqual(S.refundItems(u.state, u.setup.items, g.fired).refunded, []);
  // 매 타석 홈런이면 바꿀 결과가 없다 → 돌려준다
  const h = L.startLiveGame(u.setup, () => 0.5);
  h.timeline.forEach(t => { t.walk = false; });
  while (!h.done) { const sp = L.nextPlay(h); L.applyPlay(h, sp.game === 'batting' ? { kind: 'hr', pts: 10 } : { pts: 7 }, never); }
  const back = S.refundItems(u.state, u.setup.items, h.fired);
  assert.deepStrictEqual(back.refunded, ['bat', 'cheer']); // 수비도 실책 위기가 없었으니 치어리더도 돌려줌
  assert.deepStrictEqual([back.state.items.bat, back.state.items.cheer], [u.state.items.bat + 1, u.state.items.cheer + 1]);
});

test('코인·아이템은 선수가 바뀌어도 이어진다: 지갑으로 빼서 새 선수에게 더함, 은퇴 보상은 따로 더함 (12/22)', () => {
  let old = S.newCareer('주하', 'kia', 'infielder', null, 2); old.coins = 137; old.items.bat = 2; old.items.cheer = 1;
  const w = S.walletOf(old);
  assert.deepStrictEqual(w, { coins: 137, items: { cheer: 1, bat: 2, glove: 0, rosin: 0 } });
  const fresh = S.newCareer('주하', 'kia', 'pitcher', null, 7);
  const next = S.applyLegacy(S.addWallet(fresh, S.mergeWallets(w, null)), S.legacyBonus(1));
  assert.strictEqual(next.coins, 137 + S.ECON.LEGACY_COINS);
  assert.strictEqual(next.items.cheer, 1 + S.ECON.LEGACY_CHEER);
  assert.strictEqual(next.items.bat, 2); // 투수는 못 쓰지만 가지고는 있음
  assert.deepStrictEqual(S.mergeWallets(w, w).coins, 274);
  assert.strictEqual(S.addWallet(fresh, null).coins, 0);
});
