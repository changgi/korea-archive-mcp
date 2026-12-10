import { inventory } from '../../lib/channels.js';
import AgentScript from './AgentScript.jsx';

export const metadata = {
  title: '기록관에 묻다 — Open Agentic Web · KOREA ARCHIVE',
  description: 'Open Agentic Web(MVP 0.3) 규격을 따른 공개 기록관 사이트. 43개 기록관(8개국)을 한 문장으로 검색하고, 방문자 브라우저에서 방문자 키로 도는 에이전트 네트워크가 인용과 함께 답합니다.',
  alternates: { canonical: '/agentic-web', languages: { ko: '/agentic-web', en: '/agentic-web?lang=en', 'x-default': '/agentic-web' } },
  openGraph: {
    type: 'website',
    url: '/agentic-web',
    siteName: '송창기 · ARCHIVE',
    locale: 'ko_KR',
    title: '기록관에 묻다 — Open Agentic Web · KOREA ARCHIVE',
    description: 'Open Agentic Web(MVP 0.3) 규격을 따른 공개 기록관 사이트 — 43개 기록관을 한 문장으로 검색하고, 방문자 브라우저에서 방문자 키로 도는 에이전트가 인용과 함께 답합니다.',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'KOREA ARCHIVE — Open Agentic Web' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: '기록관에 묻다 — Open Agentic Web',
    description: '43개 기록관 · 방문자 키로 도는 에이전트 · 인용과 함께 답합니다',
    images: ['/og.png'],
  },
};

