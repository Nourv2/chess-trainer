// Finished games from elsewhere: read, reviewed move by move and added to his record.

import * as Outside from '../../chesscom.js';
import * as Coach from '../../coach.js';
import { L as W, t as T } from '../../i18n.js';
import { Chess } from '../../lib.js';
import * as Progress from '../../progress.js';
import * as Teach from '../../teach.js';
import * as Timing from '../../timing.js';
import { markHighlights, rememberGame } from '../coach/game-talk.js';
import { TALK_HINT, lock, say } from '../coach/log.js';
import { app } from '../core/state.js';
import { $, LOCALE, STANDALONE, el } from '../core/util.js';
import { deepCheck, recordGame } from './end.js';
import { judgeAt } from './judge.js';
import { analyse } from './loop.js';
import { exitReplay, openReplay } from './replay.js';
import { runNextStep } from '../learn/next-step.js';
import { exitReview } from '../learn/review-answer.js';
import { startReview } from '../learn/review.js';
import { openReport } from '../pages/report.js';
import { refreshChrome, showView } from '../router.js';

export function openImport() {
  $('modal').hidden = true;
  $('import-error').textContent = '';
  $('import-color').value = app.data.profile.settings.importColor || 'w';
  $('import-modal').hidden = false;
  $('import-text').focus();
}

