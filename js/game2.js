// 게임2 "Play ball" 화면 흐름 (AI 없음)
// 시작 → 구단 선택 → 연습 6종 → 포지션 → 경기 직접 플레이 → 결과·전적
// 규칙은 logic.js(경기)와 season.js(팀 스코어·전적)에만 있고, 여기는 화면만 다룬다
(function () {
  const { STATS, POSITIONS } = GameData;
  const L = GameLogic, S = Season;
  const app = document.getElementById('app');
  const SAVE_KEY = 'oneday-baseball-v1';
  const TEST = /[?&]test\b/.test(location.search); // ?test 를 붙이면 미니게임 건너뛰기 버튼이 보임 (테스트용)
  let save = load() || {};
  if (!save.record) save.record = S.newRecord();
  let current = null; // 실행 중인 미니게임

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function load() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } }
  function store() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
  function stopGame() { if (current) { current.stop(); current = null; } }
  function render(html) { stopGame(); app.innerHTML = html; window.scrollTo(0, 0); }
  const $ = sel => app.querySelector(sel);
  const team = id => S.teamById(id).name;
  const teamColor = id => GameArt.setTeamColor(...S.TEAM_COLORS[id]); // 우리 선수 헬멧·유니폼을 구단 색으로

  // ---------- 미니게임 공통 ----------
  function rulesHtml(rules, extra) {
    return `<ul class="rules">${rules.concat(extra ? [extra] : []).map(r => `<li>${r}</li>`).join('')}</ul>`;
  }
  function stageHtml(title, meta, tag, buttons) {
    return `
      <div class="topbar"><h2>${title}</h2><span class="tag">${tag}</span></div>
      <div class="game-wrap">
        <canvas id="cv" width="${Minigames.W * 2}" height="${Minigames.H * 2}"></canvas>
        <div class="overlay" id="ov"><div class="big">준비됐나요?</div>${rulesHtml(meta.rules, '5번 도전해요 · 50점 만점')}<button class="btn orange" id="start">시작</button></div>
      </div>
      <div class="row">${buttons}</div>`;
  }
  function blankCanvas() {
    const cv = $('#cv'), ctx = cv.getContext('2d'); ctx.scale(2, 2);
    ctx.fillStyle = '#2f7d4a'; ctx.fillRect(0, 0, Minigames.W, Minigames.H);
    return cv;
  }

  // ---------- 시작 ----------
  function startScreen() {
    const rec = save.record, played = rec.games.length > 0;
    render(`
      <h1>⚾ Play ball</h1>
      <p class="sub">응원하는 구단을 고르고, 연습으로 몸을 푼 뒤, 경기에 직접 나서요!</p>
      ${save.team && save.position ? `<div class="card"><b>이어서 하기</b>
        <p class="sub" style="margin:4px 0 10px">${team(save.team)} · ${POSITIONS[save.position].name} · 같은 실력으로 바로 다음 경기</p>
        <button class="btn" id="next">다음 경기 바로 하기</button></div>` : ''}
      <div class="card">
        <h2 style="margin-top:0">플레이 방법</h2>
        <ol class="log">
          <li>구단 선택</li>
          <li>연습: ${S.PRACTICE_ORDER.map(s => STATS[s].training).join(' → ')}</li>
          <li>연습 점수를 보고 포지션 선택</li>
          <li>경기 시작! 모든 타석·수비·투구를 직접 해요</li>
        </ol>
        <button class="btn orange" id="play">플레이</button>
      </div>
      <div class="card" id="league" style="display:none"></div>
      ${played ? `<div class="card"><b>내 전적</b>
        <p style="font-size:20px;margin:6px 0">${S.recordText(rec.total)} <small class="sub">승률 ${S.winRate(rec.total)}</small></p>
        <ol class="log">${rec.games.slice(0, 5).map(g => `<li>${team(g.team)} ${g.us} : ${g.them} ${team(g.opponent)} · ${S.RESULT_LABEL[g.result]}</li>`).join('')}</ol>
        <button class="btn ghost small" id="reset">전적 지우기</button></div>` : ''}
      <p class="sub" style="text-align:center">등장하는 구단은 모두 가상의 팀이에요.</p>`);
    $('#play').onclick = teamScreen;
    if ($('#next')) $('#next').onclick = () => matchIntro(save.team, S.pickOpponent(save.team), save.position, save.scores);
    if ($('#reset')) $('#reset').onclick = () => {
      const b = $('#reset');
      if (b.dataset.armed) { save = { record: S.newRecord() }; store(); startScreen(); return; }
      b.dataset.armed = '1'; b.textContent = '정말 지울까요? (한 번 더 누르기)';
    };
    showLeague();
  }

  // ---------- 리그 순위 (모든 유저 결과) ----------
  // 서버 저장소가 없거나 실패하면 null → 순위표를 숨기고 게임은 그대로
  async function leagueApi(body) {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch('/api/league', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal } : { signal: ctrl.signal });
      const json = await res.json();
      return json && json.ok ? json.teams : null;
    } catch (e) { return null; } finally { clearTimeout(timer); }
  }
  async function showLeague() {
    const teams = await leagueApi();
    const box = $('#league');
    if (!teams || !box) return;
    const rows = S.standings(teams);
    const games = rows.reduce((a, r) => a + r.W + r.D / 2, 0); // 한 경기 = 한 팀 승 1, 또는 두 팀 무 1씩
    box.innerHTML = `<b>리그 순위</b><p class="sub" style="margin:4px 0 8px">모든 플레이어의 경기 결과를 합친 순위예요. (지금까지 ${games}경기)</p>
      <div style="overflow-x:auto"><table class="linescore standings">
        <tr><th>순위</th><th>구단</th><th>승</th><th>무</th><th>패</th><th class="r">승률</th></tr>
        ${rows.map(r => `<tr${r.id === save.team ? ' class="me"' : ''}><td>${r.games ? r.rank : "-"}</td><th>${r.name}</th><td>${r.W}</td><td>${r.D}</td><td>${r.L}</td><td class="r">${r.pct === null ? '-' : r.pct.toFixed(3).replace(/^0/, '')}</td></tr>`).join('')}
      </table></div>`;
    box.style.display = '';
  }

  // ---------- 구단 선택 ----------
  function teamScreen() {
    const teams = save.record.teams;
    render(`
      <h2>구단 선택</h2>
      <p class="sub">어느 구단 선수로 뛸까요? 상대 구단은 경기마다 무작위로 정해져요.</p>
      <div class="grid">
        ${S.TEAMS.map(t => `<button class="choice team" data-team="${t.id}"><b>${t.name}</b>
          <span>${teams[t.id] ? `내 전적 ${S.recordText(teams[t.id])}` : '아직 경기 없음'}</span></button>`).join('')}
      </div>
      <div class="row"><button class="btn ghost small" id="home">처음으로</button></div>`);
    app.querySelectorAll('[data-team]').forEach(b => b.onclick = () => practiceScreen(b.dataset.team, 0, {}));
    $('#home').onclick = startScreen;
  }

  // ---------- 연습 (체력 단련 빼고 6종) ----------
  function practiceScreen(myTeam, i, scores) {
    teamColor(myTeam);
    if (i >= S.PRACTICE_ORDER.length) return positionScreen(myTeam, scores);
    const stat = S.PRACTICE_ORDER[i], type = STATS[stat].game, meta = Minigames.info(type);
    const done = score => practiceResult(myTeam, i, { ...scores, [stat]: score });
    render(stageHtml(`${STATS[stat].icon} ${meta.title}`, meta, `연습 ${i + 1} / ${S.PRACTICE_ORDER.length}`,
      TEST ? '<button class="btn ghost small" id="skip">건너뛰기 (35점, 테스트용)</button>' : ''));
    if ($('#skip')) $('#skip').onclick = () => done(35);
    const cv = blankCanvas();
    $('#start').onclick = () => {
      $('#ov').remove();
      current = Minigames.run(type, cv, 1, score => { current = null; done(score); }, { slow: 0.75 }); // 제구 조준점 25% 느리게
    };
  }
  function practiceResult(myTeam, i, scores) {
    const stat = S.PRACTICE_ORDER[i], last = i + 1 >= S.PRACTICE_ORDER.length;
    render(`
      <div class="card" style="text-align:center">
        <p class="sub" style="margin:0">연습 ${i + 1} / ${S.PRACTICE_ORDER.length} · ${STATS[stat].training}</p>
        <div class="big">${scores[stat]}<small style="font-size:20px;color:var(--muted)"> / 50점</small></div>
        <button class="btn orange" id="next">${last ? '포지션 고르기' : `다음: ${STATS[S.PRACTICE_ORDER[i + 1]].training}`}</button>
      </div>`);
    $('#next').onclick = () => practiceScreen(myTeam, i + 1, scores);
  }

  // ---------- 포지션 선택 ----------
  function positionScreen(myTeam, scores) {
    const rec = S.recommend(scores);
    render(`
      <h2>포지션 선택</h2>
      <div class="card"><b>연습 결과</b><ol class="log">
        ${S.PRACTICE_ORDER.map(s => `<li>${STATS[s].icon} ${STATS[s].training} · ${scores[s]} / 50점</li>`).join('')}</ol>
        <p style="margin:8px 0 0">코치 추천: <b>${POSITIONS[rec.best].name}</b> (관련 연습 평균 ${rec.avg[rec.best]}점)</p>
        <p class="sub" style="margin:4px 0 0">연습 점수가 높을수록 경기에서 같은 미니게임이 쉬워져요.</p></div>
      <div class="grid">
        ${L.POSITION_ORDER.map(k => { const p = POSITIONS[k], st = p.stats.filter(s => s !== 'stamina'); return `
          <button class="choice${rec.best === k ? ' selected' : ''}" data-pos="${k}"><b>${p.name}${rec.best === k ? ' ⭐' : ''}</b>
          <span>${st.map(s => `${STATS[s].name} ${scores[s]}점`).join(' · ')}</span></button>`; }).join('')}
      </div>
      <div class="row"><button class="btn orange" id="go">이 포지션으로 경기 나가기</button></div>`);
    let pos = rec.best;
    app.querySelectorAll('[data-pos]').forEach(b => b.onclick = () => {
      app.querySelectorAll('[data-pos]').forEach(x => x.classList.remove('selected'));
      b.classList.add('selected'); pos = b.dataset.pos;
    });
    $('#go').onclick = () => {
      save.team = myTeam; save.position = pos; save.scores = scores; store();
      matchIntro(myTeam, S.pickOpponent(myTeam), pos, scores);
    };
  }

  // ---------- 경기 전 ----------
  function matchIntro(myTeam, opp, pos, scores) {
    const pitcher = pos === 'pitcher', st = POSITIONS[pos].stats;
    render(`
      <h1 style="text-align:center">${team(myTeam)}<br><small style="font-size:18px">vs</small><br>${team(opp)}</h1>
      <div class="card"><b>오늘 선발 ${POSITIONS[pos].name}</b>
        <p class="sub" style="margin:4px 0 0">${st.filter(s => s !== 'stamina').map(s => `${STATS[s].name} 연습 ${scores[s]}점`).join(' · ')}</p>
        <p style="margin:8px 0 0">${pitcher
          ? '타자마다 제구 1구로 승부해요. 지치면 불펜이 이어 던지고, 동료 타선이 점수를 내요.'
          : `타석마다 타격 1번(파울은 2번까지 다시), 수비 기회마다 ${STATS[st[1]].training} 1번을 해요. 내 안타·타점과 실책·호수비가 팀 점수에 들어가요.`}</p>
        <p class="sub" style="margin:6px 0 0">9회까지 동점이면 12회까지 연장, 그래도 같으면 무승부예요.</p></div>
      <div class="row"><button class="btn orange" id="play">경기 시작!</button>
        <button class="btn ghost small" id="home">처음으로</button></div>`);
    $('#play').onclick = () => liveGameScreen(myTeam, opp, pos, scores);
    $('#home').onclick = startScreen;
  }

  // ---------- 경기 직접 플레이 ----------
  function liveGameScreen(myTeam, opp, pos, scores) {
    teamColor(myTeam);
    const live = L.startLiveGame(S.playerFrom(pos, scores));
    const board = S.newBoard(live.kind); // 경기 중 스코어 (우리:상대)
    let finished = false, lastGame = L.nextPlay(live).game;
    render(`
      <div class="topbar"><h2>${team(myTeam)} vs ${team(opp)}</h2><span class="tag" id="sum"></span></div>
      <p class="help" id="situ"></p>
      <div class="game-wrap">
        <canvas id="cv" width="${Minigames.W * 2}" height="${Minigames.H * 2}"></canvas>
        <div class="overlay" id="ov"><div class="big">경기 시작!</div>${rulesHtml(Minigames.info(lastGame).rules, '경기는 한 번씩만! 연습보다 빠르고 어려워요.')}<button class="btn orange" id="start">첫 ${live.kind === 'pitcher' ? '타자 상대' : '플레이'} 시작</button></div>
        <div class="overlay" id="msg" style="display:none"><div class="big" id="msgText"></div><p id="msgSub" style="margin:0;white-space:pre-line;max-width:90%"></p></div>
      </div>
      <div class="row"><button class="btn ghost small" id="autoRest">남은 경기 자동 진행</button></div>
      <div class="card"><b>경기 기록</b><ol class="log" id="plays"></ol></div>`);
    const cv = blankCanvas();
    const head = () => {
      $('#sum').textContent = L.liveSummary(live);
      const sp = L.nextPlay(live);
      $('#situ').textContent = sp ? (sp.title.endsWith(sp.label) ? sp.title : `${sp.title} · ${sp.label}`) : '경기 종료!';
    };
    const addLog = (spec, text) => { const li = document.createElement('li'); li.textContent = `${spec.title} · ${text}`; $('#plays').prepend(li); };
    function showMsg(text, then) {
      const nx = L.nextPlay(live);
      $('#msgText').textContent = text;
      $('#msgSub').textContent = `스코어 ${S.liveScoreText(board, live)} · ` + L.liveSummary(live) + (nx && nx.game !== lastGame ? `\n다음: ${nx.label} — ${Minigames.info(nx.game).rules[0]}` : '');
      $('#msg').style.display = '';
      setTimeout(() => { if (!cv.isConnected || finished) return; $('#msg').style.display = 'none'; then(); }, 1200);
    }
    function play(spec, result) { const text = L.applyPlay(live, result); addLog(spec, text); head(); return text; }
    function step() {
      if (!cv.isConnected || finished) return;
      if (live.done) return end();
      const spec = L.nextPlay(live); head();
      if (spec.auto) return showMsg(play(spec, null), step);
      lastGame = spec.game;
      current = Minigames.run(spec.game, cv, spec.level, (score, results) => {
        current = null;
        showMsg(play(spec, (results && results[0]) || { pts: 0, kind: 'miss' }), step);
      }, { rounds: 1, quick: true, board: spec.title, pro: true, slow: 0.75, scoreText: S.liveScoreText(board, live) });
    }
    function end() {
      if (finished) return; finished = true;
      const game = L.finishLiveGame(live), score = S.finishBoard(board, game);
      save.record = S.addResult(save.record, myTeam, opp, score, L.lineSummary(game)); store();
      resultScreen(myTeam, opp, pos, game, score);
      leagueApi({ team: myTeam, opponent: opp, result: score.result, us: score.usRuns, them: score.themRuns }).then(t => {
        if (t && $('#leagueNote')) $('#leagueNote').textContent = '리그 순위에 반영됐어요!';
      });
    }
    head();
    $('#start').onclick = () => { $('#ov').remove(); step(); };
    $('#autoRest').onclick = () => {
      stopGame();
      while (!live.done) { const sp = L.nextPlay(live); play(sp, sp.auto ? null : L.autoResult(sp)); }
      end();
    };
  }

  // ---------- 결과 ----------
  function resultScreen(myTeam, opp, pos, game, score) {
    const n = score.us.length, cols = Array.from({ length: n }, (_, i) => i + 1);
    const row = (name, arr, total, me) => `<tr${me ? ' class="me"' : ''}><th>${name}</th>${arr.map(r => `<td>${r}</td>`).join('')}<td class="r">${total}</td></tr>`;
    const mine = save.record.teams[myTeam];
    render(`
      <div class="card" style="text-align:center">
        <p class="sub" style="margin:0">${team(myTeam)} vs ${team(opp)}${score.extra ? ` · 연장 ${n}회` : ''}</p>
        <div class="big result-${score.result}">${S.RESULT_LABEL[score.result]}!</div>
        <p style="font-size:24px;margin:0">${score.usRuns} : ${score.themRuns}</p>
      </div>
      <div class="card" style="overflow-x:auto"><table class="linescore">
        <tr><th></th>${cols.map(c => `<th>${c}</th>`).join('')}<th class="r">R</th></tr>
        ${row(team(opp), score.them, score.themRuns, false)}
        ${row(team(myTeam), score.us, score.usRuns, true)}
      </table></div>
      <div class="card"><b>내 기록 · ${POSITIONS[pos].name}</b>
        <p style="margin:6px 0 0">${L.lineSummary(game)}</p>
        <p class="sub" style="margin:4px 0 0">평가: ${game.rating.label.replace('개막전 ', '')}</p></div>
      <div class="card"><b>전적</b>
        <p style="margin:6px 0 0">${team(myTeam)}: ${S.recordText(mine)} · 전체 ${S.recordText(save.record.total)} (승률 ${S.winRate(save.record.total)})</p>
        <p class="sub" id="leagueNote" style="margin:4px 0 0"></p></div>
      <div class="row"><button class="btn orange" id="next">다음 경기</button>
        <button class="btn" id="again">연습부터 다시</button>
        <button class="btn ghost small" id="home">처음으로</button></div>`);
    $('#next').onclick = () => matchIntro(myTeam, S.pickOpponent(myTeam), pos, save.scores);
    $('#again').onclick = () => practiceScreen(myTeam, 0, {});
    $('#home').onclick = startScreen;
  }

  startScreen();
})();
