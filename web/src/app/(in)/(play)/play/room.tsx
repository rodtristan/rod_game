'use client';
// ================================================================
// Room — ruang tunggu (kursi, undang, bot, mulai) lalu papan permainan real-time; selesai → pemenang
// ================================================================
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Alert, Badge, Button, Icon, Spinner, useToast } from '@/components/ui';
import { GameLogo } from '@/components/game-logos';
import { GuideButton } from '@/components/games/guide';
import { FullscreenButton, useFullscreen } from '@/components/games/common';
import { useRoom } from '@/lib/use-room';
import { useSession } from '@/lib/session';
import type { BoardProps } from '@/components/games/board-props';

const loading = () => (
  <div className="flex flex-1 items-center justify-center py-20">
    <Spinner className="size-6" />
  </div>
);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tiap papan punya tipe state sendiri
const BOARDS: Record<string, React.ComponentType<BoardProps<any>>> = {
  monopoly: dynamic(() => import('@/components/games/monopoly/monopoly-board'), { ssr: false, loading }),
  ludo: dynamic(() => import('@/components/games/ludo-board'), { ssr: false, loading }),
  snakes: dynamic(() => import('@/components/games/snakes-board'), { ssr: false, loading }),
  poker: dynamic(() => import('@/components/games/poker-board'), { ssr: false, loading }),
  kilat: dynamic(() => import('@/components/games/kilat-board'), { ssr: false, loading }),
  mahjong4: dynamic(() => import('@/components/games/mahjong4-board'), { ssr: false, loading }),
  catur: dynamic(() => import('@/components/games/catur-board'), { ssr: false, loading }),
  connect4: dynamic(() => import('@/components/games/grid-board'), { ssr: false, loading }),
  tictactoe: dynamic(() => import('@/components/games/grid-board'), { ssr: false, loading }),
};

