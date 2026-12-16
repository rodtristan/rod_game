// ================================================================
// schema.ts — PostgreSQL schema "Auth" (user, role, menu — pola Lunox) dan "Game" (room & skor)
// ================================================================
//   Auth."Users"      Akun login. IsSuperAdmin = semua menu + kelola segalanya
//   Auth."Roles"      Role. IsAdmin = semua menu
//   Auth."Menus"      Master menu (bertingkat lewat ParentMenuID) — sidebar & hak akses halaman / permainan
//   Auth."UserRoles"  Role milik user · Auth."RoleMenus" menu per role · Auth."UserMenus" menu tambahan per user
//   Game."Rooms"      Room permainan giliran: pemain (kursi), state engine (JSONB), Version untuk kirim-ubah real-time
//   Game."RoomPlayers" Kursi manusia per room (statistik, riwayat) · Game."Scores" skor permainan solo
//
// Akses menu user = (RoleMenus semua role aktif ∪ UserMenus) ∩ Menus aktif; super admin / role IsAdmin = semua menu.
// ================================================================
import { sql } from 'drizzle-orm';
import { boolean, index, integer, jsonb, pgSchema, serial, timestamp, unique, uniqueIndex, uuid, varchar, type AnyPgColumn } from 'drizzle-orm/pg-core';

export const authSchema = pgSchema('Auth');
export const gameSchema = pgSchema('Game');

