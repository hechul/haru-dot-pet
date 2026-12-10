# 하루도트펫 (haru-dot-pet)

하루 10초, 오늘 기분과 물·산책·휴식을 기록하면 포근한 픽셀 방의 펫이 자라는 토스 미니앱.
알 → 아기 몽글이 → 고양이·강아지 4단계 진화, 해금한 모습은 도감에서 언제든 변신.

- 상세 기획·수치·상태 모델: [`SPEC.md`](./SPEC.md)
- 동작하는 프로토타입: [`prototype/index.html`](./prototype/index.html)
- 픽셀아트 엔진: [`prototype/pixel.js`](./prototype/pixel.js)

## 콘솔

| 항목 | 값 |
| --- | --- |
| 워크스페이스 | `kari` (`112329`) |
| 표시 이름 | 하루도트펫 |
| `appName` | `haru-dot-pet` (비게임) |
| 콘솔 | https://apps-in-toss.toss.im/workspace/112329/mini-app/haru-dot-pet/app-build |

2026-12-10 앱 초안 생성 완료. 첫 버전(`.ait`) 등록·검토 요청은 다음 단계.

## 실행

외부 의존성·빌드가 없다. 정적 서버로 열면 된다.

```bash
cd prototype
python3 -m http.server 8000
# http://localhost:8000
```

`index.html`을 파일로 직접 열어도 동작한다(클래식 스크립트만 사용).

## 파일

| 파일 | 내용 |
| --- | --- |
| `SPEC.md` | 기획·진화표·XP·상태 스키마·연동·테스트 결과 |
| `prototype/index.html` | 앱 UI(HTML/CSS/JS 단일 파일) · 상태·저장·모달·이벤트 |
| `prototype/pixel.js` | 40×40 펫 스프라이트 10종 + 96×64 방 + 창밖 풍경 + 씬 렌더러 |
| `prototype/index.html` 내 `Bridge` | 토스 SDK ↔ 브라우저 어댑터 |

## 조작

- **펫 탭**: 점프·하트·말풍선, 애정도 +1.2 (하루 12회)
- **오늘 기분**: 😊 / 😐 / 😴 / 😤 — 창밖 풍경이 바뀐다(XP +4, 하루 1회)
- **돌보기**: 💧물 +8 · 🚶산책 +12 · 🌙휴식 +10 · 💕쓰다듬기 +6 (각 하루 1회)
- **진화 도감**: 10칸. 해금한 모습을 탭하면 즉시 변신
- **자랑하기**: `intoss://haru-dot-pet` 공유 링크

## 테스트용 파라미터

| 파라미터 | 예 | 동작 |
| --- | --- | --- |
| `?debug=1` | `index.html?debug=1` | 좌측 상단에 +50/+200 XP, 다음 날, 초기화 버튼 |
| `?xp=` | `?xp=200` | 누적 XP와 그에 맞는 해금 상태로 시작 |
| `?form=` | `?form=cat3` | 보고 싶은 모습으로 시작 |
| `?mood=` | `?mood=rain` | 오늘 기분(창밖 풍경) 고정 |
| `?route=` | `?route=dog` | 첫 루트 고정 |

예: `index.html?xp=280&form=dog4&mood=tired&route=dog`

## 토스 연동

프로토타입은 `window.AppsInToss`가 있으면 SDK를, 없으면 브라우저 API를 쓴다.

```js
// 실제 .ait 빌드에서는 Bridge 내부만 교체하면 된다.
import { Storage, Share } from '@apps-in-toss/web-framework';

Storage.getItem('harupet.state.v1');
Share.createLink({ path: 'intoss://haru-dot-pet' }); // 2.x: getTossShareLink(path)
Share.sendMessage({ message });
```

- 저장 키: `harupet.state.v1`(JSON), `harupet.notify.v1`(`'1'`/`'0'`)
- 알림 기본값: **ON** (동의 값만 저장, 발송은 콘솔·서버 설정 후)
- 공유 메시지: `내 하루도트펫은 치즈냥! D+5 · 애정도 62% 🐾`

## 픽셀아트 메모

- 펫: 40×40 논리 픽셀, 윤곽선 1px, 좌·하단 음영, 눈 하이라이트 2×2.
- 방: 96×64 논리 픽셀, 벽지·걸레받이·나무 바닥·창문(커튼·4분할 창살)·물그릇 기본.
- 소품 6종은 누적 XP로 해금(러그 20 · 화분 60 · 스탠드 120 · 책장 200 · 액자 300 · 가랜드 420).
- 창밖: 기분에 따라 맑음/흐림/밤/비, 기분을 고르기 전에는 기기 시각(새벽·낮·노을·밤).
- 캔버스는 `image-rendering: pixelated`로 확대하며, 폭에 따라 배율을 다시 잡는다.

## 알려진 한계

- 푸시 알림은 실제로 보내지 않는다(동의 값만 저장).
- 소리·진동 없음.
- 데이터는 기기에만 저장된다. 토스 앱 삭제 시 함께 사라진다.
- iPad/데스크톱은 430px 카드 폭으로 중앙 정렬된다.
