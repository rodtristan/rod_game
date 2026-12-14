'use client';
// ================================================================
// app-shell.tsx — Kerangka dashboard (sama dengan Lunox: dashboard-template Nuxt UI)
// ================================================================
//   ┌ Sidebar (resizable · collapsible) ┬ Panel ──────────────────────────┐
//   │ header : merek rod_game           │ navbar : ◧ ciutkan · judul · aksi │
//   │ body   : cari · menu (dari DB)    │ toolbar: tab / filter (opsional)  │
//   │ footer : menu user                │ body   : konten                   │
//   └───────────────────────────────────┴───────────────────────────────────┘
// Menu sidebar = Auth.Menus yang boleh diakses user (GET /auth/menus) — diatur lewat Pengaturan › Role / Menu.
// ================================================================

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Alert, Avatar, Button, cx, Dropdown, Icon, Spinner } from '@/components/ui';
import type { MenuNode } from '@/api';
import { useStoredValue } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { AccentSwatches, useTheme } from '@/lib/theme';
import { BrandMark } from '@/components/game-logos';
import { CommandPaletteProvider, SearchButton } from './command-palette';

/** Tautan sidebar: prefetch hanya saat kursor / fokus mengarah (bukan semua menu sekaligus saat tampil). */
function NavLink(props: ComponentProps<typeof Link>) {
  const router = useRouter();
  const href = typeof props.href === 'string' && props.href !== '#' ? props.href : null;
  const warm = () => href && router.prefetch(href);
  return <Link {...props} prefetch={false} onMouseEnter={warm} onFocus={warm} />;
}

const COLLAPSE_KEY = 'rodgame.sidebar.collapsed';
const WIDTH_KEY = 'rodgame.sidebar.width';
const SIZE = { def: 15, min: 10, max: 20 };

interface ShellApi {
  openMobile: () => void;
  collapsed: boolean;
  toggleCollapsed: () => void;
}
const ShellContext = createContext<ShellApi>({ openMobile: () => undefined, collapsed: false, toggleCollapsed: () => undefined });

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <CommandPaletteProvider>
      <ShellLayout>{children}</ShellLayout>
    </CommandPaletteProvider>
  );
}

function ShellLayout({ children }: { children: ReactNode }) {
  const { loading, error, me } = useSession();
  const [storedCollapsed, setCollapsed] = useStoredValue(COLLAPSE_KEY, '0');
  const [storedWidth, setWidth] = useStoredValue(WIDTH_KEY, String(SIZE.def));
  const collapsed = storedCollapsed === '1';
  const width = Math.min(SIZE.max, Math.max(SIZE.min, Number(storedWidth) || SIZE.def));
  const pathname = usePathname();
  const [mobilePath, setMobilePath] = useState<string | null>(null);
  const mobileOpen = mobilePath === pathname;
  const setMobileOpen = (open: boolean) => setMobilePath(open ? pathname : null);
  const toggleCollapsed = () => setCollapsed(collapsed ? '0' : '1');
  const drag = useRef<{ x: number; w: number } | null>(null);

  const onPointerDown = (e: React.PointerEvent) => {
    if (collapsed) return;
    drag.current = { x: e.clientX, w: width };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const w = drag.current.w + (e.clientX - drag.current.x) / rem;
    if (w < SIZE.min - 3) {
      drag.current = null;
      setCollapsed('1');
      return;
    }
    setWidth(String(Math.round(Math.min(SIZE.max, Math.max(SIZE.min, w)) * 4) / 4));
  };

  return (
    <div className="fixed inset-0 flex overflow-hidden bg-default">
      <aside className="relative hidden min-h-svh min-w-16 shrink-0 flex-col border-e border-default bg-elevated/25 lg:flex" style={{ width: collapsed ? '4rem' : `${width}rem` }}>
        <Sidebar collapsed={collapsed} />
        {!collapsed && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Ubah lebar sidebar"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={() => (drag.current = null)}
            onDoubleClick={() => setWidth(String(SIZE.def))}
            className="absolute inset-y-0 -end-px z-10 w-1 cursor-ew-resize transition-colors hover:bg-[var(--ui-border-accented)]"
          />
        )}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="absolute inset-0 bg-elevated/75" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex w-full max-w-xs flex-col bg-default shadow-lg ring ring-default">
            <Sidebar collapsed={false} onClose={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}
      <ShellContext.Provider value={{ openMobile: () => setMobileOpen(true), collapsed, toggleCollapsed }}>
        <div className="relative flex min-h-svh min-w-0 flex-1 flex-col">
          {loading && !me ? (
            <div className="flex flex-1 items-center justify-center">
              <Spinner className="size-6" />
            </div>
          ) : error && !me ? (
            <div className="p-6">
              <Alert>{error}</Alert>
            </div>
          ) : (
            children
          )}
        </div>
      </ShellContext.Provider>
    </div>
  );
}

