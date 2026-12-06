'use client';
// 43개 채널 라이브 현황 + 1클릭 대표 질의 체험 — 값은 전부 실측이다.
// · 인벤토리: /api/channels (lib/channels.js 원본, MCP resource ka://channels와 같은 계산)
// · 상태: /api/channels/status → MCP source_profile('health') 실호출(42개 채널 골든 질의)
// · 질의: /api/channels/demo → MCP cross_search(format='csv') 실호출
// 화면에 채널·건수를 굳히지 않는다 — 서버가 주는 값만 그린다.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { compareMatrix, buildResearchReport, buildSearchDoc, buildCompareCsv, reportFileName, searchDocFileName, compareCsvFileName } from '../../lib/report_doc.js';
import { distribution, distributionLabel } from '../../lib/distribution.js';
import { citationsToBib, citationsToRis, citationBundle } from '../../lib/cite.js';
import { timelineGroups } from '../../lib/timeline.js';
import { basketKey, mergeBasket, removeFromBasket, basketStats, buildBasketDoc, basketDocFileName, basketMeta, BASKET_DOC_TITLE } from '../../lib/basket.js';
import { RESEARCH_PRESETS } from '../../lib/presets.js';
import { buildLink, parseLink, linkLabel } from '../../lib/channel_link.js';
import { summarizeHealth } from '../../lib/health_summary.js';
import { channelRows, themeRows, channelSummary, buildChannelStrategyDoc, strategyDocFileName } from '../../lib/channel_strategy.js';
import { buildRecordsCsv, recordsCsvFileName } from '../../lib/record_export.js';
import { RECENT_MAX, pushRecent, parseRecent, recentLabel, recentWhen, recentKey } from '../../lib/search_history.js';

const SNAP = '/channels-status-snapshot.json'; // 저장소에 커밋된 직전 실측(첫 화면용)
const LS = 'ka-channels-status-v1'; // 이 브라우저가 마지막으로 본 실측 — 다음 방문에 즉시 표시
const BASKET_LS = 'ka-basket-v1'; // 연구 바구니 — 여러 검색에 걸쳐 담은 기록(브라우저 밖으로 나가지 않는다)
const BASKET_META_LS = 'ka-basket-meta-v1'; // 📌 공문서 머리 정보(문서 제목·소속 기관명·작성자) — 이 브라우저에만
const BASKET_MAX = 200; // localStorage를 지키는 상한 — 넘으면 담지 않고 이유를 알린다
const RECENT_LS = 'ka-recent-search-v1'; // 🕘 최근 검색 히스토리(검색어·범위·선택 채널) — 이 브라우저에만, 최대 10건

const STATUS_LABEL = { green: '정상', amber: '연결·0건', red: '조회 실패', blocked: '기관 차단', self: '자체 저장소', none: '미점검' };
// 📊 분포 막대 색 — 막대와 칩이 같은 색을 쓰도록 한 곳에서 정한다
const INST_COLORS = ['#8a3033', '#b8892f', '#2f7d4f', '#4a5d73', '#6d4c7d', '#a9771b', '#5a6b7a'];
const TYPE_COLORS = { 문서: '#4a5d73', 사진: '#b8892f', 신문: '#8a3033', 영상: '#2f7d4f', 음성: '#6d4c7d', 유물: '#8a6a3f', 미상: '#b3a894' };
const KIND_LABEL = { domestic: '국내', intl: '국외', aggregator: '집계', intlOrg: '국제기구', self: '자체' };
const STATUS_FILTERS = [
  { id: 'all', label: '전체' },
  { id: 'ok', label: '정상' },
  { id: 'bad', label: '점검·차단' },
  { id: 'none', label: '미점검' },
];
const REGION_FILTERS = [
  { id: 'all', label: '전체' },
  { id: 'domestic', label: '국내' },
  { id: 'intl', label: '해외·국제기구' },
  { id: 'self', label: '자체' },
];
// 내보내기 열 — 화면과 같은 값만 쓴다(가공·추정 없음)
const EXPORT_FIELDS = [
  ['key', '채널키'], ['name', '기관명'], ['countryKo', '국가·권역'], ['kindKo', '구분'],
  ['statusLabel', '상태'], ['count', '응답건수'], ['ms', '응답시간(ms)'], ['gold', '대표질의'],
  ['keyEnv', '키환경변수'], ['keyOnLabel', '키설정'], ['message', '메시지'],
];

// 통합검색 프리셋 — 질의는 서버로 그대로 가고, 화면은 돌아온 값만 그린다
const SEARCH_PRESETS = [
  { q: '유관순', t: '독립운동' },
  { q: '의궤', t: '고문서·왕실' },
  { q: 'Korea armistice', t: '국제기구·정전' },
];
const SEARCH_SCOPES = [
  { id: 'all', label: '전체' },
  { id: 'kr', label: '국내' },
  { id: 'intl', label: '국외·국제기구' },
];
const SCOPE_LABEL = Object.fromEntries(SEARCH_SCOPES.map((o) => [o.id, o.label]));
// 다중 키워드 비교 — 최대 3개. 기본값은 서로 다른 성격의 세 기록군(독립운동·왕실 고문서·영토)
const COMPARE_PRESETS = [
  { id: 'default', label: '독립운동·고문서·영토', kws: ['유관순', '의궤', '독도'] },
  { id: 'intl', label: '국내외 대조', kws: ['안중근', '의궤', 'Korea armistice'] },
];
const MAX_KEYWORDS = 3;
const CITE_KINDS = [
  { id: 'kci', short: '① KCI 각주', label: 'KCI 학술 각주' },
  { id: 'doc', short: '② 공문서 출처', label: '공문서 출처 표기' },
  { id: 'bibtex', short: '③ BibTeX', label: 'BibTeX' },
];

