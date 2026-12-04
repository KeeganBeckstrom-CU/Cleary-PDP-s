// Sends one test notification to Keegan's phone(s) only. Run from GitHub > Actions > "Test push".
import webpush from 'web-push';
const SUPABASE_SERVICE_KEY = (process.env.SUPABASE_SERVICE_KEY || '').trim();
const { VAPID_PRIVATE, MSG = 'Test', TEAM = 'wln' } = process.env;
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://bxnxbyulbjnlkydcmppn.supabase.co';
const VAPID_PUBLIC = 'BEuAvnEHuSsSpq3n1m63YwofWfNv_S--aQ57pMRvNRH__56iUYRPzqLIic5uJUt9gsA-_CN_FjLnz1lR2PAf51c';
if (!SUPABASE_SERVICE_KEY || !VAPID_PRIVATE) { console.log('Secrets not set, nothing sent.'); process.exit(0); }
const H = { apikey: SUPABASE_SERVICE_KEY, ...(SUPABASE_SERVICE_KEY.startsWith('eyJ') ? { Authorization: `Bearer ${SUPABASE_SERVICE_KEY}` } : {}) };
const get = async p => { const r = await fetch(`${SUPABASE_URL}/rest/v1/${p}`, { headers: H }); if (!r.ok) { console.error(p, r.status, await r.text()); process.exit(1); } return r.json(); };
const me = (await get('profiles?select=id,full_name,role&role=eq.coach')).filter(c => /\b(keegan|beckstrom)\b/i.test(c.full_name || ''));
if (!me.length) { console.log('No coach account named Keegan found.'); process.exit(1); }
const subs = await get(`push_subs?select=endpoint,user_id,sub&user_id=in.(${me.map(c => c.id).join(',')})`);
webpush.setVapidDetails('mailto:coach@cleary.edu', VAPID_PUBLIC, VAPID_PRIVATE);
const page = TEAM === 'wln' ? 'index%20WLN.html' : 'index%20Cleary.html';
const payload = JSON.stringify({ title: MSG, body: MSG, url: `${page}#home`, tag: `test-${Date.now()}` });
let sent = 0, failed = 0;
for (const s of subs) { try { await webpush.sendNotification(s.sub, payload, { TTL: 3600, urgency: 'high' }); sent++; } catch (e) { failed++; console.error('Send failed', e.statusCode || '', e.body || e.message); } }
console.log(`Accounts: ${me.map(c => c.full_name).join(', ')} · phones with notifications on: ${subs.length} · sent ${sent}, failed ${failed}`);
