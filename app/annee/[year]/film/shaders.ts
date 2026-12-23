/**
 * The film's shaders (WebGL 2). A point's place is a function of the film's time alone: nothing is
 * simulated from one frame to the next, so any instant can be painted directly.
 */

/** Height of the relief (km, before exaggeration) and the wipe between the two sheets. */
const COMMON = `
precision highp float;
precision highp sampler2D;
`;

const RELIEF = `
uniform sampler2D uHeight;   // metres above the lowest point, 257 x 257 over 32 km
uniform float uRelief;       // vertical exaggeration
float heightAt(vec2 km) {
  vec2 g = clamp((km / 32.0 + 0.5) * 256.0, 0.0, 255.999);
  ivec2 i = ivec2(g);
  vec2 f = g - vec2(i);
  float a = mix(texelFetch(uHeight, i, 0).r, texelFetch(uHeight, i + ivec2(1, 0), 0).r, f.x);
  float b = mix(texelFetch(uHeight, i + ivec2(0, 1), 0).r, texelFetch(uHeight, i + ivec2(1, 1), 0).r, f.x);
  return mix(a, b, f.y);
}
float liftAt(vec2 km) { return heightAt(km) * 0.001 * uRelief; }
`;

/** Which sheet a place shows: 0 = the one before the wipe, 1 = the one after. */
const WIPE = `
uniform vec4 uWipe;          // radius (km, or half-heights on screen), softness, on screen?, centre height
uniform vec2 uSheets;        // the sheet before and after: 0 night, 1 day
// uWipe.w = height of the wipe's centre when it crosses the stage.
float sheetAt(float d) {
  float w = 1.0 - smoothstep(uWipe.x - uWipe.y, uWipe.x, d);
  return mix(uSheets.x, uSheets.y, uWipe.x <= 0.0 ? 0.0 : w);
}
`;

