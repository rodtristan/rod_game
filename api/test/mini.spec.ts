// Mini game (logika di web/src/components/mini/logic — murni, tanpa tampilan) diuji di sini agar web tidak butuh
// test runner sendiri. Kriteria selesai dari Spesifikasi_15_Mini_Game.md.
import { describe, expect, it } from 'vitest';
import * as B from '../../web/src/components/mini/logic/bata';
import * as J from '../../web/src/components/mini/logic/jalak';
import * as K from '../../web/src/components/mini/logic/ketik';
import * as D from '../../web/src/components/mini/logic/komodo';
import * as Q from '../../web/src/components/mini/logic/kuis';
import { SOAL, KATEGORI } from '../../web/src/components/mini/data/kuis';
import { KATA_EN, KATA_ID } from '../../web/src/components/mini/words/ketik';
import * as T from '../../web/src/components/mini/logic/tebak';
import * as SU from '../../web/src/components/mini/logic/sudoku';
import * as ID5 from '../../web/src/components/mini/words/id5';
import * as EN4 from '../../web/src/components/mini/words/en4';
import * as EN5 from '../../web/src/components/mini/words/en5';
import * as EN6 from '../../web/src/components/mini/words/en6';
import * as EN7 from '../../web/src/components/mini/words/en7';
import * as M from '../../web/src/components/mini/logic/memori';
import * as W from '../../web/src/components/mini/logic/roda';
import * as S from '../../web/src/components/mini/logic/ular';
import * as X from '../../web/src/components/mini/logic/xox';
import * as PM from '../../web/src/components/mini/logic/permata';
import * as GB from '../../web/src/components/mini/logic/gelembung';
import * as BL from '../../web/src/components/mini/logic/biliar';

describe('XOX Duel', () => {
  /** Semua kemungkinan langkah manusia melawan komputer `level`; kembalikan jumlah kekalahan komputer. */
  function losses(g: X.Game, ai: X.Mark, level: number): number {
    const o = X.outcome(g);
    if (o) return o !== 'draw' && o.win !== ai ? 1 : 0;
    if (g.turn === ai) return losses(X.play(g, X.aiMove(g, level)), ai, level);
    return X.moves(g).reduce((n, m) => n + losses(X.play(g, m), ai, level), 0);
  }
  it('Sulit, Sangat Sulit, Ekstrem tidak pernah kalah (komputer jalan pertama maupun kedua)', () => {
    for (const level of [3, 4, 5])
      for (const first of ['X', 'O'] as const) expect(losses(X.newGame(3, 3, false, first), 'O', level), `level ${level} mulai ${first}`).toBe(0);
  }, 120_000);
  it('8 garis di 3×3; kemenangan diperiksa sebelum seri pada langkah ke-9', () => {
    expect(X.lines(3, 3)).toHaveLength(8);
    // X O X / X O O / O X _  → X mengisi kotak ke-9 dan membentuk diagonal? tidak; susun agar langkah ke-9 menang
    let g = X.newGame();
    for (const m of [0, 1, 2, 4, 3, 5, 7, 6]) g = X.play(g, m); // X:0,2,3,7  O:1,4,5,6
    g = X.play(g, 8); // X di 8: baris bawah? 6=O → bukan; kolom 2: 2,5,8 → 5=O; diagonal 0,4,8 → 4=O → seri
    expect(X.outcome(g)).toBe('draw');
    let h = X.newGame();
    for (const m of [0, 1, 4, 2, 5, 3, 6, 7]) h = X.play(h, m); // X:0,4,5,6  O:1,2,3,7
    h = X.play(h, 8); // X: 0,4,8 diagonal → menang walau papan penuh
    expect(X.outcome(h)).toMatchObject({ win: 'X', line: [0, 4, 8] });
  });
  it('tanda tidak bisa ditimpa; Sedang menang dulu lalu menutup', () => {
    const g = X.play(X.newGame(), 4);
    expect(() => X.play(g, 4)).toThrow();
    let s = X.newGame();
    for (const m of [0, 3, 1]) s = X.play(s, m); // X:0,1  O:3 → giliran O: harus tutup 2
    expect(X.aiMove(s, 2)).toBe(2);
    s = X.play(s, 4); // O:3,4 → giliran X: menang di 2 lebih dulu daripada menutup 5
    expect(X.aiMove(s, 2)).toBe(2);
  });
  it('mode tiga tanda: tanda ke-4 menghapus tanda tertua, tidak pernah seri', () => {
    let g = X.newGame(3, 3, true);
    for (const m of [0, 4, 1, 8, 6, 7]) g = X.play(g, m);
    expect(g.hist.X).toEqual([0, 1, 6]);
    g = X.play(g, 5); // X ke-4 → sel 0 kosong lagi
    expect(g.cells[0]).toBeNull();
    expect(g.hist.X).toEqual([1, 6, 5]);
    expect(X.outcome(g)).toBeNull();
  });
  it('5×5 empat sejajar: komputer memilih kotak kosong dalam waktu wajar', () => {
    const g = X.play(X.newGame(5, 4), 12);
    const t = Date.now();
    const m = X.aiMove(g, 5);
    expect(g.cells[m]).toBeNull();
    expect(Date.now() - t).toBeLessThan(2500);
  });
});

