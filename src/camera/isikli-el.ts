/**
 * Işıklı el: kemik çizgileri yerine elin yumuşak dış hattı, içinde hafif parıltı, parmak uçlarında küçük ışık.
 * MediaPipe'ın 21 noktasından çizilir (0 bilek; 1-4 baş, 5-8 işaret, 9-12 orta, 13-16 yüzük, 17-20 serçe parmak).
 *
 * Hafif kalması için: bulanıklık (`blur`, `shadowBlur`) yok; bütün el tek yoldur, kenarı üç kez çizilip içi silinir.
 * Bu küçük bir ara tuvalde yapılır, asıl tuvale tek resim olarak basılır. `design/isikli-el.ts` dosyasının aynısıdır; çizim orada değişirse buraya kopyalanır.
 */
export interface Nokta { x: number; y: number }
export interface ElBicimi {
  /** Kenar çizgisi: bilekten parmak uçlarına */
  cizgi: readonly [string, string];
  /** Kenarın dışındaki ışıma ve içteki parıltı (r g b) */
  isik: string;
  /** Parmak ucundaki ışık (r g b) */
  uc: string;
}
/** Kullanıcının eli: lavanta, uçları sıcak */
export const KULLANICI: ElBicimi = { cizgi: ["#A98BFF", "#F4ECFF"], isik: "157 116 255", uc: "255 236 205" };
/** Velmor'un eli (taş kağıt makas, el alıştırması): daha koyu mor */
export const VELMOR: ElBicimi = { cizgi: ["#6D3FE0", "#A56BFF"], isik: "122 60 255", uc: "201 166 255" };

/** Parmakların yarı kalınlığı, elin boyuna (bilek, orta parmağın kökü) oranla: kökte ve uçta */
const KALIN: [number, number][] = [[0.135, 0.088], [0.118, 0.076], [0.12, 0.078], [0.114, 0.074], [0.1, 0.064]];
/** Işımanın katları: kenar çizgisinin kaç katı kalın, ne kadar görünür */
const ISIMA = [[11, 0.08], [6, 0.15]] as const;
const ARA = 3;
/** Ara tuvalin en uzun kenarı (piksel); büyük el biraz büyütülerek basılır, ışıkta fark edilmez. */
const EN_COK = 340;
const EN_COK_SADE = 200;
let ara: HTMLCanvasElement | undefined;

/** Çizimi küçük bir ara tuvalde yapar, sonucu asıl tuvale tek resim olarak basar. */
function katman(g: CanvasRenderingContext2D, [x0, y0, x1, y1]: [number, number, number, number], enCok: number, soluk: number, ciz: (c: CanvasRenderingContext2D, olcek: number) => void): void {
  const olcek = Math.min(olcegi(g), enCok / Math.max(x1 - x0, y1 - y0));
  const en = Math.ceil((x1 - x0) * olcek), yuk = Math.ceil((y1 - y0) * olcek);
  const tuval = (ara ??= document.createElement("canvas"));
  if (tuval.width < en) tuval.width = en;
  if (tuval.height < yuk) tuval.height = yuk;
  const c = tuval.getContext("2d")!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "source-over";
  c.clearRect(0, 0, en + 1, yuk + 1);
  c.setTransform(olcek, 0, 0, olcek, -x0 * olcek, -y0 * olcek);
  c.lineJoin = c.lineCap = "round";
  ciz(c, olcek);
  const once = g.globalAlpha;
  g.globalAlpha = once * soluk;
  g.drawImage(tuval, 0, 0, en, yuk, x0, y0, en / olcek, yuk / olcek);
  g.globalAlpha = once;
}

/**
 * Noktalar tuvalin birimindedir. `parlak` 0-1: baş ve işaret parmağı birleşince 1. `soluk` 0-1: emin olunmayan elde düşer.
 * `sade`: yavaş bilgisayar için yalnızca dış hat; ışıma, parıltı ve uç ışıkları yok.
 */
