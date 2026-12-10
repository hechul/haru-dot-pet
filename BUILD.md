# 하루도트펫 1단계 빌드

`hechul/haru-dot-pet`의 `codex/phase-1-ait-scaffold` 브랜치는 원격 `main`의 `edf34a438957c6ed440ac69d3eaac716f22aed4e`에서 시작했다. 시작 시 로컬 작업 트리는 깨끗했고, README.md, SPEC.md, 프로토타입의 HTML과 픽셀 엔진, 참조 스크린샷 7장을 확인했다.

루트 진입점 `/`은 React로 `하루도트펫` 제목 하나를 표시한다. `apps-in-toss.config.ts`에는 `appName: 'haru-dot-pet'`, `webBundleDir: 'dist'`, 빈 `webView`와 권한 목록을 설정했다. [앱인토스 WebView SDK 연동 가이드](https://developers-apps-in-toss.toss.im/ai-vibe-coding/tutorials/webview)

## 환경과 경로

| 항목 | 검증 값 |
| --- | --- |
| 작업 경로 | `/workspace/haru-dot-pet` |
| Node.js / npm | `v24.22.3` / `11.19.1` |
| 앱인토스 Web SDK / CLI | `@apps-in-toss/web-framework@3.12.2` / `@apps-in-toss/cli@3.12.2` |
| CLI 실행 경로 | `./node_modules/.bin/ait` |
| React / TypeScript / Vite | `19.2.9` / `5.9.3` / `7.3.8` |
| WebView 빌드 / AIT | `dist/` / `./haru-dot-pet.ait` |

## 재현

브랜치의 저장소 루트에서 실행한다.

```sh
node --version
npm --version
npm ci
./node_modules/.bin/ait --version
npm run build
npm run preview -- --host 127.0.0.1 --port 3000 --strictPort
```

브라우저에서 `http://127.0.0.1:3000/`를 열면 된다. 개발 모드는 `npm run dev`로 실행한다. `npm ci`는 lockfile로 172개 패키지를 설치했다. 설치 중 npm이 `esbuild@0.28.2`의 설치 스크립트에 대한 `allowScripts` 경고를 출력했고, 설치와 빌드는 모두 종료 코드 0으로 완료됐다.

최종 빌드 로그에서 npm 버전 알림을 생략했다.

```text

> haru-dot-pet@0.1.0 build
> tsc --noEmit && vite build && ait build

vite v7.3.8 building client environment for production...
transforming...
✓ 26 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                  0.36 kB │ gzip:  0.27 kB
dist/assets/index-DTeQ8TeM.js  193.22 kB │ gzip: 60.67 kB
✓ built in 724ms
│
◆  앱인토스 빌드가 완료되었습니다. (haru-dot-pet.ait)
│
●  deploymentId: 01a25f05-c46b-763d-be07-35571fc5f61a
```

위 deploymentId는 로컬 빌드 로그에 기록된 값이다. CLI가 실행될 때 새 ID가 생성되므로 재빌드 시 압축 바이트 수가 달라질 수 있다.

## AIT 크기와 내용

Python `zipfile`로 AIT 컨테이너 내부 ZIP의 CRC를 확인하고, 임시 디렉터리에 실제로 풀어 파일 크기를 합산했다. `sources/index.html`은 `dist/index.html`과 바이트 단위로 일치했다. 압축 해제 합계는 100 MB(100,000,000바이트) 이하이다. [앱인토스 개발자 커뮤니티의 번들 한도 안내](https://techchat-apps-in-toss.toss.im/t/topic/4060)

| 항목 | 바이트 |
| --- | ---: |
| `haru-dot-pet.ait` 전체 | 65,877 |
| `bundle.json` | 557 |
| `project-package.json` | 535 |
| `sources/index.html` | 362 |
| `sources/assets/index-DTeQ8TeM.js` | 193,221 |
| 압축 해제 파일 합계 | 194,675 |

```sh
python3 - <<'PY'
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

artifact = Path('haru-dot-pet.ait')
with ZipFile(artifact) as archive, TemporaryDirectory() as target:
    assert archive.testzip() is None
    archive.extractall(target)
    files = sorted(p for p in Path(target).rglob('*') if p.is_file())
    for path in files:
        print(path.relative_to(target), path.stat().st_size)
    total = sum(path.stat().st_size for path in files)
    print('AIT bytes:', artifact.stat().st_size)
    print('Extracted bytes:', total)
    assert total <= 100_000_000
    assert (Path(target) / 'sources/index.html').read_bytes() == Path('dist/index.html').read_bytes()
PY
```

## 검증 결과

- 자동화 테스트 스위트 0건. 빌드 중 TypeScript 타입 검사와 번들 생성은 통과했다.
- 브라우저 스모크 1건 통과. Chromium `156.0.8078.79`와 Playwright Core `1.65.2`로 실행 중인 프로덕션 미리보기의 `/`를 390×844에서 열어 HTTP 200, 표시된 제목과 문서 제목, 본문의 유일한 텍스트가 `하루도트펫`인지 확인했다. 페이지 오류, 오류 콘솔 메시지, HTTP 4xx/5xx 응답은 없었다.
- Chromium의 `--dump-dom` 시도는 20초에 시간 초과되어 Playwright로 전환했다. 초기 Playwright 검사에서 브라우저의 `/favicon.ico` 요청이 404를 반환했다. HTML에 빈 데이터 URL 파비콘을 지정한 뒤 다시 빌드하고 같은 진입점을 검증했다.
- 토스 앱 내 WebView와 콘솔 QR은 이번 단계의 미검증 항목이다.
