// game-state.js — the rules of a run of One Letter Lies, with no DOM in sight.
// A run is a sequence of rounds. Each round has two steps: find the lying letter(s),
// then choose the true letter for each. Mistakes cost hearts in Survival; the Daily
// Dozen plays twelve fixed rounds and grades the score instead of ending early.
// Every function returns a small event so the renderer and sounds can react.

import { createRandom, makeRound, wordWithLetter } from './liar-engine.js';
import { isRealWord } from './words.js';

export const SURVIVAL_HEARTS = 3;
export const DAILY_ROUNDS = 12;
export const POINTS = { base: 100, perSecondLeft: 5, perStreak: 10, perfectBonus: 50 };

/** Start a fresh run. Mode is 'survival' (three hearts) or 'daily' (twelve rounds).
 * `knownWords` holds the words already filed in the player's casebook, so a
 * first-time catch can be celebrated as a new filing. */
export function createRun(mode, seed, knownWords = new Set()) {
  const state = {
    mode,
    seed,
    rng: createRandom(seed),
    knownWords: new Set(knownWords),
    usedWords: new Set(),
    phase: 'round',
    roundNumber: 0,
    round: null,
    step: 'find',
    foundLiars: new Set(),
    fixedLiars: new Set(),
    honestMarks: new Set(),
    triedLetters: new Map(),
    timeLeft: 0,
    roundMistakes: 0,
    score: 0,
    hearts: SURVIVAL_HEARTS,
    streak: 0,
    bestStreak: 0,
    solvedCount: 0,
    totalActions: 0,
    correctActions: 0,
    history: [],
    feedback: null,
    lastPoints: null,
    focusIndex: 0,
  };
  startNextRound(state);
  return state;
}

/** Deal the next round: a fresh answer, fresh lies, full clock. */
export function startNextRound(state) {
  state.roundNumber += 1;
  state.round = makeRound(state.rng, state.roundNumber, state.usedWords);
  state.usedWords.add(state.round.answer.word);
  state.step = 'find';
  state.foundLiars = new Set();
  state.fixedLiars = new Set();
  state.honestMarks = new Set();
  state.triedLetters = new Map();
  state.timeLeft = state.round.seconds;
  state.roundMistakes = 0;
  state.feedback = null;
  state.lastPoints = null;
  state.focusIndex = 0;
  state.phase = 'round';
}

/** The liar position currently being fixed, or null outside the fix step. */
export function fixingPosition(state) {
  if (state.step !== 'fix') return null;
  return state.round.liarPositions.find((position) => !state.fixedLiars.has(position)) ?? null;
}

/** The word as the player sees it right now: fixed liars show the true letter again. */
export function currentShownWord(state) {
  let shown = state.round.shownWord;
  for (const position of state.fixedLiars) {
    shown = wordWithLetter(shown, position, state.round.answer.word[position]);
  }
  return shown;
}

/**
 * What each tile should look like: its letter and its kind
 * ('normal', 'honest', 'liar', 'fixing', 'fixed', or 'revealed' after a failed round).
 */
export function tileStates(state) {
  const { answer, liarPositions } = state.round;
  const fixing = fixingPosition(state);
  return [...answer.word].map((trueLetter, position) => {
    const isLiar = liarPositions.includes(position);
    if (state.phase === 'feedback' && state.feedback?.kind === 'failed' && isLiar && !state.fixedLiars.has(position)) {
      return { letter: trueLetter, kind: 'revealed' };
    }
    if (state.fixedLiars.has(position)) return { letter: trueLetter, kind: 'fixed' };
    if (position === fixing) return { letter: '?', kind: 'fixing' };
    if (state.foundLiars.has(position)) return { letter: state.round.liarLetters[position], kind: 'liar' };
    if (state.honestMarks.has(position)) return { letter: trueLetter, kind: 'honest' };
    return { letter: isLiar ? state.round.liarLetters[position] : trueLetter, kind: 'normal' };
  });
}

function loseHeart(state) {
  if (state.mode === 'survival') state.hearts -= 1;
  state.streak = 0;
}

function finishRound(state, solved, reason) {
  const round = state.round;
  let points = null;
  if (solved) {
    points = {
      base: POINTS.base * round.liarPositions.length,
      time: Math.ceil(state.timeLeft) * POINTS.perSecondLeft,
      streak: state.streak * POINTS.perStreak,
      perfect: state.roundMistakes === 0 ? POINTS.perfectBonus : 0,
    };
    points.total = points.base + points.time + points.streak + points.perfect;
    points.newWord = !state.knownWords.has(round.answer.word);
    state.score += points.total;
    state.streak += 1;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    state.solvedCount += 1;
  }
  state.history.push({
    word: round.answer.word,
    category: round.answer.category,
    clue: round.answer.clue,
    shownWord: round.shownWord,
    solved,
    mistakes: state.roundMistakes,
    points: points?.total ?? 0,
  });
  state.lastPoints = points;
  state.phase = 'feedback';
  state.feedback = solved
    ? { kind: 'solved', reason, text: solvedText(state, points) }
    : { kind: 'failed', reason, text: failedText(state, reason) };
  return { type: solved ? 'round-solved' : 'round-failed', points, reason };
}

function solvedText(state, points) {
  const word = state.round.answer.word;
  const milestone = state.streak > 0 && state.streak % 5 === 0 ? ` Streak ×${state.streak} — on fire!` : '';
  if (points.perfect > 0) return `Perfect — ${word} caught with no mistakes!${milestone}`;
  if (state.round.isDouble) return `Both liars caught — ${word} is true again.${milestone}`;
  return `Caught it — ${word} is true again.${milestone}`;
}