export const GRAIN_VERT = `#version 300 es
${COMMON}
layout(location = 0) in vec4 aRide;   // ride, place along the course, rider, random
layout(location = 1) in vec4 aShape;  // place in the figures (x, y), place in the heart (x, y)

uniform mat4 uView;
uniform mat4 uProj;
uniform sampler2D uCourses;  // 256 x rides: x, z (km), normal x, normal z
uniform sampler2D uRides;    // 4 x rides, see gl-scene.ts
uniform float uT;
uniform vec2 uStage;         // half-width in half-heights, stage height in device px
uniform float uTan;          // tan(fov / 2)
uniform vec4 uBox;           // the figures: centre x, y, scale, point px
uniform float uBurst;
uniform float uDotPx;
uniform vec4 uMapDot;        // point size on the map (km, min px, max px), lane width (km)
uniform vec4 uMorph;         // straight courses, Carré Vert, favourites, heart
uniform vec4 uFocus;         // ride in focus, how much the others fade, raised climbs, km per storey of 100 m
uniform vec4 uBars;          // left, top, width per km, row height
uniform vec4 uSquares;       // left, base, column step, rows of columns
uniform vec4 uSquares2;      // square side, vertical step, columns per row, row height
uniform vec4 uFavs[5];       // centre x, y, radius, turn
uniform vec4 uHeart;         // centre x, y, scale, turn
uniform float uShock;        // radius of the beat running through the heart
uniform vec4 uSizes;         // point px: bars, squares, favourites, heart
uniform vec4 uPointer;       // x, y, reach, strength (stage units)
uniform float uGhost;         // > 0: the pale print the figures leave, at this strength
uniform vec3 uRed;
uniform vec3 uGreen;
uniform vec3 uSpark;
${RELIEF}
out vec4 vColor;
out float vSize;

const float D = 10.0;
const float LONGEST_ROWS = 4.0;
const float FALL = 0.7;
const float RUN = 1.7;

float sat(float v) { return clamp(v, 0.0, 1.0); }
float inOut(float p) { return p < 0.5 ? 4.0 * p * p * p : 1.0 - pow(-2.0 * p + 2.0, 3.0) * 0.5; }
float outQuint(float p) { return 1.0 - pow(1.0 - p, 5.0); }
// A move every point starts at its own moment: \`late\` 0 leaves first, 1 last.
float turnOf(float p, float late, float spread) { return inOut(sat(p * (1.0 + spread) - late * spread)); }
vec4 course(float ride, float s) {
  float f = clamp(s, 0.0, 1.0) * 255.0;
  int i = int(min(f, 254.0));
  int r = int(ride);
  return mix(texelFetch(uCourses, ivec2(i, r), 0), texelFetch(uCourses, ivec2(i + 1, r), 0), f - float(i));
}
vec3 onStage(vec2 p, float z) { return vec3(p * uTan * (D - z), z - D); }
vec3 drift(float a, float b) { return vec3(sin(a * 41.0 + b * 7.0), sin(a * 67.0 + 2.0), cos(a * 53.0 + b * 5.0)); }

void main() {
  float ride = aRide.x;
  float s = aRide.y;
  float lane = aRide.z;
  float seed = aRide.w;
  float seedB = fract(seed * 97.31);
  float seedC = fract(seed * 57.77);
  vec4 r0 = texelFetch(uRides, ivec2(0, int(ride)), 0); // start, riders, distance, climb
  vec4 r1 = texelFetch(uRides, ivec2(1, int(ride)), 0); // column, rank by length, favourite or -1, nth time on the course
  vec4 r2 = texelFetch(uRides, ivec2(2, int(ride)), 0); // course centre x, z, 1 / half extent

  // 1. The figures, thrown out of a single point.
  float burst = outQuint(sat(uBurst * 1.4 - seedB * 0.4));
  vec2 fig = aShape.xy * uBox.z;
  float spin = (1.0 - burst) * (2.2 + 2.0 * seedC);
  fig = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * fig * burst;
  float puff = sin(3.14159 * burst) * (seed - 0.35) * 5.0;
  vec2 breathe = 0.0016 * vec2(sin(uT * 2.1 + seed * 80.0), cos(uT * 1.7 + seedB * 80.0));
  vec3 pos = onStage(fig + uBox.xy * burst + breathe, puff);
  float size = uBox.w * (1.0 + 0.35 * (seedC - 0.5));
  float alpha = 1.0;
  float spark = 0.0;

  if (uGhost > 0.0) {
    gl_Position = uProj * vec4(pos, 1.0);
    gl_Position.z = 0.0;
    gl_PointSize = size;
    vSize = size;
    vColor = vec4(uSpark, uGhost);
    return;
  }

  // 2. The ride leaves the figures, gathers in Blanmont and runs its course.
  float tau = uT - r0.x - seedB * 0.3;
  float fall = sat(tau / FALL);
  float flat_ = 0.0;
  if (tau > 0.0) {
    float head = 1.0 - pow(1.0 - sat((tau - FALL * 0.75) / RUN), 1.7);
    float si = min(head * 1.001, s);
    vec4 c = course(ride, si);
    float lat = (lane - (r0.y - 1.0) * 0.5) * uMapDot.w;
    vec3 w = vec3(c.x + c.z * lat, 0.0, c.y + c.w * lat);
    // Climbs stand as storeys, one per 100 m.
    float storey = floor(seedC * max(1.0, floor(r0.w / 100.0 + 0.5)));
    w.y = liftAt(w.xz) + 0.04 + r1.w * 0.05 + storey * uFocus.w * uFocus.z;
    vec3 onMap = (uView * vec4(w, 1.0)).xyz;
    float e = fall * fall * (3.0 - 2.0 * fall);
    float air = sin(3.14159 * e);
    pos = mix(pos, onMap, e) + drift(seed, ride) * vec3(0.5, 0.35, 0.4) * air * mix(1.0, length(onMap) * 0.06, e);
    float px = clamp(uMapDot.x * uStage.y / (2.0 * uTan * max(0.05, -onMap.z)), uMapDot.y, uMapDot.z);
    size = mix(size, px, e);
    float running = step(si, s - 0.0005) * step(0.001, fall);
    spark = running * 0.85;
    size *= 1.0 + 0.5 * running;
    flat_ = e;
    bool focus = abs(ride - uFocus.x) < 0.5;
    alpha *= focus ? 1.0 : 1.0 - uFocus.y;
    size = focus ? mix(size, clamp(0.15 * uStage.y / (2.0 * uTan * max(0.05, -onMap.z)), uMapDot.y * 1.7, uMapDot.z), min(1.0, uFocus.y * 1.2)) : size;
  }

  // 3. Every course pulled straight, longest on top.
  float k = turnOf(uMorph.x, s * 0.7 + seedB * 0.3, 0.7);
  if (k > 0.0) {
    float bar = (lane + 0.5 + (seedC - 0.5) * 0.6) / max(1.0, r0.y);
    // The longest is printed as thick as LONGEST_ROWS others.
    float top = r1.y < 0.5 ? 0.0 : r1.y + LONGEST_ROWS;
    float thick = r1.y < 0.5 ? LONGEST_ROWS : 0.74;
    vec2 p = vec2(uBars.x + s * r0.z * uBars.z, uBars.y - (top + thick * bar) * uBars.w);
    pos = mix(pos, onStage(p, 0.0), k);
    size = mix(size, uSizes.x * (r1.y < 0.5 ? 2.0 : 1.0), k);
    flat_ *= 1.0 - k;
  }

  // 4. One square per rider and per ride.
  k = turnOf(uMorph.y, (r1.x / max(1.0, uSquares2.z * uSquares.w)) * 0.7 + seedB * 0.3, 1.0);
  if (k > 0.0) {
    float row = floor(r1.x / uSquares2.z);
    float col = r1.x - row * uSquares2.z;
    vec2 corner = vec2(uSquares.x + col * uSquares.z, uSquares.y + (uSquares.w - 1.0 - row) * uSquares2.w + lane * uSquares2.y);
    vec2 p = corner + vec2(seedC, fract(seed * 311.7)) * uSquares2.x;
    vec3 to = onStage(p, 0.0);
    pos = mix(pos, to, k) + drift(seedB, ride) * vec3(0.6, 0.5, 0.8) * sin(3.14159 * k);
    size = mix(size, uSizes.y, k);
    alpha = mix(alpha, 1.0, k);
    flat_ *= 1.0 - k;
  }
  float green = k;

  // 5. The favourite courses, one storey per ride.
  k = turnOf(uMorph.z, seedB * 0.4 + s * 0.6, 0.8);
  if (k > 0.0) {
    if (r1.z >= 0.0) {
      vec4 f = uFavs[int(r1.z)];
      vec4 c = course(ride, s);
      vec3 q = vec3((c.x - r2.x) * r2.z, 0.0, (c.y - r2.y) * r2.z);
      float lat = (lane / max(1.0, r0.y - 1.0) - 0.5) * 0.05;
      q.xz += c.zw * lat;
      float ca = cos(f.w);
      float sa = sin(f.w);
      q.xz = mat2(ca, sa, -sa, ca) * q.xz;
      q.y = (r1.w - 0.5) * 0.13 + (seedC - 0.5) * 0.03;
      // Seen from above, tipped toward the reader.
      vec2 p = vec2(q.x, q.y * 0.8 - q.z * 0.62) * f.z + f.xy;
      pos = mix(pos, onStage(p, q.z * f.z * 2.0), k) + drift(seedB, 3.0) * 0.7 * sin(3.14159 * k);
      size = mix(size, uSizes.z, k);
      alpha = mix(alpha, 1.0, k);
    } else {
      pos += drift(seedB, 3.0) * vec3(3.0, 2.0, 1.0) * k;
      alpha *= 1.0 - k;
    }
    flat_ *= 1.0 - k;
    green *= 1.0 - k;
  }

  // 6. The heart.
  k = turnOf(uMorph.w, seedB, 0.7);
  if (k > 0.0) {
    vec3 h = vec3(aShape.zw * uHeart.z, (seedC - 0.5) * 0.09 * uHeart.z);
    float ring = length(aShape.zw) - uShock;
    h *= 1.0 + 0.10 * exp(-ring * ring * 60.0);
    float ca = cos(uHeart.w);
    float sa = sin(uHeart.w);
    h.xz = mat2(ca, sa, -sa, ca) * h.xz;
    pos = mix(pos, onStage(h.xy + uHeart.xy + breathe, h.z * D * uTan), k) + drift(seed, 1.0) * vec3(1.6, 1.0, 1.5) * sin(3.14159 * k);
    size = mix(size, uSizes.w, k);
    alpha = mix(alpha, 1.0, k);
    flat_ *= 1.0 - k;
    green *= 1.0 - k;
  }

  // The season's first kilometre, alone on the sheet.
  if (uBurst <= 0.0) {
    alpha = gl_VertexID == 0 ? 1.0 : 0.0;
  }
  if (gl_VertexID == 0) size = mix(uDotPx, size, sat(uBurst * 3.0));

  gl_Position = uProj * vec4(pos, 1.0);
  if (uPointer.w > 0.0) {
    vec2 at = gl_Position.xy / gl_Position.w * vec2(uStage.x, 1.0);
    vec2 away = at - uPointer.xy;
    float d = length(away);
    float push = uPointer.w * exp(-d * d / (uPointer.z * uPointer.z)) * uPointer.z * 0.55;
    at += away / max(d, 0.001) * push * (0.6 + 0.8 * seedC);
    gl_Position.xy = at / vec2(uStage.x, 1.0) * gl_Position.w;
  }
  // Off the map the points are printed over everything; on it the relief can hide them.
  gl_Position.z = mix(-0.98 * gl_Position.w, gl_Position.z, smoothstep(0.9, 1.0, flat_));
  if (alpha < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = size;
  vSize = size;
  vColor = vec4(mix(mix(uRed, uGreen, green), uSpark, spark), alpha);
}
`;

