/**
 * Post-processing of the 3D sheet into 2.5D pixel art, in the order of the Lemo Opuscar style
 * guide: the scene renders at pixel resolution (the canvas itself is a few hundred pixels tall,
 * upscaled by the browser with `image-rendering: pixelated`), then one pass does
 *   1. a physical depth of field with a tilt-shift band: one signed circle of confusion (far
 *      above the band, near below), a far blur never bleeding over a sharp foreground;
 *   2. bloom from a half-resolution bright pass, so every light glows;
 *   3. grade, a vignette and a filmic tone map (no film grain);
 *   4. a 4×4 Bayer dither and the snap of every pixel to the palette's ramps.
 */
import * as THREE from 'three';
import { BAYER4, MAX_SWATCHES } from './pixel-palette';

const QUAD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BRIGHT = /* glsl */ `
  uniform sampler2D tScene;
  uniform float uThreshold;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tScene, vUv).rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    gl_FragColor = vec4(c * smoothstep(uThreshold, uThreshold + 0.6, l), 1.0);
  }
`;

const BLUR = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uStep;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tInput, vUv).rgb * 0.227;
    c += texture2D(tInput, vUv + uStep * 1.385).rgb * 0.316;
    c += texture2D(tInput, vUv - uStep * 1.385).rgb * 0.316;
    c += texture2D(tInput, vUv + uStep * 3.231).rgb * 0.070;
    c += texture2D(tInput, vUv - uStep * 3.231).rgb * 0.070;
    gl_FragColor = vec4(c, 1.0);
  }
`;

const COMPOSITE = /* glsl */ `
  #define SWATCHES ${MAX_SWATCHES}
  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform sampler2D tBloom;
  uniform vec2 uRes;
  uniform float uNear;
  uniform float uFar;
  uniform float uFocus;
  uniform float uBandY;
  uniform float uBandHalf;
  uniform float uMaxCoc;
  uniform float uBloom;
  uniform float uExposure;
  uniform float uLift;
  uniform float uVignette;
  uniform float uDither;
  uniform vec3 uSkyLow;
  uniform vec3 uSkyHigh;
  uniform vec3 uPalette[SWATCHES];
  uniform int uCount;
  uniform float uBayer[16];
  varying vec2 vUv;

  float viewZ(float d) {
    float z = d * 2.0 - 1.0;
    return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
  }

  // Signed circle of confusion in pixels: < 0 nearer than the focus, > 0 farther; the tilt band
  // around the subject's height on screen stays sharp.
  float coc(vec2 uv) {
    float d = texture2D(tDepth, uv).x;
    float z = d >= 1.0 ? uFar : viewZ(d);
    float physical = clamp((z - uFocus) / uFocus * 3.0, -1.0, 1.0);
    float band = smoothstep(uBandHalf, uBandHalf + 0.28, abs(uv.y - uBandY));
    return physical * band * uMaxCoc;
  }

  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  vec3 toSrgb(vec3 c) {
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  }

  void main() {
    float depth = texture2D(tDepth, vUv).x;
    vec3 color;
    if (depth >= 1.0) {
      // Backdrop: the set's fog colour, paler toward the top, never pure white.
      color = mix(uSkyLow, uSkyHigh, smoothstep(0.1, 1.0, vUv.y));
    } else {
      float centre = coc(vUv);
      vec3 sum = texture2D(tScene, vUv).rgb;
      float weight = 1.0;
      float radius = abs(centre);
      if (radius > 0.35) {
        for (int i = 0; i < 12; i++) {
          // Vogel disc: even taps without a pattern.
          float r = sqrt((float(i) + 0.5) / 12.0);
          float a = float(i) * 2.39996;
          vec2 o = vec2(cos(a), sin(a)) * r * radius / uRes;
          float tap = coc(vUv + o);
          // A far pixel takes nothing from a nearer, sharper one: no halo of the foreground.
          float w = (centre > 0.0 && tap < centre * 0.5) ? 0.0 : 1.0;
          sum += texture2D(tScene, vUv + o).rgb * w;
          weight += w;
        }
      }
      color = sum / weight;
    }
    color += texture2D(tBloom, vUv).rgb * uBloom;
    color *= uExposure;
    // Night sheet: mid-tones lifted so the set stays readable, the blacks kept.
    color = color * (1.0 + uLift) / (1.0 + uLift * color);
    color = aces(color);
    vec2 v = vUv - 0.5;
    // Vignette on the set only: on the flat backdrop it would print as a hard ring once snapped.
    if (depth < 1.0) color *= 1.0 - uVignette * smoothstep(0.32, 0.78, length(v * vec2(1.0, 0.85)));
    color = toSrgb(color);

    // Ordered dither, then the nearest swatch (weighted toward green, as the eye is).
    ivec2 cell = ivec2(mod(gl_FragCoord.xy, 4.0));
    // The backdrop is dithered at half strength: its bands blend like a painted pixel sky.
    float b = (uBayer[cell.y * 4 + cell.x] - 0.5) * (depth >= 1.0 ? 0.5 : 1.0);
    vec3 target = color + b * uDither;
    vec3 best = uPalette[0];
    float bestD = 1e9;
    for (int i = 0; i < SWATCHES; i++) {
      if (i >= uCount) break;
      vec3 d = (uPalette[i] - target) * vec3(0.85, 1.25, 0.7);
      float dd = dot(d, d);
      if (dd < bestD) {
        bestD = dd;
        best = uPalette[i];
      }
    }
    gl_FragColor = vec4(best, 1.0);
  }
