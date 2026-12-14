import FACT_LABEL_HTML from './fact-label-html.js';

const css = `
:root{
  --ink:#1a1611; --ink2:#3d352b; --sub:#6f6557; --paper:#f6f1e6; --paper2:#efe7d8; --card:#fffdf8;
  --line:#e2d9c7; --line2:#cfc3ab; --crimson:#8a3033; --crimson-d:#6d2427; --gold:#b8892f; --gold-l:#e8b45a;
  --serif:Georgia,'Times New Roman',serif;
  --sans:'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',system-ui,sans-serif;
  --ease:cubic-bezier(.2,.8,.2,1); --dur:180ms;
  --radius:12px; --radius-sm:8px;
  --shadow-1:0 1px 2px rgba(26,22,17,.06),0 1px 3px rgba(26,22,17,.08);
  --shadow-2:0 12px 30px rgba(26,22,17,.10);
}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
.page{
  font-family:var(--sans);background-color:var(--paper);color:var(--ink);
  min-height:100vh;line-height:1.7;word-break:keep-all;overflow-wrap:anywhere;
  background-image:
    radial-gradient(1100px 520px at 8% -6%, rgba(255,255,255,.85), transparent 62%),
    radial-gradient(900px 480px at 100% 0%, rgba(138,90,43,.08), transparent 58%),
    url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2'/><feColorMatrix type='saturate' values='0'/></filter><rect width='160' height='160' filter='url(%23n)' opacity='.05'/></svg>");
}
.wrap{max-width:1080px;margin:0 auto;padding:0 24px}

/* 상단 — 44px 터치, sticky */
.top{position:sticky;top:0;z-index:30;background:var(--paper);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;gap:14px;min-height:60px;flex-wrap:wrap}
.brand{display:inline-flex;align-items:center;gap:10px;min-height:44px;text-decoration:none;color:var(--ink);font-weight:800;letter-spacing:.01em;white-space:nowrap}
.brand .seal{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:7px;background:var(--crimson);color:#f7eeda;font-family:var(--serif);font-size:15px;font-weight:700}
.brand em{font-style:normal;font-weight:600;color:var(--sub);font-size:13px;letter-spacing:.04em}
.top nav{margin-left:auto;display:flex;flex-wrap:wrap;gap:2px}
.top nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 12px;border-radius:8px;text-decoration:none;color:var(--ink2);font-size:14px;font-weight:700;transition:background var(--dur) var(--ease),color var(--dur) var(--ease)}
.top nav a:hover{background:#efe7d6;color:var(--crimson)}

/* 히어로 */
.hero{position:relative;overflow:hidden;background:radial-gradient(1200px 430px at 78% -10%,#3a2a22 0%,#171412 55%,#12100e 100%);color:#efe6d6;padding:clamp(52px,8vw,84px) 0 clamp(40px,6vw,60px)}
.hero::after{content:'';position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:38px 38px;pointer-events:none}
.hero .wrap{position:relative;z-index:2}
.kick{display:flex;align-items:center;gap:10px;margin:0;font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#cdbb9b;font-weight:800}
.kick .dot{width:8px;height:8px;border-radius:50%;background:#5fd08a;box-shadow:0 0 0 4px rgba(95,208,138,.16);animation:pulse 2.6s infinite}
@keyframes pulse{0%,100%{box-shadow:0 0 0 3px rgba(95,208,138,.18)}50%{box-shadow:0 0 0 8px rgba(95,208,138,.04)}}
@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
h1{margin:14px 0 12px;font-size:clamp(2rem,5vw,3.05rem);line-height:1.18;letter-spacing:-.02em;font-weight:800;text-wrap:balance;animation:rise .5s var(--ease) both}
.gold{color:var(--gold-l)}
.lede{margin:0;max-width:660px;font-size:17px;line-height:1.75;color:#d8cdba;animation:rise .5s .08s var(--ease) both}
.lede b{color:#f4e7c8}
.cta{display:flex;flex-wrap:wrap;gap:10px;margin-top:26px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 20px;border-radius:10px;text-decoration:none;font-weight:800;font-size:15px;transition:transform var(--dur) var(--ease),background var(--dur) var(--ease),box-shadow var(--dur) var(--ease)}
.btn:active{transform:translateY(1px)}
.btn.primary{background:var(--crimson);color:#fff;box-shadow:0 6px 18px rgba(138,48,51,.28)}
.btn.primary:hover{background:var(--crimson-d);transform:translateY(-1px)}
.btn.ghost{background:rgba(255,253,247,.06);color:#f2e9d8;border:1px solid #5a4a3a}
.btn.ghost:hover{background:rgba(255,253,247,.12);transform:translateY(-1px)}
.proof{display:flex;flex-wrap:wrap;gap:10px;margin:24px 0 0;padding:0;list-style:none}
.proof li{display:inline-flex;align-items:baseline;gap:6px;background:rgba(255,253,247,.07);border:1px solid #4c4033;border-radius:999px;padding:6px 14px;font-size:13px;color:#d8cdba}
.proof b{color:var(--gold-l);font-size:15px}

/* 본문 모듈 */
section{padding:clamp(44px,6vw,68px) 0}
section+section{border-top:1px solid var(--line)}
section.tint{background:rgba(239,231,216,.55)}
h2{margin:0 0 14px;font-size:clamp(1.35rem,2.4vw,1.65rem);line-height:1.35;font-weight:800;letter-spacing:-.01em;color:var(--ink);text-wrap:balance}
h3{margin:0 0 6px;font-size:1.05rem;line-height:1.45;font-weight:800;color:var(--ink)}
p{margin:0 0 12px;font-size:16px;line-height:1.75}
.lead{color:var(--ink2);max-width:70ch}
.fine{font-size:14px;line-height:1.7;color:var(--sub)}
ol.steps{margin:18px 0 16px;padding:0;list-style:none;display:grid;gap:10px;counter-reset:s}
ol.steps li{position:relative;padding:12px 16px 12px 46px;background:var(--card);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow-1);font-size:16px;counter-increment:s}
ol.steps li::before{content:counter(s);position:absolute;left:12px;top:12px;width:24px;height:24px;border-radius:50%;background:var(--ink);color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800}
.snippet{margin:10px 0 8px;padding:12px 16px;background:#241d15;color:var(--gold-l);border-radius:var(--radius-sm);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:14px;overflow-x:auto;white-space:nowrap}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:18px}
.cell{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:18px 18px 16px;box-shadow:var(--shadow-1);transition:transform var(--dur) var(--ease),box-shadow var(--dur) var(--ease)}
.cell:hover{transform:translateY(-3px);box-shadow:var(--shadow-2)}
.cell h3{display:flex;align-items:center;gap:8px}
.cell .tag{display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:26px;padding:0 7px;border-radius:7px;background:var(--crimson);color:#fff;font-size:12px;font-weight:800}
.cell p{font-size:16px;line-height:1.72;color:var(--ink2);margin:6px 0 0}
.cell code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:13.5px;color:var(--ink)}
.prove{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:18px}
.prove a{display:flex;flex-direction:column;justify-content:space-between;min-height:132px;padding:18px;border-radius:var(--radius);background:var(--card);border:1px solid var(--line);box-shadow:var(--shadow-1);text-decoration:none;color:var(--ink);transition:transform var(--dur) var(--ease),box-shadow var(--dur) var(--ease),border-color var(--dur) var(--ease)}
.prove a:hover{transform:translateY(-3px);box-shadow:var(--shadow-2);border-color:var(--line2)}
.prove .k{font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#8a6218}
.prove .go{font-size:13px;font-weight:700;color:var(--crimson)}
.quote{margin:18px 0 0;padding:16px 18px;background:var(--paper2);border-left:4px solid var(--crimson);border-radius:0 var(--radius-sm) var(--radius-sm) 0}
.quote p{margin:0;font-size:15px;color:var(--ink2)}

/* 푸터 3열 */
.site-foot{padding:clamp(40px,5vw,56px) 0 clamp(28px,4vw,40px);background:var(--paper2);border-top:1px solid var(--line)}
.foot-grid{display:grid;grid-template-columns:1.15fr .85fr 1.4fr;gap:32px}
.foot-grid strong{display:block;font-size:15px;color:var(--ink);margin-bottom:6px}
.foot-grid p{margin:0 0 6px;font-size:15px;line-height:1.75;color:var(--sub)}
.foot-links{display:flex;flex-direction:column;gap:0}
.foot-links a{display:flex;align-items:center;min-height:44px;color:var(--ink2);text-decoration:none;font-size:14px;font-weight:600}
.foot-links a:hover{color:var(--crimson);text-decoration:underline;text-underline-offset:3px}

/* 키보드 사용자 — 포커스가 보이게(검토: ui-craft v1.2 E5). 마우스 클릭에는 나타나지 않는다 */
a:focus-visible,button:focus-visible,[tabindex]:focus-visible{outline:3px solid var(--crimson);outline-offset:2px;border-radius:6px}

@media (max-width:900px){
  .grid,.prove{grid-template-columns:1fr 1fr}
}
@media (max-width:720px){
  .wrap{padding:0 18px}
  .top .wrap{gap:6px}
  .top nav{margin-left:0;width:100%;justify-content:flex-start}
  .top nav a{padding:0 10px;font-size:13px}
  .grid,.prove{grid-template-columns:1fr}
  .foot-grid{grid-template-columns:1fr;gap:22px}
  .btn{width:100%}
  .proof li{flex:1 1 auto;justify-content:center}
}
@media (max-width:420px){
  .top nav a{padding:0 8px}
}

/* 모션 감축 설정을 존중한다 — 애니메이션·트랜지션을 끈다 */

/* 신뢰 표기 — AI-TFL 사실 라벨 · 철회 기록 (2026-12-15) */
.trustbox{margin:22px 0 0;max-width:760px;overflow-x:auto}
.trustbox section.tfl{padding:0;border:2.5px solid #1b1813;box-shadow:6px 6px 0 rgba(26,22,17,.18)}
.retract{width:100%;border-collapse:collapse;margin-top:14px;font-size:14.5px;background:var(--card)}
.retract caption{caption-side:top;text-align:left;font-size:13px;color:var(--sub);padding:0 0 8px}
.retract th,.retract td{border:1px solid var(--line);padding:9px 11px;text-align:left;vertical-align:top;line-height:1.6;color:var(--ink2)}
.retract thead th{background:var(--paper2);color:var(--sub);font-size:13px}
.retract tbody th{background:var(--paper2);font-weight:700;white-space:nowrap}
.trust2{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px}
.trust2 .box{border:1px solid var(--line);border-radius:var(--radius);background:var(--card);padding:16px 18px}
.trust2 h3{margin:0 0 6px;font-size:16px}
.trust2 p{margin:6px 0 0;font-size:14.5px;color:var(--ink2);line-height:1.65}
@media(max-width:760px){.trust2{grid-template-columns:1fr}.retract{display:block;overflow-x:auto}}

@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
}
`;

