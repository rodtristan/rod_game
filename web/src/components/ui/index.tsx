'use client';
// ================================================================
// ui — Komponen dasar dengan kelas tema Nuxt UI v4 (dashboard-template.nuxt.dev): neutral zinc,
// primary green, ukuran default "md" Nuxt (px-2.5 py-1.5 text-sm, ikon size-5). Tanpa dependensi UI eksternal.
// Slot & varian disalin dari nuxt/ui src/theme/{button,badge,card,modal,slideover,dropdown-menu,
// tabs,page-card,kbd,pagination}.ts — ubah di sini agar seluruh halaman ikut.
// ================================================================

import { FALLBACK_ICON, ICONS } from './icons.generated';
import Link from 'next/link';
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type CSSProperties,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import type { Tone } from '@/lib/format';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

// ── Icon ──────────────────────────────────────────────────────────────

export function Icon({ name, className = 'size-5', strokeWidth }: { name: string | null | undefined; className?: string; strokeWidth?: number }) {
  // registri statis (scripts/gen-icon-registry.js) — nama tak terdaftar → circle (BACKLOG §PERF-2)
  const Svg = name && Object.hasOwn(ICONS, name) ? ICONS[name] : FALLBACK_ICON;
  return <Svg className={cx('shrink-0', className)} strokeWidth={strokeWidth} aria-hidden="true" />;
}

// ── Button ────────────────────────────────────────────────────────────
type Variant = 'solid' | 'outline' | 'soft' | 'subtle' | 'ghost' | 'link';
type Color = 'primary' | 'neutral' | 'error';

const FOCUS = 'focus-visible:outline-3 focus-visible:outline-offset-0';
const VARIANTS: Record<Color, Record<Variant, string>> = {
  primary: {
    solid: `text-inverted bg-primary hover:bg-primary/75 active:bg-primary/75 outline-primary/25 ${FOCUS}`,
    outline: `ring ring-inset ring-primary/50 text-primary hover:bg-primary/10 active:bg-primary/10 outline-primary/25 ${FOCUS}`,
    soft: `text-primary bg-primary/10 hover:bg-primary/15 active:bg-primary/15 outline-primary/25 ${FOCUS}`,
    subtle: `text-primary ring ring-inset ring-primary/25 bg-primary/10 hover:bg-primary/15 active:bg-primary/15 outline-primary/25 ${FOCUS}`,
    ghost: `text-primary hover:bg-primary/10 active:bg-primary/10 outline-primary/25 ${FOCUS}`,
    link: 'text-primary hover:text-primary/75 px-0',
  },
  neutral: {
    solid: `text-inverted bg-inverted hover:opacity-90 active:opacity-90 outline-(--ui-border-inverted)/25 ${FOCUS}`,
    outline: `ring ring-inset ring-accented text-default bg-default hover:bg-elevated active:bg-elevated outline-(--ui-border-inverted)/25 ${FOCUS}`,
    soft: `text-default bg-elevated hover:bg-accented active:bg-accented outline-(--ui-border-inverted)/25 ${FOCUS}`,
    subtle: `ring ring-inset ring-accented text-default bg-elevated hover:bg-accented active:bg-accented outline-(--ui-border-inverted)/25 ${FOCUS}`,
    ghost: `text-default hover:bg-elevated active:bg-elevated outline-(--ui-border-inverted)/25 ${FOCUS}`,
    link: 'text-muted hover:text-default px-0',
  },
  error: {
    solid: `text-inverted bg-error hover:bg-error/75 active:bg-error/75 outline-error/25 ${FOCUS}`,
    outline: `ring ring-inset ring-error/50 text-error hover:bg-error/10 outline-error/25 ${FOCUS}`,
    soft: `text-error bg-error/10 hover:bg-error/15 outline-error/25 ${FOCUS}`,
    subtle: `text-error ring ring-inset ring-error/25 bg-error/10 hover:bg-error/15 outline-error/25 ${FOCUS}`,
    ghost: `text-error hover:bg-error/10 outline-error/25 ${FOCUS}`,
    link: 'text-error hover:text-error/75 px-0',
  },
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  color?: Color;
  /** xs = Nuxt "xs", sm (default) = Nuxt "md", md = Nuxt "lg". */
  size?: 'xs' | 'sm' | 'md';
  icon?: string;
  trailingIcon?: string;
  loading?: boolean;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'solid', color = 'primary', size = 'sm', icon, trailingIcon, loading, block, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  const square = children === undefined || children === null || children === false;
  const sizes = {
    xs: square ? 'p-1 text-xs' : 'px-2 py-1 text-xs gap-1',
    sm: square ? 'p-1.5 text-sm' : 'px-2.5 py-1.5 text-sm gap-1.5',
    md: square ? 'p-2 text-sm' : 'px-3 py-2 text-sm gap-2',
  };
  const iconSize = size === 'xs' ? 'size-4' : 'size-5';
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-75',
        sizes[size],
        VARIANTS[color][variant],
        block && 'w-full justify-center',
        className,
      )}
      {...rest}
    >
      {loading ? <Icon name="loader-circle" className={cx(iconSize, 'animate-spin')} /> : icon && <Icon name={icon} className={iconSize} />}
      {!square && <span className="truncate">{children}</span>}
      {trailingIcon && <Icon name={trailingIcon} className={cx(iconSize, block && 'ms-auto')} />}
    </button>
  );
});

