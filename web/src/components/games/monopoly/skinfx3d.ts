// ================================================================
// skinfx3d.ts — Efek skin dadu sebagai objek 3D di dunia dadu (dice3d.ts), jadi ikut perspektif kamera papan,
// kena cahaya & berbayang, bukan gambar datar di atas papan.
//   sakura : kelopak 3D melengkung (instanced) tersapu dari papan ke pusaran angin (vorteks Rankine: makin dalam
//            makin cepat), pita angin, lalu terlempar & melayang turun bergoyang · 4 pilar cahaya volumetrik (shader:
//            inti terang, tepi lembut, debu cahaya, ujung yang turun) + lampu titik pink yang menyinari dadu,
//            kilau & gelombang di tanah
//   berlian: batu potongan brilian (faset, pantulan studio, pelangi iridesen) terpercik saat dadu membentur
//            & mendarat, memantul di papan, kilau bintang
//   kupu   : sakura + pilar + kupu-kupu 3D (sayap berengsel mengepak, terbang mengorbit, miring saat berbelok,
//            jejak kilau) + percikan kristal pink saat mendarat
// Satuan = sisi dadu (lantai y = 0). Semua dibuat di GPU (instancing / shader), tanpa beban server.
// ================================================================
import * as THREE from 'three';

export interface SkinFx {
  /** detik sejak lemparan dimulai */
  update(t: number, dt: number, cam: THREE.Camera): void;
  /** dadu membentur papan (kekuatan 0..1) */
  hit(at: THREE.Vector3, v: number): void;
  /** kedua dadu diam */
  land(at: THREE.Vector3[]): void;
  /** total durasi efek (detik) */
  readonly duration: number;
  dispose(): void;
}
interface Opts {
  halfW: number;
  halfD: number;
  mobile: boolean;
  /** tinggi kanvas dalam piksel perangkat (ukuran partikel) */
  pxH: number;
}

export const FX_SECONDS: Record<string, number> = { klasik: 0, berlian: 1.9, sakura: 5, kupu: 7 };

// ── tekstur kanvas ──
function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, color = true) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const softDot = () =>
  canvasTex(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,.7)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
