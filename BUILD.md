# 하루도트펫 · 다락방 원본 적용 최종 검수 빌드

원본 PNG가 추가된 기준 커밋은 `c6499491ff454682e3ebc8dcc388acf7b6d9e671`이다. 첫 검수 후보는 `3963f03d2be53b048a36c16cfa8a3cdf5fd7c4ed`에 있다. 작업 브랜치는 `codex/haru-dot-pet-redesign`이다. 미니앱 식별자는 `haru-dot-pet`, 공유 경로는 `intoss://haru-dot-pet`, WebView 출력은 `dist/`다.

## 첫 화면과 아트

첫 화면은 날짜와 펫 이름, 방 전체, 기분 네 가지, 오늘의 돌봄 순으로 읽힌다. 완료 표시와 남은 XP는 돌봄 옆에 두었다. 레벨·애정도·소품 수는 설정에 있다. 날씨는 사용자 기분과 기기 시각으로 연출한 방 분위기다. 초기 노을은 고정된 기본 색감이다.

기본 방은 ChatGPT에서 직접 생성한 원본 `public/art/attic-sunset.png`를 4:3으로 표시한다. 원본은 1448×1086, 1,759,736바이트다. 프롬프트 요약은 나무 들보, 3열×2행 창, 앰버 램프, 연두색 타원 러그가 있는 빈 노을 다락방이다. 창 효과는 창틀을 제외한 유리 여섯 칸에만 그리며, 펫의 발과 그림자는 러그 중앙인 장면 높이 약 85%에 둔다.

원본의 SHA-256은 `391c4b8fc691829766bd781c91bb2df76467e5b91a781de7e00d2cd3e7985e80`이다. Git의 `public/art/attic-sunset.png`, 빌드의 `dist/art/attic-sunset.png`, AIT에서 실제 추출한 `sources/art/attic-sunset.png`의 바이트가 일치한다. Chromium에서 루트 화면이 1,759,736바이트의 원본을 로드한 것도 확인했다.

## 빌드와 재현

저장소 루트 `/workspace/haru-dot-pet`에서 Node v24.22.3, npm 11.19.1, TypeScript 5.9.3, Vite 7.3.8, 앱인토스 SDK 및 CLI 3.12.2를 사용했다.

```sh
npm ci
npm test
npm run build
REVIEW_PNG=/tmp/haru-dot-pet-390.png npm run test:browser
```

이번에는 잠금 파일과 의존성 버전을 확인하고 이전 `npm ci` 설치를 재사용했다. 새 환경에서는 위 명령으로 설치한다. 브라우저 테스트는 Chromium 156.0.8078.79와 Playwright Core 1.65.2를 사용한다. Chromium 실행 경로는 기본 `/usr/bin/chromium`이며 `CHROMIUM`으로 지정할 수 있다. 4173·5173 포트가 필요하다.

```text

> haru-dot-pet@0.1.0 build
> tsc --noEmit && vite build && ait build

vite v7.3.8 building client environment for production...
transforming...
✓ 86 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   0.44 kB │ gzip:  0.30 kB
dist/assets/index-Fvap-sBJ.css   17.77 kB │ gzip:  5.02 kB
dist/assets/index-Crp6zr5t.js   296.71 kB │ gzip: 97.42 kB
✓ built in 1.05s
│
◆  앱인토스 빌드가 완료되었습니다. (haru-dot-pet.ait)
│
●  deploymentId: 01a25ff1-1b22-779a-8065-891717cc95a6
```

## 패키지 검증

| 항목 | 결과 |
| --- | ---: |
| `./haru-dot-pet.ait` | 3,342,556바이트 |
| 압축 해제된 일반 파일 17개 합계 | 3,706,893바이트 |
| 100MB 한도 | 통과 |

이 빌드의 AIT SHA-256은 `d1bf83d3810d6c781003cd143a36a1d8a7f29e73307add29561345623734c234`이다. 빌드마다 ID가 달라진다. CRC 확인 후 임시 디렉터리에 실제로 압축을 풀고 모든 `sources/` 파일을 `dist/`와 비교했다.

```sh
sha256sum haru-dot-pet.ait public/art/attic-sunset.png dist/art/attic-sunset.png
python3 - <<'PY'
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
ait = Path('haru-dot-pet.ait')
with ZipFile(ait) as z, TemporaryDirectory() as tmp:
    assert z.testzip() is None
    z.extractall(tmp)
    files = [p for p in Path(tmp).rglob('*') if p.is_file()]
    total = sum(p.stat().st_size for p in files)
    assert total <= 100_000_000
    src = Path(tmp) / 'sources'
    for p in files:
        if p.is_relative_to(src):
            assert p.read_bytes() == (Path('dist') / p.relative_to(src)).read_bytes()
    print(len(files), ait.stat().st_size, total)
PY
```

## 테스트 및 실기 검수

- 단위 16건 통과. 기존 v1 진행 복원, 저장된 도감 ID·선택한 모습·XP·이름·오늘 돌봄 복원, 알림 키 부재 시 ON, 기분 중복 보상, 돌봄 제한, 해금·진행률·날짜 전환, 저장 실패와 지연된 읽기, 픽셀 프레임을 검사한다. 읽지 못했거나 파싱에 실패한 상태 키는 해당 세션에서 쓰기를 보류한다.
- Chromium 6건 통과. 320·390·430px 각각에서 실제 SDK를 포함한 프로덕션 진입점과 테스트 전용 모의 SDK 진입점을 조작한다. 첫 화면의 기분·돌봄 터치 범위, 진행·진화·도감 변신, 설정, 키보드 조작, 동작 감소, 복사 및 직접 선택 폴백을 확인한다. 모의 SDK에서는 새로고침 후 저장값 복원과 공유 메시지 전달을 확인한다. 검증 중 외부 요청은 0건이다.
- 기분 4종×시간대 4종의 차이와 별밤·빗방울 프레임 사이의 픽셀 변화가 유리 경계 안에만 있는지 확인했다.
- 390×844 첫 화면을 캡처해 방 전체, 러그 위 펫 위치와 창틀을 확인했다. 320·390·430px에서 기분 선택과 네 가지 돌봄 버튼이 첫 화면에 있으며 터치 높이가 각각 44px 이상임을 검증했다.
- 실기 검수 담당자는 토스 헤더·기기별 안전 영역, 기존 설치에서 업데이트한 뒤 실제 SDK 저장값 복원, 앱 종료 후 기록 유지, 네이티브 공유 창과 수신자의 공개 링크 열기를 확인해야 한다. 이번 검증은 Chromium과 모의 SDK까지다.
