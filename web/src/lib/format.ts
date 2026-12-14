// ================================================================
// format.ts — Format tampilan: tanggal, jam, angka, uang permainan
// ================================================================

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'error' | 'info';

export function fmtDate(v: unknown, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }): string {
  if (v == null || v === '') return '—';
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? String(v) : new Intl.DateTimeFormat('id-ID', opts).format(d);
}

export const fmtDateTime = (v: unknown) => fmtDate(v, { dateStyle: 'medium', timeStyle: 'short' });

export const fmtNumber = (v: unknown) => (Number.isFinite(Number(v)) ? new Intl.NumberFormat('id-ID').format(Number(v)) : '—');

/** Uang permainan Juragan: "Rp1.500". */
export const fmtRp = (v: unknown) => `Rp${fmtNumber(v)}`;

/** "3 menit lalu". */
export function fmtAgo(v: unknown): string {
  const t = new Date(String(v)).getTime();
  if (!Number.isFinite(t)) return '—';
  const s = Math.max(0, (Date.now() - t) / 1000);
  const rtf = new Intl.RelativeTimeFormat('id-ID', { numeric: 'auto' });
  if (s < 60) return rtf.format(-Math.round(s), 'second');
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
  return rtf.format(-Math.round(s / 86400), 'day');
}
