# 하루몽글: 새 알과 다회차 수집

- 기준: `52ed50c`. 브랜치: `codex/haru-dot-pet-shop-ads`.
- 새 성장 기준: 알 0 / 아기 몽글이 15 / 새 친구 45 / 1단계 100 / 2단계 190 / 3단계 320 / 최종 480 XP. 기분과 한 줄 기록은 10 XP, 돌보기는 하루 한 가지에 4 XP와 별조각 2개를 준다. 기록까지 하면 하루 최대 14 XP, 광고를 빼고 별조각 5개다.
- 현재 회차의 XP·단계와 누적 도감을 분리했다. 홈과 도감에서 마지막 모습까지 키운 뒤 새 알을 만날 수 있다. 이미 얻은 모습은 언제든 도감에서 사용할 수 있다.
- 새 알은 성장 XP·회차 단계·친구 선택·현재 모습만 초기화한다. 도감·일기·연속 기록·별조각·방 테마·소품과 배치·이름·알림·당일 보상 지급 이력을 보존한다.
- 최종 진화 뒤에도 회차 XP와 평생 XP는 각각 쌓인다. 새 알은 회차 XP만 초기화한다. 평생 XP가 없는 기존 v6·v7 저장본은 남아 있는 XP를 시작값으로 사용하며, 이전에 저장되지 않은 회차의 XP를 추정해서 더하지 않는다.
- v6에서 현재 친구의 최종 모습을 해금했거나 유효한 친구와 380 XP에 도달했으면 최종 완료를 인정한다. 240 XP의 현재 성장은 2단계, 다음 목표는 320 XP이고, 예전에 해금한 3단계 모습은 그대로 남는다. 이전 버전의 저장 키를 변경하지 않았다.

## 변경 파일

- `src/state.js`, `src/feedback.js`: 회차·평생 XP, v7 마이그레이션, 수집·착용과 성장 이벤트 분리.
- `src/pixel.js`, `src/growth.js`: 임계값, 예상 시기와 XP 차이 계산.
- `src/diary.jsx`, `src/growth-ui.jsx`, `src/growth-polish.css`: 새 알 확인 시트, 홈·도감 진입, 회차·키우는 중·완성 배지.
- `tests/lifetime-xp.test.js`, `tests/multi-run.test.js`, `tests/game.test.js`, `tests/growth.test.js`, `tests/feedback.test.js`, `tests/economy.test.js`, `tests/room-decor.test.js`, `tests/browser.mjs`: 마이그레이션·보존·성장·화면·저장 회귀 검증.

## 검증

- Node 24.24.0, npm 11.21.3, Apps-in-Toss Web SDK·CLI 3.12.2.
- `npm test` 단위 100/100. `npm run test:browser` Chromium 6/6(320·390·430px × 일반 웹·모의 SDK). 브라우저 외부 요청과 가로 넘침 0건.
- `npm run build` 운영 `haru-dot-pet.ait`: 239,246 B / 해제 488,754 B. 아트 125,240 B. CRC, 이름·딥링크·저장 키·운영 광고 ID 유지 확인. 예전 앱 이름과 이전 친구 선택 문구는 번들에서 0건.
- 토스 실기기·운영 광고와 콘솔 업로드·검수·배포는 하지 않았다.
