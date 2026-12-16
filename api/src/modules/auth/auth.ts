// ================================================================
// auth — login / logout (cookie httpOnly rg_at), profil sendiri, ganti password, menu milik user (pohon sidebar)
// ================================================================
//   POST /auth/register (publik, role Pemain) · POST /auth/login · POST /auth/logout · GET /auth/me · GET /auth/menus · PATCH /auth/profile · POST /auth/change-password
// ================================================================
import { Body, Controller, Get, HttpCode, Inject, Injectable, Module, Patch, Post, Req, Res, UnauthorizedException, BadRequestException, ConflictException, HttpException } from '@nestjs/common';
import { IsHexColor, IsOptional, IsString, Matches, MaxLength, MinLength, IsEmail, ValidateIf } from 'class-validator';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { type Access, AccessService, CurrentUser, Public } from '../../common/auth';
import { clearHits, guard, hit } from '../../common/rate-limit';
import { hashPassword, signJwt, verifyPassword } from '../../common/security';
import { COOKIE, jwtSecret, TOKEN_DAYS } from '../../config/env';
import { type DB, DB_TOKEN } from '../../database/db';
import { menus, roles, userRoles, users } from '../../database/schema';

class LoginDto {
  @IsString() @MinLength(1) @MaxLength(100) username: string;
  @IsString() @MinLength(1) @MaxLength(200) password: string;
}
class RegisterDto {
  @IsString() @Matches(/^[a-zA-Z0-9_.]{3,30}$/, { message: 'Username 3–30 karakter: huruf, angka, titik, atau garis bawah' }) username: string;
  @IsEmail({}, { message: 'Format email tidak valid' }) @MaxLength(255) email: string;
  @IsString() @MinLength(8, { message: 'Password minimal 8 karakter' }) @MaxLength(200) password: string;
}
class ProfileDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(255) Name?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null && v !== '') @IsEmail() Email?: string | null;
  @IsOptional() @IsHexColor() Color?: string;
  @IsOptional() @IsString() @MaxLength(300) Bio?: string;
}
class PasswordDto {
  @IsString() currentPassword: string;
  @IsString() @MinLength(8) @MaxLength(200) newPassword: string;
}

export interface MenuNode {
  ID: number;
  MenuName: string;
  MenuType: string;
  Icon: string | null;
  Route: string | null;
  ParentMenuID: number | null;
  SortOrder: number;
  Children: MenuNode[];
}

export function buildTree<T extends { ID: number; ParentMenuID: number | null }>(rows: T[]): (T & { Children: unknown[] })[] {
  const nodes = new Map(rows.map((r) => [r.ID, { ...r, Children: [] as unknown[] }]));
  const roots: (T & { Children: unknown[] })[] = [];
  for (const n of nodes.values()) {
    const parent = n.ParentMenuID != null ? nodes.get(n.ParentMenuID) : undefined;
    (parent ? parent.Children : roots).push(n);
  }
  return roots;
}

// Batas (di database, berlaku untuk semua instance): login gagal 10 / 15 menit per IP+username dan 50 per IP
// (menyebar tebakan ke banyak username tetap tertahan); pendaftaran 5 / jam per IP.
const WINDOW = 15 * 60_000;
const SIGNUP_WINDOW = 60 * 60_000;
const TOO_MANY = 'Terlalu banyak percobaan gagal. Coba lagi 15 menit lagi.';
/** Hash pembanding untuk username yang tidak ada → waktu jawab sama (username tidak bisa ditebak lewat waktu). */
let dummyHash: Promise<string> | null = null;
const COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];

