export const metadata = {
  metadataBase: new URL('https://korea.archives.ai.kr'),
  title: 'Korea Archive MCP',
  description: 'Remote MCP server for discovering Korea-related records in foreign archives',
  alternates: { canonical: '/', languages: { ko: '/', en: '/?lang=en', 'x-default': '/' } },
  icons: { icon: '/icon.svg', apple: '/apple-touch-icon.png' },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: '송창기 · ARCHIVE',
    locale: 'ko_KR',
    title: 'Korea Archive MCP — 전 세계 문서고의 한국 기록을 한 문장으로',
    description: '미국·영국·프랑스·일본 등 8개국 43개 채널의 문서고에서 한국 관련 기록을 한국어 한 문장으로 찾고, 원문·출처·이용 권리까지 정리해 주는 무료 AI 도구.',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Korea Archive MCP — 8개국 43채널' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Korea Archive MCP — 전 세계 문서고의 한국 기록을 한 문장으로',
    description: '8개국 43채널 · 한국 기록을 한 문장으로 찾고 원문·출처·이용 권리까지',
    images: ['/og.png'],
  },
};
// UI Craft v1.2 extended — 브라우저 UI(주소창) 배경을 페이지 바탕색(--paper #f6f1e6)과 맞춘다.
export const viewport = { themeColor: '#f6f1e6' };
// <head> 앞/본문 첫 줄에서 언어를 확정한다 — 첫 페인트 전에 KO/EN 이 정해지고, 영어면 번역이 끝날 때까지 본문을 감춘다.
const LANG_BOOT = "(function(){try{var K=['kmcp-lang'],m=location.search.match(/[?&]lang=(en|ko)\\b/),q=m?m[1]:'',s='';try{for(var i=0;i<K.length;i++){var v=(localStorage.getItem(K[i])||'').toLowerCase();if(v==='en'||v==='ko'){s=v;break}}}catch(e){}var L=q||s||(function(){try{var tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'',nl=((navigator.languages&&navigator.languages[0])||navigator.language||'').toLowerCase();if(tz==='Asia/Seoul'||nl.indexOf('ko')===0)return 'ko'}catch(e){}return 'en'})();var r=document.documentElement;r.setAttribute('lang',L);r.setAttribute('data-lang',L);if(!q&&L==='en'){try{var u=new URL(location.href);u.searchParams.set('lang',L);history.replaceState(null,'',u.pathname+(u.search||'')+u.hash)}catch(e){}}if(L==='en'){r.setAttribute('data-en-pending','');var st=document.createElement('style');st.id='lang-gate';st.textContent='html[data-en-pending]{background:#f6f1e6}html[data-en-pending] body{visibility:hidden}';(document.head||r).appendChild(st);var done=false;function rel(){if(done)return;done=true;r.removeAttribute('data-en-pending')}function probe(){if(done)return;r.removeAttribute('data-en-pending');var ok=false;try{var b=document.body,a=b?(b.innerText||'').match(/[A-Za-z\\uac00-\\ud7af]/g)||[]:[];if(a.length){var k=0;for(var i=0;i<a.length;i++){if(/[\\uac00-\\ud7af]/.test(a[i]))k++}ok=(k/a.length)<0.05}}catch(e){}if(ok){done=true}else{r.setAttribute('data-en-pending','')}}function start(){if(done)return;var T=[0,120,260,450,700,1000,1400,1800];for(var i=0;i<T.length;i++)setTimeout(probe,T[i]);setTimeout(rel,2200)}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(start,0)});else setTimeout(start,0)}}catch(e){try{document.documentElement.removeAttribute('data-en-pending')}catch(e2){}}})();";  // nextsast:ignore KR-GOV-KISA-4-03-EXCEPT-001 — 언어 부트 스크립트(LANG_BOOT) 문자열 안의 try/catch — 실행 전 코드
export default function RootLayout({ children }) {
  return (<html lang="ko"><body style={{fontFamily:'system-ui,sans-serif',margin:0,lineHeight:1.7}}><script id="lang-boot" dangerouslySetInnerHTML={{__html: LANG_BOOT}} /><style>{'html,body{touch-action:manipulation;overflow-x:clip}'}</style>{children}<script src="/i18n.js" data-ls="kmcp-lang" data-ink="dark" data-when="load" data-delay="260" defer></script><script src="https://changgi.archives.ai.kr/hub/hub-nav.js" data-group="g1" defer></script></body></html>);
}
