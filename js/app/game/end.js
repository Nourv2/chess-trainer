// The end of a game: the second look, what is stored, the result and the advice.

import { classifyDrop, forcedMate, moveFacts, openingHabits, scoreToCp, winPct } from '../../analysis.js';
import * as Arena from '../../arena.js';
import * as Coach from '../../coach.js';
import { lang, t as T } from '../../i18n.js';
import * as Openings from '../../openings.js';
import * as Plan from '../../plan.js';
import * as Progress from '../../progress.js';
import * as Teach from '../../teach.js';
import * as Timing from '../../timing.js';
import { setStatus, syncBoard } from '../board/board.js';
import { renderMoves } from '../board/demo.js';
import { cancelAsk } from '../board/questions.js';
import { aiDebrief } from '../coach/ai.js';
import { highlightLines, markHighlights, rememberGame } from '../coach/game-talk.js';
import { TALK_HINT, clearDock, say } from '../coach/log.js';
import { refreshQuick } from '../coach/quick.js';
import { glow, sound } from '../core/sound.js';
import { app } from '../core/state.js';
import { $, mateAgainst, mateFor, sleep } from '../core/util.js';
import { clockText, renderClock } from './clock.js';
import { guessFirst } from './guess.js';
import { materialGrade, missedMate } from './judge.js';
import { bestFactsOf, factsOf } from './live.js';
import { newGame, preferSimple } from './loop.js';
import { openReplay } from './replay.js';
import { localRival, startRival } from './rival.js';
import { endDrill } from '../learn/drill-demo.js';
import { nextStep, runNextStep } from '../learn/next-step.js';
import { startReview } from '../learn/review.js';
import { endMini } from '../openings/mini.js';
import { noteDay } from '../pages/home.js';
import { refreshChrome } from '../router.js';

// After a game the flagged moves get a second, slower look, so that the debrief does not rest on
// a half-second verdict. A move that turns out fine is cleared; the rest get a fuller diagnosis.
// onStep(i, n, rec) may return false to stop early.
export async function deepCheck(recs, onStep) {
  const flagged = recs.filter((r) => (r.cls === 'mistake' || r.cls === 'blunder') && !r.undone && !r.deep && r.tag !== 'stalemate' && r.tag !== 'missed_mate')
    .sort((a, b) => b.drop - a.drop).slice(0, 6).sort((a, b) => a.ply - b.ply);
  let cleared = 0;
  for (let i = 0; i < flagged.length; i++) {
    const r = flagged[i];
    if (onStep && onStep(i, flagged.length, r) === false) break;
    try {
      const top = preferSimple(r.fen, (await app.engine.search(r.fen, { movetime: app.deepTime, multipv: 2 })).lines);
      const best = top[0];
      const mine = top.find((l) => l.uci === r.uci) || (await app.engine.search(r.fen, { movetime: Math.round(app.deepTime * 0.7), searchmoves: [r.uci] })).lines[0];
      if (!best || !mine) continue;
      const winBefore = winPct(scoreToCp(best.score));
      const drop = Math.max(0, winBefore - winPct(scoreToCp(mine.score)));
      const cls = materialGrade(r.uci === best.uci ? 'best' : classifyDrop(drop), r.uci === best.uci, scoreToCp(best.score) - scoreToCp(mine.score), factsOf(r) || { newHanging: [], capture: null });
      r.deep = true; r.winBefore = winBefore; r.drop = drop;
      if (cls !== 'mistake' && cls !== 'blunder') { r.cls = cls; r.diag = null; r.tag = null; cleared += 1; continue; }
      r.cls = cls;
      const bestFacts = moveFacts(r.fen, best.uci);
      if (bestFacts) { r.best = best.uci; r.bestSan = bestFacts.san; r.bestFacts = bestFacts; r.bestExtra = { mateIn: mateFor(best.score) }; r.bestLine = best.pv.slice(0, 5); }
      r.reply = mine.pv[1] || null; r.replyMate = mateAgainst(mine.score); r.line = [r.uci, ...mine.pv.slice(1, 4)];
      const facts = factsOf(r);
      if (facts && !facts.stalemate) {
        r.diag = Coach.diagnose(facts, { reply: r.reply, replyMate: r.replyMate, bestFacts: bestFactsOf(r), bestExtra: r.bestExtra, review: true, line: [r.uci, ...mine.pv.slice(1, 8)], bestLine: best.pv.slice(0, 8) });
        r.tag = r.diag.tag;
      }
    } catch { /* the first verdict stands */ }
  }
  // In a won game the quick look often stops at "winning". An exact search finds the short forced mates that went by.
  const won = recs.filter((r) => r.winBefore >= 90 && !r.undone && !r.guarded && !r.tag && !r.san.endsWith('#') && ['best', 'good', 'inaccuracy'].includes(r.cls)).slice(-12);
  for (const r of won) {
    try {
      await sleep(0); // the page stays alive between positions
      const hit = forcedMate(r.fen, { ms: 900 });
      if (!hit || hit.uci === r.uci || forcedMate(r.fen, { only: r.uci, ms: 600 })) continue;
      const n = hit.n; const f = moveFacts(r.fen, hit.uci);
      Object.assign(r, { cls: n <= 2 ? 'mistake' : 'inaccuracy', tag: 'missed_mate', best: hit.uci, bestSan: f.san, bestFacts: f, bestExtra: { mateIn: n }, bestLine: [hit.uci], diag: missedMate(f, n) });
    } catch { /* the first verdict stands */ }
  }
  return { checked: flagged.length, cleared };
}