export default function Home() {
  return (
    <main className="page">
      <style>{css}</style>

      <header className="top">
        <div className="wrap">
          <a className="brand" href="/"><span className="seal">K</span>KOREA ARCHIVE<em>통합검색</em></a>
          <nav aria-label="주요 메뉴">
            <a href="/channels">채널 현황</a>
            <a href="/agentic-web">에이전트 웹</a>
            <a href="/help.html">사용 안내</a>
            <a href="https://changgi.github.io/korea-archive-mcp/examples.html">예제 15선</a>
            <a href="https://github.com/changgi/korea-archive-mcp">GitHub</a>
          </nav>
        </div>
      </header>

      <section className="hero">
        <div className="wrap">
          <p className="kick"><span className="dot" aria-hidden="true" />8개국 43개 채널 · 1860~현대</p>
          <h1>흩어진 한국의 기록,<br /><span className="gold">한 문장으로 찾습니다</span></h1>
          <p className="lede">국내외 43개 기록관을 도구 20종으로 발굴·검증합니다. 매거진 보고서부터 카드뉴스·발표자료까지 산출물 12종을 만들어 드립니다.
          매직 키워드: <b>“○○ 풀패키지로 만들어줘”</b> · <b>“창기창기 도와줘”</b></p>
          <div className="cta">
            <a className="btn primary" href="/channels">43개 채널 라이브 현황 보기</a>
            <a className="btn ghost" href="/help.html">사용 안내 (한국어)</a>
            <a className="btn ghost" href="/ingitda.html">기록잇다 — 즉석 검색</a>
          </div>
          <ul className="proof">
            <li><b>43</b>개 채널</li>
            <li><b>20</b>종 도구</li>
            <li><b>12</b>종 산출물</li>
          </ul>
        </div>
      </section>

      <section id="connect">
        <div className="wrap">
          <h2>연결 / Connect</h2>
          <p className="lead">로그인도 API 키도 필요 없습니다. 아래 주소를 커넥터에 넣으면 바로 검색이 시작됩니다.</p>
          <ol className="steps">
            <li>Claude(웹·모바일) → 설정 → 커넥터 → <b>커스텀 커넥터 추가</b></li>
            <li>서버 주소에 <code>https://korea.archives.ai.kr/api/mcp</code> 입력</li>
            <li>Claude Code라면 명령 한 줄 — <code>claude mcp add --transport http korea-archive …</code></li>
          </ol>
          <div className="snippet">https://korea.archives.ai.kr/api/mcp</div>
          <p className="fine">Claude Code: <code>claude mcp add --transport http korea-archive https://korea.archives.ai.kr/api/mcp</code><br />
          카카오 PlayMCP 마켓에서 “KOREA ARCHIVE 통합검색” 검색으로도 연결됩니다.</p>
        </div>
      </section>

      <section id="tools" className="tint">
        <div className="wrap">
          <h2>도구 20종</h2>
          <p className="lead">해외 6 · 국내 9 · 유틸 5. 모든 응답에는 소장기관과 원문 주소가 붙습니다.</p>
          <div className="grid">
            <article className="cell">
              <h3><span className="tag">6</span>해외</h3>
              <p><code>tna_search</code> · <code>tna_adjacent_mine</code>(인접 채굴) · <code>nara_search</code> · <code>ia_search</code> · <code>gallica_search</code> · <code>europeana_search</code></p>
            </article>
            <article className="cell">
              <h3><span className="tag">9</span>국내</h3>
              <p><code>nedb_search</code>(한국사DB + 조선 심층 판독 9모드) · <code>archives</code> · <code>nlk</code> · <code>seoul_archives</code> · <code>foia</code> · <code>warmemo</code> · <code>koreanwar_search/item</code>(협약기관·OpenAPI) · <code>scrape_plan</code></p>
            </article>
            <article className="cell">
              <h3><span className="tag">5</span>유틸</h3>
              <p><code>cross_search</code>(동시 교차수집) · <code>query_bank</code>(검증 키워드+전략 6토픽) · <code>judge_rights</code> · <code>report_template</code>(kind 8종 — 풀패키지·매거진·도움말·인용·해설) · <code>source_profile</code></p>
            </article>
          </div>
        </div>
      </section>

      <section id="proof">
        <div className="wrap">
          <h2>실물로 증명합니다</h2>
          <p className="lead">전부 한 문장에서 나온 실제 산출물입니다. AI가 만든 인물·장면은 쓰지 않습니다.</p>
          <div className="prove">
            <a href="/examples/hanriver.html">
              <span className="k">보고서</span>
              <div><h3>한강 강배 발굴 보고서</h3><span className="go">1485–1986 원본 보기 →</span></div>
            </a>
            <a href="/examples/joseon-deck.html">
              <span className="k">발표자료</span>
              <div><h3>강연 풀덱 403장</h3><span className="go">「Chosen과 Joseon 사이」 →</span></div>
            </a>
            <a href="/help.html">
              <span className="k">갤러리</span>
              <div><h3>미리보기 14유형 55컷</h3><span className="go">사용 안내에서 보기 →</span></div>
            </a>
          </div>
          <div className="quote">
            <p><b>검증 원칙</b> — 실물 기록만(AI 생성 인물·장면 금지) · 원문 대조 · 출처 명시 · 정정 공개. 통과 산출물에만 검증 낙관을 찍습니다.</p>
          </div>
          <p className="fine" style={{ marginTop: 14 }}>Methodology: Song, Chang-Gi (2026), National Archives of Korea. <a href="https://github.com/changgi/korea-archive-mcp">GitHub</a> · MIT · MOU: KOREAN WAR ARCHIVES 6·25전쟁 아카이브센터</p>
        </div>
      </section>

      <section id="trust">
        <div className="wrap">
          <h2>신뢰 표기 — 사실 라벨·철회</h2>
          <p className="lead">영양성분표처럼, 이 도구를 어느 정도 믿어도 되는지를 한 장에 적었습니다. 등급은 근거·실측·검증 단계에서 계산하고, 확인하지 못한 항목은 감점 없이 «측정불가»로 분리합니다.</p>
          <div className="trustbox" dangerouslySetInnerHTML={{ __html: FACT_LABEL_HTML }} />
          <table className="retract">
            <caption>철회·수정 3건 — 근거는 기억이 아니라 MAINTAINING.md 의 판 번호로 적었습니다</caption>
            <thead><tr><th scope="col">항목</th><th scope="col">이전</th><th scope="col">지금</th><th scope="col">사유</th><th scope="col">근거</th></tr></thead>
            <tbody>
              <tr><th scope="row">법전 «부재» 판정</th><td>끊긴 응답을 0건으로 읽음</td><td>철회 · 확인 불가로 표시</td><td>«조운은 법전에 없다»고 단정했던 것을 철회했습니다. 부재는 기관이 0건을 명시할 때만 말하고, 조회 실패는 확인 불가(-1)로 둡니다</td><td>v2.47·v2.48 · 2026-11-24</td></tr>
              <tr><th scope="row">foia «거짓 결과»</th><td>고정 링크의 거짓 결과로 적음</td><td>수정 · 단정하지 않음</td><td>축적 회신을 대조하니 그 링크가 다른 질의에 반복되지 않았고 본문 검색과 실제 일치했을 수 있어, 거짓으로 단정하지 않습니다</td><td>v3.60.1</td></tr>
              <tr><th scope="row">날짜 «불일치» 2건</th><td>1950-10-08 ↔ 10-21 불일치</td><td>수정 · 대기열 0건</td><td>IA 표기 «October 21, 1950–October 8, 1950»의 범위를 거꾸로 읽어 생긴 거짓 불일치였습니다 — 영문 범위는 가장 이른 날짜로 읽습니다</td><td>v3.87.1</td></tr>
            </tbody>
          </table>
          <div className="trust2">
            <div className="box">
              <h3>에이전트 준비도 — 7기둥</h3>
              <p>레벨 <b>3</b> · 단계 <b>Enabled</b>(종합 1.833). 측정불가 1항목은 감점하지 않았습니다. AI가 클릭 없이 읽는 안내는 <a href="/llms.txt">llms.txt</a>.</p>
            </div>
            <div className="box">
              <h3>설치 없이 — 비개발자 온보딩</h3>
              <p>Claude·ChatGPT·Gemini에 그대로 붙여 넣는 설치 프롬프트 3종과, 기기 안에서만 도는 CSV 비교 체험. 프롬프트에는 <b>.env 백업 · 비밀키 미출력(앞 4자만) · 파일 변경 전 확인</b> 규칙이 들어 있습니다.</p>
            </div>
          </div>
        </div>
      </section>

      <footer className="site-foot">
        <div className="wrap foot-grid">
          <div>
            <strong>KOREA ARCHIVE 통합검색</strong>
            <p>흩어진 한국의 기록을 한 문장으로 찾고, 검증된 산출물로 묶어 드리는 MCP 서버입니다.</p>
            <p>로그인·키 없이 바로 연결됩니다.</p>
          </div>
          <div className="foot-links">
            <a href="/channels">43개 채널 라이브 현황</a>
            <a href="/agentic-web">에이전트 웹 (Open Agentic Web)</a>
            <a href="/help.html">사용 안내</a>
            <a href="https://korea-archive-mcp-web.archives.ai.kr/examples.html">예제 15선</a>
            <a href="https://archive-tools-web.archives.ai.kr/presentation/studio.html?tour=1">archive-tools · 고문서 판독</a>
            <a href="https://archive-bm-tools-web.archives.ai.kr/promo/">archive-bm-tools · 보존기간 판정</a>
            <a href="https://changgi.archives.ai.kr/architecture.html">구조도 — 세 시스템</a>
            <a href="https://changgi.archives.ai.kr/hub/">218점 허브</a>
            <a href="#trust">신뢰 표기 — 사실 라벨·철회</a>
            <a href="https://github.com/changgi/korea-archive-mcp">GitHub 저장소</a>
          </div>
          <div>
            <p>출처: 국가기록원·해외 43개 소장기관 원문 · 라이선스: MIT (공공누리 원문은 기관 조건 따름)</p>
            <p>© 2026 송창기 (Song, Chang-Gi) · KOREA ARCHIVE MCP v2.38 · 최종 갱신 2026-12-15</p>
          </div>
        </div>
      </footer>
    </main>
  );
}
