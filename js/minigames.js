// 훈련 미니게임 7종. 각 게임은 0~100 점수를 돌려준다.
// 조작: 스페이스바/클릭(탭) = 액션, 방향키 또는 마우스 이동 = 이동
(function (root) {
  const W = 480, H = 320;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function randInt(a, b) { return Math.floor(rand(a, b + 1)); }

  function bg(ctx, color) { ctx.fillStyle = color || '#2f7d4a'; ctx.fillRect(0, 0, W, H); }
  function text(ctx, s, x, y, size, color, align) {
    ctx.fillStyle = color || '#fff';
    ctx.font = `bold ${size || 16}px "Noto Sans KR", system-ui, sans-serif`;
    ctx.textAlign = align || 'center';
    ctx.fillText(s, x, y);
  }
  function ball(ctx, x, y, r) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r || 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d33'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x - (r || 7) * 0.5, y, (r || 7) * 0.7, -0.9, 0.9); ctx.stroke();
  }
  function hud(ctx, left, right) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, W, 28);
    text(ctx, left, 10, 19, 14, '#fff', 'left');
    text(ctx, right, W - 10, 19, 14, '#fff', 'right');
  }
  function popup(ctx, s, color) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(W / 2 - 110, H / 2 - 28, 220, 50);
    text(ctx, s, W / 2, H / 2 + 6, 22, color || '#ffd54a');
  }

  // ---------- 1. 구속: 파워 게이지 ----------
  function velo(level) {
    const TOTAL = 3, speed = 1.4 - level * 0.07; // 초당 왕복 정도
    let phase = 0, throws = [], flash = null;
    return {
      title: '구속 훈련', help: '게이지가 맨 위(빨간 구간)에 왔을 때 스페이스바 또는 클릭!',
      update(dt, now) {
        if (flash && now > flash.until) flash = null;
        if (!flash) phase += dt / 1000 * speed;
      },
      value() { const p = phase % 2; return (1 - Math.abs(p - 1)) * 100; },
      action(now) {
        if (flash || this.done) return;
        const v = this.value();
        const kmh = Math.round(118 + v * 0.27 + level * 1.5);
        throws.push(v);
        flash = { until: now + 900, kmh, v, start: now };
        if (throws.length >= TOTAL) this.doneAt = now + 900;
      },
      score() { return throws.reduce((a, b) => a + b, 0) / TOTAL; },
      draw(ctx, now) {
        bg(ctx, '#3a6b8c');
        hud(ctx, `투구 ${Math.min(throws.length + 1, TOTAL)}/${TOTAL}`, `Lv.${level}`);
        // 게이지
        const gx = 60, gy = 50, gh = 240, gw = 36;
        const grd = ctx.createLinearGradient(0, gy + gh, 0, gy);
        grd.addColorStop(0, '#4caf50'); grd.addColorStop(0.7, '#ffeb3b'); grd.addColorStop(1, '#f44336');
        ctx.fillStyle = '#222'; ctx.fillRect(gx - 3, gy - 3, gw + 6, gh + 6);
        ctx.fillStyle = grd; ctx.fillRect(gx, gy, gw, gh);
        ctx.strokeStyle = '#fff'; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(gx, gy + gh * 0.1); ctx.lineTo(gx + gw, gy + gh * 0.1); ctx.stroke(); ctx.setLineDash([]);
        const v = flash ? flash.v : this.value();
        const my = gy + gh * (1 - v / 100);
        ctx.fillStyle = '#fff'; ctx.fillRect(gx - 10, my - 3, gw + 20, 6);
        // 투수 & 공
        ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.arc(170, 200, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(160, 218, 20, 40);
        ctx.fillStyle = '#8d6e63'; ctx.fillRect(400, 170, 40, 60);
        if (flash) {
          const t = Math.min(1, (now - flash.start) / 300);
          ball(ctx, 190 + t * 215, 195, 7);
          text(ctx, `${flash.kmh} km/h`, 300, 110, 34, flash.v >= 90 ? '#ffd54a' : '#fff');
        } else {
          text(ctx, throws.length ? `최고 ${Math.round(118 + Math.max(...throws) * 0.27 + level * 1.5)} km/h` : '준비...', 300, 110, 20);
        }
      },
    };
  }

  // ---------- 2. 제구: 스트라이크존 목표 칸 ----------
  function control(level) {
    const TOTAL = 5, sf = 1.05 - level * 0.05;
    const zx = 180, zy = 70, zw = 120, zh = 165, cw = zw / 3, ch = zh / 3;
    let pitches = 0, points = 0, target = randInt(0, 8), t = 0, mark = null;
    const ph = rand(0, 6);
    return {
      title: '제구 훈련', help: '움직이는 조준점이 노란 목표 칸에 들어왔을 때 스페이스바 또는 클릭!',
      pos() {
        return { x: zx + zw / 2 + (zw * 0.75) * Math.sin(t * 2.1 * sf),
                 y: zy + zh / 2 + (zh * 0.7) * Math.sin(t * 2.9 * sf + ph) };
      },
      update(dt, now) { if (mark && now > mark.until) { mark = null; target = randInt(0, 8); } if (!mark) t += dt / 1000; },
      action(now) {
        if (mark || this.done) return;
        const p = this.pos();
        const col = Math.floor((p.x - zx) / cw), row = Math.floor((p.y - zy) / ch);
        const inZone = col >= 0 && col < 3 && row >= 0 && row < 3;
        const tc = target % 3, tr = Math.floor(target / 3);
        let pts = 0, label = '볼!';
        if (inZone && col === tc && row === tr) { pts = 20; label = '정확히 꽂혔다!'; }
        else if (inZone && Math.abs(col - tc) <= 1 && Math.abs(row - tr) <= 1) { pts = 10; label = '아깝다! 스트라이크'; }
        else if (inZone) { pts = 5; label = '스트라이크'; }
        points += pts; pitches++;
        mark = { x: p.x, y: p.y, label, until: now + 800 };
        if (pitches >= TOTAL) this.doneAt = now + 800;
      },
      score() { return points; },
      draw(ctx) {
        bg(ctx, '#4a4a5a');
        hud(ctx, `투구 ${Math.min(pitches + 1, TOTAL)}/${TOTAL}  점수 ${points}`, `Lv.${level}`);
        ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(zx - 60, zy - 40, zw + 120, zh + 80);
        const tc = target % 3, tr = Math.floor(target / 3);
        ctx.fillStyle = 'rgba(255,213,74,0.55)'; ctx.fillRect(zx + tc * cw, zy + tr * ch, cw, ch);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(zx, zy, zw, zh);
        ctx.lineWidth = 1;
        for (let i = 1; i < 3; i++) {
          ctx.beginPath(); ctx.moveTo(zx + i * cw, zy); ctx.lineTo(zx + i * cw, zy + zh); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(zx, zy + i * ch); ctx.lineTo(zx + zw, zy + i * ch); ctx.stroke();
        }
        if (mark) { ball(ctx, mark.x, mark.y, 8); text(ctx, mark.label, W / 2, H - 22, 20, '#ffd54a'); }
        else {
          const p = this.pos();
          ctx.strokeStyle = '#ff5252'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(p.x, p.y, 10, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(p.x - 16, p.y); ctx.lineTo(p.x + 16, p.y); ctx.moveTo(p.x, p.y - 16); ctx.lineTo(p.x, p.y + 16); ctx.stroke();
        }
      },
    };
  }

  // ---------- 3. 체력: 리듬 러닝 ----------
  function stamina(level) {
    const BEATS = 12, interval = 750, lineX = 100, pxPerMs = 0.3;
    const perfectW = 70 + level * 6, goodW = 150 + level * 8;
    let start = null, beats = [], last = null;
    return {
      title: '체력 단련', help: '동그라미가 흰 선에 닿을 때 리듬에 맞춰 스페이스바 또는 클릭!',
      update(dt, now) {
        if (start === null) { start = now + 1200; for (let i = 0; i < BEATS; i++) beats.push({ t: start + i * interval, j: null }); }
        for (const b of beats) if (!b.j && now - b.t > goodW) { b.j = 'miss'; last = { label: '놓침', until: now + 400 }; }
        if (!this.doneAt && beats.every(b => b.j)) this.doneAt = now + 600;
      },
      action(now) {
        if (this.done) return;
        let best = null;
        for (const b of beats) if (!b.j && Math.abs(now - b.t) <= goodW && (!best || Math.abs(now - b.t) < Math.abs(now - best.t))) best = b;
        if (!best) return;
        const d = Math.abs(now - best.t);
        best.j = d <= perfectW ? 'perfect' : 'good';
        last = { label: best.j === 'perfect' ? '퍼펙트!' : '굿', until: now + 400 };
      },
      score() {
        const p = beats.filter(b => b.j === 'perfect').length, g = beats.filter(b => b.j === 'good').length;
        return (p + g * 0.6) / BEATS * 100;
      },
      draw(ctx, now) {
        bg(ctx, '#c58b4c');
        const done = beats.filter(b => b.j).length;
        hud(ctx, `러닝 ${done}/${BEATS}`, `Lv.${level}`);
        ctx.fillStyle = '#a0522d'; ctx.fillRect(0, 230, W, 50);
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        const off = ((now / 4) % 40);
        for (let x = -off; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 255); ctx.lineTo(x + 20, 255); ctx.stroke(); }
        // 러너
        const bounce = Math.abs(Math.sin(now / 120)) * 10;
        ctx.fillStyle = '#1e3a8a'; ctx.beginPath(); ctx.arc(lineX, 200 - bounce, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(lineX - 8, 212 - bounce, 16, 22);
        // 판정선과 비트
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(lineX, 60); ctx.lineTo(lineX, 150); ctx.stroke();
        for (const b of beats) {
          if (b.j) continue;
          const x = lineX + (b.t - now) * pxPerMs;
          if (x > W + 20) continue;
          ctx.fillStyle = '#ffd54a'; ctx.beginPath(); ctx.arc(x, 105, 14, 0, Math.PI * 2); ctx.fill();
        }
        if (start && now < start) text(ctx, '준비...', W / 2, 110, 24);
        if (last && now < last.until) text(ctx, last.label, lineX + 120, 80, 22, last.label === '놓침' ? '#ff8a80' : '#fff59d');
      },
    };
  }

  // ---------- 4. 타격: 타이밍 스윙 ----------
  function batting(level) {
    const TOTAL = 10, perfectW = 45 + level * 4, goodW = 100 + level * 6;
    const y0 = 70, y1 = 270;
    let n = 0, points = 0, pitch = null, res = null, swingAt = null;
    function newPitch(now) { const d = rand(650, 1000); pitch = { r: now + rand(500, 1100), d, swung: false }; pitch.ideal = pitch.r + d; }
    return {
      title: '타격 훈련', help: '공이 홈플레이트(노란 선)에 닿는 순간 스페이스바 또는 클릭으로 스윙!',
      update(dt, now) {
        if (!pitch && !res && n < TOTAL) newPitch(now);
        if (res && now > res.until) { res = null; if (n >= TOTAL && !this.doneAt) this.doneAt = now; }
        if (pitch && !pitch.swung && now > pitch.ideal + goodW + 120) this.judge(now, null);
      },
      judge(now, diff) {
        let label, pts;
        if (diff === null) { label = '스트라이크 (루킹)'; pts = 0; }
        else if (Math.abs(diff) <= perfectW) { label = '홈런!!'; pts = 10; }
        else if (Math.abs(diff) <= goodW) { label = '안타!'; pts = 7; }
        else if (Math.abs(diff) <= 220) { label = diff < 0 ? '파울 (빨랐다)' : '파울 (늦었다)'; pts = 2; }
        else { label = '헛스윙'; pts = 0; }
        points += pts; n++;
        res = { label, until: now + 900, hit: pts >= 7 };
        pitch = null;
      },
      action(now) {
        if (!pitch || pitch.swung || now < pitch.r) return;
        pitch.swung = true; swingAt = now;
        this.judge(now, now - pitch.ideal);
      },
      score() { return Math.min(100, points); },
      draw(ctx, now) {
        bg(ctx, '#2f7d4a');
        hud(ctx, `${Math.min(n + 1, TOTAL)}/${TOTAL}구  점수 ${points}`, `Lv.${level}`);
        ctx.fillStyle = '#c58b4c'; ctx.beginPath(); ctx.ellipse(W / 2, 60, 30, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.arc(W / 2, 45, 10, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffd54a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W / 2 - 40, y1); ctx.lineTo(W / 2 + 40, y1); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(W / 2 - 14, y1 + 6); ctx.lineTo(W / 2 + 14, y1 + 6); ctx.lineTo(W / 2 + 14, y1 + 16); ctx.lineTo(W / 2, y1 + 26); ctx.lineTo(W / 2 - 14, y1 + 16); ctx.fill();
        // 배트
        const swing = swingAt && now - swingAt < 200 ? (now - swingAt) / 200 : (swingAt && now - swingAt < 400 ? 1 : 0);
        ctx.save(); ctx.translate(W / 2 + 60, y1); ctx.rotate(-0.4 - swing * 2.4);
        ctx.fillStyle = '#d7a86e'; ctx.fillRect(-4, -70, 8, 70); ctx.restore();
        if (pitch && now >= pitch.r) {
          const t = (now - pitch.r) / pitch.d;
          ball(ctx, W / 2, y0 + (y1 - y0) * t, 4 + t * 5);
        }
        if (res) text(ctx, res.label, W / 2, 160, 28, res.hit ? '#ffd54a' : '#fff');
      },
    };
  }

  // ---------- 공통: 이동 입력 ----------
  function mover() {
    return { keys: {}, pointer: null };
  }

  // ---------- 5. 땅볼 처리 ----------
  function grounder(level) {
    const TOTAL = 8, gloveY = 285, gloveW = 50 + level * 5, keySpeed = 0.5;
    let n = 0, caught = 0, glove = W / 2, b = null, res = null, next = 0;
    const input = mover();
    return {
      title: '땅볼 처리 훈련', help: '방향키 또는 마우스로 글러브를 움직여 굴러오는 공을 잡으세요!',
      input,
      update(dt, now) {
        if (input.pointer !== null) glove = input.pointer.x;
        if (input.keys.ArrowLeft) glove -= keySpeed * dt;
        if (input.keys.ArrowRight) glove += keySpeed * dt;
        glove = Math.max(gloveW / 2, Math.min(W - gloveW / 2, glove));
        if (!b && n < TOTAL && now > next) {
          const dur = rand(1300, 1900) - level * 20;
          b = { x0: rand(60, 420), x1: rand(50, 430), t0: now, dur, wob: rand(0, 6) };
        }
        if (b) {
          const t = (now - b.t0) / b.dur;
          if (t >= 1) {
            const ok = Math.abs(b.x1 - glove) <= gloveW / 2 + 8;
            if (ok) caught++;
            n++; res = { label: ok ? '나이스 캐치!' : '빠졌다!', ok, until: now + 600 };
            b = null; next = now + 700;
            if (n >= TOTAL) this.doneAt = now + 700;
          }
        }
      },
      score() { return caught / TOTAL * 100; },
      draw(ctx, now) {
        bg(ctx, '#2f7d4a');
        ctx.fillStyle = '#c58b4c'; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W, H); ctx.lineTo(W * 0.7, 30); ctx.lineTo(W * 0.3, 30); ctx.fill();
        hud(ctx, `${Math.min(n + 1, TOTAL)}/${TOTAL}  잡은 공 ${caught}`, `Lv.${level}`);
        if (b) {
          const t = Math.min(1, (now - b.t0) / b.dur);
          const x = b.x0 + (b.x1 - b.x0) * t, y = 40 + (gloveY - 40) * t;
          const hop = Math.abs(Math.sin(t * 9 + b.wob)) * 8 * (1 - t);
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + 5, 6, 3, 0, 0, Math.PI * 2); ctx.fill();
          ball(ctx, x, y - hop, 4 + t * 4);
        }
        ctx.fillStyle = '#6d4c41'; ctx.beginPath(); ctx.ellipse(glove, gloveY + 6, gloveW / 2, 12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#3e2723'; ctx.lineWidth = 2; ctx.stroke();
        if (res && now < res.until) text(ctx, res.label, W / 2, 150, 26, res.ok ? '#ffd54a' : '#ff8a80');
      },
    };
  }

  // ---------- 6. 뜬공 처리 ----------
  function flyball(level) {
    const TOTAL = 6, speed = 0.16 + level * 0.012, hang = 2100, catchR = 24;
    let n = 0, caught = 0, p = { x: W / 2, y: 260 }, b = null, res = null, next = 0;
    const input = mover();
    return {
      title: '뜬공 처리 훈련', help: '공 그림자(떨어질 곳)로 달려가세요! 마우스를 따라가거나 방향키로 이동.',
      input,
      update(dt, now) {
        let dx = 0, dy = 0;
        if (input.keys.ArrowLeft) dx -= 1; if (input.keys.ArrowRight) dx += 1;
        if (input.keys.ArrowUp) dy -= 1; if (input.keys.ArrowDown) dy += 1;
        if (!dx && !dy && input.pointer) { dx = input.pointer.x - p.x; dy = input.pointer.y - p.y; if (Math.hypot(dx, dy) < 3) dx = dy = 0; }
        const len = Math.hypot(dx, dy);
        if (len > 0) { const step = Math.min(speed * dt, input.pointer && !input.keys.any ? len : speed * dt); p.x += dx / len * step; p.y += dy / len * step; }
        p.x = Math.max(15, Math.min(W - 15, p.x)); p.y = Math.max(45, Math.min(H - 15, p.y));
        if (!b && n < TOTAL && now > next) {
          let tx, ty;
          do { tx = rand(40, 440); ty = rand(60, 290); } while (Math.hypot(tx - p.x, ty - p.y) < 90);
          b = { x: tx, y: ty, t0: now };
        }
        if (b && now - b.t0 >= hang) {
          const ok = Math.hypot(b.x - p.x, b.y - p.y) <= catchR;
          if (ok) caught++;
          n++; res = { ok, label: ok ? '잡았다!' : '놓쳤다!', until: now + 700 };
          b = null; next = now + 800;
          if (n >= TOTAL) this.doneAt = now + 800;
        }
      },
      score() { return caught / TOTAL * 100; },
      draw(ctx, now) {
        bg(ctx, '#3c8d52');
        for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#3c8d52' : '#368049'; ctx.fillRect(i * 60, 28, 60, H); }
        hud(ctx, `${Math.min(n + 1, TOTAL)}/${TOTAL}  잡은 공 ${caught}`, `Lv.${level}`);
        if (b) {
          const t = Math.min(1, (now - b.t0) / hang);
          ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(b.x, b.y, 6 + t * 10, 3 + t * 5, 0, 0, Math.PI * 2); ctx.fill();
          const height = Math.sin(t * Math.PI * 0.5 + Math.PI * 0.5) * 140;
          ball(ctx, b.x, b.y - height, 4 + t * 3);
        }
        ctx.fillStyle = '#1e3a8a'; ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.arc(p.x, p.y, catchR, 0, Math.PI * 2); ctx.stroke();
        if (res && now < res.until) text(ctx, res.label, W / 2, 120, 26, res.ok ? '#ffd54a' : '#ff8a80');
      },
    };
  }

  // ---------- 7. 블로킹 ----------
  function blocking(level) {
    const TOTAL = 10, travel = 1100, bounceAt = 0.55, react = 620 - level * 25;
    const dirs = ['left', 'center', 'right'];
    const dirX = { left: W / 2 - 110, center: W / 2, right: W / 2 + 110 };
    let n = 0, ok = 0, b = null, res = null, next = 0, pose = 'center';
    return {
      title: '블로킹 훈련', help: '원바운드 공이 튀는 방향으로! ← ↓ → 키 또는 화면 왼쪽/가운데/오른쪽 탭',
      update(dt, now) {
        if (!b && n < TOTAL && now > next) {
          b = { dir: dirs[randInt(0, 2)], t0: now, fake: rand(-40, 40) };
          b.bounceT = b.t0 + travel * bounceAt; b.end = b.bounceT + react;
          pose = 'center';
        }
        if (b && !b.done && now >= b.end) this.finish(now, false);
      },
      finish(now, success) {
        if (success) ok++;
        n++; res = { ok: success, label: success ? '블로킹 성공!' : '뒤로 빠졌다!', until: now + 700 };
        b.done = true; const cur = b; setTimeout(() => { if (b === cur) b = null; }, 0);
        next = now + 900;
        if (n >= TOTAL) this.doneAt = now + 800;
      },
      press(dir, now) {
        if (!b || b.done) return;
        pose = dir;
        if (now < b.bounceT) { this.finish(now, false); res.label = '너무 빨랐다!'; return; }
        this.finish(now, dir === b.dir);
      },
      key(k, now) { const m = { ArrowLeft: 'left', ArrowDown: 'center', ArrowUp: 'center', ArrowRight: 'right' }; if (m[k]) this.press(m[k], now); },
      tap(x, y, now) { this.press(x < W / 3 ? 'left' : x > W * 2 / 3 ? 'right' : 'center', now); },
      score() { return ok / TOTAL * 100; },
      draw(ctx, now) {
        bg(ctx, '#c58b4c');
        hud(ctx, `${Math.min(n + 1, TOTAL)}/${TOTAL}  성공 ${ok}`, `Lv.${level}`);
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.moveTo(W / 3, 30); ctx.lineTo(W / 3, H); ctx.moveTo(W * 2 / 3, 30); ctx.lineTo(W * 2 / 3, H); ctx.stroke(); ctx.setLineDash([]);
        // 포수
        const px = dirX[pose];
        ctx.fillStyle = '#263238'; ctx.beginPath(); ctx.ellipse(px, 280, 34, 22, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#90a4ae'; ctx.beginPath(); ctx.arc(px, 250, 13, 0, Math.PI * 2); ctx.fill();
        if (b && !b.done) {
          const t = (now - b.t0);
          let x, y;
          if (now < b.bounceT) { const k = t / (travel * bounceAt); x = W / 2 + b.fake * k; y = 50 + 150 * k; }
          else { const k = Math.min(1, (now - b.bounceT) / react); x = W / 2 + b.fake + (dirX[b.dir] - W / 2 - b.fake) * k; y = 200 + 70 * k - Math.sin(k * Math.PI) * 30; }
          ball(ctx, x, y, 7);
          if (now >= b.bounceT && now < b.bounceT + 120) text(ctx, '바운드!', W / 2, 190, 16, '#fff59d');
        }
        if (res && now < res.until) text(ctx, res.label, W / 2, 120, 26, res.ok ? '#ffd54a' : '#ff8a80');
      },
    };
  }

  const GAMES = { velo, control, stamina, batting, grounder, flyball, blocking };

  // 미니게임 실행기. onDone(score) 호출. stop() 반환.
  function run(type, canvas, level, onDone) {
    const ctx = canvas.getContext('2d');
    const g = GAMES[type](level);
    let raf = null, last = performance.now(), ended = false;
    function toLocal(ev) {
      const r = canvas.getBoundingClientRect();
      return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H };
    }
    const onKey = ev => {
      if ([' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key)) ev.preventDefault();
      if (ev.repeat) return;
      const now = performance.now();
      if (g.input) { g.input.keys[ev.key] = true; g.input.keys.any = true; g.input.pointer = null; }
      if ((ev.key === ' ' || ev.key === 'Enter') && g.action) g.action(now);
      if (g.key) g.key(ev.key, now);
    };
    const onKeyUp = ev => { if (g.input) { g.input.keys[ev.key] = false; g.input.keys.any = Object.keys(g.input.keys).some(k => k !== 'any' && g.input.keys[k]); } };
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
    function frame(now) {
      const dt = Math.min(50, now - last); last = now;
      g.update(dt, now);
      g.draw(ctx, now);
      if (g.doneAt && now >= g.doneAt && !ended) {
        ended = true; g.done = true; cleanup();
        const score = Math.round(Math.max(0, Math.min(100, g.score())));
        popup(ctx, `훈련 종료! ${score}점`);
        setTimeout(() => onDone(score), 700);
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
