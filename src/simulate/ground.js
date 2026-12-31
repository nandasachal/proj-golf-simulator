import { Quaternion, Vector3 } from "three";
import { groundNormal } from "./terrain";

// What happens after the ball first touches down: a series of bounces, then a
// roll to rest. SI units, +y up. The ground is flat at y = 0 unless groundRun
// is given a ground (terrain.js), which it then follows: see groundRunOn.
//
// Bounce follows Penner's model (Can. J. Phys. 80, 2002): a rigid impact
// against a surface tilted back by the pitch mark the ball digs, with
// speed-dependent restitution and Coulomb friction that either slides or
// grips. Roll is a constant deceleration tied to a Stimpmeter reading. The
// turf scalings below were tuned so driver roll-out matches published tour and
// USGA/R&A figures; see README "Domain context" for what is measured vs tuned.

const GRAVITY = 9.8;
const BALL_RADIUS = 0.021335;
const DEGREES = Math.PI / 180;
const UP = new Vector3(0, 1, 0);

// Penner's pitch-mark calibration point: 15.4° of tilt at 18.6 m/s, 44.4°
// from vertical. The angle dependence is softened to a square root.
const TILT_DEGREES = 15.4;
const TILT_SPEED = 18.6;
const TILT_ANGLE = 44.4 * DEGREES;
// A bounce that would rise less than about 5 cm counts as the start of roll.
const MIN_HOP_SPEED = 1.0;
const MAX_BOUNCES = 40;
const STEP_SECONDS = 0.01;
// On a ground with slopes: a rolling solid ball turns 2/7 of gravity's pull
// into spin, so it gains speed downhill at 5/7 of it.
const ROLLING_SHARE = 5 / 7;
// A run on a slope too steep to stop on is cut off here.
const MAX_RUN_SECONDS = 60;

// All three are perennial ryegrass (upright, no grain), differing in height of
// cut, soil firmness and whether the leaf is wet.
export const TURF_PRESETS = {
  soft: {
    label: "Soft",
    grass: "ryegrass",
    mowHeightInches: 0.75,
    firmness: 0.2,
    leafWetness: 1,
  },
  normal: {
    label: "Normal",
    grass: "ryegrass",
    mowHeightInches: 0.6,
    firmness: 0.5,
    leafWetness: 0,
  },
  firm: {
    label: "Firm",
    grass: "ryegrass",
    mowHeightInches: 0.45,
    firmness: 0.75,
    leafWetness: 0,
  },
};

// Grass species shift how a given cut plays. Ryegrass is the baseline the
// model was tuned on; the other two are rough adjustments in the direction
// the USGA/R&A bounce-and-roll study reports, not fitted values.
export const GRASSES = {
  ryegrass: { label: "Ryegrass", stimpScale: 1, tilt: 0, restitution: 0 },
  // denser, finer canopy: the ball rolls a little farther
  bentgrass: { label: "Bentgrass", stimpScale: 1.12, tilt: 0, restitution: 0 },
  // thatchy and spongy: deeper pitch marks, deader bounce, slower roll
  bermudagrass: {
    label: "Bermudagrass",
    stimpScale: 0.9,
    tilt: 0.12,
    restitution: -0.08,
  },
};

// The ranges the turf fields can take.
export const TURF_LIMITS = {
  mowHeightInches: { min: 0.35, max: 1.5, step: 0.05 },
  firmness: { min: 0, max: 1, step: 0.05 },
  leafWetness: { min: 0, max: 1, step: 0.1 },
};

// How far a ball rolls off a Stimpmeter on this turf, in feet. Longer grass
// is slower: about 5.7 ft at a 0.4 in cut.
export function stimpFeet({ mowHeightInches, grass = "ryegrass" }) {
  const species = GRASSES[grass] || GRASSES.ryegrass;
  return Math.max(2, 5.7 - 7.5 * (mowHeightInches - 0.4)) * species.stimpScale;
}

