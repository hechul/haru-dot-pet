# 하루도트펫: 상점·별조각·리워드 광고 검수

- 기준: `cb9ebd8343bda5332721b9db8b59f8bf883d4838` (이전 일기 검수본). 변경은 `codex/haru-dot-pet-shop-ads`에만 적용했다.
- 광고 SDK 연동과 픽셀 아트는 GPT-6.2 Astra (high), 저장·화면·테스트 통합은 먼지가 직접 진행했다. 기존 Codex 작업 대화가 시작 요청을 받지 못해 같은 작업을 두 번 구현하지 않았다.
- 앱인토스 콘솔, 업로드, 제출, 배포, 운영 광고 및 토스 실기기 확인은 하지 않았다.

## 검증

| 항목 | 결과 |
| --- | --- |
| Node / npm / Vite | 24.24.0 / 11.21.3 / 7.3.8 |
| 앱인토스 SDK / CLI | 3.12.2 / 3.12.2 |
| 단위 테스트 | 38/38. 보상 1일 1회, 돌봄별 한도, 광고 완주·중복·실패·자정 상한, 구매·슬롯 교체, v1/v2 마이그레이션·손상 원본 보호 포함 |
| Chromium 158.0.8127.0 | 6/6 (320·390·430px × 운영 웹 빌드/모의 SDK). 모의 SDK에서 구매, 배치의 실제 캔버스 픽셀, 새로고침 후 복원, 광고 지급·중복 차단·일일 한도·1003 재로딩·1005 버튼 숨김. 일반 웹의 광고 미지원 폴백, 가로 넘침과 앱 origin 외 요청 0건 |
| AIT 경로 | 프로젝트 루트 `haru-dot-pet.ait` |
| AIT 압축 / 해제 | 229,286바이트 / 439,264바이트 (추출 파일 16개, CRC 및 `dist/` 파일 일치 확인) |
| AIT SHA-256 | `34145fd1afd1cf1bf0b9d82935455e47b2161a3bf16faf73448ebffeed4c9ac8` |
| 아트 | 기존 PNG 11개 125,490바이트 그대로. 새 소품은 코드 glyph로만 추가. 상점과 방에서 동일 도안 사용 |

```sh
npm ci
npm test
npm run build
CHROMIUM=/path/to/chromium REQUIRE_DIARY_ART=1 REVIEW_DIR=/tmp/haru-review npm run test:browser
```

개발용 검수 빌드는 `VITE_ADMOB_REWARDED_ID` 없이 돌려 공식 테스트 ID만 사용했다. 실행 환경의 Chromium 래퍼에 바이너리가 없고 Playwright 다운로드가 실패해, 저장소 의존성을 바꾸지 않고 검수 도구 경로에 Chromium 헤드리스 바이너리를 마련했다. 브라우저 테스트는 정적 프리뷰와 모의 SDK 개발 서버의 서로 다른 진입점으로 실행한다.

390×844 캡처: `haru-shop-list-390.png`, `haru-shop-room-390.png` (화분·러그·가랜드), `haru-shop-ad-390.png` (모의 광고 준비 상태).

## 실 광고 그룹 ID (2026-12-11 카리 추가)

- 콘솔에 리워드 광고 그룹 `방꾸미기_별조각_리워드`(보상 `별조각` 10)를 만들었고, 2026-12-11 15:59 구글 반영이 끝나 광고 그룹 ID `ait.v2.live.d242d1cccc484b7e`가 발급됐다. 이 값은 `src/ads-config.js`의 `LIVE_AD_GROUP_ID` 한 곳에만 둔다.
- 릴리스 빌드(`npm run build`)는 오버라이드 없이 **항상 `LIVE_AD_GROUP_ID`를 쓴다**. 값이 비어 있으면 광고 선반을 숨기므로 테스트 광고가 배포본에 노출될 수 없다.
- 개발 서버와 검수 빌드는 `.env.development`의 `VITE_ADMOB_REWARDED_ID=ait-ad-test-rewarded-id`로 테스트 지면만 쓴다. `npm run test:browser`는 `build:test`로 테스트 ID 빌드를 먼저 만든다.
- 확인: 콘솔에 실 ID를 채운 뒤 `npm test`(ads-config 게이트 포함), `npm run build`, `npm run test:browser`를 다시 돌리고, `dist`에서 실 ID 문자열이 들어갔는지 확인한다.
- 재검증(카리, Node 24.22.3): `npm test` 42/42, `npm run test:browser` 6/6, 릴리스 `.ait` 229,3xx바이트.

## 별조각과 저장

기분 + 한 줄을 처음 저장할 때 3개, 물·산책·휴식·쓰다듬기 각 1개, 리워드 인정 시 10개(기기 날짜 기준 1일 최대 3회). 기록과 돌봄만으로 하루 최대 7개, 광고 포함 하루 최대 37개. 보상은 성장 XP에 영향을 주지 않는다.

저장 키 `harupet.state.v1`와 `harupet.notify.v1`를 유지한다. 내부 v3로 마이그레이션할 때 기존 XP·도감·메모·이름·연속일과 돌보기는 유지한다. 업데이트 전에 이미 쓴 일기 또는 완료한 돌보기를 수정한다고 별조각이 소급 지급되지는 않는다. 이전에 기분만 남긴 날의 첫 실제 메모는 XP 재지급 없이 별조각을 받을 수 있다. 잔액과 소품은 기기 안에 저장하고 양도하거나 현금화할 수 없다.

| 소품 | 별조각 | 소품 | 별조각 |
| --- | ---: | --- | ---: |
| 단추 화분 | 20 | 호박빛 캔들 | 24 |
| 구름 방석 | 28 | 조각 러그 | 32 |
| 둥근잎 화분 | 36 | 초승달 벽시계 | 36 |
| 도토리 액자 | 40 | 새싹 우산꽂이 | 40 |
| 별 가랜드 | 44 | 독서 스탠드 | 48 |
| 물결 커튼 | 52 | 주머니 책장 | 60 |

## 토스 실기기에서 남은 확인

1. 기존 일기 버전을 쓴 기기에서 업데이트하고 일기·성장과 모아보기, 구매·배치 후 재시작을 확인한다.
2. 테스트 ID 상태에서 토스 QR로 로드 → 사용자 버튼 → 광고를 중간 종료(+0)와 시청 완료(+10) 각각 확인한다. 하루 세 번 이후에 버튼이 막히고, 광고 실패 중에도 기록·돌보기·상점은 작동해야 한다. 운영 광고 ID는 검수용 빌드에 넣지 않는다.
3. 실제 광고를 운영할 때만 발급받은 ID를 `VITE_ADMOB_REWARDED_ID`로 설정한다. 사업자·정산과 자연 유입 요건은 [공식 광고 가이드](https://developers-apps-in-toss.toss.im/guide/monetization/in-app-ad)를 확인한다. [광고 SDK 문서](https://developers-apps-in-toss.toss.im/documentation/common/monetization/iaa/interstitial-rewarded-ad)와 [1003·1005 공지](https://techchat-apps-in-toss.toss.im/t/topic/5355)를 참고했다.
