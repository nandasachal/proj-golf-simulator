import { Vector3 } from "three";
import { Shot } from "./shot";
import { groundRun, turfParameters, TURF_PRESETS } from "./ground";
import { launchConditions } from "./launch-conditions";
import { groundNormal, levelGround, planeGround, SLOPE_SPAN } from "./terrain";

const DEGREES = Math.PI / 180;
const NORMAL = turfParameters(TURF_PRESETS.normal);
const DRIVER = {
  club: "driver",
  swingSpeedMPH: 113,
  faceAngle: 0,
  pathAngle: 0,
};
const SEVEN = { club: "7i", swingSpeedMPH: 85, faceAngle: 0, pathAngle: 0 };

const fly = (swing, ground, aim = 0) =>
  new Shot({
    dt: 0.001,
    ...launchConditions({ side: "Right", ...swing }),
    ground,
  }).aim(aim);
const end = (shot) => shot.points[shot.points.length - 1];
const play = (swing, ground, turf = NORMAL, aim = 0) => {
  const shot = fly(swing, ground, aim);
  return { shot, landing: end(shot), run: groundRun(end(shot), turf, ground) };
};

// A ball arriving on the ground at (0, z): `speed` m/s, `descent` degrees
// below level, heading `heading` degrees right of the target line.
const arriving = ({ speed, descent, rpm, heading = 0, z = 100 }) => {
  const level = speed * Math.cos(descent * DEGREES);
  const backspin = (rpm * 2 * Math.PI) / 60;
  return {
    position: new Vector3(0, 0, z),
    velocity: new Vector3(
      -level * Math.sin(heading * DEGREES),
      -speed * Math.sin(descent * DEGREES),
      level * Math.cos(heading * DEGREES),
    ),
    angularVelocity: new Vector3(
      -backspin * Math.cos(heading * DEGREES),
      0,
      backspin * Math.sin(heading * DEGREES),
    ),
  };
};
const TOUR_DRIVE = { speed: 29.1, descent: 38.4, rpm: 2055 };
// A plane through the landing spot, so only the slope differs between runs.
const slopeAt100 = ({ rightSlope = 0, upSlope = 0 }) =>
  planeGround({ height: -upSlope * 100, rightSlope, upSlope });

// Heights surveyed on a 1 m grid and read with straight-line interpolation,
// as a real hole's are: a 2% tilt rising to the right, under ±4 cm of bumps.
const surveyed = (x, z) => {
  const bump = (i, j) => 0.04 * Math.sin(i * 12.9898 + j * 78.233);
  const post = (i, j) => -0.02 * i + bump(i, j);
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const [a, b] = [x - i, z - j];
  return (
    (post(i, j) * (1 - a) + post(i + 1, j) * a) * (1 - b) +
    (post(i, j + 1) * (1 - a) + post(i + 1, j + 1) * a) * b
  );
};

describe("groundNormal", () => {
  test("level ground points straight up", () => {
    expect(
      groundNormal(levelGround(3), 5, 9).equals(new Vector3(0, 1, 0)),
    ).toBe(true);
  });

  test("leans away from the rise, by the slope's angle", () => {
    // rising 10% to the right (-x): the normal leans left (+x)
    const n = groundNormal(planeGround({ rightSlope: 0.1 }), 2, 50);
    expect(n.x).toBeGreaterThan(0);
    expect(n.z).toBeCloseTo(0, 12);
    expect(Math.atan2(n.x, n.y)).toBeCloseTo(Math.atan(0.1), 9);
    // rising toward the target: leans back at the tee
    expect(groundNormal(planeGround({ upSlope: 0.1 }), 2, 50).z).toBeLessThan(
      0,
    );
  });

  test("is measured across a metre, so a survey grid's creases do not show", () => {
    expect(SLOPE_SPAN).toBe(1);
    // Just either side of a grid line the slope barely changes.
    const before = groundNormal(surveyed, 3.3, 9.999);
    const after = groundNormal(surveyed, 3.3, 10.001);
    expect(before.angleTo(after)).toBeLessThan(0.001);
  });
});

