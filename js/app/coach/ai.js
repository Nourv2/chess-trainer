// The free-form coach, where the page may ask Claude. Without it, questions are answered from the trainer's own lists.

import { NAME, classifyDrop, hanging, mateThreats, moveFacts, scoreToCp, winPct } from '../../analysis.js';
import * as Coach from '../../coach.js';
import { L as W, t as T } from '../../i18n.js';
import { Chess } from '../../lib.js';
import * as Openings from '../../openings.js';
import * as Plan from '../../plan.js';
import * as Show from '../../show.js';
import * as Teach from '../../teach.js';
import { position } from '../board/board.js';
import { liveGame, tell } from '../board/demo.js';
import { askHint } from './game-talk.js';
import { say, youSay } from './log.js';
import { quick } from './quick.js';
import { plain } from './show-me.js';
import { app } from '../core/state.js';
import { $, el, mateFor } from '../core/util.js';
import { VERDICT } from '../game/judge.js';
import { bestFactsOf } from '../game/live.js';
import { analyse } from '../game/loop.js';
import { explainOpening, openAsk } from '../openings/opening-name.js';

// The position the question is about: the one on the board, or, when talking over a move
// already played, the position before that move.
function aiContext(opts = {}) {
  if (opts.rec) return { fen: opts.rec.fen, you: opts.rec.fen.split(' ')[1], moves: '' };
  if (opts.said) return { fen: opts.said.fen, you: opts.said.you, moves: '' };
  if (app.demo) return { fen: app.demo.frames[app.demo.i].fen, you: app.demo.you, moves: '' }; // the picture on the board is what he is asking about
  const { chess, you } = position();
  return { fen: chess.fen(), you, moves: chess.history().join(' ') };
}

export const skillLines = () => [
  ['threat', T('Spots what the opponent\'s move changed')], ['guard', T('Sees what is wrong with his own risky move')], ['why', T('Can name why a puzzle answer works')],
].map(([k, label]) => { const r = Teach.skillRate(app.data.profile, k, 3); return r === null ? '' : T`${label}: ${Math.round(r * 100)}% first time.`; }).filter(Boolean);

