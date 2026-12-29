'use client';
// 43개 채널 라이브 현황 + 1클릭 대표 질의 체험 — 값은 전부 실측이다.
// · 인벤토리: /api/channels (lib/channels.js 원본, MCP resource ka://channels와 같은 계산)
// · 상태: /api/channels/status → MCP source_profile('health') 실호출(43개 채널 골든 질의)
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
import { pickLang, withLang, LANG_STORAGE_KEY, dict, statusLabel, kindLabel, typeLabel, scopeLabel as scopeLabelOf } from '../../lib/i18n.js';
import { buildResearchPackage } from '../../lib/research_package.js';
import { zipEntries, crc32 } from '../../lib/zip.js';

const SNAP = '/channels-status-snapshot.json'; // 저장소에 커밋된 직전 실측(첫 화면용)
const LS = 'ka-channels-status-v1'; // 이 브라우저가 마지막으로 본 실측 — 다음 방문에 즉시 표시
const BASKET_LS = 'ka-basket-v1'; // 연구 바구니 — 여러 검색에 걸쳐 담은 기록(브라우저 밖으로 나가지 않는다)
const BASKET_META_LS = 'ka-basket-meta-v1'; // 📌 공문서 머리 정보(문서 제목·소속 기관명·작성자) — 이 브라우저에만
const BASKET_MAX = 200; // localStorage를 지키는 상한 — 넘으면 담지 않고 이유를 알린다
const RECENT_LS = 'ka-recent-search-v1'; // 🕘 최근 검색 히스토리(검색어·범위·선택 채널) — 이 브라우저에만, 최대 10건

const STATUS_FILTERS = [
  { id: 'all', key: 'filterAll' },
  { id: 'ok', key: 'filterOk' },
  { id: 'bad', key: 'filterBad' },
  { id: 'self', key: 'filterRegionSelf' },
  { id: 'none', key: 'filterNone' },
];
const REGION_FILTERS = [
  { id: 'all', key: 'filterAll' },
  { id: 'domestic', key: '' },
  { id: 'intl', key: 'filterRegionIntl' },
  { id: 'self', key: '' },
];// 📊 분포 막대 색 — 막대와 칩이 같은 색을 쓰도록 한 곳에서 정한다
const INST_COLORS = ['#8a3033', '#b8892f', '#2f7d4f', '#4a5d73', '#6d4c7d', '#a9771b', '#5a6b7a'];
const TYPE_COLORS = { 문서: '#4a5d73', 사진: '#b8892f', 신문: '#8a3033', 영상: '#2f7d4f', 음성: '#6d4c7d', 유물: '#8a6a3f', 미상: '#b3a894' };
const KIND_LABEL = { domestic: '국내', intl: '국외', aggregator: '집계', intlOrg: '국제기구', self: '자체' }; // KO 기본값(화면은 lib/i18n.js kindLabel)

// 내보내기 열 — 화면과 같은 값만 쓴다(가공·추정 없음)
const EXPORT_FIELDS = [
  ['key', '채널키'], ['name', '기관명'], ['countryKo', '국가·권역'], ['kindKo', '구분'],
  ['statusLabel', '상태'], ['count', '응답건수'], ['ms', '응답시간(ms)'], ['gold', '대표질의'],
  ['keyEnv', '키환경변수'], ['keyOnLabel', '키설정'], ['message', '메시지'],
];

