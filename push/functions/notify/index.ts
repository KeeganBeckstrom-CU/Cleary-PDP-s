// "notify": sends the phone alerts that are waiting. The database decides who gets one and what it says (push/chat.sql);
// this only delivers, each alert once. Calling it with nothing waiting does nothing, so it needs no password.
// Supabase > Edge Functions > Deploy a new function > name it notify > paste this > turn OFF "Verify JWT" > add the secret VAPID_PRIVATE.
import webpush from 'npm:web-push@3.6.7';

const URL_ = Deno.env.get('SUPABASE_URL')!, KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
webpush.setVapidDetails('mailto:coach@cleary.edu', 'BEuAvnEHuSsSpq3n1m63YwofWfNv_S--aQ57pMRvNRH__56iUYRPzqLIic5uJUt9gsA-_CN_FjLnz1lR2PAf51c', (Deno.env.get('VAPID_PRIVATE') || '').trim());

Deno.serve(async () => {
  const r = await fetch(`${URL_}/rest/v1/rpc/push_take`, { method: 'POST', headers: H, body: '{}' });
  if (!r.ok) { console.error('push_take', r.status, await r.text()); return new Response('not ready', { status: 500 }); }
  const rows = await r.json(); let sent = 0;
  await Promise.all(rows.map(async (x: any) => {
    const payload = JSON.stringify({ title: x.title, body: x.body, tag: x.tag, n: x.n, url: `index%20Cleary.html#go=${encodeURIComponent(x.go)}` });
    try { await webpush.sendNotification(x.sub, payload, { TTL: 24 * 3600, urgency: 'high' }); sent++; }
    catch (e: any) {
      if (e.statusCode === 404 || e.statusCode === 410) await fetch(`${URL_}/rest/v1/push_subs?endpoint=eq.${encodeURIComponent(x.endpoint)}`, { method: 'DELETE', headers: H });
      else console.error('send', e.statusCode || '', e.body || e.message);
    }
  }));
  return new Response(JSON.stringify({ sent }), { headers: { 'Content-Type': 'application/json' } });
});
