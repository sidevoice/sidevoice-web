# The creature

A conversation's agent is a creature: a real-time 3D rig drawn with three.js, ported from the frozen design reference
(`research/creature-void-design-2026-11-01/reference/2026-11-04/`: `src/creature3d.js`, `src/accessories.js`, `src/acts.js`,
and the colour and rarity rules and the acts' turn-taking of `src/creator.js`). The reference's `DESIGN.md` is the "why";
decisions carry the same `T<n>` markers here as there. The creature is never named after the project that inspired its
eyes (Void, MIT: see `THIRD_PARTY_NOTICES.md`).

| file | what it holds |
|---|---|
| `rig.js` | the rig (`Creature3D`) and the stage that draws it (`Stage`): the 18 bodies, the eyes and lids, the built-in parts, the states' motion (`STATES3D`), the act layers. Its shapes, poses and timings are the reference's `creature3d.js`; what it looks like is `drawn.js`. Plain JavaScript; `rig.d.ts` declares what TypeScript reads of it |
| `drawn.js` | how a creature is drawn (operator, 2026-12-22: flat, clean and crisp, "like an anime"): flat colour with one shade whose one edge is cut in the shader, a thin line of one weight in the creature's own deep hue, the iris, the lids, the tapering ink strokes and the flat floor shadow. The only finish: see "How it is drawn" |
| `accessories.js` | the ears, hats, face items and eyewear, and the special eye styles, registered into the rig's registries. The reference's shapes, fitted to the thin line: each says how its line stands on what it lies on (`sits`), and the bow, the cap, the chef's hat, the beret and the flower are cut and set so their line runs whole at every turn of the head |
| `acts.js` | what a creature acts out over its state: the 12 moods, the 5 working styles (crank, hammer, files, type, think) with the busy cogs, and the 9 pastimes (stretch, water, juggle, soup, fish, bubbles, music, read, nap). The reference's `acts.js` (its constants, curves and timings); its few product edits are marked `product:`. Not ported: the desk while working (#476), the shell terminals, the mic hero (the permissions step's), the voice cue lines |
| `schedule.ts` | which act shows and for how long, without three.js: the reference's lists, its durations (`WORK_DURATION`, `IDLE_DEFS`), the nap's half weight, the turn-taking (`nextWork`: never the same style twice; `nextRest`: quiet, then a pastime that is never the last one) and the fishing's bites (5 s slots, the first bite in the third, then about one in three; a 0.7 s leap) |
| `catalogue.ts` | what a creature can be (bodies, palette, irises, slots, rarity, colour harmony) and which one a conversation gets: the creator's Random button, its `Math.random` replaced by a stream seeded with the conversation's key (`<machine fingerprint>\|<thread id>`). No three.js |
| `faces.ts` | how a still face looks in each state |
| `fallback.ts` | what stands in where no creature can be drawn: the body colour in a plain outline, no face. No three.js |
| `host.ts` | where creatures are drawn: two stages per page, the live loop (about 30 frames a second), the still faces, the framings, the pointer gaze, and the acts on the rig's layers; what happens when WebGL is missing, refused or lost; the offline poster's portrait (`posterPortrait`, for `../WantedPoster.tsx`) |
| `extent.ts` | how far a creature reaches and how far back a camera stands to hold it (operator, 2026-11-10: a creature is never cut at its box's edge): `posedPoints` (a still pose, exactly), `measureReach` (every act over its state, posed as a frame poses it, the head also turned and tipped to each corner of the pointer's widest gaze and raised by the startle's hop, the voice at its loudest; its ink and its shadow included, and kept once more without the shadow; about 1.5 s of work once per creature shape on a page, in 4–8 ms slices in the page's idle time); a creature held still (reduced motion, no GPU) is framed by the key pose it shows instead, and does no measuring on a desktop, `provisionalReach` (until then: the box round its pose at rest and `ACTS_ENVELOPE` round that, so the first frame is never cut), `fitZoom` (the least step back from a framing that holds them). The stage's crop, its width and its height (StageFramer `reach`, `floorZk`, and capCentre keeping both ends of the reach inside the tile, stepping back where they cannot both be), the phone's framing, the still faces, the floating card's creature and the poster's photo are all fitted from it: in every one the shadow is held as the creature is, but for the stage's sides, where it may run a little past the tile (`SHADOW_PAST`) so that a tall tile's creature is sized by itself. A crop or a framing that is not a finite number is never laid out (`cropShare`: `--crop: NaN` lays the canvas out zero wide) |
| `mic-hero.ts`, `mic-hero-spec.ts` | the microphone permission hero (T23): the same mostaza creature with headphones on every permissions screen, a square stage of its own while one is shown, acting out the microphone's state with the `mic` act (in `acts.js`, after the export) and its transitions (excited, sad, confused) |

`CharacterAvatar` (`../CharacterAvatar.tsx`) draws a conversation's creature (the `bicho` kind) through `host.ts`, which
it loads the first time a creature is drawn (`../creature-loader.ts`; the room does not wait for three.js). The person is
still the bichos engine's drawing (`../engine/`).

