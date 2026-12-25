/**
 * Hareketlerin ölçütleri: nereden bakılır, tekrar nasıl sayılır, ne yanlıştır. Sayılar derecedir ve hepsi burada durur;
 * kararı `coach.ts` verir. Doğru yapılışı `figure.ts` gösterir ve test ikisini karşılaştırır.
 */
import { angleAt, BODY, type Body, type BodyPart } from "../camera/stage";
import type { ExerciseId } from "./figure";
import { translated } from "../i18n";

export type View = "front" | "side";
type Side = "left" | "right";
/** Çizilen kemik */
export type Segment = readonly [BodyPart, BodyPart];
/** Yanlış yerin gitmesi gereken yön; ekranda ok olur. Birimi gövde boyudur. */
export interface Push {
  part: BodyPart;
  x: number;
  y: number;
}

const SEEN = 0.5;
const deg = (r: number) => (r * 180) / Math.PI;
const part = (side: Side, name: "Shoulder" | "Elbow" | "Wrist" | "Hip" | "Knee" | "Ankle" | "Toe" | "Heel"): BodyPart => `${side}${name}`;
const other = (side: Side): Side => (side === "left" ? "right" : "left");

/** Tek karedeki bedenin ölçüleri. Yerler görüntünün boyuna oranlıdır, yani enine ve boyuna aynı birimdir. */
export class Reading {
  constructor(
    readonly body: Body,
    private aspect: number,
    /** Yandan duranın baktığı yön: 1 ekranın sağı, -1 solu */
    readonly facing: 1 | -1 = 1,
  ) {}

  at(p: BodyPart): { x: number; y: number } {
    const { x, y } = this.body.points[BODY[p]]!;
    return { x: x * this.aspect, y };
  }
  sure(...parts: BodyPart[]): boolean {
    return parts.every((p) => this.body.points[BODY[p]]!.seen >= SEEN);
  }
  /** Eklemin üç boyutlu açısı: düz kolda 180. Kameranın bakışından etkilenmez. */
  angle(a: BodyPart, b: BodyPart, c: BodyPart): number {
    const { world } = this.body;
    return angleAt(world[BODY[a]]!, world[BODY[b]]!, world[BODY[c]]!);
  }
  /** Ekranda `from` noktasından bakınca `a` ile `b` arasındaki açı */
  between(from: BodyPart, a: BodyPart, b: BodyPart): number {
    const [o, p, q] = [this.at(from), this.at(a), this.at(b)];
    const turn = deg(Math.atan2(p.y - o.y, p.x - o.x) - Math.atan2(q.y - o.y, q.x - o.x));
    return Math.abs(((turn + 540) % 360) - 180);
  }
  /** Yandan bakınca bükülme ekranda açıkça görünür; modelin derinlik tahmini onu az gösterir, büküğü sayılır. */
  private bend(a: BodyPart, b: BodyPart, c: BodyPart, view?: View): number {
    return view === "side" ? Math.min(this.angle(a, b, c), this.between(b, a, c)) : this.angle(a, b, c);
  }
  elbow(side: Side, view?: View): number {
    return this.bend(part(side, "Shoulder"), part(side, "Elbow"), part(side, "Wrist"), view);
  }
  knee(side: Side, view?: View): number {
    return this.bend(part(side, "Hip"), part(side, "Knee"), part(side, "Ankle"), view);
  }

