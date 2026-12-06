// shots.js — the screenshot scenes behind ?shot=start|play|fix|end.
// Each scene plays the real rules forward with the real engine (tap the liars,
// choose letters, let the clock run) so the frame is what a short game really
// looks like, and the same seed always gives the same frame.

import { advance, chooseLetter, createRun, fixingPosition, tapTile, tick } from './game-state.js';
import { rankForCaught } from './casebook.js';
import { solvedTeaser } from './teaser.js';
import { ANSWER_WORDS } from './words.js';

/** Solve the current round cleanly after burning a little clock, like a brisk player. */
function solveCurrentRound(state, secondsUsed) {
  tick(state, secondsUsed);
  for (const position of state.round.liarPositions) tapTile(state, position);
  while (fixingPosition(state) !== null) {
    const position = fixingPosition(state);
    chooseLetter(state, state.round.answer.word[position]);
  }
}

/** Let the current round run out of time. */
function failCurrentRound(state) {
  tick(state, state.round.seconds + 1);
}

/** A Survival run five cases in: round 6 on screen, streak alive, clock mid-round. */
function stageRound6(seed) {
  const state = createRun('survival', seed);
  for (let round = 0; round < 5; round += 1) {
    solveCurrentRound(state, 6);
    advance(state);
  }
  tick(state, 5);
  state.focusIndex = Math.floor(state.round.answer.word.length / 2);
  return state;
}

/** Play a survival run forward to its first double-liar case; returns the round it lands on, or null. */
function playToFirstDouble(seed) {
  const state = createRun('survival', seed);
  for (let round = 0; round < 40 && !state.round.isDouble; round += 1) {
    solveCurrentRound(state, 4);
    advance(state);
  }
  return state.round.isDouble ? state : null;
}

/**
 * A Mastermind double-liar case mid-hunt: one liar already caught and marked,
 * one still hiding, progress pips showing 1 of 2. Prefers a double lie that
 * is itself a real word (MARKET hiding as CARPET) — the hunt at its sneakiest —
 * and falls back to the first double case found, then to round 6.
 */
function stagePlay(seed) {
  let fallback = null;
  for (let scanSeed = seed; scanSeed < seed + 40; scanSeed += 1) {
    const state = playToFirstDouble(scanSeed);
    if (!state) continue;
    if (state.round.liarIsRealWord) {
      tick(state, 3);
      tapTile(state, state.round.liarPositions[0]);
      state.focusIndex = Math.floor(state.round.answer.word.length / 2);
      return state;
    }
    if (!fallback) fallback = state;
  }
  const state = fallback ?? stageRound6(seed);
  if (state.round.isDouble) {
    tick(state, 3);
    tapTile(state, state.round.liarPositions[0]);
    state.focusIndex = Math.floor(state.round.answer.word.length / 2);
  }
  return state;
}

/**
 * Step 2 at its best: the liar is caught, a real-word decoy has been tried and
 * refused with the gold near-miss, and at least one more real-word decoy is
 * still on offer — the frame where only the clue can settle it. Scans seeds
 * deterministically for such a fix from round 5 on; falls back to round 6.
 */
function stageFix(seed) {
  for (let scanSeed = seed; scanSeed < seed + 80; scanSeed += 1) {
    const state = createRun('survival', scanSeed);
    for (let round = 1; round <= 12; round += 1) {
      tick(state, 4);
      for (const position of state.round.liarPositions) tapTile(state, position);
      const position = fixingPosition(state);
      const choices = state.round.choicesByPosition[position];
      const realDecoys = Object.keys(choices.decoyInfo).filter((letter) => choices.decoyInfo[letter].isReal);
      if (round >= 5 && realDecoys.length >= 2) {
        chooseLetter(state, realDecoys[0]);
        return state;
      }
      while (fixingPosition(state) !== null) {
        const fixing = fixingPosition(state);
        chooseLetter(state, state.round.answer.word[fixing]);
      }
      advance(state);
    }
  }
  const state = stageRound6(seed);
  for (const position of state.round.liarPositions) tapTile(state, position);
  const position = fixingPosition(state);
  const choices = state.round.choicesByPosition[position];
  const trueLetter = state.round.answer.word[position];
  const decoy = choices.options.find((letter) => letter !== trueLetter && choices.decoyInfo[letter]?.isReal)
    ?? choices.options.find((letter) => letter !== trueLetter);
  if (decoy) chooseLetter(state, decoy);
  return state;
}

/** A finished Daily Dozen: ten cases caught, two missed, grade on the board. */
function stageEnd(seed) {
  const state = createRun('daily', seed);
  for (let round = 1; round <= 12; round += 1) {
    if (round === 4 || round === 9) failCurrentRound(state);
    else solveCurrentRound(state, 5 + (round % 4));
    advance(state);
  }
  return state;
}

/** A lived-in casebook for the title screenshot: a Mastermind Hunter fresh off a rank-up, daily streak alive. */
function stageStartCasebook() {
  return { caughtCount: 121, totalWords: ANSWER_WORDS.length, dailyStreak: 4, newWords: [], rankUp: false };
}

/** The casebook after the staged Daily Dozen: three new filings tip the detective into a rank-up. */
function stageEndCasebook(state) {
  const newWords = state.history.filter((entry) => entry.solved).slice(0, 3).map((entry) => entry.word);
  const caughtCount = 118 + newWords.length;
  return {
    caughtCount,
    totalWords: ANSWER_WORDS.length,
    dailyStreak: 4,
    newWords,
    rankUp: rankForCaught(caughtCount).at > rankForCaught(118).at,
  };
}

/** Best-score line matching the staged play frame (case 18, streak ×17), so the sheet tells one story. */
const STAGED_BEST_LINE = 'Best Survival score: 4,890 · Best streak: ×17';

/** Set up the named scene and report which screen to paint: 'start', 'round' or 'end'. */
export function stageShot(name, seed) {
  if (name === 'play') return { screen: 'round', state: stagePlay(seed) };
  if (name === 'fix') return { screen: 'round', state: stageFix(seed) };
  if (name === 'end') {
    const state = stageEnd(seed);
    return { screen: 'end', state, casebook: stageEndCasebook(state), bestLine: STAGED_BEST_LINE };
  }
  return { screen: 'start', state: null, teaser: solvedTeaser(), casebook: stageStartCasebook(), bestLine: STAGED_BEST_LINE };
}