// Goes through the learner's moves in a pasted game the way a live game is judged, takes the
// second look, then saves it like any other game: replayable, with its key moments in the review pile.
export async function importGame(text, human, opts = {}) {
  const parsed = Teach.parseGame(text);
  if (!parsed.ok) { if (opts.batch) return { error: parsed.error }; $('import-error').textContent = parsed.error; return; }
  const sig = Outside.signature(parsed.startFen, parsed.moves);
  if (opts.batch && app.data.games.list.some((x) => x.sig === sig)) return { skipped: true };
  $('import-modal').hidden = true;
  $('import-text').value = '';
  app.data.profile.settings.importColor = human;
  if (!opts.batch || opts.at === 1) { // the later games of a batch are read quietly while he does something else
    if (app.mode === 'replay') exitReplay(); else if (app.mode === 'review') exitReview(false);
    location.hash = 'play';
    showView('board');
  }
  const me = {};
  app.importing = me;
  const opp = human === 'w' ? parsed.headers.black : parsed.headers.white;
  const oppName = opp && opp !== '?' ? String(opp).slice(0, 40) : T('your opponent');
  const startTurn = parsed.startFen.split(' ')[1];
  const total = parsed.moves.filter((_, i) => ((i % 2 === 0) === (startTurn === 'w') ? 'w' : 'b') === human).length;
  const box = say({ title: opts.batch ? T`Game ${opts.at} of ${opts.of}: against ${oppName}` : T`Reviewing your game against ${oppName}`, lines: [T('Reading the moves...')], actions: [{ label: T('Stop'), fn: (b, row) => { lock(row); if (app.importing === me) app.importing = null; } }] });
  const line = box.querySelector('p');
  const row = box.row;
  const chess = new Chess(parsed.startFen);
  const recs = []; const spent = Timing.spentPerMove(text, parsed.moves.length);
  const counters = { hints: 0, reveals: 0, takebacks: 0, guardStops: 0, freeOffered: 0, freeTaken: 0, mate1Offered: 0, mate1Taken: 0, asked: 0, askedRight: 0 };
  let peakWin = 50; let done = 0;
  for (let i = 0; i < parsed.moves.length; i++) {
    if (app.importing !== me) { line.textContent = T('Stopped. Nothing was saved.'); return opts.batch ? { stopped: true } : undefined; }
    const fenBefore = chess.fen();
    const mine = chess.turn() === human;
    let m;
    try { m = chess.move(parsed.moves[i]); } catch { break; }
    if (!mine) continue;
    done += 1;
    line.textContent = T`Looking at your move ${done} of ${total}: ${m.san}`;
    let pre = null;
    try { pre = await analyse(fenBefore, 400); } catch { pre = null; }
    const rec = pre ? await judgeAt(fenBefore, m, i + 1, pre, counters) : null;
    if (rec) { if (spent && Number.isFinite(spent[i])) rec.ms = spent[i]; recs.push(rec); peakWin = Math.max(peakWin, rec.winBefore); }
  }
  const deep = await deepCheck(recs, (i, n, r) => { line.textContent = T`Second look, ${i + 1} of ${n}: move ${Math.ceil(r.ply / 2)}, ${r.san}.`; return app.importing === me; });
  if (app.importing === me) await markHighlights(recs, (i, n, r) => { line.textContent = T`Checking your best moments: move ${Math.ceil(r.ply / 2)}, ${r.san}.`; return app.importing === me; });
  if (app.importing !== me) { line.textContent = T('Stopped. Nothing was saved.'); return opts.batch ? { stopped: true } : undefined; }
  app.importing = null;
  lock(row);
  box.remove();

  const said = parsed.headers.result;
  let result; let how;
  if (chess.isCheckmate()) { result = chess.turn() === human ? 'loss' : 'win'; how = T('Checkmate.'); }
  else if (said === '1-0' || said === '0-1') { result = (said === '1-0') === (human === 'w') ? 'win' : 'loss'; how = result === 'win' ? T('Your opponent resigned or ran out of time.') : T('You resigned or ran out of time.'); }
  else if (said === '1/2-1/2' || chess.isDraw() || chess.isStalemate()) { result = 'draw'; how = T('Draw.'); }
  else { result = 'unknown'; how = T('The text does not say how the game ended.'); }
  const { game, cards, review, lines, detail } = recordGame({
    kind: 'import', recs, chess, startFen: parsed.startFen, human, botElo: 0, botName: oppName, result, how, counters, peakWin, imported: true,
  });
  game.sig = sig;
  const { elo, date, time } = parsed.headers; const d = /^(\d{4})\.(\d\d)\.(\d\d)$/.exec(date);
  if (d) Progress.noteRating(app.data.profile, Date.parse(`${d[1]}-${d[2]}-${d[3]}T${/^\d\d:\d\d:\d\d$/.test(time) ? time : '12:00:00'}Z`), elo[human]);
  app.store.save('profile', 'games', 'deck');
  rememberGame(game, detail, recs, null);
  if (opts.batch) return { game, cards, recs, counters, result, oppName, moves: Math.ceil(chess.history().length / 2), review };
  lines.push(TALK_HINT);
  refreshChrome();
  if (deep.cleared) lines.splice(2, 0, deep.cleared === 1 ? T('On a second look, one flagged move was fine after all.') : T`On a second look, ${deep.cleared} flagged moves were fine after all.`);
  say({
    tone: result === 'win' ? 'good' : result === 'loss' ? 'bad' : 'info',
    title: result === 'win' ? T`Your win against ${oppName}` : result === 'loss' ? T`Your loss against ${oppName}` : T`Your game against ${oppName}`,
    lines, ask: review.ask, concept: review.tag ? Teach.conceptOfTag(review.tag) : undefined,
    actions: [
      ...(cards.length ? [{ label: T`Replay ${cards.length} key moment${cards.length === 1 ? '' : 's'}`, primary: true, fn: () => startReview(cards, 'postgame') }] : []),
      { label: T('See the report'), fn: () => openReport([game.id]) },
      { label: T('Step through the whole game'), primary: !cards.length, fn: () => openReplay(game.id) },
      { label: T('Back to the plan'), fn: runNextStep },
    ],
  });
}

