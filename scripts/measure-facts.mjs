#!/usr/bin/env node
// measure-facts.mjs — README·문서에 적는 수치를 코드에서 다시 잰다.
//   node scripts/measure-facts.mjs
// 문서에 적힌 숫자의 유일한 출처가 되려고 만든 스크립트다. scripts/verify_doc_sync.py 의 probe 가
// 여기 값을 읽어 문서와 대조한다(문서 ↔ 코드). 규칙:
//   · 채널 수는 lib/channels.js 의 inventory() 를 그대로 쓴다(화면·문서가 아니라 등록 원본).
//   · 도구·프롬프트 수는 app/api/[transport]/route.js 의 등록 호출을 센다.
//   · 골든 케이스는 tests/golden.json 의 cases 수다.
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const { inventory } = await import('../lib/channels.js');
const inv = inventory();

const SRC = read('app/api/[transport]/route.js');
const count = (re) => [...SRC.matchAll(re)].length;

const facts = {
  channels_total: inv.total,
  channels_kr: inv.kr,
  channels_intl: inv.intl,
  channels_self: inv.self,
  countries: inv.countries,
  tools: count(/server\.tool\('([a-z_]+)'/g),
  prompts: count(/server\.prompt\('([a-z0-9-]+)'/g),
  resources: count(/server\.resource\(|server\.registerResource\(/g),
  golden_cases: JSON.parse(read('tests/golden.json')).cases.length,
};

console.log(JSON.stringify(facts, null, 2));
