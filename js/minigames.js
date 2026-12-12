// 훈련 미니게임. 모두 5번 하고, 1번에 10점씩 총 50점 만점 점수를 돌려준다.
// 조작: 스페이스바/클릭(탭) = 액션, 방향키 또는 마우스 이동 = 이동
// 그림은 js/art.js(GameArt)의 도트 그래픽을 쓴다. 좌표는 480×320 기준, 그리기는 도트 칸에 맞춰진다.
(function (root) {
  const A = root.GameArt;
  const W = 480, H = 320, TOTAL = 5;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function randInt(a, b) { return Math.floor(rand(a, b + 1)); }
  const pipsOf = (res, n) => Array.from({ length: n }, (_, i) => (i < res.length ? res[i] : null));
  const r1 = v => Math.round(v * 10) / 10; // 점수는 소수점 첫째 자리까지
  const sum = res => r1(res.reduce((a, r) => a + r.pts, 0));
  const DIRT = '#c98d52';
  function plate(ctx, x, y, w) { A.poly(ctx, [[x - w, y], [x + w, y], [x + w, y + w * 0.45], [x, y + w * 0.9], [x - w, y + w * 0.45]], '#ffffff'); }

  // ---------- 1. 구속: 파워 게이지 ----------
  function velo(level, N = TOTAL, pro = false) {
    const speed = 1.4 - level * 0.07; // 초당 왕복 정도
    // 12/12 불규칙한 움직임: 일정 시간마다 속도가 갑자기 빨라지거나 느려지고, 가끔 멈칫한다 (레벨이 높으면 조금 덜 요동침)
    const wild = Math.max(0.5, 1 - (level - 1) * 0.05);
    let phase = 0, results = [], flash = null, best = 0, mult = 1, nextShift = 0;
    const kmhOf = v => Math.round(118 + v * 0.27 + level * 1.5);
    return {
      title: '구속 훈련', help: '게이지가 맨 위(MAX)에 왔을 때 스페이스바 또는 클릭!',
      update(dt, now) {
        if (flash && now > flash.until) flash = null;
        if (now > nextShift) {
          const r = Math.random();
          if (r < 0.18) { mult = 0.08; nextShift = now + rand(120, 260); }                 // 멈칫
          else if (r < 0.55) { mult = 1 + rand(0.6, 1.3) * wild; nextShift = now + rand(250, 600); } // 갑자기 빨라짐
          else if (r < 0.75) { mult = 1 - rand(0.3, 0.5) * wild; nextShift = now + rand(300, 700); } // 느려짐
          else { mult = 1; nextShift = now + rand(300, 800); }
        }
        if (!flash) phase += dt / 1000 * speed * mult;
        if (flash && !flash.hit && now - flash.start > 330) {
          flash.hit = true;
          this.fx.burst(418, 196, '#ffffff', 10, 0.1);
          this.fx.pop(`+${r1(flash.pts)}`, 418, 160, flash.pts >= 9 ? '#ffd23f' : '#fff');
        }
      },
      value() { const p = phase % 2; return (1 - Math.abs(p - 1)) * 100; },
      action(now) {
        if (flash || this.done) return;
        const v = this.value(), pts = Math.round(v) / 10, kmh = kmhOf(v);
        results.push({ ok: pts >= 7, pts }); best = Math.max(best, kmh);
        flash = { until: now + 950, kmh, v, pts, start: now };
        if (results.length >= N) this.doneAt = now + 950;
      },
      results() { return results; },
      score() { return sum(results); },
      draw(ctx, now) {
        A.sky(ctx); A.clouds(ctx, now, 50);
        A.stands(ctx, 30, 62);
        A.grass(ctx, 92, H - 92, 36);
        // 마운드
        A.ellipse(ctx, 150, 262, 90, 20, '#b57a43'); A.ellipse(ctx, 150, 260, 86, 17, DIRT);
        A.rect(ctx, 138, 256, 24, 4, '#ffffff');
        // 과녁 그물
        A.rect(ctx, 402, 152, 36, 90, 'rgba(255,255,255,0.22)');
        for (let x = 402; x <= 438; x += 8) A.rect(ctx, x, 152, 2, 90, 'rgba(255,255,255,0.45)');
        for (let y = 152; y <= 242; y += 8) A.rect(ctx, 402, y, 36, 2, 'rgba(255,255,255,0.45)');
        A.rect(ctx, 396, 148, 6, 116, '#2b3345'); A.rect(ctx, 438, 148, 6, 116, '#2b3345');
        A.frame(ctx, 408, 176, 24, 40, A.RED, 1);
        A.shadow(ctx, 420, 266, 30);
        // 투수
        const k = flash ? Math.min(1, (now - flash.start) / 260) : 0;
        A.shadow(ctx, 150, 262, 26);
        A.player(ctx, 150, 262, { pose: flash ? 'throw' : 'stand', t: k, s: 1.25 });
        // 공
        if (flash && now - flash.start < 330) {
          const t = (now - flash.start) / 330, x = 172 + t * 246, y = 186 + t * 10 - Math.sin(t * Math.PI) * 8;
          A.trail(ctx, [0.75, 0.5, 0.25].map(d => ({ x: x - d * 40, y: y - d * 3 })), 6);
          A.ball(ctx, x, y, 7, now / 40);
        }
        // 게이지 (칸마다 색)
        const gx = 22, gy = 56, gh = 208, gw = 24;
        A.rect(ctx, gx - 6, gy - 22, gw + 12, gh + 30, '#10131b');
        A.frame(ctx, gx - 6, gy - 22, gw + 12, gh + 30, '#2b3345', 1);
        A.text(ctx, 'MAX', gx + gw / 2, gy - 6, 12, '#ffd23f', 'center');
        const v = flash ? flash.v : this.value(), cells = 26, lit = Math.round(cells * v / 100), ch = gh / cells;
        for (let i = 0; i < cells; i++) {
          const y = gy + gh - (i + 1) * ch, r = i / cells;
          const on = r < 0.5 ? '#2ecc71' : r < 0.8 ? '#ffd23f' : '#ff3b4f', off = '#262c3a';
          A.rect(ctx, gx, y, gw, ch - 2, i < lit ? on : off);
        }
        if (Math.floor(now / 200) % 2) A.frame(ctx, gx - 2, gy - 2, gw + 4, gh * 0.12 + 2, '#ff3b4f', 1);
        const ay = gy + gh - lit * ch;
        A.rect(ctx, gx + gw + 4, ay - 2, 4, 4, '#fff'); A.rect(ctx, gx + gw + 8, ay - 4, 2, 8, '#fff');
        // 스피드건 전광판
        A.rect(ctx, 290, 40, 170, 58, '#0c0f16'); A.frame(ctx, 290, 40, 170, 58, '#2b3345', 1);
        A.text(ctx, 'SPEED', 300, 58, 12, '#9aa3b5', 'left');
        if (best) A.text(ctx, `BEST ${best}`, 452, 58, 12, '#9aa3b5', 'right');
        A.text(ctx, flash ? String(flash.kmh) : '---', 412, 90, 24, flash && flash.v >= 90 ? '#ff4d5e' : '#ffd23f', 'right');
        A.text(ctx, 'km/h', 452, 90, 12, '#9aa3b5', 'right');
        A.scoreboard(ctx, this.board || '구속 훈련', pipsOf(results.map(r => r.ok), N), this.scoreText ?? this.score(), level);
      },
    };
  }

  // ---------- 2. 제구: 스트라이크존 목표 칸 ----------
  function control(level, N = TOTAL, pro = false, opts = {}) {
    // 프로 모드: 조준점이 더 빠름. opts.slow: 조준점 속도 배율 (시즌 경기는 0.75로 쉽게)
    const sf = (1.05 - level * 0.05) * (pro ? 1.4 : 1) * (opts.slow || 1);
    const zx = 186, zy = 78, zw = 108, zh = 150, cw = zw / 3, ch = zh / 3;
    const LIMIT = 5000; // 공 하나당 5초 안에 던지기
    let results = [], target = randInt(0, 8), t = 0, mark = null, left = LIMIT;
    const ph = rand(0, 6);
    return {
      title: '제구 훈련', help: '움직이는 조준점이 빛나는 목표 칸에 들어왔을 때 스페이스바 또는 클릭!',
      pos() {
        return { x: zx + zw / 2 + (zw * 0.8) * Math.sin(t * 2.1 * sf),
                 y: zy + zh / 2 + (zh * 0.72) * Math.sin(t * 2.9 * sf + ph) };
      },
      update(dt, now) {
        if (mark && !mark.hit && now - mark.t0 > 260) {
          mark.hit = true;
          this.fx.burst(mark.x, mark.y, mark.pts >= 10 ? '#ffd23f' : '#ffffff', mark.pts ? 12 : 5, 0.09);
          this.fx.pop(mark.pts ? `+${mark.pts}` : '볼', mark.x, mark.y - 20, mark.pts >= 10 ? '#ffd23f' : mark.pts ? '#fff' : '#ff8a95');
        }
        if (mark && now > mark.until) { mark = null; target = randInt(0, 8); left = LIMIT; }
        if (!mark && !this.done && results.length < N) {
          t += dt / 1000; left -= dt;
          if (left <= 0) this.pitch(now, true); // 시간 초과 = 볼
        }
      },
      action(now) { if (!mark && !this.done && results.length < N) this.pitch(now, false); },
      pitch(now, timeout) {
        const p = this.pos();
        const col = Math.floor((p.x - zx) / cw), row = Math.floor((p.y - zy) / ch);
        const inZone = col >= 0 && col < 3 && row >= 0 && row < 3;
        const tc = target % 3, tr = Math.floor(target / 3);
        let pts = 0, label = '볼!';
        if (inZone && col === tc && row === tr) { pts = 10; label = '정확히 꽂혔다!'; }
        else if (inZone && Math.abs(col - tc) <= 1 && Math.abs(row - tr) <= 1) { pts = 5; label = '아깝다! 스트라이크'; }
        else if (inZone) { pts = 2.5; label = '스트라이크'; }
        if (timeout) { pts = 0; label = '시간 초과! 볼'; }
        results.push({ ok: pts >= 5, pts });
        mark = { x: p.x, y: p.y, label, pts, t0: now, until: now + 900 };
        if (results.length >= N) this.doneAt = now + 900;
      },
      results() { return results; },
      score() { return sum(results); },
      draw(ctx, now) {
        A.sky(ctx, '#4f9fe0', '#a8daf7', 120); A.stands(ctx, 30, 58); A.grass(ctx, 88, H - 88, 40);
        A.ellipse(ctx, W / 2, 304, 210, 72, DIRT);
        plate(ctx, W / 2, 280, 22);
        A.catcher(ctx, W / 2, 318, 0, 0);
        // 스트라이크 존
        A.rect(ctx, zx, zy, zw, zh, 'rgba(255,255,255,0.16)');
        const tc = target % 3, tr = Math.floor(target / 3), blink = Math.floor(now / 250) % 2;
        A.rect(ctx, zx + tc * cw, zy + tr * ch, cw, ch, blink ? 'rgba(255,210,63,0.65)' : 'rgba(255,210,63,0.4)');
        A.frame(ctx, zx + tc * cw + 2, zy + tr * ch + 2, cw - 4, ch - 4, '#ffd23f', 1);
        for (let i = 1; i < 3; i++) { A.rect(ctx, zx + i * cw, zy, 2, zh, 'rgba(255,255,255,0.7)'); A.rect(ctx, zx, zy + i * ch, zw, 2, 'rgba(255,255,255,0.7)'); }
        A.frame(ctx, zx, zy, zw, zh, '#ffffff', 1);
        if (mark) {
          const k = Math.min(1, (now - mark.t0) / 260);
          const at = kk => ({ x: W / 2 + (mark.x - W / 2) * kk, y: 340 + (mark.y - 340) * kk });
          if (k < 1) A.trail(ctx, [0.1, 0.2, 0.3].map(d => at(Math.max(0, k - d))), 12);
          const p = at(k);
          A.ball(ctx, p.x, p.y, 16 - 8 * k, now / 50);
          if (k >= 1) A.label(ctx, mark.label, W / 2, 62, 24, mark.pts >= 10 ? '#ffd23f' : '#fff');
        } else {
          const p = this.pos();
          A.ring(ctx, p.x, p.y, 13, A.INK, 1, 2);
          A.ring(ctx, p.x, p.y, 12, '#ff3b4f', 1, 1);
          A.rect(ctx, p.x - 20, p.y - 1, 12, 2, '#ff3b4f'); A.rect(ctx, p.x + 8, p.y - 1, 12, 2, '#ff3b4f');
          A.rect(ctx, p.x - 1, p.y - 20, 2, 12, '#ff3b4f'); A.rect(ctx, p.x - 1, p.y + 8, 2, 12, '#ff3b4f');
        }
        if (!mark && results.length < N) { // 남은 시간
          const sec = Math.max(0, left / 1000), cells = 10, lit = Math.ceil(sec / 0.5);
          A.rect(ctx, 36, 80, 92, 34, '#10131b'); A.frame(ctx, 36, 80, 92, 34, '#2b3345', 1);
          A.text(ctx, '남은 시간', 44, 96, 12, '#9aa3b5', 'left');
          A.text(ctx, sec.toFixed(1), 120, 96, 12, sec < 2 ? '#ff4d5e' : '#ffd23f', 'right');
          for (let k = 0; k < cells; k++) A.rect(ctx, 44 + k * 8, 102, 6, 6, k < lit ? (sec < 2 ? '#ff4d5e' : '#3ddc84') : '#3a4152');
        }
        A.scoreboard(ctx, this.board || '제구 훈련', pipsOf(results.map(r => r.ok), N), this.scoreText ?? this.score(), level);
      },
    };
  }

  // ---------- 3. 타격: 타이밍 스윙 ----------
  function batting(level, N = TOTAL, pro = false) {
    const tight = pro ? 0.8 : 1; // 프로 모드: 판정 구간이 좁고 공이 빠름
    // 홈런은 정확한 타이밍만 (Lv.1 ±28ms, Lv.10 ±55ms), 안타는 그보다 넓게
    const perfectW = (25 + level * 3) * tight, goodW = (90 + level * 6) * tight;
    const y0 = 128, y1 = 270;
    let results = [], pitch = null, res = null, swingAt = null, hitBall = null;
    // 구종: 직구(빠르게 다가옴) / 체인지업(처음엔 빠르다가 늦게 들어옴) / 커브(천천히 오다 확 떨어짐)
    const PITCHES = [{ name: '직구', p: 2 }, { name: '체인지업', p: 1.35 }, { name: '커브', p: 2.8 }];
    function newPitch(now) {
      // 경기(pro)에선 타격 경험치가 높을수록 공이 느림 (최대 1.45배)
      const d = pro ? rand(420, 800) * (1 + (level - 1) * 0.05) : rand(550, 1000), kind = PITCHES[Math.random() < 0.5 ? 0 : randInt(1, 2)];
      pitch = { r: now + rand(500, 1100), d, swung: false, kind }; pitch.ideal = pitch.r + d;
    }
    return {
      title: '타격 훈련', help: '공이 홈플레이트에 닿는 순간 스페이스바 또는 클릭으로 스윙!',
      update(dt, now) {
        if (!pitch && !res && results.length < N) newPitch(now);
        if (res && now > res.until) { res = null; if (results.length >= N && !this.doneAt) this.doneAt = now; }
        if (pitch && !pitch.swung && now > pitch.ideal + goodW + 120) this.judge(now, null);
      },
      judge(now, diff) {
        let label, pts = 0, kind = 'miss';
        if (diff === null) { label = '스트라이크! (루킹)'; }
        else if (Math.abs(diff) <= perfectW) { label = '홈런!!'; pts = 10; kind = 'hr'; }
        else if (Math.abs(diff) <= goodW) { label = '안타!'; pts = 5; kind = 'hit'; }
        else if (Math.abs(diff) <= 220) { label = diff < 0 ? '파울 (빨랐다)' : '파울 (늦었다)'; kind = 'foul'; }
        else { label = '헛스윙!'; }
        // 훈련에서는 파울이면 0점이지만 기회를 다시 준다 (개막전은 logic.js가 파울을 따로 처리)
        if (kind === 'foul' && !pro) label += ' · 한 번 더!';
        else results.push({ ok: pts > 0, pts, kind: diff === null ? 'looking' : kind });
        res = { label, until: now + 1100, kind };
        if (kind === 'hr' || kind === 'hit' || kind === 'foul') {
          hitBall = { t0: now, kind, dx: kind === 'foul' ? (diff < 0 ? -1 : 1) * 260 : rand(-120, 120) };
          this.fx.burst(W / 2, y1 - 6, '#ffffff', 10, 0.12);
        }
        if (kind === 'hr') { for (let i = 0; i < 3; i++) setTimeout(() => this.fx.burst(rand(80, 400), rand(50, 90), ['#ffd23f', '#ff4d5e', '#6fd3ff'][i], 22, 0.14), 250 + i * 180); }
        if (pts) this.fx.pop(`+${pts}`, W / 2 + 70, y1 - 60, pts === 10 ? '#ffd23f' : '#fff', 24);
        pitch = null;
      },
      action(now) {
        if (!pitch || pitch.swung || now < pitch.r) return;
        pitch.swung = true; swingAt = now;
        this.judge(now, now - pitch.ideal);
      },
      results() { return results; },
      score() { return sum(results); },
      draw(ctx, now) {
        A.sky(ctx, '#4f9fe0', '#a8daf7', 110); A.clouds(ctx, now, 44); A.stands(ctx, 26, 54);
        A.grass(ctx, 80, H - 80, 34);
        // 내야 (원근)
        A.poly(ctx, [[W / 2, 100], [W / 2 + 232, 248], [W / 2 + 244, H], [W / 2 - 244, H], [W / 2 - 232, 248]], DIRT);
        A.poly(ctx, [[W / 2, 140], [W / 2 + 120, 210], [W / 2, 250], [W / 2 - 120, 210]], '#3f9a55');
        A.ellipse(ctx, W / 2, 134, 28, 8, DIRT);
        // 투수 (검정 유니폼)
        A.player(ctx, W / 2, 136, { facing: -1, s: 0.5, dark: true, pose: pitch && now >= pitch.r - 250 && now < pitch.r + 100 ? 'throw' : 'stand', t: pitch ? Math.max(0, Math.min(1, (now - pitch.r + 250) / 300)) : 0 });
        // 타석 + 홈플레이트
        A.frame(ctx, W / 2 + 34, y1 - 22, 46, 50, 'rgba(255,255,255,0.85)', 1);
        A.frame(ctx, W / 2 - 80, y1 - 22, 46, 50, 'rgba(255,255,255,0.85)', 1);
        plate(ctx, W / 2, y1, 18);
        // 공
        if (pitch && now >= pitch.r) {
          const t = Math.min(1.2, (now - pitch.r) / pitch.d), e = Math.pow(t, pitch.kind.p), y = y0 + (y1 - 8 - y0) * e;
          A.shadow(ctx, W / 2, y0 + 6 + (y1 + 4 - y0 - 6) * e, 4 + e * 8, 0.2);
          A.ball(ctx, W / 2, y, 3 + e * 8, now / 30);
          if (pitch.kind.name !== '직구') A.label(ctx, pitch.kind.name, W / 2 - 70, 132, 12, '#ffd23f');
        }
        if (hitBall && now - hitBall.t0 < 900) {
          const t = (now - hitBall.t0) / 900, x = W / 2 + hitBall.dx * t, y = y1 - 10 - (hitBall.kind === 'hr' ? 260 : 160) * Math.sin(t * Math.PI * (hitBall.kind === 'hr' ? 0.5 : 0.8));
          A.ball(ctx, x, y, 10 - t * 7, now / 20);
        }
        // 타자 (빨간 헬멧) + 배트
        const sw = swingAt ? Math.min(1, (now - swingAt) / 160) : 0, after = swingAt && now - swingAt < 500;
        const bx = W / 2 + 92, by = y1 + 34;
        A.shadow(ctx, bx, by, 28);
        const hand = A.player(ctx, bx, by, { facing: -1, s: 1.3, helmet: true, pose: 'bat' }).hand;
        const ang = after ? -0.6 - sw * 2.6 : -0.6 + Math.sin(now / 300) * 0.05, L = 40;
        const hx = hand[0] * 2, hy = hand[1] * 2, tx = hx + Math.sin(ang) * L, ty = hy - Math.cos(ang) * L;
        const mx = hx + Math.sin(ang) * L * 0.35, my = hy - Math.cos(ang) * L * 0.35;
        A.line(ctx, hx, hy, tx, ty, A.INK, 4);
        A.line(ctx, hx, hy, mx, my, '#8a5a2b', 2);
        A.line(ctx, mx, my, tx, ty, '#e3b47a', 2);
        if (res) A.label(ctx, res.label, W / 2, 74, res.kind === 'hr' ? 36 : 24, res.kind === 'hr' ? '#ffd23f' : res.kind === 'hit' ? '#fff' : '#ff8a95');
        A.scoreboard(ctx, this.board || '타격 훈련', pipsOf(results.map(r => r.ok), N), this.scoreText ?? this.score(), level);
      },
    };
  }

  // ---------- 공통: 이동 입력 ----------
  function mover() { return { keys: {}, pointer: null }; }

  // ---------- 4. 땅볼 처리: 두더지잡기 ----------
  // 3x3 구멍에서 공이 튀어 오르면 해당 키(Q W E / A S D / Z X C)를 눌러 잡는다.
  function grounder(level, N = TOTAL, pro = false) {
    const show = (850 + (level - 1) * 35) * (pro ? 0.7 : 1); // 레벨이 높을수록 오래 보임 (12/12 더 짧게)
    const CODES = ['KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyX', 'KeyC'];
    const NUM = ['Numpad7', 'Numpad8', 'Numpad9', 'Numpad4', 'Numpad5', 'Numpad6', 'Numpad1', 'Numpad2', 'Numpad3'];
    const LABEL = ['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C'];
    const cx = i => 150 + (i % 3) * 90, cy = i => 100 + Math.floor(i / 3) * 75;
    let results = [], cur = null, next = 0, res = null, snap = null, last = -1;
    return {
      title: '땅볼 처리 훈련', help: '공이 튀어나온 자리의 키(Q W E / A S D / Z X C)를 빨리 눌러 잡으세요! 클릭해도 돼요.',
      update(dt, now) {
        if (!cur && results.length < N && now > next) {
          let h; do { h = randInt(0, 8); } while (h === last);
          last = h; cur = { hole: h, t0: now + rand(0, 400) };
        }
        if (cur && !cur.dusted && now >= cur.t0) { cur.dusted = true; this.fx.dust(cx(cur.hole), cy(cur.hole) + 8, 10); }
        if (cur && now > cur.t0 + show) this.judge(now, null);
      },
      judge(now, hole) {
        const c = cur; cur = null;
        let pts = 0;
        if (hole === null) res = { ok: false, label: '빠졌다!', until: now + 650 };
        else if (hole !== c.hole) res = { ok: false, label: '엉뚱한 곳!', until: now + 650 };
        else {
          const quick = now - c.t0 < show * 0.4;
          pts = quick ? 10 : 7;
          res = { ok: true, label: quick ? '빠른 캐치!' : '잡았다!', until: now + 650 };
          this.fx.burst(cx(hole), cy(hole) - 8, '#ffd23f', 14, 0.11);
          this.fx.pop(`+${pts}`, cx(hole), cy(hole) - 30, quick ? '#ffd23f' : '#fff');
        }
        results.push({ ok: pts > 0, pts });
        snap = { hole: hole === null ? c.hole : hole, ok: pts > 0, until: now + 380 };
        next = now + 520;
        if (results.length >= N) this.doneAt = now + 700;
      },
      press(hole, now) { if (cur && now >= cur.t0) this.judge(now, hole); },
      key(k, now, code) { let i = CODES.indexOf(code); if (i < 0) i = NUM.indexOf(code); if (i >= 0) this.press(i, now); },
      tap(x, y, now) {
        for (let i = 0; i < 9; i++) if (Math.hypot(x - cx(i), y - cy(i)) < 34) return this.press(i, now);
      },
      results() { return results; },
      score() { return sum(results); },
      draw(ctx, now) {
        A.grass(ctx, 0, H, 30);
        A.ellipse(ctx, W / 2, 184, 226, 160, '#ffffff');
        A.ellipse(ctx, W / 2, 184, 222, 156, DIRT);
        for (let i = 0; i < 40; i++) A.rect(ctx, 30 + (i * 97) % 420, 40 + (i * 61) % 280, 2, 2, i % 2 ? '#b57a43' : '#dca06a');
        for (let i = 0; i < 9; i++) {
          const x = cx(i), y = cy(i);
          if (snap && snap.hole === i && now < snap.until) A.ellipse(ctx, x, y + 10, 36, 16, snap.ok ? '#ffd23f' : '#ff4d5e');
          A.ellipse(ctx, x, y + 10, 31, 12, '#8a5a30');
          A.ellipse(ctx, x, y + 11, 25, 8, '#3d230f');
          if (snap && snap.hole === i && now < snap.until && snap.ok) A.glove(ctx, x, y - 4, 2);
          // 공 (구멍에서 튀어 오름)
          if (cur && cur.hole === i && now >= cur.t0) {
            const e = now - cur.t0, k = Math.min(1, e / 140), left = Math.max(0, 1 - e / show);
            const by = y + 10 - 24 * k + (Math.floor(e / 140) % 2 ? 2 : 0);
            ctx.save(); ctx.beginPath(); ctx.rect(A.q(x - 40), A.q(y - 60), 40, A.q(y + 12) - A.q(y - 60)); ctx.clip();
            A.ball(ctx, x, by, 12, e / 120);
            ctx.restore();
            A.ring(ctx, x, y - 14, 18, left < 0.35 ? '#ff4d5e' : '#ffd23f', left, 1);
          }
          // 키캡
          A.rect(ctx, x - 12, y + 24, 24, 22, A.INK);
          A.rect(ctx, x - 10, y + 26, 20, 14, '#f4f1ea');
          A.rect(ctx, x - 10, y + 40, 20, 4, '#b9b2a4');
          A.text(ctx, LABEL[i], x, y + 38, 12, '#1b1f2a', 'center');
        }
        if (res && now < res.until) A.label(ctx, res.label, W / 2, 306, 24, res.ok ? '#ffd23f' : '#ff8a95');
        A.scoreboard(ctx, this.board || '땅볼 처리 훈련', pipsOf(results.map(r => r.ok), N), this.scoreText ?? this.score(), level);
      },
    };
  }

  // ---------- 5. 뜬공 처리: 야구공만 골라 받기 ----------
  // 위에서 야구공, 캔, 새똥이 떨어진다. ← → 키로 글러브를 움직여 야구공만 받는다.
  function flyball(level, N = TOTAL, pro = false) {
    const BALLS = N, gloveY = 236, gloveW = 46 + level * 3 - (pro ? 10 : 0), keySpeed = 0.42 + level * 0.01;
    const fall = (0.14 + 0.005 * (10 - level)) * (pro ? 1.3 : 1); // px/ms (12/12 더 빠르게)
    const queue = [];
    for (let i = 0; i < BALLS; i++) queue.push('ball');
    for (let i = 0; i < (N >= 5 ? 9 : 2); i++) queue.push(i % 2 ? 'can' : 'poop');
    for (let i = queue.length - 1; i > 0; i--) { const j = randInt(0, i); [queue[i], queue[j]] = [queue[j], queue[i]]; }
    if (queue[0] !== 'ball') { const k = queue.indexOf('ball'); [queue[0], queue[k]] = [queue[k], queue[0]]; }
    let items = [], spawned = 0, next = 0, results = [], junk = 0, glove = W / 2, res = null, facing = 1, step = 0;
    const input = mover();
    return {
      title: '뜬공 처리 훈련', help: '← → 키(또는 마우스)로 글러브를 움직여 야구공만 받으세요. 캔과 새똥은 피하기!',
      input,
      update(dt, now) {
        const before = glove;
        if (input.pointer !== null) glove += Math.max(-keySpeed * dt * 1.4, Math.min(keySpeed * dt * 1.4, input.pointer.x - glove));
        if (input.keys.ArrowLeft || input.keys.a) glove -= keySpeed * dt;
        if (input.keys.ArrowRight || input.keys.d) glove += keySpeed * dt;
        glove = Math.max(gloveW / 2, Math.min(W - gloveW / 2, glove));
        if (Math.abs(glove - before) > 0.2) { facing = glove > before ? 1 : -1; step += Math.abs(glove - before) / 6; }
        if (spawned < queue.length && now > next) {
          const kind = queue[spawned++], x = rand(30, W - 30);
          items.push({ kind, x, y: kind === 'poop' ? 62 : 34, spin: rand(0, 6), v: fall * rand(0.9, 1.25), bird: kind === 'poop' ? now : null });
          next = now + rand(520, 860) - level * 12;
        }
        for (const it of items) {
          it.y += it.v * dt;
          if (!it.done && it.y >= gloveY - 6) {
            it.done = true;
            it.caught = Math.abs(it.x - glove) <= gloveW / 2 + 6;
            if (it.kind === 'ball') {
              results.push({ ok: it.caught, pts: it.caught ? 10 : 0 });
              if (it.caught) { res = { ok: true, label: '나이스 캐치!', until: now + 600 }; this.fx.burst(glove, gloveY - 8, '#ffd23f', 14, 0.11); this.fx.pop('+10', glove, gloveY - 40, '#ffd23f'); }
              else res = { ok: false, label: '공을 놓쳤다!', until: now + 600 };
            } else if (it.caught) {
              junk++;
              res = { ok: false, label: it.kind === 'can' ? '깡! 캔을 받았다' : '으악! 새똥...', until: now + 700 };
              this.fx.burst(glove, gloveY - 8, it.kind === 'can' ? '#c8102e' : '#e8e8e8', 10, 0.1);
              this.fx.pop('-5', glove, gloveY - 40, '#ff4d5e');
            }
          }
        }
        items = items.filter(it => it.y < H + 20 && !(it.done && it.caught));
        if (!this.doneAt && spawned >= queue.length && items.every(it => it.done)) this.doneAt = now + 600;
      },
      results() { return results; },
      score() { return Math.max(0, sum(results) - junk * 5); },
      draw(ctx, now) {
        A.sky(ctx, '#4fa8ea', '#cdeefe'); A.clouds(ctx, now, 76);
        A.stands(ctx, 196, 40);
        A.grass(ctx, 236, H - 236, 36);
        for (const it of items) {
          if (it.bird !== null && now - it.bird < 700) A.bird(ctx, it.x - 30 + (now - it.bird) / 700 * 60, 50, now);
          if (it.kind === 'ball') A.ball(ctx, it.x, it.y, 10, it.spin + it.y / 30);
          else if (it.kind === 'can') A.can(ctx, it.x, it.y, it.spin + it.y / 40);
          else A.poop(ctx, it.x, it.y);
        }
        // 외야수 + 글러브
        A.shadow(ctx, glove, 314, 22);
        const moving = input.keys.ArrowLeft || input.keys.ArrowRight || input.keys.a || input.keys.d || input.pointer;
        A.player(ctx, glove, 316, { facing, s: 0.9, pose: moving && Math.abs(step % 6.28) > 0.01 ? 'run' : 'stand', t: step });
        A.glove(ctx, glove, gloveY, 2);
        if (res && now < res.until) A.label(ctx, res.label, W / 2, 150, 24, res.ok ? '#ffd23f' : '#ff8a95');
        A.scoreboard(ctx, this.board || `뜬공 처리 · 방해물 ${junk}`, pipsOf(results.map(r => r.ok), N), this.scoreText ?? this.score(), level);
      },
    };
  }

  // ---------- 6. 체력 단련: 장애물 러너 (12/12부터 무한: 처음 걸려 넘어질 때까지) ----------
  // 선수가 계속 달리고, 다가오는 장애물을 스페이스바(↑, 클릭)로 뛰어넘는다. 점프마다 체력이 줄어든다.
  // 넘을수록 빨라진다. 점수는 GameLogic.runnerScore(넘은 개수) (10개면 50점), opts.best는 최고 기록 표시용
  function runner(level, N = TOTAL, pro = false, opts = {}) {
    const best = opts.best || 0, runnerScore = n => root.GameLogic.runnerScore(n);
    const groundY = 264, px = 96, speed = 0.34 - level * 0.012, gravity = 0.003, jumpV = -0.7;
    const JUMP_COST = 30, RECOVER = 0.012 + level * 0.001;
    const KINDS = [{ name: '허들', w: 18, h: 34 }, { name: '베이스', w: 30, h: 14 }, { name: '타이어', w: 26, h: 26 }];
    // 머리 높이로 날아오는 공: 땅에서 bottom~top 사이. 서 있거나 점프하면 맞고, ↓로 숙이면 피한다
    const HIGH = { name: '날아오는 공', w: 22, h: 22, high: true, bottom: 58 };
    const STAND_H = 70, DUCK_H = 50;
    const input = mover();
    let duckUntil = 0;
    let y = 0, vy = 0, sta = 100, tired = 0, obs = [], spawned = 0, next = 0, results = [], res = null, dist = 0, stumble = 0, airborne = false, cleared = 0;
    const pace = () => 1 + Math.min(0.9, cleared * 0.035); // 넘을수록 빨라짐
    return {
      title: '체력 단련', help: '땅에 있는 장애물은 ↑(스페이스바)로 점프, 날아오는 공은 ↓로 숙이기!',
      input,
      ducking(now) { return y === 0 && (input.keys.ArrowDown || input.keys.s || now < duckUntil); },
      tap(x, yy, now) { if (yy > H * 0.55) duckUntil = now + 600; else this.action(now); }, // 화면 아래쪽 터치 = 숙이기
      action(now) {
        if (y !== 0 || this.done) return;
        if (sta < JUMP_COST) { tired = now + 500; return; }
        sta -= JUMP_COST; vy = jumpV; airborne = true;
        this.fx.dust(px, groundY, 6);
      },
      key(k, now) { if (k === 'ArrowUp') this.action(now); },
      update(dt, now) {
        const sp = speed * pace();
        dist += sp * dt;
        sta = Math.min(100, sta + RECOVER * dt);
        if (y < 0 || vy < 0) { vy += gravity * dt; y += vy * dt; if (y >= 0) { y = 0; vy = 0; } }
        if (airborne && y === 0) { airborne = false; this.fx.dust(px, groundY, 8); }
        if (!this.doneAt && now > next) {
          const k = spawned > 0 && Math.random() < 0.4 ? HIGH : KINDS[randInt(0, KINDS.length - 1)];
          obs.push({ ...k, x: W + 20 }); spawned++;
          next = now + rand(1300, 1900) / pace();
        }
        for (const o of obs) {
          o.x -= sp * dt;
          if (!o.done) {
            const overlap = o.x < px + 12 && o.x + o.w > px - 12;
            const bodyTop = -y + (this.ducking(now) ? DUCK_H : STAND_H);
            const hit = o.high ? bodyTop > o.bottom + 2 && -y < o.bottom + o.h : -y < o.h - 2;
            if (overlap && hit) {
              o.done = true; results.push({ ok: false, pts: 0 }); stumble = now + 5000;
              res = { ok: false, label: o.high ? '공에 맞았다! 끝' : '걸려 넘어졌다! 끝', until: now + 1400 }; this.fx.dust(px + 10, groundY, 14);
              if (!this.doneAt) this.doneAt = now + 1200; // 한 번 넘어지면 끝
            } else if (o.x + o.w < px - 12 && !this.doneAt) {
              o.done = true; cleared++; results.push({ ok: true, pts: 0, cleared });
              res = { ok: true, label: cleared === best + 1 && best ? '최고 기록 돌파!' : o.high ? '피했다!' : '넘었다!', until: now + 500 };
              this.fx.pop(cleared * 5 <= 50 ? '+5' : `${cleared}개`, px + 30, groundY - 90, '#ffd23f');
            }
          }
        }
        obs = obs.filter(o => o.x > -60);
      },
      cleared() { return cleared; },
      results() { return results; },
      score() { return runnerScore(cleared); },
      draw(ctx, now) {
        A.sky(ctx); A.clouds(ctx, now + dist * 8, 60);
        A.stands(ctx, 76, 64, dist);
        A.grass(ctx, 140, groundY - 140, 40, dist);
        A.dirt(ctx, 0, groundY, W, H - groundY, dist);
        A.rect(ctx, 0, groundY, W, 2, '#ffffff');
        for (let x = -(dist % 72); x < W; x += 72) A.rect(ctx, x, groundY + 28, 32, 2, 'rgba(255,255,255,0.6)');
        for (const o of obs) {
          const top = groundY - o.h, ox = Math.round(o.x / 2) * 2;
          A.shadow(ctx, ox + o.w / 2, groundY + 2, o.w * 0.7);
          if (o.name === '허들') {
            A.rect(ctx, ox, top + 6, 6, o.h - 6, A.INK); A.rect(ctx, ox + o.w - 6, top + 6, 6, o.h - 6, A.INK);
            A.rect(ctx, ox + 2, top + 6, 2, o.h - 6, '#e8ebf1'); A.rect(ctx, ox + o.w - 4, top + 6, 2, o.h - 6, '#e8ebf1');
            A.rect(ctx, ox - 4, top - 2, o.w + 8, 12, A.INK);
            A.rect(ctx, ox - 2, top, o.w + 4, 8, A.RED);
            A.rect(ctx, ox + 2, top + 2, 4, 4, '#fff'); A.rect(ctx, ox + 10, top + 2, 4, 4, '#fff');
          } else if (o.name === '베이스') {
            A.rect(ctx, ox - 2, top - 2, o.w + 4, o.h + 2, A.INK);
            A.rect(ctx, ox, top + o.h - 6, o.w, 6, '#c9cfd8');
            A.rect(ctx, ox, top, o.w, o.h - 6, '#fafafa');
          } else if (o.high) {
            const cyb = groundY - o.bottom - o.h / 2;
            A.trail(ctx, [1, 2, 3].map(d => ({ x: ox + o.w / 2 + d * 14, y: cyb })), 14);
            A.ball(ctx, ox + o.w / 2, cyb, o.h / 2, now / 40);
          } else {
            const c2 = ox + o.w / 2, cy2 = top + o.h / 2;
            A.ellipse(ctx, c2, cy2, o.h / 2 + 2, o.h / 2 + 2, A.INK);
            A.ellipse(ctx, c2, cy2, o.h / 2, o.h / 2, '#2b303c');
            A.ring(ctx, c2, cy2, o.h / 2 - 4, '#4a5266', 1, 1);
            A.ellipse(ctx, c2, cy2, 5, 5, '#9aa3b5');
          }
        }
        A.shadow(ctx, px, groundY + 2, 18 + y / 10, 0.25 + y / 400);
        A.player(ctx, px, groundY + y, { s: 1.05, helmet: true, pose: now < stumble ? 'stumble' : y < 0 ? 'jump' : this.ducking(now) ? 'duck' : 'run', t: dist / 9 });
        // 체력 게이지 (칸)
        A.rect(ctx, 8, 38, 176, 24, '#10131b'); A.frame(ctx, 8, 38, 176, 24, '#2b3345', 1);
        A.text(ctx, '체력', 16, 56, 12, '#fff', 'left');
        const cells = 10, lit = Math.floor(sta / 10);
        for (let i = 0; i < cells; i++) A.rect(ctx, 52 + i * 12, 44, 10, 12, i < lit ? (sta < JUMP_COST ? '#ff4d5e' : '#3ddc84') : '#3a4152');
        A.rect(ctx, 52 + 3 * 12 - 2, 40, 2, 20, '#ffffff');
        if (now < tired) A.label(ctx, '헉헉... 숨 고르는 중', W / 2, 204, 24, '#ff8a95');
        if (res && now < res.until) A.label(ctx, res.label, W / 2, 170, 24, res.ok ? '#ffd23f' : '#ff8a95');
        A.text(ctx, `넘은 장애물 ${cleared}개${best ? ` · 최고 ${best}개` : ''}`, W - 12, 56, 12, '#fff', 'right');
        A.scoreboard(ctx, this.board || '체력 단련 · 무한', [], this.scoreText ?? this.score(), level);
      },
    };
  }

  // ---------- 7. 블로킹 ----------
  function blocking(level, N = TOTAL, pro = false) {
    const travel = 950, bounceAt = 0.55, react = (430 + (level - 1) * 20) * (pro ? 0.8 : 1); // 레벨이 높을수록 반응 시간 여유
    const dirs = ['left', 'center', 'right'];
    const dirX = { left: W / 2 - 110, center: W / 2, right: W / 2 + 110 }, dirN = { left: -1, center: 0, right: 1 };
    let results = [], b = null, res = null, next = 0, pose = 'center', poseAt = 0;
    return {
      title: '블로킹 훈련', help: '원바운드 공이 튀는 방향으로! ← ↓ → 키 또는 화면 왼쪽/가운데/오른쪽 클릭',
      update(dt, now) {
        if ((!b || b.done) && results.length < N && now > next) {
          b = { dir: dirs[randInt(0, 2)], t0: now, fake: pro ? rand(-80, 80) : rand(-65, 65) };
          b.bounceT = b.t0 + travel * bounceAt; b.end = b.bounceT + react;
          pose = 'center';
        }
        if (b && !b.done && !b.bounced && now >= b.bounceT) { b.bounced = true; this.fx.dust(W / 2 + b.fake, 214, 12); }
        if (b && !b.done && now >= b.end) this.finish(now, false);
      },
      finish(now, success, early) {
        results.push({ ok: success, pts: success ? 10 : 0 });
        res = { ok: success, label: early ? '너무 빨랐다!' : success ? '블로킹 성공!' : '뒤로 빠졌다!', until: now + 700 };
        if (success) { this.fx.burst(dirX[pose], 236, '#ffd23f', 16, 0.12); this.fx.dust(dirX[pose], 270, 10); this.fx.pop('+10', dirX[pose], 170, '#ffd23f'); }
        b.done = true; b.doneAt = now;
        next = now + 750;
        if (results.length >= N) this.doneAt = now + 800;
      },
      press(dir, now) {
        if (!b || b.done) return;
        pose = dir; poseAt = now;
        if (now < b.bounceT) return this.finish(now, false, true);
        this.finish(now, dir === b.dir);
      },
      key(k, now) { const m = { ArrowLeft: 'left', ArrowDown: 'center', ArrowUp: 'center', ArrowRight: 'right' }; if (m[k]) this.press(m[k], now); },
      tap(x, y, now) { this.press(x < W / 3 ? 'left' : x > W * 2 / 3 ? 'right' : 'center', now); },
      results() { return results; },
      score() { return sum(results); },
      draw(ctx, now) {
        A.sky(ctx, '#4f9fe0', '#a8daf7', 100); A.stands(ctx, 28, 52); A.grass(ctx, 80, H - 80, 40);
        A.ellipse(ctx, W / 2, 112, 30, 9, DIRT);
        A.ellipse(ctx, W / 2, 304, 262, 112, DIRT);
        A.player(ctx, W / 2, 114, { facing: -1, s: 0.45, pose: b && !b.done && now - b.t0 < 200 ? 'throw' : 'stand', t: b ? Math.min(1, (now - b.t0) / 200) : 0 });
        // 방향 안내
        for (let y = 192; y < H; y += 16) { A.rect(ctx, W / 3 - 1, y, 2, 8, 'rgba(255,255,255,0.3)'); A.rect(ctx, W * 2 / 3 - 1, y, 2, 8, 'rgba(255,255,255,0.3)'); }
        A.text(ctx, '←', W / 6, 312, 12, 'rgba(255,255,255,0.75)'); A.text(ctx, '↓', W / 2, 314, 12, 'rgba(255,255,255,0.75)'); A.text(ctx, '→', W * 5 / 6, 312, 12, 'rgba(255,255,255,0.75)');
        // 공 위치
        let bx = null, by = null;
        if (b && !(b.done && now - b.doneAt > 250)) {
          const t = now - b.t0;
          if (now < b.bounceT) { const k = t / (travel * bounceAt); bx = W / 2 + b.fake * k; by = 118 + 96 * k; }
          else {
            const k = Math.min(1.3, (now - b.bounceT) / react);
            bx = W / 2 + b.fake + (dirX[b.dir] - W / 2 - b.fake) * k; by = 214 + 52 * k - Math.sin(Math.min(1, k) * Math.PI) * 34;
          }
          A.shadow(ctx, bx, Math.max(by + 8, 214), 8, 0.22);
        }
        // 포수
        const dk = Math.min(1, (now - poseAt) / 140);
        A.shadow(ctx, W / 2 + dirN[pose] * 40 * dk, 298, 44);
        A.catcher(ctx, W / 2, 298, dirN[pose], dk);
        if (bx !== null) A.ball(ctx, bx, by, 7 + Math.max(0, (by - 118) / 40), now / 40);
        if (b && now >= b.bounceT && now < b.bounceT + 200) A.label(ctx, '바운드!', W / 2 + b.fake, 196, 12, '#fff');
        if (res && now < res.until) A.label(ctx, res.label, W / 2, 150, 24, res.ok ? '#ffd23f' : '#ff8a95');
        A.scoreboard(ctx, this.board || '블로킹 훈련', pipsOf(results.map(r => r.ok), N), this.scoreText ?? this.score(), level);
      },
    };
  }

  const GAMES = { velo, control, batting, grounder, flyball, blocking, runner };

  // 미니게임 실행기. onDone(score) 호출. stop() 반환.
  // 장면은 240×160 도트 캔버스에 그린 뒤 화면 캔버스에 4배(논리 좌표 2배)로 키워서 보여준다.
  // opts.rounds: 몇 번 할지(기본 5), opts.board: 전광판 제목, opts.quick: 끝 카드 없이 바로 결과, opts.pro: 프로 모드(더 어려움) (개막전용)
  function run(type, canvas, level, onDone, opts) {
    opts = opts || {};
    const ctx = canvas.getContext('2d');
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    const scene = document.createElement('canvas'); scene.width = A.PW; scene.height = A.PH;
    const sctx = scene.getContext('2d');
    const g = GAMES[type](level, opts.rounds || TOTAL, !!opts.pro, opts);
    g.board = opts.board || null;
    const fx = A.createFx();
    g.fx = fx;
    if (opts.scoreText != null) g.scoreText = opts.scoreText; // 경기 중: 점수판에 미니게임 점수 대신 경기 스코어(예: 2:1)
    if (opts.pro) { const pop = fx.pop; fx.pop = (t, ...a) => (/^[+-]\d/.test(String(t)) ? null : pop(t, ...a)); } // 경기 중엔 +10 같은 점수 표시 안 함
    let raf = null, last = performance.now(), ended = false;
    function toLocal(ev) {
      const r = canvas.getBoundingClientRect();
      return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H };
    }
    const keyName = ev => (ev.key.length === 1 ? ev.key.toLowerCase() : ev.key);
    const onKey = ev => {
      if ([' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key)) ev.preventDefault();
      if (ev.repeat) return;
      const now = performance.now();
      if (g.input) { g.input.keys[keyName(ev)] = true; g.input.pointer = null; }
      if ((ev.key === ' ' || ev.key === 'Enter') && g.action) g.action(now);
      if (g.key) g.key(ev.key, now, ev.code);
    };
    const onKeyUp = ev => { if (g.input) g.input.keys[keyName(ev)] = false; };
    const onDown = ev => {
      ev.preventDefault();
      const now = performance.now(), p = toLocal(ev);
      if (g.tap) g.tap(p.x, p.y, now);
      else if (g.action) g.action(now);
      if (g.input) g.input.pointer = p;
    };
    const onMove = ev => { if (g.input && (ev.pointerType === 'mouse' || ev.buttons)) g.input.pointer = toLocal(ev); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);

    function cleanup() {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
    }
    function render(now, dt, extra) {
      A.begin();
      g.draw(sctx, now);
      if (dt !== null) fx.draw(sctx, dt);
      if (extra) extra();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(scene, 0, 0, W, H);
      A.flush(ctx);
    }
    function finalCard(score, k) {
      A.rect(sctx, 0, 0, W, H, `rgba(10,12,18,${0.55 * k})`);
      if (k < 1) return;
      A.rect(sctx, W / 2 - 124, H / 2 - 56, 248, 112, A.INK);
      A.rect(sctx, W / 2 - 120, H / 2 - 52, 240, 104, '#10131b');
      A.frame(sctx, W / 2 - 116, H / 2 - 48, 232, 96, A.RED, 1);
      A.text(sctx, '훈련 종료', W / 2, H / 2 - 18, 12, '#9aa3b5', 'center');
      A.label(sctx, `${score}`, W / 2 - 20, H / 2 + 26, 36, '#ffd23f');
      A.text(sctx, '/ 50점', W / 2 + 50, H / 2 + 26, 12, '#fff', 'center');
    }
    function frame(now) {
      const dt = Math.min(50, now - last); last = now;
      g.update(dt, now);
      render(now, dt);
      if (g.doneAt && now >= g.doneAt && !ended) {
        ended = true; g.done = true; cleanup();
        const score = Math.round(Math.max(0, Math.min(50, g.score())) * 10) / 10;
        if (opts.quick) { setTimeout(() => onDone(score, g.results(), g.cleared ? g.cleared() : null), 250); return; }
        const t0 = performance.now();
        const fade = t => { const k = Math.min(1, (t - t0) / 250); render(t, null, () => finalCard(score, k)); if (k < 1) requestAnimationFrame(fade); };
        requestAnimationFrame(fade);
        setTimeout(() => onDone(score, g.results(), g.cleared ? g.cleared() : null), 900);
        return;
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { title: g.title, help: g.help, stop() { ended = true; cleanup(); } };
  }

  // 시작 전 화면에 보여 줄 규칙 (조작 · 점수)
  const RULES = {
    velo: ['게이지가 오르내려요. 맨 위(MAX)에 가까울 때 스페이스바 또는 클릭으로 던져요.', '게이지가 갑자기 빨라지거나 멈칫해요. 끝까지 보고 던지세요!', '게이지 높이만큼 점수를 받아요. (1구 최대 10점)'],
    control: ['조준점이 스트라이크존 위를 움직여요. 빛나는 목표 칸에 들어왔을 때 스페이스바 또는 클릭!', '공 하나당 5초 안에 던져야 해요. 시간이 지나면 볼(0점)!', '목표 칸 10점 · 바로 옆 칸 5점 · 다른 스트라이크 2.5점 · 볼 0점'],
    batting: ['공이 홈플레이트에 닿는 순간 스페이스바 또는 클릭으로 스윙해요.', '직구, 체인지업(늦게 들어옴), 커브(마지막에 뚝 떨어짐)가 섞여 와요.', '홈런 10점 · 안타 5점 · 헛스윙/루킹 0점', '파울은 0점이지만 기회를 한 번 더 줘요.'],
    grounder: ['공이 튀어나온 구멍의 키(Q W E / A S D / Z X C)를 누르거나 그 구멍을 클릭해요.', '빨리 잡으면 10점 · 늦게 잡으면 7점 · 놓치거나 다른 키 0점'],
    flyball: ['← → 키 또는 마우스로 글러브를 움직여 떨어지는 야구공을 받아요.', '야구공 10점 · 캔이나 새똥을 받으면 -5점'],
    runner: ['땅에 있는 장애물은 ↑ 또는 스페이스바로 점프해요. (화면 위쪽 터치)', '머리 높이로 날아오는 공은 ↓를 누르고 있으면 숙여서 피해요. (화면 아래쪽 터치)', '점프할 때마다 체력이 줄어요. 숙이기는 체력이 들지 않아요.', '한 번 걸려 넘어질 때까지 계속 달려요! 갈수록 빨라져요.', '장애물 하나에 5점 (10개면 50점 만점) · 최고 기록에 도전!'],
    blocking: ['원바운드 공이 튀는 방향으로 ← ↓ → 키 또는 화면 왼쪽·가운데·오른쪽을 클릭해요.', '바운드되기 전에 누르면 실패예요. 막으면 10점'],
  };
  function info(type) { const g = GAMES[type](1); return { title: g.title, help: g.help, rules: RULES[type] || [g.help] }; }

  root.Minigames = { run, info, W, H };
})(this);
