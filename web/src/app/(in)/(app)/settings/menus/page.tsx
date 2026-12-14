'use client';
// Pengaturan → Menu: pohon menu sidebar (grup / halaman), ikon lucide, rute, urutan, aktif
import { useState } from 'react';
import { errorMessage, request } from '@/api';
import { Badge, Button, Checkbox, Field, Icon, Input, Modal, Select, Slideover, useToast } from '@/components/ui';
import { childrenOf, type MenuRow } from '@/components/admin/menu-picker';
import { PageBody, PageHeader } from '@/components/shell/app-shell';
import { useAsync } from '@/lib/hooks';
import { useSession } from '@/lib/session';

type Form = Partial<MenuRow>;

export default function MenusPage() {
  const toast = useToast();
  const { hasMenu, reload: reloadSession } = useSession();
  const canEdit = hasMenu('Menu');
  const list = useAsync('menus', () => request<MenuRow[]>('get', 'menus'));
  const [form, setForm] = useState<Form | null>(null);
  const [del, setDel] = useState<MenuRow | null>(null);
  const [busy, setBusy] = useState(false);
  const menus = list.data ?? [];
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
    const { ID, MenuName, MenuType, Icon: icon, Route, ParentMenuID, SortOrder, IsActive } = f;
    const body = { MenuName, MenuType: MenuType ?? 'page', Icon: icon ?? '', Route: MenuType === 'group' ? null : Route || null, ParentMenuID: ParentMenuID ?? null, SortOrder: Number(SortOrder ?? 0), IsActive: IsActive ?? true };
    return run(() => request(ID ? 'patch' : 'post', ID ? `menus/${ID}` : 'menus', body), ID ? 'Menu diperbarui' : 'Menu dibuat');
  };

  const rows = (parent: number | null, depth: number): React.ReactNode =>
    childrenOf(menus, parent).map((m) => (
      <div key={m.ID}>
        <div className="flex items-center gap-2 border-b border-default px-3 py-2 hover:bg-elevated/30" style={{ paddingInlineStart: 12 + depth * 24 }}>
          <Icon name={m.Icon || 'circle'} className="size-4 text-muted" />
          <span className={m.MenuType === 'group' ? 'font-semibold text-highlighted' : ''}>{m.MenuName}</span>
          {m.Route && <code className="text-xs text-muted">{m.Route}</code>}
          {!m.IsActive && <Badge tone="error">Nonaktif</Badge>}
          <span className="ms-auto text-xs text-muted">#{m.SortOrder}</span>
          {canEdit && (
            <>
              <Button variant="ghost" color="neutral" size="xs" icon="pencil" aria-label="Ubah" onClick={() => setForm({ ...m })} />
              <Button variant="ghost" color="error" size="xs" icon="trash-2" aria-label="Hapus" onClick={() => setDel(m)} />
            </>
          )}
        </div>
        {rows(m.ID, depth + 1)}
      </div>
    ));

  return (
    <>
      <PageHeader title="Menu" actions={canEdit && <Button icon="plus" onClick={() => setForm({ MenuType: 'page', IsActive: true, SortOrder: 0, ParentMenuID: null })}>Tambah</Button>} />
      <PageBody>
        <p className="text-sm text-muted">Nama menu permainan dipakai sebagai izin akses game — mengganti nama menu game akan mematikan akses ke game itu.</p>
        <div className="overflow-hidden rounded-lg ring-1 ring-default">{rows(null, 0)}</div>
      </PageBody>

      <Slideover
        open={!!form}
        onClose={() => setForm(null)}
        title={f.ID ? 'Ubah menu' : 'Tambah menu'}
        footer={
          <>
            <Button variant="ghost" color="neutral" onClick={() => setForm(null)}>Batal</Button>
            <Button loading={busy} onClick={save}>Simpan</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Nama menu" required>
            <Input value={f.MenuName ?? ''} onChange={(e) => set({ MenuName: e.target.value })} />
          </Field>
          <Field label="Tipe">
            <Select value={f.MenuType ?? 'page'} onChange={(e) => set({ MenuType: e.target.value })}>
              <option value="page">Halaman</option>
              <option value="group">Grup</option>
            </Select>
          </Field>
          <Field label="Induk">
            <Select value={f.ParentMenuID ?? ''} onChange={(e) => set({ ParentMenuID: e.target.value ? Number(e.target.value) : null })}>
              <option value="">— (tingkat atas)</option>
              {menus
                .filter((m) => m.MenuType === 'group' && m.ID !== f.ID)
                .map((m) => (
                  <option key={m.ID} value={m.ID}>
                    {m.MenuName}
                  </option>
                ))}
            </Select>
          </Field>
          {f.MenuType !== 'group' && (
            <Field label="Rute" hint="contoh: /games/ludo">
              <Input value={f.Route ?? ''} onChange={(e) => set({ Route: e.target.value })} />
            </Field>
          )}
          <Field label="Ikon" hint="Nama ikon lucide, contoh: trophy, users, dices">
            <div className="flex items-center gap-2">
              <Input value={f.Icon ?? ''} onChange={(e) => set({ Icon: e.target.value })} />
              <Icon name={f.Icon || 'circle'} className="size-5" />
            </div>
          </Field>
          <Field label="Urutan">
            <Input type="number" value={f.SortOrder ?? 0} onChange={(e) => set({ SortOrder: Number(e.target.value) })} />
          </Field>
          <Checkbox label="Aktif" checked={f.IsActive ?? true} onChange={(e) => set({ IsActive: e.target.checked })} />
        </div>
      </Slideover>

      <Modal
        open={!!del}
        onClose={() => setDel(null)}
        title="Hapus menu?"
        description={`Menu "${del?.MenuName}" dihapus; sub-menunya pindah ke tingkat atas.`}
        footer={
          <>
            <Button variant="ghost" color="neutral" onClick={() => setDel(null)}>Batal</Button>
            <Button color="error" loading={busy} onClick={() => del && run(() => request('delete', `menus/${del.ID}`), 'Menu dihapus')}>Hapus</Button>
          </>
        }
      >
        <span />
      </Modal>
    </>
  );
}
