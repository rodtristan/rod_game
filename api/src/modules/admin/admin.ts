// ================================================================
// admin — Pengaturan: Pengguna, Role, Menu (pola Lunox: role → menu, menu tambahan per user)
// ================================================================
//   /users  (menu "Pengguna")  GET · POST · PATCH :id · DELETE :id
//   /roles  (menu "Role")      GET · POST · PATCH :id · DELETE :id   (MenuIDs = hak akses menu role)
//   /menus  (menu "Menu")      GET (juga untuk Role / Pengguna) · POST · PATCH :id · DELETE :id
// ================================================================
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsHexColor, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { asc, count, eq, inArray, sql } from 'drizzle-orm';
import { type Access, AccessService, CurrentUser, Menu } from '../../common/auth';
import { hashPassword } from '../../common/security';
import { type DB, DB_TOKEN } from '../../database/db';
import { menus, roleMenus, roles, userMenus, userRoles, users } from '../../database/schema';

class UserDto {
  @IsOptional() @IsString() @Matches(/^[a-zA-Z0-9._-]{3,50}$/, { message: 'Username 3–50 karakter: huruf, angka, titik, garis bawah, strip' }) Username?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(255) Name?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null && v !== '') @IsEmail() Email?: string | null;
  @IsOptional() @IsString() @MinLength(8, { message: 'Password minimal 8 karakter' }) @MaxLength(200) Password?: string;
  @IsOptional() @IsHexColor() Color?: string;
  @IsOptional() @IsBoolean() IsActive?: boolean;
  @IsOptional() @IsBoolean() IsSuperAdmin?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsInt({ each: true }) RoleIDs?: number[];
  @IsOptional() @IsArray() @ArrayMaxSize(500) @IsInt({ each: true }) MenuIDs?: number[];
}
class RoleDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) RoleName?: string;
  @IsOptional() @IsString() @MaxLength(500) RoleDescription?: string;
  @IsOptional() @IsBoolean() IsAdmin?: boolean;
  @IsOptional() @IsBoolean() IsActive?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(500) @IsInt({ each: true }) MenuIDs?: number[];
}
class MenuDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(255) MenuName?: string;
  @IsOptional() @IsIn(['group', 'page']) MenuType?: string;
  @IsOptional() @IsString() @MaxLength(100) Icon?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(500) Route?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() ParentMenuID?: number | null;
  @IsOptional() @IsInt() SortOrder?: number;
  @IsOptional() @IsBoolean() IsActive?: boolean;
}

/** Pelanggaran unique Postgres → pesan ramah. */
function friendly(e: unknown, what: string): never {
  const code = (e as { code?: string; cause?: { code?: string } }).code ?? (e as { cause?: { code?: string } }).cause?.code;
  if (code === '23505') throw new BadRequestException(`${what} sudah dipakai`);
  throw e;
}

@Injectable()
export class AdminService {
  constructor(
    @Inject(DB_TOKEN) private readonly db: DB,
    private readonly access: AccessService,
  ) {}

  // ── pencegahan naik pangkat ──
  // Pengelola yang bukan admin hanya boleh memberi role/menu yang haknya sudah ia punya, dan hanya boleh mengubah
  // akun / role yang haknya tidak melebihi dirinya (kalau tidak: beri diri role admin, atau reset password admin lalu masuk).
  private async rolesWithin(me: Access, roleIds: number[]) {
    if (me.isAdmin || !roleIds.length) return;
    const rs = await this.db.select({ IsAdmin: roles.IsAdmin }).from(roles).where(inArray(roles.ID, roleIds));
    if (rs.some((r) => r.IsAdmin)) throw new ForbiddenException('Hanya admin yang boleh memberi / mengubah role admin');
    const rm = await this.db.select({ MenuID: roleMenus.MenuID }).from(roleMenus).where(inArray(roleMenus.RoleID, roleIds));
    this.menusWithin(me, rm.map((x) => x.MenuID));
  }
  private menusWithin(me: Access, menuIds: number[]) {
    if (!me.isAdmin && menuIds.some((m) => !me.menuIds.includes(m))) throw new ForbiddenException('Tidak bisa memberi / mengubah hak menu yang tidak Anda miliki');
  }
  /** Hak akun target dihitung dari semua role (termasuk nonaktif) & menu tambahan — bisa diaktifkan kembali. */
  private async userWithin(me: Access, userId: string) {
    if (me.isAdmin) return;
    const ur = await this.db.select({ RoleID: userRoles.RoleID }).from(userRoles).where(eq(userRoles.UserID, userId));
    await this.rolesWithin(
      me,
      ur.map((x) => x.RoleID),
    );
    const um = await this.db.select({ MenuID: userMenus.MenuID }).from(userMenus).where(eq(userMenus.UserID, userId));
    this.menusWithin(
      me,
      um.map((x) => x.MenuID),
    );
  }
  private adminOnly(me: Access) {
    if (!me.isAdmin) throw new ForbiddenException('Hanya admin yang boleh mengubah master menu');
  }

