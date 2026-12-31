// Sends the phone alerts that are waiting. The database decides who gets one and what it says (push/chat.sql); this only delivers, each alert once.
// Started by the database for every new alert. It stays a little while after the last one, so a back and forth in a chat arrives fast.
// This job's log is public: print counts only, never names or words.
import webpush from 'web-push';
const KEY = (process.env.SUPABASE_SERVICE_KEY || '').trim(), PRIV = (process.env.VAPID_PRIVATE || '').trim();
const BASE = process.env.SUPABASE_URL || 'https://bxnxbyulbjnlkydcmppn.supabase.co', WAIT = Number(process.env.WAIT_MS || 5000);
if (!KEY || !PRIV) { console.log('Secrets not set, nothing sent.'); process.exit(0); }
const H = { apikey: KEY, 'Content-Type': 'application/json', ...(KEY.startsWith('eyJ') ? { Authorization: `Bearer ${KEY}` } : {}) };
webpush.setVapidDetails('mailto:coach@cleary.edu', 'BEuAvnEHuSsSpq3n1m63YwofWfNv_S--aQ57pMRvNRH__56iUYRPzqLIic5uJUt9gsA-_CN_FjLnz1lR2PAf51c', PRIV);
let sent = 0, gone = 0, failed = 0;
const end = Date.now() + 4 * 60e3;
for (let quiet = 0; quiet < 6 && Date.now() < end;) {
  const r = await fetch(`${BASE}/rest/v1/rpc/push_take`, { method: 'POST', headers: H, body: '{}' });
  if (!r.ok) { console.error('Could not read the waiting alerts:', r.status); process.exit(1); }
  const rows = await r.json();
  quiet = rows.length ? 0 : quiet + 1;
  await Promise.all(rows.map(async x => {
    try { await webpush.sendNotification(x.sub, JSON.stringify({ title: x.title, body: x.body, tag: x.tag, n: x.n, url: `index%20Cleary.html#go=${encodeURIComponent(x.go)}` }), { TTL: 24 * 3600, urgency: 'high' }); sent++; }
    catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) { gone++; await fetch(`${BASE}/rest/v1/push_subs?endpoint=eq.${encodeURIComponent(x.endpoint)}`, { method: 'DELETE', headers: H }); }
      else { failed++; console.error('Send failed', e.statusCode || ''); }
    }
  }));
  await new Promise(ok => setTimeout(ok, WAIT));
}
console.log(`Sent ${sent}, removed ${gone} expired, ${failed} failed.`);
