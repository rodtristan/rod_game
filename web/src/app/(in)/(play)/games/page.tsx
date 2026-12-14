import { RoomList } from '@/components/games/room-list';

export const metadata = { title: 'Lobi Room' };

export default function LobbyPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-bold text-highlighted">Lobi Room</h1>
      <p className="mb-6 text-sm text-muted">Semua room yang terbuka & sedang dimainkan. Klik untuk bergabung atau menonton.</p>
      <RoomList />
    </main>
  );
}
