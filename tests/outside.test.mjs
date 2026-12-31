import assert from 'node:assert/strict';
import * as O from './sitejs/chesscom.js';
const A = '[Event "Live Chess"]\n[White "example82"]\n[Black "opp1"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0';
const B = '[Event "Live Chess"]\n[White "opp2"]\n[Black "example82"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1';
const parts = O.splitGames(`${A}\n\n${B}\n`);
assert.equal(parts.length, 2); assert.ok(parts[1].startsWith('[Event') && parts[1].includes('Qh4#'));
assert.equal(O.splitGames('1. e4 e5 2. Nf3').length, 1); assert.equal(O.splitGames('  ').length, 0);
assert.equal(O.playerIn(parts), 'example82'); assert.equal(O.playerIn([A]), '');
assert.equal(O.colourOf(A, 'Example82'), 'w'); assert.equal(O.colourOf(B, 'example82'), 'b'); assert.equal(O.colourOf(B, 'nobody'), null);
const item = O.toItem({ url: 'https://www.chess.com/game/live/123', pgn: B, rules: 'chess', time_class: 'rapid', end_time: 1798500000,
  white: { username: 'opp2', rating: 655, result: 'checkmated' }, black: { username: 'Example82', rating: 743, result: 'win' } }, 'example82');
assert.deepEqual([item.id, item.human, item.opponent, item.oppRating, item.myRating, item.result, item.timeClass], ['123', 'b', 'opp2', 655, 743, 'win', 'rapid']);
assert.equal(O.toItem({ white: { username: 'me', result: 'agreed' }, black: { username: 'x', result: 'agreed' } }, 'me').result, 'draw');
assert.equal(O.toItem({ white: { username: 'me', result: 'timeout' }, black: { username: 'x', result: 'win' } }, 'me').result, 'loss');
await assert.rejects(() => O.recentGames('a b'), /name/);
console.log('outside-games tests passed');
