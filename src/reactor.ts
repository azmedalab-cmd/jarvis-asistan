import type { Phase } from "./assistant";
import { figureOf, skinKey, VelmorEye, type Figure, type Skin } from "./velmor";

type Rgb = [number, number, number];

/**
 * Uygulama simgesinin canlı hâli: üç yaylı dış halka, on bobin, beyaz çekirdek.
 * Her durumun yalnızca rengi değil biçimi de farklıdır; böylece uzaktan bakınca ayırt edilir.
 */
interface Look {
  color: Rgb;
  /** Dış halkanın parlaklığı ve dönüş hızı */
  bezel: number;
  spin: number;
  /** Bobinlerin parlaklığı */
  coil: number;
  /** Bobinlerde dönen ışık (düşünürken) */
  chase: number;
  /** Ölçek çizgileri sesle uzar (dinlerken) */
  wave: number;
  /** Bobinler ses çubuğu gibi dolar, çekirdekten halkalar yayılır (konuşurken) */
  ripple: number;
  /** Halka kopuk çizilir (mikrofon yokken) */
  broken: number;
  core: number;
  /** Boşta yavaş soluk alma */
  breath: number;
}

const LOOK: Record<Phase, Look> = {
  off: { color: [112, 148, 174], bezel: 0.5, spin: 0, coil: 0.17, chase: 0, wave: 0, ripple: 0, broken: 0, core: 0.2, breath: 0 },
  lost: { color: [222, 142, 98], bezel: 0.55, spin: 0, coil: 0.14, chase: 0, wave: 0, ripple: 0, broken: 1, core: 0.1, breath: 0 },
  waiting: { color: [84, 186, 220], bezel: 0.75, spin: 0.05, coil: 0.42, chase: 0, wave: 0, ripple: 0, broken: 0, core: 0.62, breath: 1 },
  hearing: { color: [111, 216, 247], bezel: 1, spin: 0.12, coil: 0.8, chase: 0, wave: 1, ripple: 0, broken: 0, core: 1, breath: 0 },
  thinking: { color: [255, 184, 92], bezel: 0.85, spin: 1.5, coil: 0.16, chase: 1, wave: 0, ripple: 0, broken: 0, core: 0.55, breath: 0 },
  speaking: { color: [150, 230, 255], bezel: 0.34, spin: 0.12, coil: 0.14, chase: 0, wave: 0, ripple: 1, broken: 0, core: 1, breath: 0 },
};
const ALARM: Rgb = [255, 112, 98];
const ALARM_SECONDS = 2;

/** İki çizim arasındaki en kısa süre (ms): 30 ve 20 kare/sn göze yeter, zayıf ekran kartını yormaz. */
const GAP = { live: 30, waiting: 46, calm: 120, light: 250 };
/** Çizim, ekranın sıradaki karesini bekler; ortalama yarım kare */
const FRAME_MS = 8;
/** Hareketsiz durumda çizim durur; durum değişti mi diye bu aralıkla bakılır (ms). */
const REST_MS = 150;
/** Kamera birini görürken daha sık bakılır ki göz geç kalmasın; bakış bu kadar kayınca çizim başlar. */
const GAZE_REST_MS = 60;
const GAZE_WAKES = 0.03;

const TURN = Math.PI * 2;
const COILS = 10;
const TICKS = 90;

export interface ReactorState {
  phase: Phase;
  level: number;
  hidden: boolean;
  /** Oyun ya da tam ekran uygulama açık */
  light?: boolean;
  /** Ayardan seçilen görünüş */
  skin: Skin;
  /** Bir mod ya da Pilot çalışıyor; Ultron'un halkaları, Velmor'un irisi döner. */
  working: boolean;
  /** Kameranın gördüğü kullanıcının yeri; Velmor'un gözü ona bakar. Kimse yoksa boş */
  gaze?: { x: number; y: number } | undefined;
}

