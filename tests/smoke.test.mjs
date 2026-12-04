/*
 * Smoke test: loads the content script against a fake IXL practice page and
 * checks the calm skin's core promises without a browser.
 *
 *   npm test
 */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const read = (rel) => readFile(path.join(root, rel), 'utf8');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const PAGE = `<!doctype html>
<html>
  <body>
    <header class="practice-header">
      <div class="time-elapsed">Time elapsed 02:31</div>
      <div class="smart-score">SmartScore 40</div>
    </header>
    <main>
      <div class="audioContentWrapper">
        <div>Maya has 3 boxes.</div>
        <div>Each box holds 12 pencils.</div>
        <div>How many pencils does she have in total?</div>
      </div>
      <div class="practice-audio-button qg3-audio-button"><svg viewBox="0 0 10 10"><path d="M0 0h10v10H0z"/></svg></div>
      <div class="explanation">Sorry, incorrect. Look at the graph again.</div>
      <input id="answer" />
      <button id="submit">Submit</button>
    </main>
  </body>
</html>`;

const dom = new JSDOM(PAGE, {
  url: 'https://www.ixl.com/math/grade-7/unit-rates',
  runScripts: 'outside-only',
  pretendToBeVisual: true
});

const { window } = dom;

window.chrome = {
  storage: {
    local: {
      get: async (defaults) => ({
        settings: { ...defaults.settings },
        scores: {}
      }),
      set: async () => {}
    },
    onChanged: { addListener() {} }
  }
};

const spoken = [];
window.SpeechSynthesisUtterance = class {
  constructor(text) { this.text = text; }
};
window.speechSynthesis = {
  cancel() {},
  getVoices: () => [],
  speak: (utterance) => spoken.push(utterance.text)
};

window.eval(await read('extension/content/selectors.js'));
window.eval(await read('extension/content/content.js'));

await wait(500);

const doc = window.document;
const query = (selector) => doc.querySelector(selector);

/* ---------------------------------------------------------- calm mode on */

assert.ok(doc.documentElement.classList.contains('ixlcalm-on'), 'calm mode class applied');

/* ---------------------------------------------------------------- timer */

const timer = query('.time-elapsed');
assert.ok(timer.classList.contains('ixlcalm-hidden'), 'timer is hidden');

/* ------------------------------------------------------------ score bar */

const goal = query('#ixlcalm-goal');
assert.ok(goal, 'goal bar injected');
assert.equal(goal.querySelector('.ixlcalm-goal-label').textContent, 'Goal: 60');

const score = query('.smart-score');
assert.ok(score.classList.contains('ixlcalm-score-hidden'), 'raw score hidden');
assert.equal(goal.querySelector('.ixlcalm-goal-fill').style.width, '67%', '40/60 fills 67%');

/* ------------------------------------------------------ question treatment */

const question = query('.audioContentWrapper');
assert.ok(question.classList.contains('ixlcalm-question'));
assert.ok(question.querySelectorAll('.ixlcalm-em').length >= 3, 'numbers/units accented across child divs');
assert.ok(question.querySelector('.ixlcalm-ask'), 'the ask is emphasised');

/* read-aloud: our control sits after the question and forwards to IXL's */
const speak = query('#ixlcalm-speak');
const nativeAudio = query('.practice-audio-button');
assert.ok(speak, 'read-aloud button injected even when IXL has one');
assert.equal(speak.previousElementSibling, question, 'read-aloud sits after the question text');
assert.ok(speak.querySelector('svg'), 'speaker icon present');
assert.ok(nativeAudio.querySelector('svg'), 'IXL keeps its own icon in place');
assert.notEqual(speak.querySelector('svg'), nativeAudio.querySelector('svg'), 'icon is cloned, not moved');
assert.ok(doc.documentElement.classList.contains('ixlcalm-audio-proxied'), 'native button hidden while proxied');
assert.ok(nativeAudio.classList.contains('ixlcalm-audio-native'), 'IXL control marked as the proxied one');

let nativeClicks = 0;
nativeAudio.addEventListener('click', (event) => {
  event.preventDefault();
  nativeClicks += 1;
});
speak.click();
assert.equal(nativeClicks, 1, 'clicking ours triggers IXL read-aloud');

/* the wrapper is reused between questions: new text must get re-accented */
question.innerHTML = '<div>A bag has 4 apples.</div><div>How many apples are in 3 bags?</div>';
await wait(500);
assert.ok(question.querySelectorAll('.ixlcalm-em').length >= 2, 'new question text is accented');

/* fallback: if IXL's own audio button is not there, use browser speech */
nativeAudio.remove();
await wait(600);
assert.ok(!doc.documentElement.classList.contains('ixlcalm-audio-proxied'), 'proxy class cleared with no native audio');
const fallback = query('#ixlcalm-speak');
assert.equal(fallback, speak, 'the same control stays in place');
fallback.click();
assert.ok(spoken.length > 0 && /A bag has 4 apples/.test(spoken[0]), 'falls back to browser speech');

/* --------------------------------------------------------- softened wording */

assert.equal(
  query('.explanation').textContent,
  'Not quite. Look at the graph again.',
  'incorrect message softened, explanation preserved'
);

/* ----------------------------------------------------- nothing destructive */

assert.equal(query('#answer').value, '', 'answer input untouched');
assert.ok(query('#submit'), 'submit button untouched');

/* ------------------------------------------------- score drop never empties */

score.textContent = 'SmartScore 25';
await wait(700);

assert.equal(
  goal.querySelector('.ixlcalm-goal-fill').style.width,
  '67%',
  'bar holds when the score drops'
);
assert.equal(
  goal.querySelector('.ixlcalm-goal-label').textContent,
  'Goal: 60',
  'bar does not claim done at 25'
);
assert.ok(!goal.classList.contains('is-met'), 'not marked met at 25');

/* ---------------------------------------------------------- requirement met */

score.textContent = 'SmartScore 63';
await wait(400);

assert.equal(goal.querySelector('.ixlcalm-goal-fill').style.width, '100%', 'goal clamps at 100%');
assert.ok(goal.classList.contains('is-met'), 'met state reached');
assert.match(goal.querySelector('.ixlcalm-goal-label').textContent, /stop here/i);

/* --------------------------------------------------------------------- done */

dom.window.close();
console.log('smoke test passed');
