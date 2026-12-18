// ================================================================
// dice3d.ts — Lemparan dadu realistis (three.js) di lapisan transparan di atas papan.
//   mode 3D  : kamera papan (scene.ts) disalin tiap frame → dadu berdiri & berbayang di papan itu sendiri
//   mode 2D / iso : kamera tetap yang sudutnya sama dengan papan CSS
// Lintasan dice-physics.ts (60 fps) diinterpolasi tiap frame layar → halus di layar 60/90/120 Hz.
// Dadu: kubus terpotong bola (muka berupa cakram, tepi membulat), clearcoat, mata dadu cekung (bump),
// bingkai logam pada skin tertentu (metalness map), pantulan studio, bayangan matahari + bayangan kontak.
// Mata dadu logam (rose-gold / emas) & kilap mutiara pada skin tertentu; tekstur mikro di permukaan agar pantulan
// tidak licin seperti plastik. Efek skin (kelopak, pilar cahaya, berlian, kupu-kupu) = objek 3D di dunia yang sama: skinfx3d.ts.
// ================================================================
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FACE_VALUES, FPS, throwDice } from './dice-physics';
import { createSkinFx } from './skinfx3d';

const R = 0.66; // jari-jari bola pemotong kubus sisi 1 (fisika memakai tepi bulat EDGE yang setara)
const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
type Pip = 'dot' | 'flower' | 'gem' | 'star';
interface Look {
  trim: string; // tepi bulat di sekeliling cakram
  face: string; // cakram muka
  pip: string;
  one: string;
  shape: Pip;
  metalTrim?: boolean;
  metalPip?: boolean;
  mat: THREE.MeshPhysicalMaterialParameters;
}
const LOOK: Record<string, Look> = {
  klasik: { trim: '#f7f4ec', face: '#f7f4ec', pip: '#15151a', one: '#c8102e', shape: 'dot', mat: { roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.05 } },
  sakura: { trim: '#e9b8a3', face: '#8e1442', pip: '#f6cdb6', one: '#ffc7dd', shape: 'flower', metalTrim: true, metalPip: true, mat: { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.6, sheenColor: '#ffc2dc', iridescence: 0.25 } },
  berlian: { trim: '#d4f5ff', face: '#b8eefc', pip: '#0e7490', one: '#0369a1', shape: 'gem', mat: { roughness: 0.03, transmission: 0.7, thickness: 0.9, ior: 2.2, clearcoat: 1, clearcoatRoughness: 0 } },
  kupu: { trim: '#e5e7eb', face: '#4c1d95', pip: '#fde047', one: '#f9a8d4', shape: 'star', metalTrim: true, metalPip: true, mat: { roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, iridescence: 0.8, iridescenceIOR: 1.6 } },
};

/** Kubus sisi 1 dipotong bola R: titik di luar bola ditarik ke permukaan bola. Normal dicampur muka→radial di sekitar
 *  lipatan agar tepinya tampak seperti bevel halus, bukan bergerigi. */
function diceGeometry(seg = 48) {
  const g = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const v = new THREE.Vector3();
  const f = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const l = v.length();
    const w = THREE.MathUtils.smoothstep(l, R - 0.07, R + 0.01);
    if (w === 0) continue;
    if (l > R) {
      v.multiplyScalar(R / l);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    f.fromBufferAttribute(n, i).multiplyScalar(1 - w);
    v.normalize().multiplyScalar(w).add(f).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

function pipPath(c: CanvasRenderingContext2D, shape: Pip, x: number, y: number, r: number) {
  c.beginPath();
  if (shape === 'dot') c.arc(x, y, r, 0, Math.PI * 2);
  else if (shape === 'gem') {
    c.moveTo(x, y - r * 1.15);
    c.lineTo(x + r * 0.95, y);
    c.lineTo(x, y + r * 1.15);
    c.lineTo(x - r * 0.95, y);
    c.closePath();
  } else if (shape === 'star') {
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const rr = k % 2 ? r * 0.45 : r * 1.1;
      c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
  } else {
    // bunga lima kelopak
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k * 2 * Math.PI) / 5;
      c.moveTo(x, y);
      c.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5, 0, Math.PI * 2);
    }
  }
}

