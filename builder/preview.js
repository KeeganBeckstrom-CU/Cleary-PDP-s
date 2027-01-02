/* Preview build only. Sign-in and reading work as on the live site; nothing is ever written to the team database. */
(function(){
  var demo=localStorage.getItem('demo')==='1';
  var real=window.fetch.bind(window), json=function(b,s){ return new Response(b===null?null:JSON.stringify(b),{status:s,headers:{'Content-Type':'application/json'}}); };
  window.fetch=function(input,init){
    var url=String(input&&input.url||input), how=String(init&&init.method||input&&input.method||'GET').toUpperCase(), at=url.split('?')[0];
    if(!/\.supabase\.co\//.test(url)||how==='GET'||how==='HEAD') return real(input,init);
    if(/\/auth\/v1\/token$/.test(at)||/\/rest\/v1\/rpc\/(list_accounts|is_approved|taken_names|open_pitchers)$/.test(at)) return real(input,init);
    if(/\/auth\/v1\/logout$/.test(at)) return Promise.resolve(json(null,204));     // signs out here only, never on the live app
    if(/\/auth\/v1\//.test(at)) return Promise.resolve(json({code:400,error_code:'preview',msg:'The preview only signs in. Use the live app for that.'},400));
    var body=null; try{ body=JSON.parse(init&&init.body); }catch(e){}
    var h=new Headers(init&&init.headers), one=/vnd\.pgrst\.object/.test(h.get('Accept')||'');   // answer as if it saved, so every screen can be tried
    var rows=body===null?[]:[].concat(body); return Promise.resolve(json(one?rows[0]||{}:rows,200));
  };
  // The card set on the test site, until it is in the Pitching Lab. Everything in lab-cards/ is locked; only a signed-in coach's key opens it.
  window.CARDS_PREVIEW=async function(client){
    var b64=function(s){ return Uint8Array.from(atob(s),function(c){ return c.charCodeAt(0); }); }, S=crypto.subtle, base=new URL('lab-cards/',document.baseURI).href;
    var open=function(k,u){ return S.decrypt({name:'AES-GCM',iv:u.slice(0,12)},k,u.slice(12)); };
    var j=await (await real(base+'set.json',{cache:'no-cache'})).json(), q=await client.from('lab_keys').select('id,key'), row=(q.data||[]).find(function(r){ return r.id==='coach'; }); if(!row) return null;
    var priv=await S.importKey('jwk',Object.assign({},row.key,{key_ops:['deriveBits']}),{name:'ECDH',namedCurve:'P-256'},false,['deriveBits']), pub=await S.importKey('raw',b64(j.w.e),{name:'ECDH',namedCurve:'P-256'},false,[]);
    var hk=await S.importKey('raw',await S.deriveBits({name:'ECDH',public:pub},priv,256),'HKDF',false,['deriveKey']);
    var kek=await S.deriveKey({name:'HKDF',hash:'SHA-256',salt:new Uint8Array(0),info:new TextEncoder().encode('cleary-lab')},hk,{name:'AES-GCM',length:256},false,['decrypt']);
    var k=await S.importKey('raw',await open(kek,b64(j.w.k)),'AES-GCM',false,['decrypt']), plain=new Response(await open(k,b64(j.d)));
    var set=await new Response(plain.body.pipeThrough(new DecompressionStream('gzip'))).json(); set.base=base+'c/'; return set;
  };
  if(!demo) window.WLN_SUPABASE_URL=window.PREVIEW_DB;      // only now that saves are blocked
  document.addEventListener('DOMContentLoaded',function(){
    var go=function(v){ if(v) localStorage.setItem('demo','1'); else localStorage.removeItem('demo'); location.href=location.pathname; };
    var css=document.createElement('style'); css.textContent='.pv-note{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:2px 10px;padding:8px 14px calc(10px + env(safe-area-inset-bottom));font:500 13.5px/1.35 var(--body);color:#C3D2EA;text-align:center} .pv-note button{min-height:44px;padding:0 6px;border:0;background:none;color:#7AF0FF;font:600 14px var(--body);text-decoration:underline;cursor:pointer} body:is(.on-club,[data-tab="chat"])>.pv-note{display:none} .pv-tag{position:fixed;z-index:60;top:calc(env(safe-area-inset-top) + 15px);left:50%;transform:translateX(-50%);padding:3px 9px;border-radius:9px;background:#FFD98A;color:#1B1400;font:700 11px/1.2 var(--body);text-align:center;pointer-events:none} body:is(.on-club,.gated)>.pv-tag{display:none} #gTabs,#gForgot{display:none!important}';
    document.head.appendChild(css);
    var note=document.createElement('div'); note.className='pv-note';
    note.innerHTML=demo?'<span>Sample view. No team data.</span><button type="button">Sign in for the real numbers</button>':'<span>Test site. Real numbers, but nothing you change here is saved.</span>';
    if(demo) note.querySelector('button').onclick=function(){ go(false); }; document.body.appendChild(note); if(!demo){ var tag=document.createElement('div'); tag.className='pv-tag'; tag.innerHTML='Test site<br>Not saved'; document.body.appendChild(tag); }
    window.PREVIEW_SIGNIN=demo?function(){ go(false); }:null;
    var card=document.querySelector('#gate .gate-card'); if(card&&!demo){ var p=document.createElement('p'); p.className='pv-note'; p.style.padding='14px 0 0'; p.innerHTML='<span>Use your Cleary app email and password. Nothing you change here is saved.</span><button type="button">Look around without signing in</button>'; p.querySelector('button').onclick=function(){ go(true); }; card.appendChild(p); }
  });
})();
