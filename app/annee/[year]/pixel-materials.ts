/**
 * Materials of the pixel sprites: camera-facing billboards drawn from the atlas, one tile per
 * instance, lit like the ground they stand on (normal straight up, so a sprite lit from behind
 * never turns black), fogged and casting a shadow cut out of the sprite. Patches the stock
 * Lambert and depth shaders instead of a custom shader, to keep three's lights, fog and shadows.
 */
import * as THREE from 'three';
import { ATLAS_COLS, ATLAS_ROWS } from './pixel-sprites';

const BILLBOARD = /* glsl */ `
  vec4 bbOrigin = vec4(0.0, 0.0, 0.0, 1.0);
  vec2 bbScale = vec2(1.0);
  #ifdef USE_INSTANCING
    bbOrigin = instanceMatrix * bbOrigin;
    bbScale = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
  #endif
  // Camera right and up in world space: rows of the view rotation. In the shadow pass these are
  // the light's, so the shadow is the sprite's silhouette as the sun sees it.
  vec3 bbRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 bbUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 bbWorld = (modelMatrix * bbOrigin).xyz + bbRight * transformed.x * bbScale.x + bbUp * transformed.y * bbScale.y;
  vec4 mvPosition = viewMatrix * vec4(bbWorld, 1.0);
  gl_Position = projectionMatrix * mvPosition;
`;

function patch(shader: THREE.WebGLProgramParametersWithUniforms, tile: { value: THREE.Vector2 }): void {
  shader.uniforms.uTileSize = tile;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 aTile;\nuniform vec2 uTileSize;')
    .replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      #ifdef USE_MAP
        vMapUv = uv * uTileSize + aTile;
      #endif
      #ifdef USE_EMISSIVEMAP
        vEmissiveMapUv = uv * uTileSize + aTile;
      #endif`
    )
    .replace('#include <project_vertex>', BILLBOARD)
    .replace(
      '#include <worldpos_vertex>',
      `#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
        vec4 worldPosition = vec4(bbWorld, 1.0);
      #endif`
    );
}

/** A quad one unit tall standing on its bottom edge, normal up. */
export function spriteQuad(): THREE.BufferGeometry {
  const quad = new THREE.PlaneGeometry(1, 1);
  quad.translate(0, 0.5, 0);
  const normal = quad.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
  return quad;
}

export function pixelTexture(canvas: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface SpriteMaterials {
  material: THREE.MeshLambertMaterial;
  depth: THREE.MeshDepthMaterial;
}

export function spriteMaterials(color: THREE.Texture, glow: THREE.Texture): SpriteMaterials {
  const tile = { value: new THREE.Vector2(1 / ATLAS_COLS, 1 / ATLAS_ROWS) };
  const material = new THREE.MeshLambertMaterial({
    map: color,
    emissiveMap: glow,
    emissive: new THREE.Color('#ffc46b'),
    emissiveIntensity: 0,
    alphaTest: 0.5,
  });
  material.onBeforeCompile = (shader) => patch(shader, tile);
  material.customProgramCacheKey = () => 'pixel-sprite';
  const depth = new THREE.MeshDepthMaterial({ map: color, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (shader) => patch(shader, tile);
  depth.customProgramCacheKey = () => 'pixel-sprite-depth';
  return { material, depth };
}
