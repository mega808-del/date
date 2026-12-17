# 📅 올인원 날짜 계산기

`https://mega808-del.github.io/date/` — 설치 없이 바로 쓰는 날짜 계산 PWA.
서버·DB 없이 **모든 계산과 저장이 이 기기 브라우저 안에서** 처리됩니다.

## 기능

화면 맨 위 **오늘 날짜 카드** 바로 아래에 3D 입체 버튼 4개(`나이` · `양력/음력` · `날짜/기념일` · `전역일`)가 있고,
**설정**은 오른쪽 아래에 떠 있는 3D 버튼으로 엽니다.

| 화면 | 내용 |
| --- | --- |
| **나이** | 맨 위 열두 띠 동물 → 누르면 그 띠의 생년·나이 목록, 생년(4자리)만 넣어도 띠·나이, 생년월일을 넣으면 만 나이·연 나이·세는 나이·태어난 날 수·다음 생일 D-Day |
| **양력/음력** | 양력 ↔ 음력 변환 (윤달 지원), 음력 2월 29·30일, 같은 음력 날짜의 앞으로 5년 양력 날짜, 공휴일 표시 |
| **날짜/기념일** | 한 탭 안 세그먼트 3개 — `D-Day 계산`, `날짜 더하기`(기준일 + N일, 프리셋), `기념일`(저장·목록·음력 생일 환산·.ics) |
| **전역일** | 입대일 + 군별 복무기간 → 전역일(소집해제일), 진행률, 남은 일수 |
| **설정** (오른쪽 아래 버튼) | 계산 기준 안내, 개인정보처리방침(https://mega808-del.github.io/cozypick-privacy/), 문의, 앱 버전, 비정부 기관 고지, 저장한 기념일 지우기 |

- 결과 복사·캘린더(.ics) 내보내기는 각 결과 카드의 버튼으로 합니다.

- **한국 공휴일**: 설날·추석·부처님오신날을 음력 라이브러리로 계산하고, 주말·겹침 대체공휴일 규칙을 적용해 달력과 결과 카드에 표시합니다. (자동 계산값이라 실제 고시와 다를 수 있습니다.)
- **캘린더(.ics)**: 저장한 기념일·계산 결과를 `.ics`로 내려받아 삼성 캘린더·구글 캘린더에 넣으면 기기 알림까지 받을 수 있습니다. 음력 기념일은 해마다 양력 날짜가 달라서 5~10년치 일정을 각각 넣습니다.
- **결과 복사**: 모든 결과 카드에 복사 버튼.

## 실행

- **웹**: https://mega808-del.github.io/date/
- **로컬**: `index.html` 파일을 브라우저로 열기 (Tailwind·Lucide·lunar-javascript는 CDN에서 불러옵니다)

## 파일 구조

```
index.html            앱 전체 (HTML + CSS + JS)
manifest.json         PWA 매니페스트 (아이콘·바로가기)
sw.js                 서비스 워커 (오프라인 캐시, 캐시 버전 date-calc-v7)
icon.svg / icon-192.png / icon-512.png / apple-touch-icon.png
tests/date-core.test.mjs     계산 로직 테스트 (Node)
tests/browser-360.mjs        360px 모바일 + 데스크톱 브라우저 테스트 (Playwright)
tests/browser-audit.mjs      320·360·412px 넘침 0 + 전체 계산·기능 점검 (Playwright, 147개 항목)
tests/lunar.cjs              테스트용 lunar-javascript 사본
```

## 테스트

```bash
node tests/date-core.test.mjs      # 음력·윤달·만 나이·전역일·공휴일·.ics 계산 검증 (56개)
node tests/browser-360.mjs         # 360×800·데스크톱 실동작: 3D 탭 4개·설정 버튼·나이 화면 계산·콘솔 오류 0 (65개)
node tests/browser-audit.mjs       # 320·360·412 모바일 + 1280 데스크톱: 모든 탭 넘침 0, 나이·음력·D-Day·기념일·전역일·설정·뒤로 가기
# 실행 전: export LD_LIBRARY_PATH=/workspace/.browserdeps/root/usr/lib/x86_64-linux-gnu (Chromium 라이브러리)
```

## 사용 라이브러리 (모두 CDN)

| 라이브러리 | 용도 |
| --- | --- |
| Tailwind CSS (Play CDN) | 스타일링 |
| Lucide Icons | 아이콘 |
| lunar-javascript 1.7.1 | 양·음력 변환 |

배포: `main` 브랜치 루트 → GitHub Pages.