describe('Kartu Memori', () => {
  it('tiap simbol tepat dua kali, 4 ukuran papan genap', () => {
    for (const k of [1, 2, 3, 4] as const) {
      const { cols, rows } = M.SIZES[k];
      const m = M.deal((cols * rows) / 2);
      const count = new Map<number, number>();
      for (const c of m.cards) count.set(c.sym, (count.get(c.sym) ?? 0) + 1);
      expect([...count.values()].every((n) => n === 2)).toBe(true);
      expect(count.size).toBe((cols * rows) / 2);
    }
  });
  it('klik sangat cepat tidak pernah membuka tiga kartu; kartu sama dua kali bukan pasangan', () => {
    let m = M.deal(6, () => 0.5);
    const a = 0;
    const b = m.cards.findIndex((c, i) => i > 0 && c.sym !== m.cards[a].sym);
    m = M.flip(m, a)!;
    expect(M.flip(m, a)).toBeNull(); // kartu yang sama
    m = M.flip(m, b)!;
    expect(m.moves).toBe(1);
    for (let i = 0; i < m.cards.length; i++) expect(M.flip(m, i)).toBeNull(); // sedang diperiksa
    m = M.settle(m, true);
    expect(m.cards.filter((c) => c.up)).toHaveLength(0);
    expect(m.turn).toBe(1); // gagal → giliran pindah
  });
  it('pasangan tetap terbuka, poin + main lagi; bintang sesuai rumus', () => {
    let m = M.deal(6);
    const a = 0;
    const b = m.cards.findIndex((c, i) => i > 0 && c.sym === m.cards[0].sym);
    m = M.flip(M.flip(m, a)!, b)!;
    expect(m.cards[a].done && m.cards[b].done).toBe(true);
    expect(m.pts[0]).toBe(1);
    expect(M.settle(m, true).turn).toBe(0);
    expect(M.stars(9, 6)).toBe(3);
    expect(M.stars(13, 6)).toBe(2);
    expect(M.stars(14, 6)).toBe(1);
  });
  it('komputer Ekstrem (ingatan sempurna) selalu mengambil pasangan yang sudah terlihat', () => {
    const m = M.deal(8);
    const known = new Map(m.cards.map((c, i) => [i, c.sym]));
    const first = M.botPick(m, known);
    const second = M.botPick(M.flip(m, first)!, known);
    expect(m.cards[first].sym).toBe(m.cards[second].sym);
  });
});

describe('Roda Undian', () => {
  it('nama yang diumumkan selalu = potongan di bawah penunjuk', () => {
    const e = W.parseList('A\nB, 3\nC, 0.5\nNama yang sangat panjang sekali, 2, #ff0000\nE');
    const sl = W.slices(e);
    let rot = 0;
    for (let k = 0; k < 5000; k++) {
      const w = W.pickWinner(e);
      rot += W.spinDelta(rot, sl[w], 5 + (k % 4));
      expect(W.atPointer(rot, sl)).toBe(w);
    }
  });
  it('100.000 putaran: sebaran sesuai bobot, selisih < 1 poin persen', () => {
    const e = W.parseList('A, 1\nB, 2\nC, 3\nD, 4');
    const n = new Array(e.length).fill(0);
    for (let k = 0; k < 100_000; k++) n[W.pickWinner(e)]++;
    e.forEach((x, i) => expect(Math.abs(n[i] / 1000 - x.weight * 10)).toBeLessThan(1));
  });
  it('baca daftar: bobot, warna, stok, judul CSV diabaikan', () => {
    expect(W.parseList('nama,bobot\nKulkas, 1, #22c55e, 2\nTV;3\n\nJalan, Raya')).toEqual([
      { label: 'Kulkas', weight: 1, color: '#22c55e', stock: 2 },
      { label: 'TV', weight: 3 },
      { label: 'Jalan, Raya', weight: 1 },
    ]);
    const e = W.parseList('A, 2, #fff, 3\nB');
    expect(W.parseList(W.serialize(e))).toEqual(e);
  });
});

describe('Ular Rakus', () => {
  it('atas lalu kiri sangat cepat saat ke kanan tidak membuat ular berbalik', () => {
    let s = S.newSnake(false, () => 0);
    s = S.turn(S.turn(s, 'U'), 'L');
    s = S.step(s);
    expect(s.dir).toBe('U');
    s = S.step(s);
    expect(s.dir).toBe('L');
    expect(s.dead).toBe(false);
    expect(S.turn(S.newSnake(), 'L').queue).toHaveLength(0); // balik 180° ditolak
    const q = S.turn(S.turn(S.turn(S.newSnake(), 'U'), 'L'), 'D');
    expect(q.queue).toEqual(['U', 'L']); // maks 2
  });
  it('makanan tidak pernah muncul di badan ular; makan → panjang +1, skor +10, makin cepat', () => {
    for (let k = 0; k < 300; k++) {
      const s = S.newSnake();
      expect(s.body.includes(s.food)).toBe(false);
    }
    const s = S.newSnake();
    const ate = S.step({ ...s, food: s.body[0] + 1 });
    expect(ate.body).toHaveLength(4);
    expect(ate.score).toBe(10);
    expect(ate.body.includes(ate.food)).toBe(false);
    expect(S.interval(ate)).toBe(147);
    expect(S.interval({ ...ate, eaten: 100 })).toBe(70);
  });
  it('tabrak dinding mati; mode tembus dinding lewat; kepala boleh masuk sel ekor yang ditinggalkan', () => {
    let s = S.newSnake();
    for (let k = 0; k < 10 && !s.dead; k++) s = S.step({ ...s, food: 0 });
    expect(s.dead).toBe(true);
    let w = S.newSnake(true);
    for (let k = 0; k < 10; k++) w = S.step({ ...w, food: 0 });
    expect(w.dead).toBe(false);
    // ular panjang 4 berputar di kotak 2×2: kepala masuk ke sel ekor yang sedang pergi
    const N = S.CONFIG.n;
    const loop: S.Snake = { ...S.newSnake(), body: [N + 1, N + 2, 2, 1], dir: 'L', queue: ['U'], food: 399 };
    expect(S.step(loop).dead).toBe(false);
    expect(S.step({ ...loop, food: 1 }).dead).toBe(true); // sedang makan → ekor tidak pergi
  });
  it('bot pengganti bertahan lama tanpa menabrak', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let s = S.newSnake(false, rnd);
    for (let k = 0; k < 800 && !s.dead && !s.won; k++) s = S.step(S.turn({ ...s, queue: [] }, S.botDir(s)), rnd);
    expect(s.eaten).toBeGreaterThan(10);
    expect(s.dead).toBe(false);
  });
});

