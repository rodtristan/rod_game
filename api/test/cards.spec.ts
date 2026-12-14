// Poker & Mahjong 4 pemain: aturan inti + simulasi bot vs bot (chip / ubin tidak bocor, info rahasia tidak terkirim).
import { describe, expect, it } from 'vitest';
import { best, HAND_NAMES, poker, type PState } from '../src/modules/games/engines/poker';
import { isWin, mahjong4, type MState } from '../src/modules/games/engines/mahjong4';
import { buildDeck, kilat, type KState } from '../src/modules/games/engines/kilat';
import type { Engine, Seat } from '../src/modules/games/engines/types';

const seats = (n: number): Seat[] => Array.from({ length: n }, (_, i) => ({ userId: null, name: `Bot${i}`, isBot: true, color: '#000' }));
function run<S>(e: Engine<S>, n: number, settings: Record<string, unknown>, each?: (s: S) => void) {
  const st = seats(n);
  const s = e.init(st, e.settings(settings));
  for (let k = 0; !e.result(s).over; k++) {
    const m = e.bot(s, st);
    if (!m) throw new Error(`${e.code}: macet: ${JSON.stringify(s).slice(0, 300)}`);
    e.act(s, m.seat, m.action);
    each?.(s);
    if (k > 50_000) throw new Error(`${e.code}: tidak selesai`);
  }
  return s;
}

describe('poker', () => {
  const cat = (c: string) => HAND_NAMES[best(c.split(' ')).cat];
  it('mengenali kategori tangan', () => {
    expect(cat('As Ks Qs Js Ts 2d 3c')).toBe('Royal Flush');
    expect(cat('9h 8h 7h 6h 5h Ad Ac')).toBe('Straight Flush');
    expect(cat('Ah 2d 3c 4s 5h Kd Qc')).toBe('Lurus (Straight)');
    expect(cat('Kh Kd Kc 2s 2h 9d 8c')).toBe('Full House');
    expect(cat('Kh Kd 2c 2s 9h 9d 8c')).toBe('Dua Pasang');
    expect(cat('Kh 3h 9h 2h 7h Ad Ac')).toBe('Warna (Flush)');
  });
  it('tangan lebih kuat menang, A-5 straight terlemah', () => {
    expect(best('Ah 2d 3c 4s 5h'.split(' ')).score).toBeLessThan(best('2h 3d 4c 5s 6h'.split(' ')).score);
    expect(best('Ah Ad 9c 4s 2h'.split(' ')).score).toBeGreaterThan(best('Kh Kd Qc Js 9h'.split(' ')).score);
  });
  it('30 meja bot: chip selalu kekal, tidak negatif, selesai dengan juara', () => {
    for (let k = 0; k < 30; k++) {
      const n = 2 + (k % 5);
      const total = n * 1000;
      const s = run(poker, n, { startChips: 1000, bigBlind: 20, maxHands: 40 }, (x: PState) => {
        const chips = x.players.reduce((a, p) => a + p.chips + p.total, 0);
        expect(chips).toBe(total);
        for (const p of x.players) expect(p.chips).toBeGreaterThanOrEqual(0);
      });
      expect(s.winner).not.toBeNull();
    }
  });
  it('kartu lawan & dek tidak terkirim ke klien', () => {
    const s = poker.init(seats(3), poker.settings({}));
    const v = poker.view!(s, 0) as { players: { cards: string[] }[]; deck?: unknown };
    expect(v.deck).toBeUndefined();
    expect(v.players[0].cards).toEqual(s.players[0].cards);
    expect(v.players[1].cards).toEqual(['??', '??']);
  });
});

