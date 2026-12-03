(function () {
  const { campus, buildings, others = [], othersNo = {}, nodes, edges, floors, center } = window.CAMPUS;
  // 언어: t(키) = 화면 글자, tr(한국어 이름) = 데이터 이름 번역 (i18n.js). i18n.js가 없으면 한국어 그대로
  const I18N = window.I18N || { lang: 'ko', t: (k) => k, tr: (s) => s, setLang() {}, applyStatic() {} };
  const t = (...a) => I18N.t(...a), tr = (s) => I18N.tr(s);
  // 건물·장소 이름을 지금 언어로 바꿔 넣음 (nameKo에 원래 한국어 보관). 그래서 나머지 코드는 .name을 그대로 씀
  buildings.forEach((b) => { b.nameKo = b.nameKo || b.name; });
  const floorLabel = (L) => t('floor', L);
  function applyLangNames() {
    buildings.forEach((b) => { b.name = tr(b.nameKo); });
    Object.values(nodes).forEach((n) => {
      if (n.nameKo == null) n.nameKo = n.name;
      if (n.id === 'gps') { n.name = t('gpsName'); return; }
      if (I18N.lang === 'ko' || n.label == null) { n.name = n.nameKo; return; }
      if (n.level === 'out') { n.name = tr(n.label); return; }
      const [bid, L] = n.level.split(':');
      n.name = `${placePrefix(bid, L)} ${tr(n.label)}`;
    });
  }
  const bName = (id) => buildings.find((b) => b.id === id).name;
  const placePrefix = (bid, L) => t('placePrefix', bName(bid), bid, L); // "법학관(303관) B1층" / "Law Building (303) B1"
  applyLangNames();
  const $ = (id) => document.getElementById(id);
  // 관리용 기능(공사 구간 편집, 좌표 확인)은 주소 끝에 ?admin 이 있을 때만 보임
  if (/[?&]admin\b/.test(location.search)) document.body.classList.add('admin');
  const isPhone = () => matchMedia('(max-width: 760px)').matches;

  // ---------------- 사용자 상태별 경로 규칙 ----------------
  // cost 함수가 Infinity를 돌려주면 그 길은 쓰지 않습니다.
  const PROFILES = {
    shortest: { cost: (e) => e.time },
    nostairs: { cost: (e) => (e.type === 'stairs' ? Infinity : e.time * (e.steep ? 1.5 : 1)) },
    easy: { cost: (e) => e.time * (e.type === 'stairs' ? 4 : e.steep ? 2.5 : 1) + (e.type === 'elevator' ? 15 : 0) },
    rain: { cost: (e) => e.time * (e.outdoor ? 3 : 1) },
  };
  // 이름·설명은 언어에 따라 (i18n.js의 p_키, pd_키)
  Object.entries(PROFILES).forEach(([k, p]) => {
    Object.defineProperty(p, 'label', { get: () => t('p_' + k) });
    Object.defineProperty(p, 'desc', { get: () => t('pd_' + k) });
  });
  let profile = 'shortest';
  const BCOLOR = { '203': '#3e8ef7', '303': '#3e8ef7', '310': '#3e8ef7' }; // 경로 건물 색 (지도·단면도): 모두 파랑으로 통일

  // ---------------- 층 이름 ----------------
  const levelLabel = (lv) => {
    if (lv === 'out') return t('outdoors');
    const [b, L] = lv.split(':');
    return t('levelLabel', b, L);
  };

  // ---------------- 길 연결표 ----------------
  const adj = {};
  Object.keys(nodes).forEach((id) => (adj[id] = []));
  edges.forEach((e) => { adj[e.a].push({ to: e.b, e }); adj[e.b].push({ to: e.a, e }); });

  // ---------------- 최적 경로 계산 (다익스트라) ----------------
  function findRoute(from, to, costFn, ignoreCons) { // ignoreCons: 공사 구간도 쓸 수 있다고 치고 계산 (공사 때문에 돌아갔는지 확인용)
    const dist = {}, prev = {}, done = new Set();
    Object.keys(nodes).forEach((id) => (dist[id] = Infinity));
    dist[from] = 0;
    while (true) {
      let u = null;
      for (const id in dist) if (!done.has(id) && dist[id] < Infinity && (u === null || dist[id] < dist[u])) u = id;
      if (u === null || u === to) break;
      done.add(u);
      for (const { to: v, e } of adj[u]) {
        if (e.construction && !ignoreCons) continue; // 공사중인 길은 항상 제외
        const c = costFn(e);
        if (c === Infinity) continue;
        if (dist[u] + c < dist[v]) { dist[v] = dist[u] + c; prev[v] = { from: u, e }; }
      }
    }
    if (dist[to] === Infinity) return null;
    const path = [to], used = [];
    let cur = to;
    while (cur !== from) { used.unshift(prev[cur].e); cur = prev[cur].from; path.unshift(cur); }
    return { path, edges: used, time: used.reduce((s, e) => s + e.time, 0) };
  }

  // ---------------- 경로를 안내 문장으로 ----------------
  const fmt = (s) => (s < 60 ? t('sec', Math.max(1, Math.round(s))) : t('min', Math.round(s / 60)));
  const about = (s) => t('about', fmt(s));
  function buildSteps(route) {
    const steps = [];
    const { path, edges: es } = route;
    let i = 0;
    while (i < es.length) {
      const e = es[i], A = nodes[path[i]];
      if (e.type === 'elevator' || (e.type === 'stairs' && A.level !== 'out')) {
        let j = i; while (j + 1 < es.length && es[j + 1].type === e.type) j++;
        const B = nodes[path[j + 1]];
        const dt = es.slice(i, j + 1).reduce((s, x) => s + x.time, 0);
        const fa = floorLabel(A.level.split(':')[1]), fb = floorLabel(B.level.split(':')[1]);
        steps.push({ i0: i, hint: t(e.type === 'elevator' ? 'hintEv' : 'hintSt'), icon: e.type === 'elevator' ? '🛗' : '🪜', text: t(e.type === 'elevator' ? 'byElevator' : 'byStairs', fa, fb), meta: `${levelLabel(B.level)} · ${about(dt)}`, level: B.level, nodes: path.slice(i, j + 2) });
        i = j + 1;
      } else if (e.type === 'door') {
        const B = nodes[path[i + 1]];
        const goingIn = B.level !== 'out';
        const doorNode = goingIn ? B : A;
        steps.push({ i0: i, hint: t('hintDoor'), icon: '🚪', text: t(goingIn ? 'enter' : 'exit', doorNode.name), meta: '', level: B.level, nodes: [path[i], path[i + 1]] });
        i++;
      } else {
        let j = i;
        while (j + 1 < es.length && !['elevator', 'door'].includes(es[j + 1].type) && !(es[j + 1].type === 'stairs' && nodes[path[j + 1]].level !== 'out')) j++;
        const seg = es.slice(i, j + 1), B = nodes[path[j + 1]];
        const dt = seg.reduce((s, x) => s + x.time, 0);
        const notes = [];
        if (seg.some((x) => x.type === 'stairs')) notes.push(t('hasStairs'));
        if (seg.some((x) => x.steep)) notes.push(t('hasSlope'));
        steps.push({ i0: i, hint: t(A.level === 'out' ? 'hintOut' : 'hintIn'), icon: A.level === 'out' ? '🚶' : '➡️', text: t('walkTo', B.name), meta: `${levelLabel(A.level)} · ${about(dt)}${notes.length ? ' · ' + notes.join(', ') : ''}`, level: A.level, nodes: path.slice(i, j + 2) });
        i = j + 1;
      }
    }
    return steps;
  }

  // ---------------- 화면: 출발/도착 선택 ----------------
  const places = Object.values(nodes).filter((n) => n.place);
  function fillSelect(sel, defId) {
    const groups = {};
    places.forEach((n) => { const id = n.level.split(':')[0]; const g = n.level === 'out' ? t('outdoors') : t('groupBuilding', bName(id), id); (groups[g] = groups[g] || []).push(n); });
    const gps = sel.querySelector('option[value="gps"]') ? `<option value="gps">📍 ${t('gpsName')}</option>` : ''; // GPS가 켜져 있으면 유지
    sel.innerHTML = gps + Object.entries(groups).map(([g, ns]) => `<optgroup label="${g}">${ns.map((n) => `<option value="${n.id}">${n.name}</option>`).join('')}</optgroup>`).join('');
    sel.value = defId;
  }
  fillSelect($('from'), 'pond');
  fillSelect($('to'), '310:1:H');

  // ---------------- 장소 검색 (출발·도착 입력칸) ----------------
  // 이름 일부("식당", "B413", "303관"), 초성("ㅊㄹㅇㅁ"), 비슷한 말("학식"→식당)로 찾기.
  // 고른 장소는 숨겨진 select(#from, #to)에 저장 → 나머지 코드는 select 값을 그대로 씀
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  const cho = (s) => [...s].map((c) => { const k = c.charCodeAt(0) - 0xac00; return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : c; }).join('');
  const norm = (s) => String(s).toLowerCase().replace(/[\s()]/g, '');
  const ALIAS = {
    학식: '식당', 밥: '식당', 밥집: '식당', 카페: '카페', 커피: '카페', 편의점: '편의시설', 우체국: '우편', 공연장: '공연', 연못: '청룡연못', 도서관: '도서관',
    // 영어로 찾을 때
    food: 'cafeteria', lunch: 'cafeteria', restaurant: 'cafeteria', canteen: 'cafeteria', coffee: 'cafe', mail: 'post', pond: 'cheongnyong', theater: 'theater', parking: 'parking',
  };
  const placeIds = () => [...$('from').options].map((o) => o.value); // GPS가 켜지면 'gps'도 포함됨
  function searchPlaces(q) {
    let k = norm(q);
    if (ALIAS[k]) k = norm(ALIAS[k]);
    const ids = placeIds();
    if (!k) return ids.map((id) => ({ id, s: 0 }));
    const onlyCho = /^[ㄱ-ㅎ]+$/.test(k);
    return ids.map((id) => {
      // 지금 언어 이름과 한국어 이름 둘 다에서 찾음 (영어 화면에서 "법학관", 한국어 화면에서 "law"도 찾아짐)
      const n = norm(nodes[id].name), ko = norm(nodes[id].nameKo || nodes[id].name);
      const en = I18N.lang === 'ko' && nodes[id].label != null ? norm(I18N.TERMS ? (I18N.TERMS[nodes[id].label] || '') : '') : '';
      if (n.startsWith(k) || ko.startsWith(k)) return { id, s: 0 };
      if (n.includes(k) || ko.includes(k) || (en && en.includes(k))) return { id, s: 1 };
      if (onlyCho && cho(ko).includes(k)) return { id, s: 2 };
      return null;
    }).filter(Boolean).sort((a, b) => a.s - b.s);
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const groupOf = (id) => (nodes[id].level === 'out' ? t('outside') : t('sugGroup', bName(nodes[id].level.split(':')[0]), nodes[id].level.split(':')[1]));
  // 이름 표시: 앞의 "법학관(303관) B1층" 부분은 작은 글씨로 따로 보여 주고, 찾은 글자는 노란색
  function sugLabel(id, q) {
    const full = nodes[id].name, lv = nodes[id].level;
    let main = full;
    if (lv !== 'out') { const pre = placePrefix(lv.split(':')[0], lv.split(':')[1]) + ' '; if (full.startsWith(pre)) main = full.slice(pre.length); }
    let html = esc(main);
    const k = q.trim();
    if (k) { const i = main.toLowerCase().indexOf(k.toLowerCase()); if (i >= 0) html = esc(main.slice(0, i)) + '<mark>' + esc(main.slice(i, i + k.length)) + '</mark>' + esc(main.slice(i + k.length)); }
    return `${html}<small>${esc(groupOf(id))}</small>`;
  }
  function setPlace(which, id) { // which: 'from' | 'to'
    $(which).value = id;
    $(which + 'Q').value = nodes[id] ? nodes[id].name : '';
  }
  function bindSearch(which) {
    const inp = $(which + 'Q'), box = $(which + 'Sug');
    let list = [], act = -1;
    const close = () => { box.hidden = true; act = -1; };
    const render = () => {
      list = searchPlaces(inp.value).slice(0, 30).map((r) => r.id);
      box.innerHTML = list.length ? list.map((id, i) => `<button type="button" role="option" data-id="${id}" class="${i === act ? 'act' : ''}">${sugLabel(id, inp.value)}</button>`).join('')
        : `<div class="none">${t('noPlace')}</div>`;
      box.hidden = false;
    };
    // 목록 높이를 "입력칸 아래 ~ 키보드 위" 보이는 공간에 맞춤 (휴대폰 키보드가 목록을 가리지 않게)
    const fit = () => {
      if (box.hidden) return;
      const vv = window.visualViewport;
      const bottom = vv ? vv.offsetTop + vv.height : innerHeight;
      box.style.maxHeight = Math.max(110, Math.min(300, bottom - inp.getBoundingClientRect().bottom - 12)) + 'px';
    };
    if (window.visualViewport) { visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit); }
    inp.addEventListener('focus', () => {
      inp.select();
      // 처음엔 전체 목록 (지금 고른 장소 이름이 들어 있으면 그걸로 거르지 않음)
      list = placeIds(); act = -1;
      box.innerHTML = list.map((id) => `<button type="button" role="option" data-id="${id}">${sugLabel(id, '')}</button>`).join('');
      box.hidden = false;
      fit();
      if (isPhone()) {
        // 휴대폰: 패널을 높게 올리고, 입력칸을 패널 맨 위로 스크롤 → 목록이 입력칸 바로 아래, 키보드 위에 보이게
        if (sheetState !== 'full') setSheet('full');
        document.body.classList.add('typing'); // 패널 아래에 여유 공간을 만들어 입력칸을 위로 올릴 수 있게
        const lift = () => {
          const s = $('sheet');
          s.scrollTop += inp.getBoundingClientRect().top - s.getBoundingClientRect().top - 54;
          fit();
        };
        lift(); setTimeout(lift, 320); setTimeout(lift, 700); // 패널이 올라가고 키보드가 뜬 뒤에도 한 번 더
      }
    });
    // 글자 입력마다 목록 갱신. 일부 휴대폰 한글 키보드는 'input'이 늦게 와서 keyup·조합 중에도 갱신
    const onType = () => { act = -1; render(); fit(); };
    inp.addEventListener('input', onType);
    inp.addEventListener('compositionupdate', () => setTimeout(onType, 0));
    inp.addEventListener('keyup', (ev) => { if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(ev.key)) onType(); });
    inp.addEventListener('keydown', (ev) => {
      if (box.hidden || ev.isComposing) return; // 한글 조합 중 Enter는 무시
      if (box.hidden) return;
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        act = Math.max(0, Math.min(list.length - 1, act + (ev.key === 'ArrowDown' ? 1 : -1)));
        [...box.querySelectorAll('button')].forEach((b, i) => b.classList.toggle('act', i === act));
        const b = box.querySelectorAll('button')[act]; if (b) b.scrollIntoView({ block: 'nearest' });
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        const id = list[act >= 0 ? act : 0];
        if (id) { setPlace(which, id); close(); inp.blur(); }
      } else if (ev.key === 'Escape') { close(); inp.blur(); }
    });
    // 목록을 누를 때 입력칸이 먼저 blur 되어 목록이 사라지지 않도록 mousedown에서 막음
    box.addEventListener('mousedown', (ev) => ev.preventDefault());
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      setPlace(which, b.dataset.id); close(); inp.blur();
    });
    inp.addEventListener('blur', () => {
      setTimeout(close, 150); setPlace(which, $(which).value);
      setTimeout(() => { if (!document.activeElement || !document.activeElement.matches('.combo input')) document.body.classList.remove('typing'); }, 200);
    }); // 고르지 않고 나가면 원래 장소로
  }
  bindSearch('from'); bindSearch('to');
  setPlace('from', $('from').value); setPlace('to', $('to').value);

  $('swapBtn').onclick = () => { const f = $('from').value; setPlace('from', $('to').value); setPlace('to', f); };

  // 사용자 상태: 설정 화면에는 큰 버튼, 경로 안내 화면에는 작은 칩(바로 바꿔서 다시 찾기)
  function renderProfiles() {
    $('profiles').innerHTML = Object.entries(PROFILES).map(([k, p]) => `<button data-k="${k}" class="${k === profile ? 'on' : ''}"><b>${p.label}</b><span>${p.desc}</span></button>`).join('');
    $('profileChips').innerHTML = Object.entries(PROFILES).map(([k, p]) => `<button data-k="${k}" class="${k === profile ? 'on' : ''}">${p.label}</button>`).join('');
  }
  const pickProfile = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    profile = b.dataset.k;
    renderProfiles();
    if (!$('routeView').hidden) run();
  };
  $('profiles').onclick = pickProfile;
  $('profileChips').onclick = pickProfile;
  renderProfiles();

  // 화면 전환: 'plan' = 출발·도착 설정, 'route' = 경로 안내, 'guide' = 한 단계씩 안내
  let curView = 'plan';
  function showView(v) {
    $('planView').hidden = v !== 'plan';
    $('routeView').hidden = v !== 'route';
    $('guideView').hidden = v !== 'guide';
    curView = v;
    $('sheetTitle').textContent = t({ plan: 'sheetPlan', route: 'sheetRoute', guide: 'sheetGuide' }[v]);
    document.body.classList.toggle('guiding', v === 'guide');
    $('sheet').scrollTop = 0;
  }
  $('editBtn').onclick = () => showView('plan');
  $('routeText').onclick = () => showView('plan');

  // ---------------- 화면: 맨 윗줄 = 경로가 지나가는 층 (경로가 있을 때만) ----------------
  // 예: 바깥 › 303관 B1층 › 303관 6층 › 바깥 › 310관 1층. 지금 보는 구간은 진하게, 누르면 그 층으로
  // 건물 안 다른 층은 평면도 오른쪽 층 버튼(renderFloorUI)으로 봄
  let shownLevel = 'out', current = null, activeStep = -1, chipSeg = -1;
  function routeSegs() { // 경로를 같은 층끼리 묶은 구간 [{ lv, i0, i1 }] (i0~i1 = 경로 점 번호)
    const segs = [];
    current.route.path.forEach((id, i) => { const lv = nodes[id].level, s = segs[segs.length - 1]; if (s && s.lv === lv) s.i1 = i; else segs.push({ lv, i0: i, i1: i }); });
    return segs;
  }
  function activeSegIdx(segs) {
    if (activeStep >= 0) { // 단계를 보고 있으면 그 단계가 있는 구간
      const st = current.steps[activeStep], k = st.nodes.findIndex((id) => nodes[id].level === st.level);
      const p = st.i0 + Math.max(0, k), i = segs.findIndex((s) => p >= s.i0 && p <= s.i1);
      if (i >= 0) return i;
    }
    if (chipSeg >= 0 && segs[chipSeg] && segs[chipSeg].lv === shownLevel) return chipSeg; // 방금 누른 칸
    return segs.findIndex((s) => s.lv === shownLevel);
  }
  function renderTabs() {
    const bar = $('tabs'), wasHidden = bar.hidden;
    bar.hidden = !current;
    if (wasHidden !== bar.hidden) map.invalidateSize(); // 줄이 생기거나 없어지면 지도 크기 다시 계산
    renderFloorUI();
    if (!current) { bar.innerHTML = ''; return; }
    const segs = routeSegs(), on = activeSegIdx(segs);
    bar.innerHTML = segs.map((s, i) => (i ? '<span class="arrow">›</span>' : '') +
      `<button data-seg="${i}" data-lv="${s.lv}" class="${i === on ? 'on' : ''}">${s.lv === 'out' ? '🚶 ' + t('outside') : levelLabel(s.lv)}</button>`).join('');
  }
  $('tabs').onclick = (ev) => { const b = ev.target.closest('button'); if (b) { chipSeg = +b.dataset.seg; show(b.dataset.lv); } };

  // ---------------- 평면도를 볼 때: 왼쪽 위 "← 지도", 오른쪽 그 건물 층 버튼 (경로가 지나가는 층은 점) ----------------
  // 건물마다 출입구가 있는 층 (data.js에서 종류가 D인 점) → 위층부터 순서대로
  const doorFloors = (bid) => buildings.find((x) => x.id === bid).levels.filter((L) => Object.values(nodes).some((n) => n.kind === 'door' && n.level === `${bid}:${L}`));
  function renderFloorUI() {
    const inFloor = shownLevel !== 'out';
    $('floorBack').hidden = !inFloor; $('floorPicker').hidden = !inFloor; $('doorCard').hidden = !inFloor;
    if (!inFloor) return;
    const [bid] = shownLevel.split(':'), b = buildings.find((x) => x.id === bid);
    const used = new Set(current ? current.route.path.map((id) => nodes[id].level) : []);
    const doors = doorFloors(bid);
    $('floorPicker').innerHTML = `<div class="fp-b">${t('bldg', bid)}</div>` + b.levels.map((L) => {
      const lv = `${bid}:${L}`, hasDoor = doors.includes(L);
      return `<button type="button" data-lv="${lv}" class="${lv === shownLevel ? 'on' : ''} ${used.has(lv) ? 'used' : ''}" aria-label="${floorLabel(L)}${hasDoor ? ' · ' + t('doorShort') : ''}">${L}${hasDoor ? '<i class="door">🚪</i>' : ''}</button>`;
    }).join('');
    // 한 구석(왼쪽 아래) 출입구 안내: "🚪 이 건물 출입구  [B1층] [6층]" — 누르면 그 층으로
    $('doorCard').innerHTML = `<b>${t('doorTitle')}</b>` + (doors.length
      ? doors.map((L) => `<button type="button" data-lv="${bid}:${L}" class="${`${bid}:${L}` === shownLevel ? 'on' : ''}">${floorLabel(L)}</button>`).join('')
      : `<span>${t('doorNone')}</span>`);
  }
  $('floorPicker').onclick = (ev) => { const b = ev.target.closest('button'); if (b) { chipSeg = -1; show(b.dataset.lv); } };
  $('doorCard').onclick = (ev) => { const b = ev.target.closest('button'); if (b) { chipSeg = -1; show(b.dataset.lv); } };
  $('floorBack').onclick = () => { chipSeg = -1; show('out'); };

  // ---------------- 외부 지도 (Leaflet) ----------------
  // 캠퍼스 밖으로 너무 멀리 나가지 않도록 범위 제한
  const campusBounds = L.latLngBounds(campus);
  // rotate: 지도 돌리기 (leaflet-rotate는 "돌린 지도 그리기"에만 씀. 컴퓨터는 Shift + 끌기).
  // 두 손가락 확대·회전은 플러그인 것이 손가락 사이가 아니라 화면 가운데를 기준으로 돌고 손을 뗄 때 튀어서,
  // 아래 twoFinger에서 직접 처리. 플러그인 기본 나침반 버튼도 헷갈려서 끄고 northCtl을 씀
  const map = L.map('map', {
    zoomControl: true, minZoom: 16, maxBounds: campusBounds.pad(0.6), maxBoundsViscosity: 0.8, zoomSnap: 0,
    rotate: true, touchRotate: false, touchZoom: false, shiftKeyRotate: false, boxZoom: false, bearing: 0, rotateControl: false,
  }).setView(center, 18);
  ['touchZoom', 'touchRotate', 'touchGestures', 'shiftKeyRotate', 'boxZoom'].forEach((h) => { if (map[h]) map[h].disable(); });
  // 컴퓨터: Shift를 누른 채 지도를 좌우로 끌면 회전 (Leaflet 기본 "Shift + 끌기 = 사각형 확대"는 끔)
  map.getContainer().addEventListener('mousedown', (ev) => {
    if (!ev.shiftKey || ev.button !== 0) return;
    ev.preventDefault(); ev.stopPropagation(); // Leaflet 끌기(이동)가 시작되지 않게
    const x0 = ev.clientX, b0 = map.getBearing();
    map.dragging.disable();
    const mvH = (e) => map.setBearing(b0 + (e.clientX - x0) * 0.4);
    const upH = () => { removeEventListener('mousemove', mvH); removeEventListener('mouseup', upH); map.dragging.enable(); };
    addEventListener('mousemove', mvH); addEventListener('mouseup', upH);
  }, true);
  // 두 손가락: 처음 손가락 사이에 있던 지점이 계속 손가락 사이에 오도록 확대·회전 (회전은 15도 넘게 비틀어야 시작 → 확대만 하려다 돌아가지 않게)
  (function twoFinger() {
    const el = map.getContainer();
    el.style.touchAction = 'none'; // 브라우저 자체 확대(페이지 확대) 막기
    let g = null, last = null, raf = 0;
    const info = (t) => {
      const r = el.getBoundingClientRect(), a = t[0], b = t[1];
      return {
        mid: L.point((a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top),
        d: Math.max(Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY), 1),
        ang: (Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) * 180) / Math.PI,
      };
    };
    const apply = () => {
      raf = 0;
      if (!g || !last) return;
      let da = last.ang - g.a0; da = ((da + 540) % 360) - 180;
      if (!g.rot && Math.abs(da) > 15) { g.rot = true; g.a0 = last.ang; da = 0; } // 여기서부터 회전 시작 (튀지 않게 기준 다시 잡음)
      const b = g.rot ? g.b0 + da : map.getBearing();
      if (g.rot) map.setBearing(b);
      const z = Math.max(map.getMinZoom(), Math.min(20, g.z0 + Math.log2(last.d / g.d0)));
      // 처음 지점(anchor)이 손가락 사이(mid)에 오는 지도 가운데를 계산해서 한 번에 옮김 (휴대폰에서 덜 버벅이게)
      // 화면에서 가운데→손가락 사이 거리(v)를 지도 회전만큼 되돌려 원래 지도 좌표로 바꿈
      const v = last.mid.subtract(map.getSize().divideBy(2)), r = (-b * Math.PI) / 180;
      const pa = map.project(g.anchor, z);
      // 손가락이 닿아 있는 동안은 Leaflet 기본 두 손가락 확대와 같은 가벼운 이동(_move, 선은 늘려 보이기만)만 하고,
      // 손을 떼면 한 번 제대로 다시 그림(finish). 매번 다시 그리면 휴대폰에서 버벅임
      map._move(map.unproject(pa.subtract(L.point(v.x * Math.cos(r) - v.y * Math.sin(r), v.x * Math.sin(r) + v.y * Math.cos(r))), z), z, { pinch: true, round: false });
    };
    const finish = () => map._resetView(map.getCenter(), map.getZoom()); // 다시 그리기 + moveend/zoomend 알림
    el.addEventListener('touchstart', (ev) => {
      if (ev.touches.length !== 2) { g = null; return; }
      ev.preventDefault();
      map.stop(); map.dragging.disable(); // 한 손가락 끌기는 멈춤 (관성으로 날아가지 않게)
      map._moveStart(true, false);
      last = info(ev.touches);
      g = { anchor: map.containerPointToLatLng(last.mid), d0: last.d, a0: last.ang, b0: map.getBearing(), z0: map.getZoom(), rot: false };
    }, { passive: false });
    el.addEventListener('touchmove', (ev) => {
      if (!g || ev.touches.length !== 2) return;
      ev.preventDefault();
      last = info(ev.touches);
      if (!raf) raf = requestAnimationFrame(apply);
    }, { passive: false });
    const end = (ev) => {
      if (g && ev.touches.length < 2) { if (raf) { cancelAnimationFrame(raf); apply(); } g = null; finish(); }
      if (ev.touches.length === 0 && !map.dragging.enabled()) map.dragging.enable();
    };
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  })();
  // 나침반 버튼: 지도가 돌아가 있을 때만 보임. 빨간 바늘이 북쪽, 누르면 북쪽이 다시 위로
  const northCtl = L.control({ position: 'topleft' });
  northCtl.onAdd = () => {
    const d = L.DomUtil.create('div', 'leaflet-bar north-ctl');
    d.innerHTML = `<a href="#" role="button" title="${t('northUp')}" aria-label="${t('northUp')}" data-i18n-title="northUp" data-i18n-aria="northUp"><svg viewBox="0 0 24 24" width="24" height="24"><path d="M12 2l5 10H7z" fill="#d92d20"/><path d="M12 22l5-10H7z" fill="#98a2b3"/></svg></a>`;
    L.DomEvent.disableClickPropagation(d);
    d.querySelector('a').onclick = (ev) => { ev.preventDefault(); map.setBearing(0); };
    return d;
  };
  northCtl.addTo(map);
  function syncNorth() {
    const d = northCtl.getContainer(), b = map.getBearing ? map.getBearing() : 0;
    const off = Math.abs(((b + 540) % 360) - 180) < 0.5;
    d.style.display = off ? 'none' : '';
    if (off) return;
    // 화면에서 북쪽이 어느 방향인지 직접 재서 바늘을 돌림
    const c = map.getSize().divideBy(2), a = map.containerPointToLatLng(c);
    const n = map.latLngToContainerPoint([a.lat + 0.001, a.lng]);
    d.querySelector('svg').style.transform = `rotate(${(Math.atan2(n.x - c.x, c.y - n.y) * 180) / Math.PI}deg)`;
  }
  map.on('rotate', syncNorth); syncNorth();
  // 지도 배경: OpenFreeMap(키 필요 없음) 벡터 지도를 부드러운 색으로 바꿔서 사용.
  // 불러오지 못하면 기존 OpenStreetMap 그림 지도로 대신함
  const osmFallback = () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);
  // 배경 지도 글자: 한국어면 name:ko, 영어면 name:en (없으면 원래 이름)
  const labelExpr = () => (I18N.lang === 'en' ? ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']] : ['coalesce', ['get', 'name:ko'], ['get', 'name']]);
  let glLayer = null; // 배경 지도 레이어 (언어를 바꾸면 글자를 다시 설정)
  function relabelBaseMap() {
    const g = glLayer && glLayer.getMaplibreMap && glLayer.getMaplibreMap();
    if (!g || !g.getStyle()) return;
    g.getStyle().layers.forEach((l) => { if (l.layout && l.layout['text-field']) g.setLayoutProperty(l.id, 'text-field', labelExpr()); });
  }
  function softStyle(style) {
    const DROP = ['natural_earth', 'building-3d', 'poi_r20', 'poi_r7', 'poi_r1', 'road_one_way_arrow', 'road_one_way_arrow_opposite'];
    style.layers = style.layers.filter((l) => !DROP.includes(l.id));
    const paint = (l, k, v) => { l.paint = l.paint || {}; l.paint[k] = v; };
    style.layers.forEach((l) => {
      const id = l.id;
      if (l.layout && l.layout['text-field']) l.layout['text-field'] = labelExpr(); // 지금 언어 이름 (한국어 / 영어)
      if (l.type === 'symbol') { paint(l, 'text-color', '#5f6672'); paint(l, 'text-halo-color', '#ffffff'); paint(l, 'text-halo-width', 1.6); }
      if (id === 'background') paint(l, 'background-color', '#f4f4f1');
      else if (/^(park|landcover_grass|landcover_wood|landuse_pitch)$/.test(id)) { paint(l, 'fill-color', '#d5ecc8'); paint(l, 'fill-opacity', 1); }
      else if (id === 'park_outline') paint(l, 'line-opacity', 0);
      else if (/^landuse_(school|hospital|residential|cemetery)$/.test(id)) { paint(l, 'fill-color', '#efeeea'); paint(l, 'fill-opacity', 1); }
      else if (id === 'water') paint(l, 'fill-color', '#a8d5f2');
      else if (l.type === 'line' && /^waterway/.test(id)) paint(l, 'line-color', '#a8d5f2');
      else if (id === 'building') { paint(l, 'fill-color', '#e6e3dd'); paint(l, 'fill-outline-color', '#d6d1c8'); }
      else if (l.type === 'line' && /casing/.test(id)) paint(l, 'line-color', /trunk_primary|motorway/.test(id) ? '#e8c873' : '#dcd8d0');
      else if (l.type === 'line' && /trunk_primary|motorway/.test(id)) paint(l, 'line-color', '#ffe7a3');
      else if (l.type === 'line' && /^(road|bridge|tunnel)_/.test(id) && !/rail/.test(id)) paint(l, 'line-color', '#ffffff');
    });
    // 건물 사이 길이 잘 보이도록
    // 1) 캠퍼스 땅은 살짝 어둡게 → 흰 길이 도드라짐
    style.layers.forEach((l) => { if (l.id === 'landuse_school') paint(l, 'fill-color', '#e7e4dc'); });
    // 2) 광장·보행 구역(면): 빗금 대신 밝은 흰색 + 테두리
    style.layers.forEach((l) => {
      if (l.id !== 'road_area_pattern') return;
      delete l.paint['fill-pattern'];
      paint(l, 'fill-color', '#fcfbf8'); paint(l, 'fill-outline-color', '#d3cdc2');
    });
    // 3) 보행로(선): 점선 대신 굵은 흰 선 + 회색 테두리
    const pathW = ['interpolate', ['exponential', 1.2], ['zoom'], 14, 1.2, 17, 3.5, 20, 11];
    const caseW = ['interpolate', ['exponential', 1.2], ['zoom'], 14, 2.4, 17, 6, 20, 16];
    for (let i = style.layers.length - 1; i >= 0; i--) {
      const l = style.layers[i];
      if (!['road_path_pedestrian', 'tunnel_path_pedestrian', 'bridge_path_pedestrian'].includes(l.id)) continue;
      delete l.paint['line-dasharray'];
      paint(l, 'line-color', '#ffffff'); paint(l, 'line-width', pathW);
      const c = JSON.parse(JSON.stringify(l));
      c.id = l.id + '_edge'; c.paint = { 'line-color': '#c9c2b6', 'line-width': caseW };
      style.layers.splice(i, 0, c); // 흰 선 바로 아래에 테두리
    }
    // 4) 차가 다니는 좁은 길(서비스 도로)도 조금 굵게
    style.layers.forEach((l) => {
      if (l.id === 'road_service_track') paint(l, 'line-width', ['interpolate', ['exponential', 1.2], ['zoom'], 15.5, 0, 16, 2.5, 20, 9]);
      if (l.id === 'road_service_track_casing') { paint(l, 'line-width', ['interpolate', ['exponential', 1.2], ['zoom'], 15, 1, 16, 4.5, 20, 13]); paint(l, 'line-color', '#c9c2b6'); }
    });
    return style;
  }
  // 배경 지도 연결(maplibre-gl-leaflet)을 "돌아가는 지도"에 맞게 고침
  // 원래는 화면 왼쪽 위 모서리 기준으로 위치를 잡아서 지도를 돌리면 배경과 건물·경로가 어긋남 →
  // 지도 가운데를 기준으로, 돌려도 모서리가 비지 않게 화면 대각선 크기의 정사각형으로 그림
  if (L.MaplibreGL) L.MaplibreGL.include({
    getSize() {
      const s = this._map.getSize(), d = Math.ceil(Math.hypot(s.x, s.y) * (1 + this.options.padding * 2));
      return L.point(d, d);
    },
    _topLeft() { return this._roundPoint(this._map.latLngToLayerPoint(this._map.getCenter()).subtract(this.getSize().divideBy(2))); },
    _initContainer() {
      const c = this._container = L.DomUtil.create('div', 'leaflet-gl-layer'), s = this.getSize();
      c.style.width = s.x + 'px'; c.style.height = s.y + 'px';
      L.DomUtil.setPosition(c, this._tl = this._topLeft());
    },
    _update() {
      if (!this._map || !this._glMap || this._animating) return; // 확대 애니메이션 중에는 _animateZoom이 맡음
      const s = this.getSize(), c = this._container, gl = this._glMap;
      L.DomUtil.setPosition(c, this._tl = this._topLeft());
      L.DomUtil.setTransform(gl._actualCanvas, null, 1);
      this._transformGL(gl);
      if (gl.transform.width !== s.x || gl.transform.height !== s.y) { c.style.width = s.x + 'px'; c.style.height = s.y + 'px'; gl.resize(); } else gl._update ? gl._update() : gl.update();
    },
    _pinchZoom() { this._update(); }, // 두 손가락 확대·회전 중에도 매번 위치를 맞춤
    _animateZoom(e) { // 버튼·휠 확대 애니메이션: 그림의 왼쪽 위 모서리가 새 확대에서 갈 자리로 늘려 옮김 (L.ImageOverlay와 같은 방식)
      this._animating = true;
      const tl = this._tl || this._topLeft(), nw = this._map.layerPointToLatLng(tl);
      L.DomUtil.setTransform(this._glMap._actualCanvas, this._map._latLngToNewLayerPoint(nw, e.zoom, e.center).subtract(tl), this._map.getZoomScale(e.zoom));
    },
    _zoomEnd() { this._animating = false; this._zooming = false; this._update(); },
    _transitionEnd() { L.Util.requestAnimFrame(() => this._zoomEnd()); },
    _resize() { this._update(); },
  });
  if (window.maplibregl && L.maplibreGL) {
    fetch('https://tiles.openfreemap.org/styles/liberty')
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((style) => L.maplibreGL({
        style: softStyle(style),
        padding: 0.05, // 대각선 크기 정사각형 + 약간의 여유 (위 getSize). 너무 크면 휴대폰이 무거움
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2), // 고해상도 휴대폰에서도 2배까지만
        attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> &copy; OpenStreetMap contributors',
      }).addTo(map))
      .then((layer) => { glLayer = layer; })
      .catch(osmFallback);
  } else osmFallback();
  // 중앙대 강조: 캠퍼스 바깥은 흐리게 덮고, 캠퍼스 경계는 진하게
  const world = [[-89, -179], [-89, 179], [89, 179], [89, -179]];
  L.polygon([world, campus], { stroke: false, fillColor: '#3a4256', fillOpacity: 0.3, interactive: false }).addTo(map);
  L.polygon(campus, { color: '#1f5bd8', weight: 3, fill: false, interactive: false }).addTo(map);
  window.CAU_MAP = map; // 점검용 (브라우저 개발자 도구에서 지도 이동·확대 확인)
  // 캠퍼스 이름표: 건물을 가리지 않도록 지도 위가 아니라 오른쪽 위 구석에 고정
  const campusTag = L.control({ position: 'topright' });
  campusTag.onAdd = () => {
    const d = L.DomUtil.create('div');
    d.innerHTML = `<div style="background:#1f5bd8;color:#fff;font-size:12.5px;font-weight:700;padding:4px 10px;border-radius:13px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.3)" data-i18n="campus">${t('campus')}</div>`;
    return d;
  };
  campusTag.addTo(map);

  // 건물: 그림자 + 옆면 + 지붕을 겹쳐 그려 입체처럼 보이게 (진짜 3D는 아님)
  const mix = (hex, to, k) => { // hex 색을 to(흰색 255 / 검은색 0) 쪽으로 k만큼 섞기
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return '#' + c.map((v) => Math.round(v + (to - v) * k).toString(16).padStart(2, '0')).join('');
  };
  // ring: 윤곽, floorsN: 층 수, col: 색, roofK: 지붕을 흰색 쪽으로 섞는 정도, holes: 안뜰 윤곽 목록. 지붕 다각형을 돌려줌
  // 지도를 돌려도 건물이 항상 "화면 위쪽"으로 솟아 보이도록, 화면 위·오른쪽이 실제로 어느 방향인지 계산
  // (값은 위도 1도 길이 기준. 경도 쪽은 k = cos(위도)로 나눠서 실제 거리를 맞춤)
  let V = { u: [1, 0], r: [0, 1], k: Math.cos((center[0] * Math.PI) / 180) };
  function viewVec() {
    const c = map.getSize().divideBy(2), a = map.containerPointToLatLng(c);
    const k = Math.cos((a.lat * Math.PI) / 180);
    const unit = (p) => { const dl = p.lat - a.lat, dn = (p.lng - a.lng) * k, len = Math.hypot(dl, dn) || 1; return [dl / len, dn / len]; };
    return { u: unit(map.containerPointToLatLng(c.subtract([0, 100]))), r: unit(map.containerPointToLatLng(c.add([100, 0]))), k };
  }
  const mv = (p, a, b) => [p[0] + a * V.u[0] + b * V.r[0], p[1] + (a * V.u[1] + b * V.r[1]) / V.k]; // 화면 위로 a, 오른쪽으로 b만큼
  const depth = (p) => p[0] * V.u[0] + p[1] * V.k * V.u[1]; // 클수록 화면 위쪽(먼 쪽)
  // 새로 만드는 판은 지도와 같이 돌아가는 판(rotatePane) 안에 넣어야 함 (leaflet-rotate). 없으면 기본 위치
  map.createPane('blocks', map._rotatePane).style.zIndex = 390; // 건물은 길·경로 선보다 아래 판에 (다시 그려도 경로를 덮지 않게)
  const blockLayer = L.layerGroup().addTo(map);
  function drawBlock(ring, floorsN, col, roofK, holes = []) {
    const up = 0.00003 + 0.0000035 * floorsN; // 지붕을 화면 위쪽으로 올린 만큼 = 높이 느낌 (붙어 있는 건물끼리 덜 겹치게 낮게)
    const o = { pane: 'blocks' };
    L.polygon(ring.map((p) => mv(p, -up * 0.3, up * 0.55)), { ...o, stroke: false, fillColor: '#000', fillOpacity: 0.09, interactive: false }).addTo(blockLayer);
    const sides = ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; return [p, q, mv(q, up, 0), mv(p, up, 0)]; })
      .sort((s1, s2) => (depth(s2[0]) + depth(s2[1])) - (depth(s1[0]) + depth(s1[1]))) // 먼 면(화면 위쪽)부터
      .map((sd) => L.polygon(sd, { ...o, interactive: false, weight: 0.6, fillOpacity: 0.95 }).addTo(blockLayer));
    const lift = (r) => r.map((p) => mv(p, up, 0));
    const roof = L.polygon([lift(ring), ...holes.map(lift)], { ...o, weight: 1.2, fillOpacity: 1 }).addTo(blockLayer);
    roof.sides = sides;
    tone(roof, col, roofK);
    return roof;
  }
  // 건물 색 바꾸기 (옆면·지붕)
  function tone(roof, col, roofK) {
    roof.sides.forEach((p) => p.setStyle({ color: mix(col, 0, 0.35), fillColor: mix(col, 0, 0.15) }));
    roof.setStyle({ color: mix(col, 0, 0.25), fillColor: mix(col, 255, roofK) });
  }
  const GRAY = '#8792a8';
  // 모든 건물을 북쪽(먼 쪽)부터 남쪽(가까운 쪽) 순서로 그려야 앞 건물이 뒤 건물을 자연스럽게 가림
  const blocks = [];
  // 그 밖의 캠퍼스 건물: 회색 계열, 이름은 가까이 확대했을 때만
  others.forEach(([name, n, ring, holes]) => blocks.push({
    ring, holes, n: n || 4, col: GRAY, roofK: 0.55,
    done: (roof) => {
      const guess = name.endsWith(' (추정)'), base = tr(name.replace(' (추정)', '')), no = othersNo[name];
      // "본관 (201관)" / "Main Building (201)", 추정이면 "체육관 (305관, 추정)" / "Gymnasium (305, est.)"
      let label = no ? t('groupBuilding', base, no) : base;
      if (guess) label = no ? label.replace(/\)$/, `, ${t('estimated')})`) : `${label} (${t('estimated')})`;
      if (name) roof.bindTooltip(label, { permanent: true, direction: 'center', className: 'bname' });
    },
  }));
  // 길찾기 건물 3개: 건물 색으로 진하게 (경로를 찾으면 지나가는 건물만 색, 나머지는 회색 → paintMain)
  const mainRoof = {};
  buildings.forEach((b) => blocks.push({
    ring: b.outline, holes: [], n: b.levels.length, col: BCOLOR[b.id] || '#5b6478', roofK: 0.45,
    done: (poly) => {
      mainRoof[b.id] = poly;
      poly.bindTooltip(t('groupBuilding', b.name, b.id), { permanent: true, direction: 'center', className: 'bmain' });
      poly.on('click', () => { if (!$('coordMode').checked && !$('consMode').checked) show(`${b.id}:${b.levels[0]}`); });
    },
  }));
  // 화면 아래쪽 끝이 먼(위쪽) 건물부터 그림. 지도를 돌리면 방향이 바뀌므로 다시 그림
  const nearEdge = (bk) => Math.min(...bk.ring.map(depth));
  let drawnBearing = null;
  function drawBlocks() {
    V = viewVec(); drawnBearing = map.getBearing ? map.getBearing() : 0;
    blockLayer.clearLayers();
    blocks.sort((a, b) => nearEdge(b) - nearEdge(a))
      .forEach((bk) => bk.done(drawBlock(bk.ring, bk.n, bk.col, bk.roofK, bk.holes)));
  }
  drawBlocks();
  let rotT = null;
  map.on('rotate', () => {
    clearTimeout(rotT);
    rotT = setTimeout(() => {
      const d = Math.abs(((map.getBearing() - drawnBearing + 540) % 360) - 180);
      if (d > 1) { drawBlocks(); paintMain(); }
    }, 120); // 돌리는 동안은 잠시 그대로, 멈추면 다시 그림
  });
  function paintMain() {
    const used = current ? new Set(current.route.path.map((id) => nodes[id].level.split(':')[0])) : null;
    buildings.forEach((b) => {
      const on = !used || used.has(b.id);
      tone(mainRoof[b.id], on ? BCOLOR[b.id] : GRAY, on ? 0.45 : 0.55);
      const tt = mainRoof[b.id].getTooltip();
      if (tt && tt.getElement()) tt.getElement().classList.toggle('dim', !on);
    });
  }
  // 축소하면 건물 이름을 숨김 (이름표가 지도를 덮지 않게)
  //  far: 그 밖의 건물 이름 숨김 / veryfar: 길찾기 건물 3개 이름까지 숨김 (많이 축소했을 때만)
  //  처음엔 휴대폰 18.5 / 17.7이었으나 "너무 일찍 사라진다"는 의견으로 늦춤
  const NAME_ZOOM = { far: [18, 18], veryfar: [16.6, 16.8] }; // [컴퓨터, 휴대폰]
  const syncNames = () => {
    const z = map.getZoom(), k = isPhone() ? 1 : 0;
    $('map').classList.toggle('far', z < NAME_ZOOM.far[k]);
    $('map').classList.toggle('veryfar', z < NAME_ZOOM.veryfar[k]);
  };
  map.on('zoom zoomend', syncNames); addEventListener('resize', syncNames); syncNames(); // 'zoom': 두 손가락 확대 중에도 바로 반영

  // 외부 길 (공사 상태가 바뀌면 다시 그림)
  const baseLayer = L.layerGroup().addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  map.createPane('hit', map._rotatePane).style.zIndex = 650; // 편집 모드에서 길을 누르기 쉽게 하는 투명한 굵은 선
  const hitLayer = L.layerGroup().addTo(map);
  // 출입구 아이콘: 이름표(650)보다 위. 아이콘(L.marker)은 회전을 직접 계산해서 놓으므로
  // 돌아가지 않는 판(norotatePane, 기본 마커·이름표가 있는 곳)에 둬야 함. 돌아가는 판에 두면 회전이 두 번 적용돼 자리를 벗어남
  map.createPane('doorPane', map._norotatePane || undefined).style.zIndex = 660;
  function drawBase() {
    baseLayer.clearLayers(); hitLayer.clearLayers();
    const editing = $('consMode').checked;
    edges.forEach((e) => {
      const A = nodes[e.a], B = nodes[e.b];
      if (e.gps || A.level !== 'out' || B.level !== 'out') return; // 현재 위치 연결선은 그리지 않음
      const ll = [[A.lat, A.lng], [B.lat, B.lng]];
      let style = { color: '#8b95a7', weight: 4, opacity: 0.8 };
      if (e.type === 'stairs') style = { color: '#8b95a7', weight: 4, dashArray: '4 6' };
      if (e.steep) style = { color: '#b07a3b', weight: 4 };
      if (e.construction) style = { color: '#e8770e', weight: 6, dashArray: '8 6' };
      const line = L.polyline(ll, style).addTo(baseLayer);
      if (e.note) line.bindTooltip(tr(e.note));
      if (e.construction && !e.noIcon) { // 공사 구간이 여러 조각이면 🚧는 몇 곳에만 (data.js noIcon)
        L.marker([(A.lat + B.lat) / 2, (A.lng + B.lng) / 2], {
          icon: L.divIcon({ html: '<div style="font-size:20px">🚧</div>', className: '', iconSize: [24, 24], iconAnchor: [12, 12] }),
        }).bindTooltip(t('consTip', tr(e.note || ''))).addTo(baseLayer);
      }
      if (editing) {
        const hit = L.polyline(ll, { pane: 'hit', color: '#e8770e', opacity: 0.12, weight: 22 }).addTo(hitLayer);
        hit.bindTooltip(e.construction ? `🚧 ${e.note} · 눌러서 공사 해제` : '눌러서 공사중으로 표시', { sticky: true });
        hit.on('click', (ev) => { L.DomEvent.stop(ev); toggleOutdoor(e); });
      }
    });
    Object.values(nodes).filter((n) => n.level === 'out' && n.id !== 'gps').forEach((n) => {
      L.circleMarker([n.lat, n.lng], { radius: 4, color: '#5b6478', fillColor: '#fff', fillOpacity: 1, weight: 2 }).bindTooltip(n.name).addTo(baseLayer);
    });
    // 출입구 아이콘 (건물 색 테두리)
    edges.filter((e) => e.type === 'door').forEach((e) => {
      const o = nodes[e.a].level === 'out' ? nodes[e.a] : nodes[e.b], d = o === nodes[e.a] ? nodes[e.b] : nodes[e.a];
      const col = BCOLOR[d.level.split(':')[0]] || '#5b6478';
      L.marker([o.lat, o.lng], {
        pane: 'doorPane', // 건물 이름표보다 위에 (출입구가 건물 가장자리 가운데면 이름표에 가려짐)
        icon: L.divIcon({ className: '', iconSize: [22, 22], iconAnchor: [11, 11], html: `<div style="width:22px;height:22px;border-radius:50%;background:#fff;border:2px solid ${col};display:flex;align-items:center;justify-content:center;font-size:12px;box-shadow:0 1px 3px rgba(0,0,0,.3)">🚪</div>` }),
      }).bindTooltip(d.name).addTo(baseLayer);
    });
  }
  function drawRouteOnMap() {
    routeLayer.clearLayers();
    paintMain();
    if (!current) return;
    const { route } = current;
    for (let i = 0; i < route.edges.length; i++) {
      const A = nodes[route.path[i]], B = nodes[route.path[i + 1]];
      if (A.level === 'out' && B.level === 'out') {
        const hi = activeStep >= 0 && current.steps[activeStep].nodes.includes(A.id) && current.steps[activeStep].nodes.includes(B.id);
        L.polyline([[A.lat, A.lng], [B.lat, B.lng]], { color: '#1f5bd8', weight: hi ? 9 : 7, opacity: hi ? 1 : activeStep >= 0 ? 0.35 : 0.85 }).addTo(routeLayer);
      }
    }
    // 한 단계씩 안내: 이번 단계 시작 지점에 "지금 여기" 표시
    const here = guideHere();
    if (here && here.level === 'out') L.marker([here.lat, here.lng], { icon: L.divIcon({ className: '', iconSize: [22, 22], iconAnchor: [11, 11], html: '<div class="here-dot"></div>' }), zIndexOffset: 1000 }).addTo(routeLayer);
    const S = nodes[route.path[0]], E = nodes[route.path[route.path.length - 1]];
    if (S.level === 'out') L.marker([S.lat, S.lng], { icon: pin(t('start'), '#12b76a') }).addTo(routeLayer);
    if (E.level === 'out') L.marker([E.lat, E.lng], { icon: pin(t('end'), '#d92d20') }).addTo(routeLayer);
    // 출입구 아이콘은 drawBase에서 항상 그림
  }
  function pin(text, color) {
    return L.divIcon({ className: '', iconSize: [44, 24], iconAnchor: [22, 30], html: `<div style="background:${color};color:#fff;font-size:12px;font-weight:700;padding:3px 8px;border-radius:12px;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,.3)">${text}</div>` });
  }

  // 좌표 확인 모드
  map.on('click', (ev) => {
    if (!$('coordMode').checked) return;
    const t = `${ev.latlng.lat.toFixed(6)}, ${ev.latlng.lng.toFixed(6)}`;
    L.popup().setLatLng(ev.latlng).setContent(`<b>${t}</b><br><small>이 숫자를 복사해서 알려주세요</small>`).openOn(map);
  });

  // ---------------- 건물 평면도 (SVG) ----------------
  const KIND_FILL = { outline: 'var(--corridor)', room: 'var(--room)', gray: '#d9dde4', ev: '#dbe6fb', st: '#eceff3', wc: '#e8f1f8' };
  const KIND_ICON = { ev: '🛗', st: '🪜', wc: '🚻' };
  // 원본 사진 파일이 실제로 있을 때만 "원본 사진 보기" 링크를 보여 줌 (배포판에는 사진을 넣지 않음)
  const photoOk = {};
  function probePhoto(src) {
    if (src in photoOk) return;
    photoOk[src] = false;
    const im = new Image();
    im.onload = () => { photoOk[src] = true; if (shownLevel !== 'out' && floors[shownLevel].photo === src) drawFloor(shownLevel); };
    im.src = src;
  }
  function drawFloor(lv) {
    const [bid, L] = lv.split(':');
    const f = floors[lv];
    const [vx, vy, vw, vh] = f.vb;
    const k = vw / 1000, fs = f.fs || vw / 90;
    const textLines = (x, y, label, size, color = 'var(--muted)', weight = 400) => {
      const lines = String(label).split('\n');
      const y0 = y - ((lines.length - 1) * size * 1.15) / 2 + size * 0.35;
      return `<text x="${x}" y="${y0}" text-anchor="middle" font-size="${size}" font-weight="${weight}" fill="${color}">` +
        lines.map((t, i) => `<tspan x="${x}" dy="${i ? size * 1.15 : 0}">${t}</tspan>`).join('') + '</text>';
    };
    let s = `<svg viewBox="${vx} ${vy} ${vw} ${vh}" xmlns="http://www.w3.org/2000/svg">`;
    f.shapes.forEach((sh) => {
      if (sh.t) { s += f.simple ? textLines(sh.t[0], sh.t[1], tr(sh.l), fs, 'var(--text)', 700) : textLines(sh.t[0], sh.t[1], tr(sh.l), fs, 'var(--warn)'); return; } // 간단한 안내 그림의 설명은 경고색이 아니라 보통 글자로
      const fill = KIND_FILL[sh.k] || KIND_FILL.room;
      const sw = (sh.k === 'outline' ? 4 : 1.6) * k;
      let cx, cy;
      if (sh.r) {
        const [x1, y1, x2, y2] = sh.r;
        s += `<rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" fill="${fill}" stroke="var(--wall)" stroke-width="${sw}"/>`;
        cx = (x1 + x2) / 2; cy = (y1 + y2) / 2;
      } else {
        s += `<polygon points="${sh.p.map((q) => q.join(',')).join(' ')}" fill="${fill}" stroke="var(--wall)" stroke-width="${sw}" stroke-linejoin="round"/>`;
        cx = sh.p.reduce((a, q) => a + q[0], 0) / sh.p.length;
        cy = sh.p.reduce((a, q) => a + q[1], 0) / sh.p.length;
      }
      const label = tr(sh.l) || KIND_ICON[sh.k] || ''; // 방 이름은 지금 언어로
      if (label && sh.k !== 'outline') s += textLines(cx, cy, label, !sh.l && KIND_ICON[sh.k] ? fs * 1.4 : fs, sh.k === 'gray' ? '#5b6478' : 'var(--muted)');
    });
    // 공사중인 계단
    const sNode = nodes[lv + ':S'];
    const blocked = edges.find((e) => e.construction && (e.a === sNode.id || e.b === sNode.id));
    if (blocked) s += textLines(sNode.x, sNode.y - fs * 2.5, t('fpConstruction', tr(blocked.note)), fs, 'var(--warn)', 700);
    // 점검중인 엘리베이터
    const eNode = nodes[lv + ':E'];
    const evOff = edges.find((e) => e.construction && e.type === 'elevator' && (e.a === eNode.id || e.b === eNode.id));
    if (evOff) s += textLines(eNode.x, eNode.y + fs * 2.5, '🚧 ' + tr(evOff.note), fs, 'var(--warn)', 700);
    // 출입구
    Object.values(nodes).filter((n) => n.level === lv && n.kind === 'door').forEach((n) => { s += textLines(n.x, n.y, '🚪', fs * 2); });
    // 경로
    if (current) {
      const { route } = current;
      const sw = vw / 120, r = vw / 80;
      for (let i = 0; i < route.edges.length; i++) {
        const A = nodes[route.path[i]], B = nodes[route.path[i + 1]];
        if (A.level === lv && B.level === lv) {
          const st = activeStep >= 0 ? current.steps[activeStep] : null;
          const hi = st && st.nodes.includes(A.id) && st.nodes.includes(B.id);
          s += `<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" stroke="var(--route)" stroke-width="${hi ? sw * 1.5 : sw}" stroke-linecap="round" opacity="${!st || hi ? 0.9 : 0.3}"/>`;
        }
      }
      const here = guideHere();
      if (here && here.level === lv) s += `<circle cx="${here.x}" cy="${here.y}" r="${r * 1.7}" fill="none" stroke="#f79009" stroke-width="${sw / 1.5}"/>` + textLines(here.x, here.y + r * 4.2, t('fpHere'), fs * 1.2, '#b54708', 700);
      // 층 이동 지점
      route.edges.forEach((e, i) => {
        const A = nodes[route.path[i]], B = nodes[route.path[i + 1]];
        if ((e.type === 'elevator' || e.type === 'stairs') && (A.level === lv) !== (B.level === lv)) {
          const leaving = A.level === lv;
          const here = leaving ? A : B, other = leaving ? B : A;
          const fl = floorLabel(other.level.split(':')[1]);
          s += `<circle cx="${here.x}" cy="${here.y}" r="${r}" fill="var(--route)" stroke="#fff" stroke-width="${sw / 3}"/>`;
          s += textLines(here.x, here.y - r * 2.2, leaving ? `${e.type === 'elevator' ? '🛗' : '🪜'} ${t('fpTo', fl)}` : t('fpFrom', fl), fs * 1.3, 'var(--route)', 700);
        }
      });
      const S = nodes[route.path[0]], E = nodes[route.path[route.path.length - 1]];
      if (S.level === lv) s += `<circle cx="${S.x}" cy="${S.y}" r="${r}" fill="#12b76a" stroke="#fff" stroke-width="${sw / 3}"/>` + textLines(S.x, S.y + r * 2.4, t('start'), fs * 1.3, '#12b76a', 700);
      if (E.level === lv) s += `<circle cx="${E.x}" cy="${E.y}" r="${r}" fill="#d92d20" stroke="#fff" stroke-width="${sw / 3}"/>` + textLines(E.x, E.y + r * 2.4, t('end'), fs * 1.3, '#d92d20', 700);
    }
    s += '</svg>';
    const head = `<div class="floorhead"><b>${t('groupBuilding', bName(bid), bid)} · ${floorLabel(L)}</b>` +
      (f.plain ? `<span class="tag warn">${t('fpNeedPhoto')}</span>` : `<span class="tag">${t(f.simple ? 'fpSimpleGuide' : 'fpSimplified')}</span>`) +
      (f.photo && photoOk[f.photo] ? `<a href="${f.photo}" target="_blank">${t('fpOriginal')}</a>` : '') +
      `<button class="btn zoomBtn" type="button">${$('floor').classList.contains('big') ? t('fpFit') : t('fpZoom')}</button></div>`;
    if (f.photo) probePhoto(f.photo);
    $('floor').innerHTML = head + s;
  }

  // 평면도 크게 보기 ↔ 화면에 맞추기 (크게 보면 손가락으로 밀어서 이동)
  $('floor').addEventListener('click', (ev) => {
    if (!ev.target.closest('.zoomBtn')) return;
    $('floor').classList.toggle('big');
    drawFloor(shownLevel);
  });

  // ---------------- 보기 전환 ----------------
  function show(lv) {
    shownLevel = lv;
    const isOut = lv === 'out';
    $('map').style.visibility = isOut ? 'visible' : 'hidden';
    $('floor').style.display = isOut ? 'none' : 'flex';
    if (isOut) { map.invalidateSize(); drawRouteOnMap(); } else drawFloor(lv);
    renderTabs();
    // 지금 구간 칸을 줄 가운데로 (페이지 전체는 움직이지 않게 줄만 옆으로 스크롤)
    const tb = $('tabs').querySelector('button.on');
    if (tb) $('tabs').scrollTo({ left: tb.offsetLeft - ($('tabs').clientWidth - tb.offsetWidth) / 2, behavior: 'smooth' });
  }

  // ---------------- 경로 단면도 (옆에서 본 모습) ----------------
  // 가로 = 걸린 시간, 세로 = 대략적인 높이(층 단위). 건물 안 구간은 건물 색 띠로 표시
  const altOf = (n) => {
    if (n.level === 'out') return n.alt || 0;
    const [bid, L] = n.level.split(':');
    const b = buildings.find((x) => x.id === bid);
    return (b.alt0 || 0) + (b.levels.length - 1 - b.levels.indexOf(L));
  };
  function profileSVG(route) {
    const W = 328, H = 168, pl = 10, pr = 10, pt = 30, pb = 34;
    const pts = []; let tm = 0;
    route.path.forEach((id, i) => { if (i) tm += route.edges[i - 1].time; pts.push({ n: nodes[id], t: tm, a: altOf(nodes[id]) }); });
    const T = tm || 1;
    const aMin = Math.min(...pts.map((p) => p.a)) - 0.6, aMax = Math.max(...pts.map((p) => p.a)) + 0.6;
    const X = (v) => pl + (v / T) * (W - pl - pr);
    const Y = (a) => pt + ((aMax - a) / (aMax - aMin)) * (H - pt - pb);
    let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${t('profTitle')}">`;
    // 땅 기준선
    s += `<line x1="${pl}" y1="${Y(0)}" x2="${W - pr}" y2="${Y(0)}" stroke="var(--line)" stroke-dasharray="3 3"/>`;
    // 건물 띠
    let i = 0;
    while (i < pts.length) {
      if (pts[i].n.level === 'out') { i++; continue; }
      const bid = pts[i].n.level.split(':')[0];
      let j = i; while (j + 1 < pts.length && pts[j + 1].n.level !== 'out' && pts[j + 1].n.level.split(':')[0] === bid) j++;
      const seg = pts.slice(i, j + 1), lo = Math.min(...seg.map((p) => p.a)), hi = Math.max(...seg.map((p) => p.a));
      const col = BCOLOR[bid] || '#5b6478';
      const x1 = X(seg[0].t), x2 = Math.max(X(seg[seg.length - 1].t), x1 + 14);
      s += `<rect x="${x1}" y="${Y(hi + 0.5)}" width="${x2 - x1}" height="${Y(lo - 0.5) - Y(hi + 0.5)}" rx="4" fill="${col}" fill-opacity=".13" stroke="${col}" stroke-opacity=".5"/>`;
      s += `<text x="${(x1 + x2) / 2}" y="${Y(lo - 0.5) + 11}" text-anchor="middle" font-size="10" font-weight="700" fill="${col}">${t('bldg', bid)}</text>`;
      i = j + 1;
    }
    // 경로 선
    route.edges.forEach((e, k) => {
      const A = pts[k], B = pts[k + 1];
      let st = 'stroke="var(--route)" stroke-width="3"';
      if (e.type === 'elevator') st = 'stroke="#7a5af8" stroke-width="5"';
      else if (e.type === 'stairs') st = 'stroke="#667085" stroke-width="3" stroke-dasharray="3 2"';
      else if (e.outdoor) st = 'stroke="#12b76a" stroke-width="3"';
      s += `<line x1="${X(A.t)}" y1="${Y(A.a)}" x2="${X(B.t)}" y2="${Y(B.a)}" ${st} stroke-linecap="round"/>`;
      if (e.type === 'elevator') {
        const fl = (p) => floorLabel(p.n.level.split(':')[1]);
        s += `<text x="${X(A.t) - 3}" y="${Y(A.a) - 5}" text-anchor="end" font-size="9.5" fill="#7a5af8">${fl(A)}</text>`;
        s += `<text x="${X(B.t) + 4}" y="${Y(B.a) - 5}" font-size="9.5" fill="#7a5af8">🛗 ${fl(B)}</text>`;
      }
    });
    const S = pts[0], E = pts[pts.length - 1];
    s += `<circle cx="${X(S.t)}" cy="${Y(S.a)}" r="5" fill="#12b76a" stroke="#fff" stroke-width="1.5"/>`;
    s += `<circle cx="${X(E.t)}" cy="${Y(E.a)}" r="5" fill="#d92d20" stroke="#fff" stroke-width="1.5"/>`;
    s += `<text x="${pl}" y="${H - 18}" font-size="10" fill="var(--muted)">${t('start')}</text>`;
    s += `<text x="${W - pr}" y="${H - 18}" text-anchor="end" font-size="10" fill="var(--muted)">${t('arriveIn', fmt(T))}</text>`;
    // 범례
    const lg = [['#12b76a', t('lgOut')], ['var(--route)', t('lgIn')], ['#7a5af8', t('lgEv')], ['#667085', t('lgSt')]];
    lg.forEach(([c, l], k) => { const x = pl + k * 80; s += `<rect x="${x}" y="${H - 9}" width="12" height="4" rx="2" fill="${c}"/><text x="${x + 16}" y="${H - 4}" font-size="9.5" fill="var(--muted)">${l}</text>`; });
    return s + '</svg>';
  }

  // 점들이 화면(패널에 가리지 않는 부분)에 다 들어오게 지도 맞추기.
  // 지도가 돌아가 있으면 Leaflet 기본 fitBounds가 어긋나서, 화면 좌표로 직접 계산
  function fitPts(pts, opt) {
    const bearing = map.getBearing ? map.getBearing() : 0;
    if (!bearing) { map.fitBounds(pts, opt); return; }
    const tl = L.point(opt.paddingTopLeft || opt.padding || [0, 0]), br = L.point(opt.paddingBottomRight || opt.padding || [0, 0]);
    const size = map.getSize(), z = map.getZoom();
    const cps = pts.map((p) => map.latLngToContainerPoint(p));
    const b = L.bounds(cps), w = Math.max(b.max.x - b.min.x, 1), h = Math.max(b.max.y - b.min.y, 1);
    const s = Math.min((size.x - tl.x - br.x) / w, (size.y - tl.y - br.y) / h);
    const nz = Math.max(map.getMinZoom(), Math.min(opt.maxZoom || map.getMaxZoom(), z + Math.log2(s)));
    map.setView(map.containerPointToLatLng(b.getCenter()), nz, { animate: false });
    // 화면 가운데 C에 온 경로 중심을, 보이는 부분의 가운데 P로 옮김
    const C = size.divideBy(2), P = tl.add(size.subtract(br)).divideBy(2);
    map.setView(map.containerPointToLatLng(C.multiplyBy(2).subtract(P)), nz, { animate: false });
  }

  // ---------------- 경로 찾기 ----------------
  function run() {
    const from = $('from').value, to = $('to').value, box = $('result');
    box.hidden = false;
    $('routeText').innerHTML = `<div><span class="k">${t('from')}</span>${nodes[from].name}</div><div><span class="k">${t('to')}</span>${nodes[to].name}</div>`;
    if (from === to) { box.innerHTML = `<div class="err">${t('same')}</div>`; return; }
    const route = findRoute(from, to, PROFILES[profile].cost);
    if (!route) {
      current = null; renderTabs(); drawRouteOnMap();
      box.innerHTML = `<div class="err">${t('noRoute', PROFILES[profile].label)}</div>`;
      return;
    }
    const steps = buildSteps(route);
    current = { route, steps }; activeStep = -1; chipSeg = -1;
    const nEV = route.edges.filter((e) => e.type === 'elevator').length;
    const nStairs = route.edges.filter((e) => e.type === 'stairs').length;
    const tags = [nEV ? t('evCount', nEV) : null, nStairs ? t('stCount', nStairs) : t('noStairs')].filter(Boolean).join(' · ');
    // 공사 안내는 공사 때문에 실제로 돌아간 경우에만 (공사가 없었다면 지났을 공사 구간 이름)
    const free = findRoute(from, to, PROFILES[profile].cost, true);
    const skipped = free ? [...new Set(free.edges.filter((e) => e.construction).map((e) => tr(e.note)))].join(', ') : '';
    box.innerHTML = `
      <div class="summary"><b>${about(route.time)}</b> · ${PROFILES[profile].label}<br><span class="m" style="color:var(--muted);font-size:13px">${tags}</span></div>
      <button class="btn primary guideBtn" id="guideBtn" type="button">${t('guideStart')}</button>
      <div class="profile"><div class="ph">${t('profTitle')} <span>${t('profSub')}</span></div>${profileSVG(route)}</div>
      <ol class="steps">${steps.map((st, i) => `<li data-i="${i}"><span class="ic">${st.icon}</span><div><div class="t">${st.text}</div><div class="m">${st.meta}</div></div></li>`).join('')}
        <li data-i="end"><span class="ic">🏁</span><div><div class="t">${t('arrive', nodes[to].name)}</div></div></li></ol>
      ${skipped ? `<div class="cons-label" style="margin-top:8px;color:var(--warn)">${t('consAvoid', skipped)}</div>` : ''}`;
    $('guideBtn').onclick = () => startGuide(0);
    box.querySelectorAll('li').forEach((li) => li.onclick = () => {
      if (li.dataset.i === 'end') { activeStep = -1; show(nodes[to].level); return; }
      if (isPhone() && sheetState === 'full') setSheet('half'); // 지도가 보이도록
      activeStep = +li.dataset.i;
      box.querySelectorAll('li').forEach((x) => x.classList.toggle('on', x === li));
      show(steps[activeStep].level);
    });
    show(nodes[from].level);
    if (nodes[from].level === 'out') {
      const pts = route.path.map((id) => nodes[id]).filter((n) => n.level === 'out').map((n) => [n.lat, n.lng]);
      // 휴대폰에서는 아래 패널에 가리지 않는 부분에 경로가 다 들어오게
      if (pts.length > 1) fitPts(pts, isPhone() ? { paddingTopLeft: [30, 30], paddingBottomRight: [30, sheetPx(sheetState) + 30] } : { padding: [40, 40] });
    }
  }
  $('goBtn').onclick = () => {
    if (isPhone()) setSheet('half');
    showView('route'); // 경로 안내 화면으로 넘어감 (← 버튼으로 설정 화면에 돌아감)
    run();
  };

  // ---------------- 한 단계씩 안내 ----------------
  // 경로를 한 장면씩 보여 줌: 위쪽 지도/평면도는 이번 단계만 진하게, 아래 패널은 큰 글씨 카드 + 이전/다음 버튼
  // guideIdx = 지금 단계 번호 (마지막 한 장은 "도착" 화면)
  let guideIdx = -1;
  function guideHere() {
    if (guideIdx < 0 || !current || guideIdx >= current.steps.length) return null;
    const st = current.steps[guideIdx], n = nodes[st.nodes[0]];
    return n.level === st.level ? n : null; // 층을 옮기는 단계(엘리베이터 등)는 표시 안 함
  }
  function startGuide(i) {
    if (!current) return;
    showView('guide');
    if (isPhone()) sheetState = 'fit'; // 지도는 크게, 패널은 안내 카드만큼만
    guideGo(i);
  }
  function guideGo(i) {
    const { route, steps } = current, N = steps.length;
    guideIdx = Math.max(0, Math.min(N, i));
    const end = guideIdx === N;
    const st = end ? null : steps[guideIdx];
    activeStep = end ? -1 : guideIdx;
    const done = end ? route.time : route.edges.slice(0, st.i0).reduce((s, e) => s + e.time, 0);
    const E = nodes[route.path[route.path.length - 1]];
    $('gvCount').textContent = end ? t('gvArrived') : t('gvStep', guideIdx + 1, N);
    $('gvLeft').textContent = end ? '' : t('gvLeft', fmt(route.time - done));
    $('gvBar').style.width = (route.time ? (done / route.time) * 100 : 100) + '%';
    $('gvIc').textContent = end ? '🏁' : st.icon;
    $('gvT').textContent = end ? t('arrive', E.name) : st.text;
    $('gvM').textContent = end ? t('gvDone') : [st.meta, st.hint].filter(Boolean).join(' · ');
    $('gvNextTxt').textContent = end ? '' : guideIdx + 1 < N ? t('gvNextIs', steps[guideIdx + 1].text) : t('gvNextEnd', E.name);
    $('gvPrev').disabled = guideIdx === 0;
    $('gvNext').textContent = end ? t('gvAgain') : guideIdx + 1 === N ? t('gvArriveBtn') : t('gvNextBtn');
    if (isPhone() && sheetState === 'fit') setSheet('fit'); // 글 길이가 바뀌면 패널 높이도 맞춤
    // 위쪽 화면: 이번 단계가 있는 층(또는 지도)
    const lv = end ? E.level : st.level;
    show(lv);
    if (lv === 'out') {
      const pts = (end ? [E.id] : st.nodes).map((id) => nodes[id]).filter((n) => n.level === 'out').map((n) => [n.lat, n.lng]);
      const pad = isPhone() ? { paddingTopLeft: [40, 60], paddingBottomRight: [40, sheetPx(sheetState) + 40] } : { padding: [60, 60] };
      if (pts.length) fitPts(pts, { ...pad, maxZoom: 18 });
    }
  }
  function stopGuide() {
    guideIdx = -1; activeStep = -1;
    showView('route');
    if (isPhone()) setSheet('half');
    show(shownLevel);
  }
  $('gvPrev').onclick = () => guideGo(guideIdx - 1);
  $('gvNext').onclick = () => guideGo(guideIdx === current.steps.length ? 0 : guideIdx + 1);
  $('gvExit').onclick = stopGuide;
  // 컴퓨터: ← → 키, 휴대폰: 카드를 옆으로 밀어서 넘기기
  addEventListener('keydown', (ev) => {
    if ($('guideView').hidden || (ev.target.closest && ev.target.closest('input, textarea'))) return;
    if (ev.key === 'ArrowRight') $('gvNext').click();
    else if (ev.key === 'ArrowLeft' && guideIdx > 0) $('gvPrev').click();
    else if (ev.key === 'Escape') stopGuide();
  });
  (function swipe() {
    let x0 = null, y0 = 0;
    const c = $('gvCard');
    c.addEventListener('touchstart', (ev) => { x0 = ev.touches[0].clientX; y0 = ev.touches[0].clientY; }, { passive: true });
    c.addEventListener('touchend', (ev) => {
      if (x0 == null) return;
      const dx = ev.changedTouches[0].clientX - x0, dy = ev.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (dx < 0) $('gvNext').click(); else if (guideIdx > 0) $('gvPrev').click();
    });
  })();

  // ---------------- 휴대폰 아래 패널(시트) ----------------
  // 높이 단계: 숨김(손잡이만) / 낮게 / 중간 / 높게. 손잡이를 끌면 가장 가까운 단계로 맞춰짐
  const SHEET_RATIO = { low: 0.3, half: 0.55, full: 0.88 };
  const HIDDEN_PX = 46;
  let sheetState = 'half', lastOpen = 'half';
  // 'fit' = 한 단계씩 안내 카드가 딱 들어가는 높이
  const sheetPx = (st) => (st === 'hidden' ? HIDDEN_PX : st === 'fit' ? Math.min(Math.round(innerHeight * 0.6), $('guideView').offsetHeight + HIDDEN_PX + 34) : Math.round(innerHeight * SHEET_RATIO[st]));
  function setSheet(st, px) {
    sheetState = st;
    if (st !== 'hidden') lastOpen = st;
    document.documentElement.style.setProperty('--sheet', (px != null ? px : sheetPx(st)) + 'px');
    document.body.classList.toggle('sheet-hidden', st === 'hidden');
    $('sheetToggle').textContent = st === 'hidden' ? '▲' : '▼';
    $('sheetToggle').setAttribute('aria-label', t(st === 'hidden' ? 'sheetShow' : 'sheetHide'));
    if (st === 'hidden') $('sheet').scrollTop = 0;
  }
  $('sheetToggle').onclick = (ev) => { ev.stopPropagation(); setSheet(sheetState === 'hidden' ? lastOpen : 'hidden'); };
  (function dragSheet() {
    const h = $('sheetHandle');
    let y0 = null, hgt0 = 0, moved = false;
    h.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('#sheetToggle')) return;
      y0 = ev.clientY; hgt0 = $('sheet').getBoundingClientRect().height; moved = false;
      $('sheet').classList.add('dragging'); h.setPointerCapture(ev.pointerId);
    });
    h.addEventListener('pointermove', (ev) => {
      if (y0 == null) return;
      const d = y0 - ev.clientY;
      if (Math.abs(d) > 4) moved = true;
      const px = Math.max(HIDDEN_PX, Math.min(innerHeight * 0.92, hgt0 + d));
      document.documentElement.style.setProperty('--sheet', px + 'px');
    });
    const end = () => {
      if (y0 == null) return;
      y0 = null; $('sheet').classList.remove('dragging');
      const cur = $('sheet').getBoundingClientRect().height;
      if (!moved) { setSheet(sheetState === 'hidden' ? lastOpen : sheetState); return; } // 그냥 누르면: 숨김이면 펼치기
      let best = 'hidden', bd = Infinity;
      ['hidden', 'low', 'half', 'full'].forEach((st) => { const dd = Math.abs(sheetPx(st) - cur); if (dd < bd) { bd = dd; best = st; } });
      setSheet(best);
    };
    h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
  })();
  addEventListener('resize', () => setSheet(sheetState));
  setSheet('half');
  // 휴대폰: 처음 지도 가운데(캠퍼스)가 패널에 가리지 않게, 패널 위 보이는 부분의 가운데로 옮김
  if (isPhone()) map.panBy([0, sheetPx('half') / 2], { animate: false });

  // ---------------- 사진으로 위치 찾기 (자리만 마련) ----------------
  $('photoBtn').onclick = () => $('photoInput').click();
  $('photoInput').onchange = (ev) => {
    const f = ev.target.files[0]; if (!f) return;
    $('photoPreview').src = URL.createObjectURL(f);
    $('photoPicks').innerHTML = places.map((n) => `<button class="btn pick" data-id="${n.id}">${n.name}</button>`).join('');
    $('photoModal').classList.add('open');
    ev.target.value = '';
  };
  $('photoPicks').onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    setPlace('from', b.dataset.id); $('photoModal').classList.remove('open');
  };
  $('photoClose').onclick = () => $('photoModal').classList.remove('open');

  // ---------------- 내 위치 (GPS) ----------------
  // 휴대폰 GPS로 대략적인 위치를 찾아 파란 점 + 오차 범위(원)로 표시.
  // 현재 위치를 임시 출발점('gps')으로 만들어 가장 가까운 바깥 길 2곳에 연결 → 거기서부터 경로를 찾음.
  // 건물 안에서는 GPS가 부정확하고 층도 알 수 없으므로 바깥에 있을 때를 기준으로 함.
  const GPS_ID = 'gps';
  let gpsWatch = null, gpsDot = null, gpsRing = null, gpsFirst = true, gpsWantFrom = false, gpsLastRun = null, toastTimer = null;
  map.createPane('gpsPane', map._rotatePane).style.zIndex = 640;
  const distM = (p, q) => {
    const r = (d) => (d * Math.PI) / 180, dLat = r(q.lat - p.lat), dLng = r(q.lng - p.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(p.lat)) * Math.cos(r(q.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(h));
  };
  function toast(msg, ms = 3500) {
    $('toast').textContent = msg; $('toast').classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms);
  }
  // 임시 출발점 'gps'를 만들고 가까운 바깥 점 2곳과 연결. 가장 가까운 점까지 거리(m)를 돌려줌
  function setGpsNode(lat, lng) {
    for (let i = edges.length - 1; i >= 0; i--) if (edges[i].gps) edges.splice(i, 1);
    Object.keys(adj).forEach((k) => { adj[k] = adj[k].filter((x) => !x.e.gps); });
    nodes[GPS_ID] = { id: GPS_ID, level: 'out', lat, lng, name: t('gpsName'), place: true };
    adj[GPS_ID] = [];
    const near = Object.values(nodes).filter((n) => n.level === 'out' && n.id !== GPS_ID)
      .map((n) => ({ n, d: distM(nodes[GPS_ID], n) })).sort((a, b) => a.d - b.d).slice(0, 2);
    near.forEach(({ n, d }) => {
      const e = { a: GPS_ID, b: n.id, type: 'walk', outdoor: true, gps: true, time: Math.max(1, Math.round(d / 1.2)) };
      edges.push(e); adj[GPS_ID].push({ to: n.id, e }); adj[n.id].push({ to: GPS_ID, e });
    });
    // 출발·도착 목록 맨 위에 "현재 위치" 추가 (한 번만)
    ['from', 'to'].forEach((s) => {
      if (!$(s).querySelector('option[value="gps"]')) $(s).insertAdjacentHTML('afterbegin', `<option value="gps">📍 ${t('gpsName')}</option>`);
    });
    return near[0].d;
  }
  function onGps(pos) {
    const { latitude: lat, longitude: lng, accuracy: acc } = pos.coords;
    const ll = [lat, lng];
    if (!gpsDot) {
      gpsRing = L.circle(ll, { pane: 'gpsPane', radius: acc, color: '#1f5bd8', weight: 1, fillColor: '#1f5bd8', fillOpacity: 0.12, interactive: false }).addTo(map);
      gpsDot = L.circleMarker(ll, { pane: 'gpsPane', radius: 8, color: '#fff', weight: 3, fillColor: '#1f5bd8', fillOpacity: 1 }).bindTooltip(t('gpsHere')).addTo(map);
    } else { gpsRing.setLatLng(ll).setRadius(acc); gpsDot.setLatLng(ll); }
    const far = setGpsNode(lat, lng);
    if (far > 400) {
      toast(t('gpsFar', Math.round(far)), 5000);
      gpsWantFrom = false; gpsFirst = false; // 캠퍼스 밖이면 지도를 옮기지 않고, 출발 목록에서도 뺌
      ['from', 'to'].forEach((s) => {
        const o = $(s).querySelector('option[value="gps"]');
        if (o) { if ($(s).value === GPS_ID) setPlace(s, s === 'from' ? 'pond' : '310:1:H'); o.remove(); }
      });
    } else {
      if (gpsFirst) toast(t(acc > 50 ? 'gpsFoundBad' : 'gpsFound', Math.round(acc)), 4500);
      if (gpsWantFrom) { setPlace('from', GPS_ID); gpsWantFrom = false; }
    }
    if (gpsFirst) {
      gpsFirst = false;
      if (shownLevel !== 'out') show('out');
      map.setView(ll, Math.max(map.getZoom(), 18));
      if (isPhone()) map.panBy([0, sheetPx(sheetState) / 2], { animate: false });
    }
    // 현재 위치에서 출발하는 경로를 보고 있으면, 15m 이상 움직였을 때 다시 계산
    if (!$('routeView').hidden && $('from').value === GPS_ID && (!gpsLastRun || distM(gpsLastRun, { lat, lng }) > 15)) {
      gpsLastRun = { lat, lng }; run();
    }
  }
  function onGpsErr(err) {
    gpsFirst = true;
    toast(t(err.code === 1 ? 'gpsDenied' : err.code === 3 ? 'gpsTimeout' : 'gpsFail'), 5000);
    if (gpsWatch != null) { navigator.geolocation.clearWatch(gpsWatch); gpsWatch = null; }
    document.querySelectorAll('.gps-ctl a').forEach((a) => a.classList.remove('on'));
  }
  function startGps(setFrom) {
    if (!navigator.geolocation) { toast(t('gpsNoSupport')); return; }
    if (!window.isSecureContext) { toast(t('gpsHttps')); return; }
    gpsWantFrom = setFrom; gpsFirst = true;
    document.querySelectorAll('.gps-ctl a').forEach((a) => a.classList.add('on'));
    if (gpsWatch == null) {
      toast(t('gpsFinding'), 8000);
      gpsWatch = navigator.geolocation.watchPosition(onGps, onGpsErr, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    } else if (gpsDot) { // 이미 켜져 있으면 바로 그 위치로
      const p = gpsDot.getLatLng();
      onGps({ coords: { latitude: p.lat, longitude: p.lng, accuracy: gpsRing.getRadius() } });
    }
  }
  // 지도 왼쪽 위(확대 버튼 아래) "내 위치" 버튼
  const gpsCtl = L.control({ position: 'topleft' });
  gpsCtl.onAdd = () => {
    const d = L.DomUtil.create('div', 'leaflet-bar gps-ctl');
    d.innerHTML = `<a href="#" role="button" title="${t('myLoc')}" aria-label="${t('myLoc')}" data-i18n-title="myLoc" data-i18n-aria="myLoc">📍</a>`;
    L.DomEvent.disableClickPropagation(d);
    d.querySelector('a').onclick = (ev) => { ev.preventDefault(); startGps(false); };
    return d;
  };
  gpsCtl.addTo(map);
  $('gpsBtn').onclick = () => startGps(true); // 출발 옆 📍: 현재 위치를 출발지로

  // ---------------- 공사 구간 편집 ----------------
  // data.js의 공사 정보가 기본값. 화면에서 바꾼 내용은 이 브라우저(localStorage)에만 저장됨.
  // 모두에게 보이게 하려면 "공유용 설정 복사"로 복사한 내용을 data.js에 반영해서 다시 배포.
  const CKEY = 'cau-nav-construction';
  const ekey = (e) => `${e.a}|${e.b}`;
  edges.forEach((e) => { e.c0 = !!e.construction; e.n0 = e.note || ''; });
  let consOverride = {};
  try { consOverride = JSON.parse(localStorage.getItem(CKEY) || '{}') || {}; } catch (err) { consOverride = {}; }
  // 저장한 내용에는 그때의 기본값(base: data.js 공사 여부, baseNote)을 같이 적어 둠.
  // data.js의 공사 정보가 바뀌었으면(기본값이 다르면) 예전에 저장한 내용은 버림 → 지운 예시 공사가 휴대폰에 남는 문제 방지.
  // base가 없는 예전 형식으로 저장된 내용도 버림
  (function dropStale() {
    let changed = false;
    edges.forEach((e) => {
      const o = consOverride[ekey(e)];
      if (o && (o.base !== e.c0 || o.baseNote !== e.n0)) { delete consOverride[ekey(e)]; changed = true; }
    });
    Object.keys(consOverride).forEach((k) => { if (!edges.some((e) => ekey(e) === k)) { delete consOverride[k]; changed = true; } }); // 없어진 길
    if (changed) try { localStorage.setItem(CKEY, JSON.stringify(consOverride)); } catch (err) { /* 저장 불가 환경 */ }
  })();
  function applyCons() {
    edges.forEach((e) => {
      const o = consOverride[ekey(e)];
      if (o) { e.construction = o.on; e.note = o.on ? o.note : (e.c0 ? '' : e.n0); }
      else { e.construction = e.c0; e.note = e.n0; }
    });
  }
  function saveCons() { try { localStorage.setItem(CKEY, JSON.stringify(consOverride)); } catch (err) { /* 저장 불가 환경 */ } }
  function setCons(e, on, note = '') {
    if (on === e.c0 && (!on || note === e.n0)) delete consOverride[ekey(e)];
    else consOverride[ekey(e)] = { on, note, base: e.c0, baseNote: e.n0 };
  }
  function refreshCons() {
    applyCons(); saveCons();
    drawBase(); renderConsEditor();
    if (!$('result').hidden) { // 경로를 찾은 적이 있으면 다시 찾되, 보고 있던 화면과 지도 위치는 그대로
      const lv = shownLevel, c = map.getCenter(), z = map.getZoom();
      run(); show(lv); map.setView(c, z, { animate: false });
    }
    else if (shownLevel === 'out') drawRouteOnMap(); else drawFloor(shownLevel);
  }
  function toggleOutdoor(e) {
    if (e.construction) setCons(e, false);
    else {
      const note = prompt('어떤 공사인가요? (지도와 안내에 표시돼요)', '보행로 공사');
      if (note === null) return;
      setCons(e, true, note.trim() || '공사중');
    }
    refreshCons();
  }
  const evEdges = (bid) => edges.filter((e) => e.type === 'elevator' && e.a.startsWith(bid + ':'));
  const stairEdges = (bid) => edges.filter((e) => e.type === 'stairs' && e.a.startsWith(bid + ':'));
  const consLabel = (e) => {
    const A = nodes[e.a], B = nodes[e.b];
    if (A.level === 'out') return `${A.name} ↔ ${B.name}`;
    const bid = A.level.split(':')[0];
    return `${bName(bid)} ${A.level.split(':')[1]}층↔${B.level.split(':')[1]}층 계단`;
  };
  function renderConsEditor() {
    const box = $('consEditor');
    box.hidden = !$('consMode').checked;
    if (box.hidden) return;
    const items = [];
    edges.filter((e) => e.construction && e.type !== 'elevator').forEach((e) => items.push({ k: ekey(e), t: consLabel(e), n: e.note }));
    buildings.forEach((b) => { const es = evEdges(b.id); if (es.length && es.every((e) => e.construction)) items.push({ k: 'ev:' + b.id, t: `${b.name} 엘리베이터`, n: es[0].note }); });
    let h = '<div class="hint">지도에서 길을 누르면 공사중으로 바뀌고, 다시 누르면 풀려요. 건물 안 계단·엘리베이터는 아래에서 골라요.</div>';
    h += `<h4>지금 공사·점검 중 (${items.length}곳)</h4>`;
    h += items.length ? '<ul>' + items.map((it) => `<li><span>🚧 ${it.t}<br><small>${it.n}</small></span><button class="btn" data-off="${it.k}">해제</button></li>`).join('') + '</ul>' : '<div class="hint">없음</div>';
    h += '<h4>건물 안</h4>';
    buildings.forEach((b) => {
      const evOn = evEdges(b.id).every((e) => e.construction);
      h += `<details><summary>${b.name} (${b.id}관)</summary>` +
        `<label><input type="checkbox" data-ev="${b.id}" ${evOn ? 'checked' : ''}>엘리베이터 점검중</label><br>` +
        stairEdges(b.id).map((e) => `<label><input type="checkbox" data-st="${ekey(e)}" ${e.construction ? 'checked' : ''}>${nodes[e.a].level.split(':')[1]}↔${nodes[e.b].level.split(':')[1]}층 계단</label>`).join('') +
        '</details>';
    });
    h += '<div class="acts"><button class="btn" data-act="reset">처음 상태로</button><button class="btn" data-act="export">공유용 설정 복사</button></div>';
    h += '<div class="hint" style="margin-top:8px">바꾼 내용은 이 브라우저에만 저장돼요. 모두에게 보이게 하려면 "공유용 설정 복사"를 눌러 복사한 내용을 Claude에게 주세요.</div>';
    box.innerHTML = h;
  }
  $('consEditor').onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.off) {
      const k = b.dataset.off;
      if (k.startsWith('ev:')) evEdges(k.slice(3)).forEach((e) => setCons(e, false));
      else setCons(edges.find((e) => ekey(e) === k), false);
      refreshCons();
    } else if (b.dataset.act === 'reset') {
      if (!confirm('화면에서 바꾼 공사 정보를 모두 지우고 처음 상태로 돌릴까요?')) return;
      consOverride = {}; refreshCons();
    } else if (b.dataset.act === 'export') {
      const list = edges.filter((e) => e.construction).map((e) => ({ a: e.a, b: e.b, note: e.note }));
      const text = '공사 구간 설정 (data.js에 반영해 주세요)\n' + JSON.stringify(list, null, 1);
      let ta = $('consEditor').querySelector('textarea');
      if (!ta) { ta = document.createElement('textarea'); ta.readOnly = true; $('consEditor').appendChild(ta); }
      ta.value = text; ta.select();
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => { b.textContent = '복사했어요 ✓'; }, () => {});
    }
  };
  $('consEditor').onchange = (ev) => {
    const c = ev.target;
    if (c.dataset.ev) evEdges(c.dataset.ev).forEach((e) => setCons(e, c.checked, '엘리베이터 점검중'));
    else if (c.dataset.st) setCons(edges.find((e) => ekey(e) === c.dataset.st), c.checked, '계단 공사');
    else return;
    refreshCons();
  };
  $('consMode').onchange = () => {
    if ($('consMode').checked) { $('coordMode').checked = false; if (shownLevel !== 'out') show('out'); }
    drawBase(); drawRouteOnMap(); renderConsEditor();
  };
  $('coordMode').addEventListener('change', () => {
    if ($('coordMode').checked && $('consMode').checked) { $('consMode').checked = false; drawBase(); drawRouteOnMap(); renderConsEditor(); }
  });

  // ---------------- 언어 바꾸기 (한국어 ↔ English) ----------------
  // 버튼: 설정 화면 제목 옆, 첫 화면 오른쪽 위. 바꾸면 보이는 글자를 모두 다시 그림 (보던 경로·단계는 유지)
  function setLanguage(l) {
    I18N.setLang(l);
    applyLangNames();
    I18N.applyStatic();
    const f = $('from').value, to = $('to').value;
    fillSelect($('from'), f); fillSelect($('to'), to);
    setPlace('from', f); setPlace('to', to);
    renderProfiles();
    $('sheetTitle').textContent = t({ plan: 'sheetPlan', route: 'sheetRoute', guide: 'sheetGuide' }[curView]);
    setSheet(sheetState === 'fit' ? 'fit' : sheetState); // 화살표 버튼 설명 글자
    drawBlocks(); paintMain(); drawBase(); relabelBaseMap();
    const keep = { c: map.getCenter(), z: map.getZoom(), lv: shownLevel };
    if (curView === 'route' && current) { run(); show(keep.lv); map.setView(keep.c, keep.z, { animate: false }); } // 보던 화면·지도 위치 그대로
    else if (curView === 'guide' && current) { const i = guideIdx; run(); guideGo(i); }
    else show(shownLevel);
  }
  document.querySelectorAll('.langBtn').forEach((b) => b.addEventListener('click', (ev) => {
    ev.stopPropagation(); // 첫 화면 버튼: 첫 화면이 닫히지 않게
    setLanguage(I18N.lang === 'ko' ? 'en' : 'ko');
  }));
  I18N.applyStatic(); // 처음 열 때 (영어로 정해져 있으면 바로 영어로)

  applyCons();
  drawBase();
  renderTabs();
})();
