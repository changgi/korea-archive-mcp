'use client';
// 43개 채널 라이브 현황 + 1클릭 대표 질의 체험 — 값은 전부 실측이다.
// · 인벤토리: /api/channels (lib/channels.js 원본, MCP resource ka://channels와 같은 계산)
// · 상태: /api/channels/status → MCP source_profile('health') 실호출(42개 채널 골든 질의)
// · 질의: /api/channels/demo → MCP cross_search(format='csv') 실호출
// 화면에 채널·건수를 굳히지 않는다 — 서버가 주는 값만 그린다.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const SNAP = '/channels-status-snapshot.json'; // 저장소에 커밋된 직전 실측(첫 화면용)
const LS = 'ka-channels-status-v1'; // 이 브라우저가 마지막으로 본 실측 — 다음 방문에 즉시 표시

const STATUS_LABEL = { green: '정상', amber: '연결·0건', red: '조회 실패', blocked: '기관 차단', self: '자체 저장소', none: '미점검' };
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

const css = `
:root{
  --ink:#1a1611; --ink2:#3d352b; --sub:#6f6557; --paper:#f6f1e6; --card:#fffdf8;
  --line:#e2d9c7; --line2:#cfc3ab; --crimson:#8a3033; --crimson-d:#6d2427; --gold:#b8892f; --gold-l:#e8b45a;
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
.hero h1{margin:16px 0 14px;font-size:clamp(29px,4.1vw,50px);line-height:1.22;letter-spacing:-.015em;font-weight:800;color:#fbf6ea}
.hero h1 span{color:var(--gold-l)}
.hero .lede{max-width:760px;margin:0;color:#cdc1ad;line-height:1.8;font-size:15.5px;word-break:keep-all}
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
#channels,#demo{scroll-margin-top:78px}
.live{background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:0 10px 30px rgba(60,45,25,.06);margin-top:-30px;position:relative;z-index:5;padding:20px 22px}
.live-h{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.live-h h2{margin:0;font-size:16px;font-weight:800;letter-spacing:.01em}
.live-h .when{font-size:13px;color:var(--sub)}
.live-h .when b{color:var(--ink)}
.live-h .btn.small{margin-left:auto;padding:9px 14px;font-size:13px;background:var(--crimson);color:#fff}
.live-h .btn.small:hover{background:var(--crimson-d)}
.live-h .btn.small[disabled]{opacity:.55;cursor:progress}
.meter{display:flex;height:12px;border-radius:99px;overflow:hidden;background:#eee6d6;margin:16px 0 12px;border:1px solid var(--line)}
.meter i{display:block;height:100%;transition:width .7s cubic-bezier(.2,.7,.2,1)}
.meter i.green{background:linear-gradient(90deg,#3f9a63,#2f7d4f)}
.meter i.amber{background:linear-gradient(90deg,#d3a13a,#a9771b)}
.meter i.red{background:linear-gradient(90deg,#c85450,#a5322f)}
.meter i.blocked{background:linear-gradient(90deg,#8d7b64,#6b5b4a)}
.meter i.none{background:#ddd2bd}
.tally{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:13px;color:var(--ink2)}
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
p.sec-sub{margin:0 0 20px;color:var(--sub);font-size:14.5px;line-height:1.75;max-width:860px;word-break:keep-all}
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
.ch-name{margin:9px 0 0;font-size:14px;font-weight:700;line-height:1.45;word-break:keep-all;overflow-wrap:anywhere}
.ch-meta{margin:6px 0 0;font-size:11.8px;color:var(--sub);line-height:1.55;word-break:keep-all;overflow-wrap:anywhere}
.ch-meta .k{color:var(--green);font-weight:700}
.ch-meta .kx{color:var(--red);font-weight:700}
.ch-msg{margin:7px 0 0;font-size:11.8px;color:var(--ink2);line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.ch-msg.warn{color:var(--red)} .ch-msg.block{color:var(--blocked)}
.pill{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;border-radius:99px;padding:2px 8px;background:#f1e9d9;color:var(--ink2);white-space:nowrap}

.demo-tabs{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0 14px}
.tab{flex:1 1 260px;text-align:left;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;cursor:pointer;font-family:inherit;color:var(--ink);transition:.18s;min-width:0}
.tab:hover{border-color:var(--line2);transform:translateY(-1px)}
.tab[aria-pressed="true"]{border-color:var(--crimson);background:#fff;box-shadow:0 8px 22px rgba(138,48,51,.10)}
.tab .t{display:flex;align-items:center;gap:8px;font-weight:800;font-size:15px}
.tab .t .no{font-family:var(--serif);font-size:13px;color:var(--gold);font-weight:700}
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
.empty{padding:26px 4px;color:var(--sub);font-size:14px;line-height:1.7}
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
.rt i{display:block;height:100%;min-width:3px;border-radius:99px;background:#c3b8a4;transition:width .6s cubic-bezier(.2,.7,.2,1)}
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
@media (max-width:560px){
  .f-actions{margin-left:0;width:100%}
  .f-actions .btn{flex:1 1 0;justify-content:center}
  .slow-row .nm{flex-basis:34%}
  .slow-row .ms{flex-basis:56px}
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
`;

const KST = (iso) => {
  try {
    return new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  } catch { return iso; }
};
const msTxt = (ms) => (typeof ms === 'number' ? (ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`) : '');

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
  const bootRef = useRef(false);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    let dead = false;
    fetch('/api/channels').then((r) => r.json()).then((d) => { if (!dead && d && d.total) setInv(d); }).catch(() => {});
    fetch(SNAP, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (!dead && d && d.channels) setSnap(d); }).catch(() => {});
    try {
      const raw = window.localStorage.getItem(LS);
      if (raw) { const d = JSON.parse(raw); if (!dead && d && d.ok && d.channels) setLast(d); }
    } catch { /* 저장소를 못 쓰는 브라우저 */ }
    return () => { dead = true; };
  }, []);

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

  useEffect(() => {
    if (bootRef.current) return;
    bootRef.current = true;
    runStatus(false);
    runDemo('independence');
  }, [runStatus, runDemo]);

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

  return (
    <main>
      <style>{css}</style>

      <header className="top">
        <div className="wrap">
          <a className="brand" href="/"><span className="seal">K</span>KOREA ARCHIVE<em>통합검색</em></a>
          <nav>
            <a href="/help.html">사용 안내</a>
            <a href="/help-en.html">English</a>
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
            <a className="btn p" href="#demo">대표 질의 3종 체험 →</a>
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

        <section className="block" id="channels">
          <h2 className="sec">43개 채널 — 기관·국가별</h2>
          <p className="sec-sub">
            같은 기관의 다른 창구도 따로 셉니다(예: 국가기록원 검색·개방데이터·판결문, 국립중앙도서관 소장·신문). 채널별 <b>대표 질의</b>와 <b>서버 키 설정 여부</b>를 함께 표시합니다 — 키 미설정은 0건이 아니라 &lsquo;조회 불가&rsquo;입니다.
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
          </div>
        </div>
      </footer>
    </main>
  );
}
