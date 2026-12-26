/**
 * All shaders. The picture is made in small steps:
 *
 *   1. depth    nearest particle in every spot of a small picture
 *   2. gather   every particle near that surface becomes a soft dot
 *   3. light    one smooth picture of light: objects, galaxy, black hole, shooting star
 *   4. glow     one soft blur of that light
 *   5. picture  a page of command lines in thin letters, lit by 3 and 4
 *   6. lines    stars, scan mesh and shooting stars on top
 */

const HEAD = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
`;

const HASH = /* glsl */ `
uint hash(uint a, uint b) {
  uint n = a * 374761393u + b * 668265263u;
  n = (n ^ (n >> 13)) * 1274126177u;
  return n ^ (n >> 16);
}
float chance(uint a, uint b) { return float(hash(a, b) & 1023u) / 1023.0; }
`;

const GALAXY_SPIN = /* glsl */ `
/* The core turns faster than the edge. */
vec3 spinCore(vec3 p, float t) {
  float r = length(p.xz) / 0.13;
  float a = 0.55 * exp(-r * r) * t;
  float c = cos(a), s = sin(a);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}
`;

/** Dims the scene softly behind the text column and the menu, so words always stay readable. */
const READABLE = /* glsl */ `
uniform vec4 uTextBox;
uniform vec2 uTextDim;
uniform vec2 uMenu; /* css px where the menu ends, strength */
float readable(vec2 css) {
  vec2 away = max(uTextBox.xy - css, css - uTextBox.zw);
  float text = 1.0 - uTextDim.x * (1.0 - smoothstep(0.0, uTextDim.y, length(max(away, 0.0))));
  return text * (1.0 - uMenu.y * (1.0 - smoothstep(0.7, 1.15, css.y / uMenu.x)));
}
`;

/* ---------- 1 and 2: particles ---------- */

export const PARTICLE_VERTEX = /* glsl */ `${HEAD}${HASH}${GALAXY_SPIN}
uniform sampler2D uPosA, uNrmA, uColA, uPosB, uNrmB, uColB;
uniform float uStride;
uniform float uKeep;           /* share of the particles that is left while an object dissolves */
uniform mat3 uRotA, uRotB;
uniform vec4 uPlaceA, uPlaceB; /* x, y, z, scale */
uniform vec4 uLightA, uLightB; /* direction, gain */
uniform vec4 uToneA, uToneB;   /* ambient, diffuse, gamma, contrast */
uniform vec4 uMiscA, uMiscB;   /* tick edge, rim, galaxy time, wink */
uniform vec4 uMorph;           /* amount, stagger, swirl, bow */
uniform vec4 uCamera;          /* focal length, middle x, middle y, point size */
uniform vec2 uGridSize;
uniform float uTexel;          /* css pixels per spot of the small picture */
uniform float uLid;
out vec4 vLight;
flat out float vDepth;

struct Dot { vec3 at; vec3 color; float light; float facing; float steep; };

Dot load(ivec2 texel, sampler2D pos, sampler2D nrm, sampler2D col, mat3 rot, vec4 place, vec4 lamp, vec4 tone, vec4 misc) {
  vec4 p = texelFetch(pos, texel, 0);
  vec4 n = texelFetch(nrm, texel, 0);
  vec4 c = texelFetch(col, texel, 0);
  bool twoSided = n.a > 0.25 && n.a < 0.75;
  if (misc.z != 0.0) p.xyz = spinCore(p.xyz, misc.z);
  if (n.a > 0.75 && p.x > misc.x) { p.w = 0.36; c.rgb = vec3(0.62, 0.64, 0.70); }
  if (misc.w > 0.0 && c.a > 0.0) {
    float lid = (c.a * 255.0 - 1.0) / 254.0 * 1.2;
    if (lid < misc.w) p.w = 0.66;
    if (abs(lid - misc.w) * uLid < 0.016) p.w = 0.03;
  }
  vec3 normal = rot * (n.xyz * 2.0 - 1.0);
  vec3 v = rot * p.xyz * place.w + place.xyz;
  float lambert = twoSided ? 0.8 : max(0.0, dot(normal, lamp.xyz));
  float b = p.w * (tone.x + tone.y * pow(lambert, tone.z));
  if (!twoSided) { float k = 1.0 - max(0.0, normal.z); b += k * k * k * 0.45 * misc.y; }
  if (tone.w != 1.0) b = pow(max(b, 0.0), tone.w) * 1.15;
  return Dot(
    vec3(v.xy, 10.0 - v.z), c.rgb, b * lamp.w,
    twoSided ? 1.0 : clamp((normal.z + 0.12) * 8.0, 0.0, 1.0),
    twoSided ? 0.0 : sqrt(max(0.0, 1.0 - normal.z * normal.z)) / max(0.12, normal.z));
}

