# Sleight School

A card-magic and cardistry school with **250 lessons**. Study a move on the table, try it with a deck, then check what you remember. The site uses plain HTML, CSS and JavaScript and needs no build step.

[Try ten self-working tricks](https://scomofo.github.io/card-tricks/#self-working). Start with eight cards for Down Under Deal, then let a spectator cut and deal in The Royal Reunion. Choose **Ten self-working tricks** in Practice Studio to rehearse the set.

## Run it

Use **Node.js 24** from the repository root for the complete app with optional device sync. Node supplies the HTTP server and SQLite. No package install is needed.

```sh
node server.mjs
```

For local-only practice, any static host works. Use HTTPS or a loopback address for offline caching and camera access.

Open the [ten-card mystery](http://127.0.0.1:8000/) to pick a card and learn how it was found. Returning learners land on [Today](http://127.0.0.1:8000/#today) after their first recorded attempt.

Start at [Key Card Principle](http://127.0.0.1:8000/#t1), try [Mechanic’s Grip](http://127.0.0.1:8000/#t206) or [browse the library](http://127.0.0.1:8000/#library). Lesson links use stable hashes from `#t1` to `#t250`.

Follow the [beginner path](http://127.0.0.1:8000/#start-here-path/t206) or the [five-minute set](http://127.0.0.1:8000/#five-minute-set/t1) to keep **Next** and **Previous** in practice order. The path stays in the link when you reload. A plain lesson link returns to the full syllabus.

## From first look to performance

Choose **Tools → First five lessons** for two tricks and three moves. Each lesson has four stages. You can switch stages at any time.

| Stage | What to do |
| --- | --- |
| Watch | See the trick from the audience side. In the first lesson, choose one of ten cards and follow it through the reveal. |
| Learn | Play the method with the teaching overlays. The first five lessons include timed, AI-generated spoken guides and captions. Other lessons use browser speech synthesis where available. |
| Practise | Try a fresh deal, place your fingers, adjust a break, align a pair or gather the columns. The other 245 lessons ask you to reconstruct the next move or two from the animated sequence. |
| Perform | Try the whole trick with a real deck from memory. Log a clean run or pick a difficulty for targeted advice. A metronome and a silent, optional camera replay are available. |

Open [the grip drill](http://127.0.0.1:8000/#practise/first-set/t206) to change hands. The [Pinky Break](http://127.0.0.1:8000/#first-set/t65) prepares you to try [the Double Lift](http://127.0.0.1:8000/#practise/first-set/t4). Finish with the [21-Card Trick](http://127.0.0.1:8000/#practise/first-set/t10).

**Today’s 5** prioritises due reviews and missed moves, then unfinished work and new lessons. A first clean performance schedules a review for the next local day. Repeat successfully when due for intervals of 3, 7, 14 and then 30 days. Extra runs on the same day do not advance the schedule. A missed performance restarts the schedule. **Learned** remains a separate manual choice. See [practice milestones](PRACTICE.md) for the real-deck targets.

## Practise a lesson

1. Read the goal. Press **Play** or select a numbered step to see that move. Use the arrow keys to step through the handling. Space plays or pauses when focus is on the page.
2. Slow down a difficult transition. The speed selector runs from 0.5× to 2×. **Loop** repeats just the current step. **Replay step at ¼ speed** shows it once. The player respects the device’s reduced motion setting.
3. Where available, switch from **Exposed** to **Audience** to hide teaching overlays on the table. Expand the table to leave the written explanation out of view. Escape returns to the lesson.
4. Use **Method** for the full instructions. One written instruction can span multiple animation steps. **Photos** opens an expandable AI-generated reference board on 147 lessons. The other 103 use **Frames** drawn from the current animation.
5. Answer the question below the demo. The 62 multiple-choice checks include the entire beginner path. The other lessons ask you to predict the next move, reveal the answer and replay it.
6. Record one thing to try next in **Notes**. Save a bookmark to revisit the lesson in **Practice Studio**, or mark it learned when you can perform and explain it.

**Lessons** includes search, filters, Today’s 5 and challenge decks. **Tools** includes the ten-lesson beginner path, angle mirror, act builder, practice tracker and cheat sheets. See [the curriculum](CURRICULUM.md) and [practice milestones](PRACTICE.md).

## Coaching and rehearsal

- **Skills** opens the [skill tree](http://127.0.0.1:8000/#skills). Explore any of the 250 lessons or pick from twelve routine goals. A clean performance or a manual Learned mark satisfies a prerequisite. All lessons remain open.
- **Try again** returns to the missed check, transition, drill, real-deck rep or spectator exercise. The table restores relevant details such as the cut and card order on Key Card. Getting a different question right leaves the original issue open.
- **Ask coach** in Learn or Practise uses a local nearest-neighbour classifier to match questions to examples, plus the current lesson, glossary and practice record. Ask “Why does my double lift split?” or “What should I practise next?” to get an exercise and a step link. In browsers with an installed LanguageModel API model, learners can opt into local generative replies. No model downloads, remote AI calls or camera analysis are required. Chats disappear when closed.
- **Perform → Try a virtual spectator** runs a branching rehearsal. Four spectator personalities vary their responses. The first five lessons have custom scenarios. The rest use a shared scenario with lesson details. Try the [21-Card Trick](http://127.0.0.1:8000/#simulate/t10). The score follows your decisions, and typed patter is private rehearsal material. Only a real-deck run earns performance credit.
- **Tools** includes opt-in card sounds and, where supported, vibration. The table and transitions follow the device’s reduced-motion setting.

## Storage and deployment

Guest practice lives in this browser. [Profile](http://127.0.0.1:8000/#profile) shows your weekly practice goal, routines and recent results. The journal retains up to 500 attempts. Earlier progress remains visible as totals and last-practised dates. **Export progress** downloads a JSON snapshot. There is no in-app import.

### Optional profile sync

Run one Node server at the root of an HTTPS origin with persistent writable storage. Set `PORT` to change the default 8000 and `SCHOOL_DATA` to choose a private directory outside the web root. By default the database is `../.sleight-school/profiles.sqlite`. The server listens on loopback. Use `node server.mjs --host 0.0.0.0` behind a trusted HTTPS proxy. A static host such as GitHub Pages supports guest practice only.

1. On a trusted device, choose **Profile → Create cloud profile**. This copies the local lesson record, notes, bookmarks, practice milestones, saved acts, journal and goal. The guest copy stays separate.
2. Select **Link another device**. On another browser at the same origin, open **Profile → Already have a profile?** and enter the single-use code within five minutes. Treat the code as a credential. It gives full access to the profile.
3. Changes save locally and sync when connected. When both copies have changed, export the local copy before choosing which version to keep. Changes are versioned as whole profiles, with a 1 MB request limit.
4. Keep one linked device for access. Device cookies expire after 90 days. There is no email or password recovery. **Manage profile** can disconnect this device or delete the server copy and revoke sessions. Other offline copies can remain on their devices. Clear site storage and cookies before sharing a device.

The API is intended for a private installation. Profile creation is open to visitors with access to the server. Use an access-controlled host, keep the SQLite file and backups private, and configure retention and rate limiting before opening registration to a wider audience. Profiles are readable by the server operator. Camera clips, hand videos, chat messages, typed spectator lines and sound settings stay out of sync.

### Media and offline use

**Perform → Open mirror** requests video only. Recording requires a separate tap and stops after 60 seconds. Leaving rehearsal or deleting a clip releases it. In Learn, 22 lessons link to external instructor resources. Key Card includes a related dealing demo. **Compare hand angles** opens one or two local videos of the same take with marks, slow motion, independent zoom and panning. Videos and alignment marks stay in the current view and are excluded from the progress export. No filmed instructor tracks are bundled. See [filming and timing](FILMING.md) to add them.

Deploy the static files together, preserving the paths of `assets/` and `boards/`. After a successful online load and service worker installation, the lesson text, drills, animations, fonts, card effects, five spoken guides, coach, skill tree, spectator practice and generated frames work offline. Photo boards require a connection unless the browser already has a copy. The reader points to the written method if an image fails.

## Maintaining the school

| File | Purpose |
| --- | --- |
| `index.html` | Lesson articles, library, study panels and practice resources |
| `anims.js` | Scene definitions and player engine |
| `lessons.js`, `lessons.css` | Lesson navigation, playback controls, card faces, responsive table and recall practice |
| `school.js`, `school.css` | Lesson stages, daily sessions and practice recommendations |
| `key-card.js`, `drills.js`, `recall.js` | Interactive table exercises and sequence checks |
| `progress.js`, `skills.js` | Learning history, targeted retries, skill tree and spaced review |
| `profile.js`, `server.mjs` | Goals, journal, guest storage, linked devices and optional sync |
| `coach.js`, `spectator.js`, `effects.js` | Local coaching, branching choices and table feedback |
| `rehearsal.js`, `hands.js` | Private rehearsal, recording and multi-angle playback |
| `narration.js`, `assets/voice/` | Local audio, caption cues and speech synthesis fallback |
| `checks.js` | Additional lesson questions, loaded after the scene definitions |
| `syllabus.js` | Study order, guided links and challenge membership |
| `app.js`, `styles.css` | Library filters, progress, notes and practice tools |
| `board-guides.js`, [boards](boards/README.md) | Photo references and missing-image handling |
| `assets/` | Table art, card backs, icons and local Inter, Fraunces and Caveat fonts with their OFL licenses |
| `manifest.json`, `sw.js` | App metadata and versioned offline shell |

Follow [the animation spec](ANIMATION_SPEC.md) for new scenes. Check the order of the cards with a real deck and compare the method, captions and references. When a handling changes, mark an obsolete board for replacement with frames. Include new shell assets in `sw.js` and bump the cache version when the shell changes.

Run the checks with Node.js 24. They use the standard library.

```sh
node --test tests/*.test.cjs
node validate-anims.mjs --verbose
```

The validator checks scene structure, references, identities and the six pilot scenes’ reveal markers. It reports legacy warnings separately. Tests cover board references, playback, selected card sequences, practice prompts and offline assets. These checks cannot assess grip comfort, misdirection or what a live spectator can see.

For a browser walkthrough, start the local server on port 8000. With Playwright and its Chromium browser installed, run `node tests/school.browser.cjs`. Optional `CHROMIUM_PATH` and `SCHOOL_PORT` variables select a local browser and port. The walkthrough uses a simulated camera, checks all five drills at phone and desktop widths, verifies narration and retry handling, then reloads offline.

Run `node tests/recovery.browser.cjs` and `node tests/coach.browser.cjs` against the same server. Run `node tests/profile.browser.cjs` for the two-browser pairing, offline conflict, recovery and sign-out checks. That test starts its own in-memory server.