// Several finished games in a row (pasted together, from a file, or fetched from Chess.com's public data service):
// each is reviewed and saved like a single one, then the coach says what the games have in common.
export async function importMany(items) {
  $('import-modal').hidden = true;
  $('import-text').value = '';
  const done = []; let used = 0; let again = 0;
  for (let i = 0; i < items.length; i++) {
    const r = await importGame(items[i].text, items[i].human, { batch: true, at: i + 1, of: items.length });
    if (r && r.stopped) break;
    used = i + 1;
    if (r && r.game) done.push(r); else if (r && r.skipped) again += 1; else if (r && r.error) say({ tone: 'hint', lines: [T`Game ${i + 1} could not be read: ${r.error}`] });
  }
  if (!done.length) {
    if (again) {
      location.hash = 'play'; showView('board');
      say({ tone: 'info', lines: [again === 1 ? T('I have already reviewed that game. It is in Review.') : T`I have already reviewed those ${again} games. They are in Review.`], actions: [{ label: T('Back to the plan'), fn: runNextStep }] });
    }
    return used;
  }
  refreshChrome();
  const all = done.flatMap((d) => d.recs);
  const n = (f) => all.filter(f).length;
  const sum = (k) => done.reduce((a, d) => a + (d.counters[k] || 0), 0);
  const lines = done.map((d, i) => {
    const bad = d.recs.filter((r) => r.cls === 'blunder').length; const mis = d.recs.filter((r) => r.cls === 'mistake').length;
    const stars = d.recs.filter((r) => r.mark === 'brilliant' || r.mark === 'great').length;
    const head = d.result === 'win' ? T`Game ${i + 1}: a win against ${d.oppName} in ${d.moves} moves.` : d.result === 'loss' ? T`Game ${i + 1}: a loss against ${d.oppName} in ${d.moves} moves.` : T`Game ${i + 1}: against ${d.oppName}, ${d.moves} moves.`;
    return `${head} ${T`Blunders ${bad}, mistakes ${mis}, standout moves ${stars}.`}`;
  });
  // What goes well, in numbers taken from these games.
  const good = [];
  const freeOffered = sum('freeOffered'); const freeTaken = sum('freeTaken');
  if (freeOffered >= 3 && freeTaken / freeOffered >= 0.75) good.push(T`You take what is free: ${freeTaken} of ${freeOffered} chances.`);
  const m1 = sum('mate1Offered'); const m1t = sum('mate1Taken');
  if (m1 && m1t === m1) good.push(m1 === 1 ? T('You found the mate in one when it was there.') : T`You found every mate in one: ${m1} of ${m1}.`);
  const best = n((r) => r.cls === 'best'); const total = all.length;
  if (total) good.push(T`${best} of your ${total} moves were the engine's own first choice.`);
  // What costs the most: the two slips that came up most often, each with its habit.
  const tags = {};
  for (const r of all) if (r.tag && r.tag !== 'other' && (r.cls === 'blunder' || r.cls === 'mistake')) tags[r.tag] = (tags[r.tag] || 0) + 1;
  const worst = Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 2);
  const bad = worst.map(([tag, k]) => `${T`${Coach.TAG_LABEL[tag] || tag}: ${W.times(k)}.`} ${Coach.RULES[tag] || ''}`.trim());
  if (freeOffered >= 3 && freeTaken / freeOffered < 0.75) bad.push(T`Free material left on the board: you took ${freeTaken} of ${freeOffered} chances.`);
  if (m1 && m1t < m1) bad.push(T`Mates in one missed: you played ${m1t} of ${m1}.`);
  const cards = done.flatMap((d) => d.cards);
  const tellAll = (o) => { if (app.mode === 'game' || $('view-board').hidden) say(o); else app.afterwards = o; }; // not in the middle of a puzzle
  tellAll({
    tone: 'info', title: done.length === 1 ? T('Your game, reviewed') : T`Your ${done.length} games, reviewed`,
    lines: [...lines, ...(again ? [again === 1 ? T('One more of these I had already reviewed, so I left it out.') : T`${again} more of these I had already reviewed, so I left them out.`] : []), T('What you do well:'), ...(good.length ? good : [T('Nothing stood out in so few moves.')]), T('What costs you most:'), ...(bad.length ? bad : [T('No slip came up more than once. Keep checking every move before you let go of the piece.')]), T('The report shows every move with its mark, and each key moment on a board.')],
    actions: [
      { label: done.length === 1 ? T('See the report') : T`See the report on these ${done.length} games`, primary: true, fn: () => openReport(done.map((d) => d.game.id)) },
      ...(cards.length ? [{ label: T`Replay ${cards.length} key moment${cards.length === 1 ? '' : 's'}`, fn: () => startReview(cards, 'postgame') }] : []),
    ],
  });
  return used;
}

