'use client';
import { request } from '@/api';
import { useAsync } from './hooks';

/** Data statis permainan (papan, ular / tangga, …) — GET /games/:code/meta, di-cache browser 1 jam. */
export function useMeta<T>(code: string) {
  return useAsync(`meta:${code}`, () => request<T>('get', `games/${code}/meta`)).data;
}