void main() {
  int id = int(float(gl_VertexID) * uStride);
  ivec2 texel = ivec2(id % 512, id / 512);
  uint u = uint(id);
  float k = 0.0;
  if (uMorph.x > 0.0) {
    k = clamp((uMorph.x - chance(u, 77u) * uMorph.y) / (1.0 - uMorph.y), 0.0, 1.0);
    k = k * k * k * (k * (6.0 * k - 15.0) + 10.0);
  }
  Dot d = Dot(vec3(0.0, 0.0, 1.0), vec3(0.0), 0.0, 0.0, 0.0);
  if (k < 1.0) d = load(texel, uPosA, uNrmA, uColA, uRotA, uPlaceA, uLightA, uToneA, uMiscA);
  if (k > 0.0) {
    Dot e = load(texel, uPosB, uNrmB, uColB, uRotB, uPlaceB, uLightB, uToneB, uMiscB);
    if (k >= 1.0) d = e;
    else {
      float h = sin(3.14159265 * k);
      float turn = chance(u, 5u) * 6.2831853 + k * 3.0;
      float far = chance(u, 9u);
      d.at = mix(d.at, e.at, k) + h * vec3(uMorph.z * cos(turn) * far, uMorph.z * sin(turn) * far + uMorph.w, uMorph.z * (far - 0.5) * 1.5);
      d.color = mix(d.color, e.color, k);
      d.light = mix(d.light, e.light, k) * (1.0 - 0.35 * h) + 0.10 * h * mix(uLightA.w, uLightB.w, k);
      d.facing = max(mix(d.facing, e.facing, k), h * 0.8);
      d.steep = mix(d.steep, e.steep, k);
    }
  }
  float f = uCamera.x / d.at.z;
  vec2 css = vec2(uCamera.y + d.at.x * f, uCamera.z - d.at.y * f);
  vLight = vec4(d.color, d.light * d.facing * min(1.0, (d.at.z - 0.25) * 1.2));
  /* A steep surface gets deeper within the size of one dot. That must not count as hidden. */
  vDepth = d.at.z - d.steep * 1.5 * uTexel / f;
  gl_PointSize = uCamera.w;
  gl_Position = d.facing <= 0.02 || d.at.z < 0.25 || chance(u, 55u) > uKeep
    ? vec4(2.0, 2.0, 2.0, 1.0)
    : vec4(css.x / uGridSize.x * 2.0 - 1.0, 1.0 - css.y / uGridSize.y * 2.0, d.at.z / 16.0 - 1.0, 1.0);
}
`;

export const DEPTH_FRAGMENT = /* glsl */ `${HEAD}
layout(location = 0) out vec4 result;
void main() { result = vec4(0.0); }
`;

/** A soft dot. However it moves, its light always adds up to the same amount, so nothing flickers. */
const SOFT_DOT = /* glsl */ `
float soft(float x) {
  x = abs(x);
  return x < 0.5 ? 0.75 - x * x : 0.5 * (1.5 - x) * (1.5 - x);
}
float softDot(vec2 at) { return soft((at.x - 0.5) * 3.0) * soft((at.y - 0.5) * 3.0); }
`;

export const GATHER_FRAGMENT = /* glsl */ `${HEAD}${SOFT_DOT}
uniform sampler2D uNearest;
uniform float uTolerance; /* how far behind the nearest particle still counts. Below zero: count everything, used for the galaxy */
uniform float uWeight;
in vec4 vLight;
flat in float vDepth;
layout(location = 0) out vec4 total;
layout(location = 1) out vec4 count;
void main() {
  float w = softDot(gl_PointCoord) * uWeight;
  if (uTolerance >= 0.0) {
    float behind = vDepth - texelFetch(uNearest, ivec2(gl_FragCoord.xy), 0).r * 32.0;
    w *= clamp(2.0 - behind / uTolerance, 0.0, 1.0);
    if (w <= 0.0) discard;
  }
  total = vec4(vLight.rgb * vLight.a, vLight.a) * w;
  count = vec4(w);
}
`;

/* ---------- full-screen passes ---------- */

export const SCREEN_VERTEX = /* glsl */ `${HEAD}
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Small lights placed by the page: the pieces of a caught star. They are added to the light of step 3. */
export const GLINT_VERTEX = /* glsl */ `${HEAD}
in vec2 spot; /* css px */
in vec3 color;
uniform vec2 uGridSize;
uniform float uStrength;
flat out vec3 vColor;
void main() {
  vColor = color * uStrength;
  gl_PointSize = 3.0;
  gl_Position = vec4(spot.x / uGridSize.x * 2.0 - 1.0, 1.0 - spot.y / uGridSize.y * 2.0, 0.0, 1.0);
}
`;

