// Opening names and chess words: what a position is called, what the idea behind it is,
// whether it suits a beginner, and what the terms players use actually mean.

import { Chess } from './lib.js';
import { t as T, lang } from './i18n.js';

const key = (fen) => fen.split(' ').slice(0, 4).join(' ');
const START = key(new Chess().fen());
const byPosition = new Map(); // position -> { name, moves, ply }
const byMoves = new Map();    // the moves as written -> the same entry
const all = [];               // every { name, moves, ply }
function read(book) {
  for (const line of book.split('\n')) {
    if (!line) continue;
    const [moves, name] = line.split('\t');
    const entry = { name, moves, ply: moves.split(' ').length };
    all.push(entry);
    if (!byMoves.has(moves)) byMoves.set(moves, entry);
  }
}
// The list of names is large, so a page loads it after it has opened. Until then an opening simply has no name yet.
const onPage = typeof document !== 'undefined';
const loading = import('./openings-data.js').then((m) => read(m.BOOK));
if (!onPage) await loading;

// A game that follows a named line move for move is recognised at once, from the moves alone. Positions (for a
// game that reaches an opening by another order of moves) need every line played out, which takes a second or
// two of work in all: that is done in the background a few milliseconds at a time, starting after the page has
// opened, so nothing ever waits for it.
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const later = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 800 }) : setTimeout(fn, 0));
export const ready = new Promise((resolve) => {
  let i = 0;
  const work = (budget) => {
    const until = clock() + budget;
    while (i < all.length && clock() < until) {
      const entry = all[i++];
      const c = new Chess();
      let ok = true;
      for (const san of entry.moves.split(' ')) { try { c.move(san); } catch { ok = false; break; } }
      if (ok) { const k = key(c.fen()); if (!byPosition.has(k)) byPosition.set(k, entry); }
    }
    if (i < all.length) later(() => work(6)); else resolve(all.length);
  };
  if (!onPage) work(Infinity); // no page to keep responsive
  else loading.then(() => setTimeout(() => later(() => work(6)), 1500), () => resolve(0)); // without the list the trainer works, only the names are missing
});

// The name of this exact position, if it has one.
export const lookup = (fen) => byPosition.get(key(fen)) || null;

// The most specific name reached along a game that began from the usual starting position.
export function nameOfGame(startFen, sans) {
  if (key(startFen) !== START) return null;
  const c = new Chess();
  let best = null;
  for (let i = 0; i < sans.length && i < 30; i++) {
    try { c.move(sans[i]); } catch { break; }
    const hit = byPosition.get(key(c.fen())) || byMoves.get(sans.slice(0, i + 1).join(' '));
    if (hit) best = hit;
  }
  return best;
}

