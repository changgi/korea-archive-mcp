/*!
 * KO/EN bilingual switch — dictionary overlay, zero network requests.
 *
 *   <script src="i18n.js" data-theme="light" data-slot=".topbar__inner" defer></script>
 *
 * Reads ?lang=en · writes <html lang="en" data-lang="en"> so hub-nav.js follows.
 * The KO/EN control sits in the page header (data-slot) and falls back to a fixed pill.
 * Dictionary keys are Korean strings exactly as rendered; values are the English edition.
 * Inline markup (<em>, <b>, <a>) is allowed in values.
 */
(function () {
  'use strict';

  var DICT = {
"(kind 8종 — 풀패키지·매거진·도움말·인용·해설) ·": "(8 kinds — full package, magazine, guide, citation, commentary) ·",
"(검증 키워드+전략 6토픽) ·": "(verification keywords + 6 strategy topics) ·",
"(동시 교차수집) ·": "(simultaneous cross-collection) ·",
"(인접 채굴) ·": "(adjacent mining) ·",
"(한국사DB + 조선 심층 판독 9모드) ·": "(Korean history DB + 9 modes of deep Joseon reading) ·",
"(협약기관·OpenAPI) ·": "(partner institutions · OpenAPI) ·",
"0바이트 분석기": "Zero-byte analyzer",
"12 에이전트 회의": "12-agent council",
"1485–1986 원본 보기 →": "View the 1485–1986 originals →",
"3D 경제·수학": "3D economics & math",
"43개 채널 라이브 현황": "Live status, 43 channels",
"43개 채널 라이브 현황 보기": "See live status for all 43 channels",
"43채널 통합검색 MCP": "43-channel unified search MCP",
"500만 페이지 발굴": "5 million pages mined",
"8개국 43개 채널 · 1860~현대": "43 channels in 8 countries · 1860 to today",
"AWS 배포 키트": "AWS deploy kit",
"Claude Code라면 명령 한 줄 —": "With Claude Code, one command —",
"Claude(웹·모바일) → 설정 → 커넥터 →": "Claude (web or mobile) → Settings → Connectors →",
"Europeana 연구 동향": "Europeana research trends",
"G2 · 망분리 공공기록 워크벤치": "G2 · Air-gapped public-records workbench",
"G3 · 교육·강연·미디어": "G3 · Education, lectures & media",
"G4 · 개발·데이터 유틸": "G4 · Developer & data utilities",
"G5 · 허브·큐레이션": "G5 · Hub & curation",
"GitHub 저장소": "GitHub repository",
"KOREA ARCHIVE 통합검색": "KOREA ARCHIVE unified search",
"NARA-AI 11단계": "NARA-AI 11 steps",
"PDF 일괄 점검": "PDF Batch Analyzer",
"PDF→슬라이드": "PDF → slides",
"SAST 검사": "SAST scanning",
"SCI 논문·정본 수치": "SCI paper & canonical figures",
"SNS 운영 작업대": "Social OS workbench",
"© 2026 송창기 (Song, Chang-Gi) · KOREA ARCHIVE MCP v2.38 · 최종 갱신 2026-12-06": "© 2026 Changgi Song · KOREA ARCHIVE MCP v2.38 · last updated 2026-12-06",
"· MIT · MOU: KOREAN WAR ARCHIVES 6·25전쟁 아카이브센터": "· MIT · MOU: KOREAN WAR ARCHIVES",
"— 실물 기록만(AI 생성 인물·장면 금지) · 원문 대조 · 출처 명시 · 정정 공개. 통과 산출물에만 검증 낙관을 찍습니다.": "— real records only (no AI-generated people or scenes) · checked against the original · sources cited · corrections published. Only outputs that pass carry the verification stamp.",
"“○○ 풀패키지로 만들어줘”": "“make me the full package for …”",
"“창기창기 도와줘”": "“Changgi, help me”",
"● G1 · 기록 발굴·해외사료": "● G1 · Record discovery & overseas sources",
"「Chosen과 Joseon 사이」 →": "“Between Chosen and Joseon” →",
"강연 풀덱 403장": "403-slide lecture deck",
"강의 화면 확대": "Lecture view zoom",
"개 채널": "channels",
"갤러리": "Gallery",
"검증 원칙": "Verification principles",
"고문서 판독·빈칸 추정": "Old-document reading & lacuna inference",
"공공AX 발제 허브": "Public AX session hub",
"국내": "Korea",
"국내외 43개 기록관을 도구 20종으로 발굴·검증합니다. 매거진 보고서부터 카드뉴스·발표자료까지 산출물 12종을 만들어 드립니다. 매직 키워드: “○○ 풀패키지로 만들어줘” · “창기창기 도와줘”": "We discover and verify records across 43 archives at home and abroad with 20 tools, then turn them into 12 kinds of output, from magazine reports to card news and presentations. Magic keywords: “make me the full package for …” · “Changgi, help me”",
"기관 통합 대시보드": "Institution dashboard",
"기관변천사": "Institutional history",
"기록물 무결성 검사": "Record integrity check",
"기록물·지식 AI 워크스페이스": "Records & knowledge AI workspace",
"기록이 AI 비서": "Recordi AI assistant",
"기록잇다 — 즉석 검색": "Record-Itda — instant search",
"대화→한글 문서": "Chat → Hangul document",
"도구 20종": "20 tools",
"로그인·키 없이 바로 연결됩니다.": "Connects immediately, with no login and no key.",
"로그인도 API 키도 필요 없습니다. 아래 주소를 커넥터에 넣으면 바로 검색이 시작됩니다.": "No login and no API key. Paste the address below into your connector and search starts at once.",
"로컬 AI 게이트웨이": "Local AI gateway",
"모로코 연수 패키지": "Morocco training package",
"문자 발신 콘솔": "SMS sending console",
"미리보기 14유형 55컷": "14 formats, 55 frames preview",
"미분양 분석 스튜디오": "Unsold Housing Analyzer",
"반도체 대시보드": "Semiconductor dashboard",
"발굴 재현 파이프라인": "Discovery reproducibility pipeline",
"발굴→캐러셀": "Discovery → carousel",
"발표자료": "Presentations",
"보고서": "Reports",
"보존기간 45스킬": "45 retention skills",
"복원 사례 탐색": "Restoration case explorer",
"사용 안내": "Guide",
"사용 안내 (한국어)": "Guide (Korean)",
"사용 안내에서 보기 →": "See it in the guide →",
"서버 주소에": "As the server address, enter",
"설문 다지표 분석": "Survey Metric Studio",
"송창기 포트폴리오 · 전시 47점": "Changgi Song portfolio · 47 exhibits ↗",
"실물로 증명합니다": "proved with real artefacts",
"업무 영어 단어장": "Work English wordbook",
"에이전트 웹": "Agentic web",
"에이전트 웹 (Open Agentic Web)": "Agentic web (Open Agentic Web)",
"연결 / Connect": "Connect",
"예제 15선": "15 examples",
"원문정보 수집": "Public-document collection",
"유틸": "Utilities",
"일정→영상": "Schedule → video",
"입력": "and press enter",
"자막 4종 생성": "Four subtitle formats",
"전부 한 문장에서 나온 실제 산출물입니다. AI가 만든 인물·장면은 쓰지 않습니다.": "Every item below is a real output built from one sentence. No AI-generated people or scenes are used.",
"전시 영상 407개": "407 exhibition videos",
"정책 공지 찾기": "Policy notice finder",
"제품군": "Product suite",
"제품군 · 47": "Suite · 47",
"조선 강연 덱": "Joseon lecture deck",
"족보 CD 계보 열람": "Genealogy CD browser",
"종 도구": "tools",
"종 산출물": "outputs",
"주요 메뉴": "Main menu",
"지역균형 사업검색": "Regional Balance Finder",
"지하철 실시간": "Seoul Subway Live",
"채널 현황": "Channels",
"처리방침 신·구 대조": "Privacy Policy Redline",
"출처: 국가기록원·해외 43개 소장기관 원문 · 라이선스: MIT (공공누리 원문은 기관 조건 따름)": "Sources: originals from the National Archives of Korea and 43 holding institutions abroad · Licence: MIT (public-licence originals follow each institution's terms)",
"카드뉴스 스튜디오": "Cardnews Studio",
"카카오 PlayMCP 마켓에서 “KOREA ARCHIVE 통합검색” 검색으로도 연결됩니다.": "You can also connect from the Kakao PlayMCP market by searching for “KOREA ARCHIVE 통합검색”.",
"커스텀 커넥터 추가": "Add custom connector",
"통합검색": "unified search",
"플러그인 마켓": "Plugin market",
"필름 릴 원격 판독": "Remote film reel reading",
"한 문장으로 찾습니다": "found in one sentence",
"한강 강배 발굴 보고서": "Hangang riverboat discovery report",
"해외": "Overseas",
"해외 6 · 국내 9 · 유틸 5. 모든 응답에는 소장기관과 원문 주소가 붙습니다.": "6 overseas · 9 Korean · 5 utilities. Every answer carries the holding institution and the source URL.",
"회의 통번역": "Meeting interpretation",
"흩어진 한국의 기록,": "Korea's scattered records,",
"흩어진 한국의 기록을 한 문장으로 찾고, 검증된 산출물로 묶어 드리는 MCP 서버입니다.": "An MCP server that finds Korea's scattered records from one sentence and bundles them into verified outputs."
};
  var RULES = [["(\\d[\\d,]*)개 채널", "g", "$1 channels"], ["(\\d+)종 도구", "g", "$1 tools"], ["(\\d+)종 산출물", "g", "$1 outputs"], ["(\\d+)개국", "g", "$1 countries"], ["최종 갱신 ([\\d\\-.]+)", "g", "last updated $1"]];
  var TITLE_EN = "KOREA ARCHIVE — one-sentence search across 43 archives";
  var META_EN = {"description": "Remote MCP server that discovers Korea-related records across 43 archives at home and abroad with 20 tools, and packages verified outputs: magazine reports, card news, presentations, subtitles and more."};
  var SITE_CSS = "";

  var KO = /[\uac00-\ud7af]/;
  var KO_G = /[\uac00-\ud7af]/g;
  var script = document.currentScript || document.querySelector('script[src*="i18n.js"]');
  var ds = (script && script.dataset) || {};
  var theme = ds.theme || 'light';
  var slotSel = ds.slot || '';
  /* parts the site fills itself (chat messages, live output) are never rewritten */
  var SKIP_SEL = ds.skip || '';
  function skipped(el) {
    if (!SKIP_SEL || !el || !el.closest) return false;
    try { return !!el.closest(SKIP_SEL); } catch (e) { return false; }
  }

  var params;
  try { params = new URLSearchParams(location.search); } catch (e) { params = null; }

  /* Which language this visit uses — ① ?lang=ko|en  ② this site's saved choice
     ③ timezone / browser language (Asia/Seoul or ko-* → Korean, anywhere else → English). */
  var LSKEY = ds.ls || 'ls-lang';
  function store(v) { try { localStorage.setItem(LSKEY, v); } catch (e) {} }  // nextsast:ignore KR-GOV-KISA-4-03-EXCEPT-001 — localStorage 사용 불가(사생활 모드 등) 시 조용히 건너뛰는 의도적 가드
  function saved() { try { return localStorage.getItem(LSKEY); } catch (e) { return null; } }
  function autoLang() {
    try {
      var tz = '';
      try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}  // nextsast:ignore KR-GOV-KISA-4-03-EXCEPT-001 — Intl 미지원 환경 타임존 조회 실패 무시 — 언어 판정 기본값 사용
      var nl = String(navigator.language || (navigator.languages && navigator.languages[0]) || '').toLowerCase();
      return (tz === 'Asia/Seoul' || nl.indexOf('ko') === 0) ? 'ko' : 'en';
    } catch (e) { return 'ko'; }
  }
  function resolveLang() {
    var q = params ? String(params.get('lang') || '').toLowerCase() : '';
    if (q === 'en' || q === 'ko') { store(q); return q; }
    var s = saved();
    if (s === 'en' || s === 'ko') return s;
    return autoLang();
  }
  var LANG = resolveLang();
  var isEN = LANG === 'en';

  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

  function lookup(s) {
    var k = norm(s);
    if (!k || !KO.test(k)) return null;
    return Object.prototype.hasOwnProperty.call(DICT, k) ? DICT[k] : null;
  }

  /* Dynamic strings (counts, dates, numbers) — an ordered rule list per site. */
  /* 억원 → KRW with a readable magnitude (437억원 → KRW 43.7bn, 74,000억원 → KRW 7.4tn). */
  function eok(n) {
    if (!isFinite(n)) return null;
    var v, u;
    if (n >= 10000) { v = n / 10000; u = 'tn'; }
    else if (n >= 10) { v = n / 10; u = 'bn'; }
    else { v = n * 100; u = 'm'; }
    var d = v >= 100 ? 0 : 1;
    return 'KRW ' + v.toFixed(d).replace(/\.0$/, '') + u;
  }

  function ruleify(s) {
    if (!KO.test(s)) return null;
    var out = s;
    for (var i = 0; i < RULES.length; i++) {
      var r = RULES[i], fmt = r[3] || '';
      try {
        if (fmt === 'eok') {
          out = out.replace(new RegExp(r[0], r[1] || 'g'), function (m, g1) {
            var t = eok(parseFloat(String(g1).replace(/,/g, '')));
            return t == null ? m : t;
          });
        } else {
          out = out.replace(new RegExp(r[0], r[1] || 'g'), r[2]);
        }
      } catch (e) { /* noop */ }
    }
    /* Accept a partial rule pass when most of the Korean is gone — the echo of a
       user's own query (?q=진료기록부) legitimately stays in Korean. */
    if (out === s) return null;
    var before = (s.match(KO_G) || []).length, after = (out.match(KO_G) || []).length;
    return !after || after <= before * 0.4 ? out : null;
  }

  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'aria-description'];

  function applyAttrs(root) {
    var els = root.querySelectorAll('[placeholder],[aria-label],[title],[alt],[aria-description]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (skipped(el)) continue;
      for (var j = 0; j < ATTRS.length; j++) {
        var a = ATTRS[j], v = el.getAttribute(a);
        if (!v || !KO.test(v)) continue;
        var t = lookup(v) || ruleify(v);
        if (t != null) el.setAttribute(a, t);
      }
    }
  }

  /* A text node inside <pre>/<code> can hold several lines; translate line by line so the
     terminal layout and its indentation survive. */
  function applyLines(n) {
    var raw = n.nodeValue;
    if (raw.indexOf('\n') < 0) return null;
    var lines = raw.split('\n'), hit = false;
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(/^(\s*)([\s\S]*?)(\s*)$/);
      if (!m || !KO.test(m[2])) continue;
      var t = lookup(m[2]) || ruleify(m[2]);
      if (t != null) { lines[i] = m[1] + t + m[3]; hit = true; }
    }
    return hit ? lines.join('\n') : null;
  }

  function applyTextNodes(root) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var jobs = [], n, t, r;
    while ((n = walker.nextNode())) {
      if (!n.nodeValue || !KO.test(n.nodeValue)) continue;
      if (skipped(n.parentElement)) continue;
      t = lookup(n.nodeValue);
      if (t != null) { jobs.push([n, t, 1]); continue; }
      var pl = applyLines(n);
      if (pl != null) { jobs.push([n, pl, 0]); continue; }
      r = ruleify(n.nodeValue);
      if (r != null) jobs.push([n, r, 0]);
    }
    for (var i = 0; i < jobs.length; i++) {
      if (!jobs[i][2]) { jobs[i][0].nodeValue = jobs[i][1]; continue; }
      var raw = jobs[i][0].nodeValue;
      var lead = (raw.match(/^\s*/) || [''])[0];
      var trail = (raw.match(/\s*$/) || [''])[0];
      jobs[i][0].nodeValue = lead + jobs[i][1] + trail;
    }
  }

  /* Block pass: a sentence split by inline markup (<b>, <br>, <em>) is matched whole.
     Interactive or media descendants are never replaced unless the EN edition carries
     its own <a> markup, so links, buttons, images and players keep working. */
  var BLOCK_SEL = 'h1,h2,h3,h4,h5,h6,p,li,td,th,summary,figcaption,dt,dd,blockquote,caption,label,div,strong,em,b,small';
  var GUARD = 'a,button,input,select,textarea,img,svg,video,iframe,audio,[role="button"],[onclick]';
  /* never rewrite a container the site renders into (charts, tables, id'd nodes):
     replacing its innerHTML destroys the nodes its own script still holds. */
  var KEEP = 'canvas,svg,[id],table,ul,ol,pre,code';

  function applyBlocks(root) {
    var els = root.querySelectorAll(BLOCK_SEL);
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (!el.children.length) continue;
      if (skipped(el)) continue;
      if (!KO.test(el.textContent)) continue;
      var t = lookup(el.innerText) || lookup(el.textContent);
      if (t == null) continue;
      if (el.querySelector(KEEP)) continue;
      if (el.querySelector(GUARD) && t.indexOf('<a ') === -1 && t.indexOf('<button') === -1) continue;
      el.innerHTML = t;  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — 번역 사전(정적 상수)의 값만 대입 — kofiu-ai-lecture-2026 i18n.js와 같은 패턴
    }
  }

  function setMeta() {
    if (!isEN) return;
    if (TITLE_EN && document.title !== TITLE_EN) document.title = TITLE_EN;
    for (var k in META_EN) {
      if (!Object.prototype.hasOwnProperty.call(META_EN, k)) continue;
      var el = document.querySelector('meta[name="' + k + '"],meta[property="' + k + '"]');
      if (el) el.setAttribute('content', META_EN[k]);
    }
  }

  function applyAll() {
    applyBlocks(document.body);
    applyTextNodes(document.body);
    applyAttrs(document.body);
    setMeta();
    document.documentElement.lang = 'en';
    document.documentElement.setAttribute('data-lang', 'en');
    /* <head> 선행 확정 스크립트(lang-boot)의 게이트 해제 — 번역이 끝난 뒤에 첫 페인트 */
    document.documentElement.removeAttribute('data-en-pending');
  }

  /* ── KO/EN control — header slot, fixed pill as fallback ─────────────────── */
  var CSS = '' +
    '.ls{--ls-line:rgba(127,127,127,.42);--ls-hover:rgba(127,127,127,.14);--ls-on:rgba(127,127,127,.20);' +
    '--ls-ink:#0f172a;color:var(--ls-ink);' +
    'display:inline-flex;align-items:center;gap:0;flex:0 0 auto;padding:2px;border:1px solid var(--ls-line);' +
    'border-radius:999px;font:800 12px/1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;' +
    'letter-spacing:.04em;vertical-align:middle}' +
    '.ls[data-ink="light"]{--ls-ink:#f5f7fa;--ls-line:rgba(255,255,255,.30);--ls-hover:rgba(255,255,255,.12);--ls-on:rgba(255,255,255,.18)}' +
    '.ls a{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0 10px;' +
    'border-radius:999px;color:var(--ls-ink);text-decoration:none;transition:background-color .18s,color .18s}' +
    '.ls a:hover{background:var(--ls-hover)}' +
    '.ls a:focus-visible{outline:2px solid currentColor;outline-offset:2px}' +
    '.ls a[aria-current="true"]{background:var(--ls-on);text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:2px}' +
    '.ls-sep{width:1px;height:14px;background:var(--ls-line)}' +
    '.ls .ls-d{display:contents}' +
    '.ls .ls-m{display:none}' +
    '@media (max-width:640px){.ls .ls-d{display:none}.ls .ls-m{display:inline-flex}}' +
    '#ls-fixed{position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:2147483000;' +
    'background:rgba(18,22,30,.86);color:#f8fafc;--ls-ink:#f8fafc;--ls-line:rgba(255,255,255,.32);' +
    '--ls-hover:rgba(255,255,255,.14);--ls-on:rgba(255,255,255,.22);' +
    '-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);box-shadow:0 6px 22px rgba(0,0,0,.28)}' +
    '#ls-fixed[data-inv="1"]{background:rgba(255,255,255,.92);color:#0f172a;--ls-ink:#0f172a;' +
    '--ls-line:rgba(15,23,42,.18);--ls-hover:rgba(15,23,42,.06);--ls-on:rgba(15,23,42,.12)}' +
    '@media print{.ls,#ls-fixed{display:none}}';

  function hrefFor(lang) {
    var u;
    try { u = new URL(location.href); } catch (e) { return '?lang=' + lang; }
    u.searchParams.set('lang', lang);
    return u.pathname + (u.search || '') + u.hash;
  }

  function esc(s) { return String(s).replace(/"/g, '%22').replace(/</g, '%3C'); }

  function buildSwitch() {
    if (document.getElementById('ls-fixed') || document.querySelector('.ls')) return;
    var st = document.createElement('style');
    st.textContent = CSS + SITE_CSS;
    document.head.appendChild(st);

    var box = document.createElement('div');
    box.className = 'ls';
    box.setAttribute('data-ink', ds.ink || 'dark');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', isEN ? 'Language' : 'Language / 언어');
    box.innerHTML =  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — 현재 페이지 링크(hrefFor→esc)와 정적 태그만 조합
      '<span class="ls-d">' +
      '<a href="' + esc(hrefFor('ko')) + '" lang="ko" hreflang="ko"' + (isEN ? '' : ' aria-current="true"') + '>KO</a>' +
      '<span class="ls-sep" aria-hidden="true"></span>' +
      '<a href="' + esc(hrefFor('en')) + '" lang="en" hreflang="en"' + (isEN ? ' aria-current="true"' : '') + '>EN</a>' +
      '</span>' +
      '<a class="ls-m" href="' + esc(hrefFor(isEN ? 'ko' : 'en')) + '" lang="' + (isEN ? 'ko' : 'en') + '"' +
      ' hreflang="' + (isEN ? 'ko' : 'en') + '" aria-label="' + (isEN ? 'View in Korean' : 'View in English') + '">' +
      (isEN ? 'KO' : 'EN') + '</a>';

    var host = null;
    if (slotSel) {
      try { host = document.querySelector(slotSel); } catch (e) { host = null; }
    }
    if (host) {
      host.appendChild(box);
    } else {
      box.id = 'ls-fixed';
      document.body.appendChild(box);
    }
    /* a click is the visitor's own choice — remember it (and keep the language in the URL) */
    Array.prototype.forEach.call(box.querySelectorAll('a'), function (a) {
      a.addEventListener('click', function () { store(a.getAttribute('hreflang') || (isEN ? 'ko' : 'en')); });
    });
  }

  function start() {
    if (isEN) applyAll();
    else document.documentElement.lang = 'ko';
    buildSwitch();
    if (!isEN) return;
    // dynamic content (React views, hub-nav, tab panels) — re-apply as it appears
    var pending = false;
    var obs = new MutationObserver(function () {
      if (pending) return;
      pending = true;
      setTimeout(function () { pending = false; applyAll(); }, 60);
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function boot() {
    var delay = Number(ds.delay || 0);
    if (ds.when === 'load') setTimeout(start, delay || 150);
    else start();
  }
  if (document.readyState === 'complete') boot();
  else if (ds.when === 'load') window.addEventListener('load', boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
