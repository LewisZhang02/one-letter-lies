// main.js — boot, screens and the clock for One Letter Lies.
// Screens: start (title, the playable ten-second teaser case, and the
// detective's casebook rank), round (a case in progress, with its feedback
// card), end (grade, stats, casebook filings and the share grid). The
// animation loop only moves the timer bar; full re-renders happen on game
// events. The casebook (caught words, daily streak) persists in localStorage.
//
// ?seed=N fixes the cases. ?shot=start|play|fix|end (with &seed=N) stages that
// scene instead of running the loop and sets window.__shotReady for a screenshot.

import { advance, chooseLetter, createRun, tapTile, tick } from './game-state.js';
import { dailySeed } from './liar-engine.js';
import { renderEndScreen, renderPauseOverlay, renderRoundScreen, renderStartScreen, shareText, updateTimerBar } from './render.js';
import { attachInput } from './input.js';
import { playAlmost, playFail, playFanfare, playLetterFixed, playLiarFound, playSolve, playStreakMilestone, playTick, playWrong, toggleMuted } from './audio.js';
import { mergeCaughtWords, rankForCaught, updateDailyStreak } from './casebook.js';
import { createTeaser, teaserChooseLetter, teaserTapTile } from './teaser.js';
import { ANSWER_WORDS } from './words.js';
import { stageShot } from './shots.js';

const FEEDBACK_SECONDS = 2.6;
const BEST_SURVIVAL_KEY = 'one-letter-lies-best-survival';
const BEST_STREAK_KEY = 'one-letter-lies-best-streak';
const CASEBOOK_KEY = 'one-letter-lies-casebook-v1';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const root = document.getElementById('app');
const status = document.getElementById('status');

