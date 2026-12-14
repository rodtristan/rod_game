'use client';
// Pilih menu (pohon centang) untuk role / akses tambahan user. Centang grup = centang semua anaknya.
import { Checkbox, Icon } from '@/components/ui';

export interface MenuRow {
  ID: number;
  MenuName: string;
  MenuType: string | null;
  Icon: string | null;
  Route: string | null;
  ParentMenuID: number | null;
  SortOrder: number;
  IsActive: boolean;
}

export function childrenOf(menus: MenuRow[], parent: number | null) {
  return menus.filter((m) => m.ParentMenuID === parent).sort((a, b) => a.SortOrder - b.SortOrder || a.ID - b.ID);
}

export function MenuPicker({ menus, value, onChange }: { menus: MenuRow[]; value: number[]; onChange: (ids: number[]) => void }) {
  const set = new Set(value);
  const descend = (id: number): number[] => [id, ...childrenOf(menus, id).flatMap((c) => descend(c.ID))];
  const toggle = (id: number, on: boolean) => {
    const ids = descend(id);
    const next = new Set(set);
    for (const i of ids) {
      if (on) next.add(i);
      else next.delete(i);
    }
    // anak dicentang → induk ikut dicentang agar grup tampil di sidebar
    let p = menus.find((m) => m.ID === id)?.ParentMenuID ?? null;
    while (on && p !== null) {
      next.add(p);
      p = menus.find((m) => m.ID === p)?.ParentMenuID ?? null;
    }
    onChange([...next]);
  };
  const render = (parent: number | null, depth: number): React.ReactNode =>
    childrenOf(menus, parent).map((m) => (
      <div key={m.ID}>
        <div className="flex items-center gap-2 py-1" style={{ paddingInlineStart: depth * 20 }}>
          <Checkbox checked={set.has(m.ID)} onChange={(e) => toggle(m.ID, e.target.checked)} label={
            <span className="flex items-center gap-1.5">
              <Icon name={m.Icon || 'circle'} className="size-4 text-muted" />
              <span className={m.MenuType === 'group' ? 'font-semibold' : ''}>{m.MenuName}</span>
              {!m.IsActive && <span className="text-xs text-error">(nonaktif)</span>}
            </span>
          } />
        </div>
        {render(m.ID, depth + 1)}
      </div>
    ));
  return <div className="max-h-80 overflow-y-auto rounded-md p-2 ring-1 ring-default">{render(null, 0)}</div>;
}