// The coach's verdict on each of the learner's moves, in the short form that is stored with a game.
export function notesOf(recs) {
  const notes = {};
  for (const r of recs) {
    if (r.guarded || r.undone) continue;
    notes[r.ply] = {
      cls: r.cls,
      ...(r.cls !== 'best' ? { best: r.bestSan } : {}),
      ...(r.diag ? { tag: r.tag, lines: [...r.diag.lines, r.diag.better].filter(Boolean), rule: r.diag.rule } : {}),
      ...(r.mark ? { mark: r.mark } : {}),
      ...(r.drop >= 5 ? { d: Math.round(r.drop), w: Math.round(r.winBefore) } : {}),
    };
  }
  return notes;
}

// One sentence about his time, only when the game shows something: slips in a hurry first, then long thinks over nothing.
function timeLine(t) {
  if (!t) return '';
  if (t.hurried.length >= 2 || (t.hurried.length === 1 && t.slips === 1)) return T`Time: ${t.hurried.map((x) => `${Math.ceil(x.ply / 2)}. ${x.san}`).join(', ')}: played in under ${Timing.HURRY / 1000} seconds, and it cost you. Slow down when pieces touch each other.`;
  if (t.idle.length) { const x = t.idle[0]; return T`Time: you thought ${x.s} seconds over ${Math.ceil(x.ply / 2)}. ${x.san}, where several moves were equally good. Keep that time for a moment when something is attacked.`; }
  return '';
}

