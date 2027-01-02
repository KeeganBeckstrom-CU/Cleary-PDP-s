// Monday 8 AM weekly recap for the coaches.
//   TEAM=cu  (default) Cleary: coaches picked in the Cleary app (default Keegan and Marty)
//   TEAM=wln Walled Lake Northern: coaches picked in the WLN app (default Keegan)
// Reads every pitcher's logs + the day board, writes the recap to weekly_recaps (the app shows it),
// and sends a phone notification to the coaches picked in the app (default: Keegan and Marty).
import webpush from 'web-push';
import { buildRecap, addDays } from './recap_core.mjs';
import { recapWords } from './words.mjs';

const SUPABASE_SERVICE_KEY = (process.env.SUPABASE_SERVICE_KEY || '').trim();
const { VAPID_PRIVATE, FORCE = '' } = process.env;
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://bxnxbyulbjnlkydcmppn.supabase.co';
const VAPID_PUBLIC = 'BEuAvnEHuSsSpq3n1m63YwofWfNv_S--aQ57pMRvNRH__56iUYRPzqLIic5uJUt9gsA-_CN_FjLnz1lR2PAf51c';
const TEAM = (process.env.TEAM || 'cu').trim() === 'wln' ? 'wln' : 'cu';
const T = TEAM === 'wln'
  ? { page: 'index%20WLN.html', settings: 'wln', def: /\b(keegan|beckstrom|beck)\b/i, kinds: { sb: 'short box' } }
  : { page: 'index%20Cleary.html', settings: 'main', def: /\b(keegan|beckstrom|beck|marty|martin)\b/i, kinds: null };
const PAGE = T.page;
if (!SUPABASE_SERVICE_KEY || !VAPID_PRIVATE) { console.log('Secrets not set yet, nothing sent.'); process.exit(0); }

// Supabase (pg_cron) starts this at 7:59 AM Michigan every Monday (push/recap.sql). Anything else is skipped unless forced.
const now = new Date();
const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Detroit', weekday: 'long', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]));
const mins = Number(p.hour) * 60 + Number(p.minute);
if (!FORCE && (p.weekday !== 'Monday' || mins < 7 * 60 + 55 || mins > 8 * 60 + 59)) { console.log(`It is ${p.weekday} ${p.hour}:${p.minute} in Michigan, outside the Monday 8 AM window. Nothing sent.`); process.exit(0); }
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

const H = { apikey: SUPABASE_SERVICE_KEY, ...(SUPABASE_SERVICE_KEY.startsWith('eyJ') ? { Authorization: `Bearer ${SUPABASE_SERVICE_KEY}` } : {}) };
const get = async (path, what) => {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: H });
  if (!r.ok) { console.error(`Could not read ${what}:`, r.status, await r.text()); process.exit(1); }
  return r.json();
};

const weekStart = addDays(today, -7);
if (!FORCE) {
  const had = await get(`weekly_recaps?select=week_start&week_start=eq.${weekStart}&team=eq.${TEAM}`, 'weekly_recaps');
  if (had.length) { console.log(`Recap for the week of ${weekStart} already went out. Nothing sent.`); process.exit(0); }
}

const profiles = (await get('profiles?select=*', 'profiles')).filter(x => x.approved !== false);   // accounts still waiting for a coach's yes stay out
const pdata = await get('player_data?select=user_id,settings,logs', 'player_data');
const since = addDays(today, -40);
const board = await get(`day_board?select=user_id,day,intensity,kind,label&team=eq.${TEAM}&day=gte.${since}&limit=20000`, 'day_board');
const ts = await get(`team_settings?id=eq.${T.settings}&select=data`, 'team_settings');
const TS = (ts[0] && ts[0].data) || {};

// pitchers off the team: the list is in the database, never in this public file
const GONE = TEAM === 'cu' ? ((await get('team_data?id=eq.cleary&select=gone:data->gone', 'team_data'))[0] || {}).gone || [] : [];