// ── Kbd, Avatar, Chip ─────────────────────────────────────────────────
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-sm bg-default px-1 font-sans text-[11px] font-medium text-highlighted ring ring-inset ring-accented">
      {children}
    </kbd>
  );
}

export function Avatar({ name, src, size = 'md', className }: { name: string; src?: string | null; size?: '2xs' | 'xs' | 'sm' | 'md' | 'lg'; className?: string }) {
  const sz = { '2xs': 'size-5 text-[10px]', xs: 'size-6 text-xs', sm: 'size-7 text-sm', md: 'size-8 text-base', lg: 'size-9 text-lg' }[size];
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
  return (
    <span className={cx('inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-elevated align-middle', sz, className)}>
      {src ? <img src={src} alt={name} className="size-full rounded-[inherit] object-cover" /> : <span className="truncate font-medium leading-none text-muted">{initials || '?'}</span>}
    </span>
  );
}

/** Titik penanda (UChip inset) di pojok kanan atas anaknya. */
export function Chip({ show = true, children }: { show?: boolean; children: ReactNode }) {
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center">
      {children}
      {show && <span className="absolute right-0 top-0 size-2 rounded-full bg-error ring-2 ring-[var(--ui-bg)]" />}
    </span>
  );
}

// ── Field wrapper, Input, Select, Textarea ───────────────────────────
export function Field({ label, hint, error, required, children, className }: { label?: ReactNode; hint?: ReactNode; error?: string | null; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={cx('flex flex-col text-sm', className)}>
      {label && (
        <span className="mb-1 block font-medium text-default">
          {label}
          {required && <span className="ms-0.5 text-error">*</span>}
        </span>
      )}
      {children}
      {error ? <span className="mt-2 text-sm text-error">{error}</span> : hint ? <span className="mt-2 text-sm text-muted">{hint}</span> : null}
    </label>
  );
}

const control =
  'rounded-md border-0 bg-default px-2.5 py-1.5 text-sm text-highlighted ring ring-inset ring-accented placeholder:text-dimmed transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-75';

/** `w-full` bawaan hanya bila pemanggil tidak memberi lebar sendiri — `cx` tidak menggabung kelas Tailwind yang bentrok. */
const fill = (className?: string) => (/(^|\s)w-/.test(className ?? '') ? null : 'w-full');

// ── Input tanggal / jam / bulan (BACKLOG §UX2-4, UX2-11) ─────────────
// Semua <Input type="date|datetime-local|time|month"> lewat sini: ikon, teks "Pilih …" saat kosong (iOS menampilkan input
// tanggal kosong tanpa petunjuk apa pun), klik di mana saja membuka pemilih, tombol kosongkan bila tidak wajib.
const DATE_HINT: Record<string, [string, string, string]> = {
  date: ['Pilih tanggal', 'Pick a date', '选择日期'],
  'datetime-local': ['Pilih tanggal & jam', 'Pick date & time', '选择日期和时间'],
  time: ['Pilih jam', 'Pick a time', '选择时间'],
  month: ['Pilih bulan', 'Pick a month', '选择月份'],
};
const CLEAR_TEXT: [string, string, string] = ['Kosongkan', 'Clear', '清空'];
/** Bahasa aktif dari <html lang> (diisi I18nProvider) → indeks [id, en, zh]. */
const langIndex = () => {
  const l = typeof document === 'undefined' ? 'id' : document.documentElement.lang;
  return l.startsWith('en') ? 1 : l.startsWith('zh') ? 2 : 0;
};

const DateInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { clearable?: boolean }>(function DateInput(
  { className, type = 'date', value, defaultValue, onChange, placeholder, required, disabled, readOnly, clearable: allowClear = true, ...rest },
  ref,
) {
  const inner = useRef<HTMLInputElement | null>(null);
  const [own, setOwn] = useState(defaultValue == null ? '' : String(defaultValue));
  const current = value !== undefined ? (value == null ? '' : String(value)) : own;
  const clearable = allowClear && !!current && !required && !disabled && !readOnly;
  const clear = () => {
    const el = inner.current;
    if (!el) return;
    // setter asli + event "input" → React menerima perubahan seperti ketikan pengguna (onChange pemanggil terpanggil)
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, '');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  return (
    <span className={cx('lx-date relative inline-flex items-center', fill(className), className)}>
      <Icon name={type === 'time' ? 'clock' : 'calendar'} className="pointer-events-none absolute start-2.5 z-10 size-4 text-dimmed" />
      <input
        ref={(el) => {
          inner.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
        type={type}
        value={value}
        defaultValue={defaultValue}
        required={required}
        disabled={disabled}
        readOnly={readOnly}
        data-empty={current ? undefined : ''}
        onChange={(e) => {
          setOwn(e.target.value);
          onChange?.(e);
        }}
        className={cx(control, 'w-full ps-8', clearable && 'pe-8')}
        {...rest}
      />
      <span className="lx-date-hint pointer-events-none absolute start-8 truncate text-sm text-dimmed">{placeholder ?? (DATE_HINT[type] ?? DATE_HINT.date)[langIndex()]}</span>
      {clearable && (
        <button type="button" aria-label={CLEAR_TEXT[langIndex()]} title={CLEAR_TEXT[langIndex()]} onClick={clear} className="absolute end-1.5 z-10 rounded p-0.5 text-dimmed hover:text-highlighted">
          <Icon name="x" className="size-4" />
        </button>
      )}
    </span>
  );
});

const DATE_TYPES = new Set(['date', 'datetime-local', 'time', 'month']);

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { icon?: string; clearable?: boolean }>(function Input(
  { className, icon, clearable, ...rest },
  ref,
) {
  // clearable (tanggal): tombol kosongkan — false untuk field wajib yang tidak memakai atribut required bawaan browser
  if (rest.type && DATE_TYPES.has(rest.type)) return <DateInput ref={ref} className={className} clearable={clearable} {...rest} />;
  if (!icon) return <input ref={ref} className={cx(control, fill(className), className)} {...rest} />;
  return (
    <span className={cx('relative inline-flex items-center', fill(className), className)}>
      <Icon name={icon} className="pointer-events-none absolute start-2.5 size-5 text-dimmed" />
      <input ref={ref} className={cx(control, 'w-full ps-9')} {...rest} />
    </span>
  );
});

// ── Input angka berpemisah ribuan: harga, persen, jumlah (BACKLOG §UX2-9, UX2-10) ──
/** Pemisah ribuan & desimal bahasa aktif: id → "." dan ",", en / zh → "," dan ".". */
export function numberSeparators(): { group: string; decimal: string; locale: string } {
  const locale = ['id-ID', 'en-US', 'zh-CN'][langIndex()];
  const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
  return { locale, group: parts.find((p) => p.type === 'group')?.value ?? '.', decimal: parts.find((p) => p.type === 'decimal')?.value ?? ',' };
}

/** Teks ketikan → teks berpemisah ribuan (hanya angka, satu pemisah desimal, minus di depan bila diizinkan). */
function groupTyped(raw: string, group: string, decimal: string, decimals: number, negative: boolean): string {
  const neg = negative && raw.trim().startsWith('-');
  const clean = [...raw].filter((c) => (c >= '0' && c <= '9') || c === decimal).join('');
  const [int = '', ...rest] = clean.split(decimal);
  const whole = int.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, group);
  const frac = rest.length && decimals > 0 ? decimal + rest.join('').slice(0, decimals) : '';
  return `${neg ? '-' : ''}${whole}${frac}`;
}
function toText(v: number | null, group: string, decimal: string, decimals: number): string {
  if (v == null || !Number.isFinite(v)) return '';
  // toFixed menghindari notasi eksponen; nol di ujung desimal dibuang
  const plain = Math.abs(v).toFixed(decimals).replace(/\.?0+$/, (m) => (m.startsWith('.') ? '' : m));
  return `${v < 0 ? '-' : ''}${groupTyped(plain.replace('.', decimal), group, decimal, decimals, false)}`;
}
function toNumber(text: string, group: string, decimal: string): number | null {
  const s = text.split(group).join('').replace(decimal, '.');
  if (s === '' || s === '-' || s === '.' || s === '-.') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export interface NumberInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'prefix'> {
  /** Angka (atau teks angka dari API); kosong = null. */
  value: number | string | null | undefined;
  onChange: (v: number | null) => void;
  /** Teks di depan (mis. "Rp") / di belakang (mis. "%"). */
  prefix?: string;
  suffix?: string;
  /** Jumlah angka di belakang koma yang boleh diketik (default 2; 0 = bilangan bulat). */
  decimals?: number;
  negative?: boolean;
}

/**
 * Input angka yang tampil berpemisah ribuan sambil diketik ("1.250.000,50"); nilai ke pemanggil tetap angka.
 * Tidak pernah menghasilkan NaN: teks yang bukan angka dibuang saat diketik, kosong → null.
 */
export function NumberInput({ value, onChange, prefix, suffix, decimals = 2, negative = false, className, onBlur, ...rest }: NumberInputProps) {
  const { group, decimal } = numberSeparators();
  const parsed = value == null || value === '' ? null : Number(value);
  const num = parsed != null && Number.isFinite(parsed) ? parsed : null;
  const [text, setText] = useState(() => toText(num, group, decimal, decimals));
  const el = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  // nilai dari luar berubah (muat data, reset form) → teks menyusul; selama mengetik nilainya sama sehingga teks tidak diganti
  const [seen, setSeen] = useState(num);
  if (num !== seen) {
    setSeen(num);
    if (toNumber(text, group, decimal) !== num) setText(toText(num, group, decimal, decimals));
  }
  useEffect(() => {
    if (caret.current == null || !el.current) return;
    el.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [text]);
  return (
    <span className={cx('relative inline-flex items-center', fill(className), className)}>
      {prefix && <span className="pointer-events-none absolute start-2.5 text-sm text-dimmed">{prefix}</span>}
      <input
        ref={el}
        inputMode={decimals > 0 ? 'decimal' : 'numeric'}
        autoComplete="off"
        value={text}
        onChange={(e) => {
          const raw = e.target.value;
          const next = groupTyped(raw, group, decimal, decimals, negative);
          // posisi kursor dipertahankan menurut jumlah karakter bukan-pemisah di kirinya (pemisah ribuan bisa bertambah / berkurang)
          const left = [...raw.slice(0, e.target.selectionStart ?? raw.length)].filter((c) => (c >= '0' && c <= '9') || c === decimal || c === '-').length;
          let pos = 0;
          for (let counted = 0; pos < next.length && counted < left; pos++) if (next[pos] !== group) counted++;
          caret.current = pos;
          setText(next);
          const n = toNumber(next, group, decimal);
          setSeen(n);
          onChange(n);
        }}
        onBlur={(e) => {
          setText(toText(toNumber(text, group, decimal), group, decimal, decimals));
          onBlur?.(e);
        }}
        className={cx(control, 'w-full text-right tabular-nums', prefix && 'ps-9', suffix && 'pe-8')}
        {...rest}
      />
      {suffix && <span className="pointer-events-none absolute end-2.5 text-sm text-dimmed">{suffix}</span>}
    </span>
  );
}

/** Input harga / nominal uang — komponen global semua ERP (BACKLOG §UX2-10). */
export function MoneyInput({ currency = 'Rp', ...rest }: Omit<NumberInputProps, 'prefix'> & { currency?: string }) {
  return <NumberInput prefix={currency} {...rest} />;
}

/** Input persen (mis. tarif pajak 11 %). */
export function PercentInput(props: Omit<NumberInputProps, 'suffix'>) {
  return <NumberInput suffix="%" {...props} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={cx('relative inline-flex items-center', fill(className), className)}>
      <select className={cx(control, 'w-full appearance-none pe-9')} {...rest}>
        {children}
      </select>
      <Icon name="chevron-down" className="pointer-events-none absolute end-2.5 size-5 text-dimmed" />
    </span>
  );
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(control, fill(className), 'min-h-20', className)} {...rest} />;
}

export function Checkbox({ label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode }) {
  return (
    <label className="inline-flex items-center gap-2 text-sm font-medium text-default">
      <input type="checkbox" className="size-4 rounded-sm accent-[var(--ui-primary)]" {...rest} />
      {label}
    </label>
  );
}

// ── Badge (variant subtle, size md) ──────────────────────────────────
const TONES: Record<Tone, string> = {
  neutral: 'bg-elevated text-default ring-accented',
  primary: 'bg-primary/10 text-primary ring-primary/25',
  success: 'bg-success/10 text-success ring-success/25',
  warning: 'bg-warning/10 text-warning ring-warning/25',
  error: 'bg-error/10 text-error ring-error/25',
  info: 'bg-info/10 text-info ring-info/25',
};

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ring ring-inset', TONES[tone], className)}>{children}</span>;
}

