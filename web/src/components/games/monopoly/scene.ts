// ================================================================
// scene.ts — Papan 3D Juragan Nusantara (three.js, tanpa React): papan bertekstur kanvas, pion 3D per pemain,
// rumah / hotel, penanda pemilik & gadai, dua dadu 3D yang berguling, kamera orbit, klik petak.
// ================================================================
//   const scene = new BoardScene(el, board, groups, onTileClick);  scene.update(state);  scene.dispose();
// Koordinat papan: 12×12 unit, pusat (0,0); petak sudut 1,5, petak biasa 1 (lebar) × 1,5 (dalam).
// Petak 0 (START) kanan-bawah, berjalan berlawanan jarum jam dilihat dari atas: bawah → kiri → atas → kanan.
// ================================================================
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface Tile {
  i: number;
  type: string;
  name: string;
  group?: string;
  price?: number;
  rent?: number[];
  house?: number;
  tax?: number;
}
export interface SceneState {
  players: { name: string; color: string; pos: number; inJail: boolean; out: boolean; moveSeq: number; direct: boolean }[];
  props: Record<number, { owner: number | null; houses: number; mortgaged: boolean }>;
  dice: [number, number];
  rollSeq: number;
  turn: number;
}

const HALF = 6;
const TEX = 2048;
const S = TEX / 12; // piksel per unit

/** Sisi petak: 0 bawah, 1 kiri, 2 atas, 3 kanan. */
export const sideOf = (i: number) => Math.floor(i / 10) % 4;

/** Pusat petak i di bidang papan (x, z). */
export function tileCenter(i: number): [number, number] {
  const k = i % 10;
  const c = HALF - 0.75;
  if (k === 0) return [[c, c], [-c, c], [-c, -c], [c, -c]][sideOf(i)] as [number, number];
  const along = 4 - (k - 1); // 4 … -4
  switch (sideOf(i)) {
    case 0:
      return [along, c];
    case 1:
      return [-c, along];
    case 2:
      return [-along, -c];
    default:
      return [c, -along];
  }
}

/** Petak di titik (x, z) papan; -1 = tengah papan. */
export function tileAt(x: number, z: number): number {
  const c = HALF - 1.5;
  const inRing = Math.abs(x) > c || Math.abs(z) > c;
  if (!inRing || Math.abs(x) > HALF || Math.abs(z) > HALF) return -1;
  if (z > c) return x > c ? 0 : x < -c ? 10 : Math.min(9, Math.max(1, Math.round(4 - x) + 1));
  if (z < -c) return x < -c ? 20 : x > c ? 30 : Math.min(29, Math.max(21, Math.round(x + 4) + 21));
  if (x < -c) return Math.min(19, Math.max(11, Math.round(4 - z) + 11));
  return Math.min(39, Math.max(31, Math.round(z + 4) + 31));
}

