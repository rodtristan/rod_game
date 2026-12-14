// Kode game diketahui saat build → halaman di-prerender statis (tanpa fungsi server per kunjungan)
export const dynamicParams = false;
export function generateStaticParams() {
  return ['monopoly', 'ludo', 'snakes', 'poker', 'kilat', 'mahjong4', 'catur', 'mahjong', 'diner', 'connect4', 'tictactoe'].map((code) => ({ code }));
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
