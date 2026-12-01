# 스프링캠프 야구 육성 게임 — 작업 규칙

## 프로젝트
- 브라우저 웹 게임 (HTML/CSS/순수 JavaScript, 빌드 없음). 설계는 `plan.md`.
- 사용자는 한국어로 소통. 화면 문구도 한국어.

## 구조
- `js/data.js` 포지션·훈련·KBO 선수 목록 (선수 성향 벡터 합은 1)
- `js/logic.js` 게임 규칙(순수 함수, 화면 코드 없음) → node 테스트 대상
- `js/minigames.js` 훈련 미니게임 7종 (canvas, 점수 0~100 반환)
- `js/ai.js` LLM 연결 자리. 실패/미연결 시 null → logic.js의 fallback 문장 사용
- `js/main.js` 화면 흐름

## 규칙
- 게임 규칙을 바꾸면 `tests/logic.test.js`도 같이 고치고 `npm test` 통과 확인.
- 규칙 로직은 logic.js에만. main.js는 화면만.
- AI가 없어도 게임이 끝까지 진행되어야 함 (발표 안전장치).
- API 키는 절대 프런트엔드 코드나 git에 넣지 않음.

## 실행
- `npm start` 후 http://localhost:8080 (또는 index.html을 바로 열어도 동작)
- `npm test` 규칙 테스트