const css = `
:root{
  --ink:#1a1611; --ink2:#3d352b; --sub:#6f6557; --paper:#f6f1e6; --paper2:#efe7d8; --card:#fffdf8;
  --line:#e2d9c7; --line2:#cfc3ab; --crimson:#8a3033; --crimson-d:#6d2427; --gold:#b8892f; --gold-l:#e8b45a;
  --serif:Georgia,'Times New Roman',serif;
  --sans:'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',system-ui,sans-serif;
  --ease:cubic-bezier(.2,.8,.2,1); --dur:180ms;
  --radius:3px; --radius-sm:2px;
  --shadow-1:0 1px 2px rgba(26,22,17,.06),0 1px 3px rgba(26,22,17,.08);
  --shadow-2:0 12px 30px rgba(26,22,17,.10);
}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
.page{font-family:var(--sans);background-color:var(--paper);color:var(--ink);min-height:100vh;line-height:1.7;word-break:keep-all;overflow-wrap:anywhere}
.page,.page *{touch-action:manipulation}
.wrap{max-width:1120px;margin:0 auto;padding:0 24px}

.top{position:sticky;top:0;z-index:30;background:var(--paper);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;gap:14px;min-height:60px;flex-wrap:wrap}
.brand{display:inline-flex;align-items:center;gap:10px;min-height:44px;text-decoration:none;color:var(--ink);font-weight:800;white-space:nowrap}
.brand .seal{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:2px;background:var(--crimson);color:#f7eeda;font-family:var(--serif);font-size:15px;font-weight:700}
.brand em{font-style:normal;font-weight:600;color:var(--sub);font-size:13px;letter-spacing:.04em}
.top nav{margin-left:auto;display:flex;flex-wrap:wrap;gap:2px}
.top nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 12px;border-radius:8px;text-decoration:none;color:var(--ink2);font-size:14px;font-weight:700;transition:background var(--dur) var(--ease),color var(--dur) var(--ease)}
.top nav a:hover{background:#efe7d6;color:var(--crimson)}
.top nav a[aria-current="page"]{color:var(--crimson);background:#efe7d6}

.hero{position:relative;overflow:hidden;background:radial-gradient(1200px 430px at 78% -10%,#3a2a22 0%,#171412 55%,#12100e 100%);color:#efe6d6;padding:clamp(48px,7vw,76px) 0 clamp(38px,5vw,54px)}
.hero::after{content:'';position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:38px 38px;pointer-events:none}
.hero .wrap{position:relative;z-index:2}
.kick{display:flex;align-items:center;gap:10px;margin:0;font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#cdbb9b;font-weight:800}
.kick .dot{width:8px;height:8px;border-radius:50%;background:#5fd08a;box-shadow:0 0 0 4px rgba(95,208,138,.16)}
h1{margin:14px 0 12px;font-size:clamp(1.95rem,4.6vw,2.9rem);line-height:1.2;letter-spacing:-.02em;font-weight:800;text-wrap:balance}
.gold{color:var(--gold-l)}
.lede{margin:0;max-width:720px;font-size:17px;line-height:1.78;color:#d8cdba}
.lede b{color:#f4e7c8}
.cta{display:flex;flex-wrap:wrap;gap:10px;margin-top:24px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 20px;border-radius:10px;text-decoration:none;font-weight:800;font-size:15px;transition:transform var(--dur) var(--ease),background var(--dur) var(--ease)}
.btn.primary{background:var(--crimson);color:#fff;box-shadow:0 6px 18px rgba(138,48,51,.28)}
.btn.primary:hover{background:var(--crimson-d);transform:translateY(-1px)}
.btn.ghost{background:rgba(255,253,247,.06);color:#f2e9d8;border:1px solid #5a4a3a}
.btn.ghost:hover{background:rgba(255,253,247,.12);transform:translateY(-1px)}
.proof{display:flex;flex-wrap:wrap;gap:10px;margin:22px 0 0;padding:0;list-style:none}
.proof li{display:inline-flex;align-items:baseline;gap:6px;background:rgba(255,253,247,.07);border:1px solid #4c4033;border-radius:999px;padding:6px 14px;font-size:13px;color:#d8cdba}
.proof b{color:var(--gold-l);font-size:15px}

section{padding:clamp(40px,5.4vw,62px) 0}
section+section{border-top:1px solid var(--line)}
section.tint{background:rgba(239,231,216,.55)}
h2{margin:0 0 12px;font-size:clamp(1.3rem,2.3vw,1.6rem);line-height:1.35;font-weight:800;letter-spacing:-.01em;text-wrap:balance}
h3{margin:0 0 6px;font-size:1.02rem;line-height:1.45;font-weight:800}
p{margin:0 0 12px;font-size:16px;line-height:1.75}
.lead{color:var(--ink2);max-width:76ch}
.fine{font-size:15px;line-height:1.72;color:var(--sub)}
code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:13.5px}

.note{display:flex;gap:10px;align-items:flex-start;margin:0 0 14px;padding:12px 14px;border-radius:10px;background:#fff6e3;border:1px solid #ecd9a8;font-size:15px;color:#5a4413}
.note b{color:#6d2427}
.status{margin:0 0 10px;font-size:15px;color:var(--sub)}
.status[role="status"]{min-height:22px}

.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:16px}
.cell{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:18px;box-shadow:var(--shadow-1)}
.cell h3{display:flex;align-items:center;gap:8px}
.cell .tag{display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:26px;padding:0 7px;border-radius:7px;background:var(--crimson);color:#fff;font-size:12px;font-weight:800}
.cell p{font-size:15.5px;line-height:1.72;color:var(--ink2);margin:6px 0 0}

.agents{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px}
.agent{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:18px;box-shadow:var(--shadow-1)}
.agent .role{font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#8a6218}
.agent h3{margin:6px 0 4px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:16px}
.agent p{font-size:15.5px;color:var(--ink2);margin:0}
.arrow{display:flex;align-items:center;justify-content:center;font-family:var(--serif);color:var(--crimson);font-size:22px}

table{width:100%;border-collapse:collapse;margin:14px 0 4px;font-size:15px}
caption{text-align:left;font-size:13px;color:var(--sub);padding-bottom:6px}
th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:top}
th{background:var(--paper2);font-size:13px;letter-spacing:.02em;white-space:nowrap}
td code{color:#6d2427}
.tick{color:#2f5c3a;font-weight:800}
.effect{display:inline-block;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:800;border:1px solid}
.effect.read{color:#2f5c3a;border-color:#a9c9b1;background:#eef6f0}
.effect.write{color:#7a4a08;border-color:#e3c48d;background:#fdf3e1}

.files{list-style:none;margin:16px 0 0;padding:0;display:grid;gap:8px}
.files li{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1.6fr);gap:10px;padding:4px 12px;background:var(--card);border:1px solid var(--line);border-radius:var(--radius-sm);font-size:15px}
.files a{display:flex;align-items:center;min-height:44px;color:var(--crimson);font-weight:700;text-decoration:none}
.files a:hover{text-decoration:underline;text-underline-offset:3px}
.files .what{color:var(--ink2)}

.groups{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin-top:16px}
.group{background:var(--card);border:1px solid var(--line);border-radius:var(--radius-sm);padding:14px 16px}
.group h3{font-size:15.5px;margin-bottom:2px}
.group .code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10.5px;font-weight:700;letter-spacing:.14em;color:var(--sub);border:1px solid var(--line2);border-radius:2px;padding:2px 5px;margin-right:4px}
.group .count{font-size:12.5px;color:var(--sub)}
.group p{margin:6px 0 0;font-size:15px;color:var(--ink2);line-height:1.65}

.site-foot{padding:clamp(36px,4.5vw,52px) 0 clamp(26px,4vw,36px);background:var(--paper2);border-top:1px solid var(--line)}
.foot-grid{display:grid;grid-template-columns:1.15fr .85fr 1.4fr;gap:32px}
.foot-grid strong{display:block;font-size:15px;color:var(--ink);margin-bottom:6px}
.foot-grid p{margin:0 0 6px;font-size:15px;line-height:1.75;color:var(--sub)}
.foot-links{display:flex;flex-direction:column}
.foot-links a{display:flex;align-items:center;min-height:44px;color:var(--ink2);text-decoration:none;font-size:14px;font-weight:600}
.foot-links a:hover{color:var(--crimson);text-decoration:underline;text-underline-offset:3px}

a:focus-visible,button:focus-visible,select:focus-visible,input:focus-visible,[tabindex]:focus-visible{outline:3px solid var(--crimson);outline-offset:2px;border-radius:6px}

@media (max-width:960px){
  .grid3{grid-template-columns:1fr 1fr}
  .agents{grid-template-columns:1fr}
  .arrow{display:none}
  .groups{grid-template-columns:1fr}
  .foot-grid{grid-template-columns:1fr;gap:22px}
}
@media (max-width:720px){
  .wrap{padding:0 18px}
  .grid3{grid-template-columns:1fr}
  .files li{grid-template-columns:1fr}
  .btn{width:100%}
  .proof li{flex:1 1 auto;justify-content:center}
  th,td{padding:8px 8px}
}
@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
}
`;

