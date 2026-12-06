// 무압축(store) ZIP 작성기 — 브라우저 안에서 '통합 연구 패키지(.zip)'를 만든다.
// 왜 직접 쓰는가: JSZip 같은 라이브러리를 더하면 내려받기 한 번 때문에 100KB 넘는 코드를
// 모든 방문자가 받는다. 우리가 묶는 파일은 CSV·BIB·RIS·DOC·TXT뿐이고 다시 압축할 필요가
// 없다(이미 텍스트가 작다) — ZIP 'store'(압축 방식 0)면 규격 그대로 유효한 .zip이다.
//
// 지키는 규격
//   · 로컬 파일 헤더(0x04034b50) + 중앙 디렉터리(0x02014b50) + EOCD(0x06054b50)
//   · 파일 이름은 UTF-8로 쓰고 일반 플래그(General Purpose Bit Flag) 0x0800을 세운다
//     → 한글 파일 이름이 Windows 탐색기·macOS·7-Zip에서 깨지지 않는다
//   · 날짜·시간은 KST 기준 DOS 형식(1980~2107) — 만든 시각을 그대로 파일에 남긴다
//   · CRC-32(IEEE 802.3, 0xEDB88320)를 파일마다 계산해 헤더에 적는다
//
// 순수 함수만 쓴다(Node API 없음) — 화면(browser)·시험(node)·파이썬 zipfile 검증이 같은 코드를 쓴다.

const LOCAL_SIG = 0x04034b50;
const CENTRAL_SIG = 0x02014b50;
const EOCD_SIG = 0x06054b50;
export const ZIP_VERSION = 20; // 2.0 — store/deflate 기본
export const ZIP_FLAG_UTF8 = 0x0800;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) >>> 0 : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

// CRC-32 — ZIP 헤더가 요구하는 값. 데이터를 한 바이트씩 섞는다(파일이 작아 빠르다).
export function crc32(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : toBytes(bytes);
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i += 1) c = (CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8)) >>> 0;
  return (c ^ 0xffffffff) >>> 0;
}

// 문자열은 UTF-8로, ArrayBuffer/TypedArray는 그대로 바이트로.
export function toBytes(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return new TextEncoder().encode(String(data == null ? '' : data));
}

// DOS 날짜·시간 — KST(UTC+9, 서머타임 없음) 기준. ZIP 규격의 하한(1980)보다 이르면 1980-01-01로 올린다.
export function dosDateTime(date) {
  const raw = date ? new Date(date) : new Date();
  const d = Number.isNaN(raw.getTime()) ? new Date() : raw;
  const k = new Date(d.getTime() + 9 * 3600e3);
  let year = k.getUTCFullYear();
  if (year < 1980) year = 1980;
  if (year > 2107) year = 2107;
  const month = Math.min(Math.max(k.getUTCMonth() + 1, 1), 12);
  const day = Math.min(Math.max(k.getUTCDate(), 1), 31);
  const hour = k.getUTCHours();
  const min = k.getUTCMinutes();
  const sec = Math.floor(k.getUTCSeconds() / 2); // DOS는 2초 단위
  return {
    time: ((hour & 0x1f) << 11) | ((min & 0x3f) << 5) | (sec & 0x1f),
    date: (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f),
  };
}

