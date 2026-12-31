// Questions about a finished game, answered by playing the moves on the board.

import { NAME, moveFacts, scoreToCp, winPct } from '../../analysis.js';
import * as Coach from '../../coach.js';
import { t as T } from '../../i18n.js';
import { Chess } from '../../lib.js';
import * as Openings from '../../openings.js';
import * as Plan from '../../plan.js';
import * as Teach from '../../teach.js';
import { clearThought, coachTools, skillLines } from './ai.js';
import { say, setShapes, youSay } from './log.js';
import { refreshQuick } from './quick.js';
import { moveSound } from '../core/sound.js';
import { app } from '../core/state.js';
import { $, el, mateFor, side, sleep } from '../core/util.js';
import { VERDICT } from '../game/judge.js';
import { bestFactsOf, factsOf } from '../game/live.js';
import { RESULT, seek } from '../game/replay.js';
import { setMode } from '../learn/review.js';

// Asked about a game that is over, the coach answers on the board: the game is put back at the move in
// question and played through (their move before it, his move, what it led to, what was there instead),
// and the position stays up so he can step around it. "Go deeper" adds the best moments of the game:
// brilliant moves he found, and brilliant moves he could have found.

// The line that names the better move, in whichever language it was written.
const BETTER = [/^Better was /, new RegExp(`^${T`Better was ${'\u0001'}.`.split('\u0001')[0].replace(/[.*+?^${}()|[\]\\\u2066]/g, '')}`)];
const isBetter = (l) => BETTER.some((x) => x.test(l));
const whyParts = (rec) => {
  const all = rec.diag ? [...rec.diag.lines, rec.diag.better].filter(Boolean) : [];
  return { wrong: all.filter((l) => !isBetter(l)), better: all.find(isBetter) || '' };
};
const moveNo = (rec) => Number(rec.fen.split(' ')[5]) || Math.ceil(rec.ply / 2);
export const askHint = () => (talkNow() ? T('Ask about this game') : app.ai ? T('Ask about this position') : T('Ask what a chess word or opening means'));

// Material a move gives up on purpose: a piece left where it can be won, or a capture that loses on the exchange.
const sacOf = (f) => (!f || f.mate ? 0 : Math.max(0, ...f.newHanging.filter((h) => h.type !== 'p').map((h) => h.gain), f.capture && f.capture.net < 0 ? -f.capture.net : 0));
const sacText = (f) => {
  const h = f.newHanging.filter((x) => x.type !== 'p').sort((a, b) => b.gain - a.gain)[0];
  return h ? T`your ${NAME[h.type]} on ${h.square} where it can be taken` : T('more material on the square than you win there');
};

// The best moments of a game, each checked with a slower search before it gets its name.
//   brilliant: his move was the best one, and it gave up material that could not safely be taken
//   great:     the only good move in the position, not an obvious one, and he found it
//   missed:    a brilliant move was there and he played something else
export async function markHighlights(recs, onStep) {
  const cand = [];
  for (const r of recs) {
    if (r.marked || r.guarded || r.undone) continue;
    r.mark = null;
    const after = r.winBefore - r.drop;
    const elsewhere = r.gap == null ? r.winBefore : r.winBefore - r.gap; // what the next best move would have kept: a sacrifice in a game already won is not brilliant
    if (r.cls === 'best' || r.drop < 2) {
      const f = factsOf(r);
      if (!f) continue;
      if (sacOf(f) >= 2 && after >= 50 && elsewhere <= 92) cand.push({ r, kind: 'brilliant', order: 0 });
      else if (r.gap != null && r.gap >= 20 && after >= 40 && !f.mate && new Chess(r.fen).moves().length > 2
        && !(f.capture && f.capture.net >= 0 && !(r.bestExtra && r.bestExtra.mateIn))) cand.push({ r, kind: 'great', order: 2 });
    } else if (r.drop >= 5 && r.winBefore >= 55 && elsewhere <= 92) {
      const bf = bestFactsOf(r);
      if (bf && sacOf(bf) >= 2 && (r.gap == null || r.gap >= 8)) cand.push({ r, kind: 'missed', order: 1 });
    }
  }
  cand.sort((a, b) => a.order - b.order || (b.r.gap || 0) - (a.r.gap || 0));
  const list = cand.slice(0, 4);
  const win = (l) => winPct(scoreToCp(l.score));
  for (let i = 0; i < list.length; i++) {
    const { r, kind } = list[i];
    if (onStep && onStep(i, list.length, r) === false) break;
    try {
      const lines = (await app.engine.search(r.fen, { movetime: app.deepTime, multipv: 2 })).lines.slice().sort((a, b) => win(b) - win(a));
      const top = lines[0];
      if (!top) continue;
      const second = lines.find((l) => l.uci !== top.uci);
      const gap = second ? win(top) - win(second) : 0;
      if (kind === 'missed') {
        if (top.uci === r.best && gap >= 8 && win(top) >= 60) { r.mark = 'missed'; r.bestLine = top.pv.slice(0, 6); r.bestExtra = { mateIn: mateFor(top.score) }; }
        continue;
      }
      const mine = lines.find((l) => l.uci === r.uci) || (await app.engine.search(r.fen, { movetime: Math.round(app.deepTime * 0.7), searchmoves: [r.uci] })).lines[0];
      if (!mine || win(top) - win(mine) > 3) continue;
      if (kind === 'brilliant' && win(mine) >= 50) { r.mark = 'brilliant'; r.bestLine = mine.pv.slice(0, 6); }
      else if (kind === 'great' && top.uci === r.uci && gap >= 15) { r.mark = 'great'; r.bestLine = mine.pv.slice(0, 6); }
    } catch { /* no name without the check */ }
  }
  for (const r of recs) r.marked = true;
}

