// Turns a Google Calendar iCal feed into the short list the app shows: title, start, end, all-day, place.
// Descriptions, guests, meeting links and private events are left out on purpose.
import IcalExpander from 'ical-expander';

const HIDE = /\bABCA\b/i;   // left out of the app; same list as CAL_HIDE in index Cleary.html
const TZ = 'America/Detroit';
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const local = t => { // ical time -> 'YYYY-MM-DDTHH:MM' in Michigan time, or 'YYYY-MM-DD' for all day
  if (t.isDate) return `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
  const p = Object.fromEntries(fmt.formatToParts(t.toJSDate()).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
const dayBefore = k => new Date(Date.parse(k + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);

export function parseCalendar(ics, from, to) {
  if (!/BEGIN:VCALENDAR/.test(ics)) throw new Error('That address did not return a calendar.');
  const { events, occurrences } = new IcalExpander({ ics, maxIterations: 5000 }).between(new Date(from + 'T00:00:00Z'), new Date(to + 'T23:59:59Z'));
  const out = [];
  const add = (item, start, end) => {
    const v = n => String(item.component.getFirstPropertyValue(n) || '');
    if (v('status').toUpperCase() === 'CANCELLED' || /^(PRIVATE|CONFIDENTIAL)$/i.test(v('class'))) return;
    const e = { t: (item.summary || 'Busy').trim().replace(/\s+/g, ' ').slice(0, 140), s: local(start) };
    let en = end ? local(end) : e.s;
    if (start.isDate && en > e.s) en = dayBefore(en);   // iCal's all-day end is the morning after
    if (en !== e.s) e.e = en;
    const l = (item.location || '').trim().replace(/\s+/g, ' ').slice(0, 160); if (l) e.l = l;
    if (!HIDE.test(e.t)) out.push(e);
  };
  events.forEach(e => add(e, e.startDate, e.endDate));
  occurrences.forEach(o => add(o.item, o.startDate, o.endDate));
  return out.sort((a, b) => a.s < b.s ? -1 : a.s > b.s ? 1 : a.t < b.t ? -1 : 1);
}