async function buildPrompt(question, opts, ctx) {
  const { fen, you } = ctx;
  const chess = new Chess(fen);
  const them = you === 'w' ? 'b' : 'w';
  const hisTurn = chess.turn() === you;
  // Engine lines are always reported from the learner's side, whoever is to move.
  const forHim = (score) => { const w = winPct(scoreToCp(score)); return Teach.standing(hisTurn ? w : 100 - w); };
  const engineLines = []; let bestWhy = [];
  try {
    let pre = opts.rec ? null : app.mode === 'review' && app.review ? await app.review.pre : app.mode === 'game' && app.game && app.game.chess.turn() === app.game.human ? await app.game.pre : null;
    if (!opts.rec && (!pre || pre.fen !== fen) && !chess.isGameOver()) pre = await analyse(fen); // e.g. after a solved puzzle, when it is the opponent's move
    if (pre && pre.fen === fen) {
      for (const l of pre.lines) {
        const c = new Chess(fen); const sans = [];
        for (const u of l.pv.slice(0, 5)) { try { sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; } }
        engineLines.push(`${sans.join(' ')} (this leaves HIM ${forHim(l.score)})`);
      }
      const bf = pre.lines[0] ? moveFacts(fen, pre.lines[0].uci) : null;
      // "Why it works" is worded for the mover, so it is only passed on when the mover is the learner.
      if (bf && hisTurn) bestWhy = Coach.explainGood(bf, { mateIn: mateFor(pre.lines[0].score) }).lines;
    }
  } catch { /* no engine lines */ }
  let lastVerdict = '';
  const verdictOf = (r) => `${r.san}, judged ${VERDICT[r.cls].toLowerCase()}${r.tag ? ` (${Coach.TAG_LABEL[r.tag].toLowerCase()})` : ''}. ${r.diag ? [...r.diag.lines, r.diag.better].filter(Boolean).join(' ') : ''}`.trim();
  let changed = [];
  if (opts.rec) {
    const r = opts.rec;
    lastVerdict = verdictOf(r);
    engineLines.push(`${r.bestSan} (the engine's choice for him)`);
    const bf = bestFactsOf(r);
    if (bf) bestWhy = Coach.explainGood(bf, r.bestExtra || {}).lines;
  } else if (app.mode === 'game' && app.game) {
    const r = [...app.game.records].reverse().find((x) => !x.guarded && !x.undone);
    if (r) lastVerdict = verdictOf(r);
    const last = app.game.oppMoves[app.game.oppMoves.length - 1];
    const o = last && app.game.chess.turn() === app.game.human ? moveFacts(last.fenBefore, last.uci) : null;
    if (o) changed = [`They played ${o.san}.`, ...Coach.whatChanged(o).lines];
  } else if (app.mode === 'review' && app.review && app.review.done) {
    const played = app.review.chess.history();
    if (played.length) lastVerdict = `${played[played.length - 1]}, which is the right answer to this exercise. He has already played it.`;
  }
  const desc = (h) => `${NAME[h.type]} on ${h.square} (taken by ${NAME[h.taker.type]} from ${h.taker.square}, gain ${h.gain})`;
  const s = Math.min(app.data.profile.stage, Plan.STAGES.length);
  const f = Plan.focus(app.data.games.list);
  const pointed = opts.rec ? [] : app.pinged.map(({ a, b }) => {
    const p = b ? Coach.pingMove(fen, a, b, you) : Coach.pingSquare(fen, a, you);
    return `${b ? `Move ${a} to ${b}` : `Square ${a}`} (${p.title}): ${p.lines.join(' ')}`;
  });
  return Teach.coachPrompt({
    stage: s, stageTitle: Plan.STAGES[s - 1].title,
    training: Boolean(app.mode === 'game' && app.game && !app.game.free && !app.game.drill && !app.game.over && !opts.rec),
    intent: opts.intent || 'ask', question,
    lastExplain: opts.lastExplain || (app.lastExplain ? app.lastExplain.text : ''), concept: opts.concept || null,
    focus: f ? f.label : '', skills: skillLines(),
    notes: app.data.profile.notes.slice(-6), chat: (app.data.profile.chat || []).slice(-6),
    fen, youName: you === 'w' ? 'White' : 'Black', themName: you === 'w' ? 'Black' : 'White', hisTurn, over: chess.isGameOver(), moves: ctx.moves,
    lastVerdict, changed, engineLines, bestWhy,
    myHanging: hanging(fen, you).map(desc).join('; '), theirHanging: hanging(fen, them).map(desc).join('; '),
    theirMates: mateThreats(fen, them).map((x) => x.san).join(', '), myMates: mateThreats(fen, you).map((x) => x.san).join(', '),
    aims: opts.aims || Teach.planAdvice(fen, you), pointed,
    onBoard: opts.said ? opts.said.captions : [],
    opening: app.openingNow && !opts.rec ? (() => { const o = Openings.about(app.openingNow.name); return `${app.openingNow.name} (${Openings.numbered(app.openingNow.moves)}). ${o.idea} ${o.forYou}`.trim(); })() : '',
    words: Openings.define(question).map((w) => `${w.term}: ${w.meaning}`),
    named: Openings.find(question).map((e) => { const o = Openings.about(e.name); return `${e.name} = ${Openings.numbered(e.moves)}. ${o.idea}`.trim(); }),
  });
}

