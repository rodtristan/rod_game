'use client';
// Pengaturan Akun — ubah nama/email/warna/bio, ganti password (tema ada di menu profil)
import { useState } from 'react';
import { errorMessage, request } from '@/api';
import { Button, Card, Field, Input, Spinner, Textarea, useToast } from '@/components/ui';
import { useSession } from '@/lib/session';

function ProfileForm() {
  const { me, reload } = useSession();
  const toast = useToast();
  const u = me!.user;
  const [f, setF] = useState({ Name: u.Name, Email: u.Email ?? '', Color: u.Color ?? '#7c3aed', Bio: u.Bio ?? '' });
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await request('patch', 'auth/profile', { ...f, Email: f.Email || null });
      toast('Profil disimpan', 'success');
      reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy(false);
  };
  return (
    <Card title="Profil" description={`@${u.Username}`}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Nama" required>
          <Input value={f.Name} onChange={(e) => setF({ ...f, Name: e.target.value })} required maxLength={255} />
        </Field>
        <Field label="Email">
          <Input type="email" value={f.Email} onChange={(e) => setF({ ...f, Email: e.target.value })} />
        </Field>
        <Field label="Warna pion / avatar" hint="Dipakai sebagai warnamu di papan permainan">
          <input type="color" value={f.Color} onChange={(e) => setF({ ...f, Color: e.target.value })} className="h-9 w-20 cursor-pointer rounded" />
        </Field>
        <Field label="Bio">
          <Textarea rows={3} maxLength={300} value={f.Bio} onChange={(e) => setF({ ...f, Bio: e.target.value })} />
        </Field>
        <Button type="submit" loading={busy} className="self-start">Simpan profil</Button>
      </form>
    </Card>
  );
}

function PasswordForm() {
  const toast = useToast();
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.newPassword !== f.confirm) return toast('Konfirmasi password tidak sama', 'error');
    setBusy(true);
    try {
      await request('post', 'auth/change-password', { currentPassword: f.currentPassword, newPassword: f.newPassword });
      toast('Password diganti — sesi di perangkat lain otomatis keluar', 'success');
      setF({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy(false);
  };
  return (
    <Card title="Ganti password">
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Password saat ini" required>
          <Input type="password" autoComplete="current-password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} required />
        </Field>
        <Field label="Password baru" hint="Minimal 8 karakter" required>
          <Input type="password" autoComplete="new-password" minLength={8} value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} required />
        </Field>
        <Field label="Ulangi password baru" required>
          <Input type="password" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} required />
        </Field>
        <Button type="submit" loading={busy} className="self-start">Ganti password</Button>
      </form>
    </Card>
  );
}

export default function AccountPage() {
  const { me } = useSession();
  if (!me) return <Spinner className="m-auto size-6" />;
  return (
    <main className="mx-auto grid w-full max-w-4xl flex-1 gap-4 px-3 py-6 sm:px-6 sm:py-8 md:grid-cols-2">
      <h1 className="text-2xl font-bold text-highlighted md:col-span-2">⚙️ Pengaturan akun</h1>
      <ProfileForm />
      <PasswordForm />
    </main>
  );
}
