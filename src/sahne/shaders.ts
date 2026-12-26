import { EYE, glslOf, rampOf } from "./eye";

/** Sesin son anları: gözden dışarı bu sırayla yayılır. */
export const ECHO = 40;
/** Ses dalgasının hızı: birim/sn. Saniyede 30 örnek alınır. */
const ECHO_GLSL = `
uniform float uEcho[${ECHO}]; uniform float uEchoAt;
float echo(float d) {
  float i = clamp(d / 30.0 + uEchoAt, 0.0, ${ECHO - 2}.0); int k = int(i);
  return mix(uEcho[k], uEcho[k + 1], fract(i)) * exp(-d / 620.0);
}`;
const NOISE_GLSL = `
uniform sampler2D uNoise;
vec4 n(float x, float y) { vec2 p = vec2(x, y), i = floor(p), f = p - i; return texture(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0); }`;
const HEAD = `#version 300 es
precision highp float;
`;

/** Bütün ekranı örten üçgen */
export const FULL = `${HEAD}out vec2 v;
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); v = vec2(p.x, -p.y) * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

/**
 * Kutup ışığı: küçük bir resme çizilir, sonra ekrana büyütülür. Biçimi Görsel'in üç perdesidir (taban, dalga, sıklık, boy);
 * burada kıvrılır, eğilir ve ışınları yer değiştirir. Burada yalnızca gücü vardır, rengi `BACK` verir. Kesinleşen koyuluk:
 * güç 1,3, üs 3,2. Karekökü saklanır: koyu yerde 8 bit yetsin.
 */
export const SKY = `${HEAD}in vec2 v; out vec4 o;
uniform float uTime, uGain, uReveal, uPulse, uPulseAt; uniform vec4 uFlare[2], uRipple[3]; uniform vec2 uEye, uSize;
${ECHO_GLSL}
${NOISE_GLSL}
const float POWER = 0.30;
float curtain(vec2 p, vec4 a, vec3 b, float t) {
  vec4 bend = n(p.x * 3.0 + b.z, t * 0.1 + b.z);
  float u = p.x + 0.07 * (bend.r - 0.5) + (p.y - a.x) * 0.00032 * (bend.g - 0.5) * 2.0;
  float y = a.x + a.y * sin(u * a.z + a.w + t * 0.13) + a.y * 0.45 * sin(u * a.z * 2.3 + a.w * 2.0 - t * 0.19) + 12.0 * (bend.b - 0.5);
  vec4 wide = n(u * 21.0 - t * 0.22, t * 0.12 + b.z * 2.0);
  float ray = 0.45 + 0.825 * n(u * 60.0 + t * 0.5, t * 0.3 + b.z * 3.0).r * wide.g;
  float h = b.x * (0.55 + 0.7 * n(u * 9.0 + t * 0.09, t * 0.1 + b.z * 5.0).b);
  float s = (p.y - y + h) / (h + 9.0);
  float body = s < 0.45 ? s * 1.2222 : s < 0.84 ? mix(0.55, 1.0, (s - 0.45) / 0.39) : s < 0.95 ? mix(1.0, 0.7, (s - 0.84) / 0.11) : mix(0.7, 0.0, (s - 0.95) / 0.05);
  return s <= 0.0 || s >= 1.0 ? 0.0 : pow(body * ray * b.y * min(1.0, 0.25 + abs(p.x - 0.5) * 2.1), 3.2);
}
void main() {
  vec2 p = vec2(v.x, v.y * 300.0);
  float a = 1.0 - (1.0 - min(1.0, POWER * curtain(p, vec4(118.0, 17.0, 4.1, 4.4), vec3(126.0, 0.8, 11.0), uTime * 0.7)))
                * (1.0 - min(1.0, POWER * curtain(p, vec4(178.0, 20.0, 5.2, 0.4), vec3(180.0, 1.05, 37.0), uTime)))
                * (1.0 - min(1.0, POWER * curtain(p, vec4(216.0, 15.0, 6.4, 2.6), vec3(140.0, 0.86, 71.0), uTime * 1.3)));
  a *= 1.0 - clamp((p.y - 175.0) / 80.0, 0.0, 1.0);
  float d = length((v - uEye) * uSize);
  float gain = uGain * smoothstep(0.0, 0.35, uReveal * 1.35 - d / 1100.0);
  for (int i = 0; i < 2; i++) { float x = (v.x - uFlare[i].x) / uFlare[i].y; gain *= 1.0 + uFlare[i].z * exp(-x * x); }
  gain *= 1.0 + 1.7 * echo(d);
  // Gezen dalga: yarıçap, genişlik, güç
  for (int i = 0; i < 3; i++) { float x = (d - uRipple[i].x) / uRipple[i].y; gain *= 1.0 + uRipple[i].z * exp(-x * x); }
  // Dinlerken ışık dalgaları dıştan göze doğru akar.
  gain *= 1.0 + uPulse * (0.5 + 0.5 * sin(d * 0.011 + uPulseAt));
  o = vec4(sqrt(min(1.0, a * gain)), 0.0, 0.0, 1.0);
}`;

/** Zemin, büyütülen kutup ışığı, gözün arkasındaki koyuluk, ışıma ve renk basamaklarını gizleyen kumlama */
export const BACK = `${HEAD}out vec4 o;
uniform sampler2D uSky, uNoise; uniform vec2 uRes, uEye, uCenter; uniform float uDeep, uScale, uShade, uBlush, uHalo, uTurn, uWay, uEdge; uniform vec3 uLight, uNext; uniform vec2 uPower;
void main() {
  vec2 f = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 uv = uEye + (f / uRes - uEye) * uDeep;
  float a = texture(uSky, vec2(uv.x, 1.0 - uv.y)).r; a *= a;
  // Yeni modun rengi gözden dışarı, dıştan göze, soldan sağa ya da alttan dalga dalga yayılır (shifts.ts, WAY); sınırı parlar.
  float from = length((f - uCenter) / uRes.y) / 1.25;
  if (uWay > 2.5) from = uv.y > 1.0 ? 0.0 : (1.0 - uv.y) * 0.84 + 0.08 + 0.05 * sin(uv.x * 9.0 + uTurn * 4.0) + 0.03 * sin(uv.x * 23.0 - uTurn * 7.0);
  else if (uWay > 1.5) from = f.x / uRes.x;
  else if (uWay > 0.5) from = 1.0 - from;
  float turn = smoothstep(0.0, 0.28, uTurn * 1.28 - from);
  vec3 light = mix(uLight, uNext, turn); a *= mix(uPower.x, uPower.y, turn) * (1.0 + uEdge * 4.0 * turn * (1.0 - turn));
  vec3 c = mix(vec3(0.0196, 0.0078, 0.0431), light, a);
  vec2 q = (f - uCenter) / uScale;
  float far = length((q - vec2(19.0, 0.0)) / vec2(478.0, 294.0));
  c = mix(c, vec3(0.0235, 0.0078, 0.051), uShade * (far < 0.6 ? mix(0.8, 0.45, far / 0.6) : mix(0.45, 0.0, min(1.0, (far - 0.6) / 0.4))));
  float g = length(q / vec2(1.25, 0.8)) / 330.0;
  c += light * 0.85 * uHalo * exp(-g * g * 1.6);
  // Mahcupken yanağı kızarır: gözün altında yumuşak pembe
  vec2 cheek = (q - vec2(30.0, 158.0 - q.x * q.x * 0.0007)) / vec2(215.0, 44.0);
  c += ${glslOf(EYE.blush)} * uBlush * 0.22 * exp(-dot(cheek, cheek));
  c += vec3(0.0118, 0.0083, 0.0176) * texelFetch(uNoise, ivec2(gl_FragCoord.xy) & 255, 0).a;
  o = vec4(c, 1.0);
}`;

/** Gözün yerel ölçüsünden ekrana: esneme, dönüklük (baş eğme), ölçek ve yer */
const PLACE = `uniform vec2 uRes, uCenter, uRoll, uSquash; uniform float uScale;
vec4 place(vec2 p) { p *= uSquash; vec2 q = (uCenter + vec2(p.x * uRoll.x - p.y * uRoll.y, p.x * uRoll.y + p.y * uRoll.x) * uScale) / uRes * 2.0 - 1.0; return vec4(q.x, -q.y, 0.0, 1.0); }`;
/** Göz: `eye.ts` içindeki ölçüler. Gözbebeğinin kenarı yumuşaktır; ortası `HOLE`, payı `SOFT`. */
const { iris: IRIS, pupil: PUPIL, shade: SHADE, white: WHITE, glints: GLINTS } = EYE;
export const HOLE = PUPIL.r - PUPIL.soft / 2;
const num = (x: number) => x.toFixed(4);
const EYE_GLSL = `
const float R = ${num(IRIS.r)}, HOLE = ${num(HOLE)}, TAU = 6.2831853;
const vec3 GOLD = vec3(0.949, 0.773, 0.400), HOT = vec3(1.0, 0.95, 0.84), BLUSH = ${glslOf(EYE.blush)};
uniform sampler2D uStrands;
// q'nun açısı ve uzaklığı bir pikselde ne kadar değişir
vec4 slope(vec2 q) {
  vec2 dx = dFdx(q), dy = dFdy(q);
  float k = 1.0 / (TAU * max(dot(q, q), 1.0)), l = 1.0 / max(length(q), 1.0);
  return vec4((q.x * dx.y - q.y * dx.x) * k, dot(q, dx) * l, (q.x * dy.y - q.y * dy.x) * k, dot(q, dy) * l);
}
// Lif haritası (paint.ts): açı ve v; high: v kaç birimde 1 olur. Eğim elle verilir: açı başa dönerken resim bulanmaz.
vec3 strands(float a, float v, vec4 d, float high) { return textureGrad(uStrands, vec2(a / TAU, v), d.xy / vec2(1.0, high), d.zw / vec2(1.0, high)).rgb; }
// İrisin rengi: r'deki ton, üstünde aydınlık lifler (f.r) ve aralarındaki derinlik (f.g)
vec3 gold(float r, vec3 f) {
  float t = r / R;
  vec3 c = ${rampOf(IRIS.stops, "t")};
  c = mix(c, ${glslOf(IRIS.fibre.dark)}, min(f.g * ${num(IRIS.fibre.deep)}, 0.85));
  return mix(c, ${glslOf(IRIS.fibre.light)}, min(f.r * ${num(IRIS.fibre.power)}, 0.8));
}`;

export const BALL_VERTEX = `${HEAD}layout(location=0) in vec4 a; out vec2 p; out float s, h; ${PLACE}
void main() { p = a.xy; s = a.z; h = a.w; gl_Position = place(a.xy); }`;

/**
 * Göz akı, iris, gözbebeği ve yansıma. İris sığ bir çanaktır: ışık sol üstten girer, karşı kıyısını parlatır; lifleri iki
 * kattır, bakış kayınca birbirinin üstünde kayarlar. Gözbebeği büyürken lifler de sıkışır. Düşünürken irisin iç ve dış
 * halkası ayrı yöne döner. Gözün içine girerken gözbebeği saydamlaşır, arkasından öbür ekranın ışıkları görünür. `uGrow`:
 * işaretin küçük altın halkası irise büyürken
 */
export const BALL = `${HEAD}in vec2 p; in float s, h; out vec4 o;
uniform sampler2D uNoise;
uniform vec2 uGaze; uniform float uPupil, uGrow, uInner, uOuter, uComet, uCometAt, uGlow, uLevel, uVoice, uTime, uBlush, uWindow, uOpen, uScale, uSpark, uShine, uFill, uSign, uFresh;
uniform vec3 uGlyph[53], uDot, uLight;
${EYE_GLSL}
const vec2 SUN = vec2(-0.555, -0.832);
// Elipsin kenarına uzaklık, eksi içerisi
float oval(vec2 v, vec2 half_, float turn) {
  v = vec2(v.x * cos(turn) + v.y * sin(turn), v.y * cos(turn) - v.x * sin(turn));
  float k = length(v / half_);
  return k * (k - 1.0) / max(length(v / (half_ * half_)), 0.0001);
}
void main() {
  vec2 q = (p - uGaze) / (1.0 - 0.5 * uGaze * uGaze / vec2(90000.0, 40000.0)) / uGrow;
  float r = length(q), a = atan(q.y, q.x), px = uScale * uGrow;
  vec2 to = q / max(r, 0.001);
  float up = s * h, low = (1.0 - s) * h;
  // Küçük gözde hiçbir kenar bir pikselden keskin değildir.
  float fuzz = 0.75 / uScale;

  vec2 w = p - uGaze * 0.55;
  vec4 dq = slope(q), dw = slope(w);
  vec3 c = vec3(0.0);
  float seam = 1.5 / px, rim = r - R - ${num(IRIS.rim.wide)};

  // Göz akı: renkler, ince ışınlar, yuvarlaklık
  if (rim > -max(1.4, fuzz)) {
    float far = length(w), t = (far - ${num(IRIS.r * 0.8)}) / ${num(330 - IRIS.r * 0.8)};
    c = ${rampOf(WHITE.stops, "t")};
    c += ${glslOf(WHITE.ray)} * strands(atan(w.y, w.x), (far - R * 1.05) / 165.0, dw, 165.0).b * ${num(WHITE.rays)} * smoothstep(R * 1.02, R * 1.25, far);
    vec2 m = (p - vec2(14.0, -12.0)) / vec2(385.0, 215.0);
    float lit = dot(vec3(m, sqrt(max(0.0, 1.0 - dot(m, m)))), normalize(vec3(SUN * 0.62, 0.78)));
    c *= 0.84 + 0.30 * lit;
    c = mix(c, c * vec3(1.22, 0.72, 0.92), uBlush * 0.5 * smoothstep(0.35, 1.0, s));
    c += vec3(0.95, 0.62, 0.2) * exp(-max(r - R, 0.0) / 46.0) * (0.10 * uGlow + 0.30 * uLevel * uVoice);
    c *= 1.0 - 0.34 * exp(-max(rim, 0.0) / 9.0);
  }
  // İrisin çevresindeki koyu halka
  c = mix(c, ${glslOf(IRIS.rim.color)} * (0.92 - 0.30 * dot(to, SUN)), 1.0 - smoothstep(-max(1.4, fuzz), max(1.0, fuzz), rim));

  float hole = HOLE * uPupil, lip = hole;
  if (r < R + seam && r > hole - 6.0) {
    float wave = sin(r * 0.17 - uTime * 11.0) * uLevel * uVoice * 4.0;
    float v = clamp((r + wave - hole) / (R - hole), 0.0, 1.0), rr = mix(HOLE, R, v), high = R - hole;
    vec3 f = mix(strands(a + uInner, v, dq, high), strands(a - uOuter, v, dq, high), smoothstep(0.36, 0.46, v));
    // Alttaki kat bakışla geriden gelir.
    vec2 deep = q + uGaze * 0.07;
    f.g += 0.55 * strands(atan(deep.y, deep.x) + 2.1 - uOuter * 0.6, v, dq, high).g * smoothstep(0.0, 0.3, v);
    vec3 ring = gold(rr, f);
    ring *= 1.04 - 0.17 * dot(to, SUN) * r / R;
    float pool = clamp(dot(to, vec2(0.40, 0.917)), 0.0, 1.0), band = (rr / R - 0.82) / 0.13;
    ring += vec3(1.0, 0.66, 0.24) * pool * pool * exp(-band * band) * (0.14 + 0.5 * f.r);
    // Gözbebeğine inen yamaç ve kenara doğru koyulma
    lip += (f.r - f.g * 0.6) * smoothstep(0.25, 0.0, v);
    ring *= mix(vec3(0.40, 0.26, 0.30), vec3(1.0), smoothstep(-3.0, 15.0, r - lip));
    ring *= mix(vec3(1.0), vec3(0.76, 0.58, 0.60), smoothstep(0.88, 1.0, r / R));
    ring *= 1.0 + 0.16 * uGlow + 0.45 * uLevel * uVoice * (1.0 - (rr - HOLE) / 74.0) + 0.3 * uSpark * smoothstep(92.0, 128.0, rr);
    c = mix(ring, c, smoothstep(-1.0, 1.0, (r - R) * px));
  }

  // Düşünme: irisin kenarında dolanan, kuyruklu ışık
  float turn = fract((a - uCometAt) / TAU);
  float edge = (r - R - 3.0) / 3.2;
  float head = pow(turn, 2.6) * (1.0 - smoothstep(0.985, 1.0, turn));
  float tip = pow(turn, 26.0) * (1.0 - smoothstep(0.985, 1.0, turn));
  c += uComet * (vec3(1.0, 0.72, 0.26) * exp(-edge * edge) * (head * 1.2 + tip) + vec3(1.0, 0.60, 0.18) * exp(-abs(r - R - 3.0) / 15.0) * (head * 0.35 + tip * 0.9));

  float inside = 1.0 - smoothstep(-max(3.2, fuzz), max(3.2, fuzz), r - lip);
  // Gözbebeği derin bir camdır: alt kıyısında gecenin moru
  vec3 dark = ${glslOf(PUPIL.color)} * 0.86 + vec3(0.17, 0.10, 0.36) * 0.55 * smoothstep(0.30, 1.05, r / hole) * clamp(-dot(to, SUN), 0.0, 1.0);
  // Konuşma: gözbebeğinin içinde sesle dalgalanan ince halka
  float loop = r - hole * (0.60 + 0.10 * uLevel) - uLevel * 7.5 * (sin(a * 5.0 + uTime * 6.0) * 0.6 + sin(a * 8.0 - uTime * 8.5) * 0.4);
  dark += vec3(0.95, 0.77, 0.40) * uVoice * (1.0 - uSign) * (0.22 + 0.78 * uLevel) * (exp(-loop * loop * 0.40) + 0.20 * exp(-abs(loop) / 8.0));
  // Gözbebeğindeki işaret (glyph.ts): çizgiye en yakın uzaklık. Köşeleri ve uçları böylece kendiliğinden yuvarlaktır.
  if (uSign > 0.0 && r < hole + 8.0) {
    float d = length(q - uDot.xy) - uDot.z;
    for (int i = 0; i < 52; i++) {
      vec3 g = uGlyph[i], e = uGlyph[i + 1] - g; vec2 b = q - g.xy;
      float k = clamp(dot(b, e.xy) / max(dot(e.xy, e.xy), 0.001), 0.0, 1.0);
      d = min(d, length(b - e.xy * k) - g.z - e.z * k);
    }
    float body = clamp(0.5 - d * px, 0.0, 1.0), off = max(d, 0.0);
    dark = mix(dark, mix(vec3(0.97, 0.79, 0.42), HOT, uFresh), body * uSign);
    dark += vec3(1.0, 0.62, 0.22) * (1.0 - body) * uSign * (exp(-off / 5.0) * 0.30 + exp(-off / 20.0) * 0.10) * (1.0 + uFresh);
  }
  c = mix(c, dark, inside);

  // Kapağın gölgesi: dibinde koyu, aşağı doğru yumuşar; irisin çukuruna daha çok iner.
  float cup = clamp(1.0 - r * r / (R * R), 0.0, 1.0), clear = 1.0 - uWindow;
  float shade = 1.0 - clamp((up - 20.0 * cup) / min(${num(SHADE.high)}, h * 0.45 + 1.0), 0.0, 1.0);
  c *= mix(vec3(1.0), ${glslOf(SHADE.color)}, (${num(SHADE.alpha)} * shade * (0.55 + 0.6 * shade) + 0.40 * exp(-max(up - 5.0, 0.0) / 9.0)) * clear);
  c *= 1.0 - 0.30 * exp(-low / 10.0) * clear;

  // Camın üstündeki ışıklar: gökyüzünün yansıması, kenarda ince hilal, iki parıltı ve alt kapakta biriken nem
  float glass = (1.0 - smoothstep(R * 0.93, R, r)) * clear * uShine;
  float sky = (q.y + 66.0 + q.x * q.x / 420.0) / 21.0;
  c += uLight * (0.05 + 0.15 * inside) * exp(-sky * sky) * smoothstep(1.0, 0.45, abs(q.x) / 104.0) * glass;
  float thin = max(2.6, fuzz), arc = (r - R * 0.93) / thin;
  c += vec3(1.0, 0.88, 0.70) * 0.34 * 2.6 / thin * exp(-arc * arc) * smoothstep(0.45, 1.0, dot(to, vec2(0.80, 0.60))) * clear * uShine;
  vec2 g = (p - uGaze * 0.35) / mix(0.6, 1.0, uGrow);
  float big = oval(g - vec2(${num(GLINTS[0].x)}, ${num(GLINTS[0].y)}), vec2(${num(GLINTS[0].rx)}, ${num(GLINTS[0].ry)}), ${num(GLINTS[0].turn)});
  float dot_ = oval(g - vec2(${num(GLINTS[1].x)}, ${num(GLINTS[1].y)}), vec2(${num(GLINTS[1].rx)}, ${num(GLINTS[1].ry)}), 0.0);
  vec2 lean = (g - vec2(${num(GLINTS[0].x)}, ${num(GLINTS[0].y)})) / 30.0;
  float soft = max(0.9 + 1.6 * smoothstep(-0.4, 1.0, -dot(lean, SUN)), fuzz);
  float shine = (1.0 - smoothstep(-soft, soft, big)) * (1.0 - 0.09 * smoothstep(-0.3, 1.0, -dot(lean, SUN)));
  float drop = (1.0 - smoothstep(-max(2.2, fuzz), max(2.2, fuzz), dot_)) * (0.70 + 0.26 * smoothstep(9.0, -9.0, dot(g - vec2(${num(GLINTS[1].x)}, ${num(GLINTS[1].y)}), -SUN)));
  c += vec3(0.80, 0.74, 1.0) * (0.20 * exp(-max(big, 0.0) / 9.0) + 0.10 * exp(-max(dot_, 0.0) / 7.0)) * clear * uShine;
  c = mix(c, vec3(1.0, 0.99, 1.0), max(shine, drop) * clear * uShine);
  float film = max(1.7, fuzz), wet = (low - 2.5 * film) / film;
  c += vec3(0.86, 0.80, 1.0) * 1.7 / film * exp(-wet * wet) * (0.16 + 0.34 * exp(-pow((p.x - 70.0) / 95.0, 2.0)) + 0.22 * exp(-pow((p.x + 120.0) / 60.0, 2.0))) * smoothstep(40.0, 120.0, h) * clear * uShine;

  c += (texelFetch(uNoise, ivec2(gl_FragCoord.xy) & 255, 0).a - 0.5) / 200.0;
  // Kenar tam bir piksel içeride biter: dışına taşan yarısı kesilip basamak bırakmaz.
  float fine = length(vec2(dFdx(s), dFdy(s)));
  float alpha = clamp(min(s, 1.0 - s) / max(fine, 1e-5) / 1.3, 0.0, 1.0) * uOpen * (1.0 - inside * uWindow) * smoothstep(0.0, 1.0, (uFill - length(p)) / 90.0 + 1.0);
  o = vec4(clamp(c, 0.0, 1.0) * alpha, alpha);
}`;

export const RING_VERTEX = `${HEAD}out vec2 p; uniform vec2 uAt; uniform float uSpread; ${PLACE}
void main() { p = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * uSpread; gl_Position = place(p + uAt); }`;
/** Altın halka: kıvılcım, işaretin çekirdeği ve kapağın ardında irise büyüyen ışık. İçi kapanınca kıvılcımdır. */
export const RING = `${HEAD}in vec2 p; out vec4 o; uniform float uOut, uIn, uHot, uBloom, uFibre, uShow, uScale;
${EYE_GLSL}
void main() {
  float r = length(p);
  float body = clamp((uOut - r) * uScale + 0.5, 0.0, 1.0) * clamp((r - uIn) * uScale + 0.5, 0.0, 1.0) * min(1.0, uOut * uScale);
  float v = clamp((r - uIn) / max(uOut - uIn, 1.0), 0.0, 1.0);
  vec3 c = mix(GOLD, gold(mix(HOLE, R, v), strands(atan(p.y, p.x), v, slope(p), max(uOut - uIn, 1.0))), uFibre);
  c = mix(c, HOT, uHot);
  float d = max(max(r - uOut, uIn - r), 0.0);
  float halo = (exp(-d / 7.0) * 0.42 + exp(-d / 34.0) * 0.16) * uBloom * smoothstep(150.0, 60.0, d);
  o = vec4(c * body + mix(vec3(1.0, 0.62, 0.22), HOT, uHot * 0.4) * halo * (1.0 - body), body) * uShow;
}`;

export const THREAD_VERTEX = `${HEAD}layout(location=0) in vec2 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c;
out float s, w, end, along, x; out vec4 color; ${PLACE}
void main() { s = b.x; w = b.y; end = b.z; along = b.w; x = a.x; color = c; gl_Position = place(a); }`;

/**
 * Işık ipliği: keskin gövde ve çevresinde ışıma. Yeni çizilen yer kızgın altındır, uç geçip gittikçe mora soğur
 * (`uDraw` 1'i geçince de sürer). Ses ortadan uçlara, dinleme uçlardan ortaya yürür; `uOneWay` ise iplik bir ucundan
 * öbürüne çizilir. `uShape`: ortadaki boşluk, uçların
 * yuvarlaklığı, bütün ipliğin kızgınlığı, saydamlık. `uGhost` verilince iplik yalnızca o renkte yumuşak bir ışıktır (gözün
 * yankısı, buhar); son sayısı yarı kalınlığıdır, eksiyse ipliğin kendi kalınlığı kullanılır.
 */
export const THREAD = `${HEAD}in float s, w, end, along, x; in vec4 color; out vec4 o;
uniform float uScale, uLine, uDraw, uFront, uLong, uBlush, uFlash, uPulse, uPulseAt, uGlintAt, uOneWay; uniform vec4 uShape, uGhost;
${ECHO_GLSL}
void main() {
  if (uGhost.w != 0.0) {
    float t = s / (uGhost.w > 0.0 ? uGhost.w : max(w, 0.5)), q = max(0.0, 1.0 - t * t);
    // İnce çizgi ya da kenarı yumuşak ışık; geniş olanın içinde boyuna huzmeler süzülür.
    float soft = uGhost.w > 0.0 ? (exp(-t * t) + 0.16 * exp(-abs(t) * 0.42)) * smoothstep(0.0, 24.0, end) * smoothstep(29.0, 16.0, abs(s) - w)
      : q * q * min(1.0, w / 16.0) * (1.0 + 0.3 * smoothstep(60.0, 160.0, w) * sin(t * 13.0 + uPulseAt) * sin(t * 5.3 - uPulseAt * 0.6));
    o = vec4(uGhost.rgb * soft * color.a * uShape.w, 0.0);
    return;
  }
  float a = uOneWay > 0.0 ? along * 0.5 + 0.5 : abs(along), past = uDraw - a;
  float e = echo(abs(x) * 0.8);
  float run = uPulse * pow(0.5 + 0.5 * sin(a * 7.0 + uPulseAt), 6.0);
  float hot = clamp(uShape.z + uFront * exp(-max(past, 0.0) * 3.6), 0.0, 1.0);
  float glint = exp(-pow((x - uGlintAt) / 46.0, 2.0));
  float light = uLine * (1.0 + 0.55 * e + 0.35 * run) + uFlash + glint * 0.8;
  vec3 c = mix(color.rgb, vec3(1.0, 0.62, 0.80) * (0.6 + 0.4 * color.g), uBlush * 0.42);
  // Parlarken beyaza yaklaşır; yalnızca çarpılırsa mavi taşar, çizgi pembeleşir.
  c = mix(c * min(light, 1.0), vec3(0.93, 0.90, 1.0), clamp(light - 1.0, 0.0, 0.92));
  c = mix(c, mix(vec3(1.0, 0.66, 0.26), vec3(1.0, 0.95, 0.84), hot * hot), hot);
  // Kapak yassı bir şerit değil, ışığı üstten alan yuvarlak bir kenardır; işaret ve ince iplikler düz kalır.
  float turned = s / max(w, 1.0);
  c = mix(c, vec3(0.50, 0.33, 0.92), uShape.y * smoothstep(5.0, 10.0, w) * 0.30 * smoothstep(-0.35, 1.0, turned));
  float over = max(-end, 0.0);
  float d = mix(max(abs(s) - w, -end), length(vec2(over, s)) - w, uShape.y);
  // Yürüyen uç yuvarlaktır, varınca işaretteki gibi düz kesilir.
  float front = past * uLong;
  float tip = length(vec2(max(w - front, 0.0), s)) - w;
  d = mix(uOneWay > 0.0 ? max(tip, d) : tip, d, smoothstep(1.0, 1.06, uDraw));
  float body = clamp(0.5 - d * uScale, 0.0, 1.0) * min(1.0, w * uScale * 2.0) * color.a;
  float far = max(d, 0.0);
  float halo = exp(-far / mix(6.5, 9.0, hot)) * smoothstep(29.0, 12.0, far) * (0.05 * uShape.y + 0.34 * e + 0.22 * run + 0.6 * uFlash + 0.12 * uBlush + 0.55 * hot + 0.3 * glint) * smoothstep(0.0, 3.0, w);
  vec3 glow = mix(mix(vec3(0.545, 0.361, 0.965), vec3(1.0, 0.45, 0.62), uBlush), vec3(1.0, 0.60, 0.20), hot);
  float drawn = (uDraw > 1.0 ? 1.0 : smoothstep(-22.0, 0.0, front)) * (uShape.x > 0.0 ? clamp((a - uShape.x) * uLong * uScale + 0.5, 0.0, 1.0) : 1.0);
  o = vec4(min(c, vec3(1.0)) * body + glow * halo * (1.0 - body), body) * drawn * uShape.w;
}`;

/** Kapıların telleri (`wire.ts`): her parça yuvarlak uçlu, ince ışımalı bir çizgi. Birimi CSS pikselidir. */
export const WIRE_VERTEX = `${HEAD}layout(location=0) in vec4 a; layout(location=1) in vec4 b; out vec2 p; flat out vec4 seg, look; uniform vec2 uRes; uniform float uScale;
void main() {
  vec2 d = a.zw - a.xy; float far = length(d); vec2 t = far > 0.001 ? d / far : vec2(1.0, 0.0);
  float pad = max(b.x, b.y) + 22.0;
  p = (gl_VertexID & 1) == 0 ? a.xy - t * pad : a.zw + t * pad;
  p += vec2(-t.y, t.x) * pad * (float(gl_VertexID >> 1) * 2.0 - 1.0);
  seg = a; look = b;
  vec2 c = p * uScale / uRes * 2.0 - 1.0; gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
}`;
export const WIRE = `${HEAD}in vec2 p; flat in vec4 seg, look; out vec4 o; uniform float uScale;
void main() {
  vec2 e = seg.zw - seg.xy, v = p - seg.xy;
  float k = clamp(dot(v, e) / max(dot(e, e), 0.0001), 0.0, 1.0), w = mix(look.x, look.y, k), d = length(v - e * k) - w;
  float body = clamp(0.5 - d * uScale, 0.0, 1.0) * min(1.0, w * uScale * 2.0), far = max(d, 0.0), hot = max(look.w, 0.0);
  float halo = (exp(-far / 3.6) * 0.34 + exp(-far / 11.0) * 0.13) * smoothstep(22.0, 9.0, far);
  vec3 line = hot > 1.0 ? mix(vec3(0.97, 0.79, 0.42), vec3(1.0, 0.95, 0.84), hot - 1.0) : mix(mix(vec3(0.80, 0.74, 0.99), vec3(0.42, 0.25, 0.91), max(-look.w, 0.0)), vec3(0.97, 0.79, 0.42), hot) + vec3(0.10, 0.16, 0.17) * 4.0 * hot * (1.0 - hot);
  // Sönük altın yeşile kaymasın: söndükçe kızarır.
  line *= mix(vec3(1.0), mix(vec3(1.0, 0.72, 0.42), vec3(1.0), look.z), min(hot, 1.0));
  o = vec4((line * body + mix(vec3(0.50, 0.33, 0.96), vec3(1.0, 0.60, 0.20), min(hot, 1.0)) * halo * (1.0 - body)) * look.z, 0.0);
}`;

/** Toz: hızlanınca gittiği yöne uzayan yumuşak ışık; altın payı eksiyse yazılmış sözcük */
export const DUST_VERTEX = `${HEAD}layout(location=0) in vec4 a; layout(location=1) in vec3 b; out vec2 q; out float light, gold, big, bar;
uniform vec2 uRes, uCenter; uniform float uScale, uStreak, uReveal;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float speed = length(a.zw); vec2 along = speed > 0.01 ? a.zw / speed : vec2(1.0, 0.0);
  float size = max(b.x * 3.2 * uScale, 2.2), stretch = min(speed * uStreak * uScale, 90.0 * uScale);
  vec2 at = uCenter + a.xy * uScale + along * corner.x * (size + stretch) + vec2(-along.y, along.x) * corner.y * size;
  q = corner; light = b.y / (1.0 + stretch / size * 0.35) * smoothstep(0.0, 0.35, uReveal * 1.35 - length(a.xy) / 1100.0); gold = max(b.z, 0.0); bar = max(-b.z, 0.0); big = step(12.0, b.x);
  vec2 c = at / uRes * 2.0 - 1.0; gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
}`;
export const DUST = `${HEAD}in vec2 q; in float light, gold, big, bar; out vec4 o; uniform vec3 uLight;
float grain(vec2 p) { return fract(52.98 * fract(dot(p, vec2(0.0671, 0.00584)))) - 0.5; }
void main() {
  // Dizilmiş toz bir sözcük gibi düz bir çubuktur, gezen toz yuvarlak.
  float x = q.x * q.x, d = mix(x, x * x * x * x, bar) + q.y * q.y; if (d > 1.0) discard;
  float halo = (1.0 - d) * (1.0 - d), core = smoothstep(0.16, 0.05, d) * (1.0 - big);
  vec3 c = mix(uLight, vec3(0.95, 0.70, 0.30), gold) * halo * mix(0.42, 1.0, big) + mix(mix(uLight, vec3(1.0), 0.55), vec3(1.0, 0.9, 0.66), gold) * core;
  o = vec4(max(c * light + big * halo * grain(gl_FragCoord.xy) / 200.0, 0.0), 0.0);
}`;
