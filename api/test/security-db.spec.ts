// Uji keamanan dengan database sungguhan (PGlite di memori): naik pangkat lewat menu admin, batas percobaan login,
// dan batas skor. Layanan dipanggil langsung (tanpa HTTP) dengan Access seperti yang dihasilkan AuthGuard.
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { AccessService } from '../src/common/auth';
import { createDb, type DB } from '../src/database/db';
import { menus, roles, users } from '../src/database/schema';
import { seed } from '../src/database/seed';
import { AdminService } from '../src/modules/admin/admin';
import { AuthService } from '../src/modules/auth/auth';
import { GamesService } from '../src/modules/games/games';

let db: DB;
let access: AccessService;
let admin: AdminService;
let auth: AuthService;
let games: GamesService;
const menuId = async (name: string) => (await db.select({ ID: menus.ID }).from(menus).where(eq(menus.MenuName, name)))[0].ID;
const roleId = async (name: string) => (await db.select({ ID: roles.ID }).from(roles).where(sql`lower(${roles.RoleName}) = ${name.toLowerCase()}`))[0].ID;
const userId = async (name: string) => (await db.select({ ID: users.ID }).from(users).where(eq(users.Username, name)))[0].ID;
const acc = async (name: string) => (await access.get(await userId(name)))!;

beforeAll(async () => {
  process.env.SEED_ADMIN_PASSWORD = 'admin-rahasia-123';
  ({ db } = await createDb('pglite://'));
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  await migrate(db as never, { migrationsFolder: path.resolve(__dirname, '../drizzle') });
  await seed(db);
  access = new AccessService(db);
  admin = new AdminService(db, access);
  auth = new AuthService(db, access);
  games = new GamesService(db);
  const su = await acc('admin');
  const { ID: manajer } = await admin.saveRole(su, null, { RoleName: 'Manajer', MenuIDs: [await menuId('Pengguna')] });
  await admin.saveUser(su, null, { Username: 'manajer', Name: 'Manajer', Password: 'rahasia-123', RoleIDs: [manajer!] });
  await admin.saveUser(su, null, { Username: 'adminbiasa', Name: 'Admin', Password: 'rahasia-123', RoleIDs: [await roleId('Administrator')] });
  await admin.saveUser(su, null, { Username: 'pemain', Name: 'Pemain', Password: 'rahasia-123', RoleIDs: [await roleId('Pemain')] });
  await admin.saveUser(su, null, { Username: 'kosong', Name: 'Kosong', Password: 'rahasia-123' });
}, 60_000);

describe('naik pangkat lewat menu Pengguna / Role / Menu', () => {
  it('pengelola non-admin tidak bisa memberi diri role admin atau menu yang tidak ia punya', async () => {
    const m = await acc('manajer');
    await expect(admin.saveUser(m, m.id, { RoleIDs: [await roleId('Administrator')] })).rejects.toThrow(/admin/);
    await expect(admin.saveUser(m, m.id, { MenuIDs: [await menuId('Role')] })).rejects.toThrow(/tidak Anda miliki/);
    await expect(admin.saveUser(m, null, { Username: 'baru', Name: 'B', Password: 'rahasia-123', RoleIDs: [await roleId('Pemain')] })).rejects.toThrow(/tidak Anda miliki/);
  });
  it('tidak bisa mengubah / menghapus akun yang haknya lebih tinggi (reset password admin = ambil alih)', async () => {
    const m = await acc('manajer');
    await expect(admin.saveUser(m, await userId('admin'), { Password: 'diambil-alih' })).rejects.toThrow();
    await expect(admin.saveUser(m, await userId('adminbiasa'), { Password: 'diambil-alih' })).rejects.toThrow(/admin/);
    await expect(admin.saveUser(m, await userId('pemain'), { Password: 'diambil-alih' })).rejects.toThrow(/tidak Anda miliki/);
    await expect(admin.deleteUser(m, await userId('adminbiasa'))).rejects.toThrow(/admin/);
  });
  it('yang setara atau di bawahnya tetap bisa dikelola', async () => {
    const m = await acc('manajer');
    await expect(admin.saveUser(m, await userId('kosong'), { Name: 'Diubah', RoleIDs: [await roleId('Manajer')] })).resolves.toBeTruthy();
  });
  it('pemegang menu Role tidak bisa membuat role admin / mengubah role admin; menu hanya admin', async () => {
    const su = await acc('admin');
    await admin.saveRole(su, await roleId('Manajer'), { MenuIDs: [await menuId('Pengguna'), await menuId('Role'), await menuId('Menu')] });
    const m = await acc('manajer');
    await expect(admin.saveRole(m, null, { RoleName: 'Super', IsAdmin: true })).rejects.toThrow(/admin/);
    await expect(admin.saveRole(m, await roleId('Manajer'), { IsAdmin: true })).rejects.toThrow(/admin/);
    await expect(admin.saveRole(m, await roleId('Administrator'), { MenuIDs: [] })).rejects.toThrow(/admin/);
    await expect(admin.saveRole(m, await roleId('Manajer'), { MenuIDs: [await menuId('Lobi Room')] })).rejects.toThrow(/tidak Anda miliki/);
    await expect(admin.saveMenu(m, await menuId('Pengguna'), { MenuName: 'Pengguna Lama' })).rejects.toThrow(/admin/);
    expect((await admin.saveRole(su, null, { RoleName: 'Admin Dua', IsAdmin: true })).ID).toBeTruthy(); // admin tetap bisa
  });
});

