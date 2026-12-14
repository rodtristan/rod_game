'use client';
// Riwayat Main — room yang selesai (menang/kalah) + skor permainan solo
import { request } from '@/api';
import { Badge, Card } from '@/components/ui';
import { GameLogo } from '@/components/game-logos';
import { useAsync } from '@/lib/hooks';
import { fmtDateTime, fmtNumber } from '@/lib/format';
import { useSession } from '@/lib/session';

interface History {
  rooms: { ID: string; Name: string; GameCode: string; FinishedAt: string | null; IsWinner: boolean; Winner: string | null; Seats: { name: string }[] }[];
  solo: { ID: number; GameCode: string; Score: number; CreatedAt: string }[];
}

export default function HistoryPage() {
  const { games } = useSession();
  const hist = useAsync('history', () => request<History>('get', 'games/history'));
  const nameOf = (c: string) => games.find((g) => g.code === c)?.name ?? c;
  const h = hist.data;
  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 gap-4 px-3 py-6 sm:px-6 sm:py-8 lg:grid-cols-[3fr_2fr]">
      <Card title="Permainan multiplayer">
        <ul className="flex flex-col divide-y divide-default">
          {(h?.rooms ?? []).map((r) => (
            <li key={r.ID} className="flex items-center gap-3 py-2">
              <GameLogo code={r.GameCode} className="size-9" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-highlighted">{r.Name}</div>
                <div className="truncate text-xs text-muted">
                  {nameOf(r.GameCode)} · {r.Seats.map((s) => s.name).join(', ')} · {r.FinishedAt ? fmtDateTime(r.FinishedAt) : ''}
                </div>
              </div>
              {r.IsWinner ? <Badge tone="success">Menang 🏆</Badge> : <Badge tone="neutral">{r.Winner ? `Pemenang: ${r.Winner}` : 'Selesai'}</Badge>}
            </li>
          ))}
          {!h?.rooms.length && <li className="py-8 text-center text-muted">{hist.loading ? 'Memuat…' : 'Belum ada permainan selesai.'}</li>}
        </ul>
      </Card>
      <Card title="Permainan solo">
        <ul className="flex flex-col divide-y divide-default">
          {(h?.solo ?? []).map((s) => (
            <li key={s.ID} className="flex items-center gap-3 py-2">
              <GameLogo code={s.GameCode} className="size-8" />
              <span className="flex-1">
                {nameOf(s.GameCode)}
                <span className="block text-xs text-muted">{fmtDateTime(s.CreatedAt)}</span>
              </span>
              <b>{fmtNumber(s.Score)}</b>
            </li>
          ))}
          {!h?.solo.length && <li className="py-8 text-center text-muted">{hist.loading ? 'Memuat…' : 'Belum ada skor.'}</li>}
        </ul>
      </Card>
    </main>
  );
}
