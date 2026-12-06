// liar-engine.js — round generation for One Letter Lies.
// A round picks an answer word, plants one lying letter in it (two in the deep end),
// and builds the four letter choices for fixing it. The engine's best trick is the
// real-word lie: CRANE shown as CRONE is a real word, so only the clue can catch it.
// Everything here is pure and seeded, so tests and screenshots can replay any round.

import { ANSWER_WORDS, answersInLengthRange, isRealWord } from './words.js';

export const VOWELS = 'AEIOU';
export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Letters from most to least common in English: plain decoys prefer common letters, so every choice looks plausible. */
export const LETTER_FREQUENCY = 'ETAOINSHRDLUCMFWYPVBGKQJXZ';

/** Small deterministic random source (mulberry32): same seed, same rounds. */
export function createRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seed for the Daily Dozen: everyone who plays on a date gets the same twelve rounds. */
export function dailySeed(dateText) {
  let hash = 2166136261;
  for (const ch of String(dateText)) {
    hash ^= ch.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Difficulty by round number: longer words, less time, sneakier lies. */
export function tierForRound(roundNumber) {
  if (roundNumber <= 4) {
    return { tier: 1, label: 'Warm-up', minLength: 4, maxLength: 5, seconds: 20, doubleChance: 0, realLiarChance: 0 };
  }
  if (roundNumber <= 8) {
    return { tier: 2, label: 'Tricky', minLength: 5, maxLength: 6, seconds: 16, doubleChance: 0, realLiarChance: 0.5 };
  }
  if (roundNumber <= 12) {
    // Sneaky is mostly real-word lies, but not every single case: an occasional
    // nonsense lie gives the spelling eye a breather and keeps the clue honest.
    return { tier: 3, label: 'Sneaky', minLength: 5, maxLength: 7, seconds: 15, doubleChance: 0, realLiarChance: 0.85 };
  }
  return { tier: 4, label: 'Mastermind', minLength: 6, maxLength: 8, seconds: 12, doubleChance: 0.3, realLiarChance: 0.7 };
}

/** 'vowel' or 'consonant': lies prefer the same class so they look plausible. */
export function letterClass(letter) {
  return VOWELS.includes(letter) ? 'vowel' : 'consonant';
}

/** The word with one position replaced by `letter`. */
export function wordWithLetter(word, position, letter) {
  return word.slice(0, position) + letter + word.slice(position + 1);
}

function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

function shuffled(rng, items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Liar positions: distinct, and kept apart in double-liar rounds so each lie reads clearly. */
function pickLiarPositions(rng, wordLength, count) {
  const positions = shuffled(rng, [...Array(wordLength).keys()]);
  const chosen = [];
  for (const position of positions) {
    if (chosen.every((other) => Math.abs(other - position) >= 2)) chosen.push(position);
    if (chosen.length === count) break;
  }
  for (const position of positions) {
    if (chosen.length === count) break;
    if (!chosen.includes(position)) chosen.push(position);
  }
  return chosen.sort((a, b) => a - b);
}

/**
 * The four letter choices for fixing one position: the true letter plus three decoys.
 * Decoys that make a real word come first — picking one earns the feedback
 * "CRONE is a real word, but it doesn't match the clue."
 */
export function buildLetterChoices(rng, answerWord, position, liarLetter) {
  const trueLetter = answerWord[position];
  const realDecoys = [];
  const plainDecoys = [];
  for (const letter of ALPHABET) {
    if (letter === trueLetter || letter === liarLetter) continue;
    const formed = wordWithLetter(answerWord, position, letter);
    if (isRealWord(formed)) realDecoys.push(letter);
    else plainDecoys.push(letter);
  }
  // Plain decoys rank by plausibility: same letter class first, then common
  // letters before rare ones (a decoy Z or Q gives itself away), with a
  // little seeded jitter so the same word does not always offer the same set.
  const plainByClass = plainDecoys
    .map((letter) => ({
      letter,
      score: (letterClass(letter) === letterClass(trueLetter) ? 0 : 100)
        + LETTER_FREQUENCY.indexOf(letter) + rng() * 8,
    }))
    .sort((a, b) => a.score - b.score)
    .map((entry) => entry.letter);
  const decoys = [...shuffled(rng, realDecoys), ...plainByClass].slice(0, 3);
  const decoyInfo = {};
  for (const letter of decoys) {
    const formed = wordWithLetter(answerWord, position, letter);
    decoyInfo[letter] = { formed, isReal: isRealWord(formed) };
  }
  return { options: shuffled(rng, [trueLetter, ...decoys]), decoyInfo };
}

/** Every one-letter change of `word` that lands on another real word. */
export function realNeighborOptions(word) {
  const options = [];
  for (let position = 0; position < word.length; position += 1) {
    for (const letter of ALPHABET) {
      if (letter === word[position]) continue;
      const shown = wordWithLetter(word, position, letter);
      if (isRealWord(shown)) options.push({ position, letter, shown });
    }
  }
  return options;
}

/** True when `word` has at least one real one-letter neighbor to lie with. */
export function hasRealNeighbor(word) {
  return realNeighborOptions(word).length > 0;
}

const neighborCountCache = new Map();

/** How many real one-letter neighbors `word` has: its sneakiness, cached per word. */
export function neighborCount(word) {
  if (!neighborCountCache.has(word)) neighborCountCache.set(word, realNeighborOptions(word).length);
  return neighborCountCache.get(word);
}

/**
 * Pick an answer from `pool`. In Sneaky and Mastermind rounds the pick leans
 * toward neighbor-rich words (weight grows with sneakiness, capped), because
 * those words plant real-word lies and offer real-word decoys — the cases
 * where only the clue can settle it. Early tiers pick evenly and stay gentle.
 */
function pickAnswer(rng, pool, tierNumber) {
  if (tierNumber < 3 || pool.length === 0) return pick(rng, pool);
  const weighted = [];
  for (const answer of pool) {
    const weight = 1 + Math.min(neighborCount(answer.word), 5);
    for (let i = 0; i < weight; i += 1) weighted.push(answer);
  }
  return pick(rng, weighted);
}

/** Pick from candidate lies, favoring same-class letters so the lie looks plausible. */
function pickWeightedLie(rng, word, candidates) {
  const weighted = [];
  for (const candidate of candidates) {
    weighted.push(candidate);
    if (letterClass(candidate.letter) === letterClass(word[candidate.position])) weighted.push(candidate, candidate);
  }
  return pick(rng, weighted);
}

/** All single-liar candidates for a word, each flagged by whether the lie is a real word. */
function singleLieCandidates(word) {
  const candidates = [];
  for (let position = 0; position < word.length; position += 1) {
    for (const letter of ALPHABET) {
      if (letter === word[position]) continue;
      const shown = wordWithLetter(word, position, letter);
      candidates.push({ position, letter, shown, isReal: isRealWord(shown) });
    }
  }
  return candidates;
}

/**
 * Build one round. `usedWords` keeps a run from repeating answers until the bank runs dry.
 * The returned round carries everything the state and renderer need, and nothing they must recompute.
 */
export function makeRound(rng, roundNumber, usedWords = new Set()) {
  const tier = tierForRound(roundNumber);
  let pool = answersInLengthRange(tier.minLength, tier.maxLength).filter((a) => !usedWords.has(a.word));
  if (pool.length === 0) pool = answersInLengthRange(tier.minLength, tier.maxLength);
  if (pool.length === 0) pool = ANSWER_WORDS.filter((a) => !usedWords.has(a.word));
  const liarCount = rng() < tier.doubleChance ? 2 : 1;
  const wantRealLiar = rng() < tier.realLiarChance;
  // A real-word lie needs a word that has a real neighbor; choose from those when the tier asks for one.
  if (wantRealLiar && liarCount === 1) {
    const withNeighbor = pool.filter((a) => hasRealNeighbor(a.word));
    if (withNeighbor.length > 0) pool = withNeighbor;
  }
  const answer = pickAnswer(rng, pool, tier.tier);
  const word = answer.word;

  let liarPositions = [];
  let liarLetters = {};
  let shownWord = word;
  let liarIsRealWord = false;
  if (liarCount === 1) {
    const candidates = singleLieCandidates(word);
    const matching = candidates.filter((candidate) => candidate.isReal === wantRealLiar);
    const chosen = pickWeightedLie(rng, word, matching.length > 0 ? matching : candidates);
    liarPositions = [chosen.position];
    liarLetters = { [chosen.position]: chosen.letter };
    shownWord = chosen.shown;
    liarIsRealWord = chosen.isReal;
  } else {
    liarPositions = pickLiarPositions(rng, word.length, 2);
    const [first, second] = liarPositions;
    const matching = [];
    const all = [];
    for (const firstLetter of ALPHABET) {
      if (firstLetter === word[first]) continue;
      for (const secondLetter of ALPHABET) {
        if (secondLetter === word[second]) continue;
        const shown = wordWithLetter(wordWithLetter(word, first, firstLetter), second, secondLetter);
        const combo = { firstLetter, secondLetter, shown, isReal: isRealWord(shown) };
        all.push(combo);
        if (combo.isReal === wantRealLiar) matching.push(combo);
      }
    }
    // Favor same-class letters at both spots, so a double lie still reads
    // like a plausible word instead of random noise.
    const pool = matching.length > 0 ? matching : all;
    const weighted = [];
    for (const combo of pool) {
      const weight = (letterClass(combo.firstLetter) === letterClass(word[first]) ? 3 : 1)
        * (letterClass(combo.secondLetter) === letterClass(word[second]) ? 3 : 1);
      for (let i = 0; i < weight; i += 1) weighted.push(combo);
    }
    const chosen = pick(rng, weighted);
    liarLetters = { [first]: chosen.firstLetter, [second]: chosen.secondLetter };
    shownWord = chosen.shown;
    liarIsRealWord = chosen.isReal;
  }

  const choicesByPosition = {};
  for (const position of liarPositions) {
    choicesByPosition[position] = buildLetterChoices(rng, word, position, liarLetters[position]);
  }

  return {
    roundNumber,
    tier: tier.tier,
    tierLabel: tier.label,
    // Two liars take two fixes, so a double case gets a few extra seconds.
    seconds: tier.seconds + (liarPositions.length === 2 ? 4 : 0),
    answer,
    shownWord,
    liarPositions,
    liarLetters,
    liarIsRealWord,
    isDouble: liarPositions.length === 2,
    choicesByPosition,
  };
}
