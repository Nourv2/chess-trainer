// A question that is answered by tapping a square on the board.

import { t as T } from '../../i18n.js';
import { setPing } from './pings.js';
import { lock, say } from '../coach/log.js';
import { sound } from '../core/sound.js';
import { app } from '../core/state.js';

// Shows a question and waits for a tap on the board or one of its buttons.
// Resolves { ok, first, skipped }: ok = answered correctly, first = on the first try.
export function boardQuestion({ title, lines, answers, nudge, allowNothing = false, skipLabel = T('Skip'), tone = 'quiz' }) {
  cancelAsk();
  return new Promise((resolve) => {
    let attempts = 0; let row = null;
    const me = {};
    const finish = (ok, skipped = false) => {
      if (app.asking !== me) return;
      app.asking = null;
      setPing(false);
      if (row) lock(row);
      resolve({ ok, first: ok && attempts === 0, skipped });
    };
    const miss = () => {
      attempts += 1;
      sound('wrong');
      if (attempts >= 2 || !answers.length) { finish(false); return; }
      say({ tone: 'hint', lines: [nudge] });
    };
    me.tap = (sq) => { if (!sq) return; if (answers.includes(sq)) { sound('right'); finish(true); } else miss(); };
    me.cancel = () => finish(false, true);
    const box = say({ tone, title, lines, actions: [
      ...(allowNothing ? [{ label: T('Nothing'), fn: () => { if (!answers.length) { sound('right'); finish(true); } else miss(); } }] : []),
      { label: skipLabel, fn: () => finish(false, true) },
    ] });
    row = box.row;
    app.asking = me;
    setPing(true);
  });
}

export function cancelAsk() { if (app.asking) app.asking.cancel(); }
