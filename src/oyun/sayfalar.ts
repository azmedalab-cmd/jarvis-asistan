import { star } from "./balon";
import { PAPER } from "./boya";

/** Boyama sayfaları kodla çizilir: her biçim önce beyaza boyanır, sonra çevresi çizilir; öndeki arkadakini örter. */
interface Page {
  id: string;
  name: string;
  draw(p: Pen): void;
}

const INK = "#16202b";

class Pen {
  constructor(readonly g: CanvasRenderingContext2D) {
    g.lineJoin = g.lineCap = "round";
    g.strokeStyle = INK;
    this.width(8);
  }
  width(w: number): this {
    this.g.lineWidth = w;
    return this;
  }
  /** Kapalı biçim: içi beyaz, çevresi çizgi */
  shape(...paths: string[]): this {
    for (const d of paths) {
      const path = new Path2D(d);
      this.g.fillStyle = "#fff";
      this.g.fill(path);
      this.g.stroke(path);
    }
    return this;
  }
  line(...paths: string[]): this {
    for (const d of paths) this.g.stroke(new Path2D(d));
    return this;
  }
  circle(x: number, y: number, r: number, ry = r, turn = 0): this {
    this.g.beginPath();
    this.g.ellipse(x, y, r, ry, turn, 0, Math.PI * 2);
    this.g.fillStyle = "#fff";
    this.g.fill();
    this.g.stroke();
    return this;
  }
  dot(x: number, y: number, r: number, ry = r): this {
    this.g.beginPath();
    this.g.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
    this.g.fillStyle = INK;
    this.g.fill();
    return this;
  }
  star(x: number, y: number, r: number): this {
    star(this.g, x, y, r, r * 0.45);
    this.g.fillStyle = "#fff";
    this.g.fill();
    this.g.stroke();
    return this;
  }
  /** Aynı çizimi kağıdın ortasına göre iki yana yapar. */
  both(draw: (p: this) => void): this {
    draw(this);
    this.g.save();
    this.g.translate(PAPER.w, 0);
    this.g.scale(-1, 1);
    draw(this);
    this.g.restore();
    return this;
  }
  at(x: number, y: number, scale: number, turn: number, draw: (p: this) => void): this {
    this.g.save();
    this.g.translate(x, y);
    this.g.rotate(turn);
    this.g.scale(scale, scale);
    draw(this);
    this.g.restore();
    return this;
  }
}

const cloud = "M-110 40 C-160 40 -160 -26 -104 -26 C-96 -84 -14 -92 6 -46 C44 -80 108 -52 96 -10 C146 -10 144 40 100 40 Z";