export function RoomPage({ id }: { id: string }) {
  const { view, error, online, call, act } = useRoom(id);
  const { games, me } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const fs = useFullscreen();
  // dibuka lewat tautan undangan: langsung duduk bila room masih menunggu & ada kursi (sekali per buka halaman — pemain
  // yang dikeluarkan host tidak ikut masuk lagi)
  const autoJoin = useRef(false);
  useEffect(() => {
    if (!view || autoJoin.current) return;
    autoJoin.current = true;
    if (view.room.Status === 'WAITING' && view.me < 0 && view.room.Seats.length < view.room.MaxPlayers) call('join').catch((e: Error) => toast(e.message, 'error'));
  }, [view, call, toast]);

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  if (error) return <Alert className="m-6">{error}</Alert>;
  if (!view) return loading();
  const { room } = view;
  const game = games.find((g) => g.code === room.GameCode);
  const isHost = room.HostUserID === me?.user.ID;
  const joined = view.me >= 0;
  const Board = BOARDS[room.GameCode];
  const link = typeof window !== 'undefined' ? `${location.origin}/play?id=${room.ID}` : '';

  const leave = () =>
    run('leave', async () => {
      if (room.Status === 'PLAYING' && !confirm('Keluar dari permainan? Kursimu akan dimainkan bot.')) return;
      await call('leave');
      router.push(`/games/${room.GameCode}`);
    });

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${fs.className}`}>
      <div className="flex flex-wrap items-center gap-2 border-b border-default bg-elevated/30 px-3 py-2 sm:px-6">
        <Link href={`/games/${room.GameCode}`} className="flex items-center gap-2 font-semibold text-highlighted">
          <GameLogo code={room.GameCode} className="size-7" />
          <span className="max-w-40 truncate sm:max-w-none">{room.Name}</span>
        </Link>
        <Badge tone={room.Status === 'PLAYING' ? 'warning' : room.Status === 'WAITING' ? 'success' : 'neutral'}>
          {room.Status === 'PLAYING' ? 'Sedang main' : room.Status === 'WAITING' ? 'Menunggu' : 'Selesai'}
        </Badge>
        <button
          onClick={() => navigator.clipboard?.writeText(room.Code).then(() => toast('Kode room disalin'))}
          className="rounded-md bg-elevated px-2 py-0.5 font-mono text-sm tracking-widest text-highlighted hover:bg-accented"
          title="Salin kode"
        >
          {room.Code}
        </button>
        <span className="ms-auto" />
        <GuideButton code={room.GameCode} auto={joined} />
        {room.Status === 'PLAYING' && <FullscreenButton full={fs.full} toggle={fs.toggle} />}
        <span className={`flex items-center gap-1 text-xs ${online ? 'text-success' : 'text-warning'}`} title={online ? 'Tersambung real-time' : 'Menyambung ulang…'}>
          <span className={`size-2 rounded-full ${online ? 'bg-success' : 'animate-pulse bg-warning'}`} />
          {online ? 'Live' : 'Menyambung…'}
        </span>
        {room.Status === 'PLAYING' && joined && (
          <Button size="xs" variant="ghost" color="error" icon="flag" loading={busy === 'resign'} onClick={() => confirm('Menyerah dari permainan ini?') && run('resign', () => call('resign'))}>
            Menyerah
          </Button>
        )}
        {joined && room.Status !== 'FINISHED' && (
          <Button size="xs" variant="ghost" color="neutral" icon="log-out" loading={busy === 'leave'} onClick={leave}>
            Keluar
          </Button>
        )}
      </div>

      {room.Status === 'PLAYING' && joined && room.Seats[view.me]?.auto && (
        <div role="status" className="flex flex-wrap items-center gap-2 border-b border-warning/40 bg-warning/15 px-3 py-2 text-sm sm:px-6">
          <span className="text-lg">🤖</span>
          <span className="min-w-0 flex-1">
            <b>Bot sedang memainkan giliranmu</b> karena kamu tidak bergerak selama 5 menit. Tekan tombol ini (atau langsung jalan) untuk main sendiri lagi.
          </span>
          <Button size="sm" icon="hand" loading={busy === 'back'} onClick={() => run('back', () => call('back'))}>
            Saya kembali
          </Button>
        </div>
      )}
      {room.Status === 'WAITING' ? (
        <main className="mx-auto w-full max-w-3xl flex-1 px-3 py-8 sm:px-6">
          <div className="rounded-2xl bg-elevated/40 p-6 ring-1 ring-default">
            <div className="flex items-center gap-4">
              <GameLogo code={room.GameCode} className="size-16" />
              <div>
                <h1 className="text-xl font-bold text-highlighted">{game?.name ?? room.GameCode}</h1>
                <p className="text-sm text-muted">Menunggu pemain · {room.Seats.length}/{room.MaxPlayers} kursi</p>
              </div>
            </div>
            <div className="mt-5 rounded-xl bg-default p-4 ring-1 ring-default">
              <p className="text-sm text-muted">Undang teman: bagikan kode atau tautan ini</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-primary/10 px-3 py-1.5 font-mono text-2xl font-bold tracking-[0.3em] text-primary">{room.Code}</span>
                <Button size="sm" variant="soft" icon="copy" onClick={() => navigator.clipboard?.writeText(link).then(() => toast('Tautan disalin'))}>
                  Salin tautan
                </Button>
              </div>
            </div>
            <ul className="mt-5 grid gap-2 sm:grid-cols-2">
              {room.Seats.map((s, i) => (
                <li key={i} className="flex items-center gap-3 rounded-xl bg-default p-3 ring-1 ring-default">
                  <span className="flex size-9 items-center justify-center rounded-full font-bold text-white" style={{ background: s.color }}>
                    {s.isBot ? <Icon name="bot" className="size-5" /> : s.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium text-highlighted">
                    {s.name}
                    {s.userId === room.HostUserID && <Icon name="crown" className="ms-1 inline size-4 text-warning" />}
                  </span>
                  {isHost && s.userId !== me?.user.ID && <Button size="xs" variant="ghost" color="error" icon="x" aria-label="Keluarkan" onClick={() => run('kick', () => call('kick', { seat: i }))} />}
                </li>
              ))}
              {Array.from({ length: room.MaxPlayers - room.Seats.length }).map((_, i) => (
                <li key={`e${i}`} className="flex items-center gap-3 rounded-xl border border-dashed border-(--ui-border-accented) p-3 text-sm text-muted">
                  <span className="size-9 rounded-full bg-elevated" /> Kursi kosong
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap gap-2">
              {!joined && (
                <Button icon="log-in" loading={busy === 'join'} onClick={() => run('join', () => call('join'))} disabled={room.Seats.length >= room.MaxPlayers}>
                  Gabung
                </Button>
              )}
              {isHost && (
                <>
                  <Button variant="soft" icon="bot" loading={busy === 'bot'} disabled={room.Seats.length >= room.MaxPlayers} onClick={() => run('bot', () => call('bot'))}>
                    Tambah bot
                  </Button>
                  <Button icon="play" loading={busy === 'start'} disabled={room.Seats.length < (game?.minPlayers ?? 2)} onClick={() => run('start', () => call('start'))}>
                    Mulai permainan
                  </Button>
                </>
              )}
              {!isHost && joined && <p className="text-sm text-muted">Menunggu host memulai permainan…</p>}
            </div>
          </div>
        </main>
      ) : Board ? (
        <Board view={view} act={act} />
      ) : (
        <Alert className="m-6">Papan permainan tidak tersedia.</Alert>
      )}

      {room.Status === 'FINISHED' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4">
          <div className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-default/95 p-4 shadow-2xl ring-1 ring-default backdrop-blur">
            <span className="text-3xl">{room.WinnerSeat === view.me ? '🏆' : '🎉'}</span>
            <div>
              <div className="font-bold text-highlighted">
                {room.WinnerSeat != null ? `${room.Seats[room.WinnerSeat]?.name} menang!` : 'Permainan seri!'}
              </div>
              <div className="text-sm text-muted">{room.WinnerSeat === view.me ? 'Selamat, kamu juaranya!' : 'Coba lagi di ronde berikutnya.'}</div>
            </div>
            <Link href={`/games/${room.GameCode}`}>
              <Button icon="refresh-cw">Main lagi</Button>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