// Turf conditions → the numbers the physics uses.
//   mowHeightInches: height of cut
//   firmness: 0 saturated or thatchy, 0.5 normally irrigated, 1 hard and dry
//   leafWetness: 0 dry leaf, 1 dew or rain on the leaf
//   grass: a key of GRASSES
export function turfParameters({
  mowHeightInches,
  firmness,
  leafWetness = 0,
  grass = "ryegrass",
}) {
  const species = GRASSES[grass] || GRASSES.ryegrass;
  return {
    // rolling deceleration as a fraction of g; wet leaf drags more
    rollFriction:
      (0.56 / stimpFeet({ mowHeightInches, grass })) * (1 + 0.3 * leafWetness),
    // softer ground and longer grass dig a deeper pitch mark
    tiltScale:
      1.1 -
      0.45 * (firmness - 0.5) +
      0.2 * (mowHeightInches - 0.6) +
      species.tilt,
    // firmer ground gives a livelier bounce
    restitutionScale: Math.max(
      0.2,
      0.7 + 0.5 * (firmness - 0.5) + species.restitution,
    ),
    impactFriction: 0.4,
  };
}

export function restitution(normalSpeed) {
  return normalSpeed >= 20
    ? 0.12
    : 0.51 - 0.0375 * normalSpeed + 0.000903 * normalSpeed * normalSpeed;
}

// One impact: velocity and spin just before → just after.
export function bounce(velocity, spin, turf) {
  const speed = velocity.length();
  const heading = new Vector3(velocity.x, 0, velocity.z);
  if (heading.lengthSq() < 1e-12) heading.set(0, 0, 1);
  else heading.normalize();
  const fromVertical = Math.atan2(
    Math.hypot(velocity.x, velocity.z),
    -velocity.y,
  );

  const tilt = Math.min(
    fromVertical,
    turf.tiltScale *
      TILT_DEGREES *
      DEGREES *
      (speed / TILT_SPEED) *
      Math.sqrt(fromVertical / TILT_ANGLE),
  );
  const normal = UP.clone()
    .multiplyScalar(Math.cos(tilt))
    .addScaledVector(heading, -Math.sin(tilt));

  const normalSpeed = -velocity.dot(normal);
  const tangential = velocity.clone().addScaledVector(normal, normalSpeed);
  const e = Math.min(0.9, turf.restitutionScale * restitution(normalSpeed));

  // Velocity of the contact point across the turf; friction acts against it.
  const slip = tangential
    .clone()
    .addScaledVector(spin.clone().cross(normal), -BALL_RADIUS);
  const slipSpeed = slip.length();
  const maxFrictionChange = turf.impactFriction * (1 + e) * normalSpeed;
  const change =
    slipSpeed <= 3.5 * maxFrictionChange
      ? slip.multiplyScalar(-2 / 7) // grips: ball leaves rolling
      : slip.multiplyScalar(-maxFrictionChange / slipSpeed); // slides throughout

  return {
    velocity: tangential.add(change).addScaledVector(normal, e * normalSpeed),
    spin: spin
      .clone()
      .addScaledVector(normal.clone().cross(change), -5 / (2 * BALL_RADIUS)),
  };
}

