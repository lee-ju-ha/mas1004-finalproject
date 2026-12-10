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
      record: { W: 0, D: 0, L: 0 }, games: [], reports: [], nextOpp: pickOpponent(team) };
  }
  function train(state, stat, score) { return L.applyTraining(state, stat, score, { free: true }); }
  // 경기에 나갈 때의 능력 = 지금 경험치 그대로
  function matchSetup(state) { return { position: state.position, levels: { ...state.levels } }; }
  function recordGame(state, score, game) {
    const s = clone(state);
    s.record[score.result]++;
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
    return m.hook ? `오늘 ${m.hook}! ${who}를 닮은 경기였어요.` : `오늘은 쉽지 않은 경기였어요. 그래도 ${who}처럼 다음 경기에서 반등해 봐요.`;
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

  // 시즌 경기 평가 문구 (개막전용 '개막전 MVP', '무난한 데뷔' → 'MVP', '무난한 경기')
  const ratingLabel = game => game.rating.label.replace('개막전 ', '').replace('데뷔', '경기');
  const RESULT_LABEL = { W: '승리', D: '무승부', L: '패배' };

  const Season = { TEAMS, teamById, PRACTICE_ORDER, STAMINA_LEVEL, INNINGS, MAX_INNINGS, RESULT_LABEL,
    REPORT_EVERY, ratingLabel, newCareer, train, matchSetup, todayMatch, fallbackTodayReason, recordGame, rateStat, canRetire, badName, careerEntry, takenNumbers, reportDue, seasonReport, addReport, fallbackSeasonCoach,
    TEAM_COLORS, pickOpponent, recommend, standings, playerFrom, teamScore, newBoard, syncBoard, liveScore, liveScoreText, finishBoard, newRecord, addResult, recordText, winRate };
  if (typeof module !== 'undefined' && module.exports) module.exports = Season;
  else root.Season = Season;
})(this);
