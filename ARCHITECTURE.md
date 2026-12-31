# How the Chess Trainer is built

Plain JavaScript modules, no framework. Two libraries (chess.js for the rules, chessground for the board) and Stockfish
in a Web Worker. `esbuild` packs the source into a few small files; the source itself runs in a browser as it is.

## Layers

| Folder | What | May use |
|---|---|---|
| `js/*.js` | Chess knowledge, lessons, puzzles, the engine, storage. Knows nothing about the page, so it is tested in Node. | itself |
| `js/lang/` | The translations (Arabic, French, Spanish). English is written in the code: `` T`...` `` | itself |
| `js/app/core/` | Shared state, small helpers, sound, dialogs | `js/*.js` |
| `js/app/{board,coach,game,learn,openings,pages}/` | The running trainer, one file per job | everything below |
| `js/app/router.js`, `controls.js`, `start.js`, `health.js` | Which page is open, the buttons and keys, starting up, what happens when something fails | everything |
| `js/main.js` | The entry point | |

`js/app/core/state.js` lists everything that modules share. A variable that is not in it is private to its file.

## Rules, checked by `npm run check`

- No undefined or unused names, no swallowed mistakes (ESLint, `eslint.config.mjs`).
- Every import points at a file and a name that exist, also those loaded on demand; `core` depends on nothing above it;
  no file of logic is longer than 800 lines (`scripts/structure.mjs`).
- The unit tests in `tests/` pass.

## Things to know before changing something

- After an `await`, check that the game, exercise or page is still the one you started with. He may have gone elsewhere.
- Progress is saved through `store.js` only. It keeps what could not be sent and tries again; nothing else writes storage.
- One search at a time: `engine.search()` queues. A dead or hanging engine is replaced by itself.
- After moving a function to another file, `npm run imports` rewrites the import lines.
- Text in the page goes through `T`. A sentence without a translation is shown in English.

## Commands

    npm install
    npm run check      # lint, structure, unit tests
    npm run imports    # write the import lines of js/app
