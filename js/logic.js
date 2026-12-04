// 게임 규칙(순수 함수). 화면과 분리되어 있어 node 테스트 가능.
(function (root) {
  const DATA = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.GameData;
  const { STATS, POSITIONS, KBO_PLAYERS } = DATA;

  const RULES = {
    WEEKS: 2,
    DAYS_PER_WEEK: 7,        // 7일째는 휴식일
    MAX_LEVEL: 10,
    XP_PER_LEVEL: 6,         // 2주 캠프 기준. 예전 4주·12와 최종 레벨이 같게
    MAX_SCORE: 50,         // 미니게임 만점 (5번 × 10점)
    TRAIN_FATIGUE: 15,       // 일반 훈련 피로
    STAMINA_TRAIN_FATIGUE: 5,// 체력 단련 피로
    NIGHT_RECOVERY: 5,       // 매일 밤 회복
    REST_RECOVERY: 50,       // 휴식일 회복
  };
  const TOTAL_DAYS = RULES.WEEKS * RULES.DAYS_PER_WEEK;
  const DAY_NAMES = ['월', '화', '수', '목', '금', '토', '일'];

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function newPlayer(name, position) {
    if (!POSITIONS[position]) throw new Error('unknown position ' + position);
    const levels = {}, xp = {}, counts = {};
    for (const s of POSITIONS[position].stats) { levels[s] = 1; xp[s] = 0; counts[s] = 0; }
    return { name: name || '신인', position, day: 1, levels, xp, counts, fatigue: 0, history: [], weekReports: [] };
  }

  function weekOf(day) { return Math.floor((day - 1) / RULES.DAYS_PER_WEEK) + 1; }
  function dayOfWeek(day) { return (day - 1) % RULES.DAYS_PER_WEEK; }
  function isRestDay(day) { return dayOfWeek(day) === RULES.DAYS_PER_WEEK - 1; }
  function isCampOver(state) { return state.day > TOTAL_DAYS; }

  const round1 = v => Math.round(v * 10) / 10; // 소수점 첫째 자리

  // 미니게임 점수(0~50) ÷ 5 = 기본 경험치(0~10)
  function baseXp(score) { return round1(clamp(score, 0, RULES.MAX_SCORE) / 5); }

  function fatigueMult(fatigue) {
    if (fatigue >= 70) return 0.5;
    if (fatigue >= 40) return 0.8;
    return 1.0;
  }

  // 최근 같은 훈련을 연속으로 몇 번 했는지 (오늘 포함 전)
  function streakOf(state, stat) {
    let n = 0;
    for (let i = state.history.length - 1; i >= 0; i--) {
      if (state.history[i].stat === stat) n++; else break;
    }
    return n;
  }

  // 미니게임 점수(0~50)로 훈련 적용. 새 상태와 결과 요약 반환.
  function applyTraining(state, stat, score) {
    if (!(stat in state.levels)) throw new Error('stat not for this position: ' + stat);
    if (isRestDay(state.day) || isCampOver(state)) throw new Error('no training today');
    score = round1(clamp(score, 0, RULES.MAX_SCORE));
    const base = baseXp(score);
    const fMult = fatigueMult(state.fatigue);
    const repeatMult = streakOf(state, stat) >= 2 ? 0.8 : 1.0; // 3일 연속부터 효율 감소
    const xpGain = round1(base * fMult * repeatMult);

    const s = structuredCloneSafe(state);
    s.xp[stat] = round1(s.xp[stat] + xpGain);
    s.counts[stat] += 1;
    const staminaLv = s.levels.stamina || 1;
    const addF = stat === 'stamina'
      ? RULES.STAMINA_TRAIN_FATIGUE
      : Math.max(8, RULES.TRAIN_FATIGUE - (staminaLv - 1));
    s.fatigue = clamp(s.fatigue + addF - RULES.NIGHT_RECOVERY, 0, 100);
    s.history.push({ day: s.day, stat, score, xpGain });
    s.day += 1;
    return { state: s, result: { stat, score, baseXp: base, xpGain, fatigueMult: fMult, repeatMult } };
  }

  // 휴식일: 피로 회복 + 주간 레벨업
  function restAndLevelUp(state) {
    if (!isRestDay(state.day)) throw new Error('not a rest day');
    const s = structuredCloneSafe(state);
    const week = weekOf(s.day);
    const gains = {};
    for (const stat of Object.keys(s.levels)) {
      gains[stat] = 0;
      while (s.xp[stat] >= RULES.XP_PER_LEVEL && s.levels[stat] < RULES.MAX_LEVEL) {
        s.xp[stat] = round1(s.xp[stat] - RULES.XP_PER_LEVEL);
        s.levels[stat] += 1;
        gains[stat] += 1;
      }
      if (s.levels[stat] >= RULES.MAX_LEVEL) s.xp[stat] = 0;
    }
    s.fatigue = clamp(s.fatigue - RULES.REST_RECOVERY, 0, 100);
    const weekHistory = s.history.filter(h => weekOf(h.day) === week);
    const report = { week, gains, levels: { ...s.levels }, trainings: weekHistory.length,
      avgScore: weekHistory.length ? round1(weekHistory.reduce((a, h) => a + h.score, 0) / weekHistory.length) : 0 };
    s.weekReports.push(report);
    s.day += 1;
    return { state: s, report };
  }

  function structuredCloneSafe(o) { return JSON.parse(JSON.stringify(o)); }

  // ---------- 개막전 시뮬레이션 ----------
  function pick(rng, table) { // table: [[weight, value], ...]
    const total = table.reduce((a, [w]) => a + w, 0);
    let r = rng() * total;
    for (const [w, v] of table) { if ((r -= w) < 0) return v; }
    return table[table.length - 1][1];
  }

  function simulatePitcher(levels, rng) {
    const { velo, control, stamina } = levels;
    const maxInnings = clamp(Math.round(3 + stamina * 0.55 + (rng() * 2 - 1)), 2, 9);
    const events = [];
    let innings = 0, outsTotal = 0, runs = 0, hits = 0, ks = 0, bbs = 0, hrs = 0;
    for (let inn = 1; inn <= maxInnings; inn++) {
      let outs = 0, bases = [0, 0, 0], innRuns = 0;
      const tired = inn > maxInnings - 2 ? 0.03 : 0; // 마지막 이닝 즈음 약간 힘 빠짐
      while (outs < 3) {
        const pK = 0.10 + velo * 0.022 - tired;
        const pBB = Math.max(0.02, 0.15 - control * 0.012 + tired);
        const pHit = Math.max(0.10, 0.30 - (velo + control) * 0.008 + tired);
        const ev = pick(rng, [[pK, 'K'], [pBB, 'BB'], [pHit, 'HIT'], [1 - pK - pBB - pHit, 'OUT']]);
        if (ev === 'K' || ev === 'OUT') { outs++; if (ev === 'K') ks++; }
        else if (ev === 'BB') { bbs++; const r = walk(bases); innRuns += r; }
        else {
          hits++;
          const hr = rng() < 0.12 - control * 0.006;
          if (hr) { hrs++; const r = 1 + bases.reduce((a, b) => a + b, 0); bases = [0, 0, 0]; innRuns += r; events.push({ inning: inn, type: 'HR', runs: r }); continue; }
          innRuns += single(bases);
        }
        if (ev === 'K' && rng() < 0.35) events.push({ inning: inn, type: 'K' });
        if (ev === 'BB' && rng() < 0.3) events.push({ inning: inn, type: 'BB' });
        if (ev === 'HIT' && rng() < 0.4) events.push({ inning: inn, type: 'HIT' });
      }
      runs += innRuns; innings++; outsTotal += 3;
      events.push({ inning: inn, type: 'END_INNING', runs: innRuns });
      if (runs >= 6) break; // 대량 실점 시 강판
    }
    const line = { innings, hits, runs, ks, bbs, hrs };
    const score = innings * 10 + ks * 4 - runs * 8 - bbs * 2;
    return { kind: 'pitcher', line, events, rating: rate(score, [30, 55, 80]) };
  }

  function walk(bases) {
    let runs = 0;
    if (bases[0]) { if (bases[1]) { if (bases[2]) runs++; bases[2] = 1; } bases[1] = 1; }
    bases[0] = 1;
    return runs;
  }
  function single(bases) {
    const runs = bases[2] + bases[1];
    bases[2] = bases[0]; bases[1] = 0; bases[0] = 1;
    return runs;
  }

  function simulateFielder(position, levels, rng) {
    const bat = levels.batting, sta = levels.stamina;
    const defStat = POSITIONS[position].stats.find(s => s !== 'batting' && s !== 'stamina');
    const def = levels[defStat];
    const events = [];
    const line = { pa: 0, ab: 0, hits: 0, hr: 0, doubles: 0, rbi: 0, bb: 0, k: 0, nicePlays: 0, errors: 0 };
    const paCount = 4 + (rng() < 0.3 ? 1 : 0);
    const defChances = 3;
    const timeline = [];
    for (let i = 0; i < paCount; i++) timeline.push({ inning: 1 + i * 2, kind: 'PA', idx: i });
    for (let i = 0; i < defChances; i++) timeline.push({ inning: 2 + i * 3, kind: 'DEF', idx: i });
    timeline.sort((a, b) => a.inning - b.inning);

    for (const t of timeline) {
      if (t.kind === 'PA') {
        line.pa++;
        const late = t.idx >= 3 ? (5 - Math.min(sta, 5)) * 0.01 : 0; // 체력 낮으면 후반 타석 약해짐
        const pHit = 0.17 + bat * 0.025 - late;
        const pBB = 0.08;
        const pK = Math.max(0.08, 0.26 - bat * 0.016 + late);
        const ev = pick(rng, [[pHit, 'HIT'], [pBB, 'BB'], [pK, 'K'], [1 - pHit - pBB - pK, 'OUT']]);
        if (ev === 'BB') { line.bb++; events.push({ inning: t.inning, type: 'BB' }); continue; }
        line.ab++;
        if (ev === 'K') { line.k++; events.push({ inning: t.inning, type: 'K' }); continue; }
        if (ev === 'OUT') { events.push({ inning: t.inning, type: 'OUT' }); continue; }
        line.hits++;
        const r = rng();
        const pHR = 0.06 + bat * 0.018;
        if (r < pHR) { line.hr++; const rbi = 1 + (rng() < 0.4 ? 1 : 0); line.rbi += rbi; events.push({ inning: t.inning, type: 'HR', rbi }); }
        else if (r < pHR + 0.2) { line.doubles++; const rbi = rng() < 0.4 ? 1 : 0; line.rbi += rbi; events.push({ inning: t.inning, type: 'DOUBLE', rbi }); }
        else { const rbi = rng() < 0.25 ? 1 : 0; line.rbi += rbi; events.push({ inning: t.inning, type: 'HIT', rbi }); }
      } else {
        const pSuccess = 0.62 + def * 0.035;
        const r = rng();
        if (r < pSuccess) {
          const nice = rng() < 0.15 + def * 0.04;
          if (nice) { line.nicePlays++; events.push({ inning: t.inning, type: 'NICE_PLAY', stat: defStat }); }
          else events.push({ inning: t.inning, type: 'ROUTINE', stat: defStat });
        } else { line.errors++; events.push({ inning: t.inning, type: 'ERROR', stat: defStat }); }
      }
    }
    const score = line.hits * 12 + line.hr * 15 + line.doubles * 5 + line.rbi * 6 + line.bb * 4
      + line.nicePlays * 10 - line.errors * 12 - line.k * 3;
    return { kind: 'fielder', position, defStat, line, events, rating: rate(score, [12, 30, 50]) };
  }

  function rate(score, [ok, good, great]) {
    if (score >= great) return { key: 'mvp', label: '개막전 MVP', score };
    if (score >= good) return { key: 'good', label: '맹활약', score };
    if (score >= ok) return { key: 'ok', label: '무난한 데뷔', score };
    return { key: 'bad', label: '아쉬운 데뷔', score };
  }

  function simulateOpeningGame(state, rng = Math.random) {
    return state.position === 'pitcher'
      ? simulatePitcher(state.levels, rng)
      : simulateFielder(state.position, state.levels, rng);
  }

  // AI가 없을 때 쓰는 기본 문자중계
  function fallbackCommentary(state, game) {
    const n = state.name;
    const statName = s => STATS[s].name;
    // 받침이 있으면 '이', 없으면 '가' (예: 블로킹이, 구속이, 타격이)
    const iga = w => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '이' : '가'; };
    const lines = [`[개막전] 오늘 선발 ${POSITIONS[state.position].name} ${n}! 스프링캠프의 성과를 보여줄 시간입니다.`];
    for (const e of game.events) {
      const inn = `${e.inning}회`;
      switch (e.type) {
        case 'K': lines.push(game.kind === 'pitcher' ? `${inn} ${n}, 삼진! 타자의 방망이가 헛돕니다.` : `${inn} ${n}, 아쉽게 삼진으로 물러납니다.`); break;
        case 'BB': lines.push(game.kind === 'pitcher' ? `${inn} 볼넷을 내줍니다. ${n}, 호흡을 가다듬습니다.` : `${inn} ${n}, 침착하게 볼넷을 골라 출루!`); break;
        case 'HIT': lines.push(game.kind === 'pitcher' ? `${inn} 안타를 허용합니다.` : `${inn} ${n}, 깔끔한 안타!${e.rbi ? ' 주자가 홈인합니다!' : ''}`); break;
        case 'DOUBLE': lines.push(`${inn} ${n}, 외야를 가르는 2루타!${e.rbi ? ' 타점까지 올립니다!' : ''}`); break;
        case 'HR': lines.push(game.kind === 'pitcher' ? `${inn} 아, 홈런을 맞았습니다. ${e.runs}실점.` : `${inn} 담장 너머로! ${n}의 ${e.rbi}점 홈런!!`); break;
        case 'OUT': lines.push(`${inn} ${n}, 잘 맞았지만 야수 정면. 아웃.`); break;
        case 'NICE_PLAY': lines.push(`${inn} 호수비! ${n}, 캠프에서 갈고닦은 ${statName(e.stat)}${iga(statName(e.stat))} 빛납니다!`); break;
        case 'ROUTINE': lines.push(`${inn} ${n}, 안정적으로 처리합니다.`); break;
        case 'ERROR': lines.push(`${inn} 아, 실책! ${n}, 공을 놓칩니다.`); break;
        case 'END_INNING': if (e.runs === 0) lines.push(`${inn} 무실점으로 이닝 종료!`); else lines.push(`${inn} 이번 이닝 ${e.runs}실점.`); break;
      }
    }
    lines.push(`[경기 종료] ${n}의 개막전 결과: ${game.rating.label}!`);
    return lines;
  }

  function lineSummary(game) {
    const l = game.line;
    if (game.kind === 'pitcher') return `${l.innings}이닝 ${l.hits}피안타 ${l.ks}탈삼진 ${l.bbs}볼넷 ${l.runs}실점`;
    return `${l.ab}타수 ${l.hits}안타 (홈런 ${l.hr}) ${l.rbi}타점 ${l.bb}볼넷 · 호수비 ${l.nicePlays} 실책 ${l.errors}`;
  }

  // ---------- KBO 선수 매칭 ----------
  function trainingVector(state) {
    const v = { main: 0, skill: 0, stamina: 0 };
    let total = 0;
    for (const [stat, c] of Object.entries(state.counts)) { v[STATS[stat].group] += c; total += c; }
    if (total === 0) return [1 / 3, 1 / 3, 1 / 3];
    return [v.main / total, v.skill / total, v.stamina / total];
  }

  function matchPlayer(state) {
    const vec = trainingVector(state);
    const list = KBO_PLAYERS[state.position];
    let best = null;
    for (const p of list) {
      const d = Math.hypot(p.profile[0] - vec[0], p.profile[1] - vec[1], p.profile[2] - vec[2]);
      if (!best || d < best.distance) best = { player: p, distance: d };
    }
    const similarity = Math.round(Math.max(0, 1 - best.distance / Math.SQRT2) * 100);
    return { player: best.player, vector: vec, similarity };
  }

  function fallbackMatchReason(state, match) {
    const stats = POSITIONS[state.position].stats;
    const top = stats.slice().sort((a, b) => state.counts[b] - state.counts[a])[0];
    const pct = Math.round((state.counts[top] / Math.max(1, state.history.length)) * 100);
    return `${state.name} 선수는 캠프 훈련의 ${pct}%를 ${STATS[top].training}에 쏟았어요. ` +
      `${match.player.style} ${match.player.name} 선수(${match.player.type})와 성향이 가장 닮았습니다.`;
  }

  // AI가 없을 때 쓰는 주간 코치 피드백
  function fallbackCoach(state, report) {
    const week = state.history.filter(h => weekOf(h.day) === report.week);
    const stats = POSITIONS[state.position].stats;
    const cnt = {}; stats.forEach(s => { cnt[s] = week.filter(h => h.stat === s).length; });
    const most = stats.slice().sort((a, b) => cnt[b] - cnt[a])[0];
    const least = stats.slice().sort((a, b) => cnt[a] - cnt[b])[0];
    const msgs = [];
    if (report.avgScore >= 40) msgs.push(`이번 주 평균 ${report.avgScore}점! 집중력이 아주 좋았어.`);
    else msgs.push(`이번 주는 ${STATS[most].training}에 가장 공을 들였구나.`);
    if (cnt[least] === 0) msgs.push(`${STATS[least].training}은 한 번도 안 했던데, 다음 주엔 조금 챙겨 보자.`);
    if (state.fatigue >= 40) msgs.push('피로가 많이 쌓였어. 체력 단련으로 몸 관리를 해 두는 게 좋겠다.');
    const totalGain = Object.values(report.gains).reduce((a, b) => a + b, 0);
    msgs.push(totalGain >= 3 ? '성장 속도가 훌륭하다. 이대로만 가자!' : '조급해하지 말고 꾸준히 하면 반드시 늘어.');
    return msgs.join(' ');
  }

  // ---------- 트라이아웃: 시작할 때 미니게임 7종을 모두 해 보고 포지션 고르기 ----------
  // 순서: 투수(구속·제구) → 포수(블로킹) → 내야수(땅볼) → 외야수(뜬공) → 공통(타격·체력)
  const TRYOUT_ORDER = ['velo', 'control', 'blocking', 'grounder', 'flyball', 'batting', 'stamina'];
  const POSITION_ORDER = ['pitcher', 'catcher', 'infielder', 'outfielder'];

  // 포지션별 훈련 3종의 트라이아웃 평균 점수. 가장 높은 포지션을 추천 (같으면 앞 순서)
  function recommendPosition(scores) {
    const avg = {};
    for (const p of POSITION_ORDER) {
      const st = POSITIONS[p].stats;
      avg[p] = round1(st.reduce((a, s) => a + (scores[s] || 0), 0) / st.length);
    }
    const best = POSITION_ORDER.reduce((b, p) => (avg[p] > avg[b] ? p : b), POSITION_ORDER[0]);
    return { best, avg };
  }

  const Logic = {
    TRYOUT_ORDER, POSITION_ORDER, recommendPosition,
    RULES, TOTAL_DAYS, DAY_NAMES, clamp, newPlayer, weekOf, dayOfWeek, isRestDay, isCampOver,
    baseXp, fatigueMult, applyTraining, restAndLevelUp, simulateOpeningGame, fallbackCommentary,
    lineSummary, trainingVector, matchPlayer, fallbackMatchReason, fallbackCoach,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
  else root.GameLogic = Logic;
})(this);