function Sidebar({ collapsed, onClose }: { collapsed: boolean; onClose?: () => void }) {
  const { menus } = useSession();
  const bottom: MenuNode[] = [{ ID: -1, MenuName: 'Profil Saya', Route: '/profile', Icon: 'user-round', MenuType: 'page', ParentMenuID: null, SortOrder: 0, Children: [] }];
  return (
    <>
      <div className="flex h-(--ui-header-height) shrink-0 items-center gap-1.5 px-4">
        <Link href="/" className={cx('flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1.5 font-semibold text-highlighted hover:bg-elevated', collapsed && 'justify-center')}>
          <BrandMark className="size-6 shrink-0" />
          {!collapsed && <span className="truncate">rod_game</span>}
        </Link>
        {onClose && <Button variant="ghost" color="neutral" icon="x" aria-label="Tutup" onClick={onClose} />}
      </div>
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-2">
        <SearchButton collapsed={collapsed} />
        <nav aria-label="Menu utama">
          <ul className="isolate flex min-w-0 flex-col">
            {menus.map((m) => (
              <NavItem key={m.ID} node={m} collapsed={collapsed} />
            ))}
          </ul>
        </nav>
        <nav aria-label="Akun" className="mt-auto">
          <ul className="isolate flex min-w-0 flex-col">
            {bottom.map((m) => (
              <NavItem key={m.ID} node={m} collapsed={collapsed} />
            ))}
          </ul>
        </nav>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 px-4 py-2 lg:border-t lg:border-default">
        <UserMenu collapsed={collapsed} />
      </div>
    </>
  );
}

/** Rute menu paling spesifik untuk path ini ('/' hanya cocok persis). */
function bestRoute(menus: MenuNode[], pathname: string): string | null {
  let best: string | null = null;
  const walk = (ns: MenuNode[]) =>
    ns.forEach((n) => {
      const r = n.Route;
      if (r && (pathname === r || (r !== '/' && pathname.startsWith(`${r}/`))) && r.length > (best?.length ?? 0)) best = r;
      walk(n.Children ?? []);
    });
  walk(menus);
  return best;
}

const LINK = 'group relative isolate flex w-full min-w-0 items-center gap-1.5 text-sm font-medium before:absolute before:inset-x-0 before:inset-y-px before:-z-10 before:rounded-md before:transition-colors transition-colors focus:outline-none focus-visible:before:outline-3 focus-visible:before:outline-primary/25';
const LINK_INACTIVE = 'text-muted hover:text-highlighted hover:before:bg-elevated/50';
const LINK_ACTIVE = 'text-primary before:bg-elevated';

