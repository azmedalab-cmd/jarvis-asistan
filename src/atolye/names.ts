/** Modeli çizen kişinin ad vermediği parçalar: "Object_4", "Cube.028__0", "defaultMaterial" */
const PLAIN = /^(?:object|obj|mesh|cube|box|sphere|icosphere|plane|cylinder|cone|torus|circle|curve|line|shape|surface|poly ?surface|p?cube|p?cylinder|p?sphere|p?plane|p?torus|node|root|group|grp|geo|geometry|default|material|mat|lambert|blinn|phong|aistandardsurface|standard ?surface|initialshadinggroup|scene|model|part|primitive|solid|body|layer|text|bezier|nurbs|null|empty|untitled|none|low|high|poly|sg|fbx|glb|gltf|\d+)$/i;

/** Dosyadaki parça adını okunur hâle getirir: "oilPanCap_lambert2_0" → "Oil Pan Cap". Anlamlı bir ad yoksa `null`. */
export function readable(name: string): string | null {
  const words = name
    // Sketchfab, adın sonuna malzemesini ve sırasını ekler.
    .replace(/_(?:lambert|blinn|phong|material|mat|default|standardsurface|aistandardsurface|initialshadinggroup|m|sg)[\w. ]*$/i, "")
    .replace(/([a-zçğıöşü])([A-ZÇĞİÖŞÜ])/g, "$1 $2")
    .replace(/([A-Za-z])(\d)/g, "$1 $2")
    .split(/[\s_.:|-]+/)
    .filter((w) => w.length > 1 && !PLAIN.test(w));
  const text = [...new Set(words)].slice(0, 4).join(" ");
  return /\p{L}{3}/u.test(text) ? text.charAt(0).toLocaleUpperCase("tr") + text.slice(1, 40) : null;
}
