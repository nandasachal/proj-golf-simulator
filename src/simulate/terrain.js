import { Vector3 } from "three";

// A ground is a function (x, z) → height in metres, in the simulator's frame
// (+x left, +y up, +z toward the target), with 0 at the ball on the tee.
// Slope is worked out from it here; nothing else is asked of the caller.

// Slope is measured across this many metres. Surveyed heights come on a grid
// about a metre apart, read with straight-line interpolation: over a shorter
// span the slope would jump at every grid line.
export const SLOPE_SPAN = 1;

// The unit vector standing straight out of the ground at (x, z).
export function groundNormal(ground, x, z, span = SLOPE_SPAN) {
  const half = span / 2;
  const alongX = (ground(x + half, z) - ground(x - half, z)) / span;
  const alongZ = (ground(x, z + half) - ground(x, z - half)) / span;
  return new Vector3(-alongX, 1, -alongZ).normalize();
}

// Level ground at one height, and a plane through (0, 0) at `height` that
// rises `rightSlope` to the right (-x) and `upSlope` toward the target, as
// rise over run (0.02 is 2%).
export const levelGround =
  (height = 0) =>
  () =>
    height;
export const planeGround =
  ({ height = 0, rightSlope = 0, upSlope = 0 }) =>
  (x, z) =>
    height - rightSlope * x + upSlope * z;
