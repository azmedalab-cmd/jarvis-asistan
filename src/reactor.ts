import type { Phase } from "./assistant";

const LOOK: Record<Phase, { color: [number, number, number]; speed: number; glow: number }> = {
  off: { color: [92, 122, 145], speed: 0.12, glow: 0.25 },
  lost: { color: [150, 110, 80], speed: 0.12, glow: 0.25 },
  waiting: { color: [72, 178, 214], speed: 0.3, glow: 0.5 },
  hearing: { color: [120, 226, 255], speed: 0.7, glow: 0.95 },
  thinking: { color: [255, 184, 92], speed: 2.1, glow: 0.8 },
  speaking: { color: [150, 232, 255], speed: 0.9, glow: 1 },
};

/** Ark reaktörü: her halka bir şeyi gösterir - dış halka durumu, iç dilimler sesi. Gizliyken hiç kare istemez; `wake` yeniden başlatır. */
export function startReactor(canvas: HTMLCanvasElement, read: () => { phase: Phase; level: number; hidden: boolean }): { wake(): void } {
  const g = canvas.getContext("2d")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let angle = 0;
  let level = 0;
  let last = performance.now();
  const color: [number, number, number] = [...LOOK.off.color];
  let glow = LOOK.off.glow;

  let running = true;
  const frame = (now: number) => {
    const state = read();
    if (state.hidden) {
      running = false;
      return;
    }
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    // Boştayken 60 kare çizip pili tüketme.
    if ((state.phase === "off" || state.phase === "lost" || calm.matches) && now - last < 90) return;
    if (state.phase === "waiting" && now - last < 40) return;
    last = now;

    const size = canvas.clientWidth;
    if (!size) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(size * dpr)) canvas.width = canvas.height = Math.round(size * dpr);
    const look = LOOK[state.phase];
    const ease = Math.min(1, dt * 6);
    for (let i = 0; i < 3; i++) color[i]! += (look.color[i]! - color[i]!) * ease;
    glow += (look.glow - glow) * ease;
    level += (state.level - level) * Math.min(1, dt * 14);
    if (!calm.matches) angle += dt * look.speed;

    const paint = (a: number) => `rgba(${color.map(Math.round).join(",")},${a})`;
    const R = (size / 2) * 0.94;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    g.translate(size / 2, size / 2);

    const halo = g.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
    halo.addColorStop(0, paint(0.3 * glow + 0.3 * level));
    halo.addColorStop(0.45, paint(0.08 * glow));
    halo.addColorStop(1, paint(0));
    g.fillStyle = halo;
    g.beginPath();
    g.arc(0, 0, R, 0, 7);
    g.fill();

    const arc = (r: number, from: number, to: number, width: number, alpha: number) => {
      g.strokeStyle = paint(alpha);
      g.lineWidth = width;
      g.beginPath();
      g.arc(0, 0, r, from, to);
      g.stroke();
    };

    // Dış ölçek çizgileri
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2 + angle * 0.15;
      const long = i % 6 === 0;
      g.strokeStyle = paint(long ? 0.55 : 0.22);
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(Math.cos(a) * R * (long ? 0.9 : 0.93), Math.sin(a) * R * (long ? 0.9 : 0.93));
      g.lineTo(Math.cos(a) * R * 0.97, Math.sin(a) * R * 0.97);
      g.stroke();
    }
    arc(R * 0.82, angle, angle + 1.7, R * 0.022, 0.85);
    arc(R * 0.82, angle + 2.4, angle + 3.1, R * 0.022, 0.45);
    arc(R * 0.82, angle + 3.9, angle + 5.6, R * 0.022, 0.65);
    arc(R * 0.72, 0, 7, 1, 0.25);
    arc(R * 0.7, -angle * 1.4, -angle * 1.4 + 0.9, 2, 0.7);
    arc(R * 0.7, -angle * 1.4 + Math.PI, -angle * 1.4 + Math.PI + 0.9, 2, 0.7);

    // Reaktör dilimleri sesle büyür
    const parts = 10;
    for (let i = 0; i < parts; i++) {
      const a = (i / parts) * Math.PI * 2 - Math.PI / 2;
      const wave = level * (0.65 + 0.35 * Math.sin(now / 95 + i * 1.7));
      const inner = R * 0.36;
      const outer = R * (0.49 + 0.12 * wave);
      g.fillStyle = paint(0.16 + 0.5 * glow * (0.35 + 0.65 * wave));
      g.beginPath();
      g.arc(0, 0, outer, a - 0.25, a + 0.25);
      g.arc(0, 0, inner, a + 0.25, a - 0.25, true);
      g.closePath();
      g.fill();
    }
    arc(R * 0.31, 0, 7, 1.5, 0.6);

    const core = g.createRadialGradient(0, 0, 0, 0, 0, R * (0.24 + 0.05 * level));
    core.addColorStop(0, `rgba(255,255,255,${0.35 + 0.6 * glow})`);
    core.addColorStop(0.4, paint(0.75 * glow + 0.1));
    core.addColorStop(1, paint(0));
    g.fillStyle = core;
    g.beginPath();
    g.arc(0, 0, R * 0.3, 0, 7);
    g.fill();
  };
  requestAnimationFrame(frame);
  return {
    wake() {
      if (running) return;
      running = true;
      requestAnimationFrame(frame);
    },
  };
}
