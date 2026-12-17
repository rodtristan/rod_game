'use client';
// ================================================================
// room-list.tsx — Daftar room (terbuka / sedang main / milik saya) + buat room (setelan per permainan)
// ================================================================
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { request, type GameInfo, type Room, type RoomView } from '@/api';
import { Badge, Button, Checkbox, Empty, Field, Icon, Input, Modal, Select, Spinner, useToast } from '@/components/ui';
import { GameLogo } from '@/components/game-logos';
import { useAsync } from '@/lib/hooks';
import { fmtAgo, fmtMoney, type Currency } from '@/lib/format';
import { useSession } from '@/lib/session';

const STATUS: Record<string, { label: string; tone: 'success' | 'warning' | 'neutral' }> = {
  WAITING: { label: 'Menunggu pemain', tone: 'success' },
  PLAYING: { label: 'Sedang main', tone: 'warning' },
  FINISHED: { label: 'Selesai', tone: 'neutral' },
};

export function RoomList({ game }: { game?: string }) {
  const { games } = useSession();
  const router = useRouter();
  const toast = useToast();
  const list = useAsync(`rooms:${game ?? ''}`, () => request<Room[]>('get', 'games/rooms', undefined, { query: { game } }));
  const [creating, setCreating] = useState<GameInfo | null>(null);
  const roomGames = games.filter((g) => g.kind === 'room' && (!game || g.code === game));
  const reload = list.reload;

  // daftar room ikut segar (room baru teman muncul sendiri)
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && reload(), 10_000);
    return () => clearInterval(t);
  }, [reload]);

  const join = async (r: Room) => {
    if (r.Joined || r.Status !== 'WAITING') return router.push(`/play?id=${r.ID}`);
    try {
      await request('post', `games/rooms/${r.ID}/join`);
      router.push(`/play?id=${r.ID}`);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {roomGames.map((g) => (
          <Button key={g.code} icon="plus" onClick={() => setCreating(g)} variant={game ? 'solid' : 'soft'}>
            {game ? 'Buat room baru' : g.name}
          </Button>
        ))}
        <Button variant="ghost" color="neutral" icon="refresh-cw" onClick={reload} aria-label="Muat ulang" className="ms-auto" />
      </div>
      {list.loading && !list.data ? (
        <div className="flex justify-center py-10">
          <Spinner className="size-6" />
        </div>
      ) : !list.data?.length ? (
        <Empty icon="door-open" title="Belum ada room" description="Buat room baru lalu bagikan kodenya ke teman, atau main melawan bot." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.data.map((r) => {
            const st = STATUS[r.Status];
            return (
              <button key={r.ID} onClick={() => join(r)} className="flex items-start gap-3 rounded-xl bg-elevated/40 p-3 text-left ring-1 ring-default transition hover:-translate-y-0.5 hover:ring-primary/50">
                <GameLogo code={r.GameCode} className="size-12 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-semibold text-highlighted">{r.Name}</span>
                    <span className="ms-auto shrink-0 font-mono text-xs text-muted">{r.Code}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-muted">
                    host {r.HostName} · {fmtAgo(r.UpdatedAt)}
                  </div>
                  <div className="mt-2 flex items-center gap-1">
                    {r.Seats.map((s, i) => (
                      <span key={i} title={s.name} className="flex size-6 items-center justify-center rounded-full text-[10px] font-bold text-white ring-2 ring-(--ui-bg)" style={{ background: s.color }}>
                        {s.isBot ? <Icon name="bot" className="size-3.5" /> : s.name.slice(0, 1).toUpperCase()}
                      </span>
                    ))}
                    {Array.from({ length: r.MaxPlayers - r.Seats.length }).map((_, i) => (
                      <span key={`e${i}`} className="size-6 rounded-full border border-dashed border-(--ui-border-accented)" />
                    ))}
                    <Badge tone={st.tone} className="ms-auto">
                      {r.Joined && r.Status !== 'FINISHED' ? 'Room-mu · ' : ''}
                      {st.label}
                    </Badge>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
      {creating && <CreateRoom game={creating} onClose={() => setCreating(null)} onCreated={(id) => router.push(`/play?id=${id}`)} />}
    </div>
  );
}

export const MAP_THEMES = [
  ['klasik', 'Klasik — papan kayu'],
  ['es', 'Es — salju turun'],
  ['hutan', 'Hutan — daun berguguran'],
  ['kota', 'Pemandangan Kota — gedung bercahaya'],
  ['hujan', 'Hujan — rintik & kilat'],
] as const;

export const BOT_LEVELS = [
  ['Mudah', 'sering salah langkah'],
  ['Sedang', 'kadang salah langkah'],
  ['Sulit', 'jarang salah'],
  ['Sangat Sulit', 'hampir tak pernah salah'],
  ['Ekstrem', 'selalu langkah terbaik'],
] as const;

function CreateRoom({ game, onClose, onCreated }: { game: GameInfo; onClose: () => void; onCreated: (id: string) => void }) {
  const { me } = useSession();
  const toast = useToast();
  const [name, setName] = useState(`Room ${me?.user.Name ?? ''}`.trim());
  const [maxPlayers, setMax] = useState(game.maxPlayers);
  const [s, setS] = useState({ startCash: 1500, salary: 200, maxRounds: 0, auction: true, jackpot: false, currency: 'USD' as Currency, map: 'klasik' });
  const [chess, setChess] = useState({ clock: 0, inc: 0, games: 1 });
  const [target, setTarget] = useState(500);
  const [level, setLevel] = useState(2);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const extra = game.code === 'monopoly' ? s : game.code === 'kilat' ? { target } : game.code === 'catur' ? chess : {};
      const v = await request<RoomView>('post', 'games/rooms', { game: game.code, name, maxPlayers, settings: { ...extra, level } });
      onCreated(v.room.ID);
    } catch (err) {
      toast((err as Error).message, 'error');
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Room baru · ${game.name}`}
      footer={
        <>
          <Button variant="ghost" color="neutral" onClick={onClose}>Batal</Button>
          <Button type="submit" form="create-room" loading={busy} icon="play">Buat room</Button>
        </>
      }
    >
      <form id="create-room" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Nama room" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
        </Field>
        {game.maxPlayers > game.minPlayers && (
          <Field label="Jumlah kursi">
            <Select value={maxPlayers} onChange={(e) => setMax(Number(e.target.value))}>
              {Array.from({ length: game.maxPlayers - game.minPlayers + 1 }, (_, i) => game.minPlayers + i).map((n) => (
                <option key={n} value={n}>{n} pemain</option>
              ))}
            </Select>
          </Field>
        )}
        {game.code === 'kilat' && (
          <Field label="Target poin" hint="Pemenang babak mendapat poin kartu lawan; pertama mencapai target juara">
            <Select value={target} onChange={(e) => setTarget(Number(e.target.value))}>
              {[100, 200, 300, 500].map((n) => <option key={n} value={n}>{n} poin{n === 500 ? ' (standar)' : n === 100 ? ' (singkat)' : ''}</option>)}
            </Select>
          </Field>
        )}
        {/* ular tangga murni dadu → bot tanpa keputusan, tingkat tidak berpengaruh */}
        {game.code !== 'snakes' && (
          <Field label="Tingkat bot" hint="Berlaku untuk bot lawan dan bot yang menggantikan pemain yang diam 5 menit">
            <Select value={level} onChange={(e) => setLevel(Number(e.target.value))}>
              {BOT_LEVELS.map(([name, desc], i) => (
                <option key={name} value={i + 1}>
                  {name} — {desc}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {game.code === 'monopoly' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tema peta" hint="Efek cuaca & suasana di papan" className="sm:col-span-2">
              <Select value={s.map} onChange={(e) => setS({ ...s, map: e.target.value })}>
                {MAP_THEMES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </Select>
            </Field>
            <Field label="Mata uang" hint="Kurs tetap: $1 = Rp18.000. Semua harga ikut menyesuaikan." className="sm:col-span-2">
              <Select value={s.currency} onChange={(e) => setS({ ...s, currency: e.target.value as Currency })}>
                <option value="USD">Dolar AS ($)</option>
                <option value="IDR">Rupiah (Rp)</option>
              </Select>
            </Field>
            <Field label="Modal awal per pemain">
              <Select value={s.startCash} onChange={(e) => setS({ ...s, startCash: Number(e.target.value) })}>
                {[1000, 1500, 2000, 2500, 3000, 5000].map((n) => <option key={n} value={n}>{fmtMoney(s.currency, n)}{n === 1500 ? ' (standar)' : ''}</option>)}
              </Select>
            </Field>
            <Field label="Gaji lewat START">
              <Select value={s.salary} onChange={(e) => setS({ ...s, salary: Number(e.target.value) })}>
                {[100, 200, 300, 400].map((n) => <option key={n} value={n}>{fmtMoney(s.currency, n)}{n === 200 ? ' (standar)' : ''}</option>)}
              </Select>
            </Field>
            <Field label="Batas putaran" hint="Habis → pemenang = kekayaan terbesar">
              <Select value={s.maxRounds} onChange={(e) => setS({ ...s, maxRounds: Number(e.target.value) })}>
                {[0, 10, 15, 20, 30, 50].map((n) => <option key={n} value={n}>{n ? `${n} putaran` : 'Tanpa batas (sampai bangkrut)'}</option>)}
              </Select>
            </Field>
            <div className="flex flex-col justify-center gap-2">
              <Checkbox label="Lelang properti yang ditolak" checked={s.auction} onChange={(e) => setS({ ...s, auction: e.target.checked })} />
              <Checkbox label="Jackpot Parkir Bebas (pajak & denda)" checked={s.jackpot} onChange={(e) => setS({ ...s, jackpot: e.target.checked })} />
            </div>
          </div>
        )}
        {game.code === 'catur' && (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Jam catur" hint="Waktu habis = kalah">
              <Select value={chess.clock} onChange={(e) => setChess({ ...chess, clock: Number(e.target.value) })}>
                {[0, 1, 3, 5, 10, 15, 30].map((n) => <option key={n} value={n}>{n ? `${n} menit${n <= 2 ? ' (Bullet)' : n <= 5 ? ' (Blitz)' : n <= 15 ? ' (Rapid)' : ' (Klasik)'}` : 'Tanpa batas waktu'}</option>)}
              </Select>
            </Field>
            <Field label="Tambahan per langkah">
              <Select value={chess.inc} disabled={!chess.clock} onChange={(e) => setChess({ ...chess, inc: Number(e.target.value) })}>
                {[0, 2, 5, 10].map((n) => <option key={n} value={n}>{n ? `+${n} detik` : 'Tidak ada'}</option>)}
              </Select>
            </Field>
            <Field label="Mode turnamen" hint="Warna bergantian tiap game">
              <Select value={chess.games} onChange={(e) => setChess({ ...chess, games: Number(e.target.value) })}>
                {[1, 3, 5, 7].map((n) => <option key={n} value={n}>{n === 1 ? 'Satu game' : `Seri ${n} game (best of ${n})`}</option>)}
              </Select>
            </Field>
          </div>
        )}
        <p className="text-xs text-muted">Setelah room dibuat, bagikan kode / tautannya. Kursi kosong bisa diisi bot.</p>
      </form>
    </Modal>
  );
}
