'use client';
// ================================================================
// top-nav.tsx — Navbar beranda / permainan: merek, tautan cepat, tombol profil (Lihat Profil, Pengaturan, tema, keluar)
// ================================================================
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Avatar, cx, Dropdown, Icon } from '@/components/ui';
import { BrandMark } from '@/components/game-logos';
import { useSession } from '@/lib/session';
import { useUserMenuItems } from './app-shell';

const LINKS = [
  { href: '/', label: 'Beranda', icon: 'house', menu: 'Beranda' },
  { href: '/games', label: 'Lobi Room', icon: 'door-open', menu: 'Lobi Room' },
  { href: '/leaderboard', label: 'Peringkat', icon: 'trophy', menu: 'Peringkat' },
  { href: '/history', label: 'Riwayat', icon: 'history', menu: 'Riwayat Main' },
];

export function TopNav() {
  const { me, hasMenu } = useSession();
  const pathname = usePathname();
  const items = useUserMenuItems();
  const name = me?.user.Name ?? '…';
  return (
    <header className="sticky top-0 z-40 border-b border-default bg-default/80 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-3 sm:gap-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-bold text-highlighted">
          <BrandMark className="size-7" />
          <span className="hidden sm:inline">rod_game</span>
        </Link>
        <nav className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
          {LINKS.filter((l) => l.href === '/' || hasMenu(l.menu)).map((l) => {
            const active = l.href === '/' ? pathname === '/' : pathname.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cx('flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors', active ? 'bg-elevated text-primary' : 'text-muted hover:bg-elevated/60 hover:text-highlighted')}
              >
                <Icon name={l.icon} className="size-4" />
                <span className="hidden md:inline">{l.label}</span>
              </Link>
            );
          })}
        </nav>
        <Dropdown
          align="end"
          className="group/menu shrink-0"
          trigger={() => (
            <button className="flex items-center gap-2 rounded-full py-1 ps-1 pe-1 transition-colors hover:bg-elevated sm:pe-3" aria-label="Menu profil">
              <span className="rounded-full ring-2 ring-offset-2 ring-offset-(--ui-bg)" style={{ ['--tw-ring-color' as string]: me?.user.Color ?? 'var(--ui-primary)' }}>
                <Avatar name={name} size="sm" />
              </span>
              <span className="hidden max-w-32 truncate text-sm font-medium text-highlighted sm:inline">{name}</span>
              <Icon name="chevron-down" className="hidden size-4 text-dimmed sm:inline" />
            </button>
          )}
          items={items}
        />
      </div>
    </header>
  );
}
