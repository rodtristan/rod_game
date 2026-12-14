'use client';
// Pengaturan → Role: nama, deskripsi, admin (semua menu), aktif, dan menu yang boleh diakses
import { useState } from 'react';
import { errorMessage, request } from '@/api';
import { Badge, Button, Card, Checkbox, Field, Input, Modal, Slideover, Textarea, useToast } from '@/components/ui';
import { MenuPicker, type MenuRow } from '@/components/admin/menu-picker';
import { PageBody, PageHeader } from '@/components/shell/app-shell';
import { useAsync } from '@/lib/hooks';
import { useSession } from '@/lib/session';

interface RoleRow {
  ID: number;
  RoleName: string;
  RoleDescription: string | null;
  IsAdmin: boolean;
  IsActive: boolean;
  MenuIDs: number[];
  UserCount: number;
}
type Form = Partial<RoleRow>;

export default function RolesPage() {
  const toast = useToast();
  const { hasMenu, reload: reloadSession } = useSession();
  const canEdit = hasMenu('Role');
  const list = useAsync('roles', () => request<RoleRow[]>('get', 'roles'));
  const menus = useAsync('menus', () => request<MenuRow[]>('get', 'menus'));
  const [form, setForm] = useState<Form | null>(null);
  const [del, setDel] = useState<RoleRow | null>(null);
  const [busy, setBusy] = useState(false);
  const f = form ?? {};
  const set = (p: Form) => setForm({ ...f, ...p });

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try {
      await fn();
      toast(msg, 'success');
      setForm(null);
      setDel(null);
      list.reload();
      reloadSession();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
    setBusy(false);
  };
  const save = () => {
    const { ID, RoleName, RoleDescription, IsAdmin, IsActive, MenuIDs } = f;
    const body = { RoleName, RoleDescription: RoleDescription ?? '', IsAdmin, IsActive, MenuIDs };
    return run(() => request(ID ? 'patch' : 'post', ID ? `roles/${ID}` : 'roles', body), ID ? 'Role diperbarui' : 'Role dibuat');
  };

  return (
    <>
      <PageHeader title="Role" actions={canEdit && <Button icon="plus" onClick={() => setForm({ IsActive: true, IsAdmin: false, MenuIDs: [] })}>Tambah</Button>} />
      <PageBody>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(list.data ?? []).map((r) => (
            <Card
              key={r.ID}
              title={
                <span className="flex items-center gap-2">
                  {r.RoleName}
                  {r.IsAdmin && <Badge tone="warning">Admin</Badge>}
                  {!r.IsActive && <Badge tone="error">Nonaktif</Badge>}
                </span>
              }
              description={r.RoleDescription || undefined}
              actions={
                canEdit && (
                  <>
                    <Button variant="ghost" color="neutral" size="xs" icon="pencil" aria-label="Ubah" onClick={() => setForm({ ...r })} />
                    <Button variant="ghost" color="error" size="xs" icon="trash-2" aria-label="Hapus" onClick={() => setDel(r)} />
                  </>
                )
              }
            >
              <p className="text-sm text-muted">
                {r.UserCount} pengguna · {r.IsAdmin ? 'semua menu' : `${r.MenuIDs.length} menu`}
              </p>
            </Card>
          ))}
        </div>
      </PageBody>

      <Slideover
        open={!!form}
        onClose={() => setForm(null)}
        title={f.ID ? 'Ubah role' : 'Tambah role'}
        footer={
          <>
            <Button variant="ghost" color="neutral" onClick={() => setForm(null)}>Batal</Button>
            <Button loading={busy} onClick={save}>Simpan</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Nama role" required>
            <Input value={f.RoleName ?? ''} onChange={(e) => set({ RoleName: e.target.value })} />
          </Field>
          <Field label="Deskripsi">
            <Textarea rows={2} value={f.RoleDescription ?? ''} onChange={(e) => set({ RoleDescription: e.target.value })} />
          </Field>
          <div className="flex flex-wrap gap-4">
            <Checkbox label="Aktif" checked={f.IsActive ?? true} onChange={(e) => set({ IsActive: e.target.checked })} />
            <Checkbox label="Admin (akses semua menu)" checked={f.IsAdmin ?? false} onChange={(e) => set({ IsAdmin: e.target.checked })} />
          </div>
          {!f.IsAdmin && (
            <Field label="Menu yang boleh diakses" hint="Menu permainan juga menentukan game yang tampil">
              <MenuPicker menus={menus.data ?? []} value={f.MenuIDs ?? []} onChange={(MenuIDs) => set({ MenuIDs })} />
            </Field>
          )}
        </div>
      </Slideover>

      <Modal
        open={!!del}
        onClose={() => setDel(null)}
        title="Hapus role?"
        description={`Role "${del?.RoleName}" dilepas dari ${del?.UserCount ?? 0} pengguna.`}
        footer={
          <>
            <Button variant="ghost" color="neutral" onClick={() => setDel(null)}>Batal</Button>
            <Button color="error" loading={busy} onClick={() => del && run(() => request('delete', `roles/${del.ID}`), 'Role dihapus')}>Hapus</Button>
          </>
        }
      >
        <span />
      </Modal>
    </>
  );
}
