import { IRIS } from "./paint";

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
uniform float uTime, uGain, uReveal, uPulse, uPulseAt; uniform vec4 uFlare[2]; uniform vec2 uEye, uSize;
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
  // Dinlerken ışık dalgaları dıştan göze doğru akar.
  gain *= 1.0 + uPulse * (0.5 + 0.5 * sin(d * 0.011 + uPulseAt));
  o = vec4(sqrt(min(1.0, a * gain)), 0.0, 0.0, 1.0);
}`;

/** Zemin, büyütülen kutup ışığı, gözün arkasındaki koyuluk, ışıma ve renk basamaklarını gizleyen kumlama */
export const BACK = `${HEAD}out vec4 o;
uniform sampler2D uSky, uNoise; uniform vec2 uRes, uEye, uCenter; uniform float uDeep, uScale, uShade, uRed, uHalo, uTurn; uniform vec3 uLight, uNext; uniform vec2 uPower;
void main() {
  vec2 f = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 uv = uEye + (f / uRes - uEye) * uDeep;
  float a = texture(uSky, vec2(uv.x, 1.0 - uv.y)).r; a *= a;
  // Yeni modun rengi gözden dışarı yayılır.
  float turn = smoothstep(0.0, 0.35, uTurn * 1.6 - length((f - uCenter) / uRes.y));
  vec3 light = mix(uLight, uNext, turn); a *= mix(uPower.x, uPower.y, turn);
  vec3 c = mix(vec3(0.0196, 0.0078, 0.0431), mix(light, vec3(0.85, 0.12, 0.42), uRed * 0.45), a);
  vec2 q = (f - uCenter) / uScale;
  float far = length((q - vec2(19.0, 0.0)) / vec2(478.0, 294.0));
  c = mix(c, vec3(0.0235, 0.0078, 0.051), uShade * (far < 0.6 ? mix(0.8, 0.45, far / 0.6) : mix(0.45, 0.0, min(1.0, (far - 0.6) / 0.4))));
  float g = length(q / vec2(1.25, 0.8)) / 330.0;
  c += mix(light * 0.85, vec3(0.85, 0.1, 0.22), uRed) * uHalo * exp(-g * g * 1.6);
  c += vec3(0.0118, 0.0083, 0.0176) * texelFetch(uNoise, ivec2(gl_FragCoord.xy) & 255, 0).a;
  o = vec4(c, 1.0);
}`;

const PLACE = `uniform vec2 uRes, uCenter; uniform float uScale;
vec4 place(vec2 p) { vec2 q = (uCenter + p * uScale) / uRes * 2.0 - 1.0; return vec4(q.x, -q.y, 0.0, 1.0); }`;

export const BALL_VERTEX = `${HEAD}layout(location=0) in vec4 a; out vec2 p; out float s, h; ${PLACE}
void main() { p = a.xy; s = a.z; h = a.w; gl_Position = place(a.xy); }`;

/**
 * Göz akı, iris, gözbebeği ve yansıma. Gözbebeği büyürken lifler de sıkışır. Düşünürken irisin iç ve dış halkası ayrı yöne
 * döner. Gözün içine girerken gözbebeği saydamlaşır, arkasından öbür ekranın ışıkları görünür.
 */
export const BALL = `${HEAD}in vec2 p; in float s, h; out vec4 o;
uniform sampler2D uWhite, uIris, uGlint;
uniform vec2 uGaze; uniform float uPupil, uInner, uOuter, uComet, uCometAt, uGlow, uLevel, uVoice, uTime, uRed, uWindow, uOpen, uScale, uSpark;
const float R = ${IRIS}.0, TAU = 6.2831853;
vec3 fibre(float r, float a) { return texture(uIris, vec2(cos(a), sin(a)) * r / 300.0 + 0.5).rgb; }
void main() {
  vec2 q = (p - uGaze) / (1.0 - 0.5 * uGaze * uGaze / vec2(90000.0, 40000.0));
  float r = length(q), a = atan(q.y, q.x), soft = 1.0 / uScale;
  vec3 c = texture(uWhite, (p - uGaze * 0.55 + vec2(360.0, 230.0)) / vec2(800.0, 460.0)).rgb;
  c += vec3(0.95, 0.62, 0.2) * exp(-max(r - R, 0.0) / 46.0) * (0.10 * uGlow + 0.30 * uLevel * uVoice);
  c = mix(c, vec3(0.082, 0.039, 0.18), 1.0 - smoothstep(-0.7, 0.7, (r - R - 9.0) * uScale));

  float hole = 58.0 * uPupil;
  float wave = sin(r * 0.17 - uTime * 11.0) * uLevel * uVoice * 5.0;
  float rr = mix(58.0, R, clamp((r + wave - hole) / (R - hole), 0.0, 1.0));
  vec3 ring = mix(fibre(rr, a + uInner), fibre(rr, a - uOuter), smoothstep(84.0, 98.0, rr));
  ring *= 1.0 + 0.22 * uGlow + 0.55 * uLevel * uVoice * (1.0 - (rr - 58.0) / 90.0) + 0.35 * uSpark * smoothstep(80.0, 128.0, rr);
  ring = mix(ring, ring * vec3(1.05, 0.62, 0.62), uRed);
  c = mix(ring, c, smoothstep(-0.7, 0.7, (r - R) * uScale));

  // Düşünme: irisin kenarında dolanan, kuyruklu ışık
  float turn = fract((a - uCometAt) / TAU);
  float edge = (r - R - 3.0) / 3.2;
  float head = pow(turn, 2.6) * (1.0 - smoothstep(0.985, 1.0, turn));
  float tip = pow(turn, 26.0) * (1.0 - smoothstep(0.985, 1.0, turn));
  c += uComet * (vec3(1.0, 0.72, 0.26) * exp(-edge * edge) * (head * 1.2 + tip) + vec3(1.0, 0.60, 0.18) * exp(-abs(r - R - 3.0) / 15.0) * (head * 0.35 + tip * 0.9));

  float inside = 1.0 - smoothstep(hole - 3.0, hole + 4.0, r);
  vec3 dark = vec3(0.043, 0.02, 0.094);
  // Konuşma: gözbebeğinin içinde sesle dalgalanan ince halka
  float loop = r - hole * (0.60 + 0.10 * uLevel) - uLevel * 6.5 * (sin(a * 5.0 + uTime * 6.0) * 0.6 + sin(a * 8.0 - uTime * 8.5) * 0.4);
  dark += vec3(0.95, 0.77, 0.40) * uVoice * (0.22 + 0.78 * uLevel) * (exp(-loop * loop * 0.45) + 0.20 * exp(-abs(loop) / 7.0));
  c = mix(c, dark, inside);

  float cover = 1.0 - inside * uWindow;
  vec4 shine = texture(uGlint, (p - uGaze * 0.35) / 300.0 + 0.5) * (1.0 - uWindow);
  c = c * (1.0 - shine.a) + shine.rgb;
  c *= 1.0 - 0.82 * (1.0 - clamp((s * h + 3.0) / 118.0, 0.0, 1.0)) * (1.0 - uWindow);
  c = mix(c, c * vec3(1.0, 0.5, 0.62), uRed * 0.55);
  float fine = length(vec2(dFdx(s), dFdy(s)));
  float alpha = clamp(min(s, 1.0 - s) / max(fine, 1e-5) + 0.5, 0.0, 1.0) * uOpen * cover;
  o = vec4(c * alpha, alpha);
}`;

export const LINE_VERTEX = `${HEAD}layout(location=0) in vec4 a; layout(location=1) in vec2 b; layout(location=2) in vec4 c;
out float s, w, cap, along, x; out vec4 color; ${PLACE}
void main() { s = a.z; w = a.w; cap = b.x; along = b.y; x = a.x; color = c; gl_Position = place(a.xy); }`;

/** Kapak çizgileri: keskin gövde ve çevresinde hafif ışıma. Ses ortadan uçlara, dinleme uçlardan ortaya yürür. */
export const LINE = `${HEAD}in float s, w, cap, along, x; in vec4 color; out vec4 o;
uniform float uScale, uLine, uDraw, uRed, uFlash, uPulse, uPulseAt;
${ECHO_GLSL}
void main() {
  float e = echo(abs(x) * 0.8);
  float run = uPulse * pow(0.5 + 0.5 * sin(abs(along) * 7.0 + uPulseAt), 6.0);
  float light = uLine * (1.0 + 0.55 * e + 0.35 * run) + uFlash;
  vec3 c = mix(color.rgb, vec3(1.0, 0.33, 0.42) * (0.55 + 0.45 * color.g), uRed * 0.85);
  // Parlarken beyaza yaklaşır; yalnızca çarpılırsa mavi taşar, çizgi pembeleşir.
  c = mix(c * min(light, 1.0), vec3(0.93, 0.90, 1.0), clamp(light - 1.0, 0.0, 0.92));
  float body = clamp((w - abs(s)) * uScale + 0.5, 0.0, 1.0) * min(1.0, w * uScale * 2.0) * color.a;
  float out_ = max(abs(s) - w, 0.0);
  float halo = exp(-out_ / 6.5) * smoothstep(26.0, 14.0, out_) * cap * (0.05 + 0.34 * e + 0.22 * run + 0.6 * uFlash + 0.16 * uRed);
  float drawn = smoothstep(0.0, 0.12, uDraw * 1.12 - abs(along));
  o = vec4(min(c, vec3(1.0)) * body + mix(vec3(0.545, 0.361, 0.965), vec3(1.0, 0.2, 0.3), uRed) * halo * (1.0 - body), body) * drawn;
}`;

/** Toz: hızlanınca gittiği yöne uzayan yumuşak ışık */
export const DUST_VERTEX = `${HEAD}layout(location=0) in vec4 a; layout(location=1) in vec3 b; out vec2 q; out float light, gold, big;
uniform vec2 uRes, uCenter; uniform float uScale, uStreak;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float speed = length(a.zw); vec2 along = speed > 0.01 ? a.zw / speed : vec2(1.0, 0.0);
  float size = max(b.x * 3.2 * uScale, 2.2), stretch = min(speed * uStreak * uScale, 90.0 * uScale);
  vec2 at = uCenter + a.xy * uScale + along * corner.x * (size + stretch) + vec2(-along.y, along.x) * corner.y * size;
  q = corner; light = b.y / (1.0 + stretch / size * 0.35); gold = b.z; big = step(12.0, b.x);
  vec2 c = at / uRes * 2.0 - 1.0; gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
}`;
export const DUST = `${HEAD}in vec2 q; in float light, gold, big; out vec4 o; uniform vec3 uLight;
float grain(vec2 p) { return fract(52.98 * fract(dot(p, vec2(0.0671, 0.00584)))) - 0.5; }
void main() {
  float d = dot(q, q); if (d > 1.0) discard;
  float halo = (1.0 - d) * (1.0 - d), core = smoothstep(0.16, 0.05, d) * (1.0 - big);
  vec3 c = mix(uLight, vec3(0.95, 0.70, 0.30), gold) * halo * mix(0.42, 1.0, big) + mix(mix(uLight, vec3(1.0), 0.55), vec3(1.0, 0.9, 0.66), gold) * core;
  o = vec4(max(c * light + big * halo * grain(gl_FragCoord.xy) / 200.0, 0.0), 0.0);
}`;

/**
 * Ekranın köşelerinden çıkan ışık. `e`, en yakın köşeye iki eksende uzaklıktır: dört köşe aynı hesapla çizilir. Kenar
 * boyunca kısa ışınlar, kutup ışığı gibi yer değiştirir. Saydamdır: arkadaki programın üstüne biner.
 */
export const CORNERS = `${HEAD}in vec2 v; out vec4 o;
uniform vec2 uSize; uniform float uUnit, uTime, uShow, uLevel, uTurn; uniform vec3 uLight, uNext;
${ECHO_GLSL}
${NOISE_GLSL}
vec2 edge(float along, float depth, float seed) {
  float fall = exp(-pow(along / (300.0 + 210.0 * uLevel), 1.7));
  float ray = 0.35 + 1.3 * n(along / 46.0 - uTime * 0.9, uTime * 0.8 + seed).r * n(along / 150.0 + uTime * 0.3, uTime * 0.35 + seed).g * 1.6;
  // Köşenin içi hep doludur; ışınlar ondan uzaklaştıkça ayrışır.
  ray = mix(1.15, ray, smoothstep(50.0, 210.0, along));
  float loud = 0.34 + 1.25 * echo(along * 1.5);
  float deep = (9.0 + 74.0 * fall) * (0.55 + 0.65 * uLevel) * ray;
  return vec2(exp(-depth / deep) * 0.62, exp(-depth / 3.2)) * fall * loud;
}
void main() {
  vec2 p = v * uSize, e = min(p, uSize - p) / uUnit;
  vec2 side = step(0.5, v);
  float seed = side.x * 13.0 + side.y * 29.0;
  vec2 a = edge(e.x, e.y, seed), b = edge(e.y * 1.25, e.x, seed + 7.0);
  float glow = exp(-length(e) / (92.0 + 80.0 * uLevel)) * (0.30 + 0.5 * uLevel);
  float soft = 1.0 - (1.0 - min(a.x, 1.0)) * (1.0 - min(b.x, 1.0)) * (1.0 - glow);
  float line = min(1.0, max(a.y, b.y));
  float turn = smoothstep(0.0, 0.35, uTurn * 1.35 - length(e) / 900.0);
  vec3 c = mix(mix(uLight, uNext, turn), vec3(1.0), 0.06 + 0.2 * line);
  float grain = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) - 0.5;
  float alpha = clamp(min(0.86, soft * 0.82 + line * 0.5) * uShow + grain / 220.0 * uShow * smoothstep(0.0, 0.02, soft), 0.0, 1.0);
  o = vec4(c * alpha, alpha);
}`;
