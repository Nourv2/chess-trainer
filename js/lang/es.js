// Spanish. Sentences live in the es-*.js files; the words they are built from are in es-words.js.
import extra from './es-extra.js';
import fresh from './es-new.js';
import coach from './es-coach.js';
import lessons from './es-lessons.js';
import openings from './es-openings.js';
import repertoire from './es-repertoire.js';
import screens from './es-screens.js';
import talk from './es-talk.js';
export { words } from './es-words.js';

export const catalog = { ...fresh, ...extra, ...coach, ...lessons, ...openings, ...repertoire, ...screens, ...talk };
