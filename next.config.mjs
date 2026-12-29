// Open Agentic Web — 공개 규격 파일은 다른 출처의 브라우저가 읽을 수 있어야 한다(규격 §3.3).
// vercel.json의 headers는 배포에만 적용되므로, 로컬(next start)과 배포가 같은 헤더를 쓰도록
// 여기서 한 번만 정의한다.
const ARTIFACTS = [
  '/agent-manifest.json',
  '/archive_agent.network.json',
  '/archive_agent.hocon',
  '/links.json',
  '/agent-mcp.json',
  '/site-actions.js',
  '/.well-known/nsdeploy.json',
  '/.well-known/nsdeploy-agent.json',
];

/** @type {import('next').NextConfig} */
const nextConfig = {

  // 전시장(정적 문서) 페이지 — 예전부터 안내에 쓰인 /examples.html 같은 주소가 이 도메인에서 404였습니다.
  // 실제 페이지는 docs/ 사이트(korea-archive-mcp-web.archives.ai.kr)에 있으므로 그리로 넘깁니다(2026-12-07).
  async redirects() {
    const DOCS = 'https://korea-archive-mcp-web.archives.ai.kr';
    return [
      ...['/examples.html', '/series.html', '/series100.html', '/console.html', '/iiif.html', '/kv.html'].map((p) => ({
        source: p,
        destination: DOCS + p,
        permanent: false,
      })),
      // README·외부 안내에 적힌 축약 주소가 404였습니다(2026-12-08 P0). 실제 페이지로 넘깁니다.
      { source: '/help', destination: '/help.html', permanent: false },
      { source: '/export/csv', destination: '/channels', permanent: false },
    ];
  },

  async headers() {
    return [
      ...ARTIFACTS.map((source) => ({
        source,
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },  // nextsast:ignore ULTRA-FW-002 — 공개 아티팩트 정적 경로의 CORS 허용 헤더 — 자격 증명 없음
          { key: 'Cache-Control', value: 'public, max-age=300, stale-while-revalidate=1800' },
        ],
      })),
      {
        // The runtime runs coded tools only inside this worker; give it the restrictive
        // policy the spec asks for (bundle_and_hosting.md, "Static hosting").
        source: '/runtime/sandbox-worker.js',
        headers: [
          { key: 'Content-Security-Policy', value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" },
        ],
      },
    ];
  },
};

export default nextConfig;
