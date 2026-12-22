// 실행: npm test  (node --test)
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { POSITIONS, KBO_PLAYERS } = require('../js/data.js');

function seeded(seed) { // 재현 가능한 랜덤
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

function playCamp(position, pickStat, score = 35) {
  let st = L.newPlayer('테스트', position);
  while (!L.isCampOver(st)) {
    if (L.isRestDay(st.day)) st = L.restAndLevelUp(st).state;
    else st = L.applyTraining(st, pickStat(st), score).state;
  }
  return st;
}

test('포지션별 훈련 3종', () => {
  assert.deepStrictEqual(POSITIONS.pitcher.stats, ['velo', 'control', 'stamina']);
  assert.ok(POSITIONS.infielder.stats.includes('grounder'));
  assert.ok(POSITIONS.outfielder.stats.includes('flyball'));
  assert.ok(POSITIONS.catcher.stats.includes('blocking'));
  for (const p of Object.values(POSITIONS)) assert.strictEqual(p.stats.length, 3);
});

test('2주 = 14일, 훈련 12일 + 휴식 2일', () => {
  assert.strictEqual(L.RULES.WEEKS, 2);
  const st = playCamp('pitcher', () => 'velo');
  assert.strictEqual(st.history.length, 12);
  assert.strictEqual(st.weekReports.length, 2);
  assert.strictEqual(st.day, 15);
});

test('2주 캠프 밸런스: 평균 35점으로 고르게 하면 능력치마다 경험치 20~35', () => {
  const S = ['batting', 'grounder', 'stamina'];
  const st = playCamp('infielder', s => S[s.day % 3], 35);
  for (const s of S) assert.ok(st.xp[s] >= 20 && st.xp[s] <= 35, s + ' ' + st.xp[s]);
});

test('경험치 = 점수(50점 만점) ÷ 5, 소수점 첫째 자리', () => {
  const st = L.newPlayer('a', 'catcher');
  assert.strictEqual(L.applyTraining(st, 'batting', 50).result.xpGain, 10);
  assert.strictEqual(L.applyTraining(st, 'batting', 37.5).result.xpGain, 7.5);
  assert.strictEqual(L.applyTraining(st, 'batting', 23.3).result.xpGain, 4.7);
  assert.strictEqual(L.applyTraining(st, 'batting', 0).result.xpGain, 0);
  assert.strictEqual(L.applyTraining(st, 'batting', 80).result.score, 50); // 50점 넘으면 50
});

test('피로·연속 훈련 보정도 소수점 첫째 자리', () => {
  let st = L.newPlayer('a', 'pitcher');
  st = L.applyTraining(st, 'velo', 50).state;
  st = L.applyTraining(st, 'velo', 50).state;
  const r = L.applyTraining(st, 'velo', 33).result; // 6.6 × 0.8 = 5.28 → 5.3
  assert.strictEqual(r.xpGain, 5.3);
});

test('원래 상태는 바뀌지 않는다', () => {
  const st = L.newPlayer('a', 'pitcher');
  L.applyTraining(st, 'velo', 50);
  assert.strictEqual(st.xp.velo, 0);
  assert.strictEqual(st.day, 1);
});

test('휴식일엔 훈련 불가, 훈련일엔 휴식 불가', () => {
  const st = L.newPlayer('a', 'pitcher');
  assert.throws(() => L.restAndLevelUp(st));
  const rest = { ...st, day: 7 };
  assert.throws(() => L.applyTraining(rest, 'velo', 50));
});

test('다른 포지션 훈련은 불가', () => {
  assert.throws(() => L.applyTraining(L.newPlayer('a', 'pitcher'), 'batting', 50));
});

test('피로가 쌓이면 효율이 떨어지고 휴식으로 회복', () => {
  let st = L.newPlayer('a', 'infielder');
  for (let i = 0; i < 6; i++) st = L.applyTraining(st, i % 2 ? 'batting' : 'grounder', 35).state;
  assert.ok(st.fatigue >= 40, 'fatigue ' + st.fatigue);
  const before = st.fatigue;
  st = L.restAndLevelUp(st).state;
  assert.strictEqual(st.fatigue, Math.max(0, before - L.RULES.REST_RECOVERY));
});

test('3일 연속 같은 훈련은 효율 감소', () => {
  let st = L.newPlayer('a', 'outfielder');
  st = L.applyTraining(st, 'stamina', 30).state;
  st = L.applyTraining(st, 'stamina', 30).state;
  assert.strictEqual(L.applyTraining(st, 'stamina', 30).result.repeatMult, 0.8);
});

test('경험치는 훈련 즉시 반영되고 50점에서 멈춘다', () => {
  let st = L.newPlayer('a', 'pitcher');
  st = L.applyTraining(st, 'velo', 40).state;
  assert.strictEqual(st.xp.velo, 8);
  assert.strictEqual(st.levels.velo, L.levelFromXp(8)); // 휴식일 전에도 바로 반영
  const full = playCamp('pitcher', () => 'velo', 50);
  assert.strictEqual(full.xp.velo, L.RULES.MAX_XP);
  assert.strictEqual(full.levels.velo, L.RULES.MAX_LEVEL);
  assert.strictEqual(full.levels.control, 1);
  assert.strictEqual(L.levelFromXp(0), 1);
  assert.strictEqual(L.levelFromXp(50), 10);
});

test('주간 리포트: 그 주에 얻은 경험치', () => {
  let st = L.newPlayer('a', 'catcher');
  for (let i = 0; i < 6; i++) st = L.applyTraining(st, 'batting', 25).state;
  const { report } = L.restAndLevelUp(st);
  assert.strictEqual(report.gains.batting, st.xp.batting);
  assert.strictEqual(report.gains.blocking, 0);
});

test('개막전 시뮬레이션은 항상 끝나고 결과가 말이 된다', () => {
  for (const pos of Object.keys(POSITIONS)) {
    for (let seed = 1; seed <= 200; seed++) {
      const st = playCamp(pos, s => POSITIONS[pos].stats[s.day % 3], (seed * 7) % 51);
      const g = L.simulateOpeningGame(st, seeded(seed));
      assert.ok(g.rating && g.rating.label);
      if (pos === 'pitcher') { assert.ok(g.line.innings >= 1 && g.line.innings <= 9); assert.ok(g.line.runs >= 0); }
      else { assert.ok(g.line.hits <= g.line.ab && g.line.ab <= g.line.pa); }
      const lines = L.fallbackCommentary(st, g);
      assert.ok(lines.length >= 3);
      assert.ok(L.lineSummary(g).length > 0);
    }
  }
});

test('능력치가 높을수록 개막전 성적이 좋다 (평균)', () => {
  const avg = (levels, pos) => {
    let sum = 0;
    for (let s = 1; s <= 300; s++) sum += L.simulateOpeningGame({ position: pos, levels }, seeded(s)).rating.score;
    return sum / 300;
  };
  assert.ok(avg({ velo: 9, control: 9, stamina: 9 }, 'pitcher') > avg({ velo: 2, control: 2, stamina: 2 }, 'pitcher'));
  assert.ok(avg({ batting: 9, grounder: 9, stamina: 9 }, 'infielder') > avg({ batting: 2, grounder: 2, stamina: 2 }, 'infielder'));
});

test('KBO 선수 매칭: 훈련 성향을 따른다', () => {
  const power = playCamp('pitcher', () => 'velo');
  const ctrl = playCamp('pitcher', () => 'control');
  const pm = L.matchPlayer(power), cm = L.matchPlayer(ctrl);
  assert.ok(pm.player.profile[0] > pm.player.profile[1], pm.player.name);
  assert.ok(cm.player.profile[1] > cm.player.profile[0], cm.player.name);
  assert.ok(L.fallbackMatchReason(power, pm).includes(pm.player.name));
});

test('모든 선수 성향 벡터의 합은 1', () => {
  for (const list of Object.values(KBO_PLAYERS)) for (const p of list) {
    assert.ok(Math.abs(p.profile.reduce((a, b) => a + b, 0) - 1) < 1e-9, p.name);
  }
});

test('코치 피드백 기본 문장', () => {
  let st = L.newPlayer('a', 'catcher');
  for (let i = 0; i < 6; i++) st = L.applyTraining(st, 'batting', 45).state;
  const { report } = L.restAndLevelUp(st);
  const msg = L.fallbackCoach(st, report);
  assert.ok(msg.includes('블로킹 훈련'), msg);
});

test('AI 프롬프트: 세 종류 모두 만들어지고 게임 결과 숫자를 담는다', () => {
  const { buildPrompt } = require('../js/prompts.js');
  let st = playCamp('catcher', s => ['batting', 'blocking', 'stamina'][s.day % 3]);
  const game = L.simulateOpeningGame(st, seeded(3));
  st.openingGame = game;
  const c = buildPrompt('commentary', { state: st, game });
  assert.ok(c.user.includes(L.lineSummary(game)));
  const m = buildPrompt('match-reason', { state: st, match: L.matchPlayer(st) });
  assert.ok(m.user.includes(L.matchPlayer(st).player.name));
  const report = st.weekReports[0];
  assert.ok(buildPrompt('coach', { state: st, report }).user.includes('1주차'));
  assert.throws(() => buildPrompt('other', { state: st }));
});

test('문자중계 조사: 블로킹이 / 땅볼 처리가', () => {
  const g = stat => ({ kind: 'fielder', rating: { label: '보통' }, events: [{ type: 'NICE_PLAY', inning: 3, stat }] });
  const st = { name: '테스트', position: 'catcher' };
  const line = s => L.fallbackCommentary(st, g(s))[1];
  assert.ok(line('blocking').includes('블로킹이 빛납니다'), line('blocking'));
  assert.ok(!line('grounder').includes('이 빛납니다'), line('grounder'));
});

test('트라이아웃: 7종 순서와 포지션 추천', () => {
  assert.deepStrictEqual(L.TRYOUT_ORDER, ['velo', 'control', 'blocking', 'grounder', 'flyball', 'batting', 'stamina']);
  const all = new Set(Object.values(POSITIONS).flatMap(p => p.stats));
  assert.deepStrictEqual(new Set(L.TRYOUT_ORDER), all); // 모든 훈련이 한 번씩
  const base = { velo: 20, control: 20, blocking: 20, grounder: 20, flyball: 20, batting: 20, stamina: 20 };
  assert.strictEqual(L.recommendPosition({ ...base, velo: 50, control: 45 }).best, 'pitcher');
  assert.strictEqual(L.recommendPosition({ ...base, blocking: 50 }).best, 'catcher');
  assert.strictEqual(L.recommendPosition({ ...base, grounder: 50 }).best, 'infielder');
  assert.strictEqual(L.recommendPosition({ ...base, flyball: 50 }).best, 'outfielder');
  assert.strictEqual(L.recommendPosition(base).best, 'pitcher'); // 동점이면 투수부터
  assert.strictEqual(L.recommendPosition({ ...base, batting: 50 }).avg.catcher, 30);
});

function playLive(st, rng) {
  const live = L.startLiveGame(st, rng);
  let plays = 0;
  while (!live.done && plays < 200) { const spec = L.nextPlay(live); L.applyPlay(live, spec.auto ? null : L.autoResult(spec, rng), rng); plays++; }
  return { live, game: L.finishLiveGame(live), plays };
}

test('직접 하는 개막전: 모든 포지션에서 끝까지 진행되고 기록이 말이 된다', () => {
  for (const pos of Object.keys(POSITIONS)) {
    for (let seed = 1; seed <= 150; seed++) {
      const st = playCamp(pos, s => POSITIONS[pos].stats[s.day % 3], (seed * 7) % 51);
      const { live, game, plays } = playLive(st, seeded(seed));
      assert.ok(live.done && plays < 200, pos + ' plays ' + plays);
      assert.ok(game.rating && game.rating.label);
      assert.ok(L.lineSummary(game).length > 0);
      assert.ok(L.fallbackCommentary(st, game).length >= 3);
      if (pos === 'pitcher') { assert.ok(game.line.innings >= 1 && game.line.innings <= 9); assert.ok(game.line.runs >= 0); }
      else { const l = game.line; assert.ok(l.hits <= l.ab && l.ab <= l.pa && l.pa >= 4); }
    }
  }
});

test('직접 하는 개막전: 미니게임 결과가 그대로 반영된다', () => {
  const st = L.newPlayer('a', 'catcher');
  const live = L.startLiveGame(st, seeded(1));
  live.timeline.forEach(t => { t.walk = false; });
  // 첫 타석: 파울 2번은 다시, 그다음 홈런
  L.applyPlay(live, { kind: 'foul', pts: 0 }); L.applyPlay(live, { kind: 'foul', pts: 0 });
  assert.strictEqual(live.line.pa, 0);
  assert.match(L.applyPlay(live, { kind: 'hr', pts: 10 }), /홈런/);
  assert.strictEqual(live.line.hr, 1);
  // 다음은 수비 기회: 놓치면 실책
  assert.strictEqual(L.nextPlay(live).game, 'blocking');
  L.applyPlay(live, { pts: 0 });
  assert.strictEqual(live.line.errors, 1);
  // 투수: 볼(0점)은 보통 볼넷
  const p = L.startLiveGame(L.newPlayer('b', 'pitcher'), seeded(2));
  assert.strictEqual(L.nextPlay(p).game, 'control');
  L.applyPlay(p, { pts: 0 }, () => 0.9);
  assert.strictEqual(p.line.bbs, 1);
});

test('경험치 효과: 제구가 높으면 볼도 범타, 구속이 높으면 아깝게 놓친 공도 덜 맞는다', () => {
  const rng = seeded(5);
  const run = (lv, pts) => {
    let outs = 0;
    for (let i = 0; i < 2000; i++) {
      const st = L.newPlayer('p', 'pitcher'); st.levels = { velo: lv, control: lv, stamina: 5 };
      const p = L.startLiveGame(st, rng); L.applyPlay(p, { pts }, rng); if (p.outs === 1) outs++;
    }
    return outs;
  };
  assert.ok(run(1, 0) < 200 && run(10, 0) > 700, 'ball → out');
  assert.ok(run(10, 2.5) > run(1, 2.5) + 300, 'near miss');
});

test('직접 하는 개막전: 레벨이 높을수록 자동 진행 성적이 좋다', () => {
  const avg = (lv, pos) => {
    const levels = Object.fromEntries(POSITIONS[pos].stats.map(s => [s, lv]));
    let sum = 0;
    for (let s = 1; s <= 300; s++) sum += playLive({ position: pos, levels }, seeded(s)).game.rating.score;
    return sum / 300;
  };
  assert.ok(avg(9, 'pitcher') > avg(2, 'pitcher'));
  assert.ok(avg(9, 'outfielder') > avg(2, 'outfielder'));
});

test('경기: 잘 친 공도 잡힐 수 있다', () => {
  let caughtHits = 0;
  for (let s = 1; s <= 300; s++) {
    const f = L.startLiveGame({ position: 'outfielder', levels: { batting: 5, flyball: 5, stamina: 5 } }, seeded(s));
    f.timeline.forEach(t => { t.walk = false; });
    L.applyPlay(f, { kind: 'hit', pts: 5 }, seeded(s * 11));
    if (f.line.hits === 0) caughtHits++;
  }
  assert.ok(caughtHits > 40 && caughtHits < 150, 'caught hits ' + caughtHits);
});

test('경기: 목표 칸에 정확히 꽂힌 공은 능력치·지침과 상관없이 7%쯤만 맞고, 나머지는 삼진 아니면 범타 (12/22)', () => {
  const run = (lv, tired) => {
    const rng = seeded(lv * 31 + (tired ? 7 : 1)), n = 4000, c = { hits: 0, hrs: 0, ks: 0, bbs: 0 };
    for (let i = 0; i < n; i++) {
      const p = L.startLiveGame({ position: 'pitcher', levels: { velo: lv, control: lv, stamina: 5 } }, rng);
      if (tired) p.inning = p.maxInnings;
      assert.strictEqual(!!L.nextPlay(p).tired, tired);
      L.applyPlay(p, { pts: 10 }, rng);
      for (const k in c) c[k] += p.line[k];
    }
    for (const k in c) c[k] /= n;
    return c;
  };
  for (const lv of [1, 5, 10]) for (const tired of [false, true]) {
    const c = run(lv, tired);
    assert.ok(c.hits > 0.05 && c.hits < 0.09, `lv${lv} hits ${c.hits}`);
    assert.ok(c.hrs > 0 && c.hrs < c.hits, 'some are homers');
    assert.ok(Math.abs(c.ks - 0.93 * (0.3 + lv * 0.04)) < 0.03, `lv${lv} ks ${c.ks}`);
    assert.strictEqual(c.bbs, 0);
  }
});

test('게임 안내창: 경험치·경기 효과를 포지션별로 설명', () => {
  for (const pos of Object.keys(POSITIONS)) {
    const g = L.campGuide(pos);
    assert.strictEqual(g.length, 3);
    for (const sec of g) assert.ok(sec.items.length >= 2 && sec.items.every(t => typeof t === 'string' && !t.includes('undefined')), pos);
  }
  assert.ok(L.campGuide('pitcher')[1].items.some(t => t.includes('구속')));
  assert.ok(L.campGuide('catcher')[1].items.some(t => t.includes('블로킹')));
  assert.ok(L.campGuide('pitcher').every(sec => sec.items.every(t => !t.includes('피로'))));
  assert.strictEqual(L.fatigueMult(40), 0.8);
  assert.strictEqual(L.fatigueMult(70), 0.5);
});

test('체력 단련(무한 러너) 점수: 장애물 하나 5점, 10개부터 50점', () => {
  assert.strictEqual(L.runnerScore(0), 0);
  assert.strictEqual(L.runnerScore(3), 15);
  assert.strictEqual(L.runnerScore(10), 50);
  assert.strictEqual(L.runnerScore(37), 50);
  assert.strictEqual(L.baseXp(L.runnerScore(37)), 10); // 경험치는 최대 10
});
