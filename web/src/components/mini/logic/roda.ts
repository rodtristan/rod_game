// ================================================================
// roda.ts — Aturan Roda Undian: pemenang ditentukan dulu (crypto), lalu animasi diarahkan ke potongan pemenang.
// Sudut searah jarum jam dari atas; penunjuk di atas.
// ================================================================
export interface Entry {
  label: string;
  weight: number;
  color?: string;
  stock?: number;
}
export const MIN_ENTRIES = 2;
export const MAX_ENTRIES = 100;

/** Bilangan acak [0, 1) dari crypto.getRandomValues (53 bit). */
export function cryptoRandom(): number {
  const a = new Uint32Array(2);
  crypto.getRandomValues(a);
  return (a[0] * 2 ** 21 + (a[1] >>> 11)) / 2 ** 53;
}

/** Pemenang berbobot: peluang = bobot / total bobot. */
export function pickWinner(entries: readonly Entry[], rnd: () => number = cryptoRandom): number {
  const total = entries.reduce((s, e) => s + e.weight, 0);
  let r = rnd() * total;
  for (let i = 0; i < entries.length; i++) {
    r -= entries[i].weight;
    if (r < 0) return i;
  }
  return entries.length - 1;
}

/** Potongan roda (derajat), besar sebanding bobot. */
export function slices(entries: readonly Entry[]) {
  const total = entries.reduce((s, e) => s + e.weight, 0);
  let a = 0;
  return entries.map((e) => {
    const start = a;
    a += (e.weight / total) * 360;
    return { start, end: a };
  });
}

/** Rumus putaran: target acak di potongan pemenang (sisa 10% tiap tepi) → tambahan rotasi. */
export function spinDelta(rotation: number, s: { start: number; end: number }, turns: number, rnd: () => number = cryptoRandom) {
  const w = s.end - s.start;
  const target = s.start + w * 0.1 + rnd() * w * 0.8;
  return 360 * turns + (((360 - target - (rotation % 360)) % 360) + 360) % 360;
}

/** Potongan yang berada di bawah penunjuk untuk rotasi tertentu (dipakai tes: harus = pemenang). */
export function atPointer(rotation: number, sl: readonly { start: number; end: number }[]) {
  const a = (((360 - (rotation % 360)) % 360) + 360) % 360;
  const i = sl.findIndex((s) => a >= s.start && a < s.end);
  return i < 0 ? sl.length - 1 : i;
}

const isNum = (s: string) => /^\d+(?:[.,]\d+)?$/.test(s);
const isColor = (s: string) => /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(s);
/**
 * Baca daftar: satu isi per baris. Format "Nama" atau "Nama, bobot, #warna, stok" (pemisah koma, titik koma, atau tab;
 * kolom tambahan boleh dilewati). Baris kosong & baris judul CSV (nama,bobot…) diabaikan.
 */
export function parseList(text: string): Entry[] {
  const out: Entry[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/\s*[,;\t]\s*/);
    let k = parts.findIndex((p, i) => i > 0 && (isNum(p) || isColor(p)));
    if (k < 0) k = parts.length;
    const label = parts.slice(0, k).join(', ').replace(/^"|"$/g, '').trim();
    if (!label || (/^(nama|name|label)$/i.test(parts[0]) && /^(bobot|weight)$/i.test(parts[1] ?? ''))) continue;
    const e: Entry = { label, weight: 1 };
    const nums = parts.slice(k).filter(isNum).map((p) => Number(p.replace(',', '.')));
    const color = parts.slice(k).find(isColor);
    if (nums[0] > 0) e.weight = nums[0];
    if (nums[1] !== undefined) e.stock = Math.floor(nums[1]);
    if (color) e.color = color;
    out.push(e);
  }
  return out;
}
export function serialize(entries: readonly Entry[]): string {
  return entries.map((e) => [e.label, ...(e.weight !== 1 || e.color || e.stock !== undefined ? [String(e.weight)] : []), ...(e.color ? [e.color] : []), ...(e.stock !== undefined ? [String(e.stock)] : [])].join(', ')).join('\n');
}