// One line each for the summary after a game.
export function highlightLines(recs) {
  const of = (m) => recs.filter((r) => r.mark === m && !r.guarded && !r.undone);
  const out = [];
  for (const r of of('brilliant')) out.push(T`Brilliant: move ${moveNo(r)}, ${r.san}. A sacrifice that works.`);
  for (const r of of('great').slice(0, 2)) out.push(T`Great find: move ${moveNo(r)}, ${r.san}. It was the only good move.`);
  for (const r of of('missed').slice(0, 2)) out.push(T`A brilliant move was there on move ${moveNo(r)}: ${r.bestSan}.`);
  return out;
}

export function rememberGame(game, detail, recs, g) {
  app.lastGame = { id: game.id, detail, recs: recs.filter((r) => !r.guarded && !r.undone), g: g || null, deeper: false };
  refreshQuick();
}

// A stored game's notes, turned back into move records as far as they go (no engine lines are kept in storage).
export function recsOfDetail(detail) {
  const c = new Chess(detail.startFen); const out = [];
  for (let i = 0; i < detail.moves.length; i++) {
    const fen = c.fen();
    let m;
    try { m = c.move(detail.moves[i]); } catch { break; }
    const note = detail.notes[i + 1];
    if (!note || m.color !== detail.human) continue;
    const uci = m.from + m.to + (m.promotion || '');
    let best = null;
    if (note.best) { try { const b = new Chess(fen).move(note.best); best = b.from + b.to + (b.promotion || ''); } catch { best = null; } }
    out.push({
      ply: i + 1, fen, san: m.san, uci, cls: note.cls, drop: note.d != null ? note.d : ({ blunder: 20, mistake: 12, inaccuracy: 6 }[note.cls] || 0), winBefore: note.w != null ? note.w : 50,
      best: best || uci, bestSan: note.best || m.san, tag: note.tag || null, mark: note.mark || null, marked: true, gap: null,
      diag: note.lines ? { tag: note.tag, lines: note.lines, rule: note.rule, shapes: [], better: null } : null,
      reply: null, replyMate: null, line: null, bestLine: [best || uci], facts: null, bestFacts: null, bestExtra: {},
    });
  }
  return out;
}

// The finished game a question would be about right now, or null.
export function talkNow() {
  if (app.mode === 'replay' && app.replay) {
    if (app.lastGame && app.lastGame.id === app.replay.detail.id) return app.lastGame;
    if (!app.replay.talk) app.replay.talk = { id: app.replay.detail.id, detail: app.replay.detail, recs: recsOfDetail(app.replay.detail), g: null, deeper: false };
    return app.replay.talk;
  }
  if (app.mode !== 'game' || !app.lastGame) return null;
  if (app.game && !app.game.over && app.lastGame.g !== app.game && (app.game.drill || app.game.chess.history().length)) return null; // a game in progress comes first
  return app.lastGame;
}

