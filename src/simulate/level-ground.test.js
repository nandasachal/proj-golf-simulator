import { Shot } from "./shot";
import { groundRun, turfParameters, TURF_PRESETS } from "./ground";
import { launchConditions } from "./launch-conditions";
import pinned from "./fixtures/level-ground-shots.json";

// The simulator plays on level ground and passes no ground to the physics.
// These shots were recorded from the code as it stood before ground height and
// slope were added (commit 7e03646); with no ground given, nothing may move.
describe("with no ground given, shots are what they were", () => {
  const close = (actual, expected) => {
    expect(actual.length).toBe(expected.length);
    actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 9));
  };

  test("the pinned set covers several clubs, turfs and aims", () => {
    expect(pinned.length).toBe(54);
    expect(new Set(pinned.map((p) => p.swing.club)).size).toBe(5);
    expect(new Set(pinned.map((p) => p.turf)).size).toBe(3);
    expect(new Set(pinned.map((p) => p.aim)).size).toBe(3);
  });

  test.each(
    pinned.map((p) => [
      `${p.swing.club} ${p.swing.swingSpeedMPH} mph, face ${p.swing.faceAngle}, ${p.turf}, aim ${p.aim}`,
      p,
    ]),
  )("%s", (_name, p) => {
    const shot = new Shot({
      dt: 0.001,
      ...launchConditions({ ...p.swing, side: "Right" }),
    }).aim(p.aim);
    const landing = shot.points[shot.points.length - 1];
    const run = groundRun(landing, turfParameters(TURF_PRESETS[p.turf]));
    const middle = run.points[Math.floor(run.points.length / 2)];

    expect(shot.points.length).toBe(p.flightPoints);
    close(
      shot.points[Math.floor(shot.points.length / 2)].position.toArray(),
      p.midFlight,
    );
    close(landing.position.toArray(), p.landing);
    close(landing.velocity.toArray(), p.landingVelocity);
    close(landing.angularVelocity.toArray(), p.landingSpin);
    expect(run.points.length).toBe(p.runPoints);
    close([middle.t, ...middle.position.toArray()], p.midRun);
    close(run.rest.toArray(), p.rest);
    expect(run.hops).toBe(p.hops);
    close(
      [run.seconds, run.bounceDistance, run.rollDistance, run.runDistance],
      [p.seconds, p.bounceDistance, p.rollDistance, p.runDistance],
    );
    expect(Object.keys(run).sort()).toEqual(
      [
        "bounceDistance",
        "hops",
        "points",
        "rest",
        "rollDistance",
        "runDistance",
        "seconds",
      ].sort(),
    );
  });
});
