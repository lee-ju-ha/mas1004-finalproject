// AI 프롬프트 만들기 (브라우저와 node 테스트에서 사용). 게임 결과 숫자는 게임이 정하고, AI는 문장만 만든다.
(function (root) {
const isNode = typeof module !== 'undefined' && module.exports;
const { STATS, POSITIONS } = isNode ? require('./data.js') : root.GameData;
const L = isNode ? require('./logic.js') : root.GameLogic;

const EVENT_KO = {
  K: '삼진', BB: '볼넷', HIT: '안타', DOUBLE: '2루타', HR: '홈런', OUT: '범타 아웃',
  NICE_PLAY: '호수비', ROUTINE: '평범한 수비 처리', ERROR: '실책', END_INNING: '이닝 종료',
};

function clean(s, max) { return String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').slice(0, max || 20); }

function playerLine(state) {
  const pos = POSITIONS[state.position];
  const levels = pos.stats.map(s => `${STATS[s].name} ${state.xp[s]}/${L.RULES.MAX_XP}`).join(', ');
  const counts = pos.stats.map(s => `${STATS[s].training} ${state.counts[s] || 0}회`).join(', ');
  const season = state.mode === 'season';
  return `선수 이름: ${clean(state.name, 10)} / 포지션: ${pos.name}\n${season ? '현재' : '최종'} 경험치(50점 만점): ${levels}\n${season ? '지금까지' : `${L.RULES.WEEKS}주`} 훈련 횟수: ${counts}`;
}

function eventText(game, name) {
  return game.events.map(e => {
    let t = `${e.inning}회 ${EVENT_KO[e.type] || e.type}`;
    if (e.type === 'HR' && game.kind === 'pitcher') t += ` 허용 (${e.runs}실점)`;
    else if (e.type === 'HR' || e.type === 'DOUBLE' || e.type === 'HIT') t += game.kind === 'pitcher' ? ' 허용' : (e.rbi ? ` (${e.rbi}타점)` : '');
    else if (e.type === 'END_INNING') t += ` (이번 이닝 ${e.runs}실점)`;
    else if (e.stat) t += ` (${STATS[e.stat].name})`;
    if (game.kind === 'pitcher' && (e.type === 'K' || e.type === 'BB')) t += ` (${name}가 상대 타자에게)`;
    return t;
  }).join('\n');
}

const SYSTEM_BASE = '너는 한국 프로야구(KBO) 게임 속 캐릭터다. 반드시 한국어로만 쓰고, 주어진 사실과 숫자만 사용하며 새로운 기록이나 사건을 지어내지 않는다. 마크다운, 따옴표, 이모지는 쓰지 않는다.';

function buildPrompt(kind, payload) {
  const state = payload.state;
  if (!state || !POSITIONS[state.position]) throw new Error('bad state');
  const name = clean(state.name, 10);

  if (kind === 'commentary') {
    const game = payload.game;
    return {
      maxTokens: 1500,
      system: `${SYSTEM_BASE} 너는 생동감 있는 라디오 야구 캐스터다.`,
      user: `${playerLine(state)}\n\n${payload.match ? `오늘은 시즌 ${payload.match.no}번째 경기, ${clean(payload.match.myTeam)} 대 ${clean(payload.match.opp)}. 최종 스코어 ${payload.match.us}:${payload.match.them} (${payload.match.resultLabel}).` : '오늘은 개막전이다.'} 아래 사건 목록 순서대로 문자중계를 써라.\n규칙:\n- 첫 줄은 경기 시작 멘트(${payload.match ? '두 팀 이름과 이 선수를 소개' : '스프링캠프에서 갈고닦은 점을 짧게 언급'}).\n- 그다음 사건 하나당 정확히 한 줄, 각 줄은 "N회"로 시작.\n- 사건 목록에 없는 안타, 홈런, 점수는 절대 추가하지 마라.\n- 마지막 줄은 "[경기 종료]"로 시작해 ${payload.match ? `최종 스코어 ${payload.match.us}:${payload.match.them}, ` : ''}오늘 성적(${L.lineSummary(payload.game)})과 평가(${payload.match ? game.rating.label.replace('개막전 ', '').replace('데뷔', '경기') : game.rating.label})를 담아라.\n- 한 줄은 60자 이내.\n\n사건 목록:\n${eventText(game, name)}`,
    };
  }

  if (kind === 'today') {
    const m = payload.look, p = m.player, x = payload.match;
    return {
      maxTokens: 1000,
      system: `${SYSTEM_BASE} 너는 친근한 야구 해설위원이다.`,
      user: `선수 이름: ${name} / 포지션: ${POSITIONS[state.position].name}\n오늘 시즌 ${x.no}번째 경기 ${clean(x.myTeam)} 대 ${clean(x.opp)}, 최종 스코어 ${x.us}:${x.them} (${x.resultLabel}).\n오늘 이 선수의 기록: ${L.lineSummary(payload.game)}\n${m.hook ? `가장 눈에 띈 점: ${clean(m.hook, 40)}` : '오늘은 눈에 띄는 기록이 없었다.'}\n\n오늘 경기만 보고 고른 닮은 실제 KBO 선수: ${clean(p.name)}(${clean(p.type)}). 특징: ${clean(p.style, 60)}. 2026 기록: ${clean(p.record || '정보 없음', 80)}.\n\n오늘 기록을 근거로 왜 이 선수를 닮았는지 정확히 3문장, 전체 180자 이내로 써라. 1문장은 오늘 기록, 2문장은 그 선수의 특징이나 2026 기록과 닮은 점, 3문장은 다음 경기 응원으로 끝내라. 위 정보 외에 실제 선수나 경기에 대한 새로운 사실은 쓰지 마라. 사람 이름 뒤에는 항상 '선수'를 붙여 '${name} 선수', '${clean(p.name)} 선수'처럼 쓰고, 조사도 '선수'에 맞춰라(예: 선수는, 선수를).`,
    };
  }

  if (kind === 'match-reason') {
    const p = payload.match.player;
    const vec = payload.match.vector.map(v => Math.round(v * 100));
    const stats = POSITIONS[state.position].stats;
    return {
      maxTokens: 1200,
      system: `${SYSTEM_BASE} 너는 친근한 야구 스카우트다.`,
      user: `${playerLine(state)}\n훈련 비율: ${STATS[stats[0]].name} ${vec[0]}%, ${STATS[stats[1]].name} ${vec[1]}%, 체력 ${vec[2]}%\n${state.mode === 'season' ? `시즌 전적: ${state.record.W}승 ${state.record.D}무 ${state.record.L}패 (${state.games.length}경기)` : `개막전 성적: ${payload.state.openingGame ? L.lineSummary(payload.state.openingGame) : '없음'}`}\n\n이 선수와 가장 닮은 실제 KBO 선수로 ${clean(p.name)}(${clean(p.type)})가 뽑혔다. 그 선수의 특징: ${clean(p.style, 60)}. 2026 기록: ${clean(p.record || '정보 없음', 80)}.\n\n왜 닮았는지 3문장, 전체 200자 이내로 설명해라. 플레이어의 훈련 비율을 근거로 들고, 위에 적힌 정보 외에 실제 선수에 대한 새로운 사실은 쓰지 마라. 마지막 문장은 격려로 끝내라. 사람 이름 뒤에는 항상 '선수'를 붙여 '${clean(state.name, 10)} 선수', '${clean(p.name)} 선수'처럼 쓰고, 조사도 '선수'에 맞춰라(예: 선수는, 선수를).`,
    };
  }

  if (kind === 'coach') {
    const r = payload.report;
    const stats = POSITIONS[state.position].stats;
    const week = (state.history || []).filter(h => L.weekOf(h.day) === r.week);
    const detail = stats.map(s => {
      const hs = week.filter(h => h.stat === s);
      const avg = hs.length ? Math.round(hs.reduce((a, h) => a + h.score, 0) / hs.length) : '-';
      return `${STATS[s].training}: ${hs.length}회, 평균 점수 ${avg}/50, 경험치 ${(r.xp || {})[s] ?? '-'}/${L.RULES.MAX_XP}${r.gains[s] ? ` (이번 주 +${r.gains[s]})` : ''}`;
    }).join('\n');
    return {
      maxTokens: 1000,
      system: `${SYSTEM_BASE} 너는 스프링캠프의 노련한 코치다. 반말로 짧고 따뜻하게 말한다.`,
      user: `${playerLine(state)}\n\n${r.week}주차 훈련 결과 (총 ${L.RULES.WEEKS}주 중):\n${detail}\n주간 평균 점수 ${r.avgScore}/50, 휴식 전 피로도 ${state.fatigue}%\n\n이번 주를 돌아보는 코치 한마디를 2~3문장으로 해라. 잘한 점 하나, 다음 주에 신경 쓸 점 하나를 구체적으로 말해라.${r.week >= L.RULES.WEEKS ? ' 이번이 마지막 주이니 개막전을 앞둔 응원으로 끝내라.' : ''}`,
    };
  }
  if (kind === 'season') {
    const r = payload.report, stats = POSITIONS[state.position].stats;
    const detail = stats.map(s => `${STATS[s].training}: ${r.counts[s] || 0}회 (경험치 +${r.gains[s] || 0}, 현재 ${r.xp[s]}/${L.RULES.MAX_XP})`).join('\n');
    return {
      maxTokens: 1000,
      system: `${SYSTEM_BASE} 너는 프로야구 팀의 노련한 코치다. 반말로 짧고 따뜻하게 말한다.`,
      user: `${playerLine(state)}\n\n시즌 리포트 ${r.no}: ${r.fromGame}~${r.toGame}번째 경기 ${r.rec.W}승 ${r.rec.D}무 ${r.rec.L}패 (득점 ${r.runsFor}, 실점 ${r.runsAgainst}). 시즌 전체 ${r.total.W}승 ${r.total.D}무 ${r.total.L}패.\n이 선수의 ${r.rate.label}: 이번 ${r.toGame - r.fromGame + 1}경기 ${r.rate.period}, 시즌 전체 ${r.rate.season}\n이 선수의 경기별 성적:\n${r.lines.map((x, i) => `${r.fromGame + i}번째: ${clean(x, 80)}`).join('\n')}\n같은 기간 훈련 ${r.trainings}회, 평균 점수 ${r.avgScore}/50:\n${detail}\n\n이 ${r.toGame - r.fromGame + 1}경기를 돌아보는 코치 한마디를 3문장 이내로 해라. ${r.rate.label}을 한 번 언급하고, 잘한 점 하나, 다음 경기들에 신경 쓸 점 하나(어떤 훈련)를 구체적으로 말해라.`,
    };
  }
  if (kind === 'mission') {
    const m = payload.mission, x = payload.ctx || {}, rival = m.from === 'rival';
    // 코치와 라이벌은 말투가 확실히 달라야 한다 (사용자 강조, 12/14)
    const who = rival
      ? `너는 다음 상대 팀 ${clean(x.opp)}의 거만한 라이벌 선수다. 반말로 비꼬고 도발한다. 상대를 깎아내리듯 말하고 자기 팀 자랑을 하며, "~냐?", "~거든", "~겠지" 같은 말끝을 쓴다. "못 할걸"이라는 말은 쓰지 않는다. 응원이나 칭찬은 절대 하지 않는다(칭찬해도 비꼬듯). 욕설·외모·실제 인물 비하는 하지 않는다.`
      : '너는 이 선수가 속한 프로야구 팀의 따뜻한 코치다. 반말로 다정하게 격려하고 믿어 준다. "~하자", "~해 보자", "믿는다", "잘했어" 같은 말을 쓰고, 부족한 점도 감싸 주듯 말한다. 비꼬거나 도발하지 않는다.';
    return {
      maxTokens: 1200,
      system: `${SYSTEM_BASE} ${who}`,
      user: `${playerLine(state)}\n시즌 전적: ${state.record.W}승 ${state.record.D}무 ${state.record.L}패 (${state.games.length}경기)${x.last ? `\n지난 경기: ${clean(x.last, 120)}` : '\n아직 경기를 하지 않았다.'}${x.opp ? `\n다음 상대: ${clean(x.opp)}` : ''}\n\n이 선수에게 줄 미션: ${clean(m.goal, 40)} (성공하면 ${m.reward}코인)\n\n이 미션을 내주는 말풍선 문장을 정확히 4문장, 전체 200자 이내로 써라.\n1문장: 지난 경기 결과(없으면 시즌 시작)를 구체적으로 짚는다.\n2문장: 능력치(50점 만점) 중 높은 것이나 낮은 것을 숫자와 함께 짚는다.\n3문장: 미션 목표를 그대로 말한다.\n4문장: ${rival ? `"너가 못한다에 ${m.reward}코인 건다."처럼 보상 코인을 내기에 건 듯 도발한다` : '믿는다는 응원과 함께 보상 코인을 말한다'}.\n네 말투(${rival ? '거만한 라이벌의 도발' : '따뜻한 코치의 격려'})가 4문장 모두에서 분명히 드러나야 한다.\n목표 숫자나 보상을 바꾸지 마라.`,
    };
  }
  throw new Error('unknown kind');
}

// AI 답이 한도에 걸려 문장 중간에서 끊기면(12/22 "체력 모두 50점"에서 끊김) 마지막 완성 문장까지만 남긴다.
// 돌려주는 값: { text, cut } — text는 완성된 문장들(없으면 null), cut은 잘라낸 게 있었는지
const SENTENCE_END = /[.!?…~)」』\]]["'”’]?$|[다요까자지네죠라걸냐야어아]$/;
function finishSentences(raw) {
  const t = String(raw == null ? '' : raw).trim();
  if (!t) return { text: null, cut: false };
  if (SENTENCE_END.test(t)) return { text: t, cut: false };
  const m = t.match(/^[\s\S]*[.!?…~]["'”’]?(?=\s|$)/);
  return { text: m ? m[0].trim() : null, cut: true };
}

if (isNode) module.exports = { buildPrompt, finishSentences };
else root.GamePrompts = { buildPrompt, finishSentences };
})(this);