  private middle(name: "Shoulder" | "Hip"): { x: number; y: number } {
    const [l, r] = [this.at(part("left", name)), this.at(part("right", name))];
    return { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 };
  }
  /** Gövdenin ekrandaki boyu */
  get trunk(): number {
    const [s, h] = [this.middle("Shoulder"), this.middle("Hip")];
    return Math.hypot(s.x - h.x, s.y - h.y) || 1e-6;
  }
  /** Omuzların arası gövdenin kaç katı: karşıdan ~0,7, yandan ~0; arkası dönükse eksi */
  get breadth(): number {
    const [l, r] = [this.at("leftShoulder"), this.at("rightShoulder")];
    return (Math.sign(r.x - l.x) * Math.hypot(r.x - l.x, r.y - l.y)) / this.trunk;
  }
  /** Yandan bakınca gövdenin öne eğikliği: 0 dik, artı öne, eksi geriye. Yerde yatanda ~90 */
  get lean(): number {
    const [s, h] = [this.middle("Shoulder"), this.middle("Hip")];
    return deg(Math.atan2((s.x - h.x) * this.facing, h.y - s.y));
  }
  /** Karşıdan bakınca gövdenin yana yatması: artı ekranın sağına */
  get tilt(): number {
    const [s, h] = [this.middle("Shoulder"), this.middle("Hip")];
    return deg(Math.atan2(s.x - h.x, h.y - s.y));
  }
  /** Yandan duranın kameraya yakın tarafı; uzaktaki kol ve bacak gövdenin arkasında kalır. */
  get near(): Side {
    return this.facing > 0 ? "left" : "right";
  }
  /** Açık adımda öndeki bacak */
  get lead(): Side {
    return (this.at("leftAnkle").x - this.at("rightAnkle").x) * this.facing > 0 ? "left" : "right";
  }
  /** Kalçanın omuz ile ayak bileği (görünmüyorsa diz) arasındaki çizgiden sapması: artı sarkmış, eksi havada (derece) */
  get sag(): number {
    const end = part(this.near, this.sure(part(this.near, "Ankle")) ? "Ankle" : "Knee");
    const [s, h, e] = [this.at(part(this.near, "Shoulder")), this.at(part(this.near, "Hip")), this.at(end)];
    const line = s.y + ((h.x - s.x) / (e.x - s.x || 1e-6)) * (e.y - s.y);
    return (180 - this.between(part(this.near, "Hip"), part(this.near, "Shoulder"), end)) * Math.sign(h.y - line);
  }
  /** İki yerin arası, gövde boyu olarak */
  far(a: BodyPart, b: BodyPart): number {
    return Math.hypot(this.at(a).x - this.at(b).x, this.at(a).y - this.at(b).y) / this.trunk;
  }
}

export interface Check {
  id: string;
  /** Ekranda ve seste kısa düzeltme */
  text: string;
  /** Yalnızca bu yönden bakınca anlaşılır; boşsa her yönden */
  view?: View;
  /** Hareketin en az bu kadarı yapılmışken bakılır (0-1) */
  from?: number;
  needs(r: Reading): BodyPart[];
  /** 1 ve üstü yanlış; 0,75'in altına inince düzelmiş sayılır. `rest`: aynı kişinin başlangıç duruşu */
  wrong(r: Reading, rest: Rest): number;
  limbs(r: Reading): Segment[];
  push?(r: Reading): Push | null;
}
/** Kişinin hareketten önceki kendi duruşu: kamera biraz eğik olsa da sallanma doğru ölçülür. */
export interface Rest {
  lean: number;
  tilt: number;
}

export interface Exercise {
  id: ExerciseId;
  name: string;
  /** Sayma birimi: tekrar ya da doğru duruşta geçen saniye */
  unit: "rep" | "second";
  /** En iyi bu yönden görünür; ilk açılışta model de böyle durur. */
  view: View;
  /** Öbür yönden de sayılabilir. */
  anyView?: true;
  /** Yerde yapılır */
  floor?: true;
  /** Programda önerilen ilk miktar */
  amount: number;
  /** Başlamak için kısa yol tarifi */
  start: string;
  /** Görünmeden sayılamayan yerler */
  needs(r: Reading, view: View): BodyPart[];
  /** Görünürse daha çok hata bulunur; görünmüyorsa yalnızca söylenir. */
  wants?(r: Reading): BodyPart[];
  /** Öbür yönden de sayılır ama bu yönden daha çok hata bulunur; öyle duruyorsa söylenir. */
  turn?: string;
  /** 0 başlangıç, 1 doğru yapılışın en uç noktası */
  progress(r: Reading, view: View): number;
  /** Yarım kalan tekrarda söylenen; dönüşü yarım kalan için `back` */
  short: string;
  back?: string;
  moving(r: Reading, view: View): Segment[];
  /** Önem sırasıyla */
  checks: Check[];
}

