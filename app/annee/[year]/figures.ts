/**
 * Low-poly cyclist parts for the living figures, in figure units (1 = rider height, x forward,
 * y up, z to the rider's left). Each part is one instanced mesh in the scene: the bike and the
 * body are rigid, the head takes the helmet colour, and the legs are four instances of one
 * segment per rider (thigh and shin on each side), posed every frame by `pedalLeg`.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BODY } from './peloton';

type P = { x: number; y: number };

/** A square tube from a to b in the side plane, at side offset z. */
function tube(a: P, b: P, width: number, z = 0): THREE.BufferGeometry {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const g = new THREE.BoxGeometry(length, width, width);
  g.translate(length / 2, 0, 0);
  g.rotateZ(Math.atan2(b.y - a.y, b.x - a.x));
  g.translate(a.x, a.y, z);
  return g;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts.map((p) => p.toNonIndexed()));
  parts.forEach((p) => p.dispose());
  if (!merged) throw new Error('figures: merge failed');
  merged.computeVertexNormals();
  return merged;
}

/** Wheels, frame and bars. */
function bike(): THREE.BufferGeometry {
  const { wheel, hubX, bottomBracket: bb } = BODY;
  const rear = { x: -hubX, y: wheel };
  const front = { x: hubX, y: wheel };
  const seat = { x: -0.07, y: 0.56 };
  const head = { x: 0.25, y: 0.54 };
  const bars = { x: 0.29, y: 0.6 };
  const parts = [
    new THREE.TorusGeometry(wheel, 0.022, 4, 18).translate(rear.x, rear.y, 0),
    new THREE.TorusGeometry(wheel, 0.022, 4, 18).translate(front.x, front.y, 0),
    tube(bb, seat, 0.035),
    tube(bb, head, 0.04),
    tube(seat, head, 0.032),
    tube(rear, bb, 0.026),
    tube(rear, seat, 0.024),
    tube(front, head, 0.03),
    tube(head, bars, 0.03),
    tube({ x: seat.x - 0.06, y: seat.y + 0.03 }, { x: seat.x + 0.06, y: seat.y + 0.03 }, 0.035),
  ];
  return merge(parts);
}

/** Torso and arms, leaning on the bars. */
function body(): THREE.BufferGeometry {
  const hip = BODY.hip;
  const shoulder = { x: 0.17, y: 0.9 };
  const hand = { x: 0.29, y: 0.62 };
  return merge([
    tube(hip, shoulder, 0.15),
    tube(shoulder, hand, 0.055, 0.07),
    tube(shoulder, hand, 0.055, -0.07),
  ]);
}

/** Helmeted head, a little ahead of the shoulders. */
function head(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.085, 0);
  g.scale(1.2, 0.9, 1);
  g.translate(0.25, 0.99, 0);
  return g;
}

/** One leg segment: unit length along +x from the origin, posed per instance. */
function segment(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 0.075, 0.075);
  g.translate(0.5, 0, 0);
  return g;
}

export interface FigureParts {
  bike: THREE.BufferGeometry;
  body: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  leg: THREE.BufferGeometry;
}

export function figureParts(): FigureParts {
  return { bike: bike(), body: body(), head: head(), leg: segment() };
}

export function disposeParts(parts: FigureParts): void {
  Object.values(parts).forEach((g) => g.dispose());
}

/** Side offset of each leg, in figure units. */
export const LEG_SIDE = 0.065;
