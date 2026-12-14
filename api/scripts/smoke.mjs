// Uji asap API yang sedang berjalan: node scripts/smoke.mjs [baseUrl]  — login admin, main Juragan vs bot lewat long-poll.
const B = process.argv[2] || 'http://localhost:4000/api/v1';
let cookie = '';
async function call(method, path, body) {
  const r = await fetch(B + path, { method, headers: { 'x-requested-with': 'smoke', ...(body ? { 'content-type': 'application/json' } : {}), cookie }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie');
  if (sc) cookie = sc.split(';')[0];
  const j = await r.json();
  if (!j.success) throw new Error(`${method} ${path} → ${r.status} ${j.message}`);
  return j.data;
}
await call('POST', '/auth/login', { username: process.env.U || 'admin', password: process.env.P || 'admin12345' });
const me = await call('GET', '/auth/me');
console.log('login:', me.user.Name, me.roles, 'menu:', me.menuNames.length);
let { room } = await call('POST', '/games/rooms', { game: 'monopoly', name: 'Smoke' });
await call('POST', `/games/rooms/${room.ID}/bot`);
let v = await call('POST', `/games/rooms/${room.ID}/start`);
for (let i = 0; i < 25; i++) {
  const s = v.state;
  if (v.room.Status === 'FINISHED') break;
  const mine = (s.phase === 'auction' ? s.auction.turn : s.phase === 'trade' ? s.trade.to : s.phase === 'debt' ? s.debt.seat : s.turn) === v.me;
  if (mine) {
    const a = s.phase === 'buy' ? 'buy' : s.phase === 'auction' ? 'pass' : s.phase === 'debt' ? 'bankrupt' : s.phase === 'trade' ? 'reject' : !s.rolled || s.again ? 'roll' : 'end';
    v = await call('POST', `/games/rooms/${room.ID}/action`, { type: a });
    console.log(`saya: ${a.padEnd(6)} → ${v.state.log.at(-1).t}`);
  } else {
    const t0 = Date.now();
    v = await call('GET', `/games/rooms/${room.ID}?v=${v.room.Version}&wait=1`);
    console.log(`bot (${Date.now() - t0} ms long-poll) → ${v.state.log.at(-1).t}`);
  }
}
console.log('stats:', JSON.stringify(await call('GET', '/games/stats')).slice(0, 160));
await call('POST', `/games/rooms/${room.ID}/resign`);
console.log('selesai, room status:', (await call('GET', `/games/rooms/${room.ID}`)).room.Status);