export function isikliEl(g: CanvasRenderingContext2D, p: readonly Nokta[], { bicim = KULLANICI, parlak = 0, soluk = 1, sade = false } = {}): void {
  const bilek = p[0]!, orta = p[9]!;
  // Avuç yandan görününce boyu kısalır, eni kısalmaz; büyüğü alınır ki parmaklar incelmesin.
  const boy = Math.max(Math.hypot(orta.x - bilek.x, orta.y - bilek.y), 1.35 * Math.hypot(p[5]!.x - p[17]!.x, p[5]!.y - p[17]!.y));
  if (!(boy > 0)) return;
  const ek = boy * 0.5;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  x0 -= ek; y0 -= ek; x1 += ek; y1 += ek;
  katman(g, [x0, y0, x1, y1], sade ? EN_COK_SADE : EN_COK, soluk, (c, olcek) => elCiz(c, p, boy, olcek, bicim, parlak, sade));
}

function elCiz(c: CanvasRenderingContext2D, p: readonly Nokta[], boy: number, olcek: number, bicim: ElBicimi, parlak: number, sade: boolean): void {
  const bilek = p[0]!, orta = p[9]!;
  const el = hat(p, boy);
  const [yx, yy] = [(orta.x - bilek.x) / boy, (orta.y - bilek.y) / boy];
  const gecis = (renkler: [number, string][], bas: number, son: number) => {
    const r = c.createLinearGradient(bilek.x + yx * boy * bas, bilek.y + yy * boy * bas, bilek.x + yx * boy * son, bilek.y + yy * boy * son);
    for (const [k, renk] of renkler) r.addColorStop(k, renk);
    return r;
  };
  // Küçük çizimde hat kaybolmasın: en az iki ekran pikseli.
  const ince = Math.max(boy * 0.027, 2 / olcek);
  // Dışa doğru sönen ışıma; içte kalan yarısı aşağıda silinir. Bütün renkler bilekte söner, el keskin bitmez.
  if (!sade) for (const [kat, k] of ISIMA) {
    c.strokeStyle = gecis([[0, `rgb(${bicim.isik} / 0)`], [0.3, `rgb(${bicim.isik} / ${k * (1 + parlak * 0.6)})`]], -0.34, 1.7);
    c.lineWidth = ince * kat;
    c.stroke(el);
  }
  c.strokeStyle = gecis([[0, `rgb(${bicim.isik} / 0)`], [0.3, bicim.cizgi[0]], [1, bicim.cizgi[1]]], -0.34, 1.7);
  c.lineWidth = ince * 2;
  c.stroke(el);
  c.globalCompositeOperation = "destination-out";
  c.fillStyle = "#000";
  c.fill(el);
  // Kapanan parmaklar kendi uçlarının ince hattıyla seçilir; üstlerinden geçen başparmak onları örter.
  const kapali = [0, 1, 2, 3, 4].map((i) => kapandi(p, i, boy));
  c.globalCompositeOperation = "source-over";
  c.strokeStyle = bicim.cizgi[1];
  c.globalAlpha = 0.55;
  c.lineWidth = ince * 0.9;
  c.beginPath();
  for (let i = 1; i < 5; i++) if (kapali[i]) ucHatti(c, p, i, boy);
  c.stroke();
  if (kapali[0]) {
    c.globalAlpha = 1;
    c.globalCompositeOperation = "destination-out";
    c.beginPath();
    ucHatti(c, p, 0, boy);
    c.fill();
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 0.8;
    c.stroke();
  }
  c.globalAlpha = 1;
  if (sade) return;
  // İçerideki parıltı avuçta en açık, parmaklara doğru söner.
  c.globalCompositeOperation = "destination-over";
  c.fillStyle = gecis([[0, `rgb(${bicim.isik} / 0)`], [0.42, `rgb(${bicim.isik} / ${0.32 + parlak * 0.16})`], [1, `rgb(${bicim.isik} / 0.08)`]], -0.34, 2);
  c.fill(el);
  c.globalCompositeOperation = "source-over";
  for (let i = 0; i < 5; i++) if (!kapali[i]) isik(c, p[i * 4 + 4]!, boy * (0.14 + (i < 2 ? parlak * 0.09 : 0)), bicim.uc);
}