export const GLINT_FRAGMENT = /* glsl */ `${HEAD}${SOFT_DOT}
flat in vec3 vColor;
layout(location = 0) out vec4 result;
void main() { result = vec4(vColor * softDot(gl_PointCoord), 0.0); }
`;

/** Result: colour times brightness, and how much of the background a solid object covers. */
export const LIGHT_FRAGMENT = /* glsl */ `${HEAD}
uniform sampler2D uSolid, uSolidCount, uCloud, uCloudCount, uHoleImage, uBefore;
uniform float uTexel;    /* css px per spot */
uniform float uDensity;  /* 0 when there is no galaxy */
uniform vec4 uHole;      /* middle and half size in css px */
uniform float uHoleOn;
uniform vec4 uTail;      /* shooting star: head, then the way back to the end of its tail, css px */
uniform vec2 uTailLight; /* brightness, width */
uniform vec4 uSpots[4];  /* parts that turn green: middle and radius in css px, how strongly */
uniform float uReveal;   /* 0 to 1 while the objects fade in for the first time */
uniform float uFresh;    /* share of the new light. The rest stays from the last picture, so nothing jumps. */
layout(location = 0) out vec4 result;

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec2 css = vec2(gl_FragCoord.x, float(textureSize(uBefore, 0).y) - gl_FragCoord.y) * uTexel;
  vec3 color = vec3(0.0);
  float v = 0.0;
  float cover = 0.0;

  if (uDensity > 0.0) {
    float n = texelFetch(uCloudCount, at, 0).r;
    if (n > 1e-4) {
      vec4 sum = texelFetch(uCloud, at, 0);
      v = sum.a / n * (1.0 - exp(-n * uDensity)) * 1.25;
      color = sum.rgb / max(sum.a, 1e-4);
      cover = min(1.0, v);
    }
  }
  float n = texelFetch(uSolidCount, at, 0).r;
  if (n > 1e-4) {
    vec4 sum = texelFetch(uSolid, at, 0);
    float full = 1.0 - exp(-n);
    float s = sum.a / n * full;
    if (s >= v) { v = s; color = sum.rgb / max(sum.a, 1e-4); }
    cover = max(cover, full);
  }

  if (uHoleOn > 0.0) {
    vec2 uv = (css - uHole.xy) / uHole.zw * vec2(0.5, -0.5) + 0.5;
    if (all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) {
      float texels = float(textureSize(uHoleImage, 0).x) * uTexel / (uHole.z * 2.0);
      vec3 glow = textureLod(uHoleImage, uv, max(0.0, log2(texels))).rgb * uHoleOn;
      float top = max(glow.r, max(glow.g, glow.b));
      if (top * 1.5 > v) { v = top * 1.5; color = glow / max(top, 1e-4); }
    }
  }
  v *= uReveal;

  for (int i = 0; i < 4; i++) {
    vec4 spot = uSpots[i];
    if (spot.w <= 0.0) continue;
    float on = spot.w * (1.0 - smoothstep(0.95, 1.15, distance(css, spot.xy) / spot.z));
    color = mix(color, vec3(0.41, 0.96, 0.67), on);
    v *= 1.0 + 0.4 * on;
  }

  if (uTailLight.x > 0.0) {
    /* The nearest point of the tail. A star that has just started is still a dot without a tail. */
    vec2 d = css - uTail.xy;
    float f = clamp(dot(d, uTail.zw) / max(dot(uTail.zw, uTail.zw), 1.0), 0.0, 1.0);
    float away = distance(d, uTail.zw * f) / (uTailLight.y * (1.0 - 0.6 * f));
    float b = pow(1.0 - f, 1.5) * exp(-away * away) * uTailLight.x * (1.0 - cover);
    if (b > v) { v = b; color = vec3(0.88, 0.96, 1.0); }
  }

  vec4 now = vec4(min(vec3(1.0), color) * min(1.0, 1.03 * pow(max(v, 0.0), 1.1)), cover * uReveal);
  if (!(now.r + now.g + now.b < 4.0)) now = vec4(0.0);
  result = mix(texelFetch(uBefore, at, 0), now, uFresh);
}
`;

