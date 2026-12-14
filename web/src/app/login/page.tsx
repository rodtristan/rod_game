import { Suspense } from 'react';
import { AuthBackdrop } from '@/components/ui';
import { LoginForm } from './login-form';

export const metadata = { title: 'Masuk' };

export default function LoginPage() {
  return (
    <main className="relative flex min-h-dvh items-center justify-center bg-muted px-4 py-10">
      <AuthBackdrop />
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
