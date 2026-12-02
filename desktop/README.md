# MONOLITH CRUSHER — PC / Steam 데스크톱 빌드

브라우저에서 도는 것과 **완전히 같은 정적 파일**을 Electron으로 감싸 Windows `.exe`로 만드는 폴더입니다.
GitHub Pages(`https://kyb9688.github.io/sorting-factory/`)는 그대로 유지되고, 이 폴더는 그 사이트에 영향을 주지 않습니다.

## 실행

```bash
cd desktop
npm install        # 최초 1회
npm start          # sync 후 1600x900 전체화면으로 실행
npm run dist       # Windows portable + 설치본(.exe) 빌드 → desktop/dist
```

- `npm run sync` — 루트의 `index.html`, `styles.css`, `src/`, `assets/`를 `desktop/app`으로 복사.
- `SF_WINDOWED=1 npm start` — 전체화면 대신 1600×900 창으로 실행.
- `F11` / `Alt+Enter` 전체화면 전환, `Alt+F4` 종료.

## 스팀에 올릴 때

1. `npm run dist`로 나온 `.exe`(portable)를 스팀 파이프라인 `content/`에 넣고 `steam_appid.txt`를 채운다.
2. 스팀 상점 페이지에는 루트 `README.md`의 스크린샷과 설명을 그대로 쓸 수 있다.
