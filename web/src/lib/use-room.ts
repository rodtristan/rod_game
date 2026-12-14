'use client';
// ================================================================
// use-room.ts — Room real-time: long-poll GET /games/rooms/:id?v=<versi>&wait=1 berulang.
// ================================================================
// Server menjawab begitu ada perubahan (aksi pemain lain / langkah bot) → tampilan semua perangkat ikut bergerak.
// Aksi sendiri (POST) langsung mengembalikan state baru. Versi lebih lama dari yang tampil diabaikan.
// ================================================================
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, request, type RoomView } from '@/api';

export function useRoom<S = unknown>(id: string) {
  const [view, setView] = useState<RoomView<S> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const version = useRef(-1);

  const accept = useCallback((v: RoomView<S>) => {
    if (v.room.Version < version.current) return;
    version.current = v.room.Version;
    setView(v);
  }, []);

  useEffect(() => {
    let alive = true;
    let ctrl: AbortController | null = null;
    (async () => {
      let fails = 0;
      while (alive) {
        // tab tersembunyi → jeda polling (hemat kuota Vercel & Supabase); lanjut saat tab terlihat lagi
        while (alive && document.hidden) await new Promise((r) => document.addEventListener('visibilitychange', r, { once: true }));
        if (!alive) return;
        ctrl = new AbortController();
        try {
          const v = await request<RoomView<S>>('get', `games/rooms/${id}`, undefined, { query: { v: version.current, wait: version.current >= 0 ? 1 : undefined }, signal: ctrl.signal });
          accept(v);
          fails = 0;
          setOnline(true);
          setError(null);
        } catch (e) {
          if (!alive) return;
          if (e instanceof ApiError && (e.status === 404 || e.status === 403)) {
            setError(e.message);
            return;
          }
          fails++;
          setOnline(false);
          await new Promise((r) => setTimeout(r, Math.min(5000, 500 * fails)));
        }
      }
    })();
    return () => {
      alive = false;
      ctrl?.abort();
    };
  }, [id, accept]);

  const call = useCallback(
    async (path: string, body?: unknown) => {
      const v = await request<RoomView<S>>('post', `games/rooms/${id}/${path}`, body ?? {});
      if (v && 'room' in v) accept(v);
      return v;
    },
    [id, accept],
  );

  const act = useCallback((type: string, payload: Record<string, unknown> = {}) => call('action', { type, ...payload }), [call]);

  return { view, error, online, call, act };
}