// Everything after first touchdown. `landing` is the last point of a Shot
// (position, velocity, angularVelocity). Returns the path as timed points
// (t in seconds from touchdown) and where the ball comes to rest.
//
// `ground` is optional: (x, z) → height in metres (terrain.js). With it the
// bounces and the roll follow the slope and the result also says `atRest`.
export function groundRun(landing, turf, ground) {
  if (ground) return groundRunOn(landing, turf, ground);
  const start = landing.position.clone().setY(0);
  const position = start.clone();
  let velocity = landing.velocity.clone();
  let spin = landing.angularVelocity.clone();
  let time = 0;
  let hops = 0;
  const points = [{ t: 0, position: position.clone() }];

  for (let i = 0; i < MAX_BOUNCES; i++) {
    ({ velocity, spin } = bounce(velocity, spin, turf));
    if (velocity.y < MIN_HOP_SPEED) break;

    const airTime = (2 * velocity.y) / GRAVITY;
    for (let s = STEP_SECONDS; s < airTime; s += STEP_SECONDS) {
      points.push({
        t: time + s,
        position: new Vector3(
          position.x + velocity.x * s,
          velocity.y * s - 0.5 * GRAVITY * s * s,
          position.z + velocity.z * s,
        ),
      });
    }
    position.x += velocity.x * airTime;
    position.z += velocity.z * airTime;
    time += airTime;
    points.push({ t: time, position: position.clone() });
    velocity.y = -velocity.y;
    hops++;
  }
  const bounceEnd = position.clone();

  // Settle into rolling (friction removes any remaining slip), then slow at a
  // constant rate in a straight line.
  const rolling = new Vector3(velocity.x, 0, velocity.z);
  const slip = rolling
    .clone()
    .addScaledVector(spin.clone().cross(UP), -BALL_RADIUS);
  rolling.addScaledVector(slip, -2 / 7);
  const rollSpeed = rolling.length();
  const deceleration = turf.rollFriction * GRAVITY;
  const rollTime = rollSpeed / deceleration;
  const rollDistance = (rollSpeed * rollSpeed) / (2 * deceleration);
  if (rollSpeed > 1e-9) rolling.divideScalar(rollSpeed);

  for (let s = STEP_SECONDS; s < rollTime; s += STEP_SECONDS) {
    const distance = rollSpeed * s - 0.5 * deceleration * s * s;
    points.push({
      t: time + s,
      position: bounceEnd.clone().addScaledVector(rolling, distance),
    });
  }
  const rest = bounceEnd.clone().addScaledVector(rolling, rollDistance);
  time += rollTime;
  points.push({ t: time, position: rest.clone() });

  return {
    points,
    rest,
    hops,
    seconds: time,
    bounceDistance: bounceEnd.distanceTo(start),
    rollDistance,
    runDistance: rest.distanceTo(start),
  };
}

// One impact on sloping ground. An impact has no "up" of its own beyond the
// surface it hits, so it is worked in the slope's frame: the same model, pitch
// mark included, with the slope's normal standing in for vertical.
function bounceOn(velocity, spin, turf, normal) {
  const toSlope = new Quaternion().setFromUnitVectors(normal, UP);
  const after = bounce(
    velocity.clone().applyQuaternion(toSlope),
    spin.clone().applyQuaternion(toSlope),
    turf,
  );
  const back = toSlope.invert();
  return {
    velocity: after.velocity.applyQuaternion(back),
    spin: after.spin.applyQuaternion(back),
  };
}

