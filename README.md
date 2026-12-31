# Golf Swing Simulator

A browser-based 3D driving range. You set club face angle, club path angle, and
swing speed; a golfer hits the shot, the camera follows the ball down the range,
and a readout tells you the shape (draw, fade, hook, slice, push, pull), carry,
total distance, carry, run, how far offline it finished, and apex. Built to make the
face-angle/path-angle relationship that produces shot shape intuitive, rather
than abstract.

### Domain context

- **Club face angle** — direction the clubface points at impact relative to the
  target line. The ball starts mostly where the face points (about 85% face, 15%
  path).
- **Club path angle** — direction the clubhead is moving at impact relative to the
  target line. The ball curves away from the path toward the face: the
  face-to-path difference tilts the spin axis, which is what produces draw/fade
  (hook/slice at the extremes). Face and path equal means a straight push or pull.
  The tilt is atan(tan(face-to-path) / tan(spin loft)) with a 12.5° driver spin
  loft: about 4.5° of axis tilt per degree, in line with TrackMan's published
  driver examples.
- **Game mode** (`src/simulate/game.js`) — a game is 3 targets with one shot at
  each, won only by hitting all 3 in every difficulty (`GOALS`; it was 5
  targets with 3 or 4 to win until 2026-11-22). A game is played out after a
  miss even though it can no longer be won, and those shots still count on the
  leaderboard. The shot panel's top row switches Practice or Game; the
  difficulty, Easy, Medium or Hard, is switched on the game card (on phones, a
  menu in the game row) (`?mode=practice`
  turns the game off, `?mode=medium` and `?mode=hard` pick those; easy is the
  default). In code, the URL, the API and analytics, Easy is still `normal` and
  Hard is still `advanced`, the names they were first given (`?mode=advanced`
  works too); only what is on screen was renamed (2026-11-22).
  Every mode shows the same seven controls (`ALL_CONTROLS` in
  `src/utils/shortcuts.js`); the modes differ in the target and in whether it
  names a club and a shape.
  - **Easy** (`normal`): any club, any shot. A random target on the ground, the 7.2 yd radius circle at the foot of a beam, 140–330 yd out with the driver
    (between a soft and a full swing's carry with any other club) and up to 40 yd
    either side. A shot scores if the
    ball touches the ground inside the circle at any point: landing, bouncing,
    rolling through or stopping.
  - **Medium**: the same circle on the ground, but each target names the club
    it must be hit with and the shape (`need: { clubId, shape }`, shape one of
    Draw, Fade, Straight). It only scores if the ball touches the circle with
    that club in hand and that shape.
  - **Hard** (`advanced`): club and shape are named too, and the target is a
    small banded sphere, spinning in the air, that the ball has to fly through
    (2.2 yd radius at 100 yd, 2.9 at 200), 30–85% of the way along a flight,
    so it turns up low and early, at the apex, or late on the way down. A
    miss reports how far high/low and left/right the ball passed it, or how far
    short it fell.
  - **How a club-and-shape target is made** (`shapedTarget`, `shapedAirTarget`):
    it is taken from a real swing, so the combination is always playable. A
    club is drawn from the whole bag and swung anywhere from a part swing to
    its fullest swing speed (a driver bumped to about 80 yd and a flat-out 7
    iron to about 205 yd both turn up), with a path of up to 3°, a face up to
    5° open or closed to it, and an aim of up to 4°: whole degrees and whole
    mph, with attack, loft and strike left alone, so the controls can be set to
    it exactly. The swing is kept only if it is a clean example of its shape:
    a draw or fade curves 2–9% of its carry (clear of straight, which ends at
    1.2%, and short of a hook or slice at 10%), so a lob wedge is only asked
    to bend the ball where it can; straight curves under 0.6%. A ground target
    goes where that ball comes to rest on the turf in play, inside the same
    330 yd and 40 yd offline limits as an easy one and no nearer than 30 yd
    (an air target has to be on the flight and clear of the turf, so a part
    swing that stays low gives none); the next target is always
    a different club. The swing is generated for the golfer's hand, since a
    draw bends the other way left-handed. Shape is the way the ball curved
    (`curveOf`): a push draw is a draw and a hook is a big one. The target
    carries its swing as `solution`; nothing on screen shows it, and the tests
    play it back to prove every target can be hit.
  - The scene scores it (`evaluateTarget` gets the club in hand and the shot's
    shape): a ball that got there with the wrong club or shape is a miss
    (`reached` true, `hit` false), logged as "wrong club" or "a fade, not a
    draw", and the tip says what the target needs. The named club is put in
    hand with every new target, with auto club on or off, and cannot be
    changed while that target is up (`clubLock` in `App.js`): the club box is
    greyed with a lock, on phones the other club chips are greyed, Settings'
    club rows cannot be picked, and pressing any of them says why.
  - **Auto club** (`src/simulate/auto-club.js`, pure and tested; on by default,
    switched in Settings, remembered in this browser as `golf.autoClubOff`): each
    new easy target puts the club that suits it in hand (`pickClub`). Medium
    and hard targets name their own club, so auto club does nothing there (the
    air-target picker below is no longer reached by the app).
    - Easy: the club whose stock shot (straight, at its stock swing speed,
      which is the one a distance typed in Settings sets) comes to rest nearest
      the target's distance along the ground, on the turf in play. Shorter than
      any club reaches is the lob wedge; longer is the driver.
    - An air target without a named club: judged by where the sphere is in the air (distance out and
      height), not where a ball through it would land. The club whose stock
      swing flies a straight shot within 1 yd of its middle; failing that, the
      club that gets through with the least change of swing speed (as a share
      of its range); failing that, the club that passes nearest.
    - With it on, targets come from the whole bag rather than the club in
      hand: ground targets from where the lob wedge's stock shot stops (about
      78 yd) out to 330 yd, air targets on the flight of a club drawn at
      random from the bag.
    - A club picked by hand stays for the target that is up; the next target
      picks again. Switching it on picks for the target that is up. Practice
      has no targets, so the club is never changed there.
    - A link that names a club or its swing (`club`, `speed`, `attack`,
      `loft`) is left alone until the first shot: targets are for that club, as
      with auto club off. A first visit's easy target is built for the club in
      hand, so it keeps it too.
    - Hitting again before the camera is back hits the new target with its
      club at that club's stock speed and attack angle.
    - Auto picks are not sent as `setting_changed` (the player changed
      nothing); the switch itself is (`auto_club`).
    - With it off, everything is as before: the club only changes by hand and
      targets are ones the club in hand can reach.
  - The card top right shows the target that is up, a pip per target, hits against
    the goal, a log of every shot in the game and the games won this session
    (reset by changing mode or club, and by a reload).
  - **First visit** (`src/first-visit.js`, spec
    `planning/product-specs/activation.md`): until a browser's first shot, Hit
    pulses (no pop-up: Sachal found it spammy, 2026-11-21); every easy game's
    first target is `easyTarget()`, on the centre line where the stock straight
    shot with the club in hand stops, so pressing Hit untouched scores (until
    2026-11-22 only a browser's very first target was; medium and hard never
    open this way). After a miss the card shows one
    line of advice from `src/simulate/coach.js` (swing speed for long/short,
    club face or face-to-path for left/right, loft for over/under an air target).
    A browser's first tab session sends `first_visit: true` and is the only one
    PostHog records as a replay.