export const GLOW_FRAGMENT = /* glsl */ `${HEAD}
uniform sampler2D uSource;
uniform ivec2 uStep;
uniform float uSigma;
layout(location = 0) out vec4 result;
void main() {
  ivec2 size = textureSize(uSource, 0);
  ivec2 at = ivec2(gl_FragCoord.xy);
  int reach = int(ceil(uSigma * 2.6));
  vec3 sum = vec3(0.0);
  float weight = 0.0;
  for (int i = -reach; i <= reach; i++) {
    float w = exp(-0.5 * float(i * i) / (uSigma * uSigma));
    ivec2 p = at + i * uStep;
    weight += w;
    if (p.x < 0 || p.y < 0 || p.x >= size.x || p.y >= size.y) continue;
    sum += texelFetch(uSource, p, 0).rgb * w;
  }
  result = vec4(sum / weight, 1.0);
}
`;

export const PICTURE_FRAGMENT = /* glsl */ `${HEAD}${HASH}${READABLE}
uniform sampler2D uLight, uGlyphs, uPage, uGlow, uHoleImage;
uniform ivec2 uCellPixels;
uniform vec2 uCells;
uniform vec2 uGridSize; /* css px that the light picture covers */
uniform float uRatio;   /* device pixels per css pixel */
uniform float uHeight;  /* device pixels */
uniform float uTime, uRain, uGlowAmount, uFill, uHoleOn;
uniform vec4 uHole;
layout(location = 0) out vec4 result;

const vec3 GREEN = vec3(0.408, 0.961, 0.667);

float ink(int glyph, ivec2 inCell) {
  return glyph < 0 ? 0.0 : texelFetch(uGlyphs, ivec2(glyph * uCellPixels.x + inCell.x, inCell.y), 0).r;
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.x, uHeight - gl_FragCoord.y);
  ivec2 cell = p / uCellPixels;
  ivec2 inCell = p - cell * uCellPixels;
  vec2 css = (vec2(p) + 0.5) / uRatio;
  vec2 uv = vec2(css.x / uGridSize.x, 1.0 - css.y / uGridSize.y);
  vec3 light = min(texture(uLight, uv).rgb, 1.0);
  /* Deeper shadows. They keep a shape clear, although it is only drawn with thin letters. */
  light *= pow(max(light.r, max(light.g, light.b)) + 1e-4, 0.25);
  vec3 body = light;

  /* From time to time each line is typed anew, from left to right, at its own moment. */
  uint line = uint(cell.y);
  float seconds = 14.0 + 12.0 * chance(line, 3u);
  float turn = uTime / seconds + 8.0 * chance(line, 7u);
  float typed = fract(turn) * seconds * 70.0 - float(cell.x);
  uint which = hash(line, uint(int(turn)) + (typed < 0.0 ? 0u : 1u));
  vec2 c = texelFetch(uPage, ivec2((cell.x + int(which >> 8u)) & 511, int(which & 127u)), 0).rg;
  float shape = ink(int(c.r * 255.0 + 0.5) - 1, inCell);
  float tone = c.g; /* 0 marks the prompt */

  float bright = max(light.r, max(light.g, light.b));
  vec3 letter = tone > 0.0 ? light * tone : mix(light, GREEN * bright, 0.7);
  /* the page itself stays faintly visible everywhere */
  vec3 color = shape * (letter + vec3(0.034, 0.037, 0.041));
  if (typed >= 0.0 && typed < 1.0 && inCell.x < 2 && inCell.y > 1) color += light * 0.8;

  if (uRain > 0.0) {
    uint x = uint(cell.x);
    float k = min(1.0, uRain * 1.6 - chance(x, 31u) * 0.6);
    if (k > 0.0) {
      float v = bright;
      float speed = 26.0 + float(hash(x, 32u) & 31u) * 1.3;
      float len = 22.0 + float(hash(x, 33u) & 31u);
      float period = uCells.y + len + float(hash(x, 34u) & 63u);
      float q = mod(uTime * speed + float(hash(x, 35u) & 255u), period) - float(cell.y);
      bool head = q >= 0.0 && q < 1.2;
      float drop = q >= 0.0 && q < len ? pow(1.0 - q / len, 1.3) * 0.8 : 0.0;
      uint h = hash(line, x);
      int glyph = int(hash(h, uint(uTime * 1.6 + float(h & 255u) / 255.0)) % 94u);
      vec3 falling = (head ? vec3(0.85, 1.0, 0.92) : vec3(0.18, 1.0, 0.45)) * (head ? 1.0 : max(v * 0.85, drop + v * 0.45));
      color = mix(color, falling * ink(glyph, inCell), k);
      body = mix(body, body.g * vec3(0.18, 1.0, 0.45), k);
    }
  }

  color += texture(uGlow, uv).rgb * uGlowAmount;
  color += body * uFill;
  if (uHoleOn > 0.0) {
    vec2 q = (css - uHole.xy) / uHole.zw * vec2(0.5, -0.5) + 0.5;
    if (all(greaterThan(q, vec2(0.0))) && all(lessThan(q, vec2(1.0)))) color += texture(uHoleImage, q).rgb * 0.34 * uHoleOn;
  }
  result = vec4(vec3(6.0, 7.0, 8.0) / 255.0 + color * readable(css), 1.0);
}
`;

