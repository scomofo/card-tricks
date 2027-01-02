'use strict';

// Seconds into the spoken guide. Each cue drives exactly one animation step.
const voiceCues = {
  t1: [
    [0.0, "Offer ten cards. As they look at one, peek at the bottom of the other nine."],
    [6.6, "Remember the seven of clubs. Their card goes back on top."],
    [11.3, "Cut once. The seven now sits directly above their card."],
    [16.0, "Deal face up. Stop as soon as you see the seven."],
    [20.5, "Slide the next card aside, face down. Ask them to name their card."],
    [26.0, "Wait for the answer. Now turn over the ace of spades."]
  ],
  t206: [
    [0.0, "Rest the deck in your palm. Curl your index finger around the far end."],
    [5.5, "Let your middle and ring fingers steady the long edge."],
    [9.7, "Your little finger stops the deck sliding back towards you."],
    [14.3, "Rest your thumb on the other side. Relax your grip."],
    [18.8, "Lower those fingertips a little. Push one card across with your thumb."]
  ],
  t65: [
    [0.0, "Start in dealing grip. Keep the front edge square."],
    [4.2, "As the packet lands, catch just the rear edge with the pad of your little finger."],
    [10.6, "Soften that finger. Check in a mirror. Can you see a gap at the front?"],
    [17.0, "Feel the separation. Now cut there without looking down."]
  ],
  t4: [
    [0.0, "Hold a tiny break beneath the top two cards."],
    [4.0, "Grip both at the short ends. Lift them together."],
    [8.2, "Check the corners. You want one clean outline."],
    [12.3, "Turn the pair like a page. Show the king of diamonds."],
    [17.0, "Turn both back together. The seven is on top again."],
    [21.7, "Deal just the top card face down. Leave the king behind."],
    [26.5, "Turn it up. Did you get the seven of clubs?"]
  ],
  t10: [
    [0.0, "Deal seven rows of three. Ask them to point to their column."],
    [4.8, "Keep each column in order. Put their pile between the other two."],
    [10.1, "Deal across again. Ask them to point to their column."],
    [14.6, "Put it in the middle again. Only three positions are possible now."],
    [19.9, "One last deal. Ask which column. Their card is fourth down."],
    [25.1, "Sandwich that pile again. Now ten cards sit above theirs."],
    [30.0, "Deal ten face down. Ask for the name, then turn up the next card."]
  ]
};

function createNarration(id, player, button, status) {
  const cues = voiceCues[id];
  const synth = window.speechSynthesis;
  let active = false, audio, generation = 0;
  const caption = document.createElement('span');
  function reset() {
    active = false;
    generation++;
    button.textContent = cues ? 'Listen to guide' : 'Read steps aloud';
    button.setAttribute('aria-pressed','false');
    status.textContent = '';
  }
  function stop() {
    if (!active) return;
    reset();
    if (audio) audio.pause();
    else synth?.cancel();
  }
  function failed() {
    if (!active) return;
    stop();
    status.textContent = 'Audio unavailable. Follow the numbered steps or play the animation.';
  }
  function speak(i) {
    if (i >= player.anim.steps.length) return reset();
    player.goto(i);
    caption.innerHTML = player.anim.steps[i].caption;
    const suits = {'♦':'diamonds','♠':'spades','♥':'hearts','♣':'clubs'};
    const ranks = {J:'jack',Q:'queen',K:'king',A:'ace'};
    const text = caption.textContent.replace(/(10|[2-9AJQK])([♣♦♥♠])/g,
      (_,r,s) => (ranks[r] || r) + ' of ' + suits[s]);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = .94;
    const token = generation;
    utterance.onend = () => { if (token === generation) speak(i+1); };
    utterance.onerror = () => { if (token === generation) failed(); };
    synth.speak(utterance);
  }
  reset();
  button.hidden = !cues && !(synth && window.SpeechSynthesisUtterance);
  button.onclick = () => {
    if (active) return stop();
    player.pause();
    active = true;
    button.textContent = 'Stop guide';
    button.setAttribute('aria-pressed','true');
    if (!cues) return speak(player.i === player.anim.steps.length-1 ? 0 : player.i);
    audio = new Audio('assets/voice/' + id + '.mp3');
    const token = generation;
    let last = -1;
    audio.ontimeupdate = () => {
      if (token !== generation) return;
      const i = cues.findLastIndex(([t]) => t <= audio.currentTime);
      if (i !== last && i >= 0) {
        last = i;
        player.goto(i);
        status.textContent = cues[i][1];
      }
    };
    audio.onended = () => { if (token === generation) reset(); };
    audio.onerror = () => { if (token === generation) failed(); };
    audio.play().catch(audio.onerror);
  };
  return {stop};
}
if (typeof module !== 'undefined') module.exports = voiceCues;