function todayText() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function readNumber(key) {
  try {
    return Number.parseInt(window.localStorage.getItem(key) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function writeNumber(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off; bests then last this visit only.
  }
}

function bestLine() {
  const best = readNumber(BEST_SURVIVAL_KEY);
  const streak = readNumber(BEST_STREAK_KEY);
  if (best === 0) return 'No cases closed yet — your first liar awaits.';
  return `Best Survival score: ${best.toLocaleString('en-US')} · Best streak: ×${streak}`;
}

/** Load the casebook (caught words and daily streak); a fresh detective starts empty. */
function loadCasebook() {
  try {
    const raw = JSON.parse(window.localStorage.getItem(CASEBOOK_KEY) ?? 'null');
    if (raw && Array.isArray(raw.caughtWords)) {
      return {
        caughtWords: raw.caughtWords.filter((word) => typeof word === 'string'),
        dailyStreak: raw.dailyStreak | 0,
        lastDailyDate: typeof raw.lastDailyDate === 'string' ? raw.lastDailyDate : '',
      };
    }
  } catch {
    // Storage can be off; the casebook then lasts this visit only.
  }
  return { caughtWords: [], dailyStreak: 0, lastDailyDate: '' };
}

function saveCasebook(casebook) {
  try {
    window.localStorage.setItem(CASEBOOK_KEY, JSON.stringify(casebook));
  } catch {
    // Storage can be off; the casebook then lasts this visit only.
  }
}

/** The casebook as the screens read it: counts, rank inputs, and this run's filings. */
function casebookView(casebook, extra = {}) {
  return {
    caughtCount: casebook.caughtWords.length,
    totalWords: ANSWER_WORDS.length,
    dailyStreak: casebook.dailyStreak,
    newWords: [],
    rankUp: false,
    ...extra,
  };
}

function baseView() {
  return { bestLine: bestLine(), todayText: todayText() };
}

function announce(message) {
  if (status) status.textContent = message;
}

function runShot(name) {
  document.body.classList.add('shot');
  const seed = name === 'end' && !Number.isInteger(seedParam)
    ? dailySeed(todayText())
    : (Number.isInteger(seedParam) ? seedParam : 35);
  const scene = stageShot(name, seed);
  const shotView = { ...baseView(), ...(scene.bestLine ? { bestLine: scene.bestLine } : {}) };
  if (scene.screen === 'start') renderStartScreen(root, { ...shotView, teaser: scene.teaser, casebook: scene.casebook });
  else if (scene.screen === 'end') renderEndScreen(root, scene.state, { ...shotView, casebook: scene.casebook });
  else renderRoundScreen(root, scene.state);
  let painted = 0;
  function paint() {
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = 'start';
  let state = null;
  let paused = false;
  let feedbackLeft = 0;
  let lastTickSecond = -1;
  let lastFrame = performance.now();
  let teaser = createTeaser();
  const casebook = loadCasebook();
  let lastCasebookView = casebookView(casebook);

  function view() {
    return {
      ...baseView(),
      teaser,
      casebook: screen === 'end' ? lastCasebookView : casebookView(casebook),
    };
  }

  function showStart() {
    screen = 'start';
    state = null;
    paused = false;
    teaser = createTeaser();
    renderStartScreen(root, view());
    announce('One Letter Lies. One letter is lying. Try the ten-second case, or choose a mode to play.');
  }

  function startRun(mode) {
    const seed = mode === 'daily'
      ? dailySeed(todayText())
      : (Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296));
    state = createRun(mode, seed, new Set(casebook.caughtWords));
    screen = 'round';
    paused = false;
    feedbackLeft = 0;
    lastTickSecond = -1;
    renderRoundScreen(root, state);
    announce(`Case 1. ${state.round.answer.category}: ${state.round.answer.clue}. Tap the lying letter.`);
  }

  function finishRun() {
    screen = 'end';
    if (state.mode === 'survival' && state.score > readNumber(BEST_SURVIVAL_KEY)) writeNumber(BEST_SURVIVAL_KEY, state.score);
    if (state.bestStreak > readNumber(BEST_STREAK_KEY)) writeNumber(BEST_STREAK_KEY, state.bestStreak);
    const rankBefore = rankForCaught(casebook.caughtWords.length);
    const merged = mergeCaughtWords(casebook.caughtWords, state.history);
    casebook.caughtWords = merged.caughtWords;
    if (state.mode === 'daily') Object.assign(casebook, updateDailyStreak(casebook, todayText()));
    saveCasebook(casebook);
    const rankAfter = rankForCaught(casebook.caughtWords.length);
    lastCasebookView = casebookView(casebook, { newWords: merged.newWords, rankUp: rankAfter.at > rankBefore.at });
    renderEndScreen(root, state, view());
    playFanfare();
    announce(`Run over. Score ${state.score}.`);
  }

  function afterFeedback() {
    const event = advance(state);
    if (event.type === 'run-ended') {
      finishRun();
      return;
    }
    feedbackLeft = 0;
    lastTickSecond = -1;
    renderRoundScreen(root, state);
    announce(`Case ${state.roundNumber}. ${state.round.answer.category}: ${state.round.answer.clue}.`);
  }

  function buzz(pattern) {
    try { navigator.vibrate?.(pattern); } catch { /* vibration is a bonus, never a blocker */ }
  }

  function onRoundEvent(event) {
    if (event.type === 'liar-found') { playLiarFound(); buzz(15); }
    else if (event.type === 'letter-fixed') { playLetterFixed(); buzz(15); }
    else if (event.type === 'wrong-tile') { playWrong(); buzz(40); }
    else if (event.type === 'wrong-letter') { if (event.isReal) playAlmost(); else playWrong(); buzz(40); }
    else if (event.type === 'round-solved') {
      playSolve(state.streak);
      if (state.streak > 0 && state.streak % 5 === 0) playStreakMilestone();
      buzz([20, 40, 20]);
    }
    else if (event.type === 'round-failed') { playFail(); buzz(80); }
    else if (event.type === 'ignored') return;
    if (state.phase === 'feedback') feedbackLeft = FEEDBACK_SECONDS;
    renderRoundScreen(root, state);
    if (state.feedback) announce(state.feedback.text);
  }

  function copyResult() {
    const text = shareText(state, todayText());
    const statusEl = root.querySelector('.copy-status');
    const done = () => { if (statusEl) statusEl.textContent = 'Copied! Paste it anywhere.'; };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => { if (statusEl) statusEl.textContent = text; });
    } else if (statusEl) {
      statusEl.textContent = text;
    }
  }

  function onTeaserEvent(event) {
    if (event.type === 'liar-found') { playLiarFound(); buzz(15); }
    else if (event.type === 'wrong-tile') { playWrong(); buzz(40); }
    else if (event.type === 'wrong-letter') { if (event.isReal) playAlmost(); else playWrong(); buzz(40); }
    else if (event.type === 'round-solved') { playSolve(1); buzz([20, 40, 20]); }
    else if (event.type === 'ignored') return;
    renderStartScreen(root, view());
    if (teaser.feedback) announce(teaser.feedback.text);
  }

  function dispatch(action) {
    if (action.type === 'teaser-tile') {
      if (screen === 'start') onTeaserEvent(teaserTapTile(teaser, action.position));
      return;
    }
    if (action.type === 'teaser-letter') {
      if (screen === 'start') onTeaserEvent(teaserChooseLetter(teaser, action.letter));
      return;
    }
    if (action.type === 'tile') {
      if (screen === 'round' && !paused) onRoundEvent(tapTile(state, action.position));
      return;
    }
    if (action.type === 'letter') {
      if (screen === 'round' && !paused) onRoundEvent(chooseLetter(state, action.letter));
      return;
    }
    if (action.type === 'focus') {
      if (screen === 'round' && state.phase === 'round' && state.step === 'find') {
        state.focusIndex = action.index;
        renderRoundScreen(root, state);
      }
      return;
    }
    const name = action.name;
    if (name === 'start-survival') startRun('survival');
    else if (name === 'start-daily') startRun('daily');
    else if (name === 'play-again') startRun(state.mode);
    else if (name === 'next') { if (screen === 'round' && state.phase === 'feedback') afterFeedback(); }
    else if (name === 'pause') {
      if (screen === 'round' && !paused) {
        paused = true;
        renderPauseOverlay(root);
        announce('Paused.');
      }
    } else if (name === 'resume') {
      paused = false;
      renderRoundScreen(root, state);
      announce('Playing.');
    } else if (name === 'restart') startRun(state.mode);
    else if (name === 'quit') showStart();
    else if (name === 'mute') {
      toggleMuted();
      if (screen === 'round') renderRoundScreen(root, state);
    } else if (name === 'copy-result') copyResult();
  }

  attachInput(root, () => ({
    screen,
    step: state ? (state.phase === 'feedback' ? 'feedback' : state.step) : 'none',
    teaserStep: teaser.step,
    wordLength: state ? state.round.answer.word.length : 0,
    focusIndex: state ? state.focusIndex : 0,
    paused,
  }), dispatch);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'round' && !paused && state.phase === 'round') {
      paused = true;
      renderPauseOverlay(root);
    }
  });

  function frame(now) {
    requestAnimationFrame(frame);
    const delta = Math.min((now - lastFrame) / 1000, 0.25);
    lastFrame = now;
    if (screen !== 'round' || paused || !state) return;
    if (state.phase === 'round') {
      const event = tick(state, delta);
      if (event.type === 'ticked') {
        updateTimerBar(root, state);
        const second = Math.ceil(state.timeLeft);
        if (second <= 5 && second !== lastTickSecond) {
          lastTickSecond = second;
          playTick();
        }
      } else if (event.type === 'round-failed') {
        onRoundEvent(event);
      }
    } else if (state.phase === 'feedback') {
      feedbackLeft -= delta;
      if (feedbackLeft <= 0) afterFeedback();
    }
  }

  showStart();
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
