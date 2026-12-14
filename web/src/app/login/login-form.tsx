'use client';
// Form masuk / buat akun → POST /auth/login atau /auth/register (API memasang cookie httpOnly rg_at) → ?next atau beranda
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
  const [signup, setSignup] = useState(params.get('mode') === 'daftar');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await request('post', signup ? 'auth/register' : 'auth/login', signup ? { username, email, password } : { username, password });
      clearSessionCache();
      router.replace(safeNext(params.get('next')));
      return;
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      setError(status === 0 || status >= 500 ? 'Server tidak dapat dihubungi. Coba lagi sebentar.' : (e as Error).message);
    }
    setBusy(false);
  };
  const toggle = () => {
    setSignup((v) => !v);
    setError(null);
  };

  return (
    <div className="relative w-full max-w-sm">
      <div className="rounded-xl bg-default p-6 shadow-sm ring-1 ring-default sm:p-8">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <BrandMark className="size-16" />
          <div>
            <h1 className="text-xl font-semibold text-highlighted">{signup ? 'Buat akun rod_game' : 'Masuk ke rod_game'}</h1>
            <p className="mt-1 text-sm text-muted">{signup ? 'Gratis — langsung bisa main semua permainan.' : 'Arena permainan multipemain real-time.'}</p>
          </div>
          <div className="flex gap-1.5">
            {['monopoly', 'poker', 'kilat', 'mahjong4', 'diner'].map((c) => (
              <GameLogo key={c} code={c} className="size-8" />
            ))}
          </div>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-4">
          {error && <Alert>{error}</Alert>}
          <Field label="Username" required hint={signup ? '3–30 karakter: huruf, angka, titik, garis bawah' : undefined}>
            <Input
              icon="user"
              autoComplete="username"
              autoFocus
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              {...(signup ? { minLength: 3, maxLength: 30, pattern: '[a-zA-Z0-9_.]{3,30}' } : {})}
            />
          </Field>
          {signup && (
            <Field label="Email" required>
              <Input icon="mail" type="email" autoComplete="email" required maxLength={255} value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
          )}
          <Field label="Password" required hint={signup ? 'Minimal 8 karakter' : undefined}>
            <div className="relative">
              <Icon name="lock" className="pointer-events-none absolute start-2.5 top-1/2 size-5 -translate-y-1/2 text-dimmed" />
              <Input
                type={show ? 'text' : 'password'}
                autoComplete={signup ? 'new-password' : 'current-password'}
                required
                minLength={signup ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="ps-9 pe-9"
              />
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
            {signup ? 'Buat akun' : 'Masuk'}
          </Button>
        </form>
        <p className="mt-5 text-center text-sm text-muted">
          {signup ? 'Sudah punya akun?' : 'Belum punya akun?'}{' '}
          <button type="button" onClick={toggle} className="font-semibold text-primary hover:underline">
            {signup ? 'Masuk' : 'Buat akun'}
          </button>
        </p>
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
