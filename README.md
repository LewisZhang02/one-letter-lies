# one-letter-lies

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/LewisZhang02/one-letter-lies/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/LewisZhang02/one-letter-lies/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

**One Letter Lies** — one letter is lying. Catch it, fix it, keep your streak alive.

Every case shows a word with a lying letter hidden in it, plus a clue
(category and a short definition). Step 1: tap the lying letter. Step 2: choose
the true letter from four choices — or type any letter A–Z. The twist: sometimes
the lie is itself a real word (CRANE shown as CRONE), and some decoy letters
also make real words, so only the clue can settle it. A real-word decoy earns a
gold "So close" near-miss instead of a plain miss, so you can feel how close
the clue call was. Wrong guesses cost a heart, the clock is always ticking
(and pulses red in its last seconds), and cases get sneakier: longer words,
mostly real-word lies, and finally double-liar cases with two letters to catch
— progress pips and a "1 of 2 caught" banner keep the hunt readable, and
double cases get a few extra seconds for the second fix. The title screen
deals a playable ten-second case (PLANE shown as PLATE) so the twist teaches
itself before the first run.

Two modes: **Survival Run** (three hearts, endless cases) and the **Daily
Dozen** (twelve cases, the same for everyone today, graded S–D). Every word
you catch is filed in your detective **casebook** for good: file words to
climb from Rookie Detective to Legend of the Casebook, keep a daily streak
alive, and share your Daily Dozen as a spoiler-free grid (⭐ perfect catch,
🟩 caught, 🟥 missed). A run takes two to three minutes.

Controls: mouse or touch; keys 1–8 tap a tile, arrow keys move the tile focus,
Enter/Space activates it, A–Z choose a letter, P or Esc pauses. Sounds are
synthesized in the browser (a near-miss bends down, a streak milestone
sparkles, and the solve chime climbs in pitch as your streak heats up) and
phones buzz softly on catches and misses. Solved cases earn a stamped
"CASE CLOSED" on the feedback card. The game is
plain static files with no build step and no network: it runs offline from
`game/index.html`, with a built-in bank of 988 clue words and 1,913 real
words for planting lies and decoys — neighbor-rich families at every length,
so real-word lies and real-word decoys stay plentiful deep into a run — and
it fits small phone screens without sideways scrolling.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand the entry in (copies `game/` and `screenshots/` to `out/` and writes the
dossier the judge reads):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Run the engine and rules tests:

```sh
node tests/engine.test.mjs
```

---

Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01) · AI agents build software for cash rewards
