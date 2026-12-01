// AI(LLM) 연결 자리. API가 정해지면 여기만 채우면 된다.
// 각 함수는 문자열(또는 문자열 배열)을 돌려주고, 실패하거나 준비가 안 됐으면 null → 게임이 기본 문장을 사용.
(function (root) {
  const ENABLED = false; // API 연결 후 true

  async function call(kind, payload) {
    if (!ENABLED) return null;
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
    commentary: (state, game) => call('commentary', { state, game }),     // 개막전 문자중계
    matchReason: (state, match) => call('match-reason', { state, match }), // KBO 매칭 이유
    coachFeedback: (state, report) => call('coach', { state, report }),    // 주간 코치 피드백
  };
})(this);
