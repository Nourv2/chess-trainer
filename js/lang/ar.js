// Arabic. Chess words as on Chess.com's Arabic pages: الملك، الوزير، القلعة، الفيل، الحصان، البيدق؛ كش، كش مات، التبييت.
// Squares and moves stay in Latin letters and digits (e4, ♘f3), numbers in Western digits.
// "القلعة" is feminine and the other five are masculine, so sentences about a piece agree through ag().
import coach from './ar-coach.js';
import lessons from './ar-lessons.js';
import course from './ar-course.js';
import talk from './ar-talk.js';
import screens from './ar-screens.js';
import openings from './ar-openings.js';
import library from './ar-library.js';
import reasons from './ar-reasons.js';
import repertoire from './ar-repertoire.js';
import fresh from './ar-new.js';
import fixed from './ar-fix.js';

export const rtl = true;

const NAME = { p: 'بيدق', n: 'حصان', b: 'فيل', r: 'قلعة', q: 'وزير', k: 'ملك' };
const sq = (s) => `\u2066${s}\u2069`;
const stem = (w) => (w.endsWith('ة') ? `${w.slice(0, -1)}ت` : w);
export const mine = (w) => `${stem(w)}ك`;                 // حصانك، قلعتك
export const his = (w) => `${stem(w)}ه`;                  // حصانه، قلعته
export const fem = (s) => /^قلع/.test(String(s));         // a phrase about a rook is feminine
export const ag = (s, m, f) => (fem(s) ? f : m);
// Counted nouns: 1 نقطة واحدة، 2 نقطتين، 3 to 10 نقاط، 11 and more نقطة.
export const counted = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${sq(n)} ${few}` : `${sq(n)} ${many}`);

export const words = {
  NAME,
  yours: (p) => `${mine(NAME[p.type])} في ${sq(p.square)}`,
  theirs: (p) => `${NAME[p.type]} الخصم في ${sq(p.square)}`,
  pts: (n) => counted(n, 'نقطة واحدة', 'نقطتين', 'نقاط', 'نقطة'),
  worth: (n) => ({ 1: 'بيدق', 2: 'بيدقين', 3: 'قطعة', 5: 'قلعة', 9: 'وزير' }[n] || counted(n, 'نقطة واحدة', 'نقطتين', 'نقاط', 'نقطة')),
  times: (n) => counted(n, 'مرة واحدة', 'مرتين', 'مرات', 'مرة'),
  list: (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join('، ')} و${items[items.length - 1]}`),
  cap: (s) => s,
  side: (c) => (c === 'w' ? 'الأبيض' : 'الأسود'),
  theirKing: 'ملك الخصم', yourKing: 'ملكك',
};

// Catalogue: id of the English sentence (see i18n.js) -> Arabic, a string or (shown, raw) => string.
export const catalog = { ...coach, ...lessons, ...course, ...talk, ...screens, ...openings, ...library, ...reasons, ...repertoire, ...fresh, ...fixed };
