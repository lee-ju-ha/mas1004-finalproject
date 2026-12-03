// 미니게임 공통 그래픽: 야구장 배경, 캐릭터(빨간 헬멧), 전광판, 공·글러브, 효과(파티클·점수 팝업)
(function (root) {
  const W = 480, H = 320;
  const RED = '#c8102e', RED_D = '#8e0b20', SKIN = '#f2c79b', SKIN_D = '#d9a676', INK = '#1b1f2a';
  const FONT = '"Noto Sans KR", system-ui, sans-serif';

  // 같은 모양이 매번 나오도록 하는 고정 난수
  function seeded(seed) { let s = seed; return () => (s = s * 16807 % 2147483647) / 2147483647; }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // 외곽선 있는 굵은 글자 (배경 위에서도 잘 보이게)
  function label(ctx, s, x, y, size, color, align) {
    ctx.font = `900 ${size}px ${FONT}`;
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size / 5); ctx.strokeStyle = 'rgba(15,18,28,0.85)';
    ctx.strokeText(s, x, y);
    ctx.fillStyle = color || '#fff'; ctx.fillText(s, x, y);
    ctx.textBaseline = 'alphabetic';
  }
  function text(ctx, s, x, y, size, color, align, weight) {
    ctx.font = `${weight || 700} ${size}px ${FONT}`;
    ctx.textAlign = align || 'center'; ctx.fillStyle = color || '#fff'; ctx.fillText(s, x, y);
  }

  // ---------- 배경 ----------
  function sky(ctx, top, bottom, h) {
    const g = ctx.createLinearGradient(0, 0, 0, h || H);
    g.addColorStop(0, top || '#5fb4ef'); g.addColorStop(1, bottom || '#bfe6fb');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, h || H);
  }
  function clouds(ctx, t, y0) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 4; i++) {
      const x = ((i * 150 + t * 0.008 * (i % 2 ? 1 : 0.6)) % (W + 160)) - 80, y = (y0 || 50) + (i % 2) * 22;
      ctx.beginPath(); ctx.ellipse(x, y, 34, 11, 0, 0, Math.PI * 2); ctx.ellipse(x + 22, y - 7, 22, 11, 0, 0, Math.PI * 2); ctx.ellipse(x - 20, y - 3, 18, 9, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 관중석 + 외야 펜스. y: 관중석 위쪽, h: 높이, scroll: 가로 이동(러너용)
  function stands(ctx, y, h, scroll) {
    ctx.fillStyle = '#23324d'; ctx.fillRect(0, y, W, h);
    // 지붕 조명
    ctx.fillStyle = '#34486c'; ctx.fillRect(0, y, W, 6);
    const rnd = seeded(7), colors = ['#f4f4f4', '#ffcf5a', RED, '#9ec5ff', '#ffd9b8', '#e86b7f'];
    const rows = Math.max(2, Math.floor((h - 12) / 9));
    const off = ((scroll || 0) * 0.25) % 12;
    for (let r = 0; r < rows; r++) {
      for (let x = -12 + (r % 2) * 6; x < W + 12; x += 12) {
        ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
        ctx.beginPath(); ctx.arc(x - off, y + 12 + r * 9, 3.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    // 펜스
    ctx.fillStyle = '#1f6b3a'; ctx.fillRect(0, y + h, W, 12);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(0, y + h, W, 2);
  }
  // 잔디 (깎은 줄무늬)
  function grass(ctx, y, h, stripe, scroll) {
    ctx.fillStyle = '#3f9a55'; ctx.fillRect(0, y, W, h);
    ctx.fillStyle = '#378c4c';
    const s = stripe || 40, off = ((scroll || 0) % (s * 2) + s * 2) % (s * 2);
    for (let x = -off; x < W; x += s * 2) ctx.fillRect(x, y, s, h);
  }
  function dirt(ctx, x, y, w, h) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#d39a5e'); g.addColorStop(1, '#bf844a');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  }

  // ---------- 전광판 점수판 ----------
  // pips: 5개 결과 배열 (true 성공 / false 실패 / null 아직), score: 현재 점수
  function scoreboard(ctx, title, pips, score, level) {
    ctx.fillStyle = '#10131b'; ctx.fillRect(0, 0, W, 30);
    ctx.fillStyle = RED; ctx.fillRect(0, 28, W, 2);
    text(ctx, title, 12, 20, 13, '#fff', 'left', 800);
    // 시도 표시등
    const n = pips.length, gap = 18, x0 = W / 2 - (n - 1) * gap / 2;
    for (let i = 0; i < n; i++) {
      const p = pips[i];
      ctx.fillStyle = p === true ? '#3ddc84' : p === false ? '#ff4d5e' : '#3a4152';
      ctx.beginPath(); ctx.arc(x0 + i * gap, 15, 5.5, 0, Math.PI * 2); ctx.fill();
      if (p === true || p === false) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(x0 + i * gap - 1.5, 13, 1.8, 0, Math.PI * 2); ctx.fill(); }
    }
    // LED 점수
    rr(ctx, W - 118, 5, 64, 20, 4); ctx.fillStyle = '#000'; ctx.fill();
    ctx.font = `700 15px "Courier New", monospace`; ctx.textAlign = 'right'; ctx.fillStyle = '#ffd23f';
    ctx.fillText(String(Math.round(score * 10) / 10), W - 60, 20);
    text(ctx, `Lv.${level}`, W - 10, 20, 12, '#9aa3b5', 'right', 700);
  }

  // ---------- 물건 ----------
  function ball(ctx, x, y, r, spin) {
    r = r || 7;
    ctx.save(); ctx.translate(x, y); ctx.rotate(spin || 0);
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#dcdcdc');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d4283c'; ctx.lineWidth = Math.max(1, r / 6);
    ctx.beginPath(); ctx.arc(-r * 1.1, 0, r * 0.85, -0.75, 0.75); ctx.stroke();
    ctx.beginPath(); ctx.arc(r * 1.1, 0, r * 0.85, Math.PI - 0.75, Math.PI + 0.75); ctx.stroke();
    ctx.restore();
  }
  function shadow(ctx, x, y, rx, alpha) {
    ctx.fillStyle = `rgba(0,0,0,${alpha == null ? 0.22 : alpha})`;
    ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.35, 0, 0, Math.PI * 2); ctx.fill();
  }
  // 공 궤적 (최근 위치들)
  function trail(ctx, pts, r) {
    for (let i = 0; i < pts.length; i++) {
      const a = (i + 1) / pts.length;
      ctx.fillStyle = `rgba(255,255,255,${a * 0.35})`;
      ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, (r || 6) * a, 0, Math.PI * 2); ctx.fill();
    }
  }
  function glove(ctx, x, y, s, angle) {
    s = s || 1;
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle || 0); ctx.scale(s, s);
    ctx.fillStyle = '#8a4b22';
    ctx.beginPath(); ctx.moveTo(-16, 8); ctx.quadraticCurveTo(-20, -10, -10, -16); ctx.quadraticCurveTo(0, -22, 10, -16);
    ctx.quadraticCurveTo(20, -10, 16, 8); ctx.quadraticCurveTo(0, 16, -16, 8); ctx.fill();
    ctx.fillStyle = '#a8612f';
    ctx.beginPath(); ctx.ellipse(0, -2, 9, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5c2f12'; ctx.lineWidth = 1.5;
    for (let i = -8; i <= 8; i += 4) { ctx.beginPath(); ctx.moveTo(i, -15); ctx.lineTo(i * 0.8, -6); ctx.stroke(); }
    ctx.restore();
  }

  // ---------- 캐릭터 ----------
  // 옆모습 선수. o: { facing: 1|-1, pose: 'stand'|'run'|'throw'|'jump'|'stumble', t: 애니메이션 값, s: 크기, helmet: true면 헬멧, cap 기본 }
  function player(ctx, x, y, o) {
    o = o || {};
    const f = o.facing || 1, s = o.s || 1, t = o.t || 0, pose = o.pose || 'stand';
    ctx.save(); ctx.translate(x, y); ctx.scale(s * f, s);
    if (pose === 'stumble') ctx.rotate(0.45);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // 다리: 허벅지 + 정강이 (무릎이 굽혀짐). a = 허벅지 각도(+는 뒤로), k = 무릎 굽힘
    const cap = o.dark ? '#1b1f2a' : RED, capD = o.dark ? '#000' : RED_D, pants = o.dark ? ['#3a3f4b', '#2b2f39'] : ['#e9ecf2', '#cfd5df'];
    const shirt = o.dark ? '#3a3f4b' : '#f7f8fb', arms = o.dark ? ['#454b58', '#353a45'] : ['#f4f6fa', '#dfe3ea'];
    let L1 = [0, 0], L2 = [0, 0];
    if (pose === 'run' || pose === 'stumble') {
      const legAt = ph => [Math.sin(ph) * 0.75, 0.15 + Math.max(0, -Math.cos(ph)) * 1.3];
      L1 = legAt(t); L2 = legAt(t + Math.PI);
    }
    if (pose === 'jump') { L1 = [-0.9, 1.5]; L2 = [0.35, 1.0]; }
    if (pose === 'throw') { const k = Math.min(1, t * 1.5); L1 = [-0.7 * k, 0.35]; L2 = [0.15 + 0.5 * k, 0.5]; }
    const leg = (L, front) => {
      ctx.save(); ctx.translate(0, -26); ctx.rotate(L[0]);
      ctx.strokeStyle = front ? pants[0] : pants[1]; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 11); ctx.stroke();
      ctx.translate(0, 11); ctx.rotate(L[1]);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 5); ctx.stroke();
      ctx.strokeStyle = cap; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(0, 11); ctx.stroke(); // 스타킹
      ctx.translate(0, 11); ctx.rotate(-L[0] - L[1]); // 신발은 땅과 나란히
      ctx.fillStyle = INK; rr(ctx, -4, -1, 11, 5, 2); ctx.fill();
      ctx.restore();
    };
    leg(L2, false);
    // 뒤팔
    const armBack = pose === 'throw' ? -2.4 + t * 3.6 : pose === 'run' ? -Math.sin(t) * 0.9 : pose === 'jump' ? -2.2 : 0.3;
    const arm = (a, front) => {
      ctx.save(); ctx.translate(2, -46); ctx.rotate(a);
      ctx.strokeStyle = front ? arms[0] : arms[1]; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 12); ctx.stroke();
      ctx.strokeStyle = SKIN; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, 19); ctx.stroke();
      ctx.restore();
    };
    arm(armBack, false);
    // 몸통 (유니폼)
    ctx.fillStyle = shirt; rr(ctx, -9, -52, 19, 28, 6); ctx.fill();
    ctx.strokeStyle = '#d6dbe4'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = cap; ctx.fillRect(-9, -30, 19, 4); // 벨트
    ctx.fillStyle = cap; ctx.fillRect(-1, -50, 2, 20); // 단추 줄
    leg(L1, true);
    // 머리
    ctx.fillStyle = SKIN; ctx.beginPath(); ctx.arc(1, -61, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = SKIN_D; ctx.beginPath(); ctx.arc(-6, -60, 3, 0, Math.PI * 2); ctx.fill(); // 귀
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(6, -62, 1.4, 0, Math.PI * 2); ctx.fill(); // 눈
    // 모자 / 헬멧
    ctx.fillStyle = cap;
    if (o.helmet) {
      ctx.beginPath(); ctx.arc(1, -63, 10.5, Math.PI * 1.02, Math.PI * 2.05); ctx.fill();
      ctx.fillStyle = capD; ctx.beginPath(); ctx.arc(-5, -60, 5, 0, Math.PI * 2); ctx.fill(); // 귀 덮개
      ctx.fillStyle = cap; rr(ctx, 4, -65, 13, 4, 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(1, -64, 9.5, Math.PI, Math.PI * 2); ctx.fill();
      rr(ctx, 4, -66, 12, 3.5, 1.5); ctx.fill();
      ctx.fillStyle = o.dark ? '#5a6070' : '#fff'; ctx.beginPath(); ctx.arc(0, -69, 2.4, 0, Math.PI * 2); ctx.fill(); // 모자 로고 자리
    }
    // 앞팔
    const armFront = pose === 'throw' ? 0.9 - t * 1.2 : pose === 'run' ? Math.sin(t) * 0.9 : pose === 'jump' ? -2.6 : -0.2;
    arm(armFront, true);
    if (o.glove) glove(ctx, 2 + Math.sin(armFront) * -18, -46 + Math.cos(armFront) * 18, 0.55);
    ctx.restore();
  }

  // 앞모습 포수 (블로킹). dive: -1 왼쪽, 0 가운데, 1 오른쪽, k: 0~1 동작 정도
  function catcher(ctx, x, y, dive, k) {
    const lean = (dive || 0) * (k || 0);
    ctx.save(); ctx.translate(x + lean * 40, y); ctx.rotate(lean * 0.5);
    ctx.lineCap = 'round';
    // 무릎 보호대(다리)
    ctx.strokeStyle = '#2b3345'; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(-14, -10); ctx.lineTo(-26, 12); ctx.moveTo(14, -10); ctx.lineTo(26, 12); ctx.stroke();
    ctx.strokeStyle = RED; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(-22, 4); ctx.lineTo(-27, 14); ctx.moveTo(22, 4); ctx.lineTo(27, 14); ctx.stroke();
    // 몸 + 가슴 보호대
    ctx.fillStyle = '#eef1f6'; rr(ctx, -22, -46, 44, 40, 12); ctx.fill();
    ctx.fillStyle = '#2b3345'; rr(ctx, -17, -44, 34, 34, 10); ctx.fill();
    ctx.strokeStyle = '#46516a'; ctx.lineWidth = 2;
    for (let i = -34; i < -12; i += 7) { ctx.beginPath(); ctx.moveTo(-14, i); ctx.lineTo(14, i); ctx.stroke(); }
    // 팔과 미트
    ctx.strokeStyle = '#eef1f6'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-20, -36); ctx.lineTo(-30, -18); ctx.moveTo(20, -36); ctx.lineTo(28, -20); ctx.stroke();
    glove(ctx, -2, -6, 0.9);
    // 헬멧 + 마스크
    ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(0, -60, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = RED_D; ctx.beginPath(); ctx.arc(0, -60, 15, 0.2, Math.PI - 0.2); ctx.fill();
    ctx.fillStyle = SKIN; ctx.beginPath(); ctx.arc(0, -57, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1b1f2a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-10, -60); ctx.lineTo(10, -60); ctx.moveTo(-10, -55); ctx.lineTo(10, -55); ctx.moveTo(-8, -50); ctx.lineTo(8, -50);
    ctx.moveTo(0, -64); ctx.lineTo(0, -48); ctx.stroke();
    ctx.restore();
  }

  // ---------- 효과 ----------
  function createFx() {
    const parts = [], pops = [];
    return {
      burst(x, y, color, n, speed) {
        for (let i = 0; i < (n || 14); i++) {
          const a = Math.random() * Math.PI * 2, v = (speed || 0.12) * (0.4 + Math.random());
          parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.05, life: 1, color: color || '#ffd23f', r: 1.5 + Math.random() * 2.5 });
        }
      },
      dust(x, y, n) {
        for (let i = 0; i < (n || 8); i++) parts.push({ x, y, vx: (Math.random() - 0.5) * 0.12, vy: -Math.random() * 0.06, life: 0.8, color: 'rgba(214,170,120,0.9)', r: 2 + Math.random() * 3, dust: true });
      },
      pop(s, x, y, color, size) { pops.push({ s, x, y, color: color || '#ffd23f', size: size || 20, t: 0 }); },
      draw(ctx, dt) {
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i];
          p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.dust ? 0.00005 : 0.00025) * dt; p.life -= dt / (p.dust ? 700 : 600);
          if (p.life <= 0) { parts.splice(i, 1); continue; }
          ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (p.dust ? 2 - p.life : 1), 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
        for (let i = pops.length - 1; i >= 0; i--) {
          const p = pops[i]; p.t += dt;
          if (p.t > 900) { pops.splice(i, 1); continue; }
          const k = p.t / 900, scale = k < 0.15 ? 0.6 + k / 0.15 * 0.5 : 1.1 - Math.min(0.1, (k - 0.15));
          ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
          label(ctx, p.s, p.x, p.y - k * 26, Math.round(p.size * scale), p.color);
        }
        ctx.globalAlpha = 1;
      },
    };
  }

  root.GameArt = { W, H, RED, label, text, rr, sky, clouds, stands, grass, dirt, scoreboard, ball, shadow, trail, glove, player, catcher, createFx, seeded };
})(this);
