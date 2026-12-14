import type { RoomView } from '@/api';

/** Props semua papan permainan room: state terbaru (real-time) + kirim aksi ke server. */
export interface BoardProps<S = unknown> {
  view: RoomView<S>;
  act: (type: string, payload?: Record<string, unknown>) => Promise<unknown>;
}