/** Kilau bintang: 4 sinar panjang tipis + 4 sinar diagonal pendek + halo. */
const starTex = () =>
  canvasTex(256, 256, (c) => {
    c.translate(128, 128);
    const halo = c.createRadialGradient(0, 0, 0, 0, 0, 60);
    halo.addColorStop(0, 'rgba(255,255,255,1)');
    halo.addColorStop(0.15, 'rgba(255,255,255,.6)');
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = halo;
    c.fillRect(-128, -128, 256, 256);
    for (const [len, wid, rot] of [[126, 5, 0], [126, 5, Math.PI / 2], [70, 3, Math.PI / 4], [70, 3, -Math.PI / 4]] as const) {
      c.save();
      c.rotate(rot);
      const g = c.createLinearGradient(-len, 0, len, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(-len, 0);
      c.quadraticCurveTo(0, -wid, len, 0);
      c.quadraticCurveTo(0, wid, -len, 0);
      c.fill();
      c.restore();
    }
  });
/** Kelopak sakura: pangkal merah muda tua, ujung hampir putih bertakik, urat halus. */
const petalTex = () =>
  canvasTex(256, 320, (c) => {
    const path = new Path2D('M128 312 C 70 280 14 200 22 120 C 28 52 70 14 104 20 C 116 22 124 40 128 56 C 132 40 140 22 152 20 C 186 14 228 52 234 120 C 242 200 186 280 128 312 Z');
    const g = c.createRadialGradient(128, 320, 10, 128, 150, 230);
    g.addColorStop(0, '#e0457b');
    g.addColorStop(0.28, '#f78fb3');
    g.addColorStop(0.62, '#ffd0e1');
    g.addColorStop(1, '#fff6fa');
    c.fillStyle = g;
    c.fill(path);
    c.save();
    c.clip(path);
    c.strokeStyle = 'rgba(214,70,120,.22)';
    c.lineWidth = 1.6;
    for (let k = -5; k <= 5; k++) {
      c.beginPath();
      c.moveTo(128, 312);
      c.quadraticCurveTo(128 + k * 14, 180, 128 + k * 22, 30);
      c.stroke();
    }
    // tepi sedikit lebih gelap & tembus cahaya di ujung
    c.lineWidth = 7;
    c.strokeStyle = 'rgba(255,160,196,.55)';
    c.stroke(path);
    c.restore();
  });
/** Sayap kupu-kupu kanan (engsel di kiri): sayap depan + belakang, gradasi pink→ungu, urat, bintik putih di tepi. */
const wingTex = () =>
  canvasTex(256, 256, (c) => {
    const fore = new Path2D('M4 120 C 30 60 70 14 150 10 C 210 8 248 30 246 62 C 244 96 200 118 140 124 C 90 128 40 126 4 124 Z');
    const hind = new Path2D('M4 130 C 60 132 130 138 170 168 C 206 196 196 240 150 246 C 100 252 50 214 26 180 C 14 162 6 146 4 132 Z');
    for (const [p, a, b] of [[fore, '#ffe1f0', '#b0179f'], [hind, '#ffd6ea', '#7e22ce']] as const) {
      const g = c.createRadialGradient(0, 128, 8, 0, 128, 250);
      g.addColorStop(0, a);
      g.addColorStop(0.45, '#f472b6');
      g.addColorStop(1, b);
      c.fillStyle = g;
      c.fill(p);
      c.save();
      c.clip(p);
      c.strokeStyle = 'rgba(60,6,70,.55)';
      c.lineWidth = 2;
      for (let k = 0; k < 7; k++) {
        const ang = -1.1 + k * 0.34 + (p === hind ? 0.9 : 0);
        c.beginPath();
        c.moveTo(4, 128);
        c.quadraticCurveTo(80 * Math.cos(ang) + 30, 128 + 60 * Math.sin(ang), 4 + 260 * Math.cos(ang), 128 + 200 * Math.sin(ang));
        c.stroke();
      }
      c.lineWidth = 14;
      c.strokeStyle = 'rgba(46,6,60,.85)';
      c.stroke(p);
      c.restore();
    }
    c.fillStyle = 'rgba(255,255,255,.95)';
    for (const [x, y, r] of [[226, 50, 5], [210, 86, 4], [180, 108, 4], [232, 70, 3], [178, 222, 4], [150, 236, 3], [196, 196, 3]] as const) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
  });

// ── partikel cahaya (additif, ukuran ikut jarak kamera) ──
class Sparks {
  readonly points: THREE.Points;
  private n = 0;
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private max: Float32Array;
  private base: Float32Array;
  private grav: Float32Array;
  private drag: Float32Array;
  private mat: THREE.ShaderMaterial;
  private next = 0;
  constructor(
    private cap: number,
    tex: THREE.Texture,
  ) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3);
    this.size = new Float32Array(cap);
    this.alpha = new Float32Array(cap);
    this.vel = new Float32Array(cap * 3);
    this.life = new Float32Array(cap);
    this.max = new Float32Array(cap);
    this.base = new Float32Array(cap);
    this.grav = new Float32Array(cap);
    this.drag = new Float32Array(cap);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: tex }, uScale: { value: 400 } },
      vertexShader: `attribute vec3 aColor; attribute float aSize; attribute float aAlpha; uniform float uScale; varying vec3 vC; varying float vA;
        void main(){ vC = aColor; vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uTex; varying vec3 vC; varying float vA;
        void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vC * t.rgb * vA * t.a, 1.0); }`,
      ...LIGHT(),
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
  }
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, c: THREE.Color, grav = 0, drag = 0) {
    const i = this.next;
    this.next = (this.next + 1) % this.cap;
    this.n = Math.min(this.cap, this.n + 1);
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.col.set([c.r, c.g, c.b], i * 3);
    this.life[i] = this.max[i] = life;
    this.base[i] = size;
    this.grav[i] = grav;
    this.drag[i] = drag;
  }
  update(dt: number, t: number, scale: number) {
    this.mat.uniforms.uScale.value = scale;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
        continue;
      }
      this.life[i] -= dt;
      const k = i * 3;
      const d = Math.exp(-this.drag[i] * dt);
      this.vel[k + 1] -= this.grav[i] * dt;
      for (let a = 0; a < 3; a++) {
        this.vel[k + a] *= d;
        this.pos[k + a] += this.vel[k + a] * dt;
      }
      const u = Math.max(0, this.life[i] / this.max[i]);
      // muncul cepat, berkelip, memudar
      this.alpha[i] = Math.min(1, (1 - u) * 8) * u * (0.75 + 0.25 * Math.sin(t * 40 + i));
      this.size[i] = this.base[i] * (0.6 + 0.4 * u);
    }
    const g = this.points.geometry;
    for (const a of ['position', 'aColor', 'aSize', 'aAlpha']) g.attributes[a].needsUpdate = true;
    g.setDrawRange(0, this.n);
  }
  dispose() {
    this.points.geometry.dispose();
    this.mat.dispose();
  }
}

/** Cahaya additif di kanvas transparan: warna ditambahkan, alpha kanvas tidak diubah (blending additive bawaan menulis
 *  alpha = 1 → area efek jadi blok hitam pekat di atas papan). `srcAlpha` untuk tekstur berkanal alpha (sprite). */
