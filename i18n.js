// =====================================================================
// 언어 설정 (한국어 / English)
// - 화면 글자(UI): 키 → [한국어, 영어]. 값이 함수면 숫자·이름을 넣어서 만듦
// - 데이터 이름(TERMS): data.js에 있는 한국어 이름 → 영어 이름 (없으면 한국어 그대로)
// - 고른 언어는 이 브라우저에 저장(localStorage 'cau-nav-lang').
//   처음 열 때는 주소의 ?lang=en / ?lang=ko → 저장된 값 → 휴대폰 언어(한국어가 아니면 영어) 순서로 정함
// - 관리용 기능(공사 구간 편집, 좌표 확인)은 한국어만
// =====================================================================
(function () {
  const KEY = 'cau-nav-lang';
  let lang = 'ko';
  try {
    const q = (location.search.match(/[?&]lang=(ko|en)\b/) || [])[1];
    const saved = localStorage.getItem(KEY);
    lang = q || (saved === 'en' || saved === 'ko' ? saved : ((navigator.language || 'ko').toLowerCase().startsWith('ko') ? 'ko' : 'en'));
  } catch (e) { /* 저장소를 못 쓰는 브라우저: 한국어 */ }

  const UI = {
    // ---- 페이지 / 첫 화면 ----
    title: ['중앙대 길찾기', 'CAU Campus Navigator'],
    splashAria: ['화면을 눌러 길찾기 시작', 'Tap the screen to start'],
    splashBubble: ['안녕하세요! 어디로 가볼까요?', 'Hello! Where would you like to go?'],
    splashTap: ['화면을 눌러 시작하세요', 'Tap anywhere to start'],
    puangAlt: ['푸앙이', 'Puang'],
    langBtn: ['🌐 English', '🌐 한국어'],
    langAria: ['Switch to English', '한국어로 바꾸기'],
    // ---- 설정 화면 ----
    sub: ['건물 안 엘리베이터까지 포함해 길을 찾습니다', 'Finds routes through buildings, including elevators'],
    demo: ['⚠️ 프로토타입이에요. 건물 위치는 OpenStreetMap 기준이고, 출입구 위치와 시간은 <b>추정값</b>이에요.',
      '⚠️ This is a prototype. Building locations come from OpenStreetMap; entrance locations and times are <b>estimates</b>.'],
    from: ['출발', 'From'],
    to: ['도착', 'To'],
    fromPh: ['출발지 검색 (예: 청룡연못)', 'Search start (e.g. Cheongnyong Pond)'],
    toPh: ['도착지 검색 (예: B413, 식당, 303관)', 'Search destination (e.g. B413, cafeteria, 303)'],
    gpsBtn: ['GPS로 현재 위치에서 출발', 'Start from my location (GPS)'],
    photoBtn: ['사진으로 현재 위치 찾기', 'Find my location from a photo'],
    swapBtn: ['출발·도착 바꾸기', 'Swap start and destination'],
    myState: ['지금 내 상태', 'How are you getting around?'],
    go: ['경로 찾기', 'Find route'],
    sheetPlan: ['출발·도착 설정', 'Start & destination'],
    sheetRoute: ['경로 안내', 'Route'],
    sheetGuide: ['한 단계씩 안내', 'Step by step'],
    sheetHide: ['패널 숨기기', 'Hide panel'],
    sheetShow: ['패널 펼치기', 'Show panel'],
    editAria: ['출발·도착 다시 설정', 'Change start and destination'],
    // ---- 사용자 상태 ----
    p_shortest: ['최단 경로', 'Fastest'], pd_shortest: ['가장 빨리 도착', 'Arrive soonest'],
    p_nostairs: ['계단 불가', 'No stairs'], pd_nostairs: ['휠체어·유모차·짐', 'Wheelchair, stroller, luggage'],
    p_easy: ['쉬운 경로', 'Easy route'], pd_easy: ['계단·오르막 최소화', 'Fewest stairs and slopes'],
    p_rain: ['비 오는 날', 'Rainy day'], pd_rain: ['실외 구간 최소화', 'Stay indoors more'],
    // ---- 장소 이름 꾸미기 ----
    outdoors: ['외부', 'Outdoors'],
    outside: ['바깥', 'Outdoors'],
    bldg: [(b) => `${b}관`, (b) => `Bldg ${b}`],
    floor: [(L) => `${L}층`, (L) => (/^B/.test(L) ? L : `${L}F`)],
    levelLabel: [(b, L) => `${b}관 ${L}층`, (b, L) => `Bldg ${b} · ${/^B/.test(L) ? L : L + 'F'}`],
    placePrefix: [(name, b, L) => `${name}(${b}관) ${L}층`, (name, b, L) => `${name} (${b}) ${/^B/.test(L) ? L : L + 'F'}`],
    groupBuilding: [(name, b) => `${name} (${b}관)`, (name, b) => `${name} (${b})`],
    sugGroup: [(name, L) => `${name} · ${L}층`, (name, L) => `${name} · ${/^B/.test(L) ? L : L + 'F'}`],
    noPlace: ['찾는 장소가 없어요. 건물 이름·층·방 번호로 찾아보세요.', 'No matching place. Try a building name, floor or room number.'],
    // ---- 시간 ----
    sec: [(n) => `${n}초`, (n) => `${n} sec`],
    min: [(n) => `${n}분`, (n) => `${n} min`],
    about: [(x) => `약 ${x}`, (x) => `about ${x}`],
    // ---- 안내 문장 ----
    byElevator: [(a, b) => `엘리베이터로 ${a} → ${b}`, (a, b) => `Take the elevator ${a} → ${b}`],
    byStairs: [(a, b) => `계단으로 ${a} → ${b}`, (a, b) => `Take the stairs ${a} → ${b}`],
    enter: [(n) => `${n}로 들어가기`, (n) => `Go in through ${n}`],
    exit: [(n) => `${n}로 나가기`, (n) => `Go out through ${n}`],
    walkTo: [(n) => `${n}까지 이동`, (n) => `Walk to ${n}`],
    hasStairs: ['계단 포함', 'includes stairs'],
    hasSlope: ['오르막 포함', 'includes a slope'],
    hintEv: ['평면도의 🛗 표시가 엘리베이터예요', 'The 🛗 mark on the floor plan is the elevator'],
    hintSt: ['평면도의 🪜 표시가 계단이에요', 'The 🪜 mark on the floor plan is the stairs'],
    hintDoor: ['🚪 표시가 출입구예요', 'The 🚪 mark is the entrance'],
    hintOut: ['지도의 굵은 파란 선을 따라가세요', 'Follow the thick blue line on the map'],
    hintIn: ['평면도의 파란 선을 따라가세요', 'Follow the blue line on the floor plan'],
    // ---- 경로 결과 ----
    same: ['출발지와 도착지가 같아요.', 'Start and destination are the same.'],
    noRoute: [(p) => `'${p}' 조건으로 갈 수 있는 길이 없어요. (공사 구간 때문일 수 있어요)`, (p) => `No route found for '${p}'. (It may be blocked by construction.)`],
    evCount: [(n) => `엘리베이터 ${n}회`, (n) => `elevator ×${n}`],
    stCount: [(n) => `계단 ${n}구간`, (n) => `stairs ×${n}`],
    noStairs: ['계단 없음', 'no stairs'],
    guideStart: ['▶ 한 단계씩 안내 시작', '▶ Start step-by-step guide'],
    profTitle: ['경로 단면도', 'Route profile'],
    profSub: ['옆에서 본 모습 · 높이는 대략', 'side view · heights are approximate'],
    arrive: [(n) => `도착: ${n}`, (n) => `Arrive: ${n}`],
    consAvoid: [(s) => `🚧 공사 구간은 피해서 안내했어요: ${s}`, (s) => `🚧 Construction avoided: ${s}`],
    // ---- 단면도 ----
    start: ['출발', 'Start'],
    end: ['도착', 'End'],
    arriveIn: [(x) => `약 ${x} 뒤 도착`, (x) => `arrive in about ${x}`],
    lgOut: ['바깥 걷기', 'outdoor'], lgIn: ['건물 안', 'indoor'], lgEv: ['엘리베이터', 'elevator'], lgSt: ['계단', 'stairs'],
    // ---- 한 단계씩 안내 ----
    gvStep: [(i, n) => `${i} / ${n} 단계`, (i, n) => `Step ${i} of ${n}`],
    gvArrived: ['도착', 'Arrived'],
    gvLeft: [(x) => `남은 시간 약 ${x}`, (x) => `about ${x} left`],
    gvDone: ['수고했어요! 목적지에 도착했어요.', 'Well done! You have arrived.'],
    gvNextIs: [(s) => `다음: ${s}`, (s) => `Next: ${s}`],
    gvNextEnd: [(n) => `다음: 도착 (${n})`, (n) => `Next: arrive (${n})`],
    gvAgain: ['처음부터 다시', 'Start over'],
    gvArriveBtn: ['도착 ▶', 'Arrive ▶'],
    gvNextBtn: ['다음 ▶', 'Next ▶'],
    gvPrevBtn: ['◀ 이전', '◀ Back'],
    gvExit: ['✕ 끝내기', '✕ Close'],
    // ---- 평면도 ----
    fpConstruction: [(n) => `🚧 공사중: ${n}`, (n) => `🚧 Closed: ${n}`],
    fpHere: ['지금 여기', 'You are here'],
    fpTo: [(f) => `${f}으로`, (f) => `to ${f}`],
    fpFrom: [(f) => `${f}에서 도착`, (f) => `from ${f}`],
    fpNeedPhoto: ['평면도 사진 필요', 'Floor plan photo needed'],
    fpSimplified: ['안내도 사진을 단순화한 그림', 'Simplified from a directory photo'],
    fpSimpleGuide: ['간단한 안내 그림', 'Simple guide drawing'],
    fpOriginal: ['원본 사진 보기', 'View original photo'],
    fpFit: ['🔍 화면에 맞추기', '🔍 Fit to screen'],
    fpZoom: ['🔍 크게 보기', '🔍 Enlarge'],
    toMap: ['← 지도', '← Map'],
    doorTitle: ['🚪 이 건물 출입구', '🚪 Entrances'],
    doorShort: ['출입구 있음', 'has an entrance'],
    doorNone: ['정보 없음', 'unknown'],
    // ---- 지도 ----
    campus: ['중앙대학교 서울캠퍼스', 'Chung-Ang University Seoul Campus'],
    northUp: ['북쪽을 위로', 'North up'],
    myLoc: ['내 위치 보기', 'Show my location'],
    consTip: [(n) => `공사중: ${n}`, (n) => `Closed: ${n}`],
    estimated: ['추정', 'est.'],
    legendRoute: ['추천 경로', 'Route'], legendStairs: ['계단', 'Stairs'], legendSlope: ['급경사', 'Steep slope'], legendCons: ['🚧 공사중', '🚧 Construction'],
    // ---- GPS ----
    gpsName: ['현재 위치 (GPS)', 'My location (GPS)'],
    gpsHere: ['현재 위치', 'My location'],
    gpsFar: [(m) => `캠퍼스에서 멀리 있어요 (가장 가까운 길까지 약 ${m}m). 캠퍼스 안에서 다시 시도해 주세요.`, (m) => `You are far from campus (about ${m} m to the nearest path). Please try again on campus.`],
    gpsFoundBad: [(m) => `현재 위치를 찾았어요. 오차가 커요 (약 ${m}m) — 건물 안이면 바깥에서 다시 해 보세요.`, (m) => `Location found, but it is inaccurate (about ${m} m). If you are indoors, try again outside.`],
    gpsFound: [(m) => `현재 위치를 찾았어요 (오차 약 ${m}m)`, (m) => `Location found (accuracy about ${m} m)`],
    gpsDenied: ['위치 권한이 꺼져 있어요. 브라우저 설정에서 이 사이트의 위치 허용을 켜 주세요.', 'Location permission is off. Please allow location for this site in your browser settings.'],
    gpsTimeout: ['위치를 찾는 데 시간이 너무 걸려요. 하늘이 보이는 곳에서 다시 해 보세요.', 'Finding your location is taking too long. Try again where you can see the sky.'],
    gpsFail: ['위치를 찾지 못했어요. 잠시 후 다시 해 보세요.', 'Could not find your location. Please try again shortly.'],
    gpsNoSupport: ['이 브라우저는 위치 기능을 지원하지 않아요.', 'This browser does not support location.'],
    gpsHttps: ['위치 기능은 https 주소에서만 작동해요.', 'Location only works on https addresses.'],
    gpsFinding: ['현재 위치를 찾는 중…', 'Finding your location…'],
    // ---- 사진 ----
    photoTitle: ['사진으로 위치 찾기', 'Find location from a photo'],
    photoAlt: ['찍은 사진', 'Your photo'],
    photoSub: ['사진 인식 기능은 다음 단계에서 연결할 예정이에요. 지금은 아래에서 현재 위치를 골라 주세요.', 'Photo recognition is coming later. For now, please pick your location below.'],
    close: ['닫기', 'Close'],
  };

  // data.js의 한국어 이름 → 영어 (건물 이름은 학교 영문 표기를 참고한 것, 일부는 추정)
  const TERMS = {
    // 길찾기 건물
    '서라벌홀': 'Seorabeol Hall', '법학관': 'Law Building', '100주년기념관': '100th Anniversary Hall',
    // 그 밖의 건물
    '중앙도서관': 'Central Library', '수림과학관': 'Surim Science Hall', '봅스트홀': 'Bobst Hall', '학생회관': 'Student Union',
    '영신관': 'Youngshin Hall', '대학원': 'Graduate School', '중앙문화예술관': 'Culture & Arts Center', '체육관': 'Gymnasium',
    '교수연구동': 'Faculty Research Bldg', '글로벌하우스': 'Global House', '전산정보관': 'IT Center', '본관': 'Main Building',
    '제2공학관': 'Engineering Bldg 2', '제1의학관': 'Medical Bldg 1', '제2의학관': 'Medical Bldg 2', '파이퍼홀': 'Pfeiffer Hall',
    '약학대학R&D센터': 'Pharmacy R&D Center', '창업보육관': 'Startup Incubator', '블루미르홀': 'Blue Mir Hall', '108관': 'Building 108',
    // 평면도·장소
    '평면도 사진이 아직 없어요': 'No floor plan photo yet', '엘리베이터': 'Elevator', '계단': 'Stairs', '출입구': 'Entrance',
    '출입구 (엘리베이터 앞)': 'Entrance (by the elevator)', '엘리베이터에서 나오면 바로 앞이 출입구예요': 'The entrance is right in front of the elevator',
    '엘리베이터가 바깥과 바로 이어져 있어요': 'The elevator opens straight to the outside', '유리 지붕 통로': 'Glass-roofed walkway', '복도': 'Hallway', '로비': 'Lobby', '강의실': 'Classroom',
    '교수실': 'Faculty\nOffice', '영어전용\n강의실': 'English\nonly\nclass', '교육학과\n컴퓨터\n실습실': 'Education\nComputer\nLab',
    '장애\n학생\n휴게실': 'Disabled\nStudent\nLounge', '교육\n학과\n사무실': 'Educ.\nDept.\nOffice', '수위실': 'Guard',
    '사범대\n학생회실': 'Education\nStudent\nCouncil', '수업행동\n분석실2': 'Teaching\nAnalysis 2', '수업행동\n분석실1': 'Teaching\nAnalysis 1',
    '한국어\n교육과정\n강의실': 'Korean\nProgram\nClass', '휴게\n상담': 'Lounge\nCounsel', '영교\n사무': 'Eng.Ed\nOffice',
    '영어교육과\n학생회실': 'English Ed.\nStudent\nCouncil', '교육대학원\n총학생회실': 'Grad. Educ.\nStudent\nCouncil',
    '사회복지\n실습실': 'Social\nWork Lab', '사범대 학생회실': 'Education Student Council', '장애학생 휴게실': 'Disabled Student Lounge',
    '한국어교육과정 강의실': 'Korean Program Classroom', '휴게공간': 'Lounge', '잉글리쉬\n클리닉': 'English\nClinic',
    '(교양)\n교강사휴게실': 'Instructor\nLounge', '다빈치교양대학\n학장실': "Da Vinci College\nDean's Office",
    '다빈치교양대학 교학지원팀': 'Da Vinci College Academic Office', '법학전문대학원 교학지원팀': 'Law School Academic Office',
    '부속실': 'Annex', '법학과\n사무실': 'Law\nDept.\nOffice', '법학전문\n대학원\n원장실': "Law\nSchool\nDean", '강사\n휴게실': 'Lecturer\nLounge',
    'CAU\n로펌': 'CAU\nLaw Firm', '참법률\n가지도\n센터': 'Legal\nMentor\nCenter', '교수\n휴게실': 'Faculty\nLounge',
    '겸임·초빙\n교수실': 'Adjunct\nFaculty', '교수회의실': 'Faculty Meeting Room', '법학과 사무실': 'Law Dept. Office',
    '잉글리쉬클리닉': 'English Clinic', '식당': 'Cafeteria', 'SW교육\n첨단강의실3': 'SW Smart\nClass 3', 'SW교육\n첨단강의실4': 'SW Smart\nClass 4',
    '교수\n협의회': 'Faculty\nCouncil', 'SW교육\n첨단\n강의실5': 'SW\nSmart\nClass 5', '어준선 홀': 'Eo Jun-seon Hall',
    '학생편의시설': 'Student Amenities', '방호실': 'Security', 'SW교육 첨단강의실3': 'SW Smart Classroom 3',
    '카페드림 (105)': 'Cafe Dream (105)', '소공연장\n(101)': 'Small Theater\n(101)', '소공연장 (101)': 'Small Theater (101)',
    '지하주차장': 'Underground Parking', '차량출입구': 'Car Entrance', '장애학생지원센터 (B304)': 'Disability Support Center (B304)',
    '건강센터 (B305)': 'Health Center (B305)', 'SW융합PC실1 (B310)': 'SW PC Lab 1 (B310)',
    '학생식당\n(참슬기)': 'Student\nCafeteria\n(Chamseulgi)', '참슬기 학생식당': 'Chamseulgi Student Cafeteria', '우편취급국 (B413)': 'Post Office (B413)',
    // 바깥 장소
    '청룡연못': 'Cheongnyong Pond', '청룡연못 서쪽 길': 'Path west of Cheongnyong Pond', '계단 아래': 'Bottom of the stairs', '계단 위': 'Top of the stairs',
    '서라벌홀 북쪽 길': 'Path north of Seorabeol Hall', '서라벌홀 4층 출입구 앞': 'Outside Seorabeol Hall 4F entrance',
    '법학관 B1층 출입구 앞': 'Outside Law Building B1 entrance', '청룡연못 동쪽 길': 'Path east of Cheongnyong Pond', '서라벌홀 옆 길': 'Path beside Seorabeol Hall',
    '서라벌홀 2층 출입구 앞 (전산정보관 쪽)': 'Outside Seorabeol Hall 2F entrance (IT Center side)', '서라벌홀 남쪽 길': 'Path south of Seorabeol Hall',
    '법학관 6층 출입구 앞': 'Outside Law Building 6F entrance', '법학관 남쪽 길': 'Path south of Law Building', '100주년기념관 앞': 'In front of 100th Anniversary Hall',
    '100주년기념관 1층 출입구 앞': 'Outside 100th Anniversary Hall 1F entrance',
    '중앙도서관 남쪽 길': 'Road south of Central Library', '중앙도서관 서쪽 길': 'Road west of Central Library',
    '제2공학관·봅스트홀 가는 길': 'Road to Engineering Bldg 2 & Bobst Hall', '봅스트홀 가는 길': 'Road to Bobst Hall',
    '봅스트홀 앞 길': 'Road in front of Bobst Hall', '신공학관 건축': 'New Engineering Building construction',
    // 공사·점검 메모
    '야외 계단': 'Outdoor stairs', '보행로 공사 (예시)': 'Walkway construction (example)', '계단 보수 공사 (예시)': 'Stair repair (example)',
    '엘리베이터 점검중': 'Elevator under maintenance', '계단 공사': 'Stair construction', '보행로 공사': 'Walkway construction', '공사중': 'Construction',
  };

  const I = {
    get lang() { return lang; },
    t(k, ...a) { const v = UI[k]; if (!v) return k; const x = v[lang === 'en' ? 1 : 0]; return typeof x === 'function' ? x(...a) : x; },
    tr(s) { return lang === 'en' && s != null && TERMS[s] != null ? TERMS[s] : s; },
    setLang(l) { lang = l; try { localStorage.setItem(KEY, l); } catch (e) { /* 저장 실패해도 화면은 바뀜 */ } },
    // 정적 글자: data-i18n(글자), data-i18n-html(HTML), data-i18n-ph(입력칸 안내), data-i18n-title, data-i18n-aria, data-i18n-alt
    applyStatic(root = document) {
      document.documentElement.lang = lang;
      document.title = I.t('title');
      root.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = I.t(e.dataset.i18n); });
      root.querySelectorAll('[data-i18n-html]').forEach((e) => { e.innerHTML = I.t(e.dataset.i18nHtml); });
      root.querySelectorAll('[data-i18n-ph]').forEach((e) => { e.placeholder = I.t(e.dataset.i18nPh); });
      root.querySelectorAll('[data-i18n-title]').forEach((e) => { e.title = I.t(e.dataset.i18nTitle); });
      root.querySelectorAll('[data-i18n-aria]').forEach((e) => { e.setAttribute('aria-label', I.t(e.dataset.i18nAria)); });
      root.querySelectorAll('[data-i18n-alt]').forEach((e) => { e.alt = I.t(e.dataset.i18nAlt); });
    },
    TERMS,
  };
  window.I18N = I;
})();
