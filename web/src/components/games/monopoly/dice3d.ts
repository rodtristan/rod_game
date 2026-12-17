// ================================================================
// dice3d.ts — Lemparan dadu realistis (three.js) di lapisan transparan di atas papan, semua mode tampilan.
// Lintasan dari dice-physics.ts (60 fps) diinterpolasi tiap frame layar (lerp + slerp) → halus di layar 60/90/120 Hz.
// Dadu: kubus bertepi bulat, lapisan clearcoat mengilap, mata dadu cekung (bump map), pantulan studio, bayangan lembut.
// ================================================================
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EDGE, FACE_VALUES, FPS, throwDice } from './dice-physics';

// letak mata dadu pada kisi 3×3 (kolom, baris)
const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
};
const LOOK: Record<string, { base: string; pip: string; one: string; mat: THREE.MeshPhysicalMaterialParameters }> = {
  klasik: { base: '#f8f6f1', pip: '#16161a', one: '#c8102e', mat: { roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 } },
  sakura: { base: '#ffd5e8', pip: '#9d174d', one: '#be185d', mat: { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 1, sheenColor: '#ffffff', sheenRoughness: 0.4 } },
  berlian: { base: '#c9f7ff', pip: '#0e7490', one: '#0369a1', mat: { roughness: 0.04, metalness: 0, transmission: 0.75, thickness: 0.8, ior: 2.2, clearcoat: 1, clearcoatRoughness: 0 } },
  kupu: { base: '#f8c8ee', pip: '#ffffff', one: '#fde047', mat: { roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05, iridescence: 1, iridescenceIOR: 1.5 } },
};

function faceTextures(n: number, look: (typeof LOOK)[string]) {
  const S = 256;
  const mk = () => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    return [cv, cv.getContext('2d')!] as const;
  };
  const [cv, c] = mk();
  const [bv, b] = mk();
  c.fillStyle = look.base;
  c.fillRect(0, 0, S, S);
  b.fillStyle = '#fff';
  b.fillRect(0, 0, S, S);
  const r = n === 1 ? 34 : 23;
  for (const [px, py] of PIPS[n]) {
    const x = 58 + px * 70;
    const y = 58 + py * 70;
    // warna: mata dadu dengan sedikit gradasi (cat di lubang cekung)
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    const col = n === 1 ? look.one : look.pip;
    g.addColorStop(0, col);
    g.addColorStop(0.8, col);
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    // kedalaman: putih = permukaan, gelap = dasar lubang (cekung membulat)
    const d = b.createRadialGradient(x, y, 0, x, y, r + 2);
    d.addColorStop(0, '#202020');
    d.addColorStop(0.75, '#5a5a5a');
    d.addColorStop(1, '#fff');
    b.fillStyle = d;
    b.beginPath();
    b.arc(x, y, r + 2, 0, Math.PI * 2);
    b.fill();
  }
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const bump = new THREE.CanvasTexture(bv);
  return { map, bump };
}

/** Lempar dadu di kanvas; `onHit` per benturan (bunyi), `onDone` saat diam. Melempar galat bila WebGL tidak tersedia. */
export function playDice(canvas: HTMLCanvasElement, dice: [number, number], skin: string, onHit: (v: number) => void, onDone: () => void) {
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
  scene.environmentIntensity = 0.9;

  const camera = new THREE.PerspectiveCamera(32, aspect, 0.1, 100);
  // layar tegak: arena dipersempit agar dadu tetap besar
  const halfW = Math.max(2.2, Math.min(5.5, 4.5 * (aspect / 1.6)));
  const dist = aspect < 1 ? 1.15 : 1;
  camera.position.set(0, 12.5 * dist, 7.5 * dist);
  camera.lookAt(0, 0, 0.3);

  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(3, 10, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0005;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x334155, 0.6));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.38 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const look = LOOK[skin] ?? LOOK.klasik;
  const textures = FACE_VALUES.map((n) => faceTextures(n, look));
  const mats = textures.map(({ map, bump }) => new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 2, ...look.mat }));
  const geo = new RoundedBoxGeometry(1, 1, 1, 6, EDGE);
  const th = throwDice(dice, (Math.random() * 2 ** 32) >>> 0, halfW);
  const bodies = th.fix.map((f) => {
    const body = new THREE.Group();
    const mesh = new THREE.Mesh(geo, mats);
    mesh.castShadow = true;
    mesh.quaternion.set(...f);
    body.add(mesh);
    scene.add(body);
    return body;
  });

  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const frames = th.frames[0].length / 7;
  const pose = (t: number) => {
    const f = Math.min(frames - 1, t * FPS);
    const i = Math.floor(f);
    const j = Math.min(frames - 1, i + 1);
    const a = f - i;
    bodies.forEach((b, k) => {
      const F = th.frames[k];
      const o = i * 7;
      const p = j * 7;
      b.position.set(F[o] + (F[p] - F[o]) * a, F[o + 1] + (F[p + 1] - F[o + 1]) * a, F[o + 2] + (F[p + 2] - F[o + 2]) * a);
      qa.set(F[o + 3], F[o + 4], F[o + 5], F[o + 6]);
      qb.set(F[p + 3], F[p + 4], F[p + 5], F[p + 6]);
      b.quaternion.slerpQuaternions(qa, qb, a);
    });
  };

  const end = (frames - 1) / FPS;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0;
  let t0 = 0;
  let nextHit = 0;
  const tick = (now: number) => {
    t0 ||= now;
    const t = reduce ? end : (now - t0) / 1000;
    while (nextHit < th.hits.length && th.hits[nextHit].t <= t) onHit(th.hits[nextHit++].v);
    pose(t);
    renderer.render(scene, camera);
    if (t >= end) onDone();
    else raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return {
    dispose() {
      cancelAnimationFrame(raf);
      geo.dispose();
      mats.forEach((m) => m.dispose());
      textures.forEach(({ map, bump }) => {
        map.dispose();
        bump.dispose();
      });
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();
      scene.environment?.dispose();
      renderer.dispose();
    },
  };
}