const css = `
:root{
  --ink:#1a1611; --ink2:#3d352b; --sub:#6f6557; --paper:#f6f1e6; --card:#fffdf8;
  --line:#e2d9c7; --line2:#cfc3ab; --crimson:#8a3033; --crimson-d:#6d2427; --gold:#b8892f; --gold-ink:#8a6218; --gold-l:#e8b45a;
  --green:#2f7d4f; --amber:#a9771b; --red:#a5322f; --blocked:#6b5b4a; --self:#5a6b7a;
  --serif:Georgia,'Times New Roman',serif;
  --sans:'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',system-ui,sans-serif;
}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:var(--paper);color:var(--ink);font-family:var(--sans);-webkit-font-smoothing:antialiased}
body{overflow-x:hidden}
a{color:inherit}
.wrap{max-width:1240px;margin:0 auto;padding:0 26px}
.top{position:sticky;top:0;z-index:30;background:rgba(246,241,230,.92);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;gap:18px;height:62px}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none;font-weight:800;letter-spacing:.02em;white-space:nowrap}
.brand .seal{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:7px;background:var(--crimson);color:#f7eeda;font-family:var(--serif);font-size:15px;font-weight:700}
.brand em{font-style:normal;font-weight:600;color:var(--sub);font-size:13px;letter-spacing:.04em}
.top nav{margin-left:auto;display:flex;gap:6px;flex-wrap:wrap}
.top nav a{font-size:13px;font-weight:600;text-decoration:none;color:var(--ink2);padding:8px 11px;border-radius:7px}
.top nav a:hover{background:#efe7d6;color:var(--crimson)}

.hero{background:radial-gradient(1200px 420px at 78% -10%,#3a2a22 0%,#171412 55%,#12100e 100%);color:#efe6d6;padding:64px 0 54px;position:relative;overflow:hidden}
.hero::after{content:'';position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:38px 38px;pointer-events:none}
.hero .wrap{position:relative;z-index:2}
.kick{display:flex;align-items:center;gap:10px;font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:#c8b594;font-weight:700}
.kick .live-dot{width:8px;height:8px;border-radius:50%;background:#5fd08a;box-shadow:0 0 0 4px rgba(95,208,138,.16);animation:pulse 2.4s infinite}
@keyframes pulse{0%,100%{box-shadow:0 0 0 3px rgba(95,208,138,.18)}50%{box-shadow:0 0 0 8px rgba(95,208,138,.04)}}
/* 막대는 transform(scaleX)으로만 움직인다 — width 트랜지션은 레이아웃을 매 프레임 다시 계산한다 */
@keyframes growX{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.hero h1{margin:16px 0 14px;font-size:clamp(29px,4.1vw,50px);line-height:1.22;letter-spacing:-.015em;font-weight:800;color:#fbf6ea}
.hero h1 span{color:var(--gold-l)}
.hero .lede{max-width:760px;margin:0;color:#cdc1ad;line-height:1.8;font-size:16px;word-break:keep-all}
.hero .lede b{color:#f3e7cf}
.stats{display:flex;flex-wrap:wrap;gap:10px;margin-top:26px}
.stat{background:rgba(255,255,255,.05);border:1px solid rgba(232,180,90,.24);border-radius:10px;padding:11px 15px;min-width:132px}
.stat b{display:block;font-family:var(--serif);font-size:23px;color:var(--gold-l);line-height:1.1}
.stat span{display:block;font-size:12px;color:#b9ab93;margin-top:4px;letter-spacing:.02em}
.hero .hero-links{display:flex;gap:10px;flex-wrap:wrap;margin-top:24px}
.btn{display:inline-flex;align-items:center;gap:8px;padding:11px 18px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;border:1px solid transparent;cursor:pointer;font-family:inherit}
.btn.p{background:var(--gold-l);color:#231a0d}
.btn.p:hover{background:#f0c374}
.btn.g{background:transparent;color:#eadfc8;border-color:rgba(234,223,200,.35)}
.btn.g:hover{border-color:var(--gold-l);color:var(--gold-l)}

section.block{padding:34px 0 8px}
#channels,#demo,#search,#compare{scroll-margin-top:78px}
.live{background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:0 10px 30px rgba(60,45,25,.06);margin-top:-30px;position:relative;z-index:5;padding:20px 22px}
.live-h{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.live-h h2{margin:0;font-size:16px;font-weight:800;letter-spacing:.01em}
.live-h .when{font-size:13px;color:var(--sub)}
.live-h .when b{color:var(--ink)}
.live-h .btn.small{margin-left:auto;padding:9px 14px;font-size:13px;background:var(--crimson);color:#fff}
.live-h .btn.small:hover{background:var(--crimson-d)}
.live-h .btn.small[disabled]{opacity:.55;cursor:progress}
.meter{display:flex;height:12px;border-radius:99px;overflow:hidden;background:#eee6d6;margin:16px 0 12px;border:1px solid var(--line)}
.meter i{display:block;height:100%;transform-origin:left center;animation:growX .28s cubic-bezier(.2,.8,.2,1)}
.meter i.green{background:linear-gradient(90deg,#3f9a63,#2f7d4f)}
.meter i.amber{background:linear-gradient(90deg,#d3a13a,#a9771b)}
.meter i.red{background:linear-gradient(90deg,#c85450,#a5322f)}
.meter i.blocked{background:linear-gradient(90deg,#8d7b64,#6b5b4a)}
.meter i.none{background:#ddd2bd}
.tally{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:14px;color:var(--ink2)}
.tally span{display:inline-flex;align-items:center;gap:7px}
.tally b{font-family:var(--serif);font-size:16px}
.dot{width:9px;height:9px;border-radius:50%;display:inline-block;flex:0 0 auto;background:#c3b8a4}
.dot.green{background:var(--green)} .dot.amber{background:var(--amber)} .dot.red{background:var(--red)} .dot.blocked{background:var(--blocked)} .dot.self{background:var(--self)}
.dot.loading{background:var(--gold);animation:blink 1.1s infinite}
@keyframes blink{0%,100%{opacity:.35}50%{opacity:1}}
.legend{margin:10px 0 0;font-size:12.5px;color:var(--sub);line-height:1.7;word-break:keep-all}
.legend code{background:#f1e9d9;padding:1px 5px;border-radius:4px;font-size:12px}
.pipe{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;padding-top:12px;border-top:1px dashed var(--line2)}
.pipe span{font-size:12.5px;color:var(--ink2);background:#f4eddd;border:1px solid var(--line);border-radius:99px;padding:5px 11px}

h2.sec{font-size:22px;font-weight:800;letter-spacing:-.01em;margin:40px 0 6px}
p.sec-sub{margin:0 0 20px;color:var(--sub);font-size:16px;line-height:1.75;max-width:860px;word-break:keep-all}
.grp{margin:26px 0 6px}
.grp-h{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;padding-bottom:10px;border-bottom:2px solid var(--ink);margin-bottom:16px}
.grp-h .flag{font-size:19px;line-height:1}
.grp-h h3{margin:0;font-size:17px;font-weight:800;letter-spacing:.01em}
.grp-h .n{font-size:12.5px;font-weight:700;color:var(--crimson);background:#f2e4e0;border-radius:99px;padding:3px 9px}
.grp-h .kind{font-size:12.5px;color:var(--sub)}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(252px,1fr));gap:12px}
.ch{background:var(--card);border:1px solid var(--line);border-left:4px solid #c3b8a4;border-radius:10px;padding:13px 14px 12px;min-width:0;transition:transform .18s,box-shadow .18s,border-color .18s}
.ch:hover{transform:translateY(-2px);box-shadow:0 10px 22px rgba(70,50,25,.10)}
.ch.green{border-left-color:var(--green)} .ch.amber{border-left-color:var(--amber)} .ch.red{border-left-color:var(--red)}
.ch.blocked{border-left-color:var(--blocked)} .ch.self{border-left-color:var(--self)}
.ch-top{display:flex;align-items:center;gap:8px;min-width:0}
.ch-key{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;font-weight:700;color:var(--crimson);background:#f4e7e3;border-radius:5px;padding:2px 7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ch-ms{margin-left:auto;font-size:11.5px;color:var(--sub);white-space:nowrap;font-variant-numeric:tabular-nums}
.ch-name{margin:9px 0 0;font-size:15.5px;font-weight:700;line-height:1.45;word-break:keep-all;overflow-wrap:anywhere}
.ch-meta{margin:6px 0 0;font-size:15.5px;color:var(--sub);line-height:1.6;word-break:keep-all;overflow-wrap:anywhere}
.ch-meta .k{color:var(--green);font-weight:700}
.ch-meta .kx{color:var(--red);font-weight:700}
.ch-msg{margin:7px 0 0;font-size:14px;color:var(--ink2);line-height:1.6;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.ch-msg.warn{color:var(--red)} .ch-msg.block{color:var(--blocked)}
.pill{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;border-radius:99px;padding:2px 8px;background:#f1e9d9;color:var(--ink2);white-space:nowrap}

.demo-tabs{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0 14px}
.tab{flex:1 1 260px;text-align:left;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;cursor:pointer;font-family:inherit;color:var(--ink);transition:.18s;min-width:0}
.tab:hover{border-color:var(--line2);transform:translateY(-1px)}
.tab[aria-pressed="true"]{border-color:var(--crimson);background:#fff;box-shadow:0 8px 22px rgba(138,48,51,.10)}
.tab .t{display:flex;align-items:center;gap:8px;font-weight:800;font-size:15px}
.tab .t .no{font-family:var(--serif);font-size:13px;color:var(--gold-ink);font-weight:700}
.tab .q{display:block;margin:7px 0 3px;font-size:13px;color:var(--crimson);font-weight:700}
.tab .d{display:block;font-size:12px;color:var(--sub);line-height:1.55;word-break:keep-all}
.panel{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px 20px 20px;min-height:160px}
.panel-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px;color:var(--sub)}
.panel-h b{color:var(--ink)}
.panel-h .btn.small{margin-left:auto;padding:8px 13px;font-size:12.5px;background:#f1e9d9;color:var(--ink);border:1px solid var(--line)}
.panel-h .btn.small:hover{background:#e9dfcb}
.chan-chips{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 4px}
.chan-chip{font-size:11.5px;border:1px solid var(--line);border-radius:99px;padding:3px 9px;color:var(--ink2);background:#f8f3e7;white-space:nowrap}
.chan-chip b{color:var(--crimson);font-weight:700}
.chan-chip.zero{color:var(--sub);background:#f3eee2}
.chan-chip.zero b{color:var(--amber)}
.recs{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px;margin-top:14px}
.rec{border:1px solid var(--line);border-radius:10px;padding:13px 14px;background:#fff;min-width:0;display:flex;flex-direction:column;gap:7px}
.rec-tags{display:flex;gap:5px;flex-wrap:wrap}
.tag{font-size:10.5px;font-weight:700;letter-spacing:.02em;border-radius:4px;padding:2px 7px;background:#f1e9d9;color:var(--ink2)}
.tag.cross{background:#e6f0e8;color:var(--green)}
.rec h4{margin:0;font-size:13.6px;line-height:1.5;font-weight:700;word-break:keep-all;overflow-wrap:anywhere}
.rec h4 a{text-decoration:none}
.rec h4 a:hover{color:var(--crimson);text-decoration:underline}
.rec-meta{font-size:11.5px;color:var(--sub);line-height:1.5;word-break:keep-all;overflow-wrap:anywhere}
.empty{padding:26px 4px;color:var(--sub);font-size:15.5px;line-height:1.7}
.skel{height:96px;border-radius:10px;background:linear-gradient(100deg,#f3ecdd 30%,#faf5ea 50%,#f3ecdd 70%);background-size:220% 100%;animation:sh 1.3s infinite}
@keyframes sh{0%{background-position:100% 0}100%{background-position:-100% 0}}
.err{background:#fbeeec;border:1px solid #e8c7c3;color:#7d2b28;border-radius:10px;padding:12px 14px;font-size:13px;line-height:1.6}

footer{margin-top:56px;background:#171412;color:#cbbfa8;padding:44px 0 40px}
footer .wrap{display:grid;grid-template-columns:1.4fr 1fr;gap:26px}
footer h3{margin:0 0 10px;font-size:15px;color:#f4ecdd}
footer p{margin:0 0 12px;font-size:13px;line-height:1.8;max-width:520px}
.snippet{background:#0f0d0b;border:1px solid #3a3026;border-radius:9px;padding:12px 13px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:#e8c15c;overflow-x:auto;white-space:nowrap}
.copy{margin-top:9px;font-size:12px;background:#2a211a;border:1px solid #4a3d2f;color:#e8d9bf;border-radius:7px;padding:7px 12px;cursor:pointer;font-family:inherit}
.copy:hover{border-color:var(--gold-l);color:var(--gold-l)}
footer .fine{font-size:11.5px;color:#8d8171;line-height:1.8}
footer a{color:#e8c15c}

/* 필터·검색·내보내기 */
.filters{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:0 0 20px}
.f-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.f-row + .f-row{margin-top:10px}
.f-q{flex:1 1 250px;min-width:0;font:inherit;font-size:14px;padding:10px 12px;border:1px solid var(--line2);border-radius:8px;background:#fffdf8;color:var(--ink)}
.f-q::placeholder{color:#a2978a}
.f-q:focus{outline:2px solid rgba(138,48,51,.22);outline-offset:1px;border-color:var(--crimson)}
.f-actions{display:flex;gap:8px;flex-wrap:wrap;margin-left:auto}
.f-actions .btn{padding:9px 13px;font-size:12.5px;border:1px solid var(--line2);background:#f1e9d9;color:var(--ink)}
.f-actions .btn:hover{background:#e9dfcb;border-color:var(--line2)}
.f-actions .btn[disabled]{opacity:.45;cursor:not-allowed}
.f-lab{font-size:11.5px;font-weight:800;letter-spacing:.08em;color:var(--sub);white-space:nowrap;padding-right:2px}
.f-lab + .chip{margin-left:-2px}
.chip{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:12.5px;font-weight:700;padding:6px 11px;border-radius:99px;border:1px solid var(--line);background:#f8f3e7;color:var(--ink2);cursor:pointer;white-space:nowrap}
.chip b{font-family:var(--serif);font-size:12.5px;font-weight:700;color:var(--sub);font-variant-numeric:tabular-nums}
.chip:hover{border-color:var(--line2);color:var(--ink)}
.chip[aria-pressed="true"]{background:var(--crimson);border-color:var(--crimson);color:#fff}
.chip[aria-pressed="true"] b{color:#f8e6d2}
.f-sum{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:11px;padding-top:10px;border-top:1px dashed var(--line2);font-size:12.5px;color:var(--sub);line-height:1.6}
.f-sum b{color:var(--ink);font-family:var(--serif);font-size:14px}
.f-reset{font:inherit;font-size:12px;font-weight:700;color:var(--crimson);background:none;border:1px solid #e3cfc9;border-radius:7px;padding:4px 10px;cursor:pointer}
.f-reset:hover{background:#f7ece9}
.f-toast{color:var(--green);font-weight:700}

/* 채널별 응답 시간 바 */
.rt{height:5px;border-radius:99px;background:#efe7d8;margin:9px 0 0;overflow:hidden}
.rt i{display:block;height:100%;min-width:3px;border-radius:99px;background:#c3b8a4;transform-origin:left center;animation:growX .24s cubic-bezier(.2,.8,.2,1)}
.rt i.green{background:linear-gradient(90deg,#5aa878,#2f7d4f)}
.rt i.amber{background:linear-gradient(90deg,#d3a13a,#a9771b)}
.rt i.red{background:linear-gradient(90deg,#c85450,#a5322f)}
.rt i.blocked{background:linear-gradient(90deg,#8d7b64,#6b5b4a)}
.slow{margin-top:14px;padding-top:12px;border-top:1px dashed var(--line2)}
.slow-h{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;font-size:12.5px;font-weight:800;color:var(--ink2);margin-bottom:7px}
.slow-h em{font-style:normal;font-weight:500;color:var(--sub)}
.slow-row{display:flex;align-items:center;gap:9px;min-width:0;padding:3px 0;font-size:12px}
.slow-row .k{flex:0 0 auto;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;font-weight:700;color:var(--crimson)}
.slow-row .nm{flex:0 1 40%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink2)}
.slow-row .bar{flex:1 1 auto;max-width:680px;height:6px;border-radius:99px;background:#efe7d8;overflow:hidden}
.slow-row .bar i{display:block;height:100%;min-width:3px;border-radius:99px;background:linear-gradient(90deg,#d3a13a,#a9771b)}
.slow-row .ms{flex:0 0 62px;text-align:right;font-variant-numeric:tabular-nums;color:var(--ink);font-weight:700}
/* 📡 가용성·응답속도 요약 — 정상/주의/지연 + 유형별 */
.msum{margin-top:12px;padding-top:12px;border-top:1px dashed var(--line2);min-width:0}
.msum-h{display:flex;align-items:baseline;gap:8px 10px;flex-wrap:wrap;min-width:0}
.msum-t{font-size:12.5px;font-weight:800;color:var(--ink)}
.msum-at{font-size:11.8px;color:var(--sub);line-height:1.6}
.msum-at b{color:var(--ink2);font-variant-numeric:tabular-nums}
.msum-b{display:inline-flex;align-items:baseline;gap:5px;font-size:12px;font-weight:700;border-radius:99px;padding:3px 10px;border:1px solid var(--line);background:#fffdf8;color:var(--ink2)}
.msum-b b{font-family:var(--serif);font-size:14px;font-variant-numeric:tabular-nums}
.msum-b.ok{color:#255f3e;border-color:#cfe0d4;background:#f1f7f2}
.msum-b.ok b{color:var(--green)}
.msum-b.caution{color:#8a6218;border-color:#e8d9b4;background:#fbf5e6}
.msum-b.caution b{color:var(--amber)}
.msum-b.slow{color:var(--crimson);border-color:#e3cfc9;background:#fbf1ef}
.msum-b.slow b{color:var(--crimson)}
.msum-kinds{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px;min-width:0}
.msum-kd{display:inline-flex;align-items:center;gap:6px;font-size:11.6px;color:var(--ink2);background:#f7f1e4;border:1px solid var(--line);border-radius:6px;padding:4px 9px}
.msum-kd b{font-weight:800;color:var(--ink);font-variant-numeric:tabular-nums}
.msum-kd em{font-style:normal;color:var(--sub);font-variant-numeric:tabular-nums}
.msum-note{margin:9px 0 0;font-size:11.4px;line-height:1.75;color:var(--sub);word-break:keep-all}
.msum-note b{color:var(--ink2)}
.msum-note code{background:#f1e9d9;padding:1px 5px;border-radius:4px;font-size:11px}
/* 🎯 연구 목적별 채널 묶음 + 선택·링크 */
.picker{background:#fbf7ee;border:1px solid var(--line);border-radius:12px;padding:13px 15px;margin:0 0 14px;min-width:0}
.picker-h{display:flex;align-items:baseline;gap:8px 10px;flex-wrap:wrap;min-width:0}
.picker-t{font-size:13px;font-weight:800;color:var(--ink)}
.picker-n{font-size:11.8px;color:var(--sub);line-height:1.6}
.picker-n b{color:var(--ink);font-variant-numeric:tabular-nums}
.picker-copy{margin-left:auto;padding:9px 14px;font-size:12.5px;background:var(--crimson);color:#fff;border:1px solid var(--crimson)}
.picker-copy:hover{background:var(--crimson-d)}
.picker-row{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin-top:10px;min-width:0}
.pset{display:inline-flex;align-items:baseline;gap:6px}
.pset em{font-style:normal;font-weight:600;font-size:11px;color:var(--sub)}
.pset[aria-pressed="true"] em{color:#f3dcc6}
.picker-sel{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:10px;padding-top:10px;border-top:1px dashed var(--line2);min-width:0}
.picker-sel .chip .x{font-weight:800;opacity:.85}
.picker-note{margin:9px 0 0;font-size:11.4px;color:var(--sub);line-height:1.75;word-break:keep-all}
.picker-note b{color:var(--ink2)}
.picker-note code{background:#f1e9d9;padding:1px 5px;border-radius:4px;font-size:11px}
.picker-flash{margin:9px 0 0;font-size:12px;font-weight:700;color:var(--green);line-height:1.6}
.picker-flash.bad{color:var(--amber)}
/* 채널 카드의 선택 버튼 */
.ch-pick{align-self:flex-start;margin-top:10px;font:inherit;font-size:11.6px;font-weight:700;color:var(--ink2);background:#f8f3e7;border:1px solid var(--line);border-radius:7px;padding:5px 10px;cursor:pointer;white-space:nowrap}
.ch-pick:hover{border-color:var(--crimson);color:var(--crimson)}
.ch-pick.on{background:var(--crimson);border-color:var(--crimson);color:#fff}
/* 통합검색 + 3종 인용 각주 */
.search-box{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px 20px 20px;box-shadow:0 10px 30px rgba(60,45,25,.06)}
.s-row{display:flex;gap:8px;flex-wrap:wrap}
.s-q{flex:1 1 320px;min-width:0;font:inherit;font-size:15px;padding:12px 14px;border:1px solid var(--line2);border-radius:9px;background:#fffdf8;color:var(--ink)}
.s-q::placeholder{color:#a2978a}
.s-q:focus{outline:2px solid rgba(138,48,51,.22);outline-offset:1px;border-color:var(--crimson)}
.s-go{background:var(--crimson);color:#fff;border:1px solid var(--crimson);padding:12px 22px;border-radius:9px;font:inherit;font-weight:800;font-size:14.5px;cursor:pointer;white-space:nowrap}
.s-go:hover{background:var(--crimson-d)}
.s-go[disabled]{opacity:.55;cursor:progress}
.s-presets{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}
.s-presets .f-lab{font-size:11.5px}
.preset{font:inherit;font-size:12.5px;font-weight:700;padding:7px 12px;border-radius:99px;border:1px solid var(--line);background:#f8f3e7;color:var(--ink2);cursor:pointer;white-space:nowrap}
.preset b{font-weight:800;color:var(--crimson);font-size:12px;margin-left:4px}
.preset:hover{border-color:var(--line2);color:var(--ink)}
.preset[aria-pressed="true"]{background:var(--crimson);border-color:var(--crimson);color:#fff}
.preset[aria-pressed="true"] b{color:#f8e6d2}
.s-scope{display:flex;gap:6px;flex-wrap:wrap;margin-left:auto}
.s-note{margin:12px 0 0;font-size:12px;color:var(--sub);line-height:1.7;word-break:keep-all}
.s-note code{background:#f1e9d9;padding:1px 5px;border-radius:4px;font-size:11.5px}
.s-head{display:flex;align-items:baseline;gap:9px;flex-wrap:wrap;margin:16px 0 4px;font-size:13px;color:var(--sub);line-height:1.6}
.s-head b{color:var(--ink)}
.s-head .idx{font-family:var(--serif);font-size:13px;color:var(--gold-ink);font-weight:700}
.s-head .btn.small{margin-left:auto;padding:7px 12px;font-size:12px;background:#f1e9d9;color:var(--ink);border:1px solid var(--line)}
.s-head .btn.small:hover{background:#e9dfcb}
.s-chan{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 6px}
.s-chip{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;border:1px solid var(--line);border-radius:99px;padding:3px 9px;background:#f8f3e7;color:var(--ink2);white-space:nowrap}
.s-chip b{font-weight:800;font-variant-numeric:tabular-nums}
.s-chip.green{border-color:#bcd8c7;background:#eef6f0;color:#256040}
.s-chip.amber{border-color:#e8d6a8;background:#fbf4e2;color:#7d5a11}
.s-chip.red{border-color:#e5c2be;background:#fbeeec;color:#8a2f2b}
.s-fail{margin:8px 0 0;padding:10px 12px;border:1px solid #e8c7c3;background:#fbeeec;border-radius:9px;font-size:12.5px;color:#7d2b28;line-height:1.65;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.s-fail .btn.small{padding:6px 11px;font-size:12px;background:#fff;color:#8a2f2b;border:1px solid #d9aca7;margin-left:auto}
.s-fail .btn.small:hover{background:#f7dfdb}
.s-fail .btn.small[disabled]{opacity:.5;cursor:progress}
.s-zero{margin:6px 0 0;font-size:12px;color:var(--sub);line-height:1.65;word-break:keep-all}
.s-zero b{color:var(--amber)}
.cite-bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:2px;padding-top:9px;border-top:1px dashed var(--line2)}
.cite-lab{font-size:10.5px;font-weight:800;letter-spacing:.06em;color:var(--sub);white-space:nowrap}
.cb{font:inherit;font-size:11.5px;font-weight:700;padding:5px 9px;border-radius:7px;border:1px solid var(--line2);background:#f1e9d9;color:var(--ink);cursor:pointer;white-space:nowrap}
.cb:hover{border-color:var(--crimson);color:var(--crimson)}
.cb.on{background:var(--green);border-color:var(--green);color:#fff}
.cb.ghost{background:transparent;border-style:dashed;color:var(--sub)}
.cb.ghost:hover{color:var(--crimson);border-color:var(--crimson)}
/* 📋 1클릭 인용 복사 — 카드마다 한 번에 KCI · BibTeX · RIS */
.cb.primary{background:var(--crimson);border-color:var(--crimson);color:#fff;font-weight:800}
.cb.primary:hover{background:var(--crimson-d);border-color:var(--crimson-d);color:#fff}
.cb.primary.on{background:var(--green);border-color:var(--green);color:#fff}
.cite-flash{flex:1 1 100%;font-size:11.5px;font-weight:700;color:var(--green);line-height:1.5}
.cite-flash.bad{color:var(--red)}
.cite-prev{display:grid;gap:6px;margin-top:6px}
.cite-prev .cp{border:1px solid var(--line);background:#fbf7ee;border-radius:8px;padding:7px 9px;min-width:0}
.cite-prev .cp span{display:flex;align-items:center;gap:8px;font-size:10.5px;font-weight:800;color:var(--sub);letter-spacing:.05em;margin-bottom:3px}
.cite-prev .cp span button{font:inherit;font-size:10px;font-weight:700;letter-spacing:0;padding:2px 7px;border-radius:5px;border:1px solid var(--line2);background:#fff;color:var(--ink2);cursor:pointer;margin-left:auto}
.cite-prev .cp span button:hover{border-color:var(--crimson);color:var(--crimson)}
.cite-prev .cp code{display:block;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10.8px;line-height:1.6;color:var(--ink2);white-space:pre-wrap;word-break:break-word}
.cite-all{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;padding-top:12px;border-top:1px dashed var(--line2)}
/* 다중 키워드 비교 + 연구 보고서 */
.cmp-box{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px 20px 20px;box-shadow:0 10px 30px rgba(60,45,25,.06)}
.cmp-form{display:flex;gap:8px;flex-wrap:wrap;align-items:stretch}
.cmp-kws{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;flex:1 1 520px;min-width:0}
.cmp-kw{position:relative;min-width:0}
.cmp-kw span{position:absolute;top:7px;left:10px;font-size:10.5px;font-weight:800;letter-spacing:.05em;color:var(--gold-ink);pointer-events:none}
.cmp-kw input{width:100%;font:inherit;font-size:14px;padding:22px 12px 9px;border:1px solid var(--line2);border-radius:9px;background:#fffdf8;color:var(--ink)}
.cmp-kw input::placeholder{color:#a2978a}
.cmp-kw input:focus{outline:2px solid rgba(138,48,51,.22);outline-offset:1px;border-color:var(--crimson)}
.cmp-go{background:var(--crimson);color:#fff;border:1px solid var(--crimson);padding:12px 22px;border-radius:9px;font:inherit;font-weight:800;font-size:14.5px;cursor:pointer;white-space:nowrap;align-self:stretch}
.cmp-go:hover{background:var(--crimson-d)}
.cmp-go[disabled]{opacity:.55;cursor:progress}
.cmp-presets{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}
.cmp-prog{display:flex;gap:6px;flex-wrap:wrap;margin-top:12px}
.cmp-st{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;border:1px solid var(--line);border-radius:99px;padding:5px 10px;background:#f8f3e7;color:var(--ink2);white-space:nowrap;max-width:100%}
.cmp-st b{font-weight:800;color:var(--crimson);overflow:hidden;text-overflow:ellipsis;max-width:12em}
.cmp-st.running{border-color:var(--crimson);background:#fff;color:var(--crimson)}
.cmp-st.ok{border-color:#bcd8c7;background:#eef6f0;color:#256040}
.cmp-st.ok b{color:#256040}
.cmp-st.fail{border-color:#e5c2be;background:#fbeeec;color:#8a2f2b}
.cmp-st.fail b{color:#8a2f2b}
.cmp-st.wait{color:var(--sub)}
.cmp-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin:18px 0 8px;font-size:13px;color:var(--sub);line-height:1.6}
.cmp-head b{color:var(--ink)}
.cmp-head .btn.small{padding:9px 14px;font-size:12.5px;background:var(--green);color:#fff;border:1px solid var(--green)}
.cmp-acts{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto}
.cmp-head .btn.small:hover{background:#276a42}
.cmp-head .btn.small[disabled]{opacity:.5;cursor:not-allowed}
.cmp-sort{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}
.cmp-scroll{overflow-x:auto;border:1px solid var(--line);border-radius:10px;background:#fff;-webkit-overflow-scrolling:touch}
table.cmp{width:100%;min-width:600px;border-collapse:collapse;font-size:12.5px}
.cmp thead th{position:sticky;top:0;background:#efe7d6;color:var(--ink2);font-size:11.5px;font-weight:800;text-align:right;padding:8px 10px;border-bottom:1px solid var(--line2);white-space:nowrap}
.cmp thead th.na{text-align:left}
.cmp thead th em{display:block;font-style:normal;font-weight:700;color:var(--crimson);font-size:11px}
.cmp tbody td{padding:6px 10px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.cmp tbody td.na{text-align:left;white-space:normal}
.cmp tbody td .k{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;color:var(--crimson);background:#f4e7e3;border-radius:4px;padding:1px 5px;margin-right:6px}
.cmp tbody td .nm{font-size:11.8px;color:var(--ink2);word-break:keep-all}
.cmp tbody td.hit{font-weight:800;color:var(--green)}
.cmp tbody td.zero{color:var(--amber)}
.cmp tbody td.none{color:#b0a696}
.cmp tbody td.sum{font-weight:800;color:var(--ink);background:#f8f3e7}
.cmp tbody tr:hover td{background:#fbf7ee}
.cmp tbody tr:hover td.sum{background:#f3ecdc}
.cmp tfoot td{padding:8px 10px;background:#efe7d6;font-weight:800;border-top:1px solid var(--line2);text-align:right;white-space:nowrap}
.cmp tfoot td.na{text-align:left;white-space:normal}
.cmp-note{margin:10px 0 0;font-size:11.8px;color:var(--sub);line-height:1.7;word-break:keep-all}
.cmp-legend{display:flex;gap:6px 14px;flex-wrap:wrap;margin:8px 0 0;font-size:11.5px;color:var(--sub)}
.cmp-legend i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px}
/* 📊 검색 결과 분포 — 소장기관·자료유형 100% 누적 막대 + 상위 기관 칩 */
.dist{margin:10px 0 2px;padding:12px 13px 11px;border:1px solid var(--line);border-radius:11px;background:#fbf7ee;min-width:0}
.dist-h{display:flex;align-items:baseline;gap:9px;flex-wrap:wrap;margin-bottom:9px;min-width:0}
.dist-t{font-size:12.5px;font-weight:800;letter-spacing:.01em;color:var(--ink)}
.dist-n{font-size:11.8px;color:var(--sub);line-height:1.5}
.dist-n b{color:var(--ink);font-variant-numeric:tabular-nums}
.dist-row{display:flex;align-items:center;gap:9px;min-width:0}
.dist-row + .dist-row{margin-top:9px;padding-top:9px;border-top:1px dashed var(--line2)}
.dist-lab{flex:0 0 52px;font-size:11px;font-weight:800;letter-spacing:.02em;color:var(--sub);white-space:nowrap}
.dist-bar{display:flex;flex:1 1 auto;height:14px;min-width:0;border:1px solid var(--line);border-radius:99px;overflow:hidden;background:#eee6d6}
.dist-bar i{display:block;min-width:0;height:100%}
.dist-bar i + i{box-shadow:inset 1px 0 0 rgba(255,253,248,.6)}
.dist-chips{display:flex;flex-wrap:wrap;gap:5px;margin:7px 0 0 61px;min-width:0}
.dist-chip{display:inline-flex;align-items:center;gap:5px;max-width:100%;min-width:0;font-size:11.2px;font-weight:700;color:var(--ink2);background:#fff;border:1px solid var(--line);border-radius:99px;padding:2px 8px 2px 6px}
.dist-chip .sw{flex:0 0 auto;width:8px;height:8px;border-radius:2px}
.dist-chip .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:158px}
.dist-chip b{font-weight:800;color:var(--ink);font-variant-numeric:tabular-nums}
.dist-chip em{font-style:normal;font-weight:600;color:var(--sub);font-variant-numeric:tabular-nums}
.dist-chip.more{background:#f3ecdc;color:var(--sub)}
.dist-note{margin:9px 0 0;font-size:11px;line-height:1.7;color:var(--sub);word-break:keep-all}
.dist-note b{color:var(--ink2)}
.dist-no{margin:2px 0 0;font-size:12px;color:var(--sub);line-height:1.65}
/* 검색 결과 상단 — 일괄 내보내기 4종(RIS·BibTeX·CSV·.doc) + 범위(전체/체크) + 목록·연표 전환 */
.res-tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:12px 0 4px;padding:9px 12px;background:#f8f3e7;border:1px solid var(--line);border-radius:10px;min-width:0}
.exp-bar{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0}
.exp-lab{font-size:10.5px;font-weight:800;letter-spacing:.08em;color:var(--sub);white-space:nowrap}
.exp-bar .btn{padding:7px 11px;font-size:12px;background:#fff;border:1px solid var(--line2);color:var(--ink);font-weight:700}
.exp-bar .btn:hover{border-color:var(--crimson);color:var(--crimson)}
.exp-bar .btn[disabled]{opacity:.45;cursor:not-allowed}
/* ⤵ 내보낼 범위 — '이번 결과 전체'와 '체크한 카드'를 한 번에 고른다 */
.exp-scope{display:inline-flex;border:1px solid var(--line2);border-radius:8px;overflow:hidden;background:#fff;flex:0 0 auto}
.exp-scope button{font:inherit;font-size:11.5px;font-weight:800;padding:6px 10px;border:0;background:transparent;color:var(--ink2);cursor:pointer;white-space:nowrap;font-family:inherit;font-variant-numeric:tabular-nums}
.exp-scope button + button{border-left:1px solid var(--line2)}
.exp-scope button:hover{background:#f4ecdc;color:var(--crimson)}
.exp-scope button[aria-pressed="true"]{background:var(--crimson);color:#fff}
.exp-scope button[aria-pressed="true"]:hover{background:var(--crimson-d);color:#fff}
.exp-scope button[disabled]{opacity:.45;cursor:not-allowed;background:transparent;color:var(--ink2)}
.exp-n small{font-size:10.5px;font-weight:700;color:var(--sub)}
/* 🕘 최근 검색 히스토리 — 칩 한 번으로 같은 조건을 다시 조회한다 */
.recent-row{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:11px;padding:9px 11px;background:#f8f3e7;border:1px dashed var(--line2);border-radius:10px;min-width:0}
.recent-row .f-lab{font-size:11px}
.recent-row .f-lab b{color:var(--crimson);font-variant-numeric:tabular-nums}
.recent-chip em{font-style:normal;font-weight:600;font-size:11px;color:var(--sub);margin-left:2px}
.recent-chip[aria-pressed="true"] em{color:#f8e6d2}
.recent-chip.cur{border-color:var(--crimson);color:var(--crimson-d);background:#f7ece9}
.recent-clear{margin-left:auto;font-size:11.5px;font-weight:800;color:var(--sub);background:none;border:1px solid var(--line);border-radius:99px;padding:5px 10px;cursor:pointer;white-space:nowrap}
.recent-clear:hover{color:var(--red);border-color:#e0b9b3;background:#fbeeec}
.exp-n{font-size:11.5px;color:var(--sub);white-space:nowrap}
.view-tabs{display:inline-flex;margin-left:auto;border:1px solid var(--line2);border-radius:8px;overflow:hidden;background:#fff;flex:0 0 auto}
.view-tabs button{font:inherit;font-size:12.5px;font-weight:700;padding:7px 13px;border:0;background:transparent;color:var(--ink2);cursor:pointer;white-space:nowrap;font-family:inherit}
.view-tabs button + button{border-left:1px solid var(--line2)}
.view-tabs button:hover{background:#f4ecdc;color:var(--crimson)}
.view-tabs button[aria-pressed="true"]{background:var(--crimson);color:#fff}
.view-tabs button[aria-pressed="true"]:hover{background:var(--crimson-d);color:#fff}
/* 연표(타임라인) 보기 */
.tl-wrap{margin-top:14px;min-width:0}
.tl-sum{margin:0 0 14px;font-size:12.5px;color:var(--sub);line-height:1.75;word-break:keep-all}
.tl-sum b{color:var(--ink);font-size:13.5px;margin-right:5px}
.tl-note{display:block;margin-top:2px;font-size:11.5px;color:#8b8172}
.tl-era{margin:0 0 18px;min-width:0}
.tl-era-h{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;padding-bottom:6px;border-bottom:1px solid var(--line2)}
.tl-era-lab{font-family:var(--serif);font-size:16px;font-weight:700;color:var(--crimson);letter-spacing:.01em}
.tl-era-n{font-size:11.5px;font-weight:800;color:var(--sub);background:#f1e9d9;border-radius:99px;padding:2px 8px}
.tl-era-range{margin-left:auto;font-size:11.5px;color:var(--sub);font-variant-numeric:tabular-nums}
.tl-era.unknown .tl-era-lab{color:var(--amber)}
.tl-list{list-style:none;margin:0 0 0 7px;padding:4px 0 0;border-left:2px solid var(--line);min-width:0}
.tl-item{position:relative;display:flex;gap:10px;padding:9px 0 9px 14px;min-width:0}
.tl-item + .tl-item{border-top:1px dashed #ece3d2}
.tl-item::before{content:'';position:absolute;left:-6px;top:17px;width:8px;height:8px;border-radius:50%;background:var(--card);border:2px solid var(--gold)}
.tl-era.unknown .tl-item::before{border-color:var(--line2)}
.tl-year{flex:0 0 46px;font-family:var(--serif);font-size:12.5px;font-weight:700;color:var(--ink2);font-variant-numeric:tabular-nums;padding-top:1px}
.tl-body{flex:1 1 auto;min-width:0}
.tl-body h4{margin:0;font-size:13.4px;font-weight:700;line-height:1.5;word-break:keep-all;overflow-wrap:anywhere}
.tl-body h4 a{text-decoration:none}
.tl-body h4 a:hover{color:var(--crimson);text-decoration:underline}
.tl-meta{margin:3px 0 0;font-size:11.5px;color:var(--sub);line-height:1.55;overflow-wrap:anywhere}
.tl-src{display:flex;gap:4px;flex-wrap:wrap;margin-top:5px}
/* 🧺 연구 바구니 — 카드 담기 · 플로팅 바 · 큐레이션 패널 */
.bk-pick{display:inline-flex;align-items:center;gap:6px;margin-left:auto;font:inherit;font-size:11.3px;font-weight:700;color:var(--ink2);background:#f8f3e7;border:1px solid var(--line2);border-radius:99px;padding:3px 9px;cursor:pointer;user-select:none;white-space:nowrap;flex:0 0 auto}
.bk-pick input{appearance:none;-webkit-appearance:none;width:14px;height:14px;border:1.5px solid #a99a80;border-radius:4px;background:#fff;margin:0;position:relative;cursor:pointer;flex:0 0 auto}
.bk-pick input:checked{background:var(--crimson);border-color:var(--crimson)}
.bk-pick input:checked::after{content:'✓';position:absolute;inset:0;color:#fff;font-size:9.5px;line-height:11px;text-align:center;font-weight:900}
.bk-pick input:focus-visible{outline:2px solid rgba(138,48,51,.35);outline-offset:2px}
.bk-pick:hover{border-color:var(--crimson);color:var(--crimson)}
.bk-pick.on{background:#f7ece9;border-color:#e0b9b3;color:var(--crimson-d);font-weight:800}
.rec.picked{border-color:#d9b7b1;box-shadow:inset 0 0 0 2px rgba(138,48,51,.09)}
.bk-btn{margin-left:auto;font:inherit;font-size:12px;font-weight:800;padding:7px 12px;border-radius:8px;border:1px solid var(--crimson);background:var(--crimson);color:#fff;cursor:pointer;white-space:nowrap}
.bk-btn:hover{background:var(--crimson-d);border-color:var(--crimson-d)}
.bk-btn.ghost{background:#fff;color:var(--crimson);border-color:var(--line2)}
.bk-btn.ghost:hover{background:#f7ece9;border-color:var(--crimson);color:var(--crimson)}
.view-tabs + .bk-btn{margin-left:8px}
.bk-spacer{height:62px}
.bk-float{position:fixed;left:0;right:0;bottom:0;z-index:45;background:rgba(23,20,18,.97);color:#f3e7cf;border-top:1px solid rgba(232,180,90,.38);box-shadow:0 -10px 28px rgba(0,0,0,.22)}
.bk-float .wrap{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-height:52px;padding-top:8px;padding-bottom:8px}
.bk-float .cnt{display:flex;align-items:baseline;gap:7px;font-size:13px;font-weight:700;min-width:0}
.bk-float .cnt b{font-family:var(--serif);font-size:21px;line-height:1;color:var(--gold-l);font-variant-numeric:tabular-nums}
.bk-float .cnt em{font-style:normal;font-size:11.5px;font-weight:500;color:#b9ab93;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bk-float .toast{font-size:11.5px;font-weight:700;color:#8ed6a7}
.bk-float .acts{display:flex;align-items:center;gap:6px;margin-left:auto;flex:0 0 auto}
.bk-float .acts button{font:inherit;font-size:12px;font-weight:700;padding:8px 12px;border-radius:8px;border:1px solid #4a3d2f;background:#2a211a;color:#f0e3c9;cursor:pointer;white-space:nowrap}
.bk-float .acts button:hover{border-color:var(--gold-l);color:var(--gold-l)}
.bk-float .acts button.b1{background:var(--gold-l);border-color:var(--gold-l);color:#231a0d;font-weight:800}
.bk-float .acts button.b1:hover{background:#f0c374;color:#231a0d}
.bk-float .acts button[disabled]{opacity:.42;cursor:not-allowed}
.bk-float .acts button[disabled]:hover{border-color:#4a3d2f;color:#f0e3c9}
.bk-scrim{position:fixed;inset:0;z-index:70;background:rgba(23,20,18,.44);backdrop-filter:blur(2px);display:flex;justify-content:flex-end}
.bk-panel{width:min(560px,100%);height:100%;background:var(--paper);display:flex;flex-direction:column;box-shadow:-18px 0 44px rgba(0,0,0,.28);animation:bk-in .2s ease-out}
@keyframes bk-in{from{transform:translateX(26px);opacity:.7}to{transform:none;opacity:1}}
.bk-head{display:flex;align-items:center;gap:10px;padding:13px 16px;background:var(--card);border-bottom:1px solid var(--line);flex:0 0 auto}
.bk-head h3{margin:0;font-size:16px;font-weight:800;letter-spacing:.01em}
.bk-head .n{font-size:12px;font-weight:800;color:var(--crimson);background:#f2e4e0;border-radius:99px;padding:3px 9px;font-variant-numeric:tabular-nums}
.bk-x{margin-left:auto;font:inherit;font-size:17px;line-height:1;background:none;border:0;color:var(--sub);cursor:pointer;padding:7px 9px;border-radius:8px}
.bk-x:hover{background:#efe7d6;color:var(--ink)}
.bk-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:12px 16px 18px;-webkit-overflow-scrolling:touch}
.bk-note{margin:0 0 10px;font-size:12px;color:var(--sub);line-height:1.7;word-break:keep-all}
.bk-note b{color:var(--ink2)}
.bk-empty{padding:30px 4px;font-size:13.5px;color:var(--sub);line-height:1.8}
.bk-grp{margin:14px 0 2px;min-width:0}
.bk-grp:first-of-type{margin-top:6px}
.bk-grp-h{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;padding-bottom:6px;border-bottom:1px solid var(--line2);font-size:12.5px;color:var(--sub)}
.bk-grp-h b{color:var(--crimson);font-weight:800}
.bk-grp-h .n{margin-left:auto;font-weight:800;color:var(--ink2);font-variant-numeric:tabular-nums}
.bk-item{display:flex;gap:9px;padding:9px 0;border-bottom:1px dashed #e9dfcd;min-width:0}
.bk-item .no{flex:0 0 20px;font-family:var(--serif);font-size:12px;font-weight:700;color:var(--gold-ink);padding-top:1px;font-variant-numeric:tabular-nums}
.bk-item .bd{flex:1 1 auto;min-width:0}
.bk-item h4{margin:0;font-size:13.2px;font-weight:700;line-height:1.5;word-break:keep-all;overflow-wrap:anywhere}
.bk-item h4 a{text-decoration:none}
.bk-item h4 a:hover{color:var(--crimson);text-decoration:underline}
.bk-item .mt{margin:3px 0 0;font-size:11.5px;color:var(--sub);line-height:1.55;overflow-wrap:anywhere}
.bk-item .tags{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}
.bk-rm{flex:0 0 auto;align-self:flex-start;font:inherit;font-size:11.5px;font-weight:700;color:var(--sub);background:none;border:1px solid var(--line);border-radius:7px;padding:3px 8px;cursor:pointer;white-space:nowrap}
.bk-rm:hover{color:var(--red);border-color:#e0b9b3;background:#fbeeec}
.bk-foot{flex:0 0 auto;border-top:1px solid var(--line);background:var(--card);padding:11px 16px 12px}
.bk-exp{display:flex;gap:6px;flex-wrap:wrap}.bk-meta{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:0 0 9px}
.bk-meta .bk-f{display:flex;flex-direction:column;gap:3px;min-width:0}
.bk-meta .bk-f.wide{grid-column:1 / -1}
.bk-meta .bk-f span{font-size:11px;font-weight:800;color:var(--ink2)}
.bk-meta .bk-f span em{font-style:normal;font-weight:600;color:var(--sub)}
.bk-meta .bk-f input{font:inherit;font-size:12.5px;padding:7px 9px;border:1px solid var(--line2);border-radius:8px;background:#fff;color:var(--ink);min-width:0}
.bk-meta .bk-f input::placeholder{color:#a99c88;font-size:11.5px}
.bk-meta .bk-f input:focus{outline:none;border-color:var(--crimson);box-shadow:0 0 0 3px rgba(138,48,51,.12)}
.bk-meta .bk-fine{flex:none;margin:0}
.bk-exp .btn{flex:1 1 0;justify-content:center;padding:10px 8px;font-size:12.5px;background:#fff;border:1px solid var(--line2);color:var(--ink);font-weight:700;white-space:nowrap}
.bk-exp .btn:hover{border-color:var(--crimson);color:var(--crimson)}
.bk-exp .btn.primary{background:var(--crimson);border-color:var(--crimson);color:#fff}
.bk-exp .btn.primary:hover{background:var(--crimson-d);border-color:var(--crimson-d);color:#fff}
.bk-exp .btn[disabled]{opacity:.45;cursor:not-allowed}
.bk-exp .btn[disabled]:hover{border-color:var(--line2);color:var(--ink)}
.bk-foot-2{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:9px}
.bk-fine{flex:1 1 190px;min-width:0;font-size:11px;color:var(--sub);line-height:1.55;word-break:keep-all}
.bk-clear{font:inherit;font-size:11.5px;font-weight:800;color:var(--crimson);background:none;border:1px solid #e3cfc9;border-radius:7px;padding:5px 11px;cursor:pointer;white-space:nowrap}
.bk-clear:hover{background:#f7ece9}
.bk-clear[disabled]{opacity:.45;cursor:not-allowed}
@media (max-width:560px){
  .bk-float .wrap{padding:7px 12px;gap:7px;min-height:48px}
  .bk-float .cnt{font-size:12px;gap:5px}
  .bk-float .cnt b{font-size:18px}
  .bk-float .cnt em{display:none}
  .bk-float .acts{gap:5px}
  .bk-float .acts button{padding:7px 8px;font-size:11.3px}
  .bk-spacer{height:56px}
  .bk-btn{margin-left:0;justify-content:center;padding:9px 6px;font-size:11.6px}
  .res-tools > .bk-btn{flex:1 1 0;width:auto;min-width:0;white-space:nowrap}
  .view-tabs + .bk-btn{margin-left:0}
  .bk-head{padding:11px 13px}
  .bk-body{padding:11px 13px 16px}
  .bk-foot{padding:10px 13px 12px}
  .bk-exp .btn{font-size:11.8px;padding:9px 6px}
  .bk-pick{font-size:10.8px;padding:3px 8px;gap:5px}
}
@media (max-width:820px){
  .cmp-kws{grid-template-columns:1fr;flex:1 1 100%}
  .cmp-go{width:100%;justify-content:center}
  .cmp-head .btn.small{margin-left:0;width:100%;justify-content:center}
  .cmp-acts{width:100%;margin-left:0}
}

@media (max-width:560px){
  .f-actions{margin-left:0;width:100%}
  .f-actions .btn{flex:1 1 0;justify-content:center}
  .slow-row .nm{flex-basis:34%}
  .slow-row .ms{flex-basis:56px}
  .res-tools{padding:9px 10px}
  .dist{padding:11px 11px 10px}
  .dist-row{flex-wrap:wrap;gap:5px}
  .dist-lab{flex:1 1 100%}
  .dist-bar{flex:1 1 100%}
  .dist-chips{margin-left:0}
  .dist-chip .nm{max-width:38vw}
  .exp-bar{display:grid;grid-template-columns:1fr 1fr;gap:6px;width:100%}
  .exp-lab{grid-column:1 / -1}
  .exp-scope{grid-column:1 / -1;width:100%}
  .exp-scope button{flex:1 1 0;padding:9px 6px;font-size:11.8px;min-height:44px}
  .exp-bar .btn{flex:none;justify-content:center;padding:9px 6px;font-size:12px;white-space:nowrap}
  .exp-bar .f-toast,.exp-n{grid-column:1 / -1}
  .recent-row{padding:9px 10px}
  .recent-clear{margin-left:0;min-height:44px}
  .view-tabs{width:100%;margin-left:0}
  .view-tabs button{flex:1 1 0;padding:8px 10px}
  .tl-item{gap:8px;padding-left:12px}
  .tl-year{flex-basis:38px;font-size:12px}
  .tl-era-range{margin-left:0;width:100%}
}

@media (max-width:820px){
  .wrap{padding:0 16px}
  .hero{padding:44px 0 46px}
  .live{margin-top:-22px;padding:16px}
  .live-h .btn.small{margin-left:0;width:100%;justify-content:center}
  .cards,.recs{grid-template-columns:1fr}
  footer .wrap{grid-template-columns:1fr}
  .tab{flex:1 1 100%}
  .top nav a{padding:6px 8px;font-size:12px}
  .brand em{display:none}
}
@media (max-width:420px){
  .stat{flex:1 1 calc(50% - 5px);min-width:0}
  .hero h1{font-size:26px}
  .top .wrap{gap:10px;height:auto;padding-top:10px;padding-bottom:10px;flex-wrap:wrap}
}
/* 터치 타겟 44px — 손가락으로 누르는 것은 전부 44 이상(BeUI·Mobbin) */
/* 📊 기관·주제별 채널 전략 */
#strategy{scroll-margin-top:78px}
.st-sum{display:flex;flex-wrap:wrap;align-items:center;gap:8px 9px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:13px 15px;margin:0 0 14px}
.st-b{display:inline-flex;align-items:baseline;gap:5px;font-size:13.5px;color:var(--ink2);border:1px solid var(--line);border-radius:99px;padding:4px 11px;background:#fffdf8;line-height:1.5}
.st-b b{font-family:var(--serif);font-size:15px;color:var(--ink)}
.st-b.ok b{color:#255f3e} .st-b.slow b{color:var(--gold-ink)} .st-b.zero b{color:var(--amber)} .st-b.down b{color:var(--red)}
.st-sum .btn.p{margin-left:auto}
.st-flash{margin:0 0 14px;font-size:13.5px;font-weight:700;color:#255f3e;line-height:1.6}
.st-themes{display:grid;grid-template-columns:repeat(auto-fill,minmax(336px,1fr));gap:12px}
.st-card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px 13px;min-width:0;display:flex;flex-direction:column;gap:9px}
.st-card .st-h{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.st-card .st-no{font-family:var(--serif);font-size:13px;font-weight:700;color:var(--gold-ink)}
.st-card h3{margin:0;font-size:16.5px;font-weight:800;letter-spacing:-.005em}
.st-card .st-q{font-size:13px;color:var(--crimson);font-weight:700}
.st-card .st-line{margin:0;font-size:16px;color:var(--ink2);line-height:1.68;word-break:keep-all}
.st-rowc{display:flex;flex-wrap:wrap;align-items:center;gap:5px;min-width:0}
.st-rowc .st-lab{font-size:11px;font-weight:800;letter-spacing:.08em;color:var(--sub);margin-right:2px}
.st-c{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;border:1px solid var(--line);border-radius:99px;padding:3px 8px;background:#f8f3e7;color:var(--ink2);white-space:nowrap}
.st-c em{font-style:normal;font-weight:600;font-size:11px;color:var(--sub)}
.st-c.down{color:#8a2f2b;background:#fbeeec;border-color:#e8c7c3}
.st-f{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:auto;padding-top:9px;border-top:1px dashed var(--line2)}
.st-f .st-m{font-size:12.5px;color:var(--sub);line-height:1.6;min-width:0}
.st-f .btn{margin-left:auto;padding:9px 13px;font-size:12.5px;background:#f1e9d9;color:var(--ink);border:1px solid var(--line2)}
.st-f .btn:hover{background:#e9dfcb}
.st-detail{margin-top:16px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:0 16px}
.st-detail summary{cursor:pointer;padding:13px 0;font-size:14px;font-weight:800;color:var(--ink)}
.st-detail summary:hover{color:var(--crimson)}
.st-note{margin:0 0 14px;font-size:12.5px;color:var(--sub);line-height:1.75;word-break:keep-all}
.st-note code{background:#f1e9d9;padding:1px 5px;border-radius:4px;font-size:12px}

/* 화면에서 넘치는 표는 컨테이너 안에서만 스크롤한다 — 페이지 가로 넘침 0 유지 */
.tbl-wrap{overflow-x:auto;margin:0 0 14px}
.st-t{border-collapse:collapse;width:100%;min-width:700px;font-size:12.5px}
.st-t th,.st-t td{border-bottom:1px solid var(--line);padding:7px 6px;text-align:left;vertical-align:middle}
.st-t th{font-size:11.5px;letter-spacing:.04em;color:var(--sub);background:#f6f1e6;white-space:nowrap}
.st-t td.k{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:700;color:var(--crimson);white-space:nowrap}
.st-t td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.st-t td.yn{text-align:center;font-weight:700}
.st-t tr.down td.k{color:#8a2f2b}

@media (max-width:820px){
  .brand,.top nav a{min-height:44px;display:inline-flex;align-items:center}
  .top nav a{padding-top:0;padding-bottom:0}
  .btn,.preset,.chip,.copy,.cb,.cmp-go,.view-tabs button,.ch-pick{min-height:44px}
  .cb{padding-top:0;padding-bottom:0;display:inline-flex;align-items:center;font-size:12.5px}
  .preset,.chip{padding-top:0;padding-bottom:0;display:inline-flex;align-items:center}
}
/* 모션 감축 설정을 존중한다 — 애니메이션·트랜지션을 끄고 스크롤은 즉시 */
@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
}
`;