/** Arah ke tengah papan untuk sisi petak (x, z). */
const INWARD: [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export const ICON: Record<string, string> = { chance: '❓', community: '🎁', tax: '💸', parking: '🅿️', gotojail: '👮', jail: '🔒', go: '🏁' };
export const STATION_ICON = ['🚢', '✈️', '🚆', '🚌'];
export const UTILITY_ICON: Record<number, string> = { 12: '⚡', 28: '💧' };

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

/** Tekstur atas papan digambar di kanvas 2048² (sekali). */
function boardTexture(board: Tile[], groups: Record<string, string>, fmt: (v: number) => string): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = TEX;
  const ctx = cv.getContext('2d')!;
  // dasar
  const bg = ctx.createRadialGradient(TEX / 2, TEX / 2, 100, TEX / 2, TEX / 2, TEX * 0.7);
  bg.addColorStop(0, '#f0fdf4');
  bg.addColorStop(1, '#bbf7d0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, TEX, TEX);
  // tengah: batik sederhana + judul
  ctx.save();
  ctx.translate(TEX / 2, TEX / 2);
  ctx.globalAlpha = 0.12;
  for (let r = 0; r < 9; r++) {
    for (let k = 0; k < 12; k++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.ellipse(r * 70 + 40, 0, 30, 12, 0, 0, Math.PI * 2);
      ctx.fillStyle = r % 2 ? '#047857' : '#b45309';
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = '#065f46';
  ctx.font = 'bold 120px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('JURAGAN', 0, -30);
  ctx.fillStyle = '#b45309';
  ctx.fillText('NUSANTARA', 0, 100);
  ctx.font = '44px system-ui, sans-serif';
  ctx.fillStyle = '#047857';
  ctx.fillText('jual · beli · bangun · kuasai', 0, 170);
  // tempat kartu
  for (const [dx, dy, label, col] of [
    [-330, -420, 'PELUANG', '#f97316'],
    [330, 420, 'DANA UMUM', '#2563eb'],
  ] as const) {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.strokeStyle = col;
    ctx.lineWidth = 8;
    ctx.setLineDash([24, 16]);
    ctx.strokeRect(-150, -100, 300, 200);
    ctx.setLineDash([]);
    ctx.fillStyle = col;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(label, 0, 14);
    ctx.restore();
  }
  ctx.restore();

  for (const t of board) {
    const [x, z] = tileCenter(t.i);
    const corner = t.i % 10 === 0;
    const w = (corner ? 1.5 : 1) * S;
    const h = 1.5 * S;
    ctx.save();
    ctx.translate((x + HALF) * S, (z + HALF) * S);
    ctx.rotate((sideOf(t.i) * Math.PI) / 2);
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 3;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1c1917';
    if (t.type === 'property') {
      ctx.fillStyle = groups[t.group!] ?? '#888';
      ctx.fillRect(-w / 2, -h / 2, w, h * 0.24);
      ctx.strokeRect(-w / 2, -h / 2, w, h * 0.24);
    }
    if (corner) {
      ctx.rotate(Math.PI / 4);
      ctx.font = '90px system-ui, sans-serif';
      ctx.fillText(ICON[t.type] ?? '', 0, 10);
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillStyle = '#14532d';
      const label = t.type === 'go' ? 'START ➜' : t.type === 'jail' ? 'PENJARA' : t.type === 'parking' ? 'PARKIR BEBAS' : 'MASUK PENJARA';
      ctx.fillText(label, 0, 60);
      if (t.type === 'go') {
        ctx.font = '22px system-ui, sans-serif';
        ctx.fillText('terima gaji', 0, 90);
      }
    } else {
      const top = t.type === 'property' ? -h / 2 + h * 0.24 + 34 : -h / 2 + 40;
      ctx.font = 'bold 25px system-ui, sans-serif';
      ctx.fillStyle = '#1c1917';
      wrap(ctx, t.name.toUpperCase(), w - 14).forEach((line, k) => ctx.fillText(line, 0, top + k * 28));
      const icon = t.type === 'station' ? STATION_ICON[(t.i - 5) / 10] : t.type === 'utility' ? UTILITY_ICON[t.i] : ICON[t.type];
      if (icon) {
        ctx.font = '64px system-ui, sans-serif';
        ctx.fillText(icon, 0, h * 0.18 + 10);
      }
      const price = t.price ?? t.tax;
      if (price) {
        ctx.font = 'bold 24px system-ui, sans-serif';
        ctx.fillStyle = t.type === 'tax' ? '#b91c1c' : '#14532d';
        ctx.fillText(fmt(price), 0, h / 2 - 16);
      }
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function diceMaterials(): THREE.MeshStandardMaterial[] {
  const PIPS: Record<number, [number, number][]> = {
    1: [[1, 1]],
    2: [[0, 0], [2, 2]],
    3: [[0, 0], [1, 1], [2, 2]],
    4: [[0, 0], [2, 0], [0, 2], [2, 2]],
    5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
    6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
  };
  // urutan muka BoxGeometry: +x, -x, +y, -y, +z, -z
  return [3, 4, 1, 6, 2, 5].map((n) => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#fafaf9';
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = n === 1 ? '#dc2626' : '#111827';
    for (const [px, py] of PIPS[n]) {
      c.beginPath();
      c.arc(28 + px * 36, 28 + py * 36, n === 1 ? 17 : 12, 0, Math.PI * 2);
      c.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 });
  });
}

/** Orientasi dadu dengan muka v di atas. */
function faceUp(v: number, yaw: number): THREE.Quaternion {
  const e = new THREE.Euler();
  if (v === 6) e.set(Math.PI, 0, 0);
  else if (v === 2) e.set(-Math.PI / 2, 0, 0);
  else if (v === 5) e.set(Math.PI / 2, 0, 0);
  else if (v === 3) e.set(0, 0, Math.PI / 2);
  else if (v === 4) e.set(0, 0, -Math.PI / 2);
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromEuler(e));
}

function tokenMesh(index: number, color: string): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({ color, metalness: 0.85, roughness: 0.22, clearcoat: 0.4, clearcoatRoughness: 0.2 });
  const add = (geo: THREE.BufferGeometry, y: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  };
  add(new THREE.CylinderGeometry(0.2, 0.24, 0.08, 24), 0.04); // alas
  switch (index % 6) {
    case 0: // bidak
      add(new THREE.ConeGeometry(0.15, 0.36, 24), 0.26);
      add(new THREE.SphereGeometry(0.11, 24, 16), 0.48);
      break;
    case 1: // topi
      add(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 24), 0.1);
      add(new THREE.CylinderGeometry(0.13, 0.14, 0.32, 24), 0.28);
      break;
    case 2: // mobil
      add(new THREE.BoxGeometry(0.42, 0.13, 0.24), 0.16);
      add(new THREE.BoxGeometry(0.22, 0.12, 0.2), 0.28);
      break;
    case 3: // berlian
      add(new THREE.OctahedronGeometry(0.2), 0.32);
      break;
    case 4: // cincin
      add(new THREE.TorusGeometry(0.15, 0.05, 12, 32), 0.28);
      break;
    default: // bola
      add(new THREE.DodecahedronGeometry(0.17), 0.3);
  }
  return g;
}

interface TokenAnim {
  obj: THREE.Group;
  path: THREE.Vector3[];
  t: number;
  seq: number;
}

export class BoardScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private top: THREE.Mesh;
  private tokens: TokenAnim[] = [];
  private shownPos: number[] = [];
  private buildings = new Map<number, THREE.Group>();
  private markers = new Map<number, THREE.Mesh>();
  private dice: THREE.Mesh[] = [];
  private diceAnim: { t: number; from: THREE.Quaternion[]; to: THREE.Quaternion[]; fromPos: THREE.Vector3[]; toPos: THREE.Vector3[] } | null = null;
  private rollSeq = -1;
  private ro: ResizeObserver;
  private timer = new THREE.Timer();
  private follow: number | null = null;
  private disposed = false;
  /** Render hanya saat ada perubahan (hemat GPU/baterai): true = render frame berikutnya. */
  private dirty = true;
  private growing = new Set<THREE.Group>();

  constructor(
    private el: HTMLElement,
    private board: Tile[],
    groups: Record<string, string>,
    private onTile: (i: number) => void,
    fmt: (v: number) => string,
  ) {
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoft sudah dihapus three; kelembutan lewat shadow.radius
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    // pantulan studio (tanpa file HDR): pion logam, dadu & papan mengilap terlihat nyata
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environmentIntensity = 0.5;
    el.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.touchAction = 'none';

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    this.camera.position.set(0, 13, 12);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI / 2.25;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 30;
    this.controls.target.set(0, 0, 0.6);
    this.controls.addEventListener('change', () => (this.dirty = true));

    // cahaya
    this.scene.add(new THREE.HemisphereLight(0xfff7ed, 0x1e293b, 0.3));
    const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
    sun.position.set(6, 14, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -8.5, right: 8.5, top: 8.5, bottom: -8.5, near: 4, far: 40 });
    this.scene.add(sun);

    // meja + papan
    const table = new THREE.Mesh(new THREE.CircleGeometry(22, 64), new THREE.MeshStandardMaterial({ color: 0x1f3b2c, roughness: 1, envMapIntensity: 0.3 }));
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.21;
    table.receiveShadow = true;
    this.scene.add(table);
    const base = new THREE.Mesh(new RoundedBoxGeometry(12.6, 0.4, 12.6, 4, 0.12), new THREE.MeshPhysicalMaterial({ color: 0x6b3a16, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 }));
    base.castShadow = base.receiveShadow = true;
    this.scene.add(base);
    this.top = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshPhysicalMaterial({ map: boardTexture(board, groups, fmt), roughness: 0.7, clearcoat: 0.15, clearcoatRoughness: 0.4 }));
    this.top.rotation.x = -Math.PI / 2;
    this.top.position.y = 0.201;
    this.top.receiveShadow = true;
    this.scene.add(this.top);

    // dadu
    const mats = diceMaterials();
    const geo = new RoundedBoxGeometry(0.55, 0.55, 0.55, 4, 0.07);
    for (let k = 0; k < 2; k++) {
      const d = new THREE.Mesh(geo, mats);
      d.castShadow = true;
      d.position.set(k ? 0.5 : -0.5, 0.48, 1.2);
      this.dice.push(d);
      this.scene.add(d);
    }

    // klik petak (bukan seret kamera)
    let down: [number, number] | null = null;
    const ray = new THREE.Raycaster();
    this.renderer.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
    this.renderer.domElement.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
      const r = this.renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
      const hit = ray.intersectObject(this.top)[0];
      if (hit) {
        const i = tileAt(hit.point.x, hit.point.z);
        if (i >= 0) this.onTile(i);
      }
    });

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    this.resize();
    this.renderer.setAnimationLoop((time) => this.tick(time));
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.el;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // layar tegak (HP): mundurkan kamera agar seluruh papan terlihat
    this.camera.fov = w / h < 1 ? 60 : 45;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  /** Titik berdiri pion pemain `p` di petak i (dibuat menyebar agar tidak bertumpuk). */
  private spot(i: number, p: number, jailed: boolean): THREE.Vector3 {
    const [x, z] = tileCenter(i);
    const ox = ((p % 3) - 1) * 0.3;
    const oz = (Math.floor(p / 3) - 0.5) * 0.35;
    if (i === 10 && jailed) return new THREE.Vector3(x + 0.25 + ox * 0.6, 0.2, z - 0.25 + oz * 0.6);
    if (i === 10) return new THREE.Vector3(x - 0.5 + oz * 0.4, 0.2, z + ox);
    return new THREE.Vector3(x + ox, 0.2, z + oz);
  }

  setFollow(seat: number | null) {
    this.follow = seat;
    this.dirty = true;
    if (seat === null) this.controls.target.set(0, 0, 0.6);
  }

  resetView(top = false) {
    this.follow = null;
    this.controls.target.set(0, 0, top ? 0 : 0.6);
    this.camera.position.set(0, top ? 19 : 13, top ? 0.01 : 12);
    this.dirty = true;
  }

  update(s: SceneState) {
    this.dirty = true;
    // pion
    s.players.forEach((p, idx) => {
      let tk = this.tokens[idx];
      if (!tk) {
        const obj = tokenMesh(idx, p.color);
        obj.position.copy(this.spot(p.pos, idx, p.inJail));
        this.scene.add(obj);
        tk = this.tokens[idx] = { obj, path: [], t: 0, seq: p.moveSeq };
        this.shownPos[idx] = p.pos;
      }
      tk.obj.visible = !p.out;
      if (p.moveSeq !== tk.seq) {
        tk.seq = p.moveSeq;
        const from = this.shownPos[idx];
        const path: THREE.Vector3[] = [];
        if (p.direct || from === p.pos) path.push(this.spot(p.pos, idx, p.inJail));
        else for (let i = from; i !== p.pos; ) path.push(this.spot((i = (i + 1) % 40), idx, p.inJail && i === p.pos));
        tk.path.push(...path);
        this.shownPos[idx] = p.pos;
      } else if (!tk.path.length) {
        // status penjara berubah tanpa pindah petak (bayar / keluar)
        const want = this.spot(p.pos, idx, p.inJail);
        if (want.distanceTo(tk.obj.position) > 0.01) tk.path.push(want);
      }
    });

    // bangunan & penanda pemilik
    for (const [k, pr] of Object.entries(s.props)) {
      const i = Number(k);
      const key = pr.houses;
      const old = this.buildings.get(i);
      if ((old?.userData.houses ?? 0) !== key) {
        if (old) this.scene.remove(old);
        if (key > 0) this.buildings.set(i, this.makeBuildings(i, key));
        else this.buildings.delete(i);
      }
      const color = pr.owner === null ? null : (s.players[pr.owner]?.color ?? null);
      const mk = this.markers.get(i);
      const sig = `${color}|${pr.mortgaged}`;
      if (mk?.userData.sig !== sig) {
        if (mk) this.scene.remove(mk);
        if (color) this.markers.set(i, this.makeMarker(i, color, pr.mortgaged, sig));
        else this.markers.delete(i);
      }
    }

    // dadu
    if (this.rollSeq === -1) {
      this.rollSeq = s.rollSeq;
      this.dice.forEach((d, k) => d.quaternion.copy(faceUp(s.dice[k], 0.3 + k)));
    } else if (s.rollSeq !== this.rollSeq) {
      this.rollSeq = s.rollSeq;
      const rand = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
      const center = new THREE.Vector3(0, 0.48, 1.2);
      this.diceAnim = {
        t: 0,
        from: this.dice.map(rand),
        to: s.dice.map((v, k) => faceUp(v, Math.random() * Math.PI * 2 + k)),
        fromPos: this.dice.map((_, k) => new THREE.Vector3(k ? 3 : -3, 3.5, 4)),
        toPos: this.dice.map((_, k) => center.clone().add(new THREE.Vector3(k ? 0.45 + Math.random() * 0.3 : -0.45 - Math.random() * 0.3, 0, Math.random() * 0.6 - 0.3))),
      };
    }
  }

  private makeBuildings(i: number, houses: number): THREE.Group {
    const g = new THREE.Group();
    g.userData.houses = houses;
    const [x, z] = tileCenter(i);
    const [ix, iz] = INWARD[sideOf(i)];
    const px = -iz;
    const pz = ix; // tegak lurus arah ke dalam (sepanjang lebar petak)
    g.position.set(x + ix * 0.5, 0.2, z + iz * 0.5); // pita warna di sisi dalam
    if (houses === 5) {
      const hotel = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.32, 0.3, 2, 0.03), new THREE.MeshPhysicalMaterial({ color: 0xdc2626, roughness: 0.35, clearcoat: 0.6 }));
      hotel.position.set(0, 0.16, 0);
      hotel.rotation.y = ix ? Math.PI / 2 : 0;
      hotel.castShadow = true;
      g.add(hotel);
    } else
      for (let k = 0; k < houses; k++) {
        const off = (k - (houses - 1) / 2) * 0.22;
        const body = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.14, 0.16, 2, 0.015), new THREE.MeshPhysicalMaterial({ color: 0x16a34a, roughness: 0.4, clearcoat: 0.5 }));
        body.position.set(px * off, 0.07, pz * off);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 4), new THREE.MeshPhysicalMaterial({ color: 0x14532d, roughness: 0.4, clearcoat: 0.5 }));
        roof.position.set(px * off, 0.2, pz * off);
        roof.rotation.y = Math.PI / 4;
        body.castShadow = roof.castShadow = true;
        g.add(body, roof);
      }
    g.scale.setScalar(0.01);
    g.userData.grow = 0;
    this.growing.add(g);
    this.scene.add(g);
    return g;
  }

  private makeMarker(i: number, color: string, mortgaged: boolean, sig: string): THREE.Mesh {
    const [x, z] = tileCenter(i);
    const [ix, iz] = INWARD[sideOf(i)];
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(ix ? 0.12 : 0.8, 0.04, ix ? 0.8 : 0.12),
      new THREE.MeshStandardMaterial({ color: mortgaged ? 0x52525b : color, emissive: mortgaged ? 0x000000 : color, emissiveIntensity: 0.25 }),
    );
    // di tepi luar petak
    m.position.set(x - ix * 0.68, 0.22, z - iz * 0.68);
    m.userData.sig = sig;
    this.scene.add(m);
    return m;
  }

  private tick(time: number) {
    if (this.disposed) return;
    this.timer.update(time);
    const dt = Math.min(0.05, this.timer.getDelta());
    let moving = false;
    // pion: lompat petak demi petak (gerak mendatar dihaluskan, mendarat sedikit mengempis)
    for (const tk of this.tokens) {
      if (!tk?.path.length) continue;
      moving = true;
      const target = tk.path[0];
      tk.t = Math.min(1, tk.t + dt * (tk.path.length > 6 ? 9 : 6));
      const from = tk.obj.userData.from ?? (tk.obj.userData.from = tk.obj.position.clone());
      const e = tk.t * tk.t * (3 - 2 * tk.t);
      tk.obj.position.lerpVectors(from, target, e);
      tk.obj.position.y = 0.2 + Math.sin(tk.t * Math.PI) * 0.45;
      const squash = tk.t > 0.85 ? Math.sin(((tk.t - 0.85) / 0.15) * Math.PI) * 0.12 : 0;
      tk.obj.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
      if (tk.t >= 1) {
        tk.path.shift();
        tk.t = 0;
        tk.obj.userData.from = undefined;
      }
    }
    // dadu: dilempar dari sudut meja, berputar, memantul, berhenti
    for (const g of this.growing) {
      moving = true;
      const t = (g.userData.grow = Math.min(1, g.userData.grow + dt * 3));
      const back = 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2); // ease-out-back
      g.scale.setScalar(Math.max(0.01, back));
      if (t >= 1) this.growing.delete(g);
    }
    if (this.diceAnim) {
      moving = true;
      const a = this.diceAnim;
      a.t = Math.min(1, a.t + dt / 1.1);
      const e = 1 - Math.pow(1 - a.t, 3);
      this.dice.forEach((d, k) => {
        d.position.lerpVectors(a.fromPos[k], a.toPos[k], e);
        d.position.y = a.toPos[k].y + Math.abs(Math.cos(e * Math.PI * 2.5)) * (1 - e) * 2.5;
        d.quaternion.slerpQuaternions(a.from[k], a.to[k], e);
        if (a.t < 0.8) d.rotateOnAxis(new THREE.Vector3(1, 0.4, 0.2).normalize(), (1 - e) * 0.9);
      });
      if (a.t >= 1) {
        this.dice.forEach((d, k) => {
          d.quaternion.copy(a.to[k]);
          d.position.copy(a.toPos[k]);
        });
        this.diceAnim = null;
      }
    }
    const fol = this.follow !== null ? this.tokens[this.follow]?.obj.position : undefined;
    if (fol && this.controls.target.distanceToSquared(fol) > 1e-5) {
      this.controls.target.lerp(fol, 0.08);
      moving = true;
    }
    this.controls.update(); // memicu 'change' selama redaman kamera masih bergerak
    if (!moving && !this.dirty) return;
    this.dirty = false;
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.ro.disconnect();
    this.controls.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mat of mats) {
        (mat as THREE.MeshStandardMaterial).map?.dispose();
        mat.dispose();
      }
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
