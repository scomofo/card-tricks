// A spectator is a branching rehearsal partner. Only the user's actions affect
// the scene. Spoken or typed lines are private prompts, never graded or stored.
(() => {
  'use strict';
  const guests = [
    ['Maya', 'Curious', '#f8dfb6'], ['Theo', 'In a hurry', '#f3c4a1'],
    ['Alex', 'Observant', '#bde3ce'], ['Sam', 'Playful', '#d0d9f4']
  ];
  const suits = ['spades', 'hearts', 'clubs', 'diamonds'];
  const cardName = n => (n % 10 ? n % 10 + 1 : 'ace') + ' of ' + suits[Math.floor(n / 10)];
  const columns = ['left', 'middle', 'right'];
  const hidden = null;

  function session(id, tags = '', {random = Math.random, previous = -1} = {}) {
    const roll = length => Math.floor(random() * length);
    const guest = previous < 0 ? roll(guests.length) : (previous + 1 + roll(guests.length - 1)) % guests.length;
    const [name, manner, tint] = guests[guest];
    const curious = guest % 2 === 0;
    const reply = (...lines) => lines[guest];
    const pool = Array.from({length:40}, (_, n) => n);
    const draw = () => pool.splice(roll(pool.length), 1)[0];
    const history = [];
    let scene;
    function ask(stage, quote, situation, example, choices, cards = [hidden, hidden, hidden]) {
      // Keep the position of a response from teaching the answer.
      const start = roll(choices.length);
      scene = {stage, quote, situation, example, choices: choices.slice(start).concat(choices.slice(0, start)), cards};
    }
    function move(label, feedback, next, correction = '') {
      return {label, feedback, next, correction};
    }
    function end(quote, cards = [hidden, hidden, hidden]) {
      const issue = history.find(h => h.correction);
      scene = {done:true, quote, cards, ok:!issue, tip:issue?.correction || ''};
    }
    function choose(index, line = '') {
      const choice = scene.choices?.[index];
      if (!choice) return;
      const {stage, quote} = scene;
      const {label, feedback, correction, next} = choice;
      if (feedback) history.push({stage, quote, label, feedback, correction, line:line.trim().slice(0, 200)});
      next();
    }
    function recover(quote, cause, resume) {
      ask('Recovery', quote, cause, 'Let’s have another go. I’ll follow your lead.', [
        move('Acknowledge it and start fresh', 'You invited them back into the trick.', resume),
        move('Insist everything went to plan', 'They stop playing along.', () => end('I’d rather leave it there.'),
          'Own the interruption. Offer a fresh start or a different trick.')
      ]);
    }

    function keyCard() {
      if (history.filter(h => h.correction).length > 1) return end('Let’s try this another day.');
      const cards = Array.from({length:10}, draw);
      const pick = roll(cards.length), depth = 3 + roll(5);
      const chosen = cards.splice(pick, 1)[0], key = cards.at(-1);
      const pack = [chosen, ...cards];
      const cut = pack.slice(depth).concat(pack.slice(0, depth));
      const spot = cut.indexOf(chosen);
      function opening() {
        ask('The choice', 'I’ll take number ' + (pick + 1) + '. Should I show you?',
          'You glimpse the bottom of the other nine. Remember the ' + cardName(key) + '.',
          'Show everyone except me, then place it face down on top.', [
            move('Have them return it face down on top', 'Their card and your key are at opposite ends of the packet.', interrupt),
            move('Let them slide it anywhere', 'You lost the position of their card.',
              () => recover('It’s buried. Can you find it?', 'The original bottom card can no longer lead you to their choice.', keyCard),
              'Ask for a face-down return on top before offering the cut.')
          ], [key, hidden]);
      }
      function interrupt() {
        ask('Interruption', reply('Can I shuffle these myself?', 'Just a quick cut, right?', 'I’d like to mix these to be sure.', 'Let me cut! I have a lucky number.'),
          name + ' reaches for the packet before you can cut.',
          'Go ahead and give them one complete cut.', [
            move('Offer a single complete cut', name + ' cuts off ' + depth + ' cards and completes the cut.', () => deal(0)),
            move('Hand over the packet for a shuffle', 'The shuffle broke the link between the two cards.',
              () => recover('All mixed up. Now what?', 'The key has lost its neighbour. Offer a new selection from the shuffled cards.', keyCard),
              'Offer a complete cut instead of a shuffle after the return.')
          ]);
      }
      function deal(n) {
        const good = n === spot;
        const feedback = good ? 'You stopped on your key and kept their card hidden.' :
          n < spot ? 'You stopped before the key turned up.' : 'You dealt their card face up.';
        const set = move('Set the next card aside', feedback,
          () => finish(n), good ? '' : 'Stop when you see the ' + cardName(key) + '. Keep the following card face down.');
        const more = move('Deal one', '', () => deal(n + 1));
        scene = {
          stage:'Deal', quote:'Are you looking for something?',
          situation: n ? 'You dealt the ' + cardName(cut[n-1]) + '. ' + (10 - n) + ' remaining.' : 'Deal face up. Decide when to stop.',
          choices: n < 9 ? [more, set] : [set], cards: n ? [hidden, cut[n-1]] : [hidden]
        };
      }
      function finish(n) {
        const report = () => end(n === spot ? 'That’s my card! How did you do that?' :
          'Mine was the ' + cardName(chosen) + '. You turned over the ' + cardName(cut[n]) + '.', [cut[n]]);
        ask('Reveal', 'Can I say what I picked now?', 'One card is on the table, face down.',
          'For the first time, tell everyone your card.', [
            move('Wait for the name, then turn it over', name + ' says “the ' + cardName(chosen) + '” before you turn it over.', report),
            move('Turn it over while they speak', 'The reveal competes with their answer.', report,
              'Let the spectator finish naming the card before you reveal it.')
          ], [hidden]);
      }
      opening();
    }

    function twentyOne() {
      let deck = Array.from({length:21}, draw);
      let chosen = deck[roll(21)], interruption = 1 + roll(2);
      function round(n) {
        const col = deck.indexOf(chosen) % 3;
        const piles = columns.map((_, c) => deck.filter((_, i) => i % 3 === c).reverse());
        const quote = n === 1 ? 'My card is in the ' + columns[col] + ' column.' :
          'This time it’s in the ' + columns[col] + ' column.';
        ask('Round ' + n + ' of 3', quote, 'Where will you put that column when you stack the piles?',
          'Just the column, please. Keep the card itself a secret.', ['On top', 'In the middle', 'On the bottom'].map((label, i) => {
            const order = piles.filter((_, index) => index !== col);
            order.splice(i, 0, piles[col]);
            return move(label, i === 1 ? 'Seven cards cover their column.' : 'Their pile is now at the edge of the packet.', () => {
              deck = order.flat();
              if (n === interruption) interrupt(n);
              else if (n === 3) reveal();
              else round(n + 1);
            }, i === 1 ? '' : 'Keep their column between the other two piles on every gather.');
          }), deck);
      }
      function interrupt(n) {
        ask('Interruption', reply('Can I switch to a different card?', 'Wait. I’ve forgotten which card I picked.', 'I spotted another card I like. Can I switch?', 'Oops. Was mine a six or a nine? I’ve forgotten.'),
          'You’ve already gathered ' + (n === 1 ? 'once' : 'twice') + '.',
          curious ? 'Stay with the same card for this one. We can try another after.' : 'Let’s start over. Choose one you’ll remember.', [
            move(curious ? 'Keep the original choice' : 'Restart with a fresh choice',
              curious ? 'They stick to the same card.' : 'A new choice gets three full rounds.', () => curious ? round(n+1) : restart()),
            move('Let them change cards mid-trick', 'The new choice has missed a gather.',
              () => recover('I picked a different one. Does it still work?', 'Three rounds must follow a single card.', restart),
              'Restart all three rounds if they switch cards or forget the original.')
          ]);
      }
      function restart() {
        // One interruption per session, even when an honest restart is required.
        interruption = 0;
        chosen = deck.filter(card => card !== chosen)[roll(20)];
        round(1);
      }
      function reveal() {
        ask('Reveal', 'Shall I name it?', 'Three gathers complete. Ask for the name and decide how many cards to pass.',
          'Say it out loud. Then turn the next card over yourself.', [10,11].map(n => {
            const found = deck[n] === chosen;
            return move('Pass ' + n + ', then turn one over', 'You revealed the ' + cardName(deck[n]) + '.', () =>
              end(found ? 'That’s it! It was there before I said a word.' : 'I chose the ' + cardName(chosen) + '. You found the ' + cardName(deck[n]) + '.', [deck[n]]),
              n === 10 ? '' : 'Pass ten cards. Turn the eleventh card over.');
          }));
      }
      round(1);
    }

    // The three handling lessons test different decisions before and after
    // a guest interrupts. A visible flash changes the conversation.
    function handling() {
      const first = draw(), second = draw(), count = 2 + roll(4);
      const side = roll(2) ? 'left' : 'right';
      const scripts = {
        t206: [
          ['Can you deal me ' + count + ' cards?', 'You pick up the deck. Where will you steady its far end?',
            'Sure. Count along with me.', 'Curl the index finger round the far edge', 'The packet stays level.',
            'Clamp the top with your thumb', 'A second card starts to move.', 'Let your index finger stop forward movement. Use a lighter thumb.'],
          [reply('Could I have one more?', 'Hang on, I lost count.', 'Actually, add one to that, please.', 'I was counting too. Now I’m lost!'), 'You have dealt ' + (count - 1) + ' cards. Two corners start sliding together.',
            'Let’s count them together.', 'Square the deck and ease your thumb', 'One card slides free.',
            'Push harder to finish the deal', 'Two cards slip out together.', 'Lower the side fingertips a little and let the top card glide.'],
          ['How many should I have?', 'They want to check the final deal.', 'Let’s spread your packet and check.',
            'Spread ' + (curious ? count + 1 : count) + ' cards', 'The count matches the final request.',
            'Spread ' + (curious ? count : count + 1) + ' cards', 'The count does not match their request.', 'Confirm a changed request aloud before you finish dealing.']
        ],
        t65: [
          ['Can you hold my place?', 'A packet settles into the dealing hand. Where do you catch the edge?',
            'Right there. Keep your eye on the front.', 'Use the pad of the little finger at the rear', 'The front stays square.',
            'Hook the whole fingertip underneath', 'The corner kicks up.', 'Catch the edge with soft flesh alone. Keep the fingertip outside.'],
          [reply('Can I watch from here?', 'Wait, I’m moving closer.', 'Can I see the side of the deck?', 'I’m sneaking a peek over here!'), name + ' leans to your ' + side + '. The rear edge is now in view.',
            'Here, you’ll see it better from the front.', 'Turn the front edge towards them', 'The near corner returns to cover.',
            'Raise the near edge towards them', 'They can see daylight between the packets.', 'Face the spectator with the short front edge. Check the side in a mirror.'],
          ['Can you show me the cut?', 'Your little finger is starting to tense.', 'Watch where the cards separate.',
            'Relax the finger and lift at the held point', 'The packet separates at the right spot.',
            'Squeeze to widen the gap first', 'A gap opens before you lift.', 'Keep the gap just large enough to find by touch.']
        ],
        t4: [
          ['Can I see the top one?', 'You are holding a break under the top two cards. Choose the turnover.',
            'Watch this card for me.', 'Turn both together by the short ends', 'The edges stay aligned.',
            'Drag the upper card sideways first', 'A second edge shows.', 'Keep the corners aligned and copy the motion of a single turnover.'],
          [reply('Can I take it?', 'Hold on, what card was that?', 'Can I check the edges?', 'Let me turn it back over!'), 'The ' + cardName(second) + ' faces up. They reach over as you speak.',
            'Remember the ' + cardName(second) + '. I’ll put it right here.', 'Show the face, then turn the pair back together', 'The original top card is back in place.',
            'Let them lift the face-up card', 'The card beneath faces the wrong way.', 'Let them see the face, turn both cards back as one and offer a single face-down card.'],
          ['Which card is mine?', 'The deck is face down again. Decide how to complete the change.',
            'You saw the ' + cardName(second) + '. Turn this one over.', 'Deal only the top card', 'They turn up the ' + cardName(first) + '.',
            'Deal the same pair together', 'Two cards land on the table.', 'The turnover shows the second card. Deal just the original top card.']
        ]
      };
      const script = scripts[id];
      function beat(n) {
        const [quote, situation, line, good, success, bad, problem, correction] = script[n];
        const finish = () => end(id === 't4' ? 'Wait, I saw the ' + cardName(second) + '!' :
          id === 't65' ? 'That looked like a normal cut.' : 'That’s exactly how many I wanted!', id === 't4' ? [first] : [hidden]);
        const proceed = n === 2 ? finish : () => beat(n + 1);
        const slip = () => n === 2 ? end(id === 't206' ? 'I think we lost count.' : 'I saw something there.') :
          recover(id === 't206' ? 'Did you mean to do that?' : 'I think I saw something.', problem,
            () => retry(n));
        ask(['Opening', 'Interruption', 'Finish'][n], quote, situation, line, [
          move(good, success, proceed),
          move(bad, problem, slip, correction)
        ], id === 't4' && n === 1 ? [second] : [hidden, hidden]);
      }
      function retry(n) {
        if (history.filter(h => h.correction).length > 1) return end('Let’s try again later.');
        beat(n);
      }
      beat(0);
    }

    function general() {
      const groups = new Set(tags.split(/\s+/));
      const display = groups.has('cardistry') || groups.has('ohs');
      const self = groups.has('self-worker');
      const opening = display ? ['What should I look at?', 'Frame both hands before you start', 'Watch the space between my hands.'] :
        self ? ['What do I do first?', 'Give one instruction and wait', 'I’ll give you one thing to do at a time.'] :
        groups.has('force') ? ['Do I choose when?', 'Explain the choice and wait for a reply', 'Take a moment. I’ll wait for you.'] :
        ['I’m sitting at the side. Is that okay?', 'Arrange a clear front view', 'Come round here for the best view.'];
      function begin() {
        ask('Opening', opening[0], 'You have their attention. Give them a clear role.', opening[2], [
          move(opening[1], 'They know where to focus.', interrupt),
          move('Talk through every move in advance', 'The spectator loses the thread.',
            () => recover('Sorry, what was I meant to do?', 'Give one short cue, then let them react.', interrupt),
            'Start with a single visible action or invitation.')
        ]);
      }
      function interrupt() {
        const hurry = !curious;
        ask('Interruption', reply('My friend missed the start. Can they join in?', 'Wait, my friend’s calling me.', 'My friend just got here. Can I fill them in?', 'Hold that thought! I see someone I know.'),
          display ? 'You’re between displays. Bring the cards safely to rest.' : 'A second person has come to the table.',
          hurry ? 'We can pause. Let me know when you’re ready.' : 'Tell your friend what they’ve missed so far.', [
            move(hurry ? 'Pause and let them come back' : 'Let them recap what they saw', 'They bring their attention back to the cards.', finish),
            move('Continue at twice the speed', 'The effect passes while they look away.',
              () => recover('Sorry, was that the ending?', 'You lost the room. Offer another short demonstration.', finish),
              'Pause when attention shifts. Wait for eye contact before the important moment.')
          ]);
      }
      function finish() {
        ask('Finish', 'Can you do it again?', 'The effect just landed. Give it room to breathe.',
          'I’ll leave you with that one.', [
            move('Pause and let them react', 'They talk about the effect in their own words.', () => end('I need to tell someone about this.')),
            move('Launch into a technical explanation', 'Their attention moves from the effect to the mechanics.',
              () => end('Oh, so that’s how it works.'), 'Let the last image settle before speaking again.')
          ]);
      }
      begin();
    }

    if (id === 't1') keyCard();
    else if (id === 't10') twentyOne();
    else if (['t4', 't65', 't206'].includes(id)) handling();
    else general();
    return {guest, name, manner, tint, history, choose, get scene() { return scene; }};
  }

  function mount(container, id, {title, record, manual, practise}) {
    const tags = document.getElementById(id)?.dataset.tags;
    const root = document.createElement('section');
    root.className = 'spectator';
    root.setAttribute('aria-label', 'Virtual spectator');
    root.innerHTML = `
      <div class="sp-scene">
        <div class="sp-guest"><span aria-hidden="true"></span><div><b></b><small></small></div></div>
        <blockquote tabindex="-1"></blockquote>
        <div class="sp-cards"></div>
      </div>
      <div class="sp-controls">
        <div class="sp-lesson"></div>
        <h2></h2>
        <div class="sp-turn"></div>
      </div>`;
    container.append(root);
    const find = selector => root.querySelector(selector);
    const prompt = find('blockquote'), table = find('.sp-cards'), turn = find('.sp-turn');
    const lesson = title || document.getElementById(id)?.querySelector('h3')?.textContent;
    let run;
    function node(parent, tag, text, cls = '') {
      const el = document.createElement(tag);
      el.textContent = text;
      el.className = cls;
      parent.append(el);
      return el;
    }
    function button(parent, text, click, cls = '') {
      const btn = node(parent, 'button', text, cls);
      btn.type = 'button';
      btn.setAttribute('aria-label', text);
      btn.onclick = click;
    }
    function begin() {
      run = session(id, tags, {previous:run?.guest});
      find('.sp-guest span').textContent = run.name[0];
      find('.sp-guest span').style.backgroundColor = run.tint;
      find('.sp-guest b').textContent = run.name;
      find('.sp-guest small').textContent = 'Virtual spectator · ' + run.manner;
      find('.sp-lesson').textContent = lesson;
      render();
    }
    function showCards(cards) {
      table.replaceChildren();
      table.classList.toggle('sp-grid', cards.length === 21);
      for (const n of cards) {
        const face = node(table, 'span', '');
        if (n == null) {
          face.className = 'sp-back';
          face.setAttribute('aria-hidden', 'true');
        } else {
          face.setAttribute('role', 'img');
          face.setAttribute('aria-label', cardName(n));
          face.innerHTML = window.SchoolCards.face(n % 10 + 1, Math.floor(n / 10));
        }
      }
    }
    function report(scene) {
      record('drill', scene.ok, scene.tip, {source:'simulator'});
      const clean = run.history.filter(h => !h.correction).length;
      node(turn, 'p', clean + ' of ' + run.history.length + ' decisions worked. ' +
        (scene.tip || 'Now try it with your deck, without prompts.'));
      const recap = node(turn, 'details', '', 'sp-review');
      node(recap, 'summary', 'Review your decisions and lines');
      for (const h of run.history) {
        const item = node(recap, 'div', '', 'sp-entry');
        node(item, 'b', h.stage + ' · ' + h.label);
        if (h.line) node(item, 'p', 'You said “' + h.line + '”');
        node(item, 'p', h.feedback);
        if (h.correction) node(item, 'p', h.correction, 'sp-coach');
      }
      const row = node(turn, 'div', '', 'sp-actions');
      button(row, 'New spectator', begin, 'sp-primary');
      button(row, 'Use a real deck', manual);
      if (!scene.ok) button(row, 'Practise the move', practise, 'sp-text');
      node(turn, 'small', 'This counts as a drill. Real performances are logged separately.');
    }
    function render() {
      const scene = run.scene;
      const moveFocus = root.contains(document.activeElement);
      prompt.textContent = '“' + scene.quote + '”';
      showCards(scene.cards);
      find('h2').textContent = scene.done ? (scene.ok ? 'You held the room.' : 'One thing to try.') : scene.stage;
      turn.replaceChildren();
      if (scene.done) report(scene);
      else {
        node(turn, 'p', scene.situation);
        let line;
        if (scene.example) {
          const label = node(turn, 'label', 'Say your line aloud or jot it down.');
          line = node(label, 'textarea', '');
          line.rows = 2;
          line.maxLength = 200;
          line.placeholder = 'What would you say to ' + run.name + '?';
          line.autocomplete = 'off';
          const example = node(turn, 'details', '', 'sp-example');
          node(example, 'summary', 'Try a line');
          node(example, 'p', '“' + scene.example + '”');
        }
        const options = node(turn, 'div', '', 'sp-choices');
        scene.choices.forEach((c, i) => button(options, c.label, () => {
          if (scene !== run.scene) return;
          run.choose(i, line?.value);
          render();
        }));
        const previous = run.history.at(-1);
        if (previous) node(turn, 'p', previous.feedback, 'sp-reaction');
        else node(turn, 'small', 'Your moves shape the scene. Your lines stay here for review. No microphone.');
        button(turn, 'Use a real deck', manual, 'sp-text');
      }
      if (moveFocus) {
        prompt.focus({preventScroll:true});
        if (root.getBoundingClientRect().top < 0) root.scrollIntoView({block:'start'});
      }
    }
    begin();
    return () => root.remove();
  }
  if (typeof window !== 'undefined') window.Spectator = {mount};
  if (typeof module !== 'undefined') module.exports = {session, cardName};
})();