function olcegi(g: CanvasRenderingContext2D): number {
  const m = g.getTransform();
  return Math.hypot(m.a, m.b) || 1;
}

/** Parmak ucunun ışığı renk başına bir kez çizilir, sonra yalnızca basılır. */
const uclar = new Map<string, HTMLCanvasElement>();
function isik(c: CanvasRenderingContext2D, { x, y }: Nokta, r: number, renk: string): void {
  let u = uclar.get(renk);
  if (!u) {
    u = document.createElement("canvas");
    u.width = u.height = 64;
    const b = u.getContext("2d")!, f = b.createRadialGradient(32, 32, 0, 32, 32, 32);
    f.addColorStop(0, `rgb(${renk} / 1)`);
    f.addColorStop(0.24, `rgb(${renk} / 0.85)`);
    f.addColorStop(0.42, `rgb(${renk} / 0.24)`);
    f.addColorStop(1, `rgb(${renk} / 0)`);
    b.fillStyle = f;
    b.fillRect(0, 0, 64, 64);
    uclar.set(renk, u);
  }
  c.drawImage(u, x - r, y - r, r * 2, r * 2);
}

/** Avuç ve parmaklar tek yolda: parmak başına bir şerit. Hepsi aynı yöne döner; üst üste gelen yerler birbirini silmez. */
function hat(p: readonly Nokta[], boy: number): Path2D {
  const yol = new Path2D();
  avuc(yol, p, boy);
  for (let i = 0; i < 5; i++) {
    const [kok, uc] = KALIN[i]!;
    const [a, b, d, e] = [p[i * 4 + 1]!, p[i * 4 + 2]!, p[i * 4 + 3]!, p[i * 4 + 4]!];
    const once: Nokta = i ? { x: a.x + (p[0]!.x - a.x) * 0.3, y: a.y + (p[0]!.y - a.y) * 0.3 } : p[0]!;
    const dizi = [once, a, b, d, e, e];
    const orta: Nokta[] = [];
    for (let s = 0; s < 3; s++) for (let k = s ? 1 : 0; k <= ARA; k++) orta.push(egri(dizi[s]!, dizi[s + 1]!, dizi[s + 2]!, dizi[s + 3]!, k / ARA));
    const son = orta.length - 1;
    const kalin = (n: number) => boy * (kok + (uc - kok) * Math.sqrt(n / son));
    // Sol kenar uca, yuvarlak uç, sağ kenar geri
    const sag: number[] = [];
    let nx = 0, ny = 0, bas = 0;
    for (let n = 0; n <= son; n++) {
      const q = orta[n]!, o = orta[Math.max(0, n - 1)]!, z = orta[Math.min(son, n + 1)]!, r = kalin(n);
      const u = Math.hypot(z.x - o.x, z.y - o.y);
      if (u > boy * 0.01) [nx, ny] = [(z.y - o.y) / u, -(z.x - o.x) / u];
      if (n) yol.lineTo(q.x + nx * r, q.y + ny * r);
      else {
        bas = Math.atan2(ny, nx);
        yol.moveTo(q.x + nx * r, q.y + ny * r);
      }
      sag.push(q.x - nx * r, q.y - ny * r);
    }
    const aci = Math.atan2(ny, nx);
    yol.arc(e.x, e.y, boy * uc, aci, aci + Math.PI);
    for (let n = son; n >= 0; n--) yol.lineTo(sag[n * 2]!, sag[n * 2 + 1]!);
    yol.arc(orta[0]!.x, orta[0]!.y, kalin(0), bas + Math.PI, bas + Math.PI * 2);
    yol.closePath();
    // Keskin bükülen eklemin dışı köşeli kalmasın.
    for (const [o, q, z, n] of [[a, b, d, ARA], [b, d, e, ARA * 2]] as const) {
      if ((q.x - o.x) * (z.x - q.x) + (q.y - o.y) * (z.y - q.y) > 0) continue;
      yol.moveTo(q.x + kalin(n), q.y);
      yol.arc(q.x, q.y, kalin(n), 0, Math.PI * 2);
    }
  }
  return yol;
}

