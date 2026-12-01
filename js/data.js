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
    infielder:  { name: '내야수', stats: ['batting', 'grounder', 'stamina'] },
    outfielder: { name: '외야수', stats: ['batting', 'flyball', 'stamina'] },
    catcher:    { name: '포수',   stats: ['batting', 'blocking', 'stamina'] },
  };

  // 성향 벡터: [main, skill, stamina] 비율 (합 1). style은 매칭 이유 기본 문장에 쓰임.
  // ※ 선수 목록과 성향은 초안. 발표 전에 사용자 확인 필요.
  const KBO_PLAYERS = {
    pitcher: [
      { name: '문동주', type: '강속구형 투수', profile: [0.65, 0.15, 0.20], style: '빠른 공으로 타자를 힘으로 누르는' },
      { name: '안우진', type: '파이어볼러', profile: [0.60, 0.20, 0.20], style: '압도적인 구속으로 삼진을 잡아내는' },
      { name: '곽빈',   type: '강속구 선발', profile: [0.50, 0.20, 0.30], style: '힘 있는 공으로 긴 이닝을 버티는' },
      { name: '류현진', type: '제구의 달인', profile: [0.15, 0.65, 0.20], style: '원하는 곳에 정확히 던지는' },
      { name: '고영표', type: '제구형 사이드암', profile: [0.10, 0.60, 0.30], style: '정교한 제구로 맞혀 잡는' },
      { name: '원태인', type: '균형형 에이스', profile: [0.30, 0.40, 0.30], style: '구속과 제구의 균형이 좋은' },
      { name: '양현종', type: '이닝이터', profile: [0.25, 0.25, 0.50], style: '꾸준함과 체력으로 마운드를 지키는' },
      { name: '김광현', type: '베테랑 에이스', profile: [0.35, 0.30, 0.35], style: '힘과 체력을 모두 갖춘' },
    ],
    infielder: [
      { name: '김도영', type: '공격형 내야수', profile: [0.60, 0.15, 0.25], style: '빠른 배트와 운동 능력으로 공격을 이끄는' },
      { name: '최정',   type: '거포 3루수', profile: [0.70, 0.15, 0.15], style: '한 방으로 경기를 뒤집는' },
      { name: '노시환', type: '장타형 3루수', profile: [0.60, 0.20, 0.20], style: '힘 있는 타격이 강점인' },
      { name: '오지환', type: '수비형 유격수', profile: [0.25, 0.55, 0.20], style: '넓은 수비 범위로 내야를 지키는' },
      { name: '박성한', type: '안정형 유격수', profile: [0.25, 0.50, 0.25], style: '실수 없는 수비가 돋보이는' },
      { name: '박찬호', type: '수비·체력형 유격수', profile: [0.20, 0.45, 0.35], style: '지치지 않는 수비와 주루를 보여주는' },
    ],
    outfielder: [
      { name: '나성범', type: '거포 외야수', profile: [0.65, 0.15, 0.20], style: '장타력으로 중심 타선을 지키는' },
      { name: '구자욱', type: '타격형 외야수', profile: [0.55, 0.20, 0.25], style: '정교하고 힘 있는 타격을 하는' },
      { name: '홍창기', type: '출루형 외야수', profile: [0.40, 0.15, 0.45], style: '끈질긴 승부와 꾸준함이 강점인' },
      { name: '박해민', type: '수비형 중견수', profile: [0.15, 0.55, 0.30], style: '넓은 수비 범위로 외야를 책임지는' },
      { name: '정수빈', type: '수비·주루형 중견수', profile: [0.20, 0.50, 0.30], style: '빠른 발과 호수비가 돋보이는' },
    ],
    catcher: [
      { name: '양의지', type: '타격형 포수', profile: [0.55, 0.30, 0.15], style: '타격과 리드를 모두 갖춘' },
      { name: '박동원', type: '장타형 포수', profile: [0.60, 0.20, 0.20], style: '포수이면서 한 방을 갖춘' },
      { name: '강민호', type: '철인 포수', profile: [0.30, 0.25, 0.45], style: '오랫동안 안방을 지켜 온 체력의' },
      { name: '최재훈', type: '수비형 포수', profile: [0.15, 0.60, 0.25], style: '블로킹과 수비로 투수를 돕는' },
      { name: '김형준', type: '균형형 포수', profile: [0.35, 0.40, 0.25], style: '공수 균형이 좋은' },
    ],
  };

  const DATA = { STATS, POSITIONS, KBO_PLAYERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
  else root.GameData = DATA;
})(this);