describe('batas percobaan login (di database, lintas instance)', () => {
  it('10 gagal per username → terkunci walau password benar; username tak dikenal = pesan sama', async () => {
    for (let i = 0; i < 10; i++) await expect(auth.login({ username: 'pemain', password: 'salah' }, '10.0.0.1')).rejects.toThrow(/salah/);
    await expect(auth.login({ username: 'pemain', password: 'rahasia-123' }, '10.0.0.1')).rejects.toThrow(/Terlalu banyak/);
    await expect(auth.login({ username: 'pemain', password: 'rahasia-123' }, '10.0.0.2')).resolves.toHaveProperty('token');
    await expect(auth.login({ username: 'tidak-ada', password: 'x' }, '10.0.0.2')).rejects.toThrow(/Username atau password salah/);
  });
  it('menyebar tebakan ke banyak username dari satu IP tetap tertahan (50 / 15 menit)', async () => {
    for (let i = 0; i < 50; i++) await auth.login({ username: `u${i}`, password: 'x' }, '10.0.0.9').catch(() => undefined);
    await expect(auth.login({ username: 'pemain', password: 'rahasia-123' }, '10.0.0.9')).rejects.toThrow(/Terlalu banyak/);
  }, 60_000);
});

describe('skor permainan solo', () => {
  it('skor mustahil, data tambahan besar, dan banjir kiriman ditolak', async () => {
    const p = await acc('pemain');
    await expect(games.addScore(p, { game: 'ketik', score: 301 })).rejects.toThrow(/tidak masuk akal/);
    await expect(games.addScore(p, { game: 'roda', score: 1 })).rejects.toThrow(/tidak masuk akal/);
    await expect(games.addScore(p, { game: 'ketik', score: 80, meta: { x: 'a'.repeat(2000) } })).rejects.toThrow(/terlalu besar/);
    await expect(games.addScore(p, { game: 'ketik', score: 80 })).resolves.toEqual({ best: 80 });
    await expect(games.addScore(p, { game: 'ketik', score: 90 })).rejects.toThrow(/Terlalu cepat/);
    await expect(games.addScore(p, { game: 'sudoku', score: 3000 })).resolves.toEqual({ best: 3000 }); // game lain tidak terpengaruh
  });
});

describe('room permainan', () => {
  it('dadu Kupu Sakura hanya untuk super admin', async () => {
    const room = async (a: Awaited<ReturnType<typeof acc>>) => {
      const { room: r } = (await games.create(a, { game: 'monopoly' })) as { room: { ID: string } };
      await games.addBot(a, r.ID);
      await games.start(a, r.ID);
      return r.ID;
    };
    const p = await acc('pemain');
    const pid = await room(p);
    await expect(games.action(p, pid, { type: 'dice', skin: 'kupu' })).rejects.toThrow(/eksklusif/);
    await expect(games.action(p, pid, { type: 'dice', skin: 'sakura' })).resolves.toBeTruthy();
    const su = await acc('admin');
    await expect(games.action(su, await room(su), { type: 'dice', skin: 'kupu' })).resolves.toBeTruthy();
  });
});
