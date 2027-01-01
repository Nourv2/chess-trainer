// Lessons by rating. Each bracket starts from what holds players back at that level, and every lesson closes one of
// those gaps. A lesson is the idea in words, one worked example on the board, then positions to solve.
//
// Where the gaps come from: published counts of engine-checked Lichess games by rating (chesstriage.com and chessalis.com,
// read in December 2026). Hung pieces are the largest group of mistakes at the bottom; from about 800 it is walking into the
// opponent's threat; won games that are not won cost a lot at every level; the share of plain judgment grows with rating.

import { t as T, lang } from './i18n.js';
import { SETS } from './lessons-data.js';
import { JUDGE } from './lessons-judge.js';
import * as Coach from './coach.js';
import * as Course from './course.js';

/* ================= the gaps: what costs games, in words the coach uses ================= */

export const GAPS = {
  rules: { label: T('Knowing the special moves'), habit: T('When a rule surprises you, stop and look it up in the lesson. It will come back.') },
  give: { label: T('Keeping your pieces safe'), habit: Coach.RULES.hung_piece },
  take: { label: T('Taking what is free'), habit: Coach.RULES.missed_capture },
  threat: { label: T('Seeing their threats'), habit: Coach.RULES.ignored_threat },
  mate: { label: T('Finding checkmates'), habit: Coach.RULES.missed_mate },
  tactic: { label: T('Finding tactics'), habit: Coach.RULES.missed_tactic },
  opening: { label: T('Opening habits'), habit: T('Centre pawn, knights, bishops, castle. No second move with a piece until the others are out.') },
  convert: { label: T('Winning won games'), habit: T('When you are ahead, trade pieces, stop their one threat, and only then attack.') },
  endgame: { label: T('Endgames'), habit: T('When few pieces are left, bring your king to the middle. It is now a strong piece.') },
  plan: { label: T('Having a plan'), habit: T('No tactic on the board? Find your worst piece and give it a better square.') },
};

/* ================= the lessons ================= */