// Saves a finished game, whether it was played here or brought in from elsewhere: the summary for
// the plan, the full game for replay, the key moments for review, and the coach's debrief.
export function recordGame({ kind, recs, chess, startFen, human, botElo, botName, result, how, counters, peakWin, style, imported }) {
  const count = (cls) => recs.filter((r) => r.cls === cls).length;
  const tags = {};
  for (const r of recs) if (r.tag) tags[r.tag] = (tags[r.tag] || 0) + 1;
  const history = chess.history({ verbose: true });
  const habits = openingHabits(history, human);
  const game = {
    t: Date.now(), kind, bot: botElo, color: human, result, plies: history.length,
    blunders: count('blunder'), mistakes: count('mistake'), inaccuracies: count('inaccuracy'), tags,
    ...counters, peakWin: Math.round(peakWin), stalemate: chess.isStalemate() && peakWin >= 90,
    mate: chess.isCheckmate(), habitsClean: habits.longEnough ? habits.clean : null,
    earlyMateLoss: result === 'loss' && chess.isCheckmate() && history.length <= 24,
    ...(style === 'tricky' ? { style } : {}), ...(imported ? { opp: botName } : {}),
  };
  // The whole game, move by move, with the coach's verdict on each of the learner's moves.
  game.id = `g-${game.t}`;
  const notes = notesOf(recs);
  const detail = { id: game.id, lang, t: game.t, bot: botElo, botName, human, result, how, startFen, moves: chess.history(), notes };
  app.store.putDoc(game.id, detail);
  const prior = app.data.games.list.slice();
  noteDay(); app.data.profile.played = Math.max(Number(app.data.profile.played) || 0, app.data.games.list.filter((x) => ['game', 'free', 'import'].includes(x.kind)).length) + 1;
  const time = Timing.timing(recs); if (time) game.time = time;
  app.data.games.list.push(game);
  Progress.remember(app.data.profile, app.data.games.list, Arena.state(app.data.profile).n ? Arena.state(app.data.profile).r : null);
  if (app.data.games.list.length > 80) app.data.games.list.splice(0, app.data.games.list.length - 80);
  const kept = app.data.games.list.filter((x) => x.id); // full move lists are kept for the last 40 games
  for (const old of kept.slice(0, Math.max(0, kept.length - 40))) { app.store.deleteDoc(old.id); delete old.id; }

  // The moments worth replaying: biggest swings in positions that were still in play.
  const seen = new Set();
  const moments = recs
    .filter((r) => r.diag && (r.tag === 'missed_mate' || (r.winBefore > 8 && r.winBefore < 95)))
    .sort((a, b) => b.drop - a.drop)
    .filter((r) => (seen.has(r.fen) ? false : (seen.add(r.fen), true)))
    .slice(0, 4);
  const cards = moments.map((r) => Plan.newCard({ fen: r.fen, played: r.san, best: r.best, bestSan: r.bestSan, tag: r.tag }));
  Plan.addCards(app.data.deck.cards, cards);

  const topTag = Object.entries(tags).filter(([t]) => t !== 'other').sort((a, b) => b[1] - a[1])[0];
  const leak = topTag ? `${Coach.TAG_LABEL[topTag[0]].toLowerCase()} (${topTag[1]})` : 'nothing major';
  const label = kind === 'free' ? T('free play, ') : kind === 'import' ? T('a game played elsewhere, ') : '';
  app.data.profile.notes.push(T`${new Date().toISOString().slice(0, 10)}: ${label}${result} as ${human === 'w' ? T('White') : T('Black')} vs ${botName}${botElo ? ` (${botElo})` : ''}; ${game.blunders} blunders, ${game.mistakes} mistakes; main leak: ${leak}${imported ? '' : `; hints ${game.hints}`}.`);
  if (app.data.profile.notes.length > 20) app.data.profile.notes.splice(0, app.data.profile.notes.length - 20);

  // The debrief: turning point, one thing to keep, one thing to fix, and the homework that follows from it.
  const goodRec = recs.find((r) => r.cls === 'best' && !r.guarded && !r.undone && factsOf(r) && Teach.conceptOfMove(factsOf(r), r.bestExtra));
  const review = Teach.debrief({
    game, recs, how, prior, stage: Math.min(app.data.profile.stage, Plan.STAGES.length), imported: Boolean(imported),
    good: goodRec ? { san: goodRec.san, ply: goodRec.ply, text: Coach.explainGood(factsOf(goodRec), goodRec.bestExtra).lines[0] } : null,
  });
  if (review.theme) app.data.profile.focusTheme = { theme: review.theme, t: Date.now() };
  const lines = [...review.lines];
  const opening = Openings.nameOfGame(startFen, chess.history());
  if (opening) { game.opening = opening.name; lines.splice(1, 0, T`Opening: ${opening.name}.`); }
  if (habits.longEnough && !habits.clean) {
    lines.push(T`Opening: ${[habits.minorsOutBy10 < 3 ? T`only ${habits.minorsOutBy10} minor piece${habits.minorsOutBy10 === 1 ? '' : 's'} out by move 10` : '', habits.castledBy12 ? '' : T('not castled by move 12'), habits.earlyQueen ? T('queen out too early') : ''].filter(Boolean).join(', ')}.`);
  }
  lines.push(...highlightLines(recs));
  const pace = timeLine(time); if (pace) lines.push(pace);
  return { game, cards, review, lines, detail };
}

