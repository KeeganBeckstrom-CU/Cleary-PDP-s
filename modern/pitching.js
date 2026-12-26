/* ===== Modern look for the pitching app =====
   Sits on top of the app. It moves the app's own cards and buttons into a new order and never replaces
   how anything works: every tap still runs the original code. Remove the two "modern/" lines at the
   bottom of the app file to get the old look back. */
(function(){
const M=window.MX||{logo:'modern/cougars.webp',mark:'',name:'Cleary Pitching'};
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const root=document.documentElement; root.classList.add('mx'); root.dataset.theme='dark'; root.dataset.mxteam=M.team||'cu';
const I={ball:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M6.500 5.500c2.500 3.500 2.500 9.500 0 13M17.500 5.500c-2.500 3.500-2.500 9.500 0 13',pen:'M4 20l1-5L16 4l4 4L9 19z',week:'M4 6h16v14H4zM4 11h16M8 3v4M16 3v4',chat:'M4 5h16v11H11l-5 4v-4H4z',more:'M4 6h7v5H4zM13 6h7v5h-7zM4 14h7v5H4zM13 14h7v5h-7z',people:'M9 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 5.500a3 3 0 0 1 0 6M18 14.500c2 .7 3.200 2.500 3.500 5',home:'M3 11.500 12 4l9 7.500M5.500 10v10h13V10',trophy:'M8 4h8v6a4 4 0 0 1-8 0zM8 6H4c0 4 2 5 4 5M16 6h4c0 4-2 5-4 5M12 14v5M8 20h8',chart:'M5 20v-6M12 20V5M19 20v-10',user:'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21c1-5 4-7 8-7s7 2 8 7',help:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.4-1 .9-1 1.700M12 16.800v.2',gear:'M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100',door:'M6 21V4h12v17M3 21h18M14.500 12.500h.01',bolt:'M13 3 5 13.500h6L10 21l8-10.500h-6z',zone:'M5 4h14v16H5zM9.700 4v16M14.300 4v16M5 9.300h14M5 14.700h14',file:'M6 3h9l4 4v14H6zM9 12h7M9 16h5',paint:'M12 3a9 9 0 1 0 0 18c1.500 0 2-1 1.500-2.200-.6-1.500.3-2.800 2-2.800H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10M7.500 11h.01M11 7.500h.01M15.500 8.500h.01',go:'M9 5l7 7-7 7'};
const ic=k=>`<svg class="mi" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`;
const coachSide=()=>isCoachUser()&&!window.VIEW_AS;
const el=(t,c,h)=>{ const n=document.createElement(t); n.className=c||''; if(h!=null) n.innerHTML=h; return n; };
const ftp=s=>String(s).replace(/(\d+)'\s?[–-]\s?max/i,'$1 ft or more').replace(/(\d+)'/g,'$1').replace(/(\d)$/,'$1 ft');

/* ---------- frame: top bar, buttons, faded team logo ---------- */
const wm=el('div','mx-wm'); wm.innerHTML=`<img src="${M.logo}" alt="">`; document.body.prepend(wm);
const top_=el('div','mx-top'); document.body.insertBefore(top_,$('header'));
const nav=el('nav','mx-nav'); nav.setAttribute('aria-label','Main'); document.body.appendChild(nav);
const more=el('div','mx-more'); more.hidden=true; document.body.appendChild(more);
const PN=[['daily-work','Today','ball'],['personal-plan','Log','pen'],['home','My week','week'],['chat','Chat','chat']], CN=[['coach-view','Pitchers','people'],['home','Today','home'],['schedule','Schedule','week'],['chat','Inbox','chat']];
const TILE={'daily-work':["Today's work",'ball',"What you're doing, in order"],'personal-plan':['Log','pen','How each day went'],home:['My week','week','Bullpen and off days'],chat:['Chat','chat','Message your coaches'],schedule:['Schedule','week','Every game and what to know'],profile:['My locker','user','Your card, pitches and stats'],leaders:['Leaderboards','trophy','See where you rank'],stats:['Statistics','chart','Goals and results'],lab:['Pitching Lab','zone','Your 2026 report'],'coach-view':['Pitchers','people','Every arm, today and this week'],pens:['Bullpens','zone','Chart a pen'],recap:['Monday recap','file','Who logged and who to check on'],cheats:["Coach's cheats",'bolt','Team switches'],clubhouse:['Clubhouse','door','The room, whenever you want it'],'@account':['Settings','gear','Your account and reminders'],'@help':['Help','help','How to use the app']};
function frame(){
  const c=coachSide(), t=document.body.dataset.tab, list=(c?CN:PN), un=(()=>{ try{ return chatUnreadTotal(); }catch(e){ return 0; } })();
  const nm=c?'Coach':(S&&S.name)||'Pitcher';
  top_.innerHTML=`<a class="mx-brand" href="#${list[0][0]}"><img src="${M.mark||$('header .logo img').src}" alt=""><b>${M.name}</b></a><span class="mx-sp"></span>${document.body.dataset.tab!=='clubhouse'&&$('.lk-btn')&&getComputedStyle($('.lk-btn')).display!=='x'?`<button type="button" class="mx-ib" data-mxlook aria-label="Change how this screen looks">${ic('paint')}</button>`:''}<button type="button" class="mx-ib mx-me" data-mxgo="${c?'@account':'profile'}" aria-label="${c?'Settings':'My locker'}">${esc(initials(nm))}</button>`;
  nav.innerHTML=list.map(x=>`<a href="#${x[0]}" ${x[0]===t&&more.hidden?'aria-current="page"':''}>${ic(x[2])}<span>${x[1]}</span>${x[0]==='chat'&&un?`<i class="mx-dot">${un}</i>`:''}</a>`).join('')+`<button type="button" data-mxmore aria-expanded="${!more.hidden}" ${!more.hidden||!list.some(x=>x[0]===t)?'aria-current="page"':''}>${ic('more')}<span>More</span></button>`;
}
function openMore(){
  const c=coachSide(), have=$$('header .tabs a[data-tab]').filter(a=>!a.hidden).map(a=>a.dataset.tab), main=(c?CN:PN).map(x=>x[0]);
  const all=have.filter(x=>!main.includes(x)&&x!=='clubhouse'&&TILE[x]).concat(['clubhouse','@account','@help']);
  let g=''; try{ if(!c) g=nextGameCard(); }catch(e){}
  more.innerHTML=`<div class="mx-morein"><h2>More</h2>${g}<div class="mx-tiles">${all.map(x=>`<button type="button" class="mx-tile" data-mxgo="${x}">${ic(TILE[x][1])}<span><b>${TILE[x][0]}</b><small>${TILE[x][2]}</small></span></button>`).join('')}</div></div>`;
  more.hidden=false; frame(); more.scrollTop=0; $('.mx-tile',more).focus({preventScroll:true});
}
function closeMore(){ if(more.hidden) return; more.hidden=true; frame(); }
document.addEventListener('click',e=>{
  if(e.target.closest('[data-mxmore]')){ more.hidden?openMore():closeMore(); return; }
  if(e.target.closest('[data-mxlook]')){ const b=$('.lk-btn'); if(b) b.click(); return; }
  const g=e.target.closest('[data-mxgo]'); if(g){ closeMore(); clubGo(g.dataset.mxgo); return; }
  if(!more.hidden&&e.target.closest('.mx-nav a,.mx-top a,.mx-more a')){ closeMore(); return; }
  const n=e.target.closest('[data-mxstart]'); if(n){ startNext(); return; }
  if(e.target.closest('.mx-diff>summary')) setTimeout(()=>window.dispatchEvent(new Event('mxlog')),0);
});
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&!more.hidden){ closeMore(); $('[data-mxmore]').focus(); } });

