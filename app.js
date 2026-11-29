(function () {
  const { buildings, nodes, edges, floors, center } = window.CAMPUS;
  const bName = (id) => buildings.find((b) => b.id === id).name;
  const $ = (id) => document.getElementById(id);

  // ---------------- 사용자 상태별 경로 규칙 ----------------
  // cost 함수가 Infinity를 돌려주면 그 길은 쓰지 않습니다.
  const PROFILES = {
    shortest: { label: '최단 경로', desc: '가장 빨리 도착', cost: (e) => e.time },
    nostairs: { label: '계단 불가', desc: '휠체어·유모차·짐', cost: (e) => (e.type === 'stairs' ? Infinity : e.time * (e.steep ? 1.5 : 1)) },
    easy: { label: '쉬운 경로', desc: '계단·오르막 최소화', cost: (e) => e.time * (e.type === 'stairs' ? 4 : e.steep ? 2.5 : 1) + (e.type === 'elevator' ? 15 : 0) },
    rain: { label: '비 오는 날', desc: '실외 구간 최소화', cost: (e) => e.time * (e.outdoor ? 3 : 1) },
  };
  let profile = 'shortest';

  // ---------------- 층 이름 ----------------
  const levelLabel = (lv) => {
    if (lv === 'out') return '외부';
    const [b, L] = lv.split(':');
    return `${b}관 ${L}층`;
  };
  const allLevels = ['out'];
  buildings.forEach((b) => b.levels.forEach((L) => allLevels.push(`${b.id}:${L}`)));

  // ---------------- 길 연결표 ----------------
  const adj = {};
  Object.keys(nodes).forEach((id) => (adj[id] = []));
  edges.forEach((e) => { adj[e.a].push({ to: e.b, e }); adj[e.b].push({ to: e.a, e }); });

  // ---------------- 최적 경로 계산 (다익스트라) ----------------
  function findRoute(from, to, costFn) {
    const dist = {}, prev = {}, done = new Set();
    Object.keys(nodes).forEach((id) => (dist[id] = Infinity));
    dist[from] = 0;
    while (true) {
      let u = null;
      for (const id in dist) if (!done.has(id) && dist[id] < Infinity && (u === null || dist[id] < dist[u])) u = id;
      if (u === null || u === to) break;
      done.add(u);
      for (const { to: v, e } of adj[u]) {
        if (e.construction) continue; // 공사중인 길은 항상 제외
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
  const fmt = (s) => (s < 60 ? `${Math.max(1, Math.round(s))}초` : `${Math.round(s / 60)}분`);
  function buildSteps(route) {
    const steps = [];
    const { path, edges: es } = route;
    let i = 0;
    while (i < es.length) {
      const e = es[i], A = nodes[path[i]];
      if (e.type === 'elevator' || (e.type === 'stairs' && A.level !== 'out')) {
        let j = i; while (j + 1 < es.length && es[j + 1].type === e.type) j++;
        const B = nodes[path[j + 1]];
        const t = es.slice(i, j + 1).reduce((s, x) => s + x.time, 0);
        const how = e.type === 'elevator' ? '엘리베이터로' : '계단으로';
        steps.push({ icon: e.type === 'elevator' ? '🛗' : '🪜', text: `${how} ${levelLabel(A.level).split(' ')[1]} → ${levelLabel(B.level).split(' ')[1]}`, meta: `${levelLabel(B.level)} · 약 ${fmt(t)}`, level: B.level, nodes: path.slice(i, j + 2) });
        i = j + 1;
      } else if (e.type === 'door') {
        const B = nodes[path[i + 1]];
        const goingIn = B.level !== 'out';
        const doorNode = goingIn ? B : A;
        steps.push({ icon: '🚪', text: goingIn ? `${doorNode.name}로 들어가기` : `${doorNode.name}로 나가기`, meta: '', level: B.level, nodes: [path[i], path[i + 1]] });
        i++;
      } else {
        let j = i;
        while (j + 1 < es.length && !['elevator', 'door'].includes(es[j + 1].type) && !(es[j + 1].type === 'stairs' && nodes[path[j + 1]].level !== 'out')) j++;
        const seg = es.slice(i, j + 1), B = nodes[path[j + 1]];
        const t = seg.reduce((s, x) => s + x.time, 0);
        const notes = [];
        if (seg.some((x) => x.type === 'stairs')) notes.push('계단 포함');
        if (seg.some((x) => x.steep)) notes.push('오르막 포함');
        steps.push({ icon: A.level === 'out' ? '🚶' : '➡️', text: `${B.name}까지 이동`, meta: `${levelLabel(A.level)} · 약 ${fmt(t)}${notes.length ? ' · ' + notes.join(', ') : ''}`, level: A.level, nodes: path.slice(i, j + 2) });
        i = j + 1;
      }
    }
    return steps;
  }

  // ---------------- 화면: 출발/도착 선택 ----------------
  const places = Object.values(nodes).filter((n) => n.place);
  function fillSelect(sel, defId) {
    const groups = {};
    places.forEach((n) => { const id = n.level.split(':')[0]; const g = n.level === 'out' ? '외부' : `${bName(id)} (${id}관)`; (groups[g] = groups[g] || []).push(n); });
    sel.innerHTML = Object.entries(groups).map(([g, ns]) => `<optgroup label="${g}">${ns.map((n) => `<option value="${n.id}">${n.name}</option>`).join('')}</optgroup>`).join('');
    sel.value = defId;
  }
  fillSelect($('from'), 'pond');
  fillSelect($('to'), '310:1:H');
  $('swapBtn').onclick = () => { const f = $('from').value; $('from').value = $('to').value; $('to').value = f; };

  $('profiles').innerHTML = Object.entries(PROFILES).map(([k, p]) => `<button data-k="${k}" class="${k === profile ? 'on' : ''}"><b>${p.label}</b><span>${p.desc}</span></button>`).join('');
  $('profiles').onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    profile = b.dataset.k;
    [...$('profiles').children].forEach((x) => x.classList.toggle('on', x === b));
    if (current) run();
  };

  // ---------------- 화면: 층 탭 ----------------
  let shownLevel = 'out', current = null, activeStep = -1;
  function renderTabs() {
    const used = new Set(current ? current.route.path.map((id) => nodes[id].level) : []);
    let html = '', lastB = null;
    allLevels.forEach((lv) => {
      const b = lv === 'out' ? 'out' : lv.split(':')[0];
      if (lastB && b !== lastB) html += '<span class="sep"></span>';
      lastB = b;
      html += `<button data-lv="${lv}" class="${lv === shownLevel ? 'on' : ''} ${used.has(lv) ? 'used' : ''}">${levelLabel(lv)}</button>`;
    });
    $('tabs').innerHTML = html;
  }
  $('tabs').onclick = (ev) => { const b = ev.target.closest('button'); if (b) show(b.dataset.lv); };

  // ---------------- 외부 지도 (Leaflet) ----------------
  const map = L.map('map', { zoomControl: true }).setView(center, 18);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);

  buildings.forEach((b) => {
    const poly = L.polygon(b.outline, { color: '#5b6478', weight: 1, fillColor: '#c9d3e6', fillOpacity: 0.55 }).addTo(map);
    poly.bindTooltip(`${b.name} (${b.id}관)`, { permanent: true, direction: 'center', className: '' });
    poly.on('click', () => { if (!$('coordMode').checked) show(`${b.id}:${b.levels[0]}`); });
  });

  edges.forEach((e) => {
    const A = nodes[e.a], B = nodes[e.b];
    if (A.level !== 'out' || B.level !== 'out') return;
    const ll = [[A.lat, A.lng], [B.lat, B.lng]];
    let style = { color: '#8b95a7', weight: 4, opacity: 0.8 };
    if (e.type === 'stairs') style = { color: '#8b95a7', weight: 4, dashArray: '4 6' };
    if (e.steep) style = { color: '#b07a3b', weight: 4 };
    if (e.construction) style = { color: '#e8770e', weight: 6, dashArray: '8 6' };
    const line = L.polyline(ll, style).addTo(map);
    if (e.note) line.bindTooltip(e.note);
    if (e.construction) {
      L.marker([(A.lat + B.lat) / 2, (A.lng + B.lng) / 2], {
        icon: L.divIcon({ html: '<div style="font-size:20px">🚧</div>', className: '', iconSize: [24, 24], iconAnchor: [12, 12] }),
      }).bindTooltip('공사중: ' + (e.note || '')).addTo(map);
    }
  });
  Object.values(nodes).filter((n) => n.level === 'out').forEach((n) => {
    L.circleMarker([n.lat, n.lng], { radius: 4, color: '#5b6478', fillColor: '#fff', fillOpacity: 1, weight: 2 }).bindTooltip(n.name).addTo(map);
  });

  const routeLayer = L.layerGroup().addTo(map);
  function drawRouteOnMap() {
    routeLayer.clearLayers();
    if (!current) return;
    const { route } = current;
    for (let i = 0; i < route.edges.length; i++) {
      const A = nodes[route.path[i]], B = nodes[route.path[i + 1]];
      if (A.level === 'out' && B.level === 'out') {
        const hi = activeStep >= 0 && current.steps[activeStep].nodes.includes(A.id) && current.steps[activeStep].nodes.includes(B.id);
        L.polyline([[A.lat, A.lng], [B.lat, B.lng]], { color: '#1f5bd8', weight: hi ? 9 : 7, opacity: hi ? 1 : 0.85 }).addTo(routeLayer);
      }
    }
    const S = nodes[route.path[0]], E = nodes[route.path[route.path.length - 1]];
    if (S.level === 'out') L.marker([S.lat, S.lng], { icon: pin('출발', '#12b76a') }).addTo(routeLayer);
    if (E.level === 'out') L.marker([E.lat, E.lng], { icon: pin('도착', '#d92d20') }).addTo(routeLayer);
    // 건물로 들어가는 지점 표시
    route.edges.forEach((e, i) => {
      if (e.type !== 'door') return;
      const o = [nodes[route.path[i]], nodes[route.path[i + 1]]].find((n) => n.level === 'out');
      L.marker([o.lat, o.lng], { icon: L.divIcon({ html: '<div style="font-size:18px">🚪</div>', className: '', iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(routeLayer);
    });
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
      if (sh.t) { s += textLines(sh.t[0], sh.t[1], sh.l, fs, 'var(--warn)'); return; }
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
      const label = sh.l || KIND_ICON[sh.k] || '';
      if (label && sh.k !== 'outline') s += textLines(cx, cy, label, !sh.l && KIND_ICON[sh.k] ? fs * 1.4 : fs, sh.k === 'gray' ? '#5b6478' : 'var(--muted)');
    });
    // 공사중인 계단
    const sNode = nodes[lv + ':S'];
    const blocked = edges.find((e) => e.construction && (e.a === sNode.id || e.b === sNode.id));
    if (blocked) s += textLines(sNode.x, sNode.y - fs * 2.5, '🚧 공사중: ' + blocked.note, fs, 'var(--warn)', 700);
    // 출입구
    Object.values(nodes).filter((n) => n.level === lv && n.kind === 'door').forEach((n) => { s += textLines(n.x, n.y, '🚪', fs * 2); });
    // 경로
    if (current) {
      const { route } = current;
      const sw = vw / 120, r = vw / 80;
      for (let i = 0; i < route.edges.length; i++) {
        const A = nodes[route.path[i]], B = nodes[route.path[i + 1]];
        if (A.level === lv && B.level === lv)
          s += `<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" stroke="var(--route)" stroke-width="${sw}" stroke-linecap="round" opacity=".9"/>`;
      }
      // 층 이동 지점
      route.edges.forEach((e, i) => {
        const A = nodes[route.path[i]], B = nodes[route.path[i + 1]];
        if ((e.type === 'elevator' || e.type === 'stairs') && (A.level === lv) !== (B.level === lv)) {
          const leaving = A.level === lv;
          const here = leaving ? A : B, other = leaving ? B : A;
          const fl = levelLabel(other.level).split(' ')[1];
          s += `<circle cx="${here.x}" cy="${here.y}" r="${r}" fill="var(--route)" stroke="#fff" stroke-width="${sw / 3}"/>`;
          s += textLines(here.x, here.y - r * 2.2, leaving ? `${e.type === 'elevator' ? '🛗' : '🪜'} ${fl}으로` : `${fl}에서 도착`, fs * 1.3, 'var(--route)', 700);
        }
      });
      const S = nodes[route.path[0]], E = nodes[route.path[route.path.length - 1]];
      if (S.level === lv) s += `<circle cx="${S.x}" cy="${S.y}" r="${r}" fill="#12b76a" stroke="#fff" stroke-width="${sw / 3}"/>` + textLines(S.x, S.y + r * 2.4, '출발', fs * 1.3, '#12b76a', 700);
      if (E.level === lv) s += `<circle cx="${E.x}" cy="${E.y}" r="${r}" fill="#d92d20" stroke="#fff" stroke-width="${sw / 3}"/>` + textLines(E.x, E.y + r * 2.4, '도착', fs * 1.3, '#d92d20', 700);
    }
    s += '</svg>';
    const head = `<div class="floorhead"><b>${bName(bid)} (${bid}관) · ${L}층</b>` +
      (f.plain ? '<span class="tag warn">평면도 사진 필요</span>' : '<span class="tag">안내도 사진을 단순화한 그림</span>') +
      (f.photo && photoOk[f.photo] ? `<a href="${f.photo}" target="_blank">원본 사진 보기</a>` : '') + '</div>';
    if (f.photo) probePhoto(f.photo);
    $('floor').innerHTML = head + s;
  }

  // ---------------- 보기 전환 ----------------
  function show(lv) {
    shownLevel = lv;
    const isOut = lv === 'out';
    $('map').style.visibility = isOut ? 'visible' : 'hidden';
    $('floor').style.display = isOut ? 'none' : 'flex';
    if (isOut) { map.invalidateSize(); drawRouteOnMap(); } else drawFloor(lv);
    renderTabs();
    const t = $('tabs').querySelector('button.on'); if (t) t.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  // ---------------- 경로 찾기 ----------------
  function run() {
    const from = $('from').value, to = $('to').value, box = $('result');
    box.hidden = false;
    if (from === to) { box.innerHTML = '<div class="err">출발지와 도착지가 같아요.</div>'; return; }
    const route = findRoute(from, to, PROFILES[profile].cost);
    if (!route) {
      current = null; renderTabs(); drawRouteOnMap();
      box.innerHTML = `<div class="err">'${PROFILES[profile].label}' 조건으로 갈 수 있는 길이 없어요. (공사 구간 때문일 수 있어요)</div>`;
      return;
    }
    const steps = buildSteps(route);
    current = { route, steps }; activeStep = -1;
    const nEV = route.edges.filter((e) => e.type === 'elevator').length;
    const nStairs = route.edges.filter((e) => e.type === 'stairs').length;
    const tags = [nEV ? `엘리베이터 ${nEV}회` : null, nStairs ? `계단 ${nStairs}구간` : '계단 없음'].filter(Boolean).join(' · ');
    const skipped = edges.filter((e) => e.construction).map((e) => e.note).join(', ');
    box.innerHTML = `
      <div class="summary"><b>약 ${fmt(route.time)}</b> · ${PROFILES[profile].label}<br><span class="m" style="color:var(--muted);font-size:13px">${tags}</span></div>
      <ol class="steps">${steps.map((st, i) => `<li data-i="${i}"><span class="ic">${st.icon}</span><div><div class="t">${st.text}</div><div class="m">${st.meta}</div></div></li>`).join('')}
        <li data-i="end"><span class="ic">🏁</span><div><div class="t">도착: ${nodes[to].name}</div></div></li></ol>
      ${skipped ? `<div class="cons-label" style="margin-top:8px;color:var(--warn)">🚧 공사 구간은 피해서 안내했어요: ${skipped}</div>` : ''}`;
    box.querySelectorAll('li').forEach((li) => li.onclick = () => {
      if (li.dataset.i === 'end') { activeStep = -1; show(nodes[to].level); return; }
      activeStep = +li.dataset.i;
      box.querySelectorAll('li').forEach((x) => x.classList.toggle('on', x === li));
      show(steps[activeStep].level);
    });
    show(nodes[from].level);
    if (nodes[from].level === 'out') {
      const pts = route.path.map((id) => nodes[id]).filter((n) => n.level === 'out').map((n) => [n.lat, n.lng]);
      if (pts.length > 1) map.fitBounds(pts, { padding: [40, 40] });
    }
  }
  $('goBtn').onclick = run;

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
    $('from').value = b.dataset.id; $('photoModal').classList.remove('open');
  };
  $('photoClose').onclick = () => $('photoModal').classList.remove('open');

  renderTabs();
})();
