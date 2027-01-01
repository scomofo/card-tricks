/* Interactive table practice. The lesson reader owns navigation and persistence. */
(() => {
  'use strict';

  const suits = ['spades', 'hearts', 'clubs', 'diamonds'];
  const symbols = ['♠', '♥', '♣', '♦'];
  const positions = ['Left', 'Middle', 'Right'];

  function packet(size, random = Math.random) {
    const pool = Array.from({length:52}, (_, i) => i);
    return Array.from({length:size}, () => pool.splice(Math.floor(random() * pool.length), 1)[0]);
  }

  function name(card) {
    const rank = card % 13 + 1;
    return ({1:'ace', 11:'jack', 12:'queen', 13:'king'}[rank] || rank) + ' of ' + suits[Math.floor(card / 13)];
  }

  function index(card) {
    const rank = card % 13 + 1;
    return ({1:'A', 11:'J', 12:'Q', 13:'K'}[rank] || rank) + symbols[Math.floor(card / 13)];
  }

  function face(card) {
    return '<span role="img" aria-label="' + name(card) + '">' + artwork(card) + '</span>';
  }

  function artwork(card) {
    const rank = card % 13 + 1, suit = Math.floor(card / 13);
    if (rank <= 10) return window.SchoolCards.face(rank, suit);
    const color = suit % 2 ? '#b72832' : '#192326';
    const half = `
      <text x="12" y="21" font-weight="bold">${index(card)[0]}</text>
      <text x="12" y="38">${symbols[suit]}</text>
      <path d="M28 81V22L92 81Z" opacity=".09"/>
      <path d="M38 36L46 50L49 40L56 51L60 34L64 51L71 40L74 50L82 36L77 58H43Z" fill="#b88530"/>
      <path d="M44 61H76V64H44Z"/>
      <text x="60" y="80" font-size="16">${symbols[suit]}</text>`;
    return `<svg viewBox="0 0 120 168" fill="${color}" font-family="Georgia,serif" font-size="19" text-anchor="middle">
      <rect x="25" y="19" width="70" height="130" fill="none" stroke="${color}"/>
      ${half}<g transform="rotate(180 60 84)">${half}</g></svg>`;
  }

  // Top-first packets. Sliding the top row down the column, then turning it
  // face down, leaves row seven on top of each pile.
  function columns(cards) {
    return positions.map((_, c) => cards.filter((_, i) => i % 3 === c));
  }

  function gather(piles, bottomToTop) {
    return bottomToTop.flatMap(i => piles[i]).reverse();
  }

  function breakState(lift) {
    if (lift < 8) return 'lost';
    if (lift > 32) return 'open';
    return 'held';
  }

  function mount(container, id, {record, progress, perform, study}) {
    const root = document.createElement('section');
    root.className = 'sd-drill';
    root.innerHTML = `
      <div aria-live="polite" aria-atomic="true">
        <h2 tabindex="-1"></h2><p class="sd-prompt"></p>
      </div>
      <div class="sd-table" role="group" aria-label="Practice table"></div>
      <div class="sd-actions"></div>
      <p class="sd-feedback" role="status"></p>`;
    container.replaceChildren(root);
    const $ = selector => root.querySelector(selector);
    const heading = $('h2'), prompt = $('.sd-prompt'), table = $('.sd-table');
    const actions = $('.sd-actions'), feedback = $('.sd-feedback');
    const saved = progress();
    const gap = saved.gaps?.find(g => g.kind === 'drill' && !g.source);
    const state = gap?.state || [];

    function screen(title, instructions, scene, mode = '') {
      const refocus = root.contains(document.activeElement);
      heading.textContent = title;
      prompt.textContent = instructions;
      table.className = 'sd-table ' + mode;
      table.innerHTML = scene;
      actions.replaceChildren();
      feedback.textContent = '';
      if (refocus) heading.focus({preventScroll:true});
    }

    function button(label, click, style = '', host = actions) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = style;
      el.textContent = label;
      el.onclick = click;
      host.append(el);
      return el;
    }

    function retry(message, target) {
      record('drill', false, message, target);
      feedback.textContent = message;
    }

    // These are learner-reported physical repetitions. Passing a table
    // exercise never increments the real-deck streak.
    function reps() {
      const exercise = {
        t206: {
          goal:5, title:'Slide one card at a time.',
          cue:'Hold the deck in your ' + (rightHand ? 'right' : 'left') + ' palm. Lower your middle and ring fingertips a little. Push one card ' + (rightHand ? 'left' : 'right') + ', then square up.',
          clean:'One card moved', miss:'Several moved',
          fix:'Lighten your thumb until only the top card travels. Keep your other fingers soft.'
        },
        t65: {
          goal:5, title:'Keep the front edge closed.',
          cue:'Lift the top two inner corners. Catch a sliver with your left pinky pad. Square the front in a mirror, then lift at the break to check for two.',
          clean:'Two, no gap', miss:'The gap showed',
          fix:'Ease your little finger out until only its soft pad touches the edge. Check again at eye level.'
        },
        t4: {
          goal:20, title:'Match your single turnover.',
          cue:'In a mirror, turn one card over and back. Now turn two as one and back. Count a pair only if the grip, speed and outline match.',
          clean:'They matched', miss:'I saw a split',
          fix:'Hold both short ends evenly. Turn like a page and watch the far corners stay together.'
        }
      }[id];
      const {goal} = exercise;
      screen(exercise.title, exercise.cue, `
        <div class="sd-score">
          <span class="sd-note">With your own deck</span>
          <div><strong></strong><span class="sd-goal"> / ${goal}</span></div>
          <span>Clean reps in a row</span>
          <div class="sd-marks" aria-hidden="true">${'<i></i>'.repeat(goal)}</div>
        </div>`);
      function score() {
        const n = progress().streak || 0;
        $('.sd-score strong').textContent = n;
        $('.sd-goal').hidden = n > goal;
        [...$('.sd-marks').children].forEach((mark, i) => mark.classList.toggle('sd-done', i < n));
        return n;
      }
      function rate(ok, reason) {
        record('rep', ok, reason);
        const n = score();
        feedback.textContent = !ok ? reason + ' Start again at zero.' :
          n >= goal ? `${n} clean reps in a row. Try a full run without prompts.` :
          `${n} of ${goal} in a row. Reset your grip and go again.`;
      }
      score();
      button(exercise.clean, () => rate(true, exercise.clean));
      button(exercise.miss, () => rate(false, exercise.fix), 'sd-alt');
      const other = {
        t206:['It stuck', 'Lower your middle and ring fingertips just below the top card.'],
        t65:['I lost the break', 'Catch the inner corner as the pair settles. Leave the smallest gap you can still feel.'],
        t4:['I hesitated', 'Slow down the single turnover first. Match that pace with the pair.']
      }[id];
      button(other[0], () => rate(false, other[1]), 'sd-alt');
      button('Perform', perform, 'sd-link');
      if (saved.retry === 'rep') button('Try the table', start, 'sd-link');
    }

    function passed(detail, again, target) {
      record('drill', true, detail, target);
      button('Practise with a deck', reps);
      button('Try again', () => again(), 'sd-alt');
      button('Perform', perform, 'sd-link');
    }

    let rightHand = id === 't206' && state[0] === 1;
    function grip(from = 1) {
      const direction = rightHand ? 'left' : 'right';
      const other = rightHand ? 'right' : 'left';
      const hand = rightHand ? 'Right' : 'Left';
      const contacts = [
        ['Index', 'Far short edge', 'Choose the edge that stops the deck sliding away from you.', 'The index curls over the far short edge.'],
        ['Middle & ring', direction + ' long edge', 'Where do these fingers steady the pack as the top card slides ' + direction + '?', 'Rest both fingertips along the ' + direction + ' long edge.'],
        ['Pinky', 'Near ' + direction + ' corner', 'Find the corner that stops the deck sliding back toward your wrist.', 'Rest the little finger at the near ' + direction + ' corner.'],
        ['Thumb', other + ' long edge', 'Choose the edge where you begin the push to the ' + direction + '.', 'Rest the thumb along the ' + other + ' edge.']
      ];
      screen('Place your index finger.', '', '<div class="sd-grip"><div class="sd-stack"></div></div>');
      const pack = $('.sd-grip');
      pack.classList.toggle('sd-right', rightHand);
      button('Hold in ' + direction + ' hand', () => {
        rightHand = !rightHand;
        grip();
      }, 'sd-alt');
      const card = button('', pushed, 'sd-back sd-slide', pack);
      card.setAttribute('aria-label', 'Push the top card to the ' + direction);
      card.disabled = true;
      let step = 0, wrongWay = false;
      const target = () => ({step:step + 1, state:[+rightHand],
        passed:[1,2,3,4].filter(n => n >= from && n <= step)});

      function cue() {
        const task = contacts[step][2];
        const what = ['index finger', 'middle and ring fingers', 'pinky', 'thumb'][step];
        heading.textContent = 'Place your ' + what + '.';
        prompt.textContent = task;
        feedback.textContent = hand + ' hand · ' + (step + 1) + ' of 4 · Select a marked spot.';
      }

      function pushed(event) {
        if (card.disabled) return;
        if (wrongWay && event?.detail) return retry('Push to the ' + direction + ' with your ' + other + ' thumb.', target());
        card.disabled = true;
        card.style.transform = '';
        pack.classList.add('sd-pushed');
        window.SchoolEffects?.cue('deal', card);
        heading.textContent = 'One card slides free.';
        prompt.textContent = 'The other 51 stay square. If two cards move together, ease your thumb pressure.';
        heading.focus({preventScroll:true});
        actions.replaceChildren();
        passed('Placed the fingers and released one card.', grip, target());
      }

      function pushOff() {
        pack.classList.add('sd-ready');
        nodes.forEach(node => { node.disabled = true; });
        heading.textContent = 'Push off one card.';
        prompt.textContent = 'Use a light touch. Swipe the top card to the ' + direction + ' or tap it once.';
        heading.focus({preventScroll:true});
        card.disabled = false;
        card.onpointerdown = event => {
          if (!event.isPrimary || event.button !== 0) return;
          card.setPointerCapture(event.pointerId);
          const start = event.clientX, width = card.offsetWidth;
          wrongWay = false;
          card.onpointermove = move => {
            const delta = (move.clientX - start) / width * (rightHand ? -1 : 1);
            wrongWay = delta < -.08;
            const distance = Math.min(.44, Math.max(0, delta));
            card.style.transform = 'translateX(' + distance * 100 + '%)';
          };
          card.onlostpointercapture = () => {
            card.onpointermove = null;
            card.style.transform = '';
          };
        };
      }

      function placeFinger(i) {
        const [finger, edge] = contacts[i];
        const el = nodes[i];
        el.disabled = true;
        el.classList.add('sd-set');
        el.innerHTML = '<span>' + finger + '</span>';
        el.setAttribute('aria-label', edge + ', ' + finger);
        feedback.textContent = '';
        if (++step < contacts.length) cue();
        else {
          heading.textContent = 'Clear the top edge.';
          prompt.textContent = 'Tap the fingers you would lower to let the top card slide to the ' + direction + '.';
          nodes.forEach(node => { node.disabled = false; });
        }
      }
      const nodes = contacts.map(([finger, edge], i) => {
        const el = button('', () => {
          if (step === contacts.length) {
            if (i !== 1) return retry('Keep support at both ends. Lower just the middle and ring fingertips.', target());
            feedback.textContent = '';
            pushOff();
            return;
          }
          if (i !== step) return retry(edge + ' is for your ' + finger.toLowerCase() + '. ' + contacts[step][3], target());
          placeFinger(i);
          heading.focus({preventScroll:true});
        }, 'sd-point sd-at-' + i, pack);
        el.setAttribute('aria-label', edge);
        return el;
      });
      cue();
      for (let i = 0; i < from - 1; i++) placeFinger(i);
    }

    function pinky(initial = 0) {
      screen('Find the smallest break.', 'Adjust the lift at the rear until you can catch the edge. Keep the front closed.', `
        <div class="sd-profiles" aria-hidden="true">
          <div><b>Side view</b><div class="sd-edge sd-rear"><i></i><span></span></div>
            <span class="sd-note">Front</span><span class="sd-note">Pinky pad</span></div>
          <div><b>Audience view</b><div class="sd-edge sd-front"><i></i></div>
            <span class="sd-note"></span></div>
        </div>`, 'sd-cutaway');
      let lift = 0;
      const control = slider('Lift at the rear', 'Flat', 'High', initial, value => {
        lift = value;
        const state = breakState(lift);
        table.style.setProperty('--rise', Math.min(6.5, value * .16) + 'deg');
        table.style.setProperty('--gap', (state === 'open' ? 5 + value * .1 : 0) + 'px');
        const status = state === 'lost' ? 'No hold' : state === 'held' ? 'Square front' : 'Visible gap';
        $('.sd-profiles div:last-child .sd-note').textContent = status;
        return state === 'lost' ? 'The break slips away.' : state === 'held' ? 'A small rear gap. Front closed.' : 'A gap shows at the front.';
      });
      drag($('.sd-rear'), control, true);
      button('Check my break', () => {
        const state = breakState(lift);
        if (state !== 'held') {
          retry(state === 'lost' ? 'The break slipped away. Raise the rear edge a little so the pinky pad can catch it.' :
            'The gap shows from the front. Ease the pull until only the back edge opens.',
            {step:state === 'lost' ? 2 : 3, state:[lift]});
          control.focus({preventScroll:true});
          return;
        }
        heading.textContent = 'Hidden from the front.';
        prompt.textContent = 'The soft pad holds the back corner. Rehearse it in a mirror with the deck level.';
        heading.focus({preventScroll:true});
        actions.replaceChildren();
        passed('Held a break without opening the front.', pinky, {step:3, passed:[2]});
      });
      feedback.textContent = 'Side and front views show the same deck. Gaps are enlarged for practice.';
    }

    function slider(label, low, high, start, update) {
      const wrap = document.createElement('label');
      wrap.className = 'sd-adjust';
      wrap.innerHTML = `<strong>${label}</strong><span>${low}</span>
        <input aria-label="${label}" type="range" min="0" max="100" value="${start}"><span>${high}</span>`;
      actions.append(wrap);
      const input = wrap.querySelector('input');
      input.oninput = () => {
        input.setAttribute('aria-valuetext', update(input.valueAsNumber));
        feedback.textContent = '';
      };
      input.oninput();
      return input;
    }

    // Dragging a diagram and moving its native slider use the same model.
    function drag(surface, control, vertical = false) {
      surface.onpointerdown = event => {
        if (!event.isPrimary || event.button !== 0 || !control.isConnected) return;
        surface.setPointerCapture(event.pointerId);
        const initial = control.valueAsNumber;
        const scale = vertical ? 1 : 100 / surface.offsetWidth;
        surface.onpointermove = move => {
          const delta = vertical ? event.clientY - move.clientY : move.clientX - event.clientX;
          control.valueAsNumber = Math.round(initial + scale * delta);
          control.oninput();
        };
        surface.onlostpointercapture = () => { surface.onpointermove = null; };
      };
    }

    function doubleLift(pair = [2 * 13 + 6, 3 * 13 + 12], from = 1) {
      const [top, second] = pair;
      const deal = index(top), show = index(second);
      const card = (label, content = '', cls = '') => `
        <div class="sd-place"><div class="sd-face ${cls}">${content}</div>
          <span class="sd-note">${label}</span></div>`;
      const pairScene = `<div class="sd-pair">
        ${card('Top card', face(top))}${card('Second card', face(second))}</div>`;
      const audience = `<div class="sd-pair">
        ${card('The deck', '', 'sd-stack')}${card('They see', face(second), 'sd-turn')}</div>`;
      const target = step => ({step, state:pair, passed:[1,3,5].filter(n => n >= from && n < step)});
      function miss(title, message, scene, step) {
        screen(title, message, scene);
        record('drill', false, message, target(step));
        button('Try the pair again', () => doubleLift(pair, step));
        button('Study the turnover', study, 'sd-link');
      }
      function lift() {
        screen('Square the corners.', 'Slide the top card until the pair has one clean outline. Then turn them over as one.', `
          <div class="sd-align">
            <div class="sd-back"></div><div class="sd-back sd-moving"></div>
            <span class="sd-note"></span>
          </div>`);
        let aligned;
        const control = slider('Slide the top card', 'Left', 'Right', 12, value => {
          aligned = Math.abs(value - 50) <= 4;
          const delta = aligned ? 0 : value - 50;
          $('.sd-moving').style.transform = 'translateX(' + delta + '%) rotate(' + delta * .12 + 'deg)';
          const message = aligned ? 'One outline' : 'Top card too far ' + (delta < 0 ? 'left' : 'right');
          $('.sd-align .sd-note').textContent = message;
          return message;
        });
        drag($('.sd-moving'), control);
        button('Turn the pair over', () => {
          if (!aligned) {
            retry('A corner is showing. Keep an even grip at both short ends and align the two outlines.', target(3));
            control.focus({preventScroll:true});
            return;
          }
          turnBack();
        });
      }
      function turnBack() {
        screen('They see the ' + show + '.', 'Return the cards face down. Leave the ' + deal + ' on top again.', audience);
        window.SchoolEffects?.cue('reveal', $('.sd-turn'));
        button('Turn both back', restore, 'sd-alt');
        button('Turn one back', () => miss('The pair split.', 'Turning just the visible card leaves the other face up. Turn both back like a single page.', pairScene, 5), 'sd-alt');
      }
      function restore() {
        screen('Deal the original top card.', 'Both cards are face down again. Leave the card they remember on the deck.', `
          <div class="sd-pair">${card('The deck', '', 'sd-stack')}${card('Table', '', 'sd-space')}</div>`);
        button('Deal one', () => {
          screen('You dealt the ' + deal + '.', 'The ' + show + ' stayed behind. Turn up both cards to check this order when you practise.', `
            <div class="sd-pair">${card('Still on deck', face(second), 'sd-turn')}${card('On the table', face(top), 'sd-turn')}</div>`);
          window.SchoolEffects?.cue('reveal', $('.sd-place:last-child .sd-turn'));
          passed('Showed ' + show + ' and dealt ' + deal + '.', () => doubleLift(packet(2)), target(6));
        }, 'sd-alt');
        button('Deal both', () => miss('Both cards left.', 'You only need the original top card. Keep the second card on the deck.', pairScene, 6), 'sd-alt');
      }
      if (from === 3) return lift();
      if (from === 5) return turnBack();
      if (from === 6) return restore();
      screen('Show the ' + show + '. Deal the ' + deal + '.', 'Study the top two cards in order. With the deck face down, how many will you lift?', pairScene);
      button('Lift one', () => miss('You showed the ' + deal + '.', 'That was the original top card. Take a break under two so the second face covers the first.', `
        <div class="sd-pair">${card('The deck', '', 'sd-stack')}${card('They see', face(top), 'sd-turn')}</div>`, 1), 'sd-alt');
      button('Lift two', lift, 'sd-alt');
    }

    function twentyOne(restore = false) {
      const initial = restore ? state.slice(0, 21) : packet(21);
      const rounds = [{cards:initial, candidates:initial, trace:[]}];
      let reminder = '';
      const target = (step, trace = rounds.at(-1).trace) => ({
        step, state:initial.concat(trace),
        passed:[1,2,5].filter(n => (!restore || n >= gap.step) && n < step)
      });

      function back() {
        if (rounds.length > 1) rounds.pop();
        deal();
      }

      function deal() {
        const {cards, candidates} = rounds.at(-1);
        const piles = columns(cards);
        const round = rounds.length;
        screen(round === 1 ? 'Think of one card.' : 'Which column now?',
          round === 1 ? 'Remember its rank and suit. Select its column without telling me the card.' :
            reminder || 'Find the same card and select its new column.', `
          <div class="sd-round">Round ${round} of 3</div>
          <div class="sd-columns"></div>
          <div class="sd-note">${round === 1 ? 'Left to right, seven rows' :
            round === 2 ? 'First gather · positions 8–14' : 'Second gather · positions 10–12'}</div>`, 'sd-deal');
        piles.forEach((pile, c) => {
          const el = button('', () => {
            const left = pile.filter(card => candidates.includes(card));
            if (!left.length) {
              retry('None of the cards from both earlier choices are here. Check your card or undo the last gather.', target(5));
              return;
            }
            if (round === 1) return stack(piles, c);
            const others = [0, 1, 2].filter(i => i !== c);
            collect(piles, [others[0], c, others[1]], left);
          }, 'sd-column', $('.sd-columns'));
          el.setAttribute('aria-label', positions[c] + ' column, ' + pile.map(name).join(', '));
          el.innerHTML = pile.map((card, row) => `
            <span aria-hidden="true" class="sd-face" style="--n:${3 * row + c}">
              <b class="${Math.floor(card / 13) % 2 ? 'sd-red' : ''}">${index(card)}</b>
              ${row === 6 ? face(card) : ''}
            </span>`).join('') + '<span>' + positions[c] + '</span>';
        });
        if (round > 1) button('Undo last gather', back, 'sd-link');
        button('New cards', () => twentyOne(), 'sd-link');
        if (round === 2) feedback.textContent = 'I’ll gather the next two rounds for you, keeping your column in the middle.';
      }

      function collect(piles, order, candidates) {
        rounds.push({cards:gather(piles, order), candidates, trace:rounds.at(-1).trace.concat(order)});
        window.SchoolEffects?.cue('shuffle');
        if (rounds.length === 4) count();
        else deal();
      }

      function stack(piles, chosen) {
        const order = [];
        const named = positions[chosen].toLowerCase();
        screen('Stack the three piles.', (reminder || 'Your card is in the ' + named + ' pile.') + ' Pick a pile to go on the bottom.', `
          <div class="sd-piles"></div>
          <div class="sd-note">Build from the bottom up</div>`, 'sd-gather');
        const buttons = piles.map((_, i) => {
          const el = button('', () => {
            if ((order.length === 1) !== (i === chosen)) {
              retry(order.length === 0 ? 'Keep your pile for the middle. Start with either of the other piles.' :
                'Put your pile on the first one. The last pile will cover it.', target(2, [chosen]));
              return;
            }
            order.push(i);
            feedback.textContent = '';
            el.disabled = true;
            el.lastElementChild.textContent = ['Bottom', 'Middle', 'Top'][order.length - 1];
            if (order.length === 3) return collect(piles, order, piles[chosen]);
            prompt.textContent = order.length === 1 ? 'Pick the next pile. It will sit between the other two.' :
              'Finish the stack with the last pile. Seven cards will sit above your chosen pile.';
            buttons.find(b => !b.disabled).focus({preventScroll:true});
          }, 'sd-pile', $('.sd-piles'));
          el.setAttribute('aria-label', positions[i] + ' pile' + (i === chosen ? ', your column' : ''));
          el.innerHTML = `<span>${i === chosen ? 'Your pile' : positions[i]}</span>
            <span class="sd-stack"></span><span></span>`;
          return el;
        });
        button('Change column', () => { reminder = ''; deal(); }, 'sd-link');
      }

      function count() {
        const {cards} = rounds.at(-1);
        let dealt = 0;
        screen('Stop before their card.', (reminder || 'All three gathers are done.') + ' Deal face down until you’re ready to reveal the next card.', `
          <div class="sd-pair">
            <div class="sd-place"><div class="sd-face sd-space"></div><span class="sd-note">0 dealt</span></div>
            <div class="sd-place"><div class="sd-stack"></div><span class="sd-note">21 left</span></div>
          </div>`);
        const pile = $('.sd-space'), labels = table.querySelectorAll('.sd-note');
        const one = button('Deal one', () => {
          dealt++;
          const next = document.createElement('span');
          next.className = 'sd-back sd-toss';
          next.style.rotate = (dealt % 3 - 1) * 4 + 'deg';
          pile.append(next);
          window.SchoolEffects?.cue('deal', next);
          labels[0].textContent = dealt + ' dealt';
          labels[1].textContent = 21 - dealt + ' left';
          if (dealt === 20) {
            one.disabled = true;
            flip.focus({preventScroll:true});
          }
        });
        $('.sd-pair').setAttribute('aria-live','polite');
        const flip = button('Reveal next', () => {
          if (dealt !== 10) {
            const message = 'Seven cards above the chosen pile plus three inside it make ten. Deal those ten, then turn up the next card.';
            screen(dealt < 10 ? 'A little early.' : 'You passed it.', message, `
              <div class="sd-pair">
                <div class="sd-place"><div class="sd-face">${face(cards[dealt])}</div><span class="sd-note">You turned #${dealt + 1}</span></div>
                <div class="sd-place"><div class="sd-stack"></div><span class="sd-note">Look for #11</span></div>
              </div>`);
            record('drill', false, message, target(7));
            button('Retry the count', count);
            button('New cards', () => twentyOne(), 'sd-alt');
            return;
          }
          const card = cards[10];
          screen('The ' + name(card) + '.', 'Ten cards on either side. Is the eleventh card the one you remembered?', `
            <div class="sd-found"><div class="sd-stack"></div>
              <div class="sd-face sd-turn">${face(card)}</div><div class="sd-stack"></div></div>
            <div class="sd-note">Card 11 of 21</div>`, 'sd-gather');
          window.SchoolEffects?.cue('reveal', $('.sd-found .sd-turn'));
          function result(ok) {
            const detail = ok ? 'Found the eleventh card.' : 'Track the same rank and suit in each round. Put its column in the middle each time.';
            record('drill', ok, detail, ok ? target(7) : target(1, []));
            actions.replaceChildren();
            heading.textContent = ok ? 'Right in the middle.' : 'Trace the columns again.';
            prompt.textContent = ok ? 'Their card reached row four on the third deal. Seven above the pile plus three inside it put the card eleventh.' : detail;
            heading.focus({preventScroll:true});
            if (ok) button('Perform', perform);
            else button('Replay this deal', () => { rounds.length = 1; reminder = ''; restore = false; deal(); });
            button('New cards', () => twentyOne(), 'sd-alt');
          }
          button('That’s my card', () => result(true));
          button('Different card', () => result(false), 'sd-alt');
        }, 'sd-alt');
        button('Undo last gather', back, 'sd-link');
      }
      // Rebuild every earlier gather so Undo still works after a refresh.
      // The app only knows the chosen column until round three. On a return,
      // name one possible card from that column as a fresh memory cue.
      if (restore && gap.step === 2 && state[21] < 3) {
        const piles = columns(initial), chosen = state[21];
        reminder = 'Remember the ' + name(piles[chosen][0]) + ' in the ' + positions[chosen].toLowerCase() + ' pile.';
        return stack(piles, chosen);
      }
      if (restore && (gap.step === 5 || gap.step === 7)) {
        const end = gap.step === 7 ? 30 : 27;
        for (let offset = 21; offset < end; offset += 3) {
          const order = state.slice(offset, offset + 3);
          if (![0,1,2].every(n => order.includes(n))) return twentyOne();
          const prev = rounds.at(-1), piles = columns(prev.cards);
          const candidates = piles[order[1]].filter(c => prev.candidates.includes(c));
          if (!candidates.length) return twentyOne();
          rounds.push({cards:gather(piles, order), candidates, trace:prev.trace.concat(order)});
        }
        reminder = 'Your card is the ' + name(rounds.at(-1).candidates[0]) + '.';
        if (gap.step === 7) return count();
      }
      deal();
    }

    function start() {
      const validCards = size => {
        const cards = state.slice(0,size);
        return new Set(cards).size === size && cards.every(c => c >= 0 && c < 52 && Number.isInteger(c));
      };
      if (id === 't206') grip(gap?.step >= 1 && gap.step <= 5 ? gap.step : 1);
      if (id === 't65') pinky(state[0]);
      if (id === 't4') doubleLift(validCards(2) ? state.slice(0,2) : undefined, gap?.step);
      if (id === 't10') twentyOne(validCards(21));
    }
    if (saved.retry === 'rep' && id !== 't10') {
      reps();
      feedback.textContent = saved.mistake;
    } else start();
    return () => root.remove();
  }

  if (typeof window !== 'undefined') window.SchoolDrills = {mount};
  if (typeof module !== 'undefined') module.exports = {packet, columns, gather, breakState, mount};
})();
