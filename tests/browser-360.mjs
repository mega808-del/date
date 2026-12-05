/* 360px 모바일 브라우저 실동작 테스트 (Chromium) */
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/workspace/.tools/pw/node_modules/playwright');

const ROOT = '/workspace/date';
const PORT = 8765;
const URL_ = 'http://127.0.0.1:' + PORT + '/index.html';
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
let failures = 0;
function check(name, cond, extra) {
  if (cond) { results.push('  ✓ ' + name); }
  else { failures++; results.push('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
}
async function waitFor(fn, timeout = 5000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await fn()) return true; } catch (e) {}
    await sleep(100);
  }
  return false;
}
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const ko = d => d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
const dot = d => d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());

let browser;
let consoleErrors = [];
let pageErrors = [];
let page;
try {
  await waitFor(async () => (await fetch(URL_)).ok, 5000);
  browser = await chromium.launch({
    executablePath: '/workspace/.tools/pw-browsers/chromium-1148/chrome-linux/chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
  });
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  page = await context.newPage();
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto(URL_, { waitUntil: 'networkidle' });
  await page.waitForSelector('#panel-solar:not(.hidden)');
  await sleep(400);

  /* ---------- 1. 첫 화면 / 탭 ---------- */
  check('첫 화면: 오늘 칩 표시', (await page.textContent('#today-chip')).includes('오늘'));
  const tabInfo = await page.$$eval('[data-tab] span', els => els.map(e => {
    const r = e.getBoundingClientRect();
    return { text: e.textContent, h: r.height, w: r.width, lineH: parseFloat(getComputedStyle(e).lineHeight) || 0 };
  }));
  check('탭 5개 라벨 모두 한 줄', tabInfo.length === 5 && tabInfo.every(t => t.h < 22 && t.h > 10), JSON.stringify(tabInfo));
  check('탭 라벨 글자 크기 13.5px 이상', await page.$$eval('[data-tab] span', els => els.every(e => parseFloat(getComputedStyle(e).fontSize) >= 13.5)));
  check('가로 넘침 없음 (첫 화면)', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  /* ---------- 2. 달력 팝업 ---------- */
  await page.click('[data-date-trigger="sl-date"]');
  const dpkSel = '[role="dialog"][aria-label="달력에서 날짜 선택"]';
  check('달력 팝업이 열리고 유지됨', await waitFor(async () => await page.isVisible(dpkSel), 3000));
  await sleep(500);
  check('달력 팝업이 클릭 직후 닫히지 않음', await page.isVisible(dpkSel));
  const dpkBox = await page.$eval(dpkSel, e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });
  check('달력 팝업이 화면 안에 있음', dpkBox.top >= 0 && dpkBox.bottom <= 740 && dpkBox.left >= 0 && dpkBox.right <= 360, JSON.stringify(dpkBox));
  const trigBox = await page.$eval('[data-date-trigger="sl-date"]', e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
  check('달력 팝업이 입력칸 근처에 뜸', Math.abs(dpkBox.top - trigBox.bottom) < 20 || Math.abs(trigBox.top - dpkBox.bottom) < 20, JSON.stringify({ dpkBox, trigBox }));
  check('공휴일 범례 표시', (await page.textContent(dpkSel)).includes('공휴일'));

  // 팝업에서 15일 선택
  const targetMonth = await page.$eval(dpkSel + ' .text-base.font-extrabold', e => e.textContent);
  await page.click(dpkSel + ' [data-dpk="day"][data-d="15"]');
  await waitFor(async () => !(await page.isVisible(dpkSel)), 2000);
  const picked = await page.inputValue('#sl-date');
  check('달력에서 고른 날짜가 입력됨', /^\d{4}-\d{2}-15$/.test(picked), picked);
  check('선택 후 팝업 닫힘', !(await page.isVisible(dpkSel)));
  check('선택 즉시 결과 카드 렌더', (await page.textContent('#sl-result')).includes('음력 변환 결과'));

  // ESC 닫기
  await page.click('[data-date-trigger="sl-date"]');
  await page.waitForSelector(dpkSel);
  await page.keyboard.press('Escape');
  await waitFor(async () => !(await page.isVisible(dpkSel)), 2000);
  check('ESC로 달력 닫힘', !(await page.isVisible(dpkSel)));

  // 바깥 클릭 닫기
  await page.click('[data-date-trigger="sl-date"]');
  await page.waitForSelector(dpkSel);
  await page.click('#today-chip');
  await waitFor(async () => !(await page.isVisible(dpkSel)), 2000);
  check('바깥 클릭으로 달력 닫힘', !(await page.isVisible(dpkSel)));

  /* ---------- 3. 양/음력 변환 ---------- */
  await page.fill('#sl-date', '2026-12-06');
  await page.dispatchEvent('#sl-date', 'input');
  check('양력 2026-12-06 → 음력 10월 28일', (await page.textContent('#sl-result')).includes('음력 2026년 10월 28일'));

  await page.click('[data-seg="sl-mode"][data-value="lunar2solar"]');
  await page.fill('#sl-date', '2021-02-30');
  await page.dispatchEvent('#sl-date', 'input');
  check('음력 2021-02-30 입력 가능 → 2021년 4월 11일', (await page.textContent('#sl-result')).includes('2021년 4월 11일'));

  await page.fill('#sl-date', '2020-04-01');
  await page.dispatchEvent('#sl-date', 'input');
  const beforeLeap = await page.textContent('#sl-result');
  await page.check('#sl-leap');
  await waitFor(async () => (await page.textContent('#sl-result')) !== beforeLeap, 2000);
  check('윤달 체크 시 결과가 바뀜', (await page.textContent('#sl-result')) !== beforeLeap);
  check('음력 윤4월 1일 → 2020년 5월 23일', (await page.textContent('#sl-result')).includes('2020년 5월 23일'));

  await page.fill('#sl-date', '2021-04-01');
  await page.dispatchEvent('#sl-date', 'input');
  check('윤달 없는 해 + 윤달 → 안내 문구', (await page.textContent('#sl-result')).includes('윤4월이 없'));
  await page.uncheck('#sl-leap');

  await page.click('[data-seg="sl-mode"][data-value="solar2lunar"]');
  await page.fill('#sl-date', '2026-12-25');
  await page.dispatchEvent('#sl-date', 'input');
  check('양/음력 결과에 공휴일 배지 (2026-12-25)', (await page.textContent('#sl-result')).includes('성탄절'));

  /* ---------- 4. 날짜 / D-Day ---------- */
  await page.click('[data-tab="dday"]');
  const switched = await waitFor(async () => await page.isVisible('#panel-dday'), 6000);
  if (!switched) {
    console.error('탭 전환 실패 진단:', JSON.stringify(await page.evaluate(() => ({
      state: window.__DT.getState().tab,
      hash: location.hash,
      dpk: (() => { const d = document.querySelector('[role="dialog"][aria-label="달력에서 날짜 선택"]'); return d ? { display: d.style.display, rect: d.getBoundingClientRect().toJSON() } : null; })(),
      panels: [...document.querySelectorAll('.tab-panel')].map(p => p.id + ':' + p.className),
      scrollY,
    }))));
  }
  check('날짜 탭으로 전환', switched);
  const chipStyle = await page.$eval('[data-days="100"]', e => {
    const s = getComputedStyle(e); return { radius: s.borderRadius, pad: s.paddingLeft, border: s.borderTopWidth };
  });
  check('첫 진입에도 프리셋 칩 스타일 적용', chipStyle.radius !== '0px' && chipStyle.pad !== '0px', JSON.stringify(chipStyle));
  const segStyle = await page.$eval('[data-seg="dd-mode"][data-value="add"]', e => getComputedStyle(e).paddingTop);
  check('첫 진입에도 세그먼트 스타일 적용', segStyle !== '0px', segStyle);

  await page.fill('#dd-base', '2026-01-01');
  await page.dispatchEvent('#dd-base', 'input');
  await page.fill('#dd-days', '50');
  await page.dispatchEvent('#dd-days', 'input');
  const addTxt = await page.textContent('#dd-add-result');
  check('더할 일수 50 → +50일 결과', addTxt.includes('+50일') && addTxt.includes('2026.02.20'), addTxt.slice(0, 120));
  check('50일 입력 시 +100일 칩 비활성', await page.$eval('[data-days="100"]', e => !e.className.includes('bg-emerald-600')));

  await page.click('[data-days="1000"]');
  check('칩 클릭 시 입력칸도 1000으로', (await page.inputValue('#dd-days')) === '1000');
  check('+1000일 결과', (await page.textContent('#dd-add-result')).includes('2028.09.27'));

  await page.fill('#dd-base', '2026-1-5');
  await page.dispatchEvent('#dd-base', 'input');
  check('한 자리 월·일 입력(2026-1-5) 처리', (await page.textContent('#dd-add-result')).includes('2026.01.05'));

  await page.click('[data-seg="dd-mode"][data-value="dday"]');
  await page.fill('#dd-target', ymd(new Date(2027, 4, 20)));
  await page.dispatchEvent('#dd-target', 'input');
  const ddTxt = await page.textContent('#dd-dday-result');
  check('D-Day 계산 표시', /D-\d+/.test(ddTxt));
  check('지난 날짜 문구 음수 없음', await (async () => {
    await page.fill('#dd-target', '2026-04-01');
    await page.dispatchEvent('#dd-target', 'input');
    const t = await page.textContent('#dd-dday-result');
    return t.includes('전') && !/약 -/.test(t);
  })());

  check('날짜 탭 가로 넘침 없음', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  /* ---------- 5. 만 나이 ---------- */
  await page.click('[data-tab="age"]');
  await page.fill('#age-birth', '1996-12-31');
  await page.dispatchEvent('#age-birth', 'input');
  const ageTxt = await page.textContent('#age-result');
  const cards = await page.$$eval('#age-result .grid.grid-cols-3 > div', els => els.map(e => ({
    value: e.children[1].textContent.trim(), label: e.children[2].textContent.trim()
  })));
  check('1996-12-31생 → 만 나이 29세 / 연 나이 30세 / 세는 나이 31세',
    cards[0] && cards[0].label === '만 나이' && cards[0].value === '29세' &&
    cards[1] && cards[1].label === '연 나이' && cards[1].value === '30세' &&
    cards[2] && cards[2].label === '세는 나이' && cards[2].value === '31세', JSON.stringify(cards));
  check('다음 생일 카드', ageTxt.includes('다음 생일') && ageTxt.includes('만 30세'));

  const zzTxt = await page.textContent('#zz-summary');
  check('년생 찾기 표가 첫 진입에 렌더됨', zzTxt.length > 5, zzTxt);
  check('띠 표에 연 나이 열', (await page.textContent('#zz-table')).includes('연 나이'));
  await page.fill('#zz-query', '1996');
  await page.dispatchEvent('#zz-query', 'input');
  check('1996 검색 → 만 나이 범위 표시', (await page.textContent('#zz-live')).includes('만 29~30세'));

  /* ---------- 6. 기념일 ---------- */
  await page.click('[data-tab="anni"]');
  check('기념일 빈 상태 안내', (await page.textContent('#anni-list')).includes('아직 저장한 기념일이 없어요'));

  async function addAnniv(title, date, cal, leap, repeat) {
    await page.click('#anni-add-btn');
    await page.waitForSelector('#anni-form-card:not(.hidden)');
    await page.fill('#an-title', title);
    if (cal === 'lunar') await page.click('[data-seg="an-cal"][data-value="lunar"]');
    else await page.click('[data-seg="an-cal"][data-value="solar"]');
    await page.fill('#an-date', date);
    await page.dispatchEvent('#an-date', 'input');
    if (leap) await page.check('#an-leap'); else if (await page.isChecked('#an-leap')) await page.uncheck('#an-leap');
    if (repeat === false) await page.uncheck('#an-repeat'); else await page.check('#an-repeat');
    await page.click('#an-save');
    await page.waitForSelector('#anni-form-card.hidden', { state: 'attached' });
    await sleep(300);
  }
  await addAnniv('크리스마스', '2026-12-25', 'solar', false, true);
  check('기념일 저장 후 목록 표시', (await page.textContent('#anni-list')).includes('크리스마스'));
  check('크리스마스 D-19 (오늘 2026-12-06)', (await page.textContent('#anni-list')).includes('D-19'), (await page.textContent('#anni-list')).slice(0, 200));

  await addAnniv('엄마 생신', '1958-05-20', 'lunar', false, true);
  const listTxt = await page.textContent('#anni-list');
  check('음력 기념일 저장', listTxt.includes('엄마 생신') && listTxt.includes('음력'));
  check('음력 생일 양력 환산 표시', /2027년 [0-9]+월 [0-9]+일/.test(listTxt), listTxt.slice(0, 200));
  check('앞으로 5년 목록', listTxt.includes('앞으로 5년'));

  // 새로고침 후 유지
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#panel-anni:not(.hidden)');
  await sleep(300);
  check('새로고침 후 기념일 유지 (localStorage)', (await page.textContent('#anni-list')).includes('엄마 생신'));

  // .ics 다운로드
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 8000 }).catch(() => null),
    page.click('#anni-export'),
  ]);
  check('.ics 다운로드 이벤트 발생', !!dl);
  if (dl) {
    const p = path.join('/workspace/.tmp2', 'anniv-test.ics');
    await dl.saveAs(p);
    const content = fs.readFileSync(p, 'utf8');
    check('.ics 내용 형식', content.startsWith('BEGIN:VCALENDAR') && content.includes('BEGIN:VEVENT') && content.includes('DTSTART;VALUE=DATE'));
    check('.ics에 음력 기념일 5년치', (content.match(/엄마 생신/g) || []).length >= 5, String((content.match(/엄마 생신/g) || []).length));
  }

  // 복사 (토스트)
  await page.click('#anni-list button:has-text("복사")');
  await sleep(300);
  check('복사 후 토스트 표시', await page.isVisible('#toast'));

  // 삭제
  page.once('dialog', d => d.accept());
  await page.click('#anni-list button:has-text("삭제")');
  await sleep(400);
  check('삭제 후 목록에서 사라짐', !(await page.textContent('#anni-list')).includes('크리스마스'));

  /* ---------- 7. 전역일 ---------- */
  await page.click('[data-tab="mil"]');
  check('군별 기본 선택(육군) 표시', await page.$eval('#mil-btn-army', e => e.getAttribute('aria-pressed') === 'true'));
  await page.fill('#mil-date', '2026-01-05');
  await page.dispatchEvent('#mil-date', 'input');
  const milTxt = await page.textContent('#mil-result');
  check('육군 2026-01-05 → 전역 2027.07.04', milTxt.includes('2027.07.04'), milTxt.slice(0, 150));
  check('총 복무일 546일', milTxt.includes('546'));
  await page.click('[data-bkey="air"]');
  check('공군 선택 시 2027.10.04', (await page.textContent('#mil-result')).includes('2027.10.04'));

  /* ---------- 8. 공휴일 달력 표시 ---------- */
  await page.click('[data-tab="solar"]');
  await page.click('[data-date-trigger="sl-date"]');
  await page.waitForSelector(dpkSel);
  // 2026년 5월로 이동
  for (let i = 0; i < 18; i++) {
    const header = await page.textContent(dpkSel + ' .text-base.font-extrabold');
    if (header.trim() === '2026년 5월') break;
    await page.click(dpkSel + ' [data-dpk="prev"]');
    await sleep(60);
  }
  const dpkTxt = await page.textContent(dpkSel);
  check('달력 2026년 5월에 어린이날·부처님오신날 표시', dpkTxt.includes('어린이날') && dpkTxt.includes('부처님오신날'), dpkTxt.slice(0, 300));
  const holidayDot = await page.$$eval(dpkSel + ' [data-d="5"] span', els => els.length);
  check('공휴일 날짜에 점 표시', holidayDot > 0);
  await page.keyboard.press('Escape');

  /* ---------- 9. PWA ---------- */
  const iconStatus = await page.evaluate(async () => {
    const res = await Promise.all(['icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'manifest.json', 'sw.js'].map(async f => {
      const r = await fetch(f, { cache: 'no-store' });
      return f + ':' + r.status;
    }));
    return res;
  });
  check('PWA 자산 모두 200', iconStatus.every(s => s.endsWith(':200')), iconStatus.join(', '));
  const cdp = await context.newCDPSession(page);
  let installability = null;
  try {
    await cdp.send('Page.enable');
    installability = await cdp.send('Page.getInstallabilityErrors');
  } catch (e) { installability = { error: String(e) }; }
  const instErrors = (installability && installability.installabilityErrors ? installability.installabilityErrors : [])
    .filter(e => e.errorId !== 'in-incognito'); // 헤드리스 시크릿 창 한정 오류는 앱 문제가 아님
  check('PWA 설치 가능 (앱 오류 0)', instErrors.length === 0, JSON.stringify(installability).slice(0, 300));
  const swReady = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 'no-sw';
    const reg = await navigator.serviceWorker.getRegistration();
    return reg ? 'registered' : 'none';
  });
  check('서비스 워커 등록', swReady === 'registered', swReady);

  /* ---------- 10. 전체 탭 넘침 / 콘솔 ---------- */
  for (const tab of ['solar', 'dday', 'age', 'anni', 'mil']) {
    await page.click('[data-tab="' + tab + '"]');
    await sleep(250);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check('가로 넘침 없음 (' + tab + ')', overflow <= 0, 'overflow=' + overflow);
  }
  check('콘솔 에러 0', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
  check('페이지 예외 0', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | '));

  // 스크린샷
  await page.click('[data-tab="anni"]');
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(400);
  fs.mkdirSync('/workspace/downloads', { recursive: true });
  await page.screenshot({ path: '/workspace/downloads/date-v2-360.png', fullPage: true });
  await page.click('[data-tab="solar"]');
  await sleep(200);
  await page.screenshot({ path: '/workspace/.tmp2/date-solar-360.png', fullPage: true });
  await page.click('[data-tab="dday"]');
  await sleep(200);
  await page.screenshot({ path: '/workspace/.tmp2/date-dday-360.png', fullPage: true });

  await browser.close();
} catch (e) {
  console.error('\n!! 테스트 중단:', e.message);
  console.error('콘솔 에러:', consoleErrors.slice(0, 5));
  console.error('페이지 예외:', pageErrors.slice(0, 5));
  if (page) { try { await page.screenshot({ path: '/workspace/.tmp2/fail-360.png', fullPage: true }); console.error('실패 스크린샷: /workspace/.tmp2/fail-360.png'); } catch (e2) {} }
  failures++;
} finally {
  server.kill();
}

console.log(results.join('\n'));
console.log('\n' + (failures ? '실패 ' + failures + '개' : '브라우저 테스트 전부 통과 (' + results.length + '개)'));
if (failures) process.exitCode = 1;