  // ── users ──
  async listUsers() {
    const list = await this.db
      .select({ ID: users.ID, Username: users.Username, Name: users.Name, Email: users.Email, Color: users.Color, IsActive: users.IsActive, IsSuperAdmin: users.IsSuperAdmin, LastLoginAt: users.LastLoginAt, CreatedAt: users.CreatedAt })
      .from(users)
      .orderBy(asc(users.Name));
    const ur = await this.db.select({ UserID: userRoles.UserID, RoleID: userRoles.RoleID }).from(userRoles);
    const um = await this.db.select({ UserID: userMenus.UserID, MenuID: userMenus.MenuID }).from(userMenus);
    return list.map((u) => ({ ...u, RoleIDs: ur.filter((x) => x.UserID === u.ID).map((x) => x.RoleID), MenuIDs: um.filter((x) => x.UserID === u.ID).map((x) => x.MenuID) }));
  }

  async saveUser(me: Access, id: string | null, dto: UserDto) {
    if (dto.IsSuperAdmin !== undefined && !me.isSuperAdmin) throw new ForbiddenException('Hanya super admin yang boleh mengatur super admin');
    if (id === me.id && (dto.IsActive === false || dto.IsSuperAdmin === false)) throw new BadRequestException('Tidak bisa menonaktifkan / menurunkan akun sendiri');
    if (id) await this.userWithin(me, id);
    if (dto.RoleIDs) await this.rolesWithin(me, dto.RoleIDs);
    if (dto.MenuIDs) this.menusWithin(me, dto.MenuIDs);
    return this.db.transaction(async (tx) => {
      let userId = id;
      try {
        if (!userId) {
          if (!dto.Username || !dto.Name || !dto.Password) throw new BadRequestException('Username, nama, dan password wajib diisi');
          const [row] = await tx
            .insert(users)
            .values({ Username: dto.Username, Name: dto.Name, Email: dto.Email || null, Password: await hashPassword(dto.Password), Color: dto.Color, IsActive: dto.IsActive ?? true, IsSuperAdmin: dto.IsSuperAdmin ?? false })
            .returning({ ID: users.ID });
          userId = row.ID;
        } else {
          const [cur] = await tx.select().from(users).where(eq(users.ID, userId));
          if (!cur) throw new NotFoundException('User tidak ditemukan');
          if (cur.IsSuperAdmin && !me.isSuperAdmin) throw new ForbiddenException('Akun super admin hanya bisa diubah super admin');
          const bump = dto.Password !== undefined || dto.IsActive === false;
          await tx
            .update(users)
            .set({
              Username: dto.Username,
              Name: dto.Name,
              Email: dto.Email === undefined ? undefined : dto.Email || null,
              Color: dto.Color,
              IsActive: dto.IsActive,
              IsSuperAdmin: dto.IsSuperAdmin,
              Password: dto.Password ? await hashPassword(dto.Password) : undefined,
              TokenVersion: bump ? cur.TokenVersion + 1 : undefined,
            })
            .where(eq(users.ID, userId));
        }
      } catch (e) {
        friendly(e, 'Username');
      }
      if (dto.RoleIDs) {
        await tx.delete(userRoles).where(eq(userRoles.UserID, userId!));
        if (dto.RoleIDs.length) await tx.insert(userRoles).values([...new Set(dto.RoleIDs)].map((RoleID) => ({ UserID: userId!, RoleID })));
      }
      if (dto.MenuIDs) {
        await tx.delete(userMenus).where(eq(userMenus.UserID, userId!));
        if (dto.MenuIDs.length) await tx.insert(userMenus).values([...new Set(dto.MenuIDs)].map((MenuID) => ({ UserID: userId!, MenuID })));
      }
      this.access.invalidate(userId!);
      return { ID: userId };
    });
  }

