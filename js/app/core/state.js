// What the running trainer knows, in one place. Every module that needs one of these reads and writes it here;
// everything else a module keeps is private to that module.

//
// At most one of game (in mode 'game'), review, opening and replay has the board at a time. An unfinished game stays
// in `game` while he does something else, so he can come back to it.

export const app = {
  /* services, set once by start() */
  engine: undefined, // Stockfish in a worker (engine.js)
  board: undefined, // the chessground instance
  store: undefined, // saves progress (store.js)
  data: undefined, // his progress itself: { profile, games, deck }
  ai: null, // asks Claude, when the page is allowed to
  audio: null, // the AudioContext, once a sound has been wanted
  cloud: null, // the account service of the public website, once loaded

  /* what is going on */
  mode: 'game', // 'game' | 'review' (exercises and openings) | 'replay' (a saved game)
  game: null,
  review: null,
  opening: null, // an opening being learned: { op, queue, k, line, sans, i, chess, phase, slips }
  replay: null,
  importing: null, // games from elsewhere that are being read right now
  leftGame: null, // an unfinished game from an earlier visit that has not been taken up again
  lastGame: null, // the game that has just ended, so the coach can talk about it: { id, detail, recs, g }
  pendingMoments: [], // its key moments, still to be replayed
  afterwards: null, // a message that waits until he is done with what he is doing
  deepTime: 1500, // milliseconds for the second look at each flagged move

  /* the board */
  orientation: 'white',
  coachShapes: [], // arrows and circles from the coach
  pingShapes: [], // and those that answer his pointing
  seenUserShapes: 0,
  pinged: [], // what he pointed at since the last move: [{ a, b }]
  peekAt: null, // the ply of an earlier position he is looking back at
  dropPromo: null, // closes the choice of a promotion piece
  openingNow: null, // the named opening on the board

  /* the board as a story (board/demo.js) */
  demo: null, // { frames, i, playing, box, you, sandbox, stay }
  demoPace: 1, // how long each picture stays: 1 is reading speed
  lastShow: null, // what "show me" means when nothing more is said: { g, ply, run }
  talkRun: null, // the moves being played for an answer about a finished game

  /* the coach's panel */
  asking: null, // a question that waits for a tap on the board
  dockRow: null, // the buttons that decide what happens next
  asideRow: null, // an optional extra that goes with the latest remark
  lastExplain: null, // his last explanation, for "explain simpler" and "go deeper"
  pendingThought: null, // the mistake he is about to explain his thinking on

  /* the pages */
  pickKind: 'plan', // what the menu for a new game is set to: the coach's plan, or free play
  rebinding: false, // waiting for a key press to become the ping key
  waitingNow: [], // games sent to the coach that still wait for review
  reportIds: null, // the games the report page shows
  opBoards: [], // the small boards on the openings page
};
