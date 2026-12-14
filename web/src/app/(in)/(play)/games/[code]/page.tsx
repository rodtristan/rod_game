'use client';
// Halaman satu permainan: permainan room → daftar room + buat room · permainan solo → langsung main (kode dimuat terpisah)
import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import { Alert, Spinner } from '@/components/ui';
import { GameLogo } from '@/components/game-logos';
import { GuideButton } from '@/components/games/guide';
import { RoomList } from '@/components/games/room-list';
import { useSession } from '@/lib/session';

const loading = () => (
  <div className="flex flex-1 items-center justify-center py-20">
    <Spinner className="size-6" />
  </div>
);
const SOLO: Record<string, React.ComponentType> = {
  mahjong: dynamic(() => import('@/components/games/mahjong'), { ssr: false, loading }),
  diner: dynamic(() => import('@/components/games/diner'), { ssr: false, loading }),
};

export default function GamePage() {
  const { code } = useParams<{ code: string }>();
  const { games, loading: sessLoading } = useSession();
  const g = games.find((x) => x.code === code);
  if (sessLoading) return loading();
  if (!g) return <Alert className="m-6">Permainan tidak ditemukan atau akunmu belum diberi akses.</Alert>;
  const Solo = SOLO[g.code];
  if (g.kind === 'solo' && Solo) return <Solo />;
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex items-center gap-4">
        <GameLogo code={g.code} className="size-16 shrink-0 drop-shadow" />
        <div>
          <h1 className="text-2xl font-bold text-highlighted">{g.name}</h1>
          <p className="text-sm text-muted">{g.description}</p>
          <div className="mt-2">
            <GuideButton code={g.code} />
          </div>
        </div>
      </div>
      <RoomList game={g.code} />
    </main>
  );
}
