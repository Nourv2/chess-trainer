// window.__trainer: a handle for the automated tests. Nothing in the trainer uses it.

import { NAME, captureNet, hanging, mateThreats } from '../analysis.js';
import * as Coach from '../coach.js';
import * as Course from '../course.js';
import * as Depth from '../depth.js';
import * as Keep from '../keep.js';
import * as Path from '../lessons.js';
import { Chess } from '../lib.js';
import * as Openings from '../openings.js';
import * as Playout from '../playout.js';
import * as Progress from '../progress.js';
import * as Punish from '../punish.js';
import * as Show from '../show.js';
import * as Teach from '../teach.js';
import * as Timing from '../timing.js';
import { position, premoveOn } from './board/board.js';
import { renderMoves, shownPos } from './board/demo.js';
import { ping } from './board/pings.js';
import { gameQuestion, markHighlights, recsOfDetail, talkNow } from './coach/game-talk.js';
import { showRequest } from './coach/show-me.js';
import { SOUNDS, sound } from './core/sound.js';
import { app } from './core/state.js';
import { importGame, importMany, openImport } from './game/import.js';
import { analyse, newGame, startHumanTurn } from './game/loop.js';
import { openRival } from './game/rival.js';
import { startAny } from './learn/any.js';
import { pickLevel, runCheckup } from './learn/checkup.js';
import { runCourse } from './learn/course-run.js';
import { startDaily } from './learn/daily.js';
import { startLesson } from './learn/lesson.js';
import { nextStep } from './learn/next-step.js';
import { startPlayout, startPunish } from './learn/playout-run.js';
import { startReview, startTheme } from './learn/review.js';
import { startDepth } from './openings/depth-run.js';
import { startOpening } from './openings/learn.js';
import { startMini } from './openings/mini.js';
import { startSurprise } from './openings/surprise.js';
import { accountPanel } from './pages/account.js';
import { openReport, showFromReport } from './pages/report.js';

