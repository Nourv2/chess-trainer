// A game against a bot or a person: start, his turn, his move, their move.

import { captureNet, moveFacts, scoreToCp, winPct } from '../../analysis.js';
import { BOTS, FULL_STRENGTH, TRICKY_BLURB, chooseMove } from '../../bots.js';
import * as Course from '../../course.js';
import { t as T } from '../../i18n.js';
import { Chess } from '../../lib.js';
import * as Plan from '../../plan.js';
import * as Teach from '../../teach.js';
import { premoveOn, setStatus, syncBoard } from '../board/board.js';
import { renderMoves } from '../board/demo.js';
import { boardQuestion } from '../board/questions.js';
import { clearThought } from '../coach/ai.js';
import { clearDock, clearLog, say, setShapes } from '../coach/log.js';
import { refreshQuick } from '../coach/quick.js';
import { moveSound, sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { $, side, sleep } from '../core/util.js';
import { renderClock } from './clock.js';
import { endGame } from './end.js';
import { explainRecord, guardPrompt, judge, shouldGuard, showVerdict } from './judge.js';
import { saveLive } from './live.js';
import { watchDrill } from '../learn/drill-demo.js';
import { setMode } from '../learn/review.js';
import { miniJudge, theyLeftBook, trackBook } from '../openings/mini.js';
import { noteOpening } from '../openings/opening-name.js';
import { refreshChrome } from '../router.js';

// When several moves are equally good, teach the simplest one: the capture that wins material now.
export function preferSimple(fen, lines) {
  if (lines.length < 2 || lines[0].score.mate > 0) return lines;
  const top = winPct(scoreToCp(lines[0].score));
  let pick = 0; let bestNet = captureNet(fen, lines[0].uci) || 0;
  lines.forEach((l, i) => {
    if (i === 0 || top - winPct(scoreToCp(l.score)) > 1) return;
    const net = captureNet(fen, l.uci) || 0;
    if (net > bestNet) { bestNet = net; pick = i; }
  });
  return pick === 0 ? lines : [lines[pick], ...lines.filter((_, i) => i !== pick)];
}

export function analyse(fen, movetime = 500) {
  return app.engine.search(fen, { movetime, multipv: 3 }).then((res) => ({ fen, lines: preferSimple(fen, res.lines) }));
}

export const oppLabel = (g) => (g.rival ? g.rival.name : g.drill && !g.drill.bot ? T('Engine (best defence)') : `${g.bot.name} (${g.bot.elo})${g.style === 'tricky' ? T(', tricks') : ''}`);

export function newGame({ botIndex, color, drill, hold, free, style, clock, mini, rival } = {}) {
  app.lastGame = null;
  setMode('game');
  app.review = null; app.replay = null;
  const bot = drill ? (drill.bot != null ? BOTS[drill.bot] : FULL_STRENGTH) : rival ? { name: rival.name, elo: 0, person: true } : BOTS[botIndex];
  const human = drill ? drill.human || 'w' : color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : color;
  const chess = drill ? new Chess(drill.fen) : new Chess();
  app.game = {
    chess, startFen: chess.fen(), human, bot, botIndex, drill: drill || null, free: Boolean(free) && !drill, mini: !drill && mini ? mini : null,
    records: [], oppMoves: [], over: false, busy: false, pre: null,
    hintRung: 0, ladder: null, nudged: false, changedAsked: false, turnMs: 0, forced: (drill && drill.first) || null, // forced: their next move, decided beforehand
    counters: { hints: 0, reveals: 0, takebacks: 0, guardStops: 0, freeOffered: 0, freeTaken: 0, mate1Offered: 0, mate1Taken: 0, asked: 0, askedRight: 0 },
    peakWin: 50, t0: Date.now(), justResumed: false, nullAsked: 0, lastAskedTurn: -9,
    style: !drill && style === 'tricky' ? 'tricky' : 'steady', thinking: false, paused: false, rival: !drill && rival ? rival : null,
    clock: !drill && clock > 0 ? { w: clock * 60000, b: clock * 60000, base: clock, last: 0, warned: false } : null,
  };
  app.orientation = side(human);
  document.body.classList.toggle('rival', Boolean(app.game.rival));
  refreshChrome();
  clearLog();
  $('verdict').replaceChildren();
  $('top-name').textContent = oppLabel(app.game);
  setShapes([], []);
  renderMoves();
  renderClock();
  if (!hold) sound('start');
  if (drill && drill.say) say(drill.say);
  else if (drill) {
    say({
      title: drill.title,
      lines: [drill.group === 'convert' ? T`Win this game in ${drill.limit} moves or fewer. Your opponent is ${bot.name} (${bot.elo}), a strong defender.` : T`Deliver checkmate in ${drill.limit} moves or fewer, against perfect defence. Take-backs are allowed while you practise; it counts once you do it without one.`, drill.tip],
      actions: drill.group === 'mate' ? [{ label: T('Show me how first'), fn: () => { watchDrill(app.game); } }] : [],
    });
  } else if (app.game.mini) {
    const me = human === 'w' ? T('White') : T('Black');
    say(app.game.mini.op ? {
      title: T`${app.game.mini.op.short}: the first ten moves`,
      lines: [T`You are ${me} against ${bot.name} (${bot.elo}), who starts in the book and may leave it at any move, as real opponents do. The game stops after your tenth move.`, T('One job: come out of the opening with at least three knights and bishops developed, your king castled, and nothing lost.')],
      rule: T('Every opening move: centre, develop, castle.'),
    } : {
      title: T('Ten safe moves'),
      lines: [T`You are ${me} against ${bot.name} (${bot.elo}). The game stops after your tenth move.`, T('One job: never leave a piece where it can be taken for nothing. Nothing else counts here, not even winning.')],
      rule: T('Before you let go of a piece: is the square it lands on safe, and what was it guarding?'),
    });
  } else {
    const stage = Plan.STAGES[Math.min(app.data.profile.stage, Plan.STAGES.length) - 1];
    const f = Plan.focus(app.data.games.list);
    const who = T`you are ${human === 'w' ? T('White') : T('Black')} against ${bot.name} (${bot.elo})`;
    if (!app.game.rival) say({ // against a person the coach says only that he will stay silent
      title: app.game.free ? T`Free play: ${who}` : T`Training game: ${who}`,
      lines: [
        app.game.style === 'tricky' ? T`${TRICKY_BLURB} Your weakest square is ${human === 'w' ? 'f2' : 'f7'}: only your king guards it.` : bot.blurb,
        app.game.clock ? T`${app.game.clock.base} minutes each on the clock. It stops while I am talking to you.` : '',
        app.game.free ? T('I stay quiet until you ask me something.')
          : T`${hintBudget()} hints this game, no take-backs. "What changed?" and pings are always free.`,
        !app.game.free && app.data.profile.settings.questions !== false ? T('At the key moments I will ask what their move changed before you play. Answer by tapping the board.') : '',
        app.game.free ? '' : f ? T`Last ${f.games} game${f.games === 1 ? '' : 's'}: "${f.label.toLowerCase()}" came up ${f.count} time${f.count === 1 ? '' : 's'}. That is today's job.` : T`This stage's habit: ${stage.habit}`,
      ],
      rule: f && !app.game.free ? f.rule : undefined,
    });
  }
  refreshQuick();
  if (hold) return;
  if (!drill) { app.store.deleteDoc('live'); app.leftGame = null; } // a new game replaces any unfinished one
  if (app.game.chess.turn() === human) startHumanTurn(app.game); else botTurn(app.game);
}

export const hintBudget = () => Plan.HINT_BUDGET[Math.min(app.data.profile.stage, Plan.HINT_BUDGET.length) - 1];

export function startHumanTurn(g) {
  g.busy = false;
  g.hintRung = 0; g.ladder = null; g.nudged = false; g.changedAsked = false;
  g.turnMs = 0;
  app.pinged = [];
  g.pre = analyse(g.chess.fen());
  g.pre.catch(() => {});
  if (app.mode === 'game') setStatus(T('Your move'));
  syncBoard();
  saveLive(g);
  noteOpening(g);
  coachAsks(g);
  if (premoveOn(g)) app.board.playPremove(); // a move chosen during their turn is played at once, if it is still legal
}

// At the key moments of a training game the coach asks what their move changed, before the learner may move.
async function coachAsks(g) {
  const last = g.oppMoves[g.oppMoves.length - 1];
  if (!last || last.asked) return;
  last.asked = true;
  if (g.free || g.drill || (g.mini && g.mini.op) || app.mode !== 'game') return;
  const o = moveFacts(last.fenBefore, last.uci);
  const q = Teach.threatQuestion(o);
  const turn = g.oppMoves.length;
  if (!Teach.askPolicy(app.data.profile, q, { asked: g.counters.asked, nullAsked: g.nullAsked, lastAskedTurn: g.lastAskedTurn, turn, moveNumber: o.moveNumber })) return;
  const none = q.answers.length === 0;
  g.lastAskedTurn = turn;
  if (none) g.nullAsked += 1;
  g.busy = true;
  setStatus(T('Coach is asking'));
  syncBoard();
  setShapes([{ orig: o.from, dest: o.to, brush: 'paleBlue' }], []);
  const res = await boardQuestion({ title: q.title, lines: [q.prompt], answers: q.answers, nudge: q.nudge, allowNothing: true });
  if (g !== app.game || g.over) return;
  if (app.mode !== 'game') { g.busy = false; return; } // he went to something else
  if (!res.skipped) {
    g.counters.asked += 1;
    if (res.first) g.counters.askedRight += 1;
    Teach.recordSkill(app.data.profile, 'threat', res.first);
    app.store.save('profile');
  }
  say({
    tone: res.ok ? 'good' : !none && q.reveal.hasThreat ? 'bad' : 'info',
    title: res.first ? (none ? T('Right: nothing changed.') : T('Right.')) : res.ok ? T('Yes, that is it.') : res.skipped ? T`What ${o.san} changed` : none ? T('Nothing changed this time.') : T('Here is what changed.'),
    lines: [...q.reveal.lines, !res.ok && !res.skipped && none ? T('That piece is fine. Not every move is a threat, and seeing that is part of the check.') : ''],
    rule: q.reveal.rule, shapes: q.reveal.shapes,
    concept: q.reveal.hasThreat ? 'save' : q.reveal.hasChance ? 'free' : undefined, explain: true,
  });
  g.changedAsked = true;
  g.busy = false;
  setStatus(T('Your move'));
  syncBoard();
}

export async function onGameMove(mv) {
  const g = app.game;
  if (g && g.rival && g.rival.kind === 'local' && g.rival.take && !g.over && g.chess.turn() !== g.human) { g.rival.take(mv); return; } // the other player's move
  if (!g || g.over || g.busy || g.chess.turn() !== g.human) { syncBoard(); return; }
  const fenBefore = g.chess.fen();
  const sansBefore = g.chess.history();
  const ms = g.turnMs;
  let m;
  try { m = g.chess.move(mv); } catch { syncBoard(); return; }
  moveSound(m);
  if (g.rival && g.rival.sent) g.rival.sent(m.from + m.to + (m.promotion || ''));
  trackBook(g, sansBefore, m.san);
  g.busy = true;
  clearThought();
  clearDock();
  $('verdict').replaceChildren();
  setShapes([], []);
  syncBoard(); renderMoves();
  setStatus(g.rival ? T`Turn: ${g.rival.name}` : g.free ? T`${g.bot.name} is thinking` : T('Checking your move'));
  if (g.rival) { // nobody waits for the coach in a game between two people: his verdicts are for afterwards
    g.judging = judge(g, fenBefore, m).then((r) => { if (r) { r.ms = ms; g.records.push(r); } }, () => {});
    afterHumanMove(g);
    return;
  }
  const rec = await judge(g, fenBefore, m);
  if (g !== app.game || g.over) return;
  if (rec) { rec.ms = ms; g.records.push(rec); renderMoves(); if (!g.free) showVerdict(rec); refreshQuick(); }
  if (rec && g.mini) miniJudge(g, rec, shouldGuard(g, rec));
  if (rec && shouldGuard(g, rec)) { guardPrompt(g, rec); return; }
  // A blunder that was not stopped beforehand is explained at once (never in free play, where he asks first).
  if (rec && !g.free && rec.cls === 'blunder' && rec.diag && rec.tag !== 'other') explainRecord(rec);
  afterHumanMove(g);
}

export function afterHumanMove(g) {
  if (g.chess.isGameOver()) { endGame(g); return; }
  if (g.drill && g.chess.history({ verbose: true }).filter((x) => x.color === g.human).length >= g.drill.limit) { endGame(g, { outOfMoves: true }); return; }
  if (g.mini && g.chess.history({ verbose: true }).filter((x) => x.color === g.human).length >= g.mini.cap) { endGame(g, { capped: true }); return; }
  botTurn(g);
}

export async function botTurn(g) {
  g.busy = true; g.thinking = true;
  if (app.mode === 'game') setStatus(g.rival ? T`Turn: ${g.rival.name}` : T`${g.bot.name} is thinking`);
  syncBoard();
  const fen = g.chess.fen();
  const started = Date.now();
  let uci;
  // In an opening exercise they play the book, except that in some runs they leave it early, as a casual player would.
  const theirMoveNo = Math.floor(g.chess.history().length / 2) + 1;
  const book = g.mini && g.mini.op && !(g.mini.leave && theirMoveNo >= g.mini.leave) ? Course.bookMove(g.mini.op, g.chess.history()) : null;
  if (book) {
    try { const b = new Chess(fen).move(book); uci = b.from + b.to + (b.promotion || ''); } catch { uci = null; }
  }
  if (g.forced) { uci = g.forced; g.forced = null; }
  if (!uci && g.rival) {
    // Another person: the move comes from the board (same device) or over the connection (a friend elsewhere).
    while (!uci) {
      const coming = g.rival.next();
      syncBoard(); // on the same device the board now takes their move
      const mv = await coming;
      if (g !== app.game || g.over || !mv) return;
      try { const b = new Chess(fen).move(typeof mv === 'string' ? { from: mv.slice(0, 2), to: mv.slice(2, 4), promotion: mv[4] } : mv); uci = b.from + b.to + (b.promotion || ''); } catch { uci = null; }
    }
  } else if (!uci) {
    try { uci = await chooseMove(app.engine.search.bind(app.engine), fen, g.bot, Math.random, g.style, g.chess.history({ verbose: true }).filter((m) => m.color === g.chess.turn())); } catch { engineDown(); return; }
  }
  const wait = g.rival ? 0 : 500 - (Date.now() - started);
  if (wait > 0) await sleep(wait);
  while (app.demo && g === app.game) await sleep(150); // let what is being shown finish before the board moves on
  g.thinking = false;
  if (g !== app.game || g.over || !uci) return;
  moveSound(g.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }), false);
  g.oppMoves.push({ fenBefore: fen, uci });
  renderMoves();
  if (g.chess.isGameOver()) { g.busy = false; syncBoard(); endGame(g); return; }
  if (!g.rival) theyLeftBook(g, fen, uci);
  startHumanTurn(g);
}

export function engineDown() {
  say({ tone: 'bad', title: T('The chess engine stopped'), lines: [T('Reload the page to start it again. Your saved progress is not affected.')] });
}
