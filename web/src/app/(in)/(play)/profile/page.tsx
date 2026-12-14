'use client';
// Lihat Profil — identitas, role, statistik per permainan, skor terbaik permainan solo, riwayat terakhir
import Link from 'next/link';
import { request } from '@/api';
import { Avatar, Badge, Button, Card, Spinner, StatCard, StatGrid } from '@/components/ui';
import { GameLogo } from '@/components/game-logos';
import { useAsync } from '@/lib/hooks';
import { fmtDate, fmtDateTime, fmtNumber } from '@/lib/format';
import { useSession } from '@/lib/session';

interface Stats {
  played: number;
  wins: number;
  winRate: number;
  perGame: { GameCode: string; played: number; wins: number }[];
  solo: { GameCode: string; best: number; plays: number }[];
}
interface History {
  rooms: { ID: string; Name: string; GameCode: string; FinishedAt: string; IsWinner: boolean; Winner: string | null }[];
}

export default function ProfilePage() {
  const { me, games } = useSession();
  const stats = useAsync('stats', () => request<Stats>('get', 'games/stats'));
  const hist = useAsync('history', () => request<History>('get', 'games/history'));
  const nameOf = (c: string) => games.find((g) => g.code === c)?.name ?? c;
  if (!me) return <Spinner className="m-auto size-6" />;
  const u = me.user;
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-3 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-col items-center gap-4 rounded-2xl bg-elevated/40 p-6 ring-1 ring-default sm:flex-row sm:items-center">
        <span className="rounded-full p-1" style={{ background: u.Color ?? 'var(--ui-primary)' }}>
          <Avatar name={u.Name} size="lg" className="size-20 text-2xl ring-4 ring-(--ui-bg)" />
        </span>
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <h1 className="text-2xl font-bold text-highlighted">{u.Name}</h1>
          <p className="text-sm text-muted">@{u.Username}{u.Email ? ` · ${u.Email}` : ''}</p>
          {u.Bio && <p className="mt-2 text-sm text-default">{u.Bio}</p>}
          <div className="mt-2 flex flex-wrap justify-center gap-1.5 sm:justify-start">
            {me.roles.map((r) => (
              <Badge key={r} tone="primary">{r}</Badge>
            ))}
            <Badge>Bergabung {fmtDate(u.CreatedAt)}</Badge>
          </div>
        </div>
        <Link href="/account">
          <Button variant="outline" color="neutral" icon="settings">Pengaturan</Button>
        </Link>
      </div>

      <StatGrid className="mt-6">
        <StatCard icon="gamepad-2" label="Dimainkan" value={fmtNumber(stats.data?.played ?? 0)} />
        <StatCard icon="trophy" label="Menang" value={fmtNumber(stats.data?.wins ?? 0)} tone="success" />
        <StatCard icon="trending-up" label="Rasio menang" value={`${stats.data?.winRate ?? 0}%`} tone="info" />
        <StatCard icon="star" label="Rekor solo" value={fmtNumber(stats.data?.solo.reduce((m, s) => Math.max(m, s.best), 0) ?? 0)} tone="warning" />
      </StatGrid>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Card title="Per permainan">
          {stats.loading && !stats.data ? (
            <Spinner />
          ) : (
            <ul className="divide-y divide-(--ui-border)">
              {[...(stats.data?.perGame ?? []).map((p) => ({ code: p.GameCode, text: `${p.wins} menang dari ${p.played}` })), ...(stats.data?.solo ?? []).map((s) => ({ code: s.GameCode, text: `rekor ${fmtNumber(s.best)} · ${s.plays}× main` }))].map((x) => (
                <li key={x.code} className="flex items-center gap-3 py-2">
                  <GameLogo code={x.code} className="size-9" />
                  <span className="flex-1 font-medium text-highlighted">{nameOf(x.code)}</span>
                  <span className="text-sm text-muted">{x.text}</span>
                </li>
              ))}
              {!stats.data?.perGame.length && !stats.data?.solo.length && <li className="py-4 text-center text-sm text-muted">Belum ada permainan selesai.</li>}
            </ul>
          )}
        </Card>
        <Card title="Riwayat terakhir">
          <ul className="divide-y divide-(--ui-border)">
            {(hist.data?.rooms ?? []).slice(0, 8).map((r) => (
              <li key={r.ID} className="flex items-center gap-3 py-2">
                <GameLogo code={r.GameCode} className="size-9" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-highlighted">{r.Name}</div>
                  <div className="text-xs text-muted">{fmtDateTime(r.FinishedAt)} · pemenang {r.Winner ?? '—'}</div>
                </div>
                <Badge tone={r.IsWinner ? 'success' : 'neutral'}>{r.IsWinner ? 'Menang' : 'Kalah'}</Badge>
              </li>
            ))}
            {!hist.data?.rooms.length && <li className="py-4 text-center text-sm text-muted">Belum ada riwayat.</li>}
          </ul>
        </Card>
      </div>
    </main>
  );
}
