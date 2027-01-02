'use strict';
const SchoolCards = (() => {
  const shapes = [
    'M0 -10 C-3 -5 -10 -2 -10 3 A5.7 5.7 0 0 0 -1 7 L-4 11 H4 L1 7 A5.7 5.7 0 0 0 10 3 C10 -2 3 -5 0 -10Z',
    'M0 10 C-2 7 -10 1 -10 -4 C-10 -11 -3 -12 0 -6 C3 -12 10 -11 10 -4 C10 1 2 7 0 10Z',
    'M-1 0 A5.5 5.5 0 1 1 1 0 A5.4 5.4 0 1 1 1 7 L4 11 H-4 L-1 7 A5.4 5.4 0 1 1 -1 0Z',
    'M0 -11L8 0L0 11L-8 0Z'
  ];
  function face(rank, suit) {
    const pip = (x, y, k = 1) =>
      '<path d="' +
      shapes[suit] +
      '" transform="translate(' +
      x +
      ' ' +
      y +
      ') scale(' +
      k +
      ') rotate(' +
      (y > 84 ? 180 : 0) +
      ')"/>';
    const side =
      '<text x="12" y="21" text-anchor="middle" font-family="Georgia,serif" font-size="19" font-weight="bold">' +
      (rank === 1 ? 'A' : rank) +
      '</text>' +
      pip(12, 32, 0.58);
    let body = '';
    if (rank === 1) body = pip(60, 84, 2.5);
    else {
      for (const x of rank < 4 ? [60] : [38, 82]) {
        const ys = rank < 6 ? [33, 135] : rank < 9 ? [33, 84, 135] : [31, 66, 102, 137];
        for (const y of ys) body += pip(x, y, 1.13);
      }
      if ([3, 5, 9].includes(rank)) body += pip(60, 84, 1.13);
      if ([7, 8, 10].includes(rank)) body += pip(60, rank === 10 ? 48 : 58, 1.13);
      if ([8, 10].includes(rank)) body += pip(60, rank === 10 ? 120 : 110, 1.13);
    }
    return (
      '<svg viewBox="0 0 120 168" fill="' +
      (suit % 2 ? '#b72832' : '#192326') +
      '">' +
      side +
      body +
      '<g transform="rotate(180 60 84)">' +
      side +
      '</g></svg>'
    );
  }

  // Packet order is top first. The key is the last of the nine unchosen
  // cards. Any single complete cut puts it directly before the selection.
  function cutPacket(pack, chosen, depth) {
    const rest = pack.filter((card) => card !== chosen);
    const returned = [chosen, ...rest];
    return { key: rest.at(-1), cut: returned.slice(depth).concat(returned.slice(0, depth)) };
  }
  return { face, cutPacket };
})();
if (typeof module !== 'undefined') module.exports = SchoolCards;
if (typeof window !== 'undefined') window.SchoolCards = SchoolCards;

