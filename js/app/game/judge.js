// Judging a move: how good it was, whether to stop him before a blunder, and what to say.

import { classifyDrop, moveFacts, scoreToCp, winPct } from '../../analysis.js';
import * as Coach from '../../coach.js';
import { t as T } from '../../i18n.js';
import * as Openings from '../../openings.js';
import * as Teach from '../../teach.js';
import { setStatus, syncBoard } from '../board/board.js';
import { rememberShow, renderMoves, showRec } from '../board/demo.js';
import { boardQuestion } from '../board/questions.js';
import { thinkAloud } from '../coach/ai.js';
import { lock, say, setShapes } from '../coach/log.js';
import { app } from '../core/state.js';
import { $, el, mateAgainst, mateFor } from '../core/util.js';
import { bestFactsOf, factsOf } from './live.js';
import { afterHumanMove } from './loop.js';

export async function judge(g, fenBefore, m) {
  const ply = g.chess.history().length; // before any wait: the other player may move meanwhile
  let pre;
  try { pre = await g.pre; } catch { return null; }
  const rec = await judgeAt(fenBefore, m, ply, pre, g.counters);
  if (rec) g.peakWin = Math.max(g.peakWin, rec.winBefore);
  return rec;
}

// Winning chances hardly move in a game that is already lost or already won, so a queen left hanging there would
// pass as a good move. Material is counted as well: a move the engine rates a clear piece worse, and that leaves
// material to be taken, is a mistake whatever the winning chances say.
export function materialGrade(cls, isBest, cpDrop, facts) {
  if (isBest || (cls !== 'good' && cls !== 'inaccuracy')) return cls;
  const lost = Math.max(0, ...facts.newHanging.map((h) => h.gain), facts.capture && facts.capture.net < 0 ? -facts.capture.net : 0);
  if (cpDrop < 250 || lost < 3) return cls;
  return lost >= 5 ? 'blunder' : 'mistake';
}

export const missedMate = (f, n) => ({ tag: 'missed_mate', lines: [n === 1 ? T`You had checkmate in one: ${f.san}.` : T`You had a forced checkmate in ${n} moves, starting with ${f.san}.`], rule: Coach.RULES.missed_mate, shapes: [{ orig: f.from, dest: f.to, brush: 'green' }], better: null, reply: null });

// The verdict on one move: how much it gave up against the best move, and why.
export async function judgeAt(fenBefore, m, ply, pre, counters) {
  if (!pre || pre.fen !== fenBefore || !pre.lines.length) return null;
  const uci = m.from + m.to + (m.promotion || '');
  const best = pre.lines[0];
  let mine = pre.lines.find((l) => l.uci === uci);
  if (!mine) {
    try { mine = (await app.engine.search(fenBefore, { movetime: 250, searchmoves: [uci] })).lines[0]; } catch { mine = null; }
  }
  if (!mine) return null;
  const winBefore = winPct(scoreToCp(best.score));
  const winAfter = Math.min(winBefore, winPct(scoreToCp(mine.score)));
  const drop = winBefore - winAfter;
  const isBest = uci === best.uci;
  const facts = moveFacts(fenBefore, uci);
  const bestFacts = isBest ? facts : moveFacts(fenBefore, best.uci);
  if (!facts || !bestFacts) return null;
  // How far the best move stood above the next best: an "only move" has a wide gap.
  const others = pre.lines.filter((l) => l.uci !== best.uci).map((l) => winPct(scoreToCp(l.score)));
  const rec = {
    ply, fen: fenBefore, san: m.san, uci,
    cls: isBest ? 'best' : classifyDrop(drop), drop, winBefore, winAfter, gap: others.length ? Math.max(0, winBefore - Math.max(...others)) : null,
    best: best.uci, bestSan: bestFacts.san, facts, bestFacts,
    bestExtra: { mateIn: mateFor(best.score) },
    reply: mine.pv[1] || null, replyMate: mateAgainst(mine.score), tag: null, diag: null,
    line: [uci, ...mine.pv.slice(1, 4)], bestLine: best.pv.slice(0, 5),
  };
  rec.cls = materialGrade(rec.cls, isBest, scoreToCp(best.score) - scoreToCp(mine.score), facts);
  if (bestFacts.capture && bestFacts.capture.net > 0) {
    counters.freeOffered += 1;
    if (facts.capture && facts.capture.net > 0) counters.freeTaken += 1;
  }
  if (best.score.mate === 1) {
    counters.mate1Offered += 1;
    if (facts.mate) counters.mate1Taken += 1;
  }
  // A checkmate that was there and not played counts, however well the game stands: the winning chances do not show it.
  const mateIn = best.score.mate > 0 && best.score.mate <= 3 ? best.score.mate : 0;
  const stillMates = mine.score.mate > 0 && mine.score.mate <= mateIn + 1;
  if (mateIn && !isBest && !facts.mate && !stillMates && ['good', 'inaccuracy'].includes(rec.cls)) {
    rec.cls = mateIn <= 2 ? 'mistake' : 'inaccuracy';
    rec.tag = 'missed_mate';
    rec.diag = missedMate(bestFacts, mateIn);
    return rec;
  }
  if (rec.cls === 'mistake' || rec.cls === 'blunder') {
    const lines = { line: [uci, ...mine.pv.slice(1, 8)], bestLine: best.pv.slice(0, 8) };
    rec.diag = Coach.diagnose(facts, { reply: rec.reply, replyMate: rec.replyMate, bestFacts, bestExtra: rec.bestExtra, ...lines });
    // The engine's favourite answer is not always the plain capture. When the move left a piece to be taken and the
    // diagnosis found nothing of his to point at, it is made again with that capture as the answer: the slip he can see.
    const loose = facts.newHanging.slice().sort((a, b) => b.gain - a.gain)[0];
    if (loose && loose.gain >= 2 && !rec.replyMate && ['other', 'missed_tactic', 'missed_capture'].includes(rec.diag.tag)) {
      const plain = Coach.diagnose(facts, { reply: `${loose.taker.square}${loose.square}`, replyMate: null, bestFacts, bestExtra: rec.bestExtra });
      if (plain.tag !== 'other') rec.diag = plain;
    }
    if (facts.stalemate) {
      rec.diag = { tag: 'stalemate', lines: [T('Stalemate: their king is not in check but has no legal move, so the game is a draw.'), T`Better was ${bestFacts.san}.`], rule: Coach.RULES.stalemate, shapes: [], better: null };
    }
    rec.tag = rec.diag.tag;
    // A grade has to be something the coach can point at. When the diagnosis finds nothing concrete (no piece
    // lost, no mate, no tactic allowed, no win missed) and the game was about level before and is still about
    // level after, the engine is only saying the position got somewhat worse, and at this search depth that
    // number is rough. Such a move is a small slip, not a mistake.
    if (rec.tag === 'other' && !rec.replyMate && winBefore <= 65 && winAfter >= 35) {
      rec.cls = 'inaccuracy'; rec.diag = null; rec.tag = null;
    }
  }
  return rec;
}

