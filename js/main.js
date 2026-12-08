// 게임1 "스프링캠프" 시즌 모드 화면 흐름 (2026-12-08: 게임1·2 합침)
// 시작 → 구단 선택 → 트라이아웃(미니게임 7종) → 포지션 → 메인(훈련하기 / 휴식하기 / 경기하기) ↔ 미니게임·경기 → 문자중계·결과
// 10경기마다 시즌 리포트 (AI 코치 한마디 + 닮은 KBO 선수와 AI 이유)
// 규칙은 logic.js(훈련·경기)와 season.js(시즌·스코어·전적)에만 있고, 여기는 화면만 다룬다
(function () {
  const { STATS, POSITIONS } = GameData;
  const L = GameLogic, S = Season;
  const app = document.getElementById('app');
  const SAVE_KEY = 'spring-camp-season-v1'; // 시즌 모드 저장 (예전 2주 캠프 저장은 쓰지 않음)
  let state = null;
  let current = null; // 실행 중인 미니게임

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {} }
  function load() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.mode === 'season' ? s : null; } catch (e) { return null; } }
  function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
  function stopGame() { if (current) { current.stop(); current = null; } }
  function render(html) { stopGame(); app.innerHTML = html; window.scrollTo(0, 0); }
  const $ = sel => app.querySelector(sel);
  const team = id => S.teamById(id).name;
  const teamColor = id => GameArt.setTeamColor(...S.TEAM_COLORS[id]); // 우리 선수 헬멧·유니폼을 구단 색으로

  // ---------- 시작 ----------
  function startScreen() {
    const saved = load();
    render(`
      <h1>⚾ 스프링캠프</h1>
      <p class="sub">훈련으로 경험치를 쌓고, 경기에 직접 나서서 시즌 전적을 만들어요!</p>
      ${saved ? `<div class="card"><b>이어하기</b><p class="sub" style="margin:4px 0 10px">${esc(saved.name)} · ${team(saved.team)} · ${POSITIONS[saved.position].name} · ${S.recordText(saved.record)}</p>
        <button class="btn" id="resume">이어서 하기</button></div>` : ''}
      <div class="card">
        <label for="name">선수 이름</label>
        <input type="text" id="name" maxlength="10" placeholder="예: 이주하">
        <h2 style="margin-top:16px">새 시즌 시작</h2>
        <p class="sub" style="margin-bottom:10px">구단을 고르고, 입단 트라이아웃(미니게임 ${L.TRYOUT_ORDER.length}종)을 본 뒤 포지션을 골라요.</p>
        <button class="btn orange" id="go">구단 고르기</button>
        ${saved ? '<p class="sub" style="margin:8px 0 0">새로 시작하면 이어하던 선수는 지워져요.</p>' : ''}
      </div>`);
    $('#go').onclick = () => teamScreen($('#name').value.trim() || '신인');
    if ($('#resume')) $('#resume').onclick = () => { state = saved; hubScreen(); };
  }

  // ---------- 구단 선택 ----------
  function teamScreen(name) {
    render(`
      <h2>구단 선택</h2>
      <p class="sub">${esc(name)} 선수, 어느 구단에 입단할까요? 상대 구단은 경기마다 바뀌어요.</p>
      <div class="grid">
        ${S.TEAMS.map(t => `<button class="choice team" data-team="${t.id}"><b>${t.name}</b><span>${t.city}</span></button>`).join('')}
      </div>
      <p class="sub" style="text-align:center">등장하는 구단은 모두 가상의 팀이에요.</p>
      <div class="row"><button class="btn ghost small" id="home">처음으로</button></div>`);
    app.querySelectorAll('[data-team]').forEach(b => b.onclick = () => tryoutIntro(name, b.dataset.team));
    $('#home').onclick = startScreen;
  }

  function tryoutIntro(name, myTeam) {
    render(`
      <h2>입단 트라이아웃</h2>
      <div class="card"><p style="margin-top:0">${team(myTeam)} 입단 테스트! 훈련 미니게임 ${L.TRYOUT_ORDER.length}종을 모두 해 보고, 나에게 맞는 포지션을 골라요.</p>
        <p class="sub">${L.TRYOUT_ORDER.map(s => STATS[s].training).join(' → ')}</p>
        <div class="row"><button class="btn orange" id="go">트라이아웃 시작!</button>
          <button class="btn ghost small" id="skipAll">건너뛰고 포지션 바로 고르기</button></div></div>`);
    $('#go').onclick = () => tryoutScreen(name, myTeam, 0, {});
    $('#skipAll').onclick = () => positionScreen(name, myTeam, null);
  }

  // ---------- 미니게임 화면 공통: 캔버스 + 시작 버튼(규칙 안내) ----------
  function rulesHtml(rules, extra) {
    return `<ul class="rules">${rules.concat(extra ? [extra] : []).map(r => `<li>${r}</li>`).join('')}</ul>`;
  }
  function stageHtml(title, meta, tag, buttons, extra) {
    return `
      <div class="topbar"><h2>${title}</h2><span class="tag">${tag}</span></div>
      <div class="game-wrap">
        <canvas id="cv" width="${Minigames.W * 2}" height="${Minigames.H * 2}"></canvas>
        <div class="overlay" id="ov"><div class="big">준비됐나요?</div>${rulesHtml(meta.rules, extra ?? '5번 도전해요 · 50점 만점')}<button class="btn orange" id="start">시작</button></div>
      </div>
      <div class="row">${buttons}</div>`;
  }
  function blankCanvas() {
    const cv = $('#cv'), ctx = cv.getContext('2d'); ctx.scale(2, 2);
    ctx.fillStyle = '#2f7d4a'; ctx.fillRect(0, 0, Minigames.W, Minigames.H);
    return cv;
  }
  function bindStage(type, level, onDone, onStart) {
    const cv = blankCanvas();
    $('#start').onclick = () => {
      $('#ov').remove();
      if (onStart) onStart();
      current = Minigames.run(type, cv, level, score => { current = null; onDone(score); });
    };
  }

  // ---------- 트라이아웃 ----------
  function tryoutScreen(name, myTeam, i, scores) {
    if (i >= L.TRYOUT_ORDER.length) return positionScreen(name, myTeam, scores);
    teamColor(myTeam);
    const stat = L.TRYOUT_ORDER[i], type = STATS[stat].game, meta = Minigames.info(type);
    const done = score => tryoutResult(name, myTeam, i, { ...scores, [stat]: score });
    render(stageHtml(`${STATS[stat].icon} ${meta.title}`, meta, `트라이아웃 ${i + 1} / ${L.TRYOUT_ORDER.length}`,
      `<button class="btn ghost small" id="skip" title="발표·테스트용">건너뛰기 (35점 처리)</button>`));
    $('#skip').onclick = () => done(35);
    bindStage(type, 1, done);
  }
  function tryoutResult(name, myTeam, i, scores) {
    const stat = L.TRYOUT_ORDER[i], last = i + 1 >= L.TRYOUT_ORDER.length;
    render(`
      <div class="card" style="text-align:center">
        <p class="sub" style="margin:0">트라이아웃 ${i + 1} / ${L.TRYOUT_ORDER.length} · ${STATS[stat].training}</p>
        <div class="big">${scores[stat]}<small style="font-size:20px;color:var(--muted)"> / 50점</small></div>
        <button class="btn orange" id="next">${last ? '결과 보고 포지션 고르기' : `다음: ${STATS[L.TRYOUT_ORDER[i + 1]].training}`}</button>
      </div>`);
    $('#next').onclick = () => tryoutScreen(name, myTeam, i + 1, scores);
  }

  // ---------- 포지션 선택 ----------
  function positionScreen(name, myTeam, scores) {
    const rec = scores ? L.recommendPosition(scores) : null;
    render(`
      <h2>포지션 선택</h2>
      ${scores ? `<div class="card"><b>트라이아웃 결과</b><ol class="log">
        ${L.TRYOUT_ORDER.map(s => `<li>${STATS[s].icon} ${STATS[s].training} · ${scores[s]} / 50점</li>`).join('')}</ol>
        <p style="margin:8px 0 0">코치 추천: <b>${POSITIONS[rec.best].name}</b> (관련 훈련 평균 ${rec.avg[rec.best]}점)</p></div>` : ''}
      <div class="card">
        <p class="sub" style="margin-top:0">${esc(name)} 선수, ${team(myTeam)}에서 어느 포지션을 맡을까요?</p>
        <div class="grid">
          ${L.POSITION_ORDER.map(k => { const p = POSITIONS[k]; return `
            <button class="choice${rec && rec.best === k ? ' selected' : ''}" data-pos="${k}"><b>${p.name}${rec && rec.best === k ? ' ⭐ 추천' : ''}</b>
            <span>${p.stats.map(s => STATS[s].training).join(' · ')}</span>
            ${rec ? `<span style="display:block">트라이아웃 평균 ${rec.avg[k]}점</span>` : ''}</button>`; }).join('')}
        </div>
        <div class="row"><button class="btn orange" id="go" ${rec ? '' : 'disabled'}>시즌 시작!</button>
          <button class="btn ghost small" id="home">처음으로</button></div>
      </div>`);
    let pos = rec ? rec.best : null;
    app.querySelectorAll('.choice').forEach(b => b.onclick = () => {
      app.querySelectorAll('.choice').forEach(x => x.classList.remove('selected'));
      b.classList.add('selected'); pos = b.dataset.pos; $('#go').disabled = false;
    });
    $('#go').onclick = () => { state = S.newCareer(name, myTeam, pos, scores); save(); hubScreen(); };
    $('#home').onclick = startScreen;
  }

  // ---------- 메인: 훈련하기 / 휴식하기 / 경기하기 ----------
  function statBlock(s) {
    const xp = state.xp[s], max = L.RULES.MAX_XP, pct = (xp / max) * 100;
    return `<div class="stat"><div class="stat-head"><span>${STATS[s].icon} ${STATS[s].name}</span><span>${xp >= max ? 'MAX' : `경험치 ${xp}`} <small style="color:var(--muted)">/ ${max}</small></span></div>
      <div class="bar"><div style="width:${Math.min(100, pct)}%"></div></div></div>`;
  }
  function fatigueBlock() {
    const f = state.fatigue, tired = f >= L.RULES.TIRED_AT;
    return `<div class="stat"><div class="stat-head"><span>😮‍💨 피로도</span><span>${f}%</span></div>
      <div class="bar fatigue"><div style="width:${f}%"></div></div>
      ${f >= 40 ? `<small style="color:var(--accent-2)">${tired ? '너무 지쳤어요! 훈련 효율이 절반이고, 경기에서 모든 능력이 한 단계 떨어져요.' : '피로가 쌓여 훈련 효율이 조금 떨어져요.'}</small>` : ''}</div>`;
  }
  function hubScreen() {
    teamColor(state.team);
    if (S.reportDue(state)) return seasonReportScreen();
    const stats = POSITIONS[state.position].stats, rec = state.record, tired = state.fatigue >= L.RULES.TIRED_AT;
    render(`
      <div class="topbar"><h2>${team(state.team)}</h2>
        <span class="sub" style="margin:0">${esc(state.name)} · ${POSITIONS[state.position].name}</span></div>
      <div class="card" style="text-align:center">
        <p class="sub" style="margin:0">시즌 전적</p>
        <div class="big" style="font-size:32px">${S.recordText(rec)}</div>
        <p class="sub" style="margin:0">승률 ${S.winRate(rec)} · 다음 시즌 리포트까지 ${S.REPORT_EVERY - (state.games.length % S.REPORT_EVERY)}경기</p>
      </div>
      <div class="card">${stats.map(statBlock).join('')}${fatigueBlock()}</div>
      <div class="card">
        <h2 style="margin-top:0">⚾ 다음 경기: vs ${team(state.nextOpp)}</h2>
        <p class="sub" style="margin:0 0 10px">${state.games.length + 1}번째 경기 · 모든 ${state.position === 'pitcher' ? '타자와의 승부' : '타석과 수비'}를 직접 해요.${tired ? ' <b style="color:var(--accent-2)">지금 나가면 능력이 한 단계 떨어져요!</b>' : ''}</p>
        <button class="btn orange" id="play">경기하기</button>
      </div>
      <div class="card">
        <h2 style="margin-top:0">🏋️ 훈련하기</h2>
        <p class="sub" style="margin:0 0 10px">미니게임 점수만큼 경험치가 쌓이고, 경험치가 높을수록 경기가 쉬워져요.</p>
        <div class="train-btns">${stats.map(s => `<button class="btn" data-stat="${s}">${STATS[s].icon} ${STATS[s].training}</button>`).join('')}</div>
        <div class="row" style="margin-top:12px"><button class="btn ghost" id="rest">🛌 휴식하기 (피로 −${L.RULES.REST_RECOVERY})</button></div>
      </div>
      ${state.games.length ? `<div class="card"><b>최근 경기</b><ol class="log">
        ${state.games.slice(-5).reverse().map(g => `<li>${g.no}번째 · vs ${team(g.opp)} ${g.us}:${g.them} ${S.RESULT_LABEL[g.result]} · ${esc(g.line)}</li>`).join('')}</ol></div>` : ''}
      <div class="card" id="league" style="display:none"></div>
      <div class="row"><button class="btn ghost small" id="guide">게임 안내 보기</button>
        ${state.reports.length ? '<button class="btn ghost small" id="lastReport">지난 시즌 리포트</button>' : ''}
        <button class="btn ghost small" id="quit">처음으로</button></div>`);
    $('#play').onclick = matchIntro;
    app.querySelectorAll('[data-stat]').forEach(b => b.onclick = () => minigameScreen(b.dataset.stat));
    $('#rest').onclick = () => { state = S.rest(state); save(); hubScreen(); };
    $('#guide').onclick = showGuide;
    if ($('#lastReport')) $('#lastReport').onclick = () => reportView(state.reports[state.reports.length - 1], null);
    $('#quit').onclick = () => {
      const b = $('#quit');
      if (b.dataset.armed) { stopGame(); startScreen(); return; }
      b.dataset.armed = '1'; b.textContent = '처음 화면으로? (진행은 저장돼요, 한 번 더 누르기)';
    };
    if (!state.guideSeen) { state.guideSeen = true; save(); showGuide(); }
    showLeague();
  }

  // 게임 안내창: 피로도·체력, 경험치, 경기 효과
  function showGuide() {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="card modal" role="dialog" aria-modal="true" aria-label="게임 안내">
      <h2>게임 안내</h2>
      <p class="sub" style="margin:0 0 6px">훈련·휴식·경기를 자유롭게 골라요. ${S.REPORT_EVERY}경기마다 코치의 시즌 리포트가 나와요.</p>
      ${L.campGuide(state.position).map(g => `<b>${g.title}</b><ul class="guide">${g.items.map(i => `<li>${i}</li>`).join('')}</ul>`).join('')}
      <button class="btn orange" id="guideOk">알겠어요!</button></div>`;
    document.body.appendChild(back);
    back.querySelector('#guideOk').onclick = () => back.remove();
    back.querySelector('#guideOk').focus();
  }

  // ---------- 리그 순위 (모든 플레이어 결과) ----------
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
    if (!location.protocol.startsWith('http')) return;
    const teams = await leagueApi(), box = $('#league');
    if (!teams || !box) return;
    const rows = S.standings(teams), games = rows.reduce((a, r) => a + r.W + r.D / 2, 0);
    box.innerHTML = `<b>리그 순위</b><p class="sub" style="margin:4px 0 8px">모든 플레이어의 경기 결과를 합친 순위예요. (지금까지 ${games}경기)</p>
      <div style="overflow-x:auto"><table class="linescore standings">
        <tr><th>순위</th><th>구단</th><th>승</th><th>무</th><th>패</th><th class="r">승률</th></tr>
        ${rows.map(r => `<tr${r.id === state.team ? ' class="me"' : ''}><td>${r.games ? r.rank : '-'}</td><th>${r.name}</th><td>${r.W}</td><td>${r.D}</td><td>${r.L}</td><td class="r">${r.pct === null ? '-' : r.pct.toFixed(3).replace(/^0/, '')}</td></tr>`).join('')}
      </table></div>`;
    box.style.display = '';
  }

  // ---------- 훈련 미니게임 ----------
  function minigameScreen(stat) {
    const type = STATS[stat].game, level = state.levels[stat], meta = Minigames.info(type);
    render(stageHtml(`${STATS[stat].icon} ${meta.title}`, meta, `경험치 ${state.xp[stat]} / ${L.RULES.MAX_XP}`,
      `<button class="btn ghost small" id="back">다른 것 하기</button>
        <button class="btn ghost small" id="skip" title="발표·테스트용">건너뛰기 (35점 처리)</button>`));
    $('#back').onclick = hubScreen;
    $('#skip').onclick = () => finishTraining(stat, 35);
    bindStage(type, level, score => finishTraining(stat, score), () => { $('#back').disabled = true; });
  }
  function finishTraining(stat, score) {
    const { state: s, result } = S.train(state, stat, score);
    state = s; save();
    const notes = [];
    if (result.fatigueMult < 1) notes.push(`피로 때문에 효율 ×${result.fatigueMult}`);
    if (result.repeatMult < 1) notes.push(`같은 훈련 연속이라 효율 ×${result.repeatMult}`);
    render(`
      <div class="card" style="text-align:center">
        <p class="sub" style="margin:0">${STATS[stat].training} 결과</p>
        <div class="big">${result.score}<small style="font-size:20px;color:var(--muted)"> / 50점</small></div>
        <p style="font-size:20px;margin:4px 0">경험치 <b>+${result.xpGain}</b> <small class="sub">(${STATS[stat].name} ${state.xp[stat]} / ${L.RULES.MAX_XP})</small></p>
        ${notes.length ? `<p class="sub">${notes.join(' / ')}</p>` : ''}
        <button class="btn orange" id="next">메인으로</button>
      </div>`);
    $('#next').onclick = hubScreen;
  }

  // ---------- 경기 ----------
  function matchIntro() {
    const setup = S.matchSetup(state), st = POSITIONS[state.position].stats, opp = state.nextOpp;
    render(`
      <h1 style="text-align:center">${team(state.team)}<br><small style="font-size:18px">vs</small><br>${team(opp)}</h1>
      <div class="card"><b>${state.games.length + 1}번째 경기 · 선발 ${POSITIONS[state.position].name} ${esc(state.name)}</b>
        <p class="sub" style="margin:4px 0 0">${st.map(s => `${STATS[s].name} 경험치 ${state.xp[s]}`).join(' · ')}${setup.tired ? ' · <b style="color:var(--accent-2)">피로로 능력 한 단계 하락</b>' : ''}</p>
        <p style="margin:8px 0 0">${state.position === 'pitcher'
          ? '타자마다 제구 1구로 승부해요. 구속·제구 경험치가 높으면 목표 칸을 놓쳐도 범타가 잘 나오고, 체력 경험치가 높으면 더 오래 던져요.'
          : `타석마다 타격 1번(파울은 2번까지 다시), 수비 기회마다 ${STATS[st[1]].training} 1번을 해요. 경험치가 높을수록 공이 느리고 판정이 넓어져요.`}</p>
        <p class="sub" style="margin:6px 0 0">9회까지 동점이면 12회까지 연장, 그래도 같으면 무승부예요. 경기를 하면 피로가 ${L.RULES.GAME_FATIGUE} 쌓여요.</p></div>
      <div class="row"><button class="btn orange" id="play">경기 시작!</button>
        <button class="btn ghost small" id="back">메인으로</button></div>`);
    $('#play').onclick = () => liveGameScreen(setup, opp);
    $('#back').onclick = hubScreen;
  }

  function liveGameScreen(setup, opp) {
    const live = L.startLiveGame(setup);
    const board = S.newBoard(live.kind); // 경기 중 스코어 (우리:상대)
    let finished = false, lastGame = L.nextPlay(live).game;
    render(`
      <div class="topbar"><h2>${team(state.team)} vs ${team(opp)}</h2><span class="tag" id="sum"></span></div>
      <p class="help" id="situ"></p>
      <div class="game-wrap">
        <canvas id="cv" width="${Minigames.W * 2}" height="${Minigames.H * 2}"></canvas>
        <div class="overlay" id="ov"><div class="big">플레이볼!</div>${rulesHtml(Minigames.info(lastGame).rules, '경기는 한 번씩만! 훈련보다 빠르고 어려워요.')}<button class="btn orange" id="start">첫 ${live.kind === 'pitcher' ? '타자 상대' : '플레이'} 시작</button></div>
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
      state = S.recordGame(state, score, game); save();
      leagueApi({ team: state.team, opponent: opp, result: score.result, us: score.usRuns, them: score.themRuns });
      commentaryScreen(game, score, opp);
    }
    head();
    $('#start').onclick = () => { $('#ov').remove(); step(); };
    $('#autoRest').onclick = () => {
      stopGame();
      while (!live.done) { const sp = L.nextPlay(live); play(sp, sp.auto ? null : L.autoResult(sp)); }
      end();
    };
  }

  // ---------- 경기 후: 이닝별 점수판 + 하이라이트 문자중계(AI) ----------
  async function commentaryScreen(game, score, opp) {
    const n = score.us.length, cols = Array.from({ length: n }, (_, i) => i + 1), no = state.games.length;
    const row = (name, arr, total, me) => `<tr${me ? ' class="me"' : ''}><th>${name}</th>${arr.map(r => `<td>${r}</td>`).join('')}<td class="r">${total}</td></tr>`;
    const label = S.RESULT_LABEL[score.result];
    render(`
      <div class="card" style="text-align:center">
        <p class="sub" style="margin:0">${no}번째 경기 · ${team(state.team)} vs ${team(opp)}${score.extra ? ` · 연장 ${n}회` : ''}</p>
        <div class="big result-${score.result}">${label}!</div>
        <p style="font-size:24px;margin:0">${score.usRuns} : ${score.themRuns}</p>
      </div>
      <div class="card" style="overflow-x:auto"><table class="linescore">
        <tr><th></th>${cols.map(c => `<th>${c}</th>`).join('')}<th class="r">R</th></tr>
        ${row(team(opp), score.them, score.themRuns, false)}
        ${row(team(state.team), score.us, score.usRuns, true)}
      </table></div>
      <div class="card"><b>내 기록 · ${POSITIONS[state.position].name}</b>
        <p style="margin:6px 0 0">${L.lineSummary(game)} · 평가: ${S.ratingLabel(game)}</p></div>
      <h2>📻 하이라이트 문자중계</h2>
      <div class="card"><ul class="feed" id="feed"><li id="wait">캐스터가 마이크를 잡는 중...</li></ul></div>
      <div id="after"></div>`);
    const match = { no, myTeam: team(state.team), opp: team(opp), us: score.usRuns, them: score.themRuns, resultLabel: label };
    const ai = await GameAI.commentary(state, game, match);
    const lines = Array.isArray(ai) ? ai : (ai ? String(ai).split('\n').map(x => x.trim()).filter(Boolean)
      : L.fallbackCommentary(state, game, {
        intro: `[${no}번째 경기] ${team(state.team)} 대 ${team(opp)}! 선발 ${POSITIONS[state.position].name} ${state.name}, 출격합니다.`,
        outro: `[경기 종료] ${score.usRuns}:${score.themRuns} ${label}! ${state.name}의 오늘 평가: ${S.ratingLabel(game)}.`,
      }));
    const feed = $('#feed');
    if (!feed) return;
    if ($('#wait')) $('#wait').remove();
    let i = 0;
    const timer = setInterval(() => {
      if (!feed.isConnected) return clearInterval(timer);
      const li = document.createElement('li'); li.textContent = lines[i++]; feed.appendChild(li);
      if (i >= lines.length) {
        clearInterval(timer);
        $('#after').innerHTML = `<div class="card" style="text-align:center"><p style="margin-top:0">시즌 전적 ${S.recordText(state.record)} (승률 ${S.winRate(state.record)})</p>
          <button class="btn orange" id="next">${S.reportDue(state) ? '📋 시즌 리포트 보기' : '메인으로'}</button></div>`;
        $('#next').onclick = hubScreen;
      }
    }, 450);
  }

  // ---------- 10경기마다 시즌 리포트: AI 코치 한마디 + 닮은 KBO 선수 ----------
  async function seasonReportScreen() {
    const report = S.seasonReport(state);
    state = S.addReport(state, report); save();
    const match = L.matchPlayer(state);
    report.match = { name: match.player.name, type: match.player.type, similarity: match.similarity, record: match.player.record || '' };
    reportView(report, match);
    const [coach, reason] = await Promise.all([GameAI.seasonCoach(state, report), GameAI.matchReason(state, match)]);
    report.coach = coach || S.fallbackSeasonCoach(state, report);
    report.reason = reason || L.fallbackMatchReason(state, match);
    state.reports[state.reports.length - 1] = report; save();
    if ($('#coach')) $('#coach').textContent = report.coach;
    if ($('#reason')) $('#reason').textContent = report.reason;
  }
  // match가 null이면 저장된 리포트를 다시 보기
  function reportView(report, match) {
    const stats = POSITIONS[state.position].stats, r = report.rec;
    const m = report.match || {};
    render(`
      <h2>📋 시즌 리포트 ${report.no}</h2>
      <div class="card" style="text-align:center">
        <p class="sub" style="margin:0">${report.fromGame}~${report.toGame}번째 경기</p>
        <div class="big" style="font-size:32px">${r.W}승 ${r.D}무 ${r.L}패</div>
        <p class="sub" style="margin:0">득점 ${report.runsFor} · 실점 ${report.runsAgainst} · 시즌 전체 ${S.recordText(report.total)}</p>
      </div>
      <div class="card"><b>코치 한마디</b><p id="coach">${report.coach ? esc(report.coach) : '코치가 경기 기록을 살펴보는 중...'}</p></div>
      <div class="card"><b>이 기간 훈련 ${report.trainings}회</b>
        ${stats.map(s => `<div class="stat"><div class="stat-head"><span>${STATS[s].icon} ${STATS[s].training} ${report.counts[s]}회</span><span>경험치 ${report.xp[s]} <small class="sub">(+${report.gains[s]})</small></span></div></div>`).join('')}</div>
      <div class="card" style="text-align:center"><b>지금 나와 닮은 KBO 선수</b>
        <div><span class="tag">${esc(m.type || '')}</span></div>
        <div class="match-name">${esc(m.name || '')}</div>
        <p class="sub" style="margin:0">성향 일치도 ${m.similarity ?? '-'}%</p>
        ${m.record ? `<p style="margin:8px 0 0">${esc(m.record)}</p>` : ''}
        <p id="reason" style="text-align:left">${report.reason ? esc(report.reason) : '스카우트가 분석하는 중...'}</p></div>
      <button class="btn orange" id="next">메인으로</button>`);
    $('#next').onclick = hubScreen;
  }

  // 개발·테스트용
  window.SpringCamp = { get state() { return state; }, set state(v) { state = v; }, hubScreen, startScreen };
  startScreen();
})();
