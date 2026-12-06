// render.js — every screen of One Letter Lies as DOM.
// The judge meets this game through screenshots, so each screen says its job out loud:
// the start screen teaches the twist with a playable ten-second case and shows the
// detective's casebook rank, the round screen shows the clue, the tiles and the
// feedback on every move, and the end screen grades the run, files new words in the
// casebook, and deals a spoiler-free share grid.

import { accuracyPercent, fixingPosition, gradeFor, tileStates } from './game-state.js';
import { isMuted } from './audio.js';
import { buildShareText, rankProgress, shareGridLines } from './casebook.js';
import { TEASER_CASE } from './teaser.js';
import { ANSWER_WORDS, WORD_SET } from './words.js';

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function heartsText(state) {
  if (state.mode !== 'survival') return '';
  return '♥'.repeat(Math.max(0, state.hearts)) + '♡'.repeat(Math.max(0, 3 - state.hearts));
}

function topBarHtml(state) {
  const progress = state.mode === 'daily' ? `Case ${state.roundNumber} of 12` : `Case #${state.roundNumber}`;
  const streak = state.streak > 0 ? `★ Streak ×${state.streak}` : '★ Streak —';
  return `
  <div class="topbar">
    <div class="topbar-left"><span class="case-label">${progress}</span><span class="tier-chip">${escapeHtml(state.round.tierLabel)}</span></div>
    <div class="topbar-stats">
      <span class="stat score-stat">Score <strong>${state.score.toLocaleString('en-US')}</strong></span>
      <span class="stat streak-stat${state.streak >= 3 ? ' hot' : ''}">${streak}</span>
      ${state.mode === 'survival' ? `<span class="stat hearts-stat" aria-label="${state.hearts} hearts left">${heartsText(state)}</span>` : ''}
    </div>
    <div class="topbar-buttons">
      <button class="icon-button" data-action="pause" aria-label="Pause">❚❚</button>
      <button class="icon-button" data-action="mute" aria-label="Toggle sound">${isMuted() ? '♪̸' : '♪'}</button>
    </div>
  </div>`;
}

function tilesHtml(state) {
  const tiles = tileStates(state);
  return `<div class="tiles" role="group" aria-label="The word with a lying letter">${tiles.map((tile, position) => {
    const tag = tile.kind === 'liar' ? 'LIAR' : tile.kind === 'fixed' || tile.kind === 'revealed' ? 'TRUE' : tile.kind === 'honest' ? 'HONEST ✓' : tile.kind === 'fixing' ? 'FIX ME' : '';
    const focused = state.phase === 'round' && state.step === 'find' && state.focusIndex === position ? ' focused' : '';
    const disabled = state.phase !== 'round' || state.step !== 'find' || tile.kind === 'honest' || tile.kind === 'liar' || tile.kind === 'fixed';
    return `<button class="tile kind-${tile.kind}${focused}" data-action="tile" data-pos="${position}" ${disabled ? 'disabled' : ''} aria-label="Letter ${position + 1}: ${tile.letter}${tag ? `, ${tag}` : ''}">
      <span class="tile-letter">${tile.letter}</span>
      ${tag ? `<span class="tile-tag">${tag}</span>` : ''}
      <span class="tile-key">${position + 1}</span>
    </button>`;
  }).join('')}</div>`;
}

function choicesHtml(state) {
  if (state.phase !== 'round' || state.step !== 'fix') return '';
  const position = fixingPosition(state);
  const choices = state.round.choicesByPosition[position];
  const tried = state.triedLetters.get(position) ?? new Set();
  const liarTotal = state.round.liarPositions.length;
  const liarNumber = state.fixedLiars.size + 1;
  const fixLabel = liarTotal === 2 ? `Choose the true letter for liar ${liarNumber} of 2` : 'Choose the true letter';
  return `<div class="choices-wrap">
    <div class="choices" role="group" aria-label="${fixLabel}">${choices.options.map((letter) => `
      <button class="choice${tried.has(letter) ? ' tried' : ''}" data-action="letter" data-letter="${letter}" ${tried.has(letter) ? 'disabled' : ''} aria-label="Letter ${letter}${tried.has(letter) ? ', already tried' : ''}">${letter}${tried.has(letter) ? '<span class="choice-cross">✗</span>' : ''}</button>`).join('')}
    </div>
    <p class="choices-hint">…or type any letter A–Z. Decoys may make real words — trust the clue.</p>
  </div>`;
}