export const GRAIN_FRAG = `#version 300 es
${COMMON}
in vec4 vColor;
in float vSize;
out vec4 outColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * vSize;
  float r = vSize * 0.5;
  float a = vSize < 2.2 ? 1.0 : 1.0 - smoothstep(r - 1.0, r, d);
  if (a <= 0.01) discard;
  outColor = vec4(vColor.rgb, vColor.a * a);
}
`;

/**
 * The biggest peloton on the first kilometres of its ride: one large point per rider, each
 * trailing the kilometres it has just ridden.
 */
export const PACK_VERT = `#version 300 es
${COMMON}
uniform mat4 uView;
uniform mat4 uProj;
uniform sampler2D uCourses;
uniform float uT;
uniform vec4 uPack;   // ride, head of the peloton (0-1), course length (km), riders
uniform vec4 uPack2;  // stage height px, tan(fov/2), opacity, points per trail
uniform vec3 uSpark;
uniform vec3 uRed;
${RELIEF}
out vec4 vColor;
out float vSize;
vec4 course(float ride, float s) {
  float f = clamp(s, 0.0, 1.0) * 255.0;
  int i = int(min(f, 254.0));
  return mix(texelFetch(uCourses, ivec2(i, int(ride)), 0), texelFetch(uCourses, ivec2(i + 1, int(ride)), 0), f - float(i));
}
void main() {
  // Trails first, riders last: nothing is printed over a rider.
  int riders = int(uPack.w);
  int trail = int(uPack2.w);
  bool rider = gl_VertexID >= riders * trail;
  float i = float(rider ? gl_VertexID - riders * trail : gl_VertexID / trail);
  float back = rider ? 0.0 : float(gl_VertexID % trail) + 1.0;
  // Golden-ratio places: every rider has their own line on the road and nobody hides anybody.
  float side = fract(i * 0.618034 + 0.5) - 0.5;
  float swayT = uT - back * 0.02;
  float s = uPack.y * uPack.z - i * 0.034 - 0.02 * sin(swayT * 1.1 + i * 1.3) - back * 0.026;
  vec4 c = course(uPack.x, s / uPack.z);
  float lat = side * 0.36 + 0.012 * sin(swayT * 1.7 + i * 2.4);
  vec3 w = vec3(c.x + c.z * lat, 0.0, c.y + c.w * lat);
  w.y = liftAt(w.xz) + 0.05;
  vec4 v = uView * vec4(w, 1.0);
  gl_Position = uProj * v;
  float km = rider ? 0.046 : 0.011;
  vSize = clamp(km * uPack2.x / (2.0 * uPack2.y * max(0.05, -v.z)), 1.5, 90.0);
  gl_PointSize = vSize;
  float fade = 1.0 - back / uPack2.w;
  vColor = vec4(rider ? uSpark : uRed, s < 0.02 ? 0.0 : uPack2.z * (rider ? 1.0 : fade));
}
`;

