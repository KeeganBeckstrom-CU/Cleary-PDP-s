// Builds the Monday weekly recap from the pitchers' logs and the day board.
// Pure functions only (no network), so it can be tested with made-up data: node recap_test.mjs

// Planned throws for a day, from the intensity chart in the app (midpoint of each range: High 75+, Moderate 45-75, Light 25-45)
export const PLAN_THROWS = { high: 85, mod: 60, light: 35, none: 0, off: 0 };
const RANK = { off: 0, none: 0, light: 1, mod: 2, high: 3 };
const RULE_DEF = { caution: 1.3, spike: 1.5, armFloor: 5, armDrop: 1.5, painOn: 1, moundOn: 1 };
const MOUND = new Set(['pen', 'live']);   // short boxes are not flagged (Keegan, Dec 11 2026)
const KIND_DEF = { pen: 'bullpen', sb: 'Marty’s Short Box', live: 'live' };
const PAIN_NAME = { elbow: 'elbow', shoulder: 'shoulder', forearm: 'forearm', bicep: 'bicep', back: 'back', other: 'other' };
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
export function addDays(k, n) { const d = new Date(k + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export const daysBack = (end, n) => [...Array(n)].map((_, i) => addDays(end, i - n + 1));
const md = k => `${+k.slice(5, 7)}/${+k.slice(8, 10)}`;
const dow = k => DOW[new Date(k + 'T12:00:00Z').getUTCDay()];
const first = n => String(n || '').trim().split(/\s+/)[0] || 'Pitcher';
const last = n => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? p[p.length - 1] : p[0] || 'Pitcher'; };

// A:C = last 7 days ÷ (last 28 days ÷ 4). Actual needs 14 logged days out of 28, same as the app.
export function actualAC(logs, end) {
  const k7 = daysBack(end, 7), k28 = daysBack(end, 28);
  const t7 = k7.reduce((s, k) => s + (logs[k] ? num(logs[k].t) : 0), 0);
  const t28 = k28.reduce((s, k) => s + (logs[k] ? num(logs[k].t) : 0), 0);
  const n28 = k28.filter(k => logs[k]).length;
  return { t7, chronic: t28 / 4, ratio: n28 >= 14 && t28 > 0 ? t7 / (t28 / 4) : null, n28 };
}
export function plannedAC(plan, end) {
  const k7 = daysBack(end, 7), k28 = daysBack(end, 28);
  const known = k28.filter(k => plan[k]).length;
  const v = k => plan[k] ? (PLAN_THROWS[plan[k].intensity] || 0) : 0;
  const t7 = k7.reduce((s, k) => s + v(k), 0), t28 = k28.reduce((s, k) => s + v(k), 0);
  return { t7, chronic: t28 / 4, ratio: known >= 21 && t28 > 0 ? t7 / (t28 / 4) : null };
}

// players: [{id, name, logs, plan:{day:{intensity,kind,label}}, program}]
// today: the Monday the recap runs (YYYY-MM-DD). The recap covers the 7 days before it.
// kindNames (optional): what this team calls its mound days, e.g. { sb: 'short box' } for WLN
export function buildRecap(players, today, rulesIn, kindNames) {
  const R = { ...RULE_DEF, ...(rulesIn || {}) };
  const KIND_NAME = { ...KIND_DEF, ...(kindNames || {}) };
  const end = addDays(today, -1), week = daysBack(end, 7), start = week[0];
  const rows = players.map(p => {
    const logs = p.logs || {}, plan = p.plan || {};
    const due = week.filter(k => !(plan[k] && plan[k].intensity === 'off'));
    const logged = week.filter(k => logs[k]);
    const loggedDue = due.filter(k => logs[k]).length;
    const a = actualAC(logs, end), pl = plannedAC(plan, end);
    const arms = logged.map(k => num(logs[k].a)).filter(Boolean);
    const arm = arms.length ? arms.reduce((s, x) => s + x, 0) / arms.length : null;
    const armMin = arms.length ? Math.min(...arms) : null;
    const base = daysBack(addDays(start, -1), 21).map(k => logs[k] && num(logs[k].a)).filter(Boolean);
    const armBase = base.length ? base.reduce((s, x) => s + x, 0) / base.length : null;
    const pain = week.filter(k => logs[k] && logs[k].pn === 'y').map(k => ({ day: k, where: (logs[k].pa || []).map(x => PAIN_NAME[x] || x).join(', ') }));
    const missedMound = week.filter(k => plan[k] && MOUND.has(plan[k].kind) && !logs[k]).map(k => ({ day: k, kind: plan[k].kind }));
    const above = week.filter(k => logs[k] && plan[k] && RANK[logs[k].i] > RANK[plan[k].intensity]).length;
    const keys = Object.keys(logs).filter(k => k <= end).sort(), lastLog = keys.length ? keys[keys.length - 1] : null;
    const pitches = week.reduce((s, k) => s + (logs[k] ? num(logs[k].p) : 0), 0);
    const mound = week.filter(k => logs[k] && logs[k].e).length;
    const flags = [], recs = [];
    const personal = p.program === 'personal';
    if (pain.length && R.painOn !== 0) {
      flags.push({ sev: 'hi', type: 'pain', t: `Pain reported ${pain.map(x => dow(x.day) + (x.where ? ` (${x.where})` : '')).join(', ')}` });
      recs.push('Check in with him before his next throw. Keep him to light or no-throw days until he is cleared.');
    }
    const acOk = a.ratio != null && logged.length >= 3;   // A:C means little in a week he barely logged
    if (acOk && a.ratio > R.spike) {
      flags.push({ sev: 'hi', type: 'spike', t: `A:C spike ${a.ratio.toFixed(2)} (${a.t7} throws vs ${Math.round(a.chronic)} a week)` });
      recs.push('Cut his volume this week: turn one high day into a moderate day and hold his bullpen pitch count where it is.');
    } else if (acOk && a.ratio > R.caution) {
      flags.push({ sev: 'mo', type: 'caution', t: `A:C climbing ${a.ratio.toFixed(2)}` });
      recs.push('Hold his volume steady this week. No extra throwing days.');
    } else if (acOk && a.ratio < 0.8) {
      flags.push({ sev: 'mo', type: 'low', t: `A:C low ${a.ratio.toFixed(2)}: a light week` });
      recs.push('Ramp him back up over a week or two. Skip jumping straight back to a full high day.');
    }
    if (acOk && pl.ratio != null && !personal && Math.abs(a.ratio - pl.ratio) >= 0.3 && !flags.some(f => f.type === 'spike')) {
      const over = a.ratio > pl.ratio;
      flags.push({ sev: 'mo', type: 'gap', t: `Actual A:C ${a.ratio.toFixed(2)} vs planned ${pl.ratio.toFixed(2)}: ${over ? 'throwing more' : 'throwing less'} than the plan` });
      recs.push(over ? 'Remind him to stick to the plan’s volume.' : 'Find out which days he is missing or cutting short.');
    }
    if (armMin != null && armMin <= R.armFloor) {
      flags.push({ sev: 'hi', type: 'arm', t: `Arm feel as low as ${armMin}/10` });
      if (!pain.length) recs.push('Ask how the arm feels. Swap his next high day for a light day if it is still low.');
    } else if (arm != null && armBase != null && armBase - arm >= R.armDrop) {
      flags.push({ sev: 'mo', type: 'armdrop', t: `Arm feel down: ${arm.toFixed(1)} this week, was ${armBase.toFixed(1)}` });
      recs.push('Keep an eye on his arm feel. A lighter day could help.');
    }
    if (missedMound.length && R.moundOn !== 0) {   // a week with no logs at all gets one flag, not two
      flags.push({ sev: 'hi', type: 'mound', t: `Missed ${missedMound.map(x => `${KIND_NAME[x.kind]} ${dow(x.day)}`).join(', ')} (no log)` });
      recs.push('Make sure he threw it. His pitch-count build-up counts on it; if he missed it, repeat that count instead of moving up.');
    }
    // Missed days are not flagged (Keegan, Dec 11 2026): no "nothing logged" / "only X of Y days" flags.
    if (false && !logged.length) {
      flags.push({ sev: 'hi', type: 'nolog', t: lastLog ? `Nothing logged last week (last log ${md(lastLog)})` : 'Nothing logged yet' });
      recs.push('Text him to log. Without logs there is no workload to check.');
    } else if (false && due.length && loggedDue <= Math.min(3, due.length - 1)) {
      flags.push({ sev: 'mo', type: 'fewlogs', t: `Only ${loggedDue} of ${due.length} days logged` });
      recs.push('Remind him to log every day, off days included.');
    }
    if (above >= 2) {
      flags.push({ sev: 'mo', type: 'above', t: `${above} days logged harder than the plan` });
      if (!recs.some(r => r.includes('stick to the plan'))) recs.push('Remind him to stick to the plan’s intensity.');
    }
    const fr = f => f.type === 'nolog' ? -1 : f.type === 'pain' ? 0 : f.sev === 'hi' ? 1 : 2;
    flags.sort((x, y) => fr(x) - fr(y));
    const sev = flags.some(f => f.sev === 'hi') ? 'hi' : flags.length ? 'mo' : 'ok';
    return {
      id: p.id, name: p.name, personal, logged: logged.length, due: due.length, loggedDue,
      throws: a.t7, pitches, mound, arm: arm == null ? null : +arm.toFixed(1), armMin,
      actual: a.ratio == null ? null : +a.ratio.toFixed(2), planned: pl.ratio == null ? null : +pl.ratio.toFixed(2),
      lastLog, flags, recs: [...new Set(recs)], sev
    };
  }).sort((x, y) => ({ hi: 0, mo: 1, ok: 2 }[x.sev] - { hi: 0, mo: 1, ok: 2 }[y.sev]) || y.flags.length - x.flags.length || x.name.localeCompare(y.name));

  const n = rows.length, fullLog = rows.filter(r => r.due && r.loggedDue >= r.due).length;
  const logged5 = rows.filter(r => r.logged >= 5).length, none = rows.filter(r => !r.logged).length;
  const acs = rows.map(r => r.actual).filter(v => v != null), pls = rows.map(r => r.planned).filter(v => v != null);
  const avg = v => v.length ? +(v.reduce((s, x) => s + x, 0) / v.length).toFixed(2) : null;
  const red = rows.filter(r => r.sev === 'hi'), watch = rows.filter(r => r.sev === 'mo');
  const team = { n, fullLog, logged5, none, avgActual: avg(acs), avgPlanned: avg(pls), red: red.length, watch: watch.length,
    logPct: n ? Math.round(rows.reduce((s, r) => s + r.loggedDue, 0) / Math.max(1, rows.reduce((s, r) => s + r.due, 0)) * 100) : 0 };
  const teamRecs = [];
  if (team.logPct < 70) teamRecs.push(`Only ${team.logPct}% of throwing days were logged. Post a reminder in the app.`);
  if (team.avgActual != null && team.avgActual > R.caution) teamRecs.push(`The staff A:C is ${team.avgActual}: hold everyone’s volume steady this week.`);
  if (team.avgActual != null && team.avgPlanned != null && team.avgActual < team.avgPlanned - 0.25) teamRecs.push(`The staff is throwing less than the plan (A:C ${team.avgActual} vs ${team.avgPlanned} planned).`);

  const title = `📋 Weekly recap · ${md(start)}–${md(end)}`;
  const why = r => ({ pain: 'pain', spike: 'A:C ' + r.actual, mound: 'missed mound day', arm: 'arm ' + r.armMin + '/10', nolog: 'no logs' })[r.flags[0].type] || r.flags[0].type;
  const flagTxt = red.slice(0, 3).map(r => `${last(r.name)} (${why(r)})`).join(', ');
  const body = `${logged5} of ${n} logged 5+ days · ${red.length ? `${red.length} red flag${red.length === 1 ? '' : 's'}: ${flagTxt}${red.length > 3 ? '…' : ''}` : 'no red flags'}${watch.length ? ` · ${watch.length} to watch` : ''}. Tap for the full recap.`;
  return { week_start: start, week_end: end, made: new Date().toISOString(), rules: R, team, teamRecs, rows, push: { title, body } };
}