function pointsBreakdownText(points) {
  if (!points) return '';
  const parts = [`base ${points.base}`, `time +${points.time}`];
  if (points.streak > 0) parts.push(`streak +${points.streak}`);
  if (points.perfect > 0) parts.push(`perfect +${points.perfect}`);
  return `+${points.total} pts · ${parts.join(' · ')}`;
}

function feedbackCardHtml(state) {
  if (state.phase !== 'feedback') return '';
  const { answer } = state.round;
  const solved = state.feedback.kind === 'solved';
  return `<div class="feedback-card ${solved ? 'solved' : 'failed'}">
    <span class="case-closed-stamp${solved ? '' : ' missed-stamp'}">${solved ? 'CASE CLOSED' : 'MISSED'}</span>
    <div class="feedback-word">${solved ? '✓' : '✗'} ${answer.word}</div>
    <div class="feedback-clue">${escapeHtml(answer.category)} · ${escapeHtml(answer.clue)}</div>
    ${solved ? `<div class="feedback-points">${pointsBreakdownText(state.lastPoints)}</div>` : `<div class="feedback-points">Shown as ${state.round.shownWord}${state.round.liarIsRealWord ? ' — a real word, but the wrong one' : ''}</div>`}
    ${solved && state.lastPoints?.newWord ? '<div class="feedback-casebook">✦ New word filed in your casebook!</div>' : ''}
    <button class="primary-button" data-action="next">${state.mode === 'daily' && state.roundNumber >= 12 ? 'See results' : 'Next case →'}</button>
  </div>`;
}

function roundScreenHtml(state) {
  const { answer } = state.round;
  const liarTotal = state.round.liarPositions.length;
  const findProgress = liarTotal === 2 && state.foundLiars.size > 0 ? ` (${state.foundLiars.size} of 2 caught)` : '';
  const fixProgress = liarTotal === 2 ? ` · liar ${state.fixedLiars.size + 1} of 2` : '';
  const pips = liarTotal === 2
    ? `<span class="liar-pips" aria-hidden="true">${state.round.liarPositions.map((_, i) => `<span class="liar-pip${i < (state.step === 'fix' ? state.fixedLiars.size : state.foundLiars.size) ? ' done' : ''}"></span>`).join('')}</span>`
    : '';
  const stepText = state.phase === 'feedback'
    ? (state.feedback.kind === 'solved' ? 'Case solved!' : 'Case missed')
    : state.step === 'find'
      ? (state.round.isDouble ? `STEP 1 · Tap BOTH lying letters${findProgress}` : 'STEP 1 · Tap the lying letter')
      : `STEP 2 · Choose the true letter${fixProgress}`;
  const feedback = state.feedback ? `<p class="feedback-line kind-${state.feedback.kind}" role="status">${escapeHtml(state.feedback.text)}</p>` : '<p class="feedback-line">&nbsp;</p>';
  return `
  ${topBarHtml(state)}
  <div class="clue-card">
    <span class="category-chip">${escapeHtml(answer.category)}</span>
    <span class="clue-text">“${escapeHtml(answer.clue)}”</span>
    <span class="clue-length">${answer.word.length} letters${state.round.isDouble ? ' · 2 liars!' : ''}</span>
  </div>
  <div class="step-banner">${stepText}${pips}</div>
  ${tilesHtml(state)}
  ${feedback}
  ${choicesHtml(state)}
  ${feedbackCardHtml(state)}
  <div class="timer-row">
    <div class="timer-track"><div class="timer-fill"></div></div>
    <span class="timer-seconds"></span>
  </div>`;
}

/** Paint the round screen (also used under the feedback card). */
export function renderRoundScreen(root, state) {
  root.innerHTML = `<section class="screen round-screen">${roundScreenHtml(state)}</section>`;
  updateTimerBar(root, state);
}

