/* The refreshed look: a title bar, a bottom bar on phones, and small touches on what the app already drew.
   Nothing here saves data or changes what a button does. */
(function(){
  const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
  const make=(html)=>{ const t=document.createElement('template'); t.innerHTML=html.trim(); return t.content.firstElementChild; };
  const IC={club:'<path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z"/>',more:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'};
  const ic=k=>IC[k]?`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`:cmIcon(k);
  const NAMES={home:['Set My Schedule','Staff Board'],'daily-work':['Daily Work'],'personal-plan':['Log'],schedule:['Schedule'],leaders:['Leaderboards'],stats:['Statistics'],chat:['Chat'],profile:['My Locker'],lab:['Pitching Lab'],pens:['Bullpens'],'coach-view':["Coach's View"],cheats:["Coach's Cheats"],recap:['Monday Recap'],report:['Weekly Report'],month:['Month'],lift:['Lifting']};
  const coachSide=()=>isCoachUser()&&!window.VIEW_AS;
  const nameOf=t=>{ const n=NAMES[t]||[t]; return coachSide()&&n[1]?n[1]:n[0]; };
  const allowed=()=>$$('.tabs a[data-tab]').filter(a=>!a.hidden).map(a=>a.dataset.tab);
  const tabNow=()=>document.body.dataset.tab||'clubhouse';
  const LOOKS=['home','daily-work','personal-plan','leaders','coach-view'];

  // ---------- top bar and bottom bar ----------
  const bar=make(`<div class="v2-bar"><a href="#clubhouse" class="v2-home" aria-label="Back to the clubhouse"><img src="cu-logo.svg" alt=""></a>
    <div class="v2-ttl"><b></b><span></span></div><div class="v2-tools">
    <button type="button" class="v2-tool" data-v2look aria-label="Change how this screen looks">${cmIcon('@look')}</button>
    <button type="button" class="v2-tool" data-clubgo="@help" aria-label="Help">${cmIcon('@help')}</button>
    <button type="button" class="v2-tool" data-clubgo="@account" aria-label="Account and settings">${cmIcon('@account')}</button></div></div>`);
  const header=$('header'); header.prepend(bar); document.body.classList.add('v2');
  const nav=make('<nav class="v2-nav" aria-label="Main"></nav>'); document.body.append(nav);
  const sync=$('#syncState'); if(sync&&window.CLOUD_MODE) bar.querySelector('.v2-ttl span').after(sync);
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-v2look]')){ const b=$('.lk-btn'); if(b) b.click(); return; }
    if(e.target.closest('[data-v2more]')){ openMore(); return; }
    if(e.target.closest('.v2-more a')) closeSheet();
  });
  const MAIN=()=>coachSide()?['clubhouse','coach-view','chat','pens']:['clubhouse','daily-work','personal-plan','schedule'];
  const SHORT={clubhouse:'Club','daily-work':'Work','personal-plan':'Log',schedule:'Games','coach-view':'Staff',chat:'Chat',pens:'Bullpens'};
  const unread=()=>{ try{ return chatUnreadTotal()||0; }catch(e){ return 0; } };
  function shell(){
    const t=tabNow(), ok=allowed(), main=MAIN().filter(x=>ok.includes(x)), n=unread();
    bar.querySelector('.v2-ttl b').textContent=nameOf(t);
    const p=window.VIEW_AS?'Viewing '+(S.name||'a pitcher'):`${DOWL[todayD.getDay()]}, ${MON[todayD.getMonth()].slice(0,3)} ${todayD.getDate()}`;
    bar.querySelector('.v2-ttl span').textContent=p;
    bar.querySelector('[data-v2look]').hidden=!LOOKS.includes(t);
    const html=main.map(x=>`<a href="#${x}" ${x===t?'aria-current="page"':''}>${x==='clubhouse'?ic('club'):cmIcon(x)}<span>${SHORT[x]}</span>${x==='chat'&&n?`<i>${n}</i>`:''}</a>`).join('')
      +`<button type="button" data-v2more ${main.includes(t)?'':'class="on"'}>${ic('more')}<span>More</span>${!main.includes('chat')&&n?`<i>${n}</i>`:''}</button>`;
    if(nav._h!==html) nav.innerHTML=nav._h=html;
    document.title=t==='clubhouse'?'Cleary Pitching':nameOf(t)+' · Cleary Pitching';
  }
  function openMore(){
    const n=unread(), rest=allowed().filter(x=>!MAIN().includes(x));
    showSheet(`<div class="v2-more"><h2>More</h2><div>${rest.map(x=>`<a href="#${x}">${cmIcon(x==='recap'?'coach-view':x)}<b>${esc(nameOf(x))}</b>${x==='chat'&&n?`<i>${n}</i>`:''}</a>`).join('')}</div></div>`,'More screens');
  }

  // ---------- log: short day labels for the week strip ----------
  function logDays(){
    $$('#ppStrip .sd').forEach(b=>{ if(b.dataset.v2) return; b.dataset.v2=1; const m=/^(\w{3})\s+(\d+)\/(\d+)/.exec(b.querySelector('.d').textContent.trim()); if(m) b.querySelector('.d').insertAdjacentHTML('afterend',`<span class="v2-d" aria-hidden="true">${m[1]}<b>${m[3]}</b></span>`); });
  }

  // ---------- games ----------
  function games(){
    $$('#schedBody .tvb-grid').forEach(g=>{ if(g.dataset.v2) return; g.dataset.v2=1; let last='';
      $$('.tvr',g).forEach(r=>{ const b=r.querySelector('.tv-d b'), m=b&&b.textContent.trim().slice(0,3); if(m&&m!==last){ last=m; const i=MON.findIndex(x=>x.slice(0,3)===m); r.insertAdjacentHTML('beforebegin',`<h3 class="v2-mon">${i<0?m:MON[i]}</h3>`); } }); });
  }

  // ---------- leaderboards ----------
  function leaders(){
    const lb=$('#leadBody .lb'); if(!lb||lb.dataset.v2) return; lb.dataset.v2=1; const rows=$$('tbody tr',lb);
    if(!rows.length){ lb.classList.add('v2-none'); $('.lb-tbl',lb).insertAdjacentHTML('afterend','<div class="v2-empty"><b>No numbers on the board yet</b><p>The staff ranking fills in once pitching stats load.</p></div>'); return; }
  }

  // ---------- run after the app draws ----------
  const jobs={ppStrip:logDays,schedBody:games,leadBody:leaders};
  Object.entries(jobs).forEach(([id,f])=>{ const el=document.getElementById(id); if(!el) return;
    const run=()=>{ try{ f(); }catch(err){ console.error('screens',id,err); } mo.takeRecords(); }, mo=new MutationObserver(run); mo.observe(el,{childList:true,subtree:true}); run(); });
  new MutationObserver(shell).observe(document.body,{attributes:true,attributeFilter:['data-tab']});
  if(typeof chatBadge==='function'){ const f=chatBadge; chatBadge=function(...a){ const r=f.apply(this,a); shell(); return r; }; }
  shell();
})();
