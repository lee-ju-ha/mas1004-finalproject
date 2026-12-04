// 화면 흐름: 시작 → 캠프(훈련 선택) → 미니게임 → ... → 주간 리포트 → ... → 개막전 → 결과
(function () {
  const { STATS, POSITIONS } = GameData;
  const L = GameLogic;
  const app = document.getElementById('app');
  const SAVE_KEY = 'spring-camp-save-v2'; // 경험치 방식이 바뀌어서 예전 저장은 쓰지 않음
  let state = null;
  let current = null; // 실행 중인 미니게임

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {} }
  function load() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } }
  function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
  function stopGame() { if (current) { current.stop(); current = null; } }
  function render(html) { stopGame(); app.innerHTML = html; window.scrollTo(0, 0); }
  const $ = sel => app.querySelector(sel);

  // ---------- 시작 ----------
  function startScreen() {
    const saved = load();
    render(`
      <h1>⚾ 스프링캠프</h1>
      <p class="sub">${L.RULES.WEEKS}주간의 전지훈련. 매일 훈련하고, 개막전에서 증명하라!</p>
      ${saved && !L.isCampOver(saved) ? `<div class="card"><b>이어하기</b><p class="sub" style="margin:4px 0 10px">${esc(saved.name)} · ${POSITIONS[saved.position].name} · ${L.weekOf(saved.day)}주차</p>
        <button class="btn" id="resume">이어서 하기</button></div>` : ''}
      <div class="card">
        <label for="name">선수 이름</label>
        <input type="text" id="name" maxlength="10" placeholder="예: 이주하">
        <h2 style="margin-top:16px">입단 트라이아웃</h2>
        <p class="sub" style="margin-bottom:10px">훈련 미니게임 ${L.TRYOUT_ORDER.length}종을 모두 해 보고, 나에게 맞는 포지션을 골라요.<br>
          ${L.TRYOUT_ORDER.map(s => STATS[s].training).join(' → ')}</p>
        <div class="row"><button class="btn orange" id="go">트라이아웃 시작!</button>
          <button class="btn ghost small" id="skipAll">건너뛰고 포지션 바로 고르기</button></div>
      </div>`);
    const name = () => $('#name').value.trim() || '신인';
    $('#go').onclick = () => tryoutScreen(name(), 0, {});
    $('#skipAll').onclick = () => positionScreen(name(), null);
    if ($('#resume')) $('#resume').onclick = () => { state = saved; campScreen(); };
  }

  // 미니게임 화면 공통: 캔버스 + 시작 버튼. onDone(score)
  // 시작 전 규칙 목록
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
  function bindStage(type, level, onDone, onStart) {
    const cv = $('#cv');
    const ctx = cv.getContext('2d'); ctx.scale(2, 2);
    ctx.fillStyle = '#2f7d4a'; ctx.fillRect(0, 0, Minigames.W, Minigames.H);
    $('#start').onclick = () => {
      $('#ov').remove();
      if (onStart) onStart();
      current = Minigames.run(type, cv, level, score => { current = null; onDone(score); });
    };
  }

  // ---------- 트라이아웃 ----------
  function tryoutScreen(name, i, scores) {
    if (i >= L.TRYOUT_ORDER.length) return positionScreen(name, scores);
    const stat = L.TRYOUT_ORDER[i], type = STATS[stat].game, meta = Minigames.info(type);
    const done = score => tryoutResult(name, i, { ...scores, [stat]: score });
    render(stageHtml(`${STATS[stat].icon} ${meta.title}`, meta, `트라이아웃 ${i + 1} / ${L.TRYOUT_ORDER.length}`,
      `<button class="btn ghost small" id="skip" title="발표·테스트용">건너뛰기 (35점 처리)</button>`));
    $('#skip').onclick = () => done(35);
    bindStage(type, 1, done);
  }
  function tryoutResult(name, i, scores) {
    const stat = L.TRYOUT_ORDER[i], last = i + 1 >= L.TRYOUT_ORDER.length;
    render(`
      <div class="card" style="text-align:center">
        <p class="sub" style="margin:0">트라이아웃 ${i + 1} / ${L.TRYOUT_ORDER.length} · ${STATS[stat].training}</p>
        <div class="big">${scores[stat]}<small style="font-size:20px;color:var(--muted)"> / 50점</small></div>
        <button class="btn orange" id="next">${last ? '결과 보고 포지션 고르기' : `다음: ${STATS[L.TRYOUT_ORDER[i + 1]].training}`}</button>
      </div>`);
    $('#next').onclick = () => tryoutScreen(name, i + 1, scores);
  }

  // ---------- 포지션 선택 ----------
  function positionScreen(name, scores) {
    const rec = scores ? L.recommendPosition(scores) : null;
    render(`
      <h2>포지션 선택</h2>
      ${scores ? `<div class="card"><b>트라이아웃 결과</b><ol class="log">
        ${L.TRYOUT_ORDER.map(s => `<li>${STATS[s].icon} ${STATS[s].training} · ${scores[s]} / 50점</li>`).join('')}</ol>
        <p style="margin:8px 0 0">코치 추천: <b>${POSITIONS[rec.best].name}</b> (관련 훈련 평균 ${rec.avg[rec.best]}점)</p></div>` : ''}
      <div class="card">
        <p class="sub" style="margin-top:0">${esc(name)} 선수, 어느 포지션으로 캠프에 갈까요?</p>
        <div class="grid">
          ${L.POSITION_ORDER.map(k => { const p = POSITIONS[k]; return `
            <button class="choice${rec && rec.best === k ? ' selected' : ''}" data-pos="${k}"><b>${p.name}${rec && rec.best === k ? ' ⭐ 추천' : ''}</b>
            <span>${p.stats.map(s => STATS[s].training).join(' · ')}</span>
            ${rec ? `<span style="display:block">트라이아웃 평균 ${rec.avg[k]}점</span>` : ''}</button>`; }).join('')}
        </div>
        <div class="row"><button class="btn orange" id="go" ${rec ? '' : 'disabled'}>캠프 출발!</button>
          <button class="btn ghost small" id="home">처음으로</button></div>
      </div>`);
    let pos = rec ? rec.best : null;
    app.querySelectorAll('.choice').forEach(b => b.onclick = () => {
      app.querySelectorAll('.choice').forEach(x => x.classList.remove('selected'));
      b.classList.add('selected'); pos = b.dataset.pos; $('#go').disabled = false;
    });
    $('#go').onclick = () => {
      state = L.newPlayer(name, pos);
      if (scores) state.tryout = scores;
      save(); campScreen();
    };
    $('#home').onclick = startScreen;
  }

  // ---------- 캠프 ----------
  function statBlock(s) {
    const xp = state.xp[s], max = L.RULES.MAX_XP, pct = (xp / max) * 100;
    return `<div class="stat"><div class="stat-head"><span>${STATS[s].icon} ${STATS[s].name}</span><span>${xp >= max ? 'MAX' : `경험치 ${xp}`} <small style="color:var(--muted)">/ ${max}</small></span></div>
      <div class="bar"><div style="width:${Math.min(100, pct)}%"></div></div></div>`;
  }

  function campScreen() {
    if (L.isCampOver(state)) return openingScreen();
    const week = L.weekOf(state.day), dow = L.dayOfWeek(state.day);
    const rest = L.isRestDay(state.day);
    const dots = Array.from({ length: L.TOTAL_DAYS }, (_, i) =>
      `<i class="${i + 1 < state.day ? 'done' : i + 1 === state.day ? 'today' : ''}"></i>`).join('');
    const stats = POSITIONS[state.position].stats;
    render(`
      <div class="topbar"><h2>${week}주차 · ${L.DAY_NAMES[dow]}요일</h2>
        <span class="sub" style="margin:0">${esc(state.name)} · ${POSITIONS[state.position].name}</span></div>
      <div class="week-dots">${dots}</div>
      <div class="card" style="margin-top:14px">
        ${stats.map(statBlock).join('')}
        <div class="stat"><div class="stat-head"><span>😮‍💨 피로도</span><span>${state.fatigue}%</span></div>
          <div class="bar fatigue"><div style="width:${state.fatigue}%"></div></div>
          ${state.fatigue >= 40 ? `<small style="color:var(--accent-2)">피로가 쌓여 훈련 효율이 ${state.fatigue >= 70 ? '절반으로' : '조금'} 떨어져요.</small>` : ''}
        </div>
      </div>
      <div class="card">
        ${rest ? `<h2>🛌 휴식일</h2><p>이번 주 훈련 끝! 푹 쉬고 이번 주 성장을 확인하세요.</p>
          <button class="btn orange" id="rest">휴식하고 주간 리포트 보기</button>`
        : `<h2>오늘의 훈련</h2><div class="train-btns">
          ${stats.map(s => `<button class="btn" data-stat="${s}">${STATS[s].icon} ${STATS[s].training}</button>`).join('')}
          </div>`}
      </div>
      ${state.history.length ? `<div class="card"><b>훈련 기록</b><ol class="log">
        ${state.history.slice().reverse().map(h => `<li>${L.weekOf(h.day)}주 ${L.DAY_NAMES[L.dayOfWeek(h.day)]} · ${STATS[h.stat].training} · ${h.score}/50점 · 경험치 +${h.xpGain}</li>`).join('')}
      </ol></div>` : ''}
      <div class="row"><button class="btn ghost small" id="guide">캠프 안내 다시 보기</button>
        <button class="btn ghost small" id="quit">처음으로</button></div>`);
    $('#guide').onclick = showGuide;
    if (!state.guideSeen) { state.guideSeen = true; save(); showGuide(); }
    app.querySelectorAll('[data-stat]').forEach(b => b.onclick = () => minigameScreen(b.dataset.stat));
    if ($('#rest')) $('#rest').onclick = weekReportScreen;
    $('#quit').onclick = () => {
      const b = $('#quit');
      if (b.dataset.armed) { clearSave(); startScreen(); return; }
      b.dataset.armed = '1'; b.textContent = '정말 처음부터? 진행이 지워져요 (한 번 더 누르기)';
    };
  }

  // 캠프 안내창: 피로도·체력, 경험치, 개막전 효과
  function showGuide() {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="card modal" role="dialog" aria-modal="true" aria-label="스프링캠프 안내">
      <h2>스프링캠프 안내</h2>
      <p class="sub" style="margin:0 0 6px">2주 동안 하루에 훈련 하나씩, 일요일은 휴식일이에요.</p>
      ${L.campGuide(state.position).map(g => `<b>${g.title}</b><ul class="guide">${g.items.map(i => `<li>${i}</li>`).join('')}</ul>`).join('')}
      <button class="btn orange" id="guideOk">알겠어요!</button></div>`;
    document.body.appendChild(back);
    back.querySelector('#guideOk').onclick = () => back.remove();
    back.querySelector('#guideOk').focus();
  }

  // ---------- 미니게임 ----------
  function minigameScreen(stat) {
    const type = (POSITIONS[state.position].games || {})[stat] || STATS[stat].game, level = state.levels[stat];
    const meta = Minigames.info(type);
    render(stageHtml(`${STATS[stat].icon} ${meta.title}`, meta, `경험치 ${state.xp[stat]} / ${L.RULES.MAX_XP}`,
      `<button class="btn ghost small" id="back">다른 훈련 고르기</button>
        <button class="btn ghost small" id="skip" title="발표·테스트용">건너뛰기 (35점 처리)</button>`));
    $('#back').onclick = campScreen;
    $('#skip').onclick = () => finishTraining(stat, 35);
    bindStage(type, level, score => finishTraining(stat, score), () => { $('#back').disabled = true; });
  }

  function finishTraining(stat, score) {
    const { state: s, result } = L.applyTraining(state, stat, score);
    state = s; save();
    const notes = [];
    if (result.fatigueMult < 1) notes.push(`피로 때문에 효율 ×${result.fatigueMult}`);
    if (result.repeatMult < 1) notes.push(`같은 훈련 연속이라 효율 ×${result.repeatMult}`);
    render(`
      <div class="card" style="text-align:center">
        <p class="sub" style="margin:0">${STATS[stat].training} 결과</p>
        <div class="big">${result.score}<small style="font-size:20px;color:var(--muted)"> / 50점</small></div>
        <p style="font-size:20px;margin:4px 0">경험치 <b>+${result.xpGain}</b></p>
        ${notes.length ? `<p class="sub">${notes.join(' / ')}</p>` : ''}
        <button class="btn orange" id="next">다음 날로</button>
      </div>`);
    $('#next').onclick = campScreen;
  }

  // ---------- 주간 리포트 ----------
  async function weekReportScreen() {
    const before = state;
    const { state: s, report } = L.restAndLevelUp(state);
    state = s; save();
    const stats = POSITIONS[state.position].stats;
    const fallback = L.fallbackCoach(before, report);
    render(`
      <h2>📋 ${report.week}주차 리포트</h2>
      <div class="card">
        ${stats.map(st => `<div class="stat-head" style="padding:6px 0"><span>${STATS[st].icon} ${STATS[st].name}</span>
          <span>경험치 ${(report.xp || {})[st] ?? '-'} / ${L.RULES.MAX_XP} ${report.gains[st] ? `<b style="color:var(--good)">▲${report.gains[st]}</b>` : ''}</span></div>`).join('')}
        <p class="sub" style="margin:8px 0 0">훈련 ${report.trainings}회 · 평균 ${report.avgScore}점 / 50 · 피로 회복 → ${state.fatigue}%</p>
      </div>
      <div class="card"><b>🧢 코치 한마디</b><p class="coach" id="coach">코치가 이번 주 기록을 보고 있어요...</p></div>
      <button class="btn orange" id="next">${report.week >= L.RULES.WEEKS ? '개막전으로!' : `${report.week + 1}주차 시작`}</button>`);
    $('#next').onclick = campScreen;
    const ai = await GameAI.coachFeedback(before, report);
    if ($('#coach')) $('#coach').textContent = ai || fallback;
  }

  // ---------- 개막전 ----------
  function openingScreen() {
    const stats = POSITIONS[state.position].stats;
    render(`
      <h1>🏟️ 개막전</h1>
      <p class="sub">${L.RULES.WEEKS}주간의 스프링캠프가 끝났습니다. 드디어 개막전!</p>
      <div class="card">${stats.map(statBlock).join('')}</div>
      <div class="card"><b>모든 ${state.position === 'pitcher' ? '타자와의 승부' : '타석과 수비'}를 직접 해요</b>
        <p class="sub" style="margin:4px 0 0">${state.position === 'pitcher'
          ? '타자마다 제구 1구로 승부해요. 구속 경험치가 높으면 삼진이 잘 나오고, 체력 경험치가 높으면 더 오래 던져요.'
          : `타석마다 타격 1번(파울은 2번까지 다시), 수비 기회마다 ${STATS[stats[1]].training} 1번을 해요. 캠프에서 쌓은 경험치만큼 쉬워져요.`}</p></div>
      <div class="row"><button class="btn orange" id="play">경기 시작</button>
        <button class="btn ghost small" id="auto">직접 하지 않고 자동으로 진행</button></div>`);
    $('#play').onclick = liveGameScreen;
    $('#auto').onclick = () => { const game = L.simulateOpeningGame(state); state.openingGame = game; save(); showCommentary(game); };
  }

  // ---------- 개막전 직접 플레이 ----------
  function liveGameScreen() {
    const live = L.startLiveGame(state);
    let finished = false, lastGame = L.nextPlay(live).game;
    render(`
      <div class="topbar"><h2>🏟️ 개막전</h2><span class="tag" id="sum"></span></div>
      <p class="help" id="situ"></p>
      <div class="game-wrap">
        <canvas id="cv" width="${Minigames.W * 2}" height="${Minigames.H * 2}"></canvas>
        <div class="overlay" id="ov"><div class="big">플레이볼!</div>${rulesHtml(Minigames.info(L.nextPlay(live).game).rules, '개막전은 한 번씩만! 프로 상대라 훈련보다 빠르고 어려워요.')}<button class="btn orange" id="start">첫 ${live.kind === 'pitcher' ? '타자 상대' : '플레이'} 시작</button></div>
        <div class="overlay" id="msg" style="display:none"><div class="big" id="msgText"></div><p id="msgSub" style="margin:0;white-space:pre-line;max-width:90%"></p></div>
      </div>
      <div class="row"><button class="btn ghost small" id="autoRest">남은 경기 자동 진행</button></div>
      <div class="card"><b>경기 기록</b><ol class="log" id="plays"></ol></div>`);
    const cv = $('#cv'), ctx = cv.getContext('2d'); ctx.scale(2, 2);
    ctx.fillStyle = '#2f7d4a'; ctx.fillRect(0, 0, Minigames.W, Minigames.H);
    const head = () => {
      $('#sum').textContent = L.liveSummary(live);
      const sp = L.nextPlay(live);
      $('#situ').textContent = sp ? `${sp.title} · ${sp.label}` : '경기 종료!';
    };
    const addLog = (spec, text) => { const li = document.createElement('li'); li.textContent = `${spec.title} · ${text}`; $('#plays').prepend(li); };
    function showMsg(text, then) {
      const nx = L.nextPlay(live);
      $('#msgText').textContent = text;
      $('#msgSub').textContent = L.liveSummary(live) + (nx && nx.game !== lastGame ? `\n다음: ${nx.label} — ${Minigames.info(nx.game).rules[0]}` : '');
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
      }, { rounds: 1, quick: true, board: spec.title, pro: true });
    }
    function end() {
      if (finished) return; finished = true;
      const game = L.finishLiveGame(live);
      state.openingGame = game; save();
      showCommentary(game);
    }
    head();
    $('#start').onclick = () => { $('#ov').remove(); step(); };
    $('#autoRest').onclick = () => {
      stopGame();
      while (!live.done) { const sp = L.nextPlay(live); play(sp, sp.auto ? null : L.autoResult(sp)); }
      end();
    };
  }

  // ---------- 경기 후 하이라이트 문자중계 ----------
  async function showCommentary(game) {
    render(`
      <h2>📻 하이라이트 문자중계</h2>
      <div class="card"><ul class="feed" id="feed"><li id="wait">캐스터가 마이크를 잡는 중...</li></ul></div>
      <div id="after"></div>`);
    const ai = await GameAI.commentary(state, game);
    const lines = Array.isArray(ai) ? ai : (ai ? String(ai).split('\n').map(x => x.trim()).filter(Boolean) : L.fallbackCommentary(state, game));
    const feed = $('#feed');
    if (!feed) return;
    if ($('#wait')) $('#wait').remove();
    let i = 0;
    const timer = setInterval(() => {
      if (!feed.isConnected) return clearInterval(timer);
      const li = document.createElement('li'); li.textContent = lines[i++]; feed.appendChild(li);
      if (i >= lines.length) {
        clearInterval(timer);
        $('#after').innerHTML = `<div class="card" style="text-align:center">
          <div class="big">${game.rating.label}</div><p>${L.lineSummary(game)}</p>
          <button class="btn orange" id="result">나와 닮은 KBO 선수는?</button></div>`;
        $('#result').onclick = resultScreen;
      }
    }, 650);
  }

  // ---------- 결과: KBO 선수 매칭 ----------
  async function resultScreen() {
    const match = L.matchPlayer(state);
    const [m, sk, st] = match.vector.map(v => Math.round(v * 100));
    const stats = POSITIONS[state.position].stats;
    const label = { main: STATS[stats[0]].name, skill: STATS[stats[1]].name, stamina: '체력' };
    render(`
      <h2>나와 닮은 KBO 선수</h2>
      <div class="card" style="text-align:center">
        <span class="tag">${match.player.type}</span>
        <div class="match-name">${match.player.name}</div>
        <p class="sub" style="margin:0">성향 일치도 ${match.similarity}%</p>
        ${match.player.record ? `<p style="margin:8px 0 0">${esc(match.player.record)}</p>` : ''}
      </div>
      <div class="card"><b>왜 이 선수일까?</b><p id="reason">스카우트가 분석하는 중...</p></div>
      <div class="card"><b>나의 캠프 훈련 비율</b>
        ${[[label.main, m], [label.skill, sk], [label.stamina, st]].map(([n, v]) => `
          <div class="stat"><div class="stat-head"><span>${n}</span><span>${v}%</span></div><div class="bar"><div style="width:${v}%"></div></div></div>`).join('')}
        <p class="sub" style="margin:8px 0 0">개막전: ${state.openingGame ? L.lineSummary(state.openingGame) : '-'}</p>
      </div>
      <button class="btn" id="again">새 선수로 다시 하기</button>`);
    $('#again').onclick = () => { clearSave(); startScreen(); };
    const ai = await GameAI.matchReason(state, match);
    if ($('#reason')) $('#reason').textContent = ai || L.fallbackMatchReason(state, match);
  }

  // 개발·테스트용: 콘솔에서 SpringCamp.debug 사용
  window.SpringCamp = { get state() { return state; }, set state(v) { state = v; }, campScreen, openingScreen, resultScreen };
  startScreen();
})();
