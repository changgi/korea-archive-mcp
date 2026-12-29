// 검색 결과 CSV 내려받기 (v2.4) — cross_search(format='csv') 응답의 링크. 토큰 = CSV 본문을 raw deflate + base64url로 봉인(서버 저장 없음, 링크가 곧 파일).
// 엑셀 한글 깨짐 방지 BOM, 첨부 파일명 = korea-archive_<질의>_<날짜>.csv
// v5.6 보안(2026-12-07 감사 K-1) — 사용자가 준 토큰을 상한 없이 팽창시키던 결함. 실측 팽창비 약 770배(1MB→1.4KB)라
//   짧은 URL 하나로 수 MB~수십 MB 할당을 유도할 수 있었다(응답은 1년 immutable 캐시). 팽창 상한·토큰 길이 상한을 두고,
//   벗어나면 조용히 400으로 거절한다. 정상 링크는 URL 12,000자·CSV 45행 상한에서 만들어지므로 상한에 닿지 않는다.
import { inflateRawSync } from 'node:zlib';
export const preferredRegion = 'icn1';
const H = { 'Access-Control-Allow-Origin': '*' };  // nextsast:ignore ULTRA-FW-002 — 공개 읽기 전용 API(자격 증명·쿠키 없음)의 CORS 허용
const MAX_OUT = 1_000_000; // 팽창 결과 상한(1MB) — 정상 CSV(≤24KB)의 40배 이상
const MAX_TOK = 100_000; // base64url 토큰 상한 — 정상 토큰은 12,000자 링크 안에 들어간다
const bad = (msg) => new Response(msg, { status: 400, headers: { ...H, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
export async function GET(_req, { params }) {
  const { tok } = await params;
  const raw = String(tok || '').replace(/\.csv$/, '');
  if (!raw || raw.length > MAX_TOK) return bad('잘못된 CSV 링크입니다 — cross_search(format=\'csv\')를 다시 실행해 새 링크를 받으세요.');
  try {
    const j = JSON.parse(inflateRawSync(Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64'), { maxOutputLength: MAX_OUT }).toString('utf8'));
    if (!j || typeof j.csv !== 'string' || !j.csv || j.csv.length > MAX_OUT) throw new Error('csv 본문 없음·상한 초과');
    const name = `korea-archive_${String(j.q || 'search').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40)}_${String(j.at || '').slice(0, 10)}.csv`;
    return new Response('﻿' + j.csv, { headers: { ...H, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="export.csv"; filename*=UTF-8''${encodeURIComponent(name)}`, 'Cache-Control': 'public, max-age=31536000, immutable' } });
  } catch { return bad('잘못된 CSV 링크입니다 — cross_search(format=\'csv\')를 다시 실행해 새 링크를 받으세요.'); }
}