`;

export interface PostParams {
  /** Camera-to-subject distance (world units): the focus plane. */
  focus: number;
  /** Subject's height on screen (0 bottom – 1 top), clamped by the caller, and the sharp band's half height. */
  bandY: number;
  bandHalf: number;
  maxCoc: number;
  bloom: number;
  exposure: number;
  lift: number;
  vignette: number;
  dither: number;
  skyLow: THREE.Color;
  skyHigh: THREE.Color;
}

export class PixelPipeline {
  private readonly scene: THREE.WebGLRenderTarget;
  private readonly bloomA: THREE.WebGLRenderTarget;
  private readonly bloomB: THREE.WebGLRenderTarget;
  private readonly quad: THREE.Mesh;
  private readonly quadScene = new THREE.Scene();
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly bright: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  private readonly composite: THREE.ShaderMaterial;
  private width = 1;
  private height = 1;

  constructor() {
    const options = { type: THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, depthBuffer: true };
    this.scene = new THREE.WebGLRenderTarget(1, 1, options);
    this.scene.depthTexture = new THREE.DepthTexture(1, 1);
    const soft = { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, depthBuffer: false };
    this.bloomA = new THREE.WebGLRenderTarget(1, 1, soft);
    this.bloomB = new THREE.WebGLRenderTarget(1, 1, soft);

    this.bright = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERTEX,
      fragmentShader: BRIGHT,
      uniforms: { tScene: { value: this.scene.texture }, uThreshold: { value: 1.0 } },
      depthTest: false,
      depthWrite: false,
    });
    this.blur = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERTEX,
      fragmentShader: BLUR,
      uniforms: { tInput: { value: null }, uStep: { value: new THREE.Vector2() } },
      depthTest: false,
      depthWrite: false,
    });
    this.composite = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERTEX,
      fragmentShader: COMPOSITE,
      uniforms: {
        tScene: { value: this.scene.texture },
        tDepth: { value: this.scene.depthTexture },
        tBloom: { value: this.bloomA.texture },
        uRes: { value: new THREE.Vector2(1, 1) },
        uNear: { value: 0.5 },
        uFar: { value: 90 },
        uFocus: { value: 16 },
        uBandY: { value: 0.5 },
        uBandHalf: { value: 0.12 },
        uMaxCoc: { value: 2 },
        uBloom: { value: 0.8 },
        uExposure: { value: 1 },
        uLift: { value: 0 },
        uVignette: { value: 0.35 },
        uDither: { value: 0.07 },
        uSkyLow: { value: new THREE.Color() },
        uSkyHigh: { value: new THREE.Color() },
        uPalette: { value: Array.from({ length: MAX_SWATCHES }, () => new THREE.Vector3()) },
        uCount: { value: 1 },
        uBayer: { value: BAYER4 },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.composite);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  setSize(width: number, height: number): void {
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.scene.setSize(width, height);
    const hw = Math.max(1, Math.round(width / 2));
    const hh = Math.max(1, Math.round(height / 2));
    this.bloomA.setSize(hw, hh);
    this.bloomB.setSize(hw, hh);
    (this.composite.uniforms.uRes.value as THREE.Vector2).set(width, height);
  }

  /** Swatches in sRGB 0–1. */
  setPalette(swatches: Array<[number, number, number]>): void {
    const slots = this.composite.uniforms.uPalette.value as THREE.Vector3[];
    swatches.slice(0, MAX_SWATCHES).forEach((c, i) => slots[i].set(c[0], c[1], c[2]));
    this.composite.uniforms.uCount.value = Math.min(MAX_SWATCHES, swatches.length);
  }

  private pass(renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.quadScene, this.quadCamera);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, params: PostParams): void {
    const u = this.composite.uniforms;
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    u.uFocus.value = params.focus;
    u.uBandY.value = params.bandY;
    u.uBandHalf.value = params.bandHalf;
    u.uMaxCoc.value = params.maxCoc;
    u.uBloom.value = params.bloom;
    u.uExposure.value = params.exposure;
    u.uLift.value = params.lift;
    u.uVignette.value = params.vignette;
    u.uDither.value = params.dither;
    (u.uSkyLow.value as THREE.Color).copy(params.skyLow);
    (u.uSkyHigh.value as THREE.Color).copy(params.skyHigh);

    renderer.setRenderTarget(this.scene);
    renderer.clear();
    renderer.render(scene, camera);
    this.pass(renderer, this.bright, this.bloomA);
    this.blur.uniforms.tInput.value = this.bloomA.texture;
    (this.blur.uniforms.uStep.value as THREE.Vector2).set(1.5 / this.bloomA.width, 0);
    this.pass(renderer, this.blur, this.bloomB);
    this.blur.uniforms.tInput.value = this.bloomB.texture;
    (this.blur.uniforms.uStep.value as THREE.Vector2).set(0, 1.5 / this.bloomA.height);
    this.pass(renderer, this.blur, this.bloomA);
    this.pass(renderer, this.composite, null);
  }

  dispose(): void {
    this.scene.depthTexture?.dispose();
    this.scene.dispose();
    this.bloomA.dispose();
    this.bloomB.dispose();
    this.bright.dispose();
    this.blur.dispose();
    this.composite.dispose();
    this.quad.geometry.dispose();
  }
}