describe('mahjong 4 pemain', () => {
  const h = (x: string) => x.split(' ');
  it('mengenali tangan menang', () => {
    expect(isWin(h('m1 m2 m3 p4 p5 p6 s7 s8 s9 z1 z1 z1 z5 z5'), [])).toBe(true);
    expect(isWin(h('m1 m1 m2 m2 p3 p3 p9 p9 s1 s1 z2 z2 z7 z7'), [])).toBe(true); // tujuh pasang
    expect(isWin(h('m1 m1 m1 m2 m3 m4 m5 m6 m7 m8 m9 m9 m9 m5'), [])).toBe(true);
    expect(isWin(h('m1 m2 m4 p4 p5 p6 s7 s8 s9 z1 z1 z1 z5 z5'), [])).toBe(false);
    expect(isWin(h('p4 p5 p6 s7 s8 s9 z5 z5'), [{ kind: 'pong', tiles: h('z1 z1 z1') }, { kind: 'chow', tiles: h('m1 m2 m3') }])).toBe(true);
    expect(isWin(h('m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 z6 z7 z7'), [])).toBe(true); // tiga belas yatim
    expect(isWin(h('m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 z6 z7 m5'), [])).toBe(false);
  });
  /** Meja siap main: semua sudah duduk & ubin dibagi, giliran bandar. */
  const ready = (humans = false) => {
    const st = seats(4).map((x, i) => (humans && i === 0 ? { ...x, isBot: false } : x));
    const s = mahjong4.init(st, mahjong4.settings({}));
    while (s.phase !== 'turn') {
      const m = mahjong4.bot(s, st.map((x) => ({ ...x, isBot: true })))!;
      mahjong4.act(s, m.seat, m.action);
    }
    return { s, st };
  };
  it('jeda 2 detik sesudah buangan sebelum pemain berikutnya mengambil; pemain berikutnya boleh ambil lebih cepat', () => {
    const { s, st } = ready(true);
    const d = s.dealer;
    s.players.forEach((p) => (p.hand = h('m1 m4 m7 p2 p5 p8 s3 s6 s9 z1 z2 z3 z5'))); // tidak ada yang bisa klaim m1
    s.players[d].hand.push('m1');
    mahjong4.act(s, d, { type: 'discard', tile: 'm1' });
    expect(s.phase).toBe('claim');
    expect(Object.keys(s.claims)).toEqual([]);
    expect(mahjong4.bot(s, st)).toBeNull(); // masih jeda
    const next = s.order[(s.order.indexOf(d) + 1) % 4];
    expect(() => mahjong4.act(s, s.order[(s.order.indexOf(d) + 2) % 4], { type: 'draw' })).toThrow();
    s.until = Date.now() - 1;
    expect(mahjong4.bot(s, st)).toEqual({ seat: next, action: { type: 'draw' } });
    mahjong4.act(s, next, { type: 'draw' });
    expect(s.phase).toBe('turn');
    expect(s.turn).toBe(next);
  });
  it('pong & chi dari buangan; rampok kong; skor tiga naga besar + bunga', () => {
    const { s } = ready();
    const d = s.dealer;
    const nx = s.order[(s.order.indexOf(d) + 1) % 4];
    const op = s.order[(s.order.indexOf(d) + 2) % 4];
    const lst = s.order[(s.order.indexOf(d) + 3) % 4];
    s.players[d].hand = h('m2 m5 m8 p1 p4 p7 s2 s5 s8 z1 z2 z3 z4 s1');
    s.players[nx].hand = h('s2 s3 m1 m1 m1 p9 p9 p9 z6 z6 z6 z7 z7');
    s.players[op].hand = h('s1 s1 m4 m4 m4 p3 p3 p3 m7 m8 m9 z5 z5');
    s.players[lst].hand = h('m3 m6 m9 p2 p5 p8 s4 s6 s9 z1 z2 z3 z4');
    mahjong4.act(s, d, { type: 'discard', tile: 's1' });
    expect(s.claims[nx].opts).toContain('chow');
    expect(s.claims[op].opts).toContain('pong');
    mahjong4.act(s, nx, { type: 'chow', use: ['s2', 's3'] });
    mahjong4.act(s, op, { type: 'pong' });
    // pong mengalahkan chi
    expect(s.turn).toBe(op);
    expect(s.players[op].melds[0]).toEqual({ kind: 'pong', tiles: ['s1', 's1', 's1'] });
    // op menambah kong dengan s1 ke-4 → lst yang menunggu s1 boleh merampok
    s.players[op].hand.push('s1');
    s.players[lst].hand = h('s2 s3 m1 m2 m3 p1 p2 p3 z7 z7 z7 m9 m9');
    mahjong4.act(s, op, { type: 'kong', tile: 's1' });
    expect(s.robbing).toBe(true);
    expect(s.claims[lst].opts).toEqual(['win']);
    for (const i of Object.keys(s.claims).map(Number)) if (i !== lst) mahjong4.act(s, i, { type: 'pass' });
    mahjong4.act(s, lst, { type: 'win' });
    expect(s.result?.winner).toBe(lst);
    expect(s.result?.fan.map((f) => f.name)).toContain('Rampok kong');
    expect(s.players[op].melds[0].kind).toBe('pong'); // kong dibatalkan
  });
  it('bandar bertahan bila menang / seri, berpindah bila pemain lain menang; angin kursi ikut berputar', () => {
    const { s } = ready();
    const d = s.dealer;
    s.players[d].hand = h('m1 m2 m3 p4 p5 p6 s7 s8 s9 z5 z5 z5 z6 z6');
    s.players[d].flowers = ['f1', 'f5'];
    mahjong4.act(s, d, { type: 'win' });
    const names = s.result!.fan.map((f) => f.name);
    expect(names).toContain('Menang langit (bandar langsung lengkap)');
    expect(names).toContain('Pung Naga Putih');
    expect(s.result!.points).toBe(13 * 8); // batas 13 fan
    mahjong4.act(s, d, { type: 'next' });
    expect(s.dealer).toBe(d);
    expect(s.players[d].wind).toBe(0);
    // pemain lain menang → bandar pindah ke kanan
    while (s.phase !== 'turn') {
      const m = mahjong4.bot(s, seats(4))!;
      mahjong4.act(s, m.seat, m.action);
    }
    const nx = s.order[(s.order.indexOf(d) + 1) % 4];
    s.players[d].hand = h('m1 m4 m7 p2 p5 p8 s3 s6 s9 z1 z2 z3 z5 z5');
    s.players[nx].hand = h('m2 m3 p4 p5 p6 s7 s8 s9 z6 z6 z6 z7 z7');
    mahjong4.act(s, d, { type: 'discard', tile: 'm1' });
    for (const i of Object.keys(s.claims).map(Number)) mahjong4.act(s, i, { type: i === nx ? 'win' : 'pass' });
    expect(s.result?.winner).toBe(nx);
    mahjong4.act(s, nx, { type: 'next' });
    expect(s.dealer).toBe(nx);
    expect(s.players[nx].wind).toBe(0);
    expect(s.players[d].wind).toBe(3);
  });
  it('upacara: angin unik, bandar 14 ubin & lainnya 13, pembagian 4-4-4 lalu 2/1', () => {
    const st = seats(4);
    const s = mahjong4.init(st, mahjong4.settings({}));
    while (s.phase === 'seat') {
      const m = mahjong4.bot(s, st)!;
      mahjong4.act(s, m.seat, m.action);
    }
    expect(new Set(s.players.map((p) => p.wind)).size).toBe(4);
    expect(s.players[s.order[0]].wind).toBe(0);
    expect(s.phase).toBe('break');
    const m = mahjong4.bot(s, st)!;
    expect(m.seat).toBe(s.dealer);
    mahjong4.act(s, m.seat, m.action);
    expect(s.players.map((p, i) => (i === s.dealer ? 14 : 13))).toEqual(s.players.map((p) => p.hand.length));
    expect(s.deal.map((d) => d.n)).toEqual([...Array(12).fill(4), 2, 1, 1, 1]);
    expect(s.deal[0].seat).toBe(s.dealer);
    expect(s.wall.length).toBe(144 - 53 - s.back); // bunga diganti dari belakang
    expect(s.players.every((p) => p.hand.every((t) => t[0] !== 'f'))).toBe(true);
  });
  it('20 permainan bot selesai; jumlah ubin selalu 144 (termasuk bunga), poin berjumlah nol', () => {
    for (let k = 0; k < 20; k++) {
      const s = run(mahjong4, 4, { hands: 4 }, (x: MState) => {
        if (x.phase === 'turn' || x.phase === 'claim') {
          const n = x.wall.length + x.players.reduce((a, p) => a + p.hand.length + p.discards.length + p.flowers.length + p.melds.reduce((b, m) => b + m.tiles.length, 0), 0);
          expect(n).toBe(144);
        }
      });
      expect(s.players.reduce((a, p) => a + p.score, 0)).toBe(0);
      expect(s.winner).not.toBeNull();
    }
  });
  it('tangan & tembok lawan tidak terkirim ke klien', () => {
    const st = seats(4);
    const s = run(mahjong4, 4, { hands: 1 });
    void s;
    const t = mahjong4.init(st, mahjong4.settings({}));
    while (t.phase !== 'turn') {
      const m = mahjong4.bot(t, st)!;
      mahjong4.act(t, m.seat, m.action);
    }
    const v = mahjong4.view!(t, 0) as { wall?: unknown; players: { hand: string[]; handCount: number }[] };
    expect(v.wall).toBeUndefined();
    expect(v.players[0].hand.length).toBe(v.players[0].handCount);
    expect(v.players[1].hand).toEqual([]);
  });
});