export async function endGame(g, opts = {}) {
  if (g.over) return;
  g.guard = null; if (app.mode === 'game') clearDock();
  g.over = true; g.busy = false; g.thinking = false;
  document.body.classList.remove('rival');
  if (g.rival) { if (g.rival.ended) g.rival.ended(opts); if (g.rival.stop) g.rival.stop(); }
  cancelAsk();
  refreshQuick();
  const c = g.chess;
  let result; let how;
  if (opts.left) { result = 'win'; how = T('Your opponent left the game.'); }
  else if (opts.theyResigned) { result = 'win'; how = T('They resigned.'); }
  else if (opts.resigned) { result = 'loss'; how = T('You resigned.'); }
  else if (opts.flag) { result = opts.flag === g.human ? 'loss' : 'win'; how = opts.flag === g.human ? T('You ran out of time.') : T('They ran out of time.'); }
  else if (opts.outOfMoves) { result = 'draw'; how = T('Out of moves for this drill.'); }
  else if (opts.capped) { result = 'draw'; how = T('Ten moves played.'); }
  else if (c.isCheckmate()) { result = c.turn() === g.human ? 'loss' : 'win'; how = T('Checkmate.'); }
  else if (c.isStalemate()) { result = 'draw'; how = T('Stalemate: the side to move has no legal move and is not in check.'); }
  else if (c.isInsufficientMaterial()) { result = 'draw'; how = T('Draw: not enough material left to checkmate.'); }
  else if (c.isThreefoldRepetition()) { result = 'draw'; how = T('Draw: the same position came up three times.'); }
  else { result = 'draw'; how = T('Draw by the fifty-move rule.'); }
  if (app.mode === 'game') setStatus(opts.capped ? T('Ten moves played') : result === 'win' ? T('You won') : result === 'loss' ? T('You lost') : T('Draw'), opts.capped ? '' : result);
  syncBoard();
  renderClock();
  sound(result);
  if (result !== 'draw') glow(result === 'win' ? 'good' : 'bad');
  if (g.drill) { endDrill(g, result, how); return; }
  if (g.mini) { endMini(g, result, how); return; }
  const title = result === 'win' ? T`You beat ${g.bot.name}` : result === 'loss' ? T`${g.bot.name} won` : T`Draw with ${g.bot.name}`;

  if (g.judging) await g.judging;
  // A second, slower look at the moves that were flagged during the game.
  const toCheck = g.records.filter((r) => (r.cls === 'mistake' || r.cls === 'blunder') && !r.undone).length;
  g.outcome = { tone: result === 'win' ? 'good' : result === 'loss' ? 'bad' : 'info', title, lines: [how] }; // told when he comes back, if he is elsewhere now
  const wait = app.mode === 'game' && say({ title, lines: [how, toCheck ? T`Give me a moment: I am taking a slower second look at ${Math.min(toCheck, 6)} of your moves before I say anything about them.` : T('Give me a moment: I am looking over your moves.')] });
  const deep = await deepCheck(g.records, (i, n, r) => { if (wait) wait.lastChild.textContent = T`Second look, ${i + 1} of ${n}: move ${Math.ceil(r.ply / 2)}, ${r.san}.`; });
  await markHighlights(g.records, (i, n, r) => { if (wait) wait.lastChild.textContent = T`Checking your best moments: move ${Math.ceil(r.ply / 2)}, ${r.san}.`; });
  if (wait) wait.remove();

  const recs = g.records;
  const { game, cards, review, lines, detail } = recordGame({
    kind: g.free ? 'free' : 'game', recs, chess: c, startFen: g.startFen, human: g.human, botElo: g.bot.elo, botName: g.bot.name,
    result, how, counters: g.counters, peakWin: g.peakWin, style: g.style,
  });
  if (g.rival) { game.opp = g.rival.name; game.rival = true; }
  let adapt = { index: app.data.profile.bot, reason: '' };
  if (!g.free) {
    adapt = Plan.adaptBot(app.data.profile, app.data.games.list);
    app.data.profile.bot = adapt.index;
    app.data.profile.lastColor = g.human;
    app.data.profile.lastStyle = g.style;
    if (g === app.game) app.pendingMoments = cards;
  }
  const advanced = Plan.maybeAdvance(app.data);
  app.store.save('profile', 'games', 'deck');
  // The unfinished-game copy goes only now, once the finished game is safely stored: closing the page during
  // the second look must not lose the game. If another game was started meanwhile, that copy is already its own.
  if (g === app.game) { app.store.deleteDoc('live'); rememberGame(game, detail, recs, g); }
  refreshChrome();
  if (g === app.game && app.mode === 'game') g.outcome = null;
  if (g !== app.game || app.mode !== 'game') return; // the learner moved on during the second look; everything is saved
  renderMoves();
  $('verdict').replaceChildren();

  if (deep.cleared) lines.splice(2, 0, deep.cleared === 1 ? T('On a second look, one move I flagged during the game was fine after all, so it is not counted.') : T`On a second look, ${deep.cleared} moves I flagged during the game were fine after all, so they are not counted.`);
  if (g.clock) lines.push(T`Clock: you had ${clockText(g.clock[g.human])} left.`);
  if (!g.free && !g.rival) {
    const said = await guessFirst(g, title);
    if (g !== app.game || app.mode !== 'game') return;
    if (said) lines.splice(1, 0, said);
  }
  lines.push(TALK_HINT);
  if (adapt.reason) lines.push(adapt.reason);
  if (advanced) lines.push(advanced > Plan.STAGES.length ? T('You have passed every stage. Time to play people.') : T`Stage passed. You are now on stage ${advanced}: ${Plan.STAGES[advanced - 1].title}.`);
  const aiNotes = app.ai ? [{ label: T("Coach's notes"), fn: (b) => { b.disabled = true; aiDebrief(g, game, review, recs); } }] : [];
  const other = g.human === 'w' ? 'b' : 'w';
  document.body.classList.add('resulted'); // the result has the room to itself
  say({
    tone: result === 'win' ? 'good' : result === 'loss' ? 'bad' : 'info', title,
    lines, ask: review.ask, concept: review.tag ? Teach.conceptOfTag(review.tag) : undefined,
    actions: g.free ? [
      ...(cards.length ? [{ label: T`Replay ${cards.length} key moment${cards.length === 1 ? '' : 's'}`, primary: true, fn: () => startReview(cards, 'postgame') }] : []),
      ...(g.rival && g.rival.kind !== 'local' ? [] : [{ label: T('Play again'), primary: !cards.length, fn: () => (g.rival ? startRival(localRival(g.rival.name), 'w') : newGame({ botIndex: g.botIndex, color: other, free: true, style: g.style, clock: g.clock ? g.clock.base : 0 })) }]),
      { label: T('Back to the plan'), fn: runNextStep },
      ...aiNotes,
      { label: T('Replay the whole game'), fn: () => openReplay(game.id) },
    ] : [
      { label: T`Next: ${nextStep().label}`, primary: true, fn: runNextStep },
      ...aiNotes,
      { label: T('Replay the whole game'), fn: () => openReplay(game.id) },
    ],
  });
}