  async deleteUser(me: Access, id: string) {
    if (id === me.id) throw new BadRequestException('Tidak bisa menghapus akun sendiri');
    const [cur] = await this.db.select({ s: users.IsSuperAdmin }).from(users).where(eq(users.ID, id));
    if (!cur) throw new NotFoundException('User tidak ditemukan');
    if (cur.s && !me.isSuperAdmin) throw new ForbiddenException('Akun super admin hanya bisa dihapus super admin');
    await this.userWithin(me, id);
    await this.db.delete(users).where(eq(users.ID, id));
    this.access.invalidate(id);
    return { ok: true };
  }

  // ── roles ──
  async listRoles() {
    const list = await this.db.select().from(roles).orderBy(asc(roles.RoleName));
    const rm = await this.db.select({ RoleID: roleMenus.RoleID, MenuID: roleMenus.MenuID }).from(roleMenus);
    const cnt = await this.db.select({ RoleID: userRoles.RoleID, n: count() }).from(userRoles).groupBy(userRoles.RoleID);
    return list.map((r) => ({ ...r, MenuIDs: rm.filter((x) => x.RoleID === r.ID).map((x) => x.MenuID), UserCount: cnt.find((c) => c.RoleID === r.ID)?.n ?? 0 }));
  }

  async saveRole(me: Access, id: number | null, dto: RoleDto) {
    if (!me.isAdmin && dto.IsAdmin) throw new ForbiddenException('Hanya admin yang boleh membuat role admin');
    if (id) await this.rolesWithin(me, [id]);
    if (dto.MenuIDs) this.menusWithin(me, dto.MenuIDs);
    const r = await this.db.transaction(async (tx) => {
      let roleId = id;
      const { MenuIDs, ...fields } = dto;
      try {
        if (!roleId) {
          if (!fields.RoleName) throw new BadRequestException('Nama role wajib diisi');
          [{ ID: roleId }] = await tx
            .insert(roles)
            .values({ ...fields, RoleName: fields.RoleName })
            .returning({ ID: roles.ID });
        } else if (Object.keys(fields).length) {
          const upd = await tx.update(roles).set(fields).where(eq(roles.ID, roleId)).returning({ ID: roles.ID });
          if (!upd.length) throw new NotFoundException('Role tidak ditemukan');
        }
      } catch (e) {
        friendly(e, 'Nama role');
      }
      if (MenuIDs) {
        await tx.delete(roleMenus).where(eq(roleMenus.RoleID, roleId!));
        if (MenuIDs.length) await tx.insert(roleMenus).values([...new Set(MenuIDs)].map((MenuID) => ({ RoleID: roleId!, MenuID })));
      }
      return { ID: roleId };
    });
    this.access.invalidate();
    return r;
  }

  async deleteRole(me: Access, id: number) {
    await this.rolesWithin(me, [id]);
    await this.db.delete(roles).where(eq(roles.ID, id));
    this.access.invalidate();
    return { ok: true };
  }

  // ── menus ──
  listMenus() {
    return this.db.select().from(menus).orderBy(asc(menus.SortOrder), asc(menus.ID));
  }

