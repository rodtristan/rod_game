'use client';
// Pengaturan → Pengguna: daftar, tambah/ubah (role + akses menu tambahan), nonaktifkan, hapus
import { useMemo, useState } from 'react';
import { errorMessage, request } from '@/api';
import { Avatar, Badge, Button, Checkbox, Field, Input, Modal, Slideover, useToast } from '@/components/ui';
import { MenuPicker, type MenuRow } from '@/components/admin/menu-picker';
import { PageBody, PageHeader } from '@/components/shell/app-shell';
import { useAsync } from '@/lib/hooks';
import { fmtAgo } from '@/lib/format';
import { useSession } from '@/lib/session';

interface UserRow {
  ID: string;
  Username: string;
  Name: string;
  Email: string | null;
  Color: string | null;
  IsActive: boolean;
  IsSuperAdmin: boolean;
  LastLoginAt: string | null;
  RoleIDs: number[];
  MenuIDs: number[];
}
interface RoleRow {
  ID: number;
  RoleName: string;
}
type Form = Partial<Omit<UserRow, 'ID'>> & { ID?: string; Password?: string };

export default function UsersPage() {
  const { me } = useSession();
  const toast = useToast();
  const list = useAsync('users', () => request<UserRow[]>('get', 'users'));
  const roles = useAsync('roles', () => request<RoleRow[]>('get', 'roles'));
  const menus = useAsync('menus', () => request<MenuRow[]>('get', 'menus'));
  const [q, setQ] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [del, setDel] = useState<UserRow | null>(null);
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => (list.data ?? []).filter((u) => `${u.Name} ${u.Username} ${u.Email ?? ''}`.toLowerCase().includes(q.toLowerCase())), [list.data, q]);
  const roleName = (id: number) => roles.data?.find((r) => r.ID === id)?.RoleName ?? id;

  const save = async () => {
    if (!form) return;
    setBusy(true);
    try {
      // hanya field yang diterima UserDto (baris tabel juga membawa LastLoginAt / CreatedAt → ditolak API)
      const { ID, Username, Name, Email, Password, Color, IsActive, IsSuperAdmin, RoleIDs, MenuIDs } = form;
      const body: Form = { Username, Name, Email, Password, Color, IsActive, IsSuperAdmin, RoleIDs, MenuIDs };
      if (!body.Password) delete body.Password;
      if (!me?.permissions.isSuperAdmin) delete body.IsSuperAdmin;
      await request(ID ? 'patch' : 'post', ID ? `users/${ID}` : 'users', body);
      toast(ID ? 'Pengguna diperbarui' : 'Pengguna dibuat', 'success');
      setForm(null);
      list.reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
    setBusy(false);
  };
  const remove = async () => {
    if (!del) return;
    setBusy(true);
    try {
      await request('delete', `users/${del.ID}`);
      toast('Pengguna dihapus', 'success');
      setDel(null);
      list.reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
    setBusy(false);
  };
  const f = form ?? {};
  const set = (p: Partial<Form>) => setForm({ ...f, ...p });

  return (
    <>
      <PageHeader title="Pengguna" actions={<Button icon="plus" onClick={() => setForm({ IsActive: true, RoleIDs: (roles.data ?? []).filter((r) => r.RoleName.toLowerCase() === 'pemain').map((r) => r.ID), MenuIDs: [], Color: '#7c3aed' })}>Tambah</Button>}>
        <Input icon="search" placeholder="Cari nama / username…" value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
      </PageHeader>
      <PageBody>
        <div className="overflow-x-auto rounded-lg ring-1 ring-default">
          <table className="w-full text-sm">
            <thead className="bg-elevated/50 text-left text-muted">
              <tr>
                <th className="px-3 py-2">Pengguna</th>
                <th className="px-3 py-2">Role</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Login terakhir</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-default">
              {rows.map((u) => (
                <tr key={u.ID} className="hover:bg-elevated/30">
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full p-0.5" style={{ background: u.Color ?? undefined }}>
                        <Avatar name={u.Name} size="sm" />
                      </span>
                      <div>
                        <div className="font-medium text-highlighted">{u.Name}</div>
                        <div className="text-xs text-muted">@{u.Username}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {u.IsSuperAdmin && <Badge tone="warning">Super admin</Badge>}
                      {u.RoleIDs.map((r) => (
                        <Badge key={r}>{roleName(r)}</Badge>
                      ))}
                      {u.MenuIDs.length > 0 && <Badge tone="info">+{u.MenuIDs.length} menu</Badge>}
                    </div>
                  </td>
                  <td className="px-3 py-2">{u.IsActive ? <Badge tone="success">Aktif</Badge> : <Badge tone="error">Nonaktif</Badge>}</td>
                  <td className="px-3 py-2 text-muted">{u.LastLoginAt ? fmtAgo(u.LastLoginAt) : '—'}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <Button variant="ghost" color="neutral" size="xs" icon="pencil" aria-label="Ubah" onClick={() => setForm({ ...u })} />
                    {u.ID !== me?.user.ID && <Button variant="ghost" color="error" size="xs" icon="trash-2" aria-label="Hapus" onClick={() => setDel(u)} />}
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-muted">
                    {list.loading ? 'Memuat…' : 'Tidak ada pengguna.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </PageBody>

      <Slideover
        open={!!form}
        onClose={() => setForm(null)}
        title={f.ID ? 'Ubah pengguna' : 'Tambah pengguna'}
        wide
        footer={
          <>
            <Button variant="ghost" color="neutral" onClick={() => setForm(null)}>Batal</Button>
            <Button loading={busy} onClick={save}>Simpan</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Username" required>
              <Input value={f.Username ?? ''} onChange={(e) => set({ Username: e.target.value })} autoComplete="off" />
            </Field>
            <Field label="Nama" required>
              <Input value={f.Name ?? ''} onChange={(e) => set({ Name: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input type="email" value={f.Email ?? ''} onChange={(e) => set({ Email: e.target.value || null })} />
            </Field>
            <Field label={f.ID ? 'Password baru' : 'Password'} hint={f.ID ? 'Kosongkan bila tidak diganti' : 'Minimal 8 karakter'} required={!f.ID}>
              <Input type="password" value={f.Password ?? ''} onChange={(e) => set({ Password: e.target.value })} autoComplete="new-password" />
            </Field>
            <Field label="Warna pion / avatar">
              <input type="color" value={f.Color ?? '#7c3aed'} onChange={(e) => set({ Color: e.target.value })} className="h-9 w-20 cursor-pointer rounded" />
            </Field>
            <div className="flex flex-col gap-2 pt-6">
              <Checkbox label="Aktif" checked={f.IsActive ?? true} onChange={(e) => set({ IsActive: e.target.checked })} />
              {me?.permissions.isSuperAdmin && <Checkbox label="Super admin (semua akses)" checked={f.IsSuperAdmin ?? false} onChange={(e) => set({ IsSuperAdmin: e.target.checked })} />}
            </div>
          </div>
          <Field label="Role">
            <div className="flex flex-wrap gap-3">
              {(roles.data ?? []).map((r) => (
                <Checkbox
                  key={r.ID}
                  label={r.RoleName}
                  checked={f.RoleIDs?.includes(r.ID) ?? false}
                  onChange={(e) => set({ RoleIDs: e.target.checked ? [...(f.RoleIDs ?? []), r.ID] : (f.RoleIDs ?? []).filter((x) => x !== r.ID) })}
                />
              ))}
            </div>
          </Field>
          <Field label="Akses menu tambahan" hint="Di luar menu dari role-nya">
            <MenuPicker menus={menus.data ?? []} value={f.MenuIDs ?? []} onChange={(MenuIDs) => set({ MenuIDs })} />
          </Field>
        </div>
      </Slideover>

      <Modal
        open={!!del}
        onClose={() => setDel(null)}
        title="Hapus pengguna?"
        description={`${del?.Name} (@${del?.Username}) akan dihapus permanen beserta riwayat skornya.`}
        footer={
          <>
            <Button variant="ghost" color="neutral" onClick={() => setDel(null)}>Batal</Button>
            <Button color="error" loading={busy} onClick={remove}>Hapus</Button>
          </>
        }
      >
        <p className="text-sm text-muted">Tip: menonaktifkan akun biasanya lebih aman daripada menghapus.</p>
      </Modal>
    </>
  );
}