/** Bilek, başparmak kökü ve parmak kökleri; parmak araları hafif perdeli, köşeleri yuvarlak */
function avuc(yol: Path2D, p: readonly Nokta[], boy: number): void {
  const [bilek, isaret, serce] = [p[0]!, p[5]!, p[17]!];
  const u = Math.hypot(serce.x - isaret.x, serce.y - isaret.y) || 1;
  // Avucun eni yönü; el yan dönünce bilek de daralır.
  const [sx, sy] = [(serce.x - isaret.x) / u, (serce.y - isaret.y) / u];
  const w = Math.min(boy * 0.25, u * 0.4);
  const [gx, gy] = [(bilek.x - p[9]!.x) * 0.42, (bilek.y - p[9]!.y) * 0.42];
  const perde = (a: number): Nokta => {
    const [m, n, k, l] = [p[a]!, p[a + 4]!, p[a + 1]!, p[a + 5]!];
    return { x: (m.x + n.x) / 2 + (k.x + l.x - m.x - n.x) * 0.13, y: (m.y + n.y) / 2 + (k.y + l.y - m.y - n.y) * 0.13 };
  };
  const dis = (q: Nokta, k: number): Nokta => ({ x: q.x + sx * boy * k, y: q.y + sy * boy * k });
  const orta = (a: Nokta, b: Nokta, k: number): Nokta => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  const n = [
    { x: bilek.x - sx * w + gx, y: bilek.y - sy * w + gy }, { x: bilek.x - sx * w, y: bilek.y - sy * w },
    p[1]!, orta(p[2]!, isaret, 0.42), dis(isaret, -0.13), perde(5), perde(9), perde(13), dis(serce, 0.12),
    dis(orta(serce, bilek, 0.5), 0.13), { x: bilek.x + sx * w, y: bilek.y + sy * w }, { x: bilek.x + sx * w + gx, y: bilek.y + sy * w + gy },
  ];
  let alan = 0;
  n.forEach((a, i) => { const b = n[(i + 1) % n.length]!; alan += a.x * b.y - b.x * a.y; });
  if (alan < 0) n.reverse();
  n.forEach((a, i) => {
    const b = n[(i + 1) % n.length]!, m = orta(a, b, 0.5);
    if (i) yol.quadraticCurveTo(a.x, a.y, m.x, m.y);
    else { const o = orta(n.at(-1)!, a, 0.5); yol.moveTo(o.x, o.y); yol.quadraticCurveTo(a.x, a.y, m.x, m.y); }
  });
  yol.closePath();
}

/** Parmağın ucu avuca dönmüş mü? Başparmakta: parmakların üstüne yatmış mı? */
function kapandi(p: readonly Nokta[], i: number, boy: number): boolean {
  const uzak = (a: Nokta, b: Nokta) => Math.hypot(a.x - b.x, a.y - b.y);
  if (!i) return uzak(p[4]!, p[9]!) < boy * 0.5;
  return uzak(p[i * 4 + 4]!, p[0]!) < uzak(p[i * 4 + 2]!, p[0]!) && uzak(p[i * 4 + 4]!, p[i * 4 + 1]!) < boy * 0.48;
}