// set: positions from real games; the first is the worked example, the next `n` are for him to solve.
// tasks: positions of our own, where `only` lists the moves that do what the lesson asks.
// demo: a worked example of our own, with a sentence for each move.
export const LESSONS = [
  /* ---------- under 400 ---------- */
  {
    id: 'worth', gap: 'take', set: 'worth', n: 5, title: T('What the pieces are worth'),
    plain: T('Count in pawns: a knight or a bishop is worth 3, a rook 5, the queen 9. The side with more points usually wins. So when something of theirs stands unguarded, take it.'),
    spot: T('Go through every capture you have. For each one ask: can they take back?'),
    ask: T('Do this on every move, not only when something looks loose.'),
    prompt: T('One of their pieces can be won. Take it.'),
  },
  {
    id: 'special', gap: 'rules', title: T('Castling and en passant'),
    plain: T('Castling moves two pieces at once: the king goes two squares towards a rook, and the rook jumps over him. It makes your king safe and brings the rook into play. You may castle if neither piece has moved, nothing stands between them, and the king is not in check and does not cross or land on an attacked square.'),
    spot: T('En passant: when a pawn runs two squares and lands beside your pawn, you may take it as if it had moved one. Only on the very next move.'),
    ask: T('In your games, aim to castle before move ten.'),
    demo: { fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', line: 'O-O',
      lead: T('The knight and the bishop have left. Nothing stands between your king and your rook.'), notes: [T('The king goes two squares and the rook jumps over him. That is one move.')] },
    tasks: [
      { fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', only: ['e1g1'], prompt: T('Castle. Drag your king two squares towards the rook.'), why: T('Your king is safe behind three pawns, and the rook is ready to come to the centre.'), hint: T('The king moves from e1 to g1.') },
      { fen: 'rnbqk2r/pppp1ppp/5n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R b KQkq - 0 4', only: ['e8g8'], prompt: T('Now as Black: castle.'), why: T('It works the same way for Black: two squares towards the rook.'), hint: T('The king moves from e8 to g8.') },
      { fen: '2k2r2/ppp3pp/2n5/8/8/2N1B3/PPPQ2PP/R3K2R w KQ - 0 1', only: ['e1c1'], prompt: T('Castle here. Careful: one side is not allowed.'), why: T('Their rook on the f-file covers f1, so your king may not cross it. On the other side nothing is attacked, and there he also goes two squares.'), hint: T('Which squares does their rook on f8 look at?') },
      { fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', only: ['e5d6'], prompt: T('Their pawn has just run two squares and stands beside yours. Take it en passant.'), why: T('Your pawn lands behind theirs and theirs comes off the board. One move later it would be too late.'), hint: T('Your pawn goes to d6, the square their pawn jumped over.') },
    ],
  },
  {
    id: 'check3', gap: 'threat', title: T('Three ways out of check'),
    plain: T('When you are in check you must deal with it at once. There are three ways: take the piece that gives check, put something in between, or move the king.'),
    spot: T('Look in that order. Taking the checker wins a piece, blocking keeps your king at home, and moving the king comes last.'),
    ask: T('A knight\'s check cannot be blocked: it jumps.'),
    demo: { fen: '4k3/pp3ppp/8/8/4r3/3B4/PP3PPP/4K2R w K - 0 1', line: 'Bxe4',
      lead: T('Their rook gives check along the e-file. First question: can it be taken?'), notes: [T('The bishop takes it. The check is gone and you have won a rook.')] },
    tasks: [
      { fen: '4r1k1/5ppp/8/8/8/8/3B1PPP/4K2R w K - 0 1', only: ['d2e3'], prompt: T('You are in check and cannot take the rook. Block it.'), why: T('The bishop stands in between, guarded by your pawn, and you can still castle.'), hint: T('Which of your pieces can reach the e-file?') },
      { fen: '6k1/5ppp/8/8/8/1n6/5PPP/2K4R w - - 0 1', only: ['c1b2', 'c1c2'], prompt: T('A knight gives check. It cannot be blocked. Move your king so that he attacks the knight.'), why: T('You leave the check and hit the knight in the same move.'), hint: T('Step next to the knight.') },
      { fen: '6k1/5ppp/8/8/8/8/4qPPP/4K2R w - - 0 1', only: ['e1e2'], prompt: T('Their queen stands right next to your king. What now?'), why: T('Nothing guards the queen, so the king simply takes her.'), hint: T('The king can take too, if the piece is not guarded.') },
    ],
  },
  {
    id: 'stalemate', gap: 'convert', title: T('Do not stalemate them'),
    plain: T('If they have no legal move and are not in check, the game is a draw, however far ahead you are. That is stalemate. It throws away more won games at this level than any attack.'),
    spot: T('Before every quiet move in a won ending, ask: where can their king go after this?'),
    ask: T('When you cannot mate at once, leave their king a square.'),
    demo: { fen: '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', line: 'Qf8#',
      lead: T('If your queen goes to f7, their king has no square and no check: a draw. Look for a check instead.'), notes: [T('With check. The king has no square, and now that wins.')] },
    tasks: [
      { fen: 'k7/8/1K6/8/8/8/8/2Q5 w - - 0 1', only: ['c1c8'], prompt: T('Checkmate in one. Do not stalemate.'), why: T('Queen to c7 would have been a draw. This one gives check.'), hint: T('It has to be a check.') },
      { fen: '8/8/8/8/8/1K6/7Q/k7 w - - 0 1', only: ['h2g1', 'h2h1', 'h2a2', 'h2b2'], prompt: T('Checkmate in one. Several moves do it, and one move draws.'), why: T('Check, and no square left. Queen to c2 would have been stalemate.'), hint: T('Give check along the first rank, or right beside the king with your own king guarding.') },
      { fen: 'k7/2K5/8/8/8/8/8/7R w - - 0 1', only: ['h1a1'], prompt: T('Now with a rook. Checkmate in one.'), why: T('The rook takes the a-file and your king holds the squares beside it.'), hint: T('Use the file their king stands on.') },
    ],
  },
  {
    id: 'promote', gap: 'convert', set: 'promote', n: 5, title: T('Turn a pawn into a queen'),
    plain: T('A pawn that reaches the last rank becomes any piece you like, almost always a queen. That one move is worth eight points, so a pawn close to the end is a threat all by itself.'),
    spot: T('Is one of your pawns one or two steps from the last rank? Then look at every way to clear its path.'),
    ask: T('A far pawn often wins a piece, because they have to give one up to stop it.'),
    prompt: T('Your pawn wants to become a queen. Find the move that makes it work.'),
  },
  {
    id: 'backrank1', gap: 'mate', set: 'backrank1', n: 5, title: T('Mate on the back rank'),
    plain: T('A castled king behind three unmoved pawns is safe from the front and trapped from the side. A rook or a queen that reaches the last rank gives check, and his own pawns block the way out.'),
    spot: T('King behind his own pawns, and nobody guarding the last rank? Look for the check.'),
    ask: T('Push one pawn in front of your own king when you have time, and this will not happen to you.'),
    prompt: T('Checkmate in one, on the last rank.'),
  },

  /* ---------- 400 to 700 ---------- */
  {
    id: 'rules', gap: 'opening', title: T('Four rules for every opening'),
    plain: T('You do not need to know openings by heart. Four rules beat most players at this level: put a pawn in the centre, bring out knights and bishops, do not move a piece twice, and castle.'),
    spot: T('Before each of your first ten moves, ask: which piece of mine is still asleep?'),
    ask: T('Moves like c3, f3 or h4 on move one do none of these four things.'),
    demo: { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', line: 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O',
      lead: T('The start of a game. Watch how much four good moves get done.'),
      notes: [T('A pawn in the centre. It also opens the bishop and the queen.'), T('They do the same.'), T('A knight comes out and attacks their pawn.'), T('They guard it with a knight.'), T('A bishop comes out and looks at f7.'), T('They copy you.'), T('Castled on move four. Centre, two pieces out, king safe.')] },
    tasks: [
      { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', only: ['e2e4', 'd2d4'], prompt: T('Your first move. Put a pawn in the centre.'), why: T('A centre pawn takes space and lets your bishop out.'), hint: T('One of the two pawns in front of your king and queen, two squares.') },
      { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', only: ['g1f3'], prompt: T('Bring out a piece and attack something at the same time.'), why: T('The knight is out and their e-pawn is attacked. Two jobs in one move.'), hint: T('A knight can attack the pawn on e5.') },
      { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', only: ['b8c6'], prompt: T('You are Black. Your e-pawn is attacked. Guard it with a move that also brings out a piece.'), why: T('Guarding with a knight costs you no time. Guarding with the queen would leave her in the way.'), hint: T('Use a knight.') },
      { fen: 'r1bqk2r/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R w KQkq - 0 6', only: ['e1g1'], prompt: T('Centre taken, knight and bishop out. What is still missing?'), why: T('Your king is safe before the fight starts.'), hint: T('Your king is still in the middle.') },
    ],
  },
  {
    id: 'nfork', gap: 'tactic', set: 'nfork', n: 6, title: T('The knight fork'),
    plain: T('A knight attacks up to eight squares at once and cannot be blocked. When it lands where it hits two big pieces, they can only save one.'),
    spot: T('Look for two of their pieces on squares of the same colour, close together. Then look for the square that hits both.'),
    ask: T('Start with checks: a knight that forks the king and the queen wins the queen.'),
    prompt: T('Find the knight jump that attacks two things.'),
  },
  {
    id: 'pin1', gap: 'tactic', title: T('What a pin is'),
    plain: T('A piece is pinned when something bigger stands behind it on the same line. If it moves, the bigger piece is taken. When the king stands behind it, it may not move at all.'),
    spot: T('Look along the lines of the bishops, rooks and queens. Is there one piece in front and a bigger one behind?'),
    ask: T('Pinned yourself? Step out early, before they attack the pinned piece a second time.'),
    demo: { fen: '4k3/ppp2ppp/3p4/4n3/8/8/PPPP1PPP/4R1K1 w - - 0 1', line: 'f4 Kd7 fxe5', lead: T('Their knight stands in front of their king, and your rook looks at both. The knight may not move.'),
      notes: [T('A pinned piece cannot run, so attack it with a pawn.'), T('The king steps aside, too late.'), T('The pawn takes the knight. Two points of profit even if they take back.')] },
    tasks: [
      { fen: 'r1bqkbnr/ppp2ppp/2np4/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4', only: ['f1b5'], prompt: T('Pin their knight on c6 to the king.'), why: T('The knight may not move now, because the king stands behind it.'), hint: T('Which of your pieces can look along the line from c6 to e8?'), miss: T('A normal move, but it does not pin the knight. Use your bishop.') },
      { fen: 'r2qkbnr/ppp2ppp/2np4/4p3/4P1b1/2NP1N2/PPP2PPP/R1BQKB1R w KQkq - 1 5', only: ['f1e2', 'h2h3'], prompt: T('Your knight on f3 is pinned to your queen. Deal with it calmly.'), why: T('Either the bishop steps between knight and queen, or the pawn asks their bishop to decide. Both are good.'), hint: T('Put something between knight and queen, or chase the bishop away.'), miss: T('The pin is still there. Put the bishop on e2, or push the h-pawn one step.') },
      { fen: '5rk1/pp3pp1/6p1/2b5/8/1B1Q3P/PP3PP1/6K1 w - - 0 1', only: ['d3g6'], prompt: T('The pawn on f7 is pinned by your bishop. What does that allow?'), why: T('The pawn seems to guard g6, but it may not move. So the queen takes for nothing.'), hint: T('What does the pinned pawn only seem to guard?'), miss: T('Look at g6. Who really guards it?') },
    ],
  },
  {
    id: 'draws', gap: 'convert', title: T('How a game ends in a draw'),
    plain: T('Four ways besides agreeing: stalemate, the same position three times, fifty moves by each side without a capture or a pawn move, and too few pieces left to give mate.'),
    spot: T('Ahead? Do not repeat moves. Behind? Look for checks that never end, or take their last pawn.'),
    ask: T('A draw from a lost game is half a point won.'),
    demo: { fen: '5r1k/8/6Qp/8/8/1q6/r5PP/6K1 w - - 0 1', line: 'Qxh6+ Kg8 Qg6+ Kh8 Qh6+', lead: T('You are two rooks down and they threaten mate. But their king is open.'),
      notes: [T('Check. He has one square.'), T('He goes there.'), T('Check again.'), T('Back again.'), T('And so on. The position comes back three times: a draw.')] },
    tasks: [
      { fen: '6k1/R5pp/1Q6/8/8/6qP/8/5R1K b - - 0 1', only: ['g3h3'], prompt: T('You are Black and far behind. Find the check that never ends.'), why: T('After the king steps to g1 you check on g3, then on h3 again. He cannot get out.'), hint: T('Take a pawn with check.'), miss: T('They mate you next. Only a check helps.') },
      { fen: '8/8/8/3k4/8/4Kp2/6B1/7n w - - 0 1', only: ['g2f3', 'e3f3'], prompt: T('It is their last pawn. Make sure nobody can win.'), why: T('Without that pawn, neither side has enough pieces to give mate.'), hint: T('A pawn is the only thing here that can become a queen.'), miss: T('The pawn is still alive. Take it.') },
      { fen: '6k1/5ppp/8/8/8/8/1Q3PPP/4R1K1 w - - 0 1', only: ['b2b8', 'e1e8'], prompt: T('You are far ahead and this position has already come up twice. Do not repeat: finish it.'), why: T('Checkmate. When you are ahead, every move should bring you closer to the end.'), hint: T('Look at the last rank.'), miss: T('Going back and forth would be a draw. There is a mate in one.') },
    ],
  },
  {
    id: 'shield', gap: 'give', title: T('The pawns in front of your king'),
    plain: T('The three pawns in front of a castled king are his wall. Every push leaves a hole that never closes again. One small step of the h-pawn is often fine. Two pushes, or the f-pawn and the g-pawn, open the door.'),
    spot: T('Before you push a pawn near your king, ask: which squares does it stop guarding, and which of their pieces can get there?'),
    ask: T('Attack with pawns on the side where your king is not.'),
    demo: { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', line: 'f3 e5 g4 Qh4#', lead: T('This is how fast it can go wrong.'),
      notes: [T('The f-pawn moves and opens the line to the king.'), T('They open a way for their queen.'), T('A second push, and the last guard is gone.'), T('Checkmate after two moves.')] },
    tasks: [
      { fen: 'rnbqkbnr/ppppp2p/5p2/6p1/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3', only: ['d1h5'], prompt: T('Now they pushed the wrong pawns. Punish it.'), why: T('Checkmate. The f-pawn and the g-pawn left the line to the king open.'), hint: T('Which of your pieces can reach the line that ends at e8?'), miss: T('There is a mate in one here.') },
      { fen: 'r1bq1rk1/ppp2p2/2np1n1p/2b1p1p1/2B1P2B/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 9', only: ['f3g5'], prompt: T('They pushed two pawns in front of their castled king. Break in.'), why: T('The knight takes a pawn. When they take back, your bishop takes too and pins the knight on f6. Their king has no wall left.'), hint: T('Which pawn can a knight take to open the way?'), miss: T('That gives them time. Take on g5 now.') },
      { fen: 'r2q1rk1/ppp2ppp/2np1n2/2b1p3/2B1P1b1/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 6 7', only: ['h2h3'], prompt: T('Their bishop pins your knight. Here one small pawn step is right. Which one?'), why: T('One step of the h-pawn asks the bishop to decide and leaves the wall whole. Pushing the g-pawn now as well would open it.'), hint: T('One step, on the edge.'), miss: T('Playable, but look for the small pawn step that chases the bishop.') },
    ],
  },
  {
    id: 'qfork', gap: 'tactic', set: 'qfork', n: 5, title: T('The queen hits two at once'),
    plain: T('The queen moves in eight directions, so she forks better than anyone. The usual way: she gives check, and the same move attacks something nobody guards.'),
    spot: T('First list their unguarded pieces. Then look for a queen check that also touches one of them.'),
    ask: T('This is also why your own pieces should guard each other.'),
    prompt: T('Find the queen move that attacks two things.'),
  },
  {
    id: 'kiss', gap: 'mate', set: 'kiss', n: 6, title: T('Mate with a guarded queen'),
    plain: T('The most common checkmate of all. The queen goes right next to their king, and another of your pieces guards her. He cannot take her, and she covers every square around him.'),
    spot: T('Which squares next to their king do you already attack with another piece? Can the queen get to one of them?'),
    ask: T('One queen alone cannot do it. Bring a helper first.'),
    prompt: T('Checkmate in one, with the queen right next to the king.'),
  },
  {
    id: 'backrank2', gap: 'mate', set: 'backrank2', n: 5, title: T('Break the guard of the back rank'),
    plain: T('When a rook or a queen guards their last rank, count. If you can put more pieces on that square than they can, you check, they take, and your second piece gives checkmate.'),
    spot: T('King shut in by his pawns, one defender on the last rank, and two of yours that can get there.'),
    ask: T('Giving up a rook for checkmate is always a good trade.'),
    prompt: T('Checkmate in two, on the last rank. Find the first move.'),
  },
  {
    id: 'ahead', gap: 'convert', title: T('Ahead? Trade pieces'),
    plain: T('A piece more counts most when little else is left. So when you are ahead, trade pieces of the same value, and keep your pawns. Every trade makes your extra piece bigger and leaves them fewer tricks.'),
    spot: T('Count the points. Ahead: offer trades. Behind: avoid them.'),
    ask: T('Trade pieces, not pawns: you need a pawn to make a queen.'),
    demo: { fen: '5k2/4qppp/8/8/8/2N1Q3/5PPP/6K1 w - - 0 1', line: 'Qxe7+ Kxe7 Kf1 Kd6 Ke2',
      lead: T('You are a knight ahead and the queens face each other.'), notes: [T('Trade them. A queen for a queen.'), T('They take back.'), T('Without queens they have no attack left.'), T('Their king comes out.'), T('And yours can walk into the middle in peace. The extra knight will win pawns.')] },
    tasks: [
      { fen: '3r4/4kppp/8/8/8/2N5/5PPP/3R2K1 w - - 0 1', only: ['d1d8'], prompt: T('You are a knight ahead. Make the position simpler.'), why: T('Rook for rook. Now it is a knight and pawns against pawns alone.'), hint: T('The rooks face each other.') },
      { fen: '6k1/5ppp/2n1r3/8/8/4R3/5PPP/6K1 b - - 0 1', only: ['e6e3'], prompt: T('Now as Black: you are a knight ahead. Which trade helps you?'), why: T('The rooks go, and your knight has nobody left to fear.'), hint: T('The rooks face each other on the e-file.') },
      { fen: '8/2bk2pp/8/8/5B2/2N5/5PPP/6K1 w - - 0 1', only: ['f4c7'], prompt: T('You are a knight ahead once more. Trade the last piece they have.'), why: T('They have only a king and pawns now. They can no longer hurt you.'), hint: T('Bishop for bishop.') },
    ],
  },
  {
    id: 'queenout', gap: 'opening', title: T('When their queen comes out early'),
    plain: T('Many players at this level bring the queen out on move two and aim at f7. It looks dangerous and is not, if you stay calm: guard what she attacks with a move that brings out a piece, and then chase her.'),
    spot: T('Each time she moves, ask two things: is f7 attacked twice, and is my e-pawn guarded?'),
    ask: T('Do not answer with your own queen. Every knight move that hits theirs is a free move for you.'),
    demo: { fen: 'rnbqkbnr/pppp1ppp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2', line: 'Nc6 Bc4 g6 Qf3 Nf6 Ne2 Bg7',
      lead: T('Their queen attacks your e-pawn. You are Black.'),
      notes: [T('Guard the pawn and bring out a knight.'), T('Now queen and bishop both aim at f7. That is a checkmate threat.'), T('Block it and hit the queen.'), T('She steps back and aims at f7 again.'), T('The knight comes out and stands in her way.'), T('They finally bring out a piece.'), T('You have three pieces working. Their queen has moved twice for nothing.')] },
    tasks: [
      { fen: 'rnbqkbnr/pppp1ppp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2', only: ['b8c6'], prompt: T('Your e-pawn is attacked. Guard it with a move that brings out a piece.'), why: T('The pawn is safe and a knight is out. If you push the g-pawn first, she takes on e5 with check and wins your rook.'), hint: T('Use a knight.') },
      { fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', only: ['g7g6'], prompt: T('They threaten checkmate on f7. Stop it and hit the queen.'), why: T('The queen is attacked and has to move, so you win time.'), hint: T('A pawn can block her and attack her.') },
      { fen: 'r1bqkbnr/pppp1p1p/2n3p1/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 1 4', only: ['g8f6'], prompt: T('Checkmate on f7 is threatened again. Stop it with a knight.'), why: T('The knight blocks the file and is out for good.'), hint: T('Put something between the queen and f7.') },
      { fen: 'rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3', only: ['b1c3'], prompt: T('Now you are White, and their queen is out. Bring out a piece and win time.'), why: T('She must move again, and you already have a knight out.'), hint: T('Which knight can attack d5?') },
    ],
  },
  {
    id: 'rookmate', gap: 'convert', title: T('Checkmate with king and rook'),
    plain: T('One rook and your king are enough. The rook builds a fence their king cannot cross, your king pushes him back, and on the edge of the board the rook gives checkmate.'),
    spot: T('The mate always looks the same: their king on the edge, yours right opposite him, and the rook giving check along the edge.'),
    ask: T('Play the drill on the Learn page until you can do it without thinking. It wins games you already earned.'),
    demo: { fen: '4k3/7R/3K4/8/8/8/8/8 w - - 0 1', line: 'Ra7 Kd8 Ra8#',
      lead: T('Their king is on the edge and your rook fences him in. The kings are not opposite each other yet.'),
      notes: [T('Wait. The rook stays on the seventh rank, so the fence holds, and they have to move.'), T('He steps opposite your king.'), T('Now it is checkmate.')] },
    tasks: [
      { fen: '3k4/7R/3K4/8/8/8/8/8 w - - 0 1', only: ['h7h8'], prompt: T('The kings stand opposite each other. Finish it.'), why: T('Check along the edge, and your king holds the three squares in front of him.'), hint: T('Give check on the last rank.') },
      { fen: '3k4/R7/4K3/8/8/8/8/8 w - - 0 1', only: ['a7h7', 'a7g7'], prompt: T('Not opposite yet. Make a waiting move that keeps the fence.'), miss: T('Go further away, to g7 or h7. Then you can give check on the last rank.'), why: T('The rook stays on the seventh rank, on the far side. If he steps opposite your king, you mate at once.'), hint: T('Move the rook along the same rank, to the other side.') },
      { fen: '8/8/8/8/R7/1k6/8/4K3 w - - 0 1', only: ['a4h4', 'a4g4', 'a4f4', 'a4e4'], prompt: T('Your rook is attacked. Save it without opening the fence.'), why: T('It stays on the same rank, far away from him. He still cannot cross.'), hint: T('Go far along the same rank.') },
      { fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', only: ['a1a4'], prompt: T('Start the fence: keep their king in the upper half of the board.'), why: T('The fourth rank is closed to him now. Next your king comes up to help.'), hint: T('Which rank is right below their king?') },
    ],
  },

  /* ---------- 700 to 1000 ---------- */
  {
    id: 'meet', gap: 'threat', set: 'meet', n: 5, title: T('Their last move had a reason'),
    plain: T('From about 800, most mistakes are no longer pieces left standing. They are threats that were not seen. So first ask what their move wants. Then look for your own move.'),
    spot: T('Pretend it is their turn again. What would they play? That is the threat.'),
    ask: T('The best answer stops the threat and helps you at the same time.'),
    prompt: T('The red arrow is their last move. It threatens something. Find your best answer.'),
  },
  {
    id: 'defender', gap: 'tactic', set: 'defender', n: 5, title: T('Take away the guard'),
    plain: T('A piece is only as safe as the piece that guards it. Take the guard, even in an even trade, and what it was guarding falls.'),
    spot: T('Pick a piece you would like to win. Who guards it? Can you take that one, or chase it off?'),
    ask: T('Look hardest at pieces that guard two things.'),
    prompt: T('One of their pieces is holding the position together. Remove it.'),
  },
  {
    id: 'skewer', gap: 'tactic', set: 'skewer', n: 5, title: T('The skewer'),
    plain: T('A skewer attacks two pieces on one line, with the bigger one in front. It has to step aside, and you take what stood behind it.'),
    spot: T('Is their king or queen on the same line as another piece? Look for a check along that line.'),
    ask: T('Rooks, bishops and queens skewer. Endgames are full of them.'),
    prompt: T('Check along a line and win what stands behind.'),
  },
  {
    id: 'disccheck', gap: 'tactic', set: 'disccheck', n: 5, title: T('Discovered check'),
    plain: T('One piece steps out of the way and the piece behind it gives check. The one that moved is free to do whatever it likes, because they must answer the check first.'),
    spot: T('Do you have a rook, bishop or queen aimed at their king, with one of your own pieces in between? That piece is loaded.'),
    ask: T('Use the free move for the biggest thing on the board, usually their queen.'),
    prompt: T('Find the discovered check. Sometimes you need one other check first.'),
  },
  {
    id: 'smother', gap: 'mate', set: 'smother', n: 5, title: T('Smothered mate'),
    plain: T('A king surrounded by his own pieces has nowhere to go. A knight can still reach him, because it jumps. It is checkmate with a single knight.'),
    spot: T('King in the corner, his own rook and pawns around him, and your knight close by.'),
    ask: T('It looks like luck, but the pattern is always the same.'),
    prompt: T('Their king is shut in by his own pieces. Find the knight move.'),
  },
  {
    id: 'files', gap: 'plan', title: T('Rooks need open files'),
    plain: T('No tactic on the board? Then improve your worst piece. That is often a rook. Rooks are strong on files without pawns, and strongest on the seventh rank, where their pawns stand.'),
    spot: T('Find the file with no pawns on it. Whoever puts a rook there first usually keeps it.'),
    ask: T('First the open file, then the seventh rank, then a second rook behind the first.'),
    demo: { fen: '6k1/pp3ppp/8/8/8/8/PP3PPP/R5K1 w - - 0 1', line: 'Rd1 h6 Rd7',
      lead: T('The d-file has no pawns on it. Your rook is asleep in the corner.'), notes: [T('Take the open file. Now the rook looks down the whole board.'), T('They give their king some air.'), T('Down to the seventh rank. The rook attacks b7 and holds their king back.')] },
    tasks: [
      { fen: 'r4rk1/ppp2ppp/2n5/8/8/2N5/PPP2PPP/R4RK1 w - - 0 1', only: ['a1d1', 'f1d1', 'a1e1', 'f1e1'], prompt: T('No tactic here. Give a rook an open file.'), why: T('The d-file and the e-file have no pawns. Your rook is the first one there.'), hint: T('Two files have no pawns at all.') },
      { fen: 'r5k1/pp3ppp/8/8/8/8/PP3PPP/3R2K1 w - - 0 1', only: ['d1d7'], prompt: T('Your rook has the open file. Where is it strongest?'), why: T('On the seventh rank it attacks b7 and shuts their king in.'), hint: T('Go where their pawns stand.') },
      { fen: 'r4rk1/pp3ppp/8/8/8/8/PP1R1PPP/5RK1 w - - 0 1', only: ['f1d1'], prompt: T('One rook is on the file. Make it stronger still.'), why: T('Two rooks on one file guard each other. They can no longer push you off it.'), hint: T('Put the second rook behind the first.') },
      { fen: '2r2rk1/pp3ppp/8/8/8/8/PP3PPP/R4RK1 b - - 0 1', only: ['c8c2'], prompt: T('Now as Black. Your rook has an open file: use it.'), why: T('For Black it is the second rank. The rook attacks b2 at once.'), hint: T('For Black, their pawns stand on the second rank.') },
    ],
  },
  {
    id: 'opposition', gap: 'endgame', title: T('King and pawn: the opposition'),
    plain: T('With one pawn left, the kings decide. When they face each other with one square in between, the side that does not have to move is stronger: the other king must give way. That is the opposition.'),
    spot: T('Put your king in front of your pawn, not behind it. Then take the opposition.'),
    ask: T('Defending works the same way: step in front of their king and make him give way.'),
    demo: { fen: '4k3/8/8/4K3/4P3/8/8/8 w - - 0 1', line: 'Ke6 Kf8 Kd7 Kf7 e5 Kf8 e6',
      lead: T('Your king is in front of the pawn. That is where he belongs.'), notes: [T('Straight in front of their king, with one square between. They have to give way.'), T('They step to one side.'), T('You step to the other, and hold the squares the pawn needs.'), T('Their king comes back.'), T('Now the pawn walks.'), T('They can only wait.'), T('Nothing stops it any more. It becomes a queen.')] },
    tasks: [
      { fen: '8/3k4/8/4K3/3P4/8/8/8 w - - 0 1', only: ['e5d5'], prompt: T('One king move wins, everything else is a draw. Take the opposition.'), why: T('The kings face each other and they must move. Your king gets past.'), hint: T('Face their king with one square between you.') },
      { fen: '5k2/8/8/3K4/5P2/8/8/8 w - - 0 1', only: ['d5e6'], prompt: T('Where does your king go? Only one square wins.'), why: T('He gets in front of the pawn before their king can. The pawn can wait.'), hint: T('Get your king in front of the pawn.') },
      { fen: '8/8/8/5k2/8/4KP2/8/8 b - - 0 1', only: ['f5e5'], prompt: T('Now you are defending. One move holds the draw.'), why: T('You stand in front of their king and he cannot get past.'), hint: T('Take the opposition yourself.') },
      { fen: '4k3/8/8/4K3/6P1/8/8/8 b - - 0 1', only: ['e8e7'], prompt: T('Defend again. Only one move draws.'), why: T('Face to face again. If he goes round one side, you go with him.'), hint: T('Step straight in front of their king.') },
    ],
  },
  {
    id: 'clock', gap: 'plan', title: T('Use your clock'),
    plain: T('Ten minutes is about fifteen seconds a move. Spend it unevenly: when only one move makes sense, play it at once, and keep the time for the moments that decide the game.'),
    spot: T('Stop and think when something can be taken, when there is a check, or when a move looks too good to be true.'),
    ask: T('If you often lose on time, play the first five moves of your opening quickly. If you often have five minutes left at the end, you moved too fast.'),
    demo: { fen: 'r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', line: 'Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#',
      lead: T('Their knight jumped forward and the e-pawn stands free. Watch White take it without thinking.'),
      notes: [T('A free pawn, taken in one second.'), T('The queen attacks the knight and the g-pawn at once.'), T('Greedy again: a fork.'), T('She takes the pawn and attacks the rook.'), T('The rook steps aside.'), T('Check.'), T('Blocked, but look at the king: his own pieces shut him in.'), T('Checkmate. Twenty seconds of thought on the first move would have saved the game.')] },
    tasks: [
      { fen: 'r1bqkbnr/pppp1ppp/2n5/8/3pP3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4', only: ['f3d4'], prompt: T('They took your pawn. One natural move: play it at once.'), why: T('You take back. No need to think here, so save the time.'), hint: T('Take back.') },
      { fen: '6k1/5ppp/8/8/8/4B3/5PPP/2r3K1 w - - 0 1', only: ['e3c1'], prompt: T('You are in check. Count your legal moves before you spend any time.'), why: T('There was only one legal move, and it wins a rook.'), hint: T('Can the rook be taken?') },
      { fen: 'r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', only: ['f3d4', 'e1g1', 'c2c3', 'b1c3'], prompt: T('Here it pays to stop. A pawn stands free. What do you play?'), why: T('Right: the free pawn was bait. A calm move keeps you well placed.'), miss: T('If you take the pawn, their queen comes to g5 and attacks two things. Look for a calm move.'), hint: T('Trade the knight, castle, or develop.') },
    ],
  },

  /* ---------- 1000 to 1300 ---------- */
  {
    id: 'deflect', gap: 'tactic', set: 'deflect', n: 5, title: T('Pull the guard away'),
    plain: T('Sometimes the guard cannot be taken, but it can be forced to leave. Offer it something it has to take, or attack it so that it must move. What it was guarding is then free.'),
    spot: T('Look for a piece with a job it cannot leave. Then ask what would make it leave.'),
    ask: T('Checks and captures pull hardest, because they have to be answered.'),
    prompt: T('One of their pieces has an important job. Make it leave.'),
  },
  {
    id: 'attract', gap: 'tactic', set: 'attract', n: 5, title: T('Pull the king onto a bad square'),
    plain: T('A sacrifice can drag a piece, often the king, to a square where the next move hits it. You give something up only because you see what comes after.'),
    spot: T('Think backwards: on which square would their king or queen fall into a fork or a mate? Can you force it there?'),
    ask: T('Before you give anything up, see the move that wins it back.'),
    prompt: T('A sacrifice pulls a piece onto the wrong square. Find it.'),
  },
  {
    id: 'between', gap: 'threat', set: 'between', n: 5, title: T('The move in between'),
    plain: T('They take something and expect you to take back. You do not have to do it at once. A check or a bigger threat first, and then you take back, with interest.'),
    spot: T('Before every recapture, look for a check or a threat that comes first.'),
    ask: T('Remember that they can do it to you: a trade is not over until it is quiet.'),
    prompt: T('Do not play the obvious move. Something stronger comes first.'),
  },
  {
    id: 'trapped', gap: 'tactic', set: 'trapped', n: 5, title: T('Trap a piece'),
    plain: T('A piece without a safe square is lost, even if nobody attacks it yet. Take away its last squares first, and attack it afterwards.'),
    spot: T('Look at their pieces that have gone far into your side. Count the safe squares each one has.'),
    ask: T('Do the same for your own bishop or queen before you go hunting pawns.'),
    prompt: T('One of their pieces has run out of squares. Win it.'),
  },
  {
    id: 'double', gap: 'mate', set: 'double', n: 5, title: T('Double check'),
    plain: T('Two pieces give check at once. They cannot take both or block both, so the king has to move. That makes it the most forcing move in chess.'),
    spot: T('A piece in front of your rook, bishop or queen that can itself give check when it moves.'),
    ask: T('In a double check your pieces may even stand where they could be taken.'),
    prompt: T('Win with a double check. Sometimes another check has to come first.'),
  },
  {
    id: 'rookend', gap: 'endgame', set: 'rookend', n: 5, title: T('Rook endings: be active'),
    plain: T('Rook endings are the most common of all. An active rook is worth more than a pawn. Put it behind passed pawns, yours or theirs, and keep it far enough away to give checks.'),
    spot: T('Is your rook attacking something, or only guarding? If it only guards, look for a better place.'),
    ask: T('Behind your passed pawn, the rook gets stronger with each step the pawn takes.'),
    prompt: T('A rook ending. Find the active move that wins.'),
    demo: { fen: '1r4k1/5ppp/8/P7/8/8/5PPP/R5K1 w - - 0 1', line: 'a6 Ra8 a7 Kf8 Kf1 Ke7 Ke2 Kd6 Kd3',
      lead: T('Your rook stands behind your passed pawn. That is its best place.'), notes: [T('Each step of the pawn gives your rook one square more.'), T('Their rook has to stand in front of it, with one square less.'), T('Now their rook is stuck: if it leaves a8, your pawn becomes a queen.'), T('Their king comes to help.'), T('So does yours.'), T('They come closer.'), T('Your rook is free, theirs is stuck.'), T('They go for the pawn.'), T('While they are busy over there, your king wins on the other side.')] },
  },
  {
    id: 'defend2', gap: 'threat', set: 'defend2', n: 5, title: T('Find the only defence'),
    plain: T('Being attacked is not the same as losing. In most bad moments there is exactly one move that holds, and it is easy to miss because it is quiet.'),
    spot: T('Name their threat first. Then list every way to meet it: move away, guard, block, take the attacker, or make a bigger threat.'),
    ask: T('Try the odd-looking moves too, such as a king step or a piece going back.'),
    prompt: T('Only one move holds here. Find it.'),
  },
  {
    id: 'calc', gap: 'tactic', set: 'calc', n: 5, title: T('Count the exchange to its end'),
    plain: T('A capture is not over when they take back. Follow it until nobody can take any more, and only then count.'),
    spot: T('Say the moves to yourself: I take, they take back, and then what do I have?'),
    ask: T('The move after their recapture is where most combinations hide.'),
    prompt: T('Start with a capture. They will take back, so see what comes after that.'),
  },
  {
    id: 'passed', gap: 'endgame', set: 'passed', n: 5, title: T('The pawn that runs'),
    plain: T('A pawn far up the board ties their pieces down. Often you can give something up to let it through, because a new queen pays for everything.'),
    spot: T('Is one of your pawns two or three steps from the end? Count whether they can stop it, and with what.'),
    ask: T('When they have to watch the pawn, look at what they stop watching.'),
    prompt: T('One of your pawns decides this position. Find the pawn move.'),
  },

  /* ---------- 1300 to 1600 ---------- */
  {
    id: 'quiet', gap: 'tactic', set: 'quiet', n: 5, title: T('The quiet killer'),
    plain: T('Not every winning move is a check or a capture. Sometimes the strongest move only makes a threat that cannot be stopped. These are the hardest to find, because nothing on the board shouts.'),
    spot: T('You have looked at the checks and the captures and none works? Ask what you would play if you had two moves in a row. Then play the first one.'),
    ask: T('Check that they really have no good answer. That is the whole point.'),
    prompt: T('The winning move is neither a check nor a capture. Find it.'),
  },
  {
    id: 'clear', gap: 'tactic', set: 'clear', n: 5, title: T('Clear the way'),
    plain: T('Your own piece can stand on the square or the line you need. Move it away with a threat, even if it is lost, and the piece behind gets through.'),
    spot: T('You see a winning move, but one of your own pieces is in the way? Get rid of it with tempo.'),
    ask: T('The best clearing moves are checks: they leave no time to repair anything.'),
    prompt: T('One of your own pieces is in the way. Clear the line.'),
  },
  {
    id: 'greek', gap: 'plan', set: 'greek', n: 5, title: T('The bishop sacrifice on h7'),
    plain: T('The most famous attack on a castled king. The bishop takes the pawn on h7 with check, the king is pulled out, and the knight and queen follow him.'),
    spot: T('Count your helpers: a bishop that sees h7, a knight that can jump to g5, a queen that can reach h5. And no knight of theirs guarding h7.'),
    ask: T('If one helper is missing, build up first. Then it does not run away.'),
    prompt: T('Their king looks safe. Break in with the bishop.'),
  },
  {
    id: 'interfere', gap: 'tactic', set: 'interfere', n: 5, title: T('Cut the line'),
    plain: T('Two of their pieces protect each other along a line. Put something of yours in between, and the connection is gone. Whatever they do, one side falls.'),
    spot: T('Find a guard that works from far away. Is there a square on its line where you can land with a threat?'),
    ask: T('The piece you put in between is often a sacrifice.'),
    prompt: T('Cut the line between a piece and its guard.'),
  },
  {
    id: 'towers', gap: 'endgame', title: T('Two rook endings to know by heart'),
    plain: T('With a rook and a pawn against a rook, two positions decide almost everything. The bridge wins: your rook shields your king from the checks. The wall draws: your rook stands on the rank in front of their king, so he cannot come forward. When the pawn moves up, your rook goes far back and gives checks from behind.'),
    spot: T('Is the pawn one step from the end and your king in front of it? Build the bridge. Are you defending with your king in front of the pawn? Build the wall.'),
    ask: T('Learn these two and you will win and save endings others only guess at.'),
    demo: { fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1', line: 'Rd1+ Ke7 Rd4 Ra1 Kc7 Rc1+ Kb6 Rb1+ Kc6 Rc1+ Kb5 Rb1+ Rb4',
      lead: T('Your pawn is one step away, but your own king is in front of it, and once he steps out he will be checked.'),
      notes: [T('First push their king one file further away.'), T('He has to go.'), T('The key move: the rook goes to the fourth rank. Later it will be the shield.'), T('They wait behind the pawn.'), T('Now your king steps out.'), T('Check.'), T('He walks towards your rook.'), T('Check again.'), T('Closer.'), T('And again.'), T('One more step.'), T('The last check.'), T('The rook steps in between. No checks are left and the pawn becomes a queen.')] },
    tasks: [
      { fen: '1K6/1P2k3/8/8/8/8/r7/3R4 w - - 0 1', only: ['d1d4'], prompt: T('Their king is pushed away. Now start the bridge.'), why: T('On the fourth rank the rook will block the last check.'), hint: T('The rook goes to the fourth rank.'), miss: T('That may still win, but not by the bridge. Put the rook where it can shield your king later.') },
      { fen: '4k3/R7/8/3KP3/8/8/8/1r6 b - - 0 1', only: ['b1b6'], prompt: T('You are Black and defending. Build the wall.'), why: T('On the sixth rank your rook stops their king from coming forward. He can only push the pawn.'), hint: T('Put the rook on the rank in front of their king.'), miss: T('That may still hold, but the wall is the simple way: keep their king from reaching the sixth rank.') },
      { fen: '4k3/R7/1r2P3/3K4/8/8/8/8 b - - 0 1', only: ['b6b1', 'b6b2', 'b6b3'], prompt: T('The pawn has moved up, so the wall is no longer needed. What does your rook do now?'), why: T('Far away and behind. Their king has no pawn to hide behind any more, so the checks never end.'), hint: T('Go far away, so that you can check from behind.'), miss: T('Go further back. Checks work best from far away.') },
    ],
  },
  {
    id: 'zugzwang', gap: 'endgame', set: 'zugzwang', n: 5, title: T('When having to move is the problem'),
    plain: T('In the endgame there comes a moment when every move makes things worse. You cannot pass in chess. If you can give them the move at that moment, their position falls apart by itself.'),
    spot: T('Their pieces are all standing on the only squares that hold. Do you have a move that changes nothing?'),
    ask: T('Keep a spare pawn move for this moment.'),
    prompt: T('Find the move after which anything they do loses something.'),
  },
  {
    id: 'mate3', gap: 'mate', set: 'mate3', n: 5, title: T('See the mate three moves ahead'),
    plain: T('Longer mates are short ones with a step in front. Every move is a check or a threat that leaves them one answer, so there is less to count than it seems.'),
    spot: T('Look only at checks first. After each one ask: how many squares does the king still have?'),
    ask: T('Work backwards from a mating picture you know.'),
    prompt: T('There is a forced checkmate in three moves. Find the first one.'),
  },
  {
    id: 'exposed', gap: 'tactic', set: 'exposed', n: 5, title: T('An open king'),
    plain: T('A king without pawns in front of him cannot hide. Each check costs them a move, and with the queen near him a check often picks something up on the way.'),
    spot: T('Count the checks you have. Then look for one that also attacks a loose piece.'),
    ask: T('Do not trade queens while their king is open, unless it wins something.'),
    prompt: T('Their king is open. Find the check that wins something.'),
  },
  {
    id: 'pawnend', gap: 'endgame', set: 'pawnend', n: 5, title: T('Pawn endings are counting'),
    plain: T('With only kings and pawns left, every single move matters, and one tempo decides the game. Here you do not feel your way: you count.'),
    spot: T('Who queens first? Can your king get in front, or take the opposition? Do you have a spare pawn move?'),
    ask: T('Before you trade the last pieces, count the pawn ending that follows.'),
    prompt: T('A quiet move decides this pawn ending. Find it.'),
  },
  /* ---------- added later: b0 ---------- */
  {
    id: 'safe', gap: 'give', judge: 'safe', kind: 'judge', n: 6, skill: 'guard', title: T('Is this move safe?'),
    plain: T('Most games below 1000 are lost by one thing: a piece goes to a square where it can be taken. The cure is a check of three seconds. Put the move on the board in your head, then look at that square with their eyes.'),
    spot: T('Who of theirs can take on that square? Who of yours takes back? And is what you get worth what you give?'),
    ask: T('Do this check on every single move, also when the move looks obvious. Those are the ones that go wrong.'),
    prompt: T('You want to play this move. Is it safe?'),
    options: [{ text: T('Yes, it is safe'), value: 'yes' }, { text: T('No, it loses something'), value: 'no' }],
  },
  {
    id: 'see', gap: 'threat', judge: 'see', kind: 'tap', n: 6, skill: 'threat', title: T('What does their move attack?'),
    plain: T('Every move does something new: it attacks a piece, or it opens a line for a piece behind it. If you know what changed, you cannot be surprised.'),
    spot: T('Look at the piece that moved: where can it take now? Then look at the line it left: what stands behind it?'),
    ask: T('Say it to yourself before each move: they attack this.'),
    prompt: T('They have just moved. Tap the piece of yours that is under attack now.'),
  },
  {
    id: 'look1', gap: 'mate', set: 'look1', n: 6, title: T('Go through every check'),
    plain: T('Checkmate is always a check. So if you look at every check you have, you will never miss a mate in one again. Most checks are useless, but it takes only a few seconds to go through them.'),
    spot: T('Name each check, one by one. For each: can their king step away, can the piece be taken, can something be put in between?'),
    ask: T('Look at your checks every time you are about to move, above all when you are far ahead.'),
    prompt: T('You have several checks. Exactly one is checkmate. Play it.'),
  },

  /* ---------- added later: b1 ---------- */
  {
    id: 'trade', gap: 'give', judge: 'trade', kind: 'trade', n: 6, title: T('Who wins the exchange?'),
    plain: T('When several pieces aim at one square, both sides take in turn. You start, they take back, you take again. Do the sum before you begin, not in the middle.'),
    spot: T('Order the takers from cheap to expensive on both sides. Write down in your head: I win, they win, I win. Stop as soon as a side would lose by going on.'),
    ask: T('If you cannot do the sum, do not start the exchange.'),
    prompt: T('You take here, and both sides go on taking as long as it pays. How does it end for you?'),
    options: [{ text: T('I win material'), value: 'win' }, { text: T('It is even'), value: 'even' }, { text: T('I lose material'), value: 'lose' }],
  },
  {
    id: 'leave', gap: 'give', judge: 'leave', kind: 'judge', n: 6, skill: 'guard', title: T('What was that piece guarding?'),
    plain: T('A piece often has a job you do not notice: it guards another one. The square you move to may be perfectly safe, and still you lose something, because the guard has left.'),
    spot: T('Before you lift a piece, look at everything it touches. Is one of your own pieces there that they attack?'),
    ask: T('Two questions, every move: is the new square safe, and does the old job still get done?'),
    prompt: T('You want to play this move. Look at what the piece leaves behind. Is it safe?'),
    options: [{ text: T('Yes, it is safe'), value: 'yes' }, { text: T('No, it loses something'), value: 'no' }],
  },
  {
    id: 'f7', gap: 'tactic', set: 'f7', n: 5, title: T('The weak square f7'),
    plain: T('At the start of the game one square is guarded by the king alone: f7 for Black, f2 for White. If two of your pieces aim at it, something breaks there: a pawn, the castling, or the king himself.'),
    spot: T('Bishop on c4, knight to g5 or e5, queen to f3 or h5: count your pieces aimed at f7 against their guards.'),
    ask: T('The same is true for you: before you castle, keep an eye on f7 or f2.'),
    prompt: T('Their king\'s weak square is under fire. Find the strongest move.'),
  },

  /* ---------- added later: b2 ---------- */
  {
    id: 'poison', gap: 'take', judge: 'poison', kind: 'judge', n: 6, skill: 'guard', title: T('Free, or a trap?'),
    plain: T('You know now that free pieces must be taken. The next step: some of them are bait. The capture itself is fine, but your piece is then missing somewhere, or it does not get back.'),
    spot: T('Take it in your head first. Then ask: what is their best answer? Look at their checks, at what your piece was guarding, and at the way back.'),
    ask: T('If you see no trap after an honest look, take it. Being afraid of everything costs games as well.'),
    prompt: T('Something can be taken here. Would you take it?'),
    options: [{ text: T('Yes, take it'), value: 'yes' }, { text: T('No, it is a trap'), value: 'no' }],
  },
  {
    id: 'pinwin', gap: 'tactic', set: 'pinwin', n: 5, title: T('Win the pinned piece'),
    plain: T('A pinned piece cannot run away: the king or something valuable stands behind it. So do not take it at once with a bad trade. Attack it once more, best of all with a pawn.'),
    spot: T('Which of their pieces is stuck in front of the king? How many times is it attacked, how many times guarded? Can you add one more?'),
    ask: T('A pinned piece does not really guard anything either. That is often the point.'),
    prompt: T('One of their pieces is pinned and cannot move. Use it.'),
  },
  {
    id: 'opera', gap: 'mate', set: 'opera', n: 5, title: T('Rook and bishop mate together'),
    plain: T('The rook gives check on the last row or on an open file, and the bishop takes away the squares beside the king or guards the rook. It is one of the most common mates against a castled king or one left in the middle.'),
    spot: T('Your bishop aims at the squares around their king and a file is open? Look for the check with the rook or the queen.'),
    ask: T('Even a sacrifice pays when it opens that file.'),
    prompt: T('Rook and bishop work together. Find the way to checkmate.'),
  },
  {
    id: 'hook', gap: 'mate', set: 'hook', n: 5, title: T('Rook and knight hunt the king'),
    plain: T('A knight close to the king takes away two escape squares and can guard the rook at the same time. Then one check on the edge of the board is enough.'),
    spot: T('Knight on f6, e7 or c6 near a king at the edge: which squares does it take from him? Then give check with the rook along the edge.'),
    ask: T('Bring the knight first, then the rook. The other way round he slips away.'),
    prompt: T('Your knight takes away the escape squares. Find the way to checkmate.'),
  },
  {
    id: 'square', gap: 'endgame', judge: 'square', kind: 'say', n: 6, title: T('Can the king catch the pawn?'),
    plain: T('You do not need to count move by move. Draw a square in your head: from the pawn straight to the last row, and just as wide. If the king can step into this square, he catches the pawn. If not, it becomes a queen.'),
    spot: T('Count the pawn\'s moves to the last row and your king\'s moves to that same square. If it is your move, the king may need one more than the pawn. From its first square a pawn may run two steps at once: count one move less.'),
    ask: T('Before you trade the last pieces, do this count. It decides whether the ending is won.'),
    prompt: T('Their pawn runs and it is your move. Can your king still catch it?'),
    options: [{ text: T('Yes, he catches it'), value: 'yes' }, { text: T('No, too late'), value: 'no' }],
  },
  {
    id: 'worst', gap: 'plan', judge: 'worst', kind: 'tap', n: 5, title: T('Find your worst piece'),
    plain: T('When there is nothing to win and nothing to save, improve a piece. The easiest choice is the piece that does the least. One better piece is a small, safe step forward, and many of them win games.'),
    spot: T('For each of your pieces count the squares it can really use. Which one stands at the edge, in the corner or behind its own pawns?'),
    ask: T('No tactic? Then ask: which piece would I be ashamed of? Move that one.'),
    prompt: T('Nothing is under attack. Tap the piece of yours that stands worst.'),
  },
  {
    id: 'behind', gap: 'convert', judge: 'behind', kind: 'say', n: 4, title: T('Behind? Do not make it easy'),
    plain: T('When you are down a piece, every trade of pieces brings the end closer. Keep your pieces, above all the queen, and make problems. Trade pawns instead: with fewer pawns there is less left for them to win with.'),
    spot: T('Count first. Ahead: trade pieces, keep pawns. Behind: keep pieces, trade pawns.'),
    ask: T('Games at your level turn around often. Stay in the game and wait for their mistake.'),
    options: [{ text: T('Yes, trade'), value: 'yes' }, { text: T('No, keep it'), value: 'no' }],
  },
  {
    id: 'ep', gap: 'rules', set: 'ep', n: 4, title: T('En passant as a weapon'),
    plain: T('You know the rule: a pawn that has just run past yours can be taken as if it had moved one square. Because it is rare, everyone forgets it, and it is sometimes the best move on the board.'),
    spot: T('Did their pawn just run two squares and stop beside yours? Look at what opens when you take it: a file, a diagonal, a check.'),
    ask: T('It is only possible on the very next move, so look at once.'),
    prompt: T('Their pawn has just run past yours. Find the best move.'),
  },

  /* ---------- added later: b3 ---------- */
  {
    id: 'boden', gap: 'mate', set: 'boden', n: 5, title: T('Two bishops, one king'),
    plain: T('Two bishops that cross in front of a king leave him no square: one gives check, the other covers the way out. It happens above all to kings that castled on the queenside.'),
    spot: T('Look at the two long lines that meet at their king. Is a pawn in the way that you can pull away with a sacrifice?'),
    ask: T('Keep both bishops when their king has few pawns around him.'),
    prompt: T('Two bishops can finish this. Find the way to checkmate.'),
  },
  {
    id: 'dove', gap: 'mate', set: 'dove', n: 5, title: T('When his own pieces box him in'),
    plain: T('A king is often mated because his own pieces stand on the squares he needs. Then the queen alone, close by and safe, is enough.'),
    spot: T('Look at the squares around their king and cross out those where his own pieces stand. How many are left? Can the queen cover them all with one check?'),
    ask: T('So count free squares, not only defenders.'),
    prompt: T('Their king is blocked by his own pieces. Find the way to checkmate.'),
  },
  {
    id: 'minor', gap: 'endgame', set: 'minor', n: 5, title: T('Endings with a bishop or a knight'),
    plain: T('With one light piece each, small things decide: a pawn that runs on the far side, a king that gets there first, a piece that must guard two places at once.'),
    spot: T('Which pawn can become a queen? Where does their piece have to be to stop it, and can you drive it away from there?'),
    ask: T('A bishop is better when there are pawns on both sides, a knight when everything stands close together.'),
    prompt: T('Only light pieces and pawns are left. Find the move that wins.'),
  },
  {
    id: 'xray', gap: 'tactic', set: 'xray', n: 5, title: T('Strength through a piece'),
    plain: T('Rooks, bishops and queens work through each other. A piece behind another on the same line takes back when the first one is gone. So a square can be guarded although something stands in between.'),
    spot: T('Two pieces on one line, yours or theirs? Count the one behind as well when you do the sum.'),
    ask: T('Before you take, look along the whole line. A second piece may stand behind the first.'),
    prompt: T('A piece works through another one. Find the move.'),
  },
  {
    id: 'pawns', gap: 'plan', judge: 'pawns', kind: 'tap', n: 5, title: T('Strong pawns, weak pawns'),
    plain: T('Pieces come and go, pawns stay. A passed pawn has no enemy pawn in front of it or beside its way: push it. An isolated pawn has no friend on the files next to it, and doubled pawns stand on the same file: attack them.'),
    spot: T('Look at one file after the other. Is there a pawn alone? Two on one file? One with a free road?'),
    ask: T('Put your pieces where their weak pawns are, and your rook behind your passed pawn.'),
  },

  /* ---------- added later: b4 ---------- */
  {
    id: 'kattack', gap: 'mate', set: 'kattack', n: 5, title: T('Storm the castled king'),
    plain: T('An attack needs more attackers than there are defenders near the king. If you have that, a sacrifice may open the door, because what counts is who gets there first.'),
    spot: T('Count your pieces near their king against theirs. Which pawn holds the wall together? What happens if you take it?'),
    ask: T('If the count is not in your favour, bring one more piece before you begin.'),
    prompt: T('You have more pieces near their king than they have guards. Find the breakthrough.'),
  },
  {
    id: 'queenend', gap: 'endgame', set: 'queenend', n: 5, title: T('Queen endings'),
    plain: T('With queens on the board the danger is endless check. The side with the passed pawn wins if the king can hide from the checks, and a queen in the middle does both jobs: it helps the pawn and covers the king.'),
    spot: T('Which checks do they have? Where can your king hide? Can you trade queens into a won pawn ending?'),
    ask: T('A far passed pawn counts more here than two extra pawns.'),
    prompt: T('A queen ending. Find the move that keeps the win.'),
  },
  {
    id: 'under', gap: 'rules', set: 'under', n: 3, title: T('When a queen is wrong'),
    plain: T('Almost always you make a queen. But sometimes a knight gives a check that a queen cannot, or a queen would be stalemate and a rook wins. It is rare, and all the nicer when you see it.'),
    spot: T('Your pawn reaches the last row: look for a second at what the queen does to their king. Stalemate? Then a rook. Would a knight give check with an attack on something?'),
    ask: T('Turn off automatic queens in the settings if you want to choose yourself in a game.'),
    prompt: T('Making a queen is not the best here. Find the winning move.'),
  },
];

export const lesson = (id) => LESSONS.find((l) => l.id === id) || null;

/* ================= the brackets ================= */

// path: what this level works on, in order. 'c:' is a step of the course (course.js), the others are lessons above.
export const BANDS = [
  {
    id: 'b0', title: T('Under 400'), next: '400',
    why: T('Games at this level are decided by pieces that are simply left standing. You do not need clever moves yet. Stop giving things away, take what they give, and know the rules so well that nothing surprises you.'),
    lacks: [T('Pieces are put on squares where they can be taken for nothing.'), T('Free pieces are not taken, because the whole board is not looked at.'), T('Won games end in stalemate, or never end at all.')],
    ready: T('You are ready to move up when a whole game goes by without giving a piece away for nothing.'),
    path: ['worth', 'c:free', 'safe', 'c:save', 'see', 'special', 'check3', 'c:mate1', 'look1', 'stalemate', 'backrank1', 'c:rr', 'promote', 'c:kq'],
  },
  {
    id: 'b1', title: T('400 to 700'), next: '700',
    why: T('You know the rules and you win material when it is lying there. What is missing is a check before each move: is it safe where I am going, and what does their last move want? Add a clean opening and the simplest forks, and 700 comes by itself.'),
    lacks: [T('One or two pieces per game are still lost to a single move.'), T('Captures are played without counting who takes last.'), T('The opening is spent on side pawns and an early queen.'), T('Being ahead does not yet mean winning.')],
    ready: T('You are ready to move up when you castle in almost every game and lose less than one piece per game for nothing.'),
    path: ['c:count', 'trade', 'rules', 'c:safe10', 'leave', 'c:defend', 'queenout', 'nfork', 'pin1', 'ahead', 'draws', 'kiss', 'c:italian', 'c:italian10', 'f7', 'shield', 'qfork', 'c:fork', 'backrank2', 'c:upq', 'rookmate'],
  },
  {
    id: 'b2', title: T('700 to 1000'), next: '1000',
    why: T('Pieces no longer hang by themselves. Now they are lost to threats of two moves, and you win yours the same way. This is where chess becomes a game about what the other one wants.'),
    lacks: [T('Their threats are noticed one move too late. From here on this is the largest group of mistakes.'), T('Pins, skewers and discovered attacks are not seen, neither yours nor theirs.'), T('When nothing is happening, a move is made without a plan.'), T('As Black, the first moves are improvised.')],
    ready: T('You are ready to move up when you can say after each of their moves what it threatens.'),
    path: ['meet', 'poison', 'c:pin', 'pinwin', 'clock', 'defender', 'c:e5', 'c:e510', 'skewer', 'c:discovered', 'disccheck', 'c:mate2', 'files', 'worst', 'smother', 'opera', 'opposition', 'c:kp1', 'square', 'behind', 'hook', 'c:qgd', 'c:qgd10'],
  },
  {
    id: 'b3', title: T('1000 to 1300'), next: '1300',
    why: T('Both sides see one-move threats now. Points come from combining two ideas, from looking one move further than the recapture, and from endings that are played instead of agreed drawn.'),
    lacks: [T('Calculation stops as soon as something is taken.'), T('Sacrifices are not looked at, because they cost something first.'), T('About a third of the won positions are still not won.'), T('Rook endings are played by feel.')],
    ready: T('You are ready to move up when you look for the move in between before every recapture.'),
    path: ['between', 'deflect', 'trapped', 'rookend', 'attract', 'calc', 'boden', 'defend2', 'pawns', 'double', 'xray', 'passed', 'minor', 'dove', 'ep'],
  },
  {
    id: 'b4', title: T('1300 to 1600'), next: '1600',
    why: T('Simple mistakes are becoming rare, and quiet decisions take their place. The next step is to find strong moves that are neither a check nor a capture, and to know the endings that decide close games.'),
    lacks: [T('Quiet winning moves are missed.'), T('Attacks begin before the pieces are ready.'), T('Choosing between two reasonable plans costs more than tactics do.'), T('Known endings are not known by heart.')],
    ready: T('You are ready to move up when you can explain what each of your pieces is doing.'),
    path: ['quiet', 'greek', 'towers', 'clear', 'interfere', 'mate3', 'kattack', 'exposed', 'queenend', 'pawnend', 'zugzwang', 'under'],
  },
];
export const band = (id) => BANDS.find((b) => b.id === id) || null;

const STEP_GAP = {
  free: 'take', save: 'give', count: 'give', safe10: 'give', mate1: 'mate', defend: 'threat', rr: 'convert', kq: 'convert',
  italian: 'opening', italian10: 'opening', e5: 'opening', e510: 'opening', qgd: 'opening', qgd10: 'opening',
  fork: 'tactic', pin: 'tactic', discovered: 'tactic', mate2: 'mate', upq: 'convert', kp1: 'endgame',
};
// One place on a path, whichever kind it is: { key, step?, lesson?, title, gap }.
export function entry(key) {
  if (key.startsWith('c:')) { const step = Course.STEPS.find((s) => s.id === key.slice(2)); return { key, step, title: step.title, gap: STEP_GAP[step.id] }; }
  const l = lesson(key);
  return { key, lesson: l, title: l.title, gap: l.gap };
}

/* ================= practice cards ================= */

// Each time a lesson is taken it goes on through its positions where the last time stopped, so a repeat is not a memory test.
// Lessons of judgement (JUDGE in lessons-judge.js): a move is on the board and he says whether it is good, or he taps what is attacked.
export const judged = (l) => JUDGE[l.judge] || [];
// i: its number in the round.
export function judgeCard(l, p, i = 0) {
  const base = { id: `${l.judge}-${p.id || i}`, fen: p.fen, best: p.mv || null, puzzle: true, task: l.id, prompt: p.prompt || l.prompt, hint: p.hint || '' };
  if (l.kind === 'tap') return { ...base, ask: 'tap', last: p.last || '', answers: p.sq.split(' '), why: p.why || '' };
  if (l.kind === 'say') return { ...base, ask: 'say', why: p.why, right: p.right, options: p.options || l.options };
  if (l.kind === 'trade') return { ...base, ask: 'trade', mv: p.mv, right: p.net > 0 ? 'win' : p.net < 0 ? 'lose' : 'even', options: l.options };
  return { ...base, ask: 'judge', mv: p.mv, ok: p.ok, line: p.line || '', mate: p.m || 0, right: p.ok ? 'yes' : 'no', options: l.options };
}
function judgeCards(l, profile, again) {
  const pool = judged(l).slice(l.demo ? 0 : 1); const n = Math.min(again ? 3 : l.n, pool.length);
  const from = profile ? ((state(profile).seen || {})[l.id] || 0) % pool.length : 0;
  const some = Array.from({ length: n }, (_, i) => pool[(from + i) % pool.length]);
  // Yes and no must not come in a pattern that can be guessed.
  if (l.kind !== 'say') for (let i = some.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [some[i], some[j]] = [some[j], some[i]]; }
  return some.map((p, i) => judgeCard(l, p, i));
}

export function cards(l, profile = null, again = false) {
  if (l.judge) return judgeCards(l, profile, again);
  if (l.tasks) return (again ? l.tasks.slice(-3) : l.tasks).map((t, i) => ({ id: `${l.id}-${i}`, fen: t.fen, best: t.only[0], ...t, puzzle: true, task: l.id }));
  const set = SETS[l.set] || [];
  const pool = set.slice(l.demo ? 0 : 1); const n = Math.min(again ? 3 : l.n, pool.length);
  const from = profile ? ((state(profile).seen || {})[l.id] || 0) % pool.length : 0;
  const some = Array.from({ length: n }, (_, i) => pool[(from + i) % pool.length]).sort((a, b) => a.r - b.r);
  return some.map((p) => ({ id: `x${p.id}`, fen: p.fen, best: p.line.split(' ')[0], line: p.line, prompt: l.prompt, puzzle: true, task: l.id, ...(p.last ? { last: p.last, threat: p.threat, mates: Boolean(p.mates) } : {}) }));
}
// Positions from lessons he has learned before, put between the new ones without saying where they come from.
// Telling ideas apart is half of using them. old: learned on an earlier day.
export function mixed(l, profile, n = 2, now = Date.now(), rnd = Math.random) {
  const done = state(profile).done;
  const from = LESSONS.filter((x) => x.id !== l.id && x.set !== l.set && !x.judge && !x.tasks && done[x.id] && done[x.id].ok && (SETS[x.set] || []).some((p) => !p.last));
  return from.map((x) => ({ x, k: rnd() })).sort((a, b) => a.k - b.k).slice(0, n).map(({ x }) => {
    const pool = SETS[x.set].filter((p) => !p.last); const p = pool[Math.floor(rnd() * pool.length)];
    return { id: `x${p.id}`, fen: p.fen, best: p.line.split(' ')[0], line: p.line, puzzle: true, mix: x.title, old: Course.dayOf(done[x.id].t) !== Course.dayOf(now) };
  });
}
export const exampleOf = (l) => (l.demo || l.judge ? null : (SETS[l.set] || [])[0] || null);

/* ================= where he stands ================= */

export const EVERY = 10;      // lessons between two check-ups
export const GOOD = 0.8;      // share right without a hint, first try, from which a lesson counts as learned
export const BACK = [3, 10, 30]; // days after which a learned lesson is looked at again

// profile.path: { done: { lessonId: { best, n, t } }, log: [{ k, gap, right, of, t }], checks: [...] }; profile.level: a bracket id.
export function state(profile) {
  const p = profile.path || (profile.path = {});
  p.done = p.done || {}; p.log = p.log || []; p.checks = p.checks || []; p.count = p.count || 0;
  return p;
}
export function isDone(e, profile) {
  if (e.step) return Course.standing(e.step, profile).done;
  const d = state(profile).done[e.key];
  return Boolean(d && (d.ok || d.best >= GOOD));
}
export function record(profile, e, right, of, now = Date.now()) {
  const p = state(profile);
  p.count += 1;
  p.log = [...p.log, { k: e.key, gap: e.gap, right, of, t: now }].slice(-60);
  if (e.lesson) {
    const was = p.done[e.key] || { best: 0, n: 0 };
    const part = of ? right / of : 1; const ok = part >= GOOD;
    p.done[e.key] = { best: Math.max(was.best, part), n: was.n + 1, t: now, ...(ok || was.ok ? { ok: true, back: was.back || 0, due: now + BACK[was.back || 0] * DAY } : {}) };
    moveOn(p, e, of);
  }
}
const DAY = 86400000;
function moveOn(p, e, of) { p.seen = p.seen || {}; if (!e.lesson.tasks) p.seen[e.key] = (p.seen[e.key] || 0) + of; }

// A look back: held, and it returns later; faded, and the lesson is open again.
export function recordAgain(profile, e, right, of, now = Date.now()) {
  const p = state(profile); const d = p.done[e.key];
  p.log = [...p.log, { k: e.key, gap: e.gap, right, of, t: now, back: true }].slice(-60);
  moveOn(p, e, of);
  if (!d) return;
  if (right / of >= 0.6) { d.back = (d.back || 0) + 1; d.due = d.back < BACK.length ? now + BACK[d.back] * DAY : null; d.t = now; } else { p.done[e.key] = { best: 0, n: d.n, t: now, back: 0 }; }
}
// The learned lesson whose look back is most overdue, at most one a day.
export function dueAgain(profile, now = Date.now()) {
  const p = state(profile);
  const day = Course.dayOf;
  const due = Object.entries(p.done).filter(([k, d]) => d.ok && d.due && d.due <= now && LESSONS.some((l) => l.id === k)).sort((a, b) => a[1].due - b[1].due);
  if (!due.length || p.log.some((x) => x.back && day(x.t) === day(now))) return null;
  return entry(due[0][0]);
}
export const sinceCheck = (profile) => { const p = state(profile); const last = p.checks[p.checks.length - 1]; return p.count - (last ? last.count : 0); };
export const checkDue = (profile) => sinceCheck(profile) >= EVERY;

/* ================= the check-up ================= */

const TAG_GAP = {
  hung_piece: 'give', moved_defender: 'give', bad_trade: 'give', ignored_threat: 'threat', allowed_mate: 'threat', allowed_fork: 'threat', allowed_tactic: 'threat',
  missed_capture: 'take', missed_mate: 'mate', missed_tactic: 'tactic', stalemate: 'convert',
};
const clamp = (x) => Math.max(0, Math.min(1, x));

// Goes through everything there is: the games, the lessons, the puzzles. For each gap a number from 0 (solid) to 1 (costs games),
// and the evidence in plain counts. Games weigh more than practice: knowing a thing is not yet doing it.
export function examine(data) {
  const { profile } = data;
  const games = data.games.list.filter((g) => ['game', 'free', 'import'].includes(g.kind) && !g.rival && (g.plies >= 12 || g.mate)).slice(-12);
  const n = games.length;
  const inGames = {}; const facts = {};
  const say = (gap, text) => { (facts[gap] = facts[gap] || []).push(text); };
  const total = (gap) => games.reduce((a, g) => a + Object.entries(g.tags || {}).reduce((x, [t, k]) => x + (TAG_GAP[t] === gap ? k : 0), 0), 0);
  const sum = (k) => games.reduce((a, g) => a + (g[k] || 0), 0);
  if (n >= 2) {
    for (const [gap, bar] of [['give', 2.5], ['threat', 2.5], ['tactic', 3]]) {
      const k = total(gap); inGames[gap] = clamp(k / n / bar); // full marks for a problem only at two or three a game: one slip a game is normal
      say(gap, gap === 'give' ? T`${k} pieces given away in your last ${n} games.` : gap === 'threat' ? T`${k} of their threats missed in your last ${n} games.` : T`${k} tactics missed in your last ${n} games.`);
    }
    const offered = sum('freeOffered'); const taken = sum('freeTaken');
    if (offered >= 3) { inGames.take = clamp((1 - taken / offered) / 0.4); say('take', T`${taken} of ${offered} free pieces taken.`); }
    const mo = sum('mate1Offered'); const mt = sum('mate1Taken');
    if (mo >= 1) { inGames.mate = clamp((1 - mt / mo) / 0.6); say('mate', T`${mt} of ${mo} checkmates in one played.`); }
    const won = games.filter((g) => g.peakWin >= 90);
    if (won.length >= 2) { const w = won.filter((g) => g.result === 'win').length; inGames.convert = clamp((1 - w / won.length) / 0.5); say('convert', T`${w} of ${won.length} winning positions won.`); }
    const op = games.filter((g) => g.habitsClean !== null && g.habitsClean !== undefined);
    if (op.length >= 2) { const c = op.filter((g) => g.habitsClean).length; inGames.opening = clamp((1 - c / op.length) / 0.8); say('opening', T`${c} of ${op.length} good openings: pieces out, king castled, no early queen.`); }
  }
  const tries = {};
  const add = (gap, right, of) => { if (!gap || !of) return; const x = tries[gap] || (tries[gap] = [0, 0]); x[0] += right; x[1] += of; };
  for (const x of state(profile).log.slice(-20)) if (!x.k.startsWith('c:')) add(x.gap, x.right, x.of);
  for (const [theme, r] of Object.entries((profile.course || {}).recent || {})) add(STEP_GAP[theme], r.reduce((a, b) => a + b, 0), r.length);
  // What he answers when the coach asks during a game: does he see what is wrong with a risky move, and what their move changed?
  for (const [skill, gap] of [['guard', 'give'], ['threat', 'threat']]) {
    const recent = ((profile.skills || {})[skill] || {}).recent || [];
    if (recent.length >= 6) { const k = recent.reduce((a, b) => a + (b ? 1 : 0), 0); add(gap, k, recent.length); say(gap, skill === 'guard' ? T`What is wrong with a risky move: seen ${k} of ${recent.length} times.` : T`What their move changed: seen ${k} of ${recent.length} times.`); }
  }
  const score = {};
  for (const gap of Object.keys(GAPS)) {
    const g = inGames[gap]; const t = tries[gap] && tries[gap][1] >= 4 ? clamp((1 - tries[gap][0] / tries[gap][1]) / 0.6) : undefined;
    if (tries[gap]) say(gap, T`${tries[gap][0]} of ${tries[gap][1]} exercises right first try.`);
    if (g === undefined && t === undefined) continue;
    score[gap] = g === undefined ? t * 0.7 : t === undefined ? g : g * 0.65 + t * 0.35;
  }
  const order = Object.entries(score).sort((a, b) => b[1] - a[1]);
  return {
    games: n, score, facts,
    weak: order.filter(([, s]) => s >= 0.45).slice(0, 3).map(([g]) => g),
    // Nothing going wrong in two or three games proves little: those points need six games, or exercises, to count as solid.
    strong: order.filter(([g, s]) => s <= 0.25 && (n >= 6 || tries[g] || !['give', 'threat', 'tactic'].includes(g))).reverse().slice(0, 3).map(([g]) => g),
  };
}

// The check-up itself: looks at everything, compares with the last one, and leaves the result where the plan reads it.
export function checkup(data, now = Date.now()) {
  const p = state(data.profile);
  const x = examine(data);
  const last = p.checks[p.checks.length - 1] || null;
  const better = []; const worse = [];
  if (last) for (const [g, s] of Object.entries(x.score)) { const d = last.score[g] === undefined ? 0 : s - last.score[g]; if (d <= -0.12) better.push(g); else if (d >= 0.12) worse.push(g); }
  const check = { t: now, lang, count: p.count, level: data.profile.level || null, games: x.games, score: x.score, facts: x.facts, weak: x.weak, strong: x.strong, better, worse, first: !last };
  p.checks = [...p.checks, check].slice(-12);
  return check;
}

/* ================= what comes next ================= */

// The order of the path bends towards what the last check-up found: a lesson on a weak point moves forward, one on a strong
// point moves back. Weak points from the brackets below that were never worked on come in as well.
export function upcoming(profile) {
  const at = BANDS.findIndex((b) => b.id === profile.level);
  if (at < 0) return [];
  const p = state(profile);
  const check = p.checks[p.checks.length - 1];
  const s = check ? check.score : {};
  const pull = (gap) => (s[gap] === undefined ? 0 : (s[gap] - 0.3) * 9);
  for (let i = at; i < BANDS.length; i++) {
    const list = BANDS[i].path.map((k, j) => ({ e: entry(k), at: j }));
    if (i === at && check) {
      for (const b of BANDS.slice(0, at)) for (const k of b.path) { const e = entry(k); if (check.weak.includes(e.gap)) list.push({ e, at: 3 }); }
    }
      // The skills are measured in every game, so they pull a lesson forward even before the first check-up.
    if (i === at) for (const [skill, keys] of [['guard', ['safe', 'leave']], ['threat', ['see']]]) {
      const recent = ((profile.skills || {})[skill] || {}).recent || [];
      if (recent.length >= 8 && recent.filter(Boolean).length / recent.length < 0.55) for (const k of keys) if (!list.some((x) => x.e.key === k)) list.push({ e: entry(k), at: 0.5 });
    }
    const open = list.filter((x) => !isDone(x.e, profile));
    if (!open.length) continue;
    const place = (x) => { const tried = !x.e.step && p.done[x.e.key] ? 2 : 0; return x.at - pull(x.e.gap) + tried; }; // a lesson that did not stick waits for one or two others
    const sorted = open.map((x) => ({ ...x, place: place(x) })).sort((a, b) => a.place - b.place).map((x) => x.e);
    // Steps that build on each other keep their order: an opening is learned before it is played.
    for (const [a, b] of [['c:italian', 'c:italian10'], ['c:e5', 'c:e510'], ['c:qgd', 'c:qgd10']]) {
      const ia = sorted.findIndex((e) => e.key === a); const ib = sorted.findIndex((e) => e.key === b);
      if (ia > ib && ib >= 0) { const [m] = sorted.splice(ia, 1); sorted.splice(ib, 0, m); }
    }
    return sorted;
  }
  return [];
}

// The bracket is finished: time to move up.
export const bandDone = (b, profile) => b.path.every((k) => isDone(entry(k), profile));
