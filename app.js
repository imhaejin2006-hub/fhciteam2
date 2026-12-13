// =====================================================================
//  저장된 게시물 A/B 사용성 테스트 — 설문 + 웹 프로토타입 통합
//  흐름 (과업 묶음 순서): 동의 → 사전 설문 → 그룹 배정
//        → T1: 첫 번째 화면 → 설문 → 두 번째 화면 → 설문
//        → T2: 같은 방식 → T3: 같은 방식 → 저장 → (현장) 인터뷰 안내
//  과업 설문 = 그 과업 가설의 Honeycomb 5점 문항 + 주관식(선택). SEQ 없음
//  버전 전체 비교(SUS·사후 선호 설문)는 하지 않고, 과업끼리만 A/B 비교
//  URL: ?mode=onsite (현장, 기본은 온라인)  ?group=1~4  ?pid=P01  ?debug=1
// =====================================================================
(function () {
  'use strict';
  const $app = document.getElementById('app');
  const qs = new URLSearchParams(location.search);
  const DEBUG = qs.get('debug') === '1';
  const MODE = qs.get('mode') === 'onsite' ? '현장' : '온라인'; // 대면/비대면 데이터를 구분해 기록
  const LIMIT = (CONFIG.TIME_LIMIT_SEC || 180);
  const now = () => performance.now();
  const sec = (ms) => Math.round(ms / 100) / 10; // 0.1초 단위
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();

  // ------------------------------------------------------------ 아이콘
  const I = {
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>',
    reel: '<svg class="reel" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>',
    lock: '🔒',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
    cmt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 12a8 8 0 1 1-3.3-6.5L20 4l-1 4a8 8 0 0 1 1 4z"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/></svg>',
    save: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
    people: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.4 0 4 1.5 4.5 4"/></svg>',
  };

  // ------------------------------------------------------------ 저장 상태
  const S = {
    pid: '', group: 0, plan: [], mode: MODE, started: new Date().toISOString(),
    survey: {},   // 설문 응답 (구글 시트 "설문")
    metrics: {},  // 측정지표 (별도 파일)
    log: [],      // 원시 이벤트 로그 (별도 파일)
  };
  const BK = 'ut_backup_v2';
  function backup() { try { localStorage.setItem(BK + '_' + S.pid, JSON.stringify(S)); } catch (e) {} }

  // ------------------------------------------------------------ 네트워크
  async function api(payload) {
    if (!CONFIG.ENDPOINT) return null;
    const r = await fetch(CONFIG.ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
    return r.json();
  }
  async function assignGroup(pid) {
    const forced = parseInt(qs.get('group'), 10);
    if (forced >= 1 && forced <= 4) return { group: forced, how: 'URL 지정' };
    if (CONFIG.ENDPOINT) {
      try { const res = await api({ kind: 'assign', pid }); if (res && res.group) return { group: res.group, how: '서버 균형 배정' }; } catch (e) { console.warn(e); }
    }
    // 로컬 균형 배정 (테스트용): 가장 적게 배정된 그룹 중 무작위
    const cnt = JSON.parse(localStorage.getItem('ut_local_counts') || '{"1":0,"2":0,"3":0,"4":0}');
    const min = Math.min(...Object.values(cnt));
    const cands = Object.keys(cnt).filter((k) => cnt[k] === min);
    const g = parseInt(cands[Math.floor(Math.random() * cands.length)], 10);
    cnt[g]++; localStorage.setItem('ut_local_counts', JSON.stringify(cnt));
    return { group: g, how: CONFIG.ENDPOINT ? '서버 실패 → 로컬 배정' : '로컬 배정(테스트)' };
  }

  // ------------------------------------------------------------ 설문 공용
  function page(html) { $app.innerHTML = '<div class="page">' + html + '</div>'; window.scrollTo(0, 0); }
  function progress(p) { return '<div class="progress"><i style="width:' + Math.round(p * 100) + '%"></i></div>'; }
  function radioField(f, n) {
    return '<div class="q"><span class="num">' + n + '.</span>' + esc(f.q) + (f.optional ? '' : '<span class="req">*</span>') + '</div><div class="opts">' +
      f.opts.map((o) => '<label class="opt"><input type="radio" name="' + f.id + '" value="' + esc(o) + '"><span>' + esc(o) + '</span></label>').join('') + '</div>';
  }
  function textField(f, n) {
    const tag = f.type === 'textarea' ? '<textarea class="txt" name="' + f.id + '"></textarea>' : '<input class="txt" name="' + f.id + '" type="text">';
    return '<div class="q"><span class="num">' + n + '.</span>' + esc(f.q) + (f.optional ? ' <span class="muted">(선택)</span>' : '<span class="req">*</span>') + '</div>' + tag;
  }
  function scaleField(name, n, lo, hi) {
    let h = '<div class="scale n' + n + '">';
    for (let i = 1; i <= n; i++) h += '<label><input type="radio" name="' + name + '" value="' + i + '">' + i + '</label>';
    return h + '</div><div class="scale-ends"><span>1 ' + lo + '</span><span>' + n + ' ' + hi + '</span></div>';
  }
  // 선택 표시 + 필수 응답 확인 후 버튼 활성화
  function bindForm(required, onSubmit) {
    const form = $app.querySelector('.page');
    const btn = form.querySelector('#next');
    const get = (name) => {
      const el = form.querySelector('[name="' + name + '"]:checked') || form.querySelector('input[type=text][name="' + name + '"],textarea[name="' + name + '"]');
      return el ? (el.type === 'radio' ? el.value : el.value.trim()) : '';
    };
    const check = () => { btn.disabled = !required.every((n) => get(n) !== ''); };
    form.addEventListener('change', (e) => {
      if (e.target.type === 'radio') {
        form.querySelectorAll('[name="' + e.target.name + '"]').forEach((r) => r.closest('label').classList.toggle('on', r.checked));
      }
      check();
    });
    form.addEventListener('input', check);
    check();
    btn.addEventListener('click', () => {
      const names = new Set([...form.querySelectorAll('[name]')].map((x) => x.name));
      const out = {}; names.forEach((n) => { out[n] = get(n); });
      onSubmit(out);
    });
  }

  // ============================================================ 1. 동의
  function consent() {
    const pidQ = qs.get('pid') || '';
    page(
      '<div class="card"><span class="badge">HCI Final · Team 2</span><h1>저장된 게시물 사용성 테스트</h1>' +
      '<p>인스타그램의 <b>저장된 게시물</b> 화면 두 가지를 직접 사용해 보고, 각 화면에 대한 생각을 설문으로 알려 주시는 실험입니다. 약 25~30분 걸립니다.</p>' +
      '<div class="quote">화면을 평가하는 것이지 여러분을 평가하는 게 아니에요.' + (MODE === '현장' ? '<br>생각나는 걸 말하면서 해 주세요.' : '') + '</div>' +
      '<p class="muted">· 과업마다 제한 시간은 3분이며, 어려우면 언제든 ‘포기하기’를 눌러도 괜찮아요.<br>· 화면을 누른 위치·시간과 설문 응답이 익명으로 기록되며, 수업 과제 분석에만 사용됩니다.<br>· 원하지 않으면 언제든 실험을 그만둘 수 있습니다.</p>' +
      '<div class="q">참가자 번호 <span class="muted">(진행자가 알려 준 번호, 없으면 비워 두세요)</span></div>' +
      '<input class="txt" id="pid" type="text" value="' + esc(pidQ) + '" placeholder="예: P01">' +
      '<label class="check"><input type="checkbox" id="agree"><span>위 내용을 읽었고, 실험 참여와 녹음·기록에 동의합니다.</span></label>' +
      '<button class="btn" id="next" disabled>동의하고 시작하기</button></div>'
    );
    const ag = document.getElementById('agree'), nx = document.getElementById('next');
    ag.onchange = () => { nx.disabled = !ag.checked; };
    nx.onclick = () => {
      S.pid = document.getElementById('pid').value.trim() || ('P' + Date.now().toString(36).toUpperCase());
      S.survey.consent = '동의';
      preSurvey();
    };
  }

  // ============================================================ 2. 사전 설문
  function preSurvey() {
    page(progress(0.05) + '<div class="card"><span class="badge">사전 설문</span><h2>먼저 몇 가지만 여쭤볼게요</h2>' +
      PRE_SURVEY.map((f, i) => f.type === 'radio' ? radioField(f, i + 1) : textField(f, i + 1)).join('') +
      '<button class="btn" id="next">다음</button></div>');
    bindForm(PRE_SURVEY.filter((f) => !f.optional).map((f) => f.id), async (out) => {
      Object.assign(S.survey, out);
      $app.querySelector('#next').disabled = true; $app.querySelector('#next').textContent = '준비 중…';
      const a = await assignGroup(S.pid);
      S.group = a.group; S.assignHow = a.how; S.plan = GROUPS[a.group];
      S.survey.order = GROUP_LABEL[a.group] + ' (' + S.plan.map((x) => x.ver + x.set).join('→') + ')';
      backup();
      attemptIntro(0, 0);
    });
  }

  // ============================================================ 3. 과업 묶음 진행
  //  과업(ti) 하나를 첫 번째 화면(vi=0) → 설문 → 두 번째 화면(vi=1) → 설문 으로 진행
  const TASK_KEYS = ['T1', 'T2', 'T3'];
  const ORD = ['첫 번째', '두 번째'];
  const stepP = (ti, vi, extra) => 0.05 + ((ti * 2 + vi) + (extra || 0)) / 6 * 0.9;
  function attemptIntro(ti, vi) {
    const { ver, set } = S.plan[vi];
    const D = SETS[set], key = TASK_KEYS[ti], T = D.tasks[key];
    S.survey['세트_' + ver] = set; S.metrics['세트_' + ver] = set;
    S.survey['순서_' + ver] = vi + 1; S.metrics['순서_' + ver] = vi + 1;
    const card = key === 'T3' ? '<img class="taskimg" src="img/' + T.target + '.jpg" alt="찾을 게시물 카드">' : '';
    const lead = vi === 0
      ? '<p>과업 ' + (ti + 1) + '을 <b>두 가지 화면</b>에서 한 번씩 해 볼게요. 먼저 <b>첫 번째 화면</b>이에요. 화면은 인스타그램의 <b>‘저장됨’</b> 화면이에요.</p>'
      : '<p>이번에는 <b>두 번째 화면</b>에서, 다른 상황으로 같은 종류의 과업을 해 볼게요.</p>';
    page(progress(stepP(ti, vi)) + '<div class="card"><span class="badge">과업 ' + (ti + 1) + ' / 3 · ' + ORD[vi] + ' 화면</span><h2>' + esc(T.title) + '</h2>' +
      lead +
      '<div class="q">상황</div><div class="quote">' + esc(D.story) + '</div>' +
      '<div class="q">과업</div><div class="quote">' + T.text + card + '</div>' +
      '<p class="muted">‘과업 시작’을 누르면 시간이 재기 시작해요. 과업 내용은 화면 위 ‘과업 보기’로 다시 볼 수 있어요. 과업이 끝나면 화면이 자동으로 넘어가요.' +
      (MODE === '현장' ? ' 생각나는 걸 소리 내어 말하면서 해 주세요.' : '') + '</p>' +
      '<button class="btn" id="next">과업 시작</button></div>');
    document.getElementById('next').onclick = () => startTask(vi, ti);
  }

  // ============================================================ 4. 프로토타입 + 측정
  let P = null; // 현재 과업의 프로토타입 상태

  function startTask(vi, ti) {
    const { ver, set } = S.plan[vi];
    const D = SETS[set], key = TASK_KEYS[ti], T = D.tasks[key];
    const byId = {}; D.posts.forEach((x) => { byId[x.id] = x; });
    P = {
      vi, ti, ver, set, key, D, T, byId,
      order: fixedOrder(D),
      cols: D.collections.map((c) => ({ name: c.name, ids: c.ids.slice() })),
      view: { s: 'home', chip: ver === 'A' ? '모두' : '전체', tab: '콘텐츠' },
      stack: [],
      sheet: null, toast: null, q: '',
      m: { t0: now(), taps: 0, tapsBeforePlus: 0, searchT: null, resultsT: null, plusT: null, endT: null,
           firstTapT: null, tapsBeforeSearch: 0,
           wrongSimilar: 0, wrongOther: 0, wrongIds: [], queries: [], success: 0, outcome: '', createdName: '', recall: 0 },
      done: false,
    };
    logE('task_start');
    renderStage();
    P.timer = setTimeout(() => finishTask('시간 초과'), LIMIT * 1000);
  }
  function logE(type, extra) {
    S.log.push(Object.assign({ t: P ? sec(now() - P.m.t0) : 0, ver: P && P.ver, set: P && P.set, task: P && P.key, type, screen: P && P.view.s }, extra || {}));
  }

  function renderStage() {
    $app.innerHTML =
      '<div class="stage"><div class="taskbar"><b>과업 ' + (P.ti + 1) + '/3 · ' + ORD[P.vi] + ' 화면</b>' +
      '<button data-bar="recall">과업 보기</button><button data-bar="giveup">포기하기</button></div>' +
      '<div class="phone" id="phone"><div class="statusbar"><span>9:41</span></div><div class="scr" id="scr"></div></div></div>' +
      (DEBUG ? '<div class="dev">' + GROUP_LABEL[S.group] + ' · ' + S.mode + ' · ' + P.ver + '/세트' + P.set + ' · ' + P.key + '</div>' : '');
    $app.querySelector('[data-bar=recall]').onclick = () => {
      P.m.recall++; logE('recall');
      modal('<h2>' + esc(P.T.title) + '</h2><div class="quote">' + P.T.text + (P.key === 'T3' ? '<img class="taskimg" src="img/' + P.T.target + '.jpg">' : '') + '</div><button class="btn" data-close>닫기</button>');
    };
    $app.querySelector('[data-bar=giveup]').onclick = () => {
      modal('<h2>이 과업을 그만할까요?</h2><p>괜찮아요. 다음 단계로 넘어갑니다.</p><button class="btn" data-yes>포기하고 넘어가기</button><button class="btn ghost" data-close>계속하기</button>', () => finishTask('포기'));
    };
    const phone = document.getElementById('phone');
    phone.addEventListener('click', onPhoneClick, true);
    phone.addEventListener('keydown', onKey);
    phone.addEventListener('input', onInput);
    draw();
  }
  function modal(html, onYes) {
    const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = '<div class="card">' + html + '</div>';
    document.body.appendChild(m);
    m.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]') || e.target === m) m.remove();
      if (e.target.closest('[data-yes]')) { m.remove(); onYes && onYes(); }
    });
  }

  // ---- 탭 측정 (폰 안의 모든 누름 = 탭)
  function onPhoneClick(e) {
    if (!P || P.done) { e.stopPropagation(); e.preventDefault(); return; }
    const el = e.target.closest('[data-a]');
    const act = el ? el.dataset.a : '(빈 곳)';
    P.m.taps++;
    if (P.m.firstTapT === null) P.m.firstTapT = now(); // 첫 클릭 (어디든) — 목표 버튼 도달 시각과 구분
    const isPlus = act === 'plus';
    if (P.key === 'T2' && P.m.plusT === null && !isPlus) P.m.tapsBeforePlus++;          // ＋ 전에 누른 곳 = 오클릭
    if (P.key === 'T1' && P.m.searchT === null && act !== 'searchOpen') P.m.tapsBeforeSearch++; // 검색창 전에 누른 곳 = 오클릭
    logE('tap', { act, arg: el && el.dataset.v });
    if (!el) return;
    handle(act, el.dataset.v, el);
  }
  function onKey(e) {
    if (e.key === 'Enter' && e.target.matches('[data-in=search]')) { e.preventDefault(); doSearch(e.target.value); }
    if (e.key === 'Enter' && e.target.matches('[data-in=colname]')) { e.preventDefault(); if (e.target.value.trim()) handle('sheetNext'); }
  }
  function onInput(e) {
    if (e.target.matches('[data-in=colname]')) {
      P.sheet.name = e.target.value.slice(0, 40);
      const c = document.getElementById('cnt'); if (c) c.textContent = P.sheet.name.length + ' / 40';
      const n = document.getElementById('sheetNext'); if (n) n.disabled = !P.sheet.name.trim();
    }
    if (e.target.matches('[data-in=search]')) P.q = e.target.value;
  }

  function go(view) { P.stack.push(P.view); P.view = Object.assign({}, P.view, view); P.toast = null; draw(); }
  function back() { P.view = P.stack.pop() || { s: 'home', chip: P.ver === 'A' ? '모두' : '전체', tab: '콘텐츠' }; P.toast = null; draw(); }

  function handle(act, v) {
    const m = P.m;
    switch (act) {
      case 'back': back(); break;
      case 'chip': if (P.ver === 'A' && v === '컬렉션') go({ s: 'colAll' }); else { P.view.chip = v; draw(); } break;
      case 'tab': P.view.tab = v; draw(); break;
      case 'colAll': go({ s: 'colAll' }); break;
      case 'col': go({ s: 'col', col: v }); break;
      case 'searchOpen':
        if (m.searchT === null) { m.searchT = now(); logE('search_entry_first'); }
        P.q = ''; go({ s: 'search' }); setTimeout(() => { const i = document.querySelector('[data-in=search]'); i && i.focus(); }, 30); break;
      case 'recent': doSearch(v); break;
      case 'clear': P.q = ''; if (P.view.s === 'results') { P.view = Object.assign({}, P.view, { s: 'search' }); } draw(); setTimeout(() => { const i = document.querySelector('[data-in=search]'); i && i.focus(); }, 30); break;
      case 'post': openPost(v); break;
      case 'plus':
        if (m.plusT === null) { m.plusT = now(); logE('plus_first'); }
        P.sheet = { step: 'name', name: '' }; draw(); setTimeout(() => { const i = document.querySelector('[data-in=colname]'); i && i.focus(); }, 30); break;
      case 'sheetCancel': P.sheet = null; draw(); break;
      case 'sheetNext': if (P.sheet && P.sheet.name.trim()) { P.sheet.step = 'pick'; P.sheet.sel = []; draw(); } break;
      case 'pickToggle': { const i = P.sheet.sel.indexOf(v); i >= 0 ? P.sheet.sel.splice(i, 1) : P.sheet.sel.push(v); draw(); break; }
      case 'pickBack': P.sheet.step = 'name'; draw(); break;
      case 'pickDone': createCollection(); break;
      default: break;
    }
  }

  function doSearch(q) {
    q = String(q || '').trim();
    P.q = q;
    if (!q) return;
    P.m.queries.push(q);
    logE('search', { q });
    if (P.view.s === 'results') { P.view.q = q; draw(); } else go({ s: 'results', q });
    if (P.m.resultsT === null) { P.m.resultsT = now(); logE('results_first', { q }); }
  }

  function openPost(id) {
    go({ s: 'post', id });
    const T = P.T, m = P.m;
    if (P.key === 'T1' || P.key === 'T3') {
      if (id === T.target) { m.success = 1; logE('target_open'); finishTask('성공', 1200); }
      else {
        m.wrongIds.push(id);
        if (P.key === 'T1' && T.similar.includes(id)) m.wrongSimilar++; else m.wrongOther++;
        logE('wrong_open', { id });
      }
    }
  }

  function createCollection() {
    const name = P.sheet.name.trim();
    P.cols.unshift({ name, ids: P.sheet.sel.slice(), isNew: true });
    P.sheet = null;
    P.view = { s: 'home', chip: P.ver === 'A' ? '모두' : '전체', tab: '콘텐츠' }; P.stack = [];
    P.toast = name;
    P.m.createdName = name;
    logE('collection_created', { name });
    draw();
    if (P.key === 'T2') { P.m.success = norm(name) === norm(P.T.name) ? 1 : 0; finishTask(P.m.success ? '성공' : '이름 다름', 1500); }
  }

  // ---- 과업 종료 → 측정값 기록
  function finishTask(outcome, delay) {
    if (!P || P.done) return;
    P.done = true; clearTimeout(P.timer);
    const m = P.m; m.endT = now(); m.outcome = outcome;
    logE('task_end', { outcome });
    const ok = outcome === '성공';
    const raw = (t) => (t === null ? '' : sec(t - m.t0));
    const total = ok ? sec(m.endT - m.t0) : LIMIT;
    const V = '_' + P.ver, K = P.key, M = S.metrics;
    M[K + '_결과' + V] = outcome;
    M[K + '_성공' + V] = ok ? 1 : 0;
    M[K + '_완료시간' + V] = total;                         // 실패(시간 초과·포기·이름 다름) = 180초
    M[K + '_완료시간_성공만' + V] = ok ? total : '';          // 실패는 빈칸 → "성공 사례만 분석"용
    M[K + '_첫탭시간' + V] = raw(m.firstTapT);              // 어디든 처음 누른 시각 (참고)
    M[K + '_실제경과시간' + V] = sec(m.endT - m.t0);
    M[K + '_탭수' + V] = m.taps;
    M[K + '_과업다시보기' + V] = m.recall;
    if (K === 'T1') {
      M['T1_검색창시간' + V] = raw(m.searchT); // 검색창(목표)에 처음 도달한 시각. 검색을 안 쓰면 빈칸(결측)
      M['T1_오클릭' + V] = m.tapsBeforeSearch; // 검색창 전에 누른 횟수 (끝내 못 찾았으면 전체 누름 수)
      M['T1_결과후시간' + V] = m.resultsT === null ? '' : (ok ? sec(m.endT - m.resultsT) : Math.max(0, sec(m.t0 + LIMIT * 1000 - m.resultsT)));
      M['T1_비슷한게시물열람' + V] = m.wrongSimilar;
      M['T1_관련없는게시물열람' + V] = m.wrongOther;
      M['T1_엉뚱한게시물합' + V] = m.wrongSimilar + m.wrongOther;
      M['T1_검색어' + V] = m.queries.join(' | ');
      M['T1_알려준검색어사용' + V] = m.queries.some((q) => norm(q) === norm(P.set === 1 ? '문구' : '링')) ? 1 : 0;
    }
    if (K === 'T2') {
      M['T2_플러스시간' + V] = raw(m.plusT);
      M['T2_오클릭' + V] = m.tapsBeforePlus;
      M['T2_입력이름' + V] = m.createdName;
    }
    if (K === 'T3') {
      M['T3_잘못연게시물' + V] = m.wrongIds.length;
      M['T3_검색사용' + V] = m.queries.length ? 1 : 0;
    }
    backup();
    const show = () => taskSurvey(P.vi, P.ti);
    if (delay) {
      const ph = document.getElementById('phone');
      setTimeout(() => {
        if (ph) { const f = document.createElement('div'); f.className = 'done-flash'; f.textContent = '과업 완료!'; ph.appendChild(f); }
        setTimeout(show, 700);
      }, delay);
    } else show();
  }

  // ------------------------------------------------------------ 화면 그리기
  function post(id) { return P.byId[id]; }
  function cell(p, act) {
    return '<button class="cell" data-a="' + (act || 'post') + '" data-v="' + p.id + '" style="background-image:url(' + p.img + ')">' +
      (p.reel ? I.reel + '<span class="views">▷ ' + (p.likes / 100).toFixed(1) + '만</span>' : '') + '</button>';
  }
  function grid(list, extraCls) { return list.length ? '<div class="grid3 ' + (extraCls || '') + '">' + list.map((x) => cell(x)).join('') + '</div>' : '<div class="empty">저장된 항목이 없어요</div>'; }
  function hdr(title, left, right) { return '<div class="hdr">' + (left || '<button class="ibtn round" data-a="back">' + I.back + '</button>') + '<div class="title">' + title + '</div>' + (right || '<div class="spacer40"></div>') + '</div>'; }
  function colThumb(c) { const f = c.ids[0] && post(c.ids[0]); return f ? 'background-image:url(' + f.img + ')' : ''; }
  function allPosts() { return P.order; }
  // 게시물 보이는 순서: 세트마다 고정된 섞인 순서 (모든 참가자·A/B 동일).
  // 정답이 격자·검색 결과 맨 앞에 오지 않게 시드를 고름
  function seeded(seed) { return function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; }
  function fixedOrder(D) {
    for (let seed = 1; seed < 500; seed++) {
      const r = seeded(seed * 97 + D.posts.length), a = D.posts.slice();
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      const t1 = D.tasks.T1.target, kw = norm(D.recent[0]);
      const hits = a.filter((p) => norm(p.cap + p.tags.join('') + p.acc + (ACCOUNT_ALIAS[p.acc] || '')).includes(kw));
      const ri = hits.findIndex((p) => p.id === t1), gi = a.findIndex((p) => p.id === t1);
      const g3 = a.findIndex((p) => p.id === D.tasks.T3.target);
      if (ri >= 3 && ri <= 6 && gi >= 9 && g3 >= 12) return a;
    }
    return D.posts.slice();
  }

  function searchPosts(q) {
    const k = norm(q); if (!k) return [];
    return allPosts().map((p) => {
      let where = '';
      if (norm(p.cap).includes(k)) where = '글';
      else if (p.tags.some((t) => norm(t).includes(k))) where = '해시태그';
      else if (norm(p.acc).includes(k) || norm(ACCOUNT_ALIAS[p.acc] || '').includes(k)) where = '계정';
      return where ? { p, where } : null;
    }).filter(Boolean);
  }
  function hl(text, q) {
    if (!q) return esc(text);
    const i = text.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
  }

  function draw() {
    const v = P.view, A = P.ver === 'A';
    let h = '';
    if (v.s === 'home') h = A ? homeA() : homeB();
    else if (v.s === 'colAll') h = hdr('컬렉션') + colTiles();
    else if (v.s === 'col') h = colDetail(v.col);
    else if (v.s === 'search') h = searchScreen(false);
    else if (v.s === 'results') h = searchScreen(true);
    else if (v.s === 'post') h = postDetail(v.id);
    if (P.sheet) h += sheetHTML();
    if (P.toast) h += '<div class="toast"><span>‘' + esc(P.toast) + '’ 컬렉션을 만들었어요</span><b>보기</b></div>';
    const scr = document.getElementById('scr');
    scr.innerHTML = h;
    if (v.s !== 'search' && v.s !== 'results') scr.scrollTop = 0;
    const si = scr.querySelector('[data-in=search]'); if (si && document.activeElement !== si) si.value = P.q;
  }

  // ---- A (기존안) 홈
  function homeA() {
    const chips = ['모두', '컬렉션', '짧은 영상', '시리즈', '릴스', '게시물'];
    const c = P.view.chip;
    let body = '';
    if (c === '모두') {
      body = '<div class="sec"><b>컬렉션</b><button class="link" data-a="colAll">모두 보기</button></div><div class="collist">' +
        P.cols.slice(0, 4).map((x) => '<button class="colrow" data-a="col" data-v="' + esc(x.name) + '"><div class="th" style="' + colThumb(x) + '"></div><div><div class="nm">' + esc(x.name) + '</div><div class="sub">' + I.lock + ' 비공개</div></div></button>').join('') +
        '</div><div class="sec"><b>릴스 및 게시물</b><span class="link">관리</span></div>' + grid(allPosts());
    } else if (c === '릴스') body = grid(allPosts().filter((x) => x.reel));
    else if (c === '게시물') body = grid(allPosts().filter((x) => !x.reel));
    else body = '<div class="empty">저장된 항목이 없어요</div>';
    return hdr('저장됨', null, '<button class="ibtn round" data-a="searchOpen">' + I.search + '</button><button class="ibtn round" data-a="plus">' + I.plus + '</button>').replace('<div class="title">저장됨</div>', '<div class="title" style="padding-left:40px">저장됨</div>') +
      '<div class="chips">' + chips.map((x) => '<button class="chip dark ' + (x === c ? 'on' : '') + '" data-a="chip" data-v="' + x + '">' + x + '</button>').join('') + '</div>' + body;
  }
  // ---- B (개선안) 홈
  function homeB() {
    const tab = P.view.tab;
    let h = hdr('저장됨') + '<div class="tabs"><button class="' + (tab === '콘텐츠' ? 'on' : '') + '" data-a="tab" data-v="콘텐츠">콘텐츠</button><button class="' + (tab === '컬렉션' ? 'on' : '') + '" data-a="tab" data-v="컬렉션">컬렉션</button></div>' +
      '<button class="sbar" data-a="searchOpen">' + I.search + '<span>저장된 항목 검색</span></button>' +
      '<div class="sec"><b>릴스 및 게시물</b><span class="link">관리</span></div>';
    if (tab === '콘텐츠') {
      const c = P.view.chip;
      const names = ['전체'].concat(P.cols.filter((x) => !x.isNew).map((x) => x.name), P.cols.filter((x) => x.isNew).map((x) => x.name)); // B: 새 컬렉션 칩은 맨 뒤에 붙음
      h += '<div class="chips">' + names.map((n) => {
        const col = P.cols.find((x) => x.name === n);
        const label = n === c && col ? n + ' (' + col.ids.length + ')' : n;
        return '<button class="chip ' + (n === c ? 'on' : '') + '" data-a="chip" data-v="' + esc(n) + '">' + esc(label) + '</button>';
      }).join('') + '</div>';
      const col = P.cols.find((x) => x.name === c);
      h += grid(c === '전체' || !col ? allPosts() : col.ids.map(post));
    } else h += colTiles(true);
    return h + '<button class="fab" data-a="plus" aria-label="새 컬렉션">' + I.plus + '</button>';
  }
  function colTiles(isB) {
    return '<div class="coltiles">' + P.cols.map((x) => '<button class="coltile" data-a="col" data-v="' + esc(x.name) + '"><div class="th" style="' + colThumb(x) + '"></div><div class="nm">' + esc(x.name) + '</div><div class="sub">' + I.lock + ' 비공개' + (isB ? ' · ' + x.ids.length + '개 저장됨' : '') + '</div></button>').join('') + '</div>';
  }
  function colDetail(name) {
    const c = P.cols.find((x) => x.name === name) || { ids: [] };
    return hdr('게시물', null, '<button class="ibtn round">' + I.search + '</button><button class="ibtn round">' + I.more + '</button>').replace('<div class="title">게시물</div>', '<div class="title" style="padding-left:40px">게시물</div>') +
      '<div style="padding:4px 14px 10px"><div style="font-size:22px;font-weight:800">' + esc(name) + '</div><div class="muted">저장된 게시물 ' + c.ids.length + '개</div></div>' + grid(c.ids.map(post));
  }
  function searchScreen(withResults) {
    const A = P.ver === 'A';
    const top = '<div class="hdr"><button class="ibtn" data-a="back">' + I.back + '</button><div class="sinput">' + I.search +
      '<input data-in="search" type="search" enterkeyhint="search" placeholder="검색" autocomplete="off">' +
      '<button class="clr" data-a="clear">✕</button></div></div>';
    if (!withResults) {
      return top + (A ? '' : '<div class="recent"><span>최근 검색</span>' + P.D.recent.map((r) => '<button class="chip" data-a="recent" data-v="' + esc(r) + '">' + esc(r) + '</button>').join('') + '</div>') + grid(allPosts());
    }
    const q = P.view.q, res = searchPosts(q);
    if (A) return top + (res.length ? grid(res.map((r) => r.p)) : '<div class="empty">‘' + esc(q) + '’에 대한 결과가 없어요</div>');
    return top + '<div class="rhead">‘<b>' + esc(q) + '</b>’ 검색 결과 ' + res.length + '개</div>' +
      (res.length ? '<div class="cards">' + res.map((r) => {
        const p = r.p;
        // 해시태그 줄은 항상 자리를 둠 (카드 높이를 맞추려고). 해시태그에서 일치할 때만 내용 표시
        const tagLine = '<div class="tg">' + (r.where === '해시태그' ? p.tags.map((t) => '#' + hl(t, q)).join(' ') : '') + '</div>';
        return '<button class="rcard" data-a="post" data-v="' + p.id + '"><div class="ph" style="background-image:url(' + p.img + ')"></div>' +
          '<div class="cap">' + hl(p.cap, q) + '</div>' + tagLine +
          '<div class="meta">@' + (r.where === '계정' ? hl(p.acc, q) : esc(p.acc)) + ' · ' + (p.reel ? '릴스' : '게시물') + '</div>' +
          '<div class="match">' + r.where + '에서 일치</div></button>';
      }).join('') + '</div>' : '<div class="empty">‘' + esc(q) + '’에 대한 결과가 없어요</div>');
  }
  function postDetail(id) {
    const p = post(id);
    return hdr('게시물') + '<div class="post"><div class="who"><div class="av"></div><div class="acc">' + esc(p.acc) + '</div>' + I.more.replace('<svg', '<svg width="20" height="20"') + '</div>' +
      '<div class="ph" style="background-image:url(' + p.img + ')"></div>' +
      '<div class="acts">' + I.heart + I.cmt + I.send + '<span style="flex:1"></span>' + I.save + '</div>' +
      '<div class="body"><b>좋아요 ' + p.likes.toLocaleString() + '개</b><div><b>' + esc(p.acc) + '</b> ' + esc(p.cap) + '</div>' +
      '<div class="tags">' + p.tags.map((t) => '#' + esc(t)).join(' ') + '</div><div class="ago">' + (p.reel ? '릴스 · ' : '') + p.ago + '</div></div></div>';
  }
  function sheetHTML() {
    const s = P.sheet;
    if (s.step === 'name') {
      return '<div class="dim"><div class="sheet"><div class="grab"></div><div class="sh"><button class="pill" data-a="sheetCancel">취소</button><b>새 컬렉션</b>' +
        '<button class="pill" id="sheetNext" data-a="sheetNext" ' + (s.name.trim() ? '' : 'disabled') + '>다음</button></div>' +
        '<div class="field"><div class="lb"><span>컬렉션 이름</span><span id="cnt">' + s.name.length + ' / 40</span></div><input data-in="colname" maxlength="40" value="' + esc(s.name) + '" autocomplete="off"></div>' +
        '<div class="addppl">' + I.people + '<div>컬렉션에 사람 추가<small>컬렉션에 함께 저장</small></div></div></div></div>';
    }
    return '<div class="full"><div class="hdr"><button class="ibtn round" data-a="pickBack">' + I.back + '</button><div class="title">저장됨<div class="muted" style="font-weight:400;font-size:12px">추가 위치</div></div><button class="okbtn" data-a="pickDone">' + I.check + '</button></div>' +
      '<div class="scr"><div class="grid3 pickgrid">' + allPosts().map((x) => '<button class="cell ' + (s.sel.includes(x.id) ? 'sel' : '') + '" data-a="pickToggle" data-v="' + x.id + '" style="background-image:url(' + x.img + ')"></button>').join('') + '</div></div></div>';
  }

  // ============================================================ 5. 과업 설문 (버전마다 바로 뒤: Honeycomb 5점 + 주관식)
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function taskSurvey(vi, ti) {
    const ver = S.plan[vi].ver, key = TASK_KEYS[ti];
    const items = shuffle(HONEYCOMB[key]);
    page(progress(stepP(ti, vi, 0.5)) + '<div class="card"><span class="badge">과업 ' + (ti + 1) + ' 설문 · ' + ORD[vi] + ' 화면</span>' +
      '<p class="muted">방금 사용한 <b>' + ORD[vi] + ' 화면</b>에서 한 과업에 대해서만 답해 주세요.</p>' +
      items.map((it, i) => '<div class="likert-item"><div class="q"><span class="num">' + (i + 1) + '.</span>' + esc(it.q) + '<span class="req">*</span></div>' + scaleField('hc_' + it.id, 5, '전혀 그렇지 않다', '매우 그렇다') + '</div>').join('') +
      '<div class="q"><span class="num">' + (items.length + 1) + '.</span>진행하면서 헷갈리거나 막힌 부분이 있었나요? <span class="muted">(선택)</span></div><textarea class="txt" name="cmt"></textarea>' +
      '<button class="btn" id="next">다음</button></div>');
    bindForm(items.map((it) => 'hc_' + it.id), (o) => {
      const V = '_' + ver;
      const facets = {};
      HONEYCOMB[key].forEach((it) => {
        const x = +o['hc_' + it.id];
        S.survey[key + '_' + it.facet + '_' + it.id + V] = x;          // 원점수 (예: T1_Findable_F2_A)
        (facets[it.facet] = facets[it.facet] || []).push(it.rev ? 6 - x : x); // 역문항이 생기면 6 − 점수
      });
      Object.keys(facets).forEach((f) => {
        const a = facets[f];
        S.survey[key + '_' + f + V] = Math.round(a.reduce((s, x) => s + x, 0) / a.length * 100) / 100; // 기준별 평균 (예: T1_Findable_A)
      });
      S.survey[key + '_문항순서' + V] = items.map((it) => it.id).join(',');
      S.survey[key + '_의견' + V] = o.cmt;
      backup();
      if (vi === 0) attemptIntro(ti, 1);
      else if (ti < 2) attemptIntro(ti + 1, 0);
      else finish();
    });
  }

  // ============================================================ 8. 저장
  function rows() {
    const base = { 참가자: S.pid, 진행방식: S.mode, 그룹: S.group, 순서: S.survey.order, 배정방법: S.assignHow, 시작: S.started, 종료: new Date().toISOString() };
    return { survey: Object.assign({}, base, S.survey), metrics: Object.assign({}, base, S.metrics) };
  }
  function toCSV(obj) {
    const k = Object.keys(obj);
    const cell = (v) => '"' + String(v === undefined || v === null ? '' : v).replace(/"/g, '""') + '"';
    return '﻿' + k.map(cell).join(',') + '\n' + k.map((x) => cell(obj[x])).join(',') + '\n';
  }
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/csv;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  async function finish() {
    const R = rows();
    backup();
    page('<div class="card"><h2>저장 중이에요…</h2><p class="muted">창을 닫지 말아 주세요.</p></div>');
    let ok = false, msg = '';
    if (CONFIG.ENDPOINT) {
      try {
        const res = await api({ kind: 'final', pid: S.pid, group: S.group, survey: R.survey, metrics: R.metrics, log: S.log });
        ok = !!(res && res.ok); msg = ok ? '' : (res && res.error) || '응답 없음';
      } catch (e) { msg = String(e); }
    } else msg = '로컬 테스트 모드(설정에 주소 없음)';
    page('<div class="card"><span class="badge">완료</span><h1>참여해 주셔서 감사합니다! 🙌</h1>' +
      (MODE === '현장' ? '<p>이제 진행자와 짧은 인터뷰가 있어요. 진행자에게 화면을 보여 주세요.</p>' : '<p>모든 과업과 설문이 끝났어요. 이 창을 닫으셔도 됩니다.</p>') +
      '<div class="quote">' + (ok ? '응답이 저장되었어요.' : '⚠️ 서버 저장이 되지 않았어요 (' + esc(msg) + '). 아래 버튼으로 파일을 내려받아 진행자에게 전달해 주세요.') + '</div>' +
      '<p class="muted">참가자 ' + esc(S.pid) + ' · ' + esc(S.mode) + ' · ' + esc(S.survey.order) + '</p>' +
      (ok || !CONFIG.ENDPOINT ? '' : '<button class="btn" id="retry">다시 저장하기</button>') +
      '<button class="btn ghost" id="dlm">측정지표 파일 내려받기 (CSV)</button>' +
      '<button class="btn ghost" id="dls">설문 응답 내려받기 (CSV)</button>' +
      '<button class="btn ghost" id="dll">원시 로그 내려받기 (JSON)</button></div>');
    document.getElementById('dlm').onclick = () => download('측정지표_' + S.pid + '.csv', toCSV(R.metrics));
    document.getElementById('dls').onclick = () => download('설문_' + S.pid + '.csv', toCSV(R.survey));
    document.getElementById('dll').onclick = () => download('로그_' + S.pid + '.json', JSON.stringify({ pid: S.pid, group: S.group, metrics: R.metrics, log: S.log }, null, 1), 'application/json');
    const rt = document.getElementById('retry'); if (rt) rt.onclick = finish;
  }

  // ============================================================ 개발용
  if (DEBUG) {
    window.UT = { S, skipTask: () => finishTask('건너뜀(디버그)'), P: () => P };
  }
  consent();
})();
