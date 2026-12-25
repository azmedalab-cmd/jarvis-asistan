"use strict";
/* Taslakların ortak simgeleri ve üst çubuğu. Yalnızca resim üretmek içindir; uygulamada yazılar h() ile eklenir. */
const YOL = {
  goz: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
  ayar: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  mik: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>',
  atolye: '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>',
  spor: '<path d="M6.500 7v10M3.500 9.500v5M17.500 7v10M20.500 9.500v5M6.500 12h11"/>',
  oyun: '<path d="M12 15c-4 0-6.500-3-6.500-6.500S8.500 2.500 12 2.500s6.500 2.500 6.500 6S16 15 12 15zM12 15c1.500 2.500-1.500 4 0 6.500"/>',
  sohbet: '<path d="M4 5h16v11H10l-4 4v-4H4z"/>',
  kisi: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20c1-4 4-5.500 7.500-5.500s6.500 1.500 7.500 5.500"/>',
  yuz: '<circle cx="12" cy="12" r="8.500"/><path d="M8.500 14.500c1.800 2.200 5.200 2.200 7 0M9 9.500v.5M15 9.500v.5"/>',
  ses: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  mod: '<rect x="4" y="4" width="6.500" height="6.500" rx="1.500"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.500"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.500"/><path d="M16.750 13.500v6.500M13.500 16.750H20"/>',
  ekran: '<rect x="3" y="4.500" width="18" height="12" rx="1.500"/><path d="M9 20h6M12 16.500V20"/>',
  gecmis: '<path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4v4.500h4.500M12 8v4.500l3 2"/>',
  anahtar: '<circle cx="8" cy="15.500" r="4"/><path d="M11 12.500L19.500 4M16 7.500l2.500 2.500"/>',
  gorunus: '<path d="M12 3.500a8.500 8.500 0 1 0 0 17c1.500 0 2-1 1.500-2-.7-1.500 0-3 2-3h2c2 0 3-1.500 3-3.500 0-4.700-3.800-8.500-8.500-8.500z"/><path d="M8 10v.5M12 7.500V8M16 10v.5"/>',
  kapat: '<path d="M6 6l12 12M18 6L6 18"/>', arti: '<path d="M12 5v14M5 12h14"/>', asagi: '<path d="M6.500 9.500L12 15l5.500-5.500"/>', ara: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/>',
  sagok: '<path d="M9.500 6.500L15 12l-5.500 5.500"/>', geri: '<path d="M14.500 6.500L9 12l5.500 5.500"/>', gonder: '<path d="M12 19V5M6 11l6-6 6 6"/>', tamam: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', dur: '<path d="M8.500 6v12M15.500 6v12"/>',
  sifirla: '<path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4v4.500h4.500"/>', dosya: '<path d="M6 3.500h8l4 4v13H6zM14 3.500v4h4"/>', kalp: '<path d="M12 19.500S4 14.800 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300c0 5.500-8 10.200-8 10.200z"/>', bilgi: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 8v.5"/>', kalem: '<path d="M5 19l1-4L16 5l3 3L9 18zM14 7l3 3"/>', ev: '<path d="M4 11l8-7 8 7M6.500 9.500V20h11V9.500"/>', uyari: '<path d="M12 4l9 16H3zM12 10v4.500M12 17v.5"/>',
};
const s = (ad) => `<svg class="s" viewBox="0 0 24 24">${YOL[ad]}</svg>`;
const tus = (yazi, simge, sinif = "") => `<span class="tus ${sinif}">${simge ? s(simge) : ""}${yazi}</span>`;
const sorgu = new URLSearchParams(location.search);
const ust = (...sag) => `<header class="ust"><span class="ad"><img src="isaret-1.svg" alt="">Velmor</span>${sag.join("")}</header>`;
const kamera = tus("Kamera açık", "goz", "acik");
/** Elin ışıklı çizgisi: kameradaki el, görüntü yerine böyle görünür. `kapali`: baş ve işaret parmağı birleşik */
/** Işıklı el (isikli-el.ts). (x, y) bilek, boy 1 iken bilekten orta parmağın köküne 74 piksel; don derece */
const isikEl = (x, y, boy, { ters = false, kapali = false, durus = kapali ? "pinch" : "open", don = 0, bicim } = {}) => {
  const c = document.createElement("canvas"), b = boy * 74, k = b * 5;
  c.width = c.height = k;
  El.isikliEl(c.getContext("2d"), El.yerlestir(El.durus(durus), k / 2, k * .66, b, { don: don * Math.PI / 180, ters }), { parlak: durus === "pinch" ? 1 : 0, ...(bicim && { bicim }) });
  return `<image href="${c.toDataURL()}" x="${x - k / 2}" y="${y - k * .66}" width="${k}" height="${k}"/>`;
};
const cubuk = (...sag) => ust(kamera, ...sag, tus("Kapat", "kapat", "yalin"));
const soyler = (soz, alt = "") => `<div class="soyler"><span class="velmor-goz"></span><div><p>${soz}</p>${alt ? `<small>${alt}</small>` : ""}</div></div>`;
