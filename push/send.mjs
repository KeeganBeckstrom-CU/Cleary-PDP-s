// Sends the daily reminder to every pitcher who turned it on.
//   TEAM=cu  (default) Cleary: 9:00 AM Michigan, every day
//   TEAM=wln Walled Lake Northern: 2:10 PM Michigan, weekdays only
// Both teams live in the same Supabase database; push_subs.team says whose phone is whose.
import webpush from 'web-push';
import { morning } from './words.mjs';
const SUPABASE_SERVICE_KEY = (process.env.SUPABASE_SERVICE_KEY || '').trim();
const { VAPID_PRIVATE, FORCE = '' } = process.env;
const TEAM = (process.env.TEAM || 'cu').trim() === 'wln' ? 'wln' : 'cu';
const T = TEAM === 'wln'
  ? { at: [14, 10], days: [1, 2, 3, 4, 5], settings: 'wln', page: 'index%20WLN.html', who: 'Knight', hello: '👋 Hey', tag: 'wln-daily', start: '2026-12-02' }
  : { at: [9, 0], days: [0, 1, 2, 3, 4, 5, 6], settings: 'main', page: 'index%20Cleary.html', who: 'Cougar', hello: '☀️ Morning', tag: 'cleary-morning', start: '2026-11-27' };
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://bxnxbyulbjnlkydcmppn.supabase.co';
const VAPID_PUBLIC = process.env.VAPID_PUBLIC || 'BEuAvnEHuSsSpq3n1m63YwofWfNv_S--aQ57pMRvNRH__56iUYRPzqLIic5uJUt9gsA-_CN_FjLnz1lR2PAf51c';
if (!SUPABASE_SERVICE_KEY || !VAPID_PRIVATE) { console.log('Secrets not set yet, nothing sent.'); process.exit(0); }

// Supabase (pg_cron) kicks this off at ~8:59 AM Michigan time every day (see push/morning_cron.sql).
// GitHub's own schedule below is only a backup and often runs hours late, so we check the real clock:
// nothing goes out unless it is 8:55-9:59 AM in Michigan, and push_log makes sure it only sends once a day.
const now = new Date();
const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Detroit', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]));
const mins = Number(p.hour) * 60 + Number(p.minute);
const target = T.at[0] * 60 + T.at[1];
if (!FORCE && (mins < target - 5 || mins > target + 50)) { console.log(`It is ${p.hour}:${p.minute} in Michigan, outside the ${TEAM} reminder window. Nothing sent.`); process.exit(0); }

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now); // YYYY-MM-DD
if (today < T.start) { console.log(`Reminders start ${T.start}. Nothing sent.`); process.exit(0); }
const md = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Detroit', month: '2-digit', day: '2-digit' }).format(now); // MM-DD
const dow = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Detroit', weekday: 'long' }).format(now);
const dowN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(dow);
if (!FORCE && !T.days.includes(dowN)) { console.log(`${dow}: no ${TEAM} reminder today. Nothing sent.`); process.exit(0); }
const lines = [
  "Today's throwing work is ready. Get it in and log it.",
  'Arm care first, then your throwing work. Log it when you finish.',
  'New day, new work. Open the Clubhouse and see what is on the plan.',
  'Get your work in early. Log it so the staff can see it.',
];
const wlnLines = [
  "School's out. Get your throwing work in and log it.",
  'Arm care first, then your throwing work. Log it when you finish.',
  "Today's work is ready in the Clubhouse. Get it in before practice ends.",
  'Get your work in and log it so the staff can see it.',
];
const pool = TEAM === 'wln' ? wlnLines : lines;
let body = pool[now.getUTCDate() % pool.length];
if (dow === 'Monday') body = 'New week. Check your plan in the Clubhouse and get your first day in.';
if (TEAM === 'cu' && md === '11-27') body = 'Hope you ate well yesterday 🦃 Time to get back to work. Open the Clubhouse and get your throwing in.';

webpush.setVapidDetails('mailto:coach@cleary.edu', VAPID_PUBLIC, VAPID_PRIVATE);
// works with the new sb_secret_ key or the legacy service_role key
const H = { apikey: SUPABASE_SERVICE_KEY, ...(SUPABASE_SERVICE_KEY.startsWith('eyJ') ? { Authorization: `Bearer ${SUPABASE_SERVICE_KEY}` } : {}) };
const ts = await fetch(`${SUPABASE_URL}/rest/v1/team_settings?id=eq.${T.settings}&select=data`, { headers: H }).then(r => r.ok ? r.json() : []).catch(() => []);
if (ts[0] && ts[0].data && ts[0].data.push_on === false) { console.log("Coach's Cheats: MORNING_REMINDER_9AM is off. Nothing sent."); process.exit(0); }
// claim today's send so a second run (backup schedule, double trigger) never sends twice
if (!FORCE) {
  const c = await fetch(`${SUPABASE_URL}/rest/v1/push_log`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ day: today, team: TEAM }) });
  if (c.status === 409) { console.log(`Already sent today (${today}). Nothing sent.`); process.exit(0); }
  if (!c.ok) console.log('push_log table not set up yet (run push/morning_cron.sql); sending anyway.');
}
const res = await fetch(`${SUPABASE_URL}/rest/v1/push_subs?select=endpoint,user_id,name,sub&team=eq.${TEAM}`, { headers: H });
if (!res.ok) { console.error('Could not read push_subs:', res.status, await res.text()); process.exit(1); }
const subs = await res.json();
// Cleary: only pitchers with work left to log today. If this can't be looked up, everyone gets the plain reminder.
const get = q => fetch(`${SUPABASE_URL}/rest/v1/${q}`, { headers: H }).then(r => r.ok ? r.json() : []).catch(() => []);
const [people, board, logs, prefs] = TEAM === 'cu' ? await Promise.all([get('profiles?select=id,role'), get(`day_board?select=user_id,kind,intensity&team=eq.cu&day=eq.${today}`), get('player_data?select=user_id,logs'), get('alert_prefs?select=uid,off')]) : [[], [], [], []];
const by = (l, k) => Object.fromEntries(l.map(x => [x[k], x])), P = by(people, 'id'), B = by(board, 'user_id'), L = by(logs, 'user_id'), O = by(prefs, 'uid');
let sent = 0, gone = 0, failed = 0, skipped = 0;
for (const s of subs) {
  const first = String(s.name || '').trim().split(/\s+/)[0];
  const u = s.user_id, m = TEAM === 'cu' ? morning({ role: (P[u] || {}).role, plan: B[u], log: ((L[u] || {}).logs || {})[today], off: (O[u] || {}).off }) : null;
  if (TEAM === 'cu' && !m) { skipped++; continue; }
  const payload = JSON.stringify(m ? { ...m, url: `${T.page}#daily-work`, tag: T.tag } : { title: first ? `${T.hello}, ${first}` : `${T.hello}, ${T.who}`, body, url: `${T.page}#daily-work`, tag: T.tag });
  try {
    await webpush.sendNotification(s.sub, payload, { TTL: 3 * 3600, urgency: 'high', topic: T.tag });
    sent++;
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) {
      gone++;
      await fetch(`${SUPABASE_URL}/rest/v1/push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: 'DELETE', headers: H });
    } else { failed++; console.error('Send failed', e.statusCode || '', e.body || e.message); }
  }
}
console.log(`Sent ${sent}, removed ${gone} expired, ${failed} failed, ${skipped} with nothing to log, out of ${subs.length}.`);