const createdAt = () => timestamp('CreatedAt', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp('UpdatedAt', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const roles = authSchema.table(
  'Roles',
  {
    ID: serial('ID').primaryKey(),
    RoleName: varchar('RoleName', { length: 100 }).notNull(),
    RoleDescription: varchar('RoleDescription', { length: 500 }),
    IsAdmin: boolean('IsAdmin').notNull().default(false),
    IsActive: boolean('IsActive').notNull().default(true),
    CreatedAt: createdAt(),
    UpdatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('Roles_RoleName_lower_key').on(sql`lower(${t.RoleName})`)],
);

export const users = authSchema.table(
  'Users',
  {
    ID: uuid('ID').primaryKey().defaultRandom(),
    Username: varchar('Username', { length: 100 }).notNull(),
    Name: varchar('Name', { length: 255 }).notNull(),
    Email: varchar('Email', { length: 255 }),
    Password: varchar('Password', { length: 255 }).notNull(),
    /** Warna avatar / pion (hex). */
    Color: varchar('Color', { length: 9 }),
    Bio: varchar('Bio', { length: 300 }),
    IsActive: boolean('IsActive').notNull().default(true),
    IsSuperAdmin: boolean('IsSuperAdmin').notNull().default(false),
    /** Naik saat password diganti / user dinonaktifkan → semua token lama tidak berlaku. */
    TokenVersion: integer('TokenVersion').notNull().default(0),
    LastLoginAt: timestamp('LastLoginAt', { withTimezone: true }),
    CreatedAt: createdAt(),
    UpdatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('Users_Username_lower_key').on(sql`lower(${t.Username})`)],
);

export const menus = authSchema.table(
  'Menus',
  {
    ID: serial('ID').primaryKey(),
    MenuName: varchar('MenuName', { length: 255 }).notNull().unique(),
    /** group | page */
    MenuType: varchar('MenuType', { length: 50 }).notNull().default('page'),
    Icon: varchar('Icon', { length: 100 }),
    Route: varchar('Route', { length: 500 }),
    ParentMenuID: integer('ParentMenuID').references((): AnyPgColumn => menus.ID, { onDelete: 'set null' }),
    SortOrder: integer('SortOrder').notNull().default(0),
    IsActive: boolean('IsActive').notNull().default(true),
    CreatedAt: createdAt(),
    UpdatedAt: updatedAt(),
  },
  (t) => [index('Menus_ParentMenuID_idx').on(t.ParentMenuID)],
);

export const userRoles = authSchema.table(
  'UserRoles',
  {
    ID: serial('ID').primaryKey(),
    UserID: uuid('UserID')
      .notNull()
      .references(() => users.ID, { onDelete: 'cascade' }),
    RoleID: integer('RoleID')
      .notNull()
      .references(() => roles.ID, { onDelete: 'cascade' }),
    CreatedAt: createdAt(),
  },
  (t) => [unique('UserRoles_UserID_RoleID_key').on(t.UserID, t.RoleID), index('UserRoles_RoleID_idx').on(t.RoleID)],
);

export const roleMenus = authSchema.table(
  'RoleMenus',
  {
    ID: serial('ID').primaryKey(),
    RoleID: integer('RoleID')
      .notNull()
      .references(() => roles.ID, { onDelete: 'cascade' }),
    MenuID: integer('MenuID')
      .notNull()
      .references(() => menus.ID, { onDelete: 'cascade' }),
    CreatedAt: createdAt(),
  },
  (t) => [unique('RoleMenus_RoleID_MenuID_key').on(t.RoleID, t.MenuID), index('RoleMenus_MenuID_idx').on(t.MenuID)],
);

export const userMenus = authSchema.table(
  'UserMenus',
  {
    ID: serial('ID').primaryKey(),
    UserID: uuid('UserID')
      .notNull()
      .references(() => users.ID, { onDelete: 'cascade' }),
    MenuID: integer('MenuID')
      .notNull()
      .references(() => menus.ID, { onDelete: 'cascade' }),
    CreatedAt: createdAt(),
  },
  (t) => [unique('UserMenus_UserID_MenuID_key').on(t.UserID, t.MenuID), index('UserMenus_MenuID_idx').on(t.MenuID)],
);

export interface SeatRow {
  userId: string | null;
  name: string;
  isBot: boolean;
  color: string;
  /** Pemain manusia diam 5 menit di gilirannya → bot memainkan kursinya sampai ia kembali (aksi apa pun / "Saya kembali"). */
  auto?: boolean;
}

export const rooms = gameSchema.table(
  'Rooms',
  {
    ID: uuid('ID').primaryKey().defaultRandom(),
    /** Kode pendek untuk diundang ("AB12CD"). */
    Code: varchar('Code', { length: 8 }).notNull().unique(),
    GameCode: varchar('GameCode', { length: 30 }).notNull(),
    Name: varchar('Name', { length: 100 }).notNull(),
    /** WAITING | PLAYING | FINISHED */
    Status: varchar('Status', { length: 20 }).notNull().default('WAITING'),
    HostUserID: uuid('HostUserID')
      .notNull()
      .references(() => users.ID, { onDelete: 'cascade' }),
    MaxPlayers: integer('MaxPlayers').notNull(),
    Seats: jsonb('Seats').$type<SeatRow[]>().notNull().default([]),
    Settings: jsonb('Settings').$type<Record<string, unknown>>().notNull().default({}),
    State: jsonb('State').$type<unknown>(),
    /** Naik setiap perubahan → klien menunggu (long-poll) sampai Version > yang dimilikinya. */
    Version: integer('Version').notNull().default(0),
    WinnerSeat: integer('WinnerSeat'),
    StartedAt: timestamp('StartedAt', { withTimezone: true }),
    FinishedAt: timestamp('FinishedAt', { withTimezone: true }),
    CreatedAt: createdAt(),
    UpdatedAt: updatedAt(),
  },
  (t) => [index('Rooms_Status_GameCode_idx').on(t.Status, t.GameCode), index('Rooms_UpdatedAt_idx').on(t.UpdatedAt)],
);

export const roomPlayers = gameSchema.table(
  'RoomPlayers',
  {
    ID: serial('ID').primaryKey(),
    RoomID: uuid('RoomID')
      .notNull()
      .references(() => rooms.ID, { onDelete: 'cascade' }),
    UserID: uuid('UserID')
      .notNull()
      .references(() => users.ID, { onDelete: 'cascade' }),
    IsWinner: boolean('IsWinner').notNull().default(false),
    CreatedAt: createdAt(),
  },
  (t) => [unique('RoomPlayers_RoomID_UserID_key').on(t.RoomID, t.UserID), index('RoomPlayers_UserID_idx').on(t.UserID)],
);

export const scores = gameSchema.table(
  'Scores',
  {
    ID: serial('ID').primaryKey(),
    UserID: uuid('UserID')
      .notNull()
      .references(() => users.ID, { onDelete: 'cascade' }),
    GameCode: varchar('GameCode', { length: 30 }).notNull(),
    Score: integer('Score').notNull(),
    Meta: jsonb('Meta').$type<Record<string, unknown>>(),
    CreatedAt: createdAt(),
  },
  (t) => [index('Scores_GameCode_Score_idx').on(t.GameCode, t.Score), index('Scores_UserID_idx').on(t.UserID)],
);

/** Penghitung batas percobaan (login, daftar, skor) — di database agar berlaku lintas instance serverless. */
export const rateLimits = authSchema.table('RateLimits', {
  Key: varchar('Key', { length: 200 }).primaryKey(),
  N: integer('N').notNull().default(0),
  ResetAt: timestamp('ResetAt', { withTimezone: true }).notNull(),
});
