/* 전체 점검: 320·360·412px 모바일 + 1280px 데스크톱
 * - 모든 탭의 글자·숫자가 카드/박스 밖으로 넘치지 않는지 (칸 넘침 0)
 * - 나이(4자리 생년/8자리/YYYY-MM-DD/윤년 2·29/미래/범위 밖/띠 12종·경계)
 * - 양력↔음력(윤달·경계 연도·없는 날짜·범위 밖)
 * - D-Day(오늘/과거/미래) · 날짜 더하기 · 기념일 저장/수정/삭제/음력/.ics
 * - 전역일(육군·해군·공군·해병대·사회복무요원, 말일 보정, 시작 전/복무 중/오늘/경과)
 * - 설정(열기/닫기/뒤로 가기/초기화/개인정보처리방침·문의·비정부 앱 고지)
 * - 안드로이드 WebView 모드(설치 버튼·모달 숨김, 서비스워커 미등록)
 * 스크린샷: DATE_SHOTS (기본 /workspace/.tmp/date-screenshots-v2)
 */
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('/workspace/.tools/pw/node_modules/playwright-core');

const ROOT = process.env.DATE_ROOT ? path.resolve(process.env.DATE_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.DATE_SHOTS || '/workspace/.tmp/date-screenshots-v2';
const CHROME = process.env.CHROME_BIN || '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const PORT = Number(process.env.DATE_PORT || 8815);
const URL_ = 'http://127.0.0.1:' + PORT + '/index.html';
const WEBVIEW = !!process.env.DATE_WEBVIEW;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
let failures = 0;
function check(name, cond, extra) {
  if (cond) results.push('  ✓ ' + name);
  else { failures++; results.push('  ✗ ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 260) : '')); }
}
const text = s => (s || '').replace(/\s+/g, ' ').trim();
const itext = (page, sel) => page.innerText(sel).then(text);

/* 오늘 기준 기대값 */
const NOW = new Date();
const TODAY = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate());
const daysBetween = (a, b) => Math.round((b - a) / 86400000);
function manAge(b) {
  let age = TODAY.getFullYear() - b.getFullYear();
  const md = TODAY.getMonth() - b.getMonth();
  if (md < 0 || (md === 0 && TODAY.getDate() < b.getDate())) age--;
  return age;
}
const B1965_10_25 = new Date(1965, 9, 25);
const DAYS_1965 = daysBetween(B1965_10_25, TODAY);
const MAN_1965 = manAge(B1965_10_25);

/* 화면 안 넘침 점검: 문서 가로 넘침 + 글자가 테두리 박스 밖으로 나간 곳 */
async function overflowReport(page) {
  return page.evaluate(() => {
    const out = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > window.innerWidth) out.push({ doc: true, sw: doc.scrollWidth, iw: window.innerWidth });
    const els = document.querySelectorAll('body *');
    for (const el of els) {
      if (el.closest('.hidden') || el.closest('#dpk')) continue;
      if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const cs = getComputedStyle(el);
      // 1) 값 칸(mini-stat-value / stat-value) 글자가 칸보다 넓음
      if (el.matches('.mini-stat-value, .stat-value') && el.scrollWidth > el.clientWidth + 1) {
        out.push({ t: 'stat-overflow', text: el.textContent.trim(), sw: el.scrollWidth, cw: el.clientWidth });
      }
      // 2) 한 줄 글씨가 자기 칸 밖으로 넘침 (overflow 설정 없는 것만)
      if (el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1 && cs.overflowX === 'visible' && cs.display !== 'inline') {
        out.push({ t: 'text-overflow', text: el.textContent.trim().slice(0, 26), sw: el.scrollWidth, cw: el.clientWidth });
      }
      // 3) 가장 가까운 둥근 테두리 박스 밖으로 글자 범위가 벗어남 (스크롤 상자 안은 제외)
      if (el.children.length === 0 && el.textContent.trim() && cs.display !== 'inline' ) {
        const range = document.createRange(); range.selectNodeContents(el);
        const rr = range.getBoundingClientRect();
        let anc = el.parentElement, box = null;
        while (anc && anc !== document.body) {
          const acs = getComputedStyle(anc);
          if (parseFloat(acs.borderTopLeftRadius) > 6 && acs.borderTopWidth !== '0px') { box = anc; break; }
          anc = anc.parentElement;
        }
        if (box && !box.closest('.overflow-y-auto') && !box.closest('.overflow-x-auto')) {
          const br = box.getBoundingClientRect();
          if (rr.right > br.right + 1 || rr.left < br.left - 1) {
            out.push({ t: 'outside-box', text: el.textContent.trim().slice(0, 26), rr: Math.round(rr.left) + '..' + Math.round(rr.right), br: Math.round(br.left) + '..' + Math.round(br.right) });
          }
        }
      }
    }
    return out;
  });
}

let browser;
const consoleErrors = [];
const pageErrors = [];
try {
  /* 서버 기다리기 */
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try { up = (await fetch(URL_)).ok; } catch (e) { await sleep(100); }
  }
  if (!up) throw new Error('로컬 서버가 뜨지 않았습니다');
  browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'] });

  /* ============================================================
   * 1. 좁은 화면 320 · 360 · 412 — 넘침·잘림·스크린샷
   * ============================================================ */
  for (const width of [320, 360, 412]) {
    const ctx = await browser.newContext({
      viewport: { width, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
      locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'],
    });
    if (WEBVIEW) await ctx.addInitScript(() => { window.AndroidShare = { saveText: () => {}, shareText: () => {}, saveBase64: () => {} }; });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(width + ': ' + m.text()); });
    page.on('pageerror', e => pageErrors.push(width + ': ' + String(e)));
    await page.goto(URL_, { waitUntil: 'networkidle' });
    await page.waitForSelector('#panel-age:not(.hidden)');
    await sleep(250);

    if (WEBVIEW) {
      check(`[${width}] 앱(WebView): 설치 버튼·모달 숨김`, !(await page.isVisible('#install-app-btn')) && !(await page.isVisible('#install-modal')));
      check(`[${width}] 앱(WebView): 서비스워커 미등록`, !(await page.evaluate(async () => 'serviceWorker' in navigator && (await navigator.serviceWorker.getRegistrations()).length > 0)));
    }

    /* --- 나이: 19651025 (사용자 사진의 값) --- */
    await page.fill('#age-birth', '19651025'); await page.dispatchEvent('#age-birth', 'input'); await sleep(200);
    const ageTxt = await itext(page, '#age-result');
    check(`[${width}] 19651025 → 만 ${MAN_1965}세 · 연 ${2026 - 1965}세 · 세는 ${2026 - 1965 + 1}세`,
      ageTxt.includes('만 나이 ' + MAN_1965 + '세') && ageTxt.includes('연 나이 ' + (2026 - 1965) + '세') && ageTxt.includes('세는 나이 ' + (2026 - 1965 + 1) + '세'), ageTxt.slice(0, 160));
    check(`[${width}] 19651025 → 태어난 지 ${DAYS_1965.toLocaleString('ko-KR')}일`, ageTxt.includes(DAYS_1965.toLocaleString('ko-KR') + '일'), ageTxt.slice(0, 200));
    check(`[${width}] 19651025 → 뱀띠`, ageTxt.includes('뱀띠'));
    const statFit = await page.evaluate(() => [...document.querySelectorAll('#age-result .mini-stat-value')].map(v => ({ t: v.textContent, fit: v.scrollWidth <= v.clientWidth + 1, sw: v.scrollWidth, cw: v.clientWidth })));
    check(`[${width}] 통계 칸: 22,333일 등 글자가 칸 안에 들어옴`, statFit.length === 3 && statFit.every(s => s.fit), JSON.stringify(statFit));
    if (width === 360) await page.screenshot({ path: path.join(SHOTS, '01-age-date-360.png'), fullPage: true });
    if (width === 320) await page.screenshot({ path: path.join(SHOTS, '01-age-date-320.png'), fullPage: true });
    check(`[${width}] 나이(생년월일) 넘침 0`, (await overflowReport(page)).length === 0, JSON.stringify(await overflowReport(page)));

    /* --- 나이: 4자리 생년 (만 29~30세 칸) --- */
    await page.fill('#age-birth', '1996'); await page.dispatchEvent('#age-birth', 'input'); await sleep(200);
    const yearTxt = await itext(page, '#age-result');
    check(`[${width}] 1996 → 쥐띠 · 만 나이 29~30세`, yearTxt.includes('1996년생') && yearTxt.includes('쥐띠') && yearTxt.includes('29~30세'), yearTxt.slice(0, 120));
    const yearFit = await page.evaluate(() => [...document.querySelectorAll('#age-result .mini-stat-value')].map(v => ({ t: v.textContent, fit: v.scrollWidth <= v.clientWidth + 1, sw: v.scrollWidth, cw: v.clientWidth })));
    check(`[${width}] 생년 4자리 통계 칸 넘침 없음`, yearFit.every(s => s.fit), JSON.stringify(yearFit));
    if (width === 360) await page.screenshot({ path: path.join(SHOTS, '02-age-year-360.png'), fullPage: true });
    if (width === 320) await page.screenshot({ path: path.join(SHOTS, '02-age-year-320.png'), fullPage: true });
    check(`[${width}] 나이(생년) 넘침 0`, (await overflowReport(page)).length === 0, JSON.stringify(await overflowReport(page)));

    /* 넓은 글꼴을 흉내 내도(안드로이드 기기 글꼴) 칸을 넘지 않도록 자동 축소 확인 */
    await page.fill('#age-birth', '19651025'); await page.dispatchEvent('#age-birth', 'input'); await sleep(150);
    await page.evaluate(() => { document.querySelectorAll('#age-result .mini-stat-value').forEach(v => { v.style.fontFamily = 'monospace'; v.style.letterSpacing = '0.02em'; }); window.dispatchEvent(new Event('resize')); });
    await sleep(100);
    const wideFit = await page.evaluate(() => [...document.querySelectorAll('#age-result .mini-stat-value')].map(v => ({ t: v.textContent, fit: v.scrollWidth <= v.clientWidth + 1, fs: getComputedStyle(v).fontSize })));
    check(`[${width}] 글꼴이 넓어도 통계 칸 자동 축소로 안 넘침`, wideFit.every(s => s.fit), JSON.stringify(wideFit));

    /* --- 양력/음력 --- */
    await page.click('#top-tabs [data-tab="solar"]'); await sleep(150);
    await page.fill('#sl-date', '2026-12-06'); await page.dispatchEvent('#sl-date', 'input'); await sleep(200);
    const solarTxt = await itext(page, '#sl-result');
    check(`[${width}] 양력 2026-12-06 → 음력 2026년 10월 28일`, solarTxt.includes('음력 2026년 10월 28일'), solarTxt.slice(0, 100));
    if (width === 360) await page.screenshot({ path: path.join(SHOTS, '05-solar-360.png'), fullPage: true });
    check(`[${width}] 양력/음력(양력) 넘침 0`, (await overflowReport(page)).length === 0, JSON.stringify(await overflowReport(page)));
    await page.click('[data-seg="sl-mode"][data-value="lunar2solar"]'); await sleep(100);
    await page.fill('#sl-date', '2020-04-01'); await page.click('#sl-leap'); await page.dispatchEvent('#sl-date', 'input'); await sleep(200);
    const leapTxt = await itext(page, '#sl-result');
    check(`[${width}] 음력 2020 윤4월 1일 → 2020년 5월 23일`, leapTxt.includes('2020년 5월 23일') && leapTxt.includes('윤4월'), leapTxt.slice(0, 120));
    check(`[${width}] 다가오는 음력 날짜 목록에 연도 중복 없음`, !/2027년 · 2027년/.test(leapTxt), leapTxt.slice(0, 200));
    if (width === 360) await page.screenshot({ path: path.join(SHOTS, '06-solar-leap-360.png'), fullPage: true });
    check(`[${width}] 양력/음력(윤달) 넘침 0`, (await overflowReport(page)).length === 0, JSON.stringify(await overflowReport(page)));

    /* --- 날짜/기념일 --- */
    await page.click('#top-tabs [data-tab="dday"]'); await sleep(150);
    await page.fill('#dd-target', ymd(new Date(TODAY.getFullYear() + 1, 4, 20))); await page.dispatchEvent('#dd-target', 'input'); await sleep(200);
    const ddayTxt = await itext(page, '#dd-dday-result');
    check(`[${width}] D-Day 미래 날짜 → D-표시`, /D-\d+/.test(ddayTxt), ddayTxt.slice(0, 80));
    check(`[${width}] D-Day 결과 넘침 0`, (await overflowReport(page)).length === 0, JSON.stringify(await overflowReport(page)));
    await page.click('[data-seg="dd-mode"][data-value="add"]'); await sleep(100);
    await page.fill('#dd-base', '2026-01-01'); await page.dispatchEvent('#dd-base', 'input');
    await page.fill('#dd-days', '1000'); await page.dispatchEvent('#dd-days', 'input'); await sleep(200);
    check(`[${width}] 날짜 더하기 2026-01-01 +1000일 → 2028.09.27 (수)`, (await itext(page, '#dd-add-result')).includes('2028.09.27') && (await itext(page, '#dd-add-result')).includes('(수)'));
    check(`[${width}] 날짜 더하기 넘침 0`, (await overflowReport(page)).length === 0, JSON.stringify(await overflowReport(page)));
    await page.click('[data-seg="dd-mode"][data-value="anni"]'); await sleep(150);
    await page.click('#anni-add-btn'); await sleep(120);
    await page.fill('#an-title', '엄마 생신'); await page.fill('#an-date', '1965-10-25'); await page.dispatchEvent('#an-date', 'input'); await sleep(100);
    await page.click('#an-save'); await sleep(250);
    const anniTxt = await itext(page, '#anni-list');
    check(`[${width}] 기념일 저장 → 목록 카드 · 다음 생일 · D-표시`, anniTxt.includes('엄마 생신') && anniTxt.includes('2027년 10월 25일') && /D-\d+/.test(anniTxt), anniTxt.slice(0, 160));
    if (width === 320) await page.screenshot({ path: path.join(SHOTS, '08-anni-320.png'), fullPage: true });
    if (width === 360) await page.screenshot({ path: path.join(SHOTS, '08-anni-360.png'), fullPage: true });
    check(`[${width}] 기념일 목록 넘침 0`, (await overflowReport(page)).length === 0, JSON.stringify(await overflowReport(page)));

    /* --- 전역일 --- */
    await page.click('#top-tabs [data-tab="mil"]'); await sleep(150);
    await page.fill('#mil-date', '2025-03-31'); await page.dispatchEvent('#mil-date', 'input'); await sleep(200);
    const milTxt = await itext(page, '#mil-result');
    check(`[${width}] 육군 2025-03-31 → 2026년 9월 30일 (말일 보정)`, milTxt.includes('2026년 9월 30일') && milTxt.includes('마지막 날'), milTxt.slice(0, 200));
    check(`[${width}] 전역일 결과 넘침 0`, (await overflowReport(page)).length === 0, JSON.stringify(await overflowReport(page)));
    if (width === 360) await page.screenshot({ path: path.join(SHOTS, '09-mil-360.png'), fullPage: true });
    if (width === 320) await page.screenshot({ path: path.join(SHOTS, '09-mil-320.png'), fullPage: true });

    /* --- 설정 --- */
    await page.click('#settings-fab'); await sleep(200);
    check(`[${width}] 설정: 개인정보처리방침 링크`, (await page.$eval('#panel-settings a[href*="privacy"]', e => e.getAttribute('href'))) === 'https://mega808-del.github.io/cozypick-privacy/');
    check(`[${width}] 설정: 문의 메일`, (await page.$eval('#panel-settings a[href^="mailto:"]', e => e.getAttribute('href'))) === 'mailto:cozypick804@gmail.com');
    check(`[${width}] 설정: 비정부 기관 고지`, (await itext(page, '#panel-settings')).includes('정부 기관이 운영하는 앱이 아닙니다'));
    check(`[${width}] 설정: 앱 버전`, /^v\d+\.\d+\.\d+$/.test(text(await page.textContent('#app-version'))));
    check(`[${width}] 설정 넘침 0`, (await overflowReport(page)).length === 0, JSON.stringify(await overflowReport(page)));
    if (width === 320) await page.screenshot({ path: path.join(SHOTS, '10-settings-320.png'), fullPage: true });
    if (width === 360) await page.screenshot({ path: path.join(SHOTS, '10-settings-360.png'), fullPage: true });

    /* --- 맨 아래까지 스크롤: 설정 버튼이 내용을 가리지 않는지 --- */
    await page.click('#top-tabs [data-tab="age"]'); await sleep(120);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await sleep(200);
    const bottom = await page.evaluate(() => {
      const fab = document.getElementById('settings-fab').getBoundingClientRect();
      const footer = document.querySelector('footer').getBoundingClientRect();
      const overlap = !(footer.bottom <= fab.top || footer.top >= fab.bottom || footer.right <= fab.left || footer.left >= fab.right);
      return { overlap, gap: Math.round(fab.top - footer.bottom) };
    });
    check(`[${width}] 맨 아래에서 설정 버튼이 푸터를 가리지 않음`, !bottom.overlap && bottom.gap >= 8, JSON.stringify(bottom));

    await ctx.close();
  }

  /* ============================================================
   * 2. 계산·기능 전체 점검 (360px 한 화면에서)
   * ============================================================ */
  const ctx = await browser.newContext({
    viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push('func: ' + m.text()); });
  page.on('pageerror', e => pageErrors.push('func: ' + String(e)));
  page.on('dialog', d => d.accept());
  await page.goto(URL_, { waitUntil: 'networkidle' });
  await page.waitForSelector('#panel-age:not(.hidden)');
  await sleep(250);

  /* --- 나이 입력 형식·경계 --- */
  const age = async v => { await page.fill('#age-birth', v); await page.dispatchEvent('#age-birth', 'input'); await sleep(160); return itext(page, '#age-result'); };
  let t1 = await age('1965-10-25');
  check('나이 YYYY-MM-DD 형식 인식', t1.includes('만 나이 ' + MAN_1965 + '세'), t1.slice(0, 80));
  let t2 = await age('1965.10.25');
  check('나이 점 표기 인식', t2.includes('만 나이 ' + MAN_1965 + '세'), t2.slice(0, 80));
  let t3 = await age('1966');
  check('4자리 1966 → 말띠 · 59~60세', t3.includes('말띠') && t3.includes('59~60세') && t3.includes('1966년생'), t3.slice(0, 120));
  let t4 = await age('2026');
  check('4자리 2026 → 말띠 · 0세 · 세는 나이 1세', t4.includes('2026년생') && t4.includes('0~1세') === false && t4.includes('만 나이 0세') && t4.includes('세는 나이 1세'), t4.slice(0, 140));
  let t5 = await age('2027-01-01');
  check('미래 생년월일 → 오류 안내', t5.includes('오늘보다 뒤'), t5.slice(0, 60));
  let t6 = await age('1900');
  check('너무 이른 출생연도 → 범위 안내', t6.includes('년부터') && t6.includes('년 사이'), t6.slice(0, 60));
  let t7 = await age('2027');
  check('올해보다 큰 출생연도 → 범위 안내', t7.includes('년 사이의 출생연도'), t7.slice(0, 60));
  let t8 = await age('1965-13-01');
  check('없는 날짜 → 끝까지 입력 안내', t8.includes('끝까지 입력'), t8.slice(0, 60));
  let t9 = await age('1965102');
  check('덜 입력한 8자리 → 끝까지 입력 안내', t9.includes('끝까지 입력'), t9.slice(0, 60));
  let t10 = await age('2000-02-29');
  check('윤년 2/29 → 만 ' + manAge(new Date(2000, 1, 29)) + '세 · 다음 생일 2월 28일 · 3월 1일 만 ' + (manAge(new Date(2000, 1, 29)) + 1) + '세',
    t10.includes('용띠') && t10.includes('2027년 2월 28일') && t10.includes('3월 1일부터 만 ' + (manAge(new Date(2000, 1, 29)) + 1) + '세'), t10.slice(0, 220));
  let t11 = await age('1906-01-01');
  check('가장 이른 허용 생년월일(1906-01-01) → 만 120세 · 6자리 일수도 칸 안에', t11.includes('만 나이 120세') && (await page.evaluate(() => [...document.querySelectorAll('#age-result .mini-stat-value')].every(v => v.scrollWidth <= v.clientWidth + 1))), t11.slice(0, 80));
  let t12 = await age('1965');
  ACTCOPY: {
    await page.click('#age-result button:has-text("띠·나이 복사")').catch(() => {});
    await sleep(120);
    const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => '')).catch(() => '');
    check('띠·나이 복사 → 클립보드에 만 60~61세 포함', clip.includes('1965년생') && clip.includes('만 60~61세'), clip.slice(0, 80));
  }

  /* 띠 12종 모두 클릭 */
  let zodiacOk = true, zodiacDetail = '';
  const Z = [['rat', '쥐', 2020], ['ox', '소', 2021], ['tiger', '호랑이', 2022], ['rabbit', '토끼', 2023], ['dragon', '용', 2024], ['snake', '뱀', 2025], ['horse', '말', 2026], ['goat', '양', 2015], ['monkey', '원숭이', 2016], ['rooster', '닭', 2017], ['dog', '개', 2018], ['pig', '돼지', 2019]];
  for (const [key, name, recentYear] of Z) {
    await page.click('#zz-btn-' + key); await sleep(130);
    const s = text(await page.textContent('#zz-summary'));
    const years = await page.$$eval('#zz-table tbody tr td:first-child', els => els.map(e => parseInt(e.textContent, 10)));
    const pressed = await page.$eval('#zz-btn-' + key, e => e.getAttribute('aria-pressed'));
    const cleared = await page.inputValue('#age-birth');
    const ok = s.includes(name + '띠') && pressed === 'true' && cleared === '' && years.includes(recentYear) && years.length >= 8 && years.every(y => (((recentYear - y) % 12) + 12) % 12 === 0);
    if (!ok) { zodiacOk = false; zodiacDetail = key + ' ' + JSON.stringify({ s, years, pressed, cleared }); }
  }
  check('띠 동물 12종 클릭 → 강조·관련 생년 표(12년 주기) 모두 맞음', zodiacOk, zodiacDetail);
  check('띠 경계: 2024 용띠, 2025 뱀띠, 2026 말띠, 2020 쥐띠, 2013 뱀띠(표에 존재)',
    await page.evaluate(() => { const Z = { dragon: 2024, snake: 2025, horse: 2026 }; return Object.keys(Z).every(k => window.__DT.zodiacByYear(Z[k]).key === k) && window.__DT.zodiacByYear(2020).key === 'rat' && window.__DT.zodiacByYear(2013).key === 'snake'; }));

  /* --- 양력/음력 --- */
  await page.click('#top-tabs [data-tab="solar"]'); await sleep(150);
  await page.click('[data-seg="sl-mode"][data-value="solar2lunar"]');
  const sol = async v => { await page.fill('#sl-date', v); await page.dispatchEvent('#sl-date', 'input'); await sleep(160); return itext(page, '#sl-result'); };
  let s1 = await sol('2024-02-10');
  check('양력 2024-02-10 → 음력 2024년 1월 1일 (설날)', s1.includes('음력 2024년 1월 1일') && s1.includes('설날'), s1.slice(0, 140));
  let s2 = await sol('2026-02-30');
  check('양력 2026-02-30 → 오류 안내', s2.includes('다시 확인'), s2.slice(0, 60));
  let s3 = await sol('1899-12-31');
  check('양력 1899-12-31 → 범위 안내 (오류 없음)', s3.includes('1900년부터 2100년'), s3.slice(0, 80));
  let s4 = await sol('2100-12-31');
  check('양력 2100-12-31 → 음력 2100년 12월 1일', s4.includes('음력 2100년 12월 1일'), s4.slice(0, 100));
  let s5 = await sol('2101-01-01');
  check('양력 2101-01-01 → 범위 안내', s5.includes('1900년부터 2100년'), s5.slice(0, 80));
  let s6 = await sol('1900-01-01');
  check('양력 1900-01-01 → 음력 1899년 12월 1일', s6.includes('음력 1899년 12월 1일'), s6.slice(0, 100));
  const [dl1] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.click('#sl-result button:has-text("캘린더(.ics)")')]);
  check('양력/음력 결과 .ics 다운로드 (입력칸에서 바로 누른 첫 탭)', !!dl1);
  /* 8자리로 입력하고 입력칸에 포커스가 남은 채 결과 복사 버튼을 바로 눌러도 첫 탭이 먹히는지 */
  await sol('20261206');
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.click('#sl-result button:has-text("결과 복사")'); await sleep(150);
  const clipSolar = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  check('8자리 양력 입력 직후 결과 복사 첫 탭 → 클립보드에 음력 결과', clipSolar.includes('음력 2026년 10월 28일'), clipSolar.slice(0, 80));
  await page.click('[data-seg="sl-mode"][data-value="lunar2solar"]'); await sleep(100);
  const lun = async (v, leap) => {
    await page.fill('#sl-date', v); await page.dispatchEvent('#sl-date', 'input');
    const cb = await page.isChecked('#sl-leap');
    if (!!leap !== cb) await page.click('#sl-leap');
    await sleep(160); return itext(page, '#sl-result');
  };
  let l1 = await lun('2020-04-01', false);
  check('음력 2020 평4월 1일 → 2020년 4월 23일', l1.includes('2020년 4월 23일'), l1.slice(0, 100));
  let l2 = await lun('2020-04-01', true);
  check('음력 2020 윤4월 1일 → 2020년 5월 23일', l2.includes('2020년 5월 23일'), l2.slice(0, 100));
  let l3 = await lun('2021-04-01', true);
  check('음력 2021 윤4월(없는 윤달) → 안내', l3.includes('윤4월') && l3.includes('없'), l3.slice(0, 120));
  let l4 = await lun('2021-02-30', false);
  check('음력 2021-02-30 → 2021년 4월 11일', l4.includes('2021년 4월 11일'), l4.slice(0, 100));
  let l5 = await lun('2021-02-31', false);
  check('음력 2021-02-31 → 오류 안내', l5.includes('확인해 주세요'), l5.slice(0, 100));
  let l6 = await lun('2100-12-29', false);
  check('음력 2100-12-29 → 2101년 1월 28일', l6.includes('2101년 1월 28일'), l6.slice(0, 100));
  let l7 = await lun('2100-12-30', false);
  check('음력 2100-12-30(없는 날) → 오류 안내', l7.includes('확인해 주세요'), l7.slice(0, 100));

  /* --- D-Day / 날짜 더하기 --- */
  await page.click('#top-tabs [data-tab="dday"]'); await sleep(150);
  await page.click('[data-seg="dd-mode"][data-value="dday"]');
  const dday = async v => { await page.fill('#dd-target', v); await page.dispatchEvent('#dd-target', 'input'); await sleep(160); return itext(page, '#dd-dday-result'); };
  let d0 = await dday(ymd(TODAY));
  check('D-Day 오늘 → D-Day · 오늘이 바로 그날', d0.includes('D-Day') && d0.includes('오늘이 바로 그날'), d0.slice(0, 100));
  let dPast = await dday(ymd(new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() - 10)));
  check('D-Day 과거 → D+10', dPast.includes('D+10') && dPast.includes('이미 지난 날'), dPast.slice(0, 80));
  let dFuture = await dday(ymd(new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() + 10)));
  check('D-Day 미래 → D-10', dFuture.includes('D-10') && dFuture.includes('목표일까지'), dFuture.slice(0, 80));
  await page.click('[data-seg="dd-mode"][data-value="add"]'); await sleep(100);
  await page.fill('#dd-base', '2026-01-01'); await page.dispatchEvent('#dd-base', 'input');
  await page.click('[data-days="100"]'); await sleep(160);
  check('날짜 더하기 칩 +100일 → 2026.04.11', (await itext(page, '#dd-add-result')).includes('2026.04.11'), (await itext(page, '#dd-add-result')).slice(0, 60));
  await page.fill('#dd-days', '-30'); await page.dispatchEvent('#dd-days', 'input'); await sleep(160);
  check('날짜 더하기 직접 입력 -30일 → 2025.12.02', (await itext(page, '#dd-add-result')).includes('2025.12.02'), (await itext(page, '#dd-add-result')).slice(0, 60));
  await page.fill('#dd-base', '2024-02-29'); await page.dispatchEvent('#dd-base', 'input');
  await page.fill('#dd-days', '365'); await page.dispatchEvent('#dd-days', 'input'); await sleep(160);
  check('날짜 더하기 윤년 2/29 + 365일 → 2025.02.28', (await itext(page, '#dd-add-result')).includes('2025.02.28'), (await itext(page, '#dd-add-result')).slice(0, 60));

  /* --- 기념일: 저장·수정·음력·.ics·삭제 --- */
  await page.click('[data-seg="dd-mode"][data-value="anni"]'); await sleep(150);
  await page.click('#anni-add-btn'); await sleep(100);
  await page.fill('#an-title', '결혼기념일'); await page.fill('#an-date', '2020-05-20'); await page.dispatchEvent('#an-date', 'input'); await sleep(80);
  await page.click('#an-save'); await sleep(200);
  check('기념일 저장 (양력 반복)', (await itext(page, '#anni-list')).includes('결혼기념일') && (await itext(page, '#anni-list')).includes('2027년 5월 20일'), (await itext(page, '#anni-list')).slice(0, 160));
  /* 음력 + 윤달 기념일 */
  await page.click('#anni-add-btn'); await sleep(100);
  await page.fill('#an-title', '음력 생일'); await page.click('[data-seg="an-cal"][data-value="lunar"]'); await sleep(80);
  await page.fill('#an-date', '1995-05-20'); await page.dispatchEvent('#an-date', 'input'); await sleep(120);
  const prevLunar = await itext(page, '#an-preview');
  check('음력 기념일 미리보기 → 양력 환산', prevLunar.includes('2027년') && prevLunar.includes('6월'), prevLunar.slice(0, 100));
  await page.click('#an-save'); await sleep(200);
  const list2 = await itext(page, '#anni-list');
  check('음력 기념일 저장 → 목록에 음력 · 다가오는 날짜', list2.includes('음력 생일') && list2.includes('음력') && list2.includes('2027년'), list2.slice(0, 200));
  /* 윤달 없는 해 입력은 거부 */
  await page.click('#anni-add-btn'); await sleep(100);
  await page.fill('#an-title', '윤달 테스트'); await page.click('[data-seg="an-cal"][data-value="lunar"]'); await sleep(80);
  await page.fill('#an-date', '2021-04-01'); await page.dispatchEvent('#an-date', 'input'); await page.click('#an-leap'); await page.click('#an-save'); await sleep(150);
  check('없는 윤달 기념일 저장 → 저장되지 않음', !(await itext(page, '#anni-list')).includes('윤달 테스트'));
  await page.click('#an-cancel'); await sleep(100);
  /* 수정 */
  const editBtn = await page.$('#anni-list button:has-text("수정")');
  await editBtn.click(); await sleep(150);
  check('기념일 수정 폼 열림', (await page.isVisible('#anni-form-card')) && (await itext(page, '#anni-form-title')).includes('수정'));
  await page.fill('#an-title', '결혼기념일(수정)');
  await page.click('#an-save'); await sleep(200);
  check('기념일 수정 저장', (await itext(page, '#anni-list')).includes('결혼기념일(수정)'));
  /* .ics 내보내기 (개별) */
  const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.click('#anni-list button:has-text(".ics")')]);
  let icsText = '';
  if (dl2) { const p = await dl2.path(); icsText = fs.readFileSync(p, 'utf8'); }
  check('기념일 개별 .ics 다운로드 + VEVENT 포함', !!dl2 && icsText.includes('BEGIN:VCALENDAR') && icsText.includes('BEGIN:VEVENT'), icsText.slice(0, 80));
  /* .ics 전체 내보내기 */
  const [dl3] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.click('#anni-export')]);
  check('기념일 전체 .ics 내보내기 (파일명 anniversaries.ics)', !!dl3 && dl3.suggestedFilename() === 'anniversaries.ics', dl3 && dl3.suggestedFilename());
  /* 새로고침 후 유지 */
  await page.reload({ waitUntil: 'networkidle' }); await sleep(250);
  await page.click('#top-tabs [data-tab="dday"]'); await sleep(120);
  await page.click('[data-seg="dd-mode"][data-value="anni"]'); await sleep(150);
  check('새로고침 후에도 기념일 유지', (await itext(page, '#anni-list')).includes('결혼기념일(수정)') && (await itext(page, '#anni-list')).includes('음력 생일'));
  /* 삭제 */
  await page.click('#anni-list button:has-text("삭제")'); await sleep(200);
  check('기념일 삭제', !(await itext(page, '#anni-list')).includes('결혼기념일(수정)') && (await itext(page, '#anni-list')).includes('음력 생일'));

  /* --- 전역일: 5개 유형 + 상태 --- */
  await page.click('#top-tabs [data-tab="mil"]'); await sleep(150);
  await page.fill('#mil-date', '2026-01-05'); await page.dispatchEvent('#mil-date', 'input'); await sleep(180);
  const expectMil = { army: ['2027.07.04', '전역'], navy: ['2027.09.04', '전역'], air: ['2027.10.04', '전역'], marine: ['2027.07.04', '전역'], public: ['2027.10.04', '소집해제'] };
  for (const [key, [dateStr, term]] of Object.entries(expectMil)) {
    await page.click('#mil-btn-' + key); await sleep(160);
    const mt = await itext(page, '#mil-result');
    check(`전역일 ${key} 2026-01-05 → ${dateStr} (${term})`, mt.includes(dateStr) && mt.includes(term), mt.slice(0, 140));
  }
  await page.click('#mil-btn-army'); await sleep(120);
  await page.fill('#mil-date', '2027-01-01'); await page.dispatchEvent('#mil-date', 'input'); await sleep(180);
  check('전역일 시작 전 → 복무 시작 전 · 0%', (await itext(page, '#mil-result')).includes('복무 시작 전') && (await itext(page, '#mil-result')).includes('0%'));
  await page.fill('#mil-date', '2025-06-18'); await page.dispatchEvent('#mil-date', 'input'); await sleep(180);
  check('전역일 당일(오늘 전역 예정) → 오늘 전역 예정 · 100%', (await itext(page, '#mil-result')).includes('오늘 전역 예정') && (await itext(page, '#mil-result')).includes('100%'), (await itext(page, '#mil-result')).slice(0, 200));
  await page.fill('#mil-date', '2024-01-01'); await page.dispatchEvent('#mil-date', 'input'); await sleep(180);
  check('전역일 지난 뒤 → 예상 전역일 경과', (await itext(page, '#mil-result')).includes('예상 전역일 경과'), (await itext(page, '#mil-result')).slice(0, 120));

  /* --- 설정: 열고 닫기 · 초기화 · 뒤로 가기 --- */
  await page.click('#top-tabs [data-tab="solar"]'); await sleep(120);
  await page.click('#settings-fab'); await sleep(200);
  check('설정 열림 + 탭 강조 해제', (await page.isVisible('#panel-settings')) && (await page.$$eval('#top-tabs [aria-selected="true"]', e => e.length)) === 0);
  await page.click('#settings-close'); await sleep(250);
  check('설정 닫기 버튼 → 보던 탭(양력/음력) 복귀', (await page.evaluate(() => window.__DT.getState().tab)) === 'solar');
  await page.click('#settings-fab'); await sleep(200);
  await page.goBack().catch(() => {}); await sleep(300);
  check('뒤로 가기 → 설정 닫히고 양력/음력 복귀', (await page.evaluate(() => window.__DT.getState().tab)) === 'solar' && (await page.isVisible('#panel-solar')), await page.evaluate(() => window.__DT.getState().tab));
  await page.click('#top-tabs [data-tab="mil"]'); await sleep(150);
  await page.click('#top-tabs [data-tab="dday"]'); await sleep(150);
  await page.goBack().catch(() => {}); await sleep(300);
  check('뒤로 가기 → 이전 탭(전역일) 복귀', (await page.evaluate(() => window.__DT.getState().tab)) === 'mil' && (await page.isVisible('#panel-mil')), await page.evaluate(() => window.__DT.getState().tab));
  await page.click('#settings-fab'); await sleep(150);
  const resetOk = await page.$eval('#settings-reset', e => e.id === 'settings-reset');
  await page.click('#settings-reset'); await sleep(250);
  const afterReset = await page.evaluate(() => window.__DT.getAnnivs().length);
  await page.click('#settings-fab'); await sleep(150);
  check('설정: 저장한 기념일 모두 지우기 → 0개', resetOk && afterReset === 0, afterReset);

  await ctx.close();

  /* ============================================================
   * 3. 데스크톱 1280px
   * ============================================================ */
  const dctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const dp = await dctx.newPage();
  dp.on('console', m => { if (m.type() === 'error') consoleErrors.push('desktop: ' + m.text()); });
  dp.on('pageerror', e => pageErrors.push('desktop: ' + String(e)));
  await dp.goto(URL_, { waitUntil: 'networkidle' }); await sleep(250);
  await dp.fill('#age-birth', '1965-10-25'); await dp.dispatchEvent('#age-birth', 'input'); await sleep(200);
  await dp.screenshot({ path: path.join(SHOTS, '11-desktop-age.png'), fullPage: false });
  check('데스크톱: 19651025 → 22,333일 · 뱀띠', (await itext(dp, '#age-result')).includes(DAYS_1965.toLocaleString('ko-KR') + '일') && (await itext(dp, '#age-result')).includes('뱀띠'));
  let deskOver = false, deskDetail = '';
  for (const key of ['age', 'solar', 'dday', 'mil']) {
    await dp.click('#top-tabs [data-tab="' + key + '"]'); await sleep(180);
    const rep = await overflowReport(dp);
    if (rep.length) { deskOver = true; deskDetail = key + ' ' + JSON.stringify(rep).slice(0, 200); }
  }
  check('데스크톱: 모든 탭 넘침 0', !deskOver, deskDetail);
  await dp.click('#settings-fab'); await sleep(200);
  await dp.screenshot({ path: path.join(SHOTS, '12-desktop-settings.png'), fullPage: false });
  check('데스크톱: 설정 넘침 0', (await overflowReport(dp)).length === 0, JSON.stringify(await overflowReport(dp)));
  await dctx.close();

  check('콘솔 에러 0', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
  check('페이지 예외 0', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
} catch (e) {
  console.error('\n!! 테스트 중단:', e && e.stack || e);
  console.error('콘솔 에러:', consoleErrors.slice(0, 5));
  console.error('페이지 예외:', pageErrors.slice(0, 5));
  failures++;
} finally {
  if (browser) await browser.close();
  server.kill();
}

console.log(results.join('\n'));
const pass = results.filter(r => r.startsWith('  ✓')).length;
console.log('\n' + (failures ? `실패 ${failures}개 / 통과 ${pass}개` : `전체 점검 테스트 통과 (${pass}개)`));
if (failures) process.exitCode = 1;