describe("flight onto a ground", () => {
  test("level ground at the tee's height gives the flight with no ground", () => {
    for (const swing of [DRIVER, SEVEN, { ...DRIVER, faceAngle: 3 }]) {
      const plain = fly(swing);
      const level = fly(swing, levelGround(0));
      expect(level.points.length).toBe(plain.points.length);
      expect(end(level).position.distanceTo(end(plain).position)).toBeLessThan(
        1e-9,
      );
      expect(end(level).velocity.distanceTo(end(plain).velocity)).toBeLessThan(
        1e-9,
      );
    }
  });

  test("a green below the tee carries farther, one above it shorter", () => {
    const carry = (height) => end(fly(SEVEN, levelGround(height))).position;
    const [below, level, above] = [carry(-10), carry(0), carry(10)];
    expect(below.z).toBeGreaterThan(level.z + 5);
    expect(above.z).toBeLessThan(level.z - 5);
    expect(below.y).toBe(-10);
    expect(above.y).toBe(10);
  });

  test("the flight ends on the ground and was above it until then", () => {
    const shot = fly({ ...DRIVER, faceAngle: 2 }, surveyed);
    const last = end(shot).position;
    expect(last.y).toBeCloseTo(surveyed(last.x, last.z), 12);
    const airborne = shot.points.slice(1, -1);
    expect(
      airborne.every(
        (p) => p.position.y > surveyed(p.position.x, p.position.z),
      ),
    ).toBe(true);
  });

  test("the same forces carry it on: the path to tee height is unchanged", () => {
    const plain = fly(SEVEN);
    const below = fly(SEVEN, levelGround(-10));
    expect(below.points.length).toBeGreaterThan(plain.points.length);
    const i = plain.points.length - 2;
    expect(below.points[i].position.equals(plain.points[i].position)).toBe(
      true,
    );
    // and it is still accelerating as the flight model says at the end
    const [a, b] = below.points.slice(-3);
    const expected = a.velocity
      .clone()
      .addScaledVector(below.getAcceleration(a), below.dt);
    expect(b.velocity.distanceTo(expected)).toBeLessThan(1e-12);
  });

  test("aiming flies the shot again down the new line, onto the ground there", () => {
    // rising to the right: an aim to the right lands higher and shorter
    const ground = planeGround({ rightSlope: 0.05 });
    const straight = end(fly(SEVEN, ground)).position;
    const right = end(fly(SEVEN, ground, 10)).position;
    expect(right.x).toBeLessThan(-15);
    expect(right.y).toBeCloseTo(ground(right.x, right.z), 12);
    expect(right.y).toBeGreaterThan(straight.y + 0.5);
    expect(Math.hypot(right.x, right.z)).toBeLessThan(straight.z - 0.5);
    // on level ground it is the turned flight it always was
    const turned = end(fly(SEVEN, undefined, 10)).position;
    const level = end(fly(SEVEN, levelGround(0), 10)).position;
    expect(level.distanceTo(turned)).toBeLessThan(1e-6);
  });

  test("a ground the ball can never reach is an error, not a hang", () => {
    expect(() => fly(SEVEN, levelGround(-1e6))).toThrow(/never came down/);
  });
});

