// GLSL for the live storm scene. Everything is drawn over one real photograph:
// light that goes out with the power, falling and blowing snow driven by the real
// wind, whiteout haze, frost that grows as the house cools, and a cold color grade.

export const VERTEX = /* glsl */ `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

export const FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uPhoto;
uniform sampler2D uFrost;
uniform vec2 uRes;        // canvas size in px
uniform vec2 uPhotoSize;  // photo size in px
uniform float uTime;
uniform float uSnow;      // 0..1 snowfall rate
uniform float uWind;      // -1..1 horizontal wind (positive blows right)
uniform float uWhiteout;  // 0..1 blowing-snow haze
uniform float uPower;     // 1 = lights on, 0 = power out
uniform float uCold;      // 0..1 how cold it is inside (frost on the glass)
uniform float uChill;     // 0..1 how bitter it is outside (cold grade)
uniform float uDay;       // 0..1 daylight

// --- noise --------------------------------------------------------------
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}

// "cover" fit of the photo, anchored a little left so the house stays in frame on phones
vec2 coverUv(vec2 uv) {
  float rc = uRes.x / uRes.y, rp = uPhotoSize.x / uPhotoSize.y;
  vec2 s = rc > rp ? vec2(1.0, rp / rc) : vec2(rc / rp, 1.0);
  vec2 anchor = vec2(0.56, 0.5);
  return (uv - 0.5) * s + mix(vec2(0.5), anchor, 1.0 - s.x);
}

// one layer of falling snow; depth 0 = far, 1 = near
float snowLayer(vec2 uv, float depth, float t) {
  float scale = mix(46.0, 13.0, depth);
  float speed = mix(0.05, 0.22, depth);
  vec2 p = uv * vec2(uRes.x / uRes.y, 1.0) * scale;
  p.y += t * speed * scale;
  p.x -= t * uWind * mix(0.08, 0.5, depth) * scale + sin(t * 0.7 + p.y * 0.3) * 0.15;
  vec2 cell = floor(p), f = fract(p) - 0.5;
  float r = hash(cell);
  // fewer flakes in light snow, and only a few big ones close to the lens
  if (r > uSnow * mix(0.95, 0.28, depth) + 0.03) return 0.0;
  vec2 o = vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5;
  float size = mix(0.016, 0.034, depth) * (0.55 + r);
  float blur = mix(0.01, 0.035, depth * depth);            // near flakes are out of focus
  // fast flakes smear along the wind like a real camera shutter would show them
  vec2 q = f - o * 0.7;
  vec2 dir = normalize(vec2(-uWind * mix(0.4, 1.6, depth), 1.0));
  float along = dot(q, dir), across = dot(q, vec2(dir.y, -dir.x));
  float d = length(vec2(along / (1.0 + depth * (0.6 + abs(uWind) * 2.2)), across));
  return smoothstep(size + blur, size - blur * 0.3, d) * mix(0.55, 1.0, depth);
}

void main() {
  vec2 uv = coverUv(vec2(vUv.x, 1.0 - vUv.y));
  vec3 col = texture(uPhoto, uv).rgb;

  // ---- the house's own lights ------------------------------------------
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  float warm = smoothstep(0.02, 0.18, col.r - col.b);
  float lights = smoothstep(0.32, 0.72, lum) * warm;       // windows, porch, string lights
  float spill = smoothstep(0.12, 0.45, lum) * warm * 0.6;   // the glow those lights throw
  float on = uPower;
  vec3 dark = vec3(lum) * vec3(0.10, 0.12, 0.16);
  col = mix(col, dark, lights * (1.0 - on));
  col = mix(col, col * vec3(0.38, 0.42, 0.52), spill * (1.0 - on));
  col *= mix(0.78, 1.0, on);                                // the street goes darker too

  // ---- daylight (overcast blizzard day) ----------------------------------
  vec3 dayCol = col * 1.9 + vec3(0.16, 0.17, 0.19);
  dayCol = mix(dayCol, vec3(dot(dayCol, vec3(0.33))), 0.45);
  col = mix(col, dayCol, uDay * 0.75);

  // ---- cold grade --------------------------------------------------------
  float g = dot(col, vec3(0.33));
  vec3 coldCol = mix(vec3(g), col, 0.7) * vec3(0.86, 0.95, 1.12);
  col = mix(col, coldCol, 0.35 + uChill * 0.45);

  // ---- whiteout haze and blowing ground snow -----------------------------
  vec2 hp = vUv * vec2(uRes.x / uRes.y, 1.0) * 2.2;
  float haze = fbm(hp + vec2(-uTime * uWind * 0.6, uTime * 0.05));
  float hazeAmt = uWhiteout * smoothstep(0.25, 0.85, haze) * 0.85;
  vec3 hazeCol = mix(vec3(0.20, 0.23, 0.29), vec3(0.86, 0.88, 0.92), uDay);
  hazeCol += vec3(0.10, 0.07, 0.03) * on * (1.0 - uDay);    // lit from the windows at night
  col = mix(col, hazeCol, hazeAmt);
  float ground = smoothstep(0.42, 0.0, vUv.y);
  float streak = fbm(vec2(vUv.x * 3.0 - uTime * uWind * 1.6, vUv.y * 22.0));
  col = mix(col, hazeCol * 1.15, ground * smoothstep(0.45, 0.85, streak) * uWhiteout * 0.7);

  // ---- falling snow ------------------------------------------------------
  vec3 flakeCol = mix(vec3(0.78, 0.82, 0.90), vec3(0.95), uDay);
  float s = 0.0;
  s += snowLayer(vUv, 0.0, uTime) * 0.45;
  s += snowLayer(vUv + 0.11, 0.12, uTime) * 0.55;
  s += snowLayer(vUv + 0.23, 0.25, uTime) * 0.65;
  s += snowLayer(vUv + 0.41, 0.42, uTime) * 0.75;
  s += snowLayer(vUv + 0.57, 0.6, uTime) * 0.85;
  s += snowLayer(vUv + 0.73, 0.8, uTime) * 0.8;
  s += snowLayer(vUv + 0.29, 1.0, uTime) * 0.6;
  // dense fine snow in a blizzard: thin streaks too small to see one by one
  vec2 fp = vec2(vUv.x * 220.0 - uTime * uWind * 42.0, vUv.y * 70.0 + uTime * 9.0);
  float fine = smoothstep(0.72, 0.97, noise(fp)) * smoothstep(0.3, 0.8, noise(fp * 0.13 + 4.0));
  s += fine * uWhiteout * 0.55;
  col += flakeCol * s * (0.35 + uSnow * 0.65);

  // ---- frost creeping in from the edges of the glass ---------------------
  vec2 e = vUv - 0.5;
  float edge = length(e * vec2(1.0, 1.25));
  float grow = mix(0.95, 0.2, uCold);                       // colder = frost reaches further in
  float frostMask = smoothstep(grow, grow + 0.28, edge + (fbm(vUv * 5.0) - 0.5) * 0.25);
  vec3 frostTex = texture(uFrost, vUv * vec2(uRes.x / uRes.y, 1.0) * 0.9).rgb;
  float crystals = smoothstep(0.35, 0.95, dot(frostTex, vec3(0.33)));
  vec3 frosted = mix(col * 0.75 + vec3(0.10, 0.13, 0.17), vec3(0.85, 0.92, 1.0), crystals * 0.85);
  col = mix(col, frosted, frostMask * uCold);

  // ---- vignette ----------------------------------------------------------
  col *= mix(1.0, 0.55, smoothstep(0.45, 1.05, edge));
  outColor = vec4(pow(max(col, 0.0), vec3(0.98)), 1.0);
}`;
