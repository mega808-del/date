# 📅 올인원 날짜 계산기

`https://mega808-del.github.io/date/` — 설치 없이 바로 쓰는 날짜 계산 PWA.
서버·DB 없이 **모든 계산과 저장이 이 기기 브라우저 안에서** 처리됩니다.

## 기능

| 탭 | 내용 |
| --- | --- |
| **양/음력** | 양력 ↔ 음력 변환 (윤달 지원), 음력 2월 29·30일, 같은 음력 날짜의 앞으로 5년 양력 날짜, 공휴일 표시 |
| **날짜** | 기준일 + N일 계산(직접 입력·프리셋), D-Day 계산, 결과 복사·캘린더(.ics) 내보내기 |
| **나이** | 만 나이(생일 기준 정확 계산)·연 나이·세는 나이, 띠·간지, 다음 생일 D-Day, 년생으로 띠·나이 찾기 |
| **기념일** | 기념일 저장(localStorage) — 양력/음력, 매년 반복, 가까운 순 D-Day 정렬, 음력 생일 양력 자동 환산, .ics 내보내기 |
| **전역** | 입대일 + 군별 복무기간 − 1일 → 전역일, 진행률, 남은 일수 |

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
sw.js                 서비스 워커 (오프라인 캐시, 캐시 버전 date-calc-v4)
icon.svg / icon-192.png / icon-512.png / apple-touch-icon.png
tests/date-core.test.mjs   계산 로직 테스트 (Node)
tests/browser-360.mjs      360px 모바일 브라우저 테스트 (Playwright)
tests/lunar.cjs             테스트용 lunar-javascript 사본
```

## 테스트

```bash
node tests/date-core.test.mjs      # 음력·윤달·만 나이·전역일·공휴일·.ics 계산 검증
node tests/browser-360.mjs         # 360px Chromium 실동작 + PWA 설치 가능성 + 콘솔 오류 0
```

## 사용 라이브러리 (모두 CDN)

| 라이브러리 | 용도 |
| --- | --- |
| Tailwind CSS (Play CDN) | 스타일링 |
| Lucide Icons | 아이콘 |
| lunar-javascript 1.7.1 | 양·음력 변환 |

배포: `main` 브랜치 루트 → GitHub Pages.