- **Strike location** — where on the face the ball is hit, up to 1 in toward the
  toe or heel. A toe strike starts the ball on the open side (3.5° per inch, from
  the face's bulge and the head twisting) and gear effect tilts the spin axis
  back the other way (14° per inch), so it is a push draw that finishes near the
  line; a heel strike is the mirror, a pull fade. Smash factor drops by 0.07 per
  inch squared (about 8% of carry at a full inch). These three rates are
  estimates chosen to give the well-known pattern, not fitted to measurements.
- **Aim** — where the golfer is set up, up to 10° right or left of the range's
  centre line. Face and path are measured from the aim line, so aiming turns the
  whole shot (`Shot.aim`) and the golfer's stance; shot shape is named relative to
  the aim line, offline distance relative to the centre line.
- **Sign convention** — for a right-hander, positive is right of target (open face,
  in-to-out path). A left-hander is the mirror image, so "open" and "in-to-out"
  mean the same thing to both. `src/simulate/launch-conditions.js` owns this.
- **Clubs** (`src/simulate/clubs.js`) — the bag is 22 clubs: driver (10.5°), 3/5/7/9
  wood (15–24°), 2–6 hybrid (17–28°), 2–9 iron (18–42°) and pitching, gap, sand and
  lob wedge (46–60°), each with its loft, lie, length and a tour reference delivery
  (club speed, attack angle, launch, spin, smash). The references are TrackMan's
  PGA Tour averages where published (driver, 3 and 5 wood, hybrid, 3 iron to
  pitching wedge) and interpolated by loft for the rest. The club is chosen from
  the chip at the top of the shot panel (or in Settings, with its distance); the driver is the default and the only club played off a tee.
  - The driver's standard delivery moves with swing speed (`driverLaunch`): 80 mph
    is 13.8° launch / 3075 rpm / 1.445 smash, 140 mph is 9.6° / 2295 rpm / 1.50,
    passing close to PGA Tour averages at 113 mph.
  - Every other club uses its tour launch numbers at its tour attack angle, with
    backspin in proportion to swing speed and launch 0.03° higher per mph slower
    (`clubLaunch`). At tour speeds the carries land within 4% of TrackMan's
    (regression-tested in `clubs.test.js`).
  - The swing-speed control covers the same golfer for every club: the driver's
    40–140 mph (95 default; 80 and up is a full swing, below it a part swing
    for a punch or a chip, `FULL_MIN` in `swingSpeedRange`; stock distances
    in Settings and auto club stay within full swings) scaled by the tour's speed for that club, so a 7 iron
    is 32–112 mph, 76 by default.
  - Face-to-path curves the ball less the more spin loft a club has, the ball
    starts 85% toward the face with woods and 75% with irons, and off-centre
    strikes matter far more with woods (bulge and gear effect) than irons. The
    per-family strike rates are estimates.
- **Stock distances** (`src/simulate/club-distances.js`) — Settings shows each
  club's carry for a solid, straight strike at its default swing speed, in the
  air Shot always flies in: sea level, 68°F, no wind. Typing a distance sets
  that club's swing speed (to 0.1 mph) for the session; it is held in memory
  only, so a reload returns to the stock numbers. Saved profiles are a later
  feature.
- **Attack angle and loft** — attack angle is how far up (+) or down (-) the head
  is travelling at impact (±5°); loft at impact (dynamic loft) is the standard
  loft for the swing speed plus or minus up to 4°. Spin loft is loft minus attack
  angle. Launch is 85% loft + 15% attack angle; backspin scales with spin loft;
  each extra degree of spin loft costs 0.012 of smash factor (capped at 1.50);
  and more spin loft means less curve for the same face-to-path. So hitting up
  with the same loft launches higher, spins less and carries farther. The
  proportionalities are standard launch-monitor relationships; the smash-loss
  rate is fitted to one comparison (driver vs 7 iron), not measured.
- **Aerodynamics** — quadratic drag plus Magnus lift, with both coefficients a
  function of spin ratio. The constants in `src/simulate/shot.js` are fitted to
  published TrackMan tour averages (driver, 7 iron, wedge), which are regression
  tests in `shot.test.js`.
- **Bounce and roll** (`src/simulate/ground.js`) — after touchdown the ball bounces
  (Penner's model: a rigid impact against a surface tilted back by the pitch
  mark, speed-dependent restitution, friction that slides or grips, so backspin
  kills forward speed) until a hop would rise under about 5 cm, then rolls to rest
  at a constant deceleration tied to a Stimpmeter reading. Steeper landings and
  more spin run less. That is on level ground; given a ground (next
  item) both follow its height and slope.
- **Ground height and slope** (`src/simulate/terrain.js`; optional, and the
  simulator itself does not use it yet: its range is level and it passes no
  ground, which keeps the code path it always had) — the physics can be given a
  ground: a function `ground(x, z)` returning the height in metres at a spot,
  in the physics frame (+x left, +z toward the target), with 0 at the ball on
  the tee. It was added for `proj-influencer-golf-animations`, which plays real
  holes from Node.
  ```js
  const ground = (x, z) => heightOfTheHoleAt(x, z); // metres, 0 at the tee
  const shot = new Shot({ ...launch, ground }).aim(aimDegrees);
  const run = groundRun(shot.points[shot.points.length - 1], turf, ground);
  // shot.points end on the ground; run.points, run.rest follow it; run.atRest
  ```
  From Node the modules need a resolver for their extensionless imports (the
  app is bundled); the video project's `simulator.mjs` has one.
  - *Flight*: the same forces, carried on until the ball meets the ground,
    below or above the tee. `aim()` flies the shot again down the new line,
    since the ground does not turn with it. A ground the ball never reaches in
    60 s throws, and so does a ground that returns no number during the run.
    The ground should be continuous: at a sheer step the ball is put at the
    step's foot.
  - *Slope* is measured across 1 m (`SLOPE_SPAN`), which suits heights
    surveyed about a metre apart; features smaller than that are not felt.
  - *Bounce*: the same impact model, worked in the slope's own frame (the
    slope's normal stands in for vertical, pitch mark included). Each hop ends
    where its arc meets the surface.
  - *Roll*: stepped every 0.01 s. Gravity pulls the ball along the slope at
    5/7 of its full strength (a rolling solid ball; standard mechanics), and
    the turf's rolling resistance, the same Stimpmeter figure as on the level
    times the cosine of the slope, works against the motion. So the roll
    curves downhill, runs on downhill and stops short uphill, and a ball stops
    only where the turf can hold it. A run still moving after 60 s is cut off
    and reports `atRest: false`.
  - *Measured vs assumed*: nothing here was fitted. The 5/7 and the cosine are
    textbook; using Penner's level-ground impact unchanged on a slope, and
    judging "too small to be a hop" by speed away from the slope, are
    assumptions with no data behind them. Level ground at height 0 reproduces
    the no-ground result (landing to 1e-9 m, rest to 1 mm). On Pebble Beach's
    7th (gap wedge, green 8.85 m down, 2.3% rising to the right) the slope
    moves the ball 0.31 m left, close to a hand estimate of 0.3 m.
  - *Limits*: one turf everywhere (no bunkers, rough or water); no wind; hops
    fly without air drag, as on the level; a rolling ball stays on the surface
    and never takes off from a crest or ledge; the ball is a point, so its
    radius is ignored against the slope; there is no lip, cup or flagstick; a
    ball on a slope the turf cannot hold keeps going until it finds flatter
    ground. With no ground given, `groundRun`'s result has no `atRest` field
    and heights are all 0.
- **Turf** — the landing area is flat. Four conditions feed the ground model and
  are all editable in Settings (the ⋯ button on the control panel): grass species, height of
  cut (0.35–1.5 in), ground firmness (0–1) and leaf wetness (0–1). Ryegrass is
  the baseline the model was tuned on; bentgrass (rolls ~12% farther) and
  bermudagrass (thatchy: deeper pitch mark, deader bounce, slower roll) are rough
  adjustments in the direction the USGA/R&A study reports, not fitted values.
  Three ryegrass presets set the other fields:
  Normal (0.6 in, average moisture, dry leaf; about 18 yd of run for a tour
  drive), Soft (0.75 in, wet; about 8 yd) and Firm (0.45 in, dry; about 32 yd).
  The bounce mechanics and the Stimpmeter-to-deceleration conversion are standard
  physics; the per-preset scalings were tuned to tour carry-vs-total gaps and
  USGA/R&A bounce-and-roll measurements, and Penner's constants were fitted to
  iron shots onto greens, so drives onto fairway are an extrapolation. See
  `planning/eng-plans/ball-physics-review.md`.
- Units: physics runs in meters/seconds (`src/simulate/conversions-lib.js` converts
  to/from the MPH/yards/RPM shown in the UI). The 3D scene is in yards, tee at the
  origin, target down +z, and -x is the right-hand side looking downrange.

### Architecture

```
React UI (App.js, components/)          src/simulate/ (no React)
  sliders + side toggle  ──────────►  launch-conditions.js   face/path/speed → launch
  Hit button                          shot.js                launch → trajectory points
  club chip, settings modal           clubs.js               the bag: loft, lie, tour delivery
  ⋯ settings modal (turf)             ground.js              touchdown → bounces + roll
                                      terrain.js             optional ground height → slope (not used by the app)
  mode buttons, score                 game.js                ground and air targets, hit or miss
  Auto club switch (Settings)         auto-club.js           the club that suits a target
  shot readout  ◄── callbacks ──────  shot-analysis.js       trajectory → carry, total, shape…
  URL query state (hooks/use-query)   main.js                scene, render loop, shot states
                                        ├─ range.js          assembles scenery/ (below)
                                        ├─ golfer.js         hangs the meshes on the rig
                                        │    swing-keys.js     the swing keyed at P1-P10 (tour reference)
                                        │    swing-rig.js      spine chain, leg and arm IK, grip
                                        │    golfer-model.js   loads the modelled character (public/models/golfer.glb)
                                        │    golfer-retarget.js  drives its skeleton from the rig
                                        │    golfer-body-*.js  stand-in figure built in code, shown until the model loads
                                        │    golfer-head.js    the stand-in's head
                                        │    golfer-club.js    the selected club, fitted to the hands
                                        └─ camera-director.js address → swing → flight → landed
```

- **UI** (`src/App.js`, `src/components/`) — React shell. The scene fills the
  viewport with a HUD over it (stacked under the scene on phones). On phones the
  page is exactly one screen tall and never scrolls: the shot panel and Hit take
  the height they need and the scene gets the rest. Under 620 px of height (the
  `short:` screen in `tailwind.config.js`) the panel drops its hint line and
  ruler labels to leave the scene more.
  - **A finished game starts the next one** (`restartIn` on `GameCard`,
    `NEXT_GAME_MS` in `App.js`). Ten seconds after the view is back behind the
    golfer the card calls `startGame` itself, the same thin line running down
    its foot meanwhile. It does not count while the card is asking for a name
    (no saved player, and "Not now" not pressed); Play again ends it early.
  - **The last shot is put away** (`components/simulator/shot-readout.jsx`,
    `clearShot` in `App.js`). The result bar, the shot line and the landing
    marker stay until the next hit, or, in a game, until 10 seconds after the
    view is back behind the golfer with the next target up (`SHOT_LINGER_MS`,
    `behind` in `App.js`); a thin line along the foot of the result bar,
    clipped to its rounded corners, runs down over those seconds. A small x
    inside the bar, at its right end, puts them away at once; it too only
    appears once the view is back behind the golfer. The line is 4 px on
    laptops and 3 px on phones. The scene hides the line
    and marker through `showShot(false)`.
  - **Who is signed in** shows as a circle of two initials inside the game
    card, beside the player's name on the pips row (`initialsOf` in `players/profile.js`). A Google
    sign-in gives the first and last name's initials (`googleInitials` reads
    them from the credential; only the two letters are kept, in the saved
    profile). Any other saved player gets two letters from the leaderboard
    name.
  - **Shot controls are the club itself** (`components/simulator/club-pads.jsx`).
    On laptops the controls are a strip along the bottom of the screen: a box
    per control in one row (face, path, strike, aim, attack angle, loft,
    swing speed), then the Club box, then Hit, with a key bar under it. The
    strip lives in a band of its own (`strip` in `App.js`, drawn into through
    a portal); the picture ends above it, so it never covers the golfer or
    the ball. Each box has a dot of its own colour and the same rows, so they
    line up along the strip: the name with its (i) (it opens a small bubble
    over the box with a point down to the (i), `InfoBubble`) and a reset
    to neutral; ‹ number ›; a ruler (a real range input laid invisibly over a
    drawn scale, neutral marked, the distance from it filled in); the word.
    All seven show in every mode, so the boxes use the short names and
    narrow steppers to fit one row on a wide screen. The left panel (340px) holds the
    shot shape, Reset, and one live 3D view of the club in hand at impact
    (`club-scene.js`, below), framed on the control that is selected: from
    above for aim, face, path and strike, from the toe for attack angle and
    loft (`FOCUS` in `club-pads.jsx`, `setFocus` in the scene). Only that
    control's guide lines and its one handle are drawn, the caption names the
    control and the side it is seen from, and swing speed, which has no shape
    to draw, shows the whole club with no handle. Attack angle is drawn as a
    strip of arrows through the ball along the way the head travels, against
    a level line. The strips that show movement (swing path, attack, the
    ball's start line) slide their marks toward the target (`flow` in
    `club-scene.js`, about 25 frames a second, off when the device asks for
    reduced motion). Every guide's arrow points the way the ball goes; they
    were laid down backwards until 2026-11-22. Spec:
    `planning/product-specs/club-setup-view.md`. Phones get no view (it is not built there) and show one control at a
    time: the bag as a scrolling row of chips, a tab per control with its
    value, then the selected control's big number and word, a tall ruler, and
    step / neutral / step buttons. The handle is laid over the view at the screen
    position of a point in the scene, and a drag is read back by casting a
    ray from the pointer onto the turf (or the upright plane through the ball
    and target). Every control can be set several ways: drag its handle or its
    ruler, step it with ‹ ›, use the keyboard, or type its number (click it,
    or just type a digit, which goes to the selected box). A bare typed number
    is the size and keeps the side it is on; + or − picks the side. Typed
    values keep two decimals; steps go a whole step from there. Each control has a value
    box showing two fields: a word (closed / square / open) and a number.
    The keyboard (`src/utils/shortcuts.js`) works on the boxes: ← and →
    move along the strip, Command (Ctrl) with ←/→ changes the selected
    box's number by a step, Command with ↑/↓ steps its word (one side,
    neutral, the other side), and Space hits from whatever has focus (a button, a menu, a ruler), never
    only while typing in a field; the app listens in the capture phase and
    takes focus off first, so the focused control does not act as well. A key bar under the strip lists
    the keys, with the step and the three words of the selected box. There are no letter shortcuts.
    The word is a menu of the three it can be: neutral, or the same size on the
    other side. Each box has an (i) that says what the control does when
    clicked; nothing in the app explains itself on hover. The keyboard starts
    on Aim, and goes back to it for every new shot. Handles are real `role="slider"` elements (Home/End,
    double-click to reset; arrows belong to the boxes) and show their value in a tag while
    hovered or held. The panel names the shot shape for the current setup with
    a thumbnail of its flight, but gives no distance, so game mode still has
    to be judged.
  - **Everything in the club view is at true size** (until 2026-11-22 two
    views drew angles 2 to 5 times too big and said so with a "×5"). A degree
    is small, so each control's view is framed for its handle to sit most of
    the picture from the pivot (31 cm out for aim, face and path in a 54 cm
    wide view): about 3 pixels a degree, snapped to the control's step. From
    above the camera is straight overhead with the target along the picture
    and the golfer's side at the bottom; from the toe it is level with the
    ball and the club is posed square to it. The handle geometry is pure and tested in
    `src/utils/club-handles.js`, in the scene's own centimetres.
  - The shot panel carries the club in hand (on laptops in the strip; on phones,
    the chip row), Reset (on laptops the icon in the top-right corner of the club view; on phones top right of the panel) and the mode (a Practice / Game switch with
    one (i) for both, in the panel's top row beside the shot shape; the
    game's difficulty is on the game card). On phones Hit is a full-width bar, the last row
    of the screen (`PhoneBar` in `button-row.jsx`), the difficulty
    is an "Easy ▾" menu in the game row (Easy: target on the ground; Medium:
    set club and shot shape; Hard: set club and shape, in the air), a game in
    progress is one row along the foot of
    the picture (target, pips, Restart, then a line for the club and shape a
    target names and the last tip; `GameRow` in
    `game-card.jsx`) and the full card only appears when the game ends, the
    bar's switch is Practice | Game, the bird's-eye card shows
    only when its button (top left, beside Settings) is pressed, and Settings and Reset view sit in the top corners of the
    picture. Club distances, dominant side, turf and the feedback
    link are in a modal behind the gear button, bottom left. On laptops Hit is the right end of the
    shot strip.
  - Shot setup, the club (`club`), turf (`turf` preset plus `cut`/`firm`/`wet`/`grass` overrides)
    and `mode` live in the query string (`hooks/use-query.js`), so a setup is
    kept in the URL; the game score and current target are not.
  - The UI talks to the scene only through `createSimulator(container,
    callbacks)` in `main.js`.
- **Simulation** (`src/simulate/`) — framework-agnostic. `launch-conditions.js`,
  `shot.js`, `ground.js`, `game.js`, `shot-analysis.js`, `camera-director.js`, and the pose math in
  `golfer.js` are pure and unit-tested; `main.js` and `range.js` need WebGL and are
  verified in the browser.
- **Golfer** — the one imported asset. `public/models/golfer.glb` is a MakeHuman
  character (CC0, see `public/models/LICENSE.md`) built by script in
  `tools/blender/` (its README covers setup and rebuilding). The swing is not
  baked into it: `swing-keys.js` and `swing-rig.js` pose a 17-bone rig each
  frame, and `golfer-retarget.js` maps that onto the model's own skeleton,
  re-solving the arms and legs for the model's measurements so its hands close
  on the grip and its feet stay planted. A figure built in code stands in while
  the file loads, and stays if it fails to.
  He wears a golf cap, a quarter-zip pullover, grey trousers, dark trainers and
  a glove on the lead hand, a design taken from a reference video of Sachal
  that is kept out of the repo. The collar, zip, cap and glove are built by
  script (`golfer_outfit.py`), which also subdivides the head; the rest is MakeHuman clothing repainted
  (`golfer_finish.py`). The design follows the video but the build does not:
  `golfer-build.test.js` fails if the body's girth grows.
  His face is Sachal's: a front photo is projected onto the skin texture
  during the build. The photo itself is not in the repo, so rebuilding
  without it gives the same golfer with a generic face, and the face is not
  CC0 (`public/models/LICENSE.md`).
- **Scenery** (`src/simulate/scenery/`) — everything but the golfer, generated in
  code (no downloaded assets). `range.js` assembles five parts, each returning
  `{ object, update(seconds, camera) }`; `main.js` calls the update every frame
  (clouds drift, trees sway, flags wave).
  - `fleet.js` — Star Wars Mode (a switch in Settings, remembered in the
    browser; it replaced the old `?empire` URL flag) puts three
    wedge-shaped capital ships slowly crossing the sky (two beyond the
    mountains; the third, 800 yd long, passes 1,000 yd up over the range itself
    and is seen from underneath by looking up), a battle station hanging
    high up to the left like a daytime moon (`STATION`), each circled by
    flights of twin-panel fighters, and more fighter patrols all round the
    range (fighters near the capital ships and far out are small, in proportion
    to the hulls; the ones overhead are larger). The capital ships are town-sized (800 to 1700 yd long) and far off, so they are hazed by
    hand rather than by the scene fog, and the camera's far plane is pushed
    out while they are on. The fleet is built the first time the switch is
    turned on and then only shown or hidden, so it changes live with no reload
    (`range.userData.setFleet`, `simulator.setFleet`).
    Looking at the station sets it off: once the whole of it has been in a
    view that is not moving for 2 s (`stationInSight` and `DWELL`, checked
    every frame in `main.js`; moving the view starts the wait again) eight beams
    leave the rim of its dish one after another and meet in front of it
    (`tributaryReach`), where a glow swells for the rest of the 2.4 s charge.
    The joined beam then comes down on the 300 yard marker and a fireball (a
    noise shader on a sphere drawn over everything, from inside too) spreads
    from there over the whole view inside half a second and burns for 0.7 s.
    Then the camera goes back to the address view and `onStrike` tells App to
    start the game again (the same `startGame` as Restart) and put up
    `components/simulator/empire-screen.jsx`: the Empire's mark, "You made
    Darth Vader angry. Stop snooping on the Empire and focus on your golf
    game." and an Exit button back to the game. The timeline (`strikeAt`) and
    the one-strike-per-look rule (`stepStrike`) are pure and tested; the
    station has to leave the picture before it will fire again.
  - `shared.js` — the contract the parts agree on: the sun direction and colour,
    the horizon/fog colour, `terrainHeight(x, z)` and the `FLAT` rectangle where
    the ground must stay at y = 0 because the ball physics assumes level ground.
  - `sky.js` — sky dome shader (atmosphere gradient, sun, two cloud layers lit by
    the sun), the lights, the golfer's shadow map and `FOG`.
  - `terrain.js` — one ground mesh with a single turf material (fairway stripes,
    first cut, rough, meadow, all computed from world position) and four rings of
    mountains with their own haze.
  - `trees.js` — about 2,800 instanced trees in four species with alpha-tested
    foliage cards, wind, baked ground shade (the shadow map only covers the tee),
    shrubs and grass tufts.
  - `props.js` — yardage signs, yard lines, target greens with waving flags, the
    tee line (deck, mats, rails, ball trays, bags) and range furniture. Greenside
    bunkers are visual only.
- **Looking round** — dragging the picture swings the camera round the golfer
  and the wheel moves it in and out (`orbit-view.js`, pure and tested; pointer
  handling in `main.js`). Dragging up lowers the camera to the turf and, past
  that, tips the view up off the golfer to the sky, nearly straight up
  (`orbit.tilt`, `orbitTarget`); dragging back down brings it to the golfer
  again before the camera lifts. The view stays where it was put until the reset
  button (bottom right, shown only then) or the next hit hands it back to the
  camera director, so a shot is always followed from the address view. Behind the tee line stands a grey wall with
  the Saanchal mark and, under it, the motto "Do or Do Not, There Is No Try" (`MOTTO` in
  `scenery/wall.js`), there to be found by turning round.
- **Address camera** — straight behind the ball, looking down the target
  line, so a straight shot leaves straight up the middle of the picture; the
  golfer stands beside it. The scene is centred on the whole window (the
  control panel overlaps its left edge).
- **A shot** moves through four states owned by `main.js`: `address` → `swing`
  (the golfer's swing plays; the ball launches on the frame the clubhead returns
  to it, 1.15 s in) → `flight` (ball follows the precomputed trajectory in real
  time, then its bounces and roll, tracer drawing behind it) → `landed` (camera
  settles on the ball for 3.5 s)
  → back to `address`, where the camera cuts straight to the view behind the
  golfer (`director.reset` in `toAddress`; it used to fly back).
- **Golfer** is built from primitives and animated by hand-written keyframes
  rather than an imported rigged model: nothing to license or download, and the
  contact frame is exact by construction.
- **Club scene** — the 3D club used by the two control views. `createClubScene`
  takes the club, options for a fixed camera, which guides to draw, and exposes `project`
  (scene point to screen pixels) and `pick` (screen position to scene point) for
  the drag handles. The named camera angles, orbiting and value tags from the
  earlier free-look close-up are still in the scene but no longer mounted.
  `club-setup.js` (pure, tested) turns the controls into the pose: absolute face,
  path and start directions, loft tilt, strike offset, launch. The scene puts the
  face where it is tangent to the ball for the loft delivered (lower on the ball
  the more loft) and, for clubs off the turf, slides the head along its face
  until its sole rests on the grass, so irons show their forward shaft lean.
  The heads are sculpted in code in `src/simulate/club-heads/`, all to one
  contract (centimetres, right-handed, origin at the middle of the face leaning
  back by the club's loft, `userData.solePoints` for resting it on the turf):
  `wood.js` builds the driver, fairway woods (pear-shaped, shallow face, railed
  sole) and hybrids (compact, iron-like face, keeled sole); `iron.js` builds
  forged cavity-back irons in satin chrome with stamped numbers and steel
  shafts, and dark teardrop specialty wedges with full-face grooves. The driver
  head: `headPoint` maps a unit sphere onto the head (rounded-triangle plan,
  domed crown over a rim set below mid-face, shallow sole, blunt tail, cut flat
  at a face with 10.5° of built-in loft plus bulge and roll), finished with a woven-carbon crown under clear coat, brushed-metal sole,
  weight port and a necked hosel, plus shaft, dimpled ball, tee and a patch of
  turf, and draws the guides at true angles: a wide lime ribbon with chevrons for club
  path, white for where the face points plus a white line along the face itself,
  orange for the ball's start line, a lime rod for the head arriving (tilted by
  attack angle) and an orange rod for the launch. Each guide carries a small tag
  with its value; tags stay a fixed size on screen and hide behind the club. A 3×
  button draws the small angles three times bigger (`amplifyAngles`) while the
  tags keep the true numbers.
  It renders only when something changes. Buttons move the camera between four
  angles (Behind, Toe, Above, Face), drag orbits, and Enlarge pops it out.
  In development it is reachable as `window.__clubScene` (`setView(name, {instant:
  true})`).
- **Three.js** is the npm `three` package, imported as ES modules.
- **Verifying the scene** — in development `main.js` exposes `window.__golfSim`
  with `advance(seconds)` (step the simulation without waiting on real time),
  `inspect()` (current state, ball, camera, clubhead) and `view(position, target)`
  (hold the camera somewhere to look at scenery; `view(null)` releases it). Use it when a background
  tab is throttling animation frames. A hidden preview pane also delays React's
  passive effects, so the scene can lag the UI (a new target not yet set, a
  scored shot looking unscored): click something first (e.g. Restart) to flush
  them before hitting.

### Bird's-eye view

A camera mode, not a card: the map button (beside Settings and the
leaderboard; bottom left on laptops, top left on phones, lime while on) swings
the 3D camera straight down over the range, downrange at the top, and again
flies back behind the golfer; pressing Hit always flies back first. The scene
(`setOverhead(on, insets)` in `main.js`) frames the tee, the last shot and the
target inside the band the HUD leaves clear (the `insets` App passes: the
result bar, and on phones the corner buttons and the game row), and once the
camera has settled reports where the landing spot, the stop, the apex and the
target fall on screen (`onOverhead`). `components/simulator/overhead-tags.jsx`
pins the numbers there: carry and line at the landing spot, the run at the
stop, the apex beside the line, the target on its ring. With both a last shot
and a target, a small switch at the top of the picture (Last shot | Target)
picks whose numbers are up: the shot's when one lands, the target's when a new
one appears. The last shot is kept for this view until the next hit
(`lastShot` in `App.js`), after its stats bar has gone, and its line is
brought back while the switch is on it. Dragging the view is
off while overhead. (Before 2026-11-22 this was a 2D card with Previous /
Current shot views; it was removed.)

### Load time

- A loading screen is written straight into `public/index.html` (`#loading`),
  so it shows before any script runs. `src/index.js` waits one frame before
  starting React so it is painted, and `App.js` fades it out when the scene
  calls `onReady` (the golfer is on the tee, or the built-in figure after a
  failed download). Its bar animates by `transform` only, which keeps moving
  while the main thread is building the range.

- The modelled golfer (`public/models/golfer.glb`) is preloaded from
  `index.html`, so it downloads alongside the script. The figure built in
  code takes about four seconds of main-thread time to make, so it is only
  built if the model fails to load (`createGolfer({ figure: false })`,
  `golfer.buildFigure()`).
- After every Blender export run `python3 tools/model/shrink_textures.py`: it
  re-encodes the model's largest textures in place (normal maps to 1024 px,
  colour maps to 2048 px). Needs `cwebp`/`dwebp`.

