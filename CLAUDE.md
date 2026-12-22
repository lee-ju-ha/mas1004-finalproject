# Clutch Time(옛 이름 스프링캠프) 야구 육성 게임 — 작업 규칙

## 프로젝트
- 브라우저 웹 게임 (HTML/CSS/순수 JavaScript, 빌드 없음). 설계는 `plan.md`.
- 사용자는 한국어로 소통. 화면 문구도 한국어.

## 구조
- `js/data.js` 포지션·훈련·KBO 선수 목록 (선수 성향 벡터 합은 1)
- `js/logic.js` 게임 규칙(순수 함수, 화면 코드 없음) → node 테스트 대상
- `js/minigames.js` 훈련 미니게임 7종 (canvas, 점수 0~100 반환)
- `js/ai.js` 브라우저 쪽 AI 호출. 서버 없음/실패 시 null → logic.js의 fallback 문장 사용
- `api/` Vercel 서버 함수: `/api/chat`(BAZE 호출 중계), `/api/health`. 공통 코드는 `api/_baze.js`. 키는 Vercel 환경 변수 BAZE_API_KEY
- `dev-server.js` 로컬 실행용(이름이 server.js면 Vercel이 서버 앱으로 오인해 500 에러): 정적 파일 + 같은 `/api/*` (키는 .env)
- `js/prompts.js` AI 프롬프트(브라우저에서 만듦). 결과 숫자는 게임이 정하고 AI는 문장만 만든다
- `js/main.js` 게임1 화면 흐름 (2026-12-08부터 시즌 모드: 구단·입단 테스트(코드 이름 tryout)·포지션 → 메인에서 훈련/경기 → 경기마다 오늘의 닮은꼴 KBO 선수 → 5경기마다 시즌 리포트(타율/평균자책점), 피로도 없음, 만렙이면 은퇴 → 영구결번). 영구결번은 `api/retired.js`+`api/_retired.js`(리그와 같은 Upstash, 키 retired:v1, 구단·번호당 한 명 HSETNX), 이름 금칙어는 season.js badName 시즌 규칙은 `js/season.js`(newCareer·train·matchSetup·recordGame·todayMatch·seasonReport)
- 코인·미션·치어리더(2026-12-12): 규칙은 `js/season.js`(ECON·pickMission·resolveMission·useCheer·legacyBonus), 예전 저장은 `S.migrate`로 이어짐. 미션 목표·보상은 게임이 정하고 AI(`prompts.js` mission)는 말풍선 문장만(4문장). 미션은 코치(따뜻한 격려)·라이벌(다음 상대 팀, 거만한 도발) 반반이고 두 말투가 확실히 달라야 함(사용자 강조). 닮은꼴 이유는 3문장. 말풍선 수락 전엔 메인 화면이 막힘. 은퇴 보상은 localStorage `clutch-legacy-v1`. 코인·아이템은 선수가 바뀌어도 이어짐(12/22 사용자 결정): 은퇴 때 `clutch-wallet-v1`로 옮기고, 새 선수 생성 때 그 지갑 + (새로 시작이면) 이어하던 선수 지갑을 season.js addWallet으로 더함. 은퇴 보상은 그 위에 추가. 휴식 코인·훈련 건너뛰기·경기 자동 진행은 12/12, 입단 테스트 중 미니게임별 '건너뛰기(35점 처리)'는 12/22 사용자 요청으로 없앰(시작 화면의 '건너뛰고 포지션 바로 고르기'는 남김). 골든 장비(배트·글러브·로진)는 season.js `GEAR` 한 곳에서 이름을 정함(이름 미정: '골든 ○○'/'승리의 ○○'), 아이템은 모두 한 경기용(사용자 결정): 치어리더 100코인, 골든 장비 50코인, 경기 전 useItems로 골라 씀. 효과는 화면에 '확률 UP'(12/22 사용자 결정, 투수 장비는 '삼진 확률 UP'): 숨은 레벨 +1(10에서 막힘) + 경기 확률 보너스 setup.luck(logic.js `LUCK`, 만땅이어도 적용, 100%는 안 됨). 보너스가 실제로 결과를 바꾼 플레이만 live.lastLuck → 경기 화면에 '원래 결과 → ○○ 발동!!! → 바뀐 결과' 연출(장비가 치어리더보다 우선 이름 표시, 아이템마다 따로 셈). 발동 보장: 후반(야수 5회부터, 투수 최대 이닝 절반 이후)까지 안 터진 아이템은 바꿀 수 있는 다음 결과에서 꼭 발동, 끝까지 못 터지면 경기 후 refundItems로 돌려줌(12/22 사용자 결정). 치어리더를 쓴 경기는 관중석 전체가 구단 색 카드, 등번호 자리만 흰 카드(전 구단 흰색, 사용자 결정)인 카드섹션 + 도트 치어리더(art.js setCheer·cardCrowd). 구속 훈련 게이지는 불규칙(빨라짐·멈칫). 경기에서 목표 칸에 정확히 꽂힌 공(10점)은 7%만 안타(일부 홈런), 나머지는 삼진 또는 범타(12/22 사용자 최종 결정: 12%→0%→7%, 능력치·지침과 상관없이 같음, logic.js `PERFECT_HIT`). 옆 칸·다른 스트라이크는 능력치 낮으면 잘 맞음
- 계정 레벨(12/13): season.js `ACCOUNT`·accountLevel·addAccountXp, localStorage `clutch-account-v1`(선수 저장과 따로라 은퇴해도 이어짐). 훈련 +10, 미션 성공 +20, 은퇴 +100, 100마다 레벨업, 경기는 코인만. 아이템 잠금 `ITEMS[id].unlock`(골든 장비 5, 치어리더 10). 화면에선 '경험치' 대신 '능력치'(스탯 50점), 아이템 효과는 '확률 UP'
- 체력 단련은 12/12부터 무한 러너(처음 넘어지면 끝, 장애물당 5점·10개 50점 = `logic.js runnerScore`, 최고 기록 state.best.runner). 같은 날 내야·외야·포수 수비 미니게임 난이도 상향
- 리그 순위(모든 유저 결과): `api/league.js`+`api/_league.js`(Upstash Redis, Vercel Storage에서 연결 → STORAGE_KV_REST_API_URL 등, 앞부분이 달라도 찾음). 저장소 없으면 순위표만 숨김, 로컬은 메모리 저장. 팀 스코어·전적·순위 규칙은 `js/season.js`(`tests/season.test.js`)
- 게임2 "Play ball"(/game2)은 2026-12-10 사용자 결정으로 삭제(게임1에 기능이 다 들어감)

## 규칙
- 게임 규칙을 바꾸면 `tests/logic.test.js`·`tests/season.test.js`도 같이 고치고 `npm test` 통과 확인.
- 규칙 로직은 logic.js·season.js에만. main.js는 화면만.
- AI가 없어도 게임이 끝까지 진행되어야 함 (발표 안전장치).
- API 키는 절대 프런트엔드 코드나 git에 넣지 않음.

## 실행
- 배포: Vercel이 GitHub main을 자동 배포. 공유 링크는 README 참고
- `.env`에 BAZE_API_KEY 넣고 `npm start` 후 http://localhost:8080 (index.html을 바로 열면 AI 없이 동작)
- 클라우드 작업 환경에서는 `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`를 붙여야 서버가 API에 닿음
- `npm test` 규칙 테스트