describe('Kepak Jalak', () => {
  const dt = 1 / 120;
  it('satu kepakan menaikkan ±63 px; kecepatan diganti bukan ditambah; jatuh maks 600', () => {
    let s = J.flap(J.newJalak());
    const y0 = s.y;
    let top = y0;
    for (let k = 0; k < 60; k++) (s = J.step(s, dt, () => 0.5)), (top = Math.min(top, s.y));
    expect(y0 - top).toBeGreaterThan(60);
    expect(y0 - top).toBeLessThan(66);
    expect(J.flap(J.flap(J.newJalak())).vy).toBe(-420);
    let f = J.flap(J.newJalak());
    for (let k = 0; k < 120; k++) f = J.step({ ...f, pipes: [] }, dt);
    expect(f.vy).toBeLessThanOrEqual(600);
  });
  it('belum diketuk → melayang; batas atas menahan; tanah membunuh', () => {
    const s = J.newJalak();
    expect(J.step(s, 1)).toBe(s);
    expect(J.step({ ...s, started: true, y: 1, vy: -420 }, dt).y).toBe(0);
    expect(J.step({ ...s, started: true, y: J.FLOOR - 25, vy: 300 }, dt).dead).toBe(true);
  });
  it('skor tiap pipa dihitung sekali, pipa keluar layar dihapus, celah sesuai aturan', () => {
    let s: J.Jalak = { ...J.newJalak(), started: true };
    let prev: J.Pipe | undefined;
    let maxPipes = 0;
    for (let k = 0; k < 120 * 40; k++) {
      // jaga burung tetap di tengah celah pipa terdekat (tes aturan pipa, bukan kemampuan)
      const p = s.pipes.find((x) => x.x + J.CONFIG.pipeW > J.CONFIG.bird.x) ?? s.pipes[0];
      if (p) s = { ...s, y: p.top + p.gap / 2 - 12, vy: 0 };
      const before = s.score;
      s = J.step(s, dt);
      expect(s.score - before).toBeLessThanOrEqual(1);
      maxPipes = Math.max(maxPipes, s.pipes.length);
      for (const q of s.pipes) {
        expect(q.top).toBeGreaterThanOrEqual(50);
        expect(q.top + q.gap).toBeLessThanOrEqual(J.FLOOR - 50 + 1e-9);
        if (prev && q !== prev && q.x > prev.x) expect(Math.abs(q.top + q.gap / 2 - (prev.top + prev.gap / 2))).toBeLessThanOrEqual(180 + 1e-9);
      }
      prev = s.pipes.at(-1);
    }
    expect(s.dead).toBe(false);
    expect(s.score).toBeGreaterThan(20);
    expect(maxPipes).toBeLessThanOrEqual(4);
    expect(J.gapFor(0)).toBe(160);
    expect(J.gapFor(25)).toBe(150);
    expect(J.gapFor(500)).toBe(130);
  });
});

describe('Komodo Lari', () => {
  const dt = 1 / 120;
  it('fisika: tinggi lompat ±117 px, ±0,6 dtk di udara, tanpa lompat ganda, lompat tertunda 100 ms', () => {
    let s = D.jump(D.newKomodo());
    let top = 0;
    let t = 0;
    while (s.y > 0) (s = D.step({ ...s, obs: [], nextGap: 1e9 }, dt)), (top = Math.max(top, s.y)), (t += dt);
    expect(top).toBeGreaterThan(114);
    expect(top).toBeLessThan(118);
    expect(t).toBeGreaterThan(0.58);
    expect(t).toBeLessThan(0.62);
    const mid = D.jump({ ...D.newKomodo(), y: 50, vy: 100 });
    expect(mid.vy).toBe(100); // tidak ada lompat ganda
    let b = D.jump({ ...D.newKomodo(), y: 3, vy: -200, nextGap: 1e9 }); // ditekan sesaat sebelum mendarat
    for (let k = 0; k < 4; k++) b = D.step(b, dt);
    expect(b.vy).toBeGreaterThan(0);
  });
  it('laju mulai 360, naik 6/dtk, maks 780', () => {
    let s = { ...D.newKomodo(), nextGap: 1e9 };
    for (let k = 0; k < 120 * 10; k++) s = D.step(s, dt);
    expect(s.speed).toBeCloseTo(420, 0);
    expect(D.step({ ...s, speed: 779.99 }, 1).speed).toBe(780);
  });
  it('semua rintangan bisa dilewati pada laju awal dan laju maksimal', () => {
    const kinds: D.Kind[] = ['kaktus-kecil', 'kaktus-besar', 'burung-rendah', 'burung-tengah', 'burung-tinggi'];
    for (const speed of [360, 780])
      for (const kind of kinds)
        for (const n of [1, 3]) {
          let s: D.Komodo = { ...D.newKomodo(), speed, nextGap: 1e9, obs: [D.make(kind, 700, n)] };
          if (speed === 780) s = { ...s, speed: 780 };
          for (let k = 0; k < 120 * 3 && s.obs.length; k++) s = D.step({ ...D.auto(s), speed: Math.min(s.speed, speed) }, dt);
          expect(s.dead, `${kind}×${n} @${speed}`).toBe(false);
        }
  });
  it('jenis rintangan yang sama tidak lebih dari dua kali berturut-turut', () => {
    let s: D.Komodo = { ...D.newKomodo(), dist: 400 * 36 };
    const seq: D.Kind[] = [];
    let last: D.Obstacle | undefined;
    for (let k = 0; k < 120 * 120; k++) {
      s = D.step({ ...s, dead: false, obs: [] }, dt);
      const o = s.last[0];
      if (s.obs[0] && s.obs[0] !== last) (seq.push(o), (last = s.obs[0]));
    }
    expect(seq.length).toBeGreaterThan(30);
    for (let k = 2; k < seq.length; k++) expect(seq[k] === seq[k - 1] && seq[k] === seq[k - 2]).toBe(false);
  });
});