/** Parmağın son yarısının çevresi: iki kenar ve yuvarlak uç */
function ucHatti(c: CanvasRenderingContext2D, p: readonly Nokta[], i: number, boy: number): void {
  const a = p[i * 4 + 2]!, b = p[i * 4 + 4]!, r = boy * (i ? KALIN[i]![0] * 0.86 : 0.1);
  const aci = Math.atan2(b.y - a.y, b.x - a.x);
  const [nx, ny] = [Math.sin(aci) * r, -Math.cos(aci) * r];
  const [bx, by] = [a.x + (b.x - a.x) * 0.3, a.y + (b.y - a.y) * 0.3];
  c.moveTo(bx + nx, by + ny);
  c.lineTo(b.x + nx, b.y + ny);
  c.arc(b.x, b.y, r, aci - Math.PI / 2, aci + Math.PI / 2);
  c.lineTo(bx - nx, by - ny);
}

/** Catmull-Rom: noktalardan geçen yumuşak eğri */
function egri(a: Nokta, b: Nokta, c: Nokta, d: Nokta, t: number): Nokta {
  const f = (p: number, q: number, r: number, s: number) => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
  return { x: f(a.x, b.x, c.x, d.x), y: f(a.y, b.y, c.y, d.y) };
}

// ---- Kamera yokken: öğreten çizimler ve oyun menüsü için hazır duruşlar ----

export type Durus = "open" | "point" | "pinch" | "fist" | "scissors" | "three" | "rock" | "call" | "thumb" | "right";
const KOK: Nokta[] = [{ x: -0.3, y: -0.4 }, { x: -0.25, y: -0.98 }, { x: 0, y: -1 }, { x: 0.22, y: -0.94 }, { x: 0.41, y: -0.82 }];
const UZUN = [0.62, 0.86, 0.96, 0.88, 0.68];
/** Açık parmakların yönü (derece; 0 yukarı, eksi başparmak tarafı) */
const YON = [-50, -14, -2, 9, 22];
const ACIK: Record<Exclude<Durus, "pinch" | "thumb" | "right">, string> = { open: "01234", point: "1", fist: "", scissors: "12", three: "123", rock: "14", call: "04" };

/** Duruşun 21 noktası: bilek 0,0; bilekten orta parmağın köküne 1; parmaklar yukarı, başparmak solda */
export function durus(ad: Durus): Nokta[] {
  const p: Nokta[] = [{ x: 0, y: 0 }];
  const acik = ad === "pinch" ? "234" : ad === "right" ? "134" : ad === "thumb" ? "" : ACIK[ad];
  for (let i = 0; i < 5; i++) {
    const k = KOK[i]!, l = UZUN[i]!;
    const git = (aci: number, ...boylar: [number, number][]) => {
      let q = k;
      p.push(q);
      for (const [b, don] of boylar) {
        aci += don;
        q = { x: q.x + Math.sin((aci * Math.PI) / 180) * b * l, y: q.y - Math.cos((aci * Math.PI) / 180) * b * l };
        p.push(q);
      }
    };
    const nokta = (...n: [number, number][]) => p.push(k, ...n.map(([x, y]) => ({ x, y })));
    if ((ad === "pinch" && i === 1) || (ad === "right" && i === 2)) nokta(...(i === 1 ? [[-0.42, -1.4], [-0.62, -1.48], [-0.72, -1.26]] : [[-0.1, -1.44], [-0.42, -1.5], [-0.66, -1.26]]) as [number, number][]);
    else if (!i && (ad === "pinch" || ad === "right")) nokta([-0.56, -0.7], [-0.7, -0.96], [-0.74, -1.2]);
    else if (!i && ad === "thumb") nokta([-0.42, -0.84], [-0.44, -1.2], [-0.42, -1.52]);
    else if (acik.includes(String(i))) git(YON[i]! * (ad === "scissors" ? 1.3 : 1) + (ad === "call" && i ? 14 : 0), [i ? 0.46 : 0.42, 0], [0.3, i ? 1 : 12], [0.24, i ? 2 : 8]);
    // Kapalı: parmak yukarı bükülür, ucu avuca döner. Başparmak üstlerinden geçer.
    else if (i) nokta([k.x * 1.02, k.y - 0.2], [k.x * 0.94, k.y + 0.02], [k.x * 0.9, k.y + 0.24]);
    else nokta([-0.4, -0.66], [-0.2, -0.7], [0.04, -0.66]);
  }
  return p;
}