/* ---------- 6: thin bright lines and dots, added on top ---------- */

const LINE_TOOLS = /* glsl */ `
uniform vec2 uWindow; /* css px */
in vec2 corner;
flat out vec4 vLine;
flat out float vRadius;
flat out vec3 vColor;
out vec2 vAt;
void line(vec2 a, vec2 b, float radius, vec3 color) {
  vec2 along = b - a;
  float len = length(along);
  along = len > 0.001 ? along / max(len, 0.001) : vec2(1.0, 0.0);
  float pad = radius + 1.0;
  vec2 at = mix(a, b, corner.x * 0.5 + 0.5) + along * corner.x * pad + vec2(-along.y, along.x) * corner.y * pad;
  vLine = vec4(a, b);
  vRadius = radius;
  vColor = color;
  vAt = at;
  gl_Position = vec4(at.x / uWindow.x * 2.0 - 1.0, 1.0 - at.y / uWindow.y * 2.0, 0.0, 1.0);
}
void nothing() { vLine = vec4(0.0); vRadius = 0.0; vColor = vec3(0.0); vAt = vec2(0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
`;

/** Solid objects hide the stars, on their dark side too. */
const COVERED = /* glsl */ `
uniform sampler2D uLight;
uniform vec2 uGridSize;
float uncovered(vec2 css) {
  vec4 near = textureLod(uLight, vec2(css.x / uGridSize.x, 1.0 - css.y / uGridSize.y), 0.0);
  return clamp(1.0 - 1.6 * max(near.a, max(near.r, near.b)), 0.0, 1.0);
}
`;

export const LINE_FRAGMENT = /* glsl */ `${HEAD}
uniform float uRatio;
flat in vec4 vLine;
flat in float vRadius;
flat in vec3 vColor;
in vec2 vAt;
layout(location = 0) out vec4 result;
void main() {
  vec2 ab = vLine.zw - vLine.xy;
  float t = clamp(dot(vAt - vLine.xy, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
  float away = distance(vAt, vLine.xy + ab * t) - vRadius;
  result = vec4(vColor * clamp(0.5 - away * uRatio, 0.0, 1.0), 1.0);
}
`;

