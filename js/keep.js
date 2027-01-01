// What has stuck. Getting something right on the day it was learned proves little; being right again days later is
// learning. Every answer to something he had already got right on an earlier day is counted here, week by week.
// No page, no engine.

import { weekOf } from './progress.js';

const KEPT = 52;

// profile.keep: { week: [asked, right] }
export function note(profile, asked, right, now = Date.now()) {
  if (!(asked > 0)) return;
  const all = profile.keep || (profile.keep = {}); const w = weekOf(now);
  const was = Array.isArray(all[w]) ? all[w] : [0, 0];
  all[w] = [was[0] + asked, was[1] + Math.min(asked, right)];
  for (const old of Object.keys(all).sort().slice(0, Math.max(0, Object.keys(all).length - KEPT))) delete all[old];
}

export const ENOUGH = 8; // fewer answers than this say nothing
// The last four weeks that have something in them: { asked, right, share } or null.
export function lately(profile) {
  const rows = Object.entries(profile.keep || {}).filter(([, x]) => Array.isArray(x)).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, 4);
  const asked = rows.reduce((n, [, x]) => n + x[0], 0); const right = rows.reduce((n, [, x]) => n + x[1], 0);
  return { asked, right, share: asked >= ENOUGH ? right / asked : null };
}