function NavItem({ node, collapsed }: { node: MenuNode; collapsed: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const { menus } = useSession();
  const best = bestRoute(menus, pathname) ?? (pathname.startsWith('/profile') ? '/profile' : null);
  const isActive = (route: string | null) => route !== null && route === best;
  const children = node.Children ?? [];
  const activeChild = children.some((c) => isActive(c.Route));
  const [open, setOpen] = useState(activeChild || node.MenuName === 'Permainan');
  const label = node.MenuName;
  const pad = collapsed ? 'px-1.5 py-1.5' : 'px-2.5 py-1.5';

  if (children.length) {
    if (collapsed)
      return (
        <li className="min-w-0">
          <Dropdown
            side="right"
            trigger={(o) => (
              <button title={label} data-state={o ? 'open' : 'closed'} className={cx(LINK, pad, activeChild ? LINK_ACTIVE : LINK_INACTIVE)}>
                <Icon name={node.Icon} className={cx('size-5', activeChild ? 'text-primary' : 'text-dimmed group-hover:text-default')} />
              </button>
            )}
            items={[{ type: 'label', label }, ...children.map((c) => ({ label: c.MenuName, icon: c.Icon ?? undefined, active: isActive(c.Route), onSelect: () => c.Route && router.push(c.Route) }))]}
          />
        </li>
      );
    return (
      <li className="min-w-0">
        <button onClick={() => setOpen((o) => !o)} data-state={open ? 'open' : 'closed'} className={cx(LINK, pad, LINK_INACTIVE, activeChild && 'text-highlighted')}>
          <Icon name={node.Icon} className={cx('size-5', activeChild ? 'text-highlighted' : 'text-dimmed group-hover:text-default')} />
          <span className="truncate">{label}</span>
          <Icon name="chevron-down" className="ms-auto size-5 transition-transform duration-200 group-data-[state=open]:rotate-180" />
        </button>
        {open && (
          <ul className="isolate ms-5 border-s border-default">
            {children.map((c) => {
              const active = isActive(c.Route);
              return (
                <li key={c.ID} className="-ms-px ps-1.5">
                  <NavLink
                    href={c.Route ?? '#'}
                    className={cx(
                      'group relative isolate flex w-full items-start gap-1.5 p-1.5 text-start text-sm before:absolute before:inset-x-0 before:inset-y-px before:-z-10 before:rounded-md before:transition-colors transition-colors',
                      active ? 'text-highlighted before:bg-elevated' : 'text-default hover:text-highlighted hover:before:bg-elevated/50',
                    )}
                  >
                    <Icon name={c.Icon} className={cx('size-5', active ? 'text-default' : 'text-dimmed group-hover:text-default')} />
                    <span className="truncate">{c.MenuName}</span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        )}
      </li>
    );
  }

  const active = isActive(node.Route);
  return (
    <li className="min-w-0">
      <NavLink href={node.Route ?? '#'} title={collapsed ? label : undefined} className={cx(LINK, pad, active ? LINK_ACTIVE : LINK_INACTIVE)}>
        <Icon name={node.Icon} className={cx('size-5', active ? 'text-primary' : 'text-dimmed group-hover:text-default')} />
        {!collapsed && <span className="truncate">{label}</span>}
      </NavLink>
    </li>
  );
}

function SidebarMenuButton({ collapsed, leading, label }: { collapsed: boolean; leading: ReactNode; label: string }) {
  return (
    <button
      title={collapsed ? label : undefined}
      className={cx('inline-flex w-full items-center gap-1.5 rounded-md text-sm font-medium text-default transition-colors hover:bg-elevated group-data-[state=open]/menu:bg-elevated', collapsed ? 'justify-center p-1.5' : 'px-2.5 py-1.5')}
    >
      {leading}
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 truncate text-left">{label}</span>
          <Icon name="chevrons-up-down" className="ms-auto size-5 text-dimmed" />
        </>
      )}
    </button>
  );
}

/** Butir menu profil yang sama di sidebar & navbar beranda. */
export function useUserMenuItems() {
  const { me, logout, hasMenu } = useSession();
  const { mode, setMode } = useTheme();
  const router = useRouter();
  const name = me?.user.Name ?? 'Pemain';
  const admin = ['Pengguna', 'Role', 'Menu'].find((m) => hasMenu(m));
  const adminRoute = admin === 'Pengguna' ? '/settings/users' : admin === 'Role' ? '/settings/roles' : '/settings/menus';
  return [
    { type: 'label' as const, label: name, leading: <Avatar name={name} size="2xs" /> },
    { divider: true, label: '' },
    { label: 'Lihat Profil', icon: 'user-round', onSelect: () => router.push('/profile') },
    { label: 'Pengaturan Akun', icon: 'settings', onSelect: () => router.push('/account') },
    ...(hasMenu('Dashboard') ? [{ label: 'Dashboard', icon: 'layout-dashboard', onSelect: () => router.push('/dashboard') }] : []),
    ...(admin ? [{ label: 'Kelola Pengguna & Role', icon: 'shield', onSelect: () => router.push(adminRoute) }] : []),
    { divider: true, label: '' },
    { type: 'label' as const, label: 'Tema' },
    { label: 'Terang', icon: 'sun', active: mode === 'light', onSelect: () => setMode('light') },
    { label: 'Gelap', icon: 'moon', active: mode === 'dark', onSelect: () => setMode('dark') },
    { label: 'Sistem', icon: 'monitor', active: mode === 'system', onSelect: () => setMode('system') },
    { type: 'label' as const, label: 'Warna' },
    { type: 'label' as const, label: '', leading: <AccentSwatches t={(k) => (k === 'shell.accent' ? 'Warna' : k.replace('accent.', ''))} /> },
    { divider: true, label: '' },
    { label: 'Keluar', icon: 'log-out', onSelect: () => void logout() },
  ];
}

function UserMenu({ collapsed }: { collapsed: boolean }) {
  const { me } = useSession();
  const items = useUserMenuItems();
  const name = me?.user.Name ?? 'Pemain';
  return (
    <Dropdown
      side="top"
      align="center"
      matchWidth={!collapsed}
      className="group/menu min-w-0 flex-1"
      trigger={() => <SidebarMenuButton collapsed={collapsed} leading={<Avatar name={name} size="2xs" />} label={name} />}
      items={items}
    />
  );
}

export function PageHeader({ title, actions, children }: { title: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  const { openMobile, collapsed, toggleCollapsed } = useContext(ShellContext);
  return (
    <>
      <header className="flex h-(--ui-header-height) shrink-0 items-center justify-between gap-1.5 border-b border-default px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-1.5">
          <Button variant="ghost" color="neutral" icon="menu" className="lg:hidden" aria-label="Menu" onClick={openMobile} />
          <Button variant="ghost" color="neutral" icon={collapsed ? 'panel-left-open' : 'panel-left-close'} className="hidden lg:inline-flex" aria-label="Ciutkan sidebar" onClick={toggleCollapsed} />
          <h1 className="flex min-w-0 items-center gap-1.5 truncate font-semibold text-highlighted">{title}</h1>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
      </header>
      {children && (
        <div className="flex min-h-[49px] shrink-0 items-center justify-between gap-1.5 overflow-x-auto border-b border-default px-4 sm:px-6">
          <div className="flex min-w-max flex-1 items-center gap-1.5 self-stretch">{children}</div>
        </div>
      )}
    </>
  );
}

export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cx('flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 sm:gap-6 sm:p-6', className)}>{children}</main>;
}