// Whether a typed question is about the game that has just ended, and which part of it.
export function gameQuestion(q) {
  const talk = talkNow();
  if (!talk) return null;
  const t = q.toLowerCase();
  const personal = /\b(i|my|me|we|did|was|were|game|played|went|happened?)\b/.test(t);
  if (!personal && /^(what is|what's|whats|what are|what does|define|meaning of)\b/.test(t) && (Openings.define(q).length || Openings.find(q).length)) return null;
  // a move number, or a move of the game written the way it was played
  const num = t.match(/\bmove\s*#?\s*(\d{1,3})\b/) || t.match(/\b(\d{1,3})(?:st|nd|rd|th)\s+move\b/) || q.match(/\b(\d{1,3})\s*\.{1,3}\s*[A-Za-z]/);
  if (num) {
    const rec = talk.recs.find((r) => moveNo(r) === Number(num[1]));
    if (rec) return { kind: 'rec', rec };
  }
  const bare = (s) => s.replace(/[+#]/g, '');
  for (const s of q.match(/(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|\b[a-h][1-8](?:=[QRBN])?|O-O(?:-O)?)[+#]?/g) || []) {
    const mine = talk.recs.find((r) => bare(r.san) === bare(s));
    if (mine) return { kind: 'rec', rec: mine };
    const i = talk.detail.moves.findIndex((m) => bare(m) === bare(s)); // one of their moves: show his answer to it
    const next = i >= 0 ? talk.recs.find((r) => r.ply === i + 2) : null;
    if (next) return { kind: 'rec', rec: next };
  }
  if (/brilliant|genius|sacrific|great moves?|best moves|highlights?/.test(t)) return { kind: 'highlights' };
  if (/\b(best|good|well|right|proud|nice|strong(est)?)\b/.test(t)) return { kind: 'best' };
  if (/\bopening\b|first moves|\bthe start\b|beginning/.test(t)) return { kind: 'opening' };
  if (/checkmated?\b|\bmated?\b|how did (it|the game|this) end|\bthe end\b|\bending\b|last moves?|\bfinish/.test(t)) return { kind: 'end' };
  if (/\b(game|moves?|moved|play(ed)?|los[est]|lost|losing|loss|won|win|winning|wrong|mistakes?|blunder(s|ed)?|errors?|worst|bad|turn(ed|ing)?|better|instead|miss(ed)?|show|replay|again|happened?|should i|could i|did i|went)\b/.test(t)) return { kind: 'worst' };
  return null;
}

// Which moves to put on the board for a question, and what to say first.
function showPlan(talk, pick) {
  const recs = talk.recs;
  const flagged = recs.filter((r) => r.cls === 'blunder' || r.cls === 'mistake').sort((a, b) => b.drop - a.drop);
  const worst = flagged[0] || recs.filter((r) => r.cls === 'inaccuracy').sort((a, b) => b.drop - a.drop)[0] || null;
  const marked = recs.filter((r) => r.mark === 'brilliant' || r.mark === 'great');
  const tactical = recs.filter((r) => r.cls === 'best' && factsOf(r) && Teach.conceptOfMove(factsOf(r), r.bestExtra || {})).sort((a, b) => (b.gap || 0) - (a.gap || 0));
  const best = marked[0] || tactical[0] || recs.find((r) => r.cls === 'best') || null;
  const n = talk.detail.moves.length;
  if (pick.kind === 'rec') return { recs: [pick.rec], lines: [] };
  if (pick.kind === 'opening') {
    let to = 0;
    for (let k = 1; k <= Math.min(n, 24); k++) if (Openings.lookup(fenAt(talk, k))) to = k;
    const entry = Openings.nameOfGame(talk.detail.startFen, talk.detail.moves);
    if (!entry || !to) return { recs: [], stretch: { from: 0, to: Math.min(n, 8) }, lines: [T('This game left the named openings at once, so here are its first moves.')] };
    const info = Openings.about(entry.name);
    return { recs: [], stretch: { from: 0, to }, lines: [T`The opening was the ${entry.name}.`, info.idea, info.forYou ? T`For you: ${info.forYou}` : ''], opening: entry };
  }
  if (pick.kind === 'end') return { recs: [], stretch: { from: Math.max(0, n - 4), to: n }, lines: [T`How it ended: ${talk.detail.how}`] };
  if (pick.kind === 'best') {
    return best ? { recs: [best], lines: [] } : { recs: worst ? [worst] : [], lines: [T('None of your moves in this game was the engine\'s first choice in a position that mattered, so there is no best move to show.')] };
  }
  if (pick.kind === 'highlights') {
    const found = recs.filter((r) => r.mark === 'brilliant').concat(recs.filter((r) => r.mark === 'great').slice(0, 2));
    const missed = recs.filter((r) => r.mark === 'missed').slice(0, 2);
    const count = (k, word) => `${k} ${word}${k === 1 ? '' : 's'}`;
    if (found.length || missed.length) {
      const b = found.filter((r) => r.mark === 'brilliant').length; const g = found.length - b;
      return {
        recs: [...found, ...missed].sort((x, y) => x.ply - y.ply), highlights: true,
        lines: [[b ? T`You played ${count(b, 'brilliant move')}` : '', g ? `${b ? 'and found' : T('You found')} ${count(g, 'only-move')}` : ''].filter(Boolean).join(' ') + (b || g ? '.' : ''),
          missed.length ? T`${count(missed.length, 'brilliant move')} ${missed.length === 1 ? 'was' : 'were'} there for you and went unplayed.` : ''].filter(Boolean),
      };
    }
    const chance = flagged.find((r) => ['missed_mate', 'missed_capture', 'missed_tactic'].includes(r.tag)) || null;
    const show = [best && best !== chance ? best : null, chance].filter(Boolean).sort((x, y) => x.ply - y.ply);
    return {
      recs: show, highlights: true,
      lines: [T('No brilliant move was played in this game, and none was there to find: no position called for a sacrifice.'),
        show.length ? T`What comes closest: ${[best && show.includes(best) ? T('your strongest move') : '', chance ? T('the biggest chance that got away') : ''].filter(Boolean).join(T(', and '))}.` : ''].filter(Boolean),
    };
  }
  // the turning point
  if (worst) return { recs: [worst], lines: [] };
  return { recs: best ? [best] : [], stretch: best ? null : { from: Math.max(0, n - 4), to: n }, lines: [T('There was no turning point of your making: you made no mistake big enough to change the game.')] };
}

// The position after `ply` moves of the game.
function fenAt(talk, ply) {
  const c = new Chess(talk.detail.startFen);
  for (let i = 0; i < ply && i < talk.detail.moves.length; i++) { try { c.move(talk.detail.moves[i]); } catch { break; } }
  return c.fen();
}

// What is known about one of his moves, in words, for the AI coach.
function momentFacts(talk, rec) {
  const you = talk.detail.human;
  const { wrong, better } = whyParts(rec);
  const told = (fen, ucis) => {
    const c = new Chess(fen); const s = [];
    for (const u of ucis) {
      const n = Teach.narrate(c.fen(), u, you);
      if (!n) break;
      try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; }
      s.push(n.text);
    }
    return s.join(' ');
  };
  const name = rec.mark === 'brilliant' ? T('BRILLIANT (the best move, and a sacrifice that works)') : rec.mark === 'great' ? T('GREAT (the only good move, and he found it)') : VERDICT[rec.cls].toLowerCase();
  const out = [`${T`Move ${moveNo(rec)}, ${rec.san}`}: ${name}${rec.tag ? `, ${Coach.TAG_LABEL[rec.tag].toLowerCase()}` : ''}.`];
  const before = talk.detail.moves[rec.ply - 2];
  if (before) out.push(T`It answered their move ${before}.`);
  out.push(...wrong);
  const punish = rec.diag && !/^missed_/.test(rec.tag || '') ? Teach.punishLine(rec) : null;
  if (punish) out.push(T`What it allowed: ${told(rec.fen, punish)}`);
  const f = factsOf(rec);
  if (rec.best && rec.best !== rec.uci) {
    if (rec.mark === 'missed') out.push(T`A BRILLIANT move was available instead: ${rec.bestSan}, a sacrifice that works.`);
    if (better) out.push(better);
    else { const bf = bestFactsOf(rec); out.push(T`Better was ${rec.bestSan}.${bf ? ` ${Coach.explainGood(bf, rec.bestExtra || {}).lines.join(' ')}` : ''}`); }
    const bf = bestFactsOf(rec);
    const line = rec.mark === 'missed' ? (rec.bestLine || []).slice(0, 5) : (bf && Teach.bestLine(rec.fen, rec.bestLine, rec.bestExtra ? rec.bestExtra.mateIn : 0, Teach.conceptOfMove(bf, rec.bestExtra || {}))) || [];
    if (line.length > 1) out.push(T`That line: ${told(rec.fen, line)}`);
  } else if (f) {
    out.push(rec.mark === 'brilliant' ? T`It leaves ${sacText(f)}, on purpose.` : T`Why it works: ${Coach.explainGood(f, rec.bestExtra || {}).lines.join(' ')}`);
    if (rec.bestLine && rec.bestLine.length > 1 && rec.bestLine[0] === rec.uci) out.push(T`What follows: ${told(rec.fen, rec.bestLine.slice(0, 5))}`);
  }
  if (rec.diag && rec.diag.rule) out.push(T`Rule: ${rec.diag.rule}`);
  return out.filter(Boolean).join(' ');
}

// Puts a finished game on the board in replay mode without touching the conversation.
export function mountReplay(detail, talk) {
  if (app.mode === 'replay' && app.replay && app.replay.detail.id === detail.id) return;
  app.review = null;
  app.replay = { detail: { ...detail, notes: detail.notes || {} }, human: detail.human, i: 0, chess: new Chess(detail.startFen), talk: talk || null };
  setMode('replay');
  app.orientation = side(detail.human);
  $('verdict').replaceChildren();
  $('top-name').textContent = detail.bot ? `${detail.botName || T('Bot')} (${detail.bot})` : (detail.botName || T('Opponent'));
}

// A side line shown on the board from a position of the game: it is played out and the game position comes back.
async function sideLine(fen, ucis, you, add, alive) {
  const c = new Chess(fen);
  const show = (last) => app.board.set({ fen: c.fen(), turnColor: side(c.turn()), check: c.isCheck(), lastMove: last, movable: { color: undefined, dests: new Map() } });
  for (const u of ucis) {
    await sleep(1000);
    if (!alive()) return false;
    const n = Teach.narrate(c.fen(), u, you);
    let m = null;
    try { m = n && c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { m = null; }
    if (!m) break;
    moveSound(m, n.mine);
    show([m.from, m.to]);
    app.board.setAutoShapes([{ orig: m.from, dest: m.to, brush: n.mine ? 'green' : 'red' }]);
    add(n.text);
  }
  return true;
}

// Plays the game itself from one move to another, a move a second.
async function showStretch(talk, { from, to }, add, alive) {
  seek(from);
  for (let i = from + 1; i <= to; i++) {
    await sleep(900);
    if (!alive()) return false;
    const s = seek(i);
    if (!s.last) break;
    moveSound(s.last, s.last.color === talk.detail.human);
    add(`${s.fenBefore.split(' ')[5]}${s.last.color === 'w' ? '.' : '...'} ${s.last.san}${s.last.color === talk.detail.human ? '' : T(' (their move)')}`);
  }
  await sleep(700);
  return alive();
}

// The line that follows a move, from the record or, for a game read back from storage, from a short search.
async function lineAfter(rec, uci) {
  const kept = rec.bestLine && rec.bestLine[0] === uci ? rec.bestLine : null;
  if (kept && kept.length > 1) return kept;
  try {
    const pv = (await app.engine.search(rec.fen, { movetime: 500, searchmoves: [uci] })).lines[0].pv;
    if (pv && pv[0] === uci) { if (uci === rec.best) rec.bestLine = pv.slice(0, 6); return pv.slice(0, 6); }
  } catch { /* the move alone */ }
  return [uci];
}

// One of his moves, played through on the board. brief: the AI coach is explaining, so the captions stay short.
async function showMoment(talk, rec, add, alive, brief) {
  const you = talk.detail.human;
  const good = rec.cls === 'best' || rec.cls === 'good';
  const missedMate = rec.best !== rec.uci && /#$/.test(rec.bestSan || '') && !/#$/.test(rec.san);
  const f = factsOf(rec);
  const name = rec.mark === 'brilliant' ? T('brilliant') : rec.mark === 'great' ? T('a great move') : VERDICT[rec.cls].toLowerCase();
  add(`${T`Move ${moveNo(rec)}: ${rec.san}`}, ${name}${rec.tag && rec.tag !== 'other' ? ` (${Coach.TAG_LABEL[rec.tag].toLowerCase()})` : ''}`, 'head');

  // The run-up: their move before it, and what that move changed.
  seek(Math.max(0, rec.ply - 2));
  await sleep(700);
  if (!alive()) return false;
  if (rec.ply >= 2) {
    const s = seek(rec.ply - 1);
    if (s.last) {
      moveSound(s.last, false);
      const o = moveFacts(s.fenBefore, s.last.san);
      const w = o ? Coach.whatChanged(o) : null;
      add(T`They played ${s.last.san}.${w && (w.hasThreat || w.hasChance) && w.lines[0] ? ` ${w.lines[0]}` : ''}`);
      if (w && w.shapes) setShapes(w.shapes);
    }
    await sleep(1500);
    if (!alive()) return false;
  }

  // His move.
  const played = seek(rec.ply);
  if (played.last) moveSound(played.last);
  const arrow = { orig: rec.uci.slice(0, 2), dest: rec.uci.slice(2, 4), brush: good ? 'green' : rec.cls === 'inaccuracy' ? 'yellow' : 'red' };
  setShapes([arrow]);
  const { wrong, better } = whyParts(rec);
  const mateIn = rec.bestExtra ? rec.bestExtra.mateIn : 0;

  if (good && rec.mark !== 'missed' && !missedMate) {
    if (rec.mark === 'brilliant') add(T`You played ${rec.san}, leaving ${f ? sacText(f) : T('material to be taken')}. It does not matter. Watch.`);
    else if (rec.mark === 'great') add(T`You played ${rec.san}: the only good move here. Everything else was clearly worse.`);
    else add(T`You played ${rec.san}.`);
    const why = f ? Coach.explainGood(f, rec.cls === 'best' ? rec.bestExtra || {} : {}) : null;
    if (why && !brief && rec.mark !== 'brilliant') for (const l of why.lines) add(l);
    const own = rec.mark ? await lineAfter(rec, rec.uci) : rec.bestLine && rec.bestLine[0] === rec.uci ? rec.bestLine : [rec.uci];
    if (!alive()) return false;
    const line = rec.mark === 'brilliant' ? own.slice(0, 6) : (Teach.bestLine(rec.fen, own, mateIn, f ? Teach.conceptOfMove(f, rec.bestExtra || {}) : null) || [rec.uci]);
    if (f && line.length > 1) {
      if (!(await sideLine(f.fenAfter, line.slice(1), you, add, alive))) return false;
      await sleep(1500);
      if (!alive()) return false;
    }
    seek(rec.ply);
    setShapes([arrow]);
    if (why && why.rule && !brief && !rec.mark) add(T`Rule: ${why.rule}`, 'rule');
    return true;
  }

  add(T`You played ${rec.san}.`);
  if (!brief) for (const l of wrong) add(l);
  let punish = rec.diag && !/^missed_/.test(rec.tag || '') ? Teach.punishLine(rec) : null;
  if (!punish && rec.diag && !rec.reply && !rec.line && !/^missed_/.test(rec.tag || '')) { // read back from storage: a short search finds their answer
    const pv = await lineAfter(rec, rec.uci);
    if (!alive()) return false;
    punish = pv.length > 1 ? pv.slice(0, 5) : null;
  }
  if (f && punish && punish.length > 1) {
    if (!(await sideLine(f.fenAfter, punish.slice(1), you, add, alive))) return false;
  }
  await sleep(1400);
  if (!alive()) return false;

  // What was there instead.
  seek(rec.ply - 1);
  const bf = bestFactsOf(rec);
  const bestArrow = { orig: rec.best.slice(0, 2), dest: rec.best.slice(2, 4), brush: 'green' };
  if (rec.best !== rec.uci && bf) {
    if (missedMate) add(T`Mate in one was here: ${rec.bestSan}.`);
    else if (rec.mark === 'missed') add(T`A brilliant move was here: ${rec.bestSan}. It leaves ${sacText(bf)}, and it works.`);
    else if (brief) add(`Instead: ${rec.bestSan}.`);
    else if (better) add(better);
    else { add(T`${rec.bestSan} was better.`); for (const l of Coach.explainGood(bf, rec.bestExtra || {}).lines) add(l); }
    const pv = rec.mark === 'missed' ? await lineAfter(rec, rec.best) : rec.bestLine && rec.bestLine[0] === rec.best ? rec.bestLine : [rec.best];
    if (!alive()) return false;
    const line = rec.mark === 'missed' ? pv.slice(0, 5) : (Teach.bestLine(rec.fen, pv, mateIn, Teach.conceptOfMove(bf, rec.bestExtra || {})) || [rec.best]);
    if (!(await sideLine(rec.fen, line, you, add, alive))) return false;
    await sleep(1600);
    if (!alive()) return false;
    seek(rec.ply - 1);
    setShapes([{ ...arrow, brush: good ? 'yellow' : 'red' }, bestArrow]);
  }
  if (!brief && rec.diag && rec.diag.rule) add(T`Rule: ${rec.diag.rule}`, 'rule');
  return true;
}

// Starts the board presentation for an answer. More moves can be added while it runs (the AI coach does that).
export function present(talk, plan, box, brief) {
  mountReplay(talk.detail, talk === app.lastGame ? null : talk);
  const run = { talk, items: [...plan.recs], shown: new Set(), busy: false, quiet: false };
  app.talkRun = run;
  const alive = () => app.talkRun === run && !app.demo && app.mode === 'replay' && app.replay && app.replay.detail.id === talk.detail.id;
  const add = (text, cls = '') => {
    box.append(el('p', cls, text));
    if (!run.quiet) { const log = $('log'); log.scrollTop = log.scrollHeight; }
  };
  run.pump = async () => {
    if (run.busy) return;
    run.busy = true;
    try {
      if (plan.stretch && !run.stretched) { run.stretched = true; if (!(await showStretch(talk, plan.stretch, add, alive))) return; }
      while (run.items.length) {
        const rec = run.items.shift();
        if (run.shown.size) { await sleep(1800); if (!alive()) return; }
        run.shown.add(rec);
        if (!(await showMoment(talk, rec, add, alive, brief))) return;
      }
    } finally { run.busy = false; }
  };
  run.add = (rec) => {
    if (app.talkRun !== run || run.shown.has(rec) || run.items.includes(rec)) return;
    run.items.push(rec);
    run.pump();
  };
  run.pump();
  return run;
}

// A question about the finished game: the board shows it while the answer is given.
export async function gameAsk(question, pick) {
  const talk = talkNow();
  if (!talk) return;
  clearThought();
  youSay(question);
  const plan = showPlan(talk, pick);
  if (plan.highlights) talk.deeper = true;
  const first = plan.recs[0] || null;
  const tone = !first || plan.recs.length > 1 ? 'info' : first.mark === 'brilliant' || first.mark === 'great' || first.cls === 'best' || first.cls === 'good' ? 'good' : first.cls === 'inaccuracy' ? 'hint' : 'bad';
  const title = plan.highlights ? T('The best moments of this game') : pick.kind === 'opening' ? T('The opening of this game') : pick.kind === 'end' ? T('The end of this game') : T('On the board');
  const box = say({ tone, title, lines: plan.lines });
  box.classList.add('board-notes');
  const useAi = Boolean(app.ai);
  const run = present(talk, plan, box, useAi);
  const you = talk.detail.human;
  const explained = () => ({ text: [...box.querySelectorAll('p')].map((p) => p.textContent).join(' ').slice(0, 900), concept: first && first.tag ? Teach.conceptOfTag(first.tag) : null, game: true });
  if (!useAi) {
    app.lastExplain = explained();
    refreshQuick();
    return;
  }
  run.quiet = true; // the answer below is what he reads; the captions above keep pace with the board
  const aiBox = say({ tone: 'ai', lines: ['Thinking...'] });
  const p = aiBox.querySelector('p');
  const onText = ({ text }) => { p.textContent = text; $('log').scrollTop = $('log').scrollHeight; };
  const ctx = { fen: first ? first.fen : fenAt(talk, talk.detail.moves.length), you, moves: '' };
  const seen = [];
  try {
    const s = Math.min(app.data.profile.stage, Plan.STAGES.length);
    const focus = Plan.focus(app.data.games.list);
    const verdictLine = (r) => `${moveNo(r)}. ${r.san}: ${r.mark === 'brilliant' ? 'BRILLIANT' : r.mark === 'great' ? T('GREAT (only move)') : VERDICT[r.cls].toLowerCase()}${r.best !== r.uci ? `, better ${r.bestSan}` : ''}${r.mark === 'missed' ? T(' (that better move was a brilliant one)') : ''}${r.tag && r.tag !== 'other' ? `, ${Coach.TAG_LABEL[r.tag].toLowerCase()}` : ''}`;
    const d = talk.detail;
    const prompt = Teach.gamePrompt({
      stage: s, stageTitle: Plan.STAGES[s - 1].title, intent: plan.highlights ? 'deeper' : 'ask', question,
      youName: you === 'w' ? T('White') : T('Black'), themName: you === 'w' ? T('Black') : T('White'),
      result: RESULT[d.result] || 'a game', opponent: d.bot ? `${d.botName || 'a bot'} (${d.bot})` : (d.botName || 'an opponent'), how: d.how,
      moves: Openings.numbered(d.moves.join(' ')), verdicts: talk.recs.map(verdictLine),
      found: talk.recs.filter((r) => r.mark === 'brilliant' || r.mark === 'great').map((r) => `move ${moveNo(r)}, ${r.san} (${r.mark})`),
      missed: talk.recs.filter((r) => r.mark === 'missed').map((r) => T`move ${moveNo(r)}: ${r.bestSan} instead of ${r.san}`),
      shown: plan.recs.map((r) => momentFacts(talk, r)), intro: plan.lines,
      stretch: plan.stretch ? T`the game's moves ${plan.stretch.from + 1} to ${plan.stretch.to}, counted in single moves by either side` : '',
      focus: focus ? focus.label : '', skills: skillLines(), notes: app.data.profile.notes.slice(-6), chat: (app.data.profile.chat || []).slice(-4),
      words: Openings.define(question).map((w) => `${w.term}: ${w.meaning}`),
    });
    seen.push(prompt);
    const keep = (value) => { seen.push(JSON.stringify(value)); return value; };
    const showTool = {
      name: 'show_on_board',
      description: T('Plays one of the student\'s moves from the finished game on his board: the opponent\'s move before it, his move, what it led to and the better move. Returns the facts about that move. Use it when your answer is about a move of his other than the ones already on his board.'),
      inputSchema: { type: 'object', properties: { move_number: { type: 'integer', description: T('The move number, as in the list of his moves') } }, required: ['move_number'] },
      execute: async ({ move_number: number }) => {
        const rec = talk.recs.find((r) => moveNo(r) === Number(number));
        if (!rec) throw new Error('He has no judged move with that number. Use a number from the list of his moves.');
        run.add(rec);
        return keep({ onHisBoard: true, facts: momentFacts(talk, rec) });
      },
    };
    let res;
    try {
      res = await app.ai(prompt, { modelTier: 'default', tools: [showTool, ...coachTools(ctx, seen)], onText });
    } catch (e) {
      if (e && (e.code === 'not_granted' || e.code === 'rate_limited')) throw e;
      res = await app.ai(prompt, { cache: false, modelTier: 'default', onText }); // without the tools
    }
    p.textContent = res.text;
    const known = seen.join(' ');
    const named = res.text.match(/\b(?:[KQRBN][a-h1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8])\b/g) || [];
    if (named.some((m) => !known.includes(m))) aiBox.append(el('p', 'tiny', T('This answer names a move I could not check against the game. Step through the moves to confirm it.')));
    app.data.profile.chat = [...(app.data.profile.chat || []), { q: question.slice(0, 200), a: res.text.slice(0, 300) }].slice(-8);
    app.store.save('profile');
    app.lastExplain = { ...explained(), text: res.text.slice(0, 900) };
  } catch (e) {
    const code = e && e.code;
    // The board and its captions carry the answer on their own.
    p.textContent = code === 'rate_limited' ? T('The AI coach is busy, so here is the short version: follow the board and the notes above.') : T('The AI coach is not available here. The board and the notes above show the answer.');
    if (code === 'not_granted') app.ai = null;
    run.quiet = false;
    if (first) { // the captions were kept short for the AI; without it they get the full explanation
      const { wrong, better } = whyParts(first);
      for (const l of [...wrong, better, first.diag && first.diag.rule ? `Rule: ${first.diag.rule}` : ''].filter(Boolean)) box.append(el('p', '', l));
    }
    app.lastExplain = explained();
  }
  refreshQuick();
  $('log').scrollTop = $('log').scrollHeight;
}
