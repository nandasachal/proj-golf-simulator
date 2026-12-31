# Phase: ground height and slope in the ball physics

Status: approved 2026-12-31 (Sachal: "write the plan and execute on it") | done 2026-12-31
Tier: 1
Builds on: [ball-physics-review.md](ball-physics-review.md)

## Goal

The ball physics can be told how high the ground is at any spot. Flight then
ends where the ball meets that ground, and bounce and roll follow its slope. The
first user is `proj-influencer-golf-animations` (Pebble Beach's 7th, played from
Node), which will drop its own copy of this logic. The simulator passes no ground
and plays exactly as it does today.

## Scope

- In: `shot.js`, `ground.js`, a small `terrain.js`, their tests, README.
- Out: hills or sloped greens in the scene or UI, wind, different turf by area,
  retuning any flight, bounce or roll constant, edits to other repos, pushing,
  merging or deploying.

## Design

**Interface.** A ground is a plain function, `ground(x, z) → height`, in metres in
the simulator's frame (+x left, +z toward the target), with 0 at the ball on the
tee. Nothing else: slope is worked out from it.

- `new Shot({ ...launch, ground })`: flight ends on the ground.
- `shot.aim(degrees)`: with a ground, the shot is flown again along the new
  line, because turning a finished flight would leave it over different ground.
- `groundRun(landing, turf, ground)`: bounces and roll over it.

**Slope** (`terrain.js`) is measured across 1 m (0.5 m either side). On heights
surveyed about 1 m apart and read bilinearly, that gives a slope that changes
smoothly; a tiny span would jump at every grid line.

**Flight.** Same forces and step. The stop test becomes "at or below the ground
here", interpolated to the surface.

**Bounce.** An impact has no preferred "up", so velocity and spin are turned into
the slope's own frame, put through the existing `bounce` unchanged (pitch-mark
tilt included) and turned back. A hop ends where its arc meets the ground. "Too
small to be a hop" is judged by speed away from the slope.

**Roll.** Stepped every 0.01 s. Two accelerations: gravity along the slope times
5/7 (a rolling solid ball spends the rest on turning), and the existing rolling
resistance, times the cosine of the slope, against the motion. The Stimpmeter
number is already a measured deceleration, so it takes no 5/7. A ball stops where
the slope's pull is no more than the resistance; otherwise it turns and runs
down. A 60 s cap ends a run on a slope that never lets it stop, reported as
`atRest: false`.

**No ground given** keeps today's code path, not a flat special case of the new one.

## Acceptance criteria

- [x] AC1: with no ground, results are exactly today's. Shots captured from
      commit 7e03646, across several clubs, turfs and aims, are pinned in a
      regression test (to 1e-9), and a one-off comparison against that commit's
      code is bit-for-bit equal at every path point.
- [x] AC2: flat ground at height 0 matches no ground: landing within 1e-9 m, rest
      within 1 mm, same hop count, time within 1 ms.
- [x] AC3: a green below the tee carries farther and one above carries shorter;
      the flight's last point is on the ground.
- [x] AC4: a sideways slope bends the run downhill; mirrored slopes and shots give
      mirrored results.
- [x] AC5: downhill runs farther than level, which runs farther than uphill.
- [x] AC6: a slope too steep to stop on still finishes.
- [x] AC7: on slopes and on a bumpy 1 m survey grid, the path has no jumps, time
      always moves forward and no point is below the ground.
- [x] AC8: aiming with a ground lands on the ground along the aimed line.
- [x] AC9: the reference shot (gap wedge, 65.5 mph, green 8.85 m down, 2.3%
      rising to the right) runs from plain Node and drifts left, by less than 1 m.
      Not tuned to a figure.
- [x] AC10: existing tests pass unedited, and all of `scripts/check.sh` is green.
- [x] AC11: the app passes no ground and behaves as before in the browser.
- [x] AC12: README describes the behaviour, what is measured versus tuned or
      assumed, and the limits.

## Verify

- The three parts of `scripts/check.sh` (client tests, server tests, build).
- Comparison script against 7e03646; reference shot run in Node.
- Open the simulator, hit a shot, read carry, total and console.

## Evidence required before "done"

Test names and output per criterion, the comparison's output, the reference shot's
numbers, and the browser readout.

## Stop condition

All criteria pass, or 3 failed attempts at one, or the next step would push,
merge or deploy.

## Result (2026-12-31)

All twelve pass; `loop-evaluator` verdict PASS with nothing to fix. Old code versus
new with no ground: 540 shots, 3,219,591 points, 0 differences. Reference shot on
the surveyed hole: lands (-1.233, -8.830, 94.152), rests 0.307 m left of where a
level green would leave it. Taken from the review: a ground that returns no number
now throws in `groundRun`, and the level-ground test holds landing to 1e-9.
