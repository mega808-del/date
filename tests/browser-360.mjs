/* 모바일 360×800 / 데스크톱 브라우저 실동작 테스트 (Chromium headless)
 * 검사 항목: 콘솔·페이지 오류 0, 오늘 날짜 카드 아래 3D 탭 4개, 오른쪽 아래 설정 버튼,
 *            나이 탭(동물 → 생년 → 만 나이), 날짜/기념일 탭, 전역일 탭, 가로 넘침 0
 */
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('/workspace/.tools/pw/node_modules/playwright-core');

const ROOT = process.env.DATE_ROOT ? path.resolve(process.env.DATE_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.DATE_SHOTS || '/workspace/.tmp/date-screenshots';
const CHROME = process.env.CHROME_BIN || '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const PORT = Number(process.env.DATE_PORT || 8799);
const URL_ = 'http://127.0.0.1:' + PORT + '/index.html';
/* DATE_WEBVIEW=1 이면 안드로이드 앱(WebView)처럼 window.AndroidShare 를 넣고 검사한다 */
const WEBVIEW = !!process.env.DATE_WEBVIEW;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
let failures = 0;
function check(name, cond, extra) {
  if (cond) results.push('  ✓ ' + name);
  else { failures++; results.push('  ✗ ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}
async function waitFor(fn, timeout = 6000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await fn()) return true; } catch (e) {}
    await sleep(60);
  }
  return false;
}
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

/* 오늘 기준 기대값 (테스트 실행일과 무관하게 같은 규칙으로 계산) */
const NOW = new Date();
const BIRTH_Y = 1996, BIRTH_M = 12, BIRTH_D = 31;
let MAN_AGE = NOW.getFullYear() - BIRTH_Y;
if (NOW.getMonth() + 1 < BIRTH_M || (NOW.getMonth() + 1 === BIRTH_M && NOW.getDate() < BIRTH_D)) MAN_AGE--;
const YEAR_AGE = NOW.getFullYear() - BIRTH_Y;
const KOREAN_AGE = YEAR_AGE + 1;
const nb = new Date(NOW.getFullYear(), BIRTH_M - 1, BIRTH_D);
if (nb < new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate())) nb.setFullYear(NOW.getFullYear() + 1);
const DDAY = Math.round((nb - new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate())) / 86400000);
const text = s => (s || '').replace(/\s+/g, ' ').trim();
const itext = (page, sel) => page.innerText(sel).then(text);

