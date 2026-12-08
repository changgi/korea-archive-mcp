export default function robots() {
  return {
    rules: [{ userAgent: '*', allow: '/' }],
    sitemap: 'https://korea.archives.ai.kr/sitemap.xml',
    host: 'https://korea.archives.ai.kr',
  };
}