/** Ground: the paper of the two sheets, out to the horizon, with the 10 km grid. */
export const GROUND_VERT = `#version 300 es
${COMMON}
out vec2 vNdc;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vNdc = p;
  gl_Position = vec4(p, 0.9999, 1.0);
}
`;

export const GROUND_FRAG = `#version 300 es
${COMMON}
in vec2 vNdc;
uniform mat4 uInvViewProj;
uniform vec3 uEye;
uniform vec2 uStage;
uniform vec4 uMap;        // map ink, radius developed (km), horizon fade (km)
uniform vec3 uGround[2];
uniform vec3 uGridInk[2];
${WIPE}
out vec4 outColor;
void main() {
  vec4 far = uInvViewProj * vec4(vNdc, 1.0, 1.0);
  vec3 ray = normalize(far.xyz / far.w - uEye);
  bool sky = ray.y > -0.002;
  vec2 km = sky ? vec2(9999.0) : (uEye + ray * (-uEye.y / ray.y)).xz;
  float d = length(km);
  float day = sheetAt(uWipe.z > 0.5 ? length((vNdc - vec2(0.0, uWipe.w)) * vec2(uStage.x, 1.0)) : min(d, 900.0));
  vec3 col = mix(uGround[0], uGround[1], day);
  if (!sky && uMap.x > 0.0) {
    vec2 g = km / 10.0;
    vec2 w = fwidth(g);
    vec2 l = 1.0 - smoothstep(w * 0.4, w * 1.4, abs(fract(g - 0.5) - 0.5));
    float ink = max(l.x, l.y) * (1.0 - smoothstep(0.08, 0.3, max(w.x, w.y)));
    ink *= smoothstep(uMap.y, uMap.y - 6.0, d) * (1.0 - smoothstep(uMap.z * 0.4, uMap.z, d));
    col = mix(col, mix(uGridInk[0], uGridInk[1], day), ink * uMap.x * 0.2);
  }
  outColor = vec4(col, 1.0);
}
`;