function failedText(state, reason) {
  const word = state.round.answer.word;
  if (reason === 'timeout') return `Time's up. The true word was ${word}.`;
  return `Out of hearts. The true word was ${word}.`;
}

/** Step 1: the player taps a tile they believe is lying. */
export function tapTile(state, position) {
  if (state.phase !== 'round' || state.step !== 'find') return { type: 'ignored' };
  if (state.foundLiars.has(position) || state.honestMarks.has(position)) return { type: 'ignored' };
  state.totalActions += 1;
  if (state.round.liarPositions.includes(position)) {
    state.correctActions += 1;
    state.foundLiars.add(position);
    const remaining = state.round.liarPositions.length - state.foundLiars.size;
    if (remaining === 0) {
      state.step = 'fix';
      state.feedback = { kind: 'info', text: state.round.isDouble ? 'Both liars caught! Now choose the true letters.' : 'Liar caught! Now choose the true letter.' };
      return { type: 'liar-found', position, stepComplete: true };
    }
    state.feedback = { kind: 'info', text: 'One liar caught — one more is hiding.' };
    return { type: 'liar-found', position, stepComplete: false };
  }
  state.roundMistakes += 1;
  state.honestMarks.add(position);
  loseHeart(state);
  state.feedback = { kind: 'wrong', text: `That ${state.round.answer.word[position]} is honest. Keep looking.` };
  if (state.mode === 'survival' && state.hearts <= 0) return finishRound(state, false, 'hearts');
  return { type: 'wrong-tile', position };
}

/** Step 2: the player chooses a letter for the liar being fixed. */
export function chooseLetter(state, letter) {
  if (state.phase !== 'round' || state.step !== 'fix') return { type: 'ignored' };
  const position = fixingPosition(state);
  if (position === null) return { type: 'ignored' };
  const chosen = String(letter).toUpperCase();
  const tried = state.triedLetters.get(position) ?? new Set();
  if (tried.has(chosen)) return { type: 'ignored' };
  state.totalActions += 1;
  const trueLetter = state.round.answer.word[position];
  if (chosen === trueLetter) {
    state.correctActions += 1;
    state.fixedLiars.add(position);
    if (state.fixedLiars.size === state.round.liarPositions.length) return finishRound(state, true, 'solved');
    state.feedback = { kind: 'info', text: 'True letter restored. One more to fix.' };
    return { type: 'letter-fixed', position, stepComplete: false };
  }
  state.roundMistakes += 1;
  tried.add(chosen);
  state.triedLetters.set(position, tried);
  loseHeart(state);
  const formed = wordWithLetter(currentShownWord(state), position, chosen);
  const formedIsReal = isRealWord(formed);
  // In a double case the other liar is still in the word, so the formed word
  // reads as noise. Judge the near miss by the letter itself instead, and
  // never name a word that would give the other true letter away.
  const otherLiarHiding = state.round.isDouble && state.fixedLiars.size < state.round.liarPositions.length - 1;
  const letterMakesRealWord = isRealWord(wordWithLetter(state.round.answer.word, position, chosen));
  const nearMiss = formedIsReal || (otherLiarHiding && letterMakesRealWord);
  if (formedIsReal) {
    state.feedback = { kind: 'close', text: `So close — "${formed}" is a real word, but it doesn't match the clue.` };
  } else if (nearMiss) {
    state.feedback = { kind: 'close', text: 'So close — that letter can make a real word, but not the one the clue means.' };
  } else if (otherLiarHiding) {
    state.feedback = { kind: 'wrong', text: `"${chosen}" isn't right for this spot — the other liar is still in the word.` };
  } else {
    state.feedback = { kind: 'wrong', text: `"${formed}" isn't a real word. Try another letter.` };
  }
  if (state.mode === 'survival' && state.hearts <= 0) return finishRound(state, false, 'hearts');
  return { type: 'wrong-letter', position, letter: chosen, formed, isReal: nearMiss };
}

/** Advance the round clock; running out of time fails the round. */
export function tick(state, deltaSeconds) {
  if (state.phase !== 'round') return { type: 'ignored' };
  state.timeLeft -= deltaSeconds;
  if (state.timeLeft > 0) return { type: 'ticked', timeLeft: state.timeLeft };
  state.timeLeft = 0;
  state.totalActions += 1;
  loseHeart(state);
  return finishRound(state, false, 'timeout');
}

/** True when the run has no more rounds: hearts gone, or the Daily Dozen is complete. */
export function isRunOver(state) {
  if (state.mode === 'survival') return state.hearts <= 0;
  return state.roundNumber >= DAILY_ROUNDS;
}

/** Move from round feedback to the next round, or to the end screen. */
export function advance(state) {
  if (state.phase !== 'feedback') return { type: 'ignored' };
  if (isRunOver(state)) {
    state.phase = 'end';
    state.feedback = null;
    return { type: 'run-ended' };
  }
  startNextRound(state);
  return { type: 'round-started', roundNumber: state.roundNumber };
}

/** Letter grade for the end screen, by score in Daily and by rounds survived in Survival. */
export function gradeFor(state) {
  if (state.mode === 'daily') {
    if (state.score >= 2400) return 'S';
    if (state.score >= 1800) return 'A';
    if (state.score >= 1200) return 'B';
    if (state.score >= 600) return 'C';
    return 'D';
  }
  if (state.solvedCount >= 15) return 'S';
  if (state.solvedCount >= 11) return 'A';
  if (state.solvedCount >= 8) return 'B';
  if (state.solvedCount >= 5) return 'C';
  return 'D';
}

/** Share of actions that were right, as a whole percent. */
export function accuracyPercent(state) {
  if (state.totalActions === 0) return 100;
  return Math.round((state.correctActions / state.totalActions) * 100);
}
