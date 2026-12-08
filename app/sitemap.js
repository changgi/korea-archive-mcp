const BASE = 'https://korea.archives.ai.kr';
const PATHS = ['/', '/channels', '/help.html', '/help-en.html', '/agentic-web', '/examples/', '/ingitda.html'];
export default function sitemap() {
  const lastModified = new Date('2026-12-08');
  return PATHS.map((p) => ({ url: BASE + p, lastModified }));
}
