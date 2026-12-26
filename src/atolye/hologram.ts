import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Group, LineSegments, Mesh, Quaternion, Ray, ShaderMaterial, Vector3, type Uniform } from "three";
import type { SamplePart } from "./samples";
import type { Credit, PartData } from "./types";

/**
 * Hologram ışığı. Resim, gölge ve parlama katmanı yoktur; renk, yüzeyin bakışa göre eğiminden çıkar:
 * - Gövde koyu mavi camdır: arkadaki görüntü aydınlık da olsa parlak kenar okunur.
 * - Kenara doğru ışık artar, üstünden ince tarama çizgileri geçer.
 * - İçte kalan kenarlar çok hafif seçilir (`inner`); çok ayrıntılı modelde karışıklık yapmasın diye çizilmez.
 * - Gövde karıştırılmadan yazılır (`transparent` kapalı): her noktada yalnızca en öndeki yüzey kalır, saydamlığı kamera
 *   görüntüsüne karşıdır. Hem üst üste binen üçgenler görünmez hem de ekran kartı daha az çalışır.
 */
const VERTEX = `
varying vec3 vN; varying vec3 vV;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal; vV = -p.xyz;
  gl_Position = projectionMatrix * p;
}`;
/** Işığın rengi: gövdenin koyuluğu, ışığı, parlayınca ışığı ve kenar çizgisi. Mavi Reaktör ve Ultron'da, mor Velmor'dadır. */
const TINTS = {
  blue: { uBody: [0.01, 0.07, 0.13], uBase: [0.2, 0.74, 1], uLit: [0.72, 0.95, 1], uLine: [0.5, 0.92, 1] },
  violet: { uBody: [0.05, 0.016, 0.14], uBase: [0.44, 0.24, 1], uLit: [0.86, 0.78, 1], uLine: [0.66, 0.52, 1] },
} as const;
const color = { uBody: { value: new Vector3() }, uBase: { value: new Vector3() }, uLit: { value: new Vector3() }, uLine: { value: new Vector3() } };
/** Bütün modellerin rengini değiştirir. */
export function tint(violet: boolean): void {
  const to = TINTS[violet ? "violet" : "blue"];
  for (const k of Object.keys(color) as (keyof typeof color)[]) {
    const [r, g, b] = to[k];
    color[k].value.set(r, g, b);
  }
}
tint(false);

/** 0: kendi rengi, 0,5: turuncu, 1: kırmızı */
const HEAT = `
vec3 heated(vec3 cool, float heat) {
  return mix(mix(cool, vec3(1.0, 0.66, 0.2), min(1.0, heat * 2.0)), vec3(1.0, 0.22, 0.14), max(0.0, heat * 2.0 - 1.0));
}`;
const FRAGMENT = `
precision mediump float;
uniform float uGlow; uniform float uHeat; uniform float uFade; uniform float uSweep;
uniform vec3 uBody; uniform vec3 uBase; uniform vec3 uLit;
varying vec3 vN; varying vec3 vV;
${HEAT}
void main() {
  float below = uSweep + vV.y / vV.z;
  float edge = step(0.0, below) * max(0.0, 1.0 - below * 45.0);
  vec3 n = normalize(vN);
  float facing = abs(dot(n, normalize(vV)));
  float rim = (1.0 - facing) * (1.0 - facing);
  float scan = 0.86 + 0.14 * sin(gl_FragCoord.y * 1.5708);
  vec3 light = heated(mix(uBase, uLit, uGlow * 0.7), uHeat);
  float lit = (0.2 + 0.09 * n.y + 0.34 * uGlow + 0.42 * uHeat) * scan + 0.9 * rim;
  float alpha = min(0.96, 0.68 + 0.26 * rim + 0.12 * uGlow + 0.2 * uHeat) * uFade * step(0.0, below);
  gl_FragColor = vec4((uBody + light * (lit + 1.4 * edge)) * alpha, alpha);
}`;
const LINE_VERTEX = `varying vec2 vY;
void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vY = vec2(p.y, -p.z); gl_Position = projectionMatrix * p; gl_Position.z -= 0.0004 * gl_Position.w; }`;
const LINE_FRAGMENT = `
precision mediump float;
uniform float uGlow; uniform float uHeat; uniform float uFade; uniform float uInner; uniform float uSweep;
uniform vec3 uLine;
varying vec2 vY;
${HEAT}
void main() {
  float a = mix(0.8 + 0.2 * uGlow, 0.17, uInner) * uFade * step(vY.x / vY.y, uSweep);
  gl_FragColor = vec4(mix(heated(uLine, uHeat), vec3(1.0), 0.25 + 0.35 * uGlow) * a, a);
}`;
/**
 * Belirme ve silinme: ekranda aşağıdan yukarı çıkan bir ışık çizgisi (`uSweep`). Altı görünür, üstü saydamdır; aynı
 * çizimin içinde hesaplanır, ek katman ya da çizim yoktur. Bittiğinde çizgi ekranın dışındadır. Süreler saniye.
 */
