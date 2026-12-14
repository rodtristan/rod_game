'use client';
// Peringkat — kemenangan multiplayer (semua / per game) + skor tertinggi permainan solo
import { useState } from 'react';
import { request } from '@/api';
import { Avatar, Card, Tabs } from '@/components/ui';
import { GameLogo } from '@/components/game-logos';
import { useAsync } from '@/lib/hooks';
import { fmtNumber } from '@/lib/format';
import { useSession } from '@/lib/session';

interface Board {
  wins: { UserID: string; Name: string; Color: string | null; played: number; wins: number }[];
  solo: { UserID: string; Name: string; Color: string | null; GameCode: string; best: number; plays: number }[];
}
const MEDAL = ['🥇', '🥈', '🥉'];

export default function LeaderboardPage() {
  const { games, me } = useSession();
  const [game, setGame] = useState('');
  const board = useAsync(`lb:${game}`, () => request<Board>('get', 'games/leaderboard', undefined, { query: game ? { game } : {} }));
  const info = games.find((g) => g.code === game);
  const solo = info?.kind === 'solo';
  const rows = solo ? board.data?.solo ?? [] : board.data?.wins ?? [];

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-3 py-6 sm:px-6 sm:py-8">
      <h1 className="mb-4 text-2xl font-bold text-highlighted">🏆 Peringkat</h1>
      <Tabs className="mb-4 overflow-x-auto" value={game} onChange={setGame} items={[{ value: '', label: 'Semua multiplayer' }, ...games.map((g) => ({ value: g.code, label: g.name }))]} />
      <Card title={<span className="flex items-center gap-2">{info && <GameLogo code={info.code} className="size-6" />}{info?.name ?? 'Total kemenangan'}</span>}>
        <ol className="flex flex-col divide-y divide-default">
          {rows.map((r, i) => (
            <li key={`${r.UserID}${'GameCode' in r ? r.GameCode : ''}`} className={`flex items-center gap-3 py-2 ${r.UserID === me?.user.ID ? 'font-semibold text-primary' : ''}`}>
              <span className="w-8 text-center text-lg">{MEDAL[i] ?? i + 1}</span>
              <span className="rounded-full p-0.5" style={{ background: r.Color ?? undefined }}>
                <Avatar name={r.Name} size="sm" />
              </span>
              <span className="flex-1">{r.Name}</span>
              {'best' in r ? (
                <span className="text-right">
                  <b>{fmtNumber(r.best)}</b>
                  <span className="block text-xs text-muted">{r.plays}× main</span>
                </span>
              ) : (
                <span className="text-right">
                  <b>{r.wins} menang</b>
                  <span className="block text-xs text-muted">dari {r.played} main · {r.played ? Math.round((r.wins / r.played) * 100) : 0}%</span>
                </span>
              )}
            </li>
          ))}
          {!rows.length && <li className="py-8 text-center text-muted">{board.loading ? 'Memuat…' : 'Belum ada data.'}</li>}
        </ol>
      </Card>
    </main>
  );
}
