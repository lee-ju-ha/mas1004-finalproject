// 훈련 미니게임. 모두 5번 하고, 1번에 10점씩 총 50점 만점 점수를 돌려준다.
// 조작: 스페이스바/클릭(탭) = 액션, 방향키 또는 마우스 이동 = 이동
// 그림은 js/art.js(GameArt)의 공통 배경·캐릭터·효과를 쓴다.
(function (root) {
  const A = root.GameArt;
  const W = 480, H = 320, TOTAL = 5;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function randInt(a, b) { return Math.floor(rand(a, b + 1)); }
  const pipsOf = res => Array.from({ length: TOTAL }, (_, i) => (i < res.length ? res[i] : null));
  const sum = res => res.reduce((a, r) => a + r.pts, 0);

  // ---------- 1. 구속: 파워 게이지 ----------
  function velo(level) {
    const speed = 1.4 - level * 0.07; // 초당 왕복 정도
    let phase = 0, results = [], flash = null, best = 0;
    const kmhOf = v => Math.round(118 + v * 0.27 + level * 1.5);
    return {
      title: '구속 훈련', help: '게이지가 맨 위(MAX)에 왔을 때 스페이스바 또는 클릭!',
      update(dt, now) {
        if (flash && now > flash.until) flash = null;
        if (!flash) phase += dt / 1000 * speed;
        if (flash && !flash.hit && now - flash.start > 330) {
          flash.hit = true;
          this.fx.burst(418, 196, '#ffffff', 10, 0.1);
          this.fx.pop(`+${flash.pts}`, 418, 160, flash.pts >= 9 ? '#ffd23f' : '#fff');
        }
      },
      value() { const p = phase % 2; return (1 - Math.abs(p - 1)) * 100; },
      action(now) {
        if (flash || this.done) return;
        const v = this.value(), pts = Math.round(v) / 10, kmh = kmhOf(v);
        results.push({ ok: pts >= 7, pts }); best = Math.max(best, kmh);
        flash = { until: now + 950, kmh, v, pts, start: now };
        if (results.length >= TOTAL) this.doneAt = now + 950;
      },
      score() { return sum(results); },
      draw(ctx, now) {
        A.sky(ctx); A.clouds(ctx, now, 44);
        A.stands(ctx, 30, 62);
        A.grass(ctx, 104, H - 104, 36);
        // 마운드
        ctx.fillStyle = '#c98d52'; ctx.beginPath(); ctx.ellipse(150, 262, 90, 20, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(138, 258, 24, 4);
        // 과녁 그물
        ctx.fillStyle = '#2b3345'; ctx.fillRect(398, 150, 4, 112); ctx.fillRect(438, 150, 4, 112);
        ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(402, 152, 36, 90);
        ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1;
        for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(402 + i * 7, 152); ctx.lineTo(402 + i * 7, 242); ctx.stroke(); }
        for (let i = 0; i < 13; i++) { ctx.beginPath(); ctx.moveTo(402, 152 + i * 7.5); ctx.lineTo(438, 152 + i * 7.5); ctx.stroke(); }
        ctx.strokeStyle = A.RED; ctx.lineWidth = 3; ctx.strokeRect(408, 175, 24, 40);
        A.shadow(ctx, 420, 264, 30);
        // 투수
        const k = flash ? Math.min(1, (now - flash.start) / 260) : 0;
        A.shadow(ctx, 150, 262, 24);
        A.player(ctx, 150, 262, { pose: flash ? 'throw' : 'stand', t: k, s: 1.25 });
        // 공
        if (flash && now - flash.start < 330) {
          const t = (now - flash.start) / 330, x = 172 + t * 246, y = 186 + t * 10 - Math.sin(t * Math.PI) * 8;
          A.trail(ctx, [0.75, 0.5, 0.25].map(d => ({ x: x - d * 40, y: y - d * 3 })), 5);
          A.ball(ctx, x, y, 6, now / 40);
        }
        // 게이지
        const gx = 22, gy = 56, gh = 210, gw = 26;
        A.rr(ctx, gx - 5, gy - 18, gw + 10, gh + 26, 8); ctx.fillStyle = 'rgba(16,19,27,0.85)'; ctx.fill();
        A.text(ctx, 'MAX', gx + gw / 2, gy - 5, 9, '#ffd23f', 'center', 800);
        const v = flash ? flash.v : this.value(), fillH = gh * v / 100;
        const grd = ctx.createLinearGradient(0, gy + gh, 0, gy);
        grd.addColorStop(0, '#2ecc71'); grd.addColorStop(0.65, '#ffd23f'); grd.addColorStop(1, '#ff3b4f');
        ctx.fillStyle = '#262c3a'; ctx.fillRect(gx, gy, gw, gh);
        ctx.fillStyle = grd; ctx.fillRect(gx, gy + gh - fillH, gw, fillH);
        ctx.fillStyle = `rgba(255,59,79,${0.25 + 0.2 * Math.sin(now / 120)})`; ctx.fillRect(gx, gy, gw, gh * 0.1);
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        for (let i = 1; i < 10; i++) { ctx.beginPath(); ctx.moveTo(gx, gy + gh * i / 10); ctx.lineTo(gx + 6, gy + gh * i / 10); ctx.stroke(); }
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(gx + gw + 2, gy + gh - fillH); ctx.lineTo(gx + gw + 10, gy + gh - fillH - 6); ctx.lineTo(gx + gw + 10, gy + gh - fillH + 6); ctx.fill();
        // 스피드건 전광판
        A.rr(ctx, 290, 40, 170, 58, 8); ctx.fillStyle = '#0c0f16'; ctx.fill();
        ctx.strokeStyle = '#2b3345'; ctx.lineWidth = 2; ctx.stroke();
        A.text(ctx, 'SPEED', 302, 56, 10, '#9aa3b5', 'left', 800);
        A.text(ctx, best ? `BEST ${best}` : '', 450, 56, 10, '#9aa3b5', 'right', 800);
        ctx.font = '700 30px "Courier New", monospace'; ctx.textAlign = 'right';
        ctx.fillStyle = flash && flash.v >= 90 ? '#ff4d5e' : '#ffd23f';
        ctx.fillText(flash ? String(flash.kmh) : '---', 420, 89);
        A.text(ctx, 'km/h', 450, 89, 11, '#9aa3b5', 'right', 700);
        A.scoreboard(ctx, '구속 훈련', pipsOf(results.map(r => r.ok)), this.score(), level);
      },
    };
  }

  // ---------- 2. 제구: 스트라이크존 목표 칸 ----------
  function control(level) {
    const sf = 1.05 - level * 0.05;
    const zx = 186, zy = 78, zw = 108, zh = 150, cw = zw / 3, ch = zh / 3;
    let results = [], target = randInt(0, 8), t = 0, mark = null;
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
        if (mark && now > mark.until) { mark = null; target = randInt(0, 8); }
        if (!mark) t += dt / 1000;
      },
      action(now) {
        if (mark || this.done) return;
        const p = this.pos();
        const col = Math.floor((p.x - zx) / cw), row = Math.floor((p.y - zy) / ch);
        const inZone = col >= 0 && col < 3 && row >= 0 && row < 3;
        const tc = target % 3, tr = Math.floor(target / 3);
        let pts = 0, label = '볼!';
        if (inZone && col === tc && row === tr) { pts = 10; label = '정확히 꽂혔다!'; }
        else if (inZone && Math.abs(col - tc) <= 1 && Math.abs(row - tr) <= 1) { pts = 5; label = '아깝다! 스트라이크'; }
        else if (inZone) { pts = 2.5; label = '스트라이크'; }
        results.push({ ok: pts >= 5, pts });
        mark = { x: p.x, y: p.y, label, pts, t0: now, until: now + 900 };
        if (results.length >= TOTAL) this.doneAt = now + 900;
      },
      score() { return sum(results); },
      draw(ctx, now) {
        A.sky(ctx, '#4f9fe0', '#a8daf7', 120); A.stands(ctx, 30, 58); A.grass(ctx, 100, H - 100, 40);
        // 홈 주변 흙
        ctx.fillStyle = '#c98d52'; ctx.beginPath(); ctx.ellipse(W / 2, 300, 200, 70, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(W / 2 - 22, 282); ctx.lineTo(W / 2 + 22, 282); ctx.lineTo(W / 2 + 22, 290); ctx.lineTo(W / 2, 300); ctx.lineTo(W / 2 - 22, 290); ctx.fill();
        // 포수 (존 뒤)
        A.catcher(ctx, W / 2, 292, 0, 0);
        // 스트라이크 존
        ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(zx, zy, zw, zh);
        const tc = target % 3, tr = Math.floor(target / 3), pulse = 0.45 + 0.25 * Math.sin(now / 140);
        ctx.fillStyle = `rgba(255,210,63,${pulse})`; ctx.fillRect(zx + tc * cw, zy + tr * ch, cw, ch);
        ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.strokeRect(zx + tc * cw + 1, zy + tr * ch + 1, cw - 2, ch - 2);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.strokeRect(zx, zy, zw, zh);
        ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        for (let i = 1; i < 3; i++) {
          ctx.beginPath(); ctx.moveTo(zx + i * cw, zy); ctx.lineTo(zx + i * cw, zy + zh); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(zx, zy + i * ch); ctx.lineTo(zx + zw, zy + i * ch); ctx.stroke();
        }
        if (mark) {
          const k = Math.min(1, (now - mark.t0) / 260);
          const x = W / 2 + (mark.x - W / 2) * k, y = 340 + (mark.y - 340) * k;
          if (k < 1) A.trail(ctx, [0.6, 0.4, 0.2].map(d => ({ x: W / 2 + (mark.x - W / 2) * Math.max(0, k - d * 0.3), y: 340 + (mark.y - 340) * Math.max(0, k - d * 0.3) })), 8);
          A.ball(ctx, x, y, 16 - 8 * k, now / 50);
          if (k >= 1) A.label(ctx, mark.label, W / 2, 56, 18, mark.pts >= 10 ? '#ffd23f' : '#fff');
        } else {
          const p = this.pos();
          ctx.strokeStyle = 'rgba(255,59,79,0.35)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = '#ff3b4f'; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(p.x - 20, p.y); ctx.lineTo(p.x - 6, p.y); ctx.moveTo(p.x + 6, p.y); ctx.lineTo(p.x + 20, p.y);
          ctx.moveTo(p.x, p.y - 20); ctx.lineTo(p.x, p.y - 6); ctx.moveTo(p.x, p.y + 6); ctx.lineTo(p.x, p.y + 20); ctx.stroke();
        }
        A.scoreboard(ctx, '제구 훈련', pipsOf(results.map(r => r.ok)), this.score(), level);
      },
    };
  }

  // ---------- 3. 타격: 타이밍 스윙 ----------
  function batting(level) {
    const perfectW = 45 + level * 4, goodW = 100 + level * 6;
    const y0 = 128, y1 = 270;
    let results = [], pitch = null, res = null, swingAt = null, hitBall = null;
    function newPitch(now) { const d = rand(650, 1000); pitch = { r: now + rand(500, 1100), d, swung: false }; pitch.ideal = pitch.r + d; }
    return {
      title: '타격 훈련', help: '공이 홈플레이트에 닿는 순간 스페이스바 또는 클릭으로 스윙!',
      update(dt, now) {
        if (!pitch && !res && results.length < TOTAL) newPitch(now);
        if (res && now > res.until) { res = null; if (results.length >= TOTAL && !this.doneAt) this.doneAt = now; }
        if (pitch && !pitch.swung && now > pitch.ideal + goodW + 120) this.judge(now, null);
      },
      judge(now, diff) {
        let label, pts = 0, kind = 'miss';
        if (diff === null) { label = '스트라이크! (루킹)'; }
        else if (Math.abs(diff) <= perfectW) { label = '홈런!!'; pts = 10; kind = 'hr'; }
        else if (Math.abs(diff) <= goodW) { label = '안타!'; pts = 5; kind = 'hit'; }
        else if (Math.abs(diff) <= 220) { label = diff < 0 ? '파울 (빨랐다)' : '파울 (늦었다)'; kind = 'foul'; }
        else { label = '헛스윙!'; }
        results.push({ ok: pts > 0, pts });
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
      score() { return sum(results); },
      draw(ctx, now) {
        A.sky(ctx, '#4f9fe0', '#a8daf7', 110); A.clouds(ctx, now, 40); A.stands(ctx, 26, 54);
        A.grass(ctx, 92, H - 92, 34);
        // 내야 흙 (원근)
        ctx.fillStyle = '#c98d52';
        ctx.beginPath(); ctx.moveTo(W / 2, 104); ctx.lineTo(W / 2 + 230, 250); ctx.lineTo(W / 2 + 240, H); ctx.lineTo(W / 2 - 240, H); ctx.lineTo(W / 2 - 230, 250); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#3f9a55'; ctx.beginPath(); ctx.moveTo(W / 2, 140); ctx.lineTo(W / 2 + 120, 210); ctx.lineTo(W / 2, 250); ctx.lineTo(W / 2 - 120, 210); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#c98d52'; ctx.beginPath(); ctx.ellipse(W / 2, 134, 26, 8, 0, 0, Math.PI * 2); ctx.fill();
        // 투수
        A.player(ctx, W / 2, 134, { facing: -1, s: 0.5, dark: true, pose: pitch && now >= pitch.r - 250 && now < pitch.r + 100 ? 'throw' : 'stand', t: pitch ? Math.max(0, Math.min(1, (now - pitch.r + 250) / 300)) : 0 });
        // 홈플레이트 + 타석
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
        ctx.strokeRect(W / 2 + 34, y1 - 22, 46, 50); ctx.strokeRect(W / 2 - 80, y1 - 22, 46, 50);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(W / 2 - 18, y1); ctx.lineTo(W / 2 + 18, y1); ctx.lineTo(W / 2 + 18, y1 + 8); ctx.lineTo(W / 2, y1 + 18); ctx.lineTo(W / 2 - 18, y1 + 8); ctx.fill();
        // 공
        if (pitch && now >= pitch.r) {
          const t = (now - pitch.r) / pitch.d, e = t * t, y = y0 + (y1 - 8 - y0) * e;
          A.shadow(ctx, W / 2, y0 + 6 + (y1 + 4 - y0 - 6) * t, 3 + t * 6, 0.18);
          A.ball(ctx, W / 2, y, 3 + e * 7, now / 30);
        }
        if (hitBall && now - hitBall.t0 < 900) {
          const t = (now - hitBall.t0) / 900, x = W / 2 + hitBall.dx * t, y = y1 - 10 - (hitBall.kind === 'hr' ? 260 : 160) * Math.sin(t * Math.PI * (hitBall.kind === 'hr' ? 0.5 : 0.8));
          A.ball(ctx, x, y, 9 - t * 6, now / 20);
        }
        // 타자 (빨간 헬멧) + 배트
        const sw = swingAt ? Math.min(1, (now - swingAt) / 160) : 0, after = swingAt && now - swingAt < 500;
        const bx = W / 2 + 92, by = y1 + 34;
        A.shadow(ctx, bx, by, 26);
        A.player(ctx, bx, by, { facing: -1, s: 1.3, helmet: true, pose: 'stand' });
        ctx.save(); ctx.translate(bx - 6, by - 60);
        ctx.rotate(after ? -0.6 - sw * 2.6 : -0.6 + Math.sin(now / 300) * 0.05);
        const bg2 = ctx.createLinearGradient(0, 0, 0, -78); bg2.addColorStop(0, '#6b3e1c'); bg2.addColorStop(0.25, '#c58b4c'); bg2.addColorStop(1, '#e3b47a');
        ctx.fillStyle = bg2; ctx.beginPath(); ctx.moveTo(-2.5, 0); ctx.lineTo(2.5, 0); ctx.lineTo(5, -78); ctx.quadraticCurveTo(0, -84, -5, -78); ctx.closePath(); ctx.fill();
        ctx.restore();
        if (res) A.label(ctx, res.label, W / 2, 70, res.kind === 'hr' ? 34 : 24, res.kind === 'hr' ? '#ffd23f' : res.kind === 'hit' ? '#fff' : '#ff8a95');
        A.scoreboard(ctx, '타격 훈련', pipsOf(results.map(r => r.ok)), this.score(), level);
      },
    };
  }

  // ---------- 공통: 이동 입력 ----------
  function mover() { return { keys: {}, pointer: null }; }

  // ---------- 4. 땅볼 처리: 두더지잡기 ----------
  // 3x3 구멍에서 공이 튀어 오르면 해당 키(Q W E / A S D / Z X C)를 눌러 잡는다.
  function grounder(level) {
    const show = 1150 - level * 45;
    const CODES = ['KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyX', 'KeyC'];
    const NUM = ['Numpad7', 'Numpad8', 'Numpad9', 'Numpad4', 'Numpad5', 'Numpad6', 'Numpad1', 'Numpad2', 'Numpad3'];
    const LABEL = ['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C'];
    const cx = i => 150 + (i % 3) * 90, cy = i => 100 + Math.floor(i / 3) * 75;
    let results = [], cur = null, next = 0, res = null, snap = null, last = -1;
    return {
      title: '땅볼 처리 훈련', help: '공이 튀어나온 자리의 키(Q W E / A S D / Z X C)를 빨리 눌러 잡으세요! 클릭해도 돼요.',
      update(dt, now) {
        if (!cur && results.length < TOTAL && now > next) {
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
          const quick = now - c.t0 < show * 0.45;
          pts = quick ? 10 : 7;
          res = { ok: true, label: quick ? '빠른 캐치!' : '잡았다!', until: now + 650 };
          this.fx.burst(cx(hole), cy(hole) - 8, '#ffd23f', 14, 0.11);
          this.fx.pop(`+${pts}`, cx(hole), cy(hole) - 30, quick ? '#ffd23f' : '#fff');
        }
        results.push({ ok: pts > 0, pts });
        snap = { hole: hole === null ? c.hole : hole, ok: pts > 0, until: now + 380 };
        next = now + 650;
        if (results.length >= TOTAL) this.doneAt = now + 700;
      },
      press(hole, now) { if (cur && now >= cur.t0) this.judge(now, hole); },
      key(k, now, code) { let i = CODES.indexOf(code); if (i < 0) i = NUM.indexOf(code); if (i >= 0) this.press(i, now); },
      tap(x, y, now) {
        for (let i = 0; i < 9; i++) if (Math.hypot(x - cx(i), y - cy(i)) < 34) return this.press(i, now);
      },
      score() { return sum(results); },
      draw(ctx, now) {
        A.grass(ctx, 0, H, 30);
        // 내야 흙과 베이스 라인
        ctx.fillStyle = '#c98d52'; ctx.beginPath(); ctx.ellipse(W / 2, 182, 222, 158, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(W / 2, 182, 222, 158, 0, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 9; i++) {
          const x = cx(i), y = cy(i);
          // 구멍
          ctx.fillStyle = '#8a5a30'; ctx.beginPath(); ctx.ellipse(x, y + 10, 31, 12, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#4a2c14'; ctx.beginPath(); ctx.ellipse(x, y + 11, 25, 8, 0, 0, Math.PI * 2); ctx.fill();
          if (snap && snap.hole === i && now < snap.until) {
            ctx.strokeStyle = snap.ok ? '#ffd23f' : '#ff4d5e'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.ellipse(x, y + 10, 34, 14, 0, 0, Math.PI * 2); ctx.stroke();
            if (snap.ok) A.glove(ctx, x, y - 4, 1.1, -0.2);
          }
          // 공
          if (cur && cur.hole === i && now >= cur.t0) {
            const e = now - cur.t0, k = Math.min(1, e / 140), left = Math.max(0, 1 - e / show);
            ctx.save(); ctx.beginPath(); ctx.rect(x - 40, y - 60, 80, 71); ctx.clip();
            A.ball(ctx, x, y + 10 - 22 * k + Math.sin(e / 70) * 1.5, 11, e / 120);
            ctx.restore();
            ctx.strokeStyle = left < 0.35 ? '#ff4d5e' : '#ffd23f'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(x, y - 12, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); ctx.stroke();
          }
          // 키캡
          A.rr(ctx, x - 11, y + 24, 22, 20, 4); ctx.fillStyle = '#f4f1ea'; ctx.fill();
          ctx.fillStyle = '#c9c2b4'; ctx.fillRect(x - 11, y + 40, 22, 4);
          A.text(ctx, LABEL[i], x, y + 39, 13, '#1b1f2a', 'center', 900);
        }
        if (res && now < res.until) A.label(ctx, res.label, W / 2, 300, 20, res.ok ? '#ffd23f' : '#ff8a95');
        A.scoreboard(ctx, '땅볼 처리 훈련', pipsOf(results.map(r => r.ok)), this.score(), level);
      },
    };
  }

  // ---------- 5. 뜬공 처리: 야구공만 골라 받기 ----------
  // 위에서 야구공, 캔, 새똥이 떨어진다. ← → 키로 글러브를 움직여 야구공만 받는다.
  function flyball(level) {
    const BALLS = 5, gloveY = 236, gloveW = 56 + level * 3, keySpeed = 0.42 + level * 0.01;
    const fall = 0.12 + 0.004 * (10 - level); // px/ms
    const queue = [];
    for (let i = 0; i < BALLS; i++) queue.push('ball');
    for (let i = 0; i < 7; i++) queue.push(i % 2 ? 'can' : 'poop');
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
          next = now + rand(650, 1000) - level * 15;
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
      score() { return Math.max(0, sum(results) - junk * 5); },
      draw(ctx, now) {
        A.sky(ctx, '#4fa8ea', '#cdeefe'); A.clouds(ctx, now, 70);
        A.stands(ctx, 196, 40);
        A.grass(ctx, 236, H - 236, 36);
        for (const it of items) {
          if (it.bird !== null && now - it.bird < 700) {
            const bt = (now - it.bird) / 700, bx = it.x - 30 + bt * 60, flap = Math.sin(now / 60) * 5;
            ctx.strokeStyle = '#2b3345'; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.moveTo(bx - 12, 48 + flap); ctx.quadraticCurveTo(bx - 6, 42, bx, 50); ctx.quadraticCurveTo(bx + 6, 42, bx + 12, 48 + flap); ctx.stroke();
          }
          if (it.kind === 'ball') A.ball(ctx, it.x, it.y, 9, it.spin + it.y / 30);
          else if (it.kind === 'can') {
            ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.spin + it.y / 40);
            ctx.fillStyle = '#c8102e'; A.rr(ctx, -7, -12, 14, 24, 3); ctx.fill();
            ctx.fillStyle = '#d7dde5'; ctx.fillRect(-7, -12, 14, 4); ctx.fillRect(-7, 8, 14, 4);
            ctx.fillStyle = '#fff'; ctx.fillRect(-5, -3, 10, 3);
            ctx.restore();
          } else {
            ctx.fillStyle = '#f3f3ee'; ctx.beginPath(); ctx.moveTo(it.x, it.y - 12); ctx.quadraticCurveTo(it.x + 9, it.y + 2, it.x, it.y + 6); ctx.quadraticCurveTo(it.x - 9, it.y + 2, it.x, it.y - 12); ctx.fill();
            ctx.fillStyle = '#8f9a7a'; ctx.beginPath(); ctx.arc(it.x + 1, it.y + 1, 3, 0, Math.PI * 2); ctx.fill();
          }
        }
        // 외야수 + 글러브
        A.shadow(ctx, glove, 314, 22);
        A.player(ctx, glove, 316, { facing, s: 0.85, pose: Math.abs(step % 6.28) > 0.01 && (input.keys.ArrowLeft || input.keys.ArrowRight || input.keys.a || input.keys.d || input.pointer) ? 'run' : 'stand', t: step });
        A.glove(ctx, glove, gloveY, gloveW / 46, 0);
        if (res && now < res.until) A.label(ctx, res.label, W / 2, 150, 24, res.ok ? '#ffd23f' : '#ff8a95');
        A.scoreboard(ctx, `뜬공 처리 · 방해물 ${junk}`, pipsOf(results.map(r => r.ok)), this.score(), level);
      },
    };
  }

  // ---------- 6. 체력 단련: 장애물 러너 ----------
  // 선수가 계속 달리고, 다가오는 장애물을 스페이스바(↑, 클릭)로 뛰어넘는다. 점프마다 체력이 줄어든다.
  function runner(level) {
    const groundY = 264, px = 96, speed = 0.34 - level * 0.012, gravity = 0.003, jumpV = -0.7;
    const JUMP_COST = 30, RECOVER = 0.012 + level * 0.001;
    const KINDS = [{ name: '허들', w: 18, h: 34 }, { name: '베이스', w: 30, h: 14 }, { name: '타이어', w: 26, h: 26 }];
    let y = 0, vy = 0, sta = 100, tired = 0, obs = [], spawned = 0, next = 0, results = [], res = null, dist = 0, stumble = 0, airborne = false;
    return {
      title: '체력 단련', help: '장애물이 오면 스페이스바(또는 ↑, 클릭)로 점프! 점프할 때마다 체력이 줄어드니 타이밍을 맞춰서 뛰세요.',
      action(now) {
        if (y !== 0 || this.done) return;
        if (sta < JUMP_COST) { tired = now + 500; return; }
        sta -= JUMP_COST; vy = jumpV; airborne = true;
        this.fx.dust(px, groundY, 6);
      },
      key(k, now) { if (k === 'ArrowUp') this.action(now); },
      update(dt, now) {
        dist += speed * dt;
        sta = Math.min(100, sta + RECOVER * dt);
        if (y < 0 || vy < 0) { vy += gravity * dt; y += vy * dt; if (y >= 0) { y = 0; vy = 0; } }
        if (airborne && y === 0) { airborne = false; this.fx.dust(px, groundY, 8); }
        if (spawned < TOTAL && now > next) {
          const k = KINDS[randInt(0, KINDS.length - 1)];
          obs.push({ ...k, x: W + 20 }); spawned++;
          next = now + rand(1300, 1900);
        }
        for (const o of obs) {
          o.x -= speed * dt;
          if (!o.done) {
            const overlap = o.x < px + 12 && o.x + o.w > px - 12;
            if (overlap && -y < o.h - 2) {
              o.done = true; results.push({ ok: false, pts: 0 }); stumble = now + 500;
              res = { ok: false, label: '걸려 넘어졌다!', until: now + 600 }; this.fx.dust(px + 10, groundY, 14);
            } else if (o.x + o.w < px - 12) {
              o.done = true; results.push({ ok: true, pts: 10 });
              res = { ok: true, label: '넘었다!', until: now + 500 }; this.fx.pop('+10', px + 30, groundY - 90, '#ffd23f');
            }
          }
        }
        obs = obs.filter(o => o.x > -60);
        if (!this.doneAt && spawned >= TOTAL && obs.every(o => o.done)) this.doneAt = now + 600;
      },
      score() { return sum(results); },
      draw(ctx, now) {
        A.sky(ctx); A.clouds(ctx, now + dist * 8, 56);
        A.stands(ctx, 76, 64, dist);
        A.grass(ctx, 152, groundY - 152, 40, dist);
        A.dirt(ctx, 0, groundY, W, H - groundY);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, groundY + 1); ctx.lineTo(W, groundY + 1); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2;
        for (let x = -(dist % 70); x < W; x += 70) { ctx.beginPath(); ctx.moveTo(x, groundY + 28); ctx.lineTo(x + 30, groundY + 28); ctx.stroke(); }
        for (const o of obs) {
          const top = groundY - o.h;
          A.shadow(ctx, o.x + o.w / 2, groundY + 2, o.w * 0.7);
          if (o.name === '허들') {
            ctx.fillStyle = '#e8ebf1'; ctx.fillRect(o.x + 2, top + 6, 3, o.h - 6); ctx.fillRect(o.x + o.w - 5, top + 6, 3, o.h - 6);
            ctx.fillStyle = A.RED; A.rr(ctx, o.x - 2, top, o.w + 4, 8, 2); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.fillRect(o.x + 4, top + 2, 4, 4); ctx.fillRect(o.x + 12, top + 2, 4, 4);
          } else if (o.name === '베이스') {
            ctx.fillStyle = '#c9cfd8'; ctx.fillRect(o.x, top + 4, o.w, o.h - 4);
            ctx.fillStyle = '#fafafa'; A.rr(ctx, o.x, top, o.w, o.h - 3, 3); ctx.fill();
          } else {
            const cx2 = o.x + o.w / 2, cy2 = top + o.h / 2;
            ctx.fillStyle = '#20242e'; ctx.beginPath(); ctx.arc(cx2, cy2, o.h / 2, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#3a4152'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx2, cy2, o.h / 2 - 3, 0, Math.PI * 2); ctx.stroke();
            ctx.fillStyle = '#9aa3b5'; ctx.beginPath(); ctx.arc(cx2, cy2, o.h / 5, 0, Math.PI * 2); ctx.fill();
          }
        }
        A.shadow(ctx, px, groundY + 2, 18 + y / 10, 0.25 + y / 400);
        A.player(ctx, px, groundY + y, { s: 1.05, helmet: true, pose: now < stumble ? 'stumble' : y < 0 ? 'jump' : 'run', t: dist / 9 });
        // 체력 게이지
        A.rr(ctx, 10, 38, 170, 22, 6); ctx.fillStyle = 'rgba(16,19,27,0.8)'; ctx.fill();
        A.text(ctx, '체력', 20, 54, 12, '#fff', 'left', 800);
        A.rr(ctx, 52, 44, 120, 10, 5); ctx.fillStyle = '#3a4152'; ctx.fill();
        if (sta > 1) { A.rr(ctx, 52, 44, 120 * sta / 100, 10, 5); ctx.fillStyle = sta < JUMP_COST ? '#ff4d5e' : '#3ddc84'; ctx.fill(); }
        ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(52 + 120 * JUMP_COST / 100, 42, 1.5, 14);
        if (now < tired) A.label(ctx, '헉헉... 숨 고르는 중', W / 2, 200, 18, '#ff8a95');
        if (res && now < res.until) A.label(ctx, res.label, W / 2, 170, 22, res.ok ? '#ffd23f' : '#ff8a95');
        A.scoreboard(ctx, '체력 단련', pipsOf(results.map(r => r.ok)), this.score(), level);
      },
    };
  }

  // ---------- 7. 블로킹 ----------
  function blocking(level) {
    const travel = 1100, bounceAt = 0.55, react = 620 - level * 25;
    const dirs = ['left', 'center', 'right'];
    const dirX = { left: W / 2 - 110, center: W / 2, right: W / 2 + 110 }, dirN = { left: -1, center: 0, right: 1 };
    let results = [], b = null, res = null, next = 0, pose = 'center', poseAt = 0;
    return {
      title: '블로킹 훈련', help: '원바운드 공이 튀는 방향으로! ← ↓ → 키 또는 화면 왼쪽/가운데/오른쪽 클릭',
      update(dt, now) {
        if ((!b || b.done) && results.length < TOTAL && now > next) {
          b = { dir: dirs[randInt(0, 2)], t0: now, fake: rand(-40, 40) };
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
        next = now + 900;
        if (results.length >= TOTAL) this.doneAt = now + 800;
      },
      press(dir, now) {
        if (!b || b.done) return;
        pose = dir; poseAt = now;
        if (now < b.bounceT) return this.finish(now, false, true);
        this.finish(now, dir === b.dir);
      },
      key(k, now) { const m = { ArrowLeft: 'left', ArrowDown: 'center', ArrowUp: 'center', ArrowRight: 'right' }; if (m[k]) this.press(m[k], now); },
      tap(x, y, now) { this.press(x < W / 3 ? 'left' : x > W * 2 / 3 ? 'right' : 'center', now); },
      score() { return sum(results); },
      draw(ctx, now) {
        A.sky(ctx, '#4f9fe0', '#a8daf7', 100); A.stands(ctx, 28, 52); A.grass(ctx, 92, H - 92, 40);
        ctx.fillStyle = '#c98d52'; ctx.beginPath(); ctx.ellipse(W / 2, 112, 30, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(W / 2, 300, 260, 110, 0, 0, Math.PI * 2); ctx.fill();
        A.player(ctx, W / 2, 112, { facing: -1, s: 0.45, pose: b && !b.done && now - b.t0 < 200 ? 'throw' : 'stand', t: b ? Math.min(1, (now - b.t0) / 200) : 0 });
        // 방향 안내
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.setLineDash([6, 8]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(W / 3, 190); ctx.lineTo(W / 3, H); ctx.moveTo(W * 2 / 3, 190); ctx.lineTo(W * 2 / 3, H); ctx.stroke(); ctx.setLineDash([]);
        A.text(ctx, '←', W / 6, 310, 16, 'rgba(255,255,255,0.6)'); A.text(ctx, '↓', W / 2, 314, 16, 'rgba(255,255,255,0.6)'); A.text(ctx, '→', W * 5 / 6, 310, 16, 'rgba(255,255,255,0.6)');
        // 공
        let bx = null, by = null;
        if (b && !(b.done && now - b.doneAt > 250)) {
          const t = now - b.t0;
          if (now < b.bounceT) { const k = t / (travel * bounceAt); bx = W / 2 + b.fake * k; by = 118 + 96 * k; }
          else {
            const k = Math.min(1.3, (now - b.bounceT) / react);
            bx = W / 2 + b.fake + (dirX[b.dir] - W / 2 - b.fake) * k; by = 214 + 52 * k - Math.sin(Math.min(1, k) * Math.PI) * 34;
          }
          A.shadow(ctx, bx, Math.max(by + 8, 214), 6, 0.2);
        }
        // 포수
        const dk = Math.min(1, (now - poseAt) / 140);
        A.shadow(ctx, W / 2 + dirN[pose] * 40 * dk, 296, 40);
        A.catcher(ctx, W / 2, 288, dirN[pose], dk);
        if (bx !== null) A.ball(ctx, bx, by, 7 + Math.max(0, (by - 118) / 40), now / 40);
        if (b && now >= b.bounceT && now < b.bounceT + 200) A.label(ctx, '바운드!', W / 2 + b.fake, 196, 15, '#fff');
        if (res && now < res.until) A.label(ctx, res.label, W / 2, 150, 24, res.ok ? '#ffd23f' : '#ff8a95');
        A.scoreboard(ctx, '블로킹 훈련', pipsOf(results.map(r => r.ok)), this.score(), level);
      },
    };
  }

  const GAMES = { velo, control, batting, grounder, flyball, blocking, runner };

  // 미니게임 실행기. onDone(score) 호출. stop() 반환.
  function run(type, canvas, level, onDone) {
    const ctx = canvas.getContext('2d');
    const g = GAMES[type](level);
    const fx = A.createFx();
    g.fx = fx;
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
      if (g.action) g.action(now);
      if (g.tap) g.tap(p.x, p.y, now);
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
    function finalCard(score, k) {
      ctx.fillStyle = `rgba(10,12,18,${0.55 * k})`; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = k;
      A.rr(ctx, W / 2 - 120, H / 2 - 52, 240, 104, 14); ctx.fillStyle = '#10131b'; ctx.fill();
      ctx.strokeStyle = A.RED; ctx.lineWidth = 3; ctx.stroke();
      A.text(ctx, '훈련 종료', W / 2, H / 2 - 20, 15, '#9aa3b5', 'center', 800);
      A.label(ctx, `${score}`, W / 2 - 18, H / 2 + 18, 40, '#ffd23f');
      A.text(ctx, '/ 50점', W / 2 + 46, H / 2 + 26, 15, '#fff', 'center', 800);
      ctx.globalAlpha = 1;
    }
    function frame(now) {
      const dt = Math.min(50, now - last); last = now;
      g.update(dt, now);
      g.draw(ctx, now);
      fx.draw(ctx, dt);
      if (g.doneAt && now >= g.doneAt && !ended) {
        ended = true; g.done = true; cleanup();
        const score = Math.round(Math.max(0, Math.min(50, g.score())) * 10) / 10;
        const t0 = performance.now();
        const fade = t => { const k = Math.min(1, (t - t0) / 250); g.draw(ctx, t); finalCard(score, k); if (k < 1) requestAnimationFrame(fade); };
        requestAnimationFrame(fade);
        setTimeout(() => onDone(score), 900);
        return;
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { title: g.title, help: g.help, stop() { ended = true; cleanup(); } };
  }

  function info(type) { const g = GAMES[type](1); return { title: g.title, help: g.help }; }

  root.Minigames = { run, info, W, H };
})(this);
