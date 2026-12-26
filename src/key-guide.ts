import { KEY_PAGE } from "./core/key-help";
import { h } from "./dom";
import { t } from "./i18n";

/** Ayarlar, Serbest sohbet: ücretsiz yapay zekâ anahtarı üç adımda. Hesabı kullanıcı açar, anahtarı kendisi yapıştırır. */
export function keyGuide(): HTMLElement {
  const to = (href: string, text: string) => h("a", { href, target: "_blank", rel: "noopener" }, text);
  const step = (title: string, ...rest: (Node | string)[]) => h("li", {}, h("strong", {}, title), " ", ...rest);
  return h("div", { className: "key-guide" },
    h("span", { className: "label" }, t("Ücretsiz sohbet, üç adımda")),
    h("ol", { className: "key-steps" },
      step(t("Hesabınızı açın."), t("Groq'un anahtar sayfasına gidip kendi hesabınızla girin; 18 yaş ister."), " ", to(KEY_PAGE, "console.groq.com/keys")),
      step(t("Anahtar oluşturun."), t("“Create API Key” düğmesine basın, bir ad verin ve gsk_ ile başlayan yazıyı kopyalayın. Bir kez gösterilir.")),
      step(t("Buraya yapıştırın."), t("Aşağıdaki kutuya yapıştırıp Kaydet'e basın. Velmor anahtarı dener ve yalnızca bu cihazda saklar."))),
    h("p", { className: "hint" }, t("Ücretsiz planda kalın: ödeme bilgisi yalnızca ücretli plana geçerken istenir. Günlük ve dakikalık sınır dolunca ücret kesilmez, Velmor kendi bildikleriyle cevap verir."), " ", to("https://console.groq.com/settings/limits", t("Sınırlarım"))),
    h("details", {},
      h("summary", {}, t("Groq'a ne gider?")),
      h("p", { className: "hint" }, t("Sorularınız, Hakkımda kutusu, konumunuz, modlarınız ve hafızadaki notlar Groq'a (ABD) gider. Eski konuşmalar yalnızca siz izin verirseniz gider. Ekrandaki yazı, pano, takvim, dosya adları ve kurulu uygulamalar gitmez.")),
      h("p", { className: "hint" }, t("Groq'un sözleşmesine göre yazdıklarınız yapay zekâ eğitiminde kullanılmaz; normalde saklanmaz, hata ve kötüye kullanım incelemesinde en çok 30 gün tutulabilir. Zero Data Retention'ı açarsanız bu da kapanır."), " ", to("https://console.groq.com/settings/data-controls", t("Veri ayarlarım"))),
      h("p", { className: "hint" }, t("Groq bu hizmeti tüketiciler için değil, geliştiriciler için sunduğunu yazıyor."))));
}