/* ---------- land on today, not the room ---------- */
const land=()=>{ const h=location.hash.slice(1); if(!h||h==='undefined') history.replaceState(null,'',location.pathname+location.search+'#'+(coachSide()?'coach-view':'daily-work')); };
{ const _s=showTab; showTab=function(){ land(); closeMore(); const r=_s.apply(this,arguments); frame(); return r; };
  window.removeEventListener('hashchange',_s); window.addEventListener('hashchange',showTab); }

/* ---------- today ---------- */
const HEAD=p=>p.game?['Game','day']:p.rtt?[label(p),'']:p.pl?['Bullpen','day']:({live:['Live','day'],pen:['Bullpen','day'],sb:['Short box','day'],toss:['Hard throw','day'],off:['Off','day'],nothrow:['No-throw','day'],mod:['Moderate','day'],light:['Light','day']})[p.kind]||[label(p),'day'];
const FEEL={high:['Game speed','Throw it like the game counts'],mod:['Firm','Hard but under control'],light:['Easy','Just loosen it up']};
const rows=()=>$$('#detail details.rt').filter(d=>$('.tick',d));
const isDone=d=>$('.tick',d).getAttribute('aria-pressed')==='true';
function startNext(){ const d=rows().find(x=>!isDone(x)); if(!d){ location.hash='personal-plan'; return; } d.open=true; const y=d.getBoundingClientRect().top+scrollY-84; scrollTo({top:y,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'}); $('summary',d).focus({preventScroll:true}); }
function streak(){ const lg=(LOG&&LOG.entries)||{}; let n=0, d=new Date(todayD); if(!lg[ymd(d)]) d=addDays(d,-1); while(lg[ymd(d)]){ n++; d=addDays(d,-1); } return n; }
function weekCard(){
  const lg=(LOG&&LOG.entries)||{}, ws=weekStart(todayD), st=streak();
  return `<section class="mx-card mx-streak"><div class="mx-h"><h3>${st?`${st} day${st>1?'s':''} in a row`:'Start a streak today'}</h3><a href="#personal-plan">My log</a></div><div class="mx-days">${[...Array(7)].map((_,i)=>{ const d=addDays(ws,i), k=ymd(d), p=dayPlan(k), x=lg[k]; return `<button type="button" data-goto="${k}" class="${p?RX[p.intensity].cls:'of'} ${x?'on':''} ${k===TODAY?'td':''} ${k===selected?'sel':''}"><small>${'SMTWTFS'[i]}</small><i>${x?'✓':d.getDate()}</i></button>`; }).join('')}</div><p class="mx-m">A check means you logged it. Tap a day to see its work.</p></section>`;
}
function loadCard(){
  let a=null,p=null; try{ a=acActual((LOG&&LOG.entries)||{},todayD); p=acPlanned(S,todayD); }catch(e){}
  const r=a&&a.ratio!=null?a.ratio:p&&p.ratio; if(r==null) return '';
  const own=a&&a.ratio!=null, s=r>1.5?['Too much, too fast','bad','Talk to your coach before you throw hard again.']:r>1.3?['Climbing','warn','You are doing more than your arm is used to. Stick to the plan.']:r<.8?['Lighter than normal','','Your arm is built up for more than this. That is fine on a rest week.']:['Right on track','ok','Your arm is ready for this much throwing.'];
  return `<section class="mx-card mx-load"><div class="mx-h"><h3>Is my arm ready?</h3><a href="#personal-plan">Chart</a></div><p class="mx-big ${s[1]}">${s[0]}</p><div class="mx-meter"><u style="left:${Math.min(98,Math.max(2,r/2*100))}%"></u></div><div class="mx-sc"><span>Too little</span><span>Just right</span><span>Too much</span></div><p class="mx-m">${s[2]} ${own?'From your logs':'From the plan'}: ${r.toFixed(2)} (your coaches call it A:C).</p></section>`;
}
function noteCard(){
  const m=((S.coach&&S.coach.msgs)||[]).slice(-1)[0], n=S.coach&&S.coach.note, t=m&&(!n||m.at.slice(0,10)>=n.on)?m.t:n&&n.t; if(!t) return '';
  return `<a class="mx-card mx-note" href="#chat"><div class="mx-h"><h3>From your coaches</h3><span>Reply</span></div><p>${esc(t)}</p></a>`;
}
function today(){
  const D=$('#detail'); if(!D||isPersonal()||$('.mx-hero',D)) return; const k=selected, p=dayPlan(k); if(!p) return;
  const top=$('.hero-top',D), body=$('.hero-body',D); if(!top||!body) return;
  const rx=RX[p.intensity], hd=HEAD(p), n=(p.event&&/(\d+) pitches/.exec(p.event)||[])[1], f=FEEL[p.intensity];
  const names=rows(), left=names.filter(x=>!isDone(x)).length, isT=k===TODAY;
  const sub=p.kind==='off'?'Rest up. Nothing to do today.':p.kind==='nothrow'?'No throwing. Just the work below.':`${n?n+' pitches. ':''}${f?f[1]+'.':''}`;
  const hero=el('div','mx-hero');
  hero.innerHTML=`<img class="mx-lg" src="${M.logo}" alt=""><p class="mx-date">${isT?'Today, ':''}${DOWL[parse(k).getDay()]}, ${MON[parse(k).getMonth()].slice(0,3)} ${parse(k).getDate()}</p><h2>${hd.map(x=>`<span>${esc(x)}</span>`).join(' ')}</h2><p class="mx-sub">${sub}</p><div class="mx-act">${names.length?`<button type="button" class="btn big" data-mxstart>${left===names.length?'Start':left?'Keep going':'All done. Log it'}</button>`:''}</div>${rx.rpe&&!p.rtt&&!p.nt?`<div class="mx-facts"><div><b>${f[0]}</b><span>${rx.rpe} effort</span></div><div><b>${esc(ftp(rx.dist))}</b><span>how far to throw</span></div><div><b>${esc(rx.vol.replace(/ throws/,'').replace('+',' or more'))}</b><span>throws in all</span></div></div>`:''}`;
  const act=$('.mx-act',hero), ha=$('.hero-actions',body), lg=$('#logThis',body);
  if(lg){ lg.textContent=lg.textContent.includes('Edit')?'Edit log':'Log it'; if(names.length) lg.className='btn ghost big'; act.appendChild(lg); }
  const gt=$('#goToday',body); if(gt) act.appendChild(gt);
  const main=el('div','mx-main'), side=el('aside','mx-side');
  const st=$('.steps',body);
  if(st){ const dn=names.length-left; const h=el('div','mx-h mx-order',`<h3>${isT?'Do these in order':'The work for this day'}</h3><span>${dn} of ${names.length} done</span><i style="--p:${names.length?dn/names.length*100:0}%"></i>`); main.append(h,st); }
  else main.append(el('section','mx-card',`<h3>Nothing to check off</h3><p class="mx-m">${p.kind==='off'?'Off days help your arm get stronger. Come back tomorrow.':'See your coach if you have a question about today.'}</p>`));
  const nx=names.find(x=>!isDone(x)); if(nx&&isT){ nx.classList.add('mx-next'); const c=$('.chev',nx.querySelector('summary')); if(c) c.insertAdjacentHTML('beforebegin','<span class="mx-st">Start</span>'); }
  names.forEach(d=>{ const w=$('.rt-why b',d), s=$('.rt-n small',d); if(w&&s) s.insertAdjacentHTML('afterbegin',`<em>${esc(w.textContent.replace(/^About .*?\. /,''))}</em>`); });
  const put=(q,t)=>{ const x=$(q,body); if(!x) return; const c=el('section','mx-card'); if(t) c.innerHTML=`<div class="mx-h"><h3>${t}</h3></div>`; c.appendChild(x); side.append(c); };
  const kit=$('.kitd',body); if(kit){ const c=el('section','mx-card mx-kit'); c.appendChild(kit); main.append(c); }
  side.insertAdjacentHTML('beforeend',noteCard()); if(isT) side.insertAdjacentHTML('beforeend',weekCard());
  let g=''; try{ g=isT?nextGameCard():''; }catch(e){} if(g) side.insertAdjacentHTML('beforeend',g);
  put('.upnext','Coming up'); side.insertAdjacentHTML('beforeend',isT?loadCard():''); put('.sameday');
  const why=$('.daywhy',body), wb=$('.whatbtn',body); if(why||ha){ const c=el('section','mx-card mx-why','<div class="mx-h"><h3>Why today looks like this</h3></div>'); if(why){ const kk=$('.k',why); if(kk) kk.remove(); c.appendChild(why); } if(wb) c.appendChild(wb); if(ha) c.appendChild(ha); side.append(c); }
  const rest=[...body.children].filter(x=>!x.matches('.stats,.hint'));
  D.replaceChildren(hero,el('div','mx-grid')); const G=$('.mx-grid',D); rest.forEach(x=>main.appendChild(x)); G.append(main,side);
  D.className='mx-today '+rx.cls;
}
{ const _r=renderDetail; renderDetail=function(){ const r=_r.apply(this,arguments); try{ today(); }catch(e){ console.warn('modern today',e); } return r; }; }

/* ---------- my week: full words ---------- */
const FULL={Pen:'Bullpen','P/L':'Pen or live',Mod:'Moderate',SB:'Short box',NT:'No throw','No thr':'No throw',Hi:'Hard throw'}, HARD={hi:'Hard day',mo:'Medium',li:'Easy',no:'No throwing',of:'Rest'};
{ const _h=renderHome; renderHome=function(){ const r=_h.apply(this,arguments); try{ if(!coachSide()){ $$('#homeBody .hday').forEach(b=>{ if($('.mx-w',b)) return; const w=$('b',b), c=['hi','mo','li','no','of'].find(x=>b.classList.contains(x))||'of'; if(w&&FULL[w.textContent.trim()]) w.textContent=FULL[w.textContent.trim()]; b.insertAdjacentHTML('beforeend',`<span class="mx-w">${HARD[c]}</span>`); });
    const t=$('#homeBody .ss-head h2'); if(t) t.textContent='My week'; const hw=$('#homeBody .hweekp'); if(hw&&!$('#homeBody .mx-wk')){ const c=el('div','mx-wk',loadCard()); hw.after(c); } } }catch(e){ console.warn('modern week',e); } return r; }; }

/* ---------- log: arm feel right after "did it" ---------- */
(function(){ const f=$('#ppForm'); if(!f) return; const g=n=>$(`.lstep[data-step="${n}"]`,f), q=$('.quickrow');
  const d=el('details','mx-diff','<summary><b>Something was different</b><small>Change the pitches, throws, distance or effort</small></summary>'); f.prepend(g('feel')); g('feel').after(d); d.append(g('what'),g('much')); $$('.snum',f).forEach(x=>x.remove());
  const lab=$('#logAsPlan'); if(lab) lab.closest('.quickrow').insertAdjacentHTML('beforebegin','<p class="mx-ask">How did it go?</p>');
  const card=$('.logcard'), strip=$('#ppStrip'); if(card&&strip){ const sp=strip.closest('.panel'); const hero=$('.loghero'); if(sp&&hero) hero.after(card); }
})();
const bd=new MutationObserver(()=>frame()); const cb=$('#chatBadge'); if(cb) bd.observe(cb,{childList:true,attributes:true});

showTab(); try{ renderDetail(); }catch(e){}
})();