const AGENTIC_TOOLS = [
  { name: 'get_archive_state', effect: 'read', what: '43개 채널·프리셋·오늘 날짜·MCP 브리지 주소. 검색 전에 한 번.' },
  { name: 'search_records', effect: 'read', what: '한 문장으로 43개 채널 실검색. 제목·연대·소장기관·식별번호·원문 링크·KCI 각주. 응답 없음 채널을 0건과 구분해 돌려줍니다.' },
  { name: 'show_results', effect: 'write', what: '같은 검색 결과를 이 페이지 결과판에 올립니다(방문자가 보도록). 다음 검색으로 되돌릴 수 있습니다.' },
  { name: 'add_to_basket', effect: 'write', what: '최근 결과의 한 건을 연구 바구니에 담습니다. 페이지에서 바로 뺄 수 있습니다.' },
  { name: 'check_reuse_rights', effect: 'read', what: '기록 한 건의 재이용 권리 초판(A/B 게재 가능 · C 허락 필요 · D 미상). MCP 도구 judge_rights가 판정합니다.' },
];

const SPEC_ROWS = [
  ['공개 JSON 네트워크 정의', '/agent-manifest.json · /archive_agent.network.json (빌드가 HOCON에서 생성)'],
  ['브라우저 런타임', '서버 에이전트 코드 0 — /runtime/이 방문자 브라우저에서 그래프를 실행'],
  ['사용자 인터페이스', '이 페이지의 대화 상자 + 직접 검색 패널(어시스턴트가 없어도 동작)'],
  ['LLM·키 직접 설정 (BYOK)', 'AI 모델 설정 — 제공자·모델·키를 방문자가 고름, 사이트는 비용을 내지 않음'],
  ['다른 사이트를 URL로 호출', '이름 대신 네트워크 URL(/archive_agent) — links.json·.well-known/·bridge/ 공개'],
  ['MCP·WebMCP 도구 호출', '/api/agentic/mcp (JSON-RPC 2.0, CORS) + 브라우저 WebMCP에 도구 5개 등록'],
  ['표준 웹 기술만', 'HTML·CSS·JS·JSON, HTTPS, CORS — 정적 호스팅(Vercel) 위에서 동작'],
];

