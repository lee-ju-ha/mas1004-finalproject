// 게임2 "Play ball" 규칙 (AI 없음). 순수 함수만 → node 테스트 대상
// 흐름: 구단 선택 → 연습(체력 단련 빼고 6종) → 포지션 → 경기 직접 플레이 → 팀 스코어로 승/무/패 → 전적 기록
(function (root) {
  const DATA = typeof module !== 'undefined' && module.exports ? require('./data.js') : root.GameData;
  const L = typeof module !== 'undefined' && module.exports ? require('./logic.js') : root.GameLogic;
  const { POSITIONS } = DATA;

  // 가상 구단 (사용자가 지은 이름, 2026-12-04). id는 저장된 전적과 이어지도록 그대로 둔다
  const TEAMS = [
    { id: 'kia', name: '광주 호랑이즈', city: '광주' },
    { id: 'samsung', name: '대구 사자즈', city: '대구' },
    { id: 'lg', name: '서울 쌍둥이즈', city: '서울' },
    { id: 'doosan', name: '서울 곰돌이즈', city: '서울' },
    { id: 'kt', name: '수원 마법사즈', city: '수원' },
    { id: 'ssg', name: '인천 도그스', city: '인천' },
    { id: 'lotte', name: '부산 샼크스', city: '부산' },
    { id: 'hanwha', name: '대전 꿈돌이즈', city: '대전' },
    { id: 'nc', name: '창원 공룡즈', city: '창원' },
    { id: 'kiwoom', name: '서울 영웅즈', city: '서울' },
  ];
  const teamById = id => TEAMS.find(t => t.id === id);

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

  // 직접 한 경기(finishLiveGame 결과)로 팀 스코어를 만든다.
  // 투수: 내가 던진 이닝은 내 실점 그대로, 나머지는 불펜. 야수: 내 안타·타점·볼넷과 실책·호수비가 점수에 반영
  function teamScore(game, rng = Math.random) {
    const us = Array(INNINGS).fill(0), them = Array(INNINGS).fill(0);
    if (game.kind === 'pitcher') {
      const mine = game.line.innings;
      for (const e of game.events) if (e.type === 'END_INNING' && e.inning <= INNINGS) them[e.inning - 1] = e.runs;
      for (let i = mine; i < INNINGS; i++) them[i] = runs(rng, BULLPEN);
      for (let i = 0; i < INNINGS; i++) us[i] = runs(rng, TEAM_BAT_P);
    } else {
      for (let i = 0; i < INNINGS; i++) { us[i] = runs(rng, TEAM_BAT); them[i] = runs(rng, OPP_BAT); }
      for (const e of game.events) {
        const i = Math.min(INNINGS, e.inning) - 1;
        if (e.type === 'HR') us[i] += e.rbi;                                        // 홈런 타점에 나도 포함
        else if (e.type === 'HIT' || e.type === 'DOUBLE') us[i] += e.rbi + (rng() < (e.type === 'DOUBLE' ? 0.5 : 0.35) ? 1 : 0);
        else if (e.type === 'BB') us[i] += rng() < 0.25 ? 1 : 0;
        else if (e.type === 'ERROR') them[i] += rng() < 0.7 ? 1 : 0;
        else if (e.type === 'NICE_PLAY' && them[i] > 0) them[i] -= 1;
      }
    }
    // 연장
    const sum = a => a.reduce((x, y) => x + y, 0);
    const P = game.kind === 'pitcher';
    while (sum(us) === sum(them) && us.length < MAX_INNINGS) { them.push(runs(rng, P ? BULLPEN : OPP_BAT)); us.push(runs(rng, P ? TEAM_BAT_P : TEAM_BAT)); }
    const u = sum(us), t = sum(them);
    return { us, them, usRuns: u, themRuns: t, result: u > t ? 'W' : u < t ? 'L' : 'D', extra: us.length > INNINGS };
  }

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
  const RESULT_LABEL = { W: '승리', D: '무승부', L: '패배' };

  const Season = { TEAMS, teamById, PRACTICE_ORDER, STAMINA_LEVEL, INNINGS, MAX_INNINGS, RESULT_LABEL,
    pickOpponent, recommend, standings, playerFrom, teamScore, newRecord, addResult, recordText, winRate };
  if (typeof module !== 'undefined' && module.exports) module.exports = Season;
  else root.Season = Season;
})(this);