/** Gizliyken hiç kare istemez, `wake` yeniden başlatır. `alert`: kısa süre kırmızı yanar. `drift`: her çizimde, geçen saniyeyle çağrılır */
export function startReactor(canvas: HTMLCanvasElement, read: () => ReactorState, drift: (seconds: number) => void = () => {}): { wake(): void; alert(): void } {
  const g = canvas.getContext("2d")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const now: Look = { ...LOOK.off, color: [...LOOK.off.color] };
  let angle = 0;
  let level = 0;
  let clock = 0;
  let alarm = 0;
  let last = performance.now();
  let running = true;
  let size = 0;
  let box = { width: 0, height: 0 };
  /** Boyut değişince tuval silinir; hareketsizken de yeniden çizilmeli */
  let stale = true;
  /** Reaktör görünüşünde yoktur; o burada çizilir. */
  let figure: Figure | undefined;
  let worn = "";

  new ResizeObserver(([entry]) => {
    box = entry!.contentRect;
    size = Math.min(box.width, box.height);
    stale = true;
  }).observe(canvas);

  // Işıma her karede yeniden hesaplanmasın: küçük bir resme çizilir, yalnızca rengi değişince yenilenir.
  const glow = document.createElement("canvas");
  glow.width = glow.height = 128;
  let glowColor = "";
  const tintGlow = (rgb: string) => {
    if (rgb === glowColor) return;
    glowColor = rgb;
    const c = glow.getContext("2d")!;
    const fade = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, `rgba(${rgb},0.9)`);
    fade.addColorStop(0.3, `rgba(${rgb},0.36)`);
    fade.addColorStop(0.65, `rgba(${rgb},0.09)`);
    fade.addColorStop(1, `rgba(${rgb},0)`);
    c.clearRect(0, 0, 128, 128);
    c.fillStyle = fade;
    c.fillRect(0, 0, 128, 128);
  };

  function draw(): void {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const [wide, high] = [Math.round(box.width * dpr), Math.round(box.height * dpr)];
    if (canvas.width !== wide || canvas.height !== high) Object.assign(canvas, { width: wide, height: high });
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, box.width, box.height);
    if (figure) return figure.draw(g, box.width, box.height);
    const mix = Math.min(1, alarm * 1.6);
    const rgb = now.color.map((v, i) => Math.round(v + (ALARM[i]! - v) * mix)).join(",");
    const paint = (a: number) => `rgba(${rgb},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
    const R = (size / 2) * 0.96;
    const breath = now.breath * (0.5 + 0.5 * Math.sin(clock * 1.5));
    const coil = Math.max(now.coil, mix * 0.7);
    const core = Math.max(now.core - 0.22 * breath, mix * 0.7);

    g.translate(box.width / 2, box.height / 2);

    const ring = (r: number, from: number, to: number, width: number, alpha: number) => {
      g.strokeStyle = paint(alpha);
      g.lineWidth = width;
      g.beginPath();
      g.arc(0, 0, r, from, to);
      g.stroke();
    };

    tintGlow(rgb);
    const spread = R * (0.8 + 0.2 * level);
    g.globalAlpha = Math.min(1, 0.08 + 0.55 * core + 0.3 * level);
    g.drawImage(glow, -spread, -spread, spread * 2, spread * 2);
    g.globalAlpha = 1;

    // Dış halka: simgedeki gibi 12, 4 ve 8 yönünde boşluklu üç yay; mikrofon kopunca kısa parçalara ayrılır
    const width = R * 0.036;
    const bezel = Math.max(now.bezel, mix);
    for (let i = 0; i < 3; i++) {
      const from = -TURN / 4 + (i * TURN) / 3 + angle;
      const gap = 0.12;
      if (now.broken > 0.5) {
        for (let k = 0; k < 6; k++) {
          const a = from + gap + (k * (TURN / 3 - gap * 2)) / 6;
          ring(R * 0.955, a, a + 0.13, width, bezel * (k % 2 ? 0.4 : 0.9));
        }
      } else ring(R * 0.955, from + gap, from + TURN / 3 - gap, width, bezel * 0.92);
      ring(R * 0.955, from - gap * 0.62, from + gap * 0.62, width, bezel * 0.16);
    }

    // Ölçek çizgileri: dinlerken sesin çizdiği dalga olur
    const base = R * 0.845;
    for (const strong of [false, true]) {
      g.strokeStyle = paint((strong ? 0.6 : 0.26) * (0.45 + 0.55 * bezel) + 0.35 * now.wave);
      g.lineWidth = now.wave > 0.05 ? Math.max(1, R * 0.009) : 1;
      g.beginPath();
      for (let i = 0; i < TICKS; i++) {
        if ((i % 15 === 0) !== strong) continue;
        const a = (i / TICKS) * TURN - TURN / 4;
        const voice = now.wave * level * (0.35 + 0.65 * Math.abs(Math.sin(i * 1.13 + clock * 7) * Math.sin(i * 0.37 - clock * 4.3)));
        const half = R * ((strong ? 0.028 : 0.014) + 0.012 * now.wave + 0.062 * voice);
        g.moveTo(Math.cos(a) * (base - half * 1.5), Math.sin(a) * (base - half * 1.5));
        g.lineTo(Math.cos(a) * (base + half * 0.9), Math.sin(a) * (base + half * 0.9));
      }
      g.stroke();
    }

    ring(R * 0.735, 0, TURN, 1, 0.2 + 0.12 * bezel);

    // Bobinler: düşünürken ışık sırayla dolaşır, konuşurken her biri sesle içten dışa dolar
    const inner = R * 0.42;
    const head = (clock * 0.62) % 1;
    for (let i = 0; i < COILS; i++) {
      const a = (i / COILS) * TURN - TURN / 4;
      const behind = (head - i / COILS + 1) % 1;
      const lit = coil + now.chase * 0.85 * Math.max(0, 1 - behind * 1.9);
      const half = 0.245;
      const plate = (outer: number) => {
        g.beginPath();
        g.arc(0, 0, outer, a - half, a + half);
        g.arc(0, 0, inner, a + half * 0.92, a - half * 0.92, true);
        g.closePath();
      };
      plate(R * 0.625);
      g.fillStyle = paint(0.05 + 0.72 * lit);
      g.fill();
      g.strokeStyle = paint(0.2 + 0.35 * lit);
      g.lineWidth = 1;
      g.stroke();
      if (now.ripple > 0.02) {
        const voice = Math.min(1, level * (0.75 + 0.6 * Math.sin(clock * 8 + i * 2.3) * Math.sin(clock * 5.1 + i)));
        plate(R * (0.45 + 0.27 * Math.max(0, voice)));
        g.fillStyle = paint(0.9 * now.ripple);
        g.fill();
      }
    }
    // Sargılar: bobinlerin üstünden geçen ince koyu halkalar
    g.strokeStyle = "rgba(7,12,19,0.5)";
    g.lineWidth = Math.max(1, R * 0.007);
    g.beginPath();
    for (const r of [0.475, 0.525, 0.575]) {
      g.moveTo(R * r, 0);
      g.arc(0, 0, R * r, 0, TURN);
    }
    g.stroke();

    // Konuşurken çekirdekten dışarı yayılan halkalar
    if (now.ripple > 0.02 && !calm.matches) {
      for (let i = 0; i < 2; i++) {
        const t = (clock * 0.55 + i / 2) % 1;
        ring(R * (0.36 + 0.58 * t), 0, TURN, 1.5, now.ripple * (1 - t) * (0.15 + 0.85 * level));
      }
    }

    ring(R * 0.355, 0, TURN, Math.max(1.5, R * 0.012), 0.25 + 0.6 * core);

    // Çekirdek: sönükken içi boş bir halka, yanarken beyaz ışık
    const heart = R * (0.15 + 0.06 * core + 0.045 * level * (now.ripple + now.wave));
    g.globalAlpha = Math.min(1, core * 0.9);
    g.drawImage(glow, -heart * 2.1, -heart * 2.1, heart * 4.2, heart * 4.2);
    g.globalAlpha = 1;
    g.beginPath();
    g.arc(0, 0, heart, 0, TURN);
    const white = Math.min(1, Math.max(0, core - 0.2) * 1.25);
    const heat = now.color.map((v, i) => Math.round(v + (ALARM[i]! - v) * mix)).map((v) => Math.round(v + (250 - v) * (0.35 + 0.65 * core)));
    g.fillStyle = `rgba(${heat.join(",")},${(white * (0.62 + 0.38 * core)).toFixed(3)})`;
    g.fill();
    g.strokeStyle = paint(0.35 + 0.4 * core);
    g.lineWidth = 1.5;
    g.stroke();
  }

  /** Durumun değerlerine yumuşakça yaklaşır; vardıysa `true` */
  function settle(target: Look, sound: number, dt: number): boolean {
    const ease = Math.min(1, dt * 7);
    let far = 0;
    for (const key of ["bezel", "spin", "coil", "chase", "wave", "ripple", "broken", "core", "breath"] as const) {
      const d = target[key] - now[key];
      now[key] += d * ease;
      far = Math.max(far, Math.abs(d));
    }
    for (let i = 0; i < 3; i++) {
      const d = target.color[i]! - now.color[i]!;
      now.color[i]! += d * ease;
      far = Math.max(far, Math.abs(d) / 255);
    }
    level += (sound - level) * Math.min(1, dt * 14);
    return far < 0.01;
  }

  const frame = (time: number) => {
    const state = read();
    if (state.hidden) {
      running = false;
      return;
    }
    const still = state.phase === "off" || state.phase === "lost";
    const gap = state.light ? GAP.light : calm.matches ? GAP.calm : state.phase === "waiting" || still ? GAP.waiting : GAP.live;
    // Karenin saati, `rest` içinde okunan saatten bir an geride olabilir; eksi süre çizimi bozup durduruyordu.
    const dt = Math.min(0.1, Math.max(0, time - last) / 1000);
    last = time;
    if (worn !== skinKey(state.skin)) {
      worn = skinKey(state.skin);
      figure = figureOf(state.skin);
    }
    if (figure instanceof VelmorEye) figure.gaze = state.gaze;
    const rested = figure?.step(state.phase, state.level, state.working, dt, calm.matches) ?? true;
    const arrived = settle(LOOK[state.phase], still ? 0 : state.level, dt) && rested;
    alarm = Math.max(0, alarm - dt / ALARM_SECONDS);
    if (!calm.matches) {
      clock += dt;
      if (!still) drift(clock);
      angle = (angle + dt * now.spin) % TURN;
      // Dururken halka simgedeki duruşuna döner.
      if (still) angle += (Math.round(angle / (TURN / 3)) * (TURN / 3) - angle) * Math.min(1, dt * 7);
    }
    if (size) {
      draw();
      stale = false;
    }
    if (still && arrived && !alarm && level < 0.01 && !stale) rest();
    else next(gap);
  };

  /** Sıradaki çizim; aradaki ekran karelerinde sayfa hiç uyandırılmaz. */
  function next(gap: number): void {
    setTimeout(() => requestAnimationFrame(frame), Math.max(0, gap - FRAME_MS - (performance.now() - last)));
  }

  /**
   * Mikrofon kapalıyken resim değişmez: hiç çizilmez, yalnızca durum yoklanır. Kameranın gördüğü kişi yerinden oynayınca
   * göz uyanıp ona döner; kıpırdamadan oturan kişi için boşuna çizilmez.
   */
  function rest(): void {
    const key = ({ phase, working, skin, gaze }: ReactorState) => `${phase} ${working} ${skinKey(skin)} ${phase === "off" && !!gaze}`;
    const first = read();
    const before = key(first);
    const strayed = ({ phase, gaze }: ReactorState) => phase === "off" && !!gaze && !!first.gaze && Math.hypot(gaze.x - first.gaze.x, gaze.y - first.gaze.y) > GAZE_WAKES;
    const look = () => {
      const state = read();
      if (state.hidden) running = false;
      else if (key(state) === before && !strayed(state) && !alarm && !stale) setTimeout(look, state.gaze ? GAZE_REST_MS : REST_MS);
      else {
        last = performance.now();
        requestAnimationFrame(frame);
      }
    };
    setTimeout(look, first.gaze ? GAZE_REST_MS : REST_MS);
  }

  requestAnimationFrame(frame);
  return {
    wake() {
      if (running) return;
      running = true;
      requestAnimationFrame(frame);
    },
    alert() {
      alarm = 1;
      figure?.alert();
    },
  };
}
