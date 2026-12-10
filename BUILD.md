# 하루도트펫 2단계 빌드 및 검증

`codex/phase-2-pixel-pet`은 원격 1단계 커밋 `5620a7eb03426d5548c90f08b2f2e97194300bdc`에서 분기했다. 사용자 진입점은 루트 `/`이다. React 화면과 캔버스 렌더러는 저장소의 원본 도트 코드, 화면 구성, 색상, 대사를 사용한다. [1단계 빌드 기록](https://github.com/hechul/haru-dot-pet/blob/5620a7eb03426d5548c90f08b2f2e97194300bdc/BUILD.md)

## 재현

작업 경로는 `/workspace/haru-dot-pet`, Node.js는 `v24.22.3`, npm은 `11.19.1`이다. SDK `@apps-in-toss/web-framework`와 로컬 CLI `./node_modules/.bin/ait`는 모두 `3.12.2`다.

```sh
npm ci
npm test
npm run build
npm run test:browser
```

`npm ci`가 173개 패키지를 설치했다. npm이 esbuild와 protobufjs의 설치 스크립트에 대해 allowScripts 경고를 냈으며 후속 타입 검사와 빌드가 성공했다. 브라우저 테스트는 Playwright Core 1.65.2, Chromium 156.0.8078.79로 실행했다. 기본 실행 파일은 `/usr/bin/chromium`이며 `CHROMIUM` 환경변수로 지정할 수 있다. 테스트 중 로컬 포트 4173, 5173을 사용한다. 직접 확인할 때는 `npm run dev`로 실행하고 브라우저에서 `http://localhost:3000/`을 연다.

## 빌드 로그

```text

> haru-dot-pet@0.1.0 build
> tsc --noEmit && vite build && ait build

vite v7.3.8 building client environment for production...
transforming...
✓ 86 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   0.44 kB │ gzip:  0.30 kB
dist/assets/index-NeVi9nm3.css   13.23 kB │ gzip:  3.70 kB
dist/assets/index-CL3tyEMy.js   296.24 kB │ gzip: 96.74 kB
✓ built in 1.05s
│
◆  앱인토스 빌드가 완료되었습니다. (haru-dot-pet.ait)
│
●  deploymentId: 01a25f0e-0bc6-7ba4-a3c5-d5d0c4567e07
```

`dist/`는 WebView 정적 파일, `./haru-dot-pet.ait`는 패키지 출력 경로다. 위 deploymentId는 로컬 CLI가 생성한 빌드 식별자다. 실제 AIT 내부 ZIP의 CRC를 확인하고 임시 디렉터리에 추출했다. 모든 `sources/` 파일이 대응하는 `dist/` 파일과 바이트 단위로 일치했다.

| 항목 | 바이트 |
| --- | ---: |
| AIT 전체 | 106,919 |
| bundle.json | 557 |
| project-package.json | 657 |
| sources/index.html | 436 |
| sources/assets/index-CL3tyEMy.js | 296,235 |
| sources/assets/index-NeVi9nm3.css | 13,226 |
| 압축 해제 파일 합계 | **311,111** |

파일 합계는 100,000,000바이트 이하이다. 재빌드 시 식별자와 압축 파일 크기가 달라질 수 있다.

```sh
python3 - <<'PY'
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
ait = Path('haru-dot-pet.ait')
with ZipFile(ait) as archive, TemporaryDirectory() as folder:
    assert archive.testzip() is None
    archive.extractall(folder)
    files = sorted(p for p in Path(folder).rglob('*') if p.is_file())
    for p in files:
        print(p.relative_to(folder), p.stat().st_size)
    total = sum(p.stat().st_size for p in files)
    print('AIT / extracted bytes', ait.stat().st_size, total)
    assert total <= 100_000_000
PY
```

## 테스트 결과

단위 테스트 15건 통과, 건너뜀 0건. 브라우저 시나리오 6건은 320·390·430px 각각에서 프로덕션 빌드와 모의 SDK를 연결한 개발 빌드로 실행했다. 각 시나리오는 루트 진입부터 여러 화면을 조작한다. 아래 번호는 SPEC 10장의 시나리오 번호다.

| 번호 | 확인 내용 | 검증 방법 |
| --- | --- | --- |
| 1 | D+1, Lv.1, 알, 도감 1/10, 소품 0/6 | 브라우저 첫 실행 및 초기 상태 |
| 2 | 기분 선택, XP +4, 선택 표시, 기분 변경 시 중복 보상 방지 | 브라우저·단위 |
| 3–4 | 물로 XP 12 달성, 아기 몽글이 진화 모달, ESC 닫기, 물 버튼 비활성 | 브라우저·단위 |
| 5–6 | 산책으로 러그 해금, 휴식까지 XP 34, 루트 선택 모달 | 브라우저·단위 |
| 7 | 고양이 선택, 아기냥 등장, 선택한 루트·모습 저장 | 브라우저 |
| 8 | 도감 10칸, 잠긴 치즈냥 XP 80 안내, 해금된 아기멍으로 변신 | 브라우저 |
| 9 | 설정의 이름·알림 변경, 알림 기본 ON과 별도 키 값 0 | 브라우저·단위 |
| 10 | 링크 실패 시 메시지 창 시도, 복사, 직접 선택. 링크 성공 응답도 모의 검증 | 브라우저 |
| 11 | XP 234 상태 복원 시 cat3 선택, 소품 4개, 양쪽 루트 해금 | 모의 SDK 브라우저·단위 |
| 12 | 320·390·430px 카드·버튼·도감의 가로 경계 | 브라우저 |
| 13 | 경고·오류 콘솔 메시지, 페이지 오류, 외부 네트워크 요청 모두 0 | 브라우저 |
| 14 | 새로고침 후 이름·도감·알림과 변신한 모습 확인 | 모의 SDK 브라우저 |

단위 검사는 쓰다듬기 12회, 물 중복 XP, 6개 소품의 경계 직전·도달 값, NaN·0·최종 단계 진행률, 읽기 지연·거부, JSON 손상, 저장 실패 후 재시도와 연속 저장 순서를 포함한다. 스프라이트 10종의 40×40 크기와 고유 픽셀, 고양이·강아지의 꼬리 3프레임, 깜빡임·귀·숨쉬기·걷기·쓰다듬기 자세의 픽셀 차이도 확인했다. 브라우저에서 시간·기분 조합 16개의 캔버스 결과를 비교했다. 일반 환경의 프레임 변화와 동작 감소 설정의 정지 프레임, 키보드로 쓰다듬기와 모달 닫기를 확인했다. 파티클의 개별 궤적과 화면 읽기 도구의 발화는 별도 측정하지 않았다.

## 저장·공유와 검증 범위

기기 로컬 달력의 YYYY-MM-DD로 하루를 구분한다. 어제 돌봤으면 새 날짜에 연속일을 1 늘리고, 놓친 날이 있으면 연속일을 초기화하고 애정도를 한 번 3 낮춘다. 기기 시각이 이전 날짜로 돌아간 경우 이미 지급한 일일 보상을 중복 지급하지 않도록 기존 돌보기 날짜를 유지한다. 창밖은 SPEC의 새벽 05–08시, 낮 08–16시, 노을 16–19시, 나머지 밤에 따라 기분별 풍경의 팔레트를 바꾼다.

두 SDK Storage 키를 읽은 뒤에 조작을 활성화하고 변경 시점의 스냅샷을 순서대로 쓴다. 읽기가 실패하거나 4초간 응답이 없는 키는 해당 세션에서 쓰기를 보류한다. 메모리에서 플레이를 계속할 수 있고, 다음 실행에서 다시 읽는다. 알림 스위치는 기기 설정값을 저장한다.

설치한 SDK 타입 선언에서 요청받은 `getTossShareLink(path)`가 제공되며 deprecated 표시가 있음을 확인했다. SDK의 새 이름은 `Share.createLink({ path })`다. 제품은 요청대로 전자를 먼저 호출한다. 실패하면 등록된 딥링크를 메시지에 담고 `Share.sendMessage({ message })`, 클립보드, 선택 가능한 텍스트 순으로 시도한다. [공식 미니앱 공유 링크 가이드](https://developers-apps-in-toss.toss.im/documentation/common/growth/share/miniapp-share-link) · [공식 메시지 공유 API](https://developers-apps-in-toss.toss.im/documentation/sdk/domains-api/share/share.sendmessage)

프로덕션 브라우저 검사는 실제 SDK를 포함한 번들을 토스 호스트가 없는 Chromium에서 실행했다. 모의 SDK 검사는 테스트 서버에서만 SDK 모듈을 교체하고 프로세스 메모리에 저장한 값을 새로고침 후 복원했다. 클립보드 성공·거부는 테스트에서 제어했다. 실기기 영속성, 네이티브 공유 창, 운영 공개 링크의 수신자 측 실행은 미검증이다.

초기 화면 이식에서 HTML 주석과 문자열 tabIndex 때문에 TypeScript가 TS1003·TS1382·TS2322를 보고했다. 주석을 제거하고 펫 터치 영역을 네이티브 버튼으로 옮긴 뒤 전체 설치·테스트·빌드를 다시 실행했다.

## 고화질 2D 픽셀아트 적용 (2026-12-10)

`public/art/`에 고화질 픽셀아트 PNG 11장을 두고 캔버스에 얹는다. 방 배경은 960×540(팔레트 256색 최적화, 392KB), 펫 10종은 384×384 투명 PNG다. 생성 원본과 크로마키(#FF00FF) 제거 도구는 `downloads/haru-dot-pet/art/`·`downloads/haru-dot-pet/tools/prep_art.py`에 있다.

- `room-bg.png` 위에 시간대·기분별 색감과 날씨 오버레이를 그린다: 낮(따뜻한 빛), 노을(주황), 밤(남색 + 창밖 별·달), 비(청회색 + 창밖 빗줄기·물방울).
- 해금 소품은 방 안 이펙트로 보인다: 러그(바닥 빛), 화분(잎 반짝임), 스탠드(따뜻한 조명), 책장(은은한 빛), 액자(금빛 반짝임), 가랜드(천 깃발).
- 펫은 숨쉬기(호흡 스케일), 쓰다듬기 점프·하트, 3단계 이상 반짝임으로 움직인다. 애니메이션은 모두 캔버스 좌표 계산이라 `prefers-reduced-motion`에서는 정지한다.
- 도감은 해금 펫의 고화질 아트를, 잠금 펫은 `filter:brightness(0) saturate(0)` 실루엣으로 보여 준다. 진화·루트 선택 모달도 같은 PNG를 쓴다.
- 그림이 로드되지 않으면 같은 도트 코드로 그린 40×40 스프라이트로 대체한다(기존 계산·경험치·Storage·공유 로직은 그대로).

검증(2026-12-10, Chromium headless shell): `npm test` 15/15, `npm run build` 성공(`haru-dot-pet.ait` 약 1.7MB), `npm run test:browser` 320·390·430px × (프로덕션 dist, SDK 목킹) 6/6 통과. 실제 `dist` 기반 E2E 21개 확인: 아트 11장 로드, 방 캔버스 16:9 렌더, 진화 모달 아트, 도감 10칸(잠금 6) 실루엣, 변신, 가로 넘침 0, 콘솔 오류 0.
