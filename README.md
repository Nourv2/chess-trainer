# Chess Trainer

A free chess coach in the browser. It teaches by asking: bots from 250 to full strength, lessons, puzzles, endgame drills,
28 openings trained up to move ten, famous games, and reviews of your own games. In English, French, Spanish and Arabic.

**Open it: https://nourv2.github.io/chess-trainer/**

- No account needed, no ads. Progress stays in your own browser; sign in only if you want it on other devices.
- Works offline: on an iPhone open it in Safari, tap Share, then Add to Home Screen. Open it once online first.
- Move your progress to another device: Settings, "Your save", copy and paste.

## The code

The site is served from this folder as it is. `js/` and `css/` hold the readable source, `assets/` the packed files the page
loads. [ARCHITECTURE.md](ARCHITECTURE.md) explains how it is built. `npm install && npm run check` checks it.

## Licence

GPL-3.0. It uses chessground and Stockfish (GPL-3.0), chess.js (BSD-2-Clause) and PeerJS (MIT). Puzzles, opening names and
game statistics come from the open Lichess database (CC0). Details: [licenses/NOTICE.txt](licenses/NOTICE.txt).

## How it teaches

The method and the studies behind it: [LEARNING.md](LEARNING.md).
