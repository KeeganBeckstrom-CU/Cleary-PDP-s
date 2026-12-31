/* The refreshed look: a page title with one button back to the clubhouse, a color blend per screen, and small touches on what the app already drew.
   Nothing here saves data or changes what a button does. */
(function(){
  const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
  const make=(html)=>{ const t=document.createElement('template'); t.innerHTML=html.trim(); return t.content.firstElementChild; };
  const NAMES={home:['Set My Schedule','Staff Board'],'daily-work':['Daily Work'],'personal-plan':['Log'],schedule:['Schedule'],opponents:['Opponents'],leaders:['Leaderboards'],stats:['Statistics'],chat:['Chat'],profile:['My Locker'],lab:['Pitching Lab'],pens:['Bullpens'],'coach-view':["Coach's View"],cheats:["Coach's Cheats"],recap:['Monday Recap'],report:['Weekly Report'],month:['Month'],lift:['Lifting']};
  const coachSide=()=>isCoachUser()&&!window.VIEW_AS;
  const nameOf=t=>{ if(t==='home'&&!coachSide()) return SCHED_LABEL(); const n=NAMES[t]||[t]; return coachSide()&&n[1]?n[1]:n[0]; };
  const allowed=()=>$$('.tabs a[data-tab]').filter(a=>!a.hidden).map(a=>a.dataset.tab);
  const tabNow=()=>document.body.dataset.tab||'clubhouse';
  const LOOKS=['home','daily-work','personal-plan','leaders','coach-view'];

  // ---------- every page: its own blend behind it, one way back ----------
  document.body.classList.add('v2');
  document.body.prepend(make('<div class="v2-mesh" aria-hidden="true"><i></i></div>'));
  const bar=make(`<div class="v2-bar"><a href="#clubhouse" class="v2-back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.500 5.500L8 12l6.500 6.500"/></svg>Clubhouse</a>
    <div class="v2-tools"><button type="button" class="v2-tool" data-v2look aria-label="Change how this screen looks">${cmIcon('@look')}</button>
    <button type="button" class="v2-tool" data-clubgo="@help" aria-label="Help">${cmIcon('@help')}</button>
    <button type="button" class="v2-tool" data-clubgo="@account" aria-label="Account and settings">${cmIcon('@account')}</button></div></div>`);
  const ttl=make('<div class="v2-ttl"><h1></h1><p><span></span></p></div>');
  const header=$('header'); header.before(bar); header.prepend(ttl);
  const sync=$('#syncState'); if(sync&&window.CLOUD_MODE) ttl.querySelector('p').append(sync);
  document.addEventListener('click',e=>{ if(e.target.closest('[data-v2look]')){ const b=$('.lk-btn'); if(b) b.click(); } });
  let was='';
  function shell(){
    const t=tabNow();
    ttl.querySelector('h1').textContent=HUB.includes(t)&&hubTabs().length?'Stats':nameOf(t);
    ttl.querySelector('span').textContent=window.VIEW_AS?`${S.name||'Pitcher'}'s app. What you change here saves to his.`:`${DOWL[todayD.getDay()]}, ${MON[todayD.getMonth()]} ${todayD.getDate()}`;
    bar.querySelector('[data-v2look]').hidden=!LOOKS.includes(t);
    document.title=t==='clubhouse'?'Cleary Pitching':nameOf(t)+' · Cleary Pitching';
    day(); hub(t); try{ if(typeof renderModeBar==='function'&&t!==was) renderModeBar(); }catch(e){}
    if(t!==was){ const m=document.getElementById('tab-'+t); if(was&&m){ m.classList.remove('v2-in'); void m.offsetWidth; m.classList.add('v2-in'); } was=t; }
  }
  // Daily Work and Log take the color of the day on screen.
  function day(){ let k=''; try{ const p=dayPlan(selected||TODAY); k=p?p.intensity:''; }catch(e){} document.body.dataset.day=k||'off'; }
  if(typeof renderDetail==='function'){ const f=renderDetail; renderDetail=function(...a){ const r=f.apply(this,a); day(); return r; }; }

  // ---------- Stats: leaderboards, statistics and (for coaches) the Pitching Lab on one page ----------
  const HUB=['leaders','stats','lab'], HUBN={leaders:'Leaderboards',stats:'Statistics',lab:'Pitching Lab'};
  function hubTabs(){ const t=tabNow(), ok=allowed(); if(t==='lab'&&!coachSide()) return []; return HUB.filter(x=>ok.includes(x)&&(x!=='lab'||coachSide())); }
  function hub(t){
    if(!HUB.includes(t)) return; const m=document.getElementById('tab-'+t); let h=$('.v2-hub',m); const tabs=hubTabs();
    if(!h){ h=make('<nav class="v2-hub" aria-label="Stats"></nav>'); m.prepend(h); }
    h.hidden=!tabs.length; h.style.setProperty('--n',tabs.length); h.innerHTML=tabs.map(x=>`<a href="#${x}" ${x===t?'aria-current="page"':''}>${HUBN[x]}</a>`).join('');
  }

  // ---------- Coach's View: every section in sight, daily things first ----------
  const CV=[['today','Today','<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400"/>'],
    ['practice','Practice','<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.800h6V4M8.500 11l1.300 1.300 2.400-2.600M14 11h2M8.500 16l1.300 1.300 2.400-2.600M14 16h2"/>'],
    ['total','Activity','<path d="M3 12.500h4l2.500-7 5 13 2.500-6h4"/>'],
    ['pitchers','Workload','<path d="M4 17a8.500 8.500 0 1 1 16 0M12 15l4-5"/><circle cx="12" cy="15.500" r="1.400"/>'],
    ['aar','Outings','<path d="M4 20l1-4.200L16.200 4.600a2 2 0 0 1 2.800 0l.4.4a2 2 0 0 1 0 2.800L8.200 19zM13 20.500h7"/>'],
    ['sched','Schedules','<rect x="3.500" y="5" width="17" height="15.500" rx="2"/><path d="M3.500 9.500h17M8 3v4M16 3v4"/>'],
    ['plans','Plans','<path d="M4 6.500h6l2 2.500h8v10.500H4z"/>'],
    ['grips','Grips','<circle cx="12" cy="12" r="8.500"/><path d="M6.500 5.700c2.300 3.500 2.300 9.100 0 12.600M17.500 5.700c-2.300 3.500-2.300 9.100 0 12.600"/>']];
  const cvn=$('#cvNav');
  if(cvn) CV.forEach(([v,n,d])=>{ const b=cvn.querySelector(`[data-v="${v}"]`); if(!b) return; b.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg><span>${n}</span>`; cvn.append(b); });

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
