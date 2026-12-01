# 쓱싹 분류대 · Vortex Sweeper — PC / Steam 데스크톱 빌드 (v13)

브라우저에서 도는 것과 **완전히 같은 정적 파일**을 Electron으로 감싸서 스팀에 올릴 수 있는
Windows `.exe`로 만드는 폴더입니다. GitHub Pages(`https://kyb9688.github.io/sorting-factory/`)는
그대로 유지되며, 이 폴더는 그 사이트에 아무 영향도 주지 않습니다.

## 폴더 구조

```
sorting-factory/
├─ index.html          ← GitHub Pages가 서빙하는 그 파일
├─ styles.css
├─ src/                ← 게임 코드 (render / game / tree / ui / audio / config)
└─ desktop/
   ├─ package.json     ← Electron + electron-builder 설정
   ├─ electron-main.js ← 1600×900 · 테두리 없는 전체화면 창, F11/Alt+Enter 토글
   ├─ scripts/sync-static.js ← 상위 정적 파일을 desktop/app/ 으로 복사
   └─ README.md        ← 이 문서
```

`npm run sync`가 `index.html`, `styles.css`, `src/`를 `desktop/app/`으로 복사합니다.
게임을 고친 뒤에는 항상 `npm run dist`(안에서 sync를 먼저 실행)로 다시 빌드하세요.

## 준비물

- Windows 10 / 11 (x64)
- [Node.js](https://nodejs.org) 20 LTS 이상 (npm 포함)
- 첫 `npm install` 때 Electron 약 100MB를 내려받으므로 인터넷 연결 필요

## 1. 창모드로 바로 실행해 보기

```bat
cd desktop
npm install
npm start
```

`npm start` = `sync` + `electron .`
기본은 테두리 없는 전체화면입니다. 창모드로 띄우려면:

```bat
set SF_WINDOWED=1
npm start
```

## 2. 배포용 `.exe` 만들기

```bat
cd desktop
npm run dist
```

결과물 (`desktop/dist/`):

| 파일 | 용도 |
|---|---|
| `SsSort-4.0.0-portable.exe` | 설치 없이 실행되는 단일 파일 — 스팀 빌드 업로드용으로 가장 간단 |
| `SsSort-4.0.0-setup.exe` | NSIS 설치 파일 (바탕화면/시작메뉴 바로가기) |

빌드만 확인하고 싶으면 `npm run dist:dir` (압축 없는 `dist/win-unpacked/`).

## 3. 스팀에 올리기

### 로컬 테스트 (스팀 클라이언트에 바로 추가)
1. 스팀 → 라이브러리 → **게임 추가 → 비 Steam 게임 추가**
2. `desktop/dist/SsSort-4.0.0-portable.exe` 선택
3. 라이브러리에서 실행 → 전체화면으로 뜨는지 확인

### 정식 스팀 출시 (Steamworks)
1. [Steamworks](https://partner.steamgames.com)에서 앱 ID 발급 (보통 $100 등록비)
2. **SteamPipe**로 `desktop/dist/win-unpacked/` 내용을 업로드 (또는 portable exe를 실행 파일로 지정)
3. 앱 관리 → 설치 → **실행 옵션**에 실행 파일 지정 (`SsSort.exe`)
4. 상점 페이지·트레일러·태그(캐주얼, 시뮬레이션, 힐링) 등록 후 심사 제출

스팀 자동 실행 설정(컨트롤러/오버레이)이 필요하면 `steam_appid.txt`에 앱 ID를 넣고
`steamworks.js`를 추가로 연결하면 됩니다 (아래 참고).

## 4. 아이콘 (선택)

`desktop/build/icon.ico` (256×256, 여러 해상도 포함)를 넣으면 exe 아이콘에 자동 적용됩니다.
없으면 Electron 기본 아이콘이 들어갑니다. `build/icon.png`(512×512)도 함께 두면 좋습니다.

## 5. 세이브 데이터

- 게임 진행은 브라우저와 동일하게 `localStorage`에 저장됩니다.
  Electron에서는 `%APPDATA%\SsSort\Local Storage\` 아래에 남습니다.
- 설정(Esc) → **세이브 내보내기 / 가져오기**로 JSON 백업·복원이 가능합니다.
  스팀 클라우드에 올리려면 `%APPDATA%\SsSort` 폴더를 Steam Cloud 경로로 지정하거나,
  JSON을 직접 백업하세요.

## 6. steamworks.js 연동 (선택)

도전과제 12개를 스팀 도전과제로 그대로 미러링하고 싶을 때만 추가합니다.

```bat
npm install steamworks.js
```

`electron-main.js` 상단에:

```js
let steamworks = null;
try { steamworks = require('steamworks.js'); } catch (e) { /* 스팀 없이 실행 */ }
app.whenReady().then(() => {
  if (steamworks) {
    const client = steamworks.init(480); // 480 = Spacewar 테스트 앱 ID
    global.steamClient = client;
  }
  createWindow();
});
```

페이지 쪽에서는 `window.__game.state.ach`에 달성 ID가 쌓이므로, preload에서
`ipcRenderer`로 메인에 알려 `client.achievement.activate(id)`를 호출하면 됩니다.
도전과제 ID는 `src/config.js`의 `ACHIEVEMENTS[].id`와 동일하게 맞추면 됩니다.

## 문제 해결

- **하얀 화면**: `npm run sync`를 먼저 실행했는지 확인 (`desktop/app/index.html` 존재 여부)
- **빌드 실패 (코드 서명)**: 개인 빌드는 서명이 없어도 됩니다. SmartScreen 경고는 "추가 정보 → 실행"
- **소리가 안 남**: 창을 한 번 클릭해야 오디오가 열립니다 (브라우저와 동일한 정책)
- **세이브 초기화**: 설정 → 진행 초기화, 또는 `%APPDATA%\SsSort` 폴더 삭제

## v13 패키징 메모

v13은 코어가 **소용돌이 스위퍼 + 25초 런 + 41노드 별자리**로 바뀌었습니다. 정적 파일 구성은
그대로이므로 `npm run sync && npm run dist`만 다시 돌리면 됩니다. 오프라인 실행 시 Google Fonts가
로드되지 않아도 시스템 폰트로 폴백합니다. 오디오는 WebAudio 즉석 합성이라 별도 샘플 파일이 없습니다.