// ── Card (UCard variant outline) & layout ────────────────────────────
export function Card({ title, description, actions, children, className, bodyClassName }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cx('divide-y divide-default overflow-hidden rounded-lg bg-default ring ring-default', className)}>
      {(title || actions) && (
        // layar sempit: judul & keterangan di atas, aksi di bawahnya (boleh membungkus) — BACKLOG §UX2-2
        <header className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0 sm:flex-1 sm:basis-48">
            {title && <h3 className="truncate font-semibold text-highlighted">{title}</h3>}
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
          {actions && <div className="flex max-w-full min-w-0 flex-wrap items-center gap-1.5">{actions}</div>}
        </header>
      )}
      <div className={cx('p-4 sm:p-6', bodyClassName)}>{children}</div>
    </section>
  );
}

export function Empty({ icon = 'inbox', title, description, action }: { icon?: string; title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-6 text-center">
      <Icon name={icon} className="size-10 text-dimmed" strokeWidth={1.5} />
      <p className="text-sm font-medium text-highlighted">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted">{description}</p>}
      {action}
    </div>
  );
}

export function Spinner({ className = 'size-5' }: { className?: string }) {
  return <Icon name="loader-circle" className={cx('animate-spin text-muted', className)} />;
}

export function Alert({ tone = 'error', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  const icon = tone === 'error' ? 'circle-alert' : tone === 'success' ? 'circle-check' : tone === 'warning' ? 'triangle-alert' : 'info';
  return (
    <div className={cx('flex items-start gap-2.5 rounded-lg p-4 text-sm ring ring-inset', TONES[tone], className)} role="alert">
      <Icon name={icon} className="size-5" />
      <div className="min-w-0 flex-1 font-medium">{children}</div>
    </div>
  );
}

// ── Tabs (UNavigationMenu horizontal + highlight, seperti toolbar halaman Settings template) ──
/** `tone` = kelas warna teks tab (mis. jenis menu modul gaya Accurate, lib/apps.ts KIND_CLASS) — aktif tetap bergaris bawah. */
export function Tabs<T extends string>({ items, value, onChange, className }: { items: { value: T; label: ReactNode; icon?: string; badge?: ReactNode; tone?: string; title?: string }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cx('-mx-1 flex min-w-0 items-center gap-1.5 self-stretch overflow-x-auto', className)} role="tablist">
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            role="tab"
            aria-selected={active}
            title={it.title}
            onClick={() => onChange(it.value)}
            className={cx(
              'group relative isolate flex h-full shrink-0 items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium transition-colors',
              'before:absolute before:inset-x-px before:inset-y-2 before:-z-10 before:rounded-md before:transition-colors',
              'after:absolute after:inset-x-2.5 after:bottom-0 after:block after:h-px after:rounded-full after:transition-colors',
              it.tone
                ? cx(it.tone, active ? 'before:bg-elevated after:bg-current' : 'opacity-80 hover:opacity-100 hover:before:bg-elevated/50')
                : active
                  ? 'text-primary after:bg-primary'
                  : 'text-muted hover:text-highlighted hover:before:bg-elevated/50',
            )}
          >
            {it.icon && <Icon name={it.icon} className={cx('size-5', it.tone ? 'text-current' : active ? 'text-primary' : 'text-dimmed group-hover:text-default')} />}
            <span className="truncate">{it.label}</span>
            {it.badge}
          </button>
        );
      })}
    </div>
  );
}

