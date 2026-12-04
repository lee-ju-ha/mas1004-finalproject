# ⚾ 스프링캠프

입단 트라이아웃에서 미니게임 7종을 모두 해 보고 포지션을 고른 뒤, 2주간의 스프링캠프에서 매일 훈련 미니게임을 하며 선수를 키우고, 개막전 활약을 확인한 뒤 내 훈련 성향과 닮은 실제 KBO 선수를 매칭해 주는 웹 게임입니다. (Data&AI 기말 프로젝트)

- 포지션: 투수 / 내야수 / 외야수 / 포수
- 훈련 미니게임 7종: 구속, 제구, 체력, 타격, 땅볼 처리, 뜬공 처리, 블로킹
- AI 활용: 개막전 문자중계, KBO 선수 매칭 이유, 주간 코치 피드백 (BAZE API Gateway)

## 게임2: Play ball (`/game2`)
AI 없이 동작하는 공개용 버전. 구단 선택 → 연습 6종(체력 단련 제외) → 포지션 → 경기 직접 플레이 → 팀 스코어로 승·무·패, 전적은 브라우저에 저장. 주소 뒤에 `/game2`를 붙이면 열려요.

## 배포 (Vercel, 링크로 공유)
1. vercel.com에 GitHub 계정으로 로그인 → Add New Project → 이 저장소 Import
2. Environment Variables에 `BAZE_API_KEY` = (BAZE 키) 추가 → Deploy
3. 나온 `https://….vercel.app` 링크를 공유. 이후 GitHub `main`에 올리면 자동으로 다시 배포됨

`api/chat.js`가 서버에서 키를 붙여 BAZE API를 호출하므로 키는 브라우저에 노출되지 않아요.

## 내 컴퓨터에서 실행
1. `.env.example`을 `.env`로 복사하고 `BAZE_API_KEY`에 키를 넣기 (`.env`는 git에 올라가지 않음)
2. `npm start` 후 http://localhost:8080 접속 (Node.js 18 이상, 설치할 패키지 없음)

키가 없거나 AI 호출이 실패해도 미리 써둔 문장으로 게임은 끝까지 진행돼요.

## 테스트
`npm test`