function setCookie(reply: FastifyReply, token: string | null) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  const value = token ? `${COOKIE}=${token}; Max-Age=${TOKEN_DAYS * 86400}` : `${COOKIE}=; Max-Age=0`;
  void reply.header('set-cookie', `${value}; Path=/; HttpOnly; SameSite=Lax${secure}`);
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB_TOKEN) private readonly db: DB,
    private readonly access: AccessService,
  ) {}

  async login(dto: LoginDto, ip: string) {
    const key = `login:${ip}|${dto.username.trim().toLowerCase()}`.slice(0, 200);
    await guard(this.db, key, 10, TOO_MANY);
    await guard(this.db, `login-ip:${ip}`, 50, TOO_MANY);
    const [u] = await this.db
      .select()
      .from(users)
      .where(sql`lower(${users.Username}) = ${dto.username.trim().toLowerCase()}`)
      .limit(1);
    const ok = await verifyPassword(dto.password, u?.Password ?? (await (dummyHash ??= hashPassword('tidak-ada-user'))));
    if (!u || !u.IsActive || !ok) {
      await hit(this.db, key, WINDOW);
      await hit(this.db, `login-ip:${ip}`, WINDOW);
      throw new UnauthorizedException('Username atau password salah');
    }
    await clearHits(this.db, key);
    await this.db.update(users).set({ LastLoginAt: new Date() }).where(eq(users.ID, u.ID));
    return { token: signJwt({ sub: u.ID, tv: u.TokenVersion }, jwtSecret(), TOKEN_DAYS), user: { ID: u.ID, Username: u.Username, Name: u.Name } };
  }

  /** Daftar akun baru (role Pemain) lalu langsung masuk. */
  async register(dto: RegisterDto, ip: string) {
    await guard(this.db, `signup:${ip}`, 5, 'Terlalu banyak pendaftaran dari jaringan ini. Coba lagi nanti.');
    const username = dto.username.trim();
    const email = dto.email.trim().toLowerCase();
    const [dupUser] = await this.db.select({ ID: users.ID }).from(users).where(sql`lower(${users.Username}) = ${username.toLowerCase()}`).limit(1);
    if (dupUser) throw new ConflictException('Username sudah dipakai');
    const [dupMail] = await this.db.select({ ID: users.ID }).from(users).where(sql`lower(${users.Email}) = ${email}`).limit(1);
    if (dupMail) throw new ConflictException('Email sudah terdaftar');
    const [player] = await this.db.select({ ID: roles.ID }).from(roles).where(sql`lower(${roles.RoleName}) = 'pemain'`).limit(1);
    if (!player) throw new HttpException('Pendaftaran belum tersedia (role Pemain belum ada)', 503);
    const u = await this.db
      .transaction(async (tx) => {
        const [row] = await tx
          .insert(users)
          .values({ Username: username, Name: username, Email: email, Password: await hashPassword(dto.password), Color: COLORS[Math.floor(Math.random() * COLORS.length)] })
          .returning({ ID: users.ID, Username: users.Username, Name: users.Name, TokenVersion: users.TokenVersion });
        await tx.insert(userRoles).values({ UserID: row.ID, RoleID: player.ID });
        return row;
      })
      .catch((e: { cause?: { code?: string }; code?: string }) => {
        // balapan dua pendaftaran username sama → indeks unik
        if ((e.cause?.code ?? e.code) === '23505') throw new ConflictException('Username sudah dipakai');
        throw e;
      });
    await hit(this.db, `signup:${ip}`, SIGNUP_WINDOW);
    await this.db.update(users).set({ LastLoginAt: new Date() }).where(eq(users.ID, u.ID));
    return { token: signJwt({ sub: u.ID, tv: u.TokenVersion }, jwtSecret(), TOKEN_DAYS), user: { ID: u.ID, Username: u.Username, Name: u.Name } };
  }

  async me(acc: Access) {
    const [u] = await this.db
      .select({ ID: users.ID, Username: users.Username, Name: users.Name, Email: users.Email, Color: users.Color, Bio: users.Bio, CreatedAt: users.CreatedAt, LastLoginAt: users.LastLoginAt })
      .from(users)
      .where(eq(users.ID, acc.id));
    const myRoles = await this.db.select({ RoleName: roles.RoleName }).from(userRoles).innerJoin(roles, eq(roles.ID, userRoles.RoleID)).where(eq(userRoles.UserID, acc.id));
    return { user: u, roles: myRoles.map((r) => r.RoleName), permissions: { isAdmin: acc.isAdmin, isSuperAdmin: acc.isSuperAdmin }, menuNames: acc.menuNames };
  }

  async menus(acc: Access): Promise<MenuNode[]> {
    if (!acc.menuIds.length) return [];
    const rows = await this.db
      .select({ ID: menus.ID, MenuName: menus.MenuName, MenuType: menus.MenuType, Icon: menus.Icon, Route: menus.Route, ParentMenuID: menus.ParentMenuID, SortOrder: menus.SortOrder })
      .from(menus)
      .where(inArray(menus.ID, acc.menuIds))
      .orderBy(asc(menus.SortOrder), asc(menus.ID));
    // anak yang induknya tidak boleh diakses tetap tampil di akar
    const ids = new Set(rows.map((r) => r.ID));
    return buildTree(rows.map((r) => ({ ...r, ParentMenuID: r.ParentMenuID && ids.has(r.ParentMenuID) ? r.ParentMenuID : null }))) as MenuNode[];
  }

  async profile(acc: Access, dto: ProfileDto) {
    await this.db
      .update(users)
      .set({ Name: dto.Name?.trim(), Email: dto.Email === undefined ? undefined : dto.Email || null, Color: dto.Color, Bio: dto.Bio })
      .where(eq(users.ID, acc.id));
    this.access.invalidate(acc.id);
    return this.me(acc);
  }

  async changePassword(acc: Access, dto: PasswordDto) {
    const [u] = await this.db.select().from(users).where(eq(users.ID, acc.id));
    if (!(await verifyPassword(dto.currentPassword, u.Password))) throw new BadRequestException('Password lama salah');
    const tv = u.TokenVersion + 1;
    await this.db
      .update(users)
      .set({ Password: await hashPassword(dto.newPassword), TokenVersion: tv })
      .where(eq(users.ID, acc.id));
    this.access.invalidate(acc.id);
    return signJwt({ sub: u.ID, tv }, jwtSecret(), TOKEN_DAYS);
  }
}

@Controller('auth')
export class AuthController {
  constructor(private readonly svc: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Req() req: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const r = await this.svc.login(dto, req.ip);
    setCookie(reply, r.token);
    return { user: r.user };
  }

  @Public()
  @Post('register')
  @HttpCode(201)
  async register(@Body() dto: RegisterDto, @Req() req: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const r = await this.svc.register(dto, req.ip);
    setCookie(reply, r.token);
    return { user: r.user };
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) reply: FastifyReply) {
    setCookie(reply, null);
    return { ok: true };
  }

  @Get('me')
  me(@CurrentUser() acc: Access) {
    return this.svc.me(acc);
  }

  @Get('menus')
  menus(@CurrentUser() acc: Access) {
    return this.svc.menus(acc);
  }

  @Patch('profile')
  profile(@CurrentUser() acc: Access, @Body() dto: ProfileDto) {
    return this.svc.profile(acc, dto);
  }

  @Post('change-password')
  @HttpCode(200)
  async changePassword(@CurrentUser() acc: Access, @Body() dto: PasswordDto, @Res({ passthrough: true }) reply: FastifyReply) {
    setCookie(reply, await this.svc.changePassword(acc, dto));
    return { ok: true };
  }
}

@Module({ controllers: [AuthController], providers: [AuthService] })
export class AuthModule {}
