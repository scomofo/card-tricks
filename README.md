# Sleight School

A card-magic and cardistry academy that runs as a single static site: **240
lessons**, each with a full written method, an animated demonstration of the
handling, and a photographic step board. No build step, no framework, no
server — open `index.html` and start learning.

The catalog covers foundations, forces, sleights, self-workers, cardistry,
and one-hand spring mechanics. Every lesson is tagged, most carry angle notes
(what the audience can and cannot see, and from where), and progress is
tracked in the browser.

## What's inside

- **240 lessons (t1–t240)** — the full catalog lives as article content in
  `index.html`, with search and filters for difficulty, category, and
  completion status.
- **240 animated scenes** — every lesson has a step-by-step animation in
  `anims.js` that shows the handling, including the secret move. Scenes are
  written to a spec (see below), not freehand.
- **240 step boards** — one PNG per lesson in `boards/`, one panel per
  animation step, with the step label and learner caption typeset under each
  photo. Boards appear in the app as optional photo-step guides beneath the
  animation, with a fallback to the written steps if an image fails to load.
- **Practice system** — a "Start here" 10-card onboarding path, a daily
  drill, challenge decks (forces lab, shuffle lab, self-workers only,
  cardistry foundations, one-hand spring lab), cheat sheets, a routine
  builder, and progress export.
- **Curriculum and practice docs** — `CURRICULUM.md` lays out the syllabus
  and how to work through it; `PRACTICE.md` is a phased milestone tracker
  (foundations → sleight integration → routine construction → flourish and
  polish).
- **Installable PWA** — `manifest.json` and a service worker (`sw.js`) cache
  the app shell for offline use. The board PNGs are large and are *not*
  cached; photos need network access.

## Run it

Serve the folder with any static file server, or deploy it as-is:

```sh
# any static server works, e.g.
npx serve .
# or just open index.html in a browser
```

### Deploy

Upload **all** of the files to GitHub Pages (same folder). Do not upload
only `index.html` — the lessons, animations, and app logic live in the
companion files listed below.

## How a lesson works

Each lesson is three views of the same method:

1. **The article** — the written method in `index.html`, in phases, with the
   lesson's tags and angle notes.
2. **The animation** — an `ANIMS.tNN` scene in `anims.js` whose steps follow
   the article's phases in order. Each step has a caption in the article's
   terms; exactly one step in a pilot scene is marked as the climax (the
   reveal). The player in `app.js` renders the scene with play/step
   controls.
3. **The step board** — the photographic version of the same steps, shown
   under the animation via `board-guides.js` as a collapsible, accessible
   photo guide.

## Animation spec and validation

`ANIMATION_SPEC.md` is the contract for scenes. Its rubric: after watching a
scene once, a learner can **state the secret**, **reproduce the sequence**,
and **call the moment** — point at the exact step where the secret move
happens and say what the audience sees at that instant. If the secret exists
only in the caption text, the scene fails.

`validate-anims.mjs` enforces the spec mechanically. It loads `anims.js`
with DOM stubs, simulates every scene's actions, and checks:

- structure — every scene parses, has at least one step, every step has a
  non-empty caption, actions only reference live element ids, and no id is
  re-created while still live;
- card conservation — a card identity (rank + suit) is never held by two
  live elements at once, never reappears on a different element after being
  removed, and may only appear hidden if it was declared in the setup step
  or already shown face-up (secrets can't be invented mid-scene);
- pilot scenes (t1, t4, t14, t29, t50, t89) are held to the strict rules as
  errors — including exactly one `climax: true` step — while legacy scenes
  report the same checks as warnings.

```sh
node validate-anims.mjs            # pilots must pass; legacy warnings listed
node validate-anims.mjs --verbose  # full warning list
```

Exit code is 1 if a pilot scene fails or `anims.js` doesn't parse. Run it
before committing any scene change.

## Verify boards

```sh
node --test tests/board-guides.test.cjs
```

This checks all 240 board image references, the lookup behaviour of the
photo guides, their accessibility markup, and the missing-image fallback.
`boards/README.md` documents how the boards were produced and audited:
textless generated panel photos, captioned by typesetting (never in-image
text), audited panel by panel against the animation catalog.

## Files

- `index.html` — structure and all 240 lesson articles
- `styles.css` — layout, theme, mobile, tags
- `anims.js` — animation scene definitions (`ANIMS.tNN`)
- `anims/` — chunk placeholders; the full scene content ships in `anims.js`
- `boards/*.png` — the 240 step boards, one per lesson
- `board-guides.js` — accessible collapsible photo guides and broken-image
  fallback
- `app.js` — animation player, progress tracking, filters, practice tools
- `ANIMATION_SPEC.md` — the scene contract scenes are validated against
- `CURRICULUM.md` — syllabus, challenge decks, and practice rules
- `PRACTICE.md` — phased milestone tracker
- `validate-anims.mjs` — standalone scene validator
- `tests/board-guides.test.cjs` — board reference and fallback tests
- `manifest.json` / `sw.js` — PWA manifest and offline shell

## Notes

- Animations lazy-load; the site is usable on mobile layouts.
- Progress lives in the browser; use the in-app export to move it.
- The service worker caches the small app shell only — see above for what
  that means for the board photos.
