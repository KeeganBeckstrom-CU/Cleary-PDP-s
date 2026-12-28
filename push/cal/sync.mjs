// Copies the "Cleary Baseball 2026-27'" Google Calendar into the database (team_data, id 'calendar') for the Schedule > Team calendar tab.
// CAL_ICS_URL is the calendar's secret iCal address. It lives only in this repo's GitHub secrets, and nothing from the calendar is printed here (logs are public).
import { parseCalendar } from './cal_core.mjs';
const KEY = (process.env.SUPABASE_SERVICE_KEY || '').trim(), URL_ = (process.env.CAL_ICS_URL || '').trim();
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://bxnxbyulbjnlkydcmppn.supabase.co';
const FROM = '2026-08-01', TO = '2027-08-31';   // the 2026-27 school year
if (!URL_ || !KEY) { console.log('CAL_ICS_URL is not set yet, nothing to sync.'); process.exit(0); }
const fail = m => { console.error(m); process.exit(1); };
if (!/^https:\/\/calendar\.google\.com\/calendar\/ical\/\S+\.ics$/.test(URL_)) fail('CAL_ICS_URL should be the "Secret address in iCal format" from Google Calendar (it ends in .ics).');

const r = await fetch(URL_).catch(() => null);
if (!r || !r.ok) fail(`Google Calendar did not answer (${r ? r.status : 'no connection'}). The app keeps the last copy.`);
let events; try { events = parseCalendar(await r.text(), FROM, TO); } catch (e) { fail('Could not read the calendar. The app keeps the last copy.'); }
if (!events.length) fail('The calendar came back empty. The app keeps the last copy.');

const now = new Date().toISOString();
const w = await fetch(`${SUPABASE_URL}/rest/v1/team_data?on_conflict=id`, {
  method: 'POST',
  headers: { apikey: KEY, ...(KEY.startsWith('eyJ') ? { Authorization: `Bearer ${KEY}` } : {}), 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
  body: JSON.stringify([{ id: 'calendar', data: { events, auto: true }, updated_at: now }]),
});
if (!w.ok) fail(`Could not save to the database (${w.status}).`);
console.log(`Synced ${events.length} events.`);