// files: [{ name: '00-안내.txt', data: '문자열' | Uint8Array }] — 순서가 그대로 ZIP 안 순서다.
// 반환: Uint8Array (그대로 Blob([bytes], {type:'application/zip'})로 내려받는다)
export function zipStore(files, { date } = {}) {
  const list = Array.isArray(files) ? files : [];
  if (!list.length) throw new Error('ZIP: 묶을 파일이 없습니다');
  const dt = dosDateTime(date);
  const enc = new TextEncoder();
  const items = list.map((f) => {
    const name = String((f && f.name) || '');
    if (!name) throw new Error('ZIP: 파일 이름이 빈 항목이 있습니다');
    if (name.length > 512) throw new Error(`ZIP: 파일 이름이 너무 깁니다 (${name.slice(0, 40)}…)`);
    const data = toBytes(f && f.data);
    // 4GB 이상은 이 작성기가 다루지 않는다(연구 패키지는 수백 KB) — 조용히 깨진 zip을 만들지 않는다
    if (data.length > 0xffffffff) throw new Error('ZIP: 파일이 너무 큽니다(4GB 초과)');
    return { name, nameBytes: enc.encode(name), data, crc: crc32(data) };
  });

  let localSize = 0;
  let centralSize = 0;
  for (const it of items) {
    localSize += 30 + it.nameBytes.length + it.data.length;
    centralSize += 46 + it.nameBytes.length;
  }
  const out = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(out.buffer);
  let p = 0;
  const u16 = (v) => { view.setUint16(p, v & 0xffff, true); p += 2; };
  const u32 = (v) => { view.setUint32(p, v >>> 0, true); p += 4; };
  const raw = (bytes) => { out.set(bytes, p); p += bytes.length; };

  const offsets = [];
  for (const it of items) {
    offsets.push(p);
    u32(LOCAL_SIG);
    u16(ZIP_VERSION); // version needed to extract
    u16(ZIP_FLAG_UTF8); // 일반 플래그 — 파일 이름이 UTF-8
    u16(0); // 압축 방식 0 = store
    u16(dt.time);
    u16(dt.date);
    u32(it.crc);
    u32(it.data.length); // 압축 크기 = 원본 크기
    u32(it.data.length);
    u16(it.nameBytes.length);
    u16(0); // extra field 없음
    raw(it.nameBytes);
    raw(it.data);
  }

  const centralStart = p;
  items.forEach((it, i) => {
    u32(CENTRAL_SIG);
    u16(0x0314); // version made by: 3(UNIX) · 2.0 — 권한 비트를 쓰지 않으므로 정보용
    u16(ZIP_VERSION);
    u16(ZIP_FLAG_UTF8);
    u16(0);
    u16(dt.time);
    u16(dt.date);
    u32(it.crc);
    u32(it.data.length);
    u32(it.data.length);
    u16(it.nameBytes.length);
    u16(0); // extra
    u16(0); // comment
    u16(0); // disk number start
    u16(0); // internal attrs
    u32(0); // external attrs
    u32(offsets[i]);
    raw(it.nameBytes);
  });
  const centralEnd = p;

  u32(EOCD_SIG);
  u16(0); // 이 디스크 번호
  u16(0); // 중앙 디렉터리가 있는 디스크
  u16(items.length);
  u16(items.length);
  u32(centralEnd - centralStart);
  u32(centralStart);
  u16(0); // 주석 없음

  return out;
}

// 읽기 — 시험이 '쓴 그대로인가'를 확인할 때 쓴다(브라우저 화면은 쓰지 않는다).
// 반환: [{ name, flag, method, crc, size, compSize, offset, data }]
export function zipEntries(bytes) {
  const b = toBytes(bytes);
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // EOCD는 끝에서 최대 22+65535 바이트 안에 있다
  let eocd = -1;
  for (let i = b.length - 22; i >= 0 && i >= b.length - 22 - 0xffff; i -= 1) {
    if (view.getUint32(i, true) === EOCD_SIG) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('ZIP: EOCD를 찾지 못했습니다');
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8');
  const out = [];
  for (let i = 0; i < count; i += 1) {
    if (view.getUint32(p, true) !== CENTRAL_SIG) throw new Error(`ZIP: 중앙 디렉터리 서명이 아닙니다 (${p})`);
    const flag = view.getUint16(p + 8, true);
    const method = view.getUint16(p + 10, true);
    const crc = view.getUint32(p + 16, true);
    const compSize = view.getUint32(p + 20, true);
    const size = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const offset = view.getUint32(p + 42, true);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (view.getUint32(offset, true) !== LOCAL_SIG) throw new Error(`ZIP: 로컬 헤더 서명이 아닙니다 (${name})`);
    const lNameLen = view.getUint16(offset + 26, true);
    const lExtraLen = view.getUint16(offset + 28, true);
    const start = offset + 30 + lNameLen + lExtraLen;
    out.push({ name, flag, method, crc, size, compSize, offset, data: b.subarray(start, start + compSize) });
  }
  return out;
}