## How it is drawn

The scene is three.js's, the picture is a drawing's (`drawn.js`):

- **One shade, one edge.** The turn of the form away from the light and the shadows cast on it are joined into one shape and cut once,
  anti-aliased over one pixel by the shader itself (multisampling smooths only the edges of a mesh). The shadow map (1024 px) is read
  through a fixed smooth filter and cut at its half, so its edge has no noise and no stairs. Most of a picture is far from a shadow's
  edge: five reads that agree settle it there, and only the rest takes the filter's sixteen.
- **The line** is a copy of the part, its points welded and its holes closed, pushed out by a width in pixels of the picture and seen
  from behind: one weight at every size of part and of picture (0.0245 of a unit of the creature's world), never under what the host
  asks for (`Stage.leastLine`: about a css pixel). How near it stands (`geometry.userData.sits`) is each part's: in front where a part
  lies on another (a band, a bow), behind where it grows out of it. An ear or a horn is also drawn after the head's own line (`rooted`), so
  no line crosses its root at any turn of the head; and a beret, which such a part stands up through, masks it (`overEars`, by stencil), so
  the hat's edge is whole across it instead of cut where the two meet.
- **A lid** is skin: it takes the light of the face behind it, from a small grid of the face round the eye, so the face's shade runs on
  across it.

Held to a pixel by `rig-drawing.test.ts` only in its measures: the tests' DOM has no WebGL, so a change to a shader is looked at in the
lab (below), large and small.

## Where it cannot be drawn

An agent is never an empty box. Where no creature can be drawn, `fallback.ts` stands in, with the creature's label.
Each of the two stages answers for itself: one stage draws the stage's creature, the other the still faces. When one is
down, only the creatures it draws show the fallback.

- **Its code did not load** (a dropped chunk): the load is not kept as failed. The next creature mounted loads it again,
  and the ones on the page try again after 1 s, doubling up to 30 s.
- **No WebGL, or a context refused**: the page is told (`creaturesDrawable(framing)`, `onCreaturesChange`). A creature
  mounted on that stage 10 s later tries again.
- **A context lost**: nothing is drawn, and each canvas keeps its last frame. When the browser gives the context back,
  the stage gets a new renderer (same scene, camera and creatures) and its creatures are drawn again. If it is not back
  within 3 s, the fallback stands in for that stage's creatures until it is.
- **A native call surface's still** is the fallback too where creatures cannot be drawn
  (`../../../state/call-surface-still.ts`), drawn by the faces' stage. Where the code did not load it gives no still
  yet, and the publisher asks again by itself, after 1 s, doubling up to 30 s
  (`../../../state/call-surface-publisher.ts`).

## What a frame costs

A phone's fill rate, not the JavaScript, is what the creature's frame spends (the profile of a speaking frame at 4× CPU
throttle is under 1 ms of script and 3–6 ms of three.js submit; the rest is the GPU's work and the copy into the canvas).
So `quality.ts` holds the knobs: the canvas's size (`sceneSize`), no preserved drawing buffer, and a `Governor` the frame loop (`host.ts`)
feeds with each frame's cost and lateness: it steps the resolution down (`TIERS`: 1, .85, .72, .6 of the full size), then
the rate (30, 20, 15 fps, even on a 60 Hz screen) until the frames hold, and back up after a calm spell once the rung above
is expected to hold with room to spare (a frame's cost goes with its pixels, so a steady 4 ms on the second rung is about
5.5 ms on the first, under 6; a step down needs the whole 8), doubling the wait each time a step up failed. A stage on its last rung that still costs more than a sixth of the thread spaces its frames
out (to 500 ms), as the page's no-GPU case always did. Only frames of motion are judged (a creature held still, or its
first frames, which compile programs, are not), so a stage that asks for few frames is never redrawn at another size, and a step
resizes only the creatures in motion (one held still keeps the size it was drawn at until something draws it). `creatureQuality.pin(n)` fixes a rung (diagnostics, tests).

## Drawing one

- **The stage** (`<CharacterAvatar scene live …>`, `framing: "scene"`): one canvas over the tile, or, while the creature
  moves and its reach is measured, over the part of it that the creature can reach (`host.ts` `cropFor`: about half of a
  desktop's width; on a phone, either way up, only the rows it reaches at the framings it has stood at on that tile, about half of an
  upright one's height, `StageFramer.rowsReach`: taken once it stands at its first, and only ever more of them, so a call settles on
  one crop; a trial framing is still drawn over the scene's whole height, so the framer reads scene rows), as many pixels as that box
  shows (CSS size × the pixel ratio; refit when the ratio changes under the same CSS box, a window moved to another screen): on a phone
  the pixel ratio up to 3 within 900 k px (web#683); on a desktop stage, whose framing says it is not a phone, up to 2 within 2160 px and
  4.2 M px, and never less than 2 while it moves (a plain screen's pixels are each brought down from four, so the thin line is as clean
  there; one held still, which may have no GPU and is drawn again as the pointer moves, keeps the screen's own); and on both the creator's
  960 px tall, 2x and 900 k px at the ladder's last rung (`quality.ts` `sceneSize`). The renderer is sized to that canvas, so a frame is
  drawn at the pixels it is shown in (the reference
  rendered 1152 × 768 and resampled it, the creator's `viewCam`). The camera
  stands where the stage puts it: by default the reference's desktop distance (`SCENE_ZOOM`, 1.32) with the feet on the
  scene's ground line; a framing `{ zoom, lookY }` (the creator's `item.opts`) replaces it — this is where the stage's
  own framing (`fitFrame`, `capCentre`) plugs in. The stage's framing is sized by the tile's height, so on a tile too narrow
  for everything the creature can act out (a tall window's, held at 9:16) it starts stepped back as far as the tile's width
  needs: the creature itself (body, hat, props, ink) keeps 8% of the half width clear at each side, and its faint floor shadow
  may run up to 12% past the tile, so it does not make the creature small. On one too short for what it acts out above and below it, it is stepped back as far as its height needs (`StageFramer.floorZk`, from
  its footprint, or its provisional reach until that is measured: `extent.ts`); a landscape tile with room keeps the reference's distance.
- **A face** (`framing: "face"`): the whole creature fitted in a square, the creator's face render (T35) — the list's, the
  transcript's 44 px face and the floating card's. A creature that reaches past that square (a wide body in headphones or a brim,
  and the shadow the key light throws to its right) is stepped back until all of it is inside (`extent.ts`); one that fits keeps the
  render exactly. A sharp face that moves is fitted to every act it can play. Still faces are rendered once per conversation and expression at
  288 px (`FACE_PX`) and kept (`drawFace`, `faceImage`); each canvas shows that render brought down, by halves, to exactly the device
  pixels its box covers, so it is as sharp at 1x as at 3x. A face that moves is drawn live.
- **Moving or still**: a copy moves where the page's drawings move (`lib/motion.ts`: the GPU, no reduced motion) and it
  is `live`; otherwise it shows its state's key pose (the creator under reduced motion), drawn again on each change.
- **The eyes** follow the pointer over the stage's tile, or the finger on touch (the creator's `gazeAt`, `easedGaze`;
  pointer above the creature, it looks up). Nothing else answers a touch (T23).

## What it acts out

On the rig's act layers, as the creator plays them:

- **`base`**: the working style while it works, the pastime while it rests (quiet has none). Which one, and for how long,
  is the state's (`../avatar-state.ts` by `../rotation.ts`, with `schedule.ts`'s rules): a pure function of the figure and
  the moment its rest or work began, so every window shows the same step. The product's semantics hold: working takes
  styles; idle rests quiet for `BORED_AFTER_MS` (10 s), then quiet and pastimes take turns, only while a copy is drawn
  moving; present stays quiet; offline is the poster; held still under its balloon it takes nothing. The state hands the
  step to the host (`work`, `idle`, `since`, `until`): the act's clock starts at `since` and a pastime runs for its
  spell (`until - since`) and half a second more, as the creator's `idleStep` does.
- **`cogs`**: the busy cue over the head in every working style.
- **Entering listening**, whatever it had going goes at once, as the creator's `applyMode` drops the base act and the
  cogs, and it startles as the creator does (surprised, a hop of 1.1, 0.55 s), on every change into listening, a
  barge-in on its speech included (creator.js `interrupt()`). It runs from the moment it came in (`enteredAt`: the
  room's stamp, the same in every window, kept while it listens), so a copy drawn late plays what is left of it; it is
  the reference's 0.55 s, not the 2D figure's 420 ms entrance (`enter`, which only drops the 2D props).
- **`mood`**: a reaction over all of it (`LiveCreature.playMood(name, { dur, hold })`), which keeps the mouth while it
  speaks. Nothing in the product plays one yet: they are meant to be picked from the conversation.

Held still (reduced motion, no GPU), a working style shows its key pose and a rest shows quiet, never a pastime frozen
mid-way.

## Checking it against the reference

`creature-lab.html` (dev server: `npm run dev -w @sidevoice/web`, then `/voice/creature-lab.html`) draws one creature
as the product does. Its hash takes a conversation id (`#seed=…`) or the creator's own keys (`#body=…&color=…&mode=…`,
the same hash the reference keeps), and an exact camera (`zoom`, `lookY`) and tile size (`w`, `h`). For the acts:
`work=hammer` or `rest=fish` holds a working style or a pastime, `mood=love` plays a mood (`hold=1` keeps it),
`auto=1` runs the product's own turn-taking (every change in `__lab.log`), and `t=<s>` draws the frame `<s>` seconds into
the state's motion and every act (`__lab.frameAt(s)`), for comparing against the reference at fixed times. Given the
reference's framing and tile, the creature stands, poses and moves as the creator's does (the PR that brought it over shows the
comparison and how it was run); what it is drawn in is `drawn.js`'s.
