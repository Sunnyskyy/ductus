// Minimális rétegezett PSD író (RGB, 8 bit, PackBits/RLE tömörítés).
// A Procreate rétegekkel együtt nyitja meg: minden réteg egy átlátszó vászon azonos méretben.

function packBits(row) {
  // PackBits: ismétlődő futások (max 128) és nyers szakaszok (max 128)
  const out = [];
  let i = 0;
  const n = row.length;
  while (i < n) {
    let run = 1;
    while (i + run < n && run < 128 && row[i + run] === row[i]) run++;
    if (run >= 2) {
      out.push(257 - run, row[i]);
      i += run;
      continue;
    }
    const start = i;
    let len = 0;
    while (i < n && len < 128) {
      if (i + 2 < n && row[i] === row[i + 1] && row[i] === row[i + 2]) break;
      i++;
      len++;
    }
    out.push(len - 1);
    for (let k = start; k < start + len; k++) out.push(row[k]);
  }
  return out;
}

class Writer {
  constructor() { this.parts = []; this.size = 0; }
  bytes(arr) { const u = arr instanceof Uint8Array ? arr : Uint8Array.from(arr); this.parts.push(u); this.size += u.length; }
  u8(v) { this.bytes([v & 255]); }
  u16(v) { this.bytes([(v >> 8) & 255, v & 255]); }
  i16(v) { this.u16(v < 0 ? 0x10000 + v : v); }
  u32(v) { this.bytes([(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]); }
  str(s) { this.bytes([...s].map((c) => c.charCodeAt(0) & 255)); }
  blob() { return new Blob(this.parts, { type: "image/vnd.adobe.photoshop" }); }
}

// egy csatorna RLE-kódolva: [sorhosszak (2 bájt/sor)] + adatok
function encodeChannel(px, w, h, off) {
  const counts = new Uint16Array(h);
  const rows = [];
  const row = new Uint8Array(w);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) row[x] = px[(y * w + x) * 4 + off];
    const enc = packBits(row);
    counts[y] = enc.length;
    rows.push(enc);
  }
  return { counts, rows, len: rows.reduce((a, r) => a + r.length, 0) + h * 2 };
}

function pascalName(name) {
  const ascii = name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\x20-\x7e]/g, "?").slice(0, 60);
  const bytes = [ascii.length, ...[...ascii].map((c) => c.charCodeAt(0))];
  while (bytes.length % 4) bytes.push(0);
  return bytes;
}

/** layers: [{name, canvas}] alulról felfelé; mindegyik azonos méretű. */
export function writePSD(layers, background = [255, 255, 255]) {
  const w = layers[0].canvas.width, h = layers[0].canvas.height;
  const data = layers.map((l) => l.canvas.getContext("2d").getImageData(0, 0, w, h).data);

  // rétegrekordok + csatornaadatok előkészítése (A, R, G, B sorrend: -1, 0, 1, 2)
  const chans = data.map((px) => [[-1, 3], [0, 0], [1, 1], [2, 2]].map(([id, off]) => ({ id, ...encodeChannel(px, w, h, off) })));

  const rec = new Writer();
  rec.i16(layers.length);
  layers.forEach((l, i) => {
    rec.u32(0); rec.u32(0); rec.u32(h); rec.u32(w);
    rec.u16(4);
    for (const c of chans[i]) { rec.i16(c.id); rec.u32(c.len + 2); }
    rec.str("8BIM"); rec.str("norm");
    rec.u8(255); rec.u8(0); rec.u8(0); rec.u8(0);
    const name = pascalName(l.name);
    rec.u32(4 + 4 + name.length);
    rec.u32(0); rec.u32(0); rec.bytes(name);
  });
  for (const cs of chans)
    for (const c of cs) {
      rec.u16(1);
      const cnt = new Uint8Array(h * 2);
      c.counts.forEach((v, i) => { cnt[i * 2] = v >> 8; cnt[i * 2 + 1] = v & 255; });
      rec.bytes(cnt);
      for (const r of c.rows) rec.bytes(r);
    }
  if (rec.size % 2) rec.u8(0);

  // összevont kép: a rétegek a háttérszínre komponálva
  const flat = document.createElement("canvas");
  flat.width = w; flat.height = h;
  const fx = flat.getContext("2d");
  fx.fillStyle = `rgb(${background.join(",")})`;
  fx.fillRect(0, 0, w, h);
  for (const l of layers) fx.drawImage(l.canvas, 0, 0);
  const fpx = fx.getImageData(0, 0, w, h).data;
  const merged = [0, 1, 2].map((off) => encodeChannel(fpx, w, h, off));

  const out = new Writer();
  out.str("8BPS"); out.u16(1); out.bytes(new Uint8Array(6)); out.u16(3); out.u32(h); out.u32(w); out.u16(8); out.u16(3);
  out.u32(0); // színmód adatok
  out.u32(0); // képerőforrások
  out.u32(4 + rec.size + 4); // réteg- és maszkinfó
  out.u32(rec.size);
  for (const p of rec.parts) out.bytes(p);
  out.u32(0); // globális maszk
  out.u16(1);
  const cnt = new Uint8Array(h * 2 * 3);
  merged.forEach((m, ci) => m.counts.forEach((v, i) => { cnt[(ci * h + i) * 2] = v >> 8; cnt[(ci * h + i) * 2 + 1] = v & 255; }));
  out.bytes(cnt);
  for (const m of merged) for (const r of m.rows) out.bytes(r);
  return out.blob();
}