### Players and leaderboard

A player saves a name on the game card after a finished game, or at any time
in the leaderboard dialog; from then on every scored game shot
is recorded under it and ranked on a leaderboard by share of targets hit. The
rules a contributor needs:

- **Identity is a name plus a browser-held key.** `POST /players` returns the
  key, which lives in localStorage (`golf.player`). A name saved alone belongs
  to that browser. Saved with a password it is an **account**:
  `POST /players/login` gives another device its own key for the same player,
  and a name saved alone can add a password later (`POST /players/password`).
  An account can instead be **Sign in with Google** (`POST /players/google`):
  Google's button gives the site a signed credential, the API checks it
  against `GOOGLE_CLIENT_ID` and keeps only Google's id for the person (no
  email, no Google name), and a new Google account picks its own leaderboard
  name. The button shows only when the site is built with
  `REACT_APP_GOOGLE_CLIENT_ID` (the same id).
  Saving is optional ("Not now"). The server stores only hashes; there is no
  email, so no password reset. Accounts are built into the API rather than a
  separate identity server (Keycloak was considered, 2026-11-22): one optional
  login does not justify a second service and database.
- **Every scored shot counts when it lands**, abandoned games included, so a bad
  start cannot be restarted away. Practice shots are never recorded.
- **15 attempts to be ranked** (five games), per mode and period; below that a
  player is "warming up". Easy, Medium and Hard are separate boards (the Hard
  board also holds shots from when it was Advanced and named no club or shape), each with
  This week (from Monday 00:00 UTC) and All time.
