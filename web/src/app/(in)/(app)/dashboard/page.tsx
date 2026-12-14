'use client';
// Dashboard — ringkasan pemain (statistik saya) + ringkasan admin (jumlah user/role/menu) bila punya akses
import Link from 'next/link';
import { request } from '@/api';
import { Card, StatCard, StatGrid } from '@/components/ui';
import { GameLogo } from '@/components/game-logos';
import { PageBody, PageHeader } from '@/components/shell/app-shell';
import { useAsync } from '@/lib/hooks';
import { fmtAgo, fmtNumber } from '@/lib/format';
import { useSession } from '@/lib/session';

interface Stats {
  played: number;
  wins: number;
  winRate: number;
  perGame: { GameCode: string; played: number; wins: number }[];
  solo: { GameCode: string; best: number; plays: number }[];
  active: { ID: string; Name: string; GameCode: string; Status: string; UpdatedAt: string }[];
}

export default function DashboardPage() {
  const { me, games, hasMenu } = useSession();
  const stats = useAsync('stats', () => request<Stats>('get', 'games/stats'));
  const admin = hasMenu('Pengguna') || hasMenu('Role') || hasMenu('Menu');
  const sum = useAsync(admin ? 'summary' : null, () => request<{ users: number; activeUsers: number; roles: number; menus: number }>('get', 'menus/summary'));
  const s = stats.data;
  const nameOf = (c: string) => games.find((g) => g.code === c)?.name ?? c;

  return (
    <>
      <PageHeader title="Dashboard" />
      <PageBody>
        <p className="text-muted">Halo, {me?.user.Name} 👋</p>
        <StatGrid>
          <StatCard icon="gamepad-2" label="Total main" value={fmtNumber(s?.played ?? 0)} href="/history" />
          <StatCard icon="trophy" label="Menang" value={fmtNumber(s?.wins ?? 0)} tone="warning" />
          <StatCard icon="trending-up" label="Win rate" value={`${s?.winRate ?? 0}%`} tone="success" />
          <StatCard icon="door-open" label="Room aktif" value={s?.active.length ?? 0} tone="info" href="/games" />
        </StatGrid>
        {admin && sum.data && (
          <StatGrid>
            <StatCard icon="users" label="Pengguna" value={sum.data.users} hint={`${sum.data.activeUsers} aktif`} href="/settings/users" />
            <StatCard icon="shield" label="Role" value={sum.data.roles} href="/settings/roles" tone="neutral" />
            <StatCard icon="list-tree" label="Menu" value={sum.data.menus} href="/settings/menus" tone="neutral" />
            <StatCard icon="gamepad-2" label="Permainan" value={games.length} href="/" tone="info" />
          </StatGrid>
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Per permainan">
            <ul className="flex flex-col gap-2">
              {(s?.perGame ?? []).map((p) => (
                <li key={p.GameCode} className="flex items-center gap-3">
                  <GameLogo code={p.GameCode} className="size-8" />
                  <span className="flex-1">{nameOf(p.GameCode)}</span>
                  <span className="text-sm text-muted">
                    {p.wins}/{p.played} menang
                  </span>
                </li>
              ))}
              {(s?.solo ?? []).map((p) => (
                <li key={p.GameCode} className="flex items-center gap-3">
                  <GameLogo code={p.GameCode} className="size-8" />
                  <span className="flex-1">{nameOf(p.GameCode)}</span>
                  <span className="text-sm text-muted">rekor {fmtNumber(p.best)} · {p.plays}× main</span>
                </li>
              ))}
              {!s?.perGame.length && !s?.solo.length && <li className="text-sm text-muted">Belum ada permainan selesai.</li>}
            </ul>
          </Card>
          <Card title="Room yang sedang kamu ikuti">
            <ul className="flex flex-col gap-2">
              {(s?.active ?? []).map((r) => (
                <li key={r.ID}>
                  <Link href={`/play?id=${r.ID}`} className="flex items-center gap-3 rounded-md p-1 hover:bg-elevated">
                    <GameLogo code={r.GameCode} className="size-8" />
                    <span className="flex-1">{r.Name}</span>
                    <span className="text-xs text-muted">{r.Status === 'PLAYING' ? 'berjalan' : 'menunggu'} · {fmtAgo(r.UpdatedAt)}</span>
                  </Link>
                </li>
              ))}
              {!s?.active.length && <li className="text-sm text-muted">Tidak ada room aktif.</li>}
            </ul>
          </Card>
        </div>
      </PageBody>
    </>
  );
}
