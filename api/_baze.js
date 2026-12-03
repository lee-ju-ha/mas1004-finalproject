// Vercel 서버 함수 공통: BAZE API Gateway 호출. 키는 Vercel 환경 변수 BAZE_API_KEY에만 둔다.
const API_URL = 'https://factchat-cloud.mindlogic.ai/v1/gateway/chat/completions/';
const MODEL = process.env.BAZE_MODEL || 'claude-sonnet-5';

async function askModel(system, user, maxTokens) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const res = await fetch(API_URL, {
      method: 'POST', signal: ctrl.signal,
      headers: { Authorization: `Bearer ${process.env.BAZE_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, temperature: 0.9,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
    });
    if (!res.ok) throw new Error(`API ${res.status}`);
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error('empty response');
    return String(text).trim();
  } finally { clearTimeout(timer); }
}

// 요청 검사: 게임이 보내는 크기를 넘으면 거절 (키 남용 방지)
function validate(body) {
  const { system, user, maxTokens } = body || {};
  if (typeof system !== 'string' || typeof user !== 'string' || system.length > 3000 || user.length > 8000) return null;
  return { system, user, maxTokens: Math.min(2000, Number(maxTokens) || 800) };
}

module.exports = { askModel, validate, MODEL };
