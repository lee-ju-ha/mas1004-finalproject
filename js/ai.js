// AI(LLM) 연결. 게임 서버(server.js)가 BAZE API Gateway를 대신 호출한다.
// 서버 없이 열었거나(파일로 열기, 플레이 링크) 호출이 실패하면 null → 게임이 기본 문장을 사용.
(function (root) {
  let ready = null; // AI 사용 가능 여부 (한 번만 확인)
  function available() {
    if (!ready) {
      ready = (location.protocol.startsWith('http')
        ? fetch('/api/health').then(r => r.ok ? r.json() : null).then(d => Boolean(d && d.ai)).catch(() => false)
        : Promise.resolve(false));
    }
    return ready;
  }

  async function call(kind, payload) {
    if (!(await available())) return null;
    try {
      const res = await fetch('/api/' + kind, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.text || null;
    } catch (e) { return null; }
  }

  root.GameAI = {
    available,
    commentary: (state, game) => call('commentary', { state, game }),     // 개막전 문자중계
    matchReason: (state, match) => call('match-reason', { state, match }), // KBO 매칭 이유
    coachFeedback: (state, report) => call('coach', { state, report }),    // 주간 코치 피드백
  };
})(this);
