import { TopNav } from '@/components/shell/top-nav';

// Beranda & permainan: navbar atas (profil di kanan) + konten penuh.
export default function PlayLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-default">
      <TopNav />
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
