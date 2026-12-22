// 게임 규칙(순수 함수). 화면과 분리되어 있어 node 테스트 가능.
(function (root) {
  const DATA = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.GameData;
  const { STATS, POSITIONS, KBO_PLAYERS } = DATA;

  const RULES = {
    WEEKS: 2,
    DAYS_PER_WEEK: 7,        // 7일째는 휴식일
    MAX_XP: 50,              // 능력치마다 경험치 50점 만점. 화면에는 경험치만 보여 준다
    MAX_LEVEL: 10,           // 미니게임 난이도·개막전 계산용 숨은 레벨 (경험치로 바로 정해짐)
    MAX_SCORE: 50,         // 미니게임 만점 (5번 × 10점)
    TRAIN_FATIGUE: 15,       // 일반 훈련 피로
    STAMINA_TRAIN_FATIGUE: 5,// 체력 단련 피로
    NIGHT_RECOVERY: 5,       // 매일 밤 회복
    REST_RECOVERY: 50,       // 휴식 회복
    GAME_FATIGUE: 20,        // 경기 한 번 피로 (시즌 모드)
    TIRED_AT: 70,            // 이 피로 이상이면 경기 능력 한 단계 하락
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
  // 경험치(0~50) → 숨은 레벨(1~10). 경험치가 오르면 바로 반영된다
  function levelFromXp(xp) { return clamp(1 + Math.floor(xp * (RULES.MAX_LEVEL - 1) / RULES.MAX_XP), 1, RULES.MAX_LEVEL); }

  // opts.free: 시즌 모드(휴식일·기간 제한 없음, 피로도 없음)
  function applyTraining(state, stat, score, opts = {}) {
    if (!(stat in state.levels)) throw new Error('stat not for this position: ' + stat);
    if (!opts.free && (isRestDay(state.day) || isCampOver(state))) throw new Error('no training today');
    score = round1(clamp(score, 0, RULES.MAX_SCORE));
    const base = baseXp(score);
    const fMult = opts.free ? 1 : fatigueMult(state.fatigue);
    const repeatMult = streakOf(state, stat) >= 2 ? 0.8 : 1.0; // 3일 연속부터 효율 감소
    const xpGain = round1(Math.min(base * fMult * repeatMult, RULES.MAX_XP - state.xp[stat])); // 50점에서 멈춤

    const s = structuredCloneSafe(state);
    s.xp[stat] = round1(s.xp[stat] + xpGain);
    s.levels[stat] = levelFromXp(s.xp[stat]);
    s.counts[stat] += 1;
    const staminaLv = s.levels.stamina || 1;
    const addF = stat === 'stamina'
      ? RULES.STAMINA_TRAIN_FATIGUE
      : Math.max(8, RULES.TRAIN_FATIGUE - (staminaLv - 1));
    if (!opts.free) s.fatigue = clamp(s.fatigue + addF - RULES.NIGHT_RECOVERY, 0, 100);
    s.history.push({ day: s.day, stat, score, xpGain });
    s.day += 1;
    return { state: s, result: { stat, score, baseXp: base, xpGain, fatigueMult: fMult, repeatMult } };
  }

  // 휴식일: 피로 회복 + 주간 리포트 (경험치는 훈련 때 이미 반영됨)
  function restAndLevelUp(state) {
    if (!isRestDay(state.day)) throw new Error('not a rest day');
    const s = structuredCloneSafe(state);
    const week = weekOf(s.day);
    const weekHistory = s.history.filter(h => weekOf(h.day) === week);
    const gains = {};
    for (const stat of Object.keys(s.xp)) gains[stat] = round1(weekHistory.filter(h => h.stat === stat).reduce((a, h) => a + h.xpGain, 0));
    s.fatigue = clamp(s.fatigue - RULES.REST_RECOVERY, 0, 100);
    const report = { week, gains, xp: { ...s.xp }, levels: { ...s.levels }, trainings: weekHistory.length,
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

  // ---------- 직접 플레이하는 개막전 ----------
  // 타석·투구·수비 하나하나를 미니게임 1회로 직접 한다. 결과는 위 시뮬레이션과 같은 모양({kind, line, events, rating}).
  // 투수: 타자마다 제구 1구 (구속 레벨은 삼진 확률, 체력 레벨은 던질 수 있는 이닝 수)
  // 야수: 타석마다 타격 1번 (파울은 2번까지 다시), 수비 기회마다 수비 미니게임 1번
  // 아이템 행운 보너스(12/22, 아이템 하나당). hit: 골든 배트·치어리더(야수), def: 골든 글러브(야수)·치어리더(야수),
  // k: 골든 글러브(투수)·골든 로진·치어리더(투수). 능력치 만땅이어도 적용되고 어느 것도 100%가 되지 않는다
  const LUCK = {
    HIT_SAVE: 0.1,    // 잘 맞은 공이 야수 정면으로 가는 확률 30%에서 아이템 하나당 -10%p (최소 10%)
    HIT_TO_HR: 0.1,   // 안타가 홈런으로 바뀌는 확률, 하나당 +10%p
    MISS_TO_HIT: 0.08, // 헛스윙·루킹이 빗맞은 안타가 되는 확률, 하나당 +8%p
    DEF_SAVE: 0.2,    // 공을 놓쳐도 글러브 끝에 걸리는 확률, 하나당 +20%p
    DEF_ERR_CUT: 0.5, // 한 박자 늦은 실책 확률을 하나당 절반으로
    DEF_NICE: 0.1,    // 호수비 확률 하나당 +10%p
    K: 0.08,          // 스트라이크를 던지면(볼이 아니면) 먼저 삼진을 잡는 확률, 하나당 +8%p
    LATE_INNING: 5,   // 야수: 이 회부터 안 터진 아이템은 바꿀 수 있는 결과에서 꼭 발동
  };
  const PERFECT_HIT = 0.07; // 투수가 목표 칸에 정확히 던진 공이 안타(일부는 홈런)가 되는 확률
  function startLiveGame(state, rng = Math.random) {
    const lv = state.levels, luck = { ...(state.luck || {}) };
    if (state.position === 'pitcher') {
      return {
        kind: 'pitcher', levels: { ...lv }, luck, luckItems: JSON.parse(JSON.stringify(state.luckItems || {})), fired: [], done: false, inning: 1, outs: 0, bases: [0, 0, 0], innRuns: 0, batter: 1,
        maxInnings: clamp(Math.round(3 + lv.stamina * 0.55 + (rng() * 2 - 1)), 2, 9),
        line: { innings: 0, hits: 0, runs: 0, ks: 0, bbs: 0, hrs: 0 }, events: [], log: [],
      };
    }
    const defStat = POSITIONS[state.position].stats.find(s => s !== 'batting' && s !== 'stamina');
    const paCount = 4 + (rng() < 0.3 ? 1 : 0), timeline = [];
    for (let i = 0; i < paCount; i++) timeline.push({ inning: 1 + i * 2, kind: 'PA', idx: i, walk: rng() < 0.08 });
    for (let i = 0; i < 3; i++) timeline.push({ inning: 2 + i * 3, kind: 'DEF', idx: i });
    timeline.sort((a, b) => a.inning - b.inning || (a.kind === 'PA' ? -1 : 1));
    return {
      kind: 'fielder', position: state.position, defStat, levels: { ...lv }, luck, luckItems: JSON.parse(JSON.stringify(state.luckItems || {})), fired: [], done: false, timeline, step: 0, fouls: 0,
      line: { pa: 0, ab: 0, hits: 0, hr: 0, doubles: 0, rbi: 0, bb: 0, k: 0, nicePlays: 0, errors: 0 }, events: [], log: [],
    };
  }

  const BASE_NAMES = ['1루', '2루', '3루'];
  function basesText(b) { const on = BASE_NAMES.filter((_, i) => b[i]); return on.length ? `주자 ${on.join('·')}` : '주자 없음'; }

  // 다음 플레이 설명. game: 미니게임 종류, level: 미니게임 난이도. auto가 있으면 미니게임 없이 바로 처리(볼넷)
  function nextPlay(live) {
    if (live.done) return null;
    if (live.kind === 'pitcher') {
      const tired = live.inning > live.maxInnings - 2;
      return { game: 'control', stat: 'control', level: Math.max(1, live.levels.control - (tired ? 1 : 0)), tired,
        title: `${live.inning}회 ${live.outs}아웃 · ${basesText(live.bases)}`, label: `${live.batter}번째 타자 상대` };
    }
    const t = live.timeline[live.step];
    if (t.kind === 'PA') {
      const late = t.idx >= 3 && live.levels.stamina < 5;
      return { game: 'batting', stat: 'batting', level: Math.max(1, live.levels.batting - (late ? 1 : 0)), late,
        auto: t.walk && !live.fouls ? 'BB' : null,
        title: `${t.inning}회 · ${t.idx + 1}번째 타석`, label: live.fouls ? `파울 ${live.fouls}개, 다시 승부!` : `${t.idx + 1}번째 타석` };
    }
    const g = STATS[live.defStat].game;
    return { game: g, stat: live.defStat, level: live.levels[live.defStat], title: `${t.inning}회 수비`, label: `${STATS[live.defStat].training} 기회!` };
  }

  // 미니게임 결과로 플레이 처리. result: { pts, kind } (kind는 타격의 hr/hit/foul/miss/looking)
  // 돌려주는 값: 화면에 보여줄 한 줄
  function applyPlay(live, result, rng = Math.random) {
    const spec = nextPlay(live);
    if (!spec) throw new Error('game over');
    const say = text => { live.log.push(text); return text; };
    const luck = live.luck || {}, nHit = luck.hit || 0, nDef = luck.def || 0, nK = luck.k || 0;
    // 아이템 보너스가 실제로 결과를 바꾼 플레이만 live.lastLuck = { item, key, before }로 알린다 (화면이 '발동!!!' 연출)
    live.lastLuck = null;
    // 아이템마다 따로 센다: 그 확률을 올려 준 아이템 중 아직 안 터진 것(장비 먼저, 다음 치어리더)이 발동한 것으로 친다
    const keyItems = key => ((live.luckItems || {})[key] || []);
    const luckHit = (key, before) => {
      const ids = keyItems(key), item = ids.find(id => !live.fired.includes(id)) || ids[0] || null;
      if (item && !live.fired.includes(item)) live.fired.push(item);
      live.lastLuck = { item, key, before };
    };
    // 발동 보장(12/22 사용자 결정): 경기 후반까지 한 번도 안 터진 아이템이 있으면, 바꿀 수 있는 다음 결과에서 무조건 발동
    // 후반 = 야수 5회부터(타석 5·7·9회, 수비 5·8회), 투수 최대 이닝의 절반이 지난 뒤부터
    const late = live.kind === 'pitcher' ? live.inning > live.maxInnings / 2 : live.timeline[live.step].inning >= LUCK.LATE_INNING;
    const force = key => late && keyItems(key).some(id => !live.fired.includes(id));
    if (live.kind === 'pitcher') {
      const { velo, control } = live.levels, l = live.line, pts = result ? result.pts : 0;
      const tiredHit = spec.tired ? 0.08 : 0;
      let ev;
      // 목표 칸에 정확히 꽂힌 공도 7%는 맞는다 (12/22 사용자 결정: 12%는 억울, 0%는 야구답지 않아서. 능력치·지침과 상관없이 같음)
      // 나머지는 삼진 아니면 범타. 능력치(구속)는 삼진 비율로
      if (pts >= 10) ev = rng() < PERFECT_HIT ? 'HIT' : rng() < 0.3 + velo * 0.04 ? 'K' : 'OUT';
      // 경험치가 높을수록 목표 칸을 놓쳐도 범타가 잘 나온다 (구속: 덜 맞음, 제구: 볼이어도 타자가 건드림)
      else if (pts >= 5) ev = rng() < Math.max(0.12, 0.45 - velo * 0.03) + tiredHit ? 'HIT' : rng() < 0.1 + velo * 0.02 ? 'K' : 'OUT';
      else if (pts > 0) ev = rng() < Math.max(0.18, 0.65 - velo * 0.045) + tiredHit ? 'HIT' : 'OUT';
      else ev = rng() < control * 0.045 ? 'CHASE' : 'BB';
      if (ev === 'CHASE') { ev = 'OUT'; live.chase = true; }
      // 아이템: 스트라이크(볼이 아닌 공)면 안타·범타가 될 공도 삼진으로 바뀔 수 있다
      if (nK && pts > 0 && ev !== 'K' && (force('k') || rng() < LUCK.K * nK)) { luckHit('k', ev === 'HIT' ? '딱! 안타성 타구...' : '타자가 공을 건드린다...'); ev = 'K'; }
      let text;
      if (ev === 'K' || ev === 'OUT') { live.outs++; if (ev === 'K') { l.ks++; text = '삼진!'; } else if (live.chase) { live.chase = false; text = '볼이었지만 타자가 건드렸다! 범타 아웃'; } else text = '범타 처리, 아웃!'; }
      else if (ev === 'BB') { l.bbs++; live.innRuns += walk(live.bases); text = '볼넷...'; }
      else if (rng() < 0.18 - control * 0.008) {
        l.hits++; l.hrs++; const r = 1 + live.bases.reduce((a, b) => a + b, 0); live.bases = [0, 0, 0]; live.innRuns += r;
        live.events.push({ inning: live.inning, type: 'HR', runs: r }); text = `홈런을 맞았다... ${r}실점`;
      } else { l.hits++; const r = single(live.bases); live.innRuns += r; text = r ? `안타 허용, ${r}실점` : '안타 허용'; }
      if (ev === 'K' && rng() < 0.35) live.events.push({ inning: live.inning, type: 'K' });
      if (ev === 'BB' && rng() < 0.3) live.events.push({ inning: live.inning, type: 'BB' });
      if (ev === 'HIT' && !text.startsWith('홈런') && rng() < 0.4) live.events.push({ inning: live.inning, type: 'HIT' });
      live.batter++;
      if (live.outs >= 3) {
        l.runs += live.innRuns; l.innings++;
        live.events.push({ inning: live.inning, type: 'END_INNING', runs: live.innRuns });
        text += ` · ${live.inning}회 종료 (${live.innRuns ? `${live.innRuns}실점` : '무실점'})`;
        live.inning++; live.outs = 0; live.bases = [0, 0, 0]; live.innRuns = 0;
        if (live.inning > live.maxInnings || l.runs >= 6) live.done = true;
      }
      return say(text);
    }
    const t = live.timeline[live.step], l = live.line, inn = t.inning;
    let text, rOut = 1, rErr = 1, rNice = 1;
    if (t.kind === 'PA') {
      if (spec.auto === 'BB') { l.pa++; l.bb++; live.events.push({ inning: inn, type: 'BB' }); text = '볼넷 출루!'; }
      else {
        const kind = result ? result.kind : 'miss';
        if (kind === 'foul' && live.fouls < 2) { live.fouls++; return say('파울! 한 번 더'); }
        l.pa++; l.ab++;
        if (kind === 'hr') { l.hits++; l.hr++; const rbi = 1 + (rng() < 0.4 ? 1 : 0); l.rbi += rbi; live.events.push({ inning: inn, type: 'HR', rbi }); text = `홈런!! ${rbi}타점`; }
        else if (kind === 'hit' && nHit && (force('hit') || rng() < LUCK.HIT_TO_HR * nHit)) { l.hits++; l.hr++; const rbi = 1 + (rng() < 0.4 ? 1 : 0); l.rbi += rbi; live.events.push({ inning: inn, type: 'HR', rbi }); text = `담장을 넘어갔다! 홈런!! ${rbi}타점`; luckHit('hit', '안타!'); }
        else if (kind === 'hit' && (rOut = rng()) < Math.max(0.1, 0.3 - LUCK.HIT_SAVE * nHit)) { live.events.push({ inning: inn, type: 'OUT' }); text = '잘 맞았지만 야수 정면... 아웃'; }
        else if (kind === 'hit' && rng() < 0.25) { l.hits++; l.doubles++; const rbi = rng() < 0.4 ? 1 : 0; l.rbi += rbi; live.events.push({ inning: inn, type: 'DOUBLE', rbi }); text = rbi ? '2루타! 1타점' : '2루타!'; }
        else if (kind === 'hit') { l.hits++; const rbi = rng() < 0.25 ? 1 : 0; l.rbi += rbi; live.events.push({ inning: inn, type: 'HIT', rbi }); text = rbi ? '적시타! 1타점' : '안타!'; }
        else if (kind === 'foul') { live.events.push({ inning: inn, type: 'OUT' }); text = '파울 끝에 뜬공 아웃'; }
        else if (nHit && (force('hit') || rng() < LUCK.MISS_TO_HIT * nHit)) { l.hits++; live.events.push({ inning: inn, type: 'HIT', rbi: 0 }); text = '빗맞았지만 코스가 좋았다! 안타'; luckHit('hit', kind === 'looking' ? '루킹 삼진...' : '헛스윙 삼진...'); }
        else { l.k++; live.events.push({ inning: inn, type: 'K' }); text = kind === 'looking' ? '루킹 삼진' : '헛스윙 삼진'; }
        if (kind === 'hit' && nHit && !live.lastLuck && rOut >= Math.max(0.1, 0.3 - LUCK.HIT_SAVE * nHit) && rOut < 0.3) luckHit('hit', '잘 맞았지만 야수 정면...');
      }
      live.fouls = 0;
    } else {
      const pts = result ? result.pts : 0, def = live.levels[live.defStat];
      if (pts <= 0 && nDef && (force('def') || rng() < LUCK.DEF_SAVE * nDef)) { live.events.push({ inning: inn, type: 'ROUTINE', stat: live.defStat }); text = '놓칠 뻔했지만 글러브 끝에 걸렸다!\n아웃'; luckHit('def', '실책... 공을 놓쳤다'); }
      else if (pts <= 0) { l.errors++; live.events.push({ inning: inn, type: 'ERROR', stat: live.defStat }); text = '실책... 공을 놓쳤다'; }
      else if (pts < 10 && (rErr = rng()) < (force('def') ? 0 : (0.35 - def * 0.02) * Math.pow(LUCK.DEF_ERR_CUT, nDef))) { l.errors++; live.events.push({ inning: inn, type: 'ERROR', stat: live.defStat }); text = '한 박자 늦었다... 실책'; }
      else if (pts >= 10 && (rNice = rng()) < (nDef && force('def') ? 2 : 0.4 + def * 0.05 + LUCK.DEF_NICE * nDef)) { l.nicePlays++; live.events.push({ inning: inn, type: 'NICE_PLAY', stat: live.defStat }); text = '호수비!!'; if (rNice >= 0.4 + def * 0.05) luckHit('def', '평범한 수비...'); }
      else { if (nDef && pts < 10 && rErr < 0.35 - def * 0.02) luckHit('def', '한 박자 늦었다... 실책'); live.events.push({ inning: inn, type: 'ROUTINE', stat: live.defStat }); text = '깔끔하게 처리'; }
    }
    live.step++;
    if (live.step >= live.timeline.length) live.done = true;
    return say(text);
  }

  // 미니게임 없이 레벨대로 결과를 정한다 ("남은 경기 자동 진행", 테스트용)
  function autoResult(spec, rng = Math.random) {
    const lv = spec.level;
    if (spec.game === 'batting') {
      const kind = pick(rng, [[0.04 + lv * 0.012, 'hr'], [0.16 + lv * 0.02, 'hit'], [0.15, 'foul'], [0.45 - lv * 0.03, 'miss']]);
      return { kind, pts: kind === 'hr' ? 10 : kind === 'hit' ? 5 : 0 };
    }
    if (spec.game === 'control') return { pts: pick(rng, [[0.12 + lv * 0.04, 10], [0.3, 5], [0.2, 2.5], [0.38 - lv * 0.025, 0]]) };
    if (rng() >= 0.62 + lv * 0.035) return { pts: 0 };
    return { pts: rng() < 0.3 + lv * 0.04 ? 10 : 7 };
  }

  function finishLiveGame(live) {
    if (live.kind === 'pitcher') {
      const l = live.line, score = l.innings * 10 + l.ks * 4 - l.runs * 8 - l.bbs * 2;
      return { kind: 'pitcher', line: { ...l }, events: live.events.slice(), rating: rate(score, [30, 55, 80]), played: true };
    }
    const l = live.line;
    const score = l.hits * 12 + l.hr * 15 + l.doubles * 5 + l.rbi * 6 + l.bb * 4 + l.nicePlays * 10 - l.errors * 12 - l.k * 3;
    return { kind: 'fielder', position: live.position, defStat: live.defStat, line: { ...l }, events: live.events.slice(), rating: rate(score, [12, 30, 50]), played: true };
  }

  // 지금까지 기록 한 줄 (경기 중 표시)
  function liveSummary(live) {
    const l = live.line;
    if (live.kind === 'pitcher') return `${l.innings}이닝 ${l.hits}피안타 ${l.ks}탈삼진 ${l.bbs}볼넷 ${l.runs + live.innRuns}실점`;
    return `${l.ab}타수 ${l.hits}안타 ${l.hr}홈런 ${l.rbi}타점 · 호수비 ${l.nicePlays} 실책 ${l.errors}`;
  }

  // AI가 없을 때 쓰는 기본 문자중계
  // opts.intro / opts.outro: 시즌 경기용 첫 줄·끝 줄 (없으면 개막전 문장)
  function fallbackCommentary(state, game, opts = {}) {
    const n = state.name;
    const statName = s => STATS[s].name;
    // 받침이 있으면 '이', 없으면 '가' (예: 블로킹이, 구속이, 타격이)
    const iga = w => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '이' : '가'; };
    const lines = [opts.intro || `[개막전] 오늘 선발 ${POSITIONS[state.position].name} ${n}! 스프링캠프의 성과를 보여줄 시간입니다.`];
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
    lines.push(opts.outro || `[경기 종료] ${n}의 개막전 결과: ${game.rating.label}!`);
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
    return `${state.name} 선수는 훈련의 ${pct}%를 ${STATS[top].training}에 쏟았어요. ` +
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
    msgs.push(totalGain >= 30 ? '성장 속도가 훌륭하다. 이대로만 가자!' : '조급해하지 말고 꾸준히 하면 반드시 늘어.');
    return msgs.join(' ');
  }

  // 체력 단련(무한 러너) 점수: 넘은 장애물 하나에 5점, 10개부터 50점 만점 → 경험치 최대 10
  function runnerScore(cleared) { return clamp(Math.floor(cleared || 0) * 5, 0, RULES.MAX_SCORE); }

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

  // 게임 안내창 문장 (시즌 모드, 피로도 없음). 숫자는 RULES·applyTraining과 같은 값을 쓴다
  function campGuide(position) {
    const R = RULES;
    const xp = [
      `미니게임 점수 ÷ 5 = 능력치 (50점이면 +10). 능력치마다 ${R.MAX_XP}점이 만점이에요.`,
      `같은 훈련을 3번 연속 하면 그때부터 오르는 능력치 ×0.8. 골고루 하는 게 유리해요.`,
    ];
    const opening = position === 'pitcher' ? [
      '🔥 구속: 삼진을 더 많이 잡고, 목표 칸을 조금 놓쳐도 안타를 덜 맞아요.',
      '🎯 제구: 제구 미니게임이 쉬워지고, 볼을 던져도 타자가 건드려 범타가 나오기도 해요. 홈런도 덜 맞아요.',
      '🏃 체력: 더 많은 이닝을 던질 수 있어요.',
    ] : [
      '🏏 타격: 경기에서 공이 느려지고 판정 구간이 넓어져요.',
      `${STATS[POSITIONS[position].stats[1]].icon} ${STATS[POSITIONS[position].stats[1]].name}: 수비가 쉬워지고, 호수비는 늘고 실책은 줄어요.`,
      '🏃 체력: 경기 후반(4번째 타석부터) 지치지 않아요.',
    ];
    return [
      { title: '⭐ 능력치', items: xp },
      { title: '⚾ 경기 효과', items: opening },
      { title: '🏆 은퇴와 영구결번', items: [
        `모든 능력치가 ${R.MAX_XP}이 되면 "은퇴하기" 버튼이 생겨요. 그 뒤로도 원하는 만큼 경기를 하다가 은퇴하면 돼요.`,
        '은퇴하면 통산 성적과 함께 내 등번호가 구단 영구결번에 올라가요. 모든 플레이어가 함께 보는 목록이에요.',
      ] },
    ];
  }

  const Logic = {
    TRYOUT_ORDER, POSITION_ORDER, recommendPosition, campGuide, runnerScore,
    startLiveGame, nextPlay, applyPlay, autoResult, finishLiveGame, liveSummary,
    RULES, TOTAL_DAYS, levelFromXp, DAY_NAMES, clamp, newPlayer, weekOf, dayOfWeek, isRestDay, isCampOver,
    baseXp, fatigueMult, applyTraining, restAndLevelUp, simulateOpeningGame, fallbackCommentary,
    LUCK, lineSummary, trainingVector, matchPlayer, fallbackMatchReason, fallbackCoach,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
  else root.GameLogic = Logic;
})(this);