const FILES = [
  ['/agent-manifest.json', '네트워크 이름·front agent·네트워크 정의 위치·라우터·피어 정책'],
  ['/archive_agent.network.json', '해석이 끝난 Neuro SAN 네트워크(HOCON → JSON). 브라우저가 이것을 읽습니다.'],
  ['/archive_agent.hocon', '사람이 읽는 원본. 빌드 스크립트가 위 JSON을 만듭니다.'],
  ['/links.json', '이름 있는 피어 참조의 기본 바인딩(이 배포는 피어 없음 — 빈 지도)'],
  ['/agent-mcp.json', 'MCP 브리지 발견 정보(프로토콜·엔드포인트·공유 도구 10종)'],
  ['/.well-known/nsdeploy.json', '발견용 링크 메타데이터(내보내는 네트워크·별칭)'],
  ['/.well-known/nsdeploy-agent.json', '발견용 에이전트 MCP 메타데이터'],
  ['/bridge/action-bridge.html', '다른 에이전트 사이트가 이 사이트의 읽기 기능을 부르는 다리(숨은 프레임)'],
  ['/api/agentic/mcp', '브라우저가 바로 말하는 MCP 엔드포인트(공개 읽기 도구 10종)'],
  ['/runtime/index.js', '에이전트 네트워크를 실행하는 브라우저 런타임(수정 없이 그대로)'],
];

