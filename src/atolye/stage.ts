import { PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from "three";
import type { Table, Target } from "./grips";
import { LOOSE } from "./grips";
import { Hologram, type HoloInfo } from "./hologram";
import type { SamplePart } from "./samples";
import type { PartData } from "./types";

const FOV = 30;
const DISTANCE = 4;
/** Modellerin durduğu düzlemde pencerenin yarı boyu */
const HALF = Math.tan((FOV * Math.PI) / 360) * DISTANCE;
/** Pencerenin boyu kadar sürüklemek modeli bu kadar döndürür (radyan). */
const TURN = 5.5;
/** Çizim bu sırayla küçülür; ekran kartı yetişemeyince görüntü biraz bulanır ama takılmaz. */
const SHARPNESS = [1, 0.8, 0.65, 0.5];
/** Hedefe yetişme süresi (sn): elden saniyede ~20 kare gelir, aradaki yol süzülerek alınır. */
const TAU = { hand: 0.055, mouse: 0.02, calm: 0.13 };

export interface Spot {
  x: number;
  y: number;
}

export interface StageEvents {
  /** Kartların üstüne basıldı mı */
  press(x: number, y: number): boolean;
  /** Kullanıcı bir modeli eliyle ya da fareyle tuttu. */
  grabbed(model: Hologram, part?: number): void;
  /** Modeli tutan el kalmadı. */
  released(part?: number): void;
  whole(model: Hologram): void;
  /** Çizilen her kareden sonra: etiketler yerine konur. */
  drawn(): void;
  /** Her karede; `true` dönerse çizim olmasa da döngü sürer (eller görünürken). */
  tick(dt: number): boolean;
}

/** Modellerin durduğu sahne. Bir şey kıpırdamıyorken hiç çizmez. */
export class Stage implements Table {
  readonly models: Hologram[] = [];
  /** En son dokunulan */
  focus?: Hologram;
  /** Fareyle kullanırken gecikme olmasın */
  source: "hand" | "mouse" = "mouse";
  /** Sunumda model kendi kendine döner (radyan/sn). */
  spinning?: Hologram;
  /** Dönen modelin bakana doğru gelen parçası */
  front?: number;

  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(FOV, 1, 0.1, 30);
  private caster = new Raycaster();
  private width = 1;
  private height = 1;
  private running = false;
  private dirty = false;
  private last = 0;
  private asleep = false;
  private nextId = 1;
  private sharp = 0;
  private pace = { sum: 0, frames: 0 };
  private drags = 0;
  /** Kapı açılıyor: gelen model, kapının ışık düzlemi geçene kadar görünmez. */
  private held = false;
  /** Silinmekte olanlar: dokunulmaz, sayılmaz, silinince bellekten çıkar. */
  private leaving: Hologram[] = [];
  private calm = matchMedia("(prefers-reduced-motion: reduce)");
  /** Son çizimlerin aralıkları; denemede bakılır. */
  readonly stats = { drawn: 0, gaps: [] as number[] };

  constructor(
    private canvas: HTMLCanvasElement,
    private on: StageEvents,
  ) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, stencil: false, powerPreference: "low-power" });
    this.renderer.setClearColor(0x000000, 0);
    this.camera.position.set(0, 0, DISTANCE);
    canvas.addEventListener("webglcontextrestored", () => this.redraw());
    this.resize();
  }

  get aspect(): number {
    return this.width / this.height;
  }
  get triangles(): number {
    return this.models.reduce((n, m) => n + m.triangles, 0);
  }

  resize(): void {
    this.width = Math.max(1, this.canvas.clientWidth);
    this.height = Math.max(1, this.canvas.clientHeight);
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.fit();
  }
  private fit(): void {
    this.renderer.setPixelRatio(Math.min(1, devicePixelRatio) * SHARPNESS[this.sharp]!);
    this.renderer.setSize(this.width, this.height, false);
    this.redraw();
  }

  /** Hareket azaltma ya da hafif çalışma açıkken belirme ve silinme beklenmez. */
  private get plain(): boolean {
    return this.calm.matches || (document.body.dataset.pace ?? "full") !== "full";
  }

  /** Yeni model, öbürlerine en uzak boş yere gelir; ilki ortaya. */
  private free(): Vector3 {
    const wide = HALF * this.aspect;
    const spots = [0, -0.55, 0.55, -0.28, 0.28].map((x) => new Vector3(x * wide, 0.05, 0));
    const room = (p: Vector3) => Math.min(9, ...this.models.map((m) => m.position.distanceTo(p) - m.radius));
    return this.models.length ? spots.reduce((a, b) => (room(b) > room(a) + 0.05 ? b : a)) : spots[0]!;
  }
  /** Gelecek modelin penceredeki yeri, 0-1 */
  get next(): Spot {
    return this.seen(this.free());
  }
  /** Kapının kutusunun yeri: açılırken gelen modelin, o daha yoksa geleceği yerin */
  get entry(): Spot {
    const model = this.models.at(-1);
    return model ? this.seen(model.position.clone()) : this.next;
  }
  private seen(at: Vector3): Spot {
    const p = at.project(this.camera);
    return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
  }
  hold(): void {
    this.held = !this.plain;
  }
  /** Bekletilen model `time` saniyede, aşağıdan yukarı belirir. */
  reveal(time: number): void {
    this.held = false;
    for (const m of this.models) m.reveal(time);
    this.wake();
  }

  add(info: HoloInfo, parts: (PartData | SamplePart)[]): Hologram {
    const model = new Hologram(this.nextId++, info, parts);
    model.position.copy(this.free());
    model.root.position.copy(model.position);
    model.scale = (this.models.length ? 0.9 : 1.15) * (info.kind === "pc" ? 1.25 : 1);
    model.turn(-0.5, 0, 0, 0);
    model.turn(0, 0.32, 0, 0);
    model.root.quaternion.copy(model.quaternion);
    if (!this.plain) model.arrive(this.held);
    this.models.push(model);
    this.scene.add(model.root);
    this.focus = model;
    this.redraw();
    return model;
  }

  /** `wait`: silinmeye bu kadar saniye sonra başlar (sıfırlamada sırayla gitsinler). */
  remove(model: Hologram, wait = 0): void {
    if (this.plain || this.asleep) this.free3d(model);
    else {
      model.leave(wait);
      this.leaving.push(model);
    }
    this.models.splice(this.models.indexOf(model), 1);
    if (this.focus === model) this.focus = this.models.at(-1);
    if (this.spinning === model) this.spinning = undefined;
    this.redraw();
  }
  private free3d(model: Hologram): void {
    this.scene.remove(model.root);
    model.dispose();
  }
  clear(): void {
    for (const m of [...this.models]) this.remove(m);
    for (const m of this.leaving.splice(0)) this.free3d(m);
  }

  /** Bellek ve ekran kartı tümüyle boşalır; sahne bir daha kullanılmaz. */
  dispose(): void {
    this.asleep = true;
    this.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  // ---- Çizim ----

  sleep(on: boolean): void {
    this.asleep = on;
    if (!on) this.redraw();
  }
  redraw(): void {
    this.dirty = true;
    this.wake();
  }
  wake(): void {
    if (this.running || this.asleep) return;
    this.running = true;
    this.last = 0;
    requestAnimationFrame(this.frame);
  }

  private frame = (time: number): void => {
    if (this.asleep) {
      this.running = false;
      return;
    }
    const gap = this.last ? time - this.last : 0;
    const dt = Math.min(0.1, gap / 1000 || 1 / 60);
    this.last = time;
    if (this.spinning) {
      this.spinning.turn(dt * 0.3, 0, 0, 0);
      if (this.front !== undefined) this.spinning.bring(this.front, 0.55);
    }
    const tau = this.drags ? TAU[this.source] : TAU.calm;
    let moving = !!this.spinning;
    for (const m of this.models) {
      if (m.step(dt, tau)) moving = true;
      if (m.sweepStep(dt, DISTANCE)) moving = true;
    }
    for (const m of [...this.leaving]) {
      m.sweepStep(dt, DISTANCE);
      moving = true;
      if (!m.gone) continue;
      this.leaving.splice(this.leaving.indexOf(m), 1);
      this.free3d(m);
    }
    const busy = this.on.tick(dt);
    if (moving || this.dirty) {
      this.dirty = false;
      this.renderer.render(this.scene, this.camera);
      this.stats.drawn++;
      if (gap) this.measure(gap);
      this.on.drawn();
    }
    if (moving || busy || this.dirty) requestAnimationFrame(this.frame);
    else this.running = false;
  };

  /** Yarım saniyelik ortalamaya bakar: yetişemiyorsa çizimi küçültür, rahatsa yavaşça büyütür. */
  private measure(gap: number): void {
    if (this.stats.gaps.push(gap) > 600) this.stats.gaps.shift();
    // Tek uzun ara (yeni modelin yüklenmesi) hız sorunu değildir.
    this.pace.sum += Math.min(gap, 100);
    if (++this.pace.frames < 30) return;
    const mean = this.pace.sum / this.pace.frames;
    this.pace = { sum: 0, frames: 0 };
    const sharp = mean > 26 ? this.sharp + 1 : mean < 17.5 && this.sharp ? this.sharp - 1 : this.sharp;
    if (sharp === this.sharp || sharp >= SHARPNESS.length) return;
    // Büyütünce yeniden yavaşlıyorsa ikisi arasında gidip gelmesin.
    if (sharp < this.sharp && this.stuck.has(sharp)) return;
    if (sharp > this.sharp) this.stuck.add(this.sharp);
    this.sharp = sharp;
    this.fit();
  }
  private stuck = new Set<number>();
  get quality(): number {
    return SHARPNESS[this.sharp]!;
  }

  // ---- Yerler ----

  /** Parçanın (ya da modelin) penceredeki yeri, 0-1 */
  spot(model: Hologram, part?: number): Spot {
    const p = new Vector3().applyMatrix4((part === undefined ? model.root : model.parts[part]!.mesh).matrixWorld).project(this.camera);
    return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
  }

  at(x: number, y: number): Target | null {
    this.caster.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), this.camera);
    let best: { target: Target; far: number } | null = null;
    for (const m of this.models) {
      const hit = m.hit(this.caster.ray);
      if (!hit) continue;
      const far = hit.at.distanceTo(this.camera.position);
      if (!best || far < best.far) best = { far, target: { model: m.id, part: hit.part } };
    }
    if (best) return best.target;
    // El tam üstüne denk gelmeyebilir: yakınındaki model de olur.
    const near = this.models
      .map((m) => {
        const s = this.spot(m);
        return { m, d: Math.hypot((s.x - x) * this.aspect, s.y - y) * 2 * HALF - m.radius * 1.15 };
      })
      .sort((a, b) => a.d - b.d)[0];
    return near && near.d < 0 ? { model: near.m.id } : null;
  }

  // ---- Tutulan modelin hareketleri (`Table`); uzaklıklar pencerenin boyuna oranlı ----

  byId(id: number): Hologram | undefined {
    return this.models.find((m) => m.id === id);
  }
  active(): number | null {
    return this.focus?.id ?? null;
  }
  spreadOf(id: number): number {
    return this.byId(id)?.spread ?? 0;
  }
  splits(id: number): boolean {
    return this.byId(id)?.splits ?? false;
  }
  press(x: number, y: number): boolean {
    return this.on.press(x, y);
  }
  grab(t: Target): void {
    const m = this.byId(t.model);
    if (!m) return;
    this.focus = m;
    m.stop();
    m.held++;
    this.drags++;
    this.light(m, t.part);
    this.on.grabbed(m, t.part);
    this.wake();
  }
  drop(t: Target): void {
    this.drags = Math.max(0, this.drags - 1);
    const m = this.byId(t.model);
    if (!m) return;
    m.held = Math.max(0, m.held - 1);
    if (!m.held) {
      m.letGo();
      this.light(m, undefined, 0);
      this.on.released(t.part);
    }
    this.wake();
  }
  private light(m: Hologram, part: number | undefined, on = 1): void {
    m.parts.forEach((p, i) => (p.glow.to = part === undefined ? on * 0.35 : i === part ? on : 0));
    this.wake();
  }
  turn(id: number, dx: number, dy: number, roll: number): void {
    this.byId(id)?.turn(dx * TURN, dy * TURN, -roll, 1 / 30);
    this.wake();
  }
  move(id: number, dx: number, dy: number): void {
    const m = this.byId(id);
    if (!m) return;
    const wide = HALF * this.aspect;
    m.position.set(Math.min(wide, Math.max(-wide, m.position.x + dx * 2 * HALF)), Math.min(HALF, Math.max(-HALF, m.position.y - dy * 2 * HALF)), 0);
    this.wake();
  }
  zoom(id: number, factor: number): void {
    this.byId(id)?.zoom(factor);
    this.wake();
  }
  pull(t: Required<Target>, dx: number, dy: number, roll: number): void {
    this.byId(t.model)?.pull(t.part, new Vector3(dx * 2 * HALF, -dy * 2 * HALF, 0), -roll);
    this.wake();
  }
  spread(id: number, value: number): void {
    const m = this.byId(id);
    if (m) m.spread = value;
    this.wake();
  }
  whole(id: number): void {
    const m = this.byId(id);
    if (m) this.on.whole(m);
  }

  // ---- Fare ----

  /** Sol tuş çevirir (dağılmışsa parçayı tutar), sağ tuş taşır, tekerlek büyütür, çift tıklama dağıtır ya da toplar. */
  mouse(): void {
    const c = this.canvas;
    c.addEventListener("contextmenu", (e) => e.preventDefault());
    c.addEventListener("pointerdown", (e) => {
      const spot = this.under(e);
      const hit = this.at(spot.x, spot.y);
      const model = (hit && this.byId(hit.model)) ?? this.focus;
      if (!model) return;
      this.source = "mouse";
      c.setPointerCapture(e.pointerId);
      const part = e.button === 0 && model.spread >= LOOSE ? hit?.part : undefined;
      const target: Target = { model: model.id, ...(part !== undefined && { part }) };
      this.grab(target);
      let last = spot;
      const drag = (e: PointerEvent) => {
        const now = this.under(e);
        const [dx, dy] = [(now.x - last.x) * this.aspect, now.y - last.y];
        last = now;
        if (part !== undefined) this.pull({ model: model.id, part }, dx, dy, 0);
        else if (e.buttons & 2 || e.shiftKey) this.move(model.id, dx, dy);
        else this.turn(model.id, dx, dy, 0);
      };
      const end = () => {
        c.removeEventListener("pointermove", drag);
        c.removeEventListener("pointerup", end);
        c.removeEventListener("pointercancel", end);
        this.drop(target);
      };
      c.addEventListener("pointermove", drag);
      c.addEventListener("pointerup", end);
      c.addEventListener("pointercancel", end);
    });
    c.addEventListener("wheel", (e) => {
      e.preventDefault();
      const spot = this.under(e);
      const id = this.at(spot.x, spot.y)?.model ?? this.active();
      if (id !== null) this.zoom(id, Math.exp(-e.deltaY * 0.0012));
    }, { passive: false });
    c.addEventListener("dblclick", (e) => {
      const spot = this.under(e);
      const m = this.byId(this.at(spot.x, spot.y)?.model ?? -1);
      if (!m) return;
      if (!m.splits) return this.on.whole(m);
      m.stop();
      this.spread(m.id, m.spread > 0.5 ? 0 : 1);
    });
  }
  under(e: MouseEvent): Spot {
    return { x: e.clientX / this.width, y: e.clientY / this.height };
  }
}