const byUser = Object.fromEntries(pdata.map(r => [r.user_id, r]));
const plans = {}; board.forEach(b => { (plans[b.user_id] = plans[b.user_id] || {})[b.day] = b; });
const coaches = profiles.filter(x => x.role === 'coach' && (x.team === TEAM || x.team === 'all'));
const players = profiles.filter(x => x.role !== 'coach' && (x.team || 'cu') === TEAM).map(x => {
  const d = byUser[x.id] || {}, st = d.settings || {};
  if (TEAM === 'cu' ? (!st.pid || st.pid === 'test' || GONE.includes(st.pid)) : st.pid === 'test') return null;   // Cleary: no profile picked yet, or the test profile
  return { id: x.id, name: x.full_name || st.name || 'Pitcher', logs: d.logs || {}, plan: plans[x.id] || {}, program: st.program || null };
}).filter(Boolean);
// alert rules: whatever Keegan set in Coach's View (falls back to the app's defaults)
const ruleSrc = coaches.map(c => byUser[c.id] && byUser[c.id].settings && byUser[c.id].settings.alertRules).find(Boolean);

const recap = buildRecap(players, today, ruleSrc, T.kinds);
const ins = await fetch(`${SUPABASE_URL}/rest/v1/weekly_recaps?on_conflict=week_start,team`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ week_start: recap.week_start, team: TEAM, data: recap }) });
if (!ins.ok) { console.error('Could not save the recap:', ins.status, await ins.text()); process.exit(1); }
console.log(`Recap saved: ${players.length} pitchers, ${recap.team.red} red, ${recap.team.watch} to watch.`);

// who gets it: the coaches picked in the app; until then Keegan and Marty (by name), else every coach
const DEF = T.def;
let to = Array.isArray(TS.recap_to) ? coaches.filter(c => TS.recap_to.includes(c.id)) : coaches.filter(c => DEF.test(c.full_name || ''));
if (!Array.isArray(TS.recap_to) && !to.length) to = coaches;
if (!to.length) { console.log('No coaches picked for the recap. Saved it, sent nothing.'); process.exit(0); }
if (TEAM === 'cu') {   // coaches who turned the recap off in Phone alerts (the table is there once push/chat.sql has been run)
  const off = await fetch(`${SUPABASE_URL}/rest/v1/alert_prefs?select=uid,off`, { headers: H }).then(r => r.ok ? r.json() : []).catch(() => []);
  to = to.filter(c => !off.some(o => o.uid === c.id && (o.off || []).includes('recap')));
  if (!to.length) { console.log('Every picked coach has the recap alert off. Saved it, sent nothing.'); process.exit(0); }
}
const ids = to.map(c => c.id);
const subs = await get(`push_subs?select=endpoint,user_id,sub&user_id=in.(${ids.join(',')})`, 'push_subs');
webpush.setVapidDetails('mailto:coach@cleary.edu', VAPID_PUBLIC, VAPID_PRIVATE);
const say = TEAM === 'cu' ? recapWords(recap.team) : recap.push;
const payload = JSON.stringify({ title: say.title, body: say.body, url: `${PAGE}#recap`, tag: `recap-${recap.week_start}` });
let sent = 0, gone = 0, failed = 0;
for (const s of subs) {
  try { await webpush.sendNotification(s.sub, payload, { TTL: 24 * 3600, urgency: 'high' }); sent++; }
  catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) { gone++; await fetch(`${SUPABASE_URL}/rest/v1/push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: 'DELETE', headers: H }); }
    else { failed++; console.error('Send failed', e.statusCode || '', e.body || e.message); }
  }
}
const noPhone = to.filter(c => !subs.some(s => s.user_id === c.id)).map(c => c.full_name);
console.log(`To ${to.map(c => c.full_name).join(', ')}: sent ${sent}, removed ${gone} expired, ${failed} failed.${noPhone.length ? ` No phone with notifications on for: ${noPhone.join(', ')}.` : ''}`);
