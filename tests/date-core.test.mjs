/* 계산 로직 단위 테스트 — index.html 안의 앱 스크립트를 vm에서 실행해 검증 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { Solar, Lunar } = require('./lunar.cjs');

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const appSrc = scripts.find(s => s.includes('__DT'));
assert.ok(appSrc, '앱 스크립트를 찾지 못했습니다');

const noop = () => {};
const sandbox = {
  console,
  setTimeout, clearTimeout,
  Date, Math, JSON, Object, Array, String, Number, Boolean, Promise, RegExp, Error, isNaN, parseInt, parseFloat,
  Solar, Lunar,
  window: {},
  document: {
    addEventListener: noop,
    querySelectorAll: () => [],
    getElementById: () => null,
    createElement: () => ({ style: {}, setAttribute: noop, appendChild: noop, addEventListener: noop }),
    body: { appendChild: noop, removeChild: noop },
  },
  navigator: {},
  localStorage: { getItem: () => null, setItem: noop },
  location: { hash: '' },
  history: { replaceState: noop },
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(appSrc, sandbox, { filename: 'index-app.js' });
const DT = sandbox.window.__DT;
assert.ok(DT, '__DT 노출 실패');

let pass = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓', name); }
  catch (e) { console.error('  ✗', name, '\n   ', e.message); process.exitCode = 1; }
}
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

console.log('\n[1] 유연한 날짜 입력');
t('2026-1-5 → 2026-01-05', () => assert.equal(iso(DT.parseFlexible('2026-1-5')), '2026-01-05'));
t('2026.1.5 → 2026-01-05', () => assert.equal(iso(DT.parseFlexible('2026.1.5')), '2026-01-05'));
t('2026/1/5 → 2026-01-05', () => assert.equal(iso(DT.parseFlexible('2026/1/5')), '2026-01-05'));
t('20260105 → 2026-01-05', () => assert.equal(iso(DT.parseFlexible('20260105')), '2026-01-05'));
t('2026 1 5 → 2026-01-05', () => assert.equal(iso(DT.parseFlexible('2026 1 5')), '2026-01-05'));
t('없는 날짜 2026-02-30 → null', () => assert.equal(DT.parseFlexible('2026-02-30'), null));
t('한 자리 월·일이 2026-15로 깨지지 않음', () => assert.equal(iso(DT.parseFlexible('2026-1-15')), '2026-01-15'));

console.log('\n[2] 음력 변환 / 윤달 / 음력 29·30일');
t('음력 2020 윤4월 1일 → 2020-05-23', () => {
  const s = DT.lunarToSolar(2020, 4, 1, true);
  assert.equal(s.year + '-' + s.month + '-' + s.day, '2020-5-23');
});
t('음력 2020 평4월 1일 → 2020-04-23', () => {
  const s = DT.lunarToSolar(2020, 4, 1, false);
  assert.equal(s.year + '-' + s.month + '-' + s.day, '2020-4-23');
});
t('윤달 없는 해(2021)에 윤4월 → 오류', () => assert.throws(() => DT.lunarToSolar(2021, 4, 1, true)));
t('음력 2021-02-30 → 2021-04-11 (양력 검증에 막히지 않음)', () => {
  const s = DT.lunarToSolar(2021, 2, 30, false);
  assert.equal(s.year + '-' + s.month + '-' + s.day, '2021-4-11');
});
t('음력 2021-02-31 → 오류', () => assert.throws(() => DT.lunarToSolar(2021, 2, 31, false)));
t('양력 2026-12-06 → 음력 2026-10-28', () => {
  const l = DT.solarToLunar(2026, 12, 6);
  assert.equal([l.year, l.month, l.day].join('-'), '2026-10-28');
});
t('parseLunarYmd 2021-02-30 허용', () => assert.equal(JSON.stringify(DT.parseLunarYmd('2021-2-30')), JSON.stringify({ y: 2021, m: 2, d: 30 })));

console.log('\n[3] 만 나이 (연 나이 아님)');
t('1996-12-31생, 2026-12-06 → 만 29세', () =>
  assert.equal(DT.getManAge(new Date(1996, 11, 31), new Date(2026, 11, 6)), 29));
t('1996-12-06생, 2026-12-06 → 만 30세', () =>
  assert.equal(DT.getManAge(new Date(1996, 11, 6), new Date(2026, 11, 6)), 30));
t('1996-12-07생, 2026-12-06 → 만 29세', () =>
  assert.equal(DT.getManAge(new Date(1996, 11, 7), new Date(2026, 11, 6)), 29));

console.log('\n[4] 전역일 (−1일, 월말)');
t('2026-01-05 육군 → 2027-07-04, 총 546일', () => {
  const m = DT.military('2026-01-05', 'army');
  assert.equal(m.discharge, '2027-07-04');
  assert.equal(m.total, 546);
});
t('2026-01-05 공군(21개월) → 2027-10-04', () => assert.equal(DT.military('2026-01-05', 'air').discharge, '2027-10-04'));
// 복무기간의 같은 날짜가 없는 달(31일 입영 → 30일까지뿐인 달)은 그 달 말일을 예상일로 쓴다.
t('2025-03-31 육군 → 2026-09-30 (말일 보정)', () => {
  const m = DT.military('2025-03-31', 'army');
  assert.equal(m.discharge, '2026-09-30');
  assert.equal(m.clamped, true);
});

console.log('\n[5] 지난 날짜 문구 (음수 부호 제거)');
t('-239일 → "약 7개월 29일 전"', () => assert.equal(DT.humanizeDir(-239), '약 7개월 29일 전'));
t('+90일 → "약 3개월 0일 후"', () => assert.equal(DT.humanizeDir(90), '약 3개월 0일 후'));
t('0일 → "오늘"', () => assert.equal(DT.humanizeDir(0), '오늘'));
t('humanize는 절댓값', () => assert.equal(DT.humanize(-45), '1개월 15일'));

console.log('\n[6] 음력 생일 매년 환산 / 윤달 fallback');
t('음력 5월 20일생의 2027년 양력 = 2027-06-24', () => {
  const u = DT.lunarUpcoming(1995, 5, 20, false, 3, new Date(2026, 11, 6));
  assert.equal(u[0].lunarYear, 2027);
  assert.equal(iso(u[0].date), '2027-06-24');
});
t('윤4월 1일생: 앞으로 5년은 윤달이 없어 평달로 계산', () => {
  const u = DT.lunarUpcoming(2020, 4, 1, true, 5, new Date(2026, 11, 6));
  assert.equal(u.length, 5, '목록 길이');
  assert.ok(u.every(x => x.fallback === true), 'fallback 항목이 아님');
  assert.equal(iso(u[0].date), '2027-05-06');
});
t('윤6월 1일생(2025 윤6월 있는 해) → 평달 아님', () => {
  const u = DT.lunarUpcoming(2025, 6, 1, true, 2, new Date(2025, 0, 1));
  assert.equal(u[0].fallback, false);
  assert.equal(iso(u[0].date), '2025-07-25');
});
t('설날(음력 1/1) 2027년 양력 = 2027-02-06', () => {
  const u = DT.lunarUpcoming(2000, 1, 1, false, 1, new Date(2026, 11, 6));
  assert.equal(iso(u[0].date), '2027-02-06');
});

console.log('\n[7] 기념일 다음 발생일 / 정렬 근거');
t('양력 5/20 매년: 2026-12-06 기준 → 2027-05-20', () => {
  const n = DT.nextOccurrence({ calendar: 'solar', date: '1995-05-20', repeat: 'yearly' }, new Date(2026, 11, 6));
  assert.equal(iso(n.date), '2027-05-20');
});
t('한 번만: 2026-12-06 → 그대로', () => {
  const n = DT.nextOccurrence({ calendar: 'solar', date: '2026-11-01', repeat: 'once' }, new Date(2026, 11, 6));
  assert.equal(iso(n.date), '2026-11-01');
});
t('음력 1/1 매년: 2027-02-06', () => {
  const n = DT.nextOccurrence({ calendar: 'lunar', date: '1995-01-01', leap: false, repeat: 'yearly' }, new Date(2026, 11, 6));
  assert.equal(iso(n.date), '2027-02-06');
});
t('음력 한 번만도 양력으로 환산 (2020 윤4/1 → 2020-05-23)', () => {
  const n = DT.nextOccurrence({ calendar: 'lunar', date: '2020-04-01', leap: true, repeat: 'once' }, new Date(2026, 11, 6));
  assert.equal(iso(n.date), '2020-05-23');
});

console.log('\n[8] 한국 공휴일');
const H = s => DT.holidayName(new Date(s + 'T00:00:00'));
t('2025-01-29 설날 연휴', () => assert.match(H('2025-01-29'), /설날/));
t('2025-03-03 삼일절 대체공휴일', () => assert.match(H('2025-03-03'), /대체공휴일/));
t('2025-05-05 어린이날 + 부처님오신날', () => {
  assert.match(H('2025-05-05'), /어린이날/);
  assert.match(H('2025-05-05'), /부처님오신날/);
});
t('2025-05-06 겹침 대체공휴일', () => assert.match(H('2025-05-06'), /대체공휴일/));
t('2025-10-06 추석', () => assert.match(H('2025-10-06'), /추석/));
t('2025-10-08 추석 연휴 대체공휴일', () => assert.match(H('2025-10-08'), /대체공휴일/));
t('2025-06-03 대통령 선거일', () => assert.match(H('2025-06-03'), /선거일/));
t('2026-02-17 설날', () => assert.match(H('2026-02-17'), /설날/));
t('2026-03-02 삼일절 대체', () => assert.match(H('2026-03-02'), /대체공휴일/));
t('2026-05-24 부처님오신날(일) → 2026-05-25 대체', () => {
  assert.match(H('2026-05-24'), /부처님오신날/);
  assert.match(H('2026-05-25'), /대체공휴일/);
});
t('2026-08-17 광복절 대체', () => assert.match(H('2026-08-17'), /대체공휴일/));
t('2026-09-25 추석', () => assert.match(H('2026-09-25'), /추석/));
t('2026-10-05 개천절 대체', () => assert.match(H('2026-10-05'), /대체공휴일/));
t('2026-06-03 지방선거일', () => assert.match(H('2026-06-03'), /지방선거일/));
t('평일은 공휴일 아님 (2026-12-07)', () => assert.equal(H('2026-12-07'), ''));
t('현충일은 대체공휴일 없음 (2026-06-06 토)', () => assert.equal(H('2026-06-06'), '현충일'));

console.log('\n[9] .ics 형식');
const ics = DT.buildIcs([
  { date: new Date(2027, 4, 20), summary: '엄마 생신, 기념; 테스트', yearly: true, description: '음력 4월 1일' },
  { date: new Date(2026, 11, 25), summary: '크리스마스' },
], '날짜 계산기 기념일');
t('VCALENDAR/VEVENT 구조', () => {
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
});
t('DTSTART/DTEND DATE 값', () => {
  assert.match(ics, /DTSTART;VALUE=DATE:20270520\r\n/);
  assert.match(ics, /DTEND;VALUE=DATE:20270521\r\n/);
});
t('매년 반복 RRULE', () => assert.match(ics, /RRULE:FREQ=YEARLY/));
t('쉼표·세미콜론 이스케이프', () => assert.match(ics, /SUMMARY:엄마 생신\\, 기념\\; 테스트/));
t('알람(VALARM) 포함', () => assert.match(ics, /BEGIN:VALARM\r\nTRIGGER:-PT15H\r\nACTION:DISPLAY/));
t('모든 줄이 75바이트 이하 (한글 폴딩)', () => {
  const lines = ics.split('\r\n');
  for (const line of lines) {
    const bytes = Buffer.byteLength(line, 'utf8');
    assert.ok(bytes <= 75, 'too long (' + bytes + '): ' + line);
  }
});
t('CRLF만 사용', () => assert.ok(!/[^\r]\n/.test(ics)));

console.log('\n[10] 360px용 문구');
t('D-day 표기', () => {
  assert.equal(DT.ddayText(12), 'D-12');
  assert.equal(DT.ddayText(0), 'D-Day');
  assert.equal(DT.ddayText(-100), 'D+100');
});

console.log(`\n계산 테스트 ${pass}개 통과${process.exitCode ? ' (실패 있음)' : ''}`);