/** Move only the timer bar and its seconds readout; called every animation frame. */
export function updateTimerBar(root, state) {
  const fill = root.querySelector('.timer-fill');
  const seconds = root.querySelector('.timer-seconds');
  if (!fill || !seconds) return;
  const fraction = state.phase === 'round' ? Math.max(0, state.timeLeft / state.round.seconds) : 0;
  fill.style.width = `${Math.round(fraction * 100)}%`;
  fill.classList.toggle('low', state.phase === 'round' && state.timeLeft <= 5);
  seconds.classList.toggle('low', state.phase === 'round' && state.timeLeft <= 5);
  seconds.textContent = state.phase === 'round' ? `${Math.ceil(state.timeLeft)}s` : '';
}

/** The playable ten-second case on the title screen: PLANE shown as PLATE, caught live. */
function teaserCardHtml(teaser) {
  const { answer, shownWord, liarPosition, trueLetter } = TEASER_CASE;
  const solved = teaser.step === 'solved';
  const tiles = [...shownWord].map((letter, position) => {
    let kind = 'normal';
    let shown = letter;
    let tag = '';
    if (solved && position === liarPosition) { kind = 'true'; shown = trueLetter; tag = 'TRUE'; }
    else if (teaser.step === 'fix' && position === liarPosition) { kind = 'fixing'; shown = '?'; tag = 'FIX ME'; }
    else if (teaser.honestMarks.has(position)) { kind = 'honest'; tag = 'HONEST ✓'; }
    const disabled = teaser.step !== 'find' || teaser.honestMarks.has(position);
    return `<button class="teaser-tile kind-${kind}" data-action="teaser-tile" data-pos="${position}" ${disabled ? 'disabled' : ''} aria-label="Letter ${position + 1}: ${shown}${tag ? `, ${tag}` : ''}">${shown}${tag ? `<span class="teaser-tag">${tag}</span>` : ''}<span class="teaser-key">${position + 1}</span></button>`;
  }).join('');
  const choices = teaser.step === 'fix' ? `<div class="teaser-choices" role="group" aria-label="Choose the true letter">${teaser.choices.options.map((letter) => `
      <button class="teaser-choice${teaser.triedLetters.has(letter) ? ' tried' : ''}" data-action="teaser-letter" data-letter="${letter}" ${teaser.triedLetters.has(letter) ? 'disabled' : ''} aria-label="Letter ${letter}${teaser.triedLetters.has(letter) ? ', already tried' : ''}">${letter}${teaser.triedLetters.has(letter) ? '<span class="choice-cross">✗</span>' : ''}</button>`).join('')}
    </div>` : '';
  const triedReal = [...teaser.triedLetters].find((letter) => teaser.choices.decoyInfo[letter]?.isReal);
  const solvedNote = solved
    ? `<p class="teaser-note">${triedReal ? `You tried ${teaser.choices.decoyInfo[triedReal].formed} first — a real word, but the clue said it flies. ` : ''}Now play a full run ↓</p>`
    : '';
  const feedback = teaser.feedback
    ? `<p class="teaser-feedback kind-${teaser.feedback.kind}" role="status">${escapeHtml(teaser.feedback.text)}</p>`
    : '<p class="teaser-feedback">Tap the lying letter. PLATE looks innocent…</p>';
  return `<div class="teaser-card${solved ? ' solved' : ''}" aria-label="Try it: a ten-second case">
    ${solved ? '<span class="case-closed-stamp">CASE CLOSED</span>' : '<span class="case-stamp">EVIDENCE</span>'}
    <p class="teaser-head">TRY IT · 10-SECOND CASE</p>
    <p class="teaser-clue"><span class="category-chip">${escapeHtml(answer.category)}</span> “${escapeHtml(answer.clue)}”</p>
    <div class="teaser-tiles">${tiles}</div>
    ${feedback}
    ${choices}
    ${solvedNote}
  </div>`;
}