function faceTextures(n: number, lk: Look) {
  const S = 512;
  const C = S / 2;
  const mk = () => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    return [cv, cv.getContext('2d')!] as const;
  };
  const [cv, c] = mk();
  const [bv, b] = mk();
  const [mv, m] = mk();
  const disc = S * 0.4; // cakram muka (muka datar kubus-bola ≈ 0,43)
  c.fillStyle = lk.trim;
  c.fillRect(0, 0, S, S);
  const fg = c.createRadialGradient(C - disc * 0.3, C - disc * 0.35, disc * 0.1, C, C, disc);
  fg.addColorStop(0, lk.face);
  fg.addColorStop(1, `#${new THREE.Color(lk.face).multiplyScalar(0.55).getHexString()}`);
  c.fillStyle = lk.face === lk.trim ? lk.face : fg;
  c.beginPath();
  c.arc(C, C, disc, 0, Math.PI * 2);
  c.fill();
  // tinggi: putih = permukaan; alur cincin & mata dadu lebih dalam
  b.fillStyle = '#fff';
  b.fillRect(0, 0, S, S);
  b.strokeStyle = '#6b6b6b';
  b.lineWidth = 9;
  b.beginPath();
  b.arc(C, C, disc + 4, 0, Math.PI * 2);
  b.stroke();
  // logam hanya di bingkai
  m.fillStyle = lk.metalTrim ? '#fff' : '#000';
  m.fillRect(0, 0, S, S);
  m.fillStyle = '#000';
  m.beginPath();
  m.arc(C, C, disc + 8, 0, Math.PI * 2);
  m.fill();
  const step = disc * 0.5;
  const r = n === 1 ? disc * 0.3 : disc * 0.15;
  for (const [px, py] of PIPS[n]) {
    const x = C + px * step;
    const y = C + py * step;
    c.fillStyle = n === 1 ? lk.one : lk.pip;
    pipPath(c, lk.shape, x, y, r);
    c.fill();
    // bayangan tepi atas di dalam lubang
    c.save();
    pipPath(c, lk.shape, x, y, r);
    c.clip();
    const sh = c.createLinearGradient(x, y - r, x, y + r);
    sh.addColorStop(0, 'rgba(0,0,0,.45)');
    sh.addColorStop(0.45, 'rgba(0,0,0,0)');
    c.fillStyle = sh;
    c.fillRect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4);
    c.restore();
    const d = b.createRadialGradient(x, y, 0, x, y, r * 1.15);
    d.addColorStop(0, '#1e1e1e');
    d.addColorStop(0.7, '#4a4a4a');
    d.addColorStop(1, '#ffffff');
    b.fillStyle = d;
    pipPath(b, lk.shape, x, y, r * 1.08);
    b.fill();
    if (lk.metalPip) {
      m.fillStyle = '#fff';
      pipPath(m, lk.shape, x, y, r);
      m.fill();
    }
  }
  // sakura: motif bunga samar di cakram (timbul tipis)
  if (lk.shape === 'flower')
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      const x = C + Math.cos(a) * disc * 0.78;
      const y = C + Math.sin(a) * disc * 0.78;
      if (n !== 1 && PIPS[n].some(([px, py]) => Math.hypot(C + px * disc * 0.5 - x, C + py * disc * 0.5 - y) < disc * 0.25)) continue;
      c.fillStyle = 'rgba(255,214,232,.16)';
      pipPath(c, 'flower', x, y, disc * 0.11);
      c.fill();
      b.fillStyle = 'rgba(255,255,255,.0)';
      b.strokeStyle = '#d8d8d8';
      b.lineWidth = 2;
      pipPath(b, 'flower', x, y, disc * 0.11);
      b.stroke();
    }
  const tex = (x: HTMLCanvasElement, color = false) => {
    const t = new THREE.CanvasTexture(x);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { map: tex(cv, true), bump: tex(bv), metal: tex(mv) };
}

