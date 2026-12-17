// ================================================================
// games — katalog, room multipemain real-time, bot, skor permainan solo, statistik & papan peringkat
// ================================================================
//   GET  /games                        katalog permainan yang boleh dimainkan user (hak akses = menu permainan)
//   GET  /games/:code/meta             data statis (papan Juragan, dsb) — di-cache browser
//   GET  /games/rooms?game=            room terbuka / sedang main / milik saya
//   POST /games/rooms                  buat room { game, name?, maxPlayers?, settings? }
//   POST /games/rooms/join             gabung lewat kode { code }
//   GET  /games/rooms/:id?v=&wait=1    LONG-POLL: dijawab begitu Version > v (maks ±25 dtk) — real-time lintas perangkat
//   POST /games/rooms/:id/{join,leave,bot,kick,start,action,resign}
//   DELETE /games/rooms/:id
//   POST /games/scores · GET /games/leaderboard · GET /games/stats · GET /games/history
// Real-time: setiap perubahan menaikkan Rooms.Version. Penunggu di instance yang sama dibangunkan seketika (notify);
// instance lain memeriksa Version tiap 250 ms (satu query ringan per room per instance, dibagi semua penunggu).
// Bot: dijalankan oleh penunggu (satu langkah per ±0,8 dtk) → tanpa worker / cron. Pemain manusia yang diam 5 menit
// saat harus bertindak ditandai `auto` → bot memainkan kursinya sampai ia bertindak lagi atau menekan "Saya kembali".
// ================================================================
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpException,
  Header,
  HttpCode,
  Inject,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { IsIn, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { and, count, desc, eq, getTableColumns, gt, inArray, max, or, sql } from 'drizzle-orm';
import { randomInt } from 'node:crypto';
import { type Access, CurrentUser } from '../../common/auth';
import { hit } from '../../common/rate-limit';
import { type DB, DB_TOKEN } from '../../database/db';
import { roomPlayers, rooms, scores, type SeatRow, users } from '../../database/schema';
import { ENGINES, SOLO_GAMES } from './engines';
import { GameError, type Engine } from './engines/types';

const COLORS = ['#ef4444', '#22c55e', '#eab308', '#3b82f6', '#a855f7', '#f97316'];
const BOT_NAMES = ['Bot Andi', 'Bot Sari', 'Bot Joko', 'Bot Wati', 'Bot Budi', 'Bot Rina'];
const BOT_DELAY_MS = 800;
const IDLE_MS = 5 * 60_000;
const WAIT_MS = 25_000;
// Kolom room tanpa State (JSONB besar) — untuk daftar lobi, hemat egress Supabase.
const { State: _state, ...ROOM_LIST_COLS } = getTableColumns(rooms);
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** Skor tertinggi yang mungkin per game (dari rumus skornya) — skor di atasnya pasti palsu. Tidak ada = batas DTO. */
export const SCORE_CAP: Record<string, number> = {
  xoxduel: 1500, // 3 menang × 100 × tingkat 5
  memori: 3500, // 18 pasang: 18·150 + bonus waktu ≤ 720
  roda: 0, // tanpa skor
  ular: 10_000, // 400 petak
  jalak: 2000,
  komodo: 100_000,
  kuis: 150_000, // bertahan hidup: semua soal × 1100
  ketik: 300, // WPM × akurasi
  bata: 200_000,
  tebak: 650,
  tebaken: 650,
  sudoku: 4000,
  permata: 200_000,
  gelembung: 100_000,
  biliar: 5400, // tingkat 5 × 1000 + 7 bola lawan × 50
};
const jsonSize = (v: unknown) => (v === undefined ? 0 : JSON.stringify(v).length);

class CreateRoomDto {
  @IsIn(Object.keys(ENGINES)) game: string;
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsOptional() @IsInt() @Min(2) @Max(6) maxPlayers?: number;
  @IsOptional() @IsObject() settings?: Record<string, unknown>;
}
class CodeDto {
  @IsString() @MaxLength(8) code: string;
}
class KickDto {
  @IsInt() @Min(0) @Max(5) seat: number;
}
class ScoreDto {
  @IsIn(SOLO_GAMES.map((g) => g.code)) game: string;
  @IsInt() @Min(0) @Max(10_000_000) score: number;
  @IsOptional() @IsObject() meta?: Record<string, unknown>;
}

type Room = typeof rooms.$inferSelect;

@Injectable()
export class GamesService {
  /** Penunggu long-poll per room di instance ini. */
  private waiters = new Map<string, Set<() => void>>();
  /** Version terakhir per room (dibagi semua penunggu; kedaluwarsa 200 ms). */
  private versions = new Map<string, { at: number; p: Promise<number | null> }>();
  /** Baris room terakhir yang diketahui instance ini (lihat load()). */
  private rows = new Map<string, Room>();

  constructor(@Inject(DB_TOKEN) private readonly db: DB) {}

  private engine(code: string): Engine {
    return ENGINES[code] ?? (() => { throw new NotFoundException('Permainan tidak dikenal'); })();
  }

  private allowed(acc: Access, menuName: string) {
    return acc.isAdmin || acc.menuNames.includes(menuName);
  }
  private ensureAllowed(acc: Access, code: string) {
    const name = ENGINES[code]?.menuName ?? SOLO_GAMES.find((g) => g.code === code)?.menuName;
    if (!name || !this.allowed(acc, name)) throw new ForbiddenException('Anda tidak punya akses ke permainan ini');
  }

  catalog(acc: Access) {
    const multi = Object.values(ENGINES).map((e) => ({ code: e.code, name: e.name, description: e.description, icon: e.icon, menuName: e.menuName, kind: 'room' as const, minPlayers: e.minPlayers, maxPlayers: e.maxPlayers }));
    const solo = SOLO_GAMES.map((g) => ({ ...g, kind: 'solo' as const, minPlayers: 1, maxPlayers: 1 }));
    return [...multi, ...solo].filter((g) => this.allowed(acc, g.menuName));
  }

  meta(code: string) {
    return this.engine(code).meta ?? {};
  }

  // ── room ─────────────────────────────────────────────────────────
  private notify(id: string) {
    this.versions.delete(id);
    for (const w of this.waiters.get(id) ?? []) w();
  }

  /**
   * Baca room. Baris terakhir di-cache per instance: bila Version di DB sama, pakai cache (cek Version = query kecil)
   * → State JSONB tidak ditarik ulang setiap poll / langkah bot (hemat egress Supabase). Dikembalikan salinan karena
   * pemanggil boleh memutasi State.
   */
  private async load(id: string): Promise<Room> {
    const hit = this.rows.get(id);
    if (hit) {
      const [cur] = await this.db.select({ v: rooms.Version }).from(rooms).where(eq(rooms.ID, id));
      if (!cur) {
        this.rows.delete(id);
        throw new NotFoundException('Room tidak ditemukan');
      }
      if (cur.v === hit.Version) return structuredClone(hit);
    }
    const [r] = await this.db.select().from(rooms).where(eq(rooms.ID, id));
    if (!r) throw new NotFoundException('Room tidak ditemukan');
    this.remember(r);
    return structuredClone(r);
  }

  private remember(r: Room) {
    if (this.rows.size > 300) this.rows.clear();
    this.rows.set(r.ID, structuredClone(r));
  }

  private view(r: Room, acc: Access) {
    const e = ENGINES[r.GameCode];
    const { State, ...room } = r;
    const me = r.Seats.findIndex((s) => s.userId === acc.id);
    return { room, state: State && e?.view ? e.view(State, me) : State, me };
  }

  /**
   * Ubah room dengan kunci optimistis (Version): baca → fn → UPDATE … WHERE Version = lama. Bentrok → ulangi (maks 5×).
   * fn mengembalikan perubahan kolom (State boleh dimutasi di tempat).
   */
  private async mutate(id: string, fn: (r: Room) => Partial<Room> | null | Promise<Partial<Room> | null>): Promise<Room> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const r = await this.load(id);
      let patch: Partial<Room> | null;
      try {
        patch = await fn(r);
      } catch (e) {
        if (e instanceof GameError) throw new BadRequestException(e.message);
        throw e;
      }
      if (!patch) return r;
      const [ret] = await this.db
        .update(rooms)
        .set({ ...patch, Version: r.Version + 1 })
        .where(and(eq(rooms.ID, id), eq(rooms.Version, r.Version)))
        .returning({ Version: rooms.Version, UpdatedAt: rooms.UpdatedAt });
      if (ret) {
        // baris baru dirakit lokal (tanpa menarik State lagi dari DB)
        const saved: Room = { ...r, ...patch, ...ret };
        this.remember(saved);
        this.notify(id);
        await this.afterSave(r, saved);
        return saved;
      }
    }
    throw new ConflictException('Room sedang sibuk, coba lagi');
  }

  /** Permainan baru selesai → catat pemenang untuk statistik. */
  private async afterSave(before: Room, r: Room) {
    if (before.Status === 'FINISHED' || r.Status !== 'FINISHED' || r.WinnerSeat == null) return;
    const winner = r.Seats[r.WinnerSeat];
    if (winner?.userId) await this.db.update(roomPlayers).set({ IsWinner: true }).where(and(eq(roomPlayers.RoomID, r.ID), eq(roomPlayers.UserID, winner.userId)));
  }

  /** Patch status dari hasil engine setelah state berubah. */
  private settle(r: Room, state: unknown): Partial<Room> {
    const res = this.engine(r.GameCode).result(state);
    return res.over ? { State: state, Status: 'FINISHED', WinnerSeat: res.winner, FinishedAt: new Date() } : { State: state };
  }

  async listRooms(acc: Access, game?: string) {
    const games = Object.values(ENGINES)
      .filter((e) => this.allowed(acc, e.menuName) && (!game || e.code === game))
      .map((e) => e.code);
    if (!games.length) return [];
    const mine = this.db.select({ id: roomPlayers.RoomID }).from(roomPlayers).where(eq(roomPlayers.UserID, acc.id));
    const list = await this.db
      .select({ room: ROOM_LIST_COLS, host: users.Name })
      .from(rooms)
      .innerJoin(users, eq(users.ID, rooms.HostUserID))
      .where(
        and(
          inArray(rooms.GameCode, games),
          or(
            and(inArray(rooms.Status, ['WAITING', 'PLAYING']), gt(rooms.UpdatedAt, sql`now() - interval '1 day'`)),
            and(eq(rooms.Status, 'FINISHED'), inArray(rooms.ID, mine), gt(rooms.UpdatedAt, sql`now() - interval '1 day'`)),
          ),
        ),
      )
      .orderBy(desc(rooms.UpdatedAt))
      .limit(60);
    return list.map(({ room: r, host }) => ({ ...r, HostName: host, Joined: r.Seats.some((s) => s.userId === acc.id) }));
  }

  async create(acc: Access, dto: CreateRoomDto) {
    this.ensureAllowed(acc, dto.game);
    if (jsonSize(dto.settings) > 2000) throw new BadRequestException('Pengaturan room terlalu besar');
    if ((await hit(this.db, `room:${acc.id}`, 10 * 60_000)) > 30) throw new HttpException('Terlalu banyak room dibuat. Coba lagi nanti.', 429);
    const e = this.engine(dto.game);
    const maxPlayers = Math.min(e.maxPlayers, Math.max(e.minPlayers, dto.maxPlayers ?? e.maxPlayers));
    for (let i = 0; i < 5; i++) {
      const code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
      const [r] = await this.db
        .insert(rooms)
        .values({
          Code: code,
          GameCode: e.code,
          Name: dto.name?.trim() || `Room ${acc.name}`,
          HostUserID: acc.id,
          MaxPlayers: maxPlayers,
          Seats: [{ userId: acc.id, name: acc.name, isBot: false, color: acc.color || COLORS[0] }],
          Settings: e.settings(dto.settings),
        })
        .onConflictDoNothing()
        .returning();
      if (r) {
        await this.db.insert(roomPlayers).values({ RoomID: r.ID, UserID: acc.id });
        return this.view(r, acc);
      }
    }
    throw new ConflictException('Gagal membuat kode room, coba lagi');
  }

  async joinByCode(acc: Access, code: string) {
    const [r] = await this.db.select({ ID: rooms.ID }).from(rooms).where(eq(rooms.Code, code.trim().toUpperCase()));
    if (!r) throw new NotFoundException('Kode room tidak ditemukan');
    return this.join(acc, r.ID);
  }

  async join(acc: Access, id: string) {
    const r = await this.mutate(id, (r) => {
      this.ensureAllowed(acc, r.GameCode);
      if (r.Seats.some((s) => s.userId === acc.id)) return null;
      if (r.Status !== 'WAITING') throw new BadRequestException('Permainan sudah dimulai');
      if (r.Seats.length >= r.MaxPlayers) throw new BadRequestException('Room sudah penuh');
      const used = new Set(r.Seats.map((s) => s.color));
      const color = acc.color && !used.has(acc.color) ? acc.color : COLORS.find((c) => !used.has(c))!;
      return { Seats: [...r.Seats, { userId: acc.id, name: acc.name, isBot: false, color }] };
    });
    await this.db.insert(roomPlayers).values({ RoomID: id, UserID: acc.id }).onConflictDoNothing();
    return this.view(r, acc);
  }

  async addBot(acc: Access, id: string) {
    return this.view(
      await this.mutate(id, (r) => {
        if (r.HostUserID !== acc.id) throw new ForbiddenException('Hanya host yang bisa menambah bot');
        if (r.Status !== 'WAITING') throw new BadRequestException('Permainan sudah dimulai');
        if (r.Seats.length >= r.MaxPlayers) throw new BadRequestException('Room sudah penuh');
        const used = new Set(r.Seats.map((s) => s.name));
        const usedC = new Set(r.Seats.map((s) => s.color));
        return { Seats: [...r.Seats, { userId: null, name: BOT_NAMES.find((n) => !used.has(n))!, isBot: true, color: COLORS.find((c) => !usedC.has(c))! }] };
      }),
      acc,
    );
  }

  async kick(acc: Access, id: string, seat: number) {
    return this.view(
      await this.mutate(id, (r) => {
        if (r.HostUserID !== acc.id) throw new ForbiddenException('Hanya host yang bisa mengeluarkan pemain');
        if (r.Status !== 'WAITING') throw new BadRequestException('Permainan sudah dimulai');
        if (!r.Seats[seat] || r.Seats[seat].userId === acc.id) throw new BadRequestException('Kursi tidak valid');
        return { Seats: r.Seats.filter((_, i) => i !== seat) };
      }),
      acc,
    );
  }

  async start(acc: Access, id: string) {
    return this.view(
      await this.mutate(id, (r) => {
        if (r.HostUserID !== acc.id) throw new ForbiddenException('Hanya host yang bisa memulai');
        if (r.Status !== 'WAITING') throw new BadRequestException('Permainan sudah dimulai');
        const e = this.engine(r.GameCode);
        if (r.Seats.length < e.minPlayers) throw new BadRequestException(`Butuh minimal ${e.minPlayers} pemain (tambahkan bot)`);
        return { Status: 'PLAYING', StartedAt: new Date(), State: e.init(r.Seats, r.Settings) };
      }),
      acc,
    );
  }

  /** Isi aksi divalidasi engine (int(), parseOffer, dst) — di sini hanya bentuknya. */
  async action(acc: Access, id: string, action: Record<string, unknown>) {
    if (!action || typeof action.type !== 'string' || action.type.length > 30 || jsonSize(action) > 2000) throw new BadRequestException('Aksi tidak valid');
    return this.view(
      await this.mutate(id, (r) => {
        if (r.Status !== 'PLAYING') throw new BadRequestException('Permainan tidak sedang berjalan');
        const seat = r.Seats.findIndex((s) => s.userId === acc.id);
        if (seat < 0) throw new ForbiddenException('Kamu bukan pemain di room ini');
        if (action.type === 'dice' && action.skin === 'kupu' && !acc.isSuperAdmin) throw new ForbiddenException('Dadu Kupu Sakura eksklusif');
        const state = r.State as object;
        this.engine(r.GameCode).act(state, seat, { ...action, type: action.type as string });
        const patch = this.settle(r, state);
        // bertindak sendiri = sudah kembali → bot berhenti memainkan kursinya
        return r.Seats[seat].auto ? { ...patch, Seats: r.Seats.map((x, i) => (i === seat ? { ...x, auto: false } : x)) } : patch;
      }),
      acc,
    );
  }

  /** "Saya kembali": hentikan bot yang memainkan kursi pemain ini setelah ia diam 5 menit. */
  async back(acc: Access, id: string) {
    return this.view(
      await this.mutate(id, (r) => {
        const seat = r.Seats.findIndex((s) => s.userId === acc.id);
        if (seat < 0 || !r.Seats[seat].auto) return null;
        return { Seats: r.Seats.map((x, i) => (i === seat ? { ...x, auto: false } : x)) };
      }),
      acc,
    );
  }

  /** Keluar: menunggu → kursi dilepas (host pindah / room dihapus); sedang main → kursi diambil alih bot. */
  async leave(acc: Access, id: string) {
    let deleted = false;
    await this.mutate(id, async (r) => {
      const seat = r.Seats.findIndex((s) => s.userId === acc.id);
      if (seat < 0) return null;
      if (r.Status === 'WAITING') {
        const rest = r.Seats.filter((_, i) => i !== seat);
        const humans = rest.filter((s) => s.userId);
        if (!humans.length) {
          await this.db.delete(rooms).where(eq(rooms.ID, r.ID));
          deleted = true;
          return null;
        }
        return { Seats: rest, HostUserID: r.HostUserID === acc.id ? humans[0].userId! : r.HostUserID };
      }
      if (r.Status === 'PLAYING') return { Seats: r.Seats.map((s, i) => (i === seat ? { ...s, isBot: true, name: `${s.name} (bot)` } : s)) };
      return null;
    });
    if (deleted) this.notify(id);
    else await this.db.delete(roomPlayers).where(and(eq(roomPlayers.RoomID, id), eq(roomPlayers.UserID, acc.id), sql`exists (select 1 from "Game"."Rooms" where "ID" = ${id} and "Status" = 'WAITING')`));
    return { ok: true };
  }

  async resign(acc: Access, id: string) {
    return this.view(
      await this.mutate(id, (r) => {
        const seat = r.Seats.findIndex((s) => s.userId === acc.id);
        if (r.Status !== 'PLAYING' || seat < 0) throw new BadRequestException('Tidak sedang bermain');
        const state = r.State as object;
        this.engine(r.GameCode).resign(state, seat);
        // kursi diambil alih bot (permainan yang tidak bisa mengeluarkan pemain, mis. Mahjong 4 pemain, tetap jalan)
        return { ...this.settle(r, state), Seats: r.Seats.map((s, i) => (i === seat ? { ...s, isBot: true } : s)) };
      }),
      acc,
    );
  }

  async remove(acc: Access, id: string) {
    const r = await this.load(id);
    if (r.HostUserID !== acc.id && !acc.isAdmin) throw new ForbiddenException('Hanya host / admin yang bisa menghapus room');
    await this.db.delete(rooms).where(eq(rooms.ID, id));
    this.notify(id);
    return { ok: true };
  }

  /** Langkah bot per Version (hanya yang ada; null bisa berubah seiring waktu, mis. jeda ambil ubin). Bot catur /
   *  empat sejajar tingkat tinggi mahal → dihitung sekali per Version, bukan tiap pemeriksaan long-poll. */
  private botMoves = new Map<string, { seat: number; action: Record<string, unknown> & { type: string }; idle: boolean }>();

  /** Langkah bot berikutnya bila jedanya sudah lewat: kursi bot / `auto`, atau manusia yang diam ≥ IDLE_MS. */
  private nextBot(r: Room) {
    if (r.Status !== 'PLAYING') return null;
    const quiet = Date.now() - new Date(r.UpdatedAt).getTime();
    if (quiet < BOT_DELAY_MS) return null;
    const key = `${r.ID}:${r.Version}`;
    const hit = this.botMoves.get(key);
    if (hit) return hit;
    const e = this.engine(r.GameCode);
    let move = e.bot(r.State, r.Seats.map((s) => (s.auto ? { ...s, isBot: true } : s)));
    let idle = false;
    if (!move && quiet >= IDLE_MS) {
      move = e.bot(r.State, r.Seats.map((s) => ({ ...s, isBot: true })));
      idle = !!move;
    }
    if (!move) return null;
    if (this.botMoves.size > 300) this.botMoves.clear();
    const res = { ...move, idle };
    this.botMoves.set(key, res);
    return res;
  }

  /** Jalankan satu langkah bot bila gilirannya dan jeda sudah lewat. */
  private async botStep(r: Room): Promise<Room> {
    const move = this.nextBot(r);
    if (!move) return r;
    const e = this.engine(r.GameCode);
    try {
      return await this.mutate(r.ID, (cur) => {
        if (cur.Version !== r.Version) return null; // sudah dijalankan penunggu lain
        const state = cur.State as object;
        e.act(state, move.seat, move.action);
        const patch = this.settle(cur, state);
        // manusia diam 5 menit → kursinya terus dimainkan bot sampai ia kembali
        return move.idle && cur.Seats[move.seat]?.userId ? { ...patch, Seats: cur.Seats.map((x, i) => (i === move.seat ? { ...x, auto: true } : x)) } : patch;
      });
    } catch {
      return this.load(r.ID); // bentrok / aksi bot ditolak → biarkan poll berikutnya
    }
  }

  private version(id: string): Promise<number | null> {
    const hit = this.versions.get(id);
    if (hit && Date.now() - hit.at < 200) return hit.p;
    const p = this.db
      .select({ v: rooms.Version })
      .from(rooms)
      .where(eq(rooms.ID, id))
      .then((x) => x[0]?.v ?? null);
    this.versions.set(id, { at: Date.now(), p });
    if (this.versions.size > 500) this.versions.clear();
    return p;
  }

  private sleep(id: string, ms: number) {
    return new Promise<void>((resolve) => {
      const set = this.waiters.get(id) ?? new Set();
      this.waiters.set(id, set);
      const done = () => {
        clearTimeout(t);
        set.delete(done);
        if (!set.size) this.waiters.delete(id);
        resolve();
      };
      const t = setTimeout(done, ms);
      set.add(done);
    });
  }

  /** Long-poll: kembali segera bila Version > v, selain itu menunggu perubahan (maks WAIT_MS). */
  async watch(acc: Access, id: string, v: number, wait: boolean) {
    const deadline = Date.now() + (wait ? WAIT_MS : 0);
    for (;;) {
      let r = await this.load(id);
      this.ensureAllowed(acc, r.GameCode);
      r = await this.botStep(r);
      if (r.Version > v || Date.now() >= deadline) return this.view(r, acc);
      // tunggu: dibangunkan notify (instance ini) atau periksa ulang Version tiap 500 ms (instance lain)
      for (;;) {
        await this.sleep(id, 500);
        const cur = await this.version(id);
        if (cur === null) throw new NotFoundException('Room sudah dihapus');
        const botDue = cur === r.Version && this.nextBot(r);
        if (cur > v || botDue || Date.now() >= deadline) break;
      }
    }
  }

  // ── skor & statistik ─────────────────────────────────────────────
  async addScore(acc: Access, dto: ScoreDto) {
    this.ensureAllowed(acc, dto.game);
    if (dto.score > (SCORE_CAP[dto.game] ?? Infinity)) throw new BadRequestException('Skor tidak masuk akal untuk permainan ini');
    if (jsonSize(dto.meta) > 1000) throw new BadRequestException('Data tambahan skor terlalu besar');
    // satu kiriman per game per 5 detik per user (berlaku lintas instance) — cegah banjir skor
    if ((await hit(this.db, `score:${acc.id}:${dto.game}`, 5000)) > 1) throw new HttpException('Terlalu cepat — tunggu beberapa detik', 429);
    await this.db.insert(scores).values({ UserID: acc.id, GameCode: dto.game, Score: dto.score, Meta: dto.meta ?? null });
    const [best] = await this.db
      .select({ best: max(scores.Score) })
      .from(scores)
      .where(and(eq(scores.UserID, acc.id), eq(scores.GameCode, dto.game)));
    return { best: best?.best ?? dto.score };
  }

  async leaderboard(game?: string) {
    const winsQ = this.db
      .select({ UserID: users.ID, Name: users.Name, Color: users.Color, played: count(), wins: sql<number>`count(*) filter (where ${roomPlayers.IsWinner})` })
      .from(roomPlayers)
      .innerJoin(rooms, eq(rooms.ID, roomPlayers.RoomID))
      .innerJoin(users, eq(users.ID, roomPlayers.UserID))
      .where(and(eq(rooms.Status, 'FINISHED'), game ? eq(rooms.GameCode, game) : undefined))
      .groupBy(users.ID, users.Name, users.Color)
      .orderBy(desc(sql`count(*) filter (where ${roomPlayers.IsWinner})`), desc(count()))
      .limit(50);
    const soloQ = this.db
      .select({ UserID: users.ID, Name: users.Name, Color: users.Color, GameCode: scores.GameCode, best: max(scores.Score), plays: count() })
      .from(scores)
      .innerJoin(users, eq(users.ID, scores.UserID))
      .where(game ? eq(scores.GameCode, game) : undefined)
      .groupBy(users.ID, users.Name, users.Color, scores.GameCode)
      .orderBy(desc(max(scores.Score)))
      .limit(100);
    const [wins, solo] = await Promise.all([winsQ, soloQ]);
    return { wins: wins.map((w) => ({ ...w, played: Number(w.played), wins: Number(w.wins) })), solo: solo.map((s) => ({ ...s, plays: Number(s.plays) })) };
  }

  async stats(acc: Access) {
    const per = await this.db
      .select({ GameCode: rooms.GameCode, played: count(), wins: sql<number>`count(*) filter (where ${roomPlayers.IsWinner})` })
      .from(roomPlayers)
      .innerJoin(rooms, eq(rooms.ID, roomPlayers.RoomID))
      .where(and(eq(roomPlayers.UserID, acc.id), eq(rooms.Status, 'FINISHED')))
      .groupBy(rooms.GameCode);
    const best = await this.db
      .select({ GameCode: scores.GameCode, best: max(scores.Score), plays: count() })
      .from(scores)
      .where(eq(scores.UserID, acc.id))
      .groupBy(scores.GameCode);
    const active = await this.db
      .select({ ID: rooms.ID, Name: rooms.Name, GameCode: rooms.GameCode, Status: rooms.Status, Code: rooms.Code, UpdatedAt: rooms.UpdatedAt })
      .from(rooms)
      .innerJoin(roomPlayers, eq(roomPlayers.RoomID, rooms.ID))
      .where(and(eq(roomPlayers.UserID, acc.id), inArray(rooms.Status, ['WAITING', 'PLAYING'])))
      .orderBy(desc(rooms.UpdatedAt))
      .limit(10);
    const played = per.reduce((n, p) => n + Number(p.played), 0);
    const wins = per.reduce((n, p) => n + Number(p.wins), 0);
    return {
      played,
      wins,
      winRate: played ? Math.round((wins / played) * 100) : 0,
      perGame: per.map((p) => ({ GameCode: p.GameCode, played: Number(p.played), wins: Number(p.wins) })),
      solo: best.map((b) => ({ ...b, plays: Number(b.plays) })),
      active,
    };
  }

  async history(acc: Access) {
    const list = await this.db
      .select({ room: rooms, IsWinner: roomPlayers.IsWinner })
      .from(roomPlayers)
      .innerJoin(rooms, eq(rooms.ID, roomPlayers.RoomID))
      .where(and(eq(roomPlayers.UserID, acc.id), eq(rooms.Status, 'FINISHED')))
      .orderBy(desc(rooms.FinishedAt))
      .limit(100);
    const solo = await this.db.select().from(scores).where(eq(scores.UserID, acc.id)).orderBy(desc(scores.CreatedAt)).limit(100);
    return {
      rooms: list.map(({ room: { State: _s, ...r }, IsWinner }) => ({ ...r, IsWinner, Winner: r.WinnerSeat != null ? (r.Seats[r.WinnerSeat]?.name ?? null) : null })),
      solo,
    };
  }
}

