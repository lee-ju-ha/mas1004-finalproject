// AI(LLM) 연결. 프롬프트는 여기서(prompts.js) 만들고, 게임 서버가 키를 붙여 BAZE API Gateway로 전달한다.
// 서버: dev-server.js(Node) 또는 serve.ps1(Windows, 설치 없이 실행)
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

  async function call(kind, payload, retry = 1) {
    if (!(await available())) return null;
    try {
      const p = GamePrompts.buildPrompt(kind, payload);
      const res = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ system: p.system, user: p.user, maxTokens: p.maxTokens }),
      });
      if (!res.ok) return retry > 0 ? call(kind, payload, retry - 1) : null; // 가끔 빈 응답이 와서 한 번만 다시 시도
      const data = await res.json();
      const done = GamePrompts.finishSentences(data.text);
      if (done.cut && retry > 0) return call(kind, payload, retry - 1); // 문장 중간에서 끊긴 답은 한 번 다시 받는다
      return done.text; // 그래도 끊기면 완성된 문장까지만 (하나도 없으면 null → 기본 문장)
    } catch (e) { return null; }
  }

  root.GameAI = {
    available,
    mission: (state, mission, ctx) => call('mission', { state, mission, ctx }), // 말풍선 미션 문장 (목표·보상은 게임이 정함)
    todayLook: (state, game, match, look) => call('today', { state, game, match, look }), // 경기 후 오늘의 닮은꼴 이유
    commentary: (state, game, match) => call('commentary', { state, game, match }), // (예전) 경기 문자중계
    seasonCoach: (state, report) => call('season', { state, report }),     // 5경기마다 시즌 리포트 코치 한마디
    matchReason: (state, match) => call('match-reason', { state, match }), // KBO 매칭 이유
    coachFeedback: (state, report) => call('coach', { state, report }),    // 주간 코치 피드백
  };
})(this);