/** The relief of the territory: contours every 5 m, woods, water and roads, melting into the ground. */
export const RELIEF_VERT = `#version 300 es
${COMMON}
layout(location = 0) in vec2 aKm;
uniform mat4 uView;
uniform mat4 uProj;
${RELIEF}
out vec2 vKm;
out float vMetres;
void main() {
  vKm = aKm;
  vMetres = heightAt(aKm);
  gl_Position = uProj * uView * vec4(aKm.x, vMetres * 0.001 * uRelief, aKm.y, 1.0);
}
`;

export const RELIEF_FRAG = `#version 300 es
${COMMON}
in vec2 vKm;
in float vMetres;
uniform sampler2D uLayers;   // woods, water, roads
uniform sampler2D uHeight;
uniform vec4 uMap;
uniform vec3 uGround[2];
uniform vec3 uContour[2];
uniform vec3 uContourIndex[2];
uniform vec3 uWoods[2];
uniform vec3 uWater[2];
uniform vec3 uRoad[2];
${WIPE}
out vec4 outColor;
float line(float v, float width) {
  float w = fwidth(v);
  return (1.0 - smoothstep(w * (width - 0.5), w * (width + 0.7), abs(fract(v - 0.5) - 0.5))) * (1.0 - smoothstep(0.25, 0.6, w));
}
void main() {
  float d = length(vKm);
  float day = sheetAt(d);
  vec3 col = mix(uGround[0], uGround[1], day);
  float ink = uMap.x * smoothstep(uMap.y, uMap.y - 2.5, d) * (1.0 - smoothstep(11.0, 15.6, d));
  vec3 layers = texture(uLayers, vKm / 32.0 + 0.5).rgb;
  col = mix(col, mix(uWoods[0], uWoods[1], day), layers.r * ink * 0.9);
  // Low light from the north-west, enough to feel the valleys.
  float slope = dFdx(vMetres) - dFdy(vMetres);
  float five = line(vMetres / 5.0, 0.5);
  float index = line(vMetres / 25.0, 0.8);
  col = mix(col, mix(uContour[0], uContour[1], day), five * ink * 0.75);
  col = mix(col, mix(uContourIndex[0], uContourIndex[1], day), index * ink * 0.95);
  col = mix(col, mix(uRoad[0], uRoad[1], day), layers.b * ink * 0.55);
  col = mix(col, mix(uWater[0], uWater[1], day), layers.g * ink * 0.8);
  // The front of the sheet as it develops out of Blanmont.
  float front = smoothstep(1.4, 0.0, abs(d - uMap.y + 0.7)) * step(uMap.y, 16.0);
  col = mix(col, mix(uContourIndex[0], uContourIndex[1], day), front * five * uMap.x);
  outColor = vec4(col, 1.0);
}
`;