export const STAR_VERTEX = /* glsl */ `${HEAD}${LINE_TOOLS}${COVERED}${READABLE}
in vec4 star; /* x, y, depth, brightness */
uniform float uTravel, uStreak, uFine;
uniform vec2 uPan;
uniform vec3 uShadow; /* nothing shines through the black hole */
void main() {
  float z = fract(star.z - uTravel) * 0.97 + 0.03;
  float z2 = z + uStreak;
  float b = clamp((1.0 - z) * 1.2, 0.0, 1.0) * clamp((z - 0.03) * 14.0, 0.0, 1.0) * (0.35 + 0.65 * star.w * star.w);
  if (b < 0.04 || z2 < 0.02) { nothing(); return; }
  vec2 spread = star.xy * vec2(330.0 / 1920.0, 230.0 / 1080.0) * uWindow;
  vec2 a = uWindow * 0.5 + spread / z + uPan / (z + 0.25);
  vec2 e = uWindow * 0.5 + spread / z2 + uPan / (z2 + 0.25);
  float len = distance(a, e);
  float light = min(1.0, b * 1.335) * uncovered(a) * readable(a);
  if (distance(a, uShadow.xy) < uShadow.z || light < 0.01) { nothing(); return; }
  vec3 color = vec3(0.92, 0.97, 1.0) * light;
  float size = uFine;
  if (len > 2.5) line(a, e, (z > 0.12 ? 0.5 : 0.95) * size, color * min(1.0, 0.35 + 5.0 / len));
  else line(a, a, (0.8 + 0.95 * b) * size, color);
}
`;

/** Lines placed by the page: shooting star cores and the scan line. */
export const SEGMENT_VERTEX = /* glsl */ `${HEAD}${LINE_TOOLS}${COVERED}${READABLE}
in vec4 ends;
in vec4 ink;     /* colour, radius */
in float behind; /* 1: hidden by objects */
void main() {
  vec2 middle = (ends.xy + ends.zw) * 0.5;
  line(ends.xy, ends.zw, ink.w, ink.rgb * (behind > 0.5 ? uncovered(ends.zw) : 1.0) * readable(middle));
}
`;

/** Bright twinkling stars that sit in the galaxy's arms. */
export const SPARK_VERTEX = /* glsl */ `${HEAD}${GALAXY_SPIN}${LINE_TOOLS}${READABLE}
in vec3 spot;
in float size;
uniform mat3 uRotA;
uniform vec4 uPlaceA;
uniform vec4 uCamera;
uniform float uSpin, uTime, uAlpha, uFine;
void main() {
  vec3 v = uRotA * spinCore(spot, uSpin) * uPlaceA.w + uPlaceA.xyz;
  float d = 10.0 - v.z;
  if (d < 0.25) { nothing(); return; }
  vec2 at = vec2(uCamera.y + v.x * uCamera.x / d, uCamera.z - v.y * uCamera.x / d);
  float light = uAlpha * (0.55 + 0.45 * size) * (0.8 + 0.2 * sin(uTime * 3.0 + float(gl_InstanceID)));
  line(at, at, (0.9 + 1.7 * pow(size, 5.0)) * uFine, vec3(0.9, 0.95, 1.0) * light * readable(at));
}
`;

/** The green wire mesh of the face scan. */
export const MESH_VERTEX = /* glsl */ `${HEAD}${LINE_TOOLS}
in vec3 fromPoint;
in vec3 toPoint;
in vec3 fromNormal;
in vec3 toNormal;
uniform mat3 uRotA;
uniform vec4 uPlaceA;
uniform vec4 uCamera;
uniform float uAlpha, uScan, uUnit, uFine;
vec2 onScreen(vec3 p) {
  vec3 v = uRotA * p * uPlaceA.w + uPlaceA.xyz;
  float f = uCamera.x / (10.0 - v.z);
  return vec2(uCamera.y + v.x * f, uCamera.z - v.y * f);
}
void main() {
  float facing = min((uRotA * fromNormal).z, (uRotA * toNormal).z);
  if (facing < 0.02) { nothing(); return; }
  vec2 a = onScreen(fromPoint);
  vec2 b = onScreen(toPoint);
  vec2 middle = (a + b) * 0.5;
  float faceX = uCamera.y + uPlaceA.x * uCamera.x / 10.0;
  float side = clamp((middle.x - faceX + 20.0 * uUnit) / (190.0 * uUnit), 0.0, 1.0);
  float near = (middle.y - uScan) / (55.0 * uUnit);
  float alpha = clamp((middle.y > uScan ? side * 0.42 : 0.0) + exp(-near * near) * 1.2, 0.0, 1.0) * uAlpha;
  if (alpha < 0.03) { nothing(); return; }
  /* Slightly short of the corners, so they do not turn into bright knots. */
  vec2 gap = normalize(b - a + 1e-4) * min(0.8 * uFine, 0.3 * distance(a, b));
  line(a + gap, b - gap, 0.5 * uFine, vec3(0.373, 0.882, 0.588) * alpha * mix(0.6, 0.95, smoothstep(0.02, 0.4, facing)));
}
`;