/** Tekstur mikro kekasaran: bintik halus + goresan tipis, nilai 0,75–1 (dikalikan roughness material). */
function microTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 200 + Math.random() * 55;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  c.strokeStyle = 'rgba(255,255,255,.35)';
  for (let k = 0; k < 40; k++) {
    c.beginPath();
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    c.moveTo(x, y);
    c.lineTo(x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 60);
    c.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Bayangan kontak lembut di bawah dadu (gelap saat menempel, memudar saat melayang). */
function blobTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const c = cv.getContext('2d')!;
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,.75)');
  g.addColorStop(0.45, 'rgba(0,0,0,.35)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}

export type DiceView = '3d' | '2d' | 'iso';
const BOARD_TOP = 0.201; // permukaan papan di scene.ts
const DIE = 1.2; // sisi dadu dalam satuan papan 3D (petak = 1): dadu besar seperti dilihat dari dekat

/** Lempar dadu di kanvas; `onHit` per benturan (bunyi), `onDone` saat diam. Melempar galat bila WebGL tidak tersedia.
 *  `boardCam` (mode 3D) = kamera papan, disalin tiap frame. */
export function playDice(canvas: HTMLCanvasElement, dice: [number, number], skin: string, view: DiceView, boardCam: (() => THREE.Camera | undefined) | null, onHit: (v: number) => void, onDone: () => void) {
  const W = canvas.clientWidth || 1;
  const H = canvas.clientHeight || 1;
  const aspect = W / H;
  const mobile = Math.min(W, H) < 500;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 2 : 2.5));
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  // dunia dadu (satuan sisi dadu = 1): di mode 3D diskalakan ke papan
  const world = new THREE.Group();
  const on3d = view === '3d' && !!boardCam;
  const camera = new THREE.PerspectiveCamera(32, aspect, 0.1, 200);
  let halfW = 3.2;
  let halfD = 3.2;
  if (on3d) {
    world.scale.setScalar(DIE);
    world.position.y = BOARD_TOP;
  } else if (view === 'iso') {
    // papan CSS: rotateX(56deg) rotateZ(-45deg) → kamera ±34° di atas lantai, serong 45°
    camera.fov = 20;
    const e = THREE.MathUtils.degToRad(34);
    camera.position.set(Math.SQRT1_2 * Math.cos(e) * 20, Math.sin(e) * 20, Math.SQRT1_2 * Math.cos(e) * 20);
    halfW = halfD = 2.6;
  } else {
    // ±60° di atas lantai: sisi dadu terlihat, dadu besar
    camera.position.set(0, 9.5, 5.5);
    halfD = 2.4;
    halfW = Math.max(2.2, Math.min(5, 2.4 * aspect));
  }
  if (!on3d) {
    camera.updateProjectionMatrix();
    camera.lookAt(0, 0, 0);
  }
  scene.add(world);

  // cahaya searah matahari papan 3D agar bayangan dadu sejajar bayangan pion
  const sun = new THREE.DirectionalLight(0xfff4e6, 3);
  sun.position.set(6, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 2, far: 40 });
  const rim = new THREE.DirectionalLight(0xdbeafe, 0.8);
  rim.position.set(-8, 6, -6);
  scene.add(sun, rim, new THREE.HemisphereLight(0xffffff, 0x3f2a14, 0.35));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.28 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = on3d ? BOARD_TOP + 0.001 : 0.001;
  ground.receiveShadow = true;
  scene.add(ground);

  const lk = LOOK[skin] ?? LOOK.klasik;
  const textures = FACE_VALUES.map((n) => faceTextures(n, lk));
  const micro = microTexture();
  const mats = textures.map(({ map, bump, metal }) => new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 2.5, metalnessMap: metal, metalness: lk.metalTrim || lk.metalPip ? 1 : 0, roughnessMap: micro, ...lk.mat }));
  const geo = diceGeometry();
  const blobTex = blobTexture();
  const blobGeo = new THREE.PlaneGeometry(1.7, 1.7);
  const th = throwDice(dice, (Math.random() * 2 ** 32) >>> 0, halfW, halfD);
  const dies = th.fix.map((f) => {
    const body = new THREE.Group();
    const mesh = new THREE.Mesh(geo, mats);
    mesh.castShadow = true;
    mesh.quaternion.set(...f);
    body.add(mesh);
    const blob = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2;
    world.add(body, blob);
    return { body, blob };
  });

  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const frames = th.frames[0].length / 7;
  const pose = (t: number) => {
    const f = Math.min(frames - 1, t * FPS);
    const i = Math.floor(f);
    const j = Math.min(frames - 1, i + 1);
    const a = f - i;
    dies.forEach(({ body, blob }, k) => {
      const F = th.frames[k];
      const o = i * 7;
      const p = j * 7;
      body.position.set(F[o] + (F[p] - F[o]) * a, F[o + 1] + (F[p + 1] - F[o + 1]) * a, F[o + 2] + (F[p + 2] - F[o + 2]) * a);
      qa.set(F[o + 3], F[o + 4], F[o + 5], F[o + 6]);
      qb.set(F[p + 3], F[p + 4], F[p + 5], F[p + 6]);
      body.quaternion.slerpQuaternions(qa, qb, a);
      const lift = Math.max(0, body.position.y - 0.5);
      blob.position.set(body.position.x, 0.002, body.position.z);
      blob.scale.setScalar(1 + lift * 0.5);
      (blob.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - lift * 0.8);
    });
  };

  const end = (frames - 1) / FPS;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fx = reduce ? null : createSkinFx(world, skin, { halfW: on3d ? 4.6 : halfW, halfD: on3d ? 4.6 : halfD, mobile, pxH: H * renderer.getPixelRatio() });
  // efek "mendarat" (percikan berlian) berjalan ±1,8 dtk setelah dadu diam
  const total = Math.max(end + (fx && (skin === 'berlian' || skin === 'kupu') ? 1.8 : 0), fx?.duration ?? 0);
  const lowest = () => dies.reduce((a, b) => (b.body.position.y < a.body.position.y ? b : a)).body.position;
  let raf = 0;
  let t0 = 0;
  let nextHit = 0;
  let landed = false;
  let last = 0;
  const tick = (now: number) => {
    t0 ||= now;
    const t = reduce ? end : (now - t0) / 1000;
    const dt = Math.min(0.05, t - last);
    last = t;
    pose(t);
    while (nextHit < th.hits.length && th.hits[nextHit].t <= t) {
      const v = th.hits[nextHit++].v;
      onHit(v);
      fx?.hit(lowest().clone(), v);
    }
    const bc = on3d ? boardCam!() : undefined;
    if (bc) camera.copy(bc as THREE.PerspectiveCamera);
    if (!landed && t >= end) {
      landed = true;
      fx?.land(dies.map(({ body }) => body.position.clone()));
      onDone();
    }
    fx?.update(t, dt, camera);
    renderer.render(scene, camera);
    // mode 3D tetap digambar setelah diam: kamera papan bisa diputar pemain
    if (t < total || on3d) raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return {
    dispose() {
      cancelAnimationFrame(raf);
      fx?.dispose();
      micro.dispose();
      geo.dispose();
      blobGeo.dispose();
      blobTex.dispose();
      dies.forEach(({ blob }) => (blob.material as THREE.Material).dispose());
      mats.forEach((m) => m.dispose());
      textures.forEach(({ map, bump, metal }) => {
        map.dispose();
        bump.dispose();
        metal.dispose();
      });
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();
      scene.environment?.dispose();
      renderer.dispose();
    },
  };
}
