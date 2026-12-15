// ================================================================
// seed.ts — Data awal idempoten: menu (pola Lunox), role Administrator & Pemain, akun super admin pertama
// ================================================================
// Menu yang sudah ada (MenuName sama) tidak ditimpa → perubahan admin lewat halaman Menu tetap aman.
// ================================================================
import { eq, sql } from 'drizzle-orm';
import { hashPassword } from '../common/security';
import { MINI_GAMES } from '../modules/games/engines';
import type { DB } from './db';
import { menus, roleMenus, roles, userRoles, users } from './schema';

type Seed = { name: string; icon: string; route?: string; children?: Seed[] };
export const MENU_TREE: Seed[] = [
  { name: 'Beranda', icon: 'house', route: '/' },
  { name: 'Dashboard', icon: 'layout-dashboard', route: '/dashboard' },
  {
    name: 'Permainan',
    icon: 'gamepad-2',
    children: [
      { name: 'Lobi Room', icon: 'door-open', route: '/games' },
      { name: 'Juragan Nusantara', icon: 'building-2', route: '/games/monopoly' },
      { name: 'Ludo', icon: 'dices', route: '/games/ludo' },
      { name: 'Ular Tangga', icon: 'trending-up', route: '/games/snakes' },
      { name: 'Mahjong', icon: 'layers', route: '/games/mahjong' },
      { name: 'Mahjong 13 Ubin', icon: 'layers', route: '/games/mahjong4' },
      { name: 'Poker', icon: 'spade', route: '/games/poker' },
      { name: 'Kartu Kilat', icon: 'zap', route: '/games/kilat' },
      { name: 'Catur', icon: 'crown', route: '/games/catur' },
      { name: 'Warung Sibuk', icon: 'utensils', route: '/games/diner' },
      { name: 'Empat Sejajar', icon: 'grid-3x3', route: '/games/connect4' },
      { name: 'XOX', icon: 'hash', route: '/games/tictactoe' },
    ],
  },
  { name: 'Mini Game', icon: 'joystick', children: MINI_GAMES.map((g) => ({ name: g.menuName, icon: g.icon, route: `/games/${g.code}` })) },
  { name: 'Peringkat', icon: 'trophy', route: '/leaderboard' },
  { name: 'Riwayat Main', icon: 'history', route: '/history' },
  {
    name: 'Pengaturan',
    icon: 'settings',
    children: [
      { name: 'Pengguna', icon: 'users', route: '/settings/users' },
      { name: 'Role', icon: 'shield', route: '/settings/roles' },
      { name: 'Menu', icon: 'list-tree', route: '/settings/menus' },
    ],
  },
];
const ADMIN_ONLY = ['Pengaturan', 'Pengguna', 'Role', 'Menu'];

export async function seed(db: DB, log = console.log) {
  let order = 0;
  const ids = new Map<string, number>();
  const put = async (s: Seed, parent: number | null) => {
    order += 10;
    await db
      .insert(menus)
      .values({ MenuName: s.name, MenuType: s.children ? 'group' : 'page', Icon: s.icon, Route: s.route ?? null, ParentMenuID: parent, SortOrder: order })
      .onConflictDoNothing();
    const [row] = await db.select({ ID: menus.ID }).from(menus).where(eq(menus.MenuName, s.name));
    ids.set(s.name, row.ID);
    for (const c of s.children ?? []) await put(c, row.ID);
  };
  // menu yang berganti nama: ubin di tempat agar hak akses role tetap terbawa
  await db.update(menus).set({ MenuName: 'Mahjong 13 Ubin' }).where(eq(menus.MenuName, 'Mahjong 4 Pemain'));
  for (const s of MENU_TREE) await put(s, null);

  for (const r of [
    { RoleName: 'Administrator', RoleDescription: 'Semua menu, termasuk pengaturan pengguna / role / menu', IsAdmin: true },
    { RoleName: 'Pemain', RoleDescription: 'Semua permainan, peringkat, riwayat', IsAdmin: false },
  ])
    await db.insert(roles).values(r).onConflictDoNothing();
  const [player] = await db.select().from(roles).where(sql`lower(${roles.RoleName}) = 'pemain'`);
  const [admin] = await db.select().from(roles).where(sql`lower(${roles.RoleName}) = 'administrator'`);
  const playerMenus = [...ids].filter(([n]) => !ADMIN_ONLY.includes(n)).map(([, id]) => id);
  // role Pemain baru (belum punya menu) → semua menu non-pengaturan; setelah itu diatur admin lewat halaman Role
  const [has] = await db.select({ m: roleMenus.MenuID }).from(roleMenus).where(eq(roleMenus.RoleID, player.ID)).limit(1);
  if (!has) await db.insert(roleMenus).values(playerMenus.map((MenuID) => ({ RoleID: player.ID, MenuID })));
  // semua permainan (termasuk yang baru dirilis) selalu terbuka untuk role Pemain & role lain yang punya Lobi Room
  const games = [...(MENU_TREE.find((m) => m.name === 'Permainan')?.children ?? []), ...MENU_TREE.filter((m) => m.name === 'Mini Game').flatMap((m) => [m, ...m.children!])].map((c) => ids.get(c.name)!);
  const lobby = ids.get('Lobi Room')!;
  const holders = await db.select({ RoleID: roleMenus.RoleID }).from(roleMenus).where(eq(roleMenus.MenuID, lobby));
  const gameRoles = new Set([player.ID, ...holders.map((h) => h.RoleID)]);
  await db
    .insert(roleMenus)
    .values([...gameRoles].flatMap((RoleID) => games.map((MenuID) => ({ RoleID, MenuID }))))
    .onConflictDoNothing();

  const username = process.env.SEED_ADMIN_USERNAME || 'admin';
  const [exists] = await db
    .select({ ID: users.ID })
    .from(users)
    .where(sql`lower(${users.Username}) = ${username.toLowerCase()}`);
  if (!exists) {
    const password = process.env.SEED_ADMIN_PASSWORD;
    if (!password && process.env.NODE_ENV === 'production') throw new Error('SEED_ADMIN_PASSWORD wajib diisi untuk membuat akun admin pertama');
    const [u] = await db
      .insert(users)
      .values({ Username: username, Name: 'Administrator', Password: await hashPassword(password || 'admin12345'), IsSuperAdmin: true, Color: '#8b5cf6' })
      .returning({ ID: users.ID });
    await db.insert(userRoles).values({ UserID: u.ID, RoleID: admin.ID });
    log(`[seed] akun super admin "${username}" dibuat`);
  }
  log(`[seed] ${ids.size} menu, role Administrator & Pemain siap`);
}