describe('Uji Ketik', () => {
  const type = (s: K.Ketik, text: string) => {
    let cur = s.typed[s.idx];
    for (const ch of text) {
      cur += ch;
      s = K.input(s, cur, false);
      cur = s.typed[s.idx];
    }
    return s;
  };
  it('daftar kata ≥ 300 per bahasa, kata sama tidak berurutan', () => {
    expect(new Set(KATA_ID).size).toBeGreaterThanOrEqual(300);
    expect(new Set(KATA_EN).size).toBeGreaterThanOrEqual(300);
    const w = K.genWords(['a', 'b'], 500);
    for (let k = 1; k < w.length; k++) expect(w[k]).not.toBe(w[k - 1]);
  });
  it('rumus WPM: 250 karakter benar 60 dtk = 50 WPM, 30 dtk = 100; tanpa ketikan tidak NaN', () => {
    const words = Array(50).fill('abcd'); // 4 huruf + spasi = 5 karakter
    const s = type(K.newKetik(words), 'abcd '.repeat(50));
    expect(K.stats(s, 60).wpm).toBeCloseTo(50);
    expect(K.stats(s, 30).wpm).toBeCloseTo(100);
    expect(K.stats(s, 60).acc).toBe(100);
    const z = K.stats(K.newKetik(words), 0);
    for (const v of Object.values(z)) expect(Number.isFinite(v)).toBe(true);
  });
  it('spasi di awal diabaikan, huruf dilewati = salah, kelebihan maks 10, balik hanya ke kata salah', () => {
    let s = K.newKetik(['satu', 'dua', 'tiga']);
    s = K.input(s, ' ', false);
    expect(s.idx).toBe(0);
    s = type(s, 'sa ');
    expect(s.idx).toBe(1);
    expect(K.marks(s, 0)).toEqual(['benar', 'benar', 'salah', 'salah']);
    s = type(s, 'duaxxxxxxxxxxxxxxxx');
    expect(s.typed[1]).toHaveLength(13);
    s = K.input(s, '', false);
    expect(K.back(s).idx).toBe(0); // 'sa' salah → boleh kembali
    const ok = type(K.newKetik(['satu', 'dua']), 'satu ');
    expect(K.back(ok).idx).toBe(1); // kata benar → tidak boleh kembali
    const acc = type(K.newKetik(['ab']), 'x');
    const fixed = type(K.input(acc, '', false), 'ab');
    expect(K.stats(fixed, 10).acc).toBeCloseTo((2 / 3) * 100); // kesalahan yang diperbaiki tetap dihitung
  });
});

describe('Pecah Bata', () => {
  it('pantulan papan: tengah = tegak, tepi = 60°, laju tetap, tidak pernah mendatar', () => {
    expect(B.paddleBounce(100, 100, 84)).toEqual({ dx: 0, dy: -1 });
    const e = B.paddleBounce(200, 100, 84);
    expect(Math.atan2(e.dx, -e.dy)).toBeCloseTo(Math.PI / 3);
    for (let x = 0; x < 200; x += 7) {
      const d = B.paddleBounce(x, 100, 84);
      expect(Math.hypot(d.dx, d.dy)).toBeCloseTo(1);
      expect(d.dy).toBeLessThanOrEqual(-0.5);
    }
  });
  it('bola tidak menembus bata maupun papan pada laju maksimal', () => {
    for (let x = 20; x < 460; x += 13) {
      let s: B.Bata = { ...B.newBata(), stuck: false, speed: 560, balls: [{ x, y: 400, dx: 0.05, dy: -1 }] };
      const total = s.bricks.length;
      for (let k = 0; k < 120 && s.balls[0].dy < 0; k++) s = B.step(s, 1 / 120, () => 1);
      expect(s.balls[0].y).toBeGreaterThan(B.CONFIG.brickTop + 5 * 26); // memantul di baris bawah
      expect(s.bricks.filter((b) => b.hp <= 0).length + s.bricks.filter((b) => b.kind === '2' && b.hp === 1).length).toBeGreaterThanOrEqual(1);
      expect(s.bricks).toHaveLength(total);
      let p: B.Bata = { ...B.newBata(), stuck: false, speed: 560, px: x, bricks: [{ x: 0, y: 0, hp: 1, kind: '1' }], balls: [{ x, y: 500, dx: 0, dy: 1 }] };
      for (let k = 0; k < 60; k++) p = B.step(p, 1 / 120, () => 1);
      expect(p.balls[0].dy).toBeLessThan(0);
      expect(p.balls[0].y).toBeLessThanOrEqual(B.CONFIG.paddle.y);
    }
  });
  it('kena sisi samping papan tidak tersangkut; bola jatuh → nyawa −1 & menempel; laju naik 5% tiap 10 bata', () => {
    const P = B.CONFIG.paddle;
    let s: B.Bata = { ...B.newBata(), stuck: false, px: 240, bricks: [], balls: [{ x: 240 - P.w / 2 - 6, y: P.y + 6, dx: 0.8, dy: 0.6 }] };
    s = B.step(s, 1 / 120, () => 1);
    expect(s.balls[0].dy).toBeLessThan(0);
    expect(s.balls[0].y).toBeLessThanOrEqual(P.y);
    const lost = B.step({ ...B.newBata(), stuck: false, speed: 500, bricks: [], balls: [{ x: 10, y: 660, dx: 0, dy: 1 }] }, 1 / 120);
    expect(lost.lives).toBe(2);
    expect(lost.stuck).toBe(true);
    expect(lost.speed).toBe(320);
    let b: B.Bata = { ...B.newBata(), stuck: false, broken: 9, balls: [{ x: 30, y: 260, dx: 0, dy: -1 }] };
    for (let k = 0; k < 30 && b.broken < 10; k++) b = B.step(b, 1 / 120, () => 1);
    expect(b.speed).toBeCloseTo(336);
  });
  it('tidak terjebak selamanya: 15 dtk tanpa kena papan → sudut berubah', () => {
    const s: B.Bata = { ...B.newBata(), stuck: false, since: 15.01, bricks: [], balls: [{ x: 240, y: 300, dx: 0, dy: -1 }] };
    const n = B.step(s, 1 / 120, () => 0.9);
    expect(n.balls[0].dx).not.toBe(0);
    expect(n.since).toBe(0);
  });
});

