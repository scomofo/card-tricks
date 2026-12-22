# Sleight School

A static card-magic and cardistry school with **250 lessons**. Study a move on the table, try it with a deck, then check what you remember. The site uses plain HTML, CSS and JavaScript and needs no build step.

[Try ten self-working tricks](https://scomofo.github.io/card-tricks/#self-working). Start with eight cards for Down Under Deal, then let a spectator cut and deal in The Royal Reunion. Choose **Ten self-working tricks** in Practice Studio to rehearse the set.

## Run it

Use HTTPS or run a local server from the repository root to enable the offline cache and camera tools.

```sh
python3 -m http.server 8000
```

Start at [Key Card Principle](http://localhost:8000/#t1), try [Mechanic’s Grip](http://localhost:8000/#t206) or [browse the library](http://localhost:8000/#library). Lesson links use stable hashes from `#t1` to `#t250`.

Follow the [beginner path](http://localhost:8000/#start-here-path/t206) or the [five-minute set](http://localhost:8000/#five-minute-set/t1) to keep **Next** and **Previous** in practice order. The path stays in the link when you reload. A plain lesson link returns to the full syllabus.

## Practise a lesson

1. Read the goal. Press **Play** or select a numbered step to see that move. Use the arrow keys to step through the handling. Space plays or pauses when focus is on the page.
2. Slow down a difficult transition. The speed selector runs from 0.5× to 2×. **Loop** repeats just the current step. **Replay step at ¼ speed** shows it once. The player respects the device’s reduced motion setting.
3. Where available, switch from **Exposed** to **Audience** to hide teaching overlays on the table. Expand the table to leave the written explanation out of view. Escape returns to the lesson.
4. Use **Method** for the full instructions. One written instruction can span multiple animation steps. **Photos** opens an expandable board on 148 lessons. The other 102 use **Frames** drawn from the current animation.
5. Answer the question below the demo. The 61 multiple-choice checks include the entire beginner path. The other lessons ask you to predict the next move, reveal the answer and replay it.
6. Record one thing to try next in **Notes**. Save a bookmark to revisit the lesson in **Practice Studio**, or mark it learned when you can perform and explain it.

**Lessons** includes search, filters, Today’s 5 and challenge decks. **Tools** includes the ten-lesson beginner path, angle mirror, act builder, practice tracker and cheat sheets. See [the curriculum](CURRICULUM.md) and [practice milestones](PRACTICE.md).

## Storage and deployment

Progress, bookmarks, notes and acts live in browser storage for this site. **Tools → Export progress** downloads a JSON snapshot. There is no in-app import or account sync.

Deploy the static files together, preserving the paths of `assets/` and `boards/`. After a successful online load and service worker installation, the lesson text, animations, fonts and generated frames work offline. Photo boards require a connection unless the browser already has a copy. The reader points to the written method if an image fails.

## Maintaining the school

| File | Purpose |
| --- | --- |
| `index.html` | Lesson articles, library, study panels and practice resources |
| `anims.js` | Scene definitions and player engine |
| `lessons.js`, `lessons.css` | Lesson navigation, playback controls, card faces, responsive table and recall practice |
| `checks.js` | Additional lesson questions, loaded after the scene definitions |
| `syllabus.js` | Study order, guided links and challenge membership |
| `app.js`, `styles.css` | Library filters, progress, notes and practice tools |
| `board-guides.js`, [boards](boards/README.md) | Photo references and missing-image handling |
| `assets/` | Table art, card backs, icons and local Inter, Fraunces and Caveat fonts with their OFL licenses |
| `manifest.json`, `sw.js` | App metadata and versioned offline shell |

Follow [the animation spec](ANIMATION_SPEC.md) for new scenes. Check the order of the cards with a real deck and compare the method, captions and references. When a handling changes, mark an obsolete board for replacement with frames. Include new shell assets in `sw.js` and bump the cache version when the shell changes.

Run the checks with a current Node.js release. They use the standard library.

```sh
node --test tests/*.test.cjs
node validate-anims.mjs --verbose
```

The validator checks scene structure, references, identities and the six pilot scenes’ reveal markers. It reports legacy warnings separately. Tests cover board references, playback, selected card sequences, practice prompts and offline assets. These checks cannot assess grip comfort, misdirection or what a live spectator can see.