// Moves written the way people read them: "1. e4 e5 2. Nf3".
export const numbered = (moves) => moves.split(' ').map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${m}` : m)).join(' ');

/* ---------- what each opening is about ---------- */

// [text to find in the name, the idea, what it means for a beginner]. Specific lines first; the first match wins.
const NOTES = [
  ['Fried Liver Attack', T('White gives up a knight on f7 to drag the black king into the open. It only works because Black took back on d5 with the knight.'), T('Worth knowing from both sides: at your level it decides games quickly.')],
  ['Traxler Counterattack', T('Black ignores the threat to f7 and hits back at f2 with the bishop. Wild, and full of traps for both sides.'), T('Fun to know about, too sharp to rely on yet.')],
  ['Two Knights Defense', T('Black attacks the e4 pawn instead of copying the bishop move. White\'s sharpest reply is the knight to g5, hitting f7 twice.'), T('A good, active defence. Learn what to do against the knight on g5.')],
  ['Giuoco Pianissimo', T('"The very quiet game": both sides develop slowly behind pawns on d3 and d6 and castle before anything happens.'), T('Ideal for learning: no early tricks, just good habits.')],
  ['Giuoco Piano', T('"The quiet game" in Italian: both bishops come out to c4 and c5 and both sides develop calmly.'), T('Ideal for learning: every move follows the opening rules.')],
  ['Evans Gambit', T('White gives away the b-pawn to gain time for a big pawn centre with c3 and d4.'), T('A real gambit: only play it if you enjoy attacking a pawn down.')],
  ['Wayward Queen Attack', T('The queen comes out on move two, aiming at e5 and at f7. With a bishop on c4 it threatens the four-move checkmate, also called Scholar\'s Mate.'), T('Casual players love it. Defend e5 with the knight, block the queen with a pawn to g6 when f7 is hit, then develop by chasing her.')],
  ['Fool\'s Mate', T('The fastest checkmate there is, in two moves. It only happens if White opens the king up with both the f-pawn and the g-pawn.'), T('A reminder never to push the f- and g-pawns early.')],
  ['Hammerschlag', T('The king walks to f2 on move two. It is a joke line: Magnus Carlsen beat Wesley So with it in an online blitz final in 2020, mostly for the psychological effect.'), T('He can afford it. You cannot: it breaks every opening rule.')],
  ['Bongcloud', T('The king steps forward on move two. It is a joke opening made famous by streamers: it gives up castling and blocks the queen and bishop. In 2021 Magnus Carlsen and Hikaru Nakamura both played it and agreed a quick draw as a gag.'), T('Never in a game you want to win.')],
  ['Stafford Gambit', T('Black gives up a pawn for fast development and a set of traps against the most natural moves.'), T('Unsound against exact play, deadly against careless play. Know the traps before you meet it.')],
  ['Englund Gambit', T('Black gives a pawn on move one, hoping for a few traps against the queen and the b2 pawn.'), T('Unsound if White knows it, but it catches many beginners.')],
  ['Halloween Gambit', T('White gives a whole knight for two centre pawns that then chase Black\'s knights around the board.'), T('A surprise weapon, not a sound opening.')],
  ['Smith-Morra Gambit', T('White gives a pawn against the Sicilian for quick development and open files for the rooks.'), T('A practical way to avoid Sicilian theory if you like attacking.')],
  ['Najdorf Variation', T('The small pawn move to a6 keeps White\'s pieces out of b5 and prepares to expand on the queenside. The favourite of Fischer and Kasparov.'), T('Famous, and carries more theory than any other opening. Not for now.')],
  ['Dragon Variation', T('Black\'s bishop goes to g7 and bears down the long diagonal. Both sides usually castle on opposite wings and race to attack.'), T('Exciting but sharp: one slow move loses.')],
  ['Accelerated Dragon', T('The Dragon setup played a move earlier, so that Black can push the d-pawn two squares in one go.'), T('Sharp theory; later.')],
  ['Ruy Lopez: Berlin Defense', T('Black attacks e4 at once. In the main line the queens come off early, and it is so hard to break down that it is nicknamed the Berlin Wall.'), T('Very solid, but the endgame it leads to is subtle.')],
  ['Marshall Attack', T('Black gives up a pawn in the Ruy Lopez for a lasting attack on the white king.'), T('Deep theory used by top players. Not for now.')],
  ['Rapport-Jobava', T('Often called the Jobava London: the London setup with the knight on c3, aiming for quick tricks on c7 and b5.'), T('Easy to play and a little tricky. A reasonable choice.')],
  ['London System', T('White plays the same setup against almost anything: pawn to d4, bishop to f4, then e3, the knight to f3 and a pawn to c3.'), T('A good low-theory choice: easy to learn and hard to go wrong with.')],
  ['Icelandic-Palme Gambit', T('Also called the Icelandic Gambit: Black gives a pawn in the Scandinavian for very quick development. It was worked out by Icelandic masters.'), T('Sharp and fun, though White can decline it.')],
  ['Danish Gambit', T('White gives up one or two pawns for very fast development and two bishops aimed at the black king.'), T('Dangerous against unprepared players. If they know it, you are simply pawns down.')],
  ['Scotch Gambit', T('White delays taking back on d4 and develops the bishop to c4 instead, playing for quick activity.'), T('Active and easy to understand.')],
  ['Vienna Gambit', T('After the knight goes to c3, White pushes the f-pawn to open the f-file, like a safer King\'s Gambit.'), T('Scores well at beginner level because Black often answers wrongly.')],
  ['Italian Game', T('The bishop goes to c4 and aims at f7, the one square that only the black king defends. Both sides develop quickly and castle.'), T('The best opening to learn first: every move follows the basic rules.')],
  ['Ruy Lopez', T('The bishop on b5 puts pressure on the knight that defends e5. One of the oldest and most respected openings, also called the Spanish.'), T('Sound, but the plans are slower and subtler than in the Italian Game.')],
  ['Scotch Game', T('White opens the centre at once by pushing the d-pawn two squares.'), T('Simple and active. A fine choice.')],
  ['Four Knights Game', T('Both sides bring out both knights before anything else. Solid and symmetrical.'), T('Very safe for a beginner.')],
  ['Three Knights Opening', T('Three knights are out and Black has a choice of setups.'), T('Safe and sensible.')],
  ['Petrov\'s Defense', T('Black answers the attack on e5 by attacking e4. Very solid, and drawish at the top level.'), T('Fine for both sides. Do not grab the e-pawn carelessly: there are traps.')],
  ['Philidor Defense', T('Black defends e5 with the d-pawn. Solid but passive: the dark-squared bishop is shut in behind it.'), T('Safe, but you will be defending for a while.')],
  ['Vienna Game', T('The queen\'s knight comes out first, often followed by a push of the f-pawn.'), T('A sound way to play for an attack.')],
  ['Bishop\'s Opening', T('The bishop comes out before the knight and aims at f7 straight away.'), T('Sound, and it often turns into the Italian Game.')],
  ['Center Game', T('White trades the d-pawn in the centre immediately. The queen recaptures early and can be chased around.'), T('Playable, but you lose time moving the queen.')],
  ['King\'s Gambit', T('White offers the f-pawn to pull Black\'s e-pawn away and take over the centre. A favourite of the 1800s: exciting, and it exposes White\'s own king.'), T('Great for learning to attack, risky for learning safety.')],
  ['Ponziani Opening', T('White prepares to push the d-pawn with the c-pawn\'s support. Old and rare.'), T('Playable, with a few tricks.')],
  ['Elephant Gambit', T('Black strikes back in the centre with the d-pawn on move two, giving up a pawn.'), T('Doubtful, but tricky if White is careless.')],
  ['Latvian Gambit', T('Black pushes the f-pawn on move two, like a King\'s Gambit with the colours reversed.'), T('Risky and objectively bad. Know it so that you can punish it.')],
  ['King\'s Knight Opening', T('The knight develops and attacks the e5 pawn in one move.'), T('Exactly what the opening rules ask for.')],
  ['King\'s Head Opening', T('White props up the e-pawn with the f-pawn instead of bringing out a knight. It is the same position as the Barnes Opening followed by the e-pawn: the knight loses its best square and the diagonal to the king is open.'), T('Not for you: the knight to f3 guards the same pawn and develops a piece.')],
  ['King\'s Pawn Opening', T('An unusual second move after the king\'s pawn opening.'), T('Stick to bringing out a knight instead.')],
  ['King\'s Pawn Game', T('The king\'s pawn goes two squares. It claims the centre and opens lines for the queen and a bishop.'), T('The best first move to learn with. Follow it with knights, bishops and castling.')],
  ['Sicilian Defense', T('Black fights for the centre from the side with the c-pawn. It is the most popular reply to the king\'s pawn among strong players and leads to sharp, unbalanced games.'), T('Lots of theory. As White against it, simply develop and castle.')],
  ['French Defense', T('Black builds a solid pawn chain and then attacks White\'s centre. The price is a light-squared bishop shut in behind the pawns.'), T('Solid and easy to understand. Expect cramped positions at first.')],
  ['Caro-Kann Defense', T('Black supports a push of the d-pawn with the c-pawn, so that the light-squared bishop can still get out.'), T('One of the safest defences there is.')],
  ['Scandinavian Defense', T('Black challenges the e-pawn at once with the d-pawn. The queen usually recaptures and then has to move again.'), T('Simple to learn. Just keep the queen out of trouble.')],
  ['Pirc Defense', T('Black lets White build a big centre and plans to attack it later, with the bishop on g7.'), T('Hard for a beginner: you must know when to hit back.')],
  ['Modern Defense', T('Black puts the bishop on g7 first and decides about the centre later.'), T('Flexible but hard to handle. Not for now.')],
  ['Alekhine Defense', T('Black tempts White\'s pawns forward with the knight, hoping they become targets.'), T('Tricky for both sides. Not for now.')],
  ['Nimzowitsch Defense', T('Black brings the queen\'s knight out first against the king\'s pawn.'), T('Unusual but playable.')],
  ['Owen Defense', T('Black puts the bishop on b7 at once to aim at the e4 pawn.'), T('Playable, but White gets a free hand in the centre.')],
  ['St. George Defense', T('Black starts with the a-pawn and then the b-pawn. Famous because it once beat a world champion.'), 'A curiosity, not a foundation.'],
  ['Hippopotamus Defense', T('Black keeps every piece on the first three rows and waits.'), T('Passive. Learn open positions first.')],
  ['Barnes Defense', T('Black moves the f-pawn one square on move one. It weakens the king and takes the knight\'s best square.'), T('A bad habit: never move the f-pawn early.')],
  ['Fried Fox Defense', T('The f-pawn and then the king. A joke opening.'), T('Never in a game you want to win.')],
  ['Queen\'s Gambit Accepted', T('Black takes the offered c-pawn. White gets the centre, and Black usually cannot keep the pawn.'), T('Sound. Do not try to hold on to the pawn.')],
  ['Queen\'s Gambit Declined', T('Black supports the d-pawn with the e-pawn and keeps a firm hold on the centre.'), T('The classical, reliable answer.')],
  ['Queen\'s Gambit', T('White offers the c-pawn to pull Black\'s d-pawn away from the centre. It is not a true gambit: the pawn can almost always be won back.'), T('One of the soundest openings there is.')],
  ['Semi-Slav Defense', T('Black supports the d-pawn with both the c-pawn and the e-pawn: very solid, with sharp lines underneath.'), T('Solid setup, deep theory.')],
  ['Slav Defense', T('Black supports the d-pawn with the c-pawn, keeping the light-squared bishop free.'), T('Solid and logical.')],
  ['Tarrasch Defense', T('Black strikes at the centre with the c-pawn at once and accepts an isolated pawn for active pieces.'), T('Teaches active piece play.')],
  ['Blackmar-Diemer Gambit', T('White gives a pawn after the queen\'s pawn opening for open lines and an attack.'), T('Objectively doubtful, dangerous in practice.')],
  ['Trompowsky Attack', T('The bishop comes out to g5 on move two to disturb Black\'s knight.'), T('A way to avoid heavy theory.')],
  ['Torre Attack', T('A London-like setup with the bishop on g5 instead of f4.'), T('Easy to learn.')],
  ['Colle System', T('White sets up pawns on d4, e3 and c3 and aims to push the e-pawn later.'), T('Simple and solid, if a little passive.')],
  ['Catalan Opening', T('The Queen\'s Gambit with the bishop on g2, pressing down the long diagonal.'), T('A grandmaster favourite: subtle rather than sharp.')],
  ['King\'s Indian Defense', T('Black lets White take the centre, castles quickly behind a bishop on g7, and then attacks the centre and often the king.'), T('Rich but complicated. Later.')],
  ['Grünfeld Defense', T('Black lets White build a big pawn centre and then attacks it with pieces and the c-pawn.'), T('Heavy theory. Later.')],
  ['Nimzo-Indian Defense', T('Black pins the knight on c3 with the bishop to fight for the e4 square.'), T('Highly respected, and positional rather than tactical.')],
  ['Queen\'s Indian Defense', T('Black puts the bishop on b7 to control the central light squares.'), T('Solid and quiet.')],
  ['Bogo-Indian Defense', T('Black checks with the bishop on b4 early. A quiet relative of the Nimzo-Indian.'), T('Solid and quiet.')],
  ['Benko Gambit', T('Black gives a queenside pawn for long-term pressure down the open a- and b-files.'), T('A positional gambit: the pay-off comes late.')],
  ['Benoni Defense', T('Black lets White have a pawn on d5 and plays around it on the dark squares and the queenside.'), T('Sharp and unbalanced. Later.')],
  ['Budapest Defense', T('Black gives the e-pawn on move two and tries to win it back with active pieces.'), T('A surprise weapon with a few traps.')],
  ['Dutch Defense', T('Black takes hold of the e4 square with the f-pawn, at some cost to the king\'s safety.'), T('Fighting, but moving the f-pawn early is risky for a beginner.')],
  ['Old Indian Defense', T('Black supports a push of the e-pawn with the d-pawn and develops quietly.'), T('Solid, a little passive.')],
  ['Indian Defense', T('Black answers the queen\'s pawn with the knight, keeping the choice of setup open.'), T('Flexible. Follow up by fighting for the centre.')],
  ['Queen\'s Pawn Game', T('The queen\'s pawn goes two squares. It claims the centre, and the pawn is already protected by the queen. Games tend to be slower and more closed than after the king\'s pawn.'), T('A sound first move. Develop and castle just the same.')],
  ['English Opening', T('White starts with the c-pawn and fights for the d5 square from the side.'), T('Sound but subtle. Learn the king\'s pawn openings first.')],
  ['Réti Opening', T('White develops the knight first and attacks the centre from the sides instead of occupying it.'), T('Sound but subtle.')],
  ['Zukertort Opening', T('The king\'s knight comes out first, keeping every option open.'), T('A perfectly good first move.')],
  ['King\'s Indian Attack', T('White plays the King\'s Indian setup a move ahead: knight, bishop on g2, castle, then push the e-pawn.'), T('Easy to learn: the same setup against almost anything.')],
  ['Bird Opening', T('White starts with the f-pawn to control e5. It loosens the king a little.'), T('Playable, but the f-pawn move is a bad habit to learn from.')],
  ['Nimzo-Larsen Attack', T('White starts with the b-pawn one square and puts the bishop on b2.'), T('Sound, and off the beaten track.')],
  ['Polish Opening', T('White pushes the b-pawn two squares on move one. Also called the Orangutan.'), T('Playable, but it does nothing for the centre.')],
  ['Grob Opening', T('White pushes the g-pawn two squares on move one. It weakens the king for the sake of a cheap trap on the long diagonal.'), T('A bad habit: it gives away the opening for one trick.')],
  ['Barnes Opening', T('The f-pawn moves one square. It takes the king\'s knight\'s best square and opens the diagonal towards your own king. Magnus Carlsen has played it in online blitz as a joke, following up with the king to f2, and still won.'), T('He can afford it. For you it breaks every opening rule for nothing: play the e-pawn first.')],
  ['Van Geet Opening', T('The queen\'s knight comes out first. Flexible, and it usually turns into something else.'), T('Fine, as long as you follow with a centre pawn.')],
  ['Hungarian Opening', T('White starts with the g-pawn one square to put the bishop on g2.'), T('Sound and quiet.')],
  ['Mieses Opening', T('The d-pawn goes only one square.'), T('Too modest: take the centre with two squares.')],
  ['Van\'t Kruijs Opening', T('The e-pawn goes only one square.'), T('Too modest: take the centre with two squares.')],
  ['Anderssen\'s Opening', T('A rook pawn move on move one. It does nothing for the centre or for development.'), T('A wasted move.')],
  ['Ware Opening', T('The a-pawn two squares on move one. It does nothing for the centre or for development.'), T('A wasted move.')],
  ['Kádas Opening', T('The h-pawn two squares on move one. It does nothing for the centre or for development.'), T('A wasted move.')],
  ['Clemenz Opening', T('The h-pawn one square on move one. It does nothing for the centre or for development.'), T('A wasted move.')],
  ['Amar Opening', T('The knight goes to the edge of the board on move one, where it controls few squares.'), T('Knights belong towards the centre.')],
  ['Sodium Attack', T('The knight goes to the edge of the board on move one, where it controls few squares.'), T('Knights belong towards the centre.')],
];

// What the coach can say about an opening by name: { name, idea, forYou }.
export function about(name) {
  const lower = name.toLowerCase();
  const hit = NOTES.find(([k]) => lower.includes(k.toLowerCase()));
  return { name, idea: hit ? hit[1] : '', forYou: hit ? hit[2] : '' };
}

// Openings whose name is mentioned in a question, most basic line first.
export function find(text) {
  // "An opening where the pawn goes to f3 and then e4": moves named in the question, matched in order.
  const said = String(text || '').match(/\b(?:[NBRQK][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][1-8])\b/g) || [];
  const byMoves = [];
  if (said.length) {
    const from = all.filter((e) => e.moves.split(' ')[0] === said[0]).sort((a, b) => a.ply - b.ply);
    const inOrder = (e) => { let i = 0; for (const m of e.moves.split(' ')) if (m === said[i]) i += 1; return i === said.length; };
    for (const e of [from[0], ...from.filter(inOrder)]) if (e && !byMoves.some((x) => x.name === e.name)) byMoves.push(e);
    // The same moves by one side in another order reach the same set-up: "f3 then e4" is also 1. e4 e5 2. f3.
    if (said.length >= 2) {
      const bySide = (e, first) => e.moves.split(' ').filter((_, i) => i % 2 === first);
      const same = all.filter((e) => e.ply <= 2 * said.length + 1 && [0, 1].some((side) => { const mine = bySide(e, side); return said.every((m) => mine.includes(m)); })).sort((a, b) => a.ply - b.ply);
      for (const e of same.slice(0, 2)) if (!byMoves.some((x) => x.name === e.name)) byMoves.push(e);
    }
  }
  const words = inEnglish(String(text || '')).replace(/[^a-zà-ÿ' -]/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w));
  if (!words.length) return byMoves.slice(0, 3);
  const scored = [];
  for (const e of all) {
    const n = e.name.toLowerCase();
    const family = n.split(':')[0];
    const hits = words.filter((w) => n.includes(w)).length;
    // "Sicilian" means the Sicilian Defense, not a line of another opening that happens to mention it.
    const own = words.filter((w) => family.includes(w)).length;
    if (hits) scored.push({ e, hits, own, base: n.includes(':') ? 0 : 1 });
  }
  scored.sort((a, b) => b.hits - a.hits || b.own - a.own || b.base - a.base || a.e.ply - b.e.ply || a.e.name.length - b.e.name.length);
  const out = byMoves.slice(0, 2); const seen = new Set(out.map((e) => e.name));
  for (const { e } of scored) { if (out.length >= 3) break; if (seen.has(e.name)) continue; seen.add(e.name); out.push(e); }
  return out;
}
const STOP = new Set(['what', 'which', 'opening', 'openings', 'defense', 'defence', 'game', 'attack', 'gambit', 'variation', 'about', 'tell', 'called', 'name', 'does', 'mean', 'means', 'with', 'this', 'that', 'there', 'where', 'when', 'pawn', 'then', 'chess', 'played', 'play', 'plays', 'move', 'moves', 'system', 'from', 'have', 'like', 'talk', 'talks', 'white', 'black', 'king', 'queen', 'knight', 'bishop', 'rook', 'explain', 'should', 'good', 'best', 'against',
  'ouverture', 'ouvertures', 'partie', 'attaque', 'variante', 'quoi', 'quel', 'quelle', 'dans', 'avec', 'contre', 'pour', 'comment', 'coup', 'coups', 'blancs', 'noirs', 'dame', 'cavalier', 'explique', 'signifie',
  'apertura', 'aperturas', 'defensa', 'partida', 'ataque', 'gambito', 'jugada', 'jugadas', 'blancas', 'negras', 'dama', 'caballo', 'explica', 'significa', 'como', 'para', 'contra', 'cual']);
// Opening names are kept in English in the book: the French and Spanish names lead to them.
const NAMES = [[/gambit du roi|gambito de rey/g, "king's gambit"], [/gambit (de la )?dame|gambito de dama/g, "queen's gambit"], [/sicilienne|siciliana/g, 'sicilian'], [/italienne|italiana/g, 'italian'],
  [/espagnole|espanola/g, 'lopez'], [/francaise|francesa/g, 'french'], [/ecossaise|escocesa/g, 'scotch'], [/viennoise|vienesa/g, 'vienna'], [/londres/g, 'london'], [/anglaise|inglesa/g, 'english'],
  [/hollandaise|holandesa/g, 'dutch'], [/\bslave|eslava/g, 'slav'], [/est-indienne|india de rey/g, "king's indian"], [/scandinave|escandinava/g, 'scandinavian'], [/catalane|catalana/g, 'catalan'],
  [/berlinoise|berlinesa/g, 'berlin'], [/quatre cavaliers|cuatro caballos/g, 'four knights'], [/\brusse|\brusa\b/g, 'petrov'], [/nimzo-indienne|nimzoindia/g, 'nimzo-indian']];
const inEnglish = (q) => { let v = q.toLowerCase(); if (lang === 'en' || lang === 'ar') return v; v = v.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); for (const [re, to] of NAMES) v = v.replace(re, to); return v; };

/* ---------- chess words ---------- */

// [the word, other ways it is said, what it means].
export const GLOSSARY = [
  ['check', [], T('The king is attacked. The player must get out of it at once: move the king, block the line, or take the attacker.')],
  ['checkmate', ['mate'], T('The king is in check and there is no way out. The game is over.')],
  ['stalemate', [], T('The player to move is not in check but has no legal move. The game is a draw, however far ahead the other side is.')],
  ['castling', ['castle', 'castles'], T('The king moves two squares towards a rook and the rook jumps over it. Allowed once, if neither has moved, nothing stands between them, and the king is not in check and does not cross an attacked square.')],
  ['en passant', [], T('A pawn that has just moved two squares can be taken by an enemy pawn standing beside it, as if it had moved only one. Only on the very next move.')],
  ['promotion', ['promote', 'queening'], T('A pawn that reaches the far end of the board becomes a queen, rook, bishop or knight. Almost always a queen.')],
  ['underpromotion', [], T('Promoting a pawn to something other than a queen, usually a knight to give check or to avoid stalemate.')],
  ['rank', [], T('A row of squares across the board, numbered 1 to 8.')],
  ['file', [], T('A column of squares up the board, lettered a to h.')],
  ['kingside', [], T('The half of the board where the kings start: files e to h.')],
  ['queenside', [], T('The half of the board where the queens start: files a to d.')],
  ['minor piece', ['minor pieces'], T('A knight or a bishop. Each is worth about three pawns.')],
  ['major piece', ['major pieces', 'heavy piece'], T('A rook or a queen. A rook is worth about five pawns, a queen about nine.')],
  ['material', [], T('The pieces and pawns each side has. Being "up material" means having more or better ones.')],
  ['the exchange', ['exchange up', 'win the exchange'], T('A rook for a bishop or knight. Winning the exchange means getting the rook for your minor piece.')],
  ['trade', ['exchange', 'swap'], T('Each side takes a piece of the same value. When you are ahead, trades make the win simpler.')],
  ['tempo', ['tempi'], T('One move, as a unit of time. Gaining a tempo means making a useful move that forces the opponent to spend a move in reply.')],
  ['development', ['develop'], T('Bringing knights and bishops off the back row and the rooks into play. The side with more pieces out usually has the better game.')],
  ['initiative', [], T('Making the threats, so that the opponent has to keep answering instead of carrying out a plan.')],
  ['fork', ['double attack'], T('One piece attacks two things at once. Only one can be saved.')],
  ['pin', ['pinned'], T('A piece cannot move, or should not, because a more valuable piece stands behind it on the same line.')],
  ['skewer', [], T('An attack on a valuable piece that has to move, exposing a piece behind it on the same line.')],
  ['discovered attack', ['discovery'], T('A piece moves out of the way and uncovers an attack from the piece behind it.')],
  ['discovered check', [], T('A discovered attack where the uncovered piece gives check, so the piece that moved gets a free move.')],
  ['double check', [], T('Two pieces give check at once. The king has to move: nothing else answers both.')],
  ['hanging', ['hang', 'en prise', 'loose'], T('A piece that can be taken for nothing. Most beginner games are decided by hanging pieces.')],
  ['overloaded', ['overloading'], T('A piece that has two jobs, such as guarding two things, and cannot do both.')],
  ['deflection', [], T('Forcing a defending piece away from the thing it defends.')],
  ['decoy', [], T('Luring a piece, often the king, onto a square where something bad happens to it.')],
  ['removing the defender', ['remove the defender'], T('Taking or chasing off the piece that protects something, so that the thing can be won.')],
  ['x-ray', [], T('A piece attacks or defends through another piece standing on the same line.')],
  ['battery', [], T('Two pieces lined up on the same file or diagonal, such as a queen in front of a bishop, adding their force together.')],
  ['zwischenzug', ['in-between move', 'intermezzo'], T('Before making the expected move, usually a recapture, you slip in a stronger one first, often a check.')],
  ['desperado', [], T('A piece that is lost anyway takes whatever it can before it goes.')],
  ['sacrifice', ['sac'], T('Giving up material on purpose for something better: an attack, a checkmate, or more material back.')],
  ['combination', [], T('A forced series of moves, usually starting with a sacrifice, that wins something.')],
  ['trap', [], T('A move that invites a natural-looking reply which loses.')],
  ['back-rank mate', ['back rank'], T('A rook or queen gives checkmate along the back row because the king is boxed in by its own pawns.')],
  ['smothered mate', [], T('A knight gives checkmate to a king that is completely surrounded by its own pieces.')],
  ['scholar\'s mate', ['four-move checkmate'], T('Checkmate on move four with queen and bishop against f7 (or f2). The trap every beginner meets.')],
  ['fool\'s mate', [], T('The fastest possible checkmate, on move two, after the f- and g-pawns are pushed.')],
  ['perpetual check', ['perpetual'], T('One side keeps giving check forever and the other cannot escape. The game is drawn.')],
  ['windmill', [], T('A repeating discovered check that lets one piece capture again and again.')],
  ['gambit', [], T('An opening in which a pawn, or more, is offered for faster development or an attack.')],
  ['fianchetto', [], T('Developing a bishop to g2, b2, g7 or b7, behind a knight\'s pawn that has moved one square.')],
  ['open file', [], T('A file with no pawns on it. Rooks belong there.')],
  ['half-open file', ['semi-open file'], T('A file with only the opponent\'s pawn on it.')],
  ['outpost', [], T('A square in the opponent\'s half that no enemy pawn can ever attack. A knight there is very strong.')],
  ['passed pawn', ['passer'], T('A pawn with no enemy pawn in front of it or on the files beside it. It can only be stopped by pieces.')],
  ['isolated pawn', ['isolani'], T('A pawn with no pawns of its own colour on the files beside it, so only pieces can defend it.')],
  ['doubled pawns', [], T('Two pawns of the same colour on one file. They cannot protect each other.')],
  ['backward pawn', [], T('A pawn left behind its neighbours that cannot safely advance.')],
  ['pawn chain', [], T('Pawns on a diagonal, each protecting the next. Attack it at the base.')],
  ['pawn break', ['break'], T('A pawn push that challenges the opponent\'s pawns and opens lines.')],
  ['bishop pair', ['two bishops'], T('Having both bishops when the opponent does not. Usually a small advantage, bigger in open positions.')],
  ['bad bishop', [], T('A bishop blocked in by its own pawns standing on squares of its colour.')],
  ['weak square', ['hole'], T('A square that can no longer be defended by a pawn.')],
  ['space', [], T('Having pawns further up the board, so that your pieces have more room than the opponent\'s.')],
  ['prophylaxis', [], T('A move that stops the opponent\'s plan before it starts.')],
  ['zugzwang', [], T('Any move makes your position worse, but you have to move. It decides many endgames.')],
  ['opposition', [], T('The two kings face each other with one square between them. Whoever has to move must give way.')],
  ['blockade', [], T('Putting a piece directly in front of an enemy pawn so that it cannot advance.')],
  ['opening', [], T('The first ten moves or so: get the pieces out, control the centre, castle.')],
  ['middlegame', [], T('The phase after development, where plans and tactics decide most games.')],
  ['endgame', ['ending'], T('The phase with few pieces left, where the king becomes a fighting piece and pawns race to promote.')],
  ['theory', ['book', 'book move'], T('Opening moves that have been played and analysed so much that strong players know them by heart.')],
  ['novelty', [], T('A new move in a known opening position.')],
  ['blunder', [], T('A very bad move that loses material or the game. Marked ??.')],
  ['mistake', [], T('A bad move that makes the position clearly worse. Marked ?.')],
  ['inaccuracy', [], T('A move that is slightly worse than the best one. Marked ?!.')],
  ['brilliant move', ['brilliancy'], T('A strong and hard-to-find move, often a sacrifice. Marked !!.')],
  ['threefold repetition', ['repetition'], T('The same position occurs three times with the same player to move. Either player can claim a draw.')],
  ['fifty-move rule', [], T('Fifty moves by each side with no capture and no pawn move: a draw can be claimed.')],
  ['insufficient material', [], T('Neither side has enough pieces left to give checkmate, such as king against king and bishop. A draw.')],
  ['resign', ['resignation'], T('Giving up the game before checkmate.')],
  ['touch-move', [], T('In over-the-board play, a piece you touch must be moved if it legally can be.')],
  ['flag', ['flagging', 'lose on time'], T('To run out of time on the clock. Flagging someone is winning because their time ran out.')],
  ['increment', [], T('Seconds added to your clock after every move. "10+5" means ten minutes plus five seconds a move.')],
  ['bullet', [], T('Games with under three minutes each.')],
  ['blitz', [], T('Games with three to ten minutes each.')],
  ['rapid', [], T('Games with roughly ten minutes to an hour each.')],
  ['classical', [], T('Slow games, an hour or more each: the format of world championships.')],
  ['rating', ['elo'], T('A number for playing strength that goes up when you win and down when you lose. Beginners are below 1000, club players around 1500, grandmasters above 2500.')],
  ['grandmaster', ['gm'], T('The highest title in chess, awarded for life by FIDE, the world chess federation. International Master (IM) and FIDE Master (FM) come below it.')],
  ['engine', ['stockfish'], T('A chess program, far stronger than any human. Stockfish is the best known. This site uses it to check your moves.')],
  ['evaluation', ['eval', 'centipawn'], T('An engine\'s verdict on a position. Plus one means White is about a pawn better; a centipawn is a hundredth of a pawn.')],
  ['premove', [], T('In online chess, choosing your move during the opponent\'s turn so that it is played instantly.')],
  ['mouse slip', [], T('Dropping a piece on the wrong square by accident in online chess.')],
  ['pgn', [], T('The standard text format for recording a game: the moves in order, with some details about the players.')],
  ['fen', [], T('A single line of text that describes one position.')],
  ['notation', ['algebraic'], T('How moves are written: the piece letter and the square it goes to. Nf3 is a knight to f3, exd5 is the e-pawn taking on d5, O-O is castling short, + is check and # is checkmate.')],
  ['botez gambit', [], T('A joke name, after the streamer Alexandra Botez, for losing your queen by accident.')],
  ['tilt', [], T('Playing worse and worse because a loss has upset you. The cure is a break.')],
  ['berlin wall', [], T('The nickname of the Berlin Defense in the Ruy Lopez, because it is so hard to break down.')],
  ['simul', [], T('One strong player playing many opponents at once, walking from board to board.')],
];

// The chess words mentioned in a question: [{ term, meaning }].
export function define(text) {
  const t = ` ${String(text || '').toLowerCase().replace(/(^|\s)(?:l|d|qu)['\u2019]/g, '$1').replace(/[^a-zà-ÿ\u0621-\u064a'\- ]/g, ' ')} `;
  const out = [];
  for (const [term, also, meaning] of GLOSSARY) {
    if ([term, T(term), ...also].some((w) => t.includes(` ${w} `) || t.includes(` ${w}s `))) out.push({ term, meaning });
    if (out.length >= 3) break;
  }
  return out;
}