describe('Kuis Pintar', () => {
  it('≥ 30 soal per kategori, id unik, 3 pilihan salah berbeda dari jawaban', () => {
    for (const k of KATEGORI) expect(SOAL.filter((q) => q.kategori === k).length).toBeGreaterThanOrEqual(30);
    expect(new Set(SOAL.map((q) => q.id)).size).toBe(SOAL.length);
    for (const q of SOAL) expect(new Set([q.benar, ...q.salah]).size).toBe(4);
  });
  it('skor: sisa 9 dari 15 = 800; maks 1.000; bonus beruntun mulai jawaban ke-3', () => {
    expect(Q.points(9, 15)).toBe(800);
    expect(Q.points(15, 15)).toBe(1000);
    expect(Q.points(25, 15)).toBe(1000);
    expect([1, 2, 3, 4].map(Q.streakBonus)).toEqual([0, 0, 100, 100]);
  });
  it('soal tidak berulang, utamakan yang belum pernah muncul; posisi jawaban benar merata', () => {
    const seen = new Set(SOAL.filter((q) => q.kategori === 'Sains').slice(0, 20).map((q) => q.id));
    const p = Q.pick(SOAL, 'Sains', 'campur', 10, seen);
    expect(new Set(p.map((q) => q.id)).size).toBe(10);
    expect(p.every((q) => !seen.has(q.id))).toBe(true);
    const pos = [0, 0, 0, 0];
    for (let k = 0; k < 40_000; k++) pos[Q.options(SOAL[k % SOAL.length]).indexOf(SOAL[k % SOAL.length].benar)]++;
    for (const n of pos) expect(Math.abs(n / 40_000 - 0.25)).toBeLessThan(0.015);
    const q = SOAL[0];
    const f = Q.fifty(Q.options(q), q);
    expect(f).toHaveLength(2);
    expect(f).toContain(q.benar);
  });
});

describe('Tebak Kata', () => {
  const em = (r: T.Res[]) => r.map((x) => ({ hijau: '🟩', kuning: '🟨', abu: '⬛' })[x]).join('');
  it('contoh penilaian huruf ganda (Katla 5.2 & Wordle 6.2)', () => {
    const cases: [string, string, string][] = [
      ['bulan', 'nanas', '🟨⬛⬛🟩⬛'],
      ['katak', 'kakak', '🟩🟩⬛🟩🟩'],
      ['malam', 'lampu', '🟨🟩🟨⬛⬛'],
      ['rumah', 'rumah', '🟩🟩🟩🟩🟩'],
      ['abbey', 'kebab', '⬛🟨🟩🟨🟨'],
      ['crane', 'eerie', '⬛⬛🟨⬛🟩'],
      ['robot', 'floor', '⬛⬛🟨🟩🟨'],
      ['apple', 'paper', '🟨🟨🟩🟨⬛'],
    ];
    for (const [jawab, tebak, hasil] of cases) expect(em(T.nilai(tebak, jawab)), `${jawab}/${tebak}`).toBe(hasil);
  });
  it('mode sulit: ABBEY lalu KEBAB → B di posisi 3, memuat E, A, minimal dua B', () => {
    const past = [{ guess: 'kebab', res: T.nilai('kebab', 'abbey') }];
    const en = T.LANGS.en;
    expect(T.hardError('stomp', past, en)).toBe('3rd letter must be B');
    expect(T.hardError('rebus', past, en)).toBe('Guess must contain 2 Bs');
    expect(T.hardError('lobby', past, en)).toBe('Guess must contain E');
    expect(T.hardError('ebbed', past, en)).toBe('Guess must contain A');
    expect(T.hardError('abbey', past, en)).toBeNull();
    expect(T.hardError('bulan', [{ guess: 'nanas', res: T.nilai('nanas', 'bulan') }], T.LANGS.id)).toBeNull();
    expect(T.hardError('bunga', [{ guess: 'nanas', res: T.nilai('nanas', 'bulan') }], T.LANGS.id)).toBe('Huruf ke-4 harus A');
    expect(T.hardError('bulat', [{ guess: 'nanas', res: T.nilai('nanas', 'bulan') }], T.LANGS.id)).toBe('Tebakan harus memuat N');
  });
  it('daftar kata: panjang tepat, tidak kembar, semua jawaban ada di daftar sah', () => {
    for (const [n, m, min] of [[5, ID5, 1000], [4, EN4, 500], [5, EN5, 2000], [6, EN6, 500], [7, EN7, 500]] as const) {
      const sah = new Set(m.SAH.split(' '));
      expect(m.JAWABAN.length).toBeGreaterThanOrEqual(min);
      expect(new Set(m.JAWABAN).size).toBe(m.JAWABAN.length);
      expect(sah.size).toBe(m.SAH.split(' ').length);
      for (const w of m.JAWABAN) expect(w.length === n && /^[a-z]+$/.test(w) && sah.has(w), w).toBe(true);
      for (const w of sah) expect(w.length).toBe(n);
    }
  });
  it('kata harian: edisi #1 di tanggal peluncuran, ganti 00.00 WIB untuk pengguna di luar WIB', () => {
    expect(T.edition(new Date('2026-12-15T00:00:00+07:00'), 'Asia/Jakarta')).toBe(1);
    expect(T.edition(new Date('2026-12-15T23:59:59+07:00'), 'Asia/Jakarta')).toBe(1);
    expect(T.edition(new Date('2026-12-16T00:00:00+07:00'), 'Asia/Jakarta')).toBe(2);
    // 16 Des 00.30 WIB = 15 Des 17.30 UTC = masih tanggal 15 di London, tapi edisi WIB sudah #2
    expect(T.edition(new Date('2026-12-15T17:30:00Z'), 'Asia/Jakarta')).toBe(2);
    expect(T.edition(new Date('2027-12-15T12:00:00+07:00'), 'Asia/Jakarta')).toBe(366);
    expect(T.wordOf(1, ['a', 'b'])).toBe('a');
    expect(T.wordOf(3, ['a', 'b'])).toBe('a');
    const ms = T.msToNext(new Date('2026-12-15T23:00:00+07:00'), 'Asia/Jakarta');
    expect(Math.abs(ms - 3600e3)).toBeLessThan(2000);
  });
  it('statistik: tiap edisi sekali, rentetan putus saat kalah / melewatkan hari', () => {
    let s = T.emptyStats();
    s = T.record(s, 1, true, 3);
    s = T.record(s, 1, true, 3); // dimuat ulang → tidak dihitung lagi
    s = T.record(s, 2, true, 4);
    expect([s.main, s.rentetan, s.terpanjang]).toEqual([2, 2, 2]);
    s = T.record(s, 4, true, 2); // edisi 3 terlewat
    expect(s.rentetan).toBe(1);
    s = T.record(s, 5, false, 6);
    expect([s.rentetan, s.terpanjang, s.menang, s.sebaran.join()]).toEqual([0, 2, 3, '0,1,1,1,0,0']);
    expect(T.currentStreak({ ...s, rentetan: 4, edisiTerakhir: 5 }, 7)).toBe(0);
    const txt = T.shareText('Tebak Kata', 123, [T.nilai('nanas', 'bulan'), T.nilai('bulan', 'bulan')], true, true);
    expect(txt).toBe('Tebak Kata 123 2/6*\n\n🟨⬛⬛🟩⬛\n🟩🟩🟩🟩🟩');
    expect(T.keyColors([{ guess: 'aa', res: ['hijau', 'kuning'] }]).a).toBe('hijau'); // tombol hijau tidak turun ke kuning
  });
});