// For automated checks only.
window.__trainer = {
  get G() { return app.game; }, get R() { return app.review; }, get P() { return app.replay; }, get store() { return app.store; }, get data() { return app.data; }, get engine() { return app.engine; }, newGame, ping, startReview,
  get asking() { return Boolean(app.asking); }, get demoing() { return Boolean(app.demo); }, Teach, startTheme,
  // No questions and no lessons, for checks that only exercise the game mechanics.
  Openings,
  quiet() { app.data.profile.settings.questions = false; app.data.profile.lessons = Object.fromEntries(Teach.THEME_ORDER.map((k) => [k, 1])); app.deepTime = 120; this.noCourse(); },
  // For checks of the older flows: the course is marked finished, so the plan behaves as it did before it existed.
  noCourse() { const c = Course.state(app.data.profile); for (const s of Course.STEPS) c.skip[s.id] = true; },
  Depth, startDepth, Course, get O() { return app.opening; }, startOpening, startSurprise, startMini, runCourse, accountPanel, get account() { return app.store.account; },
  nextLabel() { return nextStep().label; }, Coach, Show,
  get show() { return app.demo ? { i: app.demo.i, n: app.demo.frames.length, playing: app.demo.playing, sandbox: app.demo.sandbox, fen: app.demo.frames[app.demo.i].fen, text: app.demo.frames[app.demo.i].text, shapes: app.demo.frames[app.demo.i].shapes.length, texts: app.demo.frames.map((f) => f.text) } : null; },
  set pace(x) { app.demoPace = x; }, showRequest, get boardFen() { return app.board.getFen(); }, get shapeCount() { return app.board.state.drawable.autoShapes.length; },
  get dock() { return app.dockRow ? [...app.dockRow.children].map((b) => b.textContent) : []; },
  get aside() { return app.asideRow ? [...app.asideRow.children].map((b) => b.textContent) : []; },
  movesAt(fen) { return new Chess(fen).moves({ verbose: true }).map((m) => m.from + m.to); },
  sansAt(fen) { return new Chess(fen).moves(); },
  // What is on the screen, for a learner that is driven from outside (a study of the course): the position, the marks
  // drawn on it and the state of play. It holds nothing that the screen does not show (no answers, no engine lines).
  peek() {
    const pos = shownPos();
    const real = position();
    const st = app.board.state;
    return {
      mode: app.mode, you: pos.you, fen: pos.chess.fen(), story: app.demo ? { i: app.demo.i, n: app.demo.frames.length, playing: app.demo.playing, sandbox: app.demo.sandbox } : null,
      last: st.lastMove || null, shapes: (app.demo ? app.demo.frames[app.demo.i].shapes : [...app.coachShapes, ...app.pingShapes]).map((x) => ({ orig: x.orig, dest: x.dest || null, brush: x.brush || null, mark: x.mark || null })),
      canMove: Boolean(app.demo ? app.demo.sandbox : real.canMove), asking: Boolean(app.asking),
      game: app.game ? { free: Boolean(app.game.free), drill: app.game.drill ? app.game.drill.id : null, mini: app.game.mini ? app.game.mini.id : null, over: app.game.over, busy: Boolean(app.game.busy), thinking: Boolean(app.game.thinking), paused: Boolean(app.game.paused), plies: app.game.chess.history().length, human: app.game.human, lastTheirs: app.game.oppMoves.length ? app.game.oppMoves[app.game.oppMoves.length - 1].uci : null } : null,
      review: app.review ? { source: app.review.source, at: app.review.i + 1, of: app.review.queue.length, done: Boolean(app.review.done), attempts: app.review.attempts || 0, lesson: Boolean(app.review.card && app.review.card.lesson), theme: app.review.card && !app.review.card.mixed ? (app.review.card.lesson || app.review.card.tag) : null, warm: Boolean(app.review.warm) } : null,
      opening: app.opening ? { id: app.opening.op.id, phase: app.opening.phase, line: (app.opening.k || 0) + 1, lines: app.opening.queue.length, at: app.opening.i, of: app.opening.sans ? app.opening.sans.length : 0, busy: Boolean(app.opening.busy) } : null,
      step: (() => { const c = Course.current(app.data.profile); return c ? { id: c.id, n: Course.numberOf(c), title: c.title, standing: Course.standing(c, app.data.profile).text } : null; })(),
    };
  },
  // What a careful look at a position finds, for the same study: which pieces can be won on either side, the checks
  // and the captures. The study decides how much of this its learner gets to see on a given move.
  factsAt(fen, you) {
    const c = new Chess(fen);
    const them = you === 'w' ? 'b' : 'w';
    const moves = c.turn() === you ? c.moves({ verbose: true }) : [];
    const name = (h) => `${NAME[h.type]} on ${h.square}`;
    return {
      mine: hanging(fen, you).map((h) => ({ piece: name(h), by: `${NAME[h.taker.type]} on ${h.taker.square}`, loss: h.gain, defended: h.defenders.length > 0 })),
      theirs: hanging(fen, them).map((h) => ({ piece: name(h), with: `${NAME[h.taker.type]} on ${h.taker.square}`, gain: h.gain, defended: h.defenders.length > 0 })),
      theirMates: mateThreats(fen, them).map((m) => m.san),
      checks: moves.filter((m) => /[+#]/.test(m.san)).map((m) => ({ san: m.san, mate: m.san.endsWith('#') })),
      captures: moves.filter((m) => m.captured).map((m) => ({ san: m.san, takes: NAME[m.captured], net: captureNet(fen, m.from + m.to + (m.promotion || '')) })),
    };
  },
  startAny, Keep, startPlayout, startPunish, startDaily, Playout, Progress, Punish, Timing,
  startLesson, runCheckup, pickLevel, nextStep, Path, analyse, importGame, importMany, openImport, openReport, showFromReport, sound, openRival, set deepTime(ms) { app.deepTime = ms; },
  // Plays every sound once with errors left to surface (sound() itself swallows them), and reports the audio state.
  soundCheck() { for (const k of Object.keys(SOUNDS)) sound(k); return app.audio && app.audio.state;
  },
  get premove() { return { on: premoveOn(app.game), board: app.board.state.premovable.enabled }; },
  get talk() { const t = talkNow(); return t ? { id: t.id, recs: t.recs.map((r) => ({ ply: r.ply, san: r.san, cls: r.cls, mark: r.mark || null, gap: r.gap == null ? null : Math.round(r.gap), drop: Math.round(r.drop) })), running: Boolean(app.talkRun && app.talkRun.busy), i: app.replay ? app.replay.i : null } : null; },
  gameQuestion(q) { const p = gameQuestion(q); return p ? { kind: p.kind, san: p.rec ? p.rec.san : null } : null; },
  markHighlights, recsOfDetail,
  load(fen) { app.game.chess.load(fen); app.game.startFen = fen; app.game.records = []; app.game.oppMoves = []; renderMoves(); startHumanTurn(app.game); },
  // Puts the opponent's move on the board as if the bot had just played it.
  theyPlay(fen, uci) {
    app.game.chess.load(fen); app.game.startFen = fen; app.game.records = [];
    app.game.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    app.game.oppMoves = [{ fenBefore: fen, uci }];
    renderMoves(); startHumanTurn(app.game);
  },
};
