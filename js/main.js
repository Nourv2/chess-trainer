// The entry point. The trainer itself lives in app/; the files beside this one hold the chess knowledge, the lessons
// and the engine, and know nothing about the page.

import './app/core/page-text.js';
import './app/debug.js';
import { begin, watchErrors } from './app/health.js';

watchErrors();
const hot = window.claude && window.claude.hot; // Claude's viewer hands over the state of the page it replaces
if (hot && hot.ready) hot.ready(begin);
else begin((hot && hot.data) || {});
