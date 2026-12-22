// 시즌 규칙: 구단·팀 스코어·전적·순위·시즌 모드·은퇴 (순수 함수 → node 테스트 대상). 원래 게임2 "Play ball"용으로 만든 파일
// 흐름: 구단 선택 → 연습(체력 단련 빼고 6종) → 포지션 → 경기 직접 플레이 → 팀 스코어로 승/무/패 → 전적 기록
(function (root) {
  const DATA = typeof module !== 'undefined' && module.exports ? require('./data.js') : root.GameData;
  const L = typeof module !== 'undefined' && module.exports ? require('./logic.js') : root.GameLogic;
  const { POSITIONS } = DATA;

  // 가상 구단 (사용자가 지은 이름, 2026-12-04, 순서는 12/10 사용자 지정). id는 저장된 전적과 이어지도록 그대로 둔다
  const TEAMS = [
    { id: 'samsung', name: '대구 사자즈', city: '대구' },
    { id: 'kt', name: '수원 마법사즈', city: '수원' },
    { id: 'kia', name: '광주 호랑이즈', city: '광주' },
    { id: 'lg', name: '서울 쌍둥이즈', city: '서울' },
    { id: 'doosan', name: '서울 곰돌이즈', city: '서울' },
    { id: 'ssg', name: '인천 도그스', city: '인천' },
    { id: 'lotte', name: '부산 샼크스', city: '부산' },
    { id: 'nc', name: '창원 공룡즈', city: '창원' },
    { id: 'hanwha', name: '대전 꿈돌이즈', city: '대전' },
    { id: 'kiwoom', name: '서울 영웅즈', city: '서울' },
  ];
  const teamById = id => TEAMS.find(t => t.id === id);
  // 경기·연습 중 우리 선수 헬멧·유니폼 색 [밝은 색, 그림자 색] (사용자가 정함, 2026-12-06)
  const C = { red: ['#c8102e', '#8e0b20'], blue: ['#1f5fbf', '#143f80'], orange: ['#f07a1a', '#b3550c'], mint: ['#2bbfa4', '#1b8573'],
    navy: ['#24356b', '#141f42'], burgundy: ['#7d1f35', '#521222'], black: ['#2a2d36', '#121419'] };
  const TEAM_COLORS = { kia: C.red, lg: C.red, ssg: C.red, samsung: C.blue, hanwha: C.orange, nc: C.mint,
    doosan: C.navy, lotte: C.navy, kiwoom: C.burgundy, kt: C.black };

  const PRACTICE_ORDER = L.TRYOUT_ORDER.filter(s => s !== 'stamina'); // 구속→제구→블로킹→땅볼→뜬공→타격
  const STAMINA_LEVEL = 5;   // 체력은 연습하지 않으니 보통(5)으로 고정
  const INNINGS = 9, MAX_INNINGS = 12; // 9회 동점이면 12회까지 연장, 그래도 같으면 무승부

  function pickOpponent(myTeam, rng = Math.random) {
    const others = TEAMS.filter(t => t.id !== myTeam);
    return others[Math.floor(rng() * others.length)].id;
  }

  // 포지션 추천: 체력은 연습하지 않으므로 체력을 뺀 훈련 평균으로
  function recommend(scores) {
    const avg = {};
    for (const p of L.POSITION_ORDER) {
      const st = POSITIONS[p].stats.filter(s => s !== 'stamina');
      avg[p] = Math.round(st.reduce((a, s) => a + (scores[s] || 0), 0) / st.length * 10) / 10;
    }
    const best = L.POSITION_ORDER.reduce((b, p) => (avg[p] > avg[b] ? p : b), L.POSITION_ORDER[0]);
    return { best, avg };
  }

  // 연습 점수(0~50)를 그대로 경험치로 보고 숨은 레벨(1~10)을 정한다
  function playerFrom(position, scores) {
    const levels = {};
    for (const s of POSITIONS[position].stats) levels[s] = s === 'stamina' ? STAMINA_LEVEL : L.levelFromXp(scores[s] || 0);
    return { position, levels };
  }

  // 한 이닝 득점 (가중치 표에서 뽑기)
  function runs(rng, table) {
    let r = rng(), acc = 0;
    for (const [p, v] of table) { acc += p; if (r < acc) return v; }
    return 0;
  }
  // 이닝당 득점 표. 투수 경기는 내 실점이 크게 좌우하니 동료 타선을 조금 세게, 불펜은 조금 약하게
  const TEAM_BAT = [[0.70, 0], [0.17, 1], [0.08, 2], [0.04, 3], [0.01, 4]];    // 야수 경기 동료 타선 (이닝당 약 0.5점)
  const OPP_BAT = [[0.62, 0], [0.21, 1], [0.11, 2], [0.05, 3], [0.01, 4]];     // 야수 경기 상대 타선 (약 0.6점)
  const TEAM_BAT_P = [[0.60, 0], [0.21, 1], [0.12, 2], [0.05, 3], [0.02, 4]];  // 투수 경기 동료 타선 (약 0.7점)
  const BULLPEN = [[0.74, 0], [0.17, 1], [0.07, 2], [0.02, 3]];               // 투수 경기 상대 (우리 불펜 상대, 약 0.4점)

  // 팀 스코어 점수판. 경기 시작 때 동료·상대 득점을 이닝별로 미리 정해 두고,
  // 내 플레이(이벤트)가 나올 때마다 더한다 → 경기 중에도 스코어를 보여 줄 수 있고, 끝난 뒤 결과와 같다.
  // 투수: 내가 던진 이닝은 내 실점 그대로, 나머지는 불펜. 야수: 내 안타·타점·볼넷과 실책·호수비가 점수에 반영
  function newBoard(kind, rng = Math.random) {
    const P = kind === 'pitcher', n = INNINGS;
    return { kind, applied: 0, adjUs: Array(n).fill(0), adjThem: Array(n).fill(0), myRuns: [],
      usBase: Array.from({ length: n }, () => runs(rng, P ? TEAM_BAT_P : TEAM_BAT)),
      themBase: Array.from({ length: n }, () => runs(rng, P ? BULLPEN : OPP_BAT)) };
  }
  // 새로 생긴 이벤트만 반영 (여러 번 불러도 같은 이벤트는 한 번만)
  function syncBoard(board, events, rng = Math.random) {
    for (; board.applied < events.length; board.applied++) {
      const e = events[board.applied], i = Math.min(INNINGS, e.inning) - 1;
      if (board.kind === 'pitcher') { if (e.type === 'END_INNING' && e.inning <= INNINGS) board.myRuns[i] = e.runs; continue; }
      if (e.type === 'HR') board.adjUs[i] += e.rbi;                                   // 홈런 타점에 나도 포함
      else if (e.type === 'HIT' || e.type === 'DOUBLE') board.adjUs[i] += e.rbi + (rng() < (e.type === 'DOUBLE' ? 0.5 : 0.35) ? 1 : 0);
      else if (e.type === 'BB') board.adjUs[i] += rng() < 0.25 ? 1 : 0;
      else if (e.type === 'ERROR') board.adjThem[i] += rng() < 0.7 ? 1 : 0;
      else if (e.type === 'NICE_PLAY') board.adjThem[i] -= 1;                       // 실점 하나를 막음 (0점 아래로는 안 감)
    }
    return board;
  }
  // 이닝별 득점: 앞의 done개 이닝은 동료·상대 득점까지, 나머지는 내 플레이로 난 점수만
  function lines(board, done) {
    const us = board.usBase.map((b, i) => Math.max(0, (i < done ? b : 0) + board.adjUs[i]));
    const them = board.themBase.map((b, i) => board.kind === 'pitcher'
      ? (board.myRuns[i] !== undefined ? board.myRuns[i] : i < done ? b : 0)
      : Math.max(0, (i < done ? b : 0) + board.adjThem[i]));
    return { us, them };
  }
  const total = a => a.reduce((x, y) => x + y, 0);
  // 경기 중 스코어 "우리:상대" (live는 logic.js startLiveGame 상태)
  function liveScore(board, live) {
    syncBoard(board, live.events);
    if (live.kind === 'pitcher') {
      const { us, them } = lines(board, live.inning - 1);
      return { us: total(us.slice(0, live.inning - 1)), them: total(them) + live.innRuns };
    }
    const t = live.timeline[live.step], inn = t ? t.inning : INNINGS + 1;
    const { us, them } = lines(board, inn - 1);
    return { us: total(us), them: total(them) };
  }
  function liveScoreText(board, live) { const s = liveScore(board, live); return `${s.us}:${s.them}`; }
  // 경기 끝: 남은 이닝까지 채우고, 9회 동점이면 12회까지 연장
  function finishBoard(board, game, rng = Math.random) {
    syncBoard(board, game.events, rng);
    const { us, them } = lines(board, INNINGS);
    const P = board.kind === 'pitcher';
    while (total(us) === total(them) && us.length < MAX_INNINGS) { them.push(runs(rng, P ? BULLPEN : OPP_BAT)); us.push(runs(rng, P ? TEAM_BAT_P : TEAM_BAT)); }
    const u = total(us), t = total(them);
    return { us, them, usRuns: u, themRuns: t, result: u > t ? 'W' : u < t ? 'L' : 'D', extra: us.length > INNINGS };
  }
  // 끝난 경기 하나로 바로 계산 (테스트·자동 진행용)
  function teamScore(game, rng = Math.random) { return finishBoard(syncBoard(newBoard(game.kind, rng), game.events, rng), game, rng); }

  // 전적: { total: {W,D,L}, teams: { kia: {W,D,L} }, games: [최근 경기] }
  function newRecord() { return { total: { W: 0, D: 0, L: 0 }, teams: {}, games: [] }; }
  function addResult(record, myTeam, opponent, score, summary) {
    const r = JSON.parse(JSON.stringify(record || newRecord()));
    r.total[score.result]++;
    const t = r.teams[myTeam] || (r.teams[myTeam] = { W: 0, D: 0, L: 0 });
    t[score.result]++;
    r.games.unshift({ team: myTeam, opponent, us: score.usRuns, them: score.themRuns, result: score.result, summary });
    r.games = r.games.slice(0, 10);
    return r;
  }
  function recordText(rec) { return `${rec.W}승 ${rec.D}무 ${rec.L}패`; }
  function winRate(rec) { const n = rec.W + rec.L; return n ? (rec.W / n).toFixed(3).replace(/^0/, '') : '-'; }
  // 리그 순위: 승률(무승부 제외) 높은 순, 같으면 승 많은 순. 경기 없는 구단은 아래로
  function standings(teams) {
    const rows = TEAMS.map(t => { const r = (teams && teams[t.id]) || { W: 0, D: 0, L: 0 }; const n = r.W + r.L;
      return { id: t.id, name: t.name, W: r.W, D: r.D, L: r.L, games: r.W + r.D + r.L, pct: n ? r.W / n : null }; });
    rows.sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || b.W - a.W || a.L - b.L);
    let rank = 0;
    rows.forEach((r, i) => { if (i === 0 || r.pct !== rows[i - 1].pct || r.W !== rows[i - 1].W || r.L !== rows[i - 1].L) rank = i + 1; r.rank = rank; });
    return rows;
  }
  // ---------- 게임1 시즌 모드 (훈련·경기를 자유롭게 오가며 전적을 쌓음, 피로도 없음) ----------
  const REPORT_EVERY = 5; // 5경기마다 (12/8 사용자 요청 10→5) 시즌 리포트(AI 코치 한마디 + 닮은 KBO 선수)
  const clone = o => JSON.parse(JSON.stringify(o));
  function newCareer(name, team, position, tryout, number) {
    return { ...L.newPlayer(name, position), mode: 'season', team, number: Number.isInteger(number) ? number : null, tryout: tryout || null,
      record: { W: 0, D: 0, L: 0 }, games: [], reports: [], nextOpp: pickOpponent(team),
      coins: 0, items: { cheer: 0, bat: 0, glove: 0, rosin: 0 }, mission: null, missionLog: { done: 0, failed: 0 } };
  }
  function train(state, stat, score) { const r = L.applyTraining(state, stat, score, { free: true }); r.state.lastAction = 'train'; return r; }
  // 경기에 나갈 때의 능력 = 지금 경험치 그대로
  function matchSetup(state) { return { position: state.position, levels: { ...state.levels } }; }
  function recordGame(state, score, game) {
    const s = migrate(clone(state));
    s.record[score.result]++;
    s.coins += ECON.GAME_COINS[score.result]; s.lastAction = 'game';
    s.games.push({ no: s.games.length + 1, opp: s.nextOpp, us: score.usRuns, them: score.themRuns, result: score.result,
      line: L.lineSummary(game), rating: ratingLabel(game), stat: gameStat(game), look: todayMatch(game, s.position).player.name });
    s.day++;
    s.nextOpp = pickOpponent(s.team);
    return s;
  }
  function reportDue(state) { return state.games.length > 0 && state.games.length % REPORT_EVERY === 0 && state.reports.length < state.games.length / REPORT_EVERY; }
  // 타율(야수)·평균자책점(투수) 계산용 숫자
  function gameStat(game) { const l = game.line; return game.kind === 'pitcher' ? { ip: l.innings, r: l.runs } : { ab: l.ab, h: l.hits }; }
  // games의 타율 또는 평균자책점. 계산할 수 없으면 '-'
  function rateStat(games, position) {
    const st = games.map(g => g.stat).filter(Boolean);
    if (position === 'pitcher') {
      const ip = st.reduce((a, x) => a + x.ip, 0), r = st.reduce((a, x) => a + x.r, 0);
      return { label: '평균자책점', value: ip ? (r * 9 / ip).toFixed(2) : '-' };
    }
    const ab = st.reduce((a, x) => a + x.ab, 0), h = st.reduce((a, x) => a + x.h, 0);
    return { label: '타율', value: ab ? (h / ab).toFixed(3).replace(/^0/, '') : '-' };
  }
  // 지난 리포트 이후 5경기·훈련 요약
  function seasonReport(state) {
    const last = state.reports[state.reports.length - 1], from = last ? last.historyAt : 0;
    const hs = state.history.slice(from), games = state.games.slice(-REPORT_EVERY);
    const rec = { W: 0, D: 0, L: 0 }; games.forEach(g => rec[g.result]++);
    const gains = {}, counts = {};
    for (const st of Object.keys(state.xp)) { const h = hs.filter(x => x.stat === st); counts[st] = h.length; gains[st] = Math.round(h.reduce((a, x) => a + x.xpGain, 0) * 10) / 10; }
    return { no: state.reports.length + 1, fromGame: games[0].no, toGame: games[games.length - 1].no, rec, total: { ...state.record },
      runsFor: games.reduce((a, g) => a + g.us, 0), runsAgainst: games.reduce((a, g) => a + g.them, 0),
      trainings: hs.length, counts, gains, xp: { ...state.xp }, avgScore: hs.length ? Math.round(hs.reduce((a, x) => a + x.score, 0) / hs.length * 10) / 10 : 0,
      lines: games.map(g => g.line), historyAt: state.history.length,
      rate: { label: rateStat(games, state.position).label, period: rateStat(games, state.position).value, season: rateStat(state.games, state.position).value } };
  }
  function addReport(state, report) { const s = clone(state); s.reports.push(report); return s; }
  function fallbackSeasonCoach(state, report) {
    const stats = POSITIONS[state.position].stats, r = report.rec;
    const least = stats.slice().sort((a, b) => report.counts[a] - report.counts[b])[0];
    const msgs = [`${report.fromGame}~${report.toGame}번째 경기 ${r.W}승 ${r.D}무 ${r.L}패, ${report.rate.label} ${report.rate.period}.`];
    msgs.push(r.W > r.L ? '좋은 흐름이야, 이 기세 그대로 가자!' : r.W === r.L ? '반타작이면 나쁘지 않아. 한 끗 차이를 만들어 보자.' : '지는 경기가 많았지만, 훈련이 쌓이면 반드시 달라져.');
    if (report.trainings === 0) msgs.push('이번엔 훈련을 한 번도 안 했던데, 경기 사이사이 훈련도 챙기자.');
    else if (report.counts[least] === 0) msgs.push(`${DATA.STATS[least].training}은 안 했던데, 다음엔 조금 챙겨 보자.`);
    return msgs.join(' ');
  }

  // ---------- 경기마다 '오늘의 닮은꼴' KBO 선수: 이 경기 기록만으로 고름 ----------
  // KBO 선수 성향 벡터와 같은 순서: 투수 [구속, 제구, 체력], 야수 [타격, 수비, 체력]
  const cap = v => Math.max(0, Math.min(1, v));
  function gameFacts(game) {
    const l = game.line;
    if (game.kind === 'pitcher') {
      const outs = Math.max(3, l.innings * 3);
      return { scores: [cap(l.ks / outs * 2.5), cap(1 - (l.hits + l.bbs * 2) / outs), cap((l.innings - 3) / 6)],
        hooks: [`탈삼진 ${l.ks}개`, `${l.innings}이닝 볼넷 ${l.bbs}개로 안정적인 투구`, `${l.innings}이닝을 책임진 투구`] };
    }
    const routine = game.events.filter(e => e.type === 'ROUTINE').length;
    return { scores: [cap((l.hits + l.hr * 1.5 + l.rbi * 0.5) / 4), cap((l.nicePlays + routine * 0.4 - l.errors * 0.8) / 2), cap((l.bb + l.doubles) / 2)],
      hooks: [`${l.ab}타수 ${l.hits}안타${l.hr ? ` ${l.hr}홈런` : ''}${l.rbi ? ` ${l.rbi}타점` : ''}`, `호수비 ${l.nicePlays}번${l.errors ? '' : ', 실책 없는 수비'}`, `볼넷·2루타로 ${l.bb + l.doubles}번 누상을 누빈 경기`] };
  }
  function todayMatch(game, position) {
    const f = gameFacts(game), raw = f.scores.map(v => v * v + 0.05), sum = raw.reduce((a, b) => a + b, 0);
    const vec = raw.map(v => v / sum);
    let best = null;
    for (const p of DATA.KBO_PLAYERS[position]) {
      const d = Math.hypot(...p.profile.map((x, i) => x - vec[i]));
      if (!best || d < best.d) best = { player: p, d };
    }
    const top = f.scores.indexOf(Math.max(...f.scores));
    return { player: best.player, vector: vec, similarity: Math.round(Math.max(0, 1 - best.d / Math.SQRT2) * 100),
      hook: f.scores[top] >= 0.1 ? f.hooks[top] : null }; // 내세울 기록이 없으면 null
  }
  function fallbackTodayReason(state, game, m) {
    const who = `${m.player.style} ${m.player.name} 선수(${m.player.type})`;
    const rec = m.player.record ? ` ${m.player.name} 선수의 2026 시즌은 ${m.player.record}였죠.` : '';
    return m.hook ? `오늘 ${m.hook}! ${who}를 닮은 경기였어요.${rec} 이 흐름 그대로 다음 경기도 기대해 볼게요.`
      : `오늘은 쉽지 않은 경기였어요. 그래도 ${who}처럼 다음 경기에서 반등해 봐요.${rec || ' 훈련으로 능력치를 올리면 경기가 한결 쉬워져요.'}`;
  }

  // AI 문장에서 사람 이름 뒤에 '선수'를 붙인다 (사용자 요청 12/22: "이주하 선수", "오스틴 선수")
  // 이름 바로 뒤 조사는 '선수'(받침 없음)에 맞게 바꾼다: 이주하는 → 이주하 선수는, 오스틴을 → 오스틴 선수를
  const SUNSU_JOSA = { '은': '는', '는': '는', '이': '가', '가': '가', '을': '를', '를': '를', '과': '와', '와': '와',
    '으로': '로', '로': '로', '이랑': '랑', '랑': '랑', '이나': '나', '나': '나', '이야': '야', '야': '야', '이고': '고', '이며': '며' };
  const SUNSU_PREFIX = [['이었', '였'], ['이에요', '예요'], ['이죠', '죠'], ['이다', '다'], ['이라', '라']];
  function addSunsu(text, names) {
    let out = String(text == null ? '' : text);
    for (const name of [...new Set((names || []).map(n => String(n || '').trim()))].filter(n => n.length >= 2)) {
      const re = new RegExp(`(?<![가-힣A-Za-z])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\s*선수)([가-힣]*)`, 'g');
      out = out.replace(re, (_, rest) => {
        if (rest in SUNSU_JOSA) return `${name} 선수${SUNSU_JOSA[rest]}`;
        const pre = SUNSU_PREFIX.find(([a]) => rest.startsWith(a));
        return `${name} 선수${pre ? pre[1] + rest.slice(pre[0].length) : rest}`;
      });
    }
    return out;
  }

  // ---------- 은퇴·영구결번 ----------
  // 모든 능력치 경험치가 만점이면 은퇴할 수 있다 (그 뒤로도 원하는 만큼 경기 가능)
  function canRetire(state) { return Object.values(state.xp).every(x => x >= L.RULES.MAX_XP); }
  // 공개 목록에 올라가는 이름이라 간단한 금칙어 검사 (공백·특수문자 빼고 비교)
  const BAD_WORDS = ['시발', '씨발', '씨빨', '시바', 'ㅅㅂ', 'ㅆㅂ', '병신', 'ㅂㅅ', '븅신', '개새', '새끼', 'ㅅㄲ', '좆', '존나', 'ㅈㄴ', '지랄', 'ㅈㄹ',
    '미친', '닥쳐', '꺼져', '엠창', '애미', '느금', '니미', '섹스', '야동', 'fuck', 'shit', 'bitch', 'sex'];
  function badName(name) {
    const n = String(name || '').toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '');
    return BAD_WORDS.some(w => n.includes(w));
  }
  // 은퇴식에 보여 주고 영구결번 목록에 올리는 통산 기록
  function careerEntry(state) {
    const counts = {};
    for (const g of state.games) if (g.look) counts[g.look] = (counts[g.look] || 0) + 1;
    const look = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || L.matchPlayer(state).player.name;
    return { name: String(state.name).slice(0, 10), team: state.team, number: state.number, position: state.position,
      games: state.games.length, record: { ...state.record }, rate: rateStat(state.games, state.position).value, look };
  }
  // 영구결번 목록({team: [{number}, ...]})에서 그 구단이 쓸 수 없는 번호
  function takenNumbers(list, team) { return new Set(((list && list[team]) || []).map(e => e.number)); }

  // ---------- 코인·미션·치어리더 (2026-12-12: 오래 하는 게임으로) ----------
  // 코인 버는 곳: 경기(승 20·무 10·패 5), 미션 성공(보상은 미션마다). 휴식 코인은 12/12 사용자 요청으로 없앰
  // 코인 쓰는 곳(12/12 사용자 결정, 모두 한 경기용): 치어리더 100코인 = 모든 확률 UP, 골든 장비 50코인 = 그 능력 확률 UP
  const ECON = { GAME_COINS: { W: 20, D: 10, L: 5 }, CHEER_PRICE: 100, CHEER_BOOST: 1,
    LEGACY_COINS: 50, LEGACY_CHEER: 1, GEAR_BOOST: 1 };
  // 12/22 사용자 결정: 아이템 효과는 '+1단계' 대신 '확률 UP'. 숨은 레벨 +1(10에서 막힘)에 더해
  // 경기 확률 보너스(luck)를 준다. 능력치가 만땅이어도 효과가 있고, 100%가 되지는 않는다(숫자는 logic.js LUCK)
  // 장비 이름은 여기서만 정한다 (사용자가 '골든 ○○' / '승리의 ○○' 고민 중, 12/12)
  // stats(position): 경기에서 올려 주는 능력. 야수는 배트·글러브, 투수는 글러브·로진
  const defStat = p => POSITIONS[p].stats.find(s => s !== 'batting' && s !== 'stamina');
  const GEAR = {
    bat:   { name: '골든 배트', icon: '🏏', price: 50, unlock: 5, for: p => p !== 'pitcher', stats: () => ['batting'], luck: () => ['hit'],
      desc: () => '이번 경기 안타·홈런 확률 UP' },
    glove: { name: '골든 글러브', icon: '🧤', price: 50, unlock: 5, for: () => true,
      stats: p => [p === 'pitcher' ? 'velo' : defStat(p)], luck: p => [p === 'pitcher' ? 'k' : 'def'],
      desc: p => p === 'pitcher' ? '이번 경기 삼진 확률 UP' : '이번 경기 수비 성공 확률 UP' },
    rosin: { name: '골든 로진', icon: '🧂', price: 50, unlock: 5, for: p => p === 'pitcher', stats: () => ['control'], luck: () => ['k'],
      desc: () => '이번 경기 삼진 확률 UP' },
  };
  // 상점 물건 (치어리더 + 포지션별 장비). 모두 한 경기에 한 개씩 쓰면 없어진다
  const ITEMS = {
    cheer: { name: '치어리더', icon: '📣', price: ECON.CHEER_PRICE, unlock: 10, for: () => true, stats: p => POSITIONS[p].stats.slice(),
      luck: p => p === 'pitcher' ? ['k'] : ['hit', 'def'], desc: () => '이번 경기 모든 확률 UP', boost: ECON.CHEER_BOOST },
    ...Object.fromEntries(Object.entries(GEAR).map(([id, g]) => [id, { ...g, boost: ECON.GEAR_BOOST }])),
  };
  const gearFor = position => Object.keys(GEAR).filter(id => GEAR[id].for(position));
  const itemsFor = position => Object.keys(ITEMS).filter(id => ITEMS[id].for(position));
  // 예전 저장(코인 없음)도 그대로 이어서 하도록 빈 칸을 채운다. 잠깐 있던 영구 장비(state.gear)는 1개씩으로 바꿈
  function migrate(state) {
    if (!state) return state;
    if (typeof state.coins !== 'number') state.coins = 0;
    if (!state.items) state.items = {};
    for (const id of Object.keys(ITEMS)) if (typeof state.items[id] !== 'number') state.items[id] = 0;
    if (state.gear) { for (const id of Object.keys(state.gear)) if (state.gear[id] && id in state.items) state.items[id]++; delete state.gear; }
    if (state.mission === undefined) state.mission = null;
    if (state.mission && !state.mission.from) state.mission.from = 'coach';
    if (!state.missionLog) state.missionLog = { done: 0, failed: 0 };
    return state;
  }
  // 은퇴한 선수가 있으면 새 선수 보상 (작게: 코인 50 + 치어리더 1장, 은퇴 횟수와 상관없이 같음)
  function legacyBonus(retiredCount) { return retiredCount > 0 ? { coins: ECON.LEGACY_COINS, cheer: ECON.LEGACY_CHEER } : { coins: 0, cheer: 0 }; }
  // 코인·아이템은 선수가 바뀌어도 이어진다 (12/22 사용자 결정): 은퇴·새로 시작 때 지갑으로 빼 두었다가 새 선수에게 더함
  function walletOf(state) {
    const s = migrate(clone(state || {})), w = { coins: s.coins || 0, items: {} };
    for (const id of Object.keys(ITEMS)) w.items[id] = s.items[id] || 0;
    return w;
  }
  function mergeWallets(...ws) {
    const out = { coins: 0, items: Object.fromEntries(Object.keys(ITEMS).map(id => [id, 0])) };
    for (const w of ws) if (w) { out.coins += Math.max(0, w.coins || 0); for (const id of Object.keys(ITEMS)) out.items[id] += Math.max(0, (w.items || {})[id] || 0); }
    return out;
  }
  function addWallet(state, w) {
    const s = migrate(clone(state)), m = mergeWallets(w);
    s.coins += m.coins; for (const id of Object.keys(ITEMS)) s.items[id] += m.items[id];
    return s;
  }
  function applyLegacy(state, bonus) {
    const s = migrate(clone(state));
    s.coins += bonus.coins; s.items.cheer += bonus.cheer; s.legacy = bonus.coins || bonus.cheer ? bonus : null;
    return s;
  }
  // 계정 레벨이 모자라면 잠김 (골든 장비 5레벨, 치어리더 10레벨: 12/13 사용자 결정)
  const itemLocked = (id, level) => (level || 1) < ITEMS[id].unlock;
  function buyItem(state, id, level = 1) {
    const it = ITEMS[id], s = migrate(clone(state));
    if (!it || !it.for(s.position)) throw new Error('item not for position');
    if (itemLocked(id, level)) throw new Error('locked');
    if (s.coins < it.price) throw new Error('not enough coins');
    s.coins -= it.price; s.items[id]++;
    return s;
  }
  // 고른 물건을 1개씩 쓰고, 경기 능력을 올린 setup을 돌려준다 (최대 레벨에서 멈춤)
  function useItems(state, ids, level = 1) {
    const s = migrate(clone(state)), setup = { ...matchSetup(s), luck: {}, luckItems: {} }, used = [];
    for (const id of new Set(ids || [])) {
      const it = ITEMS[id];
      if (!it || !it.for(s.position) || s.items[id] < 1 || itemLocked(id, level)) throw new Error('cannot use ' + id);
      s.items[id]--; used.push(id);
      for (const st of it.stats(s.position)) if (st in setup.levels) setup.levels[st] = Math.min(L.RULES.MAX_LEVEL, setup.levels[st] + it.boost);
      for (const k of it.luck(s.position)) {
        setup.luck[k] = (setup.luck[k] || 0) + 1;
        // 그 확률을 올려 준 아이템 목록 (발동 연출·보장·환불용). 장비가 치어리더보다 앞
        const list = setup.luckItems[k] = setup.luckItems[k] || [];
        if (id === 'cheer') list.push(id); else list.splice(list.indexOf('cheer') < 0 ? list.length : list.indexOf('cheer'), 0, id);
      }
    }
    setup.items = used;
    return { state: s, setup };
  }

  // 경기 내내 한 번도 발동하지 못한 아이템은 돌려준다 (12/22 사용자 결정). fired: 발동한 아이템 id들
  function refundItems(state, used, fired) {
    const s = migrate(clone(state)), back = (used || []).filter(id => !(fired || []).includes(id) && id in s.items);
    for (const id of back) s.items[id]++;
    return { state: s, refunded: back };
  }

  // ---------- 계정 레벨 (12/13): 선수가 은퇴해도 이어짐. 훈련으로만 쌓이고 경기는 코인만 준다 ----------
  const ACCOUNT = { PER_LEVEL: 100, TRAIN: 10, MISSION: 20, RETIRE: 100 };
  function newAccount() { return { xp: 0 }; }
  function accountLevel(acc) {
    const xp = Math.max(0, (acc && acc.xp) || 0);
    return { level: 1 + Math.floor(xp / ACCOUNT.PER_LEVEL), into: xp % ACCOUNT.PER_LEVEL, need: ACCOUNT.PER_LEVEL };
  }
  // 돌려주는 값: { acc, gained, levelUp(새 레벨, 없으면 0), unlocked(이번에 풀린 아이템 id들) }
  function addAccountXp(acc, amount) {
    const before = accountLevel(acc).level, next = { ...(acc || newAccount()), xp: ((acc && acc.xp) || 0) + amount };
    const after = accountLevel(next).level;
    const unlocked = Object.keys(ITEMS).filter(id => ITEMS[id].unlock > before && ITEMS[id].unlock <= after);
    return { acc: next, gained: amount, levelUp: after > before ? after : 0, unlocked };
  }

  // 미션: 숫자(목표·보상)는 게임이 정하고, AI는 말풍선 문장만 만든다. 수락해야 훈련·경기를 할 수 있다
  // game 미션은 다음 경기 한 번으로 성공/실패, train 미션은 그 훈련을 했을 때 성공/실패
  const MISSIONS = {
    hits:     { scope: 'game', who: 'fielder', goal: n => `다음 경기에서 안타 ${n}개 이상`, ok: (g, sc, n) => g.line.hits >= n },
    rbi:      { scope: 'game', who: 'fielder', goal: () => '다음 경기에서 타점 올리기', ok: g => g.line.rbi >= 1 },
    hr:       { scope: 'game', who: 'fielder', goal: () => '다음 경기에서 홈런 치기', ok: g => g.line.hr >= 1 },
    noError:  { scope: 'game', who: 'fielder', goal: () => '다음 경기를 실책 없이 마치기', ok: g => g.line.errors === 0 },
    nicePlay: { scope: 'game', who: 'fielder', goal: () => '다음 경기에서 호수비 1번', ok: g => g.line.nicePlays >= 1 },
    ks:       { scope: 'game', who: 'pitcher', goal: n => `다음 경기에서 탈삼진 ${n}개 이상`, ok: (g, sc, n) => g.line.ks >= n },
    innings:  { scope: 'game', who: 'pitcher', goal: n => `다음 경기에서 ${n}이닝 이상 던지기`, ok: (g, sc, n) => g.line.innings >= n },
    lowRuns:  { scope: 'game', who: 'pitcher', goal: () => '다음 경기에서 3이닝 이상 2실점 이하', ok: g => g.line.innings >= 3 && g.line.runs <= 2 },
    win:      { scope: 'game', who: 'all', goal: () => '다음 경기 팀 승리', ok: (g, sc) => sc.result === 'W' },
    train:    { scope: 'train', who: 'all', goal: (n, stat) => `${DATA.STATS[stat].training}에서 ${n}점 이상`, ok: (score, n) => score >= n },
  };
  // 미션을 주는 사람: 우리 팀 코치 또는 다음 상대 팀 라이벌 (반반, 12/14 사용자 아이디어)
  const MISSION_FROM = { coach: { title: '📢 코치의 미션' }, rival: { title: '🔥 라이벌의 도발' } };
  function pickMission(state, rng = Math.random) {
    const m = pickMissionGoal(state, rng);
    m.from = rng() < 0.5 ? 'rival' : 'coach';
    return m;
  }
  function pickMissionGoal(state, rng) {
    const P = state.position === 'pitcher', lv = state.levels, ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
    if (rng() < 0.3) {
      const stats = POSITIONS[state.position].stats, stat = stats[Math.floor(rng() * stats.length)];
      const target = Math.min(45, 25 + (lv[stat] - 1) * 2 + ri(0, 1) * 5);
      return makeMission('train', target, 15 + Math.round((target - 25) / 2), stat);
    }
    const pool = Object.keys(MISSIONS).filter(k => MISSIONS[k].scope === 'game' && (MISSIONS[k].who === 'all' || MISSIONS[k].who === (P ? 'pitcher' : 'fielder')));
    const kind = pool[Math.floor(rng() * pool.length)];
    if (kind === 'hits') { const n = lv.batting >= 6 ? 2 : 1; return makeMission(kind, n, n === 2 ? 45 : 25); }
    if (kind === 'ks') { const n = lv.velo >= 6 ? 3 : 2; return makeMission(kind, n, n === 3 ? 40 : 30); }
    if (kind === 'innings') { const n = Math.min(7, 3 + Math.floor(lv.stamina / 3)); return makeMission(kind, n, 20 + n * 5); }
    return makeMission(kind, null, { rbi: 30, hr: 60, noError: 25, nicePlay: 35, lowRuns: 40, win: 30 }[kind]);
  }
  function makeMission(kind, target, reward, stat) {
    const m = MISSIONS[kind];
    return { kind, scope: m.scope, target, stat: stat || null, reward, goal: m.goal(target, stat), from: 'coach', accepted: false, text: null };
  }
  // ev: { type: 'game', game, score } 또는 { type: 'train', stat, score }
  // 이번 일로 미션이 끝나면 { state(미션 비움·보상 반영), outcome: { success, reward, goal } }, 상관없으면 outcome null
  function resolveMission(state, ev) {
    const m = state.mission;
    if (!m || !m.accepted || m.scope !== ev.type || (m.scope === 'train' && m.stat !== ev.stat)) return { state, outcome: null };
    const def = MISSIONS[m.kind];
    const success = m.scope === 'game' ? Boolean(def.ok(ev.game, ev.score, m.target)) : Boolean(def.ok(ev.score, m.target));
    const s = migrate(clone(state));
    if (success) { s.coins += m.reward; s.missionLog.done++; } else s.missionLog.failed++;
    s.mission = null;
    return { state: s, outcome: { success, reward: success ? m.reward : 0, goal: m.goal } };
  }
  function acceptMission(state) { const s = clone(state); s.mission.accepted = true; return s; }
  // 받침에 따라 은/는, 이/가 고르기
  const josa = (w, withB, noB) => {
    const t = String(w), ch = t[t.length - 1], c = t.charCodeAt(t.length - 1);
    const batchim = /\d/.test(ch) ? '0136780'.includes(ch) : c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 > 0; // 숫자는 읽는 소리로 (영·일·삼·육·칠·팔)
    return t + (batchim ? withB : noB);
  };
  // AI가 없을 때 말풍선 문장 (4문장: 지난 경기 → 능력치 → 미션 → 한마디). 코치는 따뜻한 응원, 라이벌은 거만한 도발 (말투가 확실히 달라야 함, 사용자 강조)
  function fallbackMission(state, m) {
    const last = state.games[state.games.length - 1], opp = teamById(state.nextOpp).name;
    const stats = POSITIONS[state.position].stats, top = stats.slice().sort((a, b) => state.xp[b] - state.xp[a])[0];
    const low = stats.slice().sort((a, b) => state.xp[a] - state.xp[b])[0];
    const T = DATA.STATS[top].name, Lw = DATA.STATS[low].name, score = last ? `${last.us}:${last.them} ${RESULT_LABEL[last.result]}` : '';
    if (m.from === 'rival') return [
      !last ? '네가 이번에 새로 들어왔다는 신인이냐?' : last.result === 'W' ? `지난 경기 ${score}? 운이 좋았던 거겠지.` : `지난 경기 ${score}, 관중석에서 아주 잘 봤다.`,
      state.xp[top] > 0 ? `${josa(`${T} ${state.xp[top]}`, '은', '는')} 그럭저럭인데 ${josa(`${Lw} ${state.xp[low]}`, '은', '는')} 좀 심하지 않냐?` : '능력치가 전부 0이던데, 그걸로 프로 무대에 서겠다고?',
      `우리 ${opp} 상대로 '${m.goal}', 정말 해낼 수 있겠어?`,
      `너가 못한다에 ${m.reward}코인 건다.`, // 문구는 사용자가 정함 (12/14)
    ].join(' ');
    return [
      !last ? '이제 막 시즌을 시작했구나, 반가워!' : last.result === 'W' ? `지난 경기 ${score}, 정말 잘했어!` : `지난 경기 ${score}였지만 고개 숙일 필요 없어.`,
      state.xp[top] > 0 ? `${T} 능력치가 ${state.xp[top]}까지 올라온 게 보여, ${josa(Lw, '만', '만')} 조금 더 챙기면 완벽하겠어.` : '능력치는 지금부터 하나씩 차근차근 쌓아 가면 돼.',
      `이번 미션은 ${josa(`'${m.goal}'`.slice(0, -1), '\'으로', '\'로')} 가 보자.`,
      `해내면 ${m.reward}코인 줄게, 난 너를 믿는다!`,
    ].join(' ');
  }
  // 체력 단련(무한 러너) 최고 기록: 넘은 장애물 개수
  function recordBest(state, cleared) {
    const prev = (state.best && state.best.runner) || 0;
    if (!(cleared > prev)) return { state, isNew: false, prev };
    const s = clone(state); s.best = { ...(s.best || {}), runner: cleared };
    return { state: s, isNew: true, prev };
  }
  function economyGuide(position = 'infielder') {
    return { title: '🪙 코인·미션', items: [
      `말풍선 미션을 수락해야 훈련·경기를 할 수 있어요. 성공하면 코인을 받아요.`,
      `레벨 XP: 훈련 한 번 +${ACCOUNT.TRAIN}, 미션 성공 +${ACCOUNT.MISSION}, 은퇴 +${ACCOUNT.RETIRE}. ${ACCOUNT.PER_LEVEL} XP마다 레벨이 올라요. 은퇴하거나 새로 시작해도 레벨은 그대로예요.`,
      `골든 장비는 ${GEAR.bat.unlock}레벨, 치어리더는 ${ITEMS.cheer.unlock}레벨부터 살 수 있어요.`,
      `경기 승리 +${ECON.GAME_COINS.W} · 무승부 +${ECON.GAME_COINS.D} · 패배 +${ECON.GAME_COINS.L} 코인.`,
      `치어리더(${ECON.CHEER_PRICE}코인)는 그 경기 동안 모든 확률 UP. 능력치가 만땅이어도 효과가 있어요.`,
      `${gearFor(position).map(id => `${GEAR[id].name}(${GEAR[id].desc(position)})`).join(', ')}: 하나에 ${GEAR[gearFor(position)[0]].price}코인. 아이템은 모두 경기 시작 전에 골라 쓰고, 한 경기만 효과가 있어요.`,
      `코인과 아이템은 은퇴하거나 새로 시작해도 다음 선수에게 그대로 이어져요. 은퇴해서 영구결번을 남기면 ${ECON.LEGACY_COINS}코인과 치어리더 ${ECON.LEGACY_CHEER}장을 더 받아요.`,
    ] };
  }

  // 시즌 경기 평가 문구 (개막전용 '개막전 MVP', '무난한 데뷔' → 'MVP', '무난한 경기')
  const ratingLabel = game => game.rating.label.replace('개막전 ', '').replace('데뷔', '경기');
  const RESULT_LABEL = { W: '승리', D: '무승부', L: '패배' };

  const Season = { TEAMS, teamById, PRACTICE_ORDER, STAMINA_LEVEL, INNINGS, MAX_INNINGS, RESULT_LABEL,
    REPORT_EVERY, ratingLabel, newCareer, ECON, GEAR, ITEMS, gearFor, itemsFor, itemLocked, buyItem, useItems, refundItems, ACCOUNT, newAccount, accountLevel, addAccountXp, MISSIONS, MISSION_FROM, migrate, legacyBonus, applyLegacy, walletOf, mergeWallets, addWallet, pickMission, makeMission, resolveMission, acceptMission, fallbackMission, economyGuide, recordBest, train, matchSetup, todayMatch, fallbackTodayReason, addSunsu, recordGame, rateStat, canRetire, badName, careerEntry, takenNumbers, reportDue, seasonReport, addReport, fallbackSeasonCoach,
    TEAM_COLORS, pickOpponent, recommend, standings, playerFrom, teamScore, newBoard, syncBoard, liveScore, liveScoreText, finishBoard, newRecord, addResult, recordText, winRate };
  if (typeof module !== 'undefined' && module.exports) module.exports = Season;
  else root.Season = Season;
})(this);