const ratio = (value: number, from: number, to: number) => (value - from) / (to - from);
const arm = (s: Side): Segment[] => [[part(s, "Shoulder"), part(s, "Elbow")], [part(s, "Elbow"), part(s, "Wrist")]];
const upperArm = (s: Side): Segment => [part(s, "Shoulder"), part(s, "Elbow")];
const forearm = (s: Side): Segment => [part(s, "Elbow"), part(s, "Wrist")];
const leg = (s: Side): Segment[] => [[part(s, "Hip"), part(s, "Knee")], [part(s, "Knee"), part(s, "Ankle")]];
const flank = (s: Side): Segment => [part(s, "Shoulder"), part(s, "Hip")];
const TRUNK: Segment[] = [["leftShoulder", "rightShoulder"], ["leftHip", "rightHip"], flank("left"), flank("right")];
const TRUNK_PARTS: BodyPart[] = ["leftShoulder", "rightShoulder", "leftHip", "rightHip"];
const armParts = (s: Side): BodyPart[] => [part(s, "Shoulder"), part(s, "Elbow"), part(s, "Wrist"), part(s, "Hip")];
const legParts = (s: Side): BodyPart[] => [part(s, "Hip"), part(s, "Knee"), part(s, "Ankle")];

/** Karşıdan iki kol, yandan yalnızca kameraya yakın kol */
const arms = (r: Reading, view: View): Side[] => (view === "front" ? ["left", "right"] : [r.near]);
const armsSeen = (r: Reading, view: View): BodyPart[] => arms(r, view).flatMap(armParts);
/** Daha çok açılan ve daha az açılan taraf */
const wider = (r: Reading, of: (s: Side) => number): Side => (of("left") >= of("right") ? "left" : "right");
/** Bir noktayı ekranda gövdeye doğru çeken ok */
const inward = (r: Reading, p: BodyPart, amount = 0.45): Push => {
  const middle = (r.at("leftHip").x + r.at("rightHip").x + r.at("leftShoulder").x + r.at("rightShoulder").x) / 4;
  return { part: p, x: Math.sign(middle - r.at(p).x) * amount, y: 0 };
};

const CURL = { straight: 158, bent: 62 };
/**
 * Karşıdan bakarken önkol kameraya doğru gelir ve model derinliği az tahmin eder; bilek dirseğin üstüne çıktıysa kol
 * bükülmüştür, o yüzden görüntüdeki yükseklik de sayılır.
 */
const curled = (r: Reading, s: Side, view: View) => {
  const bent = ratio(r.elbow(s, view), CURL.straight, CURL.bent);
  return view === "side" ? bent : Math.max(bent, ratio((r.at(part(s, "Elbow")).y - r.at(part(s, "Wrist")).y) / r.trunk, -0.5, 0.32));
};
/** Üst kolun gövdeden ayrılması: karşıdan yana, yandan öne ya da geriye */
const apart = (r: Reading, s: Side) => r.between(part(s, "Shoulder"), part(s, "Elbow"), part(s, "Hip"));
/**
 * Karşıdan bakınca yana açılmış dirsek. Yana açılan üst kol ekranda boyunu korur; kısa görünüyorsa el dirseğin önüne
 * gelmiş ve model dirseğin yerini şaşırmıştır, emin olunmaz.
 */
const flared = (r: Reading, s: Side) => (r.far(part(s, "Shoulder"), part(s, "Elbow")) < 0.44 ? 0 : apart(r, s));
const RAISE = { down: 16, up: 82 };