describe('kartu kilat', () => {
  const total = (s: KState) => s.deck.length + s.pile.length + s.players.reduce((a, p) => a + p.hand.length, 0);
  /** meja buatan: giliran kursi 0, kartu teratas r1 (warna merah) */
  const table = (n: number, hands: string[][]) => {
    const s = kilat.init(seats(n), kilat.settings({}));
    s.players.forEach((p, i) => (p.hand = hands[i] ?? ['b9', 'b8', 'b7']));
    Object.assign(s, { phase: 'play', turn: 0, dir: 1, pile: ['r1'], color: 'r', drawn: null, pendingCall: null, challenge: null });
    return s;
  };

  it('dek 108 kartu', () => {
    const d = buildDeck();
    expect(d).toHaveLength(108);
    expect(d.filter((c) => c === 'r0')).toHaveLength(1);
    expect(d.filter((c) => c === 'g7')).toHaveLength(2);
    expect(d.filter((c) => c === 'bS')).toHaveLength(2);
    expect(d.filter((c) => c === 'xW')).toHaveLength(4);
    expect(d.filter((c) => c === 'xF')).toHaveLength(4);
  });

  it('awal babak: 7 kartu tiap pemain, kartu pembuka bukan +4', () => {
    const s = kilat.init(seats(4), kilat.settings({}));
    expect(s.players.every((p) => p.hand.length === 7 || p.hand.length === 9)).toBe(true); // 9 = kena +2 pembuka
    expect(s.pile[0]).not.toBe('xF');
    expect(total(s)).toBe(108);
  });

  it('simulasi bot 2–6 pemain: kartu tidak bocor, ada juara', () => {
    for (let n = 2; n <= 6; n++)
      for (let g = 0; g < 4; g++) {
        const s = run(kilat, n, { target: 200 }, (x) => {
          if (x.phase !== 'handEnd' && x.phase !== 'over') expect(total(x)).toBe(108);
        });
        expect(s.winner).not.toBeNull();
        expect(s.players[s.winner!].score).toBeGreaterThanOrEqual(200);
      }
  });

  it('+4 curang ditantang → pemain +4 ambil 4, penantang tetap main', () => {
    const s = table(3, [['xF', 'r5', 'g2'], ['b1', 'b2'], ['y1']]);
    kilat.act(s, 0, { type: 'play', card: 'xF', color: 'g' });
    expect(s.phase).toBe('challenge');
    kilat.act(s, 1, { type: 'challenge' });
    expect(s.players[0].hand).toHaveLength(6);
    expect(s.players[1].hand).toHaveLength(2);
    expect(s.turn).toBe(1);
    expect(s.color).toBe('g');
  });

  it('+4 sah ditantang → penantang ambil 6 & dilewati', () => {
    const s = table(3, [['xF', 'g5', 'g2'], ['b1', 'b2'], ['y1']]);
    kilat.act(s, 0, { type: 'play', card: 'xF', color: 'b' });
    kilat.act(s, 1, { type: 'challenge' });
    expect(s.players[1].hand).toHaveLength(8);
    expect(s.turn).toBe(2);
  });

  it('lupa berseru → ditangkap ambil 2; berseru lebih dulu → aman', () => {
    const s = table(3, [['r5', 'r6'], ['b1', 'b2'], ['y1', 'y2']]);
    kilat.act(s, 0, { type: 'play', card: 'r5' });
    expect(s.pendingCall).toBe(0);
    kilat.act(s, 2, { type: 'catch', target: 0 });
    expect(s.players[0].hand).toHaveLength(3);
    const t = table(3, [['r5', 'r6'], ['b1', 'b2'], ['y1', 'y2']]);
    kilat.act(t, 0, { type: 'call' });
    kilat.act(t, 0, { type: 'play', card: 'r5' });
    expect(t.pendingCall).toBeNull();
    expect(() => kilat.act(t, 2, { type: 'catch', target: 0 })).toThrow();
  });

  it('aturan kartu aksi & kecocokan', () => {
    const s = table(3, [['b1', 'r2', 'g9'], ['b1'], ['y1']]);
    expect(() => kilat.act(s, 0, { type: 'play', card: 'g9' })).toThrow('harus cocok');
    kilat.act(s, 0, { type: 'play', card: 'b1' }); // angka sama, warna lain
    expect(s.color).toBe('b');
    const r = table(2, [['rR', 'r3'], ['b1', 'b2']]); // 2 pemain: Balik = Lewati
    kilat.act(r, 0, { type: 'play', card: 'rR' });
    expect(r.turn).toBe(0);
    const d = table(3, [['rD', 'r3'], ['b1'], ['y1']]);
    kilat.act(d, 0, { type: 'play', card: 'rD' });
    expect(d.players[1].hand).toHaveLength(3);
    expect(d.turn).toBe(2);
    expect(() => kilat.act(d, 2, { type: 'play', card: 'xW' })).toThrow();
  });

  it('view menyembunyikan kartu lawan & dek', () => {
    const s = kilat.init(seats(3), kilat.settings({}));
    const v = kilat.view!(s, 0) as { players: { hand?: string[]; handCount: number }[]; deck?: unknown };
    expect(v.players[0].hand).toEqual(s.players[0].hand);
    expect(v.players[1].hand).toBeUndefined();
    expect(v.players[1].handCount).toBe(s.players[1].hand.length);
    expect(v.deck).toBeUndefined();
  });
});