let browser;
const consoleErrors = [];
const pageErrors = [];
let page;
try {
  await waitFor(async () => (await fetch(URL_)).ok, 8000);
  mkdirp(SHOTS);
  browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'] });
  const context = await browser.newContext({
    viewport: { width: 360, height: 800 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  if (WEBVIEW) await context.addInitScript(() => { window.AndroidShare = { share: () => {} }; });
  page = await context.newPage();
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto(URL_, { waitUntil: 'networkidle' });
  await page.waitForSelector('#panel-age:not(.hidden)');
  await sleep(400);

  /* ---------- 1. 오늘 날짜 카드 + 3D 탭 4개 ---------- */
  if (WEBVIEW) {
    check('앱(WebView): 설치 버튼 숨김', !(await page.isVisible('#install-app-btn')));
    check('앱(WebView): 서비스 워커 등록 안 함', !(await page.evaluate(() => 'serviceWorker' in navigator && !!navigator.serviceWorker.controller)));
  }
  check('첫 화면: 오늘 날짜 카드', /월 \d+일 .요일/.test(text(await page.textContent('#today-date'))), text(await page.textContent('#today-date')));
  check('첫 화면: 연도·띠 표시', (await page.textContent('#today-chip')).includes('띠해'), text(await page.textContent('#today-chip')));
  const tabs = await page.$$eval('#top-tabs [data-tab]', els => els.map(e => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    return {
      key: e.dataset.tab,
      label: e.querySelector('.tab3d-label').textContent.trim(),
      w: Math.round(r.width), h: Math.round(r.height),
      top: Math.round(r.top), bottom: Math.round(r.bottom),
      shadow: s.boxShadow, radius: parseFloat(s.borderRadius),
    };
  }));
  const labels = tabs.map(t => t.label);
  check('탭 4개 순서: 나이 · 양력/음력 · 날짜/기념일 · 전역일', JSON.stringify(labels) === JSON.stringify(['나이', '양력/음력', '날짜/기념일', '전역일']), JSON.stringify(labels));
  check('탭이 오늘 날짜 카드 바로 아래', await (async () => {
    const card = await page.$eval('#today-card', e => e.getBoundingClientRect().bottom);
    return Math.abs(tabs[0].top - card) < 24;
  })(), JSON.stringify({ tabTop: tabs[0].top }));
  check('탭이 화면 위쪽(스크롤 전)에 있음', tabs[0].top < 260, tabs[0].top);
  check('탭 4개 3D 입체 그림자(아래쪽 4px)', tabs.every(t => /0px 4px 0px/.test(t.shadow)), tabs[0].shadow.slice(0, 80));
  check('탭 모서리 둥글게', tabs.every(t => t.radius >= 12), tabs[0].radius);
  const labelBoxes = await page.$$eval('#top-tabs .tab3d-label', els => els.map(e => {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return { h: r.height, w: r.width, lh: parseFloat(cs.lineHeight), fs: parseFloat(cs.fontSize), fit: e.scrollWidth <= e.clientWidth + 1 };
  }));
  check('탭 라벨 모두 한 줄 + 잘림 없음', labelBoxes.every(b => b.h < 22 && b.fit && b.fs >= 13), JSON.stringify(labelBoxes));
  check('탭 4개가 화면 폭 안에 나란히', tabs[3].top === tabs[0].top && Math.abs(tabs[3].w - tabs[0].w) <= 1, JSON.stringify(tabs.map(t => [t.key, t.w, t.top])));

  /* ---------- 2. 나이 탭: 동물 → 생년 → 나이 ---------- */
  const ageOrder = await page.evaluate(() => {
    const grid = document.getElementById('zz-grid');
    const input = document.getElementById('age-birth');
    return !!(grid.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  check('나이 화면: 동물 그리드가 입력칸 위에 있음', ageOrder);
  check('나이 화면: 동물 12개', (await page.$$('#zz-grid button')).length === 12);
  const cardCount = await page.$$eval('#panel-age #age-card', els => els.length);
  check('나이 화면: 카드 한 장으로 합쳐짐', cardCount === 1, cardCount);
  check('나이 화면: 옛 머리글(만 나이 & 띠) 없음', !(await page.textContent('#panel-age')).includes('만 나이 & 띠'));

  await page.click('#zz-btn-tiger');
  await sleep(250);
  check('동물 클릭 시 강조 표시', await page.$eval('#zz-btn-tiger', e => e.getAttribute('aria-pressed') === 'true'));
  check('동물 클릭 시 관련 띠 생년 안내', text(await page.textContent('#zz-summary')).includes('호랑이띠'), text(await page.textContent('#zz-summary')));
  const tigerYears = await page.$$eval('#zz-table tbody tr td:first-child', els => els.map(e => parseInt(e.textContent, 10)));
  check('호랑이띠 생년 목록(12년 주기)', tigerYears.length >= 5 && tigerYears.every(y => (y - 2010) % 12 === 0 || (2010 - y) % 12 === 0), JSON.stringify(tigerYears));

  await page.fill('#age-birth', '1996');
  await page.dispatchEvent('#age-birth', 'input');
  await sleep(250);
  const yearCard = await itext(page, '#age-result');
  check('생년 4자리 입력 → 띠와 나이', yearCard.includes('1996년생') && yearCard.includes('쥐띠'), yearCard.slice(0, 100));
  check('생년 입력 → 동물 자동 강조', await page.$eval('#zz-btn-rat', e => e.getAttribute('aria-pressed') === 'true'));
  check('생년 입력 → 연 나이 ' + YEAR_AGE + '세', yearCard.includes('연 나이 ' + YEAR_AGE + '세'), yearCard.slice(0, 140));

  await page.fill('#age-birth', '1996-12-31');
  await page.dispatchEvent('#age-birth', 'input');
  await sleep(250);
  const dateCard = await itext(page, '#age-result');
  check('생년월일 입력 → 만 나이 ' + MAN_AGE + '세', dateCard.includes('만 나이 ' + MAN_AGE + '세'), dateCard.slice(0, 120));
  check('생년월일 입력 → 연 나이/세는 나이', dateCard.includes(YEAR_AGE + '세') && dateCard.includes(KOREAN_AGE + '세'), dateCard.slice(0, 160));
  check('생년월일 입력 → 띠', dateCard.includes('쥐띠'));
  check('생년월일 입력 → 다음 생일 D-' + DDAY, dateCard.includes('D-' + DDAY) && dateCard.includes('다음 생일'), dateCard.slice(0, 220));
  check('결과 글자 크기 큼(만 나이 30px 이상)', await page.$eval('#age-result .text-\\[38px\\]', e => parseFloat(getComputedStyle(e).fontSize) >= 30).catch(() => false));
  await page.screenshot({ path: path.join(SHOTS, 'test-age-date-360.png'), fullPage: true });
  check('나이 탭 가로 넘침 없음', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  /* ---------- 3. 양력/음력 ---------- */
  await page.click('#top-tabs [data-tab="solar"]');
  check('양력/음력 탭 전환', await waitFor(async () => page.isVisible('#panel-solar')));
  await page.fill('#sl-date', '2026-12-06');
  await page.dispatchEvent('#sl-date', 'input');
  check('양력 2026-12-06 → 음력 10월 28일', (await page.textContent('#sl-result')).includes('음력 2026년 10월 28일'));
  await page.click('[data-seg="sl-mode"][data-value="lunar2solar"]');
  await page.fill('#sl-date', '2021-02-30');
  await page.dispatchEvent('#sl-date', 'input');
  check('음력 2021-02-30 → 2021년 4월 11일', (await page.textContent('#sl-result')).includes('2021년 4월 11일'));

  /* ---------- 4. 날짜/기념일 탭 ---------- */
  await page.click('#top-tabs [data-tab="dday"]');
  check('날짜/기념일 탭 전환', await waitFor(async () => page.isVisible('#panel-dday')));
  const segs = await page.$$eval('[data-seg="dd-mode"]', els => els.map(e => {
    const r = e.getBoundingClientRect();
    return { label: e.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height), fit: e.scrollWidth <= e.clientWidth + 1 };
  }));
  check('세그먼트 3개: D-Day 계산 · 날짜 더하기 · 기념일', JSON.stringify(segs.map(s => s.label)) === JSON.stringify(['D-Day 계산', '날짜 더하기', '기념일']), JSON.stringify(segs.map(s => s.label)));
  check('세그먼트 글자 잘림 없음', segs.every(s => s.fit && s.h < 56), JSON.stringify(segs));

  await page.fill('#dd-target', ymd(new Date(NOW.getFullYear() + 1, 4, 20)));
  await page.dispatchEvent('#dd-target', 'input');
  check('D-Day 계산 결과', /D-\d+/.test(await page.textContent('#dd-dday-result')));

  await page.click('[data-seg="dd-mode"][data-value="add"]');
  await page.fill('#dd-base', '2026-01-01');
  await page.dispatchEvent('#dd-base', 'input');
  await page.fill('#dd-days', '50');
  await page.dispatchEvent('#dd-days', 'input');
  check('날짜 더하기 +50일 → 2026.02.20', (await page.textContent('#dd-add-result')).includes('2026.02.20'));

  await page.click('[data-seg="dd-mode"][data-value="anni"]');
  check('기념일 세그먼트 → 기념일 목록', await waitFor(async () => page.isVisible('#dg-anni')));
  check('기념일 목록 D-Day 카드 표시', (await page.textContent('#anni-list')).length > 0);
  await page.click('#anni-add-btn');
  await page.waitForSelector('#anni-form-card:not(.hidden)');
  await page.fill('#an-title', '크리스마스');
  await page.fill('#an-date', '2026-12-25');
  await page.dispatchEvent('#an-date', 'input');
  await page.click('#an-save');
  await page.waitForSelector('#anni-form-card.hidden', { state: 'attached' });
  await sleep(300);
  check('기념일 저장 후 목록 표시', (await page.textContent('#anni-list')).includes('크리스마스'));
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 8000 }).catch(() => null),
    page.click('#anni-export'),
  ]);
  check('.ics 다운로드', !!dl);
  check('날짜/기념일 탭 가로 넘침 없음', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  /* ---------- 5. 전역일 탭 ---------- */
  await page.click('#top-tabs [data-tab="mil"]');
  check('전역일 탭 전환', await waitFor(async () => page.isVisible('#panel-mil')));
  check('전역일 기본 선택(육군)', await page.$eval('#mil-btn-army', e => e.getAttribute('aria-pressed') === 'true'));
  await page.fill('#mil-date', '2026-01-05');
  await page.dispatchEvent('#mil-date', 'input');
  check('육군 2026-01-05 → 2027.07.04', (await page.textContent('#mil-result')).includes('2027.07.04'));
  await page.click('[data-bkey="air"]');
  check('공군 선택 → 2027.10.04', (await page.textContent('#mil-result')).includes('2027.10.04'));

  /* ---------- 6. 설정: 오른쪽 아래 3D 버튼 ---------- */
  const fab = await page.$eval('#settings-fab', e => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    return { x: r.x, y: r.y, w: r.width, h: r.height, right: window.innerWidth - r.right, pos: s.position, shadow: s.boxShadow, bottomGap: window.innerHeight - r.bottom };
  });
  check('설정 버튼: 오른쪽 아래 고정', fab.pos === 'fixed' && fab.right <= 20 && fab.bottomGap <= 24 && fab.x > 360 / 2 && fab.y > 800 / 2, JSON.stringify(fab));
  check('설정 버튼: 3D 입체 그림자', /0px 4px 0px/.test(fab.shadow), fab.shadow.slice(0, 80));
  check('설정 버튼 이름표 "설정"', text(await page.textContent('#settings-fab')).includes('설정'));
  await page.click('#settings-fab');
  check('설정 열림', await waitFor(async () => page.isVisible('#panel-settings')));
  check('설정 열면 탭 강조 해제', await page.$$eval('#top-tabs [aria-selected="true"]', els => els.length === 0));
  check('설정 열면 버튼이 "닫기"로', text(await page.textContent('#settings-fab')).includes('닫기'));
  check('설정: 개인정보처리방침 링크', (await page.$eval('#panel-settings a[href*="privacy"]', e => e.href)).includes('privacy'));
  check('설정: 문의 이메일', (await page.$eval('#panel-settings a[href^="mailto:"]', e => e.getAttribute('href'))) === 'mailto:cozypick804@gmail.com');
  check('설정: 앱 버전 표시', /^v\d/.test(text(await page.textContent('#app-version'))));
  await page.screenshot({ path: path.join(SHOTS, 'test-settings-360.png'), fullPage: false });
  await page.click('#settings-fab');
  await sleep(250);
  check('설정 닫으면 전 화면(전역일)으로 복귀', await waitFor(async () => page.isVisible('#panel-mil')) && (await page.evaluate(() => window.__DT.getState().tab)) === 'mil');
  await page.click('#settings-fab');
  await sleep(200);
  await page.click('#settings-close');
  await sleep(250);
  check('설정 안 닫기 버튼도 전 화면으로 복귀', (await page.evaluate(() => window.__DT.getState().tab)) === 'mil');

  /* ---------- 7. 전체 화면 넘침 / 콘솔 ---------- */
  for (const key of ['age', 'solar', 'dday', 'mil']) {
    await page.click('#top-tabs [data-tab="' + key + '"]');
    await sleep(220);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check('가로 넘침 없음 (' + key + ')', overflow <= 0, 'overflow=' + overflow);
  }
  await page.click('#top-tabs [data-tab="age"]');
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(300);
  await page.screenshot({ path: path.join(SHOTS, 'test-age-empty-360.png'), fullPage: false });

  /* ---------- 8. 데스크톱 ---------- */
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  if (WEBVIEW) await desktop.addInitScript(() => { window.AndroidShare = { share: () => {} }; });
  const dp = await desktop.newPage();
  dp.on('console', m => { if (m.type() === 'error') consoleErrors.push('desktop: ' + m.text()); });
  dp.on('pageerror', e => pageErrors.push('desktop: ' + String(e)));
  await dp.goto(URL_, { waitUntil: 'networkidle' });
  await sleep(400);
  check('데스크톱: 나이 화면 기본 표시', await dp.isVisible('#panel-age'));
  await dp.fill('#age-birth', '1966-11-15');
  await dp.dispatchEvent('#age-birth', 'input');
  await sleep(300);
  const deskCard = await itext(dp, '#age-result');
  check('데스크톱: 생년월일 계산', deskCard.includes('만 나이') && deskCard.includes('말띠'), deskCard.slice(0, 120));
  for (const key of ['solar', 'dday', 'mil', 'age']) {
    await dp.click('#top-tabs [data-tab="' + key + '"]');
    await sleep(200);
    const overflow = await dp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check('데스크톱 가로 넘침 없음 (' + key + ')', overflow <= 0, 'overflow=' + overflow);
  }
  await dp.screenshot({ path: path.join(SHOTS, 'test-age-desktop.png'), fullPage: false });

  check('콘솔 에러 0', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
  check('페이지 예외 0', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | '));
} catch (e) {
  console.error('\n!! 테스트 중단:', e && e.message);
  console.error('콘솔 에러:', consoleErrors.slice(0, 5));
  console.error('페이지 예외:', pageErrors.slice(0, 5));
  if (page) { try { await page.screenshot({ path: path.join(SHOTS, 'fail-360.png'), fullPage: true }); } catch (e2) {} }
  failures++;
} finally {
  if (browser) await browser.close();
  server.kill();
}

function mkdirp(dir) { try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {} }

console.log(results.join('\n'));
console.log('\n' + (failures ? '실패 ' + failures + '개' : '브라우저 테스트 전부 통과 (' + results.length + '개)'));
if (failures) process.exitCode = 1;
