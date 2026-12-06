// casebook.js — the detective's long-term record for One Letter Lies.
// Every word a player catches is filed in their casebook for good, and the
// file grows into a rank: Rookie Detective up to Legend of the Casebook.
// This module is pure logic (ranks, merging caught words, the daily streak,
// the spoiler-free share grid); main.js owns the localStorage around it.

/** Detective ranks by distinct words caught, lowest first. */
export const RANKS = [
  { title: 'Rookie Detective', at: 0 },
  { title: 'Sleuth', at: 10 },
  { title: 'Inspector', at: 25 },
  { title: 'Chief Inspector', at: 60 },
  { title: 'Mastermind Hunter', at: 120 },
  { title: 'Legend of the Casebook', at: 200 },
];

/** The rank a casebook with `caughtCount` distinct words has earned. */
export function rankForCaught(caughtCount) {
  let rank = RANKS[0];
  for (const candidate of RANKS) {
    if (caughtCount >= candidate.at) rank = candidate;
  }
  return rank;
}

/** Progress toward the next rank: { rank, next, toNext, fraction } (next is null at the top). */
export function rankProgress(caughtCount) {
  const rank = rankForCaught(caughtCount);
  const next = RANKS.find((candidate) => candidate.at > caughtCount) ?? null;
  if (!next) return { rank, next: null, toNext: 0, fraction: 1 };
  return {
    rank,
    next,
    toNext: next.at - caughtCount,
    fraction: (caughtCount - rank.at) / (next.at - rank.at),
  };
}

/**
 * File a finished run's caught words into the casebook.
 * Returns the merged caught list and the words this run added for the first time.
 */
export function mergeCaughtWords(caughtWords, history) {
  const caught = new Set(caughtWords);
  const newWords = [];
  for (const entry of history) {
    if (entry.solved && !caught.has(entry.word)) {
      caught.add(entry.word);
      newWords.push(entry.word);
    }
  }
  return { caughtWords: [...caught], newWords };
}

/** The calendar day before a YYYY-MM-DD date text, for daily-streak math. */
export function previousDateText(dateText) {
  const [year, month, day] = String(dateText).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day - 1));
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/**
 * Fold a finished Daily Dozen into the daily streak: playing again on the
 * next calendar day extends it, a gap restarts it at one, and replaying the
 * same day leaves it untouched.
 */
export function updateDailyStreak(record, todayText) {
  const streak = record?.dailyStreak ?? 0;
  const last = record?.lastDailyDate ?? '';
  if (last === todayText) return { dailyStreak: Math.max(streak, 1), lastDailyDate: todayText };
  if (last === previousDateText(todayText)) return { dailyStreak: streak + 1, lastDailyDate: todayText };
  return { dailyStreak: 1, lastDailyDate: todayText };
}

/** One spoiler-free square per case: star for a perfect catch, green caught, red missed. */
export function shareSquare(entry) {
  if (!entry.solved) return '🟥';
  return entry.mistakes === 0 ? '⭐' : '🟩';
}

/** The Daily Dozen as two rows of six squares: the run at a glance, no words given away. */
export function shareGridLines(history) {
  const squares = history.map(shareSquare);
  return [squares.slice(0, 6).join(''), squares.slice(6, 12).join('')];
}

/** The shareable result text for a finished Daily Dozen, grid first. */
export function buildShareText({ grade, score, caught, total, bestStreak, history }, todayText) {
  const [rowOne, rowTwo] = shareGridLines(history);
  return `One Letter Lies — Daily Dozen ${todayText}\n${rowOne}\n${rowTwo}\nGrade ${grade} · ${score.toLocaleString('en-US')} pts · ${caught}/${total} caught · best streak ×${bestStreak}\nOne letter is lying. Can you catch it?`;
}
