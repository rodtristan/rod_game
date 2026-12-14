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

/** Permainan solo: dimainkan di browser, skor dikirim ke API (papan peringkat). */
export const SOLO_GAMES = [
  { code: 'mahjong', name: 'Mahjong Solitaire', menuName: 'Mahjong', icon: 'layers', description: 'Pasangkan ubin mahjong yang sama dan bebas hingga papan bersih. Makin cepat, makin tinggi skor.' },
  { code: 'diner', name: 'Warung Sibuk', menuName: 'Warung Sibuk', icon: 'utensils', description: 'Kelola warung 5 hari: seret rombongan ke meja yang muat, catat pesanan, antar makanan, terima tip, bersihkan meja — capai target tiap hari!' },
] as const;