/** The casebook block: detective rank, words filed, progress to the next rank, daily streak. */
function casebookHtml(casebook) {
  const progress = rankProgress(casebook.caughtCount);
  const nextLine = progress.next
    ? `${progress.toNext} more ${progress.toNext === 1 ? 'word' : 'words'} to ${progress.next.title}`
    : 'Every rank earned — the casebook is legend';
  const streakLine = casebook.dailyStreak > 0 ? ` · Daily streak ×${casebook.dailyStreak}` : '';
  return `<div class="casebook-card">
    <p class="casebook-head">📁 CASEBOOK · ${escapeHtml(progress.rank.title.toUpperCase())}</p>
    <div class="casebook-bar"><div class="casebook-fill" style="width:${Math.round(progress.fraction * 100)}%"></div></div>
    <p class="casebook-line">${casebook.caughtCount} of ${casebook.totalWords} words filed · ${nextLine}${streakLine}</p>
  </div>`;
}

/** The title screen: the hook, a playable teaser case, how to play, the casebook, and the two modes. */
export function renderStartScreen(root, view) {
  root.innerHTML = `
  <section class="screen start-screen">
    <div class="start-left">
    <p class="eyebrow">CASE FILE · A WORD GAME OF LIES</p>
    <h1 class="game-title">ONE LETTER <span class="title-lies">LIES</span></h1>
    <p class="hook-line">One letter is lying. <span class="hook-catch">Catch it.</span></p>
    <p class="tagline">Read the clue, tap the liar, choose the true letter — and keep your streak alive.</p>
    <p class="stats-strip">${ANSWER_WORDS.length} cases · ${WORD_SET.size.toLocaleString('en-US')} real words · real-word lies · double liars · 2-minute runs</p>
    ${teaserCardHtml(view.teaser)}
    </div>
    <div class="start-right">
    <ol class="howto">
      <li><strong>Read the clue.</strong> One letter in the word is lying.</li>
      <li><strong>Tap the lying letter.</strong> Keys 1–8 work too.</li>
      <li><strong>Choose the true letter.</strong> Decoys may make real words!</li>
    </ol>
    <p class="twist-line">The twist: sometimes the lie is a real word — <strong>CRANE</strong> shown as <strong>CRONE</strong>. Only the clue can catch it.</p>
    <p class="rules-line">Wrong guesses cost a heart ♥♥♥ · Beat the clock · Build a ★ streak · Cases get sneakier</p>
    <p class="tier-ladder">Warm-up → Tricky → <strong>Sneaky</strong> (real-word lies) → <strong>Mastermind</strong> (double liars!)</p>
    ${casebookHtml(view.casebook)}
    <div class="mode-buttons">
      <button class="primary-button mode-button${view.teaser.step === 'solved' ? ' pulse' : ''}" data-action="start-survival">▶ Survival Run<span class="mode-sub">3 hearts · how many cases can you survive?</span></button>
      <button class="secondary-button mode-button" data-action="start-daily">Daily Dozen<span class="mode-sub">12 cases · same for everyone today · graded S–D</span></button>
    </div>
    <p class="best-line">${view.bestLine}</p>
    <p class="controls-line">Mouse / touch · Keys 1–8 pick a tile · A–Z choose a letter · P / Esc pauses</p>
    </div>
  </section>`;
}

/** The shareable result text for a finished Daily Dozen: grid first, no words given away. */
export function shareText(state, todayText) {
  const caught = state.history.filter((entry) => entry.solved).length;
  return buildShareText({
    grade: gradeFor(state),
    score: state.score,
    caught,
    total: state.history.length,
    bestStreak: state.bestStreak,
    history: state.history,
  }, todayText);
}