const LIGHT = (srcAlpha = false) => ({
  blending: THREE.CustomBlending,
  blendSrc: srcAlpha ? THREE.SrcAlphaFactor : THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
  transparent: true,
  depthWrite: false,
});
const NOISE = `float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
const win = (t: number, a: number, b: number, fin = 0.4, fout = 0.6) => Math.min(ease((t - a) / fin), 1 - ease((t - (b - fout)) / fout));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const PINK = new THREE.Color('#ff9ec8');
const WHITE = new THREE.Color('#ffffff');
const GOLD = new THREE.Color('#ffd76a');
const CYAN = new THREE.Color('#bff4ff');

export function createSkinFx(world: THREE.Group, skin: string, o: Opts): SkinFx | null {
  if (!FX_SECONDS[skin]) return null;
  const root = new THREE.Group();
  world.add(root);
  const disposers: (() => void)[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (disposers.push(() => x.dispose()), x);
  const dot = keep(softDot());
  const star = keep(starTex());
  const sparks = new Sparks(o.mobile ? 500 : 900, dot);
  disposers.push(() => sparks.dispose());
  root.add(sparks.points);
  const updates: ((t: number, dt: number, cam: THREE.Camera) => void)[] = [];
  const onHit: ((at: THREE.Vector3, v: number) => void)[] = [];
  const onLand: ((at: THREE.Vector3[]) => void)[] = [];
  const duration = FX_SECONDS[skin];
  const R = Math.min(o.halfW, o.halfD);
  const shadows = !o.mobile;

  // ── kilau bintang (sprite) ──
  const glints: { s: THREE.Sprite; t0: number; life: number; size: number }[] = [];
  const glintMat = keep(new THREE.SpriteMaterial({ map: star, ...LIGHT(true) }));
  const glint = (p: THREE.Vector3, size: number, life: number, t: number, color = WHITE) => {
    const s = new THREE.Sprite(glintMat.clone());
    s.material.color.copy(color);
    s.position.copy(p);
    root.add(s);
    glints.push({ s, t0: t, life, size });
  };
  let now = 0;
  updates.push((t) => {
    for (let i = glints.length - 1; i >= 0; i--) {
      const g = glints[i];
      const u = (t - g.t0) / g.life;
      if (u >= 1) {
        root.remove(g.s);
        g.s.material.dispose();
        glints.splice(i, 1);
        continue;
      }
      const k = Math.sin(Math.PI * Math.min(1, u * 1.4)) * (u < 0 ? 0 : 1);
      g.s.scale.setScalar(g.size * k);
      g.s.material.rotation = u * 0.8;
      g.s.material.opacity = k;
    }
  });

  // ── gelombang di lantai ──
  const ringGeo = keep(new THREE.PlaneGeometry(1, 1));
  const rings: { m: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; t0: number; life: number; size: number }[] = [];
  const ring = (p: THREE.Vector3, size: number, life: number, color: THREE.Color) => {
    const m = new THREE.Mesh(
      ringGeo,
      new THREE.ShaderMaterial({
        uniforms: { uU: { value: 0 }, uC: { value: color } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uU; uniform vec3 uC; varying vec2 vUv;
          void main(){ float d = length(vUv - 0.5) * 2.0; float r = uU; float w = 0.06 + 0.1 * (1.0 - uU);
            float a = exp(-pow((d - r) / w, 2.0)) * (1.0 - uU) + exp(-d * 6.0) * (1.0 - uU) * 0.3 * (1.0 - smoothstep(0.0, 0.3, uU));
            gl_FragColor = vec4(uC * a, 1.0); }`,
        ...LIGHT(),
      }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, 0.02, p.z);
    m.scale.setScalar(size);
    root.add(m);
    rings.push({ m, t0: now, life, size });
  };
  updates.push((t) => {
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      const u = (t - r.t0) / r.life;
      if (u >= 1) {
        root.remove(r.m);
        r.m.material.dispose();
        rings.splice(i, 1);
      } else r.m.material.uniforms.uU.value = ease(u);
    }
  });

  // ── lampu kilat sesaat: kumpulan tetap (menambah lampu di tengah efek = semua shader dikompilasi ulang → patah-patah) ──
  const flashes = [0, 1].map(() => {
    const l = new THREE.PointLight(0xffffff, 0, 8, 2);
    root.add(l);
    disposers.push(() => l.dispose());
    return { l, t0: -9, life: 1, peak: 0 };
  });
  let nextFlash = 0;
  const flash = (p: THREE.Vector3, color: THREE.Color, peak: number, life: number) => {
    const f = flashes[nextFlash++ % flashes.length];
    f.l.color.copy(color);
    f.l.position.set(p.x, 1.2, p.z);
    Object.assign(f, { t0: now, life, peak });
  };
  updates.push((t) => {
    for (const f of flashes) {
      const u = (t - f.t0) / f.life;
      f.l.intensity = u < 0 || u >= 1 ? 0 : f.peak * (u < 0.1 ? u / 0.1 : Math.pow(1 - (u - 0.1) / 0.9, 2));
    }
  });

  // ═════ SAKURA: kelopak + pusaran angin ═════
  if (skin === 'sakura' || skin === 'kupu') {
    const T_RELEASE = skin === 'kupu' ? 4.6 : 3.2;
    const N = o.mobile ? 220 : 420;
    const geo = keep(new THREE.PlaneGeometry(1, 1.25, 6, 8));
    {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        // cekung seperti mangkuk + sedikit terpilin, seperti kelopak sungguhan
        p.setZ(i, 0.42 * x * x - 0.1 * (y / 0.62) ** 2 + 0.12 * x * y);
      }
      geo.computeVertexNormals();
    }
    const map = keep(petalTex());
    const mat = keep(
      new THREE.MeshPhysicalMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.6, sheen: 1, sheenColor: new THREE.Color('#ffd3e6'), sheenRoughness: 0.35, emissive: new THREE.Color('#ff8fbd'), emissiveIntensity: 0.22 }),
    );
    const petals = new THREE.InstancedMesh(geo, mat, N);
    petals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    petals.frustumCulled = false;
    if (shadows) {
      petals.castShadow = true;
      petals.customDepthMaterial = keep(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.45 }));
    }
    const tint = new THREE.Color();
    for (let i = 0; i < N; i++) petals.setColorAt(i, tint.setHSL(rnd(0.93, 0.98), rnd(0.55, 0.9), rnd(0.8, 0.95)));
    root.add(petals);
    disposers.push(() => petals.dispose());
    // keadaan tiap kelopak
    const S = Array.from({ length: N }, () => {
      const r = rnd(R * 0.35, R * 1.05);
      return {
        mode: 0, // 0 = di papan, 1 = pusaran, 2 = melayang bebas
        delay: rnd(0, 0.9) + (r / R) * 0.3,
        r,
        th: rnd(0, Math.PI * 2),
        y: 0.02,
        vy: rnd(1.1, 2.1),
        v: new THREE.Vector3(),
        p: new THREE.Vector3(),
        axis: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(),
        spin: rnd(4, 11),
        ang: rnd(0, 6),
        ph: rnd(0, 6),
        size: rnd(0.17, 0.29),
        rest: 0,
      };
    });
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const qf = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    const TOP = 5.2;
    updates.push((t, dt) => {
      const strength = win(t, 0, T_RELEASE + 0.1, 0.7, 0.35);
      const cx = Math.sin(t * 0.8) * 0.25;
      const cz = Math.cos(t * 0.6) * 0.2;
      for (let i = 0; i < N; i++) {
        const s = S[i];
        if (s.mode === 0 && t > s.delay && t < T_RELEASE) s.mode = 1;
        if (s.mode === 1 && t >= T_RELEASE) {
          // angin berhenti: terlempar keluar searah putaran, lalu melayang turun
          const w = (3.4 / (0.55 + s.r)) * 0.9;
          s.v.set(-Math.sin(s.th) * w * s.r + Math.cos(s.th) * 1.6, rnd(0.6, 2.2), Math.cos(s.th) * w * s.r + Math.sin(s.th) * 1.6);
          s.mode = 2;
        }
        if (s.mode === 1) {
          const w = strength * (3.4 / (0.55 + s.r)); // vorteks Rankine: dekat inti berputar lebih cepat
          s.th += w * dt;
          const target = 0.35 + s.y * 0.5; // corong melebar ke atas
          s.r += (target - s.r) * Math.min(1, dt * (s.y < 0.3 ? 1.4 : 2.6));
          s.y += s.vy * strength * dt * (0.6 + s.y * 0.15);
          if (s.y > TOP) {
            s.y = rnd(0, 0.4);
            s.r = rnd(0.4, 1.2);
          }
          s.p.set(cx + Math.cos(s.th) * s.r, s.y, cz + Math.sin(s.th) * s.r);
          s.ang += s.spin * dt * (0.6 + strength);
        } else if (s.mode === 2) {
          // jatuh dengan hambatan udara besar + goyang kiri-kanan (kelopak tidak pernah jatuh lurus)
          s.v.y -= 6 * dt;
          s.v.multiplyScalar(Math.exp(-2.4 * dt));
          if (s.v.y < -0.9) s.v.y = -0.9;
          s.p.x += (s.v.x + Math.sin(t * 2.6 + s.ph) * 0.7) * dt;
          s.p.z += (s.v.z + Math.cos(t * 2.1 + s.ph) * 0.5) * dt;
          s.p.y += s.v.y * dt;
          s.ang += s.spin * dt * 0.5;
          if (s.p.y < 0.03) {
            s.p.y = 0.03;
            s.v.set(0, 0, 0);
            s.rest += dt;
          }
        } else {
          s.p.set(Math.cos(s.th) * s.r, 0.02, Math.sin(s.th) * s.r);
        }
        // orientasi: berguling + mengepak; yang sudah di papan rebah datar
        q.setFromAxisAngle(s.axis, s.ang);
        qf.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.sin(t * 9 + s.ph) * 0.5);
        q.multiply(qf);
        if (s.mode === 0 || s.rest > 0) q.slerp(flat, s.mode === 0 ? 1 : Math.min(1, s.rest * 4));
        const fadeOut = 1 - ease((t - (duration - 0.8)) / 0.8);
        const grow = s.mode === 0 ? 0.85 : 1;
        scl.setScalar(s.size * grow * Math.max(0, fadeOut));
        m4.compose(s.p, q, scl);
        petals.setMatrixAt(i, m4);
      }
      petals.instanceMatrix.needsUpdate = true;
    });

    // pita angin: spiral tembus pandang yang berputar (membuat pusaran "terbaca" sebagai angin)
    const ribbonMat = keep(
      new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uA: { value: 0 } },
        vertexShader: 'attribute float aS; varying float vS; varying vec2 vUv; void main(){ vS = aS; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uT, uA; varying float vS; varying vec2 vUv; ${NOISE}
          void main(){ float streak = noise(vec2(vS * 18.0 - uT * 5.0, vUv.y * 3.0)); streak = smoothstep(0.35, 1.0, streak);
            float edge = sin(vUv.y * 3.14159); float ends = smoothstep(0.0, 0.15, vS) * (1.0 - smoothstep(0.8, 1.0, vS));
            gl_FragColor = vec4(vec3(1.0, 0.85, 0.93) * streak * edge * ends * uA * 0.18, 1.0); }`,
        ...LIGHT(),
        side: THREE.DoubleSide,
      }),
    );
    const ribbons = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const seg = 160;
      const pos: number[] = [];
      const uv: number[] = [];
      const as: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= seg; i++) {
        const s = i / seg;
        const a = s * Math.PI * 2 * 2.6 + (k * Math.PI * 2) / 3;
        const r = 0.45 + s * 2.4;
        const y = s * 4.8;
        const w = 0.08 + s * 0.35;
        for (const side of [-1, 1]) {
          const rr = r + side * w * 0.5;
          pos.push(Math.cos(a) * rr, y + side * w * 0.3, Math.sin(a) * rr);
          uv.push(s, side < 0 ? 0 : 1);
          as.push(s);
        }
        if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      const g = keep(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('aS', new THREE.Float32BufferAttribute(as, 1));
      g.setIndex(idx);
      ribbons.add(new THREE.Mesh(g, ribbonMat));
    }
    root.add(ribbons);
    updates.push((t, dt) => {
      ribbonMat.uniforms.uT.value = t;
      ribbonMat.uniforms.uA.value = win(t, 0.3, T_RELEASE + 0.3, 0.8, 0.6);
      ribbons.rotation.y -= dt * 3.2;
      ribbons.position.set(Math.sin(t * 0.8) * 0.25, 0, Math.cos(t * 0.6) * 0.2);
    });
    // serbuk bunga berkilau di dalam pusaran
    updates.push((t) => {
      if (t > T_RELEASE || Math.random() > 0.7) return;
      const a = rnd(0, Math.PI * 2);
      const y = rnd(0, 4);
      const r = 0.4 + y * 0.5;
      sparks.spawn(Math.cos(a) * r, y, Math.sin(a) * r, -Math.sin(a) * 2, rnd(0.5, 1.5), Math.cos(a) * 2, rnd(0.6, 1.2), rnd(0.05, 0.12), Math.random() < 0.6 ? PINK : WHITE, 0, 1);
    });

    // ═════ 4 pilar cahaya dari langit ═════
    const H = 16;
    const beamGeo = keep(new THREE.CylinderGeometry(1, 0.62, H, 48, 1, true));
    beamGeo.translate(0, H / 2, 0);
    const beamShader = (core: boolean) =>
      new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uReveal: { value: 0 }, uFade: { value: 0 }, uC: { value: new THREE.Color(core ? '#fff0f7' : '#ff7eb6') } },
        vertexShader: `uniform float uT; varying vec3 vN; varying vec3 vV; varying float vY; varying float vAng;
          void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
            vY = position.y / ${H.toFixed(1)}; vAng = atan(position.z, position.x); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uT, uReveal, uFade; uniform vec3 uC; varying vec3 vN; varying vec3 vV; varying float vY; varying float vAng; ${NOISE}
          void main(){
            float facing = abs(dot(normalize(vN), normalize(vV)));
            float body = pow(facing, ${core ? '3.0' : '1.6'});          // tebal di tengah, lembut di tepi (volume)
            float front = 1.0 - uReveal;                                  // cahaya turun dari atas
            float vis = smoothstep(front - 0.015, front + 0.03, vY);
            float lead = exp(-pow((vY - front) * 40.0, 2.0)) * (1.0 - step(0.995, uReveal));
            float sky = 1.0 - smoothstep(0.45, 1.0, vY);
            float ground = 1.0 + 2.2 * exp(-vY * 22.0);
            float dust = noise(vec2(vAng * 3.0, vY * 9.0 + uT * 2.2)) * 0.55 + noise(vec2(vAng * 9.0, vY * 26.0 + uT * 4.0)) * 0.45;
            float a = body * vis * sky * ground * (0.55 + 0.8 * dust) * uFade ${core ? '* 0.9' : '* 0.4'};
            vec3 col = mix(uC, vec3(1.0), clamp(body * 0.5 + lead, 0.0, 1.0));
            gl_FragColor = vec4(col * (a + lead * uFade * 2.0 * body), 1.0);
          }`,
        ...LIGHT(),
        side: THREE.DoubleSide,
      });
    const glowGeo = keep(new THREE.PlaneGeometry(1, 1));
    const glowMat = keep(
      new THREE.ShaderMaterial({
        uniforms: { uA: { value: 0 }, uT: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uA, uT; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0;
          float a = (0.55 * exp(-d * 5.0) + 0.3 * exp(-pow((d - 0.55 - 0.05 * sin(uT * 6.0)) * 9.0, 2.0))) * uA * (1.0 - smoothstep(0.85, 1.0, d));
          gl_FragColor = vec4(mix(vec3(1.0, 0.4, 0.7), vec3(1.0, 0.9, 0.95), exp(-d * 10.0)) * a, 1.0); }`,
        ...LIGHT(),
      }),
    );
    // di 4 sudut: pilar di antara kamera & dadu akan memotong tengah layar
    const place = [
      [o.halfW * 0.8, o.halfD * 0.8],
      [-o.halfW * 0.8, o.halfD * 0.8],
      [o.halfW * 0.8, -o.halfD * 0.8],
      [-o.halfW * 0.8, -o.halfD * 0.8],
    ];
    const T_BEAM = 0.45;
    const T_BEAM_END = skin === 'kupu' ? 5.6 : 3.9;
    const beams = place.map(([x, z], k) => {
      const outer = new THREE.Mesh(beamGeo, keep(beamShader(false)));
      const inner = new THREE.Mesh(beamGeo, keep(beamShader(true)));
      inner.scale.set(0.38, 1, 0.38);
      const size = Math.min(R * 0.13, 0.42);
      outer.scale.set(size, 1, size);
      inner.scale.multiplyScalar(size);
      inner.scale.y = 1;
      const glow = new THREE.Mesh(glowGeo, glowMat);
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.03;
      glow.scale.setScalar(size * 5);
      const light = new THREE.PointLight(0xff8cc6, 0, 7, 2);
      light.position.y = 1;
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.add(outer, inner, glow, light);
      root.add(g);
      disposers.push(() => light.dispose());
      return { g, outer, inner, light, start: T_BEAM + k * 0.16, hit: false, at: new THREE.Vector3(x, 0.4, z) };
    });
    updates.push((t) => {
      glowMat.uniforms.uT.value = t;
      let glowA = 0;
      for (const b of beams) {
        const reveal = ease((t - b.start) / 0.55);
        const fade = win(t, b.start, T_BEAM_END, 0.05, 0.7);
        for (const m of [b.outer, b.inner]) {
          const u = (m.material as THREE.ShaderMaterial).uniforms;
          u.uT.value = t;
          u.uReveal.value = reveal;
          u.uFade.value = fade;
        }
        if (!b.hit && reveal >= 1) {
          b.hit = true;
          ring(b.at, 1.9, 0.9, PINK);
          glint(b.at, 1.4, 0.7, t, new THREE.Color('#ffd6ea'));
        }
        b.light.intensity = (reveal >= 1 ? fade : 0) * (6 + Math.sin(t * 7 + b.start * 10) * 1.2);
        glowA = Math.max(glowA, reveal >= 1 ? fade : 0);
        // debu cahaya naik berputar di dalam pilar
        if (reveal >= 1 && fade > 0.2 && Math.random() < 0.55) {
          const a = rnd(0, Math.PI * 2);
          const rr = rnd(0, 0.5);
          sparks.spawn(b.g.position.x + Math.cos(a) * rr, rnd(0, 0.4), b.g.position.z + Math.sin(a) * rr, -Math.sin(a) * 0.5, rnd(1.2, 3), Math.cos(a) * 0.5, rnd(0.8, 1.6), rnd(0.06, 0.14), Math.random() < 0.5 ? WHITE : PINK, -0.3, 0.6);
        }
      }
      glowMat.uniforms.uA.value = glowA;
    });
  }

  // ═════ BERLIAN / KRISTAL: batu berfaset terpercik ═════
  if (skin === 'berlian' || skin === 'kupu') {
    const pink = skin === 'kupu';
    const N = o.mobile ? 70 : 130;
    // potongan brilian sederhana: paviliun runcing + mahkota + meja, 8 faset
    const geo = keep(new THREE.LatheGeometry([new THREE.Vector2(0.001, -0.62), new THREE.Vector2(0.5, -0.04), new THREE.Vector2(0.5, 0.03), new THREE.Vector2(0.3, 0.24), new THREE.Vector2(0.001, 0.24)], 8).toNonIndexed());
    {
      // tiap faset kecerahan berbeda (gelap–terang–sedikit warna) → potongan berlian terbaca & berkilau, bukan butiran putih
      const n = geo.attributes.position.count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i += 3) {
        const v = Math.random() < 0.3 ? rnd(0.25, 0.45) : rnd(0.7, 1);
        const hue = Math.random();
        const c = [v, v, v];
        if (hue < 0.15) c[0] *= 0.75; // sian
        else if (hue < 0.25) c[1] *= 0.8; // ungu muda
        for (let k = 0; k < 3; k++) col.set(c, (i + k) * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    const mat = keep(
      new THREE.MeshPhysicalMaterial({
        color: pink ? '#ffd1ea' : '#ffffff',
        vertexColors: true,
        metalness: 0.15,
        roughness: 0,
        ior: 2.4,
        specularIntensity: 1,
        clearcoat: 1,
        iridescence: 1,
        iridescenceIOR: 1.9,
        iridescenceThicknessRange: [180, 820],
        envMapIntensity: 3,
        flatShading: true,
        emissive: new THREE.Color(pink ? '#ff5fa8' : '#5bd8ff'),
        emissiveIntensity: 0.08,
      }),
    );
    const gems = new THREE.InstancedMesh(geo, mat, N);
    gems.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    gems.frustumCulled = false;
    gems.castShadow = shadows;
    gems.count = 0;
    root.add(gems);
    disposers.push(() => gems.dispose());
    const G = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), axis: new THREE.Vector3(), ang: 0, spin: 0, size: 0, t0: -1, life: 0 }));
    let used = 0;
    const tint = new THREE.Color();
    const burst = (at: THREE.Vector3, n: number, power: number) => {
      for (let i = 0; i < n; i++) {
        const g = G[used % N];
        const k = used % N;
        used++;
        const a = rnd(0, Math.PI * 2);
        const sp = rnd(0.4, 1) * power;
        g.p.set(at.x + rnd(-0.2, 0.2), 0.35, at.z + rnd(-0.2, 0.2));
        g.v.set(Math.cos(a) * sp, rnd(0.8, 1.6) * power * 1.3, Math.sin(a) * sp);
        g.axis.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
        g.spin = rnd(6, 16);
        g.ang = rnd(0, 6);
        g.size = rnd(0.07, 0.17);
        g.t0 = now;
        g.life = rnd(1.1, 1.7);
        gems.setColorAt(k, pink ? tint.setHSL(rnd(0.85, 0.98), 0.7, rnd(0.75, 0.9)) : tint.setHSL(rnd(0.5, 0.6), rnd(0, 0.5), rnd(0.85, 1)));
      }
      if (gems.instanceColor) gems.instanceColor.needsUpdate = true;
      gems.count = Math.min(N, used);
      // debu kilau & cincin cahaya
      for (let i = 0; i < n * 1.5; i++) {
        const a = rnd(0, Math.PI * 2);
        const sp = rnd(0.5, 1.2) * power * 1.4;
        sparks.spawn(at.x, 0.3, at.z, Math.cos(a) * sp, rnd(1, 3) * power, Math.sin(a) * sp, rnd(0.5, 1), rnd(0.05, 0.11), pink ? (Math.random() < 0.5 ? PINK : GOLD) : Math.random() < 0.5 ? CYAN : WHITE, 9, 1.5);
      }
      ring(at, 2 + power * 0.6, 0.7, pink ? PINK : CYAN);
      flash(at, pink ? PINK : CYAN, 10 * power, 0.5);
    };
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    updates.push((t, dt) => {
      for (let k = 0; k < gems.count; k++) {
        const g = G[k];
        const age = t - g.t0;
        if (g.t0 < 0 || age > g.life) {
          scl.setScalar(0);
          m4.compose(g.p, q.identity(), scl);
          gems.setMatrixAt(k, m4);
          continue;
        }
        g.v.y -= 22 * dt;
        g.p.addScaledVector(g.v, dt);
        const half = g.size * 0.6;
        if (g.p.y < half) {
          // memantul di papan, gesek, berputar melambat
          g.p.y = half;
          g.v.y = -g.v.y * 0.42;
          g.v.x *= 0.7;
          g.v.z *= 0.7;
          g.spin *= 0.6;
        }
        g.ang += g.spin * dt;
        q.setFromAxisAngle(g.axis, g.ang);
        scl.setScalar(g.size * Math.min(1, age * 12) * (1 - ease((age - (g.life - 0.35)) / 0.35)));
        m4.compose(g.p, q, scl);
        gems.setMatrixAt(k, m4);
        // kilau bintang sesekali di permukaan batu
        if (Math.random() < 0.035) glint(g.p.clone().setY(g.p.y + 0.05), rnd(0.45, 0.9), 0.3, t, pink ? new THREE.Color('#ffe4f1') : WHITE);
      }
      gems.instanceMatrix.needsUpdate = true;
    });
    if (!pink)
      onHit.push((at, v) => {
        if (v > 0.3) burst(at, Math.round(6 + v * 10), 1.4 + v * 1.6);
      });
    onLand.push((at) => {
      for (const p of at) {
        burst(p, pink ? 24 : 30, 3.2);
        glint(p.clone().setY(0.9), 2.2, 0.8, now, pink ? new THREE.Color('#ffd6ea') : WHITE);
      }
    });
  }

  // ═════ KUPU-KUPU ═════
  if (skin === 'kupu') {
    const N = o.mobile ? 8 : 14;
    const map = keep(wingTex());
    const wingGeo = keep(new THREE.PlaneGeometry(1, 1, 8, 8));
    wingGeo.translate(0.5, 0, 0);
    {
      const p = wingGeo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, -0.18 * p.getX(i) ** 2 + 0.05 * p.getY(i));
      wingGeo.computeVertexNormals();
      wingGeo.rotateX(-Math.PI / 2); // sayap rebah di bidang xz, ujung depan ke +z
    }
    const wingMat = keep(
      new THREE.MeshPhysicalMaterial({ map, emissiveMap: map, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.4, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.35, iridescence: 1, iridescenceIOR: 1.45, sheen: 0.7, sheenColor: new THREE.Color('#ffc6ee') }),
    );
    const depth = shadows ? keep(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.35 })) : null;
    const bodyGeo = keep(new THREE.CapsuleGeometry(0.035, 0.4, 4, 8));
    bodyGeo.rotateX(Math.PI / 2);
    const bodyMat = keep(new THREE.MeshStandardMaterial({ color: '#2a0f3a', roughness: 0.5, metalness: 0.3 }));
    const T_IN = 1.0;
    const T_OUT = 5.8;
    const flies = Array.from({ length: N }, (_, i) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      const wr = new THREE.Mesh(wingGeo, wingMat);
      const wl = new THREE.Mesh(wingGeo, wingMat);
      wl.scale.x = -1;
      for (const w of [wr, wl]) {
        w.castShadow = shadows;
        if (depth) w.customDepthMaterial = depth;
      }
      g.add(body, wr, wl);
      g.scale.setScalar(0);
      root.add(g);
      return {
        g,
        wr,
        wl,
        start: T_IN + i * 0.09,
        rad: R * rnd(0.55, 0.95),
        h: rnd(1.2, 3.1),
        w: rnd(0.55, 0.85) * (i % 3 === 0 ? -1 : 1),
        a0: (i / N) * Math.PI * 2,
        ph: rnd(0, 6),
        freq: rnd(9, 12),
        size: rnd(0.55, 0.8),
        prev: new THREE.Vector3(),
        cur: new THREE.Vector3(),
        col: [PINK, GOLD, WHITE, new THREE.Color('#d8b4fe')][i % 4],
      };
    });
    const look = new THREE.Vector3();
    updates.push((t, dt) => {
      for (const f of flies) {
        const age = t - f.start;
        if (age < 0) continue;
        const a = f.a0 + f.w * age;
        // keluar dari pusaran (tengah, berputar naik) lalu menyebar ke orbit di sekeliling papan
        const k = ease(age / 1.4);
        const orbit = new THREE.Vector3(Math.cos(a) * f.rad, f.h + Math.sin(t * 1.3 + f.ph) * 0.35, Math.sin(a) * f.rad);
        const spiral = new THREE.Vector3(Math.cos(a * 3) * 0.6, 1 + age * 1.5, Math.sin(a * 3) * 0.6);
        f.cur.lerpVectors(spiral, orbit, k);
        const out = ease((t - T_OUT) / 1.1);
        if (out > 0) f.cur.add(new THREE.Vector3(Math.cos(a) * out * 3, out * 4, Math.sin(a) * out * 3));
        // naik sedikit tiap kepakan ke bawah (gerak terbang kupu-kupu yang naik-turun)
        f.ph += f.freq * dt;
        const flap = Math.sin(f.ph);
        f.cur.y += Math.max(0, -flap) * 0.06;
        f.g.position.copy(f.cur);
        look.copy(f.cur).sub(f.prev);
        if (look.lengthSq() > 1e-6) f.g.lookAt(look.add(f.cur));
        f.g.rotateZ(-f.w * 0.6 * k); // miring ke dalam saat berbelok
        f.g.rotateX(-0.25 + flap * 0.08);
        f.prev.copy(f.cur);
        // kepak: turun cepat, naik pelan
        const ang = flap > 0 ? flap * 1.2 : flap * 0.75;
        f.wr.rotation.z = 0.2 + ang;
        f.wl.rotation.z = -(0.2 + ang);
        f.g.scale.setScalar(f.size * Math.min(1, age * 2.5) * (1 - out));
        if (out < 1 && Math.random() < 0.7) sparks.spawn(f.cur.x, f.cur.y, f.cur.z, rnd(-0.2, 0.2), rnd(-0.6, -0.1), rnd(-0.2, 0.2), rnd(0.5, 0.9), rnd(0.05, 0.1), Math.random() < 0.5 ? f.col : WHITE, 0.4, 0.8);
      }
    });
  }

  return {
    duration,
    update(t, dt, cam) {
      now = t;
      const pc = cam as THREE.PerspectiveCamera;
      const scale = pc.isPerspectiveCamera ? o.pxH / (2 * Math.tan(THREE.MathUtils.degToRad(pc.fov) / 2)) : 400;
      for (const u of updates) u(t, dt, cam);
      sparks.update(dt, t, scale * world.scale.x);
    },
    hit(at, v) {
      for (const h of onHit) h(at, v);
    },
    land(at) {
      for (const h of onLand) h(at);
    },
    dispose() {
      for (const g of glints) g.s.material.dispose();
      for (const r of rings) r.m.material.dispose();
      world.remove(root);
      for (const d of disposers) d();
    },
  };
}