describe('Sudoku', () => {
  it('20 soal acak di tiap tingkat punya tepat satu solusi & jumlah petunjuk sesuai', () => {
    for (const lv of [1, 2, 3, 4] as const) {
      const [lo, hi] = SU.LEVELS[lv].clues;
      for (let k = 0; k < 20; k++) {
        const { puzzle, solution } = SU.generate(lv);
        const clues = puzzle.filter(Boolean).length;
        expect(clues).toBeGreaterThanOrEqual(lo);
        expect(clues).toBeLessThanOrEqual(hi);
        expect(SU.countSolutions(puzzle)).toBe(1);
        expect(SU.solved(solution)).toBe(true);
        puzzle.forEach((v, i) => v && expect(v).toBe(solution[i]));
      }
    }
  }, 120_000);
  it('isi angka menghapus catatan angka itu di baris, kolom, kotak; konflik terdeteksi', () => {
    const notes = Array(81).fill(0b1111111110);
    const { values, notes: n } = SU.place(Array(81).fill(0), notes, 0, 5);
    expect(values[0]).toBe(5);
    expect(n[8] & (1 << 5)).toBe(0);
    expect(n[72] & (1 << 5)).toBe(0);
    expect(n[20] & (1 << 5)).toBe(0);
    expect(n[40] & (1 << 5)).toBe(1 << 5);
    const g = Array(81).fill(0);
    g[0] = 3;
    g[80] = 3;
    g[8] = 3;
    expect([...SU.conflicts(g)].sort((a, b) => a - b)).toEqual([0, 8, 80]); // 8 & 80 sekolom
  });
});

const seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

describe('Tukar Permata', () => {
  it('1000 papan awal: tanpa tiga sejajar dan selalu ada langkah', () => {
    const rnd = seeded(3);
    for (let i = 0; i < 1000; i++) expect(PM.valid(PM.newBoard(rnd))).toBe(true);
  });
  it('setelah tiap tukar: papan penuh, stabil, dan bisa diacak ulang bila buntu', () => {
    const rnd = seeded(11);
    let b = PM.newBoard(rnd);
    for (let k = 0; k < 200; k++) {
      const mv = PM.findMove(b)!;
      const r = PM.swap(b, mv[0], mv[1], rnd)!;
      expect(r).not.toBeNull();
      expect(r.score).toBeGreaterThan(0);
      expect(r.board.every(Boolean)).toBe(true);
      expect(PM.runs(r.board)).toEqual([]);
      b = PM.findMove(r.board) ? r.board : PM.reshuffle(r.board, rnd);
      expect(PM.valid(b)).toBe(true);
    }
  });
  it('skor 30 untuk tiga, roket untuk empat, tukar tanpa kecocokan ditolak', () => {
    const base = () => Array.from({ length: 64 }, (_, i) => ({ id: 1000 + i, t: (Math.floor(i / 8) * 2 + (i % 8)) % 6 })) as PM.Board;
    const b3 = base();
    b3[1]!.t = 0;
    b3[2]!.t = 0;
    expect(PM.resolve(b3, [], seeded(2)).frames[0].points).toBe(30);
    const b4 = base();
    for (const i of [1, 2, 3]) b4[i]!.t = 0;
    const f = PM.resolve(b4, [], seeded(2)).frames[0];
    expect(f.points).toBe(60);
    expect(f.board[2]?.sp).toBe('roketH');
    expect(PM.swap(base(), 0, 2)).toBeNull(); // bukan tetangga
    expect(PM.swap(base(), 0, 1)).toBeNull(); // tanpa kecocokan
  });
});

