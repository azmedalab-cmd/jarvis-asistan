// README resimleri: gerçek boyutlu pencereden (yapay boyut verilmez, yoksa üstteki düğmeler kayar).
export default async ({ run, shot, click, wait }) => {
  const type = async (s) => { await run(`(()=>{const x=document.querySelector('#text');x.value=${JSON.stringify(s)};x.dispatchEvent(new Event('input',{bubbles:true}));x.form.requestSubmit()})()`); await wait(1800); };
  const close = (r) => run(`document.querySelector('${r} .bar-actions button:last-child').click()`);
  // Kamera hazırlanırken gözün yanında o yazar; açılınca ekranın kendi sözü gelir. Temiz profilde modeller ilk kez iner ve kurulur.
  const ready = async (foot) => { for (let i = 0; i < 300 && (await run(`/hazırlanıyor|indiriliyor/.test(document.querySelector('${foot}').textContent)`)); i++) await wait(200); await wait(1500); };
  // Temiz profilde açılış imzası uzundur, kurulum kartı ondan sonra gelir.
  await wait(12000);
  await click("#open-settings"); await wait(600); await click("[data-tab=general]"); await wait(300); await click(".seg input[value=tr]"); await wait(500); await click("#close-settings"); await wait(300);
  if (await run("document.querySelector('#voice').getAttribute('aria-pressed')==='true'")) await click("#voice");
  if (await run("document.body.hasAttribute('data-talk')")) await click("#talk-open");
  await run("document.activeElement?.blur()"); await wait(6000); await shot("r-ana-ekran");
  await click("#open-settings"); await wait(500); await click("[data-tab=look]"); await wait(1200); await run("document.activeElement?.blur()"); await wait(300); await shot("r-gorunus"); await click("#close-settings"); await wait(400);
  await click("#talk-open"); await wait(400); await click("#new-chat"); await wait(500);
  for (const s of ["12 çarpı 7 kaç eder?", "10 dakikalık sayaç kur", "Ne kadar kaldı?", "Yapılacaklara yarın matematik ödevi ekle", "Yüz kilometre kaç mil?"]) await type(s);
  await run("document.activeElement?.blur()"); await wait(1500);
  // Kaydırma yüzünden üstte yarım kalan satır resimde görünmesin.
  await run("(()=>{const l=document.querySelector('#log'),t=l.getBoundingClientRect().top;for(const e of l.children){const r=e.getBoundingClientRect();if(r.top<t&&r.bottom>t)e.style.visibility='hidden'}})()"); await shot("r-sohbet"); await click("#talk-open"); await wait(300);
  await click("#oyun-open"); await wait(3000); await ready("#oyun .oy-foot"); await shot("r-oyunlar"); await close("#oyun"); await wait(500);
  await click("#atolye-open"); for (let i = 0; i < 100 && !(await run("!![...document.querySelectorAll('#atolye .at-quick button')].find(b=>b.offsetWidth&&b.textContent.includes('motor'))")); i++) await wait(200);
  await run("[...document.querySelectorAll('#atolye .at-quick button')].find(b=>b.offsetWidth&&b.textContent.includes('motor')).click()"); await wait(6000); await run("[...document.querySelectorAll('#atolye .at-quick button')].find(b=>b.offsetWidth&&b.textContent.includes('Parçala'))?.click()"); await wait(3500); await ready("#atolye .at-foot"); await shot("r-atolye"); await close("#atolye"); await wait(600);
  // Menü, kapı açılırken kurulur; model ışıktan doğup yerine geçsin diye de beklenir.
  await click("#spor-open"); for (let i = 0; i < 40 && !(await run("document.querySelectorAll('.sp-pick button').length > 2")); i++) await wait(150);
  await wait(1500); await run("document.querySelectorAll('.sp-pick button')[2].click()"); await wait(5000); const t0 = Date.now();
  while (Date.now() - t0 < 40000 && !(await run("!document.querySelector('.sp-fix').hidden&&!document.querySelector('.sp-fix').classList.contains('ok')"))) await wait(150);
  await wait(500); await shot("r-spor"); await close("#spor"); console.log(await run("innerWidth+'x'+innerHeight"));
};
