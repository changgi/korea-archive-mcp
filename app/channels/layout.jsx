export const metadata = {
  title: '43개 채널 라이브 현황 — KOREA ARCHIVE 통합검색',
  description: '8개국 43개 채널(국내 20·국외 21·자체 2)의 실시간 응답 상태와 1클릭 대표 질의 체험 — 독립운동·고문서·국제기구 기록을 실제 MCP 도구로 조회합니다.',
  alternates: { canonical: '/channels', languages: { ko: '/channels', en: '/channels?lang=en', 'x-default': '/channels' } },
  openGraph: {
    title: '지금 이 순간, 43개 기록관이 대답하고 있습니다',
    description: '8개국 43개 채널 라이브 상태 + 대표 질의 3종 체험 — KOREA ARCHIVE 통합검색',
    type: 'website',
    url: '/channels',
    siteName: '송창기 · ARCHIVE',
    locale: 'ko_KR',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'KOREA ARCHIVE — 8개국 43채널 라이브 현황' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: '지금 이 순간, 43개 기록관이 대답하고 있습니다',
    description: '8개국 43개 채널 라이브 상태 + 대표 질의 3종 체험',
    images: ['/og.png'],
  },
};

export default function ChannelsLayout({ children }) {
  return children;
}
