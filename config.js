// =====================================================================
//  설정: Apps Script 웹 앱을 배포한 뒤 받은 주소(/exec 로 끝남)를 붙여 넣으세요.
//  비워 두면 "로컬 테스트 모드": 그룹은 이 브라우저 안에서만 균형 배정되고,
//  데이터는 끝 화면에서 파일로 내려받기만 됩니다.
// =====================================================================
const CONFIG = {
  ENDPOINT: 'https://script.google.com/macros/s/AKfycbxOMfuEz6QrvEJGlZfGNQZXNcVQycDD77WMy4bXP9RPo86ewSUQHNaTtVOszyMcaOeA/exec',          // 예: 'https://script.google.com/macros/s/XXXX/exec'
  TIME_LIMIT_SEC: 180,   // 과업당 제한 시간 (3분). 실패·시간 초과는 180초로 기록
};
