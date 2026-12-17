// Catur: aturan FIDE (rokade, en passant, promosi, skakmat, pat, remis) + bot vs bot selesai.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { catur, legalMoves, sq, type CState } from '../src/modules/games/engines/catur';
import type { Seat } from '../src/modules/games/engines/types';

const seats = (bots = true): Seat[] => [0, 1].map((i) => ({ userId: null, name: `P${i}`, isBot: bots, color: '#000' }));
const idx = (s: string) => (8 - Number(s[1])) * 8 + 'abcdefgh'.indexOf(s[0]);
const game = () => catur.init(seats(false), catur.settings({}));
const mv = (s: CState, from: string, to: string, promo?: string) => catur.act(s, s.turn, { type: 'move', from: idx(from), to: idx(to), promo });
/** Papan kosong + bidak sesuai peta {petak: bidak}. */
function setup(s: CState, pieces: Record<string, string>, turn = 0, castle = '') {
  s.b = Array(64).fill('');
  for (const [k, v] of Object.entries(pieces)) s.b[idx(k)] = v;
  s.turn = turn;
  s.castle = castle;
  s.ep = null;
}

describe('catur', () => {
  it('posisi awal: 20 langkah sah untuk Putih, notasi sq benar', () => {
    const s = game();
    expect(legalMoves(s)).toHaveLength(20);
    expect(sq(idx('e4'))).toBe('e4');
  });
  it('skakmat cepat (foolâ€™s mate) â†’ Hitam menang', () => {
    const s = game();
    mv(s, 'f2', 'f3');
    mv(s, 'e7', 'e5');
    mv(s, 'g2', 'g4');
    mv(s, 'd8', 'h4');
    expect(s.winner).toBe(1);
    expect(s.reason).toBe('Skakmat');
    expect(s.history.at(-1)).toBe('Qh4#');
    expect(() => mv(s, 'a2', 'a3')).toThrow();
  });
  it('langkah tidak sah ditolak (bukan giliran, menembus bidak, raja tersisa diskak)', () => {
    const s = game();
    expect(() => catur.act(s, 1, { type: 'move', from: idx('e7'), to: idx('e5') })).toThrow();
    expect(() => mv(s, 'a1', 'a3')).toThrow();
    setup(s, { e1: 'K', e2: 'B', e8: 'r', a8: 'k' });
    expect(() => mv(s, 'e2', 'd3')).toThrow(); // gajah terpaku
  });
  it('rokade: pendek & panjang; tidak boleh melewati petak yang diserang; hak hilang bila raja bergerak', () => {
    const s = game();
    setup(s, { e1: 'K', h1: 'R', a1: 'R', e8: 'k', h8: 'r' }, 0, 'KQk');
    mv(s, 'e1', 'g1');
    expect(s.b[idx('g1')]).toBe('K');
    expect(s.b[idx('f1')]).toBe('R');
    expect(s.castle).toBe('k');
    expect(s.history.at(-1)).toBe('O-O');
    setup(s, { e1: 'K', a1: 'R', e8: 'k', d8: 'r' }, 0, 'Q');
    expect(legalMoves(s).some((m) => m.from === idx('e1') && m.to === idx('c1'))).toBe(false); // d1 diserang
    setup(s, { e1: 'K', a1: 'R', e8: 'k' }, 0, 'Q');
    mv(s, 'e1', 'c1');
    expect(s.b[idx('d1')]).toBe('R');
  });
  it('en passant hanya tepat sesudah langkah dua petak', () => {
    const s = game();
    setup(s, { e1: 'K', e5: 'P', e8: 'k', d7: 'p' }, 1);
    mv(s, 'd7', 'd5');
    expect(s.ep).toBe(idx('d6'));
    mv(s, 'e5', 'd6');
    expect(s.b[idx('d5')]).toBe('');
    expect(s.captured[0]).toEqual(['p']);
    expect(s.history.at(-1)).toBe('exd6');
  });
  it('promosi: default ratu, bisa pilih kuda', () => {
    const s = game();
    setup(s, { e1: 'K', a7: 'P', h8: 'k', b7: 'P' });
    mv(s, 'a7', 'a8');
    expect(s.b[idx('a8')]).toBe('Q');
    s.turn = 0;
    mv(s, 'b7', 'b8', 'n');
    expect(s.b[idx('b8')]).toBe('N');
  });
  it('pat, materi tidak cukup, 50 langkah, tiga kali posisi sama â†’ remis', () => {
    let s = game();
    setup(s, { a8: 'k', b6: 'Q', h1: 'K' });
    mv(s, 'b6', 'c7'); // Hitam tidak punya langkah, tidak diskak
    expect(s.draw).toContain('Pat');
    expect(s.winner).toBeNull();
    s = game();
    setup(s, { e1: 'K', e8: 'k', d2: 'B', d7: 'p' });
    mv(s, 'd2', 'a5');
    expect(s.draw).toBeNull();
    s.turn = 1;
    setup(s, { e1: 'K', e8: 'k', a5: 'B', b6: 'n' }, 0);
    mv(s, 'a5', 'b6'); // gajah memakan kuda â†’ K+B vs K
    expect(s.draw).toContain('Materi');
    s = game();
    for (let k = 0; k < 2; k++) {
      mv(s, 'g1', 'f3');
      mv(s, 'g8', 'f6');
      mv(s, 'f3', 'g1');
      mv(s, 'f6', 'g8');
    }
    expect(s.draw).toContain('3 kali');
    s = game();
    setup(s, { e1: 'K', e8: 'k', a1: 'R', h8: 'r' });
    s.half = 99;
    mv(s, 'a1', 'a2');
    expect(s.draw).toContain('50');
  });
  it('tawaran remis: bot menolak saat unggul, menyerah = lawan menang', () => {
    const s = catur.init([seats(false)[0], seats(true)[1]], catur.settings({}));
    catur.act(s, 0, { type: 'offer' });
    expect(catur.bot(s, [seats(false)[0], seats(true)[1]])?.action.type).toBe('decline');
    catur.resign(s, 0);
    expect(s.winner).toBe(1);
  });
  it('bot vs bot (tingkat 1 & 2) selalu selesai dengan langkah sah', () => {
    for (const level of [1, 1, 1, 2]) {
      const st = seats();
      const s = catur.init(st, catur.settings({ level }));
      for (let k = 0; !catur.result(s).over; k++) {
        const m = catur.bot(s, st)!;
        catur.act(s, m.seat, m.action);
        expect(s.b.filter((x) => x === 'K')).toHaveLength(1);
        expect(s.b.filter((x) => x === 'k')).toHaveLength(1);
        if (k > 3000) throw new Error('tidak selesai');
      }
    }
  }, 60_000);

  describe('jam & turnamen', () => {
    afterEach(() => vi.useRealTimers());
    const fool = (s: CState) => { mv(s, 'f2', 'f3'); mv(s, 'e7', 'e5'); mv(s, 'g2', 'g4'); mv(s, 'd8', 'h4'); };

    it('jam berkurang per langkah + tambahan detik; waktu habis â†’ bot sistem menjatuhkan bendera', () => {
      vi.useFakeTimers();
      vi.setSystemTime(0);
      const s = catur.init(seats(false), catur.settings({ clock: 1, inc: 2 }));
      expect(s.clock).toEqual([60_000, 60_000]);
      vi.setSystemTime(10_000);
      mv(s, 'e2', 'e4');
      expect(s.clock![0]).toBe(52_000);
      expect(catur.bot(s, seats(false))).toBeNull();
      expect(() => catur.act(s, 0, { type: 'flag' })).toThrow();
      vi.setSystemTime(10_000 + 60_000);
      const flag = catur.bot(s, seats(false))!;
      expect(flag).toEqual({ seat: 1, action: { type: 'flag' } });
      catur.act(s, flag.seat, flag.action);
      expect(s.winner).toBe(0);
      expect(catur.result(s)).toEqual({ over: true, winner: 0 });
    });

    it('waktu habis tapi lawan hanya punya raja â†’ remis', () => {
      vi.useFakeTimers();
      vi.setSystemTime(0);
      const s = catur.init(seats(false), catur.settings({ clock: 1 }));
      setup(s, { e1: 'K', e8: 'k', d7: 'Q' }, 0);
      vi.setSystemTime(61_000);
      catur.act(s, 1, { type: 'flag' });
      expect(s.draw).toBeTruthy();
    });

    it('seri 3 game: warna bertukar, skor dihitung, selesai saat tak terkejar', () => {
      const s = catur.init(seats(false), catur.settings({ games: 3 }));
      fool(s); // kursi 1 (Hitam) menang
      expect(catur.result(s).over).toBe(false);
      expect(s.match.score).toEqual([0, 2]);
      expect(() => mv(s, 'e2', 'e4')).toThrow();
      catur.act(s, 0, { type: 'next' });
      expect(s.white).toBe(1);
      expect(s.players[0].name).toBe('P1');
      expect(() => catur.act(s, 0, { type: 'move', from: idx('e2'), to: idx('e4') })).toThrow(); // kursi 0 kini Hitam
      catur.act(s, 1, { type: 'move', from: idx('e2'), to: idx('e4') });
      catur.resign(s, 0);
      expect(catur.result(s)).toEqual({ over: true, winner: 1 });
    });

    it('bot vs bot melanjutkan game berikutnya sendiri', () => {
      const s = catur.init(seats(true), catur.settings({ games: 3 }));
      fool(s);
      expect(catur.bot(s, seats(true))?.action.type).toBe('next');
      expect(catur.bot(s, seats(false))).toBeNull();
    });
  });
});