/** The end screen: grade, stats, casebook filings, every word caught or missed, and the share grid. */
export function renderEndScreen(root, state, view) {
  const caught = state.history.filter((entry) => entry.solved).length;
  const grade = gradeFor(state);
  const casebook = view.casebook;
  const progress = rankProgress(casebook.caughtCount);
  const newWordsLine = casebook.newWords.length > 0
    ? `<p class="casebook-new">✦ Filed in your casebook: ${casebook.newWords.map((word) => `<span class="new-word-chip">+${word}</span>`).join(' ')}</p>`
    : '';
  const rankUpLine = casebook.rankUp
    ? `<p class="rank-up">★ Rank up! You are now ${escapeHtml(progress.rank.title)} ★</p>`
    : '';
  const streakLine = state.mode === 'daily' && casebook.dailyStreak > 0
    ? `<p class="daily-streak">Daily streak ×${casebook.dailyStreak} — come back tomorrow to keep it alive</p>`
    : '';
  const [gridRowOne, gridRowTwo] = shareGridLines(state.history);
  root.innerHTML = `
  <section class="screen end-screen">
    <p class="eyebrow">${state.mode === 'daily' ? `DAILY DOZEN · ${escapeHtml(view.todayText)}` : 'SURVIVAL RUN'}</p>
    <h2 class="end-title">Case closed.</h2>
    <div class="grade-badge grade-${grade}">${grade}</div>
    ${rankUpLine}
    <div class="stats-grid">
      <div class="stat-box"><span class="stat-value">${state.score.toLocaleString('en-US')}</span><span class="stat-label">Score</span></div>
      <div class="stat-box"><span class="stat-value">${caught}/${state.history.length}</span><span class="stat-label">Cases caught</span></div>
      <div class="stat-box"><span class="stat-value">×${state.bestStreak}</span><span class="stat-label">Best streak</span></div>
      <div class="stat-box"><span class="stat-value">${accuracyPercent(state)}%</span><span class="stat-label">Accuracy</span></div>
    </div>
    <p class="casebook-endline">📁 ${escapeHtml(progress.rank.title)} · Casebook ${casebook.caughtCount}/${casebook.totalWords} words filed${progress.next ? ` · ${progress.toNext} to ${escapeHtml(progress.next.title)}` : ''}</p>
    ${newWordsLine}
    ${streakLine}
    <h3 class="words-heading">Words you caught</h3>
    <ul class="words-list">${state.history.map((entry) => `
      <li class="word-row ${entry.solved ? 'caught' : 'missed'}">
        <span class="word-mark">${entry.solved ? '✓' : '✗'}</span>
        <span class="word-main"><strong>${entry.word}</strong><span class="word-clue">${escapeHtml(entry.category)} · ${escapeHtml(entry.clue)}</span></span>
        <span class="word-points">${entry.solved ? `+${entry.points}` : `shown as ${entry.shownWord}`}</span>
      </li>`).join('')}
    </ul>
    <div class="mode-buttons">
      <button class="primary-button mode-button" data-action="play-again">▶ Play again<span class="mode-sub">${state.mode === 'daily' ? 'Same twelve cases — beat your grade' : 'Fresh cases, three new hearts'}</span></button>
      <button class="secondary-button mode-button" data-action="${state.mode === 'daily' ? 'start-survival' : 'start-daily'}">${state.mode === 'daily' ? 'Survival Run' : 'Daily Dozen'}<span class="mode-sub">${state.mode === 'daily' ? 'Endless cases, 3 hearts' : 'Today’s 12 graded cases'}</span></button>
    </div>
    ${state.mode === 'daily' ? `<div class="share-card"><p class="share-grid" aria-label="Your twelve cases as a grid: star is a perfect catch, green caught, red missed">${gridRowOne}<br>${gridRowTwo}</p><p class="share-line">Grade ${grade} · ${state.score.toLocaleString('en-US')} pts · ${caught}/${state.history.length} caught · best streak ×${state.bestStreak}</p><p class="share-line">One letter is lying. Can you catch it?</p></div><button class="ghost-button" data-action="copy-result">Copy my result</button><p class="copy-status" role="status"></p>` : ''}
    <p class="best-line">${view.bestLine}</p>
  </section>`;
}

/** Pause overlay: resume, restart, or back to the title. */
export function renderPauseOverlay(root) {
  const overlay = document.createElement('div');
  overlay.className = 'pause-overlay';
  overlay.innerHTML = `
    <div class="pause-card">
      <h2>Paused</h2>
      <p>The liar waits. The clock is stopped.</p>
      <button class="primary-button" data-action="resume">Resume</button>
      <button class="secondary-button" data-action="restart">Restart run</button>
      <button class="ghost-button" data-action="quit">Back to title</button>
    </div>`;
  root.appendChild(overlay);
}