// Games sent to the coach from outside the trainer (by Claude, from the learner's chat) wait in one document,
// "inbox", until the learner asks for them. They leave it once they have been reviewed.
export function waitingGames(box) {
  const games = box && Array.isArray(box.games) ? box.games.filter((x) => x && typeof x.text === 'string' && x.text.length < 40000).slice(0, 12) : [];
  return games.map((x) => ({ text: x.text, human: x.human === 'b' || x.human === 'w' ? x.human : (Outside.colourOf(x.text, app.data.profile.settings.outsideName || '') || 'w') }));
}
export async function reviewWaiting(items) {
  const used = await importMany(items);
  app.waitingNow = used >= items.length ? [] : items.slice(used);
  if (used >= items.length) app.store.deleteDoc('inbox'); else if (used > 0) app.store.putDoc('inbox', { games: items.slice(used) });
}

// What is in the box: one game goes the old way, several go through one after another. The learner's colour in
// each game is read from the players' names where the text has them.
export function startImport() {
  const texts = Outside.splitGames($('import-text').value);
  const pick = $('import-color').value;
  const known = (app.data.profile.settings.outsideName || '').trim();
  // With his name known, the side comes from the names in the game; the choice in the box is for games without names.
  if (texts.length <= 1) { importGame($('import-text').value, (known && texts[0] && Outside.colourOf(texts[0], known)) || pick); return; }
  const who = known || Outside.playerIn(texts);
  if (!known && who) app.data.profile.settings.outsideName = who;
  importMany(texts.slice(0, 12).map((t) => ({ text: t, human: Outside.colourOf(t, who) || pick })));
}

// The learner's latest finished games, listed from Chess.com's public data service, to tick and review.
export async function listOutside() {
  const name = $('cc-user').value.trim();
  const out = $('cc-list');
  $('import-error').textContent = ''; out.replaceChildren(el('p', 'tiny', T('Asking for your latest finished games...')));
  let games;
  try { games = await Outside.recentGames(name, 12, STANDALONE); } catch (e) {
    const err = el('p', 'tiny error'); err.setAttribute('role', 'alert'); out.replaceChildren(err);
    err.textContent = e.message === 'name' ? T('Type your Chess.com username first.')
      : e.message === 'unknown' ? T('No player with that username was found.')
        : e.message === 'busy' ? T('The service is busy. Try again in a minute.')
          : STANDALONE ? T('The games could not be fetched. Check your connection and try again.')
            : T('This copy runs inside Claude, which does not let a page contact other sites, so it cannot fetch your games itself. Copy or download them on Chess.com and paste them in the box above; several at once is fine. On the website version this button works.');
    return;
  }
  app.data.profile.settings.outsideName = name; app.store.save('profile');
  if (!games.length) { out.replaceChildren(el('p', 'tiny', T('No finished games were found for this month or the last.'))); return; }
  const rows = games.map((g, i) => {
    const row = el('label', 'cc-row');
    const box = el('input'); box.type = 'checkbox'; box.checked = i < 4; box.value = String(i);
    const when = g.end ? new Date(g.end).toLocaleDateString(LOCALE) : '';
    row.append(box, el('span', '', `${g.result === 'win' ? T('Win') : g.result === 'loss' ? T('Loss') : T('Draw')} ${T('against')} ${g.opponent}${g.oppRating ? ` (${g.oppRating})` : ''} \u00b7 ${g.timeClass} \u00b7 ${when}`));
    return row;
  });
  const go = el('button', 'accent', T('Review the ticked games'));
  go.addEventListener('click', () => {
    const picked = rows.map((r, i) => (r.querySelector('input').checked ? games[i] : null)).filter(Boolean);
    if (picked.length) importMany(picked.map((g) => ({ text: g.pgn, human: g.human })));
  });
  out.replaceChildren(...rows, go);
}
