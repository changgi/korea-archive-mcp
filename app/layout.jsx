export const metadata = { title: 'Korea Archive MCP', description: 'Remote MCP server for discovering Korea-related records in foreign archives' };
export default function RootLayout({ children }) {
  return (<html lang="ko"><body style={{fontFamily:'system-ui,sans-serif',margin:0,lineHeight:1.7}}>{children}</body></html>);
}