describe("bounce and roll on a ground", () => {
  test("level ground at height 0 matches the run with no ground", () => {
    for (const swing of [DRIVER, SEVEN, { ...DRIVER, faceAngle: 3 }]) {
      for (const preset of ["soft", "normal", "firm"]) {
        for (const aim of [0, 9]) {
          const turf = turfParameters(TURF_PRESETS[preset]);
          const plain = play(swing, undefined, turf, aim);
          const level = play(swing, levelGround(0), turf, aim);
          expect(
            level.landing.position.distanceTo(plain.landing.position),
          ).toBeLessThan(1e-9);
          expect(level.run.rest.distanceTo(plain.run.rest)).toBeLessThan(1e-3);
          expect(level.run.hops).toBe(plain.run.hops);
          expect(Math.abs(level.run.seconds - plain.run.seconds)).toBeLessThan(
            1e-3,
          );
          expect(level.run.runDistance).toBeCloseTo(plain.run.runDistance, 3);
          expect(level.run.rollDistance).toBeCloseTo(plain.run.rollDistance, 3);
          expect(level.run.bounceDistance).toBeCloseTo(
            plain.run.bounceDistance,
            3,
          );
          expect(level.run.atRest).toBe(true);
        }
      }
    }
  });

  test("downhill runs farther than level, which runs farther than uphill", () => {
    const runOn = (upSlope) =>
      groundRun(arriving(TOUR_DRIVE), NORMAL, slopeAt100({ upSlope }));
    const [down, level, up] = [runOn(-0.04), runOn(0), runOn(0.04)];
    expect(down.runDistance).toBeGreaterThan(level.runDistance * 1.1);
    expect(up.runDistance).toBeLessThan(level.runDistance * 0.9);
    expect(down.rest.y).toBeLessThan(0);
    expect(up.rest.y).toBeGreaterThan(0);
    // the roll alone, too
    expect(down.rollDistance).toBeGreaterThan(level.rollDistance);
    expect(up.rollDistance).toBeLessThan(level.rollDistance);
  });

  test("a sideways slope bends the run downhill", () => {
    // rising to the right, so downhill is left (+x)
    const run = groundRun(
      arriving(TOUR_DRIVE),
      NORMAL,
      slopeAt100({ rightSlope: 0.03 }),
    );
    expect(run.rest.x).toBeGreaterThan(0.5);
    expect(run.rest.z).toBeGreaterThan(110);
    // and it curves: the sideways drift grows faster than the run does
    const half = run.points.find((p) => p.position.z >= (100 + run.rest.z) / 2);
    expect(half.position.x).toBeLessThan(run.rest.x / 2);
    // a steeper slope bends it more
    const steeper = groundRun(
      arriving(TOUR_DRIVE),
      NORMAL,
      slopeAt100({ rightSlope: 0.06 }),
    );
    expect(steeper.rest.x).toBeGreaterThan(run.rest.x * 1.5);
  });

  test("mirrored slopes and shots give mirrored results", () => {
    const state = { ...TOUR_DRIVE, heading: 6 };
    const left = groundRun(
      arriving(state),
      NORMAL,
      slopeAt100({ rightSlope: 0.03 }),
    );
    const right = groundRun(
      arriving({ ...state, heading: -6 }),
      NORMAL,
      slopeAt100({ rightSlope: -0.03 }),
    );
    expect(right.rest.x).toBeCloseTo(-left.rest.x, 9);
    expect(right.rest.z).toBeCloseTo(left.rest.z, 9);
    expect(right.rest.y).toBeCloseTo(left.rest.y, 9);
    expect(right.seconds).toBeCloseTo(left.seconds, 9);
    expect(right.hops).toBe(left.hops);

    // a whole shot, flight included
    const a = play(
      { ...DRIVER, faceAngle: 2 },
      planeGround({ rightSlope: 0.02 }),
    );
    const b = play(
      { ...DRIVER, faceAngle: -2 },
      planeGround({ rightSlope: -0.02 }),
    );
    expect(b.run.rest.x).toBeCloseTo(-a.run.rest.x, 6);
    expect(b.run.rest.z).toBeCloseTo(a.run.rest.z, 6);
  });

  test("a slope too steep to stop on still finishes", () => {
    const run = groundRun(
      arriving(TOUR_DRIVE),
      NORMAL,
      slopeAt100({ upSlope: -0.3 }),
    );
    expect(run.atRest).toBe(false);
    expect(run.seconds).toBeGreaterThanOrEqual(60);
    expect(run.seconds).toBeLessThan(60.5);
    expect(run.points.length).toBeLessThan(7000);
    expect(run.rest.z).toBeGreaterThan(300);
    expect(Number.isFinite(run.rest.y)).toBe(true);
  });

  test("a ball that hits a bank too steep to hold rolls back and stops below", () => {
    const bank = (x, z) => (z > 100 ? 0.5 * (z - 100) : 0);
    const { landing, run } = play(SEVEN, bank);
    expect(landing.position.y).toBeGreaterThan(1);
    expect(run.atRest).toBe(true);
    expect(run.rest.z).toBeLessThan(100);
    expect(run.rest.y).toBe(0);
  });

  test("a hop over a drop with no bottom is cut off", () => {
    const cliff = (x, z) => (z > 103 ? -1e6 : 0);
    const run = groundRun(arriving(TOUR_DRIVE), NORMAL, cliff);
    expect(run.atRest).toBe(false);
    expect(run.seconds).toBeLessThan(60.5);
  });

  test("a ground with a hole in it is an error, not a silent NaN", () => {
    const holed = (x, z) => (z > 101 ? NaN : 0);
    expect(() => groundRun(arriving(TOUR_DRIVE), NORMAL, holed)).toThrow(
      /no height/,
    );
  });

  test("a gentle slope the turf can hold: the ball stops on it", () => {
    // normal fairway resists at 0.133 g; a 5% slope pulls at 5/7 of 0.05 g
    const run = groundRun(
      arriving(TOUR_DRIVE),
      NORMAL,
      slopeAt100({ upSlope: -0.05 }),
    );
    expect(run.atRest).toBe(true);
    expect(run.seconds).toBeLessThan(30);
  });

  test.each([
    ["a tilted plane", planeGround({ rightSlope: 0.04, upSlope: -0.03 })],
    ["a bumpy surveyed grid", surveyed],
    ["a green 9 m below", (x, z) => surveyed(x, z) - 9],
  ])(
    "on %s the path has no jumps and stays on or above the ground",
    (_name, ground) => {
      for (const swing of [DRIVER, SEVEN, { ...SEVEN, faceAngle: -3 }]) {
        const { landing, run } = play(
          swing,
          ground,
          turfParameters(TURF_PRESETS.firm),
        );
        const { points } = run;
        expect(points[0].t).toBe(0);
        expect(points[0].position.distanceTo(landing.position)).toBeLessThan(
          1e-9,
        );
        for (let i = 0; i < points.length; i++) {
          const p = points[i].position;
          expect(p.y - ground(p.x, p.z)).toBeGreaterThanOrEqual(-1e-9);
          if (i === 0) continue;
          const seconds = points[i].t - points[i - 1].t;
          expect(seconds).toBeGreaterThan(0);
          expect(seconds).toBeLessThanOrEqual(0.01 + 1e-9);
          // never faster than the ball arrived, so no gap bigger than that allows
          expect(p.distanceTo(points[i - 1].position)).toBeLessThanOrEqual(
            landing.velocity.length() * 0.01 + 1e-9,
          );
        }
        const last = points[points.length - 1];
        expect(last.position.distanceTo(run.rest)).toBeLessThan(1e-12);
        expect(last.t).toBeCloseTo(run.seconds, 12);
        expect(run.rest.y).toBeCloseTo(ground(run.rest.x, run.rest.z), 12);
        expect(run.atRest).toBe(true);
      }
    },
  );

  // Pebble Beach's 7th, as the video project plays it: a gap wedge to a green
  // about 8.85 m below the tee that rises 2.3% to the right where the ball
  // lands. The slope should take the ball a little left; how far is the
  // model's answer, not a figure this was tuned to.
  test("a gap wedge to a green below the tee that rises to the right drifts left", () => {
    const swing = {
      club: "gw",
      swingSpeedMPH: 65.5,
      faceAngle: 0.5,
      pathAngle: -0.5,
    };
    const green = turfParameters({
      grass: "bentgrass",
      mowHeightInches: 0.35,
      firmness: 0.45,
      leafWetness: 0,
    });
    const tilted = play(
      swing,
      planeGround({ height: -8.85, rightSlope: 0.023 }),
      green,
    );
    const level = play(swing, levelGround(tilted.landing.position.y), green);
    expect(tilted.landing.position.z).toBeGreaterThan(90);
    expect(tilted.landing.position.z).toBeLessThan(98);
    expect(
      level.landing.position.distanceTo(tilted.landing.position),
    ).toBeLessThan(0.05);
    const drift = tilted.run.rest.x - level.run.rest.x;
    expect(drift).toBeGreaterThan(0.05);
    expect(drift).toBeLessThan(1);
    expect(tilted.run.atRest).toBe(true);
  });
});