const WHY_RE = /\b(why|bad|wrong|mistake|blunder|last move|my move|pourquoi|mauvais|erreur|gaffe|dernier coup|por ?que|mala|mal|error|ultima jugada)\b|لماذا|خطأ|سيئ|نقلتي/;
// Without the AI, the question box still knows chess words and opening names.
export function askLocal(question) {
  youSay(question);
  const words = Openings.define(question);
  const named = Openings.find(question);
  if (!words.length && !named.length && app.mode === 'game' && app.game && !app.game.over && app.game.records.length && WHY_RE.test(plain(question))) { quick('mine'); return; }
  if (!words.length && !named.length) {
    say({ lines: [T('Here I can explain chess words and name openings. Try "what is a fork", "gambit" or "Sicilian". For anything on the board, use Hint, Ping or the buttons above.')] });
    return;
  }
  for (const w of words) say({ title: W.cap(T(w.term)), lines: [w.meaning], explain: true });
  if (named.length) explainOpening(named[0], named.slice(1, 4).map((e) => e.name));
}

// What the AI coach may look up for himself, so that he checks a claim on the board before making it.
export function coachTools(ctx, seen) {
  const { fen } = ctx;
  const parse = (text) => {
    const c = new Chess(fen);
    const t = String(text || '').trim();
    try { return c.move(t); } catch { /* not SAN */ }
    const u = t.toLowerCase().replace(/[^a-h1-8qrbn]/g, '');
    try { return c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; }
  };
  const keep = (value) => { seen.push(JSON.stringify(value)); return value; };
  return [
    {
      name: 'look_at_square',
      description: T('Facts about one square of the position, worded from the student\'s side ("your" pieces are the student\'s, "their" pieces are the opponent\'s): what stands there, what attacks it, what defends it, whether it can be won, what it attacks and what it guards.'),
      inputSchema: { type: 'object', properties: { square: { type: 'string', description: T('A square such as e4') } }, required: ['square'] },
      execute: async ({ square }) => {
        const sq = String(square || '').trim().toLowerCase();
        if (!/^[a-h][1-8]$/.test(sq)) throw new Error('Give a square such as e4.');
        const p = Coach.pingSquare(fen, sq, ctx.you);
        return keep({ square: sq, what: p.title, facts: p.lines });
      },
    },
    {
      name: 'check_move',
      description: T('Checks one move for whichever side is to move, written like Nf3, exd5 or O-O, or as two squares like g1f3. The answer says whether the move is the student\'s or the opponent\'s, and is worded from the student\'s side: "you" and "your" always mean the student. Returns whether it is legal, what it would leave in danger, how good it is, and the best answer to it.'),
      inputSchema: { type: 'object', properties: { move: { type: 'string' } }, required: ['move'] },
      execute: async ({ move }) => {
        const m = parse(move);
        const mover = new Chess(fen).turn();
        const whose = mover === ctx.you ? 'the student' : 'the opponent';
        if (!m) return keep({ legal: false, note: T`That is not a legal move in this position. It is ${whose}'s turn (${mover === 'w' ? T('White') : T('Black')}).` });
        const uci = m.from + m.to + (m.promotion || '');
        const f = moveFacts(fen, uci);
        const out = { legal: true, move: f.san, playedBy: whose };
        if (mover === ctx.you) out.safety = Coach.pingMove(fen, m.from, m.to, ctx.you).lines;
        else {
          // The opponent's move, described from the student's side: "they" move, "your" pieces are his.
          const told = Teach.narrate(fen, uci, ctx.you);
          out.what = [told ? told.text : T`They play ${f.san}.`, ...Coach.whatChanged(f).lines];
        }
        try {
          const best = (await app.engine.search(fen, { movetime: 300 })).lines[0];
          const mine = best.uci === uci ? best : (await app.engine.search(fen, { movetime: 250, searchmoves: [uci] })).lines[0];
          const cls = best.uci === uci ? 'best' : classifyDrop(Math.max(0, winPct(scoreToCp(best.score)) - winPct(scoreToCp(mine.score))));
          const word = { best: 'the strongest move here', good: 'a fine move', inaccuracy: T('playable, but there is something better'), mistake: 'a mistake', blunder: 'a blunder' }[cls];
          out.verdict = mover === ctx.you ? T`For the student: ${word}.` : T`For the opponent: ${word}.`;
          const reply = mine.pv[1] ? Teach.narrate(f.fenAfter, mine.pv[1], ctx.you) : null;
          if (reply) out.bestAnswer = reply.text;
        } catch { out.verdict = 'not checked by the engine'; }
        return keep(out);
      },
    },
    {
      name: 'check_line',
      description: T('Plays a short sequence of moves from the position, sides alternating, starting with whichever side is to move, and says what each move does from the student\'s side ("You play" is the student, "They play" is the opponent). Use it before describing anything more than one move deep.'),
      inputSchema: { type: 'object', properties: { moves: { type: 'array', items: { type: 'string' }, description: T('Moves in order, written like Nf3') } }, required: ['moves'] },
      execute: async ({ moves }) => {
        const c = new Chess(fen); const steps = [];
        for (const text of (Array.isArray(moves) ? moves : []).slice(0, 6)) {
          const before = c.fen();
          let m = null;
          try { m = c.move(String(text).trim()); } catch { m = null; }
          if (!m) { steps.push(T`${text}: not legal at this point, so the line stops here.`); break; }
          const n = Teach.narrate(before, m.from + m.to + (m.promotion || ''), ctx.you);
          steps.push(n ? n.text : m.san);
        }
        const end = c.fen();
        return keep({ steps, afterwards: { hisPiecesInDanger: hanging(end, ctx.you).map((h) => `${NAME[h.type]} on ${h.square}`), theirPiecesInDanger: hanging(end, ctx.you === 'w' ? 'b' : 'w').map((h) => `${NAME[h.type]} on ${h.square}`) } });
      },
    },
  ];
}

