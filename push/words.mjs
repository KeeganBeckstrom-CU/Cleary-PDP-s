// What Cleary's timed alerts say on the lock screen, and who the 9 AM one is for. No network here, so it can be tested.
const DAY = { pen: 'Bullpen today', live: 'Live today', toss: 'High throw day today', mod: 'Moderate day today', light: 'Light day today' };
const REST = new Set(['off', 'nothrow']);

// null = leave him alone this morning. plan = his day_board row for today, log = his log for today, off = alerts he turned off.
export function morning({ role, plan, log, off }) {
  if (role === 'coach' || log || (off || []).includes('morning')) return null;
  if (plan && (REST.has(plan.kind) || plan.intensity === 'off' || plan.intensity === 'none')) return null;
  return { title: (plan && DAY[plan.kind]) || "Today's work is ready", body: 'Arm care first. Log it when you finish.' };
}
// The recap has names and pain in it, so the lock screen only gives the counts.
export function recapWords(team) {
  const look = team.red + team.watch;
  return { title: 'Monday recap is ready', body: `${team.logged5} of ${team.n} pitchers logged 5 or more days. ${look ? `${look} to look at.` : 'No red flags.'}` };
}
