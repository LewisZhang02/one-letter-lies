// input.js — mouse, touch and keyboard for One Letter Lies.
// Clicks and taps arrive through one delegated listener on data-action attributes.
// Keys: 1–8 tap a tile, arrows move the tile focus, Enter/Space activates it,
// A–Z choose a letter in step 2, and P or Escape pauses (P still picks the letter
// P during step 2, where every letter key belongs to the game). On the title
// screen the same keys play the ten-second teaser case (1–5 tap its tiles,
// A–Z choose its letter), and Enter starts a Survival Run.

/**
 * Attach input to `root`. `getContext()` reports { screen, step, teaserStep, wordLength, focusIndex, paused }
 * so keys can mean the right thing; `dispatch(action)` receives { type, ... } actions.
 */
export function attachInput(root, getContext, dispatch) {
  root.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target || target.disabled) return;
    const action = target.dataset.action;
    if (action === 'tile') dispatch({ type: 'tile', position: Number(target.dataset.pos) });
    else if (action === 'letter') dispatch({ type: 'letter', letter: target.dataset.letter });
    else if (action === 'teaser-tile') dispatch({ type: 'teaser-tile', position: Number(target.dataset.pos) });
    else if (action === 'teaser-letter') dispatch({ type: 'teaser-letter', letter: target.dataset.letter });
    else dispatch({ type: 'action', name: action });
  });

  document.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const context = getContext();
    const code = event.code;

    if (code === 'Escape' || (code === 'KeyP' && context.step !== 'fix')) {
      if (context.screen === 'round') {
        event.preventDefault();
        dispatch({ type: 'action', name: context.paused ? 'resume' : 'pause' });
      }
      return;
    }
    if (context.paused) return;

    if (context.screen === 'start') {
      if (/^Digit[1-5]$/.test(code) || /^Numpad[1-5]$/.test(code)) {
        dispatch({ type: 'teaser-tile', position: Number(code.slice(-1)) - 1 });
        return;
      }
      if (context.teaserStep === 'fix' && /^Key[A-Z]$/.test(code)) {
        dispatch({ type: 'teaser-letter', letter: code.slice(3) });
        return;
      }
      if (code === 'Enter' || code === 'Space') {
        event.preventDefault();
        dispatch({ type: 'action', name: 'start-survival' });
      }
      return;
    }
    if (context.screen === 'end') {
      if (code === 'Enter' || code === 'Space') {
        event.preventDefault();
        dispatch({ type: 'action', name: 'play-again' });
      }
      return;
    }
    if (context.screen !== 'round') return;

    if (context.step === 'feedback') {
      if (code === 'Enter' || code === 'Space') {
        event.preventDefault();
        dispatch({ type: 'action', name: 'next' });
      }
      return;
    }

    if (context.step === 'find') {
      if (/^Digit[1-8]$/.test(code) || /^Numpad[1-8]$/.test(code)) {
        const position = Number(code.slice(-1)) - 1;
        if (position < context.wordLength) dispatch({ type: 'tile', position });
        return;
      }
      if (code === 'ArrowLeft' || code === 'ArrowRight') {
        event.preventDefault();
        const delta = code === 'ArrowLeft' ? -1 : 1;
        const next = Math.min(context.wordLength - 1, Math.max(0, context.focusIndex + delta));
        dispatch({ type: 'focus', index: next });
        return;
      }
      if (code === 'Enter' || code === 'Space') {
        event.preventDefault();
        dispatch({ type: 'tile', position: context.focusIndex });
      }
      return;
    }

    if (context.step === 'fix' && /^Key[A-Z]$/.test(code)) {
      dispatch({ type: 'letter', letter: code.slice(3) });
    }
  });
}
