'use client';
// ================================================================
// session.tsx — Sesi: user (GET /auth/me), menu (GET /auth/menus), katalog permainan (GET /games)
// ================================================================
// Cache sessionStorage: muat ulang / pindah halaman langsung tampil (tanpa spinner), lalu diperbarui di latar.
// ================================================================
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { request, type GameInfo, type Me, type MenuNode } from '@/api';
import { HOST } from './host';

interface SessionData {
  me: Me;
  menus: MenuNode[];
  games: GameInfo[];
}
interface SessionValue extends Partial<SessionData> {
  menus: MenuNode[];
  games: GameInfo[];
  loading: boolean;
  error: string | null;
  reload: () => void;
  logout: () => Promise<void>;
  hasMenu: (name: string) => boolean;
}

const KEY = 'rodgame:session:v1';
const Ctx = createContext<SessionValue | null>(null);

function readCache(): SessionData | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<SessionData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    const cached = readCache();
    if (cached && tick === 0) queueMicrotask(() => alive && setData(cached));
    Promise.all([request<Me>('get', 'auth/me'), request<MenuNode[]>('get', 'auth/menus'), request<GameInfo[]>('get', 'games')]).then(
      ([me, menus, games]) => {
        if (!alive) return;
        const d = { me, menus, games };
        setData(d);
        setError(null);
        try {
          sessionStorage.setItem(KEY, JSON.stringify(d));
        } catch {
          /* storage penuh / diblokir */
        }
      },
      (e: Error) => alive && setError(e.message),
    );
    return () => {
      alive = false;
    };
  }, [tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const logout = useCallback(async () => {
    await request('post', 'auth/logout').catch(() => undefined);
    sessionStorage.removeItem(KEY);
    window.location.assign(HOST.login);
  }, []);

  const value = useMemo<SessionValue>(() => {
    const names = new Set(data?.me.menuNames ?? []);
    return {
      ...data,
      menus: data?.menus ?? [],
      games: data?.games ?? [],
      loading: !data && !error,
      error,
      reload,
      logout,
      hasMenu: (n) => !!data?.me.permissions.isAdmin || names.has(n),
    };
  }, [data, error, reload, logout]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession harus di dalam <SessionProvider>');
  return v;
}

export function clearSessionCache() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* abaikan */
  }
}
