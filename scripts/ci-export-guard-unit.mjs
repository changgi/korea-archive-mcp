#!/usr/bin/env node
// CSV 내려받기 토큰 팽창 상한 시험 — 오프라인.
// 2026-12-07 감사 K-1: 사용자가 준 base64 토큰을 상한 없이 inflateRawSync로 팽창시켰다(실측 팽창비 약 770배).
//   정상 링크는 그대로 열리고, 압축 폭탄·깨진 토큰·과길이 토큰은 400으로 거절되는지 본다.
import { deflateRawSync } from 'node:zlib';
import { GET } from '../app/export/csv/[tok]/route.js';

const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const seal = (obj) => b64u(deflateRawSync(Buffer.from(JSON.stringify(obj)), { level: 9 }));
const get = (tok) => GET({}, { params: Promise.resolve({ tok }) });

let pass = 0, fail = 0;
const ok = (cond, label, extra = '') => { if (cond) pass++; else { fail++; console.error(`✗ ${label}${extra ? ` — ${extra}` : ''}`); } };

// ── 1. 정상 링크 — 그대로 열린다(회귀 없음) ────────────────────────
const csv = 'node,sources,title\n"rec:1","gonghun","유관순"\n';
const tok = seal({ q: '유관순', at: '2026-12-07T11:00:00Z', csv }) + '.csv';
const r1 = await get(tok);
const buf1 = Buffer.from(await r1.clone().arrayBuffer()); // text()는 UTF-8 디코드가 BOM을 걷어내므로 바이트로 본다
const body1 = buf1.toString('utf8').replace(/^\uFEFF/, '');
ok(r1.status === 200, '정상 토큰 200', r1.status);
ok(buf1[0] === 0xef && buf1[1] === 0xbb && buf1[2] === 0xbf && body1.includes('유관순'), 'BOM(EF BB BF) + CSV 본문 그대로');
ok(r1.headers.get('content-type')?.includes('text/csv'), 'Content-Type text/csv');
ok(/filename\*=UTF-8''korea-archive_/.test(r1.headers.get('content-disposition') || ''), '첨부 파일명');

// ── 2. 압축 폭탄 — 상한(1MB)에서 끊고 400 ─────────────────────────
const bomb = seal({ q: 'x', at: '2026-12-07', csv: 'A'.repeat(8 * 1024 * 1024) });
ok(bomb.length < 20_000, `폭탄 토큰이 짧다(${bomb.length}자) — URL 하나로 수 MB 할당이 가능하던 지점`);
const r2 = await get(bomb);
ok(r2.status === 400, '팽창 상한 초과 → 400', r2.status);
ok(r2.headers.get('cache-control') === 'no-store', '오류 응답은 캐시하지 않는다(1년 immutable 방지)');

// ── 3. 깨진 토큰·CSV 없는 봉투·과길이 토큰 ────────────────────────
ok((await get('not-a-token')).status === 400, '쓰레기 토큰 400');
ok((await get(seal({ q: 'x', csv: 123 }))).status === 400, 'csv가 문자열이 아니면 400');
ok((await get(seal({ q: 'x' }))).status === 400, 'csv 없음 400');
ok((await get('A'.repeat(120_000))).status === 400, '토큰 길이 상한 초과 400');

console.log(`CSV 토큰 상한 시험 — ${pass}건 통과${fail ? ` · ${fail}건 실패` : ''}`);
process.exit(fail ? 1 : 0);
