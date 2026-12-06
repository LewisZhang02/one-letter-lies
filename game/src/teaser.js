// teaser.js — the ten-second case on the title screen of One Letter Lies.
// Before any mode starts, the title screen deals one real case: PLANE shown
// as PLATE under the clue "flies through the sky". PLATE is a real word, so
// only the clue can catch the liar — the game's whole twist, playable in
// two taps. The teaser never costs hearts; it exists to teach by doing.

import { buildLetterChoices, createRandom } from './liar-engine.js';

/** The teaser's fixed case: a real-word lie with a real-word decoy waiting in step 2. */
export const TEASER_CASE = {
  answer: { word: 'PLANE', category: 'Vehicle', clue: 'flies through the sky' },
  shownWord: 'PLATE',
  liarPosition: 3,
  liarLetter: 'T',
  trueLetter: 'N',
};

/** A fresh teaser: step 1 (find the liar), no letters tried, no feedback yet. */
export function createTeaser() {
  const choices = buildLetterChoices(
    createRandom(7),
    TEASER_CASE.answer.word,
    TEASER_CASE.liarPosition,
    TEASER_CASE.liarLetter,
  );
  return {
    step: 'find',
    honestMarks: new Set(),
    triedLetters: new Set(),
    choices,
    feedback: null,
    triedRealDecoy: false,
  };
}

/** Step 1 of the teaser: tap the tile believed to be lying. */
export function teaserTapTile(teaser, position) {
  if (teaser.step !== 'find') return { type: 'ignored' };
  if (position === TEASER_CASE.liarPosition) {
    teaser.step = 'fix';
    teaser.feedback = { kind: 'info', text: 'Liar caught — the T! PLATE is a real word, but it does not fly. Choose the true letter.' };
    return { type: 'liar-found', position };
  }
  teaser.honestMarks.add(position);
  teaser.feedback = { kind: 'wrong', text: `That ${TEASER_CASE.shownWord[position]} is honest. One letter is lying — keep looking.` };
  return { type: 'wrong-tile', position };
}

/** Step 2 of the teaser: choose the true letter; the real-word decoy earns the near-miss line. */
export function teaserChooseLetter(teaser, letter) {
  if (teaser.step !== 'fix') return { type: 'ignored' };
  const chosen = String(letter).toUpperCase();
  if (teaser.triedLetters.has(chosen)) return { type: 'ignored' };
  if (chosen === TEASER_CASE.trueLetter) {
    teaser.step = 'solved';
    teaser.feedback = { kind: 'solved', text: 'Case closed! PLATE was a real word — but only PLANE flies.' };
    return { type: 'round-solved' };
  }
  teaser.triedLetters.add(chosen);
  const info = teaser.choices.decoyInfo[chosen];
  if (info?.isReal) {
    teaser.triedRealDecoy = true;
    teaser.feedback = { kind: 'close', text: `So close — "${info.formed}" is a real word, but it doesn't match the clue.` };
    return { type: 'wrong-letter', letter: chosen, isReal: true };
  }
  teaser.feedback = { kind: 'wrong', text: `"${info?.formed ?? chosen}" isn't a real word. Trust the clue.` };
  return { type: 'wrong-letter', letter: chosen, isReal: false };
}

/** The teaser played through, for the title-screen screenshot: liar caught, decoy tried, case closed. */
export function solvedTeaser() {
  const teaser = createTeaser();
  teaserTapTile(teaser, TEASER_CASE.liarPosition);
  const realDecoy = Object.keys(teaser.choices.decoyInfo).find((letter) => teaser.choices.decoyInfo[letter].isReal);
  if (realDecoy) teaserChooseLetter(teaser, realDecoy);
  teaserChooseLetter(teaser, TEASER_CASE.trueLetter);
  return teaser;
}
