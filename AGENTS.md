# AI Lighting — 에이전트 안내

Art-Net 우선 조명 자동화·라이브 제어 앱입니다. Electron + React(TypeScript) + Tailwind + Node(UDP/OSC/HTTP)로 구성합니다.

## 먼저 읽을 것

- `전체구조안내서.md` — 폴더·엔진·창 분리·비밀 파일의 원본. 이 파일과 다르면 안내서가 맞습니다.
- `작업인계.md` — 지금 상태와 다음 할 일
- `작업일지.md` 맨 위 2~3개 — 최근 작업

## 실행·검사 (Node.js 20+)

```bash
cd ~/Dev/AI_lighting
npm install
npm test                 # 엔진·Companion·페일오버·음원·큐·패치·AI 단위/통합 테스트
npm run electron:dev     # 원격 무대 렌더러 묶은 뒤 Vite + Electron Live 창
npm run build            # 배포 번들 (sourcemap off · minify · drop console)
npm run scan:leak        # dist/dist-electron 문자열 누출 스캔
npm run pack             # electron-builder asar 패키지 (선택)
npm run dist:mac         # 맥 dmg + dir → EXE/
npm run dist:win         # 윈도우 nsis + dir (가능 시)
npm run mobile:sync      # Capacitor iOS Remote에 mobile-remote 동기화
npm run mobile:ios:testflight  # Archive → TestFlight (이번 작업에서는 업로드하지 않음)
npm run dev              # 동일 (Electron 포함). Setup은 앱 내 「Setup 창 열기」또는 #/setup
```

Setup에서 인벤토리·무대 폼·AI 배치·패치·Art-Net·**DMX/Art-Net 모니터**·I/O, MP3/WAV/AIF/AIFF 로드. Live에서 모드1–3 + 단축키/Companion API + Art-Net 송출(Live UI에 채널·세팅 비노출).

Companion(기본 LAN `0.0.0.0:3920`): **Bearer/X-Companion-Token 필수**(health·원격 UI 정적 파일 제외). 원격 UI: `http://<맥IP>:3920/remote/` · 토큰은 Setup「Companion 인증」또는 `userData/.../secrets/companion-token`. 로컬만: `COMPANION_BIND=127.0.0.1`. OSC 받기 기본 `43710` · bind `127.0.0.1`(LAN은 `OSC_BIND=0.0.0.0`, 포트는 `OSC_LISTEN_PORT`).

iOS 조작 앱(번들 `com.anyplan75.ailighting.remote`): `mobile-remote/` 연결 화면에서 같은 Wi-Fi Companion을 찾고, 토큰은 앱 화면에서만 입력한다. 연결되면 앱 안에서 맥 `/remote/` 를 연다. 가로에서는 라이브 연출 화면. 토큰을 코드에 넣지 않는다.

## 전역 앱 보호 및 아키텍처 절대 규칙

전역 앱 보호·서버 분리·배포 보안은 `.cursor/rules/app-protection.mdc`(Grok Build Master Rules)를 절대 규칙으로 따른다. 요약:

| 영역 | 규칙 |
| --- | --- |
| 클라이언트(렌더러) | UI·입력·미리보기·단축키만. **API 키·AI 프롬프트·규칙 폴백·추천 알고리즘 금지** |
| 서버(Electron main) | secrets(0o600)·LLM HTTP·`electron/ai/*` 추천/폴백·Companion 인증·Art-Net/OSC |
| 비밀 IPC | `ai:has-api-key` / `ai:save-api-key` / `ai:recommend-placement`만. **`ai:load-api-key` 평문 로드 금지** |
| Companion | 기본 LAN bind + 로컬 토큰 + CORS(사설망) + 명령 허용목록 · 원격 UI는 실행 조작만 |
| OSC | 기본 포트 `43710` · bind `127.0.0.1` (`OSC_BIND`로 LAN 선택) |
| 배포 빌드 | sourcemap OFF · minify · drop console · asar. `npm run scan:leak` 통과 |
| 엔진 IP 경계 | merge/masterDimmer/crossfade/프리셋 핵심은 main 이전 대상. 단기: AI는 main 전용. 렌더러는 결과·명령만 |
| 라이선스 | 루트 `LICENSE`(Proprietary) · 주요 소스 SPDX · `NOTICE` 의존성 고지 |
| 오프라인 | LLM 실패·`provider=none` → main 내 규칙 폴백 |

## 꼭 지킬 것

- Live View에 채널 주소·주파수·복잡한 타임라인 편집기를 노출하지 않습니다.
- Live와 Setup/Stage는 창(또는 라우트)을 분리합니다. Setup은 팝아웃 BrowserWindow.
- 엔진 우선순위: Blackout > Safe Look > Hold > Override > 활성 모드.
- Dimmer = HTP, Color/Pan/Tilt/Strobe = LTP. 마스터 디머는 Dimmer·가상 디머에만.
- 비밀 값(키·토큰·실기기 IP 등)은 코드에 넣지 말고 `secrets/` 또는 `.env`에 두고 gitignore를 확인합니다.
- `EXE/`, `node_modules/`, `dist/`, `dist-electron/`는 커밋하지 않습니다.
- Dev 루트에 파일을 흩뿌리지 않습니다. 작업은 이 폴더(`~/Dev/AI_lighting`)만 사용합니다.

## 작업 방식 (Cursor·Devin 공통)

- 시작: 이 파일 → `작업인계.md` → (필요 시) `전체구조안내서.md` 해당 절 → `작업일지.md` 맨 위.
- 새 작업은 최신 `main`에서 브랜치: Cursor `cursor/<설명>-<4자리>`, Devin `devin/<설명>`.
- 끝나면 `작업인계.md`·`작업일지.md`를 갱신하고 PR로 `main`에 합칩니다.
- 구조·실행 명령·데이터 경로가 바뀌면 같은 PR에서 `전체구조안내서.md`도 고칩니다.

## 실행 파일 (EXE 폴더)

- `EXE/<기기>/`에 버전별 보관. 이름: `AILighting-<기기>-<버전>[-빌드N].<확장자>`
- `EXE/`는 git에 올리지 않습니다.