const KST = (iso) => {
  try {
    return new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  } catch { return iso; }
};
const msTxt = (ms) => (typeof ms === 'number' ? (ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`) : '');
// 연도까지 필요한 자리(인용·내려받기 파일) — '12. 05.'만으로는 어느 해인지 알 수 없다
const KST_FULL = (iso) => {
  try {
    return new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }); // 2026-12-05 07:56:15
  } catch { return String(iso || ''); }
};

export default function ChannelsPage() {
  const [inv, setInv] = useState(null);
  const [snap, setSnap] = useState(null);
  const [last, setLast] = useState(null);
  const [live, setLive] = useState(null);
  const [liveState, setLiveState] = useState('idle'); // idle | loading | done | error
  const [liveErr, setLiveErr] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [demo, setDemo] = useState({ theme: 'independence', state: 'idle', data: null, err: '' });
  const [copied, setCopied] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [filter, setFilter] = useState({ status: 'all', region: 'all', q: '' });
  const [flash, setFlash] = useState('');
  const [sInput, setSInput] = useState('유관순');
  const [search, setSearch] = useState({ q: '유관순', scope: 'all', state: 'idle', data: null, err: '' });
  const [sElapsed, setSElapsed] = useState(0);
  const [copiedKey, setCopiedKey] = useState('');
  const [openCite, setOpenCite] = useState('');
  const [citeNote, setCiteNote] = useState({ node: '', ok: true, msg: '' });
  const [retry, setRetry] = useState('idle');
  const [sFlash, setSFlash] = useState('');
  const [cmpKws, setCmpKws] = useState(['유관순', '의궤', '독도']);
  const [cmpScope, setCmpScope] = useState('all');
  const [cmp, setCmp] = useState({ state: 'idle', keywords: [], results: [], done: 0, err: '' });
  const [cmpSort, setCmpSort] = useState('sum');
  const [cmpFlash, setCmpFlash] = useState('');
  const [view, setView] = useState('list'); // 검색 결과 보기 — list | timeline
  const [basket, setBasket] = useState([]); // 🧺 연구 바구니 — 담은 기록(담은 순서)
  const [basketReady, setBasketReady] = useState(false); // localStorage 복원 완료 전에는 저장하지 않는다(빈 값으로 덮어쓰지 않게)
  const [basketOpen, setBasketOpen] = useState(false);
  const [basketFlash, setBasketFlash] = useState('');
  const [bMeta, setBMeta] = useState({ title: '', org: '', author: '' }); // 📌 공문서 머리 정보
  const [recent, setRecent] = useState([]); // 🕘 최근 검색 히스토리 — 검색어·범위·선택 채널 조합(최대 10)
  const [recentReady, setRecentReady] = useState(false); // 복원 완료 전에는 저장하지 않는다(빈 값으로 덮어쓰지 않게)
  const [expScope, setExpScope] = useState('all'); // ⤵ 내보낼 범위 — all(이번 결과 전체) | picked(체크한 카드)
  const [sel, setSel] = useState([]); // 🎯 선택한 채널 키 — 비어 있으면 범위(scope) 전체
  const [linkNote, setLinkNote] = useState({ msg: '', ok: true }); // 🔗 링크 복사 피드백
  const [stFlash, setStFlash] = useState(''); // 📄 채널 전략서 저장 결과(BOM·바이트·외부 전송 0B)
  const cmpRunRef = useRef(0);
  const searchRunRef = useRef(0); // 늦게 도착한 예전 검색 응답이 새 결과를 덮지 않게
  const bootRef = useRef(false);
  const selRef = useRef([]); // runSearch가 '지금 선택'을 읽는다(콜백 의존성 없이)

  useEffect(() => { selRef.current = sel; }, [sel]);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    let dead = false;
    fetch('/api/channels').then((r) => r.json()).then((d) => { if (!dead && d && d.total) setInv(d); }).catch(() => {});
    fetch(SNAP, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (!dead && d && d.channels) setSnap(d); }).catch(() => {});
    try {
      const raw = window.localStorage.getItem(LS);
      if (raw) { const d = JSON.parse(raw); if (!dead && d && d.ok && d.channels) setLast(d); }
    } catch { /* 저장소를 못 쓰는 브라우저 */ }
    // 🧺 연구 바구니 복원 — 이전 방문(다른 검색)에서 담은 기록이 남아 있다
    try {
      const raw = window.localStorage.getItem(BASKET_LS);
      if (raw) {
        const d = JSON.parse(raw);
        const items = Array.isArray(d) ? d : (d && Array.isArray(d.items) ? d.items : []);
        const kept = items.filter((x) => x && (x.key || basketKey(x)) && (x.title || x.id)).slice(0, BASKET_MAX);
        if (!dead && kept.length) setBasket(kept.map((x) => ({ ...x, key: x.key || basketKey(x) })));
      }
    } catch { /* 손상된 값·사생활 모드 — 담긴 것 없이 시작한다 */ }
    // 📌 공문서 머리 정보 복원 — 지난번에 적은 제목·기관·작성자를 다시 채운다
    try {
      const raw = window.localStorage.getItem(BASKET_META_LS);
      if (raw) {
        const d = JSON.parse(raw) || {};
        const v = { title: String(d.title || ''), org: String(d.org || ''), author: String(d.author || '') };
        if (!dead && (v.title || v.org || v.author)) setBMeta(v);
      }
    } catch { /* 저장소를 못 쓰는 브라우저 */ }
    // 🕘 최근 검색 히스토리 복원 — 지난번에 찾은 검색어·선택 채널 조합
    try {
      const raw = window.localStorage.getItem(RECENT_LS);
      if (raw) {
        const items = parseRecent(raw);
        if (!dead && items.length) setRecent(items);
      }
    } catch { /* 손상된 값·사생활 모드 — 히스토리 없이 시작한다 */ }
    setRecentReady(true);
    setBasketReady(true);
    return () => { dead = true; };
  }, []);

  // 바구니 저장 — 이 브라우저에만. 쿼터 초과·사생활 모드면 조용히 넘어간다(화면 기능은 그대로)
  useEffect(() => {
    if (!basketReady) return;
    try { window.localStorage.setItem(BASKET_LS, JSON.stringify({ v: 1, savedAt: new Date().toISOString(), items: basket })); } catch { /* 저장 불가 */ }
  }, [basket, basketReady]);

  // 🕘 최근 검색 히스토리 저장 — 이 브라우저에만. 쿼터 초과·사생활 모드면 조용히 넘어간다
  useEffect(() => {
    if (!recentReady) return;
    try { window.localStorage.setItem(RECENT_LS, JSON.stringify({ v: 1, savedAt: new Date().toISOString(), items: recent })); } catch { /* 저장 불가 */ }
  }, [recent, recentReady]);

  // 📌 머리 정보 저장 — 입력하는 대로 이 브라우저에만 남긴다(다음 내보내기에 그대로)
  useEffect(() => {
    if (!basketReady) return;
    try { window.localStorage.setItem(BASKET_META_LS, JSON.stringify(bMeta)); } catch { /* 저장 불가 */ }
  }, [bMeta, basketReady]);

  // Esc로 바구니 패널 닫기
  useEffect(() => {
    if (!basketOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') setBasketOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [basketOpen]);

  const runStatus = useCallback(async (fresh) => {
    setLiveState('loading'); setElapsed(0); setLiveErr('');
    const t0 = Date.now();
    const tick = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 100) / 10), 100);
    try {
      const r = await fetch(`/api/channels/status${fresh ? '?fresh=1' : ''}`, { cache: 'no-store' });
      const d = await r.json();
      if (d && d.ok) { setLive(d); setLiveState('done'); try { window.localStorage.setItem(LS, JSON.stringify(d)); } catch { /* noop */ } }
      else { setLiveErr(d && d.error ? d.error : '상태 응답을 읽지 못했습니다'); setLiveState('error'); }
    } catch (e) {
      setLiveErr(String(e.message || e)); setLiveState('error');
    } finally { clearInterval(tick); }
  }, []);

  const runDemo = useCallback(async (theme) => {
    setDemo({ theme, state: 'loading', data: null, err: '' });
    try {
      const r = await fetch(`/api/channels/demo?theme=${encodeURIComponent(theme)}`, { cache: 'no-store' });
      const d = await r.json();
      if (d && d.ok) setDemo({ theme, state: 'done', data: d, err: '' });
      else setDemo({ theme, state: 'error', data: null, err: (d && d.error) || '질의 응답을 읽지 못했습니다' });
    } catch (e) {
      setDemo({ theme, state: 'error', data: null, err: String(e.message || e) });
    }
  }, []);

  // 통합검색 — 검색어 하나를 선택 범위의 전 채널에 실호출. 실패 채널만 골라 다시 묻고 기존 결과에 병합한다.
  const runSearch = useCallback(async (q, scope, opts = {}) => {
    const query = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!query) { setSFlash('검색어를 입력해 주세요.'); setTimeout(() => setSFlash(''), 2400); return; }
    setSInput(query);
    // 검색 한 번 = 토큰 하나. 프리셋을 누르면 앞서 시작한 '전체 검색' 응답이 늦게 와도 새 결과를 덮지 않는다.
    const token = ++searchRunRef.current;
    setSearch((s) => ({ q: query, scope, state: 'loading', data: opts.retry ? s.data : null, err: '' }));
    setSElapsed(0);
    const t0 = Date.now();
    const tick = setInterval(() => setSElapsed(Math.round((Date.now() - t0) / 100) / 10), 100);
    try {
      const u = new URLSearchParams({ q: query, scope, max: '2' });
      // 선택 채널(프리셋·카드 선택)이 있으면 그것만 조회한다 — 없으면 범위 전체
      const picked = opts.sources !== undefined ? String(opts.sources || '') : (selRef.current.length ? selRef.current.join(',') : '');
      if (picked) u.set('sources', picked);
      const r = await fetch(`/api/channels/search?${u.toString()}`, { cache: 'no-store' });
      const d = await r.json();
      if (searchRunRef.current !== token) return; // 앞서 시작한 검색의 응답 — 버린다
      if (d && d.ok) {
        // 🕘 최근 검색 히스토리 — 실제로 응답이 온 검색만 남긴다(실패·부분 재검색은 제외)
        if (!opts.retry) {
          setRecent((list) => pushRecent(list, {
            q: query, scope, channels: picked ? picked.split(',') : [], at: new Date().toISOString(),
          }));
        }
        setSearch((s) => {
          if (!opts.retry || !s.data) return { q: query, scope, state: 'done', data: d, err: '' };
          // 실패 채널만 재검색 — 같은 기록은 node로 한 번만, 채널 상태는 새 실측으로 교체
          const keyOf = (x) => x.node || `${x.sources[0]}:${x.title}`;
          const by = new Map(s.data.records.map((x) => [keyOf(x), x]));
          for (const rec of d.records) if (!by.has(keyOf(rec))) by.set(keyOf(rec), rec);
          const ch = s.data.channels.map((c) => d.channels.find((x) => x.key === c.key) || c);
          const tally = { green: 0, amber: 0, red: 0 };
          for (const c of ch) tally[c.status] += 1;
          return {
            q: query, scope, state: 'done', err: '',
            data: {
              ...s.data, channels: ch, tally, records: [...by.values()],
              failed: ch.filter((c) => c.status === 'red').map((c) => c.key),
              zero: ch.filter((c) => c.status === 'amber').map((c) => c.key),
              mergedAt: d.measuredAt, elapsedMs: (s.data.elapsedMs || 0) + (d.elapsedMs || 0),
            },
          };
        });
        if (opts.retry) { // '실패 채널만 다시'일 때만 — 일반·프리셋 검색에 '재검색 완료' 상태가 남으면 안 된다
          setRetry('done');
          setSFlash(`실패 채널 재검색 완료 — ${d.total}건 회신`);
          setTimeout(() => { setRetry('idle'); setSFlash(''); }, 2600);
        }
      } else {
        setSearch((s) => ({ ...s, state: s.data ? 'done' : 'error', err: (d && d.error) || '검색 응답을 읽지 못했습니다' }));
        setRetry('error');
      }
    } catch (e) {
      if (searchRunRef.current !== token) return;
      setSearch((s) => ({ ...s, state: s.data ? 'done' : 'error', err: String(e.message || e) }));
      setRetry('error');
    } finally { clearInterval(tick); }
  }, []);

  const retryFailed = () => {
    const d = search.data;
    if (!d || !d.failed || !d.failed.length || retry === 'loading') return;
    setRetry('loading');
    runSearch(d.query, d.scope, { sources: d.failed.join(','), retry: true });
  };

  // 다중 키워드 비교 — 키워드를 '차례로' 전 채널에 실호출한다(같은 기관들을 3배로 동시에 두드리지 않는다).
  // 결과는 도착하는 대로 표에 채운다 — 3번째가 늦어도 1·2번째 비교는 이미 읽을 수 있다.
  const runCompare = async () => {
    const kws = [];
    for (const raw of cmpKws) {
      const q = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (!q) continue;
      if (kws.some((k) => k.toLowerCase() === q.toLowerCase())) continue; // 같은 말을 두 번 세면 비교가 아니다
      kws.push(q);
    }
    if (kws.length < 2) {
      setCmp((c) => ({ ...c, err: '비교하려면 서로 다른 키워드가 2개 이상 필요합니다(최대 3개).' }));
      return;
    }
    if (cmp.state === 'loading') return;
    const token = ++cmpRunRef.current;
    setCmp({ state: 'loading', keywords: kws, results: [], done: 0, err: '' });
    setCmpFlash('');
    const out = [];
    for (let i = 0; i < kws.length; i++) {
      if (cmpRunRef.current !== token) return;
      setCmp((c) => ({ ...c, done: i }));
      let d;
      try {
        const u = new URLSearchParams({ q: kws[i], scope: cmpScope, max: '2' });
        const r = await fetch(`/api/channels/search?${u.toString()}`, { cache: 'no-store' });
        d = await r.json();
      } catch (e) {
        d = { ok: false, error: String(e.message || e) };
      }
      if (cmpRunRef.current !== token) return;
      out.push(d && d.ok ? d : {
        ok: false, query: kws[i], error: (d && d.error) || '검색 응답을 읽지 못했습니다',
        channels: [], records: [], total: 0, sourcesRequested: 0, tally: { green: 0, amber: 0, red: 0 },
      });
      setCmp((c) => ({ ...c, results: out.slice(), done: i + 1 }));
    }
    if (cmpRunRef.current !== token) return;
    setCmp((c) => ({ ...c, state: 'done', results: out.slice(), done: kws.length }));
  };

  // 보고서는 이 브라우저에서 만든다 — 서버 저장·외부 전송 없음(내려받기만 한다).
  const downloadReport = () => {
    if (!cmp.results.length || cmp.state === 'loading') return;
    const iso = new Date().toISOString();
    const scopeLabel = (SEARCH_SCOPES.find((s) => s.id === cmpScope) || {}).label || '전체';
    const html = buildResearchReport({
      keywords: cmp.keywords, results: cmp.results, scopeLabel,
      origin: typeof window !== 'undefined' ? window.location.origin : '', generatedAt: iso,
    });
    download(reportFileName(cmp.keywords, iso), 'application/msword;charset=utf-8', `\uFEFF${html}`);
    const n = cmp.results.reduce((a, r) => a + ((r && r.ok && r.records) ? r.records.length : 0), 0);
    setCmpFlash(`보고서 저장됨 · ${cmp.keywords.length}개 키워드 · 수록 ${n}건`);
    setTimeout(() => setCmpFlash(''), 3200);
  };

  // 📥 비교표 CSV — 화면 표와 같은 값(compareMatrix · 화면 정렬)을 엑셀이 바로 읽는 UTF-8 BOM CSV로.
  // 서버 저장·외부 전송 없음: 이 브라우저가 만들고 내려받기만 한다.
  const downloadCompareCsv = () => {
    if (cmp.state === 'loading' || !cmp.results.some((r) => r && r.ok)) return;
    const iso = new Date().toISOString();
    const scopeLabel = (SEARCH_SCOPES.find((s) => s.id === cmpScope) || {}).label || '전체';
    const channelMeta = {};
    if (inv) for (const g of inv.groups) for (const c of g.channels) channelMeta[c.key] = { name: c.name, countryKo: c.countryKo };
    const text = buildCompareCsv({
      keywords: cmp.keywords, results: cmp.results, matrix: cmpMatrix, rows: cmpRows,
      scopeLabel, scopeCount: scopeCounts[cmpScope], channelMeta,
      origin: typeof window !== 'undefined' ? window.location.origin : '', generatedAt: iso,
    });
    download(compareCsvFileName(cmp.keywords, iso), 'text/csv;charset=utf-8', text);
    setCmpFlash(`비교표 CSV 저장됨 · ${cmpRows.length}개 채널 × ${cmp.keywords.length}개 키워드`);
    setTimeout(() => setCmpFlash(''), 3200);
  };

  useEffect(() => {
    if (bootRef.current) return;
    bootRef.current = true;
    // 🔗 딥링크 복원 — 주소의 ?q=검색어&ch=채널,채널 이 있으면 그 조건 그대로 첫 검색을 한다
    const link = parseLink(typeof window !== 'undefined' ? window.location.search : '');
    if (link.channels.length) setSel(link.channels);
    if (link.q) setSInput(link.q);
    runStatus(false);
    runDemo('independence');
    if (link.q) runSearch(link.q, link.scope, link.channels.length ? { sources: link.channels.join(',') } : {});
    else if (link.channels.length) setSearch((s) => ({ ...s, scope: link.scope })); // 선택만 되살리고 검색은 사용자가
    else runSearch('유관순', 'all');
  }, [runStatus, runDemo, runSearch]);

  // 주소 동기화 — 검색어·선택 채널을 ?q=…&ch=… 로 되적어 두면 복사만 해도 같은 조건이 열린다(외부 전송 없음, history만 교체)
  useEffect(() => {
    if (!mounted) return;
    const q = (search.data && search.data.query) || (search.state !== 'idle' ? search.q : '');
    const url = buildLink({ q, channels: sel, scope: search.scope });
    try { window.history.replaceState(null, '', url + (window.location.hash || '')); } catch { /* 주소를 바꾸지 못하는 환경 */ }
  }, [mounted, sel, search]);

  const cur = live && live.ok ? live : last && last.channels ? last : snap && snap.channels ? snap : null;
  const curKind = live && live.ok ? 'live' : last && last.channels ? 'local' : snap && snap.channels ? 'snap' : 'none';
  const channels = (cur && cur.channels) || {};
  const isLive = Boolean(live && live.ok);
  const totals = useMemo(() => {
    const t = { green: 0, amber: 0, red: 0, blocked: 0 };
    const src = (cur && cur.channels) || {};
    for (const c of Object.values(src)) if (t[c.status] !== undefined) t[c.status] += 1;
    return t;
  }, [cur]);
  const measured = totals.green + totals.amber + totals.red + totals.blocked;
  const totalCh = inv ? inv.total : 43;
  const pct = (n) => (measured ? (n / measured) * 100 : 0);

  // 채널 한 줄 = 인벤토리(기관명·키·대표 질의) + 이번 상태(색·건수·ms)
  const allRows = useMemo(() => {
    if (!inv) return [];
    const out = [];
    for (const g of inv.groups) {
      for (const c of g.channels) {
        const st = channels[c.key] || null;
        const status = st ? st.status : (c.self && !c.gold ? 'self' : 'none');
        out.push({ ...c, st, status, statusLabel: STATUS_LABEL[status] || status, kindKo: KIND_LABEL[c.kind] || c.kind });
      }
    }
    return out;
  }, [inv, channels]);

  // 바 길이의 기준은 '이번 실측 최대' — 필터와 상관없이 고정해 채널끼리 비교된다
  const maxMs = useMemo(() => {
    let m = 0;
    for (const r of allRows) if (r.st && typeof r.st.ms === 'number' && r.st.ms > m) m = r.st.ms;
    return m || 1;
  }, [allRows]);

  const slowest = useMemo(
    () => allRows.filter((r) => r.st && typeof r.st.ms === 'number').sort((a, b) => b.st.ms - a.st.ms).slice(0, 5),
    [allRows],
  );

  // 📡 정상·주의·지연 — 카드와 같은 행(실측 상태·ms)만 접는다(lib/health_summary.js)
  const hs = useMemo(
    () => summarizeHealth(allRows.map((r) => ({ key: r.key, name: r.name, kind: r.kind, status: r.status, ms: r.st ? r.st.ms : null }))),
    [allRows],
  );

  // 📊 기관·주제별 채널 전략 — 실측 상태·응답시간 + 지원 기능(IIIF·원문링크·3종 인용)을 주제 조합으로 접는다.
  // 계산은 lib/channel_strategy.js 하나 — 화면과 .doc 전략서가 같은 값을 쓴다.
  const stratRows = useMemo(() => channelRows(
    allRows.map((r) => ({ key: r.key, name: r.name, kind: r.kind, countryKo: r.countryKo, gold: r.gold, note: r.note, self: r.self })),
    Object.fromEntries(allRows.map((r) => [r.key, r.st || { status: r.status, ms: null, count: null, message: '' }])),
  ), [allRows]);
  const stratSum = useMemo(() => channelSummary(stratRows), [stratRows]);
  const stratThemes = useMemo(() => themeRows(stratRows), [stratRows]);

  // 상태·권역·검색어 — 하나라도 걸리면 그룹도 함께 걸러진다(칩의 숫자는 다른 조건을 반영한 잔여 수)
  const { shown, fGroups, statusCount, regionCount } = useMemo(() => {
    const needle = filter.q.trim().toLowerCase();
    const matchQ = (r) => !needle || [r.key, r.name, r.countryKo, r.country, r.note, r.gold, r.keyEnv].filter(Boolean).join(' ').toLowerCase().includes(needle);
    const isOk = (r) => r.status === 'green';
    const isBad = (r) => r.status === 'amber' || r.status === 'red' || r.status === 'blocked';
    const isNone = (r) => r.status === 'none' || r.status === 'self';
    const byStatus = (r) => filter.status === 'all' || (filter.status === 'ok' ? isOk(r) : filter.status === 'bad' ? isBad(r) : isNone(r));
    const byRegion = (r) => filter.region === 'all' || (filter.region === 'domestic' ? r.kind === 'domestic' : filter.region === 'intl' ? ['intl', 'aggregator', 'intlOrg'].includes(r.kind) : r.kind === 'self');
    const statusCount = { all: 0, ok: 0, bad: 0, none: 0 };
    for (const r of allRows) if (byRegion(r) && matchQ(r)) {
      statusCount.all += 1;
      if (isOk(r)) statusCount.ok += 1; else if (isBad(r)) statusCount.bad += 1; else statusCount.none += 1;
    }
    const regionCount = { all: 0, domestic: 0, intl: 0, self: 0 };
    for (const r of allRows) if (byStatus(r) && matchQ(r)) {
      regionCount.all += 1;
      if (r.kind === 'domestic') regionCount.domestic += 1; else if (r.kind === 'self') regionCount.self += 1; else regionCount.intl += 1;
    }
    const shown = allRows.filter((r) => byStatus(r) && byRegion(r) && matchQ(r));
    const pick = new Set(shown.map((r) => r.key));
    const fGroups = (inv ? inv.groups : [])
      .map((g) => ({ ...g, channels: allRows.filter((r) => r.country === g.code && pick.has(r.key)) }))
      .filter((g) => g.channels.length);
    return { shown, fGroups, statusCount, regionCount };
  }, [allRows, filter, inv]);

  const filterOn = filter.status !== 'all' || filter.region !== 'all' || Boolean(filter.q.trim());

  const nameOf = useMemo(() => {
    const m = {};
    if (inv) for (const g of inv.groups) for (const c of g.channels) m[c.key] = c.name;
    return m;
  }, [inv]);

  // 딥링크·선택 목록에 남은 '없는 채널 키'는 인벤토리가 도착하면 걷어낸다
  useEffect(() => {
    if (!inv || !sel.length) return;
    const known = new Set(inv.groups.flatMap((g) => g.channels.map((c) => c.key)));
    const kept = sel.filter((k) => known.has(k));
    if (kept.length !== sel.length) setSel(kept);
  }, [inv, sel]);

  // 비교표 — 화면과 .doc 보고서가 같은 계산(lib/report_doc.js compareMatrix)을 쓴다
  const cmpMatrix = useMemo(() => compareMatrix(cmp.keywords, cmp.results), [cmp.keywords, cmp.results]);
  const cmpRows = useMemo(() => {
    const rows = cmpMatrix.rows.slice();
    if (cmpSort === 'sum') rows.sort((a, b) => (b.sum - a.sum) || (b.responded - a.responded) || a.key.localeCompare(b.key));
    return rows;
  }, [cmpMatrix, cmpSort]);

  // 📊 이번 검색 결과의 분포(소장기관·자료유형) — lib/distribution.js 순수 함수가 센 값만 그린다
  const dist = useMemo(() => distribution((search.data && search.data.records) || [], { nameOf }), [search.data, nameOf]);
  const distLabel = useMemo(() => distributionLabel(dist), [dist]);

  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* 브라우저가 막으면 선택 복사 */ }
  };

  const download = (name, mime, text) => {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  // 클립보드 — 권한·비보안 상황을 대비해 execCommand 폴백을 둔다(복사 실패를 성공처럼 보이지 않는다)
  const writeClip = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* 폴백 */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy'); ta.remove();
      return ok;
    } catch { return false; }
  };

  // 🎯 선택 채널 토글 — 카드·칩 어디서든 같은 목록을 고친다
  const toggleSel = (key) => {
    setLinkNote({ msg: '', ok: true });
    setSel((s) => (s.includes(key) ? s.filter((x) => x !== key) : [...s, key]));
  };
  const clearSel = () => { setLinkNote({ msg: '', ok: true }); setSel([]); };

  // 프리셋 한 번 = 그 묶음만 골라 바로 검색. 직접 넣은 검색어가 있으면 그 말로, 없으면 프리셋 대표 질의로 조회한다.
  const applyPreset = (p) => {
    const keys = (p.keys || []).slice();
    if (!keys.length) return;
    const typed = String(sInput || '').replace(/\s+/g, ' ').trim();
    const q = typed && !RESEARCH_PRESETS.some((x) => x.q === typed) ? typed : p.q;
    setSel(keys);
    setSInput(q);
    setLinkNote({ msg: '', ok: true });
    runSearch(q, 'all', { sources: keys.join(',') });
  };

  // 🕘 최근 검색 칩 — 같은 검색어·범위·선택 채널 조합으로 바로 다시 조회한다(저장은 이 브라우저에만)
  const applyRecent = (item) => {
    const e = parseRecent([item])[0];
    if (!e) return;
    const chans = e.channels || [];
    setSel(chans);
    setSInput(e.q);
    setLinkNote({ msg: '', ok: true });
    runSearch(e.q, e.scope, { sources: chans.join(',') });
  };
  const clearRecent = () => setRecent([]);

  // 🔗 검색 조건 링크 복사 — 지금 검색어와 선택 채널을 주소로 만든다(클립보드까지 브라우저 안, 외부 전송 0B)
  const copyLink = async () => {
    // 지금 진행 중이거나 마지막으로 요청한 검색어를 쓴다 — 늦게 도착한 예전 결과가 아니라
    const q = (search.state !== 'idle' ? search.q : String(sInput || '')).replace(/\s+/g, ' ').trim();
    const url = buildLink({ origin: typeof window !== 'undefined' ? window.location.origin : '', q, channels: sel, scope: search.scope });
    const ok = await writeClip(url);
    setLinkNote(ok
      ? { ok: true, msg: `🔗 링크를 복사했습니다 — ${linkLabel({ q, channels: sel, scope: search.scope, scopeLabel: SCOPE_LABEL })} (외부 전송 0B)` }
      : { ok: false, msg: '브라우저가 클립보드를 막았습니다 — 주소창의 주소를 그대로 복사해 주세요(같은 조건이 담겨 있습니다).' });
    setTimeout(() => setLinkNote({ msg: '', ok: true }), 5200);
  };

  const copyOne = async (node, kind, text) => {
    const ok = await writeClip(text);
    if (ok) {
      setCopiedKey(`${node}:${kind}`);
      setTimeout(() => setCopiedKey(''), 1700);
    } else {
      setOpenCite(node);
      setSFlash('브라우저가 클립보드를 막았습니다 — 인용 미리보기에서 텍스트를 선택해 복사해 주세요.');
      setTimeout(() => setSFlash(''), 5000);
    }
  };

  // 📋 1클릭 인용 복사 — 카드 한 장의 소장기관·자료명·연도·원문 URL을 KCI · BibTeX · RIS 세 형식으로
  // 한 번에 담는다. 문자열은 lib/cite.js citationBundle이 만들고 화면은 복사·피드백만 한다.
  const citeRecord = (r) => ({
    ...r,
    inst: r.inst || nameOf[(r.sources || [])[0]] || '',
    otherInst: Object.fromEntries((r.sources || []).slice(1).map((s) => [s, nameOf[s] || ''])),
  });
  const risOf = (r) => (r.cite && r.cite.ris) || citationsToRis([citeRecord(r)], {
    accessedAt: (sd && sd.measuredAt) || new Date().toISOString(),
    query: (sd && sd.query) || '',
  });
  const copyCiteBundle = async (node, r) => {
    const text = citationBundle(citeRecord(r), { accessedAt: (sd && sd.measuredAt) || new Date().toISOString() });
    const ok = await writeClip(text);
    setCopiedKey(ok ? `${node}:bundle` : '');
    setCiteNote(ok
      ? { node, ok: true, msg: '✓ KCI · BibTeX · RIS 3형식을 복사했습니다 — 문서에 그대로 붙여넣으세요.' }
      : { node, ok: false, msg: '브라우저가 클립보드를 막았습니다 — 아래 미리보기에서 3형식을 선택해 복사해 주세요.' });
    if (!ok) setOpenCite(node);
    setTimeout(() => { setCopiedKey(''); setCiteNote({ node: '', ok: true, msg: '' }); }, 3200);
  };

  const copyAllKci = async (d) => {
    const text = d.records.map((r, i) => `${i + 1}) ${r.cite.kci}`).join('\n');
    const ok = await writeClip(text);
    if (ok) { setCopiedKey('ALL:kci'); setTimeout(() => setCopiedKey(''), 1800); }
    else { setSFlash('클립보드가 막혔습니다 — 카드별 미리보기에서 복사해 주세요.'); setTimeout(() => setSFlash(''), 4000); }
  };

  // 내보내기용 레코드 — 인용 3종(cite)은 서버가 붙인 값 그대로, 소장기관·교차 소장처 이름만 화면 인벤토리에서 채운다
  const exportRecords = (list) => (list || []).map((r) => ({
    ...r,
    inst: r.inst || nameOf[(r.sources || [])[0]] || '',
    otherInst: Object.fromEntries((r.sources || []).slice(1).map((s) => [s, nameOf[s] || ''])),
  }));

  // ⤵ 내보낼 레코드 — '이번 결과 전체' 또는 카드의 ☑ 체크로 고른 것만.
  //   체크는 🧺 바구니와 같은 표시를 쓴다(카드마다 같은 체크박스) — 화면에서 체크가 두 가지로 갈리지 않게.
  const exportSet = (d) => {
    const all = (d && d.records) || [];
    if (expScope === 'picked') {
      const picked = all.filter(isPicked);
      return { records: exportRecords(picked), picked: picked.length };
    }
    return { records: exportRecords(all), picked: 0 };
  };
  const expTag = (set) => (set.picked ? ' · 체크' : '');

  // .bib — lib/cite.js의 citationsToBib. 키가 겹치면 a·b·c… 로 분리한다
  const downloadBib = (d) => {
    const set = exportSet(d);
    if (!set.records.length) return;
    const entries = citationsToBib(set.records, { accessedAt: d.measuredAt });
    const safe = d.query.replace(/[^0-9A-Za-z가-힣_-]+/g, '_').slice(0, 24) || 'query';
    download(
      `korea-archive_${safe}.bib`,
      'application/x-bibtex;charset=utf-8',
      `% KOREA ARCHIVE 통합검색 '${d.query}' — ${set.records.length}건${set.picked ? ' (카드에서 체크한 것만)' : ''} · ${KST_FULL(d.measuredAt)} KST\n`
      + `% 재현: cross_search(query='${d.query}', sources=${d.sourcesRequested}채널(${d.scopeLabel}), max_per_source=2, format='csv') → ${typeof window !== 'undefined' ? window.location.origin : ''}/api/channels/search\n`
      + `% 한글 필드는 XeLaTeX/LuaLaTeX + kotex(또는 BibLaTeX)에서 읽습니다.\n\n`
      + entries,
    );
    setSFlash(`BibTeX 저장됨 · ${set.records.length}건${expTag(set)}`);
    setTimeout(() => setSFlash(''), 2600);
  };

  // .ris — EndNote·Zotero·RefWorks가 읽는 표준 태그 형식(lib/cite.js)
  const downloadRis = (d) => {
    const set = exportSet(d);
    if (!set.records.length) return;
    const text = citationsToRis(set.records, { accessedAt: d.measuredAt, query: d.query });
    const safe = d.query.replace(/[^0-9A-Za-z가-힣_-]+/g, '_').slice(0, 24) || 'query';
    download(`korea-archive_${safe}.ris`, 'application/x-research-info-systems;charset=utf-8', text);
    setSFlash(`RIS 저장됨 · ${set.records.length}건${expTag(set)}`);
    setTimeout(() => setSFlash(''), 2600);
  };

  // .csv — 화면이 받은 레코드를 엑셀이 바로 읽는 표로(UTF-8 BOM · lib/record_export.js)
  const downloadRecordsCsv = (d) => {
    const set = exportSet(d);
    if (!set.records.length) return;
    const iso = new Date().toISOString();
    const text = buildRecordsCsv({
      query: d.query, scopeLabel: d.scopeLabel, measuredAt: d.measuredAt, generatedAt: iso,
      origin: typeof window !== 'undefined' ? window.location.origin : '',
      records: set.records, total: d.total, nameOf,
      note: set.picked ? `카드에서 체크한 ${set.picked}건만 수록했습니다(응답 병합 ${d.total}건).` : '',
    });
    download(recordsCsvFileName(d.query, iso), 'text/csv;charset=utf-8', text);
    setSFlash(`CSV 저장됨 · ${set.records.length}건${expTag(set)}`);
    setTimeout(() => setSFlash(''), 2600);
  };

  // .doc — 검색어·검색 일시·채널별 건수·항목 표·KCI 각주를 담은 조사 결과 공문서
  const downloadSearchDoc = (d) => {
    if (!d) return;
    const set = exportSet(d);
    if (!set.records.length) return;
    const iso = new Date().toISOString();
    const html = buildSearchDoc({
      query: d.query, scopeLabel: d.scopeLabel, measuredAt: d.measuredAt, generatedAt: iso,
      origin: typeof window !== 'undefined' ? window.location.origin : '',
      channels: d.channels, tally: d.tally, records: set.records,
      total: set.picked ? set.records.length : d.total, sourcesRequested: d.sourcesRequested, timeline: set.picked ? null : tl,
      selection: set.picked ? `카드에서 체크한 ${set.picked}건만 수록 — 응답 병합 ${d.total}건 중` : '',
    });
    download(searchDocFileName(d.query, iso), 'application/msword;charset=utf-8', `\uFEFF${html}`);
    setSFlash(`연구 요약서(.doc) 저장됨 · ${set.records.length}건${expTag(set)}`);
    setTimeout(() => setSFlash(''), 2800);
  };

  // 상태표 내보내기 — 화면이 보여주는 '현재 필터의 행'만, 값은 실측 그대로
  const exportRows = (kind) => {
    if (!shown.length) return;
    const at = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}_${pad(at.getHours())}${pad(at.getMinutes())}`;
    const measuredAt = (cur && cur.measuredAt) || at.toISOString();
    const meta = {
      title: 'KOREA ARCHIVE — 43개 채널 상태표',
      generatedAt: at.toISOString(),
      measuredAt,
      source: (cur && cur.source) || 'public/channels-status-snapshot.json',
      basis: curKind, // live=방금 실측 · local=이 브라우저 최근 실측 · snap=저장소 직전 실측
      elapsedMs: (cur && cur.elapsedMs) || null,
      totals: { ...totals, measured, unmeasured: Math.max(totalCh - measured, 0), channels: totalCh },
      filters: { status: filter.status, region: filter.region, q: filter.q.trim() || null },
      count: shown.length,
    };
    const rows = shown.map((r) => ({
      ...r,
      count: r.st && r.st.count != null ? r.st.count : null,
      ms: r.st && typeof r.st.ms === 'number' ? r.st.ms : null,
      message: (r.st && r.st.message) || '',
      keyOnLabel: r.keyEnv ? (r.keyOn ? '설정' : '미설정') : '무키',
    }));
    const name = `korea-archive_channels_${stamp}`;
    if (kind === 'json') {
      const data = { ...meta, channels: rows.map((r) => Object.fromEntries(EXPORT_FIELDS.map(([k]) => [k, r[k] ?? null]))) };
      download(`${name}.json`, 'application/json;charset=utf-8', JSON.stringify(data, null, 2));
    } else {
      const cell = (v) => { const s = v == null ? '' : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
      const lines = [EXPORT_FIELDS.map(([, h]) => h).join(',')];
      for (const r of rows) lines.push(EXPORT_FIELDS.map(([k]) => cell(r[k])).join(','));
      download(`${name}.csv`, 'text/csv;charset=utf-8', `\uFEFF${lines.join('\n')}\n`); // BOM — 엑셀 한글
    }
    setFlash(`${kind.toUpperCase()} 저장됨 · ${shown.length}개 채널`);
    setTimeout(() => setFlash(''), 2400);
  };

  const demoData = demo.data;
  const activeTheme = demo.theme;
  const sd = search.data;
  // 연표 — 화면과 .doc 공문서가 같은 계산(lib/timeline.js)을 쓴다
  const tl = useMemo(() => timelineGroups((sd && sd.records) || []), [sd]);
  // 범위별 채널 수 — 인벤토리에서 계산한다(화면에 숫자를 굳히지 않는다)
  const scopeCounts = useMemo(() => {
    const all = inv ? inv.groups.flatMap((g) => g.channels) : [];
    const kr = all.filter((c) => c.kind === 'domestic').length;
    const self = all.filter((c) => c.kind === 'self').length;
    return { all: all.length || totalCh, kr, intl: all.length ? all.length - kr - self : 0 };
  }, [inv, totalCh]);

  // ── 🧺 연구 바구니 — 여러 검색에 걸쳐 담고, 담은 것만 골라 내보낸다 ──────────────
  const pickedKeys = useMemo(() => new Set(basket.map((x) => x.key || basketKey(x))), [basket]);
  const viewPicked = useMemo(
    () => ((sd && sd.records) || []).filter((r) => pickedKeys.has(basketKey(r))).length,
    [sd, pickedKeys],
  );
  const bStats = useMemo(() => basketStats(basket), [basket]);
  const basketGroups = useMemo(() => {
    const m = new Map();
    basket.forEach((it, i) => {
      const q = it.query || '(검색어 미기록)';
      if (!m.has(q)) m.set(q, []);
      m.get(q).push({ it, no: i + 1 });
    });
    return [...m.entries()].map(([q, rows]) => ({ q, rows }));
  }, [basket]);
  const isPicked = (r) => pickedKeys.has(basketKey(r));
  // ⤵ 내보낼 건수 — 지금 고른 범위 그대로(체크 모드에선 체크된 수). 0이면 내보내기 버튼을 잠근다.
  const expCount = expScope === 'picked' ? viewPicked : ((sd && sd.records) || []).length;
  // 새 결과가 오면 체크할 것이 없는데 '체크' 모드로 남지 않게 한다 — 버튼이 이유 없이 잠기던 자리
  useEffect(() => {
    if (expScope === 'picked' && sd && viewPicked === 0) setExpScope('all');
  }, [sd, viewPicked, expScope]);

  const flashBasket = (msg) => { setBasketFlash(msg); setTimeout(() => setBasketFlash(''), 2800); };

  // 담을 때의 값을 그대로 굱힌다 — 나중 검색 결과와 섞이지 않게(검색어·측정 시각 포함)
  const basketItemOf = (r, d) => ({
    key: basketKey(r),
    node: r.node || '',
    title: r.title || '',
    date: r.date || '',
    id: r.id || '',
    url: r.url || '',
    partOf: r.partOf || '',
    sources: Array.isArray(r.sources) ? r.sources : [],
    inst: r.inst || nameOf[(r.sources || [])[0]] || '',
    cite: r.cite || {},
    query: (d && d.query) || '',
    scopeLabel: (d && d.scopeLabel) || '',
    addedAt: new Date().toISOString(),
    measuredAt: (d && d.measuredAt) || '',
  });

  const toggleBasket = (r) => {
    const key = basketKey(r);
    if (!key) return;
    if (pickedKeys.has(key)) { setBasket((b) => removeFromBasket(b, key)); return; }
    if (basket.length >= BASKET_MAX) {
      setSFlash(`바구니는 ${BASKET_MAX}건까지 담습니다 — 내보낸 뒤 비워 주세요.`);
      setTimeout(() => setSFlash(''), 4000);
      return;
    }
    setBasket((b) => mergeBasket(b, basketItemOf(r, sd)));
    flashBasket('🧺 담았습니다');
  };

  // 이번 결과 전체 담기/해제 — 토스트에 실제로 담긴 건수를 적는다(상한에 걸린 것을 숨기지 않는다)
  const toggleAllInView = () => {
    const recs = (sd && sd.records) || [];
    if (!recs.length) return;
    if (recs.every((r) => pickedKeys.has(basketKey(r)))) {
      setBasket((b) => removeFromBasket(b, recs.map(basketKey)));
      flashBasket('이번 결과의 담기를 모두 해제했습니다');
      return;
    }
    const room = Math.max(BASKET_MAX - basket.length, 0);
    const fresh = recs.filter((r) => !pickedKeys.has(basketKey(r)));
    const add = fresh.slice(0, room).map((r) => basketItemOf(r, sd));
    if (add.length) setBasket((b) => mergeBasket(b, add));
    if (fresh.length > add.length) flashBasket(`${add.length}건 담음 · ${BASKET_MAX}건 상한에 걸려 나머지 ${fresh.length - add.length}건은 담지 못했습니다`);
    else flashBasket(`이번 결과 ${add.length}건 담음`);
  };

  // 플로팅 바의 '전체 해제' — 이번 검색 결과에서 담은 것만 뺀다(다른 검색에서 담은 것은 남는다)
  const deselectView = () => {
    const recs = (sd && sd.records) || [];
    if (!recs.length) return;
    setBasket((b) => removeFromBasket(b, recs.map(basketKey)));
    flashBasket('이번 결과에서 담은 것을 해제했습니다');
  };

  const clearBasket = () => {
    if (!basket.length) return;
    setBasket([]);
    setBasketFlash('');
  };

  const basketBase = (iso) => basketDocFileName(iso).replace(/\.doc$/, '');

  // .bib — 담은 순서 그대로. 키 중복은 lib/cite.js가 a·b·c…로 분리한다
  const downloadBasketBib = () => {
    if (!basket.length) return;
    const iso = new Date().toISOString();
    const entries = citationsToBib(basket, { accessedAt: iso });
    download(
      `${basketBase(iso)}.bib`,
      'application/x-bibtex;charset=utf-8',
      `% KOREA ARCHIVE 통합검색 — 연구 바구니 ${basket.length}건 · ${KST_FULL(iso)} KST\n`
      + `% 담은 검색어: ${bStats.queries.map((x) => x.q).join(', ') || '—'}\n`
      + '% 번호는 같은 큐레이션 문서(.doc)의 항목 번호와 같습니다. 한글 필드는 XeLaTeX/LuaLaTeX + kotex(또는 BibLaTeX)에서 읽습니다.\n\n'
      + entries,
    );
    flashBasket(`BibTeX 저장됨 · ${basket.length}건`);
  };

  // .ris — 레코드마다 담긴 검색어를 KW로 남긴다(여러 검색이 섞인 바구니)
  const downloadBasketRis = () => {
    if (!basket.length) return;
    const iso = new Date().toISOString();
    const text = citationsToRis(basket, { accessedAt: iso, query: (rec) => rec.query });
    download(`${basketBase(iso)}.ris`, 'application/x-research-info-systems;charset=utf-8', text);
    flashBasket(`RIS 저장됨 · ${basket.length}건`);
  };

  // .doc — 검색어별·소장기관별 건수·항목 표·인용 각주(BOM은 download 호출에서 붙인다)
  const downloadBasketDoc = () => {
    if (!basket.length) return;
    const iso = new Date().toISOString();
    const html = buildBasketDoc({
      items: basket, generatedAt: iso,
      origin: typeof window !== 'undefined' ? window.location.origin : '',
      meta: bMeta,
    });
    download(basketDocFileName(iso, bMeta), 'application/msword;charset=utf-8', `\uFEFF${html}`);
    flashBasket(`공문서(.doc) 저장됨 · ${basket.length}건`);
  };

  // 📄 채널 전략·탐색 결과서(.doc) — 이 브라우저가 만들고, 내려받기 전에 바이트로 BOM·UTF-8을 검사한다.
  // 서버 저장·외부 전송 없음(0B). 검사한 그 바이트를 그대로 내려받는다(검사와 파일이 다르지 않게).
  const downloadStrategyDoc = () => {
    if (!stratRows.length) { setStFlash('채널 인벤토리를 아직 받지 못했습니다 — 잠시 후 다시 시도해 주세요.'); return; }
    const iso = new Date().toISOString();
    const html = buildChannelStrategyDoc({
      channels: stratRows, themes: stratThemes, summary: stratSum,
      search: search.data && search.data.ok ? search.data : null,
      meta: bMeta,
      measuredAt: (cur && cur.measuredAt) || '', generatedAt: iso,
      origin: typeof window !== 'undefined' ? window.location.origin : '',
      sourceLabel: curKind === 'live' ? '방금 실측' : curKind === 'local' ? '이 브라우저 최근 실측' : '직전 자동 실측(저장 스냅샷)',
    });
    const bytes = new TextEncoder().encode(`\uFEFF${html}`);
    const bom = bytes.length > 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF;
    let utf8 = false;
    try { utf8 = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(3)) === html; } catch { utf8 = false; }
    const bad = (html.match(/\uFFFD/g) || []).length;
    download(strategyDocFileName(iso), 'application/msword;charset=utf-8', bytes);
    setStFlash(`전략서 저장됨 · ${(bytes.length / 1024).toFixed(1)}KB · UTF-8 BOM ${bom ? '확인' : '없음'} · UTF-8 ${utf8 ? '검증 통과' : '검증 실패'} · 깨진 문자 ${bad}건 · 외부 전송 0B`);
    setTimeout(() => setStFlash(''), 7000);
  };

  // 주제 조합 → 그 채널들만 선택하고 대표 질의로 바로 조회(결과는 아래 통합검색에 그려진다)
  const runStrategy = (t) => {
    setSel(t.keys);
    runSearch(t.q, 'all', { sources: t.keys.join(',') });
    setFlash(`‘${t.label}’ 조합 ${t.keys.length}곳으로 ‘${t.q}’ 조회 — 결과는 아래 통합검색에`);
    setTimeout(() => setFlash(''), 4600);
  };

  return (
    <main>
      <style>{css}</style>

      <header className="top">
        <div className="wrap">
          <a className="brand" href="/"><span className="seal">K</span>KOREA ARCHIVE<em>통합검색</em></a>
          <nav>
            <a href="/help.html">사용 안내</a>
            <a href="/help-en.html">English</a>
            <a href="#search">통합검색</a>
            <a href="#strategy">채널 전략</a>
            <a href="#compare">다중 비교</a>
            <a href="#demo">1클릭 체험</a>
            <a href="https://github.com/changgi/korea-archive-mcp">GitHub</a>
          </nav>
        </div>
      </header>

      <section className="hero">
        <div className="wrap">
          <div className="kick"><span className="live-dot" />Live channel status · 8개국 43개 채널</div>
          <h1>지금 이 순간,<br /><span>43개 기록관이 대답하고 있습니다</span></h1>
          <p className="lede">
            국내 <b>20</b> · 국외 <b>21</b> · 자체 <b>2</b> — 8개국 43개 채널(EU 집계·국제기구 3곳 포함)입니다.
            화면의 상태는 장식이 아니라 <b>42개 채널에 대표 질의를 실제로 보내</b> 받은 응답입니다.
            0건과 조회 불가를 구분하고, 기관이 거부하면 <b>우회하지 않고 그대로</b> 표시합니다.
          </p>
          <div className="stats">
            <div className="stat"><b>{totalCh}</b><span>채널 (국내 20·국외 21·자체 2)</span></div>
            <div className="stat"><b>{inv ? inv.countries : 8}개국</b><span>+ EU 집계·국제기구 3곳</span></div>
            <div className="stat"><b>{measured || '—'}</b><span>이번 실측 채널</span></div>
            <div className="stat"><b>{cur && cur.elapsedMs ? `${(cur.elapsedMs / 1000).toFixed(1)}s` : '—'}</b><span>병렬 점검 소요</span></div>
          </div>
          <div className="hero-links">
            <a className="btn p" href="#search">43채널 통합검색 + 인용 각주 →</a>
            <a className="btn p" href="#compare">📊 다중 키워드 비교 + .doc 보고서</a>
            <a className="btn g" href="#strategy">🧭 채널 전략·탐색 결과서(.doc)</a>
            <a className="btn g" href="#demo">대표 질의 3종 체험</a>
            <a className="btn g" href="#channels">채널 43개 보기</a>
            <a className="btn g" href="/help.html">MCP 연결 방법</a>
          </div>
        </div>
      </section>

      <div className="wrap">
        <section className="live" aria-live="polite">
          <div className="live-h">
            <h2>채널 상태</h2>
            <span className="when">
              {liveState === 'loading'
                ? <>점검 중 · <b>{elapsed.toFixed(1)}초</b> · 42개 기관에 골든 질의 발송</>
                : cur
                  ? <>{curKind === 'live' ? '방금 실측' : curKind === 'local' ? '이 브라우저의 최근 실측' : '직전 자동 실측'} · <b>{mounted ? KST(cur.measuredAt) : ''}</b> KST{cur.cached ? ' · 서버 캐시' : ''}</>
                  : '아직 실측 없음'}
            </span>
            <button className="btn small" onClick={() => runStatus(true)} disabled={liveState === 'loading'}>
              {liveState === 'loading' ? '점검 중…' : '지금 다시 점검'}
            </button>
          </div>

          <div className="meter" role="img" aria-label={`정상 ${totals.green} · 연결·0건 ${totals.amber} · 조회 실패 ${totals.red} · 기관 차단 ${totals.blocked}`}>
            {liveState === 'loading' && !measured
              ? <i className="none" style={{ width: '100%' }} />
              : <>
                <i className="green" style={{ width: `${pct(totals.green)}%` }} />
                <i className="amber" style={{ width: `${pct(totals.amber)}%` }} />
                <i className="red" style={{ width: `${pct(totals.red)}%` }} />
                <i className="blocked" style={{ width: `${pct(totals.blocked)}%` }} />
              </>}
          </div>

          <div className="tally">
            <span><i className="dot green" />정상 <b>{totals.green}</b></span>
            <span><i className="dot amber" />연결·0건 <b>{totals.amber}</b></span>
            <span><i className="dot red" />조회 실패 <b>{totals.red}</b></span>
            <span><i className="dot blocked" />기관 차단 <b>{totals.blocked}</b></span>
            <span><i className="dot" />미점검 <b>{Math.max(totalCh - measured, 0)}</b></span>
          </div>

          {/* 📡 유형별 가용성·응답속도 요약 — 정상/주의/지연 세 숫자와 유형별 내역(실측 ms 기준) */}
          {inv && (
            <div className="msum" role="group" aria-label={`유형별 요약 — 정상 ${hs.normal} · 주의 ${hs.caution} · 지연 ${hs.slow} · ${hs.measured}곳 실측`}>
              <div className="msum-h">
                <span className="msum-t">📡 유형별 요약</span>
                <span className="msum-at">
                  최근 점검 {cur ? <b>{mounted ? KST(cur.measuredAt) : '—'}</b> : '—'} KST · <b>{hs.measured}</b>곳 실측 · 평균 <b>{hs.avgMs != null ? msTxt(hs.avgMs) : '—'}</b>
                </span>
                <span className="msum-b ok">정상 <b>{hs.normal}</b></span>
                <span className="msum-b caution">주의 <b>{hs.caution}</b></span>
                <span className="msum-b slow">지연 <b>{hs.slow}</b></span>
                {hs.unmeasured > 0 && <span className="msum-b">미점검 <b>{hs.unmeasured}</b></span>}
              </div>
              <div className="msum-kinds">
                {hs.kinds.map((k) => (
                  <span className="msum-kd" key={k.kind}>
                    {k.label} <b>{k.normal}</b>/<b>{k.count}</b> 정상
                    {k.caution ? ` · 주의 ${k.caution}` : ''}
                    {k.slow ? ` · 지연 ${k.slow}` : ''}
                    {k.avgMs != null ? <em>평균 {msTxt(k.avgMs)}</em> : null}
                  </span>
                ))}
              </div>
              <p className="msum-note">
                <b>주의</b> = 연결·0건 {hs.cautionBreak.zero} · 기관 차단 {hs.cautionBreak.blocked} · 조회 실패 {hs.cautionBreak.failed} — 우회하지 않고 그대로 셉니다.
                {' '}<b>지연</b> = 응답 {Math.round(hs.slowMs / 1000)}초 초과 {hs.slow}곳
                {hs.slowest.length ? ` (${hs.slowest.map((s) => `${s.key} ${msTxt(s.ms)}`).join(' · ')})` : ''}.
                값은 <code>source_profile(&apos;health&apos;)</code> 실측에서만 계산합니다.
              </p>
            </div>
          )}

          <p className="legend">
            <code>골든 질의</code> = 그 기관에서 실제로 결과가 나오는 대표 질의(예: i815 <code>안중근</code> · gallica <code>Corée</code>).
            <br /><b>🟡</b> 연결은 정상인데 0건(질의·파서 점검 대상) · <b>⛔</b> 기관이 이 서버 망을 거부(우회하지 않음, 고장 아님) · <b>🔴</b> 타임아웃·기관 점검·파싱 실패. 
            상태는 <code>source_profile(institution=&apos;health&apos;)</code> 실호출 결과 그대로입니다.
          </p>

          {liveState === 'error' && (
            <p className="err">라이브 점검이 응답하지 않았습니다 — {liveErr}. 직전 실측값을 그대로 보여주고 있습니다. 잠시 후 &lsquo;지금 다시 점검&rsquo;을 눌러 주세요.</p>
          )}

          {cur && cur.pipelines && cur.pipelines.length > 0 && (
            <div className="pipe">
              {cur.pipelines.map((p, i) => (
                <span key={i}><i className={`dot ${p.status}`} /> {p.label.split('(')[0]} · {p.detail}</span>
              ))}
            </div>
          )}

          {slowest.length > 0 && (
            <div className="slow">
              <div className="slow-h">
                응답 시간 — 가장 느린 {slowest.length}곳
                <em>이번 실측 · 바 기준 최대 {maxMs.toLocaleString('ko-KR')}ms · 각 채널 대표 질의 실호출</em>
              </div>
              {slowest.map((r) => (
                <div className="slow-row" key={r.key}>
                  <span className="k">{r.key}</span>
                  <span className="nm" title={r.name}>{r.name}</span>
                  <span className="bar" role="img" aria-label={`${r.name} ${r.st.ms}ms`}><i style={{ width: `${Math.max(4, (r.st.ms / maxMs) * 100)}%` }} /></span>
                  <span className="ms">{r.st.ms.toLocaleString('ko-KR')}ms</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="block" id="strategy">
          <h2 className="sec">📊 기관·주제별 채널 전략 &amp; 📄 전략·탐색 결과서(.doc)</h2>
          <p className="sec-sub">
            지금 실측한 <b>상태·응답시간</b>과 채널이 내놓는 <b>원문 링크·IIIF·3종 인용</b>을 한 장에 접었습니다.
            주제를 고르면 <b>1차·교차 채널</b>이 그대로 선택되어 대표 질의로 조회하고, 같은 내용을 <b>A4 결재란 포함 .doc</b>으로 내려받습니다 —
            브라우저에서만 만들고 어디로도 보내지 않습니다(외부 전송 0B).
          </p>
          <div className="st-sum" role="group" aria-label={`채널 전략 요약 — 정상 ${stratSum.ok} · 지연 ${stratSum.slow} · 응답 0건 ${stratSum.zero} · 점검 중 ${stratSum.down}`}>
            <span className="st-b">기준 <b>{cur && mounted ? KST(cur.measuredAt) : '—'}</b></span>
            <span className="st-b ok">정상 <b>{stratSum.ok}</b></span>
            <span className="st-b slow">지연 <b>{stratSum.slow}</b></span>
            <span className="st-b zero">응답·0건 <b>{stratSum.zero}</b></span>
            <span className="st-b down">점검 중 <b>{stratSum.down}</b></span>
            <span className="st-b">평균 <b>{stratSum.avgMs != null ? msTxt(stratSum.avgMs) : '—'}</b></span>
            <span className="st-b">IIIF <b>{stratSum.iiif}</b>곳</span>
            <span className="st-b">인용 <b>3종</b> 전 채널</span>
            <button
              type="button"
              className="btn p"
              onClick={downloadStrategyDoc}
              disabled={!stratRows.length}
              title="채널 현황·주제별 조합·이번 탐색 결과·결재란을 담은 Word 호환 .doc (UTF-8 BOM · A4 · 외부 전송 0B)"
            >
              📄 전략·탐색 결과서(.doc)
            </button>
          </div>
          {stFlash && <p className="st-flash" role="status" aria-live="polite">{stFlash}</p>}
          <div className="st-themes">
            {stratThemes.map((t, i) => (
              <article className="st-card" key={t.id}>
                <div className="st-h">
                  <span className="st-no">{String(i + 1).padStart(2, '0')}</span>
                  <h3>{t.label}</h3>
                  <span className="st-q">&lsquo;{t.q}&rsquo;</span>
                </div>
                <p className="st-line">{t.strategy}</p>
                <div className="st-rowc">
                  <span className="st-lab">1차</span>
                  {t.primary.map((r) => (
                    <span className={`st-c ${r.bucket}`} key={r.key} title={`${r.name} — ${r.label}${r.ms != null ? ` · ${r.ms.toLocaleString('ko-KR')}ms` : ''}`}>
                      <i className={`dot ${r.bucket === 'ok' ? 'green' : r.bucket === 'down' ? 'red' : r.bucket === 'self' ? 'self' : 'amber'}`} />
                      {r.key}{r.ms != null ? <em>{msTxt(r.ms)}</em> : null}
                    </span>
                  ))}
                </div>
                <div className="st-rowc">
                  <span className="st-lab">교차</span>
                  {t.secondary.map((r) => (
                    <span className={`st-c ${r.bucket}`} key={r.key} title={`${r.name} — ${r.label}${r.ms != null ? ` · ${r.ms.toLocaleString('ko-KR')}ms` : ''}`}>
                      <i className={`dot ${r.bucket === 'ok' ? 'green' : r.bucket === 'down' ? 'red' : r.bucket === 'self' ? 'self' : 'amber'}`} />
                      {r.key}{r.ms != null ? <em>{msTxt(r.ms)}</em> : null}
                    </span>
                  ))}
                </div>
                <div className="st-f">
                  <span className="st-m">
                    조합 {t.count}곳 · 정상 {t.ok} · 지연 {t.slow} · 0건 {t.zero} · 점검 중 {t.down}
                    {t.avgMs != null ? ` · 평균 ${msTxt(t.avgMs)}` : ''} · IIIF {t.iiif}
                  </span>
                  <button type="button" className="btn" onClick={() => runStrategy(t)} title={`${t.keys.length}개 채널을 선택하고 ‘${t.q}’로 통합검색합니다`}>
                    이 조합으로 검색 →
                  </button>
                </div>
              </article>
            ))}
          </div>
          <details className="st-detail">
            <summary>43채널 상세표 펼치기 — 상태 · 응답시간 · 원문링크 · IIIF · 인용</summary>
            <div className="tbl-wrap">
              <table className="st-t">
                <thead>
                  <tr>
                    <th>채널</th><th>기관</th><th>권역</th><th>상태</th>
                    <th className="n">응답</th><th className="n">건수</th>
                    <th className="yn">원문링크</th><th className="yn">IIIF</th><th className="yn">인용</th>
                  </tr>
                </thead>
                <tbody>
                  {stratRows.map((r) => (
                    <tr key={r.key} className={r.bucket === 'down' ? 'down' : ''}>
                      <td className="k">{r.key}</td>
                      <td>{r.name}</td>
                      <td>{r.countryKo}</td>
                      <td>{r.label}</td>
                      <td className="n">{r.ms != null ? `${r.ms.toLocaleString('ko-KR')}ms` : '—'}</td>
                      <td className="n">{r.count != null ? r.count : '—'}</td>
                      <td className="yn">✓</td>
                      <td className="yn">{r.iiif ? '✓' : '—'}</td>
                      <td className="yn">✓</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="st-note">
              원문링크 = 기관이 준 기록마다 원문 URL · IIIF = 자체 매니페스트 브리지(<code>/iiif/…</code>) · 인용 = 카드마다 1클릭 3종 각주(KCI · 공문서 · BibTeX).
              <b>0건</b>은 응답했지만 결과가 없는 것이고, <b>—</b>는 응답하지 못한 것입니다(기록 없음과 다름).
            </p>
          </details>
        </section>

        <section className="block" id="search">
          <h2 className="sec">🔍 43채널 실시간 통합검색 &amp; 📝 3종 인용 각주 자동 생성기</h2>
          <p className="sec-sub">
            <b>연구 목적별 채널 묶음</b>(독립운동·근현대사 / 고문서·족보·왕실 / 공공기록·행정 / 해외 소재 한국학 / 국제기구·정전)을 누르면
            <b>그 목적의 채널만</b> 골라 바로 조회합니다. 검색어 하나를 선택 채널에 <b>동시에</b> 보냅니다(<code>cross_search</code> 실호출). 돌아온 카드마다
            <b>① KCI 학술 각주 · ② 공문서 출처 표기 · ③ BibTeX · ④ RIS</b>를 만들고,
            카드의 <b>「📋 인용 복사 (KCI · BibTeX · RIS)」</b> 한 번으로 세 형식을 클립보드에 함께 담습니다.
            응답하지 못한 채널은 숨기지 않고 <b>빨간 칩</b>으로 남겨 &lsquo;0건&rsquo;과 &lsquo;못 물어봄&rsquo;을 구분합니다.
            결과는 <b>목록 보기</b>와 <b>연표 보기</b>(연대별)로 나눠 보고, <b>RIS(.ris) · BibTeX(.bib) · CSV(.csv, UTF-8 BOM) · 연구 요약서(.doc)</b> 네 형식으로 <b>이번 결과 전체</b>나 <b>카드의 ☑ 체크로 고른 것만</b> 한 번에 내려받습니다(모두 이 브라우저에서 만들며 외부 전송 0B).
            찾은 검색어·채널 조합은 <b>🕘 최근 검색 히스토리</b>에 최대 10건 남아 칩 하나로 다시 조회됩니다.
            결과 위에는 이번 응답의 <b>소장기관·자료유형 분포</b>를 100% 누적 막대와 상위 기관 칩으로 함께 보여 줍니다.
            여러 번 다른 검색어로 찾아본 기록은 카드의 <b>🧺 바구니 담기</b>로 모아 두고, <b>담은 것만</b> 같은 3종으로 한 번에 내려받을 수 있습니다.
          </p>

          {/* 🎯 연구 목적별 채널 묶음 — 버튼 한 번으로 그 목적의 채널만 골라 바로 조회하고, 조건은 링크로 복사된다 */}
          <div className="picker" role="group" aria-label="연구 목적별 채널 묶음과 검색 조건 링크">
            <div className="picker-h">
              <span className="picker-t">🎯 연구 목적별 채널 묶음</span>
              <span className="picker-n">
                {sel.length ? <>선택 <b>{sel.length}</b>곳만 조회</> : <>전체 <b>{scopeCounts[search.scope]}</b>곳 조회</>}
                {' · '}누르면 그 채널만 바로 검색합니다
              </span>
              <button
                className="btn picker-copy"
                type="button"
                onClick={copyLink}
                title="지금 검색어와 선택 채널을 주소(?q=…&ch=…)로 복사합니다 — 브라우저 밖으로 나가지 않습니다"
              >
                🔗 검색 조건 링크 복사
              </button>
            </div>
            <div className="picker-row">
              {RESEARCH_PRESETS.map((p) => {
                const on = sel.length === p.keys.length && p.keys.every((k) => sel.includes(k));
                return (
                  <button key={p.id} type="button" className="preset pset" aria-pressed={on} onClick={() => applyPreset(p)} title={p.note}>
                    {p.label}<b>{p.keys.length}곳</b><em>&lsquo;{p.q}&rsquo;</em>
                  </button>
                );
              })}
              {sel.length > 0 && (
                <button type="button" className="chip" onClick={clearSel}>전체 {totalCh}곳으로</button>
              )}
            </div>
            {sel.length > 0 && (
              <div className="picker-sel" role="group" aria-label={`선택한 채널 ${sel.length}곳`}>
                <span className="f-lab">선택 {sel.length}</span>
                {sel.map((k) => (
                  <button key={k} type="button" className="chip" aria-pressed="true" onClick={() => toggleSel(k)} title={`${nameOf[k] || k} — 선택에서 빼기`}>
                    {k} <span className="x" aria-hidden="true">✕</span>
                  </button>
                ))}
              </div>
            )}
            {linkNote.msg && <p className={`picker-flash${linkNote.ok ? '' : ' bad'}`} role="status" aria-live="polite">{linkNote.msg}</p>}
            <p className="picker-note">
              프리셋은 <b>그 목적의 기관과 대표 질의</b>로 바로 조회합니다 — 검색어를 직접 넣었다면 그 검색어로 조회하고, 43곳 전부보다 빠릅니다.
              채널 카드의 <b>＋ 선택</b>으로 직접 고를 수도 있습니다. 검색어와 선택 채널은 주소(<code>?q=…&amp;ch=…</code>)에 담기며,
              링크를 열면 <b>같은 조건이 그대로 되살아납니다</b> — 서버 저장·외부 전송 0B.
            </p>
          </div>

          <div className="search-box">
            <form className="s-row" onSubmit={(e) => { e.preventDefault(); runSearch(sInput, search.scope); }}>
              <input
                className="s-q"
                type="search"
                value={sInput}
                onChange={(e) => setSInput(e.target.value)}
                placeholder="검색어 — 예: 유관순, 의궤, Korea armistice, 안중근, 한강"
                aria-label="43채널 통합검색어"
                maxLength={80}
              />
              <button className="s-go" type="submit" disabled={search.state === 'loading'}>
                {search.state === 'loading' ? `검색 중 ${sElapsed.toFixed(1)}초` : '통합검색'}
              </button>
            </form>
            {/* 🕘 최근 검색 히스토리 — 칩 한 번으로 같은 검색어·채널 조합을 다시 조회한다(이 브라우저에만, 최대 10건) */}
            {recent.length > 0 && (
              <div className="recent-row" role="group" aria-label="최근 검색 히스토리">
                <span className="f-lab">🕘 최근 검색 <b>{recent.length}</b>/{RECENT_MAX}</span>
                {recent.map((it) => {
                  const k = recentKey(it);
                  const cur = search.state !== 'idle' && search.q === it.q
                    && (it.channels.length
                      ? sel.length === it.channels.length && it.channels.every((x) => sel.includes(x))
                      : sel.length === 0);
                  const when = recentWhen(it);
                  return (
                    <button
                      key={k}
                      type="button"
                      className={`chip recent-chip${cur ? ' cur' : ''}`}
                      aria-pressed={cur}
                      onClick={() => applyRecent(it)}
                      title={`${recentLabel(it, SCOPE_LABEL[it.scope] || '전체')}${when ? ` · ${when}` : ''} — 누르면 같은 조건으로 다시 조회합니다`}
                    >
                      {recentLabel(it, SCOPE_LABEL[it.scope] || '전체')}
                    </button>
                  );
                })}
                <button type="button" className="recent-clear" onClick={clearRecent}>히스토리 지우기</button>
              </div>
            )}
            <div className="s-presets">
              <span className="f-lab">질의 프리셋</span>
              {SEARCH_PRESETS.map((p) => (
                <button
                  key={p.q}
                  type="button"
                  className="preset"
                  aria-pressed={search.q === p.q && search.state !== 'idle'}
                  onClick={() => runSearch(p.q, search.scope)}
                >
                  {p.t}<b>&lsquo;{p.q}&rsquo;</b>
                </button>
              ))}
              <div className="s-scope" role="group" aria-label="검색 범위">
                {SEARCH_SCOPES.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className="chip"
                    aria-pressed={search.scope === o.id && !sel.length}
                    onClick={() => {
                      setSel([]); // 범위를 고르면 채널 선택은 풀린다(주소가 두 말을 하지 않게)
                      if (search.q && search.state !== 'idle') runSearch(search.q, o.id, { sources: '' });
                      else setSearch((s) => ({ ...s, scope: o.id }));
                    }}
                  >
                    {o.label} <b>{scopeCounts[o.id]}</b>
                  </button>
                ))}
              </div>
            </div>
            <p className="s-note">
              범위는 <code>lib/channels.js</code>의 채널 정의에서 그대로 계산합니다(전체 {scopeCounts.all} · 국내 {scopeCounts.kr} · 국외·국제기구 {scopeCounts.intl}).
              기관 상태를 기다리지 않고 돌아온 것부터 그리며, 늦거나 막힌 채널은 결과 아래에 이름으로 남깁니다.
            </p>
          </div>

          <div className="panel" style={{ marginTop: 14 }}>
            {search.state === 'idle' && <p className="empty">검색어를 넣거나 프리셋을 누르면 실제 MCP 응답이 여기에 그려집니다.</p>}
            {search.state === 'loading' && (
              <>
                <div className="s-head">
                  <span className="idx">검색 중</span><b>&lsquo;{search.q}&rsquo;</b> ·
                  <b>{sel.length || scopeCounts[search.scope]}</b>개 기관에 동시 질의 · <b>{sElapsed.toFixed(1)}초</b>
                </div>
                <p className="s-note">전 채널 병렬 수집 — 보통 10~20초 걸립니다. 응답하지 않은 채널은 실패로 표시하고 숨기지 않습니다.</p>
                <div className="recs">{[0, 1, 2].map((i) => <div className="skel" key={i} />)}</div>
              </>
            )}
            {search.state === 'error' && (
              <p className="err">통합검색이 응답하지 않았습니다 — {search.err}. 기관 점검·시간 초과일 수 있으니 잠시 후 다시 시도해 주세요.</p>
            )}
            {sd && sd.ok && (
              <>
                <div className="s-head">
                  <span className="idx">질의</span><b>&lsquo;{sd.query}&rsquo;</b> · {sd.selected ? <>선택 <b>{sd.sourcesRequested}</b>곳</> : <>{sd.scopeLabel} 채널 <b>{sd.sourcesRequested}</b>곳</>} 실호출 ·
                  병합 <b>{sd.total}건</b>{sd.ledgerMerged ? ` (원장 재확인 ${sd.ledgerMerged}건 합침)` : ''} · {((sd.elapsedMs || 0) / 1000).toFixed(1)}초
                  {sd.cached ? ' · 캐시' : ''}{sd.stale ? ' · 직전 응답(점검 실패)' : ''}
                  <button className="btn small" type="button" onClick={() => runSearch(sd.query, sd.scope, { sources: (sd.selected || []).join(',') })} disabled={search.state === 'loading'}>다시 검색</button>
                </div>
                {/* 일괄 내보내기 4종(체크한 카드 / 이번 결과 전체) + 목록·연표 전환 — 결과 상단에 고정한다 */}
                <div className="res-tools">
                  <div className="exp-bar" role="group" aria-label="검색 결과 일괄 내보내기">
                    <span className="exp-lab">일괄 내보내기</span>
                    <div className="exp-scope" role="group" aria-label="내보낼 범위">
                      <button
                        type="button"
                        aria-pressed={expScope === 'all'}
                        onClick={() => setExpScope('all')}
                        title="이번 응답의 카드 전부를 내보냅니다"
                      >전체 {sd.records.length}</button>
                      <button
                        type="button"
                        aria-pressed={expScope === 'picked'}
                        onClick={() => setExpScope('picked')}
                        disabled={!viewPicked}
                        title={viewPicked ? `카드의 ☑ 체크로 고른 ${viewPicked}건만 내보냅니다` : '카드의 ☑ 체크로 고른 항목이 없습니다'}
                      >체크 {viewPicked}</button>
                    </div>
                    <button className="btn" type="button" onClick={() => downloadRis(sd)} disabled={!expCount} title="EndNote·Zotero·RefWorks가 읽는 RIS 표준 형식">📖 RIS (.ris)</button>
                    <button className="btn" type="button" onClick={() => downloadBib(sd)} disabled={!expCount} title="인용 관리·논문에 붙이는 BibTeX 한 파일 (lib/cite.js)">📚 BibTeX (.bib)</button>
                    <button className="btn" type="button" onClick={() => downloadRecordsCsv(sd)} disabled={!expCount} title="엑셀·구글 시트에서 바로 여는 CSV (UTF-8 BOM · 소장기관·자료명·연대·원문 URL·KCI 각주)">📊 CSV (.csv)</button>
                    <button className="btn" type="button" onClick={() => downloadSearchDoc(sd)} disabled={!expCount} title="검색어·검색 일시·채널별 건수·항목 표·KCI 각주를 담은 Word 호환 문서">📝 연구 요약서 (.doc)</button>
                    <span className="exp-n">
                      {expScope === 'picked' ? <>체크 <b>{viewPicked}</b>건</> : <>결과 <b>{sd.records.length}</b>건</>}
                      {' · '}<small>외부 전송 0B — 이 브라우저에서 만듭니다</small>
                    </span>
                    {sFlash && <span className="f-toast">{sFlash}</span>}
                  </div>
                  <div className="view-tabs" role="group" aria-label="검색 결과 보기 방식">
                    <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>목록 보기</button>
                    <button type="button" aria-pressed={view === 'timeline'} onClick={() => setView('timeline')}>연표 보기</button>
                  </div>
                  <button
                    type="button"
                    className="bk-btn ghost"
                    onClick={toggleAllInView}
                    disabled={!sd.records.length}
                    title="이번 검색 결과 카드를 전부 담거나(이미 다 담겼다면) 전부 뺍니다"
                  >
                    {sd.records.length > 0 && sd.records.every(isPicked) ? '☑ 이 결과 전체 해제' : '☑ 이 결과 전체 담기'}
                  </button>
                  <button
                    type="button"
                    className="bk-btn"
                    onClick={() => setBasketOpen(true)}
                    aria-label={`연구 바구니 열기 — 담긴 ${basket.length}건`}
                  >
                    🧺 바구니 {basket.length}건
                  </button>
                </div>
                {/* 📊 이번 응답의 소장기관·자료유형 분포 — 100% 누적 막대 + 상위 기관 칩 */}
                <div className="dist" role="group" aria-label="검색 결과 분포 요약">
                  <div className="dist-h">
                    <span className="dist-t">📊 결과 분포</span>
                    <span className="dist-n">
                      이번 응답 카드 <b>{dist.total}</b>건 · 소장기관 <b>{dist.inst.kinds}</b>곳 · 자료유형 <b>{dist.type.buckets.length}</b>종
                    </span>
                  </div>
                  {dist.total === 0 ? (
                    <p className="dist-no">분포를 셀 기록이 없습니다 — 0건은 &lsquo;그 기관에 기록이 없다&rsquo;는 뜻이 아닙니다.</p>
                  ) : (
                    <>
                      <div className="dist-row">
                        <span className="dist-lab">소장기관</span>
                        <div className="dist-bar" role="img" aria-label={distLabel}>
                          {dist.inst.bar.map((b, i) => (
                            <i
                              key={b.label}
                              style={{ flex: `${b.count} 1 0`, background: INST_COLORS[i % INST_COLORS.length] }}
                              title={`${b.label} — ${b.count}건 (${b.pct}%)`}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="dist-chips">
                        {dist.inst.bar.map((b, i) => (
                          <span
                            className={`dist-chip${b.other ? ' more' : ''}`}
                            key={b.label}
                            title={`${b.label} — ${b.count}건 / ${dist.total}건 (${b.pct}%)`}
                          >
                            <i className="sw" style={{ background: INST_COLORS[i % INST_COLORS.length] }} />
                            <span className="nm">{b.label}</span><b>{b.count}</b><em>{b.pct}%</em>
                          </span>
                        ))}
                      </div>
                      <div className="dist-row">
                        <span className="dist-lab">자료유형</span>
                        <div className="dist-bar" role="img" aria-label={dist.type.buckets.map((b) => `${b.label} ${b.count}건(${b.pct}%)`).join(' · ')}>
                          {dist.type.buckets.map((b) => (
                            <i
                              key={b.label}
                              style={{ flex: `${b.count} 1 0`, background: TYPE_COLORS[b.label] || '#b3a894' }}
                              title={`${b.label} — ${b.count}건 (${b.pct}%)`}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="dist-chips">
                        {dist.type.buckets.map((b) => (
                          <span
                            className="dist-chip"
                            key={b.label}
                            title={`${b.label} — ${b.count}건 (${b.pct}%)${b.channels.length ? ` · ${b.channels.join(', ')}` : ''}`}
                          >
                            <i className="sw" style={{ background: TYPE_COLORS[b.label] || '#b3a894' }} />
                            <span className="nm">{b.label}</span><b>{b.count}</b><em>{b.pct}%</em>
                          </span>
                        ))}
                      </div>
                      <p className="dist-note">
                        소장기관은 기관이 준 소장처(없으면 첫 채널)입니다. 자료유형은 ① 원문 파일 형식(media) ② 채널 대표 매체 순으로 판정하고,
                        근거가 없으면 <b>미상</b>으로 남깁니다 — 문서로 지어내지 않습니다. 막대는 이번에 표시된 카드 <b>{dist.total}</b>건 기준 100% 누적입니다.
                      </p>
                    </>
                  )}
                </div>
                <div className="s-chan">
                  {sd.channels.map((c) => (
                    <span className={`s-chip ${c.status}`} key={c.key} title={`${c.name} — ${c.status === 'red' ? '응답 없음(시간 초과·차단·기관 점검)' : `${c.count}건`}`}>
                      {c.key} <b>{c.status === 'red' ? '—' : `${c.count}건`}</b>
                    </span>
                  ))}
                </div>
                <div className="tally" style={{ marginTop: 4 }}>
                  <span><i className="dot green" />응답 있음 <b>{sd.tally.green}</b></span>
                  <span><i className="dot amber" />0건(확정) <b>{sd.tally.amber}</b></span>
                  <span><i className="dot red" />응답 없음·지연 <b>{sd.tally.red}</b></span>
                </div>
                {sd.failed.length > 0 && (
                  <div className="s-fail">
                    <span>
                      🔴 <b>{sd.failed.length}곳</b>이 이번에 응답하지 않았습니다({sd.failed.join(', ')}) — 시간 초과·차단·기관 점검이며
                      <b> &lsquo;그 기관에 기록이 없다&rsquo;는 뜻이 아닙니다</b>.
                    </span>
                    <button className="btn small" type="button" onClick={retryFailed} disabled={retry === 'loading'}>
                      {retry === 'loading' ? '재검색 중…' : retry === 'done' ? '✓ 반영됨' : '실패 채널만 다시'}
                    </button>
                  </div>
                )}
                {sd.zero.length > 0 && (
                  <p className="s-zero">
                    🟡 <b>{sd.zero.length}곳</b>은 응답했지만 이 검색어로 0건입니다 — 기관 색인·표기 차이일 수 있으니 다른 표기로도 시도해 보세요.
                  </p>
                )}
                {view === 'list' && (
                <div className="recs" style={{ marginTop: 14 }}>
                  {sd.records.map((r, i) => (
                    <article className={`rec${isPicked(r) ? ' picked' : ''}`} key={r.node || `${r.sources[0]}-${i}`}>
                      <div className="rec-tags">
                        {r.sources.map((s) => <span className="tag" key={s} title={nameOf[s] || s}>{s}</span>)}
                        {r.sources.length > 1 && <span className="tag cross">교차확인</span>}
                        {r.cite && r.cite.host ? <span className="tag">{r.cite.host}</span> : null}
                        <label className={`bk-pick${isPicked(r) ? ' on' : ''}`} title="이 기록을 연구 바구니에 담아 둡니다 — 다른 검색에서 더 담은 뒤 한 번에 내보냅니다">
                          <input
                            type="checkbox"
                            checked={isPicked(r)}
                            onChange={() => toggleBasket(r)}
                            aria-label={`바구니 담기 — ${r.title || '(제목 없음)'}`}
                          />
                          🧺 바구니 담기
                        </label>
                      </div>
                      <h4>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}</h4>
                      <div className="rec-meta">
                        {r.date ? `${r.date} · ` : ''}{r.inst || nameOf[r.sources[0]] || r.sources[0]}
                        {r.partOf ? ` › ${r.partOf}` : ''}{r.id ? ` · ${r.id}` : ''}
                      </div>
                      <div className="cite-bar">
                        <span className="cite-lab">인용 복사</span>
                        <button
                          type="button"
                          className={`cb primary${copiedKey === `${r.node || i}:bundle` ? ' on' : ''}`}
                          onClick={() => copyCiteBundle(r.node || String(i), r)}
                          aria-label={`인용 복사 (KCI · BibTeX · RIS) — ${r.title || '(제목 없음)'}`}
                          title="소장기관·자료명·연도·원문 URL을 KCI · BibTeX · RIS 세 형식으로 한 번에 복사합니다"
                        >
                          {copiedKey === `${r.node || i}:bundle` ? '✓ 3형식 복사됨' : '📋 인용 복사 (KCI · BibTeX · RIS)'}
                        </button>
                        {CITE_KINDS.map((k) => (
                          <button
                            key={k.id}
                            type="button"
                            className={`cb ${copiedKey === `${r.node || i}:${k.id}` ? 'on' : ''}`}
                            onClick={() => copyOne(r.node || String(i), k.id, r.cite[k.id])}
                            aria-label={`${k.label} 복사 — ${r.title}`}
                            title={`${k.label}로 클립보드에 복사`}
                          >
                            {copiedKey === `${r.node || i}:${k.id}` ? '✓ 복사됨' : k.short}
                          </button>
                        ))}
                        <button
                          type="button"
                          className="cb ghost"
                          onClick={() => setOpenCite(openCite === (r.node || String(i)) ? '' : (r.node || String(i)))}
                          aria-expanded={openCite === (r.node || String(i))}
                          aria-controls={`cite-${r.node || i}`}
                        >
                          {openCite === (r.node || String(i)) ? '접기' : '인용 미리보기'}
                        </button>
                        {citeNote.node === (r.node || String(i)) && (
                          <span className={`cite-flash${citeNote.ok ? '' : ' bad'}`} role="status" aria-live="polite">{citeNote.msg}</span>
                        )}
                      </div>
                      {openCite === (r.node || String(i)) && (
                        <div className="cite-prev" id={`cite-${r.node || i}`}>
                          {CITE_KINDS.map((k) => (
                            <div className="cp" key={k.id}>
                              <span>
                                {k.label}
                                <button type="button" onClick={() => copyOne(r.node || String(i), k.id, r.cite[k.id])}>
                                  {copiedKey === `${r.node || i}:${k.id}` ? '✓ 복사됨' : '복사'}
                                </button>
                              </span>
                              <code>{r.cite[k.id]}</code>
                            </div>
                          ))}
                          <div className="cp">
                            <span>
                              RIS
                              <button type="button" onClick={() => copyOne(r.node || String(i), 'ris', risOf(r))}>
                                {copiedKey === `${r.node || i}:ris` ? '✓ 복사됨' : '복사'}
                              </button>
                            </span>
                            <code>{risOf(r)}</code>
                          </div>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
                )}
                {view === 'timeline' && (
                  tl.total > 0 ? (
                    <div className="tl-wrap">
                      <p className="tl-sum">
                        <b>연표</b> 연도 확인 {tl.dated}건 · 연대 미상 {tl.undated}건
                        {tl.earliest != null && <> · {tl.earliest}–{tl.latest}년</>}
                        <span className="tl-note">연도는 기관이 준 날짜에서 먼저 찾고, 없을 때만 제목의 ‘1902년’·‘1902 ~ 1920’ 표기를 씁니다 — 확인할 수 없는 자료는 ‘연대 미상’으로 남깁니다.</span>
                      </p>
                      {tl.groups.map((g) => (
                        <section className={`tl-era${g.from == null ? ' unknown' : ''}`} key={g.id} aria-label={`${g.label} ${g.items.length}건`}>
                          <div className="tl-era-h">
                            <span className="tl-era-lab">{g.label}</span>
                            <span className="tl-era-n">{g.items.length}건</span>
                            <span className="tl-era-range">{g.from == null ? '연도 확인 불가' : g.from === g.to ? `${g.from}년` : `${g.from}–${g.to}년`}</span>
                          </div>
                          <ol className="tl-list">
                            {g.items.map((it) => {
                              const r = it.rec;
                              return (
                                <li className="tl-item" key={it.key}>
                                  <span className="tl-year">{it.year == null ? '—' : it.year}</span>
                                  <div className="tl-body">
                                    <h4>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}</h4>
                                    <div className="tl-meta">
                                      {r.date ? `${r.date} · ` : ''}{r.inst || nameOf[r.sources[0]] || r.sources[0]}
                                      {r.partOf ? ` › ${r.partOf}` : ''}{r.id ? ` · ${r.id}` : ''}
                                      {it.yearFrom === 'title' ? ' · 연도는 제목에서' : ''}
                                    </div>
                                    <div className="tl-src">
                                      {r.sources.map((s) => <span className="tag" key={s} title={nameOf[s] || s}>{s}</span>)}
                                      {r.sources.length > 1 && <span className="tag cross">교차확인</span>}
                                    </div>
                                  </div>
                                </li>
                              );
                            })}
                          </ol>
                        </section>
                      ))}
                    </div>
                  ) : (
                    <p className="empty">연표로 묶을 기록이 없습니다 — 목록 보기에서 채널 상태를 확인해 주세요.</p>
                  )
                )}
                {sd.records.length === 0 && (
                  <p className="empty">이번 응답에는 기록이 없습니다 — 기관 점검·표기 문제일 수 있으니 다른 검색어·범위로 교차하세요(0건은 부재가 아닙니다).</p>
                )}
                {sd.records.length > 0 && (
                  <div className="cite-all">
                    <button className="btn small" type="button" onClick={() => copyAllKci(sd)} title="번호를 붙인 KCI 각주 목록을 복사 — 논문 각주에 그대로 붙여넣기">
                      {copiedKey === 'ALL:kci' ? '✓ 각주 목록 복사됨' : '각주 목록 복사 (KCI 번호순)'}
                    </button>
                    <span className="f-toast">일괄 내보내기(RIS · BibTeX · CSV · .doc)는 결과 위쪽에 있습니다.</span>
                  </div>
                )}
                <p className="s-note" style={{ marginTop: 10 }}>
                  인용 각주는 <b>기관이 준 값만</b>으로 만듭니다 — 저자·연도를 지어내지 않고, 없는 값은 &lsquo;연도 미상&rsquo;으로 남깁니다.
                  여러 소장처에 있는 기록은 <b>카드의 첫 기관</b>을 기준으로 인용하고 나머지는 &lsquo;교차 확인&rsquo;으로 적습니다 — 원 소장처·사본 관계는 태그와 원문 링크로 확인하세요.
                  인용 전 원문에서 서지사항을 대조하세요. 생성: {KST_FULL(sd.measuredAt)} KST
                </p>
              </>
            )}
          </div>
        </section>

        <section className="block" id="compare">
          <h2 className="sec">📊 다중 키워드 비교 &amp; 📄 연구 조사 보고서(.doc)</h2>
          <p className="sec-sub">
            최대 <b>3개 키워드</b>를 등록된 전 채널에 <b>차례로</b> 조회해 <b>채널별·키워드별 회신 건수 비교표</b>를 만들고,
            검색 결과와 <b>3종 인용 각주</b>를 묶은 <b>Word 보고서(.doc)</b>를 브라우저에서 바로 내려받습니다.
            보고서는 이 브라우저가 만들며 <b>어디로도 보내지 않습니다</b>. 같은 표를 엑셀에서 바로 집계할 수 있도록 <b>UTF-8 BOM CSV</b>로도 내려받습니다.
          </p>
          <div className="cmp-box">
            <div className="cmp-form">
              <div className="cmp-kws">
                {cmpKws.map((v, i) => (
                  <label className="cmp-kw" key={i}>
                    <span>키워드 {i + 1}{i === 0 ? ' (필수)' : ''}</span>
                    <input
                      type="search"
                      value={v}
                      maxLength={80}
                      onChange={(e) => setCmpKws((arr) => arr.map((x, j) => (j === i ? e.target.value : x)))}
                      placeholder={['예: 유관순', '예: 의궤', '예: 독도'][i]}
                      aria-label={`비교 키워드 ${i + 1}`}
                    />
                  </label>
                ))}
              </div>
              <button type="button" className="cmp-go" onClick={runCompare} disabled={cmp.state === 'loading'}>
                {cmp.state === 'loading' ? `비교 중 ${cmp.done}/${cmp.keywords.length}` : '키워드 비교 실행'}
              </button>
            </div>
            <div className="cmp-presets">
              <span className="f-lab">프리셋</span>
              {COMPARE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="preset"
                  aria-pressed={p.kws.every((k, i) => cmpKws[i] === k)}
                  onClick={() => setCmpKws([...p.kws, ...Array(Math.max(0, MAX_KEYWORDS - p.kws.length)).fill('')])}
                >
                  {p.label}<b>{p.kws.join(' · ')}</b>
                </button>
              ))}
              <div className="s-scope" role="group" aria-label="비교 검색 범위">
                {SEARCH_SCOPES.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className="chip"
                    aria-pressed={cmpScope === o.id}
                    onClick={() => setCmpScope(o.id)}
                  >
                    {o.label} <b>{scopeCounts[o.id]}</b>
                  </button>
                ))}
              </div>
            </div>

            {cmp.err && <p className="err" style={{ marginTop: 12 }}>{cmp.err}</p>}

            {cmp.keywords.length > 0 && cmp.state !== 'idle' && (
              <div className="cmp-prog" aria-live="polite">
                {cmp.keywords.map((k, i) => {
                  const r = cmp.results[i];
                  const st = r ? (r.ok ? 'ok' : 'fail') : (cmp.state === 'loading' && cmp.done === i ? 'running' : 'wait');
                  const txt = r ? (r.ok ? `${r.total}건 · ${(r.elapsedMs / 1000).toFixed(1)}초` : '조회 실패') : (st === 'running' ? '검색 중…' : '대기');
                  return <span className={`cmp-st ${st}`} key={`${k}-${i}`}><b>{k}</b> {txt}</span>;
                })}
              </div>
            )}

            {cmp.state === 'idle' && (
              <p className="empty">키워드 2~3개를 넣고 〈키워드 비교 실행〉을 누르면, 키워드마다 전 채널에 실호출해 비교표를 그리고 보고서를 만들 수 있습니다. 프리셋으로 바로 시작해도 됩니다.</p>
            )}
            {cmp.state === 'loading' && !cmp.results.length && (
              <p className="s-note">첫 키워드부터 차례로 43개 채널에 질의합니다 — 보통 키워드당 10~20초 걸립니다. 끝난 키워드부터 표에 채웁니다.</p>
            )}
            {cmp.state === 'done' && !cmp.results.some((r) => r && r.ok) && (
              <p className="err">모든 키워드에서 응답을 받지 못했습니다 — 기관 점검·시간 초과일 수 있으니 잠시 후 다시 시도해 주세요. 이는 ‘기록이 없다’는 뜻이 아닙니다.</p>
            )}

            {cmp.results.some((r) => r && r.ok) && (
              <>
                <div className="cmp-head">
                  <span>채널별·키워드별 회신 건수 — <b>{cmpMatrix.rows.length}</b>개 채널 × <b>{cmp.keywords.length}</b>개 키워드</span>
                  {cmp.state === 'loading' && <span>· {cmp.done}/{cmp.keywords.length} 완료</span>}
                  <span className="cmp-acts">
                  <button
                    className="btn small"
                    type="button"
                    onClick={downloadReport}
                    disabled={cmp.state === 'loading'}
                    title="지금 비교 결과와 인용 각주를 Word 호환 .doc 한 파일로 내려받기"
                  >
                    📄 연구 보고서(.doc) 내려받기
                  </button>
                  <button
                    className="btn small"
                    type="button"
                    onClick={downloadCompareCsv}
                    disabled={cmp.state === 'loading'}
                    title="화면의 비교표를 엑셀에서 바로 열리는 UTF-8 BOM CSV로 내려받기 — 이 브라우저에서 만들고 어디로도 보내지 않습니다"
                  >
                    📥 비교표 CSV (.csv)
                  </button>
                  </span>
                </div>
                {cmpFlash && <p className="f-toast" style={{ margin: '0 0 8px' }}>{cmpFlash}</p>}
                <div className="cmp-sort" role="group" aria-label="비교표 정렬">
                  <button type="button" className="chip" aria-pressed={cmpSort === 'sum'} onClick={() => setCmpSort('sum')}>합계 순</button>
                  <button type="button" className="chip" aria-pressed={cmpSort !== 'sum'} onClick={() => setCmpSort('inv')}>채널 등록 순</button>
                </div>
                <div className="cmp-scroll" tabIndex={0} role="region" aria-label="채널별·키워드별 건수 비교표">
                  <table className="cmp">
                    <thead>
                      <tr>
                        <th className="na">채널</th>
                        {cmp.keywords.map((k, i) => (
                          <th key={`${k}-${i}`}>
                            {k}<em>{cmp.results[i] && cmp.results[i].ok ? `병합 ${cmp.results[i].total}건` : '—'}</em>
                          </th>
                        ))}
                        <th>합계</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cmpRows.map((row) => (
                        <tr key={row.key}>
                          <td className="na"><span className="k">{row.key}</span><span className="nm">{row.name}</span></td>
                          {row.cells.map((c, i) => (
                            <td
                              key={i}
                              className={typeof c.count === 'number' ? (c.count > 0 ? 'hit' : 'zero') : 'none'}
                              title={`${row.name} · ${cmp.keywords[i]} — ${typeof c.count === 'number' ? `${c.count}건` : '응답 없음(시간 초과·차단·기관 점검)'}`}
                            >
                              {typeof c.count === 'number' ? c.count.toLocaleString('ko-KR') : '—'}
                            </td>
                          ))}
                          <td className="sum">{row.responded ? row.sum.toLocaleString('ko-KR') : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td className="na">합계 (중복 제거 후 병합)</td>
                        {cmpMatrix.totals.map((t, i) => <td key={i}>{t == null ? '—' : t.toLocaleString('ko-KR')}</td>)}
                        <td>{cmpMatrix.totals.every((t) => t == null) ? '—' : cmpMatrix.totals.reduce((a, t) => a + (t || 0), 0).toLocaleString('ko-KR')}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <div className="cmp-legend">
                  <span><i style={{ background: 'var(--green)' }} />건수 있음</span>
                  <span><i style={{ background: 'var(--amber)' }} />0건(응답함)</span>
                  <span><i style={{ background: '#b0a696' }} />— 응답 없음(기록 없음과 다름)</span>
                </div>
                <p className="cmp-note">
                  셀 = 그 기관이 돌려준 <b>회신 건수</b>입니다(기관당 최대 2건 요청 — <b>2는 ‘2건 이상’</b>일 수 있음).
                  0은 응답했지만 0건, —는 응답하지 못한 경우로 ‘기록 없음’과 다릅니다.
                  행의 ‘합계’는 회신 건수를 더한 값이고, 열 제목 아래 ‘병합’은 같은 원문을 한 건으로 합친 값이라 서로 다릅니다.
                  보고서(.doc)는 Word에서 바로 열리고, 표·검색 결과·3종 인용 각주가 한 파일에 들어갑니다.
                </p>
                {cmp.results.some((r) => r && r.ok && (r.records || []).length < r.total) && (
                  <p className="s-zero">
                    📄 보고서 목록: {cmp.results.map((r, i) => (r && r.ok && (r.records || []).length < r.total
                      ? `‘${cmp.keywords[i]}’ 병합 ${r.total}건 중 ${r.records.length}건` : null)).filter(Boolean).join(' · ')} —
                    도구 응답의 <b>24KB 상한</b>으로 카드 목록 일부가 잘립니다. 건수 합계는 응답 머리줄 그대로이며, 원문은 기관에서 직접 확인하세요.
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        <section className="block" id="channels">
          <h2 className="sec">43개 채널 — 기관·국가별</h2>
          <p className="sec-sub">
            같은 기관의 다른 창구도 따로 셉니다(예: 국가기록원 검색·개방데이터·판결문, 국립중앙도서관 소장·신문). 채널별 <b>대표 질의</b>와 <b>서버 키 설정 여부</b>를 함께 표시합니다 — 키 미설정은 0건이 아니라 &lsquo;조회 불가&rsquo;입니다.
            카드의 <b>＋ 선택</b>으로 원하는 채널만 담아 위 통합검색에서 그 채널만 조회하거나, <b>🔗 검색 조건 링크</b>로 같은 조건을 그대로 건네세요.
          </p>
          <div className="filters">
            <div className="f-row">
              <input
                className="f-q"
                type="search"
                value={filter.q}
                onChange={(e) => setFilter((f) => ({ ...f, q: e.target.value }))}
                placeholder="기관명·채널 키·대표 질의 검색 (예: 국가기록원, nara, 의궤)"
                aria-label="채널 검색어"
              />
              <div className="f-actions">
                <button type="button" className="btn" onClick={() => exportRows('json')} disabled={!shown.length} title="지금 화면의 필터 기준 행을 JSON으로 저장">JSON 내려받기</button>
                <button type="button" className="btn" onClick={() => exportRows('csv')} disabled={!shown.length} title="지금 화면의 필터 기준 행을 CSV(엑셀)로 저장">CSV 내려받기</button>
              </div>
            </div>
            <div className="f-row" role="group" aria-label="상태 필터">
              <span className="f-lab">상태</span>
              {STATUS_FILTERS.map((o) => (
                <button key={o.id} type="button" className="chip" aria-pressed={filter.status === o.id} onClick={() => setFilter((f) => ({ ...f, status: o.id }))}>
                  {o.label} <b>{statusCount[o.id]}</b>
                </button>
              ))}
            </div>
            <div className="f-row" role="group" aria-label="권역 필터">
              <span className="f-lab">권역</span>
              {REGION_FILTERS.map((o) => (
                <button key={o.id} type="button" className="chip" aria-pressed={filter.region === o.id} onClick={() => setFilter((f) => ({ ...f, region: o.id }))}>
                  {o.label} <b>{regionCount[o.id]}</b>
                </button>
              ))}
            </div>
            <div className="f-sum" aria-live="polite">
              <span><b>{shown.length}</b> / {totalCh}개 채널 표시</span>
              {filterOn && <span>· 필터 적용 중</span>}
              {filterOn && (
                <button type="button" className="f-reset" onClick={() => setFilter({ status: 'all', region: 'all', q: '' })}>필터 초기화</button>
              )}
              {sel.length > 0 && (
                <button
                  type="button"
                  className="chip"
                  onClick={() => runSearch(((sd && sd.query) || sInput || '').trim() || '유관순', 'all', { sources: sel.join(',') })}
                  title="지금 선택한 채널만으로 통합검색을 실행합니다"
                >
                  🔍 선택한 {sel.length}곳으로 검색
                </button>
              )}
              {flash && <span className="f-toast">{flash}</span>}
            </div>
          </div>
          {!inv && <div className="cards">{[0, 1, 2, 3].map((i) => <div className="skel" key={i} />)}</div>}
          {inv && fGroups.length === 0 && (
            <p className="empty">
              조건에 맞는 채널이 없습니다 — 검색어를 짧게 줄이거나 필터를 초기화해 주세요. (전체 {totalCh}개)
              {filterOn && <button type="button" className="f-reset" style={{ marginLeft: 10 }} onClick={() => setFilter({ status: 'all', region: 'all', q: '' })}>필터 초기화</button>}
            </p>
          )}
          {fGroups.map((g) => (
            <div className="grp" key={g.code}>
              <div className="grp-h">
                <span className="flag">{g.flag}</span>
                <h3>{g.ko}</h3>
                <span className="n">{filterOn ? `${g.channels.length}/${g.count}` : g.count}채널</span>
                <span className="kind">{g.kind === 'domestic' ? '국내' : g.kind === 'self' ? '자체 자산' : g.kind === 'aggregator' ? '집계' : g.kind === 'intlOrg' ? '국제기구' : '국외'}{g.en ? ` · ${g.en}` : ''}</span>
              </div>
              <div className="cards">
                {g.channels.map((c) => {
                  const st = c.st;
                  const status = c.status;
                  const loading = liveState === 'loading' && !st;
                  return (
                    <article className={`ch ${status}`} key={c.key}>
                      <div className="ch-top">
                        <i className={`dot ${loading ? 'loading' : status}`} />
                        <span className="ch-key">{c.key}</span>
                        <span className="ch-ms">{st && st.ms ? msTxt(st.ms) : loading ? '…' : ''}</span>
                      </div>
                      {st && typeof st.ms === 'number' && (
                        <div className="rt" title={`응답 ${st.ms.toLocaleString('ko-KR')}ms — 이번 실측 최대 ${maxMs.toLocaleString('ko-KR')}ms`}>
                          <i className={status} style={{ width: `${Math.max(4, (st.ms / maxMs) * 100)}%` }} />
                        </div>
                      )}
                      <h4 className="ch-name">{c.name}</h4>
                      <p className="ch-meta">
                        {c.keyEnv ? <>키 <span className={c.keyOn ? 'k' : 'kx'}>{c.keyEnv} {c.keyOn ? '✓' : '✗'}</span></> : <span className="pill">무키</span>}
                        {c.gold ? ` · 질의 ‘${c.gold}’` : c.self ? ' · 상시 가동' : ''}
                        {c.note ? ` · ${c.note}` : ''}
                      </p>
                      {st && st.status !== 'green' && st.message && (
                        <p className={`ch-msg ${st.status === 'red' ? 'warn' : st.status === 'blocked' ? 'block' : ''}`}>{st.message}</p>
                      )}
                      {st && st.status === 'green' && st.count != null && (
                        <p className="ch-msg">{st.count}건 응답 · {STATUS_LABEL[st.status]}</p>
                      )}
                      <button
                        type="button"
                        className={`ch-pick${sel.includes(c.key) ? ' on' : ''}`}
                        aria-pressed={sel.includes(c.key)}
                        onClick={() => toggleSel(c.key)}
                        title={sel.includes(c.key) ? '이 채널을 선택에서 빼기' : '이 채널을 선택에 담기 — 선택한 채널만 조회하고 링크로 공유합니다'}
                      >
                        {sel.includes(c.key) ? '✓ 선택됨' : '＋ 선택'}
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </section>

        <section className="block" id="demo">
          <h2 className="sec">1클릭 대표 질의 — 실제 MCP 도구를 그대로 호출합니다</h2>
          <p className="sec-sub">
            버튼을 누르면 서버가 <code>cross_search(query, sources, format=&apos;csv&apos;)</code>를 실행하고, 돌아온 CSV를 카드로 그립니다.
            가공·요약 없이 기관이 준 제목·연대·소장 계열·원문 링크만 보여줍니다.
          </p>
          <div className="demo-tabs">
            {[
              { id: 'independence', no: '01', t: '독립운동 기록', q: '유관순', d: '독립기념관 신문자료 · 공훈록 · 판결문 · 당대 신문 · 대한뉴스 · 역사박물관' },
              { id: 'documents', no: '02', t: '고문서·왕실 기록', q: '의궤', d: '장서각 · 규장각 · 한국고전종합DB · 국가유산포털 · 고문서자료관' },
              { id: 'international', no: '03', t: '국제기구·정전 기록', q: 'Korea armistice', d: 'UN 디지털도서관 · Internet Archive · Wikimedia · NARA · 6·25 아카이브센터' },
            ].map((x) => (
              <button className="tab" key={x.id} aria-pressed={activeTheme === x.id} onClick={() => runDemo(x.id)}>
                <span className="t"><span className="no">{x.no}</span>{x.t}</span>
                <span className="q">질의 &lsquo;{x.q}&rsquo;</span>
                <span className="d">{x.d}</span>
              </button>
            ))}
          </div>

          <div className="panel">
            {demo.state === 'loading' && (
              <>
                <div className="panel-h">MCP 실호출 중 — 채널 5~6곳 병렬 수집 · 보통 2~4초</div>
                <div className="recs">{[0, 1, 2].map((i) => <div className="skel" key={i} />)}</div>
              </>
            )}
            {demo.state === 'error' && <p className="err">질의가 응답하지 않았습니다 — {demo.err}</p>}
            {demo.state === 'done' && demoData && (
              <>
                <div className="panel-h">
                  <b>{demoData.title}</b> · 질의 <b>&lsquo;{demoData.query}&rsquo;</b> · 채널 {demoData.sources.length}곳 · 병합 <b>{demoData.total}건</b>
                  {demoData.elapsedMs ? <> · {(demoData.elapsedMs / 1000).toFixed(1)}초</> : null}
                  {demoData.cached ? ' · 캐시' : ''}
                  <button className="btn small" onClick={() => runDemo(activeTheme)}>다시 실행</button>
                </div>
                <div className="chan-chips">
                  {demoData.channels.map((c) => (
                    <span className={`chan-chip ${c.count ? '' : 'zero'}`} key={c.key} title={nameOf[c.key] || c.key}>
                      {c.key} <b>{c.count == null ? '—' : `${c.count}건`}</b>
                    </span>
                  ))}
                </div>
                <div className="recs">
                  {demoData.records.map((r, i) => (
                    <article className="rec" key={`${r.node || 'rec'}-${i}`}>
                      <div className="rec-tags">
                        {r.sources.map((s) => <span className="tag" key={s}>{s}</span>)}
                        {r.sources.length > 1 && <span className="tag cross">교차확인</span>}
                      </div>
                      <h4>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}</h4>
                      <div className="rec-meta">
                        {r.date ? `${r.date} · ` : ''}{r.partOf || (nameOf[r.sources[0]] || '')}
                        {r.url ? '' : ' · 원문 링크 없음(기관 안내 페이지)'}
                      </div>
                    </article>
                  ))}
                </div>
                {demoData.records.length === 0 && <p className="empty">이번 응답에는 기록이 없습니다 — 기관 점검·표기 문제일 수 있으니 다른 채널로 교차하세요(0건은 부재가 아닙니다).</p>}
              </>
            )}
            {demo.state === 'idle' && <p className="empty">위 버튼을 누르면 실제 MCP 응답이 여기에 그려집니다.</p>}
          </div>
        </section>

        <section className="block">
          <h2 className="sec">이 화면이 증명하는 것</h2>
          <p className="sec-sub">
            상태는 <b>골든 질의</b>로 잽니다 — &lsquo;핑이 살아 있나&rsquo;가 아니라 &lsquo;그 기관에서 실제 기록이 나오나&rsquo;를 봅니다.
            그래서 서버 키가 없거나 기관이 개편되면 0건이 아니라 <b>조회 불가·실패</b>로 드러납니다.
            43개 채널의 목록·키 설정·대표 질의는 MCP resource <code>ka://channels</code>와 같은 원본(lib/channels.js)에서 계산하므로, 채널을 추가하면 이 화면도 함께 늘어납니다.
          </p>
        </section>
      </div>

      <footer>
        <div className="wrap">
          <div>
            <h3>이대로 연결하면 됩니다 — 로그인·키 없이</h3>
            <p>Claude(웹·모바일) → 설정 → 커넥터 → 커스텀 커넥터 추가에 아래 주소를 넣으세요. Claude Code는 명령 한 줄이면 됩니다.</p>
            <div className="snippet">https://korea-archive-mcp.vercel.app/api/mcp</div>
            <button className="copy" onClick={() => copy('https://korea-archive-mcp.vercel.app/api/mcp')}>{copied ? '복사됨 ✓' : '주소 복사'}</button>
            <p style={{ marginTop: 14 }}>
              <a href="/help.html">사용 안내</a> · <a href="/help-en.html">English guide</a> · <a href="/ingitda.html">기록잇다 즉석 검색</a> · <a href="https://github.com/changgi/korea-archive-mcp">GitHub</a>
            </p>
          </div>
          <div>
            <h3>검증 원칙</h3>
            <p className="fine">
              실물 기록만 · 원문 대조 · 출처 명시 · 정정 공개. 기관이 접근을 거부하면 위장·프록시로 우회하지 않고 브라우저 경로를 안내합니다.
              상태·건수는 도구 호출 원문에서만 가져옵니다.
            </p>
            <p className="fine">Methodology: Song, Chang-Gi (2026), National Archives of Korea · MIT</p>
            <p className="fine">© 2026 송창기 (Song, Chang-Gi) · KOREA ARCHIVE MCP v2.38 · 데이터 출처: 43개 소장기관 원문 · 최종 갱신 2026-12-06</p>
          </div>
        </div>
      </footer>

      {/* 🧺 연구 바구니 — 하단 플로팅 바(담긴 건수 · 전체 해제 · 비우기) */}
      {basket.length > 0 && (
        <>
          <div className="bk-spacer" aria-hidden="true" />
          <div className="bk-float" role="region" aria-label="연구 바구니">
            <div className="wrap">
              <span className="cnt">
                🧺 <b>{basket.length}</b>건 <em>담김 · 검색어 {bStats.queries.length}개 · 소장기관 {bStats.insts.length}곳</em>
              </span>
              {basketFlash && <span className="toast" role="status">{basketFlash}</span>}
              <div className="acts">
                <button type="button" className="b1" onClick={() => setBasketOpen(true)}>바구니 열기</button>
                <button
                  type="button"
                  onClick={deselectView}
                  disabled={!viewPicked}
                  title="이번 검색 결과에서 담은 것을 모두 뺀다 — 다른 검색에서 담은 기록은 남는다"
                >
                  전체 해제
                </button>
                <button type="button" onClick={clearBasket} title="바구니를 전부 비웁니다">비우기</button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* 🧺 바구니 패널 — 담은 기록만 모아 보고 3종으로 내보낸다 */}
      {basketOpen && (
        <div
          className="bk-scrim"
          role="dialog"
          aria-modal="true"
          aria-label="연구 바구니"
          onClick={(e) => { if (e.target === e.currentTarget) setBasketOpen(false); }}
        >
          <aside className="bk-panel">
            <div className="bk-head">
              <h3>🧺 연구 바구니</h3>
              <span className="n">{basket.length}건</span>
              <button className="bk-x" type="button" onClick={() => setBasketOpen(false)} aria-label="바구니 닫기">✕</button>
            </div>
            <div className="bk-body">
              <p className="bk-note">
                여러 검색에 거쳐 <b>직접 고른 기록만</b> 담깁니다 — 번호는 담은 순서입니다. 같은 기록은 다시 담아도 한 건이고,
                담긴 상태는 <b>이 브라우저(localStorage)</b>에만 남아 서버로 전송되지 않습니다.
              </p>
              {basket.length === 0 && (
                <p className="bk-empty">
                  아직 담긴 기록이 없습니다 — 통합검색 결과 카드에서 <b>🧺 바구니 담기</b>를 누르거나,
                  결과 위의 <b>☑ 이 결과 전체 담기</b>로 한 번에 담아 보세요.
                </p>
              )}
              {basketGroups.map((g) => (
                <section className="bk-grp" key={g.q} aria-label={`검색어 ${g.q} — ${g.rows.length}건`}>
                  <div className="bk-grp-h">
                    <b>&lsquo;{g.q}&rsquo;</b>
                    <span className="n">{g.rows.length}건</span>
                  </div>
                  {g.rows.map(({ it, no }) => {
                    const url = /^https?:\/\//i.test(String(it.url || '')) ? it.url : '';
                    return (
                      <div className="bk-item" key={it.key}>
                        <span className="no">{no}</span>
                        <div className="bd">
                          <h4>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{it.title || '(제목 없음)'}</a> : (it.title || '(제목 없음)')}</h4>
                          <p className="mt">{[it.date || '연도 미상', it.inst || (it.sources || [])[0] || '', it.id ? `${it.id}` : ''].filter(Boolean).join(' · ')}</p>
                          <div className="tags">
                            {(it.sources || []).map((s) => <span className="tag" key={s} title={nameOf[s] || s}>{s}</span>)}
                            {(it.sources || []).length > 1 && <span className="tag cross">교차확인</span>}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="bk-rm"
                          onClick={() => setBasket((b) => removeFromBasket(b, it.key))}
                          aria-label={`바구니에서 빼기 — ${it.title || '(제목 없음)'}`}
                        >
                          빼기
                        </button>
                      </div>
                    );
                  })}
                </section>
              ))}
            </div>
            <div className="bk-foot">
              {/* 📌 내보내기 머리 정보 — .doc 공문서에 그대로 적히는 값(제목·소속 기관명·작성자) */}
              <div className="bk-meta" role="group" aria-label="공문서 머리 정보">
                <label className="bk-f wide">
                  <span>문서 제목</span>
                  <input type="text" value={bMeta.title} maxLength={120} placeholder={BASKET_DOC_TITLE}
                    onChange={(e) => setBMeta((m) => ({ ...m, title: e.target.value }))} />
                </label>
                <label className="bk-f">
                  <span>소속 기관명</span>
                  <input type="text" value={bMeta.org} maxLength={60} placeholder="예: 국가기록원 기록관리교육센터"
                    onChange={(e) => setBMeta((m) => ({ ...m, org: e.target.value }))} />
                </label>
                <label className="bk-f">
                  <span>작성자 <em>(선택)</em></span>
                  <input type="text" value={bMeta.author} maxLength={40} placeholder="예: 송창기"
                    onChange={(e) => setBMeta((m) => ({ ...m, author: e.target.value }))} />
                </label>
                <p className="bk-fine wide">위 값은 <b>.doc 공문서 머리에만</b> 적힙니다 — 비워 두면 기본 제목으로 나가고, 입력한 값은 이 브라우저에만 남습니다(서버 전송 없음).</p>
              </div>
              <div className="bk-exp" role="group" aria-label="바구니 일괄 내보내기">
                <button className="btn primary" type="button" onClick={downloadBasketDoc} disabled={!basket.length} title="담은 기록만 담은 큐레이션 조사 결과 공문서(.doc, UTF-8 BOM)">📝 공문서 (.doc)</button>
                <button className="btn" type="button" onClick={downloadBasketBib} disabled={!basket.length} title="담은 기록만의 BibTeX 파일">📚 BibTeX (.bib)</button>
                <button className="btn" type="button" onClick={downloadBasketRis} disabled={!basket.length} title="담은 기록만의 RIS 파일 — 레코드마다 담은 검색어를 KW로">📖 RIS (.ris)</button>
              </div>
              <div className="bk-foot-2">
                <span className="bk-fine">.doc는 UTF-8 BOM 포함 — Word·한글에서 바로 열립니다. 내보내기는 이 브라우저가 만들고 어디로도 보내지 않습니다.</span>
                <button className="bk-clear" type="button" onClick={clearBasket} disabled={!basket.length}>비우기</button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
