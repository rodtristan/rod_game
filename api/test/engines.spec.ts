// Simulasi penuh: semua kursi bot → setiap langkah harus ada aksi bot yang sah sampai permainan selesai.
import { describe, expect, it } from 'vitest';
import { ENGINES } from '../src/modules/games/engines';
import { monopoly, type MState } from '../src/modules/games/engines/monopoly';
import type { Seat } from '../src/modules/games/engines/types';

const seats = (n: number): Seat[] => Array.from({ length: n }, (_, i) => ({ userId: null, name: `Bot${i}`, isBot: true, color: '#000' }));

function play(code: string, n: number, settings: Record<string, unknown> = {}, cap = 20000) {
  const e = ENGINES[code];
  const st = seats(n);
  const s = e.init(st, e.settings(settings));
  let steps = 0;
  while (!e.result(s).over) {
    const m = e.bot(s, st);
    if (!m) throw new Error(`${code}: bot tidak punya aksi (state macet) setelah ${steps} langkah: ${JSON.stringify(s).slice(0, 400)}`);
    e.act(s, m.seat, m.action);
    if (++steps > cap) throw new Error(`${code}: tidak selesai dalam ${cap} langkah`);
  }
  return { s, steps, winner: e.result(s).winner };
}

describe('engine permainan (bot vs bot)', () => {
  it.each([
    ['tictactoe', 2],
    ['connect4', 2],
    ['snakes', 4],
    ['ludo', 2],
    ['ludo', 4],
  ])('%s %i pemain selesai', (code, n) => {
    for (let k = 0; k < 15; k++) {
      const { winner, s } = play(code, n);
      if (code !== 'tictactoe' && code !== 'connect4') expect(winner).not.toBeNull();
      else expect(winner !== null || (s as { draw: boolean }).draw).toBe(true);
    }
  });

  it('XOX: bot Sulit ke atas vs sesamanya selalu seri', () => {
    for (const level of [3, 4, 5]) for (let k = 0; k < 3; k++) expect(play('tictactoe', 2, { level }).winner).toBeNull();
  });

  it('Juragan: 40 permainan 2–6 pemain selesai, uang tidak negatif, properti konsisten', () => {
    for (let k = 0; k < 40; k++) {
      const n = 2 + (k % 5);
      const { s } = play('monopoly', n, { maxRounds: 60, auction: k % 2 === 0, jackpot: k % 3 === 0 }, 60000);
      const m = s as MState;
      expect(m.phase).toBe('over');
      expect(m.winner).not.toBeNull();
      for (const p of m.players) expect(p.cash).toBeGreaterThanOrEqual(0);
      for (const pr of Object.values(m.props)) if (pr.owner !== null) expect(m.players[pr.owner].out).toBe(false);
      const houses = Object.values(m.props).reduce((a, p) => a + (p.houses < 5 ? p.houses : 0), 0);
      const hotels = Object.values(m.props).filter((p) => p.houses === 5).length;
      expect(houses + m.bank.houses).toBe(32);
      expect(hotels + m.bank.hotels).toBe(12);
    }
  });

  it('Juragan: aksi ilegal ditolak', () => {
    const st = seats(2);
    const s = monopoly.init(st, monopoly.settings({}));
    expect(() => monopoly.act(s, 1, { type: 'roll' })).toThrow('Bukan saatnya');
    expect(() => monopoly.act(s, 0, { type: 'end' })).toThrow('Lempar dadu dulu');
    expect(() => monopoly.act(s, 0, { type: 'build', tile: 1 })).toThrow('Bukan propertimu');
    expect(() => monopoly.act(s, 0, { type: 'trade', to: 1, give: {}, get: {} })).toThrow('Tawaran kosong');
  });

  it('Juragan: mata uang Rupiah = dolar × 18.000, uang di state tetap dolar', () => {
    expect(monopoly.settings({ currency: 'EUR' }).currency).toBe('USD');
    const s = monopoly.init(seats(2), monopoly.settings({ currency: 'IDR' }));
    expect(s.players[0].cash).toBe(1500);
    expect(s.log[0].t).toContain('Rp27.000.000');
    const u = monopoly.init(seats(2), monopoly.settings({}));
    expect(u.log[0].t).toContain('$1,500');
  });

  it('Juragan: tema peta & skin dadu divalidasi, skin dipilih kapan saja', () => {
    expect(monopoly.settings({ map: 'es' }).map).toBe('es');
    expect(monopoly.settings({ map: 'mars' }).map).toBe('klasik');
    const s = monopoly.init(seats(2), monopoly.settings({}));
    monopoly.act(s, 1, { type: 'dice', skin: 'sakura' });
    expect(s.players[1].dice).toBe('sakura');
    expect(() => monopoly.act(s, 1, { type: 'dice', skin: '<script>' })).toThrow();
  });
});