- **The game never depends on the API.** Shots go through a localStorage queue
  (`golf.shots`, `src/players/queue.js`) that holds them while there is no saved
  name or the API is unreachable and sends them later. Each shot carries its own
  id and played-at time, so a resend is not counted twice and an offline shot
  lands in the week it was played.
- **Win moment**: a won game calls `simulator.celebrate("win" | "perfect")`:
  confetti attached to the camera and a short synthesised sound
  (`src/simulate/celebration.js` for the maths, `celebration-effects.js` for the
  mesh and audio). Confetti is skipped under `prefers-reduced-motion`.

```
src/players/      api.js (fetch client), profile.js (saved player), queue.js (shot queue)
src/components/simulator/save-name.jsx, leaderboard-modal.jsx
server/           FastAPI + Postgres API: see server/README.md
```

The client reads the API base from `REACT_APP_API_URL` (default
`http://localhost:8000` in development, `https://golf-leaderboard-api.onrender.com` in
production). Scores are worked out in the browser, so the API limits abuse (rate
limits, five shots a game, sane target distances, admin removal) rather than
preventing it.

### Analytics

PostHog, for web analytics (page views) and product analytics (`src/analytics.js`).
It is off unless the build has `REACT_APP_POSTHOG_KEY` (the project key, public
by design; `REACT_APP_POSTHOG_HOST` for an EU project), so tests and local runs
send nothing. Autocapture is off; session replay runs for a browser's first visit only,
with all text and inputs masked and the range's canvas captured at one frame
a second, half size (the scenes keep their drawing buffer for that visit
only); the visitor id is kept in localStorage, not a
cookie. PostHog is the only analytics: the Google Analytics and AdSense tags
were removed on 2026-11-22. What the site keeps is published at
`/privacy.html` (`public/privacy.html`, linked from Settings and the save
form); keep it true when what is collected changes. The tracking plan (events, properties, dashboards) is
[planning/product-specs/analytics.md](planning/product-specs/analytics.md); the
property sets are built by pure functions in `src/analytics-events.js` and
tested. Events as built so far: `shot_landed` (every shot, practice included,
with carry, offline, apex, shape and the seven controls at impact),
`game_started`, `target_attempted`, `game_finished` (all four game events share
a `game_id`), `game_abandoned`, `setting_changed` (mode, club, bird's-eye view, Star Wars Mode, auto club),
`info_opened`, `save_name_shown`, `name_saved`, `name_save_failed`,
`save_name_skipped`, `player_logged_in`, `player_logged_out`, `account_created`, `leaderboard_opened`, `leaderboard_filter_changed`, `app_ready` (load time and
whether the modelled golfer or the fallback figure was used) and `app_error`
(`webgl_unsupported`, `scene_failed`, `model_load_failed`, `api_unreachable`,
once per kind per page load); unhandled errors go to `$exception`. Every event
carries `app_version`, `player_saved` and `viewport`. A saved player is
identified by player id only (no name). Logging in to one of our own
accounts (the API's `INTERNAL_NAMES`) marks that browser as ours
(`golf.internal` in localStorage, kept after a log out): its events carry
`internal: true`, which the project's internal-users filter in PostHog hides.
`?internal=1` is retired; browsers it marked stay marked.
The dashboards (Traffic, Gameplay, Players and retention) are linked from the spec.

### Hosting

Static React app (Create React App) on Render: static site `golf-swing-simulator`,
auto-deploying from `main`, build `npm ci && npm run build`, publish `build/`. The project uses npm only:
a `yarn.lock` in the repo makes Render run its own `yarn install` first.
Live at https://golf-swing-simulator.onrender.com (`NODE_VERSION` is pinned to 20.9.0 there).

`scripts/check.sh` (client tests, server tests + a `CI=true` build) is the local gate and uses the same
strict build Render does, so a lint warning fails locally before it fails a deploy.

The custom domain in `CNAME` (golfswingsimulator.com) still points at the old
GitHub Pages deploy on the `gh-pages` branch, which serves the pre-redesign
build. Moving the domain to Render is a DNS change that has not been made.

### Notes

To change slider ranges, edit min, max, default and step in
`src/utils/constant.js`. Camera framing for each shot state is in
`src/simulate/camera-director.js`.