export function shouldGuard(g, rec) {
  if (g.free) return false; // free play is never interrupted
  if (!app.data.profile.settings.guard || (g.drill && !['convert', 'task'].includes(g.drill.group)) || !rec.diag || rec.tag === 'other') return false;
  return rec.cls === 'blunder' || Coach.GIVEAWAYS.includes(rec.tag) || rec.tag === 'allowed_mate';
}

export async function guardPrompt(g, rec) {
  g.counters.guardStops += 1;
  g.paused = true; // the clock waits while the coach has stopped the game
  if (app.mode === 'game') setStatus(T('Paused'));
  const back = { label: T('Take it back'), primary: true, fn: (b, row) => {
    lock(row);
    g.guard = null;
    g.chess.undo();
    rec.guarded = true;
    if (g.mini) g.mini.pending = null; // taken back: the run is still clean
    renderMoves(); $('verdict').replaceChildren();
    say({ lines: [g.mini ? T('Good. Same position: find a move that passes the check. Taking it back keeps this run clean.') : T('Good. Same position: find a move that passes the check.')] });
    setShapes([], []);
    g.busy = false; g.paused = false; setStatus(T('Your move')); syncBoard();
  } };
  const anyway = { label: T('Play it anyway'), fn: (b, row) => { lock(row); g.paused = false; g.guard = null; if (g.mini && g.mini.pending && !g.mini.broken) g.mini.broken = g.mini.pending; if (g.mini) g.mini.pending = null; afterHumanMove(g); } };
  const punish = Teach.punishLine(rec);
  const watch = punish ? [{ label: T('Show me what happens'), fn: () => showRec(rec, 'punish') }] : [];
  // The choice stays open while he is elsewhere (a puzzle, a replay, the question about resigning) and is put again when he is back.
  g.guard = () => say({ tone: 'warn', title: `${rec.san}: ${Coach.TAG_LABEL[rec.tag].toLowerCase()}`, lines: rec.diag.lines, rule: rec.diag.rule, shapes: rec.diag.shapes, actions: [back, ...watch, anyway] });
  if (app.mode !== 'game') return;
  rememberShow(rec, true);
  const q = app.data.profile.settings.questions !== false ? Teach.guardQuestion(rec) : null;
  if (!q) {
    say({
      tone: 'warn', title: T('Hold on. Are you sure?'),
      lines: [T`Before you commit to ${rec.san}: what can your opponent capture, and do they have a check?`],
      actions: [back, { label: T('Show me why'), fn: (b) => { b.disabled = true; explainRecord(rec, true); } }, anyway],
    });
    return;
  }
  const res = await boardQuestion({ title: T('Hold on'), lines: [q.prompt], answers: q.answers, nudge: q.nudge, skipLabel: T('Tell me'), tone: 'warn' });
  if (g !== app.game || g.over || rec.guarded || app.mode !== 'game') return;
  if (!res.skipped) { Teach.recordSkill(app.data.profile, 'guard', res.first); app.store.save('profile'); }
  say({
    tone: res.ok ? 'good' : 'bad',
    title: res.ok ? T('Right, you see it.') : `${rec.san}: ${Coach.TAG_LABEL[rec.tag].toLowerCase()}`,
    lines: [...rec.diag.lines, Teach.repeatNote(rec.tag, app.data.games.list, g.records)],
    rule: rec.diag.rule, shapes: rec.diag.shapes, concept: Teach.conceptOfTag(rec.tag),
    actions: [back, ...watch, anyway],
  });
}

