// 미니게임 도트 그래픽.
// 장면은 240×160 도트 캔버스에 그리고(도트 1칸 = 게임 좌표 2), 화면에 4배로 키워서 보여준다.
// 함수들은 게임 좌표(480×320)를 받아서 도트 칸에 맞춰 그린다. 글자는 도트 글꼴(Galmuri)로 마지막에 덧그린다.
(function (root) {
  const W = 480, H = 320, PW = 240, PH = 160;
  const RED = '#c8102e', RED_D = '#8e0b20';
  let TEAM = RED, TEAM_D = RED_D; // 우리 선수 헬멧·모자·유니폼 포인트 색 (고른 구단 색으로 바꿈)
  function setTeamColor(main, dark) { TEAM = main || RED; TEAM_D = dark || RED_D; }
  // 치어리더 아이템을 쓴 경기: 관중석에 내 등번호 카드섹션 + 치어리더 2명 (null이면 없음)
  let CHEER = null;
  function setCheer(number) { CHEER = Number.isInteger(number) ? number : null; }
  let SPARK = false; // 치어리더 발동 순간: 카드섹션이 금색으로 반짝 (12/22)
  const SKIN = '#f2c79b', SKIN_D = '#d9a676', INK = '#1b1f2a';
  const FONT = 'Galmuri11, "Noto Sans KR", sans-serif';
  const q = v => Math.round(v / 2);

  function seeded(seed) { let s = seed; return () => (s = s * 16807 % 2147483647) / 2147483647; }

  // ---------- 기본 도구 (도트 좌표) ----------
  function fillP(ctx, c, x, y, w, h) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  function lineP(ctx, x0, y0, x1, y1, w, c) {
    const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))), h = Math.floor(w / 2);
    ctx.fillStyle = c;
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
      ctx.fillRect(x - h, y - h, w, w);
    }
  }
  function ellipseP(ctx, cx, cy, rx, ry, c) {
    ctx.fillStyle = c;
    const R = Math.max(1, Math.round(ry));
    for (let dy = -R; dy <= R; dy++) {
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / (R + 0.5)) ** 2)));
      ctx.fillRect(Math.round(cx) - half, Math.round(cy) + dy, half * 2 + 1, 1);
    }
  }

  // ---------- 게임 좌표 도구 ----------
  function rect(ctx, x, y, w, h, c) { const X = q(x), Y = q(y); fillP(ctx, c, X, Y, Math.max(1, q(x + w) - X), Math.max(1, q(y + h) - Y)); }
  function frame(ctx, x, y, w, h, c, t) { // 테두리만
    t = t || 1; const X = q(x), Y = q(y), X2 = q(x + w), Y2 = q(y + h);
    fillP(ctx, c, X, Y, X2 - X, t); fillP(ctx, c, X, Y2 - t, X2 - X, t); fillP(ctx, c, X, Y, t, Y2 - Y); fillP(ctx, c, X2 - t, Y, t, Y2 - Y);
  }
  function line(ctx, x0, y0, x1, y1, c, w) { lineP(ctx, q(x0), q(y0), q(x1), q(y1), w || 1, c); }
  function ellipse(ctx, cx, cy, rx, ry, c) { ellipseP(ctx, q(cx), q(cy), rx / 2, ry / 2, c); }
  function ring(ctx, cx, cy, r, c, frac, w) { // 원 테두리 (frac: 0~1 만큼, 12시부터 시계방향)
    frac = frac === undefined ? 1 : frac; w = w || 1;
    const R = r / 2, n = Math.ceil(Math.PI * 2 * R * 2 * frac) + 1;
    ctx.fillStyle = c;
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + Math.PI * 2 * frac * i / n;
      ctx.fillRect(Math.round(q(cx) + Math.cos(a) * R) - Math.floor(w / 2), Math.round(q(cy) + Math.sin(a) * R) - Math.floor(w / 2), w, w);
    }
  }
  function poly(ctx, pts, c) { // 다각형 채우기 (스캔라인)
    const P = pts.map(p => [p[0] / 2, p[1] / 2]);
    const ys = P.map(p => p[1]), y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
    ctx.fillStyle = c;
    for (let y = y0; y < y1; y++) {
      const yc = y + 0.5, xs = [];
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length];
        if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
      xs.sort((m, n) => m - n);
      for (let i = 0; i + 1 < xs.length; i += 2) { const xa = Math.round(xs[i]), xb = Math.round(xs[i + 1]); if (xb > xa) ctx.fillRect(xa, y, xb - xa, 1); }
    }
  }

  // ---------- 도트 그림(스프라이트) ----------
  // 문자열 지도 + 팔레트 → 캔버스 (자동으로 1칸 검은 외곽선)
  const cache = new Map();
  function sprite(map, pal, opt) {
    opt = opt || {};
    const key = map.join('|') + JSON.stringify(pal) + (opt.flip ? 'f' : '') + (opt.outline === false ? 'n' : '');
    if (cache.has(key)) return cache.get(key);
    const w = Math.max(...map.map(r => r.length)), h = map.length, pad = opt.outline === false ? 0 : 1;
    const cv = document.createElement('canvas'); cv.width = w + pad * 2; cv.height = h + pad * 2;
    const c = cv.getContext('2d');
    const at = (x, y) => { const r = map[y]; if (!r) return '.'; const ch = r[opt.flip ? w - 1 - x : x]; return ch && ch !== '.' ? ch : '.'; };
    if (pad) {
      c.fillStyle = opt.outlineColor || INK;
      for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
        if (at(x, y) !== '.' && x >= 0 && y >= 0 && x < w && y < h) continue;
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < w && yy < h && at(xx, yy) !== '.'; }))
          c.fillRect(x + pad, y + pad, 1, 1);
      }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ch = at(x, y); if (ch !== '.') { c.fillStyle = pal[ch]; c.fillRect(x + pad, y + pad, 1, 1); } }
    cache.set(key, cv);
    return cv;
  }
  // 가운데 아래 기준으로 그리기. shear: 줄마다 옆으로 밀기(넘어지는 동작)
  function stamp(ctx, cv, cx, by, opt) {
    opt = opt || {};
    ctx.imageSmoothingEnabled = false;
    const s = opt.scale || 1, x0 = Math.round(cx - cv.width * s / 2), y0 = Math.round(by - cv.height * s);
    if (!opt.shear) { ctx.drawImage(cv, x0, y0, cv.width * s, cv.height * s); return; }
    for (let r = 0; r < cv.height; r++) {
      const off = Math.round(opt.shear * (cv.height - r));
      ctx.drawImage(cv, 0, r, cv.width, 1, x0 + off * s, y0 + r * s, cv.width * s, s);
    }
  }

  // ---------- 글자 (도트 글꼴, 장면 위에 덧그림) ----------
  let texts = [];
  function begin() { texts = []; }
  const snapSize = s => Math.max(12, Math.round(s / 12) * 12);
  function text(ctx, s, x, y, size, color, align) { texts.push({ s: String(s), x, y, size: snapSize(size), color, align: align || 'center', alpha: 1 }); }
  function label(ctx, s, x, y, size, color, align) { texts.push({ s: String(s), x, y, size: snapSize(size), color: color || '#fff', align: align || 'center', outline: true, alpha: textAlpha }); }
  let textAlpha = 1;
  function flush(ctx) {
    for (const t of texts) {
      ctx.globalAlpha = t.alpha;
      ctx.font = `700 ${t.size}px ${FONT}`; ctx.textAlign = t.align; ctx.textBaseline = 'alphabetic';
      const x = Math.round(t.x * 2) / 2, y = Math.round(t.y * 2) / 2;
      if (t.outline) {
        const o = t.size / 12; ctx.fillStyle = INK;
        for (const [dx, dy] of [[-o, 0], [o, 0], [0, -o], [0, o], [-o, -o], [o, -o], [-o, o], [o, o], [o, o * 2], [0, o * 2]]) ctx.fillText(t.s, x + dx, y + dy);
      }
      ctx.fillStyle = t.color; ctx.fillText(t.s, x, y);
    }
    ctx.globalAlpha = 1; texts = [];
  }

  // ---------- 배경 ----------
  function mix(a, b, k) {
    const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const A = p(a), B = p(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('');
  }
  function sky(ctx, top, bottom, h) {
    top = top || '#4a90d9'; bottom = bottom || '#b8e0f7'; h = q(h || H);
    const bands = 6, bh = Math.ceil(h / bands);
    for (let i = 0; i < bands; i++) {
      const c = mix(top, bottom, i / (bands - 1));
      fillP(ctx, c, 0, i * bh, PW, bh);
      if (i > 0) { ctx.fillStyle = mix(top, bottom, (i - 1) / (bands - 1)); for (let x = i % 2; x < PW; x += 2) ctx.fillRect(x, i * bh, 1, 1); }
    }
  }
  const CLOUD = ['....WWWW......', '..WWWWWWWW.WW.', '.WWWWWWWWWWWWW', 'WWWWWWWWWWWWWW', 'BBWWWWWWWWWWBB', '.BBBBBBBBBBBB.'];
  function clouds(ctx, t, y0) {
    const cv = sprite(CLOUD, { W: '#ffffff', B: '#d4e8f7' }, { outline: false });
    for (let i = 0; i < 3; i++) {
      const sp = 0.004 + i * 0.0015, x = ((t * sp + i * 97) % (PW + 60)) - 30, y = q(y0 || 50) + [0, -8, 6][i];
      stamp(ctx, cv, Math.round(x), y, { scale: i === 1 ? 2 : 1 });
    }
  }
  const FANS = ['#ff4d5e', '#ffd23f', '#ffffff', '#6fd3ff', '#c8102e', '#f2c79b', '#9be37a'];
  function stands(ctx, y, h, scroll) {
    const Y = q(y), Hh = q(h), off = Math.round(q(scroll || 0) * 0.5);
    fillP(ctx, '#3b4460', 0, Y, PW, 2);
    fillP(ctx, '#262d42', 0, Y + 2, PW, Hh - 2);
    if (CHEER !== null) cardCrowd(ctx, Y, Hh);
    else {
      for (let r = 0, yy = Y + 4; yy < Y + Hh - 5; r++, yy += 4) {
        for (let x = -((off + r * 2) % 4); x < PW; x += 4) {
          const idx = Math.floor((x + off) / 4) * 7 + r * 13;
          const c = FANS[((idx % FANS.length) + FANS.length) % FANS.length];
          if ((idx * 31) % 11 === 0) continue;
          fillP(ctx, c, x, yy, 2, 2); fillP(ctx, '#1a2033', x, yy + 2, 2, 1);
        }
      }
    }
    fillP(ctx, '#2d6a3e', 0, Y + Hh - 4, PW, 3);
    fillP(ctx, '#e8c547', 0, Y + Hh - 1, PW, 1);
    if (CHEER !== null) cheerleaders(ctx, Y, Hh);
  }
  // 3x5 숫자 글꼴 (카드섹션용)
  const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
    '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
  // 카드섹션: 관중 모두가 구단 색 카드를 들고, 등번호 자리의 관중만 흰 카드 (실제 응원 카드섹션처럼)
  let CARD_BOX = null; // 등번호 영역 (치어리더 자리 계산용)
  function cardCrowd(ctx, Y, Hh) {
    const t = typeof performance !== 'undefined' ? performance.now() : 0;
    const top = Y + 2, rows = Math.floor((Hh - 5) / 3), colW = 3;      // 카드 한 장 = 사람 한 명 = 2x2 정사각형, 사방 1px 간격
    const cols = Math.floor(PW / colW), digits = String(CHEER).split('').map(Number);
    const sy = Math.max(1, Math.min(2, Math.floor(rows / 5))), sx = sy; // 숫자 한 칸 = 카드 sx × sy
    const dw = (digits.length * 4 - 1) * sx, dh = 5 * sy;
    const c0 = Math.floor((cols - dw) / 2), r0 = Math.max(0, Math.floor((rows - dh) / 2));
    CARD_BOX = { x0: c0 * colW, x1: (c0 + dw) * colW };
    const wave = Math.floor(t / 90) % (cols + 20);                        // 카드가 한 번씩 출렁이는 파도
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const dr = r - r0, dc = c - c0;
      let on = false;
      if (dr >= 0 && dr < dh && dc >= 0 && dc < dw) {
        const di = Math.floor(dc / (4 * sx)), lc = Math.floor((dc % (4 * sx)) / sx), lr = Math.floor(dr / sy);
        on = lc < 3 && DIGITS[digits[di]][lr * 3 + lc] === '1';
      }
      const flip = !on && Math.abs(c - wave) < 2, x = c * colW, y = top + r * 3;          // 파도: 카드를 뒤집어 어두운 색
      if (!on && ((c * 31 + r * 17) % 23 === 0)) continue;                 // 군데군데 빈자리
      const spark = SPARK && !on && (c + r * 2 + Math.floor(t / 110)) % 4 === 0;
      fillP(ctx, on ? '#ffffff' : spark ? '#ffd23f' : flip ? TEAM_D : TEAM, x, y, 2, 2); // 등번호 카드는 모든 구단 흰색 (12/12 사용자 결정)
    }
  }
  // 치어리더 발동 연출: 작은 캔버스(PW x 40)에 반짝이는 카드섹션을 ms 동안 그린다
  function cheerFlash(canvas, ms) {
    if (CHEER === null || !canvas) return;
    const ctx = canvas.getContext('2d'), end = performance.now() + (ms || 750);
    const draw = () => {
      if (!canvas.isConnected) return;
      SPARK = true; ctx.clearRect(0, 0, canvas.width, canvas.height); stands(ctx, 0, canvas.height * 2); SPARK = false;
      if (performance.now() < end) requestAnimationFrame(draw);
    };
    draw();
  }
  function cheerleaders(ctx, Y, Hh) {
    const t = typeof performance !== 'undefined' ? performance.now() : 0, up = Math.floor(t / 250) % 2;
    const box = CARD_BOX || { x0: PW / 2 - 20, x1: PW / 2 + 20 };
    [box.x0 - 14, box.x1 + 8].forEach((cx, j) => cheerleader(ctx, cx, Y + Hh - 1, (up + j) % 2));
  }
  function cheerleader(ctx, x, foot, up) {
    const y = foot - 12;
    fillP(ctx, '#3a2414', x, y, 5, 2);             // 머리카락
    fillP(ctx, '#f2c9a0', x + 1, y + 2, 3, 2);     // 얼굴
    fillP(ctx, TEAM, x, y + 4, 5, 4);              // 상의
    fillP(ctx, '#ffffff', x, y + 8, 5, 2);         // 치마
    fillP(ctx, '#f2c9a0', x + 1, y + 10, 1, 2); fillP(ctx, '#f2c9a0', x + 3, y + 10, 1, 2); // 다리
    const py = up ? y - 2 : y + 4;                 // 폼폼
    fillP(ctx, '#ffd23f', x - 2, py, 2, 2); fillP(ctx, '#ffd23f', x + 5, py, 2, 2);
  }
  function grass(ctx, y, h, stripe, scroll) {
    const Y = q(y), Hh = q(h), st = Math.max(4, q(stripe || 36)), off = Math.round(q(scroll || 0));
    fillP(ctx, '#3f9050', 0, Y, PW, Hh);
    for (let x = -(off % (st * 2)); x < PW; x += st * 2) fillP(ctx, '#4a9e5c', x, Y, st, Hh);
    ctx.fillStyle = '#367f45';
    for (let i = 0; i < 40; i++) {
      const gx = ((i * 53 - off) % PW + PW) % PW, gy = Y + 2 + (i * 29) % Math.max(1, Hh - 3);
      ctx.fillRect(gx, gy, 1, 1); ctx.fillRect(gx + 1, gy - 1, 1, 1);
    }
  }
  function dirt(ctx, x, y, w, h, scroll) {
    const X = q(x), Y = q(y), Ww = q(w), Hh = q(h), off = Math.round(q(scroll || 0));
    fillP(ctx, '#c98d52', X, Y, Ww, Hh);
    for (let i = 0; i < Ww * Hh / 18; i++) {
      const dx = (((i * 37 - off) % Ww) + Ww) % Ww, dy = (i * 17) % Hh;
      fillP(ctx, i % 3 ? '#b57a43' : '#dca06a', X + dx, Y + dy, 1, 1);
    }
  }
  function shadow(ctx, x, y, rx, alpha) { ellipseP(ctx, q(x), q(y), Math.max(1, rx / 2), Math.max(1, rx / 8), `rgba(0,0,0,${alpha || 0.22})`); }

  // ---------- 전광판 ----------
  function scoreboard(ctx, title, pips, score, level) {
    fillP(ctx, '#12151d', 0, 0, PW, 15); fillP(ctx, '#1f2533', 0, 13, PW, 1); fillP(ctx, RED, 0, 14, PW, 2);
    text(ctx, title, 10, 22, 12, '#fff', 'left');
    const n = pips.length, px0 = PW / 2 - (n * 8 - 3) / 2;
    pips.forEach((p, i) => {
      const x = Math.round(px0 + i * 8);
      fillP(ctx, '#000', x - 1, 4, 7, 7);
      fillP(ctx, p === true ? '#3ddc84' : p === false ? '#ff4d5e' : '#3a4152', x, 5, 5, 5);
      if (p !== null) fillP(ctx, 'rgba(255,255,255,0.6)', x, 5, 2, 1);
    });
    fillP(ctx, '#000', 176, 2, 32, 11); fillP(ctx, '#2b3345', 176, 12, 32, 1);
    // 숫자면 훈련 점수(소수점 첫째 자리), 글자면 그대로 (경기 스코어 "2:1")
    const shown = typeof score === 'number' ? String(Math.round(score * 10) / 10) : String(score);
    text(ctx, shown, typeof score === 'number' ? 410 : 384, 22, 12, '#ffd23f', typeof score === 'number' ? 'right' : 'center');
  }

  // ---------- 공·글러브·소품 ----------
  function ball(ctx, x, y, r, spin) {
    const cx = q(x), cy = q(y), R = Math.max(1, Math.round(r / 2));
    if (R <= 1) { fillP(ctx, '#fff', cx - 1, cy - 1, 2, 2); fillP(ctx, '#b9bec8', cx, cy, 1, 1); return; }
    ctx.fillStyle = INK;
    for (let dy = -R - 1; dy <= R + 1; dy++) for (let dx = -R - 1; dx <= R + 1; dx++) if (dx * dx + dy * dy <= (R + 0.9) ** 2 && dx * dx + dy * dy > (R + 0.1) ** 2 - 0.2) ctx.fillRect(cx + dx, cy + dy, 1, 1);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const d = dx * dx + dy * dy;
      if (d > (R + 0.1) ** 2) continue;
      ctx.fillStyle = (dx + dy > R * 0.6) ? '#d5d9e0' : '#ffffff';
      ctx.fillRect(cx + dx, cy + dy, 1, 1);
    }
    if (R >= 2) {
      const k = Math.cos(spin || 0) > 0 ? 1 : -1;
      ctx.fillStyle = '#d0312d';
      for (let dy = -R + 1; dy <= R - 1; dy++) {
        const sx = Math.round(R * 0.55 - (dy * dy) / (R * 2));
        ctx.fillRect(cx + k * sx, cy + dy, 1, 1);
        if (R > 3) ctx.fillRect(cx - k * sx, cy + dy, 1, 1);
      }
    }
  }
  function trail(ctx, pts, r) {
    pts.forEach((p, i) => { const s = Math.max(1, Math.round(r / 2 * (1 - i / pts.length))); fillP(ctx, `rgba(255,255,255,${0.5 - i * 0.12})`, q(p.x) - s / 2, q(p.y) - s / 2, s, s); });
  }
  const GLOVE = ['.b.b.b...', 'bBbBbBb..', 'bBBBBBBb.', 'bBBBBBBBb', 'bBBbbBBBb', 'bBBBBBBb.', '.bBBBBb..', '..bbbb...'];
  const GLOVE_PAL = { B: '#b8722e', b: '#7a4518' };
  function glove(ctx, x, y, s) {
    const sc = Math.max(1, Math.round(s || 1));
    stamp(ctx, sprite(GLOVE, GLOVE_PAL), q(x), q(y) + 5 * sc, { scale: sc });
  }
  const BIRD = [['K.....K', '.K...K.', '..KKK..'], ['..KKK..', '.K...K.', 'K.....K']];
  function bird(ctx, x, y, t) { stamp(ctx, sprite(BIRD[Math.floor(t / 120) % 2], { K: '#2b3345' }, { outline: false }), q(x), q(y)); }
  const CAN = ['GGGGGG', 'RRRRRR', 'RRRRRR', 'RWWWWR', 'RRRRRR', 'RRRRRR', 'RRRRRR', 'RRRRRR', 'GGGGGG'];
  const CAN_SIDE = CAN[0].split('').map((_, x) => CAN.map(r => r[x]).join(''));
  function can(ctx, x, y, spin) {
    const side = Math.floor(spin * 2) % 2;
    const cv = sprite(side ? CAN_SIDE : CAN, { G: '#d7dde5', R: RED, W: '#ffffff' });
    stamp(ctx, cv, q(x), q(y) + Math.round(cv.height / 2));
  }
  const POOP = ['..W..', '.WWW.', '.WWW.', 'WWgWW', 'WWWWW', '.WWW.'];
  function poop(ctx, x, y) { stamp(ctx, sprite(POOP, { W: '#f3f3ee', g: '#8f9a7a' }), q(x), q(y) + 4); }

  // ---------- 선수 (옆모습) ----------
  const HEAD_CAP = ['..RRRR...', '.RRWRRR..', '.RRRRRRRR', '.sSSSSS..', '.sSSSKS..', '.sSSSSSS.', '..SSSSS..', '...SSS...'];
  const HEAD_HELMET = ['..RRRRR..', '.RRRRRRR.', 'RRRRRRRRR', 'rrSSSSS..', 'rrSSSKS..', '.rSSSSSS.', '..SSSSS..', '...SSS...'];
  const HEAD_MINI = ['RRRR.', 'RRRRR', 'SSSK.', 'SSSS.', '.SS..'];
  function player(ctx, x, y, o) {
    o = o || {};
    const f = o.facing || 1, s = o.s || 1, t = o.t || 0, pose = o.pose || 'stand', mini = s < 0.65;
    const X = q(x), Y = q(y), sc = mini ? Math.max(0.45, s) : s;
    const cap = o.dark ? '#2a2d36' : TEAM, capD = o.dark ? '#121419' : TEAM_D;
    const shirt = o.dark ? '#454b58' : '#f7f8fb', shirtD = o.dark ? '#353a45' : '#dfe3ea';
    const pants = o.dark ? '#3d424e' : '#e9ecf2', pantsD = o.dark ? '#2e323c' : '#cdd3dd';
    const legW = mini ? 1 : s >= 1.2 ? 4 : 3, armW = mini ? 1 : 2, OL = !mini;
    const lean = pose === 'stumble' ? 3 * f : 0;
    // 다리 각도 [허벅지, 무릎] (+는 뒤로)
    let L1 = [0, 0], L2 = [0, 0];
    if (pose === 'run' || pose === 'stumble') {
      const legAt = ph => [Math.sin(ph) * 0.75, 0.15 + Math.max(0, -Math.cos(ph)) * 1.3];
      L1 = legAt(t); L2 = legAt(t + Math.PI);
    }
    if (pose === 'jump') { L1 = [-0.9, 1.5]; L2 = [0.35, 1.0]; }
    if (pose === 'duck') { L1 = [-1.2, 2.4]; L2 = [-0.9, 1.9]; } // 무릎 굽혀 숙이기
    if (pose === 'throw') { const k = Math.min(1, t * 1.5); L1 = [-0.7 * k, 0.35]; L2 = [0.15 + 0.5 * k, 0.5]; }
    const drop = pose === 'duck' ? Math.round(9 * sc) : 0; // 숙이면 몸이 내려감
    const hip = [X, Y - 14 * sc + drop];
    const seg = (p, a, len) => [p[0] - Math.sin(a) * len * f, p[1] + Math.cos(a) * len];
    const leg = (L, front) => {
      const knee = seg(hip, L[0], 6 * sc), foot = seg(knee, L[0] + L[1], 6 * sc), mid = seg(knee, L[0] + L[1], 2 * sc);
      if (OL) {
        lineP(ctx, hip[0], hip[1], knee[0], knee[1], legW + 2, INK); lineP(ctx, knee[0], knee[1], foot[0], foot[1], legW + 2, INK);
        fillP(ctx, INK, Math.round(foot[0]) - (f > 0 ? 2 : 3), Math.round(foot[1]) - 1, 6, 4);
      }
      lineP(ctx, hip[0], hip[1], knee[0], knee[1], legW, front ? pants : pantsD);
      lineP(ctx, knee[0], knee[1], mid[0], mid[1], legW, front ? pants : pantsD);
      lineP(ctx, mid[0], mid[1], foot[0], foot[1], legW, front ? cap : capD);
      fillP(ctx, INK, Math.round(foot[0]) - (f > 0 ? 1 : 2), Math.round(foot[1]), mini ? 2 : 4, mini ? 1 : 2);
    };
    const sh = [X + lean + f * 0, Y - 24 * sc + (lean ? 2 : 0) + drop];
    const arm = (a, front) => {
      const el = seg(sh, a, 5 * sc), hand = seg(sh, a, 9 * sc);
      if (OL) lineP(ctx, sh[0], sh[1], hand[0], hand[1], armW + 2, INK);
      lineP(ctx, sh[0], sh[1], el[0], el[1], armW, front ? shirt : shirtD);
      lineP(ctx, el[0], el[1], hand[0], hand[1], armW, SKIN);
      return hand;
    };
    const armBack = pose === 'throw' ? -2.4 + t * 3.6 : pose === 'run' ? -Math.sin(t) * 0.9 : pose === 'jump' ? -2.2 : pose === 'stumble' ? -2.6 : pose === 'bat' ? -1.2 : pose === 'duck' ? -1.3 : 0.3;
    const armFront = pose === 'throw' ? 0.9 - t * 1.2 : pose === 'run' ? Math.sin(t) * 0.9 : pose === 'jump' ? -2.6 : pose === 'stumble' ? -2.0 : pose === 'bat' ? -1.0 : pose === 'duck' ? -1.1 : -0.2;
    leg(L2, false);
    arm(armBack, false);
    // 몸통
    const tw = Math.max(3, Math.round(9 * sc)), th = Math.round(12 * sc) + 1, tx = Math.round(X + lean - tw / 2 + (f > 0 ? 0.5 : -0.5)), ty = Math.round(Y - 26 * sc) + drop;
    if (OL) fillP(ctx, INK, tx - 1, ty - 1, tw + 2, th + 1);
    fillP(ctx, shirt, tx, ty, tw, th - 1);
    fillP(ctx, shirtD, f > 0 ? tx : tx + tw - 1, ty, 1, th - 1);
    fillP(ctx, cap, tx, ty + th - 3, tw, 1); // 벨트
    if (!mini) fillP(ctx, cap, f > 0 ? tx + tw - 3 : tx + 2, ty + 1, 1, th - 5); // 단추 줄
    leg(L1, true);
    // 머리
    const map = mini ? HEAD_MINI : o.helmet ? HEAD_HELMET : HEAD_CAP;
    const pal = { R: cap, r: capD, W: o.dark ? '#6a7080' : '#ffffff', S: SKIN, s: SKIN_D, K: INK };
    const hv = sprite(map, pal, { flip: f < 0, outline: OL });
    const hx = X + lean + (mini ? 0 : f * 1);
    stamp(ctx, hv, hx, ty + (OL ? 2 : 1));
    const hand = arm(armFront, true);
    return { hand };
  }

  // ---------- 포수 (앞모습, 블로킹) ----------
  const CATCHER = [
    '.......RRRRRRRR.......',
    '.....RRRRRRRRRRRR.....',
    '....RRRRRRRRRRRRRR....',
    '....rRGGGGGGGGGGRr....',
    '....rRGSSGGGGSSGRr....',
    '....rRGGGGGGGGGGRr....',
    '.....RGGSSSSSSGGR.....',
    '.......GGGGGGGG.......',
    '...LLLNNNNNNNNNNLLL...',
    '..LLLNNNNNNNNNNNNLLL..',
    '..LLNNNNnNNNNnNNNNLL..',
    '..SSNNNNNNNNNNNNNNSS..',
    '..SSNNNNnNNNNnNNNNSS..',
    '..SS.NNNNNNNNNNNN.SS..',
    '...LLLNNNNNNNNNNLLL...',
    '..LLLLLLL....LLLLLLL..',
    '.RRRRRLL......LLRRRRR.',
    '.RRRRRR........RRRRRR.',
    '.rRRRRR........RRRRRr.',
    '.rRRRRR........RRRRRr.',
    '.KKKKKK........KKKKKK.',
  ];
  const CATCHER_PAL = { R: RED, r: RED_D, G: '#5b6273', S: SKIN, N: '#24304a', n: '#3a4a6b', L: '#cfd5df', K: INK };
  function catcher(ctx, x, y, dive, k, scale) {
    dive = dive || 0; k = k || 0; const sc = scale || 2;
    const cv = sprite(CATCHER, { ...CATCHER_PAL, R: TEAM, r: TEAM_D });
    const shift = Math.round(dive * k * 8), shear = dive * k * 0.6;
    stamp(ctx, cv, q(x) + shift * sc - Math.round(shear * cv.height * 0.5) * sc, q(y), { shear, scale: sc });
    const gx = x + dive * k * 40 * sc, gy = dive ? y - 16 * sc + k * 4 * sc : y - 18 * sc + k * 8 * sc;
    glove(ctx, gx, gy, sc);
  }

  // ---------- 효과 ----------
  function createFx() {
    const parts = [], pops = [];
    return {
      burst(x, y, color, n, speed) {
        for (let i = 0; i < (n || 14); i++) {
          const a = Math.random() * Math.PI * 2, v = (speed || 0.12) * (0.4 + Math.random());
          parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.05, life: 1, color: color || '#ffd23f', r: Math.random() < 0.4 ? 2 : 1 });
        }
      },
      dust(x, y, n) {
        for (let i = 0; i < (n || 8); i++) parts.push({ x, y, vx: (Math.random() - 0.5) * 0.12, vy: -Math.random() * 0.06, life: 0.8, color: Math.random() < 0.5 ? '#d6aa78' : '#b98a5a', r: 2, dust: true });
      },
      pop(s, x, y, color, size) { pops.push({ s, x, y, color: color || '#ffd23f', size: size || 24, t: 0 }); },
      draw(ctx, dt) {
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i];
          p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.dust ? 0.00005 : 0.00025) * dt; p.life -= dt / (p.dust ? 700 : 600);
          if (p.life <= 0) { parts.splice(i, 1); continue; }
          const sz = p.dust ? (p.life > 0.4 ? 2 : 1) : p.r;
          fillP(ctx, p.color, q(p.x), q(p.y), sz, sz);
        }
        for (let i = pops.length - 1; i >= 0; i--) {
          const p = pops[i]; p.t += dt;
          if (p.t > 900) { pops.splice(i, 1); continue; }
          const k = p.t / 900;
          textAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
          label(ctx, p.s, p.x, p.y - Math.round(k * 13) * 2, p.size, p.color);
          textAlpha = 1;
        }
      },
    };
  }

  // 폰트 미리 불러오기 (첫 화면에서 글자가 늦게 바뀌는 것 방지)
  if (root.document && document.fonts && document.fonts.load) document.fonts.load(`700 12px Galmuri11`).catch(() => {});

  root.GameArt = {
    W, H, PW, PH, RED, INK, setTeamColor, setCheer, cheerFlash, q, begin, flush, text, label, rect, frame, line, ellipse, ring, poly,
    sprite, stamp, sky, clouds, stands, grass, dirt, shadow, scoreboard, ball, trail, glove, bird, can, poop,
    player, catcher, createFx, seeded, fillP, lineP,
  };
})(this);
