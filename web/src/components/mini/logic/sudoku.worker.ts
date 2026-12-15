// Web Worker: pembuatan soal Sudoku di luar thread utama agar layar tidak macet.
import { generate, type Level } from './sudoku';

self.onmessage = (e: MessageEvent<{ level: Level }>) => {
  self.postMessage(generate(e.data.level));
};