// 통합검색 프리셋 — 질의는 서버로 그대로 가고, 화면은 돌아온 값만 그린다
// 서버가 돌려준 데모 제목(한국어)도 영문판에서는 영문으로 — 캐시된 응답 대비
const DEMO_TITLE_EN = {
  '독립운동 기록': 'Independence movement records',
  '고문서·왕실 기록': 'Old documents & royal records',
  '국제기구·정전 기록': 'International organisations & the armistice',
};
const SEARCH_PRESETS = [
  { q: '유관순', t: '독립운동', tEn: 'Independence movement' },
  { q: '의궤', t: '고문서·왕실', tEn: 'Old documents · royal court' },
  { q: 'Korea armistice', t: '국제기구·정전', tEn: 'International bodies · armistice' },
];
const SEARCH_SCOPE_IDS = ['all', 'kr', 'intl'];
const scopeMap = (lang) => Object.fromEntries(SEARCH_SCOPE_IDS.map((id) => [id, scopeLabelOf(lang, id)]));
// 다중 키워드 비교 — 최대 3개. 기본값은 서로 다른 성격의 세 기록군(독립운동·왕실 고문서·영토)
const COMPARE_PRESETS = [
  { id: 'default', label: '독립운동·고문서·영토', labelEn: 'Independence · old documents · territory', kws: ['유관순', '의궤', '독도'] },
  { id: 'intl', label: '국내외 대조', labelEn: 'Korea vs abroad', kws: ['안중근', '의궤', 'Korea armistice'] },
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
.top{position:sticky;top:0;z-index:30;background:var(--paper);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;gap:18px;height:62px}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none;font-weight:800;letter-spacing:.02em;white-space:nowrap}
.brand .seal{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:7px;background:var(--crimson);color:#f7eeda;font-family:var(--serif);font-size:15px;font-weight:700}
.brand em{font-style:normal;font-weight:600;color:var(--sub);font-size:13px;letter-spacing:.04em}
.top nav{margin-left:auto;display:flex;gap:6px;flex-wrap:wrap}
.top nav a{font-size:13px;font-weight:600;text-decoration:none;color:var(--ink2);padding:8px 11px;border-radius:7px}
.top nav a:hover{background:#efe7d6;color:var(--crimson)}
/* KO / EN — 두 버튼 한 벌, 터치 44px, 선택된 언어는 진홍색 */
.lang-sw{display:inline-flex;align-self:center;border:1px solid var(--line2);border-radius:8px;overflow:hidden;background:#fff;margin-left:2px}
.lang-sw button{font:inherit;font-size:12px;font-weight:800;letter-spacing:.02em;min-width:44px;min-height:44px;padding:0 11px;border:0;background:transparent;color:var(--ink2);cursor:pointer;font-family:inherit;white-space:nowrap}
.lang-sw button + button{border-left:1px solid var(--line2)}
.lang-sw button:hover{background:#f4ecdc;color:var(--crimson)}
.lang-sw button[aria-pressed="true"]{background:var(--crimson);color:#fff}
.lang-sw button[aria-pressed="true"]:hover{background:var(--crimson-d);color:#fff}
.lang-sw button:focus-visible{outline:2px solid rgba(138,48,51,.45);outline-offset:-3px}

.hero{background:radial-gradient(1200px 420px at 78% -10%,#3a2a22 0%,#171412 55%,#12100e 100%);color:#efe6d6;padding:64px 0 54px;position:relative;overflow:hidden}
.hero::after{content:'';position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:38px 38px;pointer-events:none}
.hero .wrap{position:relative;z-index:2}
.kick{display:flex;align-items:center;gap:10px;font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:#c8b594;font-weight:700}
.kick .live-dot{width:8px;height:8px;border-radius:50%;background:#5fd08a;box-shadow:0 0 0 4px rgba(95,208,138,.16);animation:pulse 2.4s infinite}@keyframes pulse{0%,100%{box-shadow:0 0 0 3px rgba(95,208,138,.18)}50%{box-shadow:0 0 0 8px rgba(95,208,138,.04)}}
/* 막대는 transform(scaleX)으로만 움직인다 — width 트랜지션은 레이아웃을 매 프레임 다시 계산한다 */
@keyframes growX{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.hero h1{margin:16px 0 14px;font-size:clamp(29px,4.1vw,50px);line-height:1.22;letter-spacing:-.015em;font-weight:800;color:#fbf6ea}
.hero h1 span{color:var(--gold-l)}
.hero .lede{max-width:760px;margin:0;color:#cdc1ad;line-height:1.8;font-size:16px;word-break:keep-all}
.hero .lede b{color:#f3e7cf}
/* EN 안내 — UI·배지·안내문만 번역하고 값은 원문 그대로 둡니다 */
.lang-note{max-width:760px;margin:14px 0 0;font-size:12.5px;line-height:1.7;color:#c8baa2;word-break:keep-all}
.stats{display:flex;flex-wrap:wrap;gap:10px;margin-top:26px}
.stat{background:rgba(255,255,255,.05);border:1px solid rgba(232,180,90,.24);border-radius:2px;padding:11px 15px;min-width:132px}
.stat b{display:block;font-family:var(--serif);font-size:23px;color:var(--gold-l);line-height:1.1}
.stat span{display:block;font-size:12px;color:#b9ab93;margin-top:4px;letter-spacing:.02em}
.hero .hero-links{display:flex;gap:10px;flex-wrap:wrap;margin-top:24px}
.btn{display:inline-flex;align-items:center;gap:8px;padding:11px 18px;border-radius:2px;text-decoration:none;font-weight:700;font-size:14px;border:1px solid transparent;cursor:pointer;font-family:inherit}
.btn.p{background:var(--gold-l);color:#231a0d}
.btn.p:hover{background:#f0c374}
.btn.g{background:transparent;color:#eadfc8;border-color:rgba(234,223,200,.35)}
.btn.g:hover{border-color:var(--gold-l);color:var(--gold-l)}

section.block{padding:34px 0 8px}
#channels,#demo,#search,#compare{scroll-margin-top:78px}
.live{background:var(--card);border:1px solid var(--line);border-radius:3px;box-shadow:none;margin-top:-30px;position:relative;z-index:5;padding:20px 22px}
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
.st-note{margin:10px 0 0;font-size:13px;line-height:1.7;color:var(--sub);max-width:78ch}
.st-note b{color:var(--ink2)}
.tally span{display:inline-flex;align-items:center;gap:7px}
.tally b{font-family:var(--serif);font-size:16px}
.dot{width:9px;height:9px;border-radius:50%;display:inline-block;flex:0 0 auto;background:#c3b8a4}
.dot.green{background:var(--green)} .dot.amber{background:var(--amber)} .dot.red{background:var(--red)} .dot.blocked{background:var(--blocked)} .dot.self{background:var(--self)}
.dot.loading{background:var(--gold);animation:blink 1.1s infinite}
@keyframes blink{0%,100%{opacity:.35}50%{opacity:1}}
.legend{margin:10px 0 0;font-size:12.5px;color:var(--sub);line-height:1.7;word-break:keep-all}
.legend code{background:#f1e9d9;padding:1px 5px;border-radius:4px;font-size:12px}
.pipe{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;padding-top:12px;border-top:1px dashed var(--line2)}
.pipe span{font-size:12.5px;color:var(--ink2);background:#f4eddd;border:1px solid var(--line);border-radius:2px;padding:5px 11px}

h2.sec{font-size:22px;font-weight:800;letter-spacing:-.01em;margin:40px 0 6px}
p.sec-sub{margin:0 0 20px;color:var(--sub);font-size:16px;line-height:1.75;max-width:860px;word-break:keep-all}
.grp{margin:26px 0 6px}
.grp-h{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;padding-bottom:10px;border-bottom:2px solid var(--ink);margin-bottom:16px}
.grp-h .flag{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;letter-spacing:.14em;color:var(--sub);border:1px solid var(--line2);border-radius:2px;padding:3px 6px;line-height:1}
.grp-h h3{margin:0;font-size:17px;font-weight:800;letter-spacing:.01em}
.grp-h .n{font-size:12.5px;font-weight:700;color:var(--crimson);background:#f2e4e0;border-radius:2px;padding:3px 9px;font-variant-numeric:tabular-nums}
.grp-h .kind{font-size:12.5px;color:var(--sub)}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(252px,1fr));gap:12px}
.ch{background:var(--card);border:1px solid var(--line);border-left:2px solid #c3b8a4;border-radius:3px;padding:13px 14px 12px;min-width:0;transition:transform .18s,box-shadow .18s,border-color .18s}
.ch:hover{transform:translateY(-2px);border-color:var(--line2)}
.ch.green{border-left-color:var(--green)} .ch.amber{border-left-color:var(--amber)} .ch.red{border-left-color:var(--red)}
.ch.blocked{border-left-color:var(--blocked)} .ch.self{border-left-color:var(--self)}
.ch-top{display:flex;align-items:center;gap:8px;min-width:0}
.ch-key{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;font-weight:700;color:var(--crimson);background:#f4e7e3;border-radius:2px;padding:2px 7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ch-ms{margin-left:auto;font-size:11.5px;color:var(--sub);white-space:nowrap;font-variant-numeric:tabular-nums}
.ch-name{margin:9px 0 0;font-size:15.5px;font-weight:700;line-height:1.45;word-break:keep-all;overflow-wrap:anywhere}
.ch-meta{margin:6px 0 0;font-size:15.5px;color:var(--sub);line-height:1.6;word-break:keep-all;overflow-wrap:anywhere}
.ch-meta .k{color:var(--green);font-weight:700}
.ch-meta .kx{color:var(--red);font-weight:700}
.ch-msg{margin:7px 0 0;font-size:14px;color:var(--ink2);line-height:1.6;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.ch-msg.warn{color:var(--red)} .ch-msg.block{color:var(--blocked)}
.pill{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;border-radius:2px;padding:2px 8px;background:#f1e9d9;color:var(--ink2);white-space:nowrap}

.demo-tabs{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0 14px}
.tab{flex:1 1 260px;text-align:left;background:var(--card);border:1px solid var(--line);border-radius:3px;padding:14px 16px;cursor:pointer;font-family:inherit;color:var(--ink);transition:.18s;min-width:0}
.tab:hover{border-color:var(--line2);transform:translateY(-1px)}
.tab[aria-pressed="true"]{border-color:var(--crimson);background:#fff}
.tab .t{display:flex;align-items:center;gap:8px;font-weight:800;font-size:15px}
.tab .t .no{font-family:var(--serif);font-size:13px;color:var(--gold-ink);font-weight:700}
.tab .q{display:block;margin:7px 0 3px;font-size:13px;color:var(--crimson);font-weight:700}
.tab .d{display:block;font-size:12px;color:var(--sub);line-height:1.55;word-break:keep-all}
.panel{background:var(--card);border:1px solid var(--line);border-radius:3px;padding:18px 20px 20px;min-height:160px}
.panel-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px;color:var(--sub)}
.panel-h b{color:var(--ink)}
.panel-h .btn.small{margin-left:auto;padding:8px 13px;font-size:12.5px;background:#f1e9d9;color:var(--ink);border:1px solid var(--line)}
.panel-h .btn.small:hover{background:#e9dfcb}
.chan-chips{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 4px}
.chan-chip{font-size:11.5px;border:1px solid var(--line);border-radius:2px;padding:3px 9px;color:var(--ink2);background:#f8f3e7;white-space:nowrap}
.chan-chip b{color:var(--crimson);font-weight:700}
.chan-chip.zero{color:var(--sub);background:#f3eee2}
.chan-chip.zero b{color:var(--amber)}
.recs{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px;margin-top:14px}
.rec{border:1px solid var(--line);border-radius:3px;padding:13px 14px;background:#fff;min-width:0;display:flex;flex-direction:column;gap:7px}
.rec-tags{display:flex;gap:5px;flex-wrap:wrap}
.tag{font-size:10.5px;font-weight:700;letter-spacing:.02em;border-radius:4px;padding:2px 7px;background:#f1e9d9;color:var(--ink2)}
.tag.cross{background:#e6f0e8;color:var(--green)}
.rec h4{margin:0;font-size:13.6px;line-height:1.5;font-weight:700;word-break:keep-all;overflow-wrap:anywhere}
/* 제목 링크도 터치 44px — 좁은 화면에서 한 줄 제목을 노리기 쉬운 크기로 둔다(감사 ⑥) */
.rec h4 a{display:inline-block;min-height:44px;min-width:44px;padding:10px 0;margin:-10px 0;text-decoration:none}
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
.filters{background:var(--card);border:1px solid var(--line);border-radius:3px;padding:14px 16px;margin:0 0 20px}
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
.chip{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:12.5px;font-weight:700;padding:6px 11px;border-radius:2px;border:1px solid var(--line);background:#f8f3e7;color:var(--ink2);cursor:pointer;white-space:nowrap;max-width:100%}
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
.msum-b{display:inline-flex;align-items:baseline;gap:5px;font-size:12px;font-weight:700;border-radius:2px;padding:3px 10px;border:1px solid var(--line);background:#fffdf8;color:var(--ink2)}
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
.picker{background:#fbf7ee;border:1px solid var(--line);border-radius:3px;padding:13px 15px;margin:0 0 14px;min-width:0}
.picker-h{display:flex;align-items:baseline;gap:8px 10px;flex-wrap:wrap;min-width:0}
.picker-t{font-size:13px;font-weight:800;color:var(--ink)}
.picker-n{font-size:11.8px;color:var(--sub);line-height:1.6}
.picker-n b{color:var(--ink);font-variant-numeric:tabular-nums}
.picker-copy{margin-left:auto;padding:9px 14px;font-size:12.5px;background:var(--crimson);color:#fff;border:1px solid var(--crimson)}
.picker-copy:hover{background:var(--crimson-d)}
.picker-row{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin-top:10px;min-width:0}
.pset{display:inline-flex;align-items:baseline;gap:6px;flex-wrap:wrap;min-width:0}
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
.search-box{background:var(--card);border:1px solid var(--line);border-radius:3px;padding:18px 20px 20px;box-shadow:none}
.s-row{display:flex;gap:8px;flex-wrap:wrap}
.s-q{flex:1 1 320px;min-width:0;font:inherit;font-size:15px;padding:12px 14px;border:1px solid var(--line2);border-radius:9px;background:#fffdf8;color:var(--ink)}
.s-q::placeholder{color:#a2978a}
.s-q:focus{outline:2px solid rgba(138,48,51,.22);outline-offset:1px;border-color:var(--crimson)}
.s-go{background:var(--crimson);color:#fff;border:1px solid var(--crimson);padding:12px 22px;border-radius:9px;font:inherit;font-weight:800;font-size:14.5px;cursor:pointer;white-space:nowrap}
.s-go:hover{background:var(--crimson-d)}
.s-go[disabled]{opacity:.55;cursor:progress}
.s-presets{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}
/* 🔗 이어서 분석 — 지금 검색어를 법령 챗봇·보존기간 판정·NARA 로 (?q= 계약) */
.xhand{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:10px;padding-top:10px;border-top:1px dashed var(--line)}
.xhand .f-lab{font-size:11.5px}
.xhand a{display:inline-flex;align-items:center;gap:4px;min-height:44px;padding:0 11px;border:1px solid var(--line2);border-radius:2px;background:#fffdf8;color:var(--ink2);font-size:12.5px;font-weight:700;text-decoration:none;white-space:nowrap}
.xhand a:hover{border-color:var(--crimson);color:var(--crimson)}
.s-presets .f-lab{font-size:11.5px}
.preset{font:inherit;font-size:12.5px;font-weight:700;padding:7px 12px;border-radius:2px;border:1px solid var(--line);background:#f8f3e7;color:var(--ink2);cursor:pointer;white-space:nowrap;max-width:100%}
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
.s-chip{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;border:1px solid var(--line);border-radius:2px;padding:3px 9px;background:#f8f3e7;color:var(--ink2);white-space:nowrap}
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
/* 🗜️ 통합 연구 패키지 — 다섯 개 파일을 한 번에 묶는 주 동작이라 진홍색으로 둔다 */
.exp-bar .btn.zip{background:var(--crimson);border-color:var(--crimson);color:#fff;font-weight:800}
.exp-bar .btn.zip:hover{background:var(--crimson-d);border-color:var(--crimson-d);color:#fff}
.exp-bar .btn.zip::before{content:'⬇';font-size:11px;opacity:.9}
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
.tl-body h4 a{text-decoration:none;display:inline-block;min-height:44px;min-width:44px;padding:10px 0;margin:-10px 0}
.tl-body h4 a:hover{color:var(--crimson);text-decoration:underline}
.tl-meta{margin:3px 0 0;font-size:11.5px;color:var(--sub);line-height:1.55;overflow-wrap:anywhere}
.tl-src{display:flex;gap:4px;flex-wrap:wrap;margin-top:5px}
/* 🧺 연구 바구니 — 카드 담기 · 플로팅 바 · 큐레이션 패널 */
.bk-pick{position:relative;display:inline-flex;align-items:center;gap:6px;margin-left:auto;font:inherit;font-size:11.3px;font-weight:700;color:var(--ink2);background:#f8f3e7;border:1px solid var(--line2);border-radius:99px;padding:3px 9px;cursor:pointer;user-select:none;white-space:nowrap;flex:0 0 auto}
/* 손가락 타겟 = 라벨 전체 — 체크박스는 라벨을 덮는 투명한 입력으로 두고, 보이는 사각형은 span이 그린다(감사 ⑥) */
.bk-pick input{appearance:none;-webkit-appearance:none;position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;opacity:0;border:0;background:transparent;cursor:pointer}
.bk-pick .bx{width:14px;height:14px;border:1.5px solid #a99a80;border-radius:4px;background:#fff;position:relative;flex:0 0 auto;pointer-events:none}
.bk-pick input:checked + .bx{background:var(--crimson);border-color:var(--crimson)}
.bk-pick input:checked + .bx::after{content:'✓';position:absolute;inset:0;color:#fff;font-size:9.5px;line-height:11px;text-align:center;font-weight:900}
.bk-pick input:focus-visible + .bx{outline:2px solid rgba(138,48,51,.35);outline-offset:2px}
.bk-pick:hover{border-color:var(--crimson);color:var(--crimson)}
.bk-pick.on{background:#f7ece9;border-color:#e0b9b3;color:var(--crimson-d);font-weight:800}
.rec.picked{border-color:#d9b7b1;box-shadow:inset 0 0 0 2px rgba(138,48,51,.09)}
.bk-btn{margin-left:auto;font:inherit;font-size:12px;font-weight:800;min-height:44px;padding:7px 12px;border-radius:8px;border:1px solid var(--crimson);background:var(--crimson);color:#fff;cursor:pointer;white-space:nowrap}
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
  .bk-pick{min-height:44px;padding:0 12px}
  .bk-pick{font-size:10.8px;gap:5px}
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
  .exp-bar .btn.zip{grid-column:1 / -1}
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
  /* 좁은 화면 — 메뉴는 한 줄로 가로 스크롤, 언어 전환은 오른쪽에 고정한다 */
  .top nav{flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;gap:2px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
  .top nav::-webkit-scrollbar{display:none}
  .top nav a{flex:0 0 auto}
  .lang-sw{position:sticky;right:0;flex:0 0 auto;background:rgba(246,241,230,.98);box-shadow:-9px 0 10px rgba(246,241,230,.95);margin-left:0}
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

@media (max-width:640px){
  /* 영문 프리셋 라벨('International bodies · armistice · allies')이 390px을 넘지 않게 — 줄바꿈을 허용한다 */
  .picker-row .preset,.s-presets .preset{white-space:normal;text-align:left;align-items:center}
  .picker-row .pset,.s-presets .pset{flex-wrap:wrap}
  .picker-row .pset em,.s-presets .pset em{overflow-wrap:anywhere}
  .picker-row .pset b{margin-left:0}
}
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
// MCP 연결 주소 — 대표 도메인(같은 배포). vercel.app 주소도 계속 열려 있지만 안내는 대표 주소로 쓴다.
const MCP_URL = 'https://korea.archives.ai.kr/api/mcp';

export default function ChannelsPage() {
  // KO / EN — 주소(?lang=en) → 이 브라우저(localStorage) → 한국어. 마운트 뒤에 정한다(서버·클라이언트 그림이
  // 어긋나지 않게). 값(기관 원문)은 번역하지 않고, UI·배지·안내문·파일 이름만 바뀐다.
  const [lang, setLang] = useState('ko');
  const L = dict(lang);
  const S = scopeMap(lang);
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

  useEffect(() => {
    setMounted(true);
    let stored = '';
    try { stored = window.localStorage.getItem(LANG_STORAGE_KEY) || ''; } catch { /* 저장소를 못 쓰는 브라우저 */ }
    setLang(pickLang({ search: window.location.search, stored }));
  }, []);

  // 언어를 바꾸면 이 브라우저에 남기고(localStorage) 문서 언어도 바꾼다 — 낭독기·번역기가 같이 따라온다
  useEffect(() => {
    if (!mounted) return;
    try { window.localStorage.setItem(LANG_STORAGE_KEY, lang); } catch { /* 저장 불가 */ }
    try { document.documentElement.lang = lang; } catch { /* noop */ }
    // 탭 제목도 화면 언어를 따른다(정적 metadata는 한국어라 영어 화면에서 제목만 한글로 남던 결함)
    // 초기 수화(hydration) 직후 Next가 metadata의 title을 한 번 다시 붙이므로, 짧게 한 번 더 덮어쓴다.
    let tm = null;
    try {
      const setTitle = () => {
        document.title = lang === 'en'
          ? '43 channels live status — KOREA ARCHIVE integrated search'
          : '43개 채널 라이브 현황 — KOREA ARCHIVE 통합검색';
      };
      setTitle();
      tm = setTimeout(setTitle, 500);
    } catch { /* noop */ }
    return () => { if (tm) clearTimeout(tm); };
  }, [lang, mounted]);

  useEffect(() => {
    let dead = false;
    fetch('/api/channels').then((r) => r.json()).then((d) => { if (!dead && d && d.total) setInv(d); }).catch(() => {});  // nextsast:ignore KR-GOV-KISA-4-03-EXCEPT-001 — 폴링 갱신 실패를 의도적으로 무시(다음 주기에 재시도)
    fetch(SNAP, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (!dead && d && d.channels) setSnap(d); }).catch(() => {});  // nextsast:ignore KR-GOV-KISA-4-03-EXCEPT-001 — 폴링 갱신 실패를 의도적으로 무시(다음 주기에 재시도)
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
      const r = await fetch(`/api/channels/demo?theme=${encodeURIComponent(theme)}&lang=${lang === 'en' ? 'en' : 'ko'}`, { cache: 'no-store' });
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
    const scopeLabel = scopeLabelOf(lang, cmpScope);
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
    const scopeLabel = scopeLabelOf(lang, cmpScope);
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

  // 주소 동기화 — 검색어·선택 채널·표시 언어를 ?q=…&ch=…&lang=… 로 되적어 두면 복사만 해도 같은 조건이 열린다
  // (외부 전송 없음, history만 교체)
  useEffect(() => {
    if (!mounted) return;
    const q = (search.data && search.data.query) || (search.state !== 'idle' ? search.q : '');
    const url = buildLink({ q, channels: sel, scope: search.scope, lang });
    try { window.history.replaceState(null, '', url + (window.location.hash || '')); } catch { /* 주소를 바꾸지 못하는 환경 */ }
  }, [mounted, sel, search, lang]);

  const cur = live && live.ok ? live : last && last.channels ? last : snap && snap.channels ? snap : null;
  const curKind = live && live.ok ? 'live' : last && last.channels ? 'local' : snap && snap.channels ? 'snap' : 'none';
  const channels = (cur && cur.channels) || {};
  const isLive = Boolean(live && live.ok);
  // 🔗 이어서 분석 — 지금 진행 중이거나 마지막으로 요청한 검색어. 제어문자 제거·공백 정리·120자.
  const handoffQ = String((search.data && search.data.query) || (search.state !== 'idle' ? search.q : ''))
    .replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  const handoffHref = (base) => `${base}?q=${encodeURIComponent(handoffQ)}`;
  const totals = useMemo(() => {
    const t = { green: 0, amber: 0, red: 0, blocked: 0 };
    const src = (cur && cur.channels) || {};
    for (const c of Object.values(src)) if (t[c.status] !== undefined) t[c.status] += 1;
    return t;
  }, [cur]);
  const measured = totals.green + totals.amber + totals.red + totals.blocked;
  // 푸터의 '최종 갱신'은 이번 실측 날짜 — 날짜를 굳히면 하루만 지나도 낡는다
  const footDate = (cur && cur.measuredAt ? KST_FULL(cur.measuredAt).slice(0, 10) : '') || '—';
  const totalCh = inv ? inv.total : 43;
  const pct = (n) => (measured ? (n / measured) * 100 : 0);
  // 파이프라인 신선도 줄을 채널 키로 찾는다 — 자체 자산(원장 등)은 골든 질의가 없어
  // 상태판이 '미점검'으로 세던 자리다. 상시 파이프라인이 실제로 점검하므로 그 결과를 채널에 붙인다.
  const pipeByKey = useMemo(() => {
    const m = {};
    for (const p of (cur && cur.pipelines) || []) {
      const hit = String(p.label || '').match(/\(([a-z0-9_]+)\s*[,)]/);
      if (hit) m[hit[1]] = p;
    }
    return m;
  }, [cur]);

  // 채널 한 줄 = 인벤토리(기관명·키·대표 질의) + 이번 상태(색·건수·ms)
  const allRows = useMemo(() => {
    if (!inv) return [];
    const out = [];
    for (const g of inv.groups) {
      for (const c of g.channels) {
        const st = channels[c.key] || null;
        const status = st ? st.status : (c.self && !c.gold ? 'self' : 'none');
        out.push({ ...c, countryEn: g.en || '', st, status, pipe: status === 'self' ? (pipeByKey[c.key] || null) : null, statusLabel: statusLabel(lang, status), kindKo: kindLabel(lang, c.kind) });
      }
    }
    return out;
  }, [inv, channels, lang, pipeByKey]);
  const selfCh = useMemo(() => allRows.filter((r) => r.status === 'self').length, [allRows]);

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
    const isNone = (r) => r.status === 'none';
    const isSelf = (r) => r.status === 'self';
    const byStatus = (r) => filter.status === 'all' || (filter.status === 'ok' ? isOk(r) : filter.status === 'bad' ? isBad(r) : filter.status === 'self' ? isSelf(r) : isNone(r));
    const byRegion = (r) => filter.region === 'all' || (filter.region === 'domestic' ? r.kind === 'domestic' : filter.region === 'intl' ? ['intl', 'aggregator', 'intlOrg'].includes(r.kind) : r.kind === 'self');
    const statusCount = { all: 0, ok: 0, bad: 0, self: 0, none: 0 };
    for (const r of allRows) if (byRegion(r) && matchQ(r)) {
      statusCount.all += 1;
      if (isOk(r)) statusCount.ok += 1; else if (isBad(r)) statusCount.bad += 1; else if (isSelf(r)) statusCount.self += 1; else statusCount.none += 1;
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

  // 권역의 영어 이름(국가 코드 → 영문명) — 영어 화면에서만 쓴다(값은 lib/channels.js의 COUNTRY.en)
  const countryEnOf = useMemo(() => {
    const m = {};
    if (inv) for (const g of inv.groups) for (const c of g.channels) m[c.key] = g.en || '';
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

  // KO ↔ EN — 화면 상태는 그대로 두고 문구만 바꾼다(검색 결과·바구니를 잃지 않게). 주소에도 실린다.
  const switchLang = (next) => {
    const n = next === 'en' ? 'en' : 'ko';
    if (n === lang) return;
    setLang(n);
    const M = dict(n);
    setSFlash(n === 'en' ? M.langSwitchedTo : M.langSwitchedKo);
    setTimeout(() => setSFlash(''), 4600);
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
      ? { ok: true, msg: `${lang === 'en' ? 'Link copied' : '링크를 복사했습니다'} — ${linkLabel({ q, channels: sel, scope: search.scope, scopeLabel: S, lang })} (${lang === 'en' ? '0B outbound' : '외부 전송 0B'})` }
      : { ok: false, msg: lang === 'en' ? 'The browser blocked the clipboard — please copy the address bar (it holds the same conditions).' : '브라우저가 클립보드를 막았습니다 — 주소창의 주소를 그대로 복사해 주세요(같은 조건이 담겨 있습니다).' });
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
  const expTag = (set) => (set.picked ? (lang === 'en' ? ' · checked only' : ' · 체크') : ''); // eslint-disable-line

  // .bib — lib/cite.js의 citationsToBib. 키가 겹치면 a·b·c… 로 분리한다
  const downloadBib = (d) => {
    const set = exportSet(d);
    if (!set.records.length) return;
    const entries = citationsToBib(set.records, { accessedAt: d.measuredAt });
    const safe = d.query.replace(/[^0-9A-Za-z가-힣_-]+/g, '_').slice(0, 24) || 'query';
    const en = lang === 'en';
    download(
      `korea-archive_${safe}.bib`,
      'application/x-bibtex;charset=utf-8',
      (en
        ? `% KOREA ARCHIVE search '${d.query}' — ${set.records.length} records${set.picked ? ' (only cards checked)' : ''} · ${KST_FULL(d.measuredAt)} KST\n`
          + `% Reproduce: cross_search(query='${d.query}', sources=${d.sourcesRequested} channels(${d.scopeLabel}), max_per_source=2, format='csv') → ${typeof window !== 'undefined' ? window.location.origin : ''}/api/channels/search\n`
          + '% Korean fields are read by XeLaTeX/LuaLaTeX + kotex (or BibLaTeX).\n\n'
        : `% KOREA ARCHIVE 통합검색 '${d.query}' — ${set.records.length}건${set.picked ? ' (카드에서 체크한 것만)' : ''} · ${KST_FULL(d.measuredAt)} KST\n`
          + `% 재현: cross_search(query='${d.query}', sources=${d.sourcesRequested}채널(${d.scopeLabel}), max_per_source=2, format='csv') → ${typeof window !== 'undefined' ? window.location.origin : ''}/api/channels/search\n`
          + '% 한글 필드는 XeLaTeX/LuaLaTeX + kotex(또는 BibLaTeX)에서 읽습니다.\n\n')
      + entries,
    );
    setSFlash(`${en ? 'BibTeX saved' : 'BibTeX 저장됨'} · ${set.records.length}${en ? ' records' : '건'}${set.picked ? (en ? ' · checked only' : ' · 체크') : ''}`);
    setTimeout(() => setSFlash(''), 2600);
  };

  // .ris — EndNote·Zotero·RefWorks가 읽는 표준 태그 형식(lib/cite.js)
  const downloadRis = (d) => {
    const set = exportSet(d);
    if (!set.records.length) return;
    const text = citationsToRis(set.records, { accessedAt: d.measuredAt, query: d.query });
    const safe = d.query.replace(/[^0-9A-Za-z가-힣_-]+/g, '_').slice(0, 24) || 'query';
    download(`korea-archive_${safe}.ris`, 'application/x-research-info-systems;charset=utf-8', text);
    setSFlash(`${lang === 'en' ? 'RIS saved' : 'RIS 저장됨'} · ${set.records.length}${lang === 'en' ? ' records' : '건'}${expTag(set)}`);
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
      records: set.records, total: d.total, nameOf, lang,
      note: set.picked
        ? (lang === 'en' ? `Only the ${set.picked} cards checked are included (${d.total} merged in the response).` : `카드에서 체크한 ${set.picked}건만 수록했습니다(응답 병합 ${d.total}건).`)
        : '',
    });
    download(recordsCsvFileName(d.query, iso, lang), 'text/csv;charset=utf-8', text);
    setSFlash(`${lang === 'en' ? 'CSV saved' : 'CSV 저장됨'} · ${set.records.length}${lang === 'en' ? ' records' : '건'}${expTag(set)}`);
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
      selection: set.picked
        ? (lang === 'en' ? `Only the ${set.picked} cards checked are included — of ${d.total} merged in the response` : `카드에서 체크한 ${set.picked}건만 수록 — 응답 병합 ${d.total}건 중`)
        : '',
    });
    download(searchDocFileName(d.query, iso, lang), 'application/msword;charset=utf-8', `\uFEFF${html}`);
    setSFlash(`${lang === 'en' ? 'Research summary (.doc) saved' : '연구 요약서(.doc) 저장됨'} · ${set.records.length}${lang === 'en' ? ' records' : '건'}${expTag(set)}`);
    setTimeout(() => setSFlash(''), 2800);
  };

  // 🗜️ 통합 연구 패키지(.zip) — 위 4종 + 안내문 + 43채널 현황을 한 파일로. ZIP은 브라우저 안에서
  // 무압축(store)·UTF-8 파일 이름으로 만들고(lib/zip.js), 내려받기 전에 바이트로 검사한다:
  //   ZIP 서명·항목 수·각 파일 CRC·BOM·UTF-8 — 검사한 그 바이트를 그대로 내려받는다(검사와 파일이 다르지 않게).
  const downloadPackage = (d) => {
    if (!d) return;
    const set = exportSet(d);
    if (!set.records.length) { setSFlash(L.pkgNeedDocs); setTimeout(() => setSFlash(''), 3200); return; }
    const iso = new Date().toISOString();
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    let pkg;
    try {
      pkg = buildResearchPackage({
        lang, query: d.query, scope: d.scope, scopeText: d.scopeLabel,
        measuredAt: d.measuredAt, generatedAt: iso, origin,
        records: set.records, total: d.total, nameOf,
        channels: d.channels, tally: d.tally, sourcesRequested: d.sourcesRequested,
        timeline: set.picked ? null : tl,
        selection: set.picked
          ? (lang === 'en' ? `only ${set.picked} checked cards` : `카드에서 체크한 ${set.picked}건만`)
          : '',
        channelRows: allRows.map((r) => ({
          key: r.key, name: r.name, countryKo: r.countryKo, countryEn: r.countryEn, kind: r.kind,
          status: r.status, statusLabel: r.statusLabel, count: r.st && r.st.count != null ? r.st.count : null,
          ms: r.st && typeof r.st.ms === 'number' ? r.st.ms : null, gold: r.gold,
          keyEnv: r.keyEnv, keyOn: r.keyOn, message: (r.st && r.st.message) || '',
        })),
        channelMeta: {
          source: (cur && cur.source) || 'public/channels-status-snapshot.json',
          basis: curKind, total: totalCh,
        },
      });
    } catch (e) {
      setSFlash(`${lang === 'en' ? 'Could not build the package' : '패키지를 만들지 못했습니다'} — ${String(e.message || e)}`);
      setTimeout(() => setSFlash(''), 4200);
      return;
    }
    // 내려받기 전 바이트 검사 — 크기·CRLF가 아니라 구조로 확인한다
    const sigOK = pkg.bytes.length > 22 && pkg.bytes[0] === 0x50 && pkg.bytes[1] === 0x4b;
    const entries = (() => { try { return zipEntries(pkg.bytes); } catch { return []; } })();
    const crcOK = entries.length === pkg.files.length && entries.every((e, i) => e.crc === crc32(e.data) && e.name === pkg.files[i].name);
    download(pkg.name, 'application/zip', pkg.bytes);
    const kb = (pkg.bytes.length / 1024).toFixed(1);
    setSFlash(lang === 'en'
      ? `${L.pkgSaved} · ${pkg.files.length} files · ${kb}KB · ZIP ${sigOK ? 'OK' : 'BAD'} · CRC ${crcOK ? 'OK' : 'BAD'} · 0B outbound`
      : `${L.pkgSaved} · 파일 ${pkg.files.length}종 · ${kb}KB · ZIP ${sigOK ? '확인' : '이상'} · CRC ${crcOK ? '확인' : '이상'} · 외부 전송 0B`);
    setTimeout(() => setSFlash(''), 5200);
  };

  // 상태표 내보내기 — 화면이 보여주는 '현재 필터의 행'만, 값은 실측 그대로
  const exportRows = (kind) => {
    if (!shown.length) return;
    const at = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}_${pad(at.getHours())}${pad(at.getMinutes())}`;
    const measuredAt = (cur && cur.measuredAt) || at.toISOString();
    const meta = {
      title: lang === 'en' ? 'KOREA ARCHIVE — channel status (43 channels)' : 'KOREA ARCHIVE — 43개 채널 상태표',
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
      keyOnLabel: r.keyEnv ? (r.keyOn ? (lang === 'en' ? 'set' : '설정') : (lang === 'en' ? 'not set' : '미설정')) : (lang === 'en' ? 'no key' : '무키'),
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
      const q = it.query || L.basketNoTitle;
      if (!m.has(q)) m.set(q, []);
      m.get(q).push({ it, no: i + 1 });
    });
    return [...m.entries()].map(([q, rows]) => ({ q, rows }));
  }, [basket, lang]); // eslint-disable-line react-hooks/exhaustive-deps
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
    flashBasket('바구니에 담았습니다');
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
    setFlash(lang === 'en'
      ? `Querying ‘${t.q}’ across ${t.keys.length} channels of the “${t.labelEn || t.label}” set — results appear in the search below`
      : `‘${t.label}’ 조합 ${t.keys.length}곳으로 ‘${t.q}’ 조회 — 결과는 아래 통합검색에`);
    setTimeout(() => setFlash(''), 4600);
  };

  return (
    <main>
      <style>{css}</style>

      <header className="top">
        <div className="wrap">
          <a className="brand" href={withLang('/', lang)}><span className="seal">K</span>KOREA ARCHIVE<em>{L.brandSub}</em></a>
          <nav>
            <a href={lang === 'en' ? '/help-en.html' : '/help.html'}>{L.navHelp}</a>
            <a href={lang === 'en' ? '/help.html' : '/help-en.html'}>{lang === 'en' ? 'Korean' : 'English'}</a>
            <a href="#search">{L.navSearch}</a>
            <a href="#strategy">{L.navStrategy}</a>
            <a href="#compare">{L.navCompare}</a>
            <a href="#demo">{L.navDemo}</a>
            <a href="https://github.com/changgi/korea-archive-mcp">GitHub</a>
            <span className="lang-sw" role="group" aria-label={L.langAria}>
              <button type="button" aria-pressed={lang === 'ko'} onClick={() => switchLang('ko')} lang="ko" aria-label="한국어">KO</button>
              <button type="button" aria-pressed={lang === 'en'} onClick={() => switchLang('en')} lang="en">EN</button>
            </span>
          </nav>
        </div>
      </header>

      <section className="hero">
        <div className="wrap">
          <div className="kick"><span className="live-dot" />{L.heroKick}</div>
          <h1>{L.heroH1a}<br /><span>{L.heroH1b}</span></h1>
          <p className="lede">
            {L.ledeA}<b>20</b>{L.ledeB}<b>21</b>{L.ledeC}<b>2</b>{L.ledeD}<b>{L.ledeE}</b>{L.ledeF}<b>{L.ledeG}</b>{L.ledeH}
          </p>
          <div className="stats">
            <div className="stat"><b>{totalCh}</b><span>{L.statChannels}</span></div>
            <div className="stat"><b>{inv ? inv.countries : 8}{(lang === 'en' ? ' countries' : '개국')}</b><span>{L.statCountries}</span></div>
            <div className="stat"><b>{measured || '—'}</b><span>{L.statMeasured}</span></div>
            <div className="stat"><b>{cur && cur.elapsedMs ? `${(cur.elapsedMs / 1000).toFixed(1)}s` : '—'}</b><span>{L.statElapsed}</span></div>
          </div>
          <div className="hero-links">
            <a className="btn p" href="#search">{L.heroBtnSearch}</a>
            <a className="btn p" href="#compare">{L.heroBtnCompare}</a>
            <a className="btn g" href="#strategy">{L.heroBtnStrategy}</a>
            <a className="btn g" href="#demo">{L.heroBtnDemo}</a>
            <a className="btn g" href="#channels">{L.heroBtnChannels}</a>
            <a className="btn g" href={lang === 'en' ? '/help-en.html' : '/help.html'}>{L.heroBtnMcp}</a>
          </div>
          {lang === 'en' && <p className="lang-note">{L.langNote}</p>}
        </div>
      </section>

      <div className="wrap">
        <section className="live" aria-live="polite">
          <div className="live-h">
            <h2>{L.liveH2}</h2>
            <span className="when">
              {liveState === 'loading'
                ? <>{L.liveChecking}<b>{elapsed.toFixed(1)}{lang === 'en' ? 's' : '초'}</b>{L.liveCheckingTail}</>
                : cur
                  ? <>{curKind === 'live' ? L.liveJustNow : curKind === 'local' ? L.liveThisBrowser : L.liveSnapshot} · <b>{mounted ? KST(cur.measuredAt) : ''}</b> KST{cur.cached ? L.liveServerCache : ''}</>
                  : L.liveNone}
            </span>
            <button className="btn small" onClick={() => runStatus(true)} disabled={liveState === 'loading'}>
              {liveState === 'loading' ? L.liveRechecking : L.liveRecheck}
            </button>
          </div>

          <div className="meter" role="img" aria-label={`${statusLabel(lang, 'green')} ${totals.green} · ${statusLabel(lang, 'amber')} ${totals.amber} · ${statusLabel(lang, 'red')} ${totals.red} · ${statusLabel(lang, 'blocked')} ${totals.blocked}`}>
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
            <span><i className="dot green" />{L.tallyNormal} <b>{totals.green}</b></span>
            <span><i className="dot amber" />{L.tallyAmber} <b>{totals.amber}</b></span>
            <span><i className="dot red" />{L.tallyRed} <b>{totals.red}</b></span>
            <span><i className="dot blocked" />{L.tallyBlocked} <b>{totals.blocked}</b></span>
            {selfCh > 0 && <span><i className="dot self" />{L.tallySelf} <b>{selfCh}</b></span>}
            <span><i className="dot" />{L.tallyUnmeasured} <b>{Math.max(totalCh - measured - selfCh, 0)}</b></span>
          </div>

          <p className="st-note">
            {lang === 'en'
              ? <><b>What this is for</b> — a public-office or archive staff member used to open 43 sites one by one; one Korean sentence does it now. <b>How it is measured</b>: one representative query per channel, called live from the server, the self ledger excluded (no representative query). Failure is not &quot;0 results&quot; — the two are labelled differently. Numbers change with each institution&apos;s server and the network, so the measured time is always shown next to them.</>
              : <><b>무엇에 쓰나</b> — 공공기관·기록관 담당자가 43곳을 하나씩 열어 확인하던 일을 한 문장으로 줄입니다. <b>측정 조건</b>: 채널마다 대표 질의 1건을 서버에서 실호출, 자체 원장은 대표 질의가 없어 제외. 실패는 「0건」과 다르게 표시합니다. 기관 서버·해외망 상태에 따라 숫자가 달라지므로 측정 시각을 늘 옆에 적습니다.</>
            }
          </p>

          {/* 📡 유형별 가용성·응답속도 요약 — 정상/주의/지연 세 숫자와 유형별 내역(실측 ms 기준) */}
          {inv && (
            <div className="msum" role="group" aria-label={`${L.msumTitle} — ${L.msumOk} ${hs.normal} · ${L.msumCaution} ${hs.caution} · ${L.msumSlow} ${hs.slow} · ${hs.measured}${L.msumMeasured}`}>
              <div className="msum-h">
                <span className="msum-t">{L.msumTitle}</span>
                <span className="msum-at">
                  {L.msumLast} {cur ? <b>{mounted ? KST(cur.measuredAt) : '—'}</b> : '—'} KST · <b>{hs.measured}</b>{L.msumMeasured} · {L.msumAvg} <b>{hs.avgMs != null ? msTxt(hs.avgMs) : '—'}</b>
                </span>
                <span className="msum-b ok">{L.msumOk} <b>{hs.normal}</b></span>
                <span className="msum-b caution">{L.msumCaution} <b>{hs.caution}</b></span>
                <span className="msum-b slow">{L.msumSlow} <b>{hs.slow}</b></span>
                {hs.unmeasured > 0 && <span className="msum-b">{L.tallyUnmeasured} <b>{hs.unmeasured}</b></span>}
                {hs.self > 0 && <span className="msum-b">{L.tallySelf} <b>{hs.self}</b></span>}
              </div>
              <div className="msum-kinds">
                {hs.kinds.map((k) => (
                  <span className="msum-kd" key={k.kind}>
                    {kindLabel(lang, k.kind)} <b>{k.normal}</b>/<b>{k.count}</b> {L.msumOk.toLowerCase()}
                    {k.caution ? ` · ${L.msumCaution} ${k.caution}` : ''}
                    {k.slow ? ` · ${L.msumSlow} ${k.slow}` : ''}
                    {k.avgMs != null ? <em>{L.msumAvg} {msTxt(k.avgMs)}</em> : null}
                  </span>
                ))}
              </div>
              <p className="msum-note">
                <b>{L.msumCaution}</b>{L.msumNoteA}{hs.cautionBreak.zero}{L.msumNoteB}{hs.cautionBreak.blocked}{L.msumNoteC}{hs.cautionBreak.failed}{L.msumNoteD}
                <b>{L.msumSlow}</b>{L.msumNoteE}{Math.round(hs.slowMs / 1000)}{L.msumNoteF}{hs.slow}{lang === 'en' ? '' : '곳'}
                {hs.slowest.length ? ` (${hs.slowest.map((s) => `${s.key} ${msTxt(s.ms)}`).join(' · ')})` : ''}.
                {L.msumNoteG}<code>source_profile(&apos;health&apos;)</code> {lang === 'en' ? 'results only.' : '실측에서만 계산합니다.'}
              </p>
            </div>
          )}

          <p className="legend">
            <code>{lang === 'en' ? 'Golden query' : '골든 질의'}</code>{L.legendA}<code>안중근</code>{L.legendB}<code>Corée</code>{L.legendC}
            <br />{L.legendD}{L.legendE}{L.legendF}<code>source_profile(institution=&apos;health&apos;)</code>{L.legendG}
          </p>

          {liveState === 'error' && (
            <p className="err">{L.liveErrorA}{liveErr}{L.liveErrorB}</p>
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
                {L.slowTitle}{slowest.length}{L.slowTail}
                <em>{L.slowNotePre}{maxMs.toLocaleString(lang === 'en' ? 'en-US' : 'ko-KR')}{L.slowNotePost}</em>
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
          <h2 className="sec">{L.strategyH2}</h2>
          <p className="sec-sub">
            {L.strategySubA}<b>{L.strategySubB}</b>{L.strategySubC}<b>{L.strategySubD}</b>{L.strategySubE}<b>{L.strategySubF}</b>{L.strategySubG}<b>{L.strategySubH}</b>{L.strategySubI}
          </p>
          <div className="st-sum" role="group" aria-label={`${L.navStrategy} — ${L.msumOk} ${stratSum.ok} · ${L.msumSlow} ${stratSum.slow} · ${L.stZero} ${stratSum.zero} · ${L.stDown} ${stratSum.down}`}>
            <span className="st-b">{L.stBasis} <b>{cur && mounted ? KST(cur.measuredAt) : '—'}</b></span>
            <span className="st-b ok">{L.msumOk} <b>{stratSum.ok}</b></span>
            <span className="st-b slow">{L.msumSlow} <b>{stratSum.slow}</b></span>
            <span className="st-b zero">{L.stZero} <b>{stratSum.zero}</b></span>
            <span className="st-b down">{L.stDown} <b>{stratSum.down}</b></span>
            <span className="st-b">{L.msumAvg} <b>{stratSum.avgMs != null ? msTxt(stratSum.avgMs) : '—'}</b></span>
            <span className="st-b">IIIF <b>{stratSum.iiif}</b>{L.stIifPlaces}</span>
            <span className="st-b">{L.stCiteAll} <b>{L.stCiteAllV}</b>{L.stCiteAllTail}</span>
            <button
              type="button"
              className="btn p"
              onClick={downloadStrategyDoc}
              disabled={!stratRows.length}
              title={L.stDocBtn}
            >
              {L.stDocBtn}
            </button>
          </div>
          {stFlash && <p className="st-flash" role="status" aria-live="polite">{stFlash}</p>}
          <div className="st-themes">
            {stratThemes.map((t, i) => (
              <article className="st-card" key={t.id}>
                <div className="st-h">
                  <span className="st-no">{String(i + 1).padStart(2, '0')}</span>
                  <h3>{lang === 'en' && t.labelEn ? t.labelEn : t.label}</h3>
                  <span className="st-q">&lsquo;{t.q}&rsquo;</span>
                </div>
                <p className="st-line">{lang === 'en' && t.strategyEn ? t.strategyEn : t.strategy}</p>
                <div className="st-rowc">
                  <span className="st-lab">{L.stPickPrimary}</span>
                  {t.primary.map((r) => (
                    <span className={`st-c ${r.bucket}`} key={r.key} title={`${r.name} — ${r.label}${r.ms != null ? ` · ${r.ms.toLocaleString('ko-KR')}ms` : ''}`}>
                      <i className={`dot ${r.bucket === 'ok' ? 'green' : r.bucket === 'down' ? 'red' : r.bucket === 'self' ? 'self' : 'amber'}`} />
                      {r.key}{r.ms != null ? <em>{msTxt(r.ms)}</em> : null}
                    </span>
                  ))}
                </div>
                <div className="st-rowc">
                  <span className="st-lab">{L.stPickCross}</span>
                  {t.secondary.map((r) => (
                    <span className={`st-c ${r.bucket}`} key={r.key} title={`${r.name} — ${r.label}${r.ms != null ? ` · ${r.ms.toLocaleString('ko-KR')}ms` : ''}`}>
                      <i className={`dot ${r.bucket === 'ok' ? 'green' : r.bucket === 'down' ? 'red' : r.bucket === 'self' ? 'self' : 'amber'}`} />
                      {r.key}{r.ms != null ? <em>{msTxt(r.ms)}</em> : null}
                    </span>
                  ))}
                </div>
                <div className="st-f">
                  <span className="st-m">
                    {L.stCardLine} {t.count}{lang === 'en' ? '' : '곳'} · {L.msumOk} {t.ok} · {L.msumSlow} {t.slow} · {lang === 'en' ? '0 hits' : '0건'} {t.zero} · {L.stDown} {t.down}
                    {t.avgMs != null ? ` · ${L.msumAvg} ${msTxt(t.avgMs)}` : ''} · IIIF {t.iiif}
                  </span>
                  <button type="button" className="btn" onClick={() => runStrategy(t)} title={`${t.keys.length}${L.stRunTitle}${t.q}${L.stRunTitleTail}`}>
                    {L.stRun}
                  </button>
                </div>
              </article>
            ))}
          </div>
          <details className="st-detail">
            <summary>{L.stDetail}</summary>
            <div className="tbl-wrap">
              <table className="st-t">
                <thead>
                  <tr>
                    <th>{L.thChannel}</th><th>{L.thInst}</th><th>{L.thRegion}</th><th>{L.thStatus}</th>
                    <th className="n">{L.thResp}</th><th className="n">{L.thCount}</th>
                    <th className="yn">{L.thLink}</th><th className="yn">{L.thIif}</th><th className="yn">{L.thCite}</th>
                  </tr>
                </thead>
                <tbody>
                  {stratRows.map((r) => (
                    <tr key={r.key} className={r.bucket === 'down' ? 'down' : ''}>
                      <td className="k">{r.key}</td>
                      <td>{r.name}</td>
                      <td>{lang === 'en' ? (countryEnOf[r.key] || r.countryKo) : r.countryKo}</td>
                      <td>{r.bucket === 'ok' ? L.msumOk : r.bucket === 'slow' ? L.msumSlow : r.bucket === 'zero' ? L.stZero : r.bucket === 'self' ? statusLabel(lang, 'self') : L.stDown}</td>
                      <td className="n">{r.ms != null ? `${r.ms.toLocaleString(lang === 'en' ? 'en-US' : 'ko-KR')}ms` : '—'}</td>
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
              {L.stNoteA}<code>/iiif/…</code>{L.stNoteB}<b>{lang === 'en' ? '0 hits' : '0건'}</b>{L.stNoteC}<b>—</b>{L.stNoteD}
            </p>
          </details>
        </section>

        <section className="block" id="search">
          <h2 className="sec">{L.searchH2}</h2>
          {lang === 'en' ? <p className="sec-sub">{L.searchSubEn}</p> : (
          <p className="sec-sub">
            <b>연구 목적별 채널 묶음</b>(독립운동·근현대사 / 고문서·족보·왕실 / 공공기록·행정 / 해외 소재 한국학 / 국제기구·정전)을 누르면
            <b>그 목적의 채널만</b> 골라 바로 조회합니다. 검색어 하나를 선택 채널에 <b>동시에</b> 보냅니다(<code>cross_search</code> 실호출). 돌아온 카드마다
            <b>① KCI 학술 각주 · ② 공문서 출처 표기 · ③ BibTeX · ④ RIS</b>를 만들고,
            카드의 <b>「인용 복사 (KCI · BibTeX · RIS)」</b> 한 번으로 세 형식을 클립보드에 함께 담습니다.
            응답하지 못한 채널은 숨기지 않고 <b>빨간 칩</b>으로 남겨 &lsquo;0건&rsquo;과 &lsquo;못 물어봄&rsquo;을 구분합니다.
            결과는 <b>목록 보기</b>와 <b>연표 보기</b>(연대별)로 나눠 보고, <b>RIS(.ris) · BibTeX(.bib) · CSV(.csv, UTF-8 BOM) · 연구 요약서(.doc)</b> 네 형식으로 <b>이번 결과 전체</b>나 <b>카드에서 체크한 것만</b> 한 번에 내려받습니다(모두 이 브라우저에서 만들며 외부 전송 0B).
            찾은 검색어·채널 조합은 <b>최근 검색 히스토리</b>에 최대 10건 남아 칩 하나로 다시 조회됩니다.
            결과 위에는 이번 응답의 <b>소장기관·자료유형 분포</b>를 100% 누적 막대와 상위 기관 칩으로 함께 보여 줍니다.
            여러 번 다른 검색어로 찾아본 기록은 카드의 <b>바구니 담기</b>로 모아 두고, <b>담은 것만</b> 같은 3종으로 한 번에 내려받을 수 있습니다.
          </p>
          )}

          {/* 🎯 연구 목적별 채널 묶음 — 버튼 한 번으로 그 목적의 채널만 골라 바로 조회하고, 조건은 링크로 복사된다 */}
          <div className="picker" role="group" aria-label={L.pickerTitle}>
            <div className="picker-h">
              <span className="picker-t">{L.pickerTitle}</span>
              <span className="picker-n">
                {sel.length ? <>{L.pickerSelOnlyA}<b>{sel.length}</b>{L.pickerSelOnlyB}</> : <>{L.pickerAllA}<b>{scopeCounts[search.scope]}</b>{L.pickerAllB}</>}
                {' · '}{L.pickerHint}
              </span>
              <button
                className="btn picker-copy"
                type="button"
                onClick={copyLink}
                title={L.pickerCopyTitle}
              >
                {L.pickerCopy}
              </button>
            </div>
            <div className="picker-row">
              {RESEARCH_PRESETS.map((p) => {
                const on = sel.length === p.keys.length && p.keys.every((k) => sel.includes(k));
                return (
                  <button key={p.id} type="button" className="preset pset" aria-pressed={on} onClick={() => applyPreset(p)} title={lang === 'en' && p.noteEn ? p.noteEn : p.note}>
                    {lang === 'en' && p.labelEn ? p.labelEn : p.label}<b>{p.keys.length}{lang === 'en' ? ' channels' : '곳'}</b><em>&lsquo;{p.q}&rsquo;</em>
                  </button>
                );
              })}
              {sel.length > 0 && (
                <button type="button" className="chip" onClick={clearSel}>{lang === 'en' ? `Back to all ${totalCh} channels` : `전체 ${totalCh}곳으로`}</button>
              )}
            </div>
            {sel.length > 0 && (
              <div className="picker-sel" role="group" aria-label={`선택한 채널 ${sel.length}곳`}>
                <span className="f-lab">{lang === 'en' ? 'Selected' : '선택'} {sel.length}</span>
                {sel.map((k) => (
                  <button key={k} type="button" className="chip" aria-pressed="true" onClick={() => toggleSel(k)} title={`${nameOf[k] || k} — ${L.pickerRemove}`}>
                    {k} <span className="x" aria-hidden="true">✕</span>
                  </button>
                ))}
              </div>
            )}
            {linkNote.msg && <p className={`picker-flash${linkNote.ok ? '' : ' bad'}`} role="status" aria-live="polite">{linkNote.msg}</p>}
            {lang === 'en' ? <p className="picker-note">{L.pickerNoteEn}</p> : (
            <p className="picker-note">
              프리셋은 <b>그 목적의 기관과 대표 질의</b>로 바로 조회합니다 — 검색어를 직접 넣었다면 그 검색어로 조회하고, 43곳 전부보다 빠릅니다.
              채널 카드의 <b>＋ 선택</b>으로 직접 고를 수도 있습니다. 검색어와 선택 채널은 주소(<code>?q=…&amp;ch=…</code>)에 담기며,
              링크를 열면 <b>같은 조건이 그대로 되살아납니다</b> — 서버 저장·외부 전송 0B.
            </p>
            )}
          </div>

          <div className="search-box">
            <form className="s-row" onSubmit={(e) => { e.preventDefault(); runSearch(sInput, search.scope); }}>
              <input
                className="s-q"
                type="search"
                value={sInput}
                onChange={(e) => setSInput(e.target.value)}
                placeholder={L.searchPlaceholder}
                aria-label={L.searchAria}
                maxLength={80}
              />
              <button className="s-go" type="submit" disabled={search.state === 'loading'}>
                {search.state === 'loading' ? `${L.searchGoing}${sElapsed.toFixed(1)}${lang === 'en' ? 's' : '초'}` : L.searchGo}
              </button>
            </form>
            {/* 🔗 이어서 분석 — 같은 검색어를 3도구가 이어받는다(?q= 하나가 계약) */}
            {handoffQ && (
              <div className="xhand" role="group" aria-label={lang === 'en' ? 'Continue with this query' : '이어서 분석'}>
                <span className="f-lab">{lang === 'en' ? 'Continue' : '이어서 분석'}</span>
                <a href={handoffHref('https://archives-law-chatbot.onrender.com/')} target="_blank" rel="noopener noreferrer" title={lang === 'en' ? 'Law article chatbot — cite the clause behind this record' : '법령 챗봇 — 이 기록의 근거 조문 확인'}>
                  {lang === 'en' ? 'Law chatbot' : '법령 챗봇'}
                </a>
                <a href={handoffHref('https://archive-bm-tools-web.archives.ai.kr/promo/')} target="_blank" rel="noopener noreferrer" title={lang === 'en' ? 'Retention & disposition judge — how long it must be kept' : '보존기간·처분 판정 — 얼마나 보관하나'}>
                  {lang === 'en' ? 'Retention' : '보존기간 판정'}
                </a>
                <a href={handoffHref('https://archive-tools-web.archives.ai.kr/presentation/studio.html?tour=1')} target="_blank" rel="noopener noreferrer" title={lang === 'en' ? 'archive-tools — read the old document itself, and infer the gaps' : 'archive-tools — 고문서 판독·빈칸 추정'}>
                  {lang === 'en' ? 'Old documents' : '고문서 판독'}
                </a>
                <a href={handoffHref('https://nara-ai-project.archives.ai.kr/')} target="_blank" rel="noopener noreferrer" title={lang === 'en' ? 'NARA case search — same keyword in the US pipeline' : 'NARA 사례 검색 — 같은 낱말로 사례 찾기'}>
                  {lang === 'en' ? 'NARA cases' : 'NARA 사례'}
                </a>
              </div>
            )}
            {/* 🕘 최근 검색 히스토리 — 칩 한 번으로 같은 검색어·채널 조합을 다시 조회한다(이 브라우저에만, 최대 10건) */}
            {recent.length > 0 && (
              <div className="recent-row" role="group" aria-label={L.recentLabel}>
                <span className="f-lab">{L.recentLabel}<b>{recent.length}</b>/{RECENT_MAX}</span>
                {recent.map((it) => {
                  const k = recentKey(it);
                  const cur = search.state !== 'idle' && search.q === it.q
                    && (it.channels.length
                      ? sel.length === it.channels.length && it.channels.every((x) => sel.includes(x))
                      : sel.length === 0);
                  const when = recentWhen(it, lang === 'en' ? 'en-GB' : 'ko-KR');
                  return (
                    <button
                      key={k}
                      type="button"
                      className={`chip recent-chip${cur ? ' cur' : ''}`}
                      aria-pressed={cur}
                      onClick={() => applyRecent(it)}
                      title={`${recentLabel(it, scopeLabelOf(lang, it.scope), { lang })}${when ? ` · ${when}` : ''} — ${L.recentReopen}`}
                    >
                      {recentLabel(it, scopeLabelOf(lang, it.scope), { lang })}
                    </button>
                  );
                })}
                <button type="button" className="recent-clear" onClick={clearRecent}>{L.recentClear}</button>
              </div>
            )}
            <div className="s-presets">
              <span className="f-lab">{L.presetLabel}</span>
              {SEARCH_PRESETS.map((p) => (
                <button
                  key={p.q}
                  type="button"
                  className="preset"
                  aria-pressed={search.q === p.q && search.state !== 'idle'}
                  onClick={() => runSearch(p.q, search.scope)}
                >
                  {lang === 'en' && p.tEn ? p.tEn : p.t}<b>&lsquo;{p.q}&rsquo;</b>
                </button>
              ))}
              <div className="s-scope" role="group" aria-label={L.scopeAria}>
                {SEARCH_SCOPE_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className="chip"
                    aria-pressed={search.scope === id && !sel.length}
                    onClick={() => {
                      setSel([]); // 범위를 고르면 채널 선택은 풀린다(주소가 두 말을 하지 않게)
                      if (search.q && search.state !== 'idle') runSearch(search.q, id, { sources: '' });
                      else setSearch((s) => ({ ...s, scope: id }));
                    }}
                  >
                    {scopeLabelOf(lang, id)} <b>{scopeCounts[id]}</b>
                  </button>
                ))}
              </div>
            </div>
            <p className="s-note">
              {lang === 'en'
                ? <>Scope is computed from the channel definitions in <code>lib/channels.js</code> (all {scopeCounts.all} · domestic {scopeCounts.kr} · overseas & international {scopeCounts.intl}). Results are drawn as they arrive without waiting for the health check; late or blocked channels stay named under the results.</>
                : <>범위는 <code>lib/channels.js</code>의 채널 정의에서 그대로 계산합니다(전체 {scopeCounts.all} · 국내 {scopeCounts.kr} · 국외·국제기구 {scopeCounts.intl}). 기관 상태를 기다리지 않고 돌아온 것부터 그리며, 늦거나 막힌 채널은 결과 아래에 이름으로 남깁니다.</>}
            </p>
          </div>

          <div className="panel" style={{ marginTop: 14 }}>
            {search.state === 'idle' && <p className="empty">{L.searchIdle}</p>}
            {search.state === 'loading' && (
              <>
                <div className="s-head">
                  <span className="idx">{L.searchingA}</span><b>&lsquo;{search.q}&rsquo;</b> ·
                  <b>{sel.length || scopeCounts[search.scope]}</b>{L.searchingB}<b>{sElapsed.toFixed(1)}{lang === 'en' ? 's' : '초'}</b>
                </div>
                <p className="s-note">{L.searchingNote}</p>
                <div className="recs">{[0, 1, 2].map((i) => <div className="skel" key={i} />)}</div>
              </>
            )}
            {search.state === 'error' && (
              <p className="err">{L.searchErrA}{search.err}{L.searchErrB}</p>
            )}
            {sd && sd.ok && (
              <>
                <div className="s-head">
                  <span className="idx">{L.qLabel}</span><b>&lsquo;{sd.query}&rsquo;</b> · {sd.selected ? <>{L.qSelected}<b>{sd.sourcesRequested}</b>{L.qSelectedTail}</> : <>{scopeLabelOf(lang, sd.scope)}{L.qScopeTail}<b>{sd.sourcesRequested}</b>{L.qSelectedTail}</>}{L.qLive}
                  {L.qMerged}<b>{sd.total}{lang === 'en' ? ' records' : '건'}</b>{sd.ledgerMerged ? `${L.qLedger}${sd.ledgerMerged}${L.qLedgerTail}` : ''} · {((sd.elapsedMs || 0) / 1000).toFixed(1)}{lang === 'en' ? 's' : '초'}
                  {sd.cached ? L.qCached : ''}{sd.stale ? L.qStale : ''}
                  <button className="btn small" type="button" onClick={() => runSearch(sd.query, sd.scope, { sources: (sd.selected || []).join(',') })} disabled={search.state === 'loading'}>{L.researchAgain}</button>
                </div>
                {/* 일괄 내보내기 5종(체크한 카드 / 이번 결과 전체) + 목록·연표 전환 — 결과 상단에 고정한다 */}
                <div className="res-tools">
                  <div className="exp-bar" role="group" aria-label={L.expGroup}>
                    <span className="exp-lab">{L.expLabel}</span>
                    <div className="exp-scope" role="group" aria-label={L.expScopeGroup}>
                      <button
                        type="button"
                        aria-pressed={expScope === 'all'}
                        onClick={() => setExpScope('all')}
                        title={L.expAllTitle}
                      >{L.expAll}{sd.records.length}</button>
                      <button
                        type="button"
                        aria-pressed={expScope === 'picked'}
                        onClick={() => setExpScope('picked')}
                        disabled={!viewPicked}
                        title={viewPicked ? `${L.expPickedTitle}${viewPicked}${L.expPickedTitleTail}` : L.expAllTitleZero}
                      >{L.expPicked}{viewPicked}</button>
                    </div>
                    <button className="btn" type="button" onClick={() => downloadRis(sd)} disabled={!expCount} title={L.expRisTitle}>{L.expRis}</button>
                    <button className="btn" type="button" onClick={() => downloadBib(sd)} disabled={!expCount} title={L.expBibTitle}>{L.expBib}</button>
                    <button className="btn" type="button" onClick={() => downloadRecordsCsv(sd)} disabled={!expCount} title={L.expCsvTitle}>{L.expCsv}</button>
                    <button className="btn" type="button" onClick={() => downloadSearchDoc(sd)} disabled={!expCount} title={L.expDocTitle}>{L.expDoc}</button>
                    <button className="btn zip" type="button" onClick={() => downloadPackage(sd)} disabled={!expCount} title={L.expPackageTitle}>{L.expPackage}</button>
                    <span className="exp-n">
                      {expScope === 'picked'
                        ? (lang === 'en' ? <>checked <b>{viewPicked}</b></> : <>체크 <b>{viewPicked}</b>건</>)
                        : (lang === 'en' ? <><b>{sd.records.length}</b> results</> : <>결과 <b>{sd.records.length}</b>건</>)}
                      {' · '}<small>{L.expNoteLocal}</small>
                    </span>
                    {sFlash && <span className="f-toast">{sFlash}</span>}
                  </div>
                  <div className="view-tabs" role="group" aria-label={L.viewAria}>
                    <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>{L.viewList}</button>
                    <button type="button" aria-pressed={view === 'timeline'} onClick={() => setView('timeline')}>{L.viewTimeline}</button>
                  </div>
                  <button
                    type="button"
                    className="bk-btn ghost"
                    onClick={toggleAllInView}
                    disabled={!sd.records.length}
                    title={L.basketAddAllTitle}
                  >
                    {sd.records.length > 0 && sd.records.every(isPicked) ? L.basketRemoveAll : L.basketAddAll}
                  </button>
                  <button
                    type="button"
                    className="bk-btn"
                    onClick={() => setBasketOpen(true)}
                    aria-label={`${L.basketOpenAria}${basket.length}${lang === 'en' ? ' records' : '건'}`}
                  >
                    {L.basketOpenA}{basket.length}{lang === 'en' ? ' records' : '건'}
                  </button>
                </div>
                {/* 📊 이번 응답의 소장기관·자료유형 분포 — 100% 누적 막대 + 상위 기관 칩 */}
                <div className="dist" role="group" aria-label={L.distGroup}>
                  <div className="dist-h">
                    <span className="dist-t">{L.distTitle}</span>
                    <span className="dist-n">
                      {lang === 'en'
                        ? <>cards in this response <b>{dist.total}</b> · <b>{dist.inst.kinds}</b> holding institutions · <b>{dist.type.buckets.length}</b> record types</>
                        : <>이번 응답 카드 <b>{dist.total}</b>건 · 소장기관 <b>{dist.inst.kinds}</b>곳 · 자료유형 <b>{dist.type.buckets.length}</b>종</>}
                    </span>
                  </div>
                  {dist.total === 0 ? (
                    <p className="dist-no">{L.distEmpty}</p>
                  ) : (
                    <>
                      <div className="dist-row">
                        <span className="dist-lab">{L.distInstLabel}</span>
                        <div className="dist-bar" role="img" aria-label={distLabel}>
                          {dist.inst.bar.map((b, i) => (
                            <i
                              key={b.label}
                              style={{ flex: `${b.count} 1 0`, background: INST_COLORS[i % INST_COLORS.length] }}
                              title={`${typeLabel(lang, b.label)} — ${b.count}${lang === 'en' ? ' records' : '건'} (${b.pct}%)`}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="dist-chips">
                        {dist.inst.bar.map((b, i) => (
                          <span
                            className={`dist-chip${b.other ? ' more' : ''}`}
                            key={b.label}
                            title={`${typeLabel(lang, b.label)} — ${b.count}${lang === 'en' ? ' / ' : '건 / '}${dist.total}${lang === 'en' ? ' records' : '건'} (${b.pct}%)`}
                          >
                            <i className="sw" style={{ background: INST_COLORS[i % INST_COLORS.length] }} />
                            <span className="nm">{typeLabel(lang, b.label)}</span><b>{b.count}</b><em>{b.pct}%</em>
                          </span>
                        ))}
                      </div>
                      <div className="dist-row">
                        <span className="dist-lab">{L.distTypeLabel}</span>
                        <div className="dist-bar" role="img" aria-label={dist.type.buckets.map((b) => `${typeLabel(lang, b.label)} ${b.count}${lang === 'en' ? ` (${b.pct}%) ` : `건(${b.pct}%) `}`).join(' · ')}>
                          {dist.type.buckets.map((b) => (
                            <i
                              key={b.label}
                              style={{ flex: `${b.count} 1 0`, background: TYPE_COLORS[b.label] || '#b3a894' }}
                              title={`${typeLabel(lang, b.label)} — ${b.count}${lang === 'en' ? ' records' : '건'} (${b.pct}%)`}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="dist-chips">
                        {dist.type.buckets.map((b) => (
                          <span
                            className="dist-chip"
                            key={b.label}
                            title={`${typeLabel(lang, b.label)} — ${b.count}${lang === 'en' ? ' records' : '건'} (${b.pct}%)${b.channels.length ? ` · ${b.channels.join(', ')}` : ''}`}
                          >
                            <i className="sw" style={{ background: TYPE_COLORS[b.label] || '#b3a894' }} />
                            <span className="nm">{typeLabel(lang, b.label)}</span><b>{b.count}</b><em>{b.pct}%</em>
                          </span>
                        ))}
                      </div>
                      <p className="dist-note">
                        {L.distNoteA}<b>{L.distNoteB}</b>{L.distNoteC}<b>{dist.total}</b>{L.distNoteD}
                      </p>
                    </>
                  )}
                </div>
                <div className="s-chan">
                  {sd.channels.map((c) => (
                    <span className={`s-chip ${c.status}`} key={c.key} title={`${c.name} — ${c.status === 'red' ? L.noRecordsShort : `${c.count}${lang === 'en' ? ' records' : '건'}`}`}>
                      {c.key} <b>{c.status === 'red' ? '—' : `${c.count}${lang === 'en' ? '' : '건'}`}</b>
                    </span>
                  ))}
                </div>
                <div className="tally" style={{ marginTop: 4 }}>
                  <span><i className="dot green" />{L.tallyHas} <b>{sd.tally.green}</b></span>
                  <span><i className="dot amber" />{L.tallyZero} <b>{sd.tally.amber}</b></span>
                  <span><i className="dot red" />{L.tallyFail} <b>{sd.tally.red}</b></span>
                </div>
                {sd.failed.length > 0 && (
                  <div className="s-fail">
                    <span>
                      <b>{sd.failed.length}{L.failedA}</b>{L.failedB}{sd.failed.join(', ')}{L.failedC}
                      <b> {L.failedD}</b>.
                    </span>
                    <button className="btn small" type="button" onClick={retryFailed} disabled={retry === 'loading'}>
                      {retry === 'loading' ? L.failedRetrying : retry === 'done' ? L.failedDone : L.failedRetry}
                    </button>
                  </div>
                )}
                {sd.zero.length > 0 && (
                  <p className="s-zero">
                    <b>{sd.zero.length}{L.zeroA}</b>{L.zeroB}
                  </p>
                )}
                {view === 'list' && (
                <div className="recs" style={{ marginTop: 14 }}>
                  {sd.records.map((r, i) => (
                    <article className={`rec${isPicked(r) ? ' picked' : ''}`} key={r.node || `${r.sources[0]}-${i}`}>
                      <div className="rec-tags">
                        {r.sources.map((s) => <span className="tag" key={s} title={nameOf[s] || s}>{s}</span>)}
                        {r.sources.length > 1 && <span className="tag cross">{L.crossCheck}</span>}
                        {r.cite && r.cite.host ? <span className="tag">{r.cite.host}</span> : null}
                        <label className={`bk-pick${isPicked(r) ? ' on' : ''}`} title={L.pickTitle}>
                          <input
                            type="checkbox"
                            checked={isPicked(r)}
                            onChange={() => toggleBasket(r)}
                            aria-label={`${L.pickLabel} — ${r.title || L.untitled}`}
                          />
                          <span className="bx" aria-hidden="true" />
                          {L.pickLabel}
                        </label>
                      </div>
                      <h4>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}</h4>
                      <div className="rec-meta">
                        {r.date ? `${r.date} · ` : ''}{r.inst || nameOf[r.sources[0]] || r.sources[0]}
                        {r.partOf ? ` › ${r.partOf}` : ''}{r.id ? ` · ${r.id}` : ''}
                      </div>
                      <div className="cite-bar">
                        <span className="cite-lab">{L.citeCopy}</span>
                        <button
                          type="button"
                          className={`cb primary${copiedKey === `${r.node || i}:bundle` ? ' on' : ''}`}
                          onClick={() => copyCiteBundle(r.node || String(i), r)}
                          aria-label={`${L.citeCopyAll} — ${r.title || L.untitled}`}
                          title={L.citeCopyTitle}
                        >
                          {copiedKey === `${r.node || i}:bundle` ? L.citeCopied : L.citeCopyAll}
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
                          {openCite === (r.node || String(i)) ? L.citeFold : L.citePreview}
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
                                {copiedKey === `${r.node || i}:${k.id}` ? L.citeCopiedOne : L.citeCopyShort}
                                </button>
                              </span>
                              <code>{r.cite[k.id]}</code>
                            </div>
                          ))}
                          <div className="cp">
                            <span>
                              RIS
                              <button type="button" onClick={() => copyOne(r.node || String(i), 'ris', risOf(r))}>
                                {copiedKey === `${r.node || i}:ris` ? L.citeCopiedOne : L.citeCopyShort}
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
                        <b>{L.tlSummary}</b> {L.tlDated}{tl.dated}{lang === 'en' ? ' records' : '건'}{L.tlUndated}{tl.undated}{lang === 'en' ? '' : '건'}
                        {tl.earliest != null && <> · {tl.earliest}–{tl.latest}{lang === 'en' ? '' : '년'}</>}
                        <span className="tl-note">{L.tlNote}</span>
                      </p>
                      {tl.groups.map((g) => (
                        <section className={`tl-era${g.from == null ? ' unknown' : ''}`} key={g.id} aria-label={`${g.label} ${g.items.length}${lang === 'en' ? ' records' : '건'}`}>
                          <div className="tl-era-h">
                            <span className="tl-era-lab">{g.label}</span>
                            <span className="tl-era-n">{g.items.length}{lang === 'en' ? '' : '건'}</span>
                            <span className="tl-era-range">{g.from == null ? L.tlUnknown : g.from === g.to ? `${g.from}${lang === 'en' ? '' : '년'}` : `${g.from}–${g.to}${lang === 'en' ? '' : '년'}`}</span>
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
                                      {it.yearFrom === 'title' ? L.tlFromTitle : ''}
                                    </div>
                                    <div className="tl-src">
                                      {r.sources.map((s) => <span className="tag" key={s} title={nameOf[s] || s}>{s}</span>)}
                                      {r.sources.length > 1 && <span className="tag cross">{L.crossCheck}</span>}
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
                    <p className="empty">{L.tlEmpty}</p>
                  )
                )}
                {sd.records.length === 0 && (
                  <p className="empty">{L.noRecords}</p>
                )}
                {sd.records.length > 0 && (
                  <div className="cite-all">
                    <button className="btn small" type="button" onClick={() => copyAllKci(sd)} title={L.allKciTitle}>
                      {copiedKey === 'ALL:kci' ? L.allKciDone : L.allKci}
                    </button>
                    <span className="f-toast">{L.allKciNote}</span>
                  </div>
                )}
                <p className="s-note" style={{ marginTop: 10 }}>
                  {L.resNoteA}<b>{L.resNoteB}</b>{L.resNoteC}<b>{L.resNoteD}</b>{L.resNoteE}{KST_FULL(sd.measuredAt)} KST
                </p>
              </>
            )}
          </div>
        </section>

        <section className="block" id="compare">
          <h2 className="sec">{L.cmpH2}</h2>
          {lang === 'en' ? <p className="sec-sub">{L.cmpSubEn}</p> : (
          <p className="sec-sub">
            최대 <b>3개 키워드</b>를 등록된 전 채널에 <b>차례로</b> 조회해 <b>채널별·키워드별 회신 건수 비교표</b>를 만들고,
            검색 결과와 <b>3종 인용 각주</b>를 묶은 <b>Word 보고서(.doc)</b>를 브라우저에서 바로 내려받습니다.
            보고서는 이 브라우저가 만들며 <b>어디로도 보내지 않습니다</b>. 같은 표를 엑셀에서 바로 집계할 수 있도록 <b>UTF-8 BOM CSV</b>로도 내려받습니다.
          </p>
          )}
          <div className="cmp-box">
            <div className="cmp-form">
              <div className="cmp-kws">
                {cmpKws.map((v, i) => (
                  <label className="cmp-kw" key={i}>
                    <span>{L.cmpKw}{i + 1}{i === 0 ? L.cmpKwRequired : ''}</span>
                    <input
                      type="search"
                      value={v}
                      maxLength={80}
                      onChange={(e) => setCmpKws((arr) => arr.map((x, j) => (j === i ? e.target.value : x)))}
                      placeholder={(lang === 'en' ? ['e.g. 유관순', 'e.g. 의궤', 'e.g. 독도'] : ['예: 유관순', '예: 의궤', '예: 독도'])[i]}
                      aria-label={`${L.cmpKwAria}${i + 1}`}
                    />
                  </label>
                ))}
              </div>
              <button type="button" className="cmp-go" onClick={runCompare} disabled={cmp.state === 'loading'}>
                {cmp.state === 'loading' ? `${L.cmpRunning} ${cmp.done}/${cmp.keywords.length}` : L.cmpRun}
              </button>
            </div>
            <div className="cmp-presets">
              <span className="f-lab">{L.cmpPreset}</span>
              {COMPARE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="preset"
                  aria-pressed={p.kws.every((k, i) => cmpKws[i] === k)}
                  onClick={() => setCmpKws([...p.kws, ...Array(Math.max(0, MAX_KEYWORDS - p.kws.length)).fill('')])}
                >
                  {lang === 'en' && p.labelEn ? p.labelEn : p.label}<b>{p.kws.join(' · ')}</b>
                </button>
              ))}
              <div className="s-scope" role="group" aria-label={L.cmpScopeAria}>
                {SEARCH_SCOPE_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className="chip"
                    aria-pressed={cmpScope === id}
                    onClick={() => setCmpScope(id)}
                  >
                    {scopeLabelOf(lang, id)} <b>{scopeCounts[id]}</b>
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
                  const txt = r ? (r.ok ? `${r.total}${lang === 'en' ? ' records · ' : '건 · '}${(r.elapsedMs / 1000).toFixed(1)}${lang === 'en' ? 's' : '초'}` : L.failShort) : (st === 'running' ? `${L.searchingA}…` : L.waitShort);
                  return <span className={`cmp-st ${st}`} key={`${k}-${i}`}><b>{k}</b> {txt}</span>;
                })}
              </div>
            )}

            {cmp.state === 'idle' && (
              <p className="empty">{L.cmpIdle}</p>
            )}
            {cmp.state === 'loading' && !cmp.results.length && (
              <p className="s-note">{L.cmpLoading}</p>
            )}
            {cmp.state === 'done' && !cmp.results.some((r) => r && r.ok) && (
              <p className="err">{L.cmpAllFail}</p>
            )}

            {cmp.results.some((r) => r && r.ok) && (
              <>
                <div className="cmp-head">
                  <span>{L.cmpHeadA}<b>{cmpMatrix.rows.length}</b>{L.cmpHeadB}<b>{cmp.keywords.length}</b>{L.cmpHeadC}</span>
                  {cmp.state === 'loading' && <span>· {cmp.done}/{cmp.keywords.length}{L.cmpDone}</span>}
                  <span className="cmp-acts">
                  <button
                    className="btn small"
                    type="button"
                    onClick={downloadReport}
                    disabled={cmp.state === 'loading'}
                    title={L.cmpDocTitle}
                  >
                    {L.cmpDoc}
                  </button>
                  <button
                    className="btn small"
                    type="button"
                    onClick={downloadCompareCsv}
                    disabled={cmp.state === 'loading'}
                    title={L.cmpCsvTitle}
                  >
                    {L.cmpCsv}
                  </button>
                  </span>
                </div>
                {cmpFlash && <p className="f-toast" style={{ margin: '0 0 8px' }}>{cmpFlash}</p>}
                <div className="cmp-sort" role="group" aria-label={L.cmpSortAria}>
                  <button type="button" className="chip" aria-pressed={cmpSort === 'sum'} onClick={() => setCmpSort('sum')}>{L.cmpSortSum}</button>
                  <button type="button" className="chip" aria-pressed={cmpSort !== 'sum'} onClick={() => setCmpSort('inv')}>{L.cmpSortReg}</button>
                </div>
                <div className="cmp-scroll" tabIndex={0} role="region" aria-label={L.cmpTableAria}>
                  <table className="cmp">
                    <thead>
                      <tr>
                        <th className="na">{L.cmpThChannel}</th>
                        {cmp.keywords.map((k, i) => (
                          <th key={`${k}-${i}`}>
                            {k}<em>{cmp.results[i] && cmp.results[i].ok ? `${L.cmpThMerged}${cmp.results[i].total}${lang === 'en' ? '' : '건'}` : '—'}</em>
                          </th>
                        ))}
                        <th>{L.cmpThTotal}</th>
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
                              title={`${row.name} · ${cmp.keywords[i]} — ${typeof c.count === 'number' ? `${c.count}${lang === 'en' ? ' records' : '건'}` : L.noRecordsShort}`}
                            >
                              {typeof c.count === 'number' ? c.count.toLocaleString(lang === 'en' ? 'en-US' : 'ko-KR') : '—'}
                            </td>
                          ))}
                          <td className="sum">{row.responded ? row.sum.toLocaleString(lang === 'en' ? 'en-US' : 'ko-KR') : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td className="na">{L.cmpFoot}</td>
                        {cmpMatrix.totals.map((t, i) => <td key={i}>{t == null ? '—' : t.toLocaleString(lang === 'en' ? 'en-US' : 'ko-KR')}</td>)}
                        <td>{cmpMatrix.totals.every((t) => t == null) ? '—' : cmpMatrix.totals.reduce((a, t) => a + (t || 0), 0).toLocaleString(lang === 'en' ? 'en-US' : 'ko-KR')}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <div className="cmp-legend">
                  <span><i style={{ background: 'var(--green)' }} />{L.cmpLegendHit}</span>
                  <span><i style={{ background: 'var(--amber)' }} />{L.cmpLegendZero}</span>
                  <span><i style={{ background: '#b0a696' }} />{L.cmpLegendNone}</span>
                </div>
                <p className="cmp-note">
                  {L.cmpNoteA}<b>{L.cmpNoteB}</b>{L.cmpNoteC}<b>{L.cmpNoteD}</b>{L.cmpNoteE}
                </p>
                {cmp.results.some((r) => r && r.ok && (r.records || []).length < r.total) && (
                  <p className="s-zero">
                    {L.cmpCut}{cmp.results.map((r, i) => (r && r.ok && (r.records || []).length < r.total
                      ? (lang === 'en' ? `‘${cmp.keywords[i]}’ ${r.records.length} of ${r.total} merged` : `‘${cmp.keywords[i]}’ 병합 ${r.total}건 중 ${r.records.length}건`) : null)).filter(Boolean).join(' · ')}{L.cmpCutTail}
                    <b>{L.cmpCutTail2}</b>{L.cmpCutTail3}
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        <section className="block" id="channels">
          <h2 className="sec">{L.chH2}</h2>
          {lang === 'en' ? <p className="sec-sub">{L.chSubEn}</p> : (
          <p className="sec-sub">
            같은 기관의 다른 창구도 따로 셉니다(예: 국가기록원 검색·개방데이터·판결문, 국립중앙도서관 소장·신문). 채널별 <b>대표 질의</b>와 <b>서버 키 설정 여부</b>를 함께 표시합니다 — 키 미설정은 0건이 아니라 &lsquo;조회 불가&rsquo;입니다.
            카드의 <b>선택</b>으로 원하는 채널만 담아 위 통합검색에서 그 채널만 조회하거나, <b>검색 조건 링크</b>로 같은 조건을 그대로 건네세요.
          </p>
          )}
          <div className="filters">
            <div className="f-row">
              <input
                className="f-q"
                type="search"
                value={filter.q}
                onChange={(e) => setFilter((f) => ({ ...f, q: e.target.value }))}
                placeholder={L.filterPlaceholder}
                aria-label={L.filterAria}
              />
              <div className="f-actions">
                <button type="button" className="btn" onClick={() => exportRows('json')} disabled={!shown.length} title={L.exportJsonTitle}>{L.exportJson}</button>
                <button type="button" className="btn" onClick={() => exportRows('csv')} disabled={!shown.length} title={L.exportCsvTitle}>{L.exportCsv}</button>
              </div>
            </div>
            <div className="f-row" role="group" aria-label={L.filterStatusAria}>
              <span className="f-lab">{L.filterStatus}</span>
              {STATUS_FILTERS.map((o) => (
                <button key={o.id} type="button" className="chip" aria-pressed={filter.status === o.id} onClick={() => setFilter((f) => ({ ...f, status: o.id }))}>
                  {L[o.key]} <b>{statusCount[o.id]}</b>
                </button>
              ))}
            </div>
            <div className="f-row" role="group" aria-label={L.filterRegionAria}>
              <span className="f-lab">{L.filterRegion}</span>
              {REGION_FILTERS.map((o) => (
                <button key={o.id} type="button" className="chip" aria-pressed={filter.region === o.id} onClick={() => setFilter((f) => ({ ...f, region: o.id }))}>
                  {(o.key ? L[o.key] : kindLabel(lang, o.id))} <b>{regionCount[o.id]}</b>
                </button>
              ))}
            </div>
            <div className="f-sum" aria-live="polite">
              <span><b>{shown.length}</b>{L.shownA}{totalCh}{L.shownTail}</span>
              {filterOn && <span>{L.filterOn}</span>}
              {filterOn && (
                <button type="button" className="f-reset" onClick={() => setFilter({ status: 'all', region: 'all', q: '' })}>{L.filterReset}</button>
              )}
              {sel.length > 0 && (
                <button
                  type="button"
                  className="chip"
                  onClick={() => runSearch(((sd && sd.query) || sInput || '').trim() || '유관순', 'all', { sources: sel.join(',') })}
                  title={L.searchSelectedTitle}
                >
                  {L.searchSelectedA}{sel.length}{L.searchSelectedB}
                </button>
              )}
              {flash && <span className="f-toast">{flash}</span>}
            </div>
          </div>
          {!inv && <div className="cards">{[0, 1, 2, 3].map((i) => <div className="skel" key={i} />)}</div>}
          {inv && fGroups.length === 0 && (
            <p className="empty">
              {L.noMatch}{totalCh}{L.noMatchTail}
              {filterOn && <button type="button" className="f-reset" style={{ marginLeft: 10 }} onClick={() => setFilter({ status: 'all', region: 'all', q: '' })}>{L.filterReset}</button>}
            </p>
          )}
          {fGroups.map((g) => (
            <div className="grp" key={g.code}>
              <div className="grp-h">
                <span className="flag" aria-hidden="true">{g.code}</span>
                <h3>{lang === 'en' ? (g.en || g.ko) : g.ko}</h3>
                <span className="n">{filterOn ? `${g.channels.length}/${g.count}` : g.count}{L.chansSuffix}</span>
                <span className="kind">{g.kind === 'self' ? statusLabel(lang, 'self') : kindLabel(lang, g.kind)}{g.en && lang !== 'en' ? ` · ${g.en}` : ''}</span>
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
                        {c.keyEnv ? <>{L.keyLabel}<span className={c.keyOn ? 'k' : 'kx'}>{c.keyEnv} {c.keyOn ? '✓' : '✗'}</span></> : <span className="pill">{L.noKey}</span>}
                        {c.gold ? `${L.queryLabel}${c.gold}’` : c.self ? L.alwaysOn : ''}
                        {c.note ? ` · ${c.note}` : ''}
                      </p>
                      {st && st.status !== 'green' && st.message && (
                        <p className={`ch-msg ${st.status === 'red' ? 'warn' : st.status === 'blocked' ? 'block' : ''}`}>{st.message}</p>
                      )}
                      {st && st.status === 'green' && st.count != null && (
                        <p className="ch-msg">{st.count}{L.countResp}{statusLabel(lang, st.status)}</p>
                      )}
                      {!st && c.pipe && (
                        <p className={`ch-msg${c.pipe.status === 'green' ? '' : ' warn'}`}>{c.pipe.label.split('(')[0].trim()} · {c.pipe.detail} · {statusLabel(lang, c.pipe.status)}</p>
                      )}
                      <button
                        type="button"
                        className={`ch-pick${sel.includes(c.key) ? ' on' : ''}`}
                        aria-pressed={sel.includes(c.key)}
                        onClick={() => toggleSel(c.key)}
                        title={lang === 'en'
                          ? (sel.includes(c.key) ? 'Remove this channel from the selection' : 'Add this channel to the selection — search only the selected channels and share the link')
                          : (sel.includes(c.key) ? '이 채널을 선택에서 빼기' : '이 채널을 선택에 담기 — 선택한 채널만 조회하고 링크로 공유합니다')}
                      >
                        {sel.includes(c.key) ? (lang === 'en' ? '✓ Selected' : '✓ 선택됨') : (lang === 'en' ? '＋ Select' : '＋ 선택')}
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </section>

        <section className="block" id="demo">
          <h2 className="sec">{L.demoH2}</h2>
          <p className="sec-sub">
            {L.demoSubA}<code>cross_search(query, sources, format=&apos;csv&apos;)</code>{L.demoSubB}
          </p>
          <div className="demo-tabs">
            {(lang === 'en'
              ? [
                { id: 'independence', no: '01', t: 'Independence movement records', q: '유관순', d: 'Independence Hall newspaper archive · rolls of honour · court records · papers of the day · Korean Newsreel · National Museum of Korean Contemporary History' },
                { id: 'documents', no: '02', t: 'Old documents & royal records', q: '의궤', d: 'Jangseogak · Gyujanggak · Korean Classics DB · Korea Heritage Service portal · Old Documents Archive' },
                { id: 'international', no: '03', t: 'International organisations & the armistice', q: 'Korea armistice', d: 'UN Digital Library · Internet Archive · Wikimedia · NARA · Korean War Archives' },
              ]
              : [
                { id: 'independence', no: '01', t: '독립운동 기록', q: '유관순', d: '독립기념관 신문자료 · 공훈록 · 판결문 · 당대 신문 · 대한뉴스 · 역사박물관' },
                { id: 'documents', no: '02', t: '고문서·왕실 기록', q: '의궤', d: '장서각 · 규장각 · 한국고전종합DB · 국가유산포털 · 고문서자료관' },
                { id: 'international', no: '03', t: '국제기구·정전 기록', q: 'Korea armistice', d: 'UN 디지털도서관 · Internet Archive · Wikimedia · NARA · 6·25 아카이브센터' },
              ]).map((x) => (
              <button className="tab" key={x.id} aria-pressed={activeTheme === x.id} onClick={() => runDemo(x.id)}>
                <span className="t"><span className="no">{x.no}</span>{x.t}</span>
                <span className="q">{L.demoQuery}{x.q}&rsquo;</span>
                <span className="d">{x.d}</span>
              </button>
            ))}
          </div>

          <div className="panel">
            {demo.state === 'loading' && (
              <>
                <div className="panel-h">{L.demoRunning}</div>
                <div className="recs">{[0, 1, 2].map((i) => <div className="skel" key={i} />)}</div>
              </>
            )}
            {demo.state === 'error' && <p className="err">{L.demoErrA}{demo.err}</p>}
            {demo.state === 'done' && demoData && (
              <>
                <div className="panel-h">
                  <b>{lang === 'en' && DEMO_TITLE_EN[demoData.title] ? DEMO_TITLE_EN[demoData.title] : demoData.title}</b> · {L.demoQuery}<b>&lsquo;{demoData.query}&rsquo;</b> · {demoData.sources.length}{lang === 'en' ? ' channels' : '곳'} · {L.qMerged}<b>{demoData.total}{lang === 'en' ? ' records' : '건'}</b>
                  {demoData.elapsedMs ? <> · {(demoData.elapsedMs / 1000).toFixed(1)}{lang === 'en' ? 's' : '초'}</> : null}
                  {demoData.cached ? L.qCached : ''}
                  <button className="btn small" onClick={() => runDemo(activeTheme)}>{L.demoAgain}</button>
                </div>
                <div className="chan-chips">
                  {demoData.channels.map((c) => (
                    <span className={`chan-chip ${c.count ? '' : 'zero'}`} key={c.key} title={nameOf[c.key] || c.key}>
                      {c.key} <b>{c.count == null ? '—' : `${c.count}${lang === 'en' ? '' : '건'}`}</b>
                    </span>
                  ))}
                </div>
                <div className="recs">
                  {demoData.records.map((r, i) => (
                    <article className="rec" key={`${r.node || 'rec'}-${i}`}>
                      <div className="rec-tags">
                        {r.sources.map((s) => <span className="tag" key={s}>{s}</span>)}
                        {r.sources.length > 1 && <span className="tag cross">{L.crossCheck}</span>}
                      </div>
                      <h4>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}</h4>
                      <div className="rec-meta">
                        {r.date ? `${r.date} · ` : ''}{r.partOf || (nameOf[r.sources[0]] || '')}
                        {r.url ? '' : L.demoNoLink}
                      </div>
                    </article>
                  ))}
                </div>
                {demoData.records.length === 0 && <p className="empty">{L.demoEmpty}</p>}
              </>
            )}
            {demo.state === 'idle' && <p className="empty">{L.demoIdle}</p>}
          </div>
        </section>

        <section className="block">
          <h2 className="sec">{L.proofH2}</h2>
          {lang === 'en' ? <p className="sec-sub">{L.proofSubEn}</p> : (
          <p className="sec-sub">
            상태는 <b>골든 질의</b>로 잽니다 — &lsquo;핑이 살아 있나&rsquo;가 아니라 &lsquo;그 기관에서 실제 기록이 나오나&rsquo;를 봅니다.
            그래서 서버 키가 없거나 기관이 개편되면 0건이 아니라 <b>조회 불가·실패</b>로 드러납니다.
            43개 채널의 목록·키 설정·대표 질의는 MCP resource <code>ka://channels</code>와 같은 원본(lib/channels.js)에서 계산하므로, 채널을 추가하면 이 화면도 함께 늘어납니다.
          </p>
          )}
        </section>
      </div>

      <footer>
        <div className="wrap">
          <div>
            <h3>{L.footConnect}</h3>
            <p>{L.footConnectP}</p>
            <div className="snippet">{MCP_URL}</div>
            <button className="copy" onClick={() => copy(MCP_URL)}>{copied ? L.copied : L.copyAddr}</button>
            <p style={{ marginTop: 14 }}>
              <a href={lang === 'en' ? '/help-en.html' : '/help.html'}>{L.footGuides}</a> · <a href={lang === 'en' ? '/help.html' : '/help-en.html'}>{lang === 'en' ? 'Korean guide' : 'English guide'}</a> · <a href="/ingitda.html">{L.footQuick}</a> · <a href="https://github.com/changgi/korea-archive-mcp">GitHub</a>
            </p>
            <p style={{ marginTop: 6 }}>
              <a href="https://archive-tools-web.archives.ai.kr/presentation/studio.html?tour=1">archive-tools</a> · <a href="https://archive-bm-tools-web.archives.ai.kr/promo/">archive-bm-tools</a> · <a href="https://changgi.archives.ai.kr/architecture.html">{lang === 'en' ? 'Architecture' : '구조도'}</a> · <a href="https://changgi.archives.ai.kr/hub/">{lang === 'en' ? '218-work hub' : '218점 허브'}</a>
            </p>
          </div>
          <div>
            <h3>{L.footPrinciples}</h3>
            <p className="fine">{L.footPrinciplesP}</p>
            <p className="fine">Methodology: Song, Chang-Gi (2026), National Archives of Korea · MIT</p>
            <p className="fine">{lang === 'en' ? `© 2026 Song, Chang-Gi · KOREA ARCHIVE MCP v2.38 · data from 43 holding institutions · last updated ${footDate}` : `© 2026 송창기 (Song, Chang-Gi) · KOREA ARCHIVE MCP v2.38 · 데이터 출처: 43개 소장기관 원문 · 최종 갱신 ${footDate}`}</p>
          </div>
        </div>
      </footer>

      {/* 🧺 연구 바구니 — 하단 플로팅 바(담긴 건수 · 전체 해제 · 비우기) */}
      {basket.length > 0 && (
        <>
          <div className="bk-spacer" aria-hidden="true" />
          <div className="bk-float" role="region" aria-label={L.basketTitle}>
            <div className="wrap">
              <span className="cnt">
                {lang === 'en' ? 'Basket' : '바구니'} <b>{basket.length}</b>{lang === 'en' ? '' : '건'} <em>{L.basketBarA}{bStats.queries.length}{L.basketBarB}{bStats.insts.length}{L.basketBarC}</em>
              </span>
              {basketFlash && <span className="toast" role="status">{basketFlash}</span>}
              <div className="acts">
                <button type="button" className="b1" onClick={() => setBasketOpen(true)}>{L.basketBarOpen}</button>
                <button
                  type="button"
                  onClick={deselectView}
                  disabled={!viewPicked}
                  title={L.basketBarClearTitle}
                >
                  {L.basketBarClear}
                </button>
                <button type="button" onClick={clearBasket} title={L.basketEmptyTitle}>{L.basketEmpty}</button>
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
          aria-label={L.basketTitle}
          onClick={(e) => { if (e.target === e.currentTarget) setBasketOpen(false); }}
        >
          <aside className="bk-panel">
            <div className="bk-head">
              <h3>{L.basketTitle}</h3>
              <span className="n">{basket.length}{lang === 'en' ? '' : '건'}</span>
              <button className="bk-x" type="button" onClick={() => setBasketOpen(false)} aria-label={L.basketClose}>✕</button>
            </div>
            <div className="bk-body">
              <p className="bk-note">
                {L.basketNoteA}<b>{L.basketNoteB}</b>{L.basketNoteC}<b>{L.basketNoteD}</b>{L.basketNoteE}
              </p>
              {basket.length === 0 && (
                <p className="bk-empty">
                  {L.basketNoneA}<b>{L.basketNoneB}</b>{L.basketNoneC}<b>{L.basketNoneD}</b>{L.basketNoneE}
                </p>
              )}
              {basketGroups.map((g) => (
                <section className="bk-grp" key={g.q} aria-label={`${L.qLabel} ${g.q} — ${g.rows.length}${lang === 'en' ? ' records' : '건'}`}>
                  <div className="bk-grp-h">
                    <b>&lsquo;{g.q}&rsquo;</b>
                    <span className="n">{g.rows.length}{lang === 'en' ? '' : '건'}</span>
                  </div>
                  {g.rows.map(({ it, no }) => {
                    const url = /^https?:\/\//i.test(String(it.url || '')) ? it.url : '';
                    return (
                      <div className="bk-item" key={it.key}>
                        <span className="no">{no}</span>
                        <div className="bd">
                          <h4>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{it.title || L.untitled}</a> : (it.title || L.untitled)}</h4>
                          <p className="mt">{[it.date || L.dateUnknown, it.inst || (it.sources || [])[0] || '', it.id ? `${it.id}` : ''].filter(Boolean).join(' · ')}</p>
                          <div className="tags">
                            {(it.sources || []).map((s) => <span className="tag" key={s} title={nameOf[s] || s}>{s}</span>)}
                            {(it.sources || []).length > 1 && <span className="tag cross">{L.crossCheck}</span>}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="bk-rm"
                          onClick={() => setBasket((b) => removeFromBasket(b, it.key))}
                          aria-label={`${L.basketRemove} — ${it.title || L.untitled}`}
                        >
                          {L.basketRemove}
                        </button>
                      </div>
                    );
                  })}
                </section>
              ))}
            </div>
            <div className="bk-foot">
              {/* 📌 내보내기 머리 정보 — .doc 공문서에 그대로 적히는 값(제목·소속 기관명·작성자) */}
              <div className="bk-meta" role="group" aria-label={L.basketDocTitle}>
                <label className="bk-f wide">
                  <span>{L.basketDocTitle}</span>
                  <input type="text" value={bMeta.title} maxLength={120} placeholder={BASKET_DOC_TITLE}
                    onChange={(e) => setBMeta((m) => ({ ...m, title: e.target.value }))} />
                </label>
                <label className="bk-f">
                  <span>{L.basketDocOrg}</span>
                  <input type="text" value={bMeta.org} maxLength={60} placeholder={L.basketDocOrgPh}
                    onChange={(e) => setBMeta((m) => ({ ...m, org: e.target.value }))} />
                </label>
                <label className="bk-f">
                  <span>{L.basketDocAuthor}<em>{L.basketDocAuthorOpt}</em></span>
                  <input type="text" value={bMeta.author} maxLength={40} placeholder={L.basketDocAuthorPh}
                    onChange={(e) => setBMeta((m) => ({ ...m, author: e.target.value }))} />
                </label>
                <p className="bk-fine wide">{L.basketMetaNoteA}<b>{L.basketMetaNoteB}</b>{L.basketMetaNoteC}</p>
              </div>
              <div className="bk-exp" role="group" aria-label={L.expGroup}>
                <button className="btn primary" type="button" onClick={downloadBasketDoc} disabled={!basket.length} title={L.basketDocTitleBtn}>{L.basketDoc}</button>
                <button className="btn" type="button" onClick={downloadBasketBib} disabled={!basket.length} title={L.basketBibTitle}>{L.basketBib}</button>
                <button className="btn" type="button" onClick={downloadBasketRis} disabled={!basket.length} title={L.basketRisTitle}>{L.basketRis}</button>
              </div>
              <div className="bk-foot-2">
                <span className="bk-fine">{L.basketFoot}</span>
                <button className="bk-clear" type="button" onClick={clearBasket} disabled={!basket.length}>{L.basketEmpty}</button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