/** Gövdenin başlangıçtaki yerinden sallanması */
const sway = (limit: number, text: string): Check[] => [
  { id: "sway", text, view: "front", needs: () => TRUNK_PARTS, wrong: (r, rest) => Math.abs(r.tilt - rest.tilt) / limit, limbs: () => TRUNK, push: (r) => ({ part: "nose", x: -Math.sign(r.tilt) * 0.4, y: 0 }) },
  { id: "swing", text, view: "side", needs: (r) => [part(r.near, "Shoulder"), part(r.near, "Hip")], wrong: (r, rest) => Math.abs(r.lean - rest.lean) / (limit + 3), limbs: () => TRUNK, push: (r) => ({ part: part(r.near, "Shoulder"), x: -Math.sign(r.lean) * r.facing * 0.4, y: 0 }) },
];
/** Yerdeki hareketlerde bedenin düz çizgisi */
const straight = (sag: number, pike: number): Check[] => {
  const needs = (r: Reading) => [part(r.near, "Shoulder"), part(r.near, "Hip"), part(r.near, "Knee")];
  const limbs = (r: Reading): Segment[] => [...TRUNK, [part(r.near, "Hip"), part(r.near, "Knee")]];
  return [
    { id: "sag", text: "Kalçanızı kaldırın", view: "side", needs, wrong: (r) => r.sag / sag, limbs, push: (r) => ({ part: part(r.near, "Hip"), x: 0, y: -0.45 }) },
    { id: "pike", text: "Kalçanızı indirin", view: "side", needs, wrong: (r) => -r.sag / pike, limbs, push: (r) => ({ part: part(r.near, "Hip"), x: 0, y: 0.45 }) },
  ];
};

