'use client';
// ================================================================
// theme.tsx — Tema terang / gelap / sistem (class "dark" di <html>) + variasi warna (data-accent, BACKLOG §UX7)
// ================================================================

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';
const KEY = 'rodgame.theme';

/** Variasi warna utama (token di app/globals.css `[data-accent=…]`); 'green' = bawaan (tanpa atribut). */
export type Accent = 'green' | 'blue' | 'purple' | 'yellow' | 'orange' | 'teal' | 'pink' | 'nova';
const ACCENT_KEY = 'rodgame.accent';
export const ACCENTS: { code: Accent; swatch: string }[] = [
  { code: 'green', swatch: '#00c16a' },
  { code: 'blue', swatch: '#3b82f6' },
  { code: 'purple', swatch: '#8b5cf6' },
  { code: 'yellow', swatch: '#eab308' },
  { code: 'orange', swatch: '#f97316' },
  { code: 'teal', swatch: '#14b8a6' },
  { code: 'pink', swatch: '#ec4899' },
  { code: 'nova', swatch: 'linear-gradient(135deg, #7c3aed, #c026d3 55%, #0891b2)' },
];
const isAccent = (v: unknown): v is Accent => ACCENTS.some((a) => a.code === v);

/** Skrip inline <head>: pasang class dark + data-accent sebelum paint + data-embed bila di dalam iframe web Lunox lain (BACKLOG §W3). */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${KEY}")||"system";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);var a=localStorage.getItem("${ACCENT_KEY}");if(a&&a!=="green")document.documentElement.dataset.accent=a;if(window.self!==window.top)document.documentElement.dataset.embed="1"}catch(e){}})()`;

interface ThemeValue {
  mode: ThemeMode;
  dark: boolean;
  setMode: (m: ThemeMode) => void;
  accent: Accent;
  setAccent: (a: Accent) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);

function systemDark() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function stored(key: string) {
  try {
    return typeof window === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* abaikan */
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => (stored(KEY) as ThemeMode | null) ?? 'system');
  const [dark, setDark] = useState(() => mode === 'dark' || (mode === 'system' && systemDark()));
  const [accent, setAccentState] = useState<Accent>(() => {
    const a = stored(ACCENT_KEY);
    return isAccent(a) ? a : 'green';
  });

  useEffect(() => {
    const apply = () => {
      const d = mode === 'dark' || (mode === 'system' && systemDark());
      setDark(d);
      document.documentElement.classList.toggle('dark', d);
    };
    apply();
    if (mode !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [mode]);

  useEffect(() => {
    if (accent === 'green') delete document.documentElement.dataset.accent;
    else document.documentElement.dataset.accent = accent;
  }, [accent]);

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    store(KEY, m);
  }, []);

  const setAccent = useCallback((a: Accent) => {
    setAccentState(a);
    store(ACCENT_KEY, a);
  }, []);

  return (
    <ThemeContext.Provider value={{ mode, dark, setMode, accent, setAccent }}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeValue {
  const v = useContext(ThemeContext);
  if (!v) throw new Error('useTheme harus dipakai di dalam <ThemeProvider>');
  return v;
}

/** Deret bulatan pilihan warna (menu user). `t` = penerjemah web (kunci `shell.accent`, `accent.<kode>` di i18n-shared). */
export function AccentSwatches({ t }: { t: (key: string) => string }) {
  const { accent, setAccent } = useTheme();
  return (
    <div role="radiogroup" aria-label={t('shell.accent')} className="flex flex-wrap gap-2 py-0.5">
      {ACCENTS.map((a) => {
        const label = t(`accent.${a.code}`);
        const on = accent === a.code;
        return (
          <button
            key={a.code}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            title={label}
            onClick={() => setAccent(a.code)}
            style={{ background: a.swatch }}
            className={`size-5 rounded-full ring-offset-2 ring-offset-(--ui-bg) transition-transform duration-150 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ui-primary) ${
              on ? 'ring-2 ring-(--ui-text-highlighted)' : 'ring-1 ring-black/10 dark:ring-white/15'
            }`}
          />
        );
      })}
    </div>
  );
}
