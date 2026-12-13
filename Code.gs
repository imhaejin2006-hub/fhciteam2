/**
 * 저장된 게시물 A/B 사용성 테스트 — Google Apps Script (웹 앱)
 *
 * 하는 일
 *  1) 그룹 균형 무작위 배정: 지금까지 배정된 인원이 가장 적은 그룹 중에서 무작위로 고름
 *     → 4개 그룹 인원이 항상 같거나 1명 차이 (32명이면 그룹당 8명)
 *  2) 설문 응답 → 이 스프레드시트의 "설문" 시트 (참가자 1명 = 1행)
 *  3) 측정지표 → 별도 파일 "UT_측정지표" 스프레드시트 (참가자 1명 = 1행, 열 이름 "지표_버전")
 *     + 참가자별 원시 로그(JSON) 파일 → 드라이브 폴더 "UT_측정지표_원본로그"
 *
 * 설치: README.md 의 "구글 시트 연결" 참고
 */

const SHEET_SURVEY = '설문';
const SHEET_ASSIGN = '배정';
const METRICS_FILE_NAME = 'UT_측정지표';
const LOG_FOLDER_NAME = 'UT_측정지표_원본로그';
const GROUPS = [1, 2, 3, 4];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.kind === 'assign') return json(assign_(body.pid));
    if (body.kind === 'final') return json(saveFinal_(body));
    return json({ ok: false, error: 'unknown kind' });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// 브라우저에서 주소를 열어 동작 확인용: 그룹별 인원 보여 줌
function doGet() {
  return json({ ok: true, counts: counts_() });
}

// ---------------------------------------------------------------- 배정
function assignSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_ASSIGN);
  if (!sh) {
    sh = ss.insertSheet(SHEET_ASSIGN);
    sh.appendRow(['참가자', '그룹', '배정시각', '상태']);
    sh.setFrozenRows(1);
  }
  return sh;
}
// 상태가 "제외"인 행은 세지 않음 (중도 포기자를 빼고 다시 균형을 맞추고 싶을 때 "제외"로 바꾸기)
function counts_() {
  const sh = assignSheet_();
  const c = {}; GROUPS.forEach(function (g) { c[g] = 0; });
  const v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    const g = Number(v[i][1]);
    if (c[g] !== undefined && String(v[i][3]) !== '제외') c[g]++;
  }
  return c;
}
function assign_(pid) {
  const sh = assignSheet_();
  // 같은 참가자 번호로 다시 들어오면 같은 그룹 유지 (새로고침 대비)
  const v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (pid && String(v[i][0]) === String(pid) && String(v[i][3]) !== '제외') return { ok: true, group: Number(v[i][1]), reused: true };
  }
  const c = counts_();
  const min = Math.min.apply(null, GROUPS.map(function (g) { return c[g]; }));
  const cands = GROUPS.filter(function (g) { return c[g] === min; });
  const g = cands[Math.floor(Math.random() * cands.length)];
  sh.appendRow([pid, g, new Date(), '진행 중']);
  return { ok: true, group: g, counts: c };
}

// ---------------------------------------------------------------- 저장
function saveFinal_(b) {
  appendByHeader_(SpreadsheetApp.getActiveSpreadsheet(), SHEET_SURVEY, b.survey);
  appendByHeader_(metricsFile_(), '측정지표', b.metrics);
  const folder = logFolder_();
  folder.createFile('로그_' + b.pid + '_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd_HHmmss') + '.json',
    JSON.stringify({ pid: b.pid, group: b.group, metrics: b.metrics, log: b.log }, null, 1), MimeType.PLAIN_TEXT);
  markDone_(b.pid);
  return { ok: true };
}
function markDone_(pid) {
  const sh = assignSheet_();
  const v = sh.getDataRange().getValues();
  for (let i = v.length - 1; i >= 1; i--) {
    if (String(v[i][0]) === String(pid)) { sh.getRange(i + 1, 4).setValue('완료'); return; }
  }
}
function metricsFile_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('METRICS_ID');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  const ss = SpreadsheetApp.create(METRICS_FILE_NAME);
  props.setProperty('METRICS_ID', ss.getId());
  return ss;
}
function logFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('LOG_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder(LOG_FOLDER_NAME);
  props.setProperty('LOG_FOLDER_ID', f.getId());
  return f;
}
// 열 이름(헤더)에 맞춰 1행 추가. 처음 보는 열은 오른쪽에 자동으로 추가
function appendByHeader_(ss, name, obj) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.getSheets().length === 1 && ss.getSheets()[0].getLastRow() === 0 ? ss.getSheets()[0].setName(name) : ss.insertSheet(name);
  }
  let header = sh.getLastRow() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
  const keys = Object.keys(obj);
  const add = keys.filter(function (k) { return header.indexOf(k) < 0; });
  if (add.length) {
    sh.getRange(1, header.length + 1, 1, add.length).setValues([add]);
    header = header.concat(add);
    sh.setFrozenRows(1);
  }
  sh.appendRow(header.map(function (h) { return obj[h] === undefined ? '' : obj[h]; }));
}
function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// 편집기에서 한 번 실행하면 권한 승인 + 측정지표 파일/폴더가 미리 만들어짐
function setup() {
  assignSheet_();
  const m = metricsFile_();
  const f = logFolder_();
  Logger.log('측정지표 파일: ' + m.getUrl());
  Logger.log('원본 로그 폴더: ' + f.getUrl());
}
