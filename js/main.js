// 게임1 "Clutch Time"(옛 이름 스프링캠프) 시즌 모드 화면 흐름 (2026-12-08: 게임1·2 합침)
// 시작 → 구단 선택 → 트라이아웃(미니게임 7종) → 포지션 → 메인(훈련하기 / 경기하기) ↔ 미니게임·경기 → 결과·오늘의 닮은꼴
// 5경기마다 시즌 리포트 (AI 코치 한마디 + 닮은 KBO 선수와 AI 이유)
// 모든 능력치 만렙이면 은퇴 → 은퇴식 + 영구결번(모든 플레이어 공유, /api/retired). 등번호는 구단 선택 뒤에 고름
// 규칙은 logic.js(훈련·경기)와 season.js(시즌·스코어·전적)에만 있고, 여기는 화면만 다룬다
(function () {
  const { STATS, POSITIONS } = GameData;
  const L = GameLogic, S = Season;
  const app = document.getElementById('app');
  const SAVE_KEY = 'spring-camp-season-v1'; // 시즌 모드 저장 (예전 2주 캠프 저장은 쓰지 않음)
  let state = null;
  let current = null; // 실행 중인 미니게임
  let newNumber = null; // 새 시즌을 시작할 때 고른 등번호 (트라이아웃·포지션 화면을 지나 newCareer로)

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {} }
  function load() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.mode === 'season' ? S.migrate(s) : null; } catch (e) { return null; } }
  // 은퇴 보상: 은퇴하면 pending이 생기고, 다음 새 선수가 받는다 (선수 저장과 따로 둠)
  const LEGACY_KEY = 'clutch-legacy-v1';
  function loadLegacy() { try { return JSON.parse(localStorage.getItem(LEGACY_KEY)) || { retired: 0, pending: 0 }; } catch (e) { return { retired: 0, pending: 0 }; } }
  function saveLegacy(l) { try { localStorage.setItem(LEGACY_KEY, JSON.stringify(l)); } catch (e) {} }
  // 계정 레벨: 선수 저장과 따로 둬서 은퇴해도 이어진다
  const ACCOUNT_KEY = 'clutch-account-v1';
  function loadAccount() { try { return JSON.parse(localStorage.getItem(ACCOUNT_KEY)) || S.newAccount(); } catch (e) { return S.newAccount(); } }
  const myLevel = () => S.accountLevel(loadAccount()).level;
  // 레벨 경험 더하기 → 레벨업 안내 문장 (없으면 '')
  function gainXp(amount) {
    const r = S.addAccountXp(loadAccount(), amount);
    try { localStorage.setItem(ACCOUNT_KEY, JSON.stringify(r.acc)); } catch (e) {}
    if (!r.levelUp) return '';
    return `🎉 레벨 업! 레벨 ${r.levelUp}` + ((u => u.length ? ` · ${u.map(id => S.ITEMS[id].name).join('·')} 잠금 해제!` : '')(r.unlocked.filter(id => !state || S.ITEMS[id].for(state.position))));
  }
  function levelBar() {
    const a = S.accountLevel(loadAccount());
    return `<div class="lv"><b>레벨 ${a.level}</b><div class="bar"><div style="width:${a.into / a.need * 100}%"></div></div><small class="sub">레벨 XP ${a.into} / ${a.need}</small></div>`;
  }
  const levelUpCard = t => t ? `<div class="card notice levelup" style="text-align:center"><b>${esc(t)}</b></div>` : '';
  // 선수가 바뀌어도 이어지는 코인·아이템 (은퇴할 때 여기로 옮겨 두고, 새 선수가 생길 때 꺼냄)
  const WALLET_KEY = 'clutch-wallet-v1';
  function loadWallet() { try { return JSON.parse(localStorage.getItem(WALLET_KEY)); } catch (e) { return null; } }
  function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
  function stopGame() { if (current) { current.stop(); current = null; } }
  function render(html) { stopGame(); GameArt.setCheer(null); app.innerHTML = html; window.scrollTo(0, 0); }
  const $ = sel => app.querySelector(sel);
  const team = id => S.teamById(id).name;
  const teamColor = id => GameArt.setTeamColor(...S.TEAM_COLORS[id]); // 우리 선수 헬멧·유니폼을 구단 색으로

  // ---------- 시작 ----------
  function startScreen() {
    const saved = load();
    render(`
      <h1>⚾ Clutch Time</h1>
      ${saved ? `<div class="card"><b>이어하기</b><p class="sub" style="margin:4px 0 10px">${esc(saved.name)} · ${team(saved.team)} · ${POSITIONS[saved.position].name} · ${S.recordText(saved.record)}</p>
        <button class="btn" id="resume">이어서 하기</button></div>` : ''}
      <div class="card">
        <label for="name">선수 이름</label>
        <input type="text" id="name" maxlength="10" placeholder="예: 이주하">
        <p class="sub" id="nameMsg" style="margin:4px 0 0;color:var(--accent-2)"></p>
        <h2 style="margin-top:16px">새 시즌 시작</h2>
        <p class="sub" style="margin-bottom:10px">구단을 고르고 입단 테스트를 본 뒤 포지션을 골라요.</p>
        <button class="btn orange" id="go">구단 고르기</button>
        ${(b => b.coins ? `<p class="sub" style="margin:8px 0 0">🎁 은퇴 보상: 새 선수는 가진 코인·아이템에 더해 ${b.coins}코인과 치어리더 ${b.cheer}장을 더 받아요.</p>` : '')(S.legacyBonus(loadLegacy().pending))}
        ${saved ? '<p class="sub" style="margin:8px 0 0">새로 시작하면 이어하던 선수는 지워져요. 코인·아이템과 레벨은 그대로 이어져요.</p>' : ''}
      </div>
      <div class="row"><button class="btn ghost small" id="retiredList">영구결번</button></div>`);
    $('#retiredList').onclick = () => showRetired(saved && saved.team);
    $('#go').onclick = () => {
      const name = $('#name').value.trim() || '신인';
      if (S.badName(name)) { $('#nameMsg').textContent = '이름은 영구결번 목록에 공개돼요. 다른 이름을 써 주세요.'; return; }
      teamScreen(name);
    };
    if ($('#resume')) $('#resume').onclick = () => { state = saved; hubScreen(); };
  }

  // ---------- 구단 선택 ----------
  function teamScreen(name) {
    render(`
      <h2>구단 선택</h2>
      <p class="sub">${esc(name)} 선수, 어느 구단에 입단할까요? 상대 구단은 경기마다 바뀌어요.</p>
      <div class="grid">
        ${S.TEAMS.map(t => `<button class="choice team" data-team="${t.id}"><b>${t.name}</b></button>`).join('')}
      </div>
      <p class="sub" style="text-align:center">등장하는 구단은 모두 가상의 팀이에요.</p>
      <div class="row"><button class="btn ghost small" id="home">처음으로</button></div>`);
    app.querySelectorAll('[data-team]').forEach(b => b.onclick = () => numberScreen(name, b.dataset.team, n => tryoutIntro(name, b.dataset.team, n), () => teamScreen(name)));
    $('#home').onclick = startScreen;
  }

  // ---------- 등번호 (영구결번된 번호는 못 고름) ----------
  async function numberScreen(name, myTeam, then, back) {
    render(`
      <h2>등번호 선택</h2>
      <p class="sub">${team(myTeam)}에서 ${esc(name)} 선수가 달 번호를 골라요. 은퇴하면 이 번호가 영구결번돼요.</p>
      <div class="card"><div class="numgrid" id="nums">${Array.from({ length: 100 }, (_, i) => `<button class="num" data-n="${i}">${i}</button>`).join('')}</div>
        <p class="sub" id="numNote" style="margin:10px 0 0">영구결번 목록을 불러오는 중...</p></div>
      <div class="row"><button class="btn orange" id="go" disabled>이 번호로 할게요</button>
        <button class="btn ghost small" id="back">뒤로</button></div>`);
    let pick = null;
    $('#back').onclick = back;
    $('#go').onclick = () => then(pick);
    app.querySelectorAll('.num').forEach(b => b.onclick = () => {
      app.querySelectorAll('.num').forEach(x => x.classList.remove('selected'));
      b.classList.add('selected'); pick = Number(b.dataset.n); $('#go').disabled = false; $('#go').textContent = `${pick}번으로 할게요`;
    });
    const list = await retiredApi();
    if (!$('#nums')) return;
    const taken = S.takenNumbers(list, myTeam);
    app.querySelectorAll('.num').forEach(b => { if (taken.has(Number(b.dataset.n))) { b.disabled = true; b.title = '영구결번'; } });
    $('#numNote').textContent = list ? (taken.size ? `회색 번호 ${taken.size}개는 ${team(myTeam)}의 영구결번이라 쓸 수 없어요.` : `${team(myTeam)}에는 아직 영구결번이 없어요.`)
      : '영구결번 목록을 불러오지 못했어요. 은퇴할 때 번호가 겹치면 다시 고르게 돼요.';
  }

  function tryoutIntro(name, myTeam, number) {
    if (number !== undefined) newNumber = number;
    render(`
      <h2>입단 테스트</h2>
      <div class="card"><p style="margin-top:0">${team(myTeam)} 입단 테스트! 훈련 미니게임 ${L.TRYOUT_ORDER.length}종을 모두 해 보고, 나에게 맞는 포지션을 골라요.</p>
        <p class="sub">${L.TRYOUT_ORDER.map(s => STATS[s].training).join(' → ')}</p>
        <div class="row"><button class="btn orange" id="go">입단 테스트 시작!</button>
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
        <div class="overlay" id="ov"><div class="big">준비됐나요?</div>${rulesHtml(meta.rules, extra ?? (meta.title === '체력 단련' ? '' : '5번 도전해요 · 50점 만점'))}<button class="btn orange" id="start">시작</button></div>
      </div>
      <div class="row">${buttons}</div>`;
  }
  function blankCanvas() {
    const cv = $('#cv'), ctx = cv.getContext('2d'); ctx.scale(2, 2);
    ctx.fillStyle = '#2f7d4a'; ctx.fillRect(0, 0, Minigames.W, Minigames.H);
    return cv;
  }
  function bindStage(type, level, onDone, onStart, opts) {
    const cv = blankCanvas();
    $('#start').onclick = () => {
      $('#ov').remove();
      if (onStart) onStart();
      current = Minigames.run(type, cv, level, (score, results, cleared) => { current = null; onDone(score, cleared); }, opts);
    };
  }

  // ---------- 트라이아웃 ----------
  function tryoutScreen(name, myTeam, i, scores) {
    if (i >= L.TRYOUT_ORDER.length) return positionScreen(name, myTeam, scores);
    teamColor(myTeam);
    const stat = L.TRYOUT_ORDER[i], type = STATS[stat].game, meta = Minigames.info(type);
    const done = score => tryoutResult(name, myTeam, i, { ...scores, [stat]: score });
    render(stageHtml(`${STATS[stat].icon} ${meta.title}`, meta, `입단 테스트 ${i + 1} / ${L.TRYOUT_ORDER.length}`, ''));
    bindStage(type, 1, done);
  }
  function tryoutResult(name, myTeam, i, scores) {
    const stat = L.TRYOUT_ORDER[i], last = i + 1 >= L.TRYOUT_ORDER.length;
    render(`
      <div class="card" style="text-align:center">
        <p class="sub" style="margin:0">입단 테스트 ${i + 1} / ${L.TRYOUT_ORDER.length} · ${STATS[stat].training}</p>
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
      ${scores ? `<div class="card"><b>입단 테스트 결과</b><ol class="log">
        ${L.TRYOUT_ORDER.map(s => `<li>${STATS[s].icon} ${STATS[s].training} · ${scores[s]} / 50점</li>`).join('')}</ol>
        <p style="margin:8px 0 0">코치 추천: <b>${POSITIONS[rec.best].name}</b> (관련 훈련 평균 ${rec.avg[rec.best]}점)</p></div>` : ''}
      <div class="card">
        <p class="sub" style="margin-top:0">${esc(name)} 선수, ${team(myTeam)}에서 어느 포지션을 맡을까요?</p>
        <div class="grid">
          ${L.POSITION_ORDER.map(k => { const p = POSITIONS[k]; return `
            <button class="choice${rec && rec.best === k ? ' selected' : ''}" data-pos="${k}"><b>${p.name}${rec && rec.best === k ? ' ⭐ 추천' : ''}</b>
            <span>${p.stats.map(s => STATS[s].training).join(' · ')}</span>
            ${rec ? `<span style="display:block">입단 테스트 평균 ${rec.avg[k]}점</span>` : ''}</button>`; }).join('')}
        </div>
        <div class="row"><button class="btn orange" id="go" ${rec ? '' : 'disabled'}>시즌 시작!</button>
          <button class="btn ghost small" id="home">처음으로</button></div>
      </div>`);
    let pos = rec ? rec.best : null;
    app.querySelectorAll('.choice').forEach(b => b.onclick = () => {
      app.querySelectorAll('.choice').forEach(x => x.classList.remove('selected'));
      b.classList.add('selected'); pos = b.dataset.pos; $('#go').disabled = false;
    });
    $('#go').onclick = () => {
      // 이어지는 코인·아이템 = 은퇴한 선수가 남긴 지갑 + (은퇴 없이 새로 시작하면) 이어하던 선수의 지갑
      const prev = load(), carry = S.mergeWallets(loadWallet(), prev ? S.walletOf(prev) : null);
      state = S.addWallet(S.newCareer(name, myTeam, pos, scores, newNumber), carry);
      try { localStorage.removeItem(WALLET_KEY); } catch (e) {}
      const carried = [carry.coins ? `${carry.coins}코인` : '', ...Object.keys(carry.items).filter(id => carry.items[id]).map(id => `${S.ITEMS[id].name} ${carry.items[id]}개`)].filter(Boolean);
      const lg = loadLegacy(), bonus = S.legacyBonus(lg.pending);
      if (bonus.coins || bonus.cheer) { state = S.applyLegacy(state, bonus); lg.pending = 0; saveLegacy(lg); }
      save();
      const notes = [carried.length ? `👛 이전 선수의 ${carried.join(', ')}${(c => (c.charCodeAt(0) - 0xac00) % 28 ? '을' : '를')(carried.join('').slice(-1))} 그대로 가져왔어요.` : '', state.legacy ? `🎁 은퇴 보상으로 ${bonus.coins}코인과 치어리더 ${bonus.cheer}장을 더 받았어요.` : ''].filter(Boolean);
      hubScreen(notes.length ? notes.join(' ') : null);
    };
    $('#home').onclick = startScreen;
  }

  // ---------- 메인: 훈련하기 / 경기하기 ----------
  function statBlock(s) {
    const xp = state.xp[s], max = L.RULES.MAX_XP, pct = (xp / max) * 100;
    return `<div class="stat"><div class="stat-head"><span>${STATS[s].icon} ${STATS[s].name}</span><span>${xp >= max ? 'MAX' : xp} <small style="color:var(--muted)">/ ${max}</small></span></div>
      <div class="bar"><div style="width:${Math.min(100, pct)}%"></div></div></div>`;
  }
  function hubScreen(note) {
    if (typeof note !== 'string') note = null; // 버튼 onclick으로 불리면 클릭 이벤트가 들어옴 → 무시
    teamColor(state.team);
    if (S.reportDue(state)) return seasonReportScreen();
    // 등번호가 없는 예전 저장이면 먼저 번호부터
    if (!Number.isInteger(state.number)) return numberScreen(state.name, state.team, n => { state.number = n; save(); hubScreen(); }, startScreen);
    const stats = POSITIONS[state.position].stats, rec = state.record;
    render(`
      <div class="topbar"><h2>${team(state.team)}</h2>
        <span class="sub" style="margin:0">#${state.number} ${esc(state.name)} · ${POSITIONS[state.position].name}</span></div>
      <div class="card" style="text-align:center">
        <p class="sub" style="margin:0">시즌 전적</p>
        <div class="big" style="font-size:32px">${S.recordText(rec)}</div>
        <p class="sub" style="margin:0">승률 ${S.winRate(rec)} · ${(x => `${x.label} ${x.value}`)(S.rateStat(state.games, state.position))} · 다음 시즌 리포트까지 ${S.REPORT_EVERY - (state.games.length % S.REPORT_EVERY)}경기</p>
        ${levelBar()}
      </div>
      ${note ? `<div class="card notice">${esc(note)}</div>` : ''}
      <div class="card">
        <h2 style="margin-top:0">⚾ ${state.games.length + 1}번째 경기: vs ${team(state.nextOpp)}</h2>
        <button class="btn orange" id="play">경기하기</button>
      </div>
      ${state.games.length ? `<div class="card"><b>최근 경기</b><ol class="log">
        ${state.games.slice(-5).reverse().map(g => `<li>${g.no}번째 · vs ${team(g.opp)} ${g.us}:${g.them} ${S.RESULT_LABEL[g.result]} · ${esc(g.line)}${g.look ? ` · 닮은꼴 ${esc(g.look)}` : ''}</li>`).join('')}</ol></div>` : ''}
      <div class="card"><b style="margin-top:0">📈 능력치</b>${stats.map(statBlock).join('')}</div>
      ${S.canRetire(state) ? `<div class="card" style="text-align:center"><h2 style="margin-top:0">🏆 모든 능력치 만렙!</h2>
        <p class="sub" style="margin:0 0 10px">경기를 더 해도 되고, 만족스러우면 은퇴해서 ${state.number}번을 ${team(state.team)} 영구결번으로 남길 수 있어요. 은퇴하면 이 선수로는 더 못 뛰어요.</p>
        <button class="btn" id="retire">은퇴하기</button></div>` : ''}
      <div class="card">
        <h2 style="margin-top:0">🏋️ 훈련하기</h2>
        <p class="sub" style="margin:0 0 10px">미니게임 점수만큼 능력치가 오르고(+레벨 경험 10), 능력치가 높을수록 경기가 쉬워져요.</p>
        <div class="train-btns">${stats.map(s => `<button class="btn" data-stat="${s}">${STATS[s].icon} ${STATS[s].training}</button>`).join('')}</div>
      </div>
      <div class="card wallet">
        <div class="wallet-row"><span class="coin">🪙 ${state.coins} 코인</span></div>
        ${state.mission && state.mission.accepted ? `<p class="sub" style="margin:6px 0 0">진행 중인 미션: <b style="display:inline">${esc(state.mission.goal)}</b> (+${state.mission.reward}코인)</p>` : ''}
        <p class="sub" style="margin:10px 0 4px">🛒 상점 · 경기 시작 전에 골라 쓰고, 그 경기만 효과가 있어요</p>
        <div class="gear-list">${S.itemsFor(state.position).map(id => { const g = S.ITEMS[id], n = state.items[id], lock = S.itemLocked(id, myLevel());
          return `<div class="gear${n ? ' owned' : ''}${lock ? ' locked' : ''}"><span>${lock ? '🔒' : g.icon} <b style="display:inline">${g.name}</b> <small class="sub">${n ? `${n}개 보유` : ''}</small><br><small class="sub">${esc(g.desc(state.position))}</small></span>
            ${lock ? `<span class="tag">레벨 ${g.unlock}부터</span>` : `<button class="btn small" data-buy="${id}" ${state.coins < g.price ? 'disabled' : ''}>${g.price}코인</button>`}</div>`; }).join('')}</div>
      </div>
      <div class="card" id="league" style="display:none"></div>
      <div class="row"><button class="btn ghost small" id="guide">게임 안내 보기</button>
        ${state.reports.length ? '<button class="btn ghost small" id="lastReport">지난 시즌 리포트</button>' : ''}
        <button class="btn ghost small" id="retiredList">영구결번</button>
        <button class="btn ghost small" id="quit">처음으로</button></div>`);
    $('#play').onclick = matchIntro;
    app.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
      state = S.buyItem(state, b.dataset.buy, myLevel()); save(); hubScreen(`${S.ITEMS[b.dataset.buy].icon} ${S.ITEMS[b.dataset.buy].name} 1개를 샀어요! 경기 시작 전에 쓸 수 있어요.`);
    });
    $('#retiredList').onclick = () => showRetired(state.team);
    if ($('#retire')) $('#retire').onclick = () => {
      const b = $('#retire');
      if (b.dataset.armed) return retireScreen();
      b.dataset.armed = '1'; b.textContent = '정말 은퇴할까요? (한 번 더 누르기)';
    };
    app.querySelectorAll('[data-stat]').forEach(b => b.onclick = () => minigameScreen(b.dataset.stat));
    $('#guide').onclick = () => showGuide();
    if ($('#lastReport')) $('#lastReport').onclick = () => reportView(state.reports[state.reports.length - 1], null);
    $('#quit').onclick = () => {
      const b = $('#quit');
      if (b.dataset.armed) { stopGame(); startScreen(); return; }
      b.dataset.armed = '1'; b.textContent = '처음 화면으로? (진행은 저장돼요, 한 번 더 누르기)';
    };
    if (!state.mission) { state.mission = S.pickMission(state); save(); }
    if (!state.guideSeen || !state.econSeen) { state.guideSeen = true; state.econSeen = true; save(); showGuide(missionBubble); }
    else missionBubble();
    showLeague();
  }

  // ---------- AI 미션 말풍선: 화면을 가리고, 수락해야 훈련·경기를 할 수 있다 ----------
  function missionBubble() {
    const m = state.mission;
    if (!m || m.accepted || document.querySelector('.bubble-back')) return;
    if (m.text && GamePrompts.finishSentences(m.text).cut) { m.text = null; save(); } // 예전에 끊긴 채 저장된 문장은 새로 받는다
    const back = document.createElement('div');
    back.className = 'modal-back bubble-back';
    back.innerHTML = `<div class="bubble${m.from === 'rival' ? ' rival' : ''}" role="dialog" aria-modal="true" aria-label="오늘의 미션">
      <div class="bubble-title">${(S.MISSION_FROM[m.from] || S.MISSION_FROM.coach).title}${m.from === 'rival' ? ` <small>· ${team(state.nextOpp)}</small>` : ''}</div>
      <p class="bubble-text" id="mText">${m.text ? esc(m.text) : `<span class="dots">${m.from === 'rival' ? '라이벌이 도발할 말을 고르는 중' : '코치가 미션을 고르는 중'}</span>`}</p>
      <div class="bubble-goal"><span>🎯 ${esc(m.goal)}</span><span class="coin">+${m.reward}🪙 · 레벨 +${S.ACCOUNT.MISSION}</span></div>
      <p class="sub" style="margin:0 0 10px">${m.scope === 'train' ? '그 훈련을 하면 바로 결과가 나와요.' : '다음 경기 한 번으로 성공·실패가 정해져요.'} 수락해야 훈련과 경기를 할 수 있어요.</p>
      <button class="btn orange" id="mOk">미션 수락!</button></div>`;
    document.body.appendChild(back);
    back.querySelector('#mOk').onclick = () => { state = S.acceptMission(state); save(); back.remove(); hubScreen(); };
    back.querySelector('#mOk').focus();
    if (m.text) return;
    const last = state.games[state.games.length - 1];
    const ctx = { last: last ? `${last.us}:${last.them} ${S.RESULT_LABEL[last.result]}, ${last.line}` : '', opp: team(state.nextOpp) };
    GameAI.mission(state, m, ctx).then(ai => {
      if (state.mission !== m && (!state.mission || state.mission.goal !== m.goal)) return;
      const text = ai || S.fallbackMission(state, m);
      state.mission.text = text; save();
      const el = document.getElementById('mText'); if (el) el.textContent = text;
    });
  }
  // 미션 결과 카드 (경기 결과·훈련 결과 화면)
  const missionCard = o => o ? `<div class="card mission-${o.success ? 'ok' : 'fail'}" style="text-align:center">
    <b>${o.success ? '🎉 미션 성공!' : '😢 미션 실패'}</b><p style="margin:4px 0 0">${esc(o.goal)}${o.success ? ` · <b style="display:inline">+${o.reward}코인 · 레벨 경험 +${S.ACCOUNT.MISSION}</b>` : ' · 다음 미션에서 다시!'}</p></div>` : '';

  // 게임 안내창: 경험치, 경기 효과
  function showGuide(onClose) {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="card modal" role="dialog" aria-modal="true" aria-label="게임 안내">
      <h2>게임 안내</h2>
      <p class="sub" style="margin:0 0 6px">훈련과 경기를 자유롭게 골라요. ${S.REPORT_EVERY}경기마다 코치의 시즌 리포트가 나와요.</p>
      ${L.campGuide(state.position).concat([S.economyGuide(state.position)]).map(g => `<b>${g.title}</b><ul class="guide">${g.items.map(i => `<li>${i}</li>`).join('')}</ul>`).join('')}
      <button class="btn orange" id="guideOk">알겠어요!</button></div>`;
    document.body.appendChild(back);
    back.querySelector('#guideOk').onclick = () => { back.remove(); if (onClose) onClose(); };
    back.querySelector('#guideOk').focus();
  }

  // ---------- 영구결번 (모든 플레이어) ----------
  // 서버 저장소가 없거나 실패하면 null. POST는 { ok, status, teams }
  async function retiredApi(body) {
    if (!location.protocol.startsWith('http')) return null;
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch('/api/retired', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal } : { signal: ctrl.signal });
      const json = await res.json();
      if (body) return { ok: Boolean(json && json.ok), status: res.status, teams: json && json.teams };
      return json && json.ok ? json.teams : null;
    } catch (e) { return body ? { ok: false, status: 0 } : null; } finally { clearTimeout(timer); }
  }
  const entryLine = e => `${POSITIONS[e.position] ? POSITIONS[e.position].name : ''} · ${e.games}경기 ${S.recordText(e.record)} · ${e.position === 'pitcher' ? '평균자책점' : '타율'} ${esc(e.rate)}${e.look ? ` · 닮은꼴 ${esc(e.look)}` : ''}`;
  async function showRetired(myTeam) {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="card modal" role="dialog" aria-modal="true" aria-label="영구결번">
      <h2>🏆 영구결번</h2><p class="sub" style="margin:0">모든 플레이어의 은퇴 선수예요. 구단마다 번호는 한 명만!</p>
      <div id="retBody"><p>불러오는 중...</p></div>
      <button class="btn orange" id="retOk">닫기</button></div>`;
    document.body.appendChild(back);
    back.querySelector('#retOk').onclick = () => back.remove();
    back.querySelector('#retOk').focus();
    const list = await retiredApi(), body = back.querySelector('#retBody');
    if (!body) return;
    if (!list) { body.innerHTML = '<p>영구결번 목록을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p>'; return; }
    const teams = myTeam ? [S.teamById(myTeam), ...S.TEAMS.filter(t => t.id !== myTeam)] : S.TEAMS;
    body.innerHTML = teams.map(t => `<b>${t.name}${t.id === myTeam ? ' (내 구단)' : ''}</b>${list[t.id] && list[t.id].length
      ? `<ul class="guide retired">${list[t.id].map(e => `<li><span class="retnum">${e.number}</span> <b style="display:inline">${esc(e.name)}</b><br><small class="sub">${entryLine(e)} · ${esc(e.date || '')}</small></li>`).join('')}</ul>`
      : '<p class="sub" style="margin:4px 0">아직 없어요.</p>'}`).join('');
  }

  // ---------- 은퇴식 폭죽 (12/22): 도트 폭죽이 화면 뒤와 맨 위 카드 안에서 터진다. 글자·버튼은 그 위에 그려져 가려지지 않음 ----------
  function fireworks(canvas, colors, sides) { // sides: 글자가 있는 가운데를 피해 양옆에서만 터뜨림
    const PX = 4, ctx = canvas.getContext('2d'), parts = [];
    let w = 0, h = 0, next = 0;
    const fit = () => { w = Math.max(1, Math.round(canvas.clientWidth / PX)); h = Math.max(1, Math.round(canvas.clientHeight / PX)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } };
    const burst = () => {
      const x = sides ? w * (Math.random() < 0.5 ? 0.05 + Math.random() * 0.2 : 0.75 + Math.random() * 0.2) : 6 + Math.random() * (w - 12), y = 4 + Math.random() * Math.max(4, h * 0.5), c = colors[Math.floor(Math.random() * colors.length)];
      const n = 30 + Math.floor(Math.random() * 16), sp = (0.6 + Math.random() * 0.6) * (sides ? 0.6 : 1), c2 = colors[Math.floor(Math.random() * colors.length)];
      for (let ring = 0; ring < 2; ring++) for (let i = 0; i < n; i++) { // 바깥 고리 + 안쪽 고리 두 겹
        const a = (i / n) * Math.PI * 2 + ring * 0.1, v = sp * (ring ? 0.55 : 1);
        parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 55 + Math.random() * 25, c: ring ? c2 : Math.random() < 0.2 ? '#ffd23f' : c, s: ring ? 1 : 2 });
      }
    };
    const tick = t => {
      if (!canvas.isConnected) return;
      fit();
      if (t > next) { burst(); if (Math.random() < 0.6) burst(); next = t + 250 + Math.random() * 350; }
      ctx.clearRect(0, 0, w, h);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.x += p.vx; p.y += p.vy; p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.012; p.life--;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        if (p.life < 15 && p.life % 4 < 2) continue; // 꺼지기 전에 깜빡
        ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.life > 25 ? p.s : 1, p.life > 25 ? p.s : 1);
      }
      requestAnimationFrame(tick);
    };
    burst(); burst(); burst(); requestAnimationFrame(tick);
  }

  // ---------- 은퇴식: 통산 성적 + 영구결번 등록 ----------
  async function retireScreen() {
    const e = S.careerEntry(state);
    render(`
      <canvas class="fireworks page" aria-hidden="true"></canvas>
      <div class="card retire-hero" style="text-align:center"><canvas class="fireworks" aria-hidden="true"></canvas>
        <p class="sub" style="margin:0">${team(state.team)} 은퇴식</p>
        <div class="retnum big-num">${e.number}</div>
        <div class="match-name">${esc(e.name)}</div>
        <p class="sub" style="margin:0">${POSITIONS[e.position].name} · ${e.games}경기</p>
      </div>
      <div class="card"><b>통산 성적</b>
        <p style="margin:6px 0 0">${S.recordText(e.record)} (승률 ${S.winRate(e.record)})</p>
        <p style="margin:4px 0 0">${e.position === 'pitcher' ? '평균자책점' : '타율'} ${e.rate}</p>
        <p style="margin:4px 0 0">가장 많이 닮았던 KBO 선수: ${esc(e.look)}</p>
        <p class="sub" style="margin:8px 0 0">시즌 리포트 ${state.reports.length}번 · 훈련 ${state.history.length}번</p></div>
      <div class="card" style="text-align:center"><p id="retMsg" style="margin-top:0">영구결번 등록 중...</p>
        <div class="row" style="justify-content:center"><button class="btn orange" id="retDone" style="display:none">영구결번 보기</button>
          <button class="btn ghost small" id="retAgain" style="display:none">다시 시도</button>
          <button class="btn ghost small" id="retHome" style="display:none">처음으로</button></div></div>`);
    const show = (...ids) => ids.forEach(id => { $(id).style.display = ''; });
    const r = await retiredApi(e);
    if (!$('#retMsg')) return;
    if (r.ok) {
      const fwc = ['#ffd23f', '#ff4d5e', '#6fd3ff', '#9be37a', S.TEAM_COLORS[state.team][0]];
      document.querySelectorAll('canvas.fireworks').forEach(c => fireworks(c, fwc, !c.classList.contains('page')));
      $('#retMsg').textContent = `${team(state.team)} ${e.number}번은 이제 영구결번이에요. 수고 많았어요, ${e.name} 선수!`;
      const myTeam = state.team;
      try { localStorage.setItem(WALLET_KEY, JSON.stringify(S.mergeWallets(loadWallet(), S.walletOf(state)))); } catch (e) {} // 코인·아이템은 다음 선수에게
      clearSave(); state = null;
      const lg = loadLegacy(); lg.retired++; lg.pending++; saveLegacy(lg);
      const up = gainXp(S.ACCOUNT.RETIRE);
      const b = S.legacyBonus(lg.pending);
      $('#retMsg').textContent += ` 👛 지금 가진 코인과 아이템은 다음 선수에게 그대로 이어지고, 🎁 은퇴 보상으로 ${b.coins}코인과 치어리더 ${b.cheer}장을 더 받아요. 은퇴 보너스로 레벨 XP +${S.ACCOUNT.RETIRE}!${up ? ' ' + up : ''}`;
      show('#retDone', '#retHome');
      $('#retDone').onclick = () => showRetired(myTeam);
      $('#retHome').onclick = startScreen;
    } else if (r.status === 409) {
      $('#retMsg').textContent = `그 사이 다른 플레이어가 ${team(state.team)} ${e.number}번으로 먼저 은퇴했어요. 다른 번호를 골라 다시 은퇴해 주세요.`;
      show('#retAgain');
      $('#retAgain').textContent = '번호 다시 고르기';
      $('#retAgain').onclick = () => numberScreen(state.name, state.team, n => { state.number = n; save(); retireScreen(); }, hubScreen);
    } else {
      $('#retMsg').textContent = r.status === 400 ? '등록할 수 없는 기록이에요.' : '영구결번 등록에 실패했어요. 진행은 저장돼 있으니 잠시 뒤 다시 시도해 주세요.';
      show('#retAgain', '#retHome');
      $('#retAgain').onclick = retireScreen;
      $('#retHome').textContent = '메인으로'; $('#retHome').onclick = hubScreen;
    }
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
    render(stageHtml(`${STATS[stat].icon} ${meta.title}`, meta, `능력치 ${state.xp[stat]} / ${L.RULES.MAX_XP}`,
      `<button class="btn ghost small" id="back">다른 것 하기</button>`));
    $('#back').onclick = hubScreen;
    bindStage(type, level, (score, cleared) => finishTraining(stat, score, cleared), () => { $('#back').disabled = true; },
      { best: (state.best && state.best.runner) || 0 });
  }
  function finishTraining(stat, score, cleared) {
    const { state: s, result } = S.train(state, stat, score);
    const mr = S.resolveMission(s, { type: 'train', stat, score: result.score });
    state = mr.state;
    const up = gainXp(S.ACCOUNT.TRAIN + (mr.outcome && mr.outcome.success ? S.ACCOUNT.MISSION : 0));
    const notes = [];
    if (typeof cleared === 'number') {
      const b = S.recordBest(state, cleared); state = b.state;
      notes.push(b.isNew ? `🏅 신기록! 장애물 ${cleared}개 (이전 ${b.prev}개)` : `장애물 ${cleared}개 · 최고 기록 ${b.prev}개`);
    }
    save();
    if (result.repeatMult < 1) notes.push(`같은 훈련 연속이라 효율 ×${result.repeatMult}`);
    render(`
      <div class="card" style="text-align:center">
        <p class="sub" style="margin:0">${STATS[stat].training} 결과</p>
        <div class="big">${result.score}<small style="font-size:20px;color:var(--muted)"> / 50점</small></div>
        <p style="font-size:20px;margin:4px 0">${STATS[stat].name} <b>+${result.xpGain}</b> <small class="sub">(능력치 ${state.xp[stat]} / ${L.RULES.MAX_XP})</small></p>
        <p class="sub" style="margin:0">레벨 경험 +${S.ACCOUNT.TRAIN}${mr.outcome && mr.outcome.success ? ` · 미션 성공 +${S.ACCOUNT.MISSION}` : ''}</p>
        ${notes.length ? `<p class="sub">${notes.join(' / ')}</p>` : ''}
        <button class="btn orange" id="next">메인으로</button>
      </div>${levelUpCard(up)}${missionCard(mr.outcome)}`);
    $('#next').onclick = hubScreen;
  }

  // ---------- 경기 ----------
  function matchIntro() {
    const setup = S.matchSetup(state), st = POSITIONS[state.position].stats, opp = state.nextOpp;
    render(`
      <h1 style="text-align:center">${team(state.team)}<br><small style="font-size:18px">vs</small><br>${team(opp)}</h1>
      <div class="card"><b>${state.games.length + 1}번째 경기 · 선발 ${POSITIONS[state.position].name} ${esc(state.name)}</b>
        <p class="sub" style="margin:4px 0 0">능력치 ${st.map(s => `${STATS[s].name} ${state.xp[s]}`).join(' · ')}</p>
        <p style="margin:8px 0 0">${state.position === 'pitcher'
          ? '타자마다 제구 1구로 승부해요. 구속·제구 능력치가 높으면 목표 칸을 놓쳐도 범타가 잘 나오고, 체력 능력치가 높으면 더 오래 던져요.'
          : `타석마다 타격 1번(파울은 2번까지 다시), 수비 기회마다 ${STATS[st[1]].training} 1번을 해요. 능력치가 높을수록 공이 느리고 판정이 넓어져요.`}</p>
        <p class="sub" style="margin:6px 0 0">9회까지 동점이면 12회까지 연장, 그래도 같으면 무승부예요.</p></div>
      ${state.mission && state.mission.accepted && state.mission.scope === 'game' ? `<div class="card"><b>🎯 미션: ${esc(state.mission.goal)}</b><p class="sub" style="margin:4px 0 0">성공하면 +${state.mission.reward}코인</p></div>` : ''}
      <div class="card"><b>🛒 이번 경기에 쓸 아이템</b>
        ${(own => own.length ? own.map(id => S.itemLocked(id, myLevel()) ? `<p class="sub" style="margin:4px 0 0">🔒 ${S.ITEMS[id].name} ${state.items[id]}개는 레벨 ${S.ITEMS[id].unlock}부터 쓸 수 있어요.</p>` : `<label class="check"><input type="checkbox" data-use="${id}"> ${S.ITEMS[id].icon} ${S.ITEMS[id].name} (${esc(S.ITEMS[id].desc(state.position))}) · ${state.items[id]}개 보유</label>`).join('')
          : '<p class="sub" style="margin:4px 0 0">가진 아이템이 없어요. 메인 화면 상점에서 코인으로 살 수 있어요.</p>')(S.itemsFor(state.position).filter(id => state.items[id] > 0))}</div>
      <div class="row"><button class="btn orange" id="play">경기 시작!</button>
        <button class="btn ghost small" id="back">메인으로</button></div>`);
    $('#play').onclick = () => {
      const ids = [...app.querySelectorAll('[data-use]:checked')].map(c => c.dataset.use);
      if (ids.length) { const r = S.useItems(state, ids, myLevel()); state = r.state; save(); return liveGameScreen(r.setup, opp); }
      liveGameScreen(setup, opp);
    };
    $('#back').onclick = hubScreen;
  }

  function liveGameScreen(setup, opp) {
    const live = L.startLiveGame(setup);
    const board = S.newBoard(live.kind); // 경기 중 스코어 (우리:상대)
    let finished = false, lastGame = L.nextPlay(live).game;
    render(`
      <div class="topbar"><h2>${team(state.team)} vs ${team(opp)}</h2><span class="tag" id="sum"></span>${(setup.items || []).map(id => `<span class="tag cheer-tag">${S.ITEMS[id].icon} ${S.ITEMS[id].name}</span>`).join('')}</div>
      <p class="help" id="situ"></p>
      <div class="game-wrap">
        <canvas id="cv" width="${Minigames.W * 2}" height="${Minigames.H * 2}"></canvas>
        <div class="overlay" id="ov"><div class="big">플레이볼!</div>${rulesHtml(Minigames.info(lastGame).rules, '경기는 한 번씩만! 훈련보다 빠르고 어려워요.')}<button class="btn orange" id="start">첫 ${live.kind === 'pitcher' ? '타자 상대' : '플레이'} 시작</button></div>
        <div class="overlay" id="msg" style="display:none"><div class="big" id="msgText"></div><p id="msgSub" style="margin:0;white-space:pre-line;max-width:90%"></p></div>
      </div>
      <div class="card"><b>경기 기록</b><ol class="log" id="plays"></ol></div>`);
    if ((setup.items || []).includes('cheer')) GameArt.setCheer(state.number); // 관중석 등번호 카드섹션
    const cv = blankCanvas();
    const head = () => {
      $('#sum').textContent = L.liveSummary(live);
      const sp = L.nextPlay(live);
      $('#situ').textContent = sp ? (sp.title.endsWith(sp.label) ? sp.title : `${sp.title} · ${sp.label}`) : '경기 종료!';
    };
    const addLog = (spec, text) => { const li = document.createElement('li'); li.textContent = `${spec.title} · ${text}`; $('#plays').prepend(li); };
    // luck: 아이템이 결과를 바꾼 플레이면 원래 결과 → "○○ 발동!!!" → 바뀐 결과 순서로 짧게 보여 준다
    function showMsg(text, then, luck) {
      const nx = L.nextPlay(live), ov = $('#msg'), big = $('#msgText');
      $('#msgSub').textContent = `스코어 ${S.liveScoreText(board, live)} · ` + L.liveSummary(live) + (nx && nx.game !== lastGame ? `\n다음: ${nx.label} — ${Minigames.info(nx.game).rules[0]}` : '');
      const alive = () => cv.isConnected && !finished;
      const close = () => setTimeout(() => { if (!alive()) return; ov.style.display = 'none'; ov.classList.remove('luck-on'); big.className = 'big'; then(); }, 1200);
      ov.style.display = '';
      if (!luck) { big.className = 'big'; big.textContent = text; return close(); }
      const it = S.ITEMS[luck.item] || S.ITEMS.cheer;
      big.className = 'big luck-before'; big.textContent = luck.before;
      const sub = $('#msgSub'); sub.style.visibility = 'hidden'; // 바뀐 결과(점수)는 마지막에 보여 준다
      setTimeout(() => {
        if (!alive()) return;
        ov.classList.add('luck-on'); big.className = 'big luck-pop'; big.textContent = `${it.icon} ${it.name} 발동!!!`;
        if (luck.item === 'cheer') { // 치어리더 발동: 관중석 카드섹션이 반짝
          const c = document.createElement('canvas'); c.className = 'cheer-flash'; c.width = GameArt.PW; c.height = 40;
          ov.insertBefore(c, big); GameArt.cheerFlash(c, 750); setTimeout(() => c.remove(), 750);
        }
        setTimeout(() => { if (!alive()) return; ov.classList.remove('luck-on'); big.className = 'big luck-after'; big.textContent = text; sub.style.visibility = ''; head(); close(); }, 750);
      }, 650);
    }
    function play(spec, result) {
      const text = L.applyPlay(live, result), luck = live.lastLuck;
      const it = luck && (S.ITEMS[luck.item] || S.ITEMS.cheer);
      addLog(spec, luck ? `${text} (${it.icon} ${it.name} 발동)` : text);
      if (!luck) head(); // 발동 연출 중에는 위 기록도 바뀐 결과를 미리 보여 주지 않는다
      return { text, luck };
    }
    function step() {
      if (!cv.isConnected || finished) return;
      if (live.done) return end();
      const spec = L.nextPlay(live); head();
      if (spec.auto) { const p = play(spec, null); return showMsg(p.text, step, p.luck); }
      lastGame = spec.game;
      current = Minigames.run(spec.game, cv, spec.level, (score, results) => {
        current = null;
        if (finished || live.done) return;
        const p = play(spec, (results && results[0]) || { pts: 0, kind: 'miss' });
        showMsg(p.text, step, p.luck);
      }, { rounds: 1, quick: true, board: spec.title, pro: true, slow: 0.75, scoreText: S.liveScoreText(board, live) });
    }
    function end() {
      if (finished) return; finished = true;
      const game = L.finishLiveGame(live), score = S.finishBoard(board, game);
      const coinsBefore = state.coins;
      state = S.recordGame(state, score, game);
      const mr = S.resolveMission(state, { type: 'game', game, score });
      state = mr.state;
      const rf = S.refundItems(state, setup.items, live.fired); state = rf.state; save(); // 한 번도 못 터진 아이템은 돌려줌
      const refund = rf.refunded.length ? `${rf.refunded.map(id => `${S.ITEMS[id].icon} ${S.ITEMS[id].name}`).join(', ')}${(n => /[가-힣]/.test(n) && (n.charCodeAt(0) - 0xac00) % 28 ? '을' : '를')(S.ITEMS[rf.refunded[rf.refunded.length - 1]].name.slice(-1))} 쓸 일이 없었어요. 돌려드릴게요!` : '';
      const up = mr.outcome && mr.outcome.success ? gainXp(S.ACCOUNT.MISSION) : '';
      leagueApi({ team: state.team, opponent: opp, result: score.result, us: score.usRuns, them: score.themRuns });
      resultScreen(game, score, opp, mr.outcome, state.coins - coinsBefore, up, refund);
    }
    head();
    $('#start').onclick = () => { $('#ov').remove(); step(); };
  }

  // ---------- 경기 후: 이닝별 점수판 + 오늘의 닮은꼴 KBO 선수(AI 이유) ----------
  async function resultScreen(game, score, opp, outcome, coinGain, up, refund) {
    const n = score.us.length, cols = Array.from({ length: n }, (_, i) => i + 1), no = state.games.length;
    const row = (name, arr, total, me) => `<tr${me ? ' class="me"' : ''}><th>${name}</th>${arr.map(r => `<td>${r}</td>`).join('')}<td class="r">${total}</td></tr>`;
    const label = S.RESULT_LABEL[score.result];
    const look = S.todayMatch(game, state.position), p = look.player;
    render(`
      <div class="card" style="text-align:center">
        <p class="sub" style="margin:0">${no}번째 경기 · ${team(state.team)} vs ${team(opp)}${score.extra ? ` · 연장 ${n}회` : ''}</p>
        <div class="big result-${score.result}">${label}!</div>
        <p style="font-size:24px;margin:0">${score.usRuns} : ${score.themRuns}</p>
        ${coinGain ? `<p class="coin" style="margin:6px 0 0">+${coinGain}코인 (보유 ${state.coins})</p>` : ''}
      </div>
      ${missionCard(outcome)}${levelUpCard(up)}${refund ? `<div class="card notice" style="text-align:center">${esc(refund)}</div>` : ''}
      <div class="card" style="overflow-x:auto"><table class="linescore">
        <tr><th></th>${cols.map(c => `<th>${c}</th>`).join('')}<th class="r">R</th></tr>
        ${row(team(opp), score.them, score.themRuns, false)}
        ${row(team(state.team), score.us, score.usRuns, true)}
      </table></div>
      <div class="card"><b>내 기록 · ${POSITIONS[state.position].name}</b>
        <p style="margin:6px 0 0">${L.lineSummary(game)} · 평가: ${S.ratingLabel(game)}</p></div>
      <div class="card" style="text-align:center"><b>오늘의 닮은꼴 KBO 선수</b>
        <div><span class="tag">${esc(p.type)}</span></div>
        <div class="match-name">${esc(p.name)}</div>
        ${p.record ? `<p class="sub" style="margin:4px 0 0">${esc(p.record)}</p>` : ''}
        <p id="reason" style="text-align:left">해설위원이 오늘 경기를 돌아보는 중...</p></div>
      <div class="card" style="text-align:center"><p style="margin-top:0">시즌 전적 ${S.recordText(state.record)} (승률 ${S.winRate(state.record)})</p>
        <button class="btn orange" id="next">${S.reportDue(state) ? '📋 시즌 리포트 보기' : '메인으로'}</button></div>`);
    $('#next').onclick = hubScreen;
    const match = { no, myTeam: team(state.team), opp: team(opp), us: score.usRuns, them: score.themRuns, resultLabel: label };
    const ai = await GameAI.todayLook(state, game, match, look);
    if ($('#reason')) $('#reason').textContent = ai ? S.addSunsu(ai, [state.name, look.player.name]) : S.fallbackTodayReason(state, game, look);
  }

  // ---------- 5경기마다 시즌 리포트: AI 코치 한마디 + 닮은 KBO 선수 ----------
  async function seasonReportScreen() {
    const report = S.seasonReport(state);
    state = S.addReport(state, report); save();
    const match = L.matchPlayer(state);
    report.match = { name: match.player.name, type: match.player.type, similarity: match.similarity, record: match.player.record || '' };
    reportView(report, match);
    const [coach, reason] = await Promise.all([GameAI.seasonCoach(state, report), GameAI.matchReason(state, match)]);
    report.coach = coach || S.fallbackSeasonCoach(state, report);
    report.reason = reason ? S.addSunsu(reason, [state.name, match.player.name]) : L.fallbackMatchReason(state, match);
    state.reports[state.reports.length - 1] = report; save();
    if ($('#coach')) $('#coach').textContent = report.coach;
    if ($('#reason')) $('#reason').textContent = report.reason;
  }
  // match가 null이면 저장된 리포트를 다시 보기
  function reportView(report, match) {
    const stats = POSITIONS[state.position].stats, r = report.rec;
    const m = report.match || {};
    render(`
      <h2>📋 ${report.no}번째 시즌 리포트</h2>
      <div class="card" style="text-align:center">
        <p class="sub" style="margin:0">${report.fromGame}~${report.toGame}번째 경기</p>
        <div class="big" style="font-size:32px">${r.W}승 ${r.D}무 ${r.L}패</div>
        <p class="sub" style="margin:0">득점 ${report.runsFor} · 실점 ${report.runsAgainst} · 시즌 전체 ${S.recordText(report.total)}</p>
        ${report.rate ? `<p style="margin:8px 0 0">내 ${report.rate.label} <b>${report.rate.period}</b> <small class="sub">(시즌 ${report.rate.season})</small></p>` : ''}
      </div>
      <div class="card"><b>코치 한마디</b><p id="coach">${report.coach ? esc(GamePrompts.finishSentences(report.coach).text || report.coach) : '코치가 경기 기록을 살펴보는 중...'}</p></div>
      <div class="card"><b>이 기간 훈련 ${report.trainings}회</b>
        ${stats.map(s => `<div class="stat"><div class="stat-head"><span>${STATS[s].icon} ${STATS[s].training} ${report.counts[s]}회</span><span>능력치 ${report.xp[s]} <small class="sub">(+${report.gains[s]})</small></span></div></div>`).join('')}</div>
      <div class="card" style="text-align:center"><b>지금 나와 닮은 KBO 선수</b>
        <div><span class="tag">${esc(m.type || '')}</span></div>
        <div class="match-name">${esc(m.name || '')}</div>
        <p class="sub" style="margin:0">성향 일치도 ${m.similarity ?? '-'}%</p>
        ${m.record ? `<p style="margin:8px 0 0">${esc(m.record)}</p>` : ''}
        <p id="reason" style="text-align:left">${report.reason ? esc(S.addSunsu(GamePrompts.finishSentences(report.reason).text || report.reason, [state.name, m.name])) : '스카우트가 분석하는 중...'}</p></div>
      <button class="btn orange" id="next">메인으로</button>`);
    $('#next').onclick = hubScreen;
  }

  // 개발·테스트용
  window.SpringCamp = { get state() { return state; }, set state(v) { state = v; }, hubScreen, startScreen };
  startScreen();
})();
