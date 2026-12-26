/** `yap.mjs` sayfayı metin olarak gömer. */
declare module "*.html" {
  const text: string;
  export default text;
}
