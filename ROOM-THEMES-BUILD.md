# 하루몽글: 방 테마와 위치별 꾸미기

- 기준: `3044ecd`, 작업 브랜치: `codex/haru-dot-pet-shop-ads`.
- 노을 다락방은 빈 기본 방이다. 가구를 배경에 굽지 않고, 각 위치에서 선택한 소품만 그린다.
- 테마: 노을 다락방(기본), 포근 크림 40, 별빛 밤하늘 55, 초록 숲속 50별조각. 방 그림 네 장은 동일한 192×144 격자에서 2배로 내보냈다.
- 새 소품: 창문 햇살 모빌 32, 창턱 미니 선인장 28, 벽 별 지도 액자 48, 벽 아래 작은 난로 56, 마루 빨랫바구니 24, 바닥 둥근 니트 러그 40별조각. 기존 소품 12종과 좌표 및 저장 ID는 그대로다.
- v5에서 v6은 기본 테마 보유·선택만 덧붙인다. XP, 도감, 일기, 연속 기록, 별조각, 소품 구매·배치와 지급 이력을 유지한다. v5 이용자의 성장 단계는 재계산하지 않는다.

## 변경 파일

- `public/art/diary/room*.png`, `src/art.jsx`: 네 배경과 테마별 장면.
- `src/room-themes.js`, `src/shop-catalog.js`, `src/economy.js`, `src/state.js`: 카탈로그, 구매, 배치 및 v6 저장.
- `src/shop.jsx`, `src/decorate-ui.jsx`, `src/decorate-ui.css`, `src/diary.jsx`, `src/style.css`: 테마 상점, 공간별 선택, 실시간 미리보기 및 상품 이동.
- `src/growth.js`, `src/growth-ui.jsx`, `src/pixel.js`: 친구 선택 문구 통일.
- `tests/browser.mjs`, `tests/economy.test.js`, `tests/growth.test.js`, `tests/room-decor.test.js`: 새 흐름과 기존 동작 회귀 검증.

## 검증

- Node 24.24.0, npm 11.21.3, Apps-in-Toss Web SDK·CLI 3.12.2.
- `npm test`: 82/82. `npm run test:browser`: Chromium 6/6 (320·390·430px × 일반 웹·모의 SDK). 가로 넘침과 외부 요청 0건, 장면에 그려진 실제 소품 픽셀·저장값 확인.
- 운영 `npm run build`: `haru-dot-pet.ait` 237,503 B 압축 / 483,066 B 해제, ZIP CRC 정상. 파일 31개 중 아트 26장 총 125,240 B. 이전 친구 선택 문구와 옛 앱 이름 0건. 운영 광고 ID, 앱 이름, 딥링크, 저장 키 유지.
- 토스 실기기, 운영 광고, 콘솔 업로드 및 배포는 하지 않았다.