/** Rivers, motorways and the border beyond the relief, as hairlines. */
export const LINES_VERT = `#version 300 es
${COMMON}
layout(location = 0) in vec3 aLine;  // x, z (km), kind
uniform mat4 uView;
uniform mat4 uProj;
${RELIEF}
out vec2 vKm;
flat out float vKind;
void main() {
  vKm = aLine.xy;
  vKind = aLine.z;
  gl_Position = uProj * uView * vec4(aLine.x, liftAt(aLine.xy) + 0.01, aLine.y, 1.0);
}
`;

export const LINES_FRAG = `#version 300 es
${COMMON}
in vec2 vKm;
flat in float vKind;
uniform vec4 uMap;
uniform vec3 uWater[2];
uniform vec3 uRoad[2];
uniform vec3 uContourIndex[2];
${WIPE}
out vec4 outColor;
void main() {
  float d = length(vKm);
  float day = sheetAt(min(d, 900.0));
  float ink = uMap.x * smoothstep(uMap.y, uMap.y - 6.0, d) * (1.0 - smoothstep(uMap.z * 0.5, uMap.z, d));
  if (vKind < 1.5) ink *= smoothstep(12.0, 15.5, d);
  vec3 col = vKind < 0.5 ? mix(uWater[0], uWater[1], day) : vKind < 1.5 ? mix(uRoad[0], uRoad[1], day) : mix(uContourIndex[0], uContourIndex[1], day);
  outColor = vec4(col, ink * (vKind < 0.5 ? 0.55 : 0.8));
}
`;
