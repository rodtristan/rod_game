'use client';
// ================================================================
// command-palette.tsx — Pencarian cepat Ctrl/⌘+K (ala UDashboardSearch dashboard-template.nuxt.dev)
// ================================================================
// Isi = menu sidebar user (hasil /menus/my-menus, jadi hanya yang boleh diakses) + aksi cepat.
// Cocok tanpa peduli huruf besar/kecil & pemisah ("payslip" ↔ "Pay Slip"); ↑/↓ pilih, Enter buka, Esc tutup.
// ================================================================

import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { cx, Icon, Kbd } from '@/components/ui';
import { useSession } from '@/lib/session';
import type { MenuNode } from '@/api';

interface Entry {
  key: string;
  label: string;
  group: string;
  icon: string;
  route: string;
}

const PaletteContext = createContext<() => void>(() => {});
export const useOpenPalette = () => useContext(PaletteContext);

const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9一-鿿]/g, '');

export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <PaletteContext.Provider value={() => setOpen(true)}>
      {children}
      {open && <Palette onClose={() => setOpen(false)} />}
    </PaletteContext.Provider>
  );
}

function Palette({ onClose }: { onClose: () => void }) {
  const { menus } = useSession();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const entries = useMemo<Entry[]>(() => {
    const out: Entry[] = [];
    const walk = (nodes: MenuNode[], group: string) => {
      for (const n of nodes) {
        if (n.MenuType === 'permission') continue;
        const label = n.MenuName;
        if (n.Route) out.push({ key: `m${n.ID}`, label, group, icon: n.Icon ?? 'circle', route: n.Route });
        if (n.Children?.length) walk(n.Children, label);
      }
    };
    walk(menus, 'Buka');
    out.push({ key: 'profile', label: 'Profil saya', group: 'Aksi', icon: 'user-round', route: '/profile' });
    return out;
  }, [menus]);

  const results = useMemo(() => {
    const words = q.trim().split(/\s+/).filter(Boolean).map(compact);
    if (!words.length) return entries;
    return entries.filter((e) => {
      const hay = compact(`${e.label} ${e.group} ${e.route}`);
      return words.every((w) => hay.includes(w));
    });
  }, [entries, q]);

  useEffect(() => input.current?.focus(), []);

  const go = (e: Entry | undefined) => {
    if (!e) return;
    onClose();
    router.push(e.route);
  };
  const onKey = (ev: React.KeyboardEvent) => {
    if (ev.key === 'Escape') onClose();
    else if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (ev.key === 'Enter') go(results[active]);
  };

  let lastGroup = '';
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-zinc-950/50 p-4 pt-[12vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={'Cari menu'} className="w-full max-w-xl overflow-hidden rounded-lg bg-default shadow-xl ring-1 ring-default">
        <div className="flex items-center gap-2 border-b border-default px-3">
          <Icon name="search" className="size-4 text-muted" />
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKey}
            placeholder={'Cari menu atau permainan…'}
            className="h-12 flex-1 bg-transparent text-sm text-highlighted outline-none placeholder:text-dimmed"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
          />
          <kbd className="rounded bg-elevated px-1.5 py-0.5 text-[11px] text-muted">Esc</kbd>
        </div>
        <ul id="palette-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-1.5">
          {!results.length && <li className="px-3 py-6 text-center text-sm text-muted">{'Tidak ada hasil'}</li>}
          {results.map((e, i) => {
            const header = e.group !== lastGroup ? e.group : null;
            lastGroup = e.group;
            return (
              <li key={e.key}>
                {header && <p className="px-2 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-dimmed">{header}</p>}
                <button
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(e)}
                  className={cx('flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm', i === active ? 'bg-elevated text-highlighted' : 'text-default')}
                >
                  <Icon name={e.icon} className="size-4 text-muted" />
                  <span className="min-w-0 flex-1 truncate">{e.label}</span>
                  <span className="truncate text-xs text-dimmed">{e.route}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>,
    document.body,
  );
}

/** Tombol "Cari…" di sidebar (ala template) — membuka palet. */
export function SearchButton({ collapsed }: { collapsed: boolean }) {
  const open = useOpenPalette();
  // server/hidrasi: Ctrl, lalu ⌘ di Mac (tanpa mismatch hidrasi)
  const mac = useSyncExternalStore(noopSubscribe, isMac, () => false);
  // UDashboardSearchButton (neutral outline, layout: bg-transparent ring-default)
  return (
    <button
      onClick={open}
      title={collapsed ? 'Cari menu' : undefined}
      className={cx(
        'group inline-flex w-full shrink-0 items-center gap-1.5 rounded-md bg-transparent text-sm font-medium text-default ring ring-inset ring-default transition-colors hover:bg-elevated focus-visible:outline-3 focus-visible:outline-primary/25',
        collapsed ? 'justify-center p-1.5' : 'px-2.5 py-1.5',
      )}
    >
      <Icon name="search" className="size-5" />
      {!collapsed && (
        <>
          <span className="truncate">{'Cari…'}</span>
          <span className="ms-auto hidden items-center gap-0.5 lg:flex">
            <Kbd>{mac ? '⌘' : 'CTRL'}</Kbd>
            <Kbd>K</Kbd>
          </span>
        </>
      )}
    </button>
  );
}

const noopSubscribe = () => () => undefined;
function isMac() {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
}