describe('Tembak Gelembung', () => {
  /** Tetangga harus tepat sel yang berjarak satu diameter (geometri sarang lebah). */
  function checkNeighbors(g: GB.Grid) {
    for (let r = 0; r < g.length; r++)
      for (let c = 0; c < GB.width(g[r]); c++) {
        const p = GB.pos(g, r, c);
        const want: string[] = [];
        for (let r2 = Math.max(0, r - 1); r2 <= r + 1; r2++) {
          const w = r2 < g.length ? GB.width(g[r2]) : g[r].off ? 12 : 11;
          for (let c2 = 0; c2 < w; c2++) {
            const q = GB.pos(g, r2, c2);
            if (Math.abs(Math.hypot(p.x - q.x, p.y - q.y) - GB.CONFIG.d) < 0.5) want.push(`${r2},${c2}`);
          }
        }
        expect(GB.neighbors(g, r, c).map((n) => `${n.r},${n.c}`).sort()).toEqual(want.sort());
      }
  }
  it('tetangga benar, juga setelah baris baru ditambahkan', () => {
    const rnd = seeded(5);
    const g = GB.newGrid(rnd);
    checkNeighbors(g);
    const empty = GB.trace(g, Math.PI / 2).cell;
    const res = GB.place(g, empty, 99, 4, rnd); // warna asing → tidak pecah → meleset ke-5
    expect(res.rowAdded).toBe(true);
    expect(res.grid[0].off).toBe(!g[0].off);
    checkNeighbors(res.grid);
  });
  it('kelompok ≥3 pecah, gelembung melayang jatuh, papan kosong = menang', () => {
    const row = (off: boolean, fill: Record<number, number>) => ({ off, cells: Array.from({ length: off ? 11 : 12 }, (_, c) => fill[c] ?? null) });
    const g: GB.Grid = [row(false, { 0: 1, 1: 1 }), row(true, { 0: 2 })];
    const res = GB.place(g, { r: 0, c: 2 }, 1, 0);
    expect(res.popped).toHaveLength(3);
    expect(res.dropped).toEqual([{ r: 1, c: 0 }]);
    expect(res.won).toBe(true);
    expect(res.points).toBe(3 * 10 + 20 + 1000);
  });
  it('tembakan selalu menempel di sel kosong yang tertopang', () => {
    const rnd = seeded(9);
    const g = GB.newGrid(rnd);
    for (let deg = 10; deg <= 170; deg += 1) {
      const { cell } = GB.trace(g, (deg * Math.PI) / 180);
      expect(GB.at(g, cell.r, cell.c)).toBeNull();
      expect(cell.r === 0 || GB.neighbors(g, cell.r, cell.c).some((n) => GB.at(g, n.r, n.c) !== null)).toBe(true);
    }
  });
});

