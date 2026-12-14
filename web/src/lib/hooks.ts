'use client';
// ================================================================
// hooks.ts — Hook bersama: data async (fetch) & nilai localStorage
// ================================================================
//   const meta = useAsync(`meta:${entity}`, () => getEntityMeta(entity));
//   const ctx = useAsync('context', () => sessionApi.context<Ctx>());   // data selalu lewat Function API (src/api)
//   const [lang, setLang] = useStoredValue('rodgame.lang', 'id');
// setState hanya di callback async (aturan React Compiler: tanpa setState sinkron di effect).
// Hasil disimpan bersama key-nya: key berubah → data lama tidak tampil (loading), reload → data lama tetap.
// ================================================================

import { useCallback, useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { errorMessage } from '@/api';

export function useAsync<T>(key: string | null, fn: () => Promise<T>, delayMs = 0) {
  const [state, setState] = useState<{ key: string | null; tick: number; data: T | null; error: string | null }>({ key: null, tick: -1, data: null, error: null });
  const [tick, setTick] = useState(0);
  const run = useEffectEvent(fn);

  useEffect(() => {
    if (key === null) return;
    let alive = true;
    const timer = setTimeout(() => {
      run().then(
        (data) => alive && setState({ key, tick, data, error: null }),
        (e) => alive && setState({ key, tick, data: null, error: errorMessage(e) }),
      );
    }, delayMs);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [key, tick, delayMs]);

  const fresh = key !== null && state.key === key;
  return {
    data: fresh ? state.data : null,
    error: fresh ? state.error : null,
    loading: key !== null && (!fresh || state.tick !== tick),
    reload: useCallback(() => setTick((t) => t + 1), []),
  };
}

// ── localStorage (aman untuk SSR & hidrasi: server/hidrasi memakai fallback) ──
const listeners = new Set<() => void>();
const memory = new Map<string, string>(); // cadangan bila storage diblokir (mode privat)

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener('storage', cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', cb);
  };
}

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

export function useStoredValue(key: string, fallback: string): [string, (v: string) => void] {
  const value = useSyncExternalStore(subscribe, () => readStored(key) ?? fallback, () => fallback);
  const set = useCallback(
    (v: string) => {
      memory.set(key, v);
      try {
        localStorage.setItem(key, v);
      } catch {
        /* storage tidak tersedia — nilai tetap di memori */
      }
      listeners.forEach((l) => l());
    },
    [key],
  );
  return [value, set];
}
