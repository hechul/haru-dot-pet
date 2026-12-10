# 하루도트펫 · 다락방 출시 후보

기준은 `hechul/haru-dot-pet`의 `9fc4ab129afa3ab19f49e4e46b657670cf827ac9`이다. 작업 브랜치는 `codex/haru-dot-pet-redesign`이다. 미니앱 식별자는 `haru-dot-pet`, 공유 경로는 `intoss://haru-dot-pet`, WebView 출력은 `dist/`다.

## 첫 화면과 아트

첫 화면은 날짜와 펫 이름, 방 전체, 기분 네 가지, 오늘의 돌봄 순으로 읽힌다. 완료 표시와 남은 XP는 돌봄 옆에 두었다. 레벨·애정도·소품 수는 설정에 있다. 날씨는 사용자 기분과 기기 시각으로 연출한 방 분위기다. 초기 노을은 고정된 기본 색감이다.

**이번 빌드에 사용한 방 그림은 기준 브랜치의 `public/art/room-bg.png`(960×540)이다.** 러그 중앙에 발과 그림자를 맞췄다. 방은 전체 비율을 유지하고, 별빛과 빗방울은 각각의 유리 영역에 클리핑한다. 펫은 같은 도감 ID로 40×40 프레임을 그린다. 씨앗 잎과 날개가 난 알, 별 끝이 달린 고양이 귀, 뭉게구름 꼬리를 추가했다. 도감과 진화 시트는 저장소의 로컬 초상화를 사용한다.

요청한 ChatGPT 생성 원본은 `/harudot-attic-sunset.png`이다. 전달받은 프롬프트 요약은 4:3의 빈 노을 다락방, 나무 들보, 3열×2행 창, 앰버 램프, 연두색 타원 러그다. Library에서 지정한 ID `libfile_5050457ad9708191a2dded77b0f093eb`, backing ID `file_000000001cbc8206beb17d87692794d3`와 크기 1,759,736바이트를 확인했다. 전달받은 원본 사양은 1448×1086, SHA-256 `391c4b8fc691829766bd781c91bb2df76467e5b91a781de7e00d2cd3e7985e80`이다. 다운로드 도구와 권한 확장 재시도가 `hosted apps tools/list request failed: proxy tunnel HTTP 403`을 반환했다. 두 ID로 전송을 준비한 후 공식 materialize 도구도 `download failed: proxy tunnel HTTP 403`을 반환했다. 원본 바이트 검증과 적용은 미완료이며 Git·dist·AIT에 `attic-sunset.png`는 없다. 승인된 대체 방의 Git 파일·dist·추출 파일은 다음 SHA-256과 일치한다.

```text
275b5e816762eba824499f07afc864df8e3e06dcde769f5142a11fdf520c893a  public/art/room-bg.png
```

## 빌드와 재현

저장소 루트 `/workspace/haru-dot-pet`에서 Node v24.22.3, npm 11.19.1, TypeScript 5.9.3, Vite 7.3.8, 앱인토스 SDK 및 CLI 3.12.2를 사용했다.

```sh
npm ci
npm test
npm run build
REVIEW_PNG=/tmp/haru-dot-pet-390.png npm run test:browser
```

`npm ci`는 173개 패키지를 설치했다. esbuild와 protobufjs에 대한 npm allowScripts 경고가 있었고 설치와 빌드는 종료 코드 0이었다. 브라우저 테스트는 Chromium 156.0.8078.79와 Playwright Core 1.65.2를 사용한다. Chromium 실행 경로는 기본 `/usr/bin/chromium`이며 `CHROMIUM`으로 지정할 수 있다. 4173·5173 포트가 필요하다.

```text

> haru-dot-pet@0.1.0 build
> tsc --noEmit && vite build && ait build

vite v7.3.8 building client environment for production...
transforming...
✓ 86 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   0.44 kB │ gzip:  0.30 kB
dist/assets/index-CTwp6bDN.css   17.73 kB │ gzip:  5.01 kB
dist/assets/index-CSROuGxY.js   296.69 kB │ gzip: 97.39 kB
✓ built in 1.25s
│
◆  앱인토스 빌드가 완료되었습니다. (haru-dot-pet.ait)
│
●  deploymentId: 01a25fec-78f0-70e7-8ed7-1f6d21e6ac86
```

## 패키지 검증

| 항목 | 결과 |
| --- | ---: |
| `./haru-dot-pet.ait` | 1,741,349바이트 |
| 압축 해제된 일반 파일 16개 합계 | 1,947,098바이트 |
| 100MB 한도 | 통과 |

이 빌드의 AIT SHA-256은 `9c9286bf454cf64adf408c881220e5a69272e26a07ad4615313a428ae5e92aa0`이다. 빌드마다 ID가 달라진다. CRC 확인 후 임시 디렉터리에 실제로 압축을 풀고 모든 `sources/` 파일을 `dist/`와 비교했다.

```sh
sha256sum haru-dot-pet.ait public/art/room-bg.png dist/art/room-bg.png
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

- 단위 16건. 기존 v1 진행 복원, 저장된 도감 ID·선택한 모습·XP·이름·오늘 돌봄 복원, 알림 키 부재 시 ON, 기분 중복 보상, 돌봄 제한, 해금·진행률·날짜 전환, 저장 실패와 지연된 읽기, 픽셀 프레임을 검사한다. 읽지 못했거나 파싱에 실패한 상태 키는 해당 세션에서 쓰기를 보류한다.
- Chromium 6건. 320·390·430px 각각에서 실제 SDK를 포함한 프로덕션 진입점과 테스트 전용 모의 SDK 진입점을 조작한다. 첫 화면의 기분·돌봄 터치 범위, 진행·진화·도감 변신, 설정, 키보드 조작, 동작 감소, 복사 및 직접 선택 폴백을 확인한다. 모의 SDK에서는 새로고침 후 저장값 복원과 공유 메시지 전달을 확인한다. 검증 중 외부 요청은 0건이다.
- 기분 4종×시간대 4종의 이미지 차이와, 같은 조명에서 시간이 흐를 때 별밤·빗방울의 픽셀 변화가 유리 경계 안에만 있는지 비교한다. 초기 검사에서는 380ms 간격의 두 프레임이 같은 호흡 자세여서 단언이 실패했다. 실제 자세가 바뀔 때까지 제한 시간 내 관찰하도록 수정했다. 픽셀 검사 전용 캔버스에는 Chromium의 반복 읽기 성능 경고에 따라 `willReadFrequently`를 지정했다.
- 390×844 첫 화면을 캡처해 러그 위 발 위치·방 구도·버튼 배치를 직접 확인했다. 첫 캡처의 가는 픽셀 이음선을 제거하기 위해 인접 픽셀 사각형이 정수 좌표 경계를 공유하도록 수정했다.
- 실기 검수 담당자는 토스 헤더·기기별 안전 영역, 기존 설치에서 업데이트한 뒤 실제 SDK 저장값 복원, 앱 종료 후 기록 유지, 네이티브 공유 창과 수신자의 공개 링크 열기를 확인해야 한다. 이번 검증은 Chromium과 모의 SDK까지다.