/* ---------- black hole ---------- */

/**
 * Follows a light ray for every pixel as gravity bends it around the hole, and
 * notes where it crosses the disc (up to three times). This never changes, so
 * it is worked out once.
 */
export const HOLE_PATHS_FRAGMENT = /* glsl */ `${HEAD}
uniform vec2 uSize;
layout(location = 0) out vec4 first;  /* radius and angle, twice */
layout(location = 1) out vec4 second; /* radius and angle of the third crossing */
void main() {
  const float FAR = 26.0;
  float tilt = radians(9.0), roll = radians(-10.0);
  vec2 q = (gl_FragCoord.xy - uSize * 0.5) / (uSize.x * 0.84375);
  q = vec2(q.x * cos(roll) - q.y * sin(roll), q.x * sin(roll) + q.y * cos(roll));
  vec3 p = vec3(0.0, FAR * sin(tilt), -FAR * cos(tilt));
  vec3 d = normalize(vec3(q.x, q.y * cos(tilt) - sin(tilt), q.y * sin(tilt) + cos(tilt)));
  vec3 spin = cross(p, d);
  float pull = -1.5 * dot(spin, spin);
  vec2 hits[3];
  hits[0] = hits[1] = hits[2] = vec2(0.0);
  int found = 0;
  for (int i = 0; i < 700 && found < 3; i++) {
    float r2 = dot(p, p), r = sqrt(r2);
    if (r < 1.0 || r > FAR * 1.6) break;
    float dt = max(0.02, min(0.35, 0.05 * r));
    d += pull / (r2 * r2 * r) * p * dt;
    vec3 next = p + d * dt;
    if (p.y * next.y < 0.0) {
      vec3 hit = mix(p, next, p.y / (p.y - next.y));
      float at = length(hit.xz);
      if (at > 2.4 && at < 13.0) hits[found++] = vec2(at, atan(hit.z, hit.x));
    }
    p = next;
  }
  first = vec4(hits[0], hits[1]);
  second = vec4(hits[2], 0.0, 1.0);
}
`;

export const HOLE_SHADE_FRAGMENT = /* glsl */ `${HEAD}${HASH}
uniform sampler2D uFirst, uSecond;
uniform float uTurn;
layout(location = 0) out vec4 result;
float grain(int x, int y) { return float(hash(uint(x), uint(y)) & 65535u) / 65535.0; }
float noise(float x, float y, int period) {
  int i = int(floor(x)), j = int(floor(y));
  float u = fract(x), v = fract(y);
  u = u * u * (3.0 - 2.0 * u);
  v = v * v * (3.0 - 2.0 * v);
  int a = ((i % period) + period) % period;
  int b = (a + 1) % period;
  return mix(mix(grain(a, j), grain(b, j), u), mix(grain(a, j + 1), grain(b, j + 1), u), v);
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 one = texelFetch(uFirst, at, 0);
  vec2 hits[3];
  hits[0] = one.xy; hits[1] = one.zw; hits[2] = texelFetch(uSecond, at, 0).xy;
  float light = 0.0, through = 1.0;
  for (int i = 0; i < 3; i++) {
    float r = hits[i].x;
    if (r <= 0.0) break;
    float phase = hits[i].y / 6.2831853 + 0.5 + uTurn + 1.1 / r;
    float disc = min(1.0, (r - 2.4) / 0.7) * pow(max(0.0, (13.0 - r) / 10.6), 1.5);
    float n = 0.5 * noise(phase * 10.0, r * 7.0, 10) + 0.3 * noise(phase * 22.0, r * 17.0, 22) + 0.2 * noise(phase * 40.0, r * 34.0, 40);
    light += through * disc * (0.18 + 1.5 * n * n) * (1.0 - 0.45 * cos(hits[i].y)) * 2.1 / (1.0 + 0.1 * r);
    through *= 1.0 - min(0.75, disc * 0.9);
  }
  float l = 1.0 - exp(-light * 1.15);
  result = vec4(
    min(1.0, 1.05 * pow(l, 0.8)),
    min(1.0, 0.62 * pow(l, 1.25) + 0.33 * pow(l, 4.0)),
    min(1.0, 0.22 * pow(l, 1.9) + 0.55 * pow(l, 5.0)),
    1.0);
}
`;