@Controller('games')
export class GamesController {
  constructor(private readonly svc: GamesService) {}

  @Get() catalog(@CurrentUser() acc: Access) {
    return this.svc.catalog(acc);
  }
  @Get('leaderboard') leaderboard(@Query('game') game?: string) {
    return this.svc.leaderboard(game || undefined);
  }
  @Get('stats') stats(@CurrentUser() acc: Access) {
    return this.svc.stats(acc);
  }
  @Get('history') history(@CurrentUser() acc: Access) {
    return this.svc.history(acc);
  }
  @Post('scores') score(@CurrentUser() acc: Access, @Body() dto: ScoreDto) {
    return this.svc.addScore(acc, dto);
  }
  @Get('rooms') rooms(@CurrentUser() acc: Access, @Query('game') game?: string) {
    return this.svc.listRooms(acc, game || undefined);
  }
  @Post('rooms') create(@CurrentUser() acc: Access, @Body() dto: CreateRoomDto) {
    return this.svc.create(acc, dto);
  }
  @Post('rooms/join') @HttpCode(200) joinCode(@CurrentUser() acc: Access, @Body() dto: CodeDto) {
    return this.svc.joinByCode(acc, dto.code);
  }
  @Get('rooms/:id') watch(@CurrentUser() acc: Access, @Param('id', ParseUUIDPipe) id: string, @Query('v') v?: string, @Query('wait') wait?: string) {
    return this.svc.watch(acc, id, Number(v) || -1, wait === '1');
  }
  @Post('rooms/:id/join') @HttpCode(200) join(@CurrentUser() acc: Access, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.join(acc, id);
  }
  @Post('rooms/:id/leave') @HttpCode(200) leave(@CurrentUser() acc: Access, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.leave(acc, id);
  }
  @Post('rooms/:id/bot') @HttpCode(200) bot(@CurrentUser() acc: Access, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.addBot(acc, id);
  }
  @Post('rooms/:id/kick') @HttpCode(200) kick(@CurrentUser() acc: Access, @Param('id', ParseUUIDPipe) id: string, @Body() dto: KickDto) {
    return this.svc.kick(acc, id, dto.seat);
  }
  @Post('rooms/:id/start') @HttpCode(200) start(@CurrentUser() acc: Access, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.start(acc, id);
  }
  @Post('rooms/:id/action') @HttpCode(200) action(@CurrentUser() acc: Access, @Param('id', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>) {
    return this.svc.action(acc, id, body);
  }
  @Post('rooms/:id/back') @HttpCode(200) back(@CurrentUser() acc: Access, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.back(acc, id);
  }
  @Post('rooms/:id/resign') @HttpCode(200) resign(@CurrentUser() acc: Access, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.resign(acc, id);
  }
  @Delete('rooms/:id') remove(@CurrentUser() acc: Access, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.remove(acc, id);
  }
  // data statis besar → boleh di-cache browser (berubah hanya saat deploy)
  @Get(':code/meta') @Header('cache-control', 'public, max-age=3600') meta(@Param('code') code: string) {
    return this.svc.meta(code);
  }
}

@Module({ controllers: [GamesController], providers: [GamesService] })
export class GamesModule {}
