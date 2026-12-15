import { catur } from './catur';
import { connect4, tictactoe } from './grid';
import { kilat } from './kilat';
import { ludo } from './ludo';
import { mahjong4 } from './mahjong4';
import { monopoly } from './monopoly';
import { poker } from './poker';
import { snakes } from './snakes';
import type { Engine } from './types';

/** Permainan giliran (room multipemain + bot). Permainan solo (skor saja) ada di SOLO_GAMES. */
export const ENGINES: Record<string, Engine> = { monopoly, ludo, snakes, poker, kilat, mahjong4, catur, connect4, tictactoe };

/** 15 mini game browser (Spesifikasi_15_Mini_Game.md) — menu grup "Mini Game", urut sesuai urutan pengerjaan. */
export const MINI_GAMES = [
  { code: 'xoxduel', name: 'XOX Duel', menuName: 'XOX Duel', icon: 'swords', description: 'Tiga sejajar lawan komputer 5 tingkat atau teman di satu layar. Seri terbaik dari 3/5 ronde, ada papan 5×5 & mode tiga tanda.' },
  { code: 'memori', name: 'Kartu Memori', menuName: 'Kartu Memori', icon: 'brain', description: 'Buka dua kartu, temukan semua pasangan dengan langkah sesedikit mungkin. 4 ukuran papan, mode 2 pemain.' },
  { code: 'roda', name: 'Roda Undian', menuName: 'Roda Undian', icon: 'ferris-wheel', description: 'Tulis daftar pilihan, putar roda, biarkan nasib memilih — adil dan acak sungguhan.' },
  { code: 'ular', name: 'Ular Rakus', menuName: 'Ular Rakus', icon: 'worm', description: 'Arahkan ular memakan buah agar makin panjang. Jangan tabrak dinding atau badan sendiri!' },
  { code: 'jalak', name: 'Kepak Jalak', menuName: 'Kepak Jalak', icon: 'bird', description: 'Ketuk untuk mengepak, lewati celah pipa sejauh mungkin.' },
  { code: 'komodo', name: 'Komodo Lari', menuName: 'Komodo Lari', icon: 'footprints', description: 'Lompati kaktus dan tunduk dari burung — larinya makin cepat!' },
  { code: 'kuis', name: 'Kuis Pintar', menuName: 'Kuis Pintar', icon: 'circle-help', description: '10 soal pilihan ganda per ronde dari berbagai kategori. Jawab cepat untuk bonus waktu.' },
  { code: 'ketik', name: 'Uji Ketik', menuName: 'Uji Ketik', icon: 'keyboard', description: 'Ukur kecepatan (WPM) dan ketepatan mengetikmu dalam bahasa Indonesia atau Inggris.' },
  { code: 'bata', name: 'Pecah Bata', menuName: 'Pecah Bata', icon: 'brick-wall', description: 'Pantulkan bola dengan papan untuk memecah semua bata. Kumpulkan bonus yang jatuh!' },
  { code: 'tebak', name: 'Tebak Kata', menuName: 'Tebak Kata', icon: 'spell-check', description: 'Tebak kata harian 5 huruf bahasa Indonesia dalam 6 kesempatan. Warna dan ikon menunjukkan letak huruf.' },
  { code: 'tebaken', name: 'Tebak Kata English', menuName: 'Tebak Kata English', icon: 'languages', description: 'Guess the daily English word in 6 tries — 4, 5, 6 or 7 letters.' },
  { code: 'sudoku', name: 'Sudoku', menuName: 'Sudoku', icon: 'grid-3x3', description: 'Isi angka 1–9 tanpa kembar di baris, kolom, dan kotak 3×3. Teka-teki selalu punya satu jawaban.' },
  { code: 'permata', name: 'Tukar Permata', menuName: 'Tukar Permata', icon: 'gem', description: 'Tukar dua permata bersebelahan untuk menyusun 3 atau lebih. Capai target sebelum langkah habis.' },
  { code: 'gelembung', name: 'Tembak Gelembung', menuName: 'Tembak Gelembung', icon: 'circle-dashed', description: 'Bidik dan tembak gelembung, kumpulkan 3 warna sama untuk meletuskannya. Bersihkan papan!' },
  { code: 'biliar', name: 'Biliar 8', menuName: 'Biliar 8', icon: 'circle-dot', description: 'Biliar bola-8 lawan komputer 5 tingkat atau teman: masukkan kelompok bolamu, lalu bola 8.' },
] as const;

/** Permainan solo: dimainkan di browser, skor dikirim ke API (papan peringkat). */
export const SOLO_GAMES = [
  { code: 'mahjong', name: 'Mahjong Solitaire', menuName: 'Mahjong', icon: 'layers', description: 'Pasangkan ubin mahjong yang sama dan bebas hingga papan bersih. Makin cepat, makin tinggi skor.' },
  { code: 'diner', name: 'Warung Sibuk', menuName: 'Warung Sibuk', icon: 'utensils', description: 'Kelola warung 5 hari: seret rombongan ke meja yang muat, catat pesanan, antar makanan, terima tip, bersihkan meja — capai target tiap hari!' },
  ...MINI_GAMES,
] as const;