export default function AgenticWeb() {
  const inv = inventory();
  return (
    <main className="page">
      <link rel="stylesheet" href="/agentic-assistant.css" />
      <style>{css}</style>

      <header className="top">
        <div className="wrap">
          <a className="brand" href="/"><span className="seal">K</span>KOREA ARCHIVE<em>통합검색</em></a>
          <nav aria-label="주요 메뉴">
            <a href="/channels">채널 현황</a>
            <a href="/agentic-web" aria-current="page">에이전트 웹</a>
            <a href="/help.html">사용 안내</a>
            <a href="https://github.com/changgi/korea-archive-mcp">GitHub</a>
          </nav>
        </div>
      </header>

      <section className="hero">
        <div className="wrap">
          <p className="kick"><span className="dot" aria-hidden="true" />Open Agentic Web · MVP 0.3 · 43개 기록관 · 8개국</p>
          <h1>기록관을, <span className="gold">에이전트가 묻는 곳</span>으로</h1>
          <p className="lede">
            이 사이트는 <b>Open Agentic Web</b> 규격을 따릅니다. 방문자 — 또는 다른 사이트의 에이전트 — 가
            한국 기록에 대해 물으면, 에이전트 네트워크가 <b>방문자의 브라우저에서, 방문자의 모델과 키로</b> 돌며
            소장기관·생산연대·원문 링크가 붙은 답을 돌려줍니다. 근거가 없으면 지어내지 않고 없다고 말합니다.
          </p>
          <div className="cta">
            <a className="btn primary" href="#assistant">기록관에 물어보기</a>
            <a className="btn ghost" href="#spec">공개 규격 파일 보기</a>
            <a className="btn ghost" href="/channels">43개 채널 현황</a>
          </div>
          <ul className="proof">
            <li><b>43</b>개 기록관</li>
            <li><b>2</b>개 에이전트</li>
            <li><b>5</b>개 사이트 도구</li>
            <li><b>10</b>개 MCP 도구</li>
            <li><b>0</b> 서버 키 저장</li>
          </ul>
        </div>
      </section>

      <section id="assistant">
        <div className="wrap">
          <h2>기록관에 물어보기</h2>
          <p className="lead">
            아래 대화 상자는 이 사이트의 에이전트 네트워크(<code>archive_agent</code>)입니다. 검색은 실제 43개 기관에
            나가고, 답은 그 응답에서만 나옵니다. 느린 기관은 20초까지 걸리며, 응답하지 못한 기관은 <b>0건이 아니라
            “응답 없음”</b>으로 함께 보고합니다.
          </p>
          <p className="note">
            <span aria-hidden="true">BYOK</span>
            <span><b>키는 방문자의 것입니다.</b> 오른쪽 위 “AI 모델 설정”에서 제공자·모델·키를 넣으면 대화가 시작됩니다.
            키는 이 브라우저에만 저장되고 모델 제공자에게만 전송됩니다 — 이 사이트의 서버는 키를 받지도, 저장하지도 않습니다.</span>
          </p>
          <p id="assistant-status" className="status" role="status">어시스턴트를 불러오는 중입니다. 이 문구가 그대로 남으면 어시스턴트를 불러오지 못한 것이며, 아래 직접 검색은 그대로 쓸 수 있습니다.</p>
          <div id="agent-app">
            <div data-ns-slot="header"></div>
            <div className="assistant-panels">
              <div data-ns-slot="chat"></div>
              <div data-ns-slot="agents"></div>
            </div>
            <div data-ns-slot="settings"></div>
          </div>
        </div>
      </section>

      <section id="search" className="tint">
        <div className="wrap">
          <h2>직접 찾아보기</h2>
          <p className="lead">어시스턴트 없이도 같은 검색을 쓸 수 있습니다. 에이전트가 쓰는 것과 <b>같은 API·같은 규칙</b>입니다(브라우저가 <code>/api/agentic/search</code>를 부릅니다).</p>

          <form id="ka-search-form" className="ka-search" aria-label="43개 채널 통합검색">
            <div className="ka-wide">
              <label htmlFor="ka-q">검색어</label>
              <input id="ka-q" name="q" type="search" maxLength="80" placeholder="예: 유관순, 장진호, 의궤, 1907년 의병" autoComplete="off" enterKeyHint="search" />
            </div>
            <div>
              <label htmlFor="ka-scope">범위</label>
              <select id="ka-scope" name="scope" defaultValue="">
                <option value="">전체 43채널</option>
                <option value="kr">국내 기록관</option>
                <option value="intl">국외·국제기구</option>
              </select>
            </div>
            <div>
              <label htmlFor="ka-preset">연구 프리셋</label>
              <select id="ka-preset" name="preset" defaultValue="">
                <option value="">선택 안 함</option>
                {inv.presets.map((preset) => (
                  <option key={preset.id} value={preset.id}>{preset.label} ({preset.count})</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ka-submit">&nbsp;</label>
              <button id="ka-submit" type="submit">43개 채널에서 찾기</button>
            </div>
          </form>

          <p id="ka-result-note" className="ka-note" role="status">검색어를 넣고 눌러 주세요. 결과는 실제 기관 응답에서만 그립니다.</p>

          <div className="ka-columns">
            <div className="ka-col" id="ka-results-panel">
              <h3>검색 결과</h3>
              <ol id="ka-results" className="ka-list">
                <li className="ka-empty">아직 결과가 없습니다.</li>
              </ol>
            </div>
            <div className="ka-col">
              <h3>연구 바구니 <span className="ka-pill" id="ka-basket-count">0</span></h3>
              <div className="ka-basket-actions" id="ka-basket-actions" hidden>
                <button type="button" className="ka-mini" id="ka-basket-clear">모두 비우기</button>
              </div>
              <ul id="ka-basket" className="ka-list">
                <li className="ka-empty">아직 담은 기록이 없습니다.</li>
              </ul>
              <p className="ka-source">바구니는 이 브라우저(localStorage)에만 남습니다. 서버 저장 없음.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="agents">
        <div className="wrap">
          <h2>에이전트 네트워크 — <code>archive_agent</code></h2>
          <p className="lead">네트워크는 코드가 아니라 <b>HOCON 데이터</b>로 적습니다. 두 에이전트가 각자 다른 일을 맡고, 지시문도 네트워크 파일 안에 공개되어 있습니다.</p>
          <div className="agents">
            <article className="agent">
              <span className="role">Front agent</span>
              <h3>librarian</h3>
              <p>방문자의 질문을 43개 채널 실검색으로 옮기고, 돌아온 기록을 소장기관·연대·원문 링크·KCI 각주와 함께 정리합니다. 응답하지 않은 기관을 0건과 구분해 보고합니다.</p>
            </article>
            <article className="agent">
              <span className="role">Specialist · separate workflow</span>
              <h3>registrar</h3>
              <p>“이 기록 게재해도 되나요?”에 답합니다. 사이트의 MCP 도구 <code>judge_rights</code>를 불러 A/B(게재 가능)·C(허락 필요)·D(미상) 등급과 근거를 돌려주고, 최종 판단은 방문자에게 남깁니다.</p>
            </article>
          </div>

          <h3 style={{ marginTop: 26 }}>사이트가 등록한 도구 — <code>website_*</code></h3>
          <p className="fine">페이지의 버튼과 에이전트가 <b>같은 함수</b>를 부릅니다. 이 다섯 개가 모델에게 도구로 보입니다.</p>
          <table>
            <caption>읽기는 페이지를 바꾸지 않고, 쓰기는 방문자가 화면에서 되돌릴 수 있습니다. 되돌릴 수 없는 동작은 없습니다 — 이 사이트에는 계정·주문·예약이 없습니다.</caption>
            <thead>
              <tr><th scope="col">도구</th><th scope="col">효과</th><th scope="col">하는 일</th></tr>
            </thead>
            <tbody>
              {AGENTIC_TOOLS.map((tool) => (
                <tr key={tool.name}>
                  <td><code>website_{tool.name}</code></td>
                  <td><span className={`effect ${tool.effect}`}>{tool.effect}</span></td>
                  <td>{tool.what}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="fine" style={{ marginTop: 14 }}>
            네트워크 URL: <code>https://korea-archive-mcp.vercel.app/archive_agent</code> — 다른 에이전트 사이트는 이 주소의
            <code>agent-manifest.json</code>을 읽어 같은 네트워크를 <b>자기 방문자의 브라우저</b>에서 실행합니다. 그때 이 사이트의
            도구는 <code>bridge/</code>가 공유한 읽기 2종(등록부·검색)만 넘어가고, 방문자의 바구니·화면 상태는 넘어가지 않습니다.
          </p>
        </div>
      </section>

      <section id="spec" className="tint">
        <div className="wrap">
          <h2>공개하는 파일</h2>
          <p className="lead">규격이 요구하는 것은 서버 API가 아니라 <b>공개 파일</b>입니다. 아래 주소는 모두 CORS로 열려 있어 다른 출처의 브라우저도 읽습니다.</p>
          <ul className="files">
            {FILES.map(([href, what]) => (
              <li key={href}>
                <a href={href}>{href}</a>
                <span className="what">{what}</span>
              </li>
            ))}
          </ul>
          <p className="fine" style={{ marginTop: 12 }}>
            MCP 브리지 이름: <code>korea-archive-mcp-bridge</code> · 프로토콜 <code>2025-06-18</code> ·
            <code>initialize → tools/list → tools/call</code>을 그대로 말합니다. 도구 스키마는 사이트의 MCP 서버에서 실시간으로 받아 옵니다(복제 없음).
          </p>
        </div>
      </section>

      <section id="compliance">
        <div className="wrap">
          <h2>규격 준수</h2>
          <p className="lead">Worldwide Agentic Web MVP 0.3(Cognizant AI Lab, 2026-11-18)의 최소 요구를 어떤 파일로 채우는지 적어 둡니다.</p>
          <table>
            <caption>7개 항목 전부 이 배포에서 확인할 수 있습니다.</caption>
            <thead>
              <tr><th scope="col">요구</th><th scope="col">이 사이트에서</th></tr>
            </thead>
            <tbody>
              {SPEC_ROWS.map(([need, how]) => (
                <tr key={need}>
                  <td>{need}</td>
                  <td><span className="tick" aria-label="이 배포에서 충족">✓ </span>{how}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="fine" style={{ marginTop: 12 }}>
            한계도 적어 둡니다: 이 배포는 정적 호스팅이므로 탭이 닫히면 실행이 끝납니다(예약·백그라운드 작업 없음).
            네트워크 파일과 지시문은 공개이며, 다른 사이트에서 실행될 때 그 사이트의 모델·키·한도를 씁니다.
          </p>
        </div>
      </section>

      <section id="privacy" className="tint">
        <div className="wrap">
          <h2>키와 개인정보</h2>
          <div className="grid3">
            <article className="cell">
              <h3><span className="tag">1</span>키는 브라우저에</h3>
              <p>“AI 모델 설정”에서 넣은 키는 이 출처의 <code>localStorage</code>에만 남습니다. 설정에서 <b>Delete setup</b>으로 지우고 탭을 닫으면 흔적이 남지 않습니다.</p>
            </article>
            <article className="cell">
              <h3><span className="tag">2</span>사이트는 비용 0</h3>
              <p>모델 호출은 방문자의 키로 방문자의 브라우저가 직접 합니다. 이 사이트는 대화 내용을 저장하지 않고, 모델 제공자에게 보내는 것도 방문자의 브라우저입니다.</p>
            </article>
            <article className="cell">
              <h3><span className="tag">3</span>보내는 것은 질문뿐</h3>
              <p>에이전트가 기관에 보내는 것은 검색어입니다. 방문자의 이름·이메일·연락처를 다른 사이트로 넘기지 않으며, 이 사이트에는 그런 값을 받는 칸이 없습니다.</p>
            </article>
          </div>
          <p className="fine" style={{ marginTop: 14 }}>
            주의: <code>localhost</code>·<code>127.0.0.1</code>에서는 런타임이 설정을 쿠키에도 복사합니다(같은 호스트의 다른 포트가 읽을 수 있음).
            로컬 점검에는 한도가 낮은 키를 쓰세요. 인터넷에 공개된 이 주소에서는 쿠키를 쓰지 않습니다.
          </p>
        </div>
      </section>

      <section id="channels">
        <div className="wrap">
          <h2>{inv.total}개 기록관 — 한 문장이 찾는 곳</h2>
          <p className="lead">국내 {inv.kr} · 국외·국제기구 {inv.intl} · 자체 {inv.self} — {inv.countries}개국. 에이전트는 이 목록의 채널 키로 범위를 좁힐 수 있습니다.</p>
          <div className="groups">
            {inv.groups.map((group) => (
              <article className="group" key={group.code}>
                <h3><span className="code" aria-hidden="true">{group.code}</span> {group.ko} <span className="count">{group.count}곳</span></h3>
                <p>{group.channels.map((channel) => channel.name).join(' · ')}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <footer className="site-foot">
        <div className="wrap foot-grid">
          <div>
            <strong>KOREA ARCHIVE 통합검색</strong>
            <p>흩어진 한국의 기록을 한 문장으로 찾고, 검증된 산출물로 묶어 드리는 MCP 서버입니다.</p>
            <p>이 페이지는 Open Agentic Web MVP 0.3 규격을 따릅니다.</p>
          </div>
          <div className="foot-links">
            <a href="/">홈</a>
            <a href="/channels">43개 채널 현황</a>
            <a href="/help.html">사용 안내</a>
            <a href="/api/mcp">MCP 서버 (/api/mcp)</a>
            <a href="https://archive-tools-web.archives.ai.kr/presentation/studio.html?tour=1">archive-tools</a>
            <a href="https://archive-bm-tools-web.archives.ai.kr/promo/">archive-bm-tools</a>
            <a href="https://changgi.archives.ai.kr/architecture.html">구조도</a>
            <a href="https://changgi.archives.ai.kr/hub/">218점 허브</a>
            <a href="https://github.com/changgi/korea-archive-mcp">GitHub 저장소</a>
          </div>
          <div>
            <p>출처: 국가기록원·해외 43개 소장기관 원문 · 라이선스: MIT (공공누리 원문은 기관 조건 따름)</p>
            <p>© 2026 송창기 (Song, Chang-Gi) · Open Agentic Web MVP 0.3 · 최종 갱신 2026-12-11</p>
          </div>
        </div>
      </footer>

      <AgentScript />
    </main>
  );
}