// The AI coach puts his answer on the board: steps played one after another, each with a caption.
function boardTool(ctx, seen, answerBox) {
  return {
    name: 'show_on_board',
    description: 'Shows your answer on the student\'s own board instead of describing it. He learns from what he sees; your words are only the caption. Give 1 to 6 steps, played one after another from the current position. Each step has one short caption (under 90 characters) and may play one move (for whichever side is to move at that point, written like Qxg2 or g1f3), draw arrows (like "b7g2") and circle squares (like "h1"). Use it whenever he asks you to show something, asks "what if" or "what happens", or your point is about a line, a threat or which squares are covered. Returns what each move did, checked on the board.',
    inputSchema: {
      type: 'object',
      properties: {
        steps: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              caption: { type: 'string', description: 'One short sentence shown under the board for this step.' },
              move: { type: 'string', description: 'Optional. The move played at this step, like Qxg2.' },
              arrows: { type: 'array', items: { type: 'string' }, description: 'Optional. Arrows as from and to squares, like "b7g2".' },
              squares: { type: 'array', items: { type: 'string' }, description: 'Optional. Squares to circle, like "h1".' },
            },
            required: ['caption'],
          },
        },
      },
      required: ['steps'],
    },
    execute: async ({ steps }) => {
      const r = Show.stepFrames(ctx.fen, steps, ctx.you);
      seen.push(JSON.stringify(r.report));
      if (!r.frames.length) return { shown: false, steps: r.report, note: 'Nothing could be shown. Check the moves with check_move first.' };
      tell(r.frames, { title: 'On the board', you: ctx.you, stay: !liveGame(), quiet: true, sandbox: Boolean(app.mode === 'review' && app.review && app.review.done && !app.opening) });
      if (app.demo && answerBox.isConnected) answerBox.before(app.demo.box); // the board first, the words after it
      return { shown: true, steps: r.report };
    },
  };
}

