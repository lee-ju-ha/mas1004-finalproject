// 훈련 미니게임. 모두 5번 하고, 1번에 10점씩 총 50점 만점 점수를 돌려준다.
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
    const TOTAL = 5, speed = 1.4 - level * 0.07; // 초당 왕복 정도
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
      score() { return throws.reduce((a, b) => a + b / 10, 0); }, // 게이지 % ÷ 10 = 1구당 0~10점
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
        // 우리 투수: 빨간 모자 + 흰 유니폼에 빨간 줄
        ctx.fillStyle = '#fafafa'; ctx.fillRect(160, 218, 20, 40);
        ctx.fillStyle = '#c8102e'; ctx.fillRect(160, 218, 20, 5); ctx.fillRect(168, 223, 4, 35);
        ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.arc(170, 202, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c8102e'; ctx.beginPath(); ctx.arc(170, 198, 14, Math.PI, 0); ctx.fill(); ctx.fillRect(170, 196, 20, 4);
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
        if (inZone && col === tc && row === tr) { pts = 10; label = '정확히 꽂혔다! +10'; }
        else if (inZone && Math.abs(col - tc) <= 1 && Math.abs(row - tr) <= 1) { pts = 5; label = '아깝다! 스트라이크 +5'; }
        else if (inZone) { pts = 2.5; label = '스트라이크 +2.5'; }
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
    const BEATS = 5, interval = 800, lineX = 100, pxPerMs = 0.3;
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
        last = { label: best.j === 'perfect' ? '정확! +10' : '+6', until: now + 400 };
      },
      score() {
        const p = beats.filter(b => b.j === 'perfect').length, g = beats.filter(b => b.j === 'good').length;
        return p * 10 + g * 6;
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
        ctx.fillStyle = '#c8102e'; ctx.beginPath(); ctx.arc(lineX, 200 - bounce, 14, 0, Math.PI * 2); ctx.fill();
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
    const TOTAL = 5, perfectW = 45 + level * 4, goodW = 100 + level * 6;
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
        else if (Math.abs(diff) <= perfectW) { label = '홈런!! +10'; pts = 10; }
        else if (Math.abs(diff) <= goodW) { label = '안타! +7'; pts = 7; }
        else if (Math.abs(diff) <= 220) { label = diff < 0 ? '파울 (빨랐다) +2' : '파울 (늦었다) +2'; pts = 2; }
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
      score() { return points; },
      draw(ctx, now) {
        bg(ctx, '#2f7d4a');
        hud(ctx, `${Math.min(n + 1, TOTAL)}/${TOTAL}구  점수 ${points}`, `Lv.${level}`);
        ctx.fillStyle = '#c58b4c'; ctx.beginPath(); ctx.ellipse(W / 2, 60, 30, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.arc(W / 2, 45, 10, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffd54a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W / 2 - 40, y1); ctx.lineTo(W / 2 + 40, y1); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(W / 2 - 14, y1 + 6); ctx.lineTo(W / 2 + 14, y1 + 6); ctx.lineTo(W / 2 + 14, y1 + 16); ctx.lineTo(W / 2, y1 + 26); ctx.lineTo(W / 2 - 14, y1 + 16); ctx.fill();
        // 우리 타자: 빨간 헬멧
        const bx = W / 2 + 88, byy = y1 - 30;
        ctx.fillStyle = '#fafafa'; ctx.fillRect(bx - 10, byy - 8, 20, 34);
        ctx.fillStyle = '#c8102e'; ctx.fillRect(bx - 10, byy - 8, 20, 4);
        ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.arc(bx, byy - 18, 10, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c8102e'; ctx.beginPath(); ctx.arc(bx, byy - 21, 11, Math.PI, 0); ctx.fill(); ctx.fillRect(bx - 15, byy - 22, 8, 4);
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

  // ---------- 5. 땅볼 처리: 두더지잡기 ----------
  // 3x3 구멍에서 공이 튀어 오르면 해당 키(Q W E / A S D / Z X C)를 눌러 잡는다.
  function grounder(level) {
    const TOTAL = 5, show = 1150 - level * 45;
    const CODES = ['KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyX', 'KeyC'];
    const NUM = ['Numpad7', 'Numpad8', 'Numpad9', 'Numpad4', 'Numpad5', 'Numpad6', 'Numpad1', 'Numpad2', 'Numpad3'];
    const LABEL = ['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C'];
    const cx = i => 150 + (i % 3) * 90, cy = i => 100 + Math.floor(i / 3) * 75;
    let n = 0, points = 0, cur = null, next = 0, res = null, flash = null, last = -1;
    return {
      title: '땅볼 처리 훈련', help: '공이 튀어나온 자리의 키(Q W E / A S D / Z X C)를 빨리 눌러 잡으세요! 클릭해도 돼요.',
      update(dt, now) {
        if (!cur && n < TOTAL && now > next) {
          let h; do { h = randInt(0, 8); } while (h === last);
          last = h; cur = { hole: h, t0: now + rand(0, 400) };
        }
        if (cur && now > cur.t0 + show) this.judge(now, null);
      },
      judge(now, hole) {
        const c = cur; cur = null; n++;
        if (hole === null) res = { ok: false, label: '빠졌다!', until: now + 600 };
        else if (hole !== c.hole) res = { ok: false, label: '엉뚱한 곳!', until: now + 600 };
        else {
          const quick = now - c.t0 < show * 0.45;
          points += quick ? 10 : 7;
          res = { ok: true, label: quick ? '빠른 캐치! +10' : '잡았다! +7', until: now + 600 };
        }
        flash = { hole: hole === null ? c.hole : hole, ok: res.ok, until: now + 300 };
        next = now + 650;
        if (n >= TOTAL) this.doneAt = now + 700;
      },
      press(hole, now) { if (cur && now >= cur.t0) this.judge(now, hole); },
      key(k, now, code) { let i = CODES.indexOf(code); if (i < 0) i = NUM.indexOf(code); if (i >= 0) this.press(i, now); },
      tap(x, y, now) {
        for (let i = 0; i < 9; i++) if (Math.hypot(x - cx(i), y - cy(i)) < 34) return this.press(i, now);
      },
      score() { return points; },
      draw(ctx, now) {
        bg(ctx, '#2f7d4a');
        ctx.fillStyle = '#c58b4c'; ctx.beginPath(); ctx.ellipse(W / 2, 175, 210, 150, 0, 0, Math.PI * 2); ctx.fill();
        hud(ctx, `${Math.min(n + 1, TOTAL)}/${TOTAL}  점수 ${points}`, `Lv.${level}`);
        for (let i = 0; i < 9; i++) {
          const x = cx(i), y = cy(i);
          ctx.fillStyle = '#5d4037'; ctx.beginPath(); ctx.ellipse(x, y + 10, 30, 12, 0, 0, Math.PI * 2); ctx.fill();
          if (flash && flash.hole === i && now < flash.until) { ctx.strokeStyle = flash.ok ? '#ffd54a' : '#ff5252'; ctx.lineWidth = 4; ctx.stroke(); }
          text(ctx, LABEL[i], x, y + 40, 13, 'rgba(255,255,255,0.85)');
          if (cur && cur.hole === i && now >= cur.t0) {
            const k = Math.min(1, (now - cur.t0) / 120), left = 1 - (now - cur.t0) / show;
            ball(ctx, x, y + 6 - 18 * k, 11);
            ctx.fillStyle = left < 0.35 ? '#ff5252' : '#ffd54a'; ctx.fillRect(x - 22, y - 30, 44 * Math.max(0, left), 4);
          }
        }
        if (res && now < res.until) text(ctx, res.label, W / 2, 312, 20, res.ok ? '#ffd54a' : '#ff8a80');
      },
    };
  }

  // ---------- 6. 뜬공 처리: 야구공만 골라 받기 ----------
  // 위에서 야구공, 캔, 새똥이 떨어진다. ← → 키로 글러브를 움직여 야구공만 받는다.
  function flyball(level) {
    const BALLS = 5, gloveY = 285, gloveW = 56 + level * 3, keySpeed = 0.42 + level * 0.01;
    const fall = 0.13 + 0.004 * (10 - level); // px/ms
    // 야구공 5개 + 방해물 7개를 섞은 순서
    const queue = [];
    for (let i = 0; i < BALLS; i++) queue.push('ball');
    for (let i = 0; i < 7; i++) queue.push(i % 2 ? 'can' : 'poop');
    for (let i = queue.length - 1; i > 0; i--) { const j = randInt(0, i); [queue[i], queue[j]] = [queue[j], queue[i]]; }
    if (queue[0] !== 'ball') { const k = queue.indexOf('ball'); [queue[0], queue[k]] = [queue[k], queue[0]]; }
    let items = [], spawned = 0, next = 0, caught = 0, junk = 0, missed = 0, glove = W / 2, res = null;
    const input = mover();
    return {
      title: '뜬공 처리 훈련', help: '← → 키(또는 마우스)로 글러브를 움직여 야구공만 받으세요. 캔과 새똥은 피하기!',
      input,
      update(dt, now) {
        if (input.pointer !== null) glove = input.pointer.x;
        if (input.keys.ArrowLeft || input.keys.a) glove -= keySpeed * dt;
        if (input.keys.ArrowRight || input.keys.d) glove += keySpeed * dt;
        glove = Math.max(gloveW / 2, Math.min(W - gloveW / 2, glove));
        if (spawned < queue.length && now > next) {
          items.push({ kind: queue[spawned++], x: rand(30, W - 30), y: 30, spin: rand(0, 6), v: fall * rand(0.9, 1.25) });
          next = now + rand(650, 1000) - level * 15;
        }
        for (const it of items) {
          it.y += it.v * dt;
          if (!it.done && it.y >= gloveY - 6) {
            it.done = true;
            const inGlove = Math.abs(it.x - glove) <= gloveW / 2 + 6;
            if (it.kind === 'ball') {
              if (inGlove) { caught++; res = { ok: true, label: '나이스 캐치!', until: now + 600 }; }
              else { missed++; res = { ok: false, label: '공을 놓쳤다!', until: now + 600 }; }
            } else if (inGlove) {
              junk++; res = { ok: false, label: it.kind === 'can' ? '깡! 캔을 받았다 -5' : '으악! 새똥... -5', until: now + 700 };
            }
          }
        }
        items = items.filter(it => it.y < H + 20);
        if (!this.doneAt && spawned >= queue.length && items.every(it => it.done)) this.doneAt = now + 600;
      },
      score() { return Math.max(0, caught * 10 - junk * 5); },
      draw(ctx, now) {
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#7ec8f0'); sky.addColorStop(1, '#cdeffd');
        ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#3c8d52'; ctx.fillRect(0, 290, W, 30);
        hud(ctx, `야구공 ${caught}/${BALLS}  방해물 ${junk}`, `Lv.${level}`);
        for (const it of items) {
          if (it.done && it.kind !== 'ball' && Math.abs(it.x - glove) <= gloveW / 2 + 6) continue;
          if (it.done && it.kind === 'ball' && Math.abs(it.x - glove) <= gloveW / 2 + 6) continue;
          if (it.kind === 'ball') ball(ctx, it.x, it.y, 9);
          else if (it.kind === 'can') {
            ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.spin + it.y / 40);
            ctx.fillStyle = '#d32f2f'; ctx.fillRect(-7, -11, 14, 22);
            ctx.fillStyle = '#cfd8dc'; ctx.fillRect(-7, -11, 14, 3); ctx.fillRect(-7, 8, 14, 3);
            ctx.restore();
          } else {
            ctx.fillStyle = '#f5f5f5'; ctx.beginPath(); ctx.ellipse(it.x, it.y, 8, 10, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#9e9e9e'; ctx.beginPath(); ctx.arc(it.x + 2, it.y + 3, 3, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.fillStyle = '#6d4c41'; ctx.beginPath(); ctx.ellipse(glove, gloveY + 4, gloveW / 2, 13, 0, Math.PI, 0); ctx.fill();
        ctx.fillRect(glove - gloveW / 2, gloveY + 4, gloveW, 6);
        if (res && now < res.until) text(ctx, res.label, W / 2, 150, 24, res.ok ? '#f57f17' : '#c62828');
      },
    };
  }

  // ---------- 8. 야수 체력 단련: 장애물 러너 ----------
  // 선수가 계속 달리고, 다가오는 장애물을 스페이스바(↑, 클릭)로 뛰어넘는다.
  function runner(level) {
    const TOTAL = 5, groundY = 250, px = 90, speed = 0.34 - level * 0.012, gravity = 0.003, jumpV = -0.7;
    const JUMP_COST = 30, RECOVER = 0.012 + level * 0.001; // 점프할 때마다 체력 소모, 달리며 회복
    const KINDS = [
      { name: '허들', w: 16, h: 34 }, { name: '베이스', w: 30, h: 14 }, { name: '타이어', w: 26, h: 26 },
    ];
    let y = 0, vy = 0, sta = 100, tired = 0, obs = [], spawned = 0, next = 0, cleared = 0, hit = 0, res = null, dist = 0, stumble = 0;
    return {
      title: '체력 단련', help: '장애물이 오면 스페이스바(또는 ↑, 클릭)로 점프! 점프할 때마다 체력이 줄어드니 타이밍을 맞춰서 뛰세요.',
      action(now) {
        if (y !== 0 || this.done) return;
        if (sta < JUMP_COST) { tired = now + 500; return; }
        sta -= JUMP_COST; vy = jumpV;
      },
      key(k, now) { if (k === 'ArrowUp') this.action(now); },
      update(dt, now) {
        dist += speed * dt;
        sta = Math.min(100, sta + RECOVER * dt);
        if (y < 0 || vy < 0) { vy += gravity * dt; y += vy * dt; if (y >= 0) { y = 0; vy = 0; } }
        if (spawned < TOTAL && now > next) {
          const k = KINDS[randInt(0, KINDS.length - 1)];
          obs.push({ ...k, x: W + 20 }); spawned++;
          next = now + rand(1300, 1900);
        }
        for (const o of obs) {
          o.x -= speed * dt;
          if (!o.done) {
            const overlap = o.x < px + 12 && o.x + o.w > px - 12;
            if (overlap && -y < o.h - 2) { o.done = true; hit++; stumble = now + 500; res = { ok: false, label: '걸려 넘어졌다!', until: now + 600 }; }
            else if (o.x + o.w < px - 12) { o.done = true; cleared++; res = { ok: true, label: '넘었다!', until: now + 500 }; }
          }
        }
        obs = obs.filter(o => o.x > -60);
        if (!this.doneAt && spawned >= TOTAL && obs.every(o => o.done)) this.doneAt = now + 600;
      },
      score() { return cleared * 10; },
      draw(ctx, now) {
        bg(ctx, '#9fd3f0');
        // 관중석 띠
        ctx.fillStyle = '#26476b'; ctx.fillRect(0, 60, W, 70);
        for (let i = 0; i < 40; i++) { ctx.fillStyle = ['#e57373', '#fff176', '#81c784', '#fff'][i % 4]; ctx.fillRect(((i * 37 - dist * 0.2) % (W + 40) + W + 40) % (W + 40) - 20, 75 + (i % 3) * 18, 8, 8); }
        ctx.fillStyle = '#3c8d52'; ctx.fillRect(0, 130, W, groundY - 130 + 14);
        ctx.fillStyle = '#c58b4c'; ctx.fillRect(0, groundY + 14, W, H - groundY);
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
        for (let x = -(dist % 60); x < W; x += 60) { ctx.beginPath(); ctx.moveTo(x, groundY + 30); ctx.lineTo(x + 25, groundY + 30); ctx.stroke(); }
        hud(ctx, `장애물 ${Math.min(cleared + hit + 1, TOTAL)}/${TOTAL}  성공 ${cleared}`, `Lv.${level}`);
        // 체력 게이지
        text(ctx, '체력', 12, 48, 13, '#1d2433', 'left');
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(48, 38, 120, 12);
        ctx.fillStyle = sta < JUMP_COST ? '#e53935' : '#43a047'; ctx.fillRect(48, 38, 120 * sta / 100, 12);
        if (now < tired) text(ctx, '헉헉... 숨 고르는 중', W / 2, 200, 18, '#c62828');
        for (const o of obs) {
          const top = groundY + 14 - o.h;
          if (o.name === '허들') { ctx.fillStyle = '#fff'; ctx.fillRect(o.x, top, o.w, 5); ctx.fillStyle = '#e53935'; ctx.fillRect(o.x, top + 5, 3, o.h - 5); ctx.fillRect(o.x + o.w - 3, top + 5, 3, o.h - 5); }
          else if (o.name === '베이스') { ctx.fillStyle = '#fafafa'; ctx.fillRect(o.x, top, o.w, o.h); ctx.strokeStyle = '#bdbdbd'; ctx.strokeRect(o.x, top, o.w, o.h); }
          else { ctx.fillStyle = '#263238'; ctx.beginPath(); ctx.arc(o.x + o.w / 2, top + o.h / 2, o.h / 2, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#90a4ae'; ctx.beginPath(); ctx.arc(o.x + o.w / 2, top + o.h / 2, o.h / 5, 0, Math.PI * 2); ctx.fill(); }
        }
        // 선수 (유니폼 + 모자)
        const by = groundY + y, leg = y === 0 ? Math.sin(dist / 9) * 6 : 3, tilt = now < stumble ? 0.5 : 0;
        ctx.save(); ctx.translate(px, by); ctx.rotate(tilt);
        ctx.strokeStyle = '#1d1d1f'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(-3 - leg, 14); ctx.moveTo(3, 0); ctx.lineTo(3 + leg, 14); ctx.stroke();
        ctx.fillStyle = '#fafafa'; ctx.fillRect(-9, -24, 18, 26);
        ctx.fillStyle = '#c8102e'; ctx.fillRect(-9, -24, 18, 4);
        ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.arc(0, -32, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c8102e'; ctx.beginPath(); ctx.arc(0, -35, 8, Math.PI, 0); ctx.fill(); ctx.fillRect(0, -36, 13, 3);
        ctx.restore();
        if (res && now < res.until) text(ctx, res.label, W / 2, 170, 22, res.ok ? '#ffd54a' : '#ff8a80');
      },
    };
  }

  // ---------- 7. 블로킹 ----------
  function blocking(level) {
    const TOTAL = 5, travel = 1100, bounceAt = 0.55, react = 620 - level * 25;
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
      score() { return ok * 10; },
      draw(ctx, now) {
        bg(ctx, '#c58b4c');
        hud(ctx, `${Math.min(n + 1, TOTAL)}/${TOTAL}  성공 ${ok}`, `Lv.${level}`);
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.moveTo(W / 3, 30); ctx.lineTo(W / 3, H); ctx.moveTo(W * 2 / 3, 30); ctx.lineTo(W * 2 / 3, H); ctx.stroke(); ctx.setLineDash([]);
        // 포수
        const px = dirX[pose];
        ctx.fillStyle = '#263238'; ctx.beginPath(); ctx.ellipse(px, 280, 34, 22, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c8102e'; ctx.beginPath(); ctx.arc(px, 250, 13, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#cfd8dc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px - 8, 254); ctx.lineTo(px + 8, 254); ctx.moveTo(px - 8, 258); ctx.lineTo(px + 8, 258); ctx.stroke(); // 빨간 헬멧 + 마스크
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

  const GAMES = { velo, control, stamina, batting, grounder, flyball, blocking, runner };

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
      if (g.input) { g.input.keys[ev.key.length === 1 ? ev.key.toLowerCase() : ev.key] = true; g.input.keys.any = true; g.input.pointer = null; }
      if ((ev.key === ' ' || ev.key === 'Enter') && g.action) g.action(now);
      if (g.key) g.key(ev.key, now, ev.code);
    };
    const onKeyUp = ev => { if (g.input) { g.input.keys[ev.key.length === 1 ? ev.key.toLowerCase() : ev.key] = false; g.input.keys.any = Object.keys(g.input.keys).some(k => k !== 'any' && g.input.keys[k]); } };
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
        const score = Math.round(Math.max(0, Math.min(50, g.score())) * 10) / 10;
        popup(ctx, `훈련 종료! ${score} / 50점`);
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