// ── Modal / Slideover ─────────────────────────────────────────────────
function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
}

const OVERLAY = 'fixed inset-0 z-50 bg-elevated/75';

export function Modal({ open, onClose, title, description, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEscape(open, onClose);
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div className={cx(OVERLAY, 'flex items-start justify-center overflow-y-auto p-4 sm:items-center')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" className={cx('relative flex w-full flex-col divide-y divide-default rounded-lg bg-default shadow-lg ring ring-default', wide ? 'max-w-3xl' : 'max-w-lg')}>
        <header className="flex min-h-16 items-center gap-1.5 p-4 pe-14 sm:px-6">
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-highlighted">{title}</h2>
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
          <Button variant="ghost" color="neutral" icon="x" aria-label="Tutup" onClick={onClose} className="absolute end-4 top-4" />
        </header>
        <div className="max-h-[70dvh] flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>
        {footer && <footer className="flex flex-wrap items-center justify-end gap-1.5 p-4 sm:px-6">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function Slideover({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEscape(open, onClose);
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div className={cx(OVERLAY, 'flex justify-end')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside role="dialog" aria-modal="true" className={cx('relative flex h-full w-full flex-col divide-y divide-default bg-default shadow-lg ring ring-default', wide ? 'max-w-3xl' : 'max-w-md')}>
        <header className="flex min-h-16 items-center gap-1.5 p-4 pe-14 sm:px-6">
          <h2 className="min-w-0 flex-1 truncate font-semibold text-highlighted">{title}</h2>
          <Button variant="ghost" color="neutral" icon="x" aria-label="Tutup" onClick={onClose} className="absolute end-4 top-4" />
        </header>
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && <footer className="flex flex-wrap items-center justify-end gap-1.5 p-4 sm:px-6">{footer}</footer>}
      </aside>
    </div>,
    document.body,
  );
}

// ── Dropdown (UDropdownMenu) ─────────────────────────────────────────
export interface MenuItemDef {
  label: ReactNode;
  icon?: string;
  onSelect?: () => void;
  active?: boolean;
  color?: 'error';
  disabled?: boolean;
  divider?: boolean;
  /** Judul kelompok (tidak bisa diklik), mis. nama user di menu user. */
  type?: 'label';
  /** Konten kiri pengganti ikon (mis. avatar). */
  leading?: ReactNode;
  /** Item centang (mis. kolom tampil) — menu tetap terbuka saat dipilih. */
  checkbox?: boolean;
}

export function Dropdown({
  trigger,
  items,
  align = 'start',
  side = 'bottom',
  className,
  matchWidth,
}: {
  trigger: (open: boolean) => ReactNode;
  items: MenuItemDef[];
  align?: 'start' | 'end' | 'center';
  side?: 'bottom' | 'top' | 'right';
  className?: string;
  /** Lebar menu = lebar pemicu (menu tim / user di sidebar). */
  matchWidth?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<CSSProperties>({ visibility: 'hidden' });
  // menu dirender di body (portal) dengan posisi fixed: tidak terpotong wadah overflow (tabel bergulir, kartu) & selalu di atas
  const place = useCallback(() => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const p: CSSProperties = { position: 'fixed' };
    if (side === 'right') Object.assign(p, { left: r.right + 8, top: r.top, maxHeight: vh - r.top - 8 });
    else {
      if (matchWidth) Object.assign(p, { left: r.left, width: r.width });
      else if (align === 'end') p.right = Math.max(8, vw - r.right);
      else if (align === 'center') Object.assign(p, { left: r.left + r.width / 2, transform: 'translateX(-50%)' });
      else p.left = Math.max(8, r.left);
      const below = vh - r.bottom - 16;
      const above = r.top - 16;
      // ruang bawah sempit & atas lebih lega (baris terakhir tabel, layar HP) → buka ke atas
      if (side === 'top' || (below < 200 && above > below)) Object.assign(p, { bottom: vh - r.top + 8, maxHeight: above });
      else Object.assign(p, { top: r.bottom + 8, maxHeight: below });
    }
    setPos(p);
  }, [align, side, matchWidth]);
  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !menuRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('mousedown', h);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('mousedown', h);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);
  useEscape(open, () => setOpen(false));
  return (
    <div ref={ref} className={cx('relative', className)} data-state={open ? 'open' : 'closed'}>
      <div onClick={() => setOpen((o) => !o)}>{trigger(open)}</div>
      {open &&
        createPortal(
        <div
          ref={menuRef}
          role="menu"
          style={pos}
          className={cx(
            'z-[60] flex max-h-[70vh] flex-col overflow-y-auto rounded-md bg-default p-1 shadow-lg ring ring-default',
            !matchWidth && 'min-w-48',
          )}
        >
          {items.map((it, i) =>
            it.divider ? (
              <div key={i} className="-mx-1 my-1 h-px bg-[var(--ui-border)]" />
            ) : it.type === 'label' ? (
              <div key={i} className="flex min-w-0 items-center gap-1.5 px-2 py-1.5 text-xs font-semibold text-highlighted">
                {it.leading ?? (it.icon && <Icon name={it.icon} className="size-5" />)}
                <span className="truncate">{it.label}</span>
              </div>
            ) : (
              <button
                key={i}
                role={it.checkbox ? 'menuitemcheckbox' : 'menuitem'}
                aria-checked={it.checkbox ? Boolean(it.active) : undefined}
                disabled={it.disabled}
                onClick={() => {
                  if (!it.checkbox) setOpen(false);
                  it.onSelect?.();
                }}
                className={cx(
                  'group relative flex w-full select-none items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-75',
                  it.color === 'error' ? 'text-error hover:bg-error/10' : 'text-default hover:bg-elevated/50 hover:text-highlighted',
                )}
              >
                {it.leading ?? (it.icon && <Icon name={it.icon} className={cx('size-5', it.color === 'error' ? 'text-error' : 'text-dimmed group-hover:text-default')} />)}
                <span className="min-w-0 flex-1 truncate">{it.label}</span>
                {it.active && <Icon name="check" className="size-5" />}
              </button>
            ),
          )}
        </div>,
          document.body,
        )}
    </div>
  );
}

// ── Pagination (UPagination: kontrol + nomor halaman) ────────────────
export function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  if (pages <= 1) return null;
  const nums: (number | '…')[] = [];
  const add = (n: number | '…') => nums[nums.length - 1] !== n && nums.push(n);
  for (let p = 1; p <= pages; p++) {
    if (p === 1 || p === pages || Math.abs(p - page) <= 1) add(p);
    else add('…');
  }
  const btn = (icon: string, to: number, label: string) => (
    <Button variant="outline" color="neutral" icon={icon} aria-label={label} disabled={to < 1 || to > pages || to === page} onClick={() => onChange(to)} />
  );
  return (
    <nav className="flex items-center gap-1" aria-label="Pagination">
      {btn('chevrons-left', 1, 'First')}
      {btn('chevron-left', page - 1, 'Prev')}
      {nums.map((n, i) =>
        n === '…' ? (
          <span key={`e${i}`} className="px-1.5 text-sm text-muted">
            …
          </span>
        ) : (
          <Button key={n} variant={n === page ? 'solid' : 'outline'} color={n === page ? 'primary' : 'neutral'} className="min-w-8 justify-center" onClick={() => onChange(n)}>
            {n}
          </Button>
        ),
      )}
      {btn('chevron-right', page + 1, 'Next')}
      {btn('chevrons-right', pages, 'Last')}
    </nav>
  );
}

// ── Toast (UToast) ────────────────────────────────────────────────────
interface ToastItem {
  id: number;
  tone: Tone;
  message: ReactNode;
}
const ToastContext = createContext<(message: ReactNode, tone?: Tone) => void>(() => undefined);
const TOAST_ICON: Record<Tone, string> = { success: 'circle-check', error: 'circle-alert', warning: 'triangle-alert', info: 'info', primary: 'circle-check', neutral: 'info' };
const TOAST_TEXT: Record<Tone, string> = { success: 'text-success', error: 'text-error', warning: 'text-warning', info: 'text-info', primary: 'text-primary', neutral: 'text-default' };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((message: ReactNode, tone: Tone = 'success') => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, tone, message }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 5000);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100%-2rem)] flex-col gap-2.5 sm:w-96" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto flex items-start gap-2.5 overflow-hidden rounded-lg bg-default p-4 shadow-lg ring ring-default">
            <Icon name={TOAST_ICON[t.tone]} className={cx('size-5', TOAST_TEXT[t.tone])} />
            <div className="min-w-0 flex-1 text-sm font-medium text-highlighted">{t.message}</div>
            <button aria-label="Tutup" onClick={() => setItems((x) => x.filter((y) => y.id !== t.id))} className="text-dimmed hover:text-default">
              <Icon name="x" className="size-5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

