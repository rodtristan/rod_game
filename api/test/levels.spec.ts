// Tingkat bot 1–5: XOX Sulit ke atas tak terkalahkan (semua kemungkinan langkah lawan), tingkat lain tetap sah,
// catur Ekstrem cukup cepat untuk satu permintaan server, dan semua engine menerima pengaturan level.
import { describe, expect, it } from 'vitest';
import { botMove, catur } from '../src/modules/games/engines/catur';
import { botPick, connect4, tictactoe, type GState } from '../src/modules/games/engines/grid';
import { ENGINES } from '../src/modules/games/engines';
import type { Seat } from '../src/modules/games/engines/types';

const seats: Seat[] = [0, 1].map((i) => ({ userId: null, name: `P${i}`, isBot: false, color: '#000' }));
const clone = (s: GState): GState => ({ ...s, cells: [...s.cells] });

/** Telusuri semua langkah manusia; bot (kursi `botSeat`) menjawab. Kembalikan jumlah permainan yang dimenangkan manusia. */
function humanWins(s: GState, botSeat: number): number {
  if (s.winner !== null || s.draw) return s.winner === 1 - botSeat ? 1 : 0;
  if (s.turn === botSeat) {
    const t = clone(s);
    tictactoe.act(t, botSeat, { type: 'place', pick: botPick(t) });
    return humanWins(t, botSeat);
  }
  let n = 0;
  for (let p = 0; p < 9; p++)
    if (s.cells[p] === -1) {
      const t = clone(s);
      tictactoe.act(t, s.turn, { type: 'place', pick: p });
      n += humanWins(t, botSeat);
    }
  return n;
}

describe('tingkat bot', () => {
  it('XOX Sulit, Sangat Sulit, Ekstrem tidak pernah kalah — baik jalan pertama maupun kedua', () => {
    for (const level of [3, 4, 5])
      for (const botSeat of [0, 1]) {
        const s = tictactoe.init(seats, tictactoe.settings({ level }));
        expect(humanWins(s, botSeat), `level ${level} kursi ${botSeat}`).toBe(0);
      }
  }, 60_000);

  it('XOX Sedang selalu mengambil kemenangan dan menutup ancaman', () => {
    const s = tictactoe.init(seats, tictactoe.settings({ level: 2 }));
    s.cells = [0, 0, -1, 1, 1, -1, -1, -1, -1];
    expect(botPick(s)).toBe(2); // menang dulu
    s.turn = 1;
    expect(botPick(s)).toBe(5); // O menang di 5
    s.cells = [0, 0, -1, -1, 1, -1, -1, -1, -1];
    expect(botPick(s)).toBe(2); // menutup X
  });

  it('Empat Sejajar semua tingkat memilih kolom sah; Ekstrem menutup ancaman tegak', () => {
    for (const level of [1, 2, 3, 4, 5]) {
      const s = connect4.init(seats, connect4.settings({ level }));
      const p = botPick(s);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThan(7);
    }
    const s = connect4.init(seats, connect4.settings({ level: 5 }));
    for (const c of [0, 6, 0, 6, 0]) connect4.act(s, s.turn, { type: 'place', pick: c }); // X: tiga di kolom 0, giliran O
    expect(botPick(s)).toBe(0);
  });

  it('catur Ekstrem (kedalaman 4) menjawab pembukaan dalam waktu wajar', () => {
    const s = catur.init(seats, catur.settings({ level: 5 }));
    catur.act(s, 0, { type: 'move', from: 52, to: 36 }); // e4
    const t = Date.now();
    const m = botMove(s);
    expect(m).toBeTruthy();
    expect(Date.now() - t).toBeLessThan(3500); // batas THINK_MS 2,5 dtk + kedalaman yang sedang berjalan dibatalkan
  }, 20_000);

  it('semua engine yang punya bot menyimpan level 1–5 (default 2, di luar rentang → default)', () => {
    for (const code of ['monopoly', 'ludo', 'poker', 'kilat', 'mahjong4', 'catur', 'connect4', 'tictactoe']) {
      expect(ENGINES[code].settings({ level: 5 }).level, code).toBe(5);
      expect(ENGINES[code].settings({ level: 9 }).level, code).toBe(2);
      expect(ENGINES[code].settings(undefined).level, code).toBe(2);
    }
  });
});