/** Duruşu tuvale yerleştirir: (x, y) bilektir, `boy` bilekten orta parmağın köküne uzunluk */
export function yerlestir(p: readonly Nokta[], x: number, y: number, boy: number, { don = 0, ters = false } = {}): Nokta[] {
  const [c, s] = [Math.cos(don) * boy, Math.sin(don) * boy];
  return p.map((q) => { const qx = ters ? -q.x : q.x; return { x: x + qx * c - q.y * s, y: y + qx * s + q.y * c }; });
}

/**
 * Kaçınma'nın tanıtımındaki oyuncu: baş ve omuzlar, elle aynı ışıkla. (x, y) çenenin üstü, birim `person` ile aynı
 * (`oyun/ogret.ts`); `down` 0 dik, 1 eğilmiş. `lean` başın yana eğimi.
 */
export function isikliKisi(g: CanvasRenderingContext2D, x: number, y: number, down: number, lean = 0, { bicim = KULLANICI, sade = false } = {}): void {
  y += down * 62;
  katman(g, [x - 90, y - 60, x + 90, y + 190], sade ? EN_COK_SADE : EN_COK, 1, (c, olcek) => {
    c.translate(x, y);
    const govde = new Path2D();
    govde.moveTo(-64, 184);
    govde.bezierCurveTo(-66, 92, -60, 74, -17, 60);
    govde.quadraticCurveTo(-11, 57, -11, 46);
    govde.lineTo(-11, 28);
    govde.lineTo(11, 28);
    govde.lineTo(11, 46);
    govde.quadraticCurveTo(11, 57, 17, 60);
    govde.bezierCurveTo(60, 74, 66, 92, 64, 184);
    govde.closePath();
    const aci = lean * 0.2;
    govde.moveTo(27 * Math.cos(aci), 6 + 27 * Math.sin(aci));
    govde.ellipse(0, 6, 27, 34, aci, 0, Math.PI * 2);
    const ince = Math.max(2.2, 2 / olcek);
    const gecis = (renkler: [number, string][]) => {
      const r = c.createLinearGradient(0, 178, 0, -34);
      for (const [k, renk] of renkler) r.addColorStop(k, renk);
      return r;
    };
    const isik = (k: number) => `rgb(${bicim.isik} / ${k})`;
    if (!sade) for (const [kat, k] of ISIMA) {
      c.strokeStyle = gecis([[0, isik(0)], [0.4, isik(k)]]);
      c.lineWidth = ince * kat;
      c.stroke(govde);
    }
    c.strokeStyle = gecis([[0, isik(0)], [0.4, bicim.cizgi[0]], [1, bicim.cizgi[1]]]);
    c.lineWidth = ince * 2;
    c.stroke(govde);
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = "#000";
    c.fill(govde);
    c.globalCompositeOperation = "destination-over";
    if (!sade) {
      c.fillStyle = gecis([[0, isik(0)], [0.5, isik(0.34)], [1, isik(0.14)]]);
      c.fill(govde);
    }
    // Yüz yumuşak kalsın: iki küçük nokta ve hafif gülüş
    c.globalCompositeOperation = "source-over";
    c.translate(0, 6);
    c.rotate(aci);
    c.strokeStyle = c.fillStyle = bicim.cizgi[1];
    c.lineWidth = ince;
    c.beginPath();
    c.arc(0, 5, 9, 0.5, Math.PI - 0.5);
    c.stroke();
    for (const k of [-1, 1]) {
      c.beginPath();
      c.arc(k * 10, -2, 2.4, 0, Math.PI * 2);
      c.fill();
    }
  });
}
