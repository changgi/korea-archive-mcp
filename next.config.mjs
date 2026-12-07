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
  async headers() {
    return [
      ...ARTIFACTS.map((source) => ({
        source,
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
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
