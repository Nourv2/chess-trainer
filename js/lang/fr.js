// French. Sentences live in the fr-*.js files; the words they are built from are in fr-words.js.
import extra from './fr-extra.js';
import fresh from './fr-new.js';
import coach from './fr-coach.js';
import lessons from './fr-lessons.js';
import openings from './fr-openings.js';
import repertoire from './fr-repertoire.js';
import screens from './fr-screens.js';
import talk from './fr-talk.js';
export { words } from './fr-words.js';

export const catalog = { ...fresh, ...extra, ...coach, ...lessons, ...openings, ...repertoire, ...screens, ...talk };
