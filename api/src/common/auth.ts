// ================================================================
// auth.ts — Guard global: token (cookie rg_at / Bearer) → user + hak akses menu; dekorator @Public, @Menu, @CurrentUser
// ================================================================
//   @Menu('Pengguna')  endpoint hanya untuk user yang punya menu itu (super admin / role IsAdmin = semua menu).
//   Request mengubah data wajib header X-Requested-With (browser lintas situs tidak bisa mengirimnya tanpa izin CORS).
//   Akses per user di-cache 10 detik per instance (hemat query di setiap request / long-poll) — invalidate() saat diubah.
// ================================================================
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { and, eq, inArray } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { COOKIE, jwtSecret } from '../config/env';
import { type DB, DB_TOKEN } from '../database/db';
import { menus, roleMenus, roles, userMenus, userRoles, users } from '../database/schema';
import { verifyJwt } from './security';

export interface Access {
  id: string;
  username: string;
  name: string;
  color: string | null;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  tokenVersion: number;
  menuIds: number[];
  menuNames: string[];
}

const PUBLIC = 'rg:public';
const MENU = 'rg:menu';
export const Public = () => SetMetadata(PUBLIC, true);
/** Butuh salah satu menu ini. */
export const Menu = (...names: string[]) => SetMetadata(MENU, names);
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<{ access: Access }>().access);

export function readCookie(req: FastifyRequest, name: string): string | undefined {
  const raw = req.headers.cookie ?? '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

@Injectable()
export class AccessService {
  private cache = new Map<string, { at: number; access: Access | null }>();
  constructor(@Inject(DB_TOKEN) private readonly db: DB) {}

  invalidate(userId?: string) {
    if (userId) this.cache.delete(userId);
    else this.cache.clear();
  }

  async get(userId: string): Promise<Access | null> {
    const hit = this.cache.get(userId);
    if (hit && Date.now() - hit.at < 10_000) return hit.access;
    const access = await this.load(userId);
    if (this.cache.size > 2000) this.cache.clear();
    this.cache.set(userId, { at: Date.now(), access });
    return access;
  }

  private async load(userId: string): Promise<Access | null> {
    const [u] = await this.db.select().from(users).where(eq(users.ID, userId)).limit(1);
    if (!u || !u.IsActive) return null;
    const myRoles = await this.db
      .select({ ID: roles.ID, IsAdmin: roles.IsAdmin })
      .from(userRoles)
      .innerJoin(roles, eq(roles.ID, userRoles.RoleID))
      .where(and(eq(userRoles.UserID, userId), eq(roles.IsActive, true)));
    const isAdmin = u.IsSuperAdmin || myRoles.some((r) => r.IsAdmin);
    let rows: { ID: number; MenuName: string }[];
    if (isAdmin) rows = await this.db.select({ ID: menus.ID, MenuName: menus.MenuName }).from(menus).where(eq(menus.IsActive, true));
    else {
      const roleIds = myRoles.map((r) => r.ID);
      const viaRole = roleIds.length ? await this.db.select({ id: roleMenus.MenuID }).from(roleMenus).where(inArray(roleMenus.RoleID, roleIds)) : [];
      const viaUser = await this.db.select({ id: userMenus.MenuID }).from(userMenus).where(eq(userMenus.UserID, userId));
      const ids = [...new Set([...viaRole, ...viaUser].map((x) => x.id))];
      rows = ids.length
        ? await this.db
            .select({ ID: menus.ID, MenuName: menus.MenuName })
            .from(menus)
            .where(and(inArray(menus.ID, ids), eq(menus.IsActive, true)))
        : [];
    }
    return {
      id: u.ID,
      username: u.Username,
      name: u.Name,
      color: u.Color,
      isSuperAdmin: u.IsSuperAdmin,
      isAdmin,
      tokenVersion: u.TokenVersion,
      menuIds: rows.map((r) => r.ID),
      menuNames: rows.map((r) => r.MenuName),
    };
  }
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly access: AccessService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<FastifyRequest & { access?: Access }>();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !req.headers['x-requested-with'])
      throw new ForbiddenException('Header X-Requested-With wajib untuk permintaan ini');
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true;
    const bearer = /^Bearer (.+)$/i.exec(req.headers.authorization ?? '')?.[1];
    const token = bearer ?? readCookie(req, COOKIE);
    const payload = token ? verifyJwt(token, jwtSecret()) : null;
    if (!payload) throw new UnauthorizedException('Sesi berakhir, silakan masuk lagi');
    const access = await this.access.get(payload.sub);
    if (!access || access.tokenVersion !== payload.tv) throw new UnauthorizedException('Sesi berakhir, silakan masuk lagi');
    req.access = access;
    const need = this.reflector.getAllAndOverride<string[]>(MENU, [ctx.getHandler(), ctx.getClass()]);
    if (need?.length && !access.isAdmin && !need.some((n) => access.menuNames.includes(n)))
      throw new ForbiddenException('Anda tidak memiliki akses ke menu ini');
    return true;
  }
}