export const EXERCISES: Record<ExerciseId, Exercise> = translated({
  curl: {
    id: "curl", name: "Biceps curl", unit: "rep", view: "front", anyView: true, amount: 10,
    start: "Ayakta durun, kollarınızı yanınıza indirin",
    needs: armsSeen,
    // Tek kolla çalışan da sayılır: en çok bükülen kol belirler.
    progress: (r, view) => Math.max(...arms(r, view).map((s) => curled(r, s, view))),
    short: "Biraz daha yukarı kaldırın", back: "Kolunuzu tam indirin",
    moving: (r, view) => arms(r, view).map(forearm),
    checks: [
      {
        id: "flare", text: "Dirseğinizi gövdenize yaklaştırın", view: "front", needs: () => [...armParts("left"), ...armParts("right")],
        wrong: (r) => Math.max(flared(r, "left"), flared(r, "right")) / 36,
        limbs: (r) => (["left", "right"] as const).filter((s) => flared(r, s) > 27).map(upperArm),
        push: (r) => inward(r, part(wider(r, (s) => flared(r, s)), "Elbow")),
      },
      {
        id: "drift", text: "Dirseğiniz gövdenizin yanında dursun", view: "side", needs: (r) => armParts(r.near),
        wrong: (r) => apart(r, r.near) / 34, limbs: (r) => [upperArm(r.near)], push: (r) => inward(r, part(r.near, "Elbow")),
      },
      ...sway(11, "Gövdenizi sallamayın"),
      {
        id: "uneven", text: "İki kolu birlikte kaldırın", view: "front", from: 0.8, needs: () => [...armParts("left"), ...armParts("right")],
        // Öbür kol hiç kalkmıyorsa kişi bilerek tek kolla çalışıyordur.
        wrong: (r) => (Math.min(curled(r, "left", "front"), curled(r, "right", "front")) > 0.25 ? Math.abs(curled(r, "left", "front") - curled(r, "right", "front")) / 0.4 : 0),
        limbs: (r) => [forearm(other(wider(r, (s) => curled(r, s, "front"))))],
        push: (r) => ({ part: part(other(wider(r, (s) => curled(r, s, "front"))), "Wrist"), x: 0, y: -0.45 }),
      },
    ],
  },

  raise: {
    id: "raise", name: "Omuz açma", unit: "rep", view: "front", amount: 10,
    start: "Kameraya dönün, kollarınızı yanınıza indirin",
    needs: () => [...armParts("left"), ...armParts("right")],
    progress: (r) => ratio((apart(r, "left") + apart(r, "right")) / 2, RAISE.down, RAISE.up),
    short: "Omuz hizasına kadar kaldırın", back: "Kollarınızı tam indirin",
    moving: () => [...arm("left"), ...arm("right")],
    checks: [
      {
        id: "high", text: "Omuz hizasında durun", needs: () => TRUNK_PARTS,
        wrong: (r) => (Math.max(apart(r, "left"), apart(r, "right")) - 88) / 22,
        limbs: (r) => (["left", "right"] as const).filter((s) => apart(r, s) > 100).flatMap(arm),
        push: (r) => ({ part: part(wider(r, (s) => apart(r, s)), "Wrist"), x: 0, y: 0.5 }),
      },
      {
        id: "bent", text: "Kollarınızı uzatın", from: 0.35, needs: () => [...armParts("left"), ...armParts("right")],
        wrong: (r) => (180 - Math.min(r.elbow("left"), r.elbow("right"))) / 58,
        limbs: (r) => (["left", "right"] as const).filter((s) => r.elbow(s) < 135).map(forearm),
        push: (r) => {
          const s = wider(r, (x) => -r.elbow(x));
          return { part: part(s, "Wrist"), x: Math.sign(r.at(part(s, "Elbow")).x - r.at(part(s, "Shoulder")).x) * 0.45, y: 0 };
        },
      },
      {
        id: "uneven", text: "İki kolu aynı hizada kaldırın", from: 0.4, needs: () => [...armParts("left"), ...armParts("right")],
        wrong: (r) => Math.abs(apart(r, "left") - apart(r, "right")) / 24,
        limbs: (r) => arm(other(wider(r, (s) => apart(r, s)))),
        push: (r) => ({ part: part(other(wider(r, (s) => apart(r, s))), "Wrist"), x: 0, y: -0.45 }),
      },
      ...sway(10, "Gövdenizi sallamayın"),
    ],
  },

  squat: {
    id: "squat", name: "Squat", unit: "rep", view: "side", anyView: true, amount: 10,
    start: "Yan dönün, ayaklarınızı omuz genişliğinde açın",
    turn: "Hazır. Yan dönerseniz sırtınıza da bakarım.",
    needs: () => TRUNK_PARTS,
    wants: (r) => legParts(r.near),
    // Masadaki kamerada dizler çoğu zaman görünmez; o zaman iniş omuzlardan ölçülür (`Body.crouch`). Yandan uyluk
    // daha doğrudur: çok öne eğilenin omuz ölçüsü, kişi daha aşağıdayken kalkmış gibi okunur.
    progress: (r, view) => (view === "side" && r.sure(...legParts(r.near)) ? ratio(thigh(r, r.near), 10, 72) : r.body.crouch / 0.75),
    short: "Biraz daha çömelin", back: "Tam doğrulun",
    moving: () => [...leg("left"), ...leg("right")],
    checks: [
      {
        id: "cave", text: "Dizlerinizi dışa doğru açın", view: "front", from: 0.4, needs: () => [...legParts("left"), ...legParts("right")],
        wrong: (r) => 1 + (0.78 - r.far("leftKnee", "rightKnee") / Math.max(0.2, r.far("leftAnkle", "rightAnkle"))) * 4,
        limbs: () => [...leg("left"), ...leg("right")],
        push: (r) => {
          const s: Side = Math.abs(r.at("leftKnee").x - r.at("leftAnkle").x) > Math.abs(r.at("rightKnee").x - r.at("rightAnkle").x) ? "left" : "right";
          return { part: part(s, "Knee"), x: s === "left" ? -0.45 : 0.45, y: 0 };
        },
      },
      {
        id: "bow", text: "Göğsünüzü dik tutun", view: "side", needs: (r) => [part(r.near, "Shoulder"), part(r.near, "Hip")],
        wrong: (r) => r.lean / 56, limbs: () => TRUNK, push: (r) => ({ part: part(r.near, "Shoulder"), x: -r.facing * 0.35, y: -0.3 }),
      },
      {
        id: "knee", text: "Kalçanızı geriye verin", view: "side", from: 0.35, needs: (r) => legParts(r.near),
        wrong: (r) => shin(r, r.near) / 44, limbs: (r) => [[part(r.near, "Knee"), part(r.near, "Ankle")]],
        push: (r) => ({ part: part(r.near, "Hip"), x: -r.facing * 0.5, y: 0 }),
      },
      {
        id: "lopsided", text: "İki bacağınıza eşit yüklenin", view: "front", from: 0.3, needs: () => TRUNK_PARTS,
        wrong: (r, rest) => Math.abs(r.tilt - rest.tilt) / 11, limbs: () => TRUNK, push: (r) => ({ part: "nose", x: -Math.sign(r.tilt) * 0.4, y: 0 }),
      },
    ],
  },

  lunge: {
    id: "lunge", name: "Lunge", unit: "rep", view: "side", amount: 8,
    start: "Yan dönün, bir ayağınızı uzun bir adım öne koyun",
    needs: (r) => [part(r.near, "Shoulder"), ...legParts("left"), ...legParts("right")],
    // Adım açıkken öndeki diz ayakta da biraz büküktür.
    progress: (r) => ratio(r.knee(r.lead, "side"), 146, 94),
    short: "Biraz daha alçalın", back: "Tam yükselin",
    moving: () => [...leg("left"), ...leg("right")],
    checks: [
      {
        id: "knee", text: "Öndeki diziniz bileğinizin üstünde kalsın", from: 0.4, needs: (r) => legParts(r.lead),
        wrong: (r) => shin(r, r.lead) / 32, limbs: (r) => leg(r.lead), push: (r) => ({ part: part(r.lead, "Knee"), x: -r.facing * 0.45, y: 0 }),
      },
      {
        id: "bow", text: "Gövdenizi dik tutun", needs: (r) => [part(r.near, "Shoulder"), part(r.near, "Hip")],
        wrong: (r) => r.lean / 27, limbs: () => TRUNK, push: (r) => ({ part: part(r.near, "Shoulder"), x: -r.facing * 0.45, y: 0 }),
      },
    ],
  },

  pushup: {
    id: "pushup", name: "Şınav", unit: "rep", view: "side", floor: true, amount: 8,
    start: "Yan dönün, şınav duruşuna geçin",
    needs: (r) => [...armParts(r.near), part(r.near, "Knee")],
    wants: (r) => [part(r.near, "Ankle")],
    progress: (r) => ratio(r.elbow(r.near, "side"), 158, 90),
    short: "Göğsünüzü yere yaklaştırın", back: "Kollarınızı tam açın",
    moving: (r) => arm(r.near),
    checks: [...straight(17, 20)],
  },

  plank: {
    id: "plank", name: "Plank", unit: "second", view: "side", floor: true, amount: 20,
    start: "Yan dönün, dirseklerinizin ve ayak uçlarınızın üstünde durun",
    needs: (r) => [part(r.near, "Shoulder"), part(r.near, "Hip"), part(r.near, "Knee")],
    wants: (r) => [part(r.near, "Ankle")],
    progress: () => 1,
    short: "",
    moving: (r) => [flank(r.near), [part(r.near, "Hip"), part(r.near, "Knee")]],
    checks: [
      ...straight(14, 16),
      {
        id: "head", text: "Başınızı omuzlarınızla aynı hizada tutun", view: "side", needs: (r) => [part(r.near, "Shoulder"), part(r.near, "Hip"), r.near === "left" ? "leftEar" : "rightEar"],
        wrong: (r) => {
          const ear: BodyPart = r.near === "left" ? "leftEar" : "rightEar";
          // Kulak omuzdan bu kadar aşağıdaysa baş sarkmıştır.
          return (r.at(ear).y - r.at(part(r.near, "Shoulder")).y) / r.trunk / 0.16;
        },
        limbs: (r) => [[r.near === "left" ? "leftEar" : "rightEar", part(r.near, "Shoulder")]],
        push: (r) => ({ part: r.near === "left" ? "leftEar" : "rightEar", x: 0, y: -0.35 }),
      },
    ],
  },
});
export const EXERCISE_IDS = Object.keys(EXERCISES) as ExerciseId[];

/** Uyluğun yataya yaklaşması: ayaktayken 0, kalça diz hizasına inince 90 */
function thigh(r: Reading, s: Side): number {
  const [h, k] = [r.at(part(s, "Hip")), r.at(part(s, "Knee"))];
  return deg(Math.atan2(Math.abs(k.x - h.x), k.y - h.y));
}

/** Kaval kemiğinin öne yatması: diz ayak bileğinin tam üstündeyken 0 */
function shin(r: Reading, s: Side): number {
  const [k, a] = [r.at(part(s, "Knee")), r.at(part(s, "Ankle"))];
  return deg(Math.atan2((k.x - a.x) * r.facing, a.y - k.y));
}
