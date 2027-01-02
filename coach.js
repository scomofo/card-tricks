// Small on-device example-based classifier. Each labelled question is a vector
// of word and character features. Retrieve lesson evidence separately, so an
// answer always offers a way back to the actual move, even without a browser LLM.
(() => {
  'use strict';
  const examples = {
    mistake: [
      'What went wrong?',
      'Explain my last mistake',
      'What did I miss?',
      'I failed the check',
      'I got stuck again',
      'Review my error'
    ],
    plan: [
      'What should I practise next?',
      'Give me a drill',
      'What do I need to work on?',
      'How can I practice?',
      'Suggest an exercise',
      'How many repetitions?',
      'Am I ready for a performance?'
    ],
    patter: [
      'What do I say?',
      'I froze during my patter',
      'Someone interrupted me',
      'My spectator wants to shuffle',
      'What if someone asks how I did it?',
      'How do I handle a heckler?',
      'How can I present it?'
    ],
    why: [
      'Why does this work?',
      'How is this possible?',
      'What is the secret?',
      'Explain the principle',
      'What’s the point of this move?'
    ],
    tempo: [
      'I rush the reveal',
      'My timing is off',
      'How fast should I go?',
      'I pause too long',
      'I hesitate and lose the rhythm',
      'This is too slow'
    ],
    mirror: ['I am left handed', 'Can I reverse hands?', 'Mirror this move', 'Which hand for a lefty?'],
    edges: [
      'My cards split apart',
      'They can see two cards',
      'My corners separate',
      'My double flashes',
      'I keep flashing the second card',
      'My double lift keeps splitting',
      'The pair splits',
      'I can see the edges',
      'My cards are not aligned',
      'The pair slides out of line'
    ],
    gap: [
      'I lost the break',
      'They can see my pinky',
      'How much pinky should I use?',
      'There is light at the front',
      'My spectator can see the gap',
      'How many cards above the break?',
      'How many cards?',
      'My gap is visible',
      'The break is too wide',
      'How can I hide the break?'
    ],
    push: [
      'I push off two cards',
      'Several cards slide together',
      'My thumb drags the next card',
      'How do I reduce thumb pressure?',
      'My thumb grabs more than one card',
      'I am squeezing too hard',
      'My grip is too tight',
      'The deck slips in my hand'
    ],
    gather: [
      'Which pile goes on top?',
      'The wrong card is eleventh',
      'I lost count',
      'My card is not where it should be',
      'How do I gather the columns?',
      'Which column goes in the middle?',
      'I keep dealing the wrong way'
    ],
    key: [
      'I dealt past the key',
      'How do I find their card?',
      'My key is on the bottom',
      'I turned over their selection too early',
      'I forgot the key card',
      'Which card do I remember?',
      'Can they shuffle?',
      'What if the spectator shuffles?',
      'Can they cut the deck?',
      'Do they shuffle after the cut?'
    ],
    prep: [
      'What should I learn first?',
      'What skills do I need?',
      'Which lessons prepare me for this?',
      'Show prerequisites',
      'What are the prerequisites?'
    ],
    order: [
      'I turned one back',
      'I dealt both cards',
      'I showed the seven',
      'Do I deal one or two?',
      'Which card should I show?',
      'I keep showing the wrong card'
    ]
  };
  const domains = {
    edges: ['t4'],
    gap: ['t65', 't4', 't5'],
    push: ['t206'],
    gather: ['t10'],
    key: ['t1'],
    order: ['t4']
  };
  function words(text) {
    return (
      text
        .toLowerCase()
        .replace(/practic/g, 'practis')
        .replace(/[’']/g, '')
        .match(/[a-z0-9]+/g) || []
    );
  }
  const common = new Set(
    'a the to of for from i me my how do does and are is in at on this it an or you can what why should could we that he she they your their am'.split(
      ' '
    )
  );
  function features(text) {
    const result = new Map();
    for (const word of words(text)) {
      if (common.has(word)) continue;
      result.set(word, 1);
      if (word.length < 4) continue;
      const padded = ' ' + word + ' ';
      for (let i = 0; i < padded.length - 2; i++) result.set(':' + padded.slice(i, i + 3), 0.36);
    }
    return result;
  }
  const length = (v) => Math.sqrt([...v.values()].reduce((s, w) => s + w * w, 0)) || 1;
  function score(a, b) {
    let dot = 0;
    for (const [k, v] of a) dot += v * (b.get(k) || 0);
    return dot / (length(a) * length(b));
  }
  const model = Object.entries(examples).flatMap(([label, questions]) =>
    questions.map((q) => [label, features(q)])
  );
  function classify(question, id) {
    const vector = features(question);
    let best = { label: 'step', confidence: 0 };
    for (const [label, example] of model) {
      if (domains[label] && !domains[label].includes(id)) continue;
      const confidence = score(vector, example);
      if (confidence > best.confidence) best = { label, confidence };
    }
    return best;
  }

  function advise(
    question,
    { id, steps, tip, why, progress: p, current = 0, terms = [], prep = [], method = [] }
  ) {
    const vector = features(question);
    const match = classify(question, id);
    let rank = 0,
      index = current;
    steps.forEach((step, i) => {
      const similarity = Math.max(score(vector, features(step.text)), score(vector, features(step.title)));
      if (similarity > rank) {
        rank = similarity;
        index = i;
      }
    });
    const explicit = question.match(/\bstep\s*#?\s*(\d+)/i);
    if (explicit && steps[Number(explicit[1]) - 1]) index = Number(explicit[1]) - 1;
    const missed = p.retryStep > 0 && p.retryStep <= steps.length ? p.retryStep - 1 : current;
    const result = (answer, exercise, step = index, mode = 'practise') => ({
      answer,
      exercise,
      step: steps[step] ? step : current,
      mode
    });
    const exercise = (i) =>
      'Pause before step ' +
      (i + 1) +
      '. Say what should happen, do it with the cards, then replay the step to check. Repeat three times.';
    const strategy = {
      edges: () =>
        result(
          'Square both inner corners before the lift. Take the pair at the short ends and turn it like a page. Twisting one corner can expose a second edge.',
          'Alternate one single turnover with one double in a mirror. Stop halfway on each and compare the outlines. Aim for five matching pairs.',
          2
        ),
      gap: () =>
        result(
          'Catch a sliver of the inner corner with the soft pad of your little finger. Keep the front edge closed. Ease the pressure until you can just feel the gap.',
          id === 't5'
            ? 'Cut exactly at the seam and check the original order. Repeat with a smaller gap.'
            : 'Look up for three seconds, then lift at the break. Check for exactly two cards and a square front. Try five times.',
          id === 't65' ? 2 : id === 't5' ? 1 : 0
        ),
      push: () =>
        result(
          'A heavy thumb can drag the card underneath. Keep the pack supported by your fingers and lighten the thumb. Lower the middle and ring fingertips just enough to let one card pass.',
          'Slide one card halfway out and square it again. Stop if a second corner moves. Aim for five clean slides.',
          4
        ),
      gather: () =>
        result(
          'Deal across the three columns, one card at a time. Put the named column between the other two on every gather. After three rounds their card is eleventh from the top.',
          'Turn the chosen card face up for a test run. After each gather check that it is in positions 8–14, then 10–12, then 11. Deal ten aside and reveal the next.',
          1
        ),
      key: () =>
        result(
          'After the selection leaves, remember the bottom card of the remaining packet. Have them return their card on top. One complete cut puts your key directly above theirs.',
          'Deal face up until the key appears. Stop there. Put the next card aside face down and wait for them to name it. A shuffle can separate the pair.',
          3
        ),
      order: () =>
        result(
          'Show the second face by turning the top two cards over together. Turn both back as one before dealing only the original top card.',
          'Start with the seven over the king. Show the king, turn both back and deal one. Check for the seven on the table and the king on top.',
          4
        ),
      tempo: () =>
        result(
          'Give the secret action the same rhythm as the ordinary action. A sudden pause can draw attention to the handling.',
          'Start the beat at 60 BPM in Perform. Do three slow runs, then repeat without the beat. Leave a full breath before the reveal.',
          current,
          'perform'
        ),
      mirror: () =>
        result(
          'To work left-handed, exchange left and right, including the direction of a sideways push. Keep top, bottom, near and far unchanged.',
          'Compare hand angles with Mirror for left hand turned on. Match the first contact point before adding the rest of the move.',
          current
        ),
      patter: () =>
        result(
          'Give one clear instruction, then wait. If someone interrupts, stop moving the cards and acknowledge them. Keep the order intact if the effect depends on it.',
          'Try “Hold that thought. First, would you confirm what you saw?” Rehearse one interruption, then finish without describing the secret.',
          current,
          'simulate'
        ),
      mistake: () =>
        p.weak
          ? result(
              p.mistake || 'Your last attempt needs another try.',
              p.retryStep ? exercise(missed) : 'Retry the same task once with the cue, then once from memory.',
              missed,
              'retry'
            )
          : result(
              'There are no open misses for this lesson. Tell me what you noticed, such as a split edge, a hesitation or the step number.',
              exercise(current),
              current
            ),
      plan: () => {
        if (p.weak) return strategy.mistake();
        if (p.cleanRuns)
          return result(
            'You have ' +
              p.cleanRuns +
              ' clean ' +
              (p.cleanRuns === 1 ? 'run' : 'runs') +
              ' on this lesson. Add an interruption to test your presentation.',
            'Try a virtual spectator. Listen to the question, answer briefly, then finish the routine without restarting.',
            current,
            'simulate'
          );
        if (p.cleanReps || p.correctDrills)
          return result(
            'You’ve completed a drill or a real-deck repetition. Try the full routine without looking at the screen.',
            'Start a run with your deck. Log a clean performance only if you finish without cues.',
            current,
            'perform'
          );
        return result(
          'Begin with the move on the table. Check the starting position before you add speed.',
          exercise(current),
          current
        );
      },
      prep: () =>
        prep.length
          ? {
              ...result(
                'Start with ' + prep[0].title + '.',
                'Practise this foundation slowly, then come back and combine it with the current move.',
                current,
                'prepare'
              ),
              before: prep[0]
            }
          : result(
              'You can start this lesson as it is. Try the first move with the deck in your hands.',
              exercise(0),
              0
            ),
      why: () => result(why || steps[index].text, tip || exercise(index), index)
    };
    if (/\b(define|meaning|mean|what is|what.s)\b/i.test(question)) {
      const term = terms.find(([name]) =>
        (' ' + words(question).join(' ') + ' ').includes(' ' + name.toLowerCase() + ' ')
      );
      if (term) return result(term[0] + ' — ' + term[1], exercise(index));
    }
    if (explicit && !steps[Number(explicit[1]) - 1])
      return result(
        'This lesson has ' + steps.length + ' steps. Pick a number from 1 to ' + steps.length + '.',
        exercise(current),
        current
      );
    if (!explicit && /\b(this step|current step|next step|here)\b/i.test(question)) {
      index = /next step/i.test(question) ? Math.min(steps.length - 1, current + 1) : current;
      return result(steps[index].text, tip || exercise(index));
    }
    if (!explicit && match.confidence > 0.86) return strategy[match.label]();
    if (!explicit) {
      const passage = method
        .map((text, i) => ({ text, i, value: score(vector, features(text)) }))
        .sort((a, b) => b.value - a.value)[0];
      if (match.confidence >= 0.33 && match.confidence >= Math.max(rank, passage?.value || 0))
        return strategy[match.label]();
      if (passage && passage.value > Math.max(0.25, rank)) {
        // The written method can cover several animation steps. Match the
        // passage semantically instead of assuming the two sequences line up.
        let best = 0;
        const evidence = features(passage.text);
        steps.forEach((s, i) => {
          const similarity = score(evidence, features(s.title + ' ' + s.text));
          if (similarity > best) {
            best = similarity;
            index = i;
          }
        });
        return result(passage.text, exercise(index));
      }
    }
    if (explicit || rank > 0.15 || /\b(here|this step|this move|explain|next step)\b/i.test(question)) {
      return result(steps[index].text, tip || exercise(index));
    }
    return result(
      'I couldn’t match that to this lesson. Name a step, describe what the cards did or ask about your last mistake.',
      exercise(current),
      current
    );
  }
  if (typeof module !== 'undefined') module.exports = { classify, advise };
  if (typeof window === 'undefined') return;

  let dialog;
  function close() {
    dialog?.close();
    dialog?.remove();
    dialog = null;
  }
  function open(route, current, go) {
    close();
    const { id } = route;
    const article = document.getElementById(id);
    const lesson = article.querySelector('h3').textContent;
    const plain = (html) => {
      const template = document.createElement('template');
      template.innerHTML = html;
      return template.content.textContent.trim();
    };
    const steps = ANIMS[id].steps.map((s, i) => ({
      title: plain(s.title || s.beats?.[0] || 'Move ' + (i + 1)),
      text: plain(s.caption)
    }));
    const prep = SchoolProgress.prereqs(id)
      .filter(
        (key) =>
          !SchoolProgress.get(key).cleanRuns &&
          !document.getElementById(key).querySelector('.learned input').checked
      )
      .map((key) => ({ id: key, title: document.getElementById(key).querySelector('h3').textContent.trim() }));
    const method = [...article.querySelectorAll('.steps > li')].map((item) => item.textContent.trim());
    const context = {
      id,
      current,
      steps,
      prep,
      method,
      tip: article.querySelector('.aside')?.textContent.trim(),
      why: ANIMS[id].check?.why,
      progress: SchoolProgress.get(id),
      terms: [...document.querySelectorAll('.gterm')].map((t) => [
        t.querySelector('dt').textContent,
        t.querySelector('dd').textContent
      ])
    };
    const root = (dialog = document.createElement('dialog'));
    root.id = 'coach';
    root.setAttribute('aria-labelledby', 'coachHeading');
    root.innerHTML = `
      <header><div><h2 id="coachHeading">Practice coach</h2><p></p></div>
        <button class="co-close" aria-label="Close coach">×</button></header>
      <div class="co-body">
        <div class="co-log" role="log" aria-live="polite"></div>
        <div class="co-prompts"></div>
        <form><label for="coQuestion">What happened with your cards?</label>
          <div><input id="coQuestion" maxlength="350" autocomplete="off" required placeholder="Ask about a step or mistake…"><button class="school-btn">Ask</button></div></form>
        <label class="co-model" hidden><input type="checkbox"> Use browser AI for follow-up coaching</label>
        <small class="co-local">On this device · Answers use your lesson and practice history. Closing clears the chat.</small>
      </div>`;
    document.body.append(root);
    const find = (sel) => root.querySelector(sel);
    const log = find('.co-log'),
      input = find('#coQuestion');
    const line = (parent, tag, text) => {
      const el = document.createElement(tag);
      el.textContent = text;
      parent.append(el);
      return el;
    };
    find('header p').textContent = lesson + ' · Step ' + (current + 1);
    find('.co-close').onclick = close;
    const model = find('.co-model input');
    let session,
      generation = 0;
    root.addEventListener('close', () => {
      generation++;
      session?.destroy();
      root.remove();
      if (dialog === root) dialog = null;
    });
    // Never start a model download. Only opt in to already installed, local models.
    const lm = window.LanguageModel;
    if (lm?.availability)
      lm.availability()
        .then((state) => {
          if (state === 'available') find('.co-model').hidden = false;
        })
        .catch(() => {});
    async function ask(question) {
      if (!question.trim()) return;
      input.value = '';
      line(log, 'p', question).className = 'co-question';
      const response = advise(question, context);
      const group = line(log, 'section', '');
      const text = line(group, 'p', response.answer);
      line(group, 'b', 'Try this');
      line(group, 'p', response.exercise);
      const row = line(group, 'div', '');
      const idx = response.step;
      const step = line(row, 'button', 'Show step ' + (idx + 1) + ' · ' + steps[idx].title);
      step.onclick = () => {
        close();
        go(idx);
      };
      const mode = response.mode === 'retry' ? School.modeFor(id) : response.mode;
      const link = line(
        row,
        'a',
        { practise: 'Try the drill', perform: 'Perform', simulate: 'Meet a spectator' }[mode] || 'Try again'
      );
      if (response.before) {
        link.href = '#' + response.before.id;
        link.textContent = 'Learn ' + response.before.title;
      } else {
        link.href = School.lessonUrl(route, mode);
        if (link.hash === location.hash) {
          link.textContent = 'Return to practice';
          link.onclick = close;
        }
      }
      log.scrollTop = log.scrollHeight;
      if (!model.checked) return;
      const token = ++generation;
      const status = line(group, 'small', 'Thinking on this device…');
      try {
        if (!session) {
          const local = await lm.create({
            initialPrompts: [
              {
                role: 'system',
                content:
                  'Coach card magic using only the supplied lesson. Explain the specific issue and one correction in 60 words or less. If unsure ask for the step. You cannot see the learner.'
              }
            ]
          });
          if (token !== generation) {
            local.destroy();
            status.remove();
            return;
          }
          session = local;
        }
        const completion = await session.prompt(
          JSON.stringify({
            lesson,
            steps,
            tip: context.tip,
            method: context.why,
            current: current + 1,
            mistake: context.progress.mistake,
            question
          })
        );
        if (token === generation && completion?.trim()) text.textContent = completion.trim();
        status.remove();
        log.scrollTop = log.scrollHeight;
      } catch {
        status.textContent = 'Using the lesson guide. Browser AI was unavailable.';
      }
    }
    const prompts = [
      'Explain this step',
      context.progress.weak ? 'What went wrong?' : 'Why does this work?',
      'What should I practise next?'
    ];
    if (prep.length) prompts.push('What should I learn first?');
    for (const q of prompts) line(find('.co-prompts'), 'button', q).onclick = () => ask(q);
    find('form').onsubmit = (e) => {
      e.preventDefault();
      ask(input.value.trim());
    };
    root.showModal();
    if (context.progress.weak) ask('What went wrong?');
    else
      line(
        log,
        'p',
        'Ask about ' +
          steps[current].title.toLowerCase().replace(/\.$/, '') +
          ' or describe where the move went wrong.'
      );
  }
  window.Coach = { open, close };
})();
