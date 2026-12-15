/* 방학 정원 앱 본체 */
(function () {
  const cfg = window.GARDEN_CONFIG || {};
  const be = createBackend();
  const $app = document.getElementById('app');
  const S = { me: null, settings: null, subs: [], students: [], gardens: {}, garden: null, tab: null, tDate: null, loginRole: 'student' };

  // ---------- 공통 ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let toastTimer;
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }
  function openModal(html, onMount, onClose) {
    const ov = document.createElement('div');
    ov.className = 'ov';
    ov.innerHTML = `<div class="modal"><button class="x" data-close aria-label="닫기">×</button>${html}</div>`;
    const close = () => { ov.remove(); if (onClose) onClose(); };
    ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-close]')) close(); });
    document.body.appendChild(ov);
    if (onMount) onMount(ov.querySelector('.modal'), close);
    return close;
  }
  function confirmBox(msg, okLabel = '확인') {
    return new Promise(res => {
      openModal(`<h3>${esc(msg)}</h3><div class="row" style="margin-top:16px"><button class="btn ghost grow" data-close>취소</button><button class="btn danger grow" data-ok>${esc(okLabel)}</button></div>`, (m, close) => {
        m.querySelector('[data-ok]').onclick = () => { res(true); m.closest('.ov').remove(); };
      }, () => res(false));
    });
  }
  const anyModal = () => !!document.querySelector('.ov');
  const plantSvg = (type, stage) => `<div class="plantbox">${drawPlant(type, stage)}</div>`;
  const errMsg = e => (e && e.message) ? e.message : '문제가 생겼어요. 잠시 후 다시 해 주세요.';

  async function compressImage(file, max = 1280, q = 0.78) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      return await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('사진 변환 실패')), 'image/jpeg', q));
    } finally { URL.revokeObjectURL(url); }
  }

  // ---------- 계산 ----------
  function byDay(subs) {
    const m = {};
    subs.forEach(s => { (m[s.day] = m[s.day] || []).push(s); });
    return m;
  }
  function dayStatus(list, day, today) {
    if (list && list.length) return list.some(s => s.submitted_on <= day) ? 'ok' : 'makeup';
    if (day > today) return 'future';
    if (day === today) return 'pending';
    return 'miss';
  }
  function verifiedCount(map, days) { return days.filter(d => map[d] && map[d].length).length; }
  function unlockedItems(count, total) { return ITEMS.filter(i => count >= itemUnlockCount(i, total)); }
  const STATUS_LABEL = { ok: '완료', makeup: '보충', miss: '빠짐', pending: '오늘', future: '예정' };

  // ---------- 로그인 ----------
  function renderLogin(err = '') {
    const demo = be.mode === 'demo';
    const role = S.loginRole;
    $app.innerHTML = `
      <div class="login">
        <div class="logo">${plantSvg('sunflower', 6).replace('plantbox', 'plantbox pop')}</div>
        <h1>${esc(cfg.APP_TITLE || '방학 정원')}</h1>
        <div class="sub">${esc(cfg.ACADEMY || '')}</div>
        <div class="seg"><button data-r="student" class="${role === 'student' ? 'on' : ''}">학생</button><button data-r="teacher" class="${role === 'teacher' ? 'on' : ''}">선생님</button></div>
        <form id="lf">
          ${role === 'student'
            ? `<label class="field"><span>내 코드</span><input id="code" class="code-input" type="text" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="코드 입력" maxlength="20"></label>`
            : `<label class="field"><span>이메일</span><input id="em" type="email" autocomplete="username"></label><label class="field"><span>비밀번호</span><input id="pw" type="password" autocomplete="current-password"></label>`}
          <div class="err" id="err">${esc(err)}</div>
          <button class="btn big" type="submit">들어가기</button>
        </form>
        ${demo ? `<div class="demo-note"><b>체험 모드</b> · 이 브라우저에서만 저장돼요.<br>학생 코드 <b>demo01 ~ demo08</b> · 선생님 <b>teacher@demo</b> / <b>1234</b></div>` : ''}
        ${!demo ? '' : (cfg.SUPABASE_URL && !window.supabase ? '<div class="err">Supabase 라이브러리를 불러오지 못해 체험 모드로 열렸어요.</div>' : '')}
      </div>`;
    $app.querySelectorAll('.seg button').forEach(b => b.onclick = () => { S.loginRole = b.dataset.r; renderLogin(); });
    $app.querySelector('#lf').onsubmit = async e => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = '확인 중…';
      try {
        let me;
        if (role === 'student') me = await be.loginStudent($app.querySelector('#code').value);
        else me = await be.loginTeacher($app.querySelector('#em').value, $app.querySelector('#pw').value);
        S.me = me; S.tab = null;
        await route();
      } catch (ex) { renderLogin(errMsg(ex)); }
    };
  }

  async function logout() {
    await be.logout();
    S.me = null; S.tab = null; S.subs = []; S.garden = null;
    renderLogin();
  }

  async function route() {
    if (!S.me) return renderLogin();
    $app.innerHTML = '<div class="boot">불러오는 중…</div>';
    try {
      if (S.me.role === 'teacher') { await loadTeacher(); renderTeacher(); }
      else { await loadStudent(); renderStudent(); }
    } catch (e) {
      $app.innerHTML = `<div class="wrap"><div class="card"><h3>불러오지 못했어요</h3><p class="small">${esc(errMsg(e))}</p><button class="btn" id="retry">다시 시도</button> <button class="btn ghost" id="lo">로그아웃</button></div></div>`;
      $app.querySelector('#retry').onclick = route;
      $app.querySelector('#lo').onclick = logout;
    }
  }

  // =====================================================
  // 학생 화면
  // =====================================================
  async function loadStudent() {
    const [settings, subs, garden] = await Promise.all([be.getSettings(), be.listSubmissions(S.me.id), be.getGarden(S.me.id)]);
    S.settings = settings; S.subs = subs; S.garden = garden;
  }

  function studentCalc() {
    const today = todayStr();
    const days = classDaysOf(S.settings);
    const map = byDay(S.subs);
    const count = verifiedCount(map, days);
    const total = days.length || 1;
    const due = days.filter(d => d <= today);
    const missed = due.filter(d => d < today && !(map[d] && map[d].length));
    return { today, days, map, count, total, due, missed, stage: stageFor(count, total) };
  }

  function sceneHTML(plant, stage, hidden, count, total) {
    const items = unlockedItems(count, total).filter(i => !(hidden || []).includes(i.id));
    return `<div class="scene"><div class="ground"></div>${plantSvg(plant, stage)}` +
      items.map(i => `<span class="it" style="left:${i.x}%;top:${i.y}%;font-size:${i.size}px">${i.emoji}</span>`).join('') + `</div>`;
  }

  function renderStudent() {
    if (!S.garden) return renderSeedPick();
    if (!S.tab) S.tab = 'home';
    const c = studentCalc();
    let body = '';
    if (S.tab === 'home') body = studentHome(c);
    else if (S.tab === 'days') body = studentDays(c);
    else body = studentDecor(c);
    $app.innerHTML = `
      <div class="wrap">
        <div class="topbar"><div><h2>${esc(S.me.name)}의 정원</h2></div><button class="btn sm ghost" data-act="logout">나가기</button></div>
        ${body}
      </div>
      <nav class="tabs"><div class="inner">
        <button data-tab="home" class="${S.tab === 'home' ? 'on' : ''}"><span class="ic">🌱</span>내 정원</button>
        <button data-tab="days" class="${S.tab === 'days' ? 'on' : ''}"><span class="ic">📷</span>인증</button>
        <button data-tab="decor" class="${S.tab === 'decor' ? 'on' : ''}"><span class="ic">🎁</span>꾸미기</button>
      </div></nav>`;
    bindStudent(c);
  }

  function studentHome(c) {
    const th = stageThresholds(c.total);
    const next = c.stage < 7 ? th[c.stage + 1] - c.count : 0;
    const todayList = c.map[c.today] || [];
    const isClass = c.days.includes(c.today);
    const started = c.today >= S.settings.start_date;
    let cta;
    if (!started) cta = `<div class="card small">정원은 <b>${dayLabel(S.settings.start_date)}</b>부터 시작해요.</div>`;
    else if (!isClass) cta = `<div class="card small">오늘은 인증하지 않는 날이에요. 푹 쉬어요!</div>`;
    else if (todayList.length) cta = `<button class="btn ghost big" data-up="${c.today}">오늘 인증 완료! 사진 더 올리기</button>`;
    else cta = `<button class="btn big" data-up="${c.today}">오늘 공부 인증하기</button>`;

    const recent = S.subs.filter(s => s.comment || s.stamp).sort((a, b) => (b.day > a.day ? 1 : -1)).slice(0, 3);
    return `
      ${sceneHTML(S.garden.plant, c.stage, S.garden.hidden, c.count, c.total)}
      <div class="card" style="margin-top:12px">
        <div class="row sb"><span class="stage-badge">${c.stage}단계 · ${STAGE_NAMES[c.stage]}</span><span class="small">${PLANTS[S.garden.plant].name}</span></div>
        <div class="progress"><i style="width:${Math.min(100, Math.round(c.count / growthGoal(c.total) * 100))}%"></i></div>
        <div class="small"><b>${c.count}</b> / ${growthGoal(c.total)}일 인증 ${c.stage < 7 ? `· 다음 단계까지 <b>${next}일</b>` : '· 모두 자랐어요!'}</div>
      </div>
      ${c.missed.length ? `<div class="alert">빠진 날이 <b>${c.missed.length}일</b> 있어요. 보충 인증을 하면 식물이 더 자라요.<br><button class="btn sm warn" style="margin-top:8px" data-tab="days">보충하러 가기</button></div>` : ''}
      ${cta}
      ${recent.length ? `<div class="card" style="margin-top:12px"><h3>선생님 한마디</h3>${recent.map(s => `<div class="cmt"><b>${dayLabel(s.day)}</b> ${esc(s.stamp || '')} ${esc(s.comment || '')}</div>`).join('')}</div>` : ''}`;
  }

  function studentDays(c) {
    if (c.today < S.settings.start_date) return `<div class="card small">시작일(${dayLabel(S.settings.start_date)}) 전이에요.</div>`;
    const rows = c.due.slice().reverse().map(d => {
      const list = c.map[d] || [];
      const st = dayStatus(list, d, c.today);
      const label = st === 'pending' ? '오늘' : STATUS_LABEL[st];
      const action = st === 'miss' ? `<button class="btn sm warn" data-up="${d}">보충하기</button>`
        : st === 'pending' ? `<button class="btn sm" data-up="${d}">인증하기</button>`
        : `<button class="btn sm soft" data-view="${d}">보기</button>`;
      return `<div class="item"><div class="d">${dayLabel(d)}</div><span class="chip ${st}">${label}</span><div class="grow"></div>${list.length ? `<span class="small">${list.length}장</span>` : ''}${action}</div>`;
    }).join('');
    return `<div class="card"><h3>날짜별 인증</h3><div class="small" style="margin-bottom:6px">빠진 날은 언제든 보충할 수 있어요.</div><div class="daylist">${rows || '<div class="small">아직 인증할 날이 없어요.</div>'}</div></div>`;
  }

  function studentDecor(c) {
    const hidden = S.garden.hidden || [];
    const cards = ITEMS.map(i => {
      const need = itemUnlockCount(i, c.total);
      const open = c.count >= need;
      return `<div class="itemcard ${open ? '' : 'locked'}"><div class="em">${i.emoji}</div><div class="nm">${i.name}</div>` +
        (open ? `<div class="tg"><button class="btn sm ${hidden.includes(i.id) ? 'ghost' : 'soft'}" data-toggle="${i.id}">${hidden.includes(i.id) ? '꺼냄' : '놓는 중'}</button></div>` : `<div class="lk">${need}일 인증하면 열려요</div>`) + `</div>`;
    }).join('');
    return `${sceneHTML(S.garden.plant, c.stage, hidden, c.count, c.total)}
      <div class="card" style="margin-top:12px"><h3>정원 선물</h3><div class="small" style="margin-bottom:10px">인증이 쌓이면 새 선물이 열려요. 버튼을 눌러 정원에 놓거나 치울 수 있어요.</div><div class="itemgrid">${cards}</div></div>`;
  }

  function bindStudent(c) {
    $app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; renderStudent(); window.scrollTo(0, 0); });
    $app.querySelector('[data-act=logout]').onclick = logout;
    $app.querySelectorAll('[data-up]').forEach(b => b.onclick = () => openUpload(b.dataset.up));
    $app.querySelectorAll('[data-view]').forEach(b => b.onclick = () => openMyPhotos(b.dataset.view));
    $app.querySelectorAll('[data-toggle]').forEach(b => b.onclick = async () => {
      const id = b.dataset.toggle;
      const h = new Set(S.garden.hidden || []);
      h.has(id) ? h.delete(id) : h.add(id);
      S.garden.hidden = [...h];
      renderStudent();
      try { await be.saveGarden(S.me.id, S.garden); } catch (e) { toast(errMsg(e)); }
    });
  }

  function renderSeedPick() {
    let pick = 'sunflower';
    const draw = () => {
      $app.innerHTML = `<div class="wrap"><div class="topbar"><h2>${esc(S.me.name)}, 어떤 씨앗을 심을까요?</h2></div>
        <div class="small" style="margin-bottom:10px">한 번 정하면 방학 내내 함께 키워요.</div>
        <div class="seedgrid">${Object.keys(PLANTS).map(k => `<button class="seedcard ${pick === k ? 'on' : ''}" data-p="${k}">${plantSvg(k, 6)}<b>${PLANTS[k].name}</b><span class="small">${PLANTS[k].desc}</span></button>`).join('')}</div>
        <button class="btn big" id="go" style="margin-top:16px">이 씨앗 심기</button></div>`;
      $app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { pick = b.dataset.p; draw(); });
      $app.querySelector('#go').onclick = async () => {
        try { S.garden = { plant: pick, hidden: [] }; await be.saveGarden(S.me.id, S.garden); renderStudent(); }
        catch (e) { S.garden = null; toast(errMsg(e)); }
      };
    };
    draw();
  }

  // 사진 올리기
  function openUpload(day) {
    const c0 = studentCalc();
    const makeup = day < c0.today;
    const files = []; // {blob, url}
    openModal(`
      <h3>${makeup ? `${dayLabel(day)} 보충 인증` : '오늘 인증'}</h3>
      <div class="small" style="margin-bottom:10px">오늘 공부한 교재를 사진으로 찍어 올려 주세요. 여러 장도 괜찮아요.</div>
      <div class="pickrow">
        <label><span class="btn soft">카메라로 찍기</span><input type="file" accept="image/*" capture="environment" id="f1" hidden></label>
        <label><span class="btn ghost">앨범에서 고르기</span><input type="file" accept="image/*" multiple id="f2" hidden></label>
      </div>
      <div class="previews" id="pv"></div>
      <div class="err" id="uerr"></div>
      <button class="btn big" id="send" disabled>사진을 골라 주세요</button>`, (m, close) => {
      const pv = m.querySelector('#pv'), send = m.querySelector('#send'), uerr = m.querySelector('#uerr');
      const refresh = () => {
        pv.innerHTML = files.map((f, i) => `<div class="pv"><img src="${f.url}" alt=""><button class="rm" data-i="${i}" aria-label="빼기">×</button></div>`).join('');
        pv.querySelectorAll('.rm').forEach(b => b.onclick = () => { URL.revokeObjectURL(files[b.dataset.i].url); files.splice(b.dataset.i, 1); refresh(); });
        send.disabled = !files.length;
        send.textContent = files.length ? `${files.length}장 올리기` : '사진을 골라 주세요';
      };
      const add = async list => {
        uerr.textContent = '';
        for (const f of list) {
          try { const blob = await compressImage(f); files.push({ blob, url: URL.createObjectURL(blob) }); }
          catch (e) { uerr.textContent = '사진을 읽지 못했어요. 다른 사진으로 해 주세요.'; }
        }
        refresh();
      };
      m.querySelector('#f1').onchange = e => { add([...e.target.files]); e.target.value = ''; };
      m.querySelector('#f2').onchange = e => { add([...e.target.files]); e.target.value = ''; };
      send.onclick = async () => {
        send.disabled = true; send.textContent = '올리는 중…';
        const before = studentCalc();
        const unlockedBefore = new Set(unlockedItems(before.count, before.total).map(i => i.id));
        try {
          for (const f of files) {
            const sub = await be.addSubmission(S.me.id, day, f.blob);
            S.subs.push(sub);
          }
        } catch (e) {
          uerr.textContent = errMsg(e);
          send.disabled = false; send.textContent = '다시 올리기';
          S.subs = await be.listSubmissions(S.me.id).catch(() => S.subs);
          return;
        }
        files.forEach(f => URL.revokeObjectURL(f.url));
        close();
        const after = studentCalc();
        renderStudent();
        celebrate(before, after, unlockedBefore);
      };
    });
  }

  function celebrate(before, after, unlockedBefore) {
    const newItems = unlockedItems(after.count, after.total).filter(i => !unlockedBefore.has(i.id));
    if (after.stage > before.stage) {
      openModal(`<div class="celebrate">
        <h3>식물이 자랐어요!</h3>
        <div class="pop">${plantSvg(S.garden.plant, after.stage)}</div>
        <div class="stage-badge">${after.stage}단계 · ${STAGE_NAMES[after.stage]}</div>
        ${newItems.length ? `<p>새 선물 ${newItems.map(i => i.emoji + ' ' + i.name).join(', ')} 이(가) 열렸어요.</p>` : ''}
        <button class="btn big" data-close style="margin-top:8px">좋아요</button></div>`);
    } else if (newItems.length) {
      openModal(`<div class="celebrate"><h3>새 선물이 열렸어요!</h3><div class="pop" style="font-size:4rem">${newItems.map(i => i.emoji).join(' ')}</div><p>${newItems.map(i => i.name).join(', ')}</p><button class="btn big" data-close>정원에 놓으러 가기</button></div>`);
    } else {
      toast(after.count > before.count ? '인증 완료! 오늘도 잘했어요.' : '사진을 더 올렸어요.');
    }
  }

  async function openMyPhotos(day) {
    const list = (byDay(S.subs)[day] || []).slice().sort((a, b) => a.created_at > b.created_at ? 1 : -1);
    const urls = await be.photoUrls(list.map(s => s.path)).catch(() => ({}));
    openModal(`<h3>${dayLabel(day)} 인증 사진</h3>` + list.map(s => `
      <div class="photo-view"><img src="${esc(urls[s.path] || '')}" alt="인증 사진">
      ${s.submitted_on > s.day ? `<div class="small">${dayLabel(s.submitted_on)}에 보충 인증</div>` : ''}
      ${(s.stamp || s.comment) ? `<div class="cmt">${esc(s.stamp || '')} ${esc(s.comment || '')}</div>` : ''}
      <button class="btn sm danger" style="margin-top:8px" data-del="${s.id}">이 사진 지우기</button></div>`).join('') || '<div class="small">사진이 없어요.</div>', (m, close) => {
      m.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
        if (!await confirmBox('이 사진을 지울까요?', '지우기')) return;
        const sub = list.find(x => x.id === b.dataset.del);
        try { await be.deleteSubmission(sub); S.subs = S.subs.filter(x => x.id !== sub.id); close(); renderStudent(); toast('지웠어요.'); }
        catch (e) { toast(errMsg(e)); }
      });
    });
  }

  // =====================================================
  // 선생님 화면
  // =====================================================
  async function loadTeacher() {
    const [settings, students, subs, gardens] = await Promise.all([be.getSettings(), be.listStudents(), be.listSubmissions(), be.listGardens()]);
    S.settings = settings; S.students = students; S.subs = subs; S.gardens = gardens;
  }

  function teacherCalc() {
    const today = todayStr();
    const days = classDaysOf(S.settings);
    const bySt = {};
    S.students.forEach(s => { bySt[s.id] = []; });
    S.subs.forEach(s => { if (bySt[s.student_id]) bySt[s.student_id].push(s); });
    const info = {};
    S.students.forEach(s => {
      const map = byDay(bySt[s.id]);
      const count = verifiedCount(map, days);
      const due = days.filter(d => d < today);
      const missed = due.filter(d => !(map[d] && map[d].length)).length;
      info[s.id] = { map, count, missed, stage: stageFor(count, days.length || 1), unseen: bySt[s.id].filter(x => !x.seen).length };
    });
    return { today, days, info };
  }

  function renderTeacher() {
    if (!S.tab) S.tab = 'grid';
    const c = teacherCalc();
    let body = '';
    if (S.tab === 'grid') body = teacherGrid(c);
    else if (S.tab === 'day') body = teacherDay(c);
    else body = teacherSettings(c);
    const prevScroll = $app.querySelector('.gridwrap') ? $app.querySelector('.gridwrap').scrollLeft : null;
    $app.innerHTML = `
      <div class="wrap wide">
        <div class="topbar"><div><h2>${esc(cfg.APP_TITLE || '방학 정원')} · 선생님</h2><div class="who">${esc(cfg.ACADEMY || '')}</div></div>
          <div class="row"><button class="btn sm soft" data-act="refresh">새로고침</button><button class="btn sm ghost" data-act="logout">나가기</button></div></div>
        <div class="tnav">
          <button data-tab="grid" class="${S.tab === 'grid' ? 'on' : ''}">한눈에 보기</button>
          <button data-tab="day" class="${S.tab === 'day' ? 'on' : ''}">날짜별 사진</button>
          <button data-tab="set" class="${S.tab === 'set' ? 'on' : ''}">학생 · 설정</button>
        </div>
        ${body}
      </div>`;
    bindTeacher(c, prevScroll);
  }

  function teacherGrid(c) {
    if (!S.students.length) return `<div class="card">아직 학생이 없어요. <b>학생 · 설정</b>에서 학생을 추가해 주세요.</div>`;
    const todayDone = S.students.filter(s => c.info[s.id].map[c.today] && c.info[s.id].map[c.today].length).length;
    const isClassToday = c.days.includes(c.today);
    const totalMissed = S.students.reduce((a, s) => a + c.info[s.id].missed, 0);
    const unseen = S.students.reduce((a, s) => a + c.info[s.id].unseen, 0);
    const head = c.days.map(d => `<th class="${d === c.today ? 'today' : ''}" data-d="${d}">${d.slice(5).replace('-', '/')}<small>${WD[weekdayOf(d)]}</small></th>`).join('');
    const rows = S.students.map(s => {
      const inf = c.info[s.id];
      const g = S.gardens[s.id];
      const cells = c.days.map(d => {
        const list = inf.map[d] || [];
        const st = dayStatus(list, d, c.today);
        const txt = st === 'ok' ? (list.length > 1 ? `✓${list.length}` : '✓') : st === 'makeup' ? '보충' : st === 'miss' ? '×' : st === 'pending' ? '·' : '';
        const dot = list.some(x => !x.seen) ? '<i class="dot"></i>' : '';
        return `<td class="${d === c.today ? 'todaycol' : ''}"><button class="cell ${st}" ${st === 'future' ? 'disabled' : ''} data-sid="${s.id}" data-day="${d}">${txt}${dot}</button></td>`;
      }).join('');
      return `<tr><th class="nm"><div class="nrow">${g ? `<div class="mini">${drawPlant(g.plant, inf.stage)}</div>` : '<div class="mini"></div>'}<div><b>${esc(s.name)}</b><small>${inf.count}/${c.days.length}일${inf.missed ? ` · 빠짐 ${inf.missed}` : ''}</small></div></div></th>${cells}</tr>`;
    }).join('');
    return `
      <div class="summary">
        <div class="box"><b>${isClassToday ? `${todayDone}/${S.students.length}` : '-'}</b><span>오늘 인증${isClassToday ? '' : ' (쉬는 날)'}</span></div>
        <div class="box"><b>${totalMissed}</b><span>빠진 날 합계</span></div>
        <div class="box"><b>${unseen}</b><span>새 사진</span></div>
      </div>
      <div class="legend"><span><span class="chip ok">✓</span> 제때 인증</span><span><span class="chip makeup">보충</span> 나중에 인증</span><span><span class="chip miss">×</span> 빠짐</span><span>점 = 아직 안 본 사진</span><span>칸을 누르면 사진과 코멘트</span></div>
      <div class="gridwrap"><table class="grid"><thead><tr><th class="nm">학생</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function teacherDay(c) {
    if (!S.tDate) S.tDate = c.today;
    const d = S.tDate;
    const cards = S.students.map(s => {
      const list = (c.info[s.id].map[d] || []);
      const st = dayStatus(list, d, c.today);
      const g = S.gardens[s.id];
      return `<div class="tcard"><div class="row sb"><div class="row">${g ? `<div class="mini" style="width:30px">${drawPlant(g.plant, c.info[s.id].stage)}</div>` : ''}<b>${esc(s.name)}</b></div><span class="chip ${st}">${STATUS_LABEL[st]}</span></div>
        ${list.length ? `<div class="ph" data-ph="${s.id}">${list.map(x => `<img data-path="${esc(x.path)}" data-sid="${s.id}" data-day="${d}" alt="">`).join('')}</div>` : `<div class="empty">${st === 'future' ? '아직 오지 않은 날' : '인증 없음'}</div>`}</div>`;
    }).join('');
    return `<div class="datenav"><button class="btn sm soft" data-shift="-1">◀ 이전</button><input type="date" id="dpick" value="${d}"><button class="btn sm soft" data-shift="1">다음 ▶</button><button class="btn sm ghost" data-shift="0">오늘</button>${c.days.includes(d) ? '' : '<span class="small">인증하지 않는 날이에요</span>'}</div><div class="tcards">${cards || '<div class="card">학생이 없어요.</div>'}</div>`;
  }

  function teacherSettings(c) {
    const s = S.settings;
    const wdChips = [1, 2, 3, 4, 5, 6, 0].map(w => `<button data-wd="${w}" class="${s.days.includes(w) ? 'on' : ''}">${WD[w]}</button>`).join('');
    const stu = S.students.map(x => `<div class="stu"><div class="grow"><b>${esc(x.name)}</b></div><code>${esc(x.code)}</code><button class="btn sm danger" data-rm="${x.id}">삭제</button></div>`).join('');
    return `
      <div class="card"><h3>기간과 요일</h3>
        <div class="addrow"><label class="field"><span>시작일</span><input type="date" id="sd" value="${s.start_date}"></label><label class="field"><span>종료일 (최장 60일)</span><input type="date" id="ed" value="${s.end_date}"></label></div>
        <div class="small" style="margin-top:10px">인증하는 요일</div><div class="chips" id="wd">${wdChips}</div>
        <div class="row"><button class="btn" id="saveset">저장</button><span class="small">인증 대상 ${c.days.length}일</span></div>
      </div>
      <div class="card"><h3>학생 (${S.students.length}명)</h3>
        <div class="addrow"><label class="field"><span>이름</span><input type="text" id="nn" maxlength="10" placeholder="이름"></label><label class="field"><span>로그인 코드</span><input type="text" id="nc" value="${randomCode()}" maxlength="12" autocapitalize="none" spellcheck="false"></label><button class="btn" id="addstu">추가</button></div>
        <div class="small" style="margin:8px 0">코드는 영문 소문자·숫자 4~12자. 아이에게 이 코드를 알려 주세요.</div>
        ${stu || '<div class="small">아직 없어요.</div>'}
        ${S.students.length ? '<button class="btn sm soft" id="copycodes" style="margin-top:10px">코드 목록 복사</button>' : ''}
      </div>
      ${be.mode === 'demo' ? '<div class="card"><h3>체험 모드</h3><div class="small">이 브라우저에만 저장된 연습용 데이터예요.</div><button class="btn sm danger" id="resetdemo" style="margin-top:8px">체험 데이터 처음으로 되돌리기</button></div>' : ''}`;
  }

  function bindTeacher(c, prevScroll) {
    $app.querySelector('[data-act=logout]').onclick = logout;
    $app.querySelector('[data-act=refresh]').onclick = async () => { await refreshTeacher(true); };
    $app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; renderTeacher(); });
    const gw = $app.querySelector('.gridwrap');
    if (gw) {
      if (prevScroll != null) gw.scrollLeft = prevScroll;
      else { const th = gw.querySelector('th.today'); if (th) gw.scrollLeft = Math.max(0, th.offsetLeft - gw.clientWidth / 2); }
      gw.querySelectorAll('.cell:not([disabled])').forEach(b => b.onclick = () => openDayModal(b.dataset.sid, b.dataset.day));
    }
    // 날짜별 사진
    if (S.tab === 'day') {
      const paths = [...$app.querySelectorAll('img[data-path]')];
      be.photoUrls([...new Set(paths.map(i => i.dataset.path))]).then(m => paths.forEach(i => { i.src = m[i.dataset.path] || ''; i.onclick = () => openDayModal(i.dataset.sid, i.dataset.day); })).catch(e => toast(errMsg(e)));
      $app.querySelectorAll('[data-shift]').forEach(b => b.onclick = () => { const n = +b.dataset.shift; S.tDate = n === 0 ? c.today : addDays(S.tDate, n); renderTeacher(); });
      $app.querySelector('#dpick').onchange = e => { if (e.target.value) { S.tDate = e.target.value; renderTeacher(); } };
    }
    if (S.tab === 'set') bindSettings();
  }

  function bindSettings() {
    const days = new Set(S.settings.days);
    $app.querySelectorAll('[data-wd]').forEach(b => b.onclick = () => { const w = +b.dataset.wd; days.has(w) ? days.delete(w) : days.add(w); b.classList.toggle('on'); });
    $app.querySelector('#saveset').onclick = async () => {
      const sd = $app.querySelector('#sd').value, ed = $app.querySelector('#ed').value;
      if (!sd || !ed || ed < sd) return toast('시작일과 종료일을 확인해 주세요.');
      if (addDays(sd, 59) < ed) return toast('기간은 최장 60일까지예요.');
      if (!days.size) return toast('인증하는 요일을 하나 이상 골라 주세요.');
      try { await be.saveSettings({ start_date: sd, end_date: ed, days: [...days].sort() }); S.settings = await be.getSettings(); toast('저장했어요.'); renderTeacher(); }
      catch (e) { toast(errMsg(e)); }
    };
    $app.querySelector('#addstu').onclick = async e => {
      const name = $app.querySelector('#nn').value.trim(), code = $app.querySelector('#nc').value.trim().toLowerCase();
      if (!name) return toast('이름을 입력해 주세요.');
      if (!/^[a-z0-9]{4,12}$/.test(code)) return toast('코드는 영문 소문자·숫자 4~12자예요.');
      e.target.disabled = true;
      try { await be.createStudent(name, code); S.students = await be.listStudents(); toast(`${name} 추가 완료`); renderTeacher(); }
      catch (ex) { toast(errMsg(ex)); e.target.disabled = false; }
    };
    $app.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
      const st = S.students.find(x => x.id === b.dataset.rm);
      if (!await confirmBox(`${st.name} 학생과 모든 인증 사진을 삭제할까요? 되돌릴 수 없어요.`, '삭제')) return;
      try { await be.deleteStudent(st.id); await loadTeacher(); toast('삭제했어요.'); renderTeacher(); }
      catch (ex) { toast(errMsg(ex)); }
    });
    const cc = $app.querySelector('#copycodes');
    if (cc) cc.onclick = async () => {
      const text = S.students.map(x => `${x.name}: ${x.code}`).join('\n') + `\n\n접속 주소: ${location.href.split('#')[0]}`;
      try { await navigator.clipboard.writeText(text); toast('복사했어요.'); }
      catch (e) { openModal(`<h3>코드 목록</h3><textarea rows="9" readonly>${esc(text)}</textarea>`); }
    };
    const rd = $app.querySelector('#resetdemo');
    if (rd) rd.onclick = async () => { if (await confirmBox('체험 데이터를 처음 상태로 되돌릴까요?', '되돌리기')) { be.resetDemo(); S.me = null; renderLogin(); } };
  }

  async function refreshTeacher(show) {
    try { await loadTeacher(); renderTeacher(); if (show) toast('새로 불러왔어요.'); }
    catch (e) { toast(errMsg(e)); }
  }

  async function openDayModal(sid, day) {
    const st = S.students.find(x => x.id === sid);
    const list = S.subs.filter(x => x.student_id === sid && x.day === day).sort((a, b) => a.created_at > b.created_at ? 1 : -1);
    if (!list.length) return toast(`${st.name} · ${dayLabel(day)} 인증 없음`);
    const urls = await be.photoUrls(list.map(x => x.path)).catch(() => ({}));
    const STAMPS = ['⭐', '👍', '💯'];
    openModal(`<h3>${esc(st.name)} · ${dayLabel(day)}</h3>` + list.map(x => `
      <div class="photo-view" data-id="${x.id}"><img src="${esc(urls[x.path] || '')}" alt="인증 사진">
        <div class="small">${x.submitted_on > x.day ? `${dayLabel(x.submitted_on)}에 보충 인증` : '제때 인증'}</div>
        <div class="stamps">${STAMPS.map(s => `<button data-stamp="${s}" class="${x.stamp === s ? 'on' : ''}">${s}</button>`).join('')}</div>
        <textarea rows="2" placeholder="코멘트 (선택)" maxlength="200">${esc(x.comment || '')}</textarea>
        <button class="btn sm" data-save style="margin-top:6px">저장</button>
      </div>`).join(''), m => {
      m.querySelectorAll('.photo-view').forEach(pv => {
        const sub = list.find(x => x.id === pv.dataset.id);
        let stamp = sub.stamp || null;
        pv.querySelectorAll('[data-stamp]').forEach(b => b.onclick = () => { stamp = stamp === b.dataset.stamp ? null : b.dataset.stamp; pv.querySelectorAll('[data-stamp]').forEach(o => o.classList.toggle('on', o.dataset.stamp === stamp)); });
        pv.querySelector('[data-save]').onclick = async () => {
          const comment = pv.querySelector('textarea').value.trim() || null;
          try { await be.reviewSubmission(sub.id, { comment, stamp, seen: true }); Object.assign(sub, { comment, stamp, seen: true }); toast('저장했어요.'); }
          catch (e) { toast(errMsg(e)); }
        };
      });
    });
    // 열어 본 사진은 '확인함' 처리
    const unseen = list.filter(x => !x.seen);
    if (unseen.length) {
      try { for (const x of unseen) { await be.reviewSubmission(x.id, { seen: true }); x.seen = true; } renderTeacher(); }
      catch (e) { /* 표시만 못 바꿈 */ }
    }
  }

  // 선생님 화면은 1.5분마다 새로 불러오기
  setInterval(() => {
    if (S.me && S.me.role === 'teacher' && !document.hidden && !anyModal()) refreshTeacher(false);
  }, 90000);

  // ---------- 시작 ----------
  (async function boot() {
    try { S.me = await be.init(); } catch (e) { S.me = null; }
    route();
  })();
})();
