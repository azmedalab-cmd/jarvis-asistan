// isikli-el.ts dosyasından üretildi; burayı değiştirme.
"use strict";
var El = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // isikli-el.ts
  var isikli_el_exports = {};
  __export(isikli_el_exports, {
    KULLANICI: () => KULLANICI,
    VELMOR: () => VELMOR,
    durus: () => durus,
    isikliEl: () => isikliEl,
    isikliKisi: () => isikliKisi,
    yerlestir: () => yerlestir
  });
  var KULLANICI = { cizgi: ["#A98BFF", "#F4ECFF"], isik: "157 116 255", uc: "255 236 205" };
  var VELMOR = { cizgi: ["#6D3FE0", "#A56BFF"], isik: "122 60 255", uc: "201 166 255" };
  var KALIN = [[0.135, 0.088], [0.118, 0.076], [0.12, 0.078], [0.114, 0.074], [0.1, 0.064]];
  var ISIMA = [[11, 0.08], [6, 0.15]];
  var ARA = 3;
  var EN_COK = 340;
  var EN_COK_SADE = 200;
  var ara;
  function katman(g, [x0, y0, x1, y1], enCok, soluk, ciz) {
    const olcek = Math.min(olcegi(g), enCok / Math.max(x1 - x0, y1 - y0));
    const en = Math.ceil((x1 - x0) * olcek), yuk = Math.ceil((y1 - y0) * olcek);
    const tuval = ara ??= document.createElement("canvas");
    if (tuval.width < en) tuval.width = en;
    if (tuval.height < yuk) tuval.height = yuk;
    const c = tuval.getContext("2d");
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
  function isikliEl(g, p, { bicim = KULLANICI, parlak = 0, soluk = 1, sade = false } = {}) {
    const bilek = p[0], orta = p[9];
    const boy = Math.max(Math.hypot(orta.x - bilek.x, orta.y - bilek.y), 1.35 * Math.hypot(p[5].x - p[17].x, p[5].y - p[17].y));
    if (!(boy > 0)) return;
    const ek = boy * 0.5;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { x, y } of p) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    x0 -= ek;
    y0 -= ek;
    x1 += ek;
    y1 += ek;
    katman(g, [x0, y0, x1, y1], sade ? EN_COK_SADE : EN_COK, soluk, (c, olcek) => elCiz(c, p, boy, olcek, bicim, parlak, sade));
  }
  function elCiz(c, p, boy, olcek, bicim, parlak, sade) {
    const bilek = p[0], orta = p[9];
    const el = hat(p, boy);
    const [yx, yy] = [(orta.x - bilek.x) / boy, (orta.y - bilek.y) / boy];
    const gecis = (renkler, bas, son) => {
      const r = c.createLinearGradient(bilek.x + yx * boy * bas, bilek.y + yy * boy * bas, bilek.x + yx * boy * son, bilek.y + yy * boy * son);
      for (const [k, renk] of renkler) r.addColorStop(k, renk);
      return r;
    };
    const ince = Math.max(boy * 0.027, 2 / olcek);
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
    c.globalCompositeOperation = "destination-over";
    c.fillStyle = gecis([[0, `rgb(${bicim.isik} / 0)`], [0.42, `rgb(${bicim.isik} / ${0.32 + parlak * 0.16})`], [1, `rgb(${bicim.isik} / 0.08)`]], -0.34, 2);
    c.fill(el);
    c.globalCompositeOperation = "source-over";
    for (let i = 0; i < 5; i++) if (!kapali[i]) isik(c, p[i * 4 + 4], boy * (0.14 + (i < 2 ? parlak * 0.09 : 0)), bicim.uc);
  }
  function olcegi(g) {
    const m = g.getTransform();
    return Math.hypot(m.a, m.b) || 1;
  }
  var uclar = /* @__PURE__ */ new Map();
  function isik(c, { x, y }, r, renk) {
    let u = uclar.get(renk);
    if (!u) {
      u = document.createElement("canvas");
      u.width = u.height = 64;
      const b = u.getContext("2d"), f = b.createRadialGradient(32, 32, 0, 32, 32, 32);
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
  function hat(p, boy) {
    const yol = new Path2D();
    avuc(yol, p, boy);
    for (let i = 0; i < 5; i++) {
      const [kok, uc] = KALIN[i];
      const [a, b, d, e] = [p[i * 4 + 1], p[i * 4 + 2], p[i * 4 + 3], p[i * 4 + 4]];
      const once = i ? { x: a.x + (p[0].x - a.x) * 0.3, y: a.y + (p[0].y - a.y) * 0.3 } : p[0];
      const dizi = [once, a, b, d, e, e];
      const orta = [];
      for (let s = 0; s < 3; s++) for (let k = s ? 1 : 0; k <= ARA; k++) orta.push(egri(dizi[s], dizi[s + 1], dizi[s + 2], dizi[s + 3], k / ARA));
      const son = orta.length - 1;
      const kalin = (n) => boy * (kok + (uc - kok) * Math.sqrt(n / son));
      const sag = [];
      let nx = 0, ny = 0, bas = 0;
      for (let n = 0; n <= son; n++) {
        const q = orta[n], o = orta[Math.max(0, n - 1)], z = orta[Math.min(son, n + 1)], r = kalin(n);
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
      for (let n = son; n >= 0; n--) yol.lineTo(sag[n * 2], sag[n * 2 + 1]);
      yol.arc(orta[0].x, orta[0].y, kalin(0), bas + Math.PI, bas + Math.PI * 2);
      yol.closePath();
      for (const [o, q, z, n] of [[a, b, d, ARA], [b, d, e, ARA * 2]]) {
        if ((q.x - o.x) * (z.x - q.x) + (q.y - o.y) * (z.y - q.y) > 0) continue;
        yol.moveTo(q.x + kalin(n), q.y);
        yol.arc(q.x, q.y, kalin(n), 0, Math.PI * 2);
      }
    }
    return yol;
  }
  function avuc(yol, p, boy) {
    const [bilek, isaret, serce] = [p[0], p[5], p[17]];
    const u = Math.hypot(serce.x - isaret.x, serce.y - isaret.y) || 1;
    const [sx, sy] = [(serce.x - isaret.x) / u, (serce.y - isaret.y) / u];
    const w = Math.min(boy * 0.25, u * 0.4);
    const [gx, gy] = [(bilek.x - p[9].x) * 0.42, (bilek.y - p[9].y) * 0.42];
    const perde = (a) => {
      const [m, n2, k, l] = [p[a], p[a + 4], p[a + 1], p[a + 5]];
      return { x: (m.x + n2.x) / 2 + (k.x + l.x - m.x - n2.x) * 0.13, y: (m.y + n2.y) / 2 + (k.y + l.y - m.y - n2.y) * 0.13 };
    };
    const dis = (q, k) => ({ x: q.x + sx * boy * k, y: q.y + sy * boy * k });
    const orta = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    const n = [
      { x: bilek.x - sx * w + gx, y: bilek.y - sy * w + gy },
      { x: bilek.x - sx * w, y: bilek.y - sy * w },
      p[1],
      orta(p[2], isaret, 0.42),
      dis(isaret, -0.13),
      perde(5),
      perde(9),
      perde(13),
      dis(serce, 0.12),
      dis(orta(serce, bilek, 0.5), 0.13),
      { x: bilek.x + sx * w, y: bilek.y + sy * w },
      { x: bilek.x + sx * w + gx, y: bilek.y + sy * w + gy }
    ];
    let alan = 0;
    n.forEach((a, i) => {
      const b = n[(i + 1) % n.length];
      alan += a.x * b.y - b.x * a.y;
    });
    if (alan < 0) n.reverse();
    n.forEach((a, i) => {
      const b = n[(i + 1) % n.length], m = orta(a, b, 0.5);
      if (i) yol.quadraticCurveTo(a.x, a.y, m.x, m.y);
      else {
        const o = orta(n.at(-1), a, 0.5);
        yol.moveTo(o.x, o.y);
        yol.quadraticCurveTo(a.x, a.y, m.x, m.y);
      }
    });
    yol.closePath();
  }
  function kapandi(p, i, boy) {
    const uzak = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    if (!i) return uzak(p[4], p[9]) < boy * 0.5;
    return uzak(p[i * 4 + 4], p[0]) < uzak(p[i * 4 + 2], p[0]) && uzak(p[i * 4 + 4], p[i * 4 + 1]) < boy * 0.48;
  }
  function ucHatti(c, p, i, boy) {
    const a = p[i * 4 + 2], b = p[i * 4 + 4], r = boy * (i ? KALIN[i][0] * 0.86 : 0.1);
    const aci = Math.atan2(b.y - a.y, b.x - a.x);
    const [nx, ny] = [Math.sin(aci) * r, -Math.cos(aci) * r];
    const [bx, by] = [a.x + (b.x - a.x) * 0.3, a.y + (b.y - a.y) * 0.3];
    c.moveTo(bx + nx, by + ny);
    c.lineTo(b.x + nx, b.y + ny);
    c.arc(b.x, b.y, r, aci - Math.PI / 2, aci + Math.PI / 2);
    c.lineTo(bx - nx, by - ny);
  }
  function egri(a, b, c, d, t) {
    const f = (p, q, r, s) => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
    return { x: f(a.x, b.x, c.x, d.x), y: f(a.y, b.y, c.y, d.y) };
  }
  var KOK = [{ x: -0.3, y: -0.4 }, { x: -0.25, y: -0.98 }, { x: 0, y: -1 }, { x: 0.22, y: -0.94 }, { x: 0.41, y: -0.82 }];
  var UZUN = [0.62, 0.86, 0.96, 0.88, 0.68];
  var YON = [-50, -14, -2, 9, 22];
  var ACIK = { open: "01234", point: "1", fist: "", scissors: "12", three: "123", rock: "14", call: "04" };
  function durus(ad) {
    const p = [{ x: 0, y: 0 }];
    const acik = ad === "pinch" ? "234" : ad === "right" ? "134" : ad === "thumb" ? "" : ACIK[ad];
    for (let i = 0; i < 5; i++) {
      const k = KOK[i], l = UZUN[i];
      const git = (aci, ...boylar) => {
        let q = k;
        p.push(q);
        for (const [b, don] of boylar) {
          aci += don;
          q = { x: q.x + Math.sin(aci * Math.PI / 180) * b * l, y: q.y - Math.cos(aci * Math.PI / 180) * b * l };
          p.push(q);
        }
      };
      const nokta = (...n) => p.push(k, ...n.map(([x, y]) => ({ x, y })));
      if (ad === "pinch" && i === 1 || ad === "right" && i === 2) nokta(...i === 1 ? [[-0.42, -1.4], [-0.62, -1.48], [-0.72, -1.26]] : [[-0.1, -1.44], [-0.42, -1.5], [-0.66, -1.26]]);
      else if (!i && (ad === "pinch" || ad === "right")) nokta([-0.56, -0.7], [-0.7, -0.96], [-0.74, -1.2]);
      else if (!i && ad === "thumb") nokta([-0.42, -0.84], [-0.44, -1.2], [-0.42, -1.52]);
      else if (acik.includes(String(i))) git(YON[i] * (ad === "scissors" ? 1.3 : 1) + (ad === "call" && i ? 14 : 0), [i ? 0.46 : 0.42, 0], [0.3, i ? 1 : 12], [0.24, i ? 2 : 8]);
      else if (i) nokta([k.x * 1.02, k.y - 0.2], [k.x * 0.94, k.y + 0.02], [k.x * 0.9, k.y + 0.24]);
      else nokta([-0.4, -0.66], [-0.2, -0.7], [0.04, -0.66]);
    }
    return p;
  }
  function yerlestir(p, x, y, boy, { don = 0, ters = false } = {}) {
    const [c, s] = [Math.cos(don) * boy, Math.sin(don) * boy];
    return p.map((q) => {
      const qx = ters ? -q.x : q.x;
      return { x: x + qx * c - q.y * s, y: y + qx * s + q.y * c };
    });
  }
  function isikliKisi(g, x, y, down, lean = 0, { bicim = KULLANICI, sade = false } = {}) {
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
      const gecis = (renkler) => {
        const r = c.createLinearGradient(0, 178, 0, -34);
        for (const [k, renk] of renkler) r.addColorStop(k, renk);
        return r;
      };
      const isik2 = (k) => `rgb(${bicim.isik} / ${k})`;
      if (!sade) for (const [kat, k] of ISIMA) {
        c.strokeStyle = gecis([[0, isik2(0)], [0.4, isik2(k)]]);
        c.lineWidth = ince * kat;
        c.stroke(govde);
      }
      c.strokeStyle = gecis([[0, isik2(0)], [0.4, bicim.cizgi[0]], [1, bicim.cizgi[1]]]);
      c.lineWidth = ince * 2;
      c.stroke(govde);
      c.globalCompositeOperation = "destination-out";
      c.fillStyle = "#000";
      c.fill(govde);
      c.globalCompositeOperation = "destination-over";
      if (!sade) {
        c.fillStyle = gecis([[0, isik2(0)], [0.5, isik2(0.34)], [1, isik2(0.14)]]);
        c.fill(govde);
      }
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
  return __toCommonJS(isikli_el_exports);
})();