const MARK = { best: '!', good: '\u2713', inaccuracy: '?!', mistake: '?', blunder: '??' };
export const VERDICT = { best: T('Best move'), good: T('Good move'), inaccuracy: T('Inaccuracy'), mistake: T('Mistake'), blunder: T('Blunder') };
export function showVerdict(rec) {
  const v = $('verdict');
  v.replaceChildren();
  if (!app.data.profile.settings.feedback) return;
  v.append(el('span', `mark ${rec.cls}`, MARK[rec.cls]), el('span', rec.cls, VERDICT[rec.cls]));
  const why = el('button', '', T('Why?'));
  // While the coach has stopped the game over this move, the better move stays hidden.
  why.addEventListener('click', () => explainRecord(rec, Boolean(app.game && app.game.paused && !app.game.over && app.game.records[app.game.records.length - 1] === rec)));
  v.append(why);
}

// pending: the move has not been committed yet (the guard is asking), so the better move stays hidden.
export function explainRecord(rec, pending = false) {
  const mateIn = rec.bestExtra ? rec.bestExtra.mateIn : 0;
  const bestWhy = !pending && rec.best ? Coach.explainGood(bestFactsOf(rec), rec.bestExtra || {}) : null;
  const bestIdea = bestWhy ? Teach.conceptOfMove(bestFactsOf(rec), rec.bestExtra || {}) : null;
  const better = bestWhy && rec.bestLine ? Teach.bestLine(rec.fen, rec.bestLine, mateIn, bestIdea) : null;
  const showBetter = better ? [{ label: rec.cls === 'best' ? T('Show what follows') : T('Show the better move'), fn: () => showRec(rec, 'better') }] : [];
  rememberShow(rec, pending);
  // An opening move that has a name gets it, with what the name stands for.
  const named = rec.ply <= 12 && factsOf(rec) ? Openings.lookup(factsOf(rec).fenAfter) : null;
  const byName = named ? T`This is known as the ${named.name}. ${Openings.about(named.name).idea}` : '';
  if (rec.diag) {
    const punish = Teach.punishLine(rec);
    say({
      tone: 'bad', title: `${rec.san}: ${Coach.TAG_LABEL[rec.tag].toLowerCase()}`,
      lines: [...rec.diag.lines, pending ? '' : rec.diag.better, byName, Teach.repeatNote(rec.tag, app.data.games.list, app.game ? app.game.records : [])],
      rule: rec.diag.rule, shapes: rec.diag.shapes, concept: Teach.conceptOfTag(rec.tag),
      aside: true,
      actions: [
        ...(punish ? [{ label: T('Show me what happens'), fn: () => showRec(rec, 'punish') }] : []),
        ...showBetter,
        ...(app.ai && !pending ? [{ label: T('What I was thinking'), fn: (b) => { b.disabled = true; thinkAloud(rec); } }] : []),
      ],
    });
    return;
  }
  if (rec.cls === 'inaccuracy') {
    const best = bestFactsOf(rec);
    const why = Coach.explainGood(best, rec.bestExtra);
    const concept = Teach.conceptOfMove(best, rec.bestExtra);
    say({ tone: 'hint', title: T`${rec.san}: a small slip`, lines: [T`${rec.bestSan} was a little better.`, ...why.lines, byName], rule: why.rule, shapes: why.shapes, concept: concept || undefined, explain: true, aside: true, actions: showBetter });
    return;
  }
  const extra = rec.cls === 'best' ? rec.bestExtra : {};
  const why = Coach.explainGood(factsOf(rec), extra);
  const concept = Teach.conceptOfMove(factsOf(rec), extra);
  say({
    tone: 'good', title: T`${rec.san}: why it works`, lines: [...why.lines, byName], rule: why.rule, shapes: why.shapes,
    spot: concept ? Teach.CONCEPTS[concept].spot : undefined, concept: concept || undefined, explain: true,
    aside: true, actions: rec.cls === 'best' && better && better.length > 1 && concept ? showBetter : [],
  });
}
