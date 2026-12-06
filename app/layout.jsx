export const metadata = { title: 'Korea Archive MCP', description: 'Remote MCP server for discovering Korea-related records in foreign archives' };
// UI Craft v1.2 extended — 브라우저 UI(주소창) 배경을 페이지 바탕색(--paper #f6f1e6)과 맞춘다.
export const viewport = { themeColor: '#f6f1e6' };
export default function RootLayout({ children }) {
  return (<html lang="ko"><body style={{fontFamily:'system-ui,sans-serif',margin:0,lineHeight:1.7}}><style>{'html,body{touch-action:manipulation}'}</style>{children}</body></html>);
}
