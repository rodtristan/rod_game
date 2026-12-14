'use client';
// Room (statis di CDN): id lewat ?id= agar halaman tidak perlu dirender server per room
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Alert } from '@/components/ui';
import { RoomPage } from './room';

function Room() {
  const id = useSearchParams().get('id');
  return id ? <RoomPage key={id} id={id} /> : <Alert className="m-6">Room tidak ditemukan.</Alert>;
}

export default function Page() {
  return (
    <Suspense>
      <Room />
    </Suspense>
  );
}