export const PAGES: Page[] = [
  {
    id: "balik", name: "Balık", draw: (p) => p
      .shape("M0 690 C160 640 300 720 470 690 C640 660 760 730 920 690 C1040 664 1130 690 1200 676 L1200 800 L0 800 Z")
      .shape("M110 700 C60 610 140 560 100 470 C80 420 110 380 130 350 C150 420 180 440 160 500 C140 570 200 610 160 700 Z", "M200 706 C180 640 230 610 210 540 C204 510 222 490 236 474 C252 530 276 560 262 610 C252 650 270 680 256 706 Z")
      .shape("M1010 690 C1000 600 1060 580 1040 500 C1030 450 1050 420 1070 390 C1090 450 1120 480 1100 540 C1080 600 1110 640 1080 690 Z")
      .shape("M790 400 C860 300 960 250 1010 260 C980 330 975 460 1010 540 C940 550 860 490 790 410 Z")
      .shape("M470 270 C520 160 650 130 720 170 C710 220 700 250 690 290 Z", "M540 520 C560 600 630 640 690 620 C690 580 680 550 660 500 Z")
      .shape("M220 400 C300 250 480 220 620 260 C710 286 780 340 820 400 C780 460 710 516 620 540 C480 580 300 550 220 400 Z")
      .line("M404 262 C460 340 460 460 404 538")
      .shape("M520 246 C570 340 570 460 520 556 C560 552 590 548 612 542 C660 440 660 350 612 258 C586 252 550 246 520 246 Z")
      .shape("M470 390 C520 350 590 370 600 410 C580 460 520 470 470 430 Z")
      .circle(325, 360, 38).dot(318, 362, 17).line("M240 430 C270 452 300 452 322 440")
      .circle(170, 250, 26).circle(120, 180, 18).circle(196, 140, 34).circle(140, 80, 16)
      .at(930, 130, 0.7, 0, (q) => q.shape("M70 0 C110 -50 150 -60 170 -54 C156 -20 156 20 170 54 C150 60 110 50 70 0 Z", "M-100 0 C-60 -70 40 -70 84 0 C40 70 -60 70 -100 0 Z").circle(-52, -12, 13).dot(-54, -11, 6))
      .shape("M330 736 C290 666 370 616 430 616 C490 616 570 666 530 736 C470 762 390 762 330 736 Z").line("M430 618 L430 752", "M400 624 L374 744", "M460 624 L486 744"),
  },
  {
    id: "kelebek", name: "Kelebek", draw: (p) => p
      .both((q) => q
        .shape("M590 380 C520 200 330 60 190 110 C70 160 120 360 260 410 C370 450 500 430 590 400 Z")
        .shape("M590 410 C480 430 340 470 300 570 C270 660 340 740 430 710 C530 670 580 540 596 440 Z")
        .shape("M530 350 C470 230 350 150 260 170 C190 190 210 300 290 340 C370 380 460 376 530 350 Z")
        .circle(300, 246, 40).circle(400, 290, 30)
        .shape("M540 460 C470 480 390 520 374 590 C364 640 400 664 446 642 C500 610 530 540 540 460 Z").circle(432, 584, 26)
        .circle(180, 200, 20).circle(170, 270, 15).circle(330, 640, 16)
        .line("M588 250 C570 180 520 130 470 120").circle(462, 116, 15))
      .shape("M600 300 C640 300 646 400 636 500 C630 590 616 660 600 690 C584 660 570 590 564 500 C554 400 560 300 600 300 Z")
      .line("M566 440 L634 440", "M566 500 L634 500", "M572 560 L628 560", "M582 620 L618 620")
      .circle(600, 270, 48).dot(582, 262, 7).dot(618, 262, 7).line("M584 286 C594 296 606 296 616 286"),
  },
  {
    id: "roket", name: "Roket", draw: (p) => p
      .circle(990, 190, 96).shape("M848 236 C800 270 800 300 850 292 C940 280 1080 210 1130 150 C1160 112 1136 98 1082 122 C1096 140 1100 150 1096 158 C1040 210 930 262 858 262 Z")
      .circle(170, 640, 190).circle(110, 600, 34).circle(210, 690, 44).circle(230, 560, 24).circle(90, 700, 22)
      .star(150, 160, 52).star(330, 90, 32).star(330, 320, 30).star(860, 460, 34).star(1080, 420, 48).star(980, 660, 56).star(790, 90, 30)
      .at(610, 400, 1, 0.42, (q) => q
        .shape("M-50 210 C-80 270 -40 330 0 390 C40 330 80 270 50 210 Z", "M-26 212 C-40 250 -20 290 0 320 C20 290 40 250 26 212 Z")
        .shape("M-88 60 C-170 110 -180 190 -170 250 C-140 214 -110 200 -72 200 Z", "M88 60 C170 110 180 190 170 250 C140 214 110 200 72 200 Z")
        .shape("M0 -330 C90 -240 116 -90 100 60 C94 120 84 170 70 214 L-70 214 C-84 170 -94 120 -100 60 C-116 -90 -90 -240 0 -330 Z")
        .line("M-70 -200 C-30 -180 30 -180 70 -200", "M-88 130 C-40 150 40 150 88 130")
        .circle(0, -80, 58).circle(0, -80, 38).circle(0, 56, 30)
        .shape("M-14 120 L14 120 L14 250 L-14 250 Z")),
  },
  {
    id: "ev", name: "Ev", draw: (p) => p
      .circle(150, 150, 76)
      .line(...Array.from({ length: 12 }, (_, i) => { const [c, s] = [Math.cos(i * 0.5236), Math.sin(i * 0.5236)]; return `M${150 + c * 96} ${150 + s * 96} L${150 + c * 130} ${150 + s * 130}`; }))
      .at(480, 130, 0.9, 0, (q) => q.shape(cloud)).at(1000, 110, 1, 0, (q) => q.shape(cloud))
      .shape("M0 520 C200 420 420 470 600 500 C800 440 1020 420 1200 510 L1200 800 L0 800 Z")
      .shape("M960 610 L1016 610 L1010 460 L966 460 Z").shape("M988 490 C880 500 850 400 916 360 C900 280 1000 240 1050 290 C1130 290 1150 390 1096 430 C1090 490 1030 506 988 490 Z").circle(950, 370, 17).circle(1030, 340, 17).circle(1050, 420, 17).circle(970, 440, 17)
      .shape("M690 230 L750 230 L750 340 L690 340 Z", "M678 206 L762 206 L762 236 L678 236 Z")
      .shape("M390 400 L810 400 L810 680 L390 680 Z").shape("M350 410 L600 210 L850 410 Z").circle(600, 330, 34).line("M600 296 L600 364", "M566 330 L634 330")
      .shape("M550 500 C550 440 650 440 650 500 L650 680 L550 680 Z").dot(632, 590, 8)
      .shape("M430 470 L510 470 L510 560 L430 560 Z", "M690 470 L770 470 L770 560 L690 560 Z").line("M470 470 L470 560", "M430 515 L510 515", "M730 470 L730 560", "M690 515 L770 515")
      .shape("M550 680 L650 680 C660 720 720 750 760 800 L440 800 C480 750 540 720 550 680 Z")
      .both((q) => { for (const [x, y] of [[90, 690], [210, 730], [330, 690]] as const) { q.line(`M${x} ${y} L${x} ${y + 60}`); for (let i = 0; i < 5; i++) q.circle(x + Math.cos(i * 1.2566 - 1.57) * 21, y + Math.sin(i * 1.2566 - 1.57) * 21, 15); q.circle(x, y, 13); } return q; }),
  },
  {
    id: "kedi", name: "Kedi", draw: (p) => p
      .shape("M0 690 C300 670 900 670 1200 690 L1200 800 L0 800 Z")
      .shape("M760 640 C880 660 960 590 940 480 C930 420 870 420 872 480 C880 540 830 570 750 560 Z")
      .shape("M430 720 C390 560 460 430 600 430 C740 430 810 560 770 720 Z")
      .shape("M520 720 C500 610 540 520 600 520 C660 520 700 610 680 720 Z")
      .shape("M446 730 C430 690 560 680 556 730 C556 756 450 756 446 730 Z", "M644 730 C640 680 770 690 754 730 C750 756 644 756 644 730 Z")
      .both((q) => q.shape("M420 250 C400 150 410 90 430 70 C490 96 530 130 550 170 Z", "M446 214 C436 160 440 130 448 116 C480 132 500 150 514 170 Z"))
      .shape("M600 140 C740 140 810 220 800 320 C790 420 710 470 600 470 C490 470 410 420 400 320 C390 220 460 140 600 140 Z")
      .line("M600 142 L600 190", "M560 146 L566 184", "M640 146 L634 184")
      .both((q) => q.circle(515, 300, 38, 44).dot(520, 304, 16, 28).line("M430 370 L300 350", "M430 396 L306 410"))
      .shape("M574 360 C590 350 610 350 626 360 C620 380 606 390 600 392 C594 390 580 380 574 360 Z").line("M600 392 C596 420 560 426 548 406", "M600 392 C604 420 640 426 652 406")
      .shape("M470 452 C550 490 650 490 730 452 L738 486 C650 526 550 526 462 486 Z").circle(600, 520, 27)
      .circle(220, 640, 94).line("M140 600 C200 560 260 580 300 620", "M130 650 C200 600 270 630 306 670", "M150 700 C200 650 250 670 280 706", "M190 552 C160 610 170 680 210 730", "M250 552 C240 610 250 680 270 716", "M306 680 C370 700 380 740 440 744"),
  },
  {
    id: "araba", name: "Araba", draw: (p) => p
      .circle(1040, 140, 70).at(250, 140, 1, 0, (q) => q.shape(cloud)).at(700, 110, 0.8, 0, (q) => q.shape(cloud))
      .shape("M0 460 C140 330 280 330 400 450 C520 300 700 300 820 450 C930 360 1080 360 1200 470 L1200 640 L0 640 Z")
      .shape("M0 600 L1200 600 L1200 800 L0 800 Z").shape("M60 712 L230 712 L230 736 L60 736 Z", "M370 712 L540 712 L540 736 L370 736 Z", "M680 712 L850 712 L850 736 L680 736 Z", "M990 712 L1160 712 L1160 736 L990 736 Z")
      .shape("M190 600 C170 520 190 470 260 460 L360 446 C420 350 480 310 600 310 C740 310 800 360 850 450 C940 460 1010 480 1020 540 C1024 570 1020 600 1010 610 L200 616 Z")
      .shape("M410 446 C450 380 500 350 580 350 L580 446 Z", "M616 350 C710 350 760 380 796 446 L616 446 Z")
      .line("M598 450 L598 610", "M230 540 L980 540", "M630 490 L690 490").circle(985, 510, 22).shape("M184 500 L226 494 L226 526 L184 530 Z")
      .circle(370, 620, 84).circle(370, 620, 46).dot(370, 620, 12).circle(830, 620, 84).circle(830, 620, 46).dot(830, 620, 12),
  },
  {
    id: "cicek", name: "Çiçek", draw: (p) => p.at(600, 400, 1, 0, (q) => {
      const ring = (count: number, turn: number, draw: () => void) => { for (let i = 0; i < count; i++) q.at(0, 0, 1, turn + (i * Math.PI * 2) / count, draw); };
      ring(12, 0.262, () => q.shape("M0 -210 C80 -270 70 -350 0 -384 C-70 -350 -80 -270 0 -210 Z").circle(0, -300, 22));
      ring(12, 0, () => q.shape("M0 -120 C90 -190 70 -290 0 -330 C-70 -290 -90 -190 0 -120 Z", "M0 -190 C40 -220 34 -270 0 -292 C-34 -270 -40 -220 0 -190 Z"));
      ring(8, 0.2, () => q.shape("M0 -60 C70 -100 60 -180 0 -206 C-60 -180 -70 -100 0 -60 Z").circle(0, -146, 20));
      q.circle(0, 0, 84);
      ring(8, 0, () => q.circle(0, -56, 16));
      q.circle(0, 0, 32);
    }).both((q) => q.star(90, 100, 46).star(90, 700, 46).circle(70, 400, 34).circle(150, 260, 20).circle(150, 540, 20)),
  },
  {
    id: "kaplumbaga", name: "Kaplumbağa", draw: (p) => p
      .circle(170, 140, 70)
      .shape("M0 650 C240 610 500 640 700 620 C900 600 1080 640 1200 620 L1200 800 L0 800 Z")
      .shape("M330 590 C300 660 310 710 340 720 L430 720 C450 700 450 650 440 600 Z", "M700 600 C700 660 710 710 740 720 L830 720 C850 700 840 640 820 580 Z")
      .shape("M250 560 C190 560 160 590 140 620 C190 630 250 620 290 600 Z")
      .shape("M850 540 C890 480 890 420 900 370 C910 300 970 260 1030 280 C1100 300 1110 380 1070 420 C1030 450 1000 460 990 520 C980 590 920 620 850 610 Z")
      .circle(1024, 344, 20).dot(1028, 346, 9).line("M1040 400 C1060 402 1076 394 1084 382")
      .shape("M240 580 C250 380 390 270 560 270 C740 270 860 390 880 570 C680 630 440 630 240 580 Z")
      .shape("M470 340 L650 340 L710 450 L650 550 L470 550 L410 450 Z")
      .line("M470 340 L430 294", "M650 340 L690 296", "M410 450 L280 456", "M710 450 L850 456", "M470 550 L440 612", "M650 550 L680 612")
      .shape("M226 570 C440 630 680 630 894 560 C912 580 906 610 890 616 C680 670 440 670 236 624 C214 612 214 586 226 570 Z")
      .both((q) => { for (const x of [70, 200]) q.line(`M${x} 740 C${x - 10} 710 ${x - 14} 700 ${x - 26} 690`, `M${x} 740 L${x} 680`, `M${x} 740 C${x + 10} 710 ${x + 14} 700 ${x + 26} 690`); return q; })
      .at(560, 130, 1, 0, (q) => q.shape(cloud)),
  },
];

/** Sayfanın yalnızca çizgileri (zemini saydam) ve kovanın geçemeyeceği yerler */
export function linesOf(page: Page): { image: HTMLCanvasElement; walls: Uint8Array } {
  const image = document.createElement("canvas");
  image.width = PAPER.w;
  image.height = PAPER.h;
  const g = image.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, PAPER.w, PAPER.h);
  page.draw(new Pen(g));
  const data = g.getImageData(0, 0, PAPER.w, PAPER.h);
  const walls = new Uint8Array(PAPER.w * PAPER.h);
  const px = data.data;
  for (let i = 0; i < walls.length; i++) {
    const k = i * 4;
    const dark = 255 - px[k + 1]!;
    [px[k], px[k + 1], px[k + 2], px[k + 3]] = [22, 32, 43, Math.min(255, dark * 1.16)];
    if (dark > 120) walls[i] = 1;
  }
  g.putImageData(data, 0, 0);
  return { image, walls };
}

/** Seçim ekranındaki küçük resim */
export function thumb(page: Page, width = 300): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = (width * PAPER.h) / PAPER.w;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.scale(width / PAPER.w, width / PAPER.w);
  page.draw(new Pen(g).width(11));
  return canvas;
}

export type { Page };