// ── Kartu statistik (HomeStats: UPageCard subtle dalam UPageGrid lg:gap-px) ──
const STAT_ICON: Record<Tone, string> = {
  primary: 'bg-primary/10 ring-primary/25 text-primary',
  success: 'bg-success/10 ring-success/25 text-success',
  warning: 'bg-warning/10 ring-warning/25 text-warning',
  error: 'bg-error/10 ring-error/25 text-error',
  info: 'bg-info/10 ring-info/25 text-info',
  neutral: 'bg-elevated ring-accented text-default',
};

/** Grid kartu statistik: menyatu di layar lebar seperti beranda template. */
export function StatGrid({ children, cols = 4, className }: { children: ReactNode; cols?: 3 | 4 | 6; className?: string }) {
  const lg = { 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 6: 'sm:grid-cols-3 lg:grid-cols-6' }[cols];
  return <div className={cx('grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:gap-px', lg, className)}>{children}</div>;
}

export function StatCard({ icon, label, value, hint, tone = 'primary', badge, href }: { icon: string; label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: Tone; badge?: ReactNode; href?: string }) {
  const root = cx(
    'relative flex rounded-lg bg-elevated/50 ring ring-default transition lg:rounded-none lg:first:rounded-l-lg lg:last:rounded-r-lg',
    href && 'outline-primary/25 hover:z-1 hover:bg-elevated hover:ring-accented focus-visible:outline-3',
  );
  const body = (
      <div className="flex flex-1 flex-col items-start gap-y-1.5 p-4 sm:p-6">
        {/* template: ikon selalu primary; hanya nada peringatan yang diwarnai */}
        <span className={cx('mb-1 inline-flex items-center rounded-full p-2.5 ring ring-inset', STAT_ICON[tone === 'warning' || tone === 'error' ? tone : 'primary'])}>
          <Icon name={icon} className="size-5" />
        </span>
        <p className="text-xs font-normal uppercase text-muted">{label}</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-2xl font-semibold text-highlighted">{value}</span>
          {badge}
        </div>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
  );
  return href ? (
    <Link href={href} className={root}>
      {body}
    </Link>
  ) : (
    <div className={root}>{body}</div>
  );
}