const BUILD = { arrive: 0.75, leave: 0.34 };
const SWEPT = 99;
/** Dağılırken dıştaki parça önce, içteki en çok bu kadar geç yola çıkar; toplanırken tersi. */
const LAG = 0.7;
/** Tek sözle dağılma ya da toplanma ile sunumda parçanın öne gelmesi ağırdan alınır; elle açarken elin hızında kalır (sn). */
const EASY = { spread: 0.2, present: 0.26 };
const smooth = (x: number) => ((x = Math.min(1, Math.max(0, x))), x * x * (3 - 2 * x));

/** Değeri hedefine yumuşakça yaklaşan sayı */
class Ease {
  now: number;
  constructor(public to: number) {
    this.now = to;
  }
  step(k: number): boolean {
    const d = this.to - this.now;
    this.now = Math.abs(d) < 0.002 ? this.to : this.now + d * k;
    return this.now !== this.to;
  }
}

export interface HoloPart {
  name: string;
  note: string;
  /** Adı Türkçe ve biliniyor */
  known: boolean;
  live?: string;
  mesh: Mesh;
  home: Vector3;
  away: Vector3;
  box: Box3;
  /** Elle çekildiği yer ve döndüğü açı */
  hold: Vector3;
  spin: Quaternion;
  /** `hold`a doğru süzülen gerçek yeri */
  lean: Vector3;
  /** Dağılma sırası: 0 ilk, 1 son */
  order: number;
  glow: Ease;
  heat: Ease;
  fade: Ease;
  uniforms: { uGlow: Uniform<number>; uHeat: Uniform<number>; uFade: Uniform<number> };
}

export interface HoloInfo {
  title: string;
  credit?: Credit;
  /** Kullanıcının yazdığı söz; anlatım bununla bulunur. */
  asked?: string;
  /** Bulunduğu İngilizce söz; anlatımda doğru Vikipedi maddesini ayırır. */
  words?: string;
  kind: "web" | "file" | "motor" | "pc";
}

const EPS = 0.0008;
/** İçteki kenarlar bundan az kenarlı modellerde çizilir. */
const INNER_EDGES = 12_000;
/** Dağılan model en çok bu yarıçapa çıkar; ekrandan taşmasın diye açıldıkça küçülür. */
const OPEN_RADIUS = 0.8;
/**
 * Model bırakıldığı yerde kalır; yalnızca bundan hızlı savrulunca (radyan/sn) kısa süre süzülür. Bırakmadan önce bu kadar
 * (ms) duran el savurmuş sayılmaz.
 */
const FLICK = { from: 3.6, most: 5, still: 90, fade: 0.22 };
export const MIN_SCALE = 0.15;
export const MAX_SCALE = 6;

/** Ekrandaki bir model. Hareketler hedefi değiştirir; `step` her karede ona yaklaştırır. */
export class Hologram {
  readonly root = new Group();
  readonly parts: HoloPart[];
  readonly triangles: number;
  readonly position = new Vector3();
  readonly quaternion = new Quaternion();
  scale = 1;
  private spreadEase = new Ease(0);
  /** Ekrandaki büyüklüğü; `scale`e doğru süzülür. */
  private shown = 1;
  private easy = false;
  /** Sunumda: parçalar ve ışıkları yavaşça geçer. */
  presented = false;
  private sweep = { value: SWEPT };
  private built = { now: 1, to: 1, wait: 0, time: BUILD.arrive };
  private fit: number;
  private inner: boolean;
  /** Bırakınca kısa süre dönmeyi sürdürür. */
  private momentum = new Vector3();
  private turnedAt = 0;
  held = 0;

  constructor(readonly id: number, readonly info: HoloInfo, data: (PartData | SamplePart)[]) {
    this.triangles = data.reduce((n, p) => n + p.index.length / 3, 0);
    this.inner = data.reduce((n, p) => n + p.edges.length / 6, 0) < INNER_EDGES;
    this.parts = data.map((p, i) => this.build(p, i));
    this.fit = Math.min(1, OPEN_RADIUS / Math.max(...this.parts.map((p) => p.home.clone().add(p.away).length() + p.box.max.length() * 0.6)));
    const far = this.parts.map((p, i) => ({ i, d: p.home.clone().add(p.away).length() })).sort((a, b) => b.d - a.d);
    far.forEach(({ i }, rank) => (this.parts[i]!.order = far.length > 1 ? rank / (far.length - 1) : 0));
  }

