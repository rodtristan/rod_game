'use client';
// ================================================================
// Beranda — sapaan, gabung room lewat kode, kotak-kotak permainan berlogo, permainan yang sedang berjalan
// ================================================================
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { request, type RoomView } from '@/api';
import { Badge, Button, Icon, Input, Spinner, useToast } from '@/components/ui';
import { GameLogo } from '@/components/game-logos';
import { useAsync } from '@/lib/hooks';
import { fmtAgo } from '@/lib/format';
import { useSession } from '@/lib/session';

interface Stats {
  played: number;
  wins: number;
  winRate: number;
  active: { ID: string; Name: string; GameCode: string; Status: string; Code: string; UpdatedAt: string }[];
}

export default function HomePage() {
  const { me, games, loading } = useSession();
  const stats = useAsync('stats', () => request<Stats>('get', 'games/stats'));
  const router = useRouter();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 19 ? 'Selamat sore' : 'Selamat malam';
  const nameOf = (c: string) => games.find((g) => g.code === c)?.name ?? c;

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setJoining(true);
    try {
      const v = await request<RoomView>('post', 'games/rooms/join', { code: code.trim() });
      router.push(`/play?id=${v.room.ID}`);
    } catch (err) {
      toast((err as Error).message, 'error');
      setJoining(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-6 sm:px-6 sm:py-8">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-cyan-600 p-6 text-white shadow-lg sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-10 size-48 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 size-56 rounded-full bg-cyan-300/20 blur-3xl" />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm text-white/80">{greet},</p>
            <h1 className="text-2xl font-bold sm:text-3xl">{me?.user.Name ?? '…'} 👋</h1>
            <p className="mt-1 max-w-xl text-sm text-white/85">Pilih permainan di bawah, buat room, lalu bagikan kodenya ke teman — semua pergerakan tampil real-time di setiap perangkat.</p>
            {stats.data && (
              <div className="mt-4 flex flex-wrap gap-2 text-sm">
                <span className="rounded-full bg-white/15 px-3 py-1">🎮 {stats.data.played} dimainkan</span>
                <span className="rounded-full bg-white/15 px-3 py-1">🏆 {stats.data.wins} menang</span>
                <span className="rounded-full bg-white/15 px-3 py-1">📈 {stats.data.winRate}% rasio menang</span>
              </div>
            )}
          </div>
          <form onSubmit={join} className="flex w-full max-w-sm gap-2 rounded-xl bg-white/15 p-2 backdrop-blur">
            <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Kode room, mis. AB12CD" maxLength={8} className="bg-white text-zinc-900 uppercase tracking-widest" aria-label="Kode room" />
            <Button type="submit" loading={joining} icon="log-in" className="bg-white text-violet-700 hover:bg-white/90">
              Gabung
            </Button>
          </form>
        </div>
      </section>

      {!!stats.data?.active.length && (
        <section className="mt-8">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted">
            <span className="size-2 animate-pulse rounded-full bg-success" /> Lanjutkan permainan
          </h2>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {stats.data.active.map((r) => (
              <Link key={r.ID} href={`/play?id=${r.ID}`} className="flex min-w-60 items-center gap-3 rounded-xl bg-elevated/50 p-3 ring-1 ring-default transition hover:-translate-y-0.5 hover:ring-primary/50">
                <GameLogo code={r.GameCode} className="size-11 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate font-medium text-highlighted">{r.Name}</div>
                  <div className="text-xs text-muted">
                    {nameOf(r.GameCode)} · {r.Status === 'PLAYING' ? 'sedang main' : 'menunggu'} · {fmtAgo(r.UpdatedAt)}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-4 text-lg font-semibold text-highlighted">Pilih Permainan</h2>
        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner className="size-6" />
          </div>
        ) : !games.length ? (
          <p className="rounded-xl bg-elevated/50 p-6 text-center text-muted">Belum ada permainan yang diizinkan untuk akunmu. Minta admin menambahkan menu permainan ke role-mu.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {games.map((g) => (
              <Link
                key={g.code}
                href={`/games/${g.code}`}
                className="group relative flex flex-col items-center gap-3 overflow-hidden rounded-2xl bg-elevated/40 p-4 text-center ring-1 ring-default transition duration-200 hover:-translate-y-1 hover:bg-elevated/70 hover:shadow-lg hover:ring-primary/40 sm:p-6"
              >
                <GameLogo code={g.code} className="size-20 drop-shadow-md transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3 sm:size-24" />
                <div>
                  <div className="font-semibold text-highlighted">{g.name}</div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted">{g.description}</p>
                </div>
                <Badge tone={g.kind === 'room' ? 'primary' : 'info'} className="mt-auto">
                  <Icon name={g.kind === 'room' ? 'users' : 'user-round'} className="size-3.5" />
                  {g.kind === 'room' ? `${g.minPlayers}–${g.maxPlayers} pemain · online` : 'Solo · papan skor'}
                </Badge>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