// Preserve the chosen packet for the explanation, then deal a new one for practice.
if (typeof window !== 'undefined')
  window.KeyCard = {
    mount(container, { record, progress, study, perform, phase }, startInPractice) {
      const root = document.createElement('div');
      root.className = 'key-table';
      root.innerHTML = `
<div aria-live="polite" aria-atomic="true"><h2 tabindex="-1"></h2><p id="kc-sub"></p></div>
<div id="kc-mat" role="group" aria-label="Card table">
<div class="emblem" aria-hidden="true"><svg viewBox="0 0 90 20" fill="currentColor"><path d="M9 1C4 7 1 7 1 12Q1 19 8 15L6 19H12L10 15Q17 19 17 12C17 7 14 7 9 1ZM33 19Q19 5 27 2Q30 1 33 5Q36 1 39 2Q47 5 33 19ZM57 0L64 10L57 20L50 10Z"/><circle cx="81" cy="5.5" r="4.5"/><circle cx="76.5" cy="12" r="4.5"/><circle cx="85.5" cy="12" r="4.5"/><path d="M81 8L77 19H85Z"/></svg></div>
<div id="kc-cards"></div><div id="kc-labels" aria-hidden="true"></div>
</div>
<div id="kc-actions"></div><p id="kc-hint"></p>
`;
      container.append(root);
      const $ = (selector) => root.querySelector(selector);
      const { face } = SchoolCards;

      const mat = $('#kc-mat'),
        cards = $('#kc-cards'),
        labels = $('#kc-labels'),
        actions = $('#kc-actions');
      const narrow = matchMedia('(max-width:560px)'),
        still = matchMedia('(prefers-reduced-motion:reduce)');
      const arrow =
        '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12H21M14 5L21 12L14 19"/></svg>';
      let pack = [],
        cut = [],
        chosen,
        key,
        dealt,
        stage,
        step,
        run = 0,
        fanFn,
        spectator = true;
      const suits = ['spades', 'hearts', 'clubs', 'diamonds'];
      function fresh(order) {
        run++;
        cards.replaceChildren();
        labels.replaceChildren();
        let pool = Array.from({ length: 40 }, (_, i) => i);
        pack = Array.from({ length: 10 }, (_, i) => {
          const n = order ? order[i] : pool.splice(Math.floor(Math.random() * pool.length), 1)[0],
            rank = (n % 10) + 1,
            suit = Math.floor(n / 10);
          const el = document.createElement('button');
          el.className = 'card';
          el.innerHTML =
            '<span class="pivot" aria-hidden="true"><span class="kc-flip"><span class="back"></span><span class="front">' +
            face(rank, suit) +
            '</span></span></span>';
          cards.append(el);
          return { el, n, name: (rank === 1 ? 'ace' : rank) + ' of ' + suits[suit] };
        });
      }
      function place(c, x, y, w, z = 1, up = false, angle = 0, press = null, label = '') {
        const el = c.el;
        el.className = 'card' + (up ? ' up' : '') + (press ? ' active' : '');
        el.style.cssText =
          'left:' + x + '%;top:' + y + '%;width:min(' + w + 'cqw,39cqh);z-index:' + z + ';--tilt:' + angle + 'deg';
        el.disabled = !press;
        el.onclick = press;
        if (press) {
          el.removeAttribute('aria-hidden');
          el.setAttribute('aria-label', label);
        } else {
          el.setAttribute('aria-hidden', 'true');
          el.removeAttribute('aria-label');
        }
      }
      function stack(list, x, y, w, base = 0) {
        list.forEach((c, i) => place(c, x + 0.035 * i, y + 0.19 * i, w, base + list.length - i));
      }
      function note(x, y, s, little = false) {
        const tag = document.createElement('div');
        tag.className = 'note' + (little ? ' small' : '');
        tag.style.left = x + '%';
        tag.style.top = y + '%';
        tag.textContent = s;
        labels.append(tag);
      }
      function cue(s) {
        const tag = document.createElement('div');
        tag.className = 'cue';
        tag.textContent = s;
        labels.append(tag);
      }
      function show(number, id, title, sub, hint = '') {
        stage = number;
        step = id;
        fanFn = null;
        mat.classList.toggle('spread', id === 'fan');
        $('#kc-sub').style.minHeight = id === 'deal' ? '2.98em' : '';
        labels.replaceChildren();
        actions.replaceChildren();
        $('h2').textContent = title;
        $('#kc-sub').textContent = sub;
        $('#kc-hint').textContent = hint;
        phase(['watch', 'learn', 'practise'][stage]);
        if (id !== 'fan') $('h2').focus({ preventScroll: true });
      }
      function act(label, fn, style = 'primary', next = false) {
        const btn = document.createElement('button');
        btn.className = style;
        btn.textContent = label;
        if (next) btn.insertAdjacentHTML('beforeend', arrow);
        btn.onclick = fn;
        actions.append(btn);
        return btn;
      }
      function fan(canPick = false) {
        fanFn = () =>
          pack.forEach((c, i) => {
            const sm = narrow.matches,
              n = sm ? (i % 5) - 2 : i - 4.5;
            place(
              c,
              50 + n * (sm ? 16 : 7.65),
              sm ? (i < 5 ? 31 : 65) + n * n * 0.99 : 46 + n * n * 0.64,
              sm ? 20 : 14.4,
              i + 1,
              false,
              n * (sm ? 5.2 : 5.6),
              canPick ? () => pick(c) : null,
              'Choose card ' + (i + 1) + ' of 10'
            );
          });
        fanFn();
      }
      function resize() {
        fanFn?.();
      }
      narrow.addEventListener('change', resize);
      function prepare(c, depth = 3 + Math.floor(Math.random() * 5)) {
        chosen = c;
        const packet = SchoolCards.cutPacket(pack, c, depth);
        key = packet.key;
        cut = packet.cut;
        dealt = 0;
      }
      function start() {
        fresh();
        spectator = true;
        show(0, 'fan', 'Pick a card.', 'Choose any of these ten. I’ll find yours after a single cut.');
        fan(true);
        window.SchoolEffects?.fan(cards);
        cue('Your choice');
        act('Go straight to practice', practice, 'quiet', true);
      }
      function pair(x, y, first, second, open1, open2) {
        stack(
          pack.filter((c) => c !== first && c !== second),
          x - 4,
          49,
          22
        );
        place(first, x + 3, 49, 22, 20, open1, 5);
        place(second, y, 49, 22, 21, open2, -4);
      }
      function pick(c) {
        prepare(c);
        show(0, 'pick', 'Remember your card.', 'You picked the ' + chosen.name + '. Keep it in mind.');
        stack(
          pack.filter((x) => x !== chosen),
          31,
          49,
          23
        );
        place(chosen, 69, 49, 24, 20, true, 5);
        window.SchoolEffects?.cue('deal', chosen.el);
        note(31, 84, 'The packet');
        note(69, 84, 'Your card');
        act('Return it & cut', () => makeCut(false), 'primary', true);
      }
      function pause(ms) {
        return new Promise((resolve) => setTimeout(resolve, still.matches ? Math.min(95, ms) : ms));
      }
      async function makeCut(practising) {
        const now = ++run,
          phase = practising ? 2 : 0;
        show(
          phase,
          'cut',
          'One complete cut.',
          practising
            ? 'Their card goes on top. Move the top packet to the table, then put the rest on it.'
            : 'Your card goes face down on top. Watch the two packets change places.'
        );
        const split = cut.indexOf(chosen),
          a = cut.slice(split),
          b = cut.slice(0, split);
        stack([...a, ...b], 50, 49, 22);
        window.SchoolEffects?.cue('shuffle');
        await pause(640);
        if (now !== run) return;
        stack(a, 30, 49, 22, 15);
        stack(b, 70, 49, 22);
        note(30, 84, 'Top packet');
        note(70, 84, 'Bottom packet');
        await pause(1000);
        if (now !== run) return;
        labels.replaceChildren();
        stack(cut, 50, 49, 22);
        await pause(620);
        if (now !== run) return;
        if (practising) return dealBoard();
        show(0, 'watch', 'Watch the deal.', 'I’ll turn over one card at a time, then slide one out face down.');
        layDeal();
        await pause(500);
        if (now !== run) return;
        while (dealt < split) {
          dealt++;
          layDeal();
          await pause(480);
          if (now !== run) return;
        }
        ask();
      }
      function layDeal(isolated = false) {
        const manual = step === 'deal';
        const rest = cut.slice(dealt + (isolated ? 1 : 0));
        const x = isolated ? 20 : 30,
          y = isolated ? 50 : 70,
          w = isolated ? 23 : 26;
        stack(rest, x, 48, w);
        if (manual) place(rest[0], x, 48, w, 14, false, 0, deal, 'Deal one card from the packet');
        cut
          .slice(0, dealt)
          .forEach((c, i) => place(c, y + ((i % 3) - 1) * 0.7, 48, w, 15 + i, true, ((i % 3) - 1) * 3));
        if (isolated) place(cut[dealt], 80, 48, 23, 30, step === 'reveal' || step === 'result', 5);
        if (!isolated && dealt) window.SchoolEffects?.cue('deal', cut[dealt - 1].el, manual);
        if (isolated && (step === 'reveal' || step === 'result')) window.SchoolEffects?.cue('reveal', cut[dealt].el);
        note(x, 84, 'Packet');
        if (dealt) note(y, 84, 'Dealt');
        if (isolated) note(80, 84, stage === 0 ? 'My pick' : 'Your pick');
      }
      function ask() {
        show(0, 'ask', 'Say your card out loud.', 'I’ve set one card aside. Name yours before you turn it over.');
        layDeal(true);
        act(
          'Turn it over',
          () => {
            show(
              0,
              'reveal',
              'The ' + chosen.name + '.',
              'You chose it. One cut later, I knew exactly where to stop.'
            );
            layDeal(true);
            act('See the secret', () => explain(false), 'primary', true);
          },
          'primary',
          true
        );
      }
      function explain(after) {
        const owner = spectator ? 'your' : 'their';

        if (after) {
          show(
            1,
            'after',
            'The cut brings them together.',
            'The old bottom card lands directly above ' +
              owner +
              ' card. Deal face up until you see the ' +
              key.name +
              ', then set the next card aside face down.'
          );
          const i = cut.indexOf(key);
          stack(cut.slice(0, i), 12, 49, 13);
          stack(cut.slice(i + 2), 88, 49, 13);
          place(key, 37, 49, 23, 19, true, -3);
          place(chosen, 63, 49, 23, 20, true, 3);
          note(36, 84, 'Stop here');
          note(65, 84, 'Set aside');
          act('Try a fresh deal', practice, 'primary', true);
          act('Before the cut', () => explain(false), 'alt');
          act('Study with audio', study, 'quiet');
        } else {
          show(
            1,
            'before',
            'Remember the bottom card.',
            'As the spectator looks at their card, tilt the other nine towards you. Glimpse the ' +
              key.name +
              ' on the bottom. That’s your key. Have them return their card on top.'
          );
          const rest = pack.filter((c) => c !== chosen && c !== key);
          rest.forEach((c, i) => place(c, 34 + i * 4.5, 49, 17, 10 - i));
          place(chosen, 20, 49, 23, 20, true, -4);
          place(key, 80, 49, 23, 19, true, 4);
          note(20, 84, spectator ? 'Top · yours' : 'Top · theirs');
          note(80, 84, 'Bottom · key');
          act('See the cut', () => explain(true), 'primary', true);
        }
      }
      function attempt() {
        return [cut.length - cut.indexOf(chosen), ...pack.map(c => c.n)];
      }
      function retry(state) {
        const [depth, ...order] = state || [];
        if (!Number.isInteger(depth) || depth < 3 || depth > 7 || order.length !== 10 ||
            new Set(order).size !== 10 || !order.every(n => Number.isInteger(n) && n >= 0 && n < 40)) return practice();
        practice(order, depth);
      }
      function practice(order, depth) {
        const again = Array.isArray(order);
        fresh(again ? order : undefined);
        spectator = false;
        prepare(pack[0], depth);
        show(
          2,
          'peek',
          again ? 'Retry the same deal.' : 'You’re the magician.',
          'A spectator takes a card. Peek at the bottom of the other nine. Remember the ' +
            key.name +
            ' without saying it out loud.'
        );
        pair(30, 70, key, chosen, true, false);
        note(30, 84, 'Your key');
        note(70, 84, 'Their card');
        if (again) act('Retry the deal', dealBoard, 'primary', true);
        else act('I’ve got it. Cut the cards', () => makeCut(true), 'primary', true);
        act('Show the method', () => explain(false), 'quiet');
      }
      function dealBoard() {
        show(
          2,
          'deal',
          'Where will you stop?',
          'Deal face up, one at a time. When you’re ready, slide the next card out face down.'
        );
        layDeal();
        if (!dealt) note(70, 49, 'Deal here');
        act('Deal one', deal);
        act('Set next aside', isolate, 'alt');
        act(
          'Hint',
          () => {
            $('#kc-hint').textContent =
              'Stop as soon as you see the ' + key.name + '. If it already went by, check the deal and try again.';
          },
          'quiet'
        );
      }
      function deal() {
        if (step !== 'deal') return;
        dealt++;
        if (dealt === cut.length) return review(true);
        const keyboard = document.activeElement === cut[dealt - 1].el;
        labels.replaceChildren();
        layDeal();
        if (keyboard) cut[dealt].el.focus({ preventScroll: true });
        $('#kc-sub').textContent =
          'You dealt the ' +
          cut[dealt - 1].name +
          '. ' +
          (cut.length - dealt === 1 ? 'One card left.' : cut.length - dealt + ' cards left.');
      }
      function isolate() {
        show(
          2,
          'isolate',
          '“What was your card?”',
          'Ask before you turn yours over. Give the spectator a moment to answer.'
        );
        layDeal(true);
        act(
          'Get their answer',
          () => {
            show(2, 'answer', '“The ' + chosen.name + '.”', 'You’ve committed to one card. Now turn it over.');
            layDeal(true);
            act('Reveal my card', result, 'primary', true);
          },
          'primary',
          true
        );
      }
      function result() {
        const win = cut[dealt] === chosen;
        if (win) record('drill', true, '', {step:5, passed:[4]});
        else missedDeal();
        show(
          2,
          'result',
          win ? 'You found it.' : 'You picked the ' + cut[dealt].name + '.',
          win
            ? 'You stopped on the ' + key.name + ' and kept the ' + chosen.name + ' face down until the reveal.'
            : 'They chose the ' + chosen.name + '. Look at the two cards around your stopping point.'
        );
        layDeal(true);
        if (win) {
          act('Try it with a real deck', perform, 'primary', true);
          act('Deal again', practice, 'alt');
        } else act('Review my deal', () => review(false), 'primary', true);
      }
      function missedDeal() {
        const early = dealt < cut.indexOf(chosen);
        const detail = early
          ? 'You stopped early. Turn the key face up before you stop.'
          : 'You dealt too far. Leave the card after the key face down.';
        record('drill', false, detail, {step:early ? 4 : 5, state:attempt()});
      }
      function review(empty) {
        if (empty) missedDeal();
        const diff = dealt - cut.indexOf(chosen),
          n = Math.abs(diff);
        const info = empty
          ? 'You dealt all ten cards.'
          : 'You stopped ' + n + ' card' + (n === 1 ? '' : 's') + (diff < 0 ? ' early.' : ' late.');
        const why =
          diff === 1
            ? 'You turned their card face up.'
            : diff === -1
              ? 'You set the key itself aside.'
              : 'The key was card ' + cut.indexOf(chosen) + '.';
        show(2, 'review', info, why + ' Stop on the ' + key.name + '. Leave the next card face down.');
        // Show both roles even when the learner chose the key itself.
        const missed = empty ? cut[9] : cut[dealt];
        stack(
          cut.filter((c) => c !== key && c !== chosen && c !== missed),
          50,
          49,
          16
        );
        if (missed === key)
          stack(
            cut.filter((c) => c !== key && c !== chosen),
            30,
            49,
            21
          );
        if (missed === key) {
          place(key, 32, 48, 25, 17, true, -3);
          place(chosen, 68, 48, 25, 18, true, 3);
          note(32, 84, 'Your pick · key');
          note(68, 84, 'Their card');
        } else {
          place(key, 20, 48, 23, 17, true, -4);
          place(chosen, 50, 48, 23, 18, true, 0);
          place(missed, 80, 48, 23, 19, true, 4);
          note(20, 84, 'Key');
          note(50, 84, 'Their card');
          note(80, 84, empty ? 'Last dealt' : 'Your pick');
        }
        cueOrder();
        act('Retry this deal', () => retry(attempt()), 'primary', true);
        act('Try a new deal', practice, 'alt');
        act('See the cut', () => explain(true), 'alt');
      }
      function cueOrder() {
        $('#kc-hint').textContent =
          'Your deal, in order • ' +
          cut
            .slice(0, dealt)
            .map((c) => c.name)
            .join(' · ') +
          (dealt ? '' : 'No cards turned over') +
          (dealt < 10 ? ' → ' + cut[dealt].name + ' set aside' : '');
      }

      if (startInPractice) retry(progress?.().gaps?.find(g => g.kind === 'drill' && !g.source)?.state);
      else start();
      return () => {
        ++run;
        narrow.removeEventListener('change', resize);
      };
    }
  };
