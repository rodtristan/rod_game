'use client';
// Halaman yang butuh login: sesi (user, menu, katalog) + toast dibagi beranda (navbar) & dashboard (sidebar).
import { ToastProvider } from '@/components/ui';
import { SessionProvider } from '@/lib/session';

export default function InLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ToastProvider>{children}</ToastProvider>
    </SessionProvider>
  );
}