// groundRun over a ground with height and slope. The hops are arcs that end
// where they meet the surface; the roll is stepped, pulled downhill by gravity
// and slowed by the turf, so it can curve, gain speed or stop short. Heights in
// the path are the ground's (the ball's centre is a radius above).
function groundRunOn(landing, turf, heightAt) {
  const ground = (x, z) => {
    const height = heightAt(x, z);
    if (!Number.isFinite(height)) {
      throw new Error(`The ground has no height at x ${x}, z ${z}`);
    }
    return height;
  };
  const onGround = (p) => p.setY(ground(p.x, p.z));
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const start = onGround(landing.position.clone());
  const position = start.clone();
  let velocity = landing.velocity.clone();
  let spin = landing.angularVelocity.clone();
  let normal = groundNormal(ground, position.x, position.z);
  let time = 0;
  let hops = 0;
  let atRest = true;
  const points = [{ t: 0, position: position.clone() }];

  for (let i = 0; i < MAX_BOUNCES; i++) {
    // Already moving along or away from the surface: nothing to bounce off.
    if (velocity.dot(normal) >= 0) break;
    ({ velocity, spin } = bounceOn(velocity, spin, turf, normal));
    if (velocity.dot(normal) < MIN_HOP_SPEED) break;

    const from = position.clone();
    const leaving = velocity.clone();
    const at = (s) =>
      new Vector3(
        from.x + leaving.x * s,
        from.y + leaving.y * s - 0.5 * GRAVITY * s * s,
        from.z + leaving.z * s,
      );
    const clearance = (s) => {
      const p = at(s);
      return p.y - ground(p.x, p.z);
    };
    // Step along the arc to the first step that is back in the ground, then
    // close in on the moment it touched.
    let above = 0;
    let below = STEP_SECONDS;
    while (clearance(below) > 0 && time + below < MAX_RUN_SECONDS) {
      above = below;
      below += STEP_SECONDS;
    }
    if (clearance(below) > 0) {
      // Still in the air at the cut-off (a drop with no bottom).
      for (let s = STEP_SECONDS; s <= below; s += STEP_SECONDS) {
        points.push({ t: time + s, position: at(s) });
      }
      position.copy(at(below));
      time += below;
      atRest = false;
      break;
    }
    // The ground rose to meet it before it got clear: roll from here.
    if (above === 0) break;
    for (let k = 0; k < 50; k++) {
      const middle = (above + below) / 2;
      if (clearance(middle) > 0) above = middle;
      else below = middle;
    }
    const airTime = below;
    for (let s = STEP_SECONDS; s < airTime; s += STEP_SECONDS) {
      points.push({ t: time + s, position: at(s) });
    }
    onGround(position.copy(at(airTime)));
    velocity.y -= GRAVITY * airTime;
    time += airTime;
    points.push({ t: time, position: position.clone() });
    normal = groundNormal(ground, position.x, position.z);
    hops++;
  }
  const bounceEnd = position.clone();
  let rollDistance = 0;

  if (atRest) {
    // Settle into rolling along the surface (friction removes any remaining
    // slip).
    const rolling = velocity
      .clone()
      .addScaledVector(normal, -velocity.dot(normal));
    const slip = rolling
      .clone()
      .addScaledVector(spin.clone().cross(normal), -BALL_RADIUS);
    rolling.addScaledVector(slip, -2 / 7);

    const down = new Vector3(0, -GRAVITY, 0);
    while (true) {
      // Gravity's pull along the slope, and what the turf can take off the
      // ball's speed in one step.
      const pull = down
        .clone()
        .addScaledVector(normal, -down.dot(normal))
        .multiplyScalar(ROLLING_SHARE);
      const resistance = turf.rollFriction * GRAVITY * normal.y;
      const holds = pull.length() <= resistance;
      const before = rolling.clone();
      rolling.addScaledVector(pull, STEP_SECONDS);
      const speed = rolling.length();
      const drop = resistance * STEP_SECONDS;

      let step = STEP_SECONDS;
      let stopped = false;
      if (speed <= drop) {
        if (holds) {
          // Stops part-way through this step.
          step = drop > 0 ? (speed / drop) * STEP_SECONDS : 0;
          stopped = true;
        }
        // Otherwise it has run out of speed uphill on a slope it cannot stay
        // on, and starts back down from a standstill.
        rolling.set(0, 0, 0);
      } else {
        rolling.multiplyScalar((speed - drop) / speed);
      }
      const move = before.add(rolling).multiplyScalar(step / 2);
      position.x += move.x;
      position.z += move.z;
      const height = position.y;
      onGround(position);
      rollDistance += Math.hypot(move.x, move.z, position.y - height);
      time += step;
      if (step > 0 || !stopped) {
        points.push({ t: time, position: position.clone() });
      }
      if (stopped) break;
      if (time >= MAX_RUN_SECONDS) {
        atRest = false;
        break;
      }
      // Carry the speed onto the slope under the ball now.
      normal = groundNormal(ground, position.x, position.z);
      const kept = rolling.length();
      rolling.addScaledVector(normal, -rolling.dot(normal));
      if (rolling.lengthSq() > 0) rolling.setLength(kept);
    }
  }

  return {
    points,
    rest: position.clone(),
    hops,
    seconds: time,
    // false when the run was cut off at MAX_RUN_SECONDS still moving
    atRest,
    // across the ground as a map shows it; the roll is measured along its path
    bounceDistance: flat(bounceEnd, start),
    rollDistance,
    runDistance: flat(position, start),
  };
}
