// Kerning a fontba: GPOS 'kern' feature (PairPos format 1), és beillesztés egy kész SFNT (OTF) fájlba.
// Az opentype.js 2.0 nem ír GPOS-t, ezért a kész ArrayBuffer-hez adjuk hozzá a táblát.

class W {
  constructor() { this.a = []; }
  u16(v) { this.a.push((v >> 8) & 255, v & 255); return this; }
  i16(v) { return this.u16(v < 0 ? 0x10000 + v : v); }
  u32(v) { this.a.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); return this; }
  tag(s) { for (const c of s) this.a.push(c.charCodeAt(0)); return this; }
  get length() { return this.a.length; }
  bytes() { return Uint8Array.from(this.a); }
}

/** pairs: [{left: glyphIndex, right: glyphIndex, value: xAdvance-delta}] */
export function buildKernGPOS(pairs) {
  const byLeft = new Map();
  for (const p of pairs) {
    if (!p.value) continue;
    if (!byLeft.has(p.left)) byLeft.set(p.left, []);
    byLeft.get(p.left).push(p);
  }
  const lefts = [...byLeft.keys()].sort((a, b) => a - b);
  if (!lefts.length) return null;

  // PairPos format 1 subtable
  const pairSets = lefts.map((l) => {
    const recs = byLeft.get(l).sort((a, b) => a.right - b.right);
    const w = new W().u16(recs.length);
    for (const r of recs) w.u16(r.right).i16(Math.round(r.value));
    return w.bytes();
  });
  const cov = new W().u16(1).u16(lefts.length);
  for (const l of lefts) cov.u16(l);
  const covB = cov.bytes();
  const headLen = 2 + 2 + 2 + 2 + 2 + 2 * lefts.length; // format, coverageOff, vf1, vf2, count, offsets
  const pp = new W().u16(1);
  let off = headLen + covB.length;
  pp.u16(headLen).u16(0x0004).u16(0).u16(lefts.length);
  for (const ps of pairSets) { pp.u16(off); off += ps.length; }
  const sub = [...pp.bytes(), ...covB, ...pairSets.flatMap((b) => [...b])];

  // Lookup (type 2) → LookupList
  const lookup = [...new W().u16(2).u16(0).u16(1).u16(8).bytes(), ...sub];
  const lookupList = [...new W().u16(1).u16(4).bytes(), ...lookup];

  // FeatureList: egy 'kern' feature, 0. lookup
  const feature = new W().u16(0).u16(1).u16(0).bytes();
  const featureList = [...new W().u16(1).tag("kern").u16(8).bytes(), ...feature];

  // ScriptList: DFLT és latn, mindkettő ugyanazzal az alap LangSys-szel
  const langSys = new W().u16(0).u16(0xffff).u16(1).u16(0).bytes();
  const script = [...new W().u16(4).u16(0).bytes(), ...langSys]; // defaultLangSys offset 4, langSysCount 0
  const scriptList = new W().u16(2);
  const s1 = 2 + 2 * 6, s2 = s1 + script.length;
  scriptList.tag("DFLT").u16(s1).tag("latn").u16(s2);
  const scriptListB = [...scriptList.bytes(), ...script, ...script];

  const header = 10;
  const sOff = header, fOff = sOff + scriptListB.length, lOff = fOff + featureList.length;
  const head = new W().u16(1).u16(0).u16(sOff).u16(fOff).u16(lOff).bytes();
  return Uint8Array.from([...head, ...scriptListB, ...featureList, ...lookupList]);
}

function checksum(bytes) {
  let sum = 0;
  const n = Math.ceil(bytes.length / 4) * 4;
  for (let i = 0; i < n; i += 4) {
    sum = (sum + (((bytes[i] || 0) << 24) | ((bytes[i + 1] || 0) << 16) | ((bytes[i + 2] || 0) << 8) | (bytes[i + 3] || 0))) >>> 0;
  }
  return sum >>> 0;
}

/** Új tábla hozzáadása (vagy cseréje) egy SFNT bufferhez, ellenőrzőösszegekkel együtt. */
export function addTable(buf, tag, data) {
  const src = new Uint8Array(buf), dv = new DataView(buf);
  const numTables = dv.getUint16(4);
  const tables = [];
  for (let i = 0; i < numTables; i++) {
    const o = 12 + i * 16;
    const t = String.fromCharCode(src[o], src[o + 1], src[o + 2], src[o + 3]);
    if (t === tag) continue;
    const off = dv.getUint32(o + 8), len = dv.getUint32(o + 12);
    tables.push({ tag: t, data: src.slice(off, off + len) });
  }
  tables.push({ tag, data });
  tables.sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));

  const n = tables.length;
  let pow = 1, log = 0;
  while (pow * 2 <= n) { pow *= 2; log++; }
  const dirLen = 12 + n * 16;
  let total = dirLen;
  for (const t of tables) total += Math.ceil(t.data.length / 4) * 4;
  const out = new Uint8Array(total), odv = new DataView(out.buffer);
  out.set(src.slice(0, 4), 0); // sfntVersion
  odv.setUint16(4, n); odv.setUint16(6, pow * 16); odv.setUint16(8, log); odv.setUint16(10, n * 16 - pow * 16);
  let off = dirLen, headOff = -1;
  tables.forEach((t, i) => {
    const o = 12 + i * 16;
    for (let k = 0; k < 4; k++) out[o + k] = t.tag.charCodeAt(k);
    const data = t.data.slice();
    if (t.tag === "head") { data[8] = data[9] = data[10] = data[11] = 0; headOff = off; }
    odv.setUint32(o + 4, checksum(data));
    odv.setUint32(o + 8, off);
    odv.setUint32(o + 12, data.length);
    out.set(data, off);
    off += Math.ceil(data.length / 4) * 4;
  });
  if (headOff >= 0) odv.setUint32(headOff + 8, (0xb1b0afba - checksum(out)) >>> 0);
  return out.buffer;
}
