// audio.js — tiny synthesized sounds for One Letter Lies.
// No audio files: every sound is a few WebAudio notes, made on the first user gesture
// (browsers refuse sound before that) and silenced by the mute toggle.

let context = null;
let muted = false;

try {
  muted = window.localStorage.getItem('one-letter-lies-muted') === '1';
} catch {
  muted = false;
}

/** True when sound is currently muted. */
export function isMuted() {
  return muted;
}

/** Flip the mute setting and remember it for next visit. */
export function toggleMuted() {
  muted = !muted;
  try {
    window.localStorage.setItem('one-letter-lies-muted', muted ? '1' : '0');
  } catch {
    // Storage can be off; the toggle still works for this visit.
  }
  return muted;
}

function ensureContext() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return context;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  return context;
}

function tone(frequency, startOffset, duration, type = 'sine', volume = 0.12) {
  const ctx = ensureContext();
  if (!ctx || muted) return;
  const start = ctx.currentTime + startOffset;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

/** Short pop when a tile or button is pressed. */
export function playTap() {
  tone(520, 0, 0.07, 'triangle', 0.08);
}

/** Two rising notes when a lying letter is caught. */
export function playLiarFound() {
  tone(660, 0, 0.09, 'triangle', 0.12);
  tone(880, 0.08, 0.12, 'triangle', 0.12);
}

/** Low buzz for a wrong tile or letter. */
export function playWrong() {
  tone(160, 0, 0.16, 'sawtooth', 0.07);
}

/** Two rising notes that bend back down: a real-word decoy, so close. */
export function playAlmost() {
  tone(587, 0, 0.09, 'triangle', 0.11);
  tone(740, 0.09, 0.09, 'triangle', 0.11);
  tone(494, 0.19, 0.16, 'triangle', 0.1);
}

/** A true letter clicks back into place. */
export function playLetterFixed() {
  tone(784, 0, 0.08, 'triangle', 0.12);
  tone(1047, 0.07, 0.12, 'triangle', 0.12);
}

/** A bright sparkle on a streak milestone, just after the solve chime. */
export function playStreakMilestone() {
  tone(1047, 0.3, 0.1, 'triangle', 0.11);
  tone(1319, 0.4, 0.1, 'triangle', 0.11);
  tone(1568, 0.5, 0.18, 'triangle', 0.11);
}

/** Small chime arpeggio when a round is solved; a hot streak lifts the pitch. */
export function playSolve(streak = 0) {
  const lift = Math.pow(2, Math.min(Math.max(streak, 0), 8) / 12);
  tone(523 * lift, 0, 0.1, 'triangle', 0.12);
  tone(659 * lift, 0.09, 0.1, 'triangle', 0.12);
  tone(784 * lift, 0.18, 0.16, 'triangle', 0.12);
  if (streak >= 3) tone(1047 * lift, 0.27, 0.2, 'triangle', 0.12);
}

/** Soft tick for the last seconds of a round. */
export function playTick() {
  tone(980, 0, 0.05, 'square', 0.04);
}

/** Falling notes when a round is failed. */
export function playFail() {
  tone(392, 0, 0.14, 'triangle', 0.1);
  tone(311, 0.13, 0.2, 'triangle', 0.1);
}

/** Little fanfare for the end screen. */
export function playFanfare() {
  tone(523, 0, 0.12, 'triangle', 0.12);
  tone(659, 0.12, 0.12, 'triangle', 0.12);
  tone(784, 0.24, 0.12, 'triangle', 0.12);
  tone(1047, 0.36, 0.24, 'triangle', 0.12);
}