/**
 * Latar halaman login: grid tipis yang memudar + garis "aliran data" berdenyut + cahaya lembut (SVG + CSS, tanpa JS).
 * Warna mengikuti token tema (terang / gelap); animasi berhenti bila pengguna memilih "kurangi gerakan".
 * Induk wajib `relative isolate overflow-hidden` (SVG di z-index -1 di belakang konten).
 */
export function AuthBackdrop() {
  const lines = ['M-60 640C240 640 330 430 600 430S960 230 1260 230', 'M-60 280C210 280 390 520 650 520S990 650 1260 610', 'M180 860C250 610 520 650 600 410S770 90 910 -60'];
  return (
    <svg className="lx-auth-bg" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="lx-auth-grid" width="44" height="44" patternUnits="userSpaceOnUse">
          <path d="M44 0H0V44" fill="none" stroke="currentColor" strokeWidth="1" />
        </pattern>
        <radialGradient id="lx-auth-fade" cx="50%" cy="45%" r="62%">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lx-auth-glow">
          <stop offset="0" className="lx-auth-glow-stop" />
          <stop offset="1" className="lx-auth-glow-stop" stopOpacity="0" />
        </radialGradient>
        <mask id="lx-auth-mask">
          <rect width="1200" height="800" fill="url(#lx-auth-fade)" />
        </mask>
      </defs>
      <circle className="lx-auth-glow" cx="600" cy="300" r="340" fill="url(#lx-auth-glow)" />
      <g mask="url(#lx-auth-mask)">
        <rect width="1200" height="800" fill="url(#lx-auth-grid)" />
        <g fill="none" strokeWidth="1.5" strokeLinecap="round">
          {lines.map((d) => (
            <path key={d} className="lx-auth-line" d={d} />
          ))}
          {lines.map((d) => (
            <path key={`p${d}`} className="lx-auth-pulse" d={d} pathLength={1000} />
          ))}
        </g>
      </g>
    </svg>
  );
}
