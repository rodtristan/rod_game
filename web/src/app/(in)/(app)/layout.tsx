import { AppShell } from '@/components/shell/app-shell';

// Dashboard & pengaturan: kerangka sidebar ala Lunox.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