  async saveMenu(me: Access, id: number | null, dto: MenuDto) {
    this.adminOnly(me); // hak akses dicocokkan lewat nama menu → mengganti nama menu = mengambil hak menu lain
    if (id && dto.ParentMenuID === id) throw new BadRequestException('Menu tidak bisa menjadi induk dirinya sendiri');
    try {
      if (!id) {
        if (!dto.MenuName) throw new BadRequestException('Nama menu wajib diisi');
        const [row] = await this.db
          .insert(menus)
          .values({ ...dto, MenuName: dto.MenuName })
          .returning();
        return row;
      }
      const [row] = await this.db.update(menus).set(dto).where(eq(menus.ID, id)).returning();
      if (!row) throw new NotFoundException('Menu tidak ditemukan');
      return row;
    } catch (e) {
      friendly(e, 'Nama menu');
    } finally {
      this.access.invalidate();
    }
  }

  async deleteMenu(me: Access, id: number) {
    this.adminOnly(me);
    await this.db.update(menus).set({ ParentMenuID: null }).where(eq(menus.ParentMenuID, id));
    await this.db.delete(menus).where(eq(menus.ID, id));
    this.access.invalidate();
    return { ok: true };
  }

  /** Ringkasan untuk dashboard admin. */
  async summary() {
    const [u] = await this.db.select({ n: count(), active: sql<number>`count(*) filter (where ${users.IsActive})` }).from(users);
    const [r] = await this.db.select({ n: count() }).from(roles);
    const [m] = await this.db.select({ n: count() }).from(menus).where(inArray(menus.MenuType, ['page']));
    return { users: Number(u.n), activeUsers: Number(u.active), roles: Number(r.n), menus: Number(m.n) };
  }
}

@Controller('users')
@Menu('Pengguna')
export class UsersController {
  constructor(private readonly svc: AdminService) {}
  @Get() list() {
    return this.svc.listUsers();
  }
  @Post() create(@CurrentUser() me: Access, @Body() dto: UserDto) {
    return this.svc.saveUser(me, null, dto);
  }
  @Patch(':id') update(@CurrentUser() me: Access, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UserDto) {
    return this.svc.saveUser(me, id, dto);
  }
  @Delete(':id') remove(@CurrentUser() me: Access, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.deleteUser(me, id);
  }
}

@Controller('roles')
export class RolesController {
  constructor(private readonly svc: AdminService) {}
  @Get() @Menu('Role', 'Pengguna') list() {
    return this.svc.listRoles();
  }
  @Post() @Menu('Role') create(@CurrentUser() me: Access, @Body() dto: RoleDto) {
    return this.svc.saveRole(me, null, dto);
  }
  @Patch(':id') @Menu('Role') update(@CurrentUser() me: Access, @Param('id', ParseIntPipe) id: number, @Body() dto: RoleDto) {
    return this.svc.saveRole(me, id, dto);
  }
  @Delete(':id') @Menu('Role') remove(@CurrentUser() me: Access, @Param('id', ParseIntPipe) id: number) {
    return this.svc.deleteRole(me, id);
  }
}

@Controller('menus')
export class MenusController {
  constructor(private readonly svc: AdminService) {}
  @Get() @Menu('Menu', 'Role', 'Pengguna') list() {
    return this.svc.listMenus();
  }
  @Get('summary') @Menu('Pengguna', 'Role', 'Menu') summary() {
    return this.svc.summary();
  }
  @Post() @Menu('Menu') create(@CurrentUser() me: Access, @Body() dto: MenuDto) {
    return this.svc.saveMenu(me, null, dto);
  }
  @Patch(':id') @Menu('Menu') update(@CurrentUser() me: Access, @Param('id', ParseIntPipe) id: number, @Body() dto: MenuDto) {
    return this.svc.saveMenu(me, id, dto);
  }
  @Delete(':id') @Menu('Menu') remove(@CurrentUser() me: Access, @Param('id', ParseIntPipe) id: number) {
    return this.svc.deleteMenu(me, id);
  }
}

@Module({ controllers: [UsersController, RolesController, MenusController], providers: [AdminService] })
export class AdminModule {}