export async function askCoach(question, opts = {}) {
  if (opts.echo !== false) youSay(question);
  const box = say({ tone: 'ai', lines: ['Thinking...'] });
  const p = box.querySelector('p');
  const ctx = aiContext(opts);
  const seen = [];
  const onText = ({ text }) => { p.textContent = text; $('log').scrollTop = $('log').scrollHeight; };
  try {
    const prompt = await buildPrompt(question, opts, ctx);
    seen.push(prompt);
    let res;
    try {
      res = await app.ai(prompt, { modelTier: 'default', tools: [boardTool(ctx, seen, box), ...coachTools(ctx, seen)], onText });
    } catch (e) {
      if (e && (e.code === 'not_granted' || e.code === 'rate_limited')) throw e;
      res = await app.ai(prompt, { cache: false, modelTier: 'default', onText }); // without the look-up tools
    }
    p.textContent = res.text;
    // Flag any move the answer names that is neither playable now nor among the facts he was given or looked up.
    const legal = new Set(new Chess(ctx.fen).moves().map((m) => m.replace(/[+#]/g, '')));
    const known = seen.join(' ');
    const named = res.text.match(/\b(?:[KQRBN][a-h1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8])\b/g) || [];
    if (named.some((m) => !legal.has(m) && !known.includes(m))) box.append(el('p', 'tiny', 'This answer names a move I could not check against the board. Use Hint or a ping to confirm it.'));
    app.data.profile.chat = [...(app.data.profile.chat || []), { q: question.slice(0, 200), a: res.text.slice(0, 300) }].slice(-8);
    app.store.save('profile');
  } catch (e) {
    const code = e && e.code;
    p.textContent = code === 'rate_limited' ? 'The AI coach is busy. Try again in a moment.' : 'The AI coach is not available here. Hints, pings and the Why button still work.';
    if (code === 'not_granted') { app.ai = null; $('ask-input').placeholder = askHint(); }
  }
  $('log').scrollTop = $('log').scrollHeight;
}

// After a mistake: the learner says what he was trying to do, and the coach answers that idea.
export function thinkAloud(rec) {
  app.pendingThought = rec;
  const input = $('ask-input');
  input.placeholder = T`What were you trying to do with ${rec.san}?`;
  openAsk(true); // on a phone the box is folded away until it is needed
  say({ tone: 'quiz', lines: [T`Tell me in the box below what you were trying to do with ${rec.san}. One sentence is enough.`] });
  input.focus();
}

export function clearThought() {
  if (!app.pendingThought) return;
  app.pendingThought = null;
  $('ask-input').placeholder = askHint();
}

// The coach's own note after a game, written from the game's facts and the learner's history.
export async function aiDebrief(g, game, review, recs) {
  const box = say({ tone: 'ai', title: "Coach's notes", lines: ['Thinking...'] });
  const p = box.querySelector('p');
  const s = Math.min(app.data.profile.stage, Plan.STAGES.length);
  const moments = recs.filter((r) => r.diag && !r.guarded && !r.undone).sort((a, b) => b.drop - a.drop).slice(0, 4).sort((a, b) => a.ply - b.ply)
    .map((r) => `Move ${Math.ceil(r.ply / 2)}, ${r.san} (${VERDICT[r.cls].toLowerCase()}, ${Coach.TAG_LABEL[r.tag].toLowerCase()}): ${[...r.diag.lines, r.diag.better].filter(Boolean).join(' ')}`);
  const prompt = Teach.debriefPrompt({
    stage: s, stageTitle: Plan.STAGES[s - 1].title, result: game.result, opponent: `${g.bot.name} (${g.bot.elo})`, color: g.human === 'w' ? T('White') : T('Black'),
    summary: review.lines, moments, notes: app.data.profile.notes.slice(-6, -1), skills: skillLines(),
  });
  try {
    const res = await app.ai(prompt, { cache: false, modelTier: 'default', onText: ({ text }) => { p.textContent = text; $('log').scrollTop = $('log').scrollHeight; } });
    p.textContent = res.text;
  } catch (e) {
    p.textContent = e && e.code === 'rate_limited' ? T('The AI coach is busy. Try again in a moment.') : T('The AI coach is not available here. The summary above still stands.');
  }
  $('log').scrollTop = $('log').scrollHeight;
}
