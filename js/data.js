// 게임 데이터: 포지션, 능력치(훈련), KBO 선수 목록
(function (root) {
  // 능력치 = 훈련 1:1. group: 매칭 벡터에서 어느 축인지 (main=주력, skill=정교함/수비, stamina=체력)
  const STATS = {
    velo:     { name: '구속',   training: '구속 훈련',   group: 'main',    icon: '🔥', game: 'velo' },
    control:  { name: '제구',   training: '제구 훈련',   group: 'skill',   icon: '🎯', game: 'control' },
    batting:  { name: '타격',   training: '타격 훈련',   group: 'main',    icon: '🏏', game: 'batting' },
    grounder: { name: '땅볼 처리', training: '땅볼 처리 훈련', group: 'skill', icon: '🧤', game: 'grounder' },
    flyball:  { name: '뜬공 처리', training: '뜬공 처리 훈련', group: 'skill', icon: '☁️', game: 'flyball' },
    blocking: { name: '블로킹', training: '블로킹 훈련', group: 'skill',   icon: '🛡️', game: 'blocking' },
    stamina:  { name: '체력',   training: '체력 단련',   group: 'stamina', icon: '🏃', game: 'stamina' },
  };

  const POSITIONS = {
    pitcher:    { name: '투수',   stats: ['velo', 'control', 'stamina'] },
    infielder:  { name: '내야수', stats: ['batting', 'grounder', 'stamina'], games: { stamina: 'runner' } },
    outfielder: { name: '외야수', stats: ['batting', 'flyball', 'stamina'], games: { stamina: 'runner' } },
    catcher:    { name: '포수',   stats: ['batting', 'blocking', 'stamina'], games: { stamina: 'runner' } },
  };

  // 성향 벡터: [main, skill, stamina] 비율 (합 1). style은 매칭 이유 기본 문장, record는 결과 화면에 표시.
  // 2026 정규시즌 기록·시상 기준 (출처: KBO 시상식·수비상 기사, 연합뉴스 개인 기록 순위, 야구나라 기록실).
  const KBO_PLAYERS = {
    pitcher: [
      { name: '곽빈', type: '투수 2관왕 에이스', profile: [0.45, 0.35, 0.20], style: '힘 있는 공과 안정감을 모두 갖춘', record: '2026 평균자책점 1위(2.24)·탈삼진 1위(197개), 투수 수비상' },
      { name: '로드리게스', type: '탈삼진형 투수', profile: [0.65, 0.15, 0.20], style: '삼진으로 타자를 돌려세우는', record: '2026 탈삼진 2위(186개)' },
      { name: '라일리', type: '파이어볼러', profile: [0.70, 0.15, 0.15], style: '짧은 시간에 삼진을 몰아치는', record: '2026 22경기 탈삼진 162개' },
      { name: '올러', type: '균형형 에이스', profile: [0.40, 0.40, 0.20], style: '구위와 제구의 균형이 좋은', record: '2026 평균자책점 2위(3.13)·탈삼진 4위(180개)' },
      { name: '고영표', type: '제구형 다승왕', profile: [0.20, 0.50, 0.30], style: '정교한 제구로 꾸준히 승리를 쌓는', record: '2026 공동 다승왕(15승)·탈삼진 3위(183개)' },
      { name: '임찬규', type: '제구형 선발', profile: [0.15, 0.50, 0.35], style: '완급 조절과 제구로 긴 이닝을 막는', record: '2026 공동 다승왕(15승)' },
      { name: '김재윤', type: '마무리 투수', profile: [0.55, 0.40, 0.05], style: '짧고 강하게 경기를 끝내는', record: '2026 세이브 1위(35세이브)' },
      { name: '양현종', type: '이닝이터', profile: [0.20, 0.20, 0.60], style: '꾸준함과 체력으로 마운드를 지키는', record: '2026 12승 6패, 통산 198승' },
    ],
    infielder: [
      { name: '오스틴', type: '거포 1루수', profile: [0.65, 0.20, 0.15], style: '한 방으로 경기를 뒤집는', record: '2026 홈런 3위(41개), 1루수 수비상' },
      { name: '김도영', type: '공수겸장 3루수', profile: [0.55, 0.25, 0.20], style: '타격과 수비를 모두 갖춘', record: '2026 MVP, 홈런왕(45개), 3루수 수비상' },
      { name: '박성한', type: '안정형 유격수', profile: [0.30, 0.50, 0.20], style: '실수 없는 수비와 출루가 돋보이는', record: '2026 출루율 3위(.429), 유격수 수비상' },
      { name: '정준재', type: '수비형 2루수', profile: [0.15, 0.60, 0.25], style: '넓은 수비 범위로 내야를 지키는', record: '2026 2루수 수비상' },
      { name: '박민우', type: '주루형 2루수', profile: [0.30, 0.20, 0.50], style: '지치지 않는 발로 그라운드를 누비는', record: '2026 도루 2위(50개)' },
    ],
    outfielder: [
      { name: '구자욱', type: '타격왕 외야수', profile: [0.65, 0.15, 0.20], style: '정교하고 힘 있는 타격을 하는', record: '2026 타율 1위(.371)·출루율 1위(.458)' },
      { name: '레이예스', type: '안타 기계', profile: [0.60, 0.10, 0.30], style: '매일 안타를 만들어 내는', record: '2026 211안타(KBO 단일 시즌 신기록)' },
      { name: '최원준', type: '리드오프 외야수', profile: [0.40, 0.15, 0.45], style: '많이 나가고 많이 뛰는', record: '2026 득점 1위(125점)·안타 2위(208개)' },
      { name: '황성빈', type: '도루왕', profile: [0.20, 0.20, 0.60], style: '빠른 발과 체력으로 상대를 흔드는', record: '2026 도루 1위(55개)' },
      { name: '박재현', type: '성장형 리드오프', profile: [0.40, 0.35, 0.25], style: '공격과 외야 수비, 주루까지 고르게 성장하는', record: '2026 132경기 타율 .293' },
      { name: '김성윤', type: '수비형 우익수', profile: [0.25, 0.55, 0.20], style: '외야 수비로 실점을 막는', record: '2026 우익수 수비상' },
      { name: '박해민', type: '수비형 중견수', profile: [0.10, 0.55, 0.35], style: '넓은 수비 범위와 빠른 발을 가진', record: '2026 중견수 수비상, 도루 3위(42개)' },
    ],
    catcher: [
      { name: '양의지', type: '타격형 포수', profile: [0.55, 0.20, 0.25], style: '포수이면서 중심 타선을 맡는', record: '2026 135경기 23홈런 79타점' },
      { name: '허인서', type: '수비형 포수', profile: [0.20, 0.55, 0.25], style: '블로킹과 도루 저지로 투수를 돕는', record: '2026 신인상, 포수 수비상, 도루 저지율 32.9%' },
      { name: '강민호', type: '철인 포수', profile: [0.35, 0.20, 0.45], style: '오랫동안 안방을 지켜 온 체력의', record: '2026 111경기 13홈런 58타점, 통산 최다 경기 출장' },
      { name: '조형우', type: '안방마님형 포수', profile: [0.25, 0.40, 0.35], style: '많은 이닝 동안 마스크를 쓰고 투수를 이끄는', record: '2026 107경기 포수 835.2이닝, 타율 .268' },
      { name: '손성빈', type: '강견 포수', profile: [0.35, 0.50, 0.15], style: '강한 어깨와 수비로 주자를 묶는', record: '2026 129경기 타율 .267' },
    ],
  };

  const DATA = { STATS, POSITIONS, KBO_PLAYERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
  else root.GameData = DATA;
})(this);
