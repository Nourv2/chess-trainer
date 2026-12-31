import assert from 'node:assert/strict';
import { Chess } from './sitejs/lib.js';
import { moveFacts } from './sitejs/analysis.js';
import * as Coach from './sitejs/coach.js';
import * as Teach from './sitejs/teach.js';
import * as Plan from './sitejs/plan.js';
import { PUZZLES, THEMES } from './sitejs/puzzles.js';

const log = (...a) => console.log(...a);
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// ---- threat question: bishop attacks an undefended knight
{
  // White knight on a4 is loose; Black plays ...b5 attacking it? Use a clear one: black bishop b4 pins? Keep simple.
  const fen = 'rnbqk1nr/pppp1ppp/8/4p3/1b2P3/2N2N2/PPPP1PPP/R1BQKB1R b KQkq - 0 1';
  // Black to move plays Bxc3 (capture; white can take back)
  const o = moveFacts(fen, 'b4c3');
  const q = Teach.threatQuestion(o);
  log('Q1', q.answers, '|', q.reveal.lines.join(' / '));
  assert.ok(q.answers.includes('c3'), 'can take back on c3');
}
{
  // Quiet developing move: nothing changed
  const o = moveFacts('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 'e7e5');
  const q = Teach.threatQuestion(o);
  log('Q2', q.answers, '|', q.reveal.lines.join(' / '));
  assert.equal(q.answers.length, 0);
  assert.equal(q.quiet, true);
}
{
  // Black queen comes to h4 attacking the e4 pawn (undefended) -> learner (White) pawn in danger
  const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5P2/PPPP2PP/RNBQKBNR b KQkq - 0 2';
  const o = moveFacts(fen, 'd8h4');
  const q = Teach.threatQuestion(o);
  log('Q3 (check ->', q, ')');
  assert.equal(q, null, 'no question while in check');
}
{
  // Scholar's mate threat: White plays Qh5 after 1.e4 e5 2.Bc4 Nc6: threatens Qxf7#
  const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3';
  const o = moveFacts(fen, 'd1h5');
  const q = Teach.threatQuestion(o);
  log('Q4', q.answers, '|', q.nudge, '|', q.reveal.lines.join(' / '));
  assert.ok(q.answers.includes('h5') && q.answers.includes('e8'), 'mating piece and own king accepted');
  assert.equal(q.critical, true);
}
// ---- ask policy fades
{
  const profile = { settings: {}, skills: {} };
  const q = { answers: ['e5'], critical: true, quiet: true };
  const st = { asked: 0, nullAsked: 0, lastAskedTurn: -5, turn: 6, moveNumber: 8 };
  assert.equal(Teach.askPolicy(profile, q, st, () => 0.99), true, 'always asks a beginner at a real threat');
  for (let i = 0; i < 12; i++) Teach.recordSkill(profile, 'threat', true);
  let n = 0; for (let i = 0; i < 400; i++) if (Teach.askPolicy(profile, q, st, rnd)) n++;
  log('asks after 12 right:', n, 'of 400'); assert.ok(n > 60 && n < 140);
  const nul = { answers: [], critical: false, quiet: true };
  let m = 0; for (let i = 0; i < 1000; i++) if (Teach.askPolicy({ settings: {} }, nul, st, rnd)) m++;
  log('null asks for a beginner:', m, 'of 1000'); assert.ok(m > 70 && m < 180);
  assert.equal(Teach.askPolicy({ settings: { questions: false } }, q, st, () => 0), false);
  assert.equal(Teach.skillRate(profile, 'threat'), 1);
}
// ---- guard question from a diagnosis
{
  // White hangs the queen: 1.e4 e5 2.Qh5 Nf6 3.Qg5?? (pawn h6? no). Use: queen to g4 where bishop c8 takes.
  const fen = 'rnbqkbnr/ppp2ppp/3p4/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 0 3';
  const f = moveFacts(fen, 'f3g4');
  const diag = Coach.diagnose(f, { reply: 'c8g4', replyMate: null });
  const rec = { san: f.san, tag: diag.tag, diag, fen, uci: 'f3g4', reply: 'c8g4' };
  const q = Teach.guardQuestion(rec);
  log('G1', diag.tag, diag.reply, '|', q && q.prompt, q && q.answers);
  assert.deepEqual(q.answers, ['g4']);
  const line = Teach.punishLine(rec);
  log('punish', line); assert.deepEqual(line, ['f3g4', 'c8g4']);
  log('narrate', Teach.narrate(fen, 'f3g4', 'w').text, '|', Teach.narrate(f.fenAfter, 'c8g4', 'w').text);
  log('repeat', Teach.repeatNote('hung_piece', [{ kind: 'game', tags: { hung_piece: 2 } }, { kind: 'game', tags: { hung_piece: 1 } }], []));
}
// ---- why question over every puzzle: exactly one true option, options are distinct
{
  let asked = 0; const kinds = {};
  for (const p of PUZZLES) {
    const f = moveFacts(p.fen, p.best);
    const wq = Teach.whyQuestion(f, { mateIn: p.theme === 'mate2' ? 2 : 0 }, rnd);
    if (!wq) continue;
    asked++;
    assert.equal(wq.options.filter((o) => o.ok).length, 1);
    assert.equal(new Set(wq.options.map((o) => o.text)).size, 3);
    kinds[`${p.theme}:${wq.answer}`] = (kinds[`${p.theme}:${wq.answer}`] || 0) + 1;
  }
  log('why questions available for', asked, 'of', PUZZLES.length); log(kinds);
}
// ---- lessons: an example for each theme, and what the coach would say about it
for (const k of Teach.THEME_ORDER) {
  const L = Teach.lesson(k);
  assert.ok(L, k);
  const f = moveFacts(L.example.fen, L.example.best);
  const why = Coach.explainGood(f, { mateIn: k === 'mate2' ? 2 : 0 });
  log(`LESSON ${k} [${L.example.id}] ${f.san}: ${why.lines.join(' ')}`);
}
// ---- the day's puzzles: one new idea at a time
{
  const profile = { settings: {}, puzzles: {}, lessons: {} };
  let set = Teach.dailySet(profile, 1, 5, rnd);
  log('day1', set.lesson, set.label, set.cards.map((c) => `${c.p.theme}${c.hide ? '(hidden)' : ''}`).join(' '));
  assert.equal(set.lesson, 'free'); assert.equal(set.cards.length, 5);
  assert.ok(!set.cards.some((c) => c.p.id === Teach.examplePuzzle('free').id), 'the worked example is not in the set');
  profile.lessons.free = 1;
  set.cards.forEach((c) => { profile.puzzles[c.p.id] = [1, 1]; });
  set = Teach.dailySet(profile, 1, 5, rnd);
  log('day2', set.lesson, set.label, set.cards.map((c) => `${c.p.theme}${c.hide ? '(hidden)' : ''}`).join(' '));
  assert.equal(set.lesson, 'save');
  assert.ok(set.cards.some((c) => c.p.theme === 'free' && c.hide), 'settled idea comes back with its name hidden');
  profile.lessons.save = 1; // introduced, struggling
  set.cards.filter((c) => c.p.theme === 'save').forEach((c) => { profile.puzzles[c.p.id] = [1, 0]; });
  set = Teach.dailySet(profile, 1, 5, rnd);
  log('day3', set.lesson, set.label, set.cards.map((c) => `${c.p.theme}${c.hide ? '(hidden)' : ''}`).join(' '));
  assert.equal(set.lesson, null); assert.equal(set.primary, 'save');
  // homework from a game overrides
  profile.focusTheme = { theme: 'free', t: Date.now() };
  set = Teach.dailySet(profile, 1, 5, rnd);
  log('homework', set.label, set.homework); assert.equal(set.primary, 'free');
  // everything introduced and settled at stage 3
  const all = { settings: {}, puzzles: {}, lessons: {} };
  for (const k of Teach.THEME_ORDER) all.lessons[k] = 1;
  for (const p of PUZZLES) all.puzzles[p.id] = [1, 1];
  set = Teach.dailySet(all, 3, 5, rnd);
  log('veteran', set.label, set.cards.map((c) => `${c.p.theme}${c.hide ? '(hidden)' : ''}`).join(' '));
  assert.equal(set.cards.length, 5); assert.ok(set.cards.every((c) => c.hide));
}
// ---- debrief
{
  const game = { kind: 'game', result: 'loss', plies: 40, blunders: 2, mistakes: 1, inaccuracies: 3, hints: 1, asked: 4, askedRight: 3, tags: { hung_piece: 2, missed_capture: 1 } };
  const recs = [
    { ply: 27, san: 'Qd2', cls: 'blunder', drop: 48, winBefore: 71, tag: 'hung_piece' },
    { ply: 9, san: 'Nxe5', cls: 'best', drop: 0, winBefore: 60 },
  ];
  const prior = [{ kind: 'game', blunders: 3, tags: { hung_piece: 3 } }, { kind: 'game', blunders: 1, tags: { hung_piece: 1, bad_trade: 1 } }, { kind: 'free', blunders: 2, tags: {} }];
  const d = Teach.debrief({ game, recs, how: 'Checkmate.', prior, stage: 1, good: { san: 'Nxe5', ply: 9, text: 'It wins a free knight: nothing was defending it.' } });
  log('DEBRIEF\n  ' + d.lines.join('\n  ') + '\n  ASK: ' + d.ask + '\n  theme ' + d.theme);
  assert.equal(d.theme, 'save');
  const clean = Teach.debrief({ game: { kind: 'game', result: 'win', plies: 50, blunders: 0, mistakes: 0, inaccuracies: 1, hints: 0, tags: {} }, recs: [], how: 'Checkmate.', prior: [], stage: 1, good: null });
  log('CLEAN\n  ' + clean.lines.join('\n  '));
}
// ---- plan advice
log('PLAN start', Teach.planAdvice(new Chess().fen(), 'w'));
log('PLAN ahead', Teach.planAdvice('4k3/8/8/8/8/8/PPP5/R3K3 w Q - 0 30', 'w'));
log('PLAN danger', Teach.planAdvice('rnbqkbnr/ppp2ppp/3p4/4p3/4P1Q1/8/PPPP1PPP/RNB1KBNR w KQkq - 0 3', 'w'));
// ---- prompts
{
  const text = Teach.coachPrompt({ stage: 1, stageTitle: 'Safety', training: true, intent: 'plan', question: 'What should my plan be?', fen: new Chess().fen(), youName: 'White', toMove: 'White', moves: '', engineLines: ['e4 e5 Nf3 (about level for the side to move)'], aims: ['Finish getting ready.'], skills: ['Spots threats 70% of the time.'], focus: 'Left a piece hanging' });
  assert.ok(text.includes('Do not tell him which move to play') && text.includes('Aims that fit this position'));
  assert.ok(!/\n\n\n/.test(text), 'no double blank lines');
  log('PROMPT lines:', text.split('\n').length);
  const dp = Teach.debriefPrompt({ stage: 1, stageTitle: 'Safety', result: 'loss', opponent: 'Pip (250)', color: 'White', summary: ['Checkmate.'], moments: ['Move 14 Qd2 (blunder, left a piece hanging): ...'], notes: [], skills: [] });
  assert.ok(dp.includes('His mistakes, in order'));
}
console.log('teach tests passed');