describe('Biliar 8', () => {
  const dist = (a: BL.Ball, b: BL.Ball) => Math.hypot(a.x - b.x, a.y - b.y);
  it('break 100%: bola tidak saling menembus dan tetap di meja', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const balls = BL.rack(seeded(seed));
      BL.strike(balls, (seed - 3) * 0.004, 1);
      const ev = BL.newEvents();
      for (let t = 0; t < 30 && BL.moving(balls); t += 1 / 120) {
        BL.physics(balls, 1 / 120, ev);
        const live = balls.filter((b) => !b.in);
        for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) expect(dist(live[i], live[j])).toBeGreaterThan(2 * BL.CONFIG.r - 1);
      }
      expect(BL.moving(balls)).toBe(false);
      for (const b of balls.filter((x) => !x.in)) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x).toBeLessThanOrEqual(BL.CONFIG.L);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeLessThanOrEqual(BL.CONFIG.W);
      }
    }
  });

  const one = (id: number, x: number, y: number): BL.Ball => ({ id, x, y, vx: 0, vy: 0, in: false });
  it('efek atas/bawah: follow maju, draw mundur, tanpa efek ikut sedikit (bola menggelinding)', () => {
    const after = (spin: number) => {
      const bs = [one(0, 200, 200), one(1, 400, 200)];
      BL.strike(bs, 0, 0.4, { x: 0, y: spin });
      for (let k = 0; k < 180; k++) BL.physics(bs, 1 / 120, BL.newEvents());
      return bs[0].x;
    };
    expect(after(-0.5)).toBeLessThan(360); // draw: kembali ke arah pemukul
    expect(after(0)).toBeGreaterThan(385);
    expect(after(0.5)).toBeGreaterThan(after(0));
  });
  it('efek samping membelokkan pantulan bantalan; tanpa efek lurus', () => {
    const vx = (side: number) => {
      const bs = [one(0, 200, 300)];
      BL.strike(bs, -Math.PI / 2, 0.4, { x: side, y: 0 });
      while (bs[0].vy <= 0) BL.physics(bs, 1 / 120, BL.newEvents());
      return bs[0].vx;
    };
    expect(vx(0.5)).toBeGreaterThan(50); // efek kanan → memantul ke kanan
    expect(vx(-0.5)).toBeLessThan(-50);
    expect(Math.abs(vx(0))).toBeLessThan(1);
  });
  it('lubang: masuk lewat mulut, ujung rahang memantulkan', () => {
    const go = (x: number, y: number, a: number) => {
      const bs = [one(0, x, y)];
      BL.strike(bs, a, 0.3);
      return BL.settle(bs).pocketed.map((p) => p.pocket);
    };
    expect(go(300, 10, Math.PI)).toEqual([0]); // menyusuri bantalan ke sudut
    expect(go(400, 200, -Math.PI / 2)).toEqual([1]); // lurus ke lubang tengah
    expect(go(200, 200, Math.atan2(-197, -197))).toEqual([0]);
    expect(go(400 + BL.SM, 200, -Math.PI / 2)).toEqual([]); // kena ujung rahang → keluar
    expect(go(650, 60, Math.atan2(-50, -250))).toEqual([]); // terlalu landai untuk lubang tengah
  });
  it('tenaga: 20% pelan, 100% bisa beberapa kali pantul; selalu berhenti', () => {
    const run = (pw: number) => {
      const bs = [one(0, 100, 200)];
      BL.strike(bs, 0.001, pw);
      let d = 0;
      let t = 0;
      for (; BL.moving(bs) && t < 30; t += 1 / 120) {
        const [x, y] = [bs[0].x, bs[0].y];
        BL.physics(bs, 1 / 120, BL.newEvents());
        d += Math.hypot(bs[0].x - x, bs[0].y - y);
      }
      expect(BL.moving(bs)).toBe(false);
      return d;
    };
    expect(run(0.2)).toBeLessThan(800);
    expect(run(1)).toBeGreaterThan(2000);
  });

  const pool = (over: Partial<BL.Pool> = {}) => ({ ...BL.newPool(0, seeded(1)), isBreak: false, inHand: null, ...over }) as BL.Pool;
  const ev = (over: Partial<BL.Events> = {}) => ({ ...BL.newEvents(), ...over }) as BL.Events;
  const sink = (p: BL.Pool, ...ids: number[]) => p.balls.map((b) => (ids.includes(b.id) ? { ...b, in: true } : b));

  it('aturan break', () => {
    const p = BL.newPool(0, seeded(1));
    const ok = BL.judge(p, sink(p, 3), ev({ pocketed: [{ id: 3, pocket: 0 }] }), null);
    expect([ok.turn, ok.groups]).toEqual([0, [null, null]]); // meja tetap terbuka
    const bad = BL.judge(p, p.balls, ev({ first: 1, breakRails: new Set([1, 2]) }), null);
    expect([bad.turn, bad.breakChoice]).toEqual([1, true]);
    expect(BL.judge(p, p.balls, ev({ first: 1, breakRails: new Set([1, 2, 3, 4]) }), null).turn).toBe(1); // sah, tanpa bola masuk
    const e8 = BL.judge(p, sink(p, 8), ev({ pocketed: [{ id: 8, pocket: 2 }] }), null);
    expect([e8.winner, e8.turn, e8.balls.find((b) => b.id === 8)!.in]).toEqual([null, 0, false]);
    const sc = BL.judge(p, sink(p, 0, 5), ev({ pocketed: [{ id: 5, pocket: 1 }, { id: 0, pocket: 0 }] }), null);
    expect([sc.turn, sc.inHand]).toEqual([1, 'kepala']);
  });

  it('meja terbuka, kelompok, dan pelanggaran', () => {
    const p = pool();
    const g = BL.judge(p, sink(p, 3), ev({ first: 3, railAfter: true, pocketed: [{ id: 3, pocket: 0 }] }), null);
    expect([g.groups, g.turn]).toEqual([['solid', 'belang'], 0]);
    const f8 = BL.judge(p, p.balls, ev({ first: 8, railAfter: true }), null);
    expect([f8.turn, f8.inHand]).toEqual([1, 'bebas']);
    const noRail = BL.judge(p, p.balls, ev({ first: 3 }), null);
    expect(noRail.inHand).toBe('bebas');
    const miss = BL.judge(p, p.balls, ev(), null);
    expect(miss.inHand).toBe('bebas');
    const wrong = BL.judge(pool({ groups: ['solid', 'belang'] }), p.balls, ev({ first: 12, railAfter: true }), null);
    expect([wrong.turn, wrong.inHand]).toEqual([1, 'bebas']);
    const opp = BL.judge(pool({ groups: ['solid', 'belang'] }), sink(p, 12), ev({ first: 3, railAfter: true, pocketed: [{ id: 12, pocket: 3 }] }), null);
    expect([opp.turn, opp.inHand]).toEqual([1, null]);
  });

  it('komputer tingkat 5 vs 1: permainan penuh selesai dengan pemenang', () => {
    const rnd = seeded(21);
    let wins5 = 0;
    for (let game = 0; game < 4; game++) {
      let p = BL.newPool((game % 2) as 0 | 1, rnd);
      let shots = 0;
      for (; p.winner === null && shots < 400; shots++) {
        if (p.breakChoice) p = BL.breakDecision(p, false);
        if (p.inHand) {
          const at = BL.botPlace(p, rnd);
          expect(BL.canPlace(p, at.x, at.y)).toBe(true);
          p = { ...p, balls: p.balls.map((b) => (b.id === 0 ? { ...b, ...at, in: false } : b)), inHand: null };
        }
        const shot = BL.botShot(p, p.turn === 0 ? 5 : 1, rnd);
        const balls = p.balls.map((b) => ({ ...b }));
        BL.strike(balls, shot.angle, shot.power);
        p = BL.judge(p, balls, BL.settle(balls), shot.called);
      }
      expect(p.winner).not.toBeNull();
      if (p.winner === 0) wins5++;
    }
    expect(wins5).toBeGreaterThanOrEqual(3);
  }, 60000);

  it('bola 8: menang hanya bila kelompok habis, lubang benar, tanpa pelanggaran', () => {
    const solids = [1, 2, 3, 4, 5, 6, 7];
    const early = pool({ groups: ['solid', 'belang'] });
    expect(BL.judge(early, sink(early, 8), ev({ first: 1, pocketed: [{ id: 8, pocket: 2 }] }), 2).winner).toBe(1);
    const p = pool({ groups: ['solid', 'belang'] });
    p.balls = sink(p, ...solids);
    expect(BL.onEight(p)).toBe(true);
    const e8 = (pocket: number, extra: Partial<BL.Events> = {}) => ev({ first: 8, pocketed: [{ id: 8, pocket }], ...extra });
    expect(BL.judge(p, sink(p, 8), e8(2), 2).winner).toBe(0);
    expect(BL.judge(p, sink(p, 8), e8(5), 2).winner).toBe(1); // lubang lain
    expect(BL.judge(p, sink(p, 8, 0), e8(2, { pocketed: [{ id: 8, pocket: 2 }, { id: 0, pocket: 4 }] }), 2).winner).toBe(1); // putih ikut masuk
    expect(BL.judge(p, p.balls, ev({ first: 12, railAfter: true }), 2).inHand).toBe('bebas'); // wajib kena 8 dulu
  });
});

describe('Dadu fisika (Juragan Nusantara)', () => {
  it('selalu berakhir rata, diam, dan menunjukkan angka dari server', async () => {
    const DP = await import('../../web/src/components/games/monopoly/dice-physics');
    for (let s = 1; s <= 120; s++) {
      const target: [number, number] = [1 + (s % 6), 1 + ((s * 5) % 6)];
      const th = DP.throwDice(target, s * 7919, s % 3 ? 4.5 : 2.2);
      expect([DP.topValue(th, 0), DP.topValue(th, 1)]).toEqual(target);
      expect(th.dur).toBeLessThan(2.6);
      expect(th.hits.length).toBeGreaterThan(0);
    }
  });
});
