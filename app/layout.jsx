export const metadata = {
  metadataBase: new URL('https://korea.archives.ai.kr'),
  title: 'Korea Archive MCP',
  description: 'Remote MCP server for discovering Korea-related records in foreign archives',
  alternates: { canonical: '/' },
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
export default function RootLayout({ children }) {
  return (<html lang="ko"><body style={{fontFamily:'system-ui,sans-serif',margin:0,lineHeight:1.7}}><style>{'html,body{touch-action:manipulation;overflow-x:clip}'}</style>{children}<script src="/i18n.js" data-ls="kmcp-lang" data-ink="dark" data-when="load" data-delay="260" defer></script><script src="https://changgi.archives.ai.kr/hub/hub-nav.js" data-group="g1" defer></script></body></html>);
}