  private build(p: PartData | SamplePart, i: number): HoloPart {
    const geometry = new BufferGeometry()
      .setAttribute("position", new BufferAttribute(p.positions, 3))
      .setAttribute("normal", new BufferAttribute(p.normals, 3))
      .setIndex(new BufferAttribute(p.positions.length / 3 < 65536 ? Uint16Array.from(p.index) : p.index, 1));
    const uniforms = { uGlow: { value: 0 }, uHeat: { value: 0 }, uFade: { value: 1 }, uSweep: this.sweep, ...color };
    const mesh = new Mesh(geometry, new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide }));
    if (p.edges.length) {
      const edges = new BufferGeometry().setAttribute("position", new BufferAttribute(p.edges, 3));
      const lines = (inner: boolean) => new LineSegments(edges, new ShaderMaterial({ transparent: true, premultipliedAlpha: true, uniforms: { ...uniforms, uInner: { value: inner ? 1 : 0 } }, vertexShader: LINE_VERTEX, fragmentShader: LINE_FRAGMENT, depthWrite: false, depthTest: !inner }));
      mesh.add(lines(false));
      if (this.inner) mesh.add(lines(true));
    }
    const home = new Vector3(...p.center);
    const half = new Vector3(...p.half);
    mesh.position.copy(home);
    this.root.add(mesh);
    return {
      name: p.name, note: ("note" in p && p.note) || "", known: "note" in p, ...("live" in p && p.live && { live: p.live }),
      mesh, home, uniforms, hold: new Vector3(), lean: new Vector3(), order: 0, spin: new Quaternion(),
      away: "away" in p ? new Vector3(...p.away) : outward(home, i),
      box: new Box3(half.clone().multiplyScalar(-1), half),
      glow: new Ease(0), heat: new Ease(0), fade: new Ease(1),
    };
  }

  get splits(): boolean {
    return this.parts.length > 1;
  }
  get spread(): number {
    return this.spreadEase.to;
  }
  set spread(v: number) {
    // Çok büyütülmüş model dağılırken parçalar ekranın dışına uçmasın.
    if (v > 0 && this.spreadEase.to === 0) this.scale = Math.min(this.scale, 1.25);
    this.easy = Math.abs(v - this.spreadEase.now) > 0.6;
    this.spreadEase.to = v;
    // Toplanınca elle çekilenler de yerine döner.
    if (v === 0) for (const p of this.parts) {
      p.hold.set(0, 0, 0);
      p.spin.identity();
    }
  }
  /** Dağılmış hâliyle yarıçapı */
  get radius(): number {
    return this.scale * (0.5 + (OPEN_RADIUS - 0.5) * this.spreadEase.now);
  }
  /** Sırası `order` olan parça ne kadar açıldı (0-1). En dıştaki ne kadar açıldıysa model o kadar küçülür; ekrandan taşmaz. */
  private opened(order: number): number {
    return smooth(this.spreadEase.now * (1 + LAG) - LAG * order);
  }

  turn(yaw: number, pitch: number, roll: number, dt: number, now = performance.now()): void {
    this.rotate(pitch, yaw, roll);
    if (dt <= 0) return;
    this.momentum.lerp(new Vector3(pitch / dt, yaw / dt, 0), 0.4);
    this.turnedAt = now;
  }
  private rotate(x: number, y: number, z: number): void {
    const angle = Math.hypot(x, y, z);
    if (angle > 1e-6) this.quaternion.premultiply(new Quaternion().setFromAxisAngle(new Vector3(x / angle, y / angle, z / angle), angle)).normalize();
  }
  /** Son el de bıraktı. */
  letGo(now = performance.now()): void {
    const speed = this.momentum.length();
    if (speed < FLICK.from || now - this.turnedAt > FLICK.still) return this.stop();
    this.momentum.multiplyScalar(Math.min(1, FLICK.most / speed));
  }
  stop(): void {
    this.momentum.set(0, 0, 0);
  }
  zoom(factor: number): void {
    this.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, this.scale * factor));
  }
  /** Parçayı ekrandaki yöne göre iter. */
  pull(part: number, delta: Vector3, roll: number): void {
    const p = this.parts[part];
    if (!p) return;
    const back = this.root.quaternion.clone().invert();
    p.hold.add(delta.clone().multiplyScalar(1 / this.root.scale.x).applyQuaternion(back));
    if (roll) p.spin.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1).applyQuaternion(back), roll));
  }

  /** Parçayı bakana doğru getirir; model dönerken de önde kalır. */
  bring(part: number, by: number): void {
    this.parts[part]?.hold.set(0, 0, by).applyQuaternion(this.root.quaternion.clone().invert());
  }

  /** Işık çizgisiyle belirir; `held` ise `reveal` çağrılana kadar görünmez. */
  arrive(held = false): void {
    this.built = { now: 0, to: 1, wait: held ? Infinity : 0, time: BUILD.arrive };
    this.shown = this.scale * 0.8;
    this.root.quaternion.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -0.9));
  }
  /** Bekletilen model `time` saniyede belirir. */
  reveal(time: number): void {
    if (this.built.wait === Infinity) Object.assign(this.built, { wait: 0, time });
  }
  /** Işık çizgisi geri inerek siler; `wait` saniye sonra başlar. */
  leave(wait: number): void {
    this.built = { now: this.built.now, to: 0, wait, time: BUILD.leave };
    this.stop();
  }
  get gone(): boolean {
    return this.built.to === 0 && this.built.now === 0;
  }
  /** `far`: kameranın uzaklığı */
  sweepStep(dt: number, far: number): boolean {
    const b = this.built;
    if (b.now === b.to) return false;
    b.wait -= dt;
    // Modelin hazırlanması bir kareyi uzatırsa hareketin başı atlanmasın.
    dt = Math.min(dt, 1 / 30);
    if (b.wait <= 0) b.now = b.to ? Math.min(1, b.now + dt / b.time) : Math.max(0, b.now - dt / b.time);
    const r = this.radius * 1.15;
    this.sweep.value = b.now === 1 ? SWEPT : (this.root.position.y + r * (2 * smooth(b.now) - 1)) / far;
    return true;
  }

  /** Bir kare ilerler; hâlâ hareket varsa `true`. `tau`: yetişme süresi (sn) */
  step(dt: number, tau: number): boolean {
    const k = 1 - Math.exp(-dt / tau);
    const slow = 1 - Math.exp(-dt / Math.max(tau, this.presented ? EASY.present : 0.12));
    const drift = this.presented ? slow : k;
    let moving = false;
    if (!this.held && this.momentum.lengthSq() > 0.0025) {
      this.rotate(this.momentum.x * dt, this.momentum.y * dt, 0);
      this.momentum.multiplyScalar(Math.exp(-dt / FLICK.fade));
      moving = true;
    }
    const { root } = this;
    if (root.position.distanceToSquared(this.position) > EPS * EPS) moving = !!root.position.lerp(this.position, k);
    if (root.quaternion.angleTo(this.quaternion) > 0.002) moving = !!root.quaternion.slerp(this.quaternion, k);
    if (this.spreadEase.step(this.easy ? 1 - Math.exp(-dt / EASY.spread) : slow)) moving = true;
    if (Math.abs(this.shown - this.scale) > EPS) {
      this.shown += (this.scale - this.shown) * k;
      moving = true;
    }
    const size = this.shown * (1 + (this.fit - 1) * this.opened(0));
    root.scale.set(size, size, size);
    for (const p of this.parts) {
      if (p.lean.distanceToSquared(p.hold) > EPS * EPS) moving = !!p.lean.lerp(p.hold, drift);
      p.mesh.position.copy(p.home).addScaledVector(p.away, this.opened(p.order)).add(p.lean);
      if (p.mesh.quaternion.angleTo(p.spin) > 0.002) moving = !!p.mesh.quaternion.slerp(p.spin, k);
      const lights = [p.glow.step(slow), p.heat.step(slow), p.fade.step(slow)];
      if (lights.some(Boolean)) moving = true;
      p.uniforms.uGlow.value = p.glow.now;
      p.uniforms.uHeat.value = p.heat.now;
      p.uniforms.uFade.value = p.fade.now;
    }
    return moving;
  }

  /** Işının değdiği parça. Kutulara bakılır: üçgenlere bakmak hem ağırdır hem de ince parçayı elle tutulmaz yapar. */
  hit(ray: Ray): { part: number; at: Vector3 } | null {
    let best: { part: number; at: Vector3; size: number } | null = null;
    const local = new Ray();
    const spot = new Vector3();
    const size = new Vector3();
    this.parts.forEach((p, part) => {
      local.copy(ray).applyMatrix4(p.mesh.matrixWorld.clone().invert());
      if (!local.intersectBox(p.box, spot)) return;
      const volume = p.box.getSize(size).length();
      // İç içe kutularda küçük olan kastedilmiştir.
      if (!best || volume < best.size) best = { part, size: volume, at: spot.clone().applyMatrix4(p.mesh.matrixWorld) };
    });
    return best;
  }

  dispose(): void {
    this.root.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
  }
}

/** Parça, modelin ortasından uzaklaşarak dağılır; ortadakiler üst üste kalmasın diye sırayla yukarı ve aşağı gider. */
function outward(home: Vector3, i: number): Vector3 {
  const d = home.length();
  if (d > 0.04) return home.clone().multiplyScalar(1 + 0.14 / d);
  return new Vector3(0, (i % 2 ? -1 : 1) * (0.18 + 0.05 * (i % 5)), 0);
}
