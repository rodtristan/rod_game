'use client';
// Form login → POST /auth/login (API memasang cookie httpOnly rg_at) → ?next atau beranda
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ApiError, request } from '@/api';
import { Alert, Button, Field, Icon, Input } from '@/components/ui';
import { BrandMark, GameLogo } from '@/components/game-logos';
import { clearSessionCache } from '@/lib/session';
import { useTheme } from '@/lib/theme';

/** Hanya path internal (anti open-redirect). */
const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/');

export function LoginForm() {
  const { dark, setMode } = useTheme();
  const router = useRouter();
  const params = useSearchParams();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await request('post', 'auth/login', { username, password });
      clearSessionCache();
      router.replace(safeNext(params.get('next')));
      return;
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      setError(status === 0 || status >= 500 ? 'Server tidak dapat dihubungi. Coba lagi sebentar.' : (e as Error).message);
    }
    setBusy(false);
  };

  return (
    <div className="relative w-full max-w-sm">
      <div className="rounded-xl bg-default p-6 shadow-sm ring-1 ring-default sm:p-8">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <BrandMark className="size-16" />
          <div>
            <h1 className="text-xl font-semibold text-highlighted">Masuk ke rod_game</h1>
            <p className="mt-1 text-sm text-muted">Arena permainan internal — akun dibuat oleh admin.</p>
          </div>
          <div className="flex gap-1.5">
            {['monopoly', 'ludo', 'snakes', 'mahjong', 'diner'].map((c) => (
              <GameLogo key={c} code={c} className="size-8" />
            ))}
          </div>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-4">
          {error && <Alert>{error}</Alert>}
          <Field label="Username" required>
            <Input icon="user" autoComplete="username" autoFocus required value={username} onChange={(e) => setUsername(e.target.value)} />
          </Field>
          <Field label="Password" required>
            <div className="relative">
              <Icon name="lock" className="pointer-events-none absolute start-2.5 top-1/2 size-5 -translate-y-1/2 text-dimmed" />
              <Input type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="ps-9 pe-9" />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'}
                className="absolute inset-y-0 end-0 flex w-9 items-center justify-center rounded-e-md text-dimmed hover:text-highlighted"
              >
                <Icon name={show ? 'eye-off' : 'eye'} className="size-4" />
              </button>
            </div>
          </Field>
          <Button type="submit" block loading={busy}>
            Masuk
          </Button>
        </form>
      </div>
      <div className="mt-4 flex justify-center">
        <button onClick={() => setMode(dark ? 'light' : 'dark')} className="flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted hover:text-highlighted">
          <Icon name={dark ? 'sun' : 'moon'} className="size-4" />
          {dark ? 'Mode terang' : 'Mode gelap'}
        </button>
      </div>
    </div>
  );
}
