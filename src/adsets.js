/* ---------- ad sets: Ad set → ads → sizes ---------- */
// An item is one file. Items that share `ad` are sizes of one ad and share its copy.
// Items that share `set` (by name, case-insensitive) are bundled into one ad set.
const adKey=it=>it.ad||it.id;
const COPYF=['title','platform','headline','primary','cta','notes'];
const ratioRank=it=>{const r=(+it.w||1)/(+it.h||1);return Math.abs(Math.log(r))<.04?0:r<1?2-r:3+r};
const sizeLabel=it=>fmt(it.w,it.h)+(it.kind==='video'?' · Video':'');
function buildUnits(items){
  const units=[],sets=new Map(),ads=new Map();
  for(const it of items){
    const k=adKey(it),s=(it.set||'').trim();let ad=ads.get(k);
    if(!ad){ad={key:k,items:[]};ads.set(k,ad);
      if(s){let u=sets.get(s.toLowerCase());if(!u){u={set:s,ads:[]};sets.set(s.toLowerCase(),u);units.push(u)}u.ads.push(ad)}
      else units.push({set:'',ads:[ad]})}
    ad.items.push(it);
  }
  return [...units.filter(u=>u.set),...units.filter(u=>!u.set)];
}
const adItems=(b,k)=>b?b.items.filter(i=>adKey(i)===k):[];
const siblings=(b,it)=>it.ad&&b?b.items.filter(i=>i.ad===it.ad):[it];
S.tab={};
const activeOf=ad=>ad.items.find(i=>i.id===S.tab[ad.key])||ad.items[0];
const setNames=b=>{const m=new Map();for(const i of b?b.items:[]){const s=(i.set||'').trim();if(s&&!m.has(s.toLowerCase()))m.set(s.toLowerCase(),s)}return [...m.values()]};
const sameSet=(a,c)=>(a||'').trim().toLowerCase()===(c||'').trim().toLowerCase();
// keeps every ad set and every ad's sizes next to each other in the saved order
function normalizeOrder(b){b.items=buildUnits(b.items).flatMap(u=>u.ads.flatMap(a=>[...a.items].sort((x,y)=>ratioRank(x)-ratioRank(y))))}
function nextSetName(b){const have=new Set(setNames(b).map(s=>s.toLowerCase()));let n=have.size+1;while(have.has('ad set '+n))n++;return 'Ad set '+n}

/* collapsed ad sets are remembered per browser */
let COL={};try{COL=JSON.parse(localStorage.getItem('crb-col')||'{}')||{}}catch(e){}
const isCol=s=>!!(COL[S.cur]&&COL[S.cur].includes(s.toLowerCase()));
function setCol(s,on){const k=s.toLowerCase(),l=(COL[S.cur]||[]).filter(x=>x!==k);if(on)l.push(k);COL[S.cur]=l;try{localStorage.setItem('crb-col',JSON.stringify(COL))}catch(e){}}

const STACK='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/></svg>';
function sizeTabs(ad,it,cls){
  if(ad.items.length<2)return '';
  return `<div class="${cls}" role="tablist" aria-label="Sizes">${ad.items.map(x=>`<button type="button" role="tab" data-sz="${esc(x.id)}" aria-selected="${x===it}">${esc(sizeLabel(x))}</button>`).join('')}</div>`;
}
const CHECK='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
function adCardHTML(ad){
  const it=activeOf(ad),multi=ad.items.length>1,on=S.sel.has(ad.key);
  const nS=ad.items.reduce((s,x)=>s+suggFor(S.cur,x.id).length,0);
  const m=it.url?mediaTag(it,'edit')+(multi&&!it.uploading&&!it.failed&&!it.tooBig?'':badge(it)):`<div class="miss"><div>Drop the file to restore it<b>${esc(it.file||it.title)}</b></div></div>`;
  return `<article class="card${multi?' multi':''}${on?' selected':''}" data-id="${esc(it.id)}" data-ad="${esc(ad.key)}">
  <div class="media${it.url?' zoomable':''}" draggable="true" style="aspect-ratio:${+it.w||1}/${+it.h||1}"${it.url?` tabindex="0" role="button" aria-label="Preview ${esc(it.title||it.file||'asset')}"`:''}>${m}${it.url?'<span class="zoom" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>Preview</span>':''}<button class="pick" type="button" data-act="pick" role="checkbox" aria-checked="${on}" aria-label="Select ${esc(it.title||'this ad')}" title="Select (Shift-click to select a range)">${CHECK}</button><button class="more" type="button" data-act="menu" aria-haspopup="menu" aria-label="More options for this ad">•••</button></div>
  ${sizeTabs(ad,it,'szt')}
  <div class="copy">
    ${nS?`<button class="sbadge" type="button" data-act="sugg">${nS} suggested edit${nS===1?'':'s'} · Review</button>`:''}
    <input class="ti" data-f="title" value="${esc(it.title)}" placeholder="Concept name" aria-label="Concept name">
    <div class="row2"><input data-f="platform" list="plats" value="${esc(it.platform)}" placeholder="Placement" aria-label="Placement"><input data-f="cta" value="${esc(it.cta)}" placeholder="CTA" aria-label="CTA"></div>
    <input data-f="headline" value="${esc(it.headline)}" placeholder="Headline" aria-label="Headline">
    <textarea data-f="primary" placeholder="Primary text" aria-label="Primary text">${esc(it.primary)}</textarea>
    <textarea class="nt" data-f="notes" placeholder="Internal notes (never shown to clients)" aria-label="Internal notes">${esc(it.notes)}</textarea>
    ${multi?`<p class="shared">Copy is shared by all ${ad.items.length} sizes</p>`:''}
  </div></article>`;
}
function thumbHTML(ad,i){
  const it=activeOf(ad),u=esc(safeUrl(it.url));
  const t=u?(it.kind==='video'?`<video src="${u}" muted preload="metadata"></video>`:`<img src="${u}" alt="" loading="lazy">`):'<span class="tmiss"></span>';
  return `<button type="button" class="st${S.sel.has(ad.key)?' selected':''}" data-ad="${esc(ad.key)}" draggable="true" aria-label="Preview ${esc(it.title||'ad '+(i+1))}"><span class="sti" style="aspect-ratio:${+it.w||1}/${+it.h||1}">${t}</span><span class="stt">${esc(it.title||'Ad '+(i+1))}</span><small>${ad.items.map(x=>esc(fmt(x.w,x.h))).join(' · ')}</small></button>`;
}
const pickState=ads=>{const n=ads.filter(a=>S.sel.has(a.key)).length;return n===0?'false':n===ads.length?'true':'mixed'};
function setHTML(u){
  const nA=u.ads.length,nG=u.ads.reduce((s,a)=>s+a.items.length,0),col=isCol(u.set),busy=S.analyzing&&S.analyzing.has(u.set.toLowerCase());
  return `<section class="set${col?' collapsed':''}" data-set="${esc(u.set)}" aria-label="Ad set ${esc(u.set)}">
  <header class="seth"><button class="pick setpick" type="button" data-sact="pickall" role="checkbox" aria-checked="${pickState(u.ads)}" aria-label="Select every ad in ${esc(u.set)}" title="Select every ad in this ad set">${CHECK}</button><span class="setk" draggable="true" title="Drag to reorder ad sets">${STACK}Ad set</span><input class="setn" value="${esc(u.set)}" aria-label="Ad set name" spellcheck="false" title="Click to rename">
  <span class="setc">${nA} ad${nA===1?'':'s'} · ${nG} graphic${nG===1?'':'s'}</span>${busy?'<span class="setbusy">Reading the graphics…</span>':''}<span class="setsp"></span>
  <button class="pill ghost xs" type="button" data-sact="collapse" aria-expanded="${!col}">${col?'Expand':'Collapse'}</button><button class="pill ghost xs" type="button" data-sact="ungroup" title="Keep the ads, remove the ad set">Ungroup</button></header>
  ${col?`<div class="setstrip">${u.ads.map(thumbHTML).join('')}</div>`:`<div class="setw">${u.ads.map(adCardHTML).join('')}</div>`}
  </section>`;
}
function looseHTML(ads){
  return `<section class="set loose" data-set="" aria-label="Ads not in an ad set">
  <header class="seth"><button class="pick setpick" type="button" data-sact="pickall" role="checkbox" aria-checked="${pickState(ads)}" aria-label="Select every ad not in an ad set">${CHECK}</button><span class="setn static">Not in an ad set</span><span class="setc">${ads.length} ad${ads.length===1?'':'s'}</span><span class="setsp"></span><span class="sethint">Tick ads, then <b>Move to ad set</b> · or drag them into a set</span></header>
  <div class="setw">${ads.map(adCardHTML).join('')}</div></section>`;
}
// the whole wall: ad sets first, then a tray for ads that aren't in one yet
function wallHTML(units){
  const sets=units.filter(u=>u.set),loose=units.filter(u=>!u.set).map(u=>u.ads[0]);
  if(!sets.length)return loose.map(adCardHTML).join('');
  return sets.map(setHTML).join('')+(loose.length?looseHTML(loose):'');
}

/* ---- wall interactions for sets, sizes ---- */
const unitsNow=()=>{const b=cur();return b?buildUnits(b.items.filter(passes)):[]};
const findAd=k=>{for(const u of unitsNow())for(const a of u.ads)if(a.key===k)return a;return null};
wall.addEventListener('click',e=>{
  const t=e.target.closest('.szt [data-sz]');if(!t)return;
  const card=t.closest('.card'),k=card.dataset.ad;S.tab[k]=t.dataset.sz;
  const ad=findAd(k);if(!ad)return;
  card.outerHTML=adCardHTML(ad);const n=wall.querySelector(`.card[data-ad="${CSS.escape(k)}"] .szt [aria-selected=true]`);if(n)n.focus();
});
wall.addEventListener('keydown',e=>{
  const t=e.target.closest('.szt [data-sz]');if(!t||!/Arrow(Left|Right)/.test(e.key))return;
  const bs=[...t.parentNode.children],i=bs.indexOf(t),n=bs[(i+(e.key==='ArrowRight'?1:bs.length-1))%bs.length];e.preventDefault();n.click();
});
wall.addEventListener('click',e=>{
  const st=e.target.closest('.st');if(st){if(S.sel.size||e.shiftKey||e.metaKey||e.ctrlKey){togglePick(st.dataset.ad,e);return}const i=shownAds().findIndex(a=>a.key===st.dataset.ad);if(i>=0)openLB(i);return}
  const btn=e.target.closest('[data-sact]');if(!btn)return;
  const sec=btn.closest('.set'),name=sec.dataset.set,b=cur();if(!b)return;
  if(btn.dataset.sact==='pickall'){const ks=[...sec.querySelectorAll('[data-ad]')].map(x=>x.dataset.ad);const all=ks.every(k=>S.sel.has(k));for(const k of ks)all?S.sel.delete(k):S.sel.add(k);syncSel();return}
  if(btn.dataset.sact==='collapse'){setCol(name,!isCol(name));renderWall(true);return}
  if(btn.dataset.sact==='ungroup'){snap(b,`Ungroup “${name}”`);for(const i of b.items)if(sameSet(i.set,name))i.set='';setCol(name,false);normalizeOrder(b);save(b,true);renderWall(true);toast(`Ungrouped “${name}”. The ads are kept.`,'undo')}
});
wall.addEventListener('input',e=>{
  const n=e.target.closest('.setn');if(!n)return;const sec=n.closest('.set'),b=cur(),v=n.value.replace(/\s+/g,' ').trim();if(!b||!v)return;
  for(const i of b.items)if(sameSet(i.set,sec.dataset.set))i.set=v;
  if(isCol(sec.dataset.set)){setCol(sec.dataset.set,false);setCol(v,true)}
  sec.dataset.set=v;save(b);clearTimeout(S.navT);S.navT=setTimeout(renderNav,300);
});
wall.addEventListener('focusout',e=>{const n=e.target.closest&&e.target.closest('input.setn');if(n&&!n.value.trim())n.value=n.closest('.set').dataset.set});
wall.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.classList.contains('setn')){e.preventDefault();e.target.blur()}});

/* ---------- selecting ads (Google Photos / Drive style) ---------- */
// Tick the box on a card (or Shift-click for a range, Ctrl/Cmd-click to add); once anything is selected,
// clicking a card selects it instead of opening it. A bar at the bottom holds the actions.
S.sel=new Set();let lastPick=null;
const orderKeys=()=>unitsNow().flatMap(u=>u.ads.map(a=>a.key));
function togglePick(k,e){
  if(e&&e.shiftKey&&lastPick&&lastPick!==k){const o=orderKeys(),i=o.indexOf(lastPick),j=o.indexOf(k);if(i>=0&&j>=0){for(const x of o.slice(Math.min(i,j),Math.max(i,j)+1))S.sel.add(x);syncSel();return}}
  S.sel.has(k)?S.sel.delete(k):S.sel.add(k);lastPick=k;syncSel();
}
function syncSel(){
  const b=cur();if(b){const keys=new Set(b.items.map(adKey));for(const k of [...S.sel])if(!keys.has(k))S.sel.delete(k)}
  for(const c of wall.querySelectorAll('[data-ad]')){const on=S.sel.has(c.dataset.ad);c.classList.toggle('selected',on);const p=c.querySelector('.pick');if(p)p.setAttribute('aria-checked',on)}
  for(const sec of wall.querySelectorAll('.set')){const ks=[...sec.querySelectorAll('[data-ad]')].map(x=>x.dataset.ad),n=ks.filter(k=>S.sel.has(k)).length;const p=sec.querySelector('.setpick');if(p)p.setAttribute('aria-checked',n===0?'false':n===ks.length?'true':'mixed')}
  const n=S.sel.size,bar=$('#selBar');document.body.classList.toggle('selecting',n>0&&S.view==='board');
  bar.hidden=!(n>0&&S.view==='board');
  if(n){
    $('#selN').textContent=n;$('#selW').textContent=n===1?'ad':'ads';
    const its=b?b.items.filter(i=>S.sel.has(adKey(i))):[];
    bar.querySelector('[data-sel=merge]').disabled=n<2;
    bar.querySelector('[data-sel=unset]').disabled=!its.some(i=>(i.set||'').trim());
    const all=orderKeys();bar.querySelector('[data-sel=all]').textContent=all.every(k=>S.sel.has(k))?'Select none':'Select all';
    const d=bar.querySelector('[data-sel=del]');if(!d.classList.contains('arm'))d.textContent='Delete';
  }
  if(S.view==='board'){const was=$('#boardNav').querySelector('.olmv')!==null;if(was!==(n>0))renderNav();else{const ad=$('#boardNav').querySelector('.oladd');if(ad)ad.textContent='+ New ad set'+(n?` from ${n} selected`:'')}}
}
function clearSel(){if(!S.sel.size)return;S.sel.clear();syncSel()}
// capture: in selection mode a click on a card's picture selects instead of previewing
wall.addEventListener('click',e=>{
  const p=e.target.closest('[data-act=pick]');
  if(p){e.stopPropagation();e.preventDefault();togglePick(p.closest('[data-ad]').dataset.ad,e);return}
  const m=e.target.closest('.card .media');
  if(m&&!e.target.closest('button')&&(S.sel.size||e.shiftKey||e.metaKey||e.ctrlKey)){e.stopPropagation();e.preventDefault();togglePick(m.closest('.card').dataset.ad,e)}
},true);

/* ---- undo / redo: every change to a board's ads is a step (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z) ---- */
const HIST=new Map();
const hist=id=>{let h=HIST.get(id);if(!h)HIST.set(id,h={past:[],future:[]});return h};
const stateOf=b=>({name:b.name,client:b.client,items:b.items.map(i=>({...i}))});
const mediaIn=st=>new Set(st.items.map(i=>i.media).filter(Boolean));
// media files are only deleted from storage once no undo step can bring them back
function gcMedia(b,dropped){
  const h=hist(b.id),keep=new Set(b.items.map(i=>i.media).filter(Boolean));
  for(const st of [...h.past,...h.future])for(const m of mediaIn(st))keep.add(m);
  for(const st of dropped)for(const m of mediaIn(st))if(!keep.has(m)){keep.add(m);api('/api/media/'+m,{method:'DELETE'}).catch(()=>{})}
}
function pushHist(b,st,label){const h=hist(b.id);st.label=label||'change';h.past.push(st);const drop=h.future.splice(0);if(h.past.length>60)drop.push(h.past.shift());if(drop.length)gcMedia(b,drop);renderUndo()}
function snap(b,label){pushHist(b,stateOf(b),label)}
function applyState(b,st){b.name=st.name;b.client=st.client;b.items=st.items.map(i=>({...i}));save(b,true);S.sel.clear();if(S.cur===b.id){renderBar();renderWall(true)}renderNav()}
function undo(){const b=cur();if(!b)return;const h=hist(b.id),st=h.past.pop();if(!st)return;const now=stateOf(b);now.label=st.label;h.future.push(now);applyState(b,st);renderUndo();toast(`Undid: ${st.label}`,'redo')}
function redo(){const b=cur();if(!b)return;const h=hist(b.id),st=h.future.pop();if(!st)return;const now=stateOf(b);now.label=st.label;h.past.push(now);applyState(b,st);renderUndo();toast(`Redid: ${st.label}`,'undo')}
function renderUndo(){const b=cur(),h=b?hist(b.id):{past:[],future:[]},u=$('#undoBtn'),r=$('#redoBtn');
  u.disabled=!h.past.length;r.disabled=!h.future.length;
  u.title=h.past.length?`Undo: ${h.past[h.past.length-1].label} (${/Mac/.test(navigator.platform)?'⌘':'Ctrl+'}Z)`:'Nothing to undo';
  r.title=h.future.length?`Redo: ${h.future[h.future.length-1].label} (${/Mac/.test(navigator.platform)?'⌘⇧':'Ctrl+Shift+'}Z)`:'Nothing to redo'}
$('#undoBtn').addEventListener('click',undo);$('#redoBtn').addEventListener('click',redo);
addEventListener('keydown',e=>{
  if(!(e.metaKey||e.ctrlKey)||S.view!=='board'||!$('#login').hidden||document.querySelector('dialog[open]')||!$('#present').hidden)return;
  if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))return; // text fields keep their own undo
  const k=e.key.toLowerCase();
  if(k==='z'&&!e.shiftKey){e.preventDefault();undo()}else if((k==='z'&&e.shiftKey)||k==='y'){e.preventDefault();redo()}
});
addEventListener('pagehide',()=>{for(const [id,h] of HIST){const b=S.boards.get(id);if(!b)continue;const keep=new Set(b.items.map(i=>i.media).filter(Boolean));
  for(const st of [...h.past,...h.future])for(const m of mediaIn(st))if(!keep.has(m)){keep.add(m);try{fetch('/api/media/'+m,{method:'DELETE',headers:{'x-crb':'1'},credentials:'same-origin',keepalive:true})}catch(x){}}}});
let toastExtra=null;
function toast(t,act,extra){
  const x=$('#toast'),u=$('#toastU'),xb=$('#toastX');$('#toastT').textContent=t;u.hidden=!act;u.textContent=act==='redo'?'Redo':'Undo';u.dataset.act=act||'';
  toastExtra=extra||null;xb.hidden=!extra;if(extra)xb.textContent=extra.label;x.hidden=false;
  clearTimeout(toast.t);toast.t=setTimeout(()=>{x.hidden=true},act?(extra?10000:7000):3500);
}
$('#toastX').addEventListener('click',()=>{$('#toast').hidden=true;const f=toastExtra;toastExtra=null;if(f)f.fn()});
$('#toastU').addEventListener('click',e=>{$('#toast').hidden=true;e.currentTarget.dataset.act==='redo'?redo():undo()});
const selItems=b=>b.items.filter(i=>S.sel.has(adKey(i)));
function moveAds(keys,name){
  const b=cur();if(!b)return;keys=new Set(keys);const mv=b.items.filter(i=>keys.has(adKey(i)));if(!mv.length)return;
  snap(b,name?`Move to “${name}”`:'Remove from ad set');const rest=b.items.filter(i=>!keys.has(adKey(i)));
  for(const i of mv)i.set=name;
  const last=rest.reduce((p,i,x)=>name&&sameSet(i.set,name)?x:p,-1);rest.splice(last>=0?last+1:rest.length,0,...mv);b.items=rest;
  if(name&&isCol(name))setCol(name,false);
  normalizeOrder(b);save(b,true);const n=keys.size;S.sel.clear();renderWall(true);
  toast(name?`Moved ${n} ad${n===1?'':'s'} to “${name}”`:`Took ${n} ad${n===1?'':'s'} out of the ad set`,'undo');
}
function newSetFrom(keys){
  const b=cur();if(!b||!keys.length)return;const name=nextSetName(b);moveAds(keys,name);
  const n=[...wall.querySelectorAll('.set')].find(s=>sameSet(s.dataset.set,name));
  if(n){const inp=n.querySelector('input.setn');n.scrollIntoView({block:'nearest',behavior:'smooth'});inp.focus();inp.select()}
  toast(`Made “${name}”. Type a name for it`,'undo');
}
function mergeAds(keys){
  const b=cur();if(!b)return;const order=orderKeys().filter(k=>keys.includes(k));if(order.length<2)return;
  snap(b,'Merge as sizes');const groups=order.map(k=>adItems(b,k)),tg=groups[0],all=groups.flat();
  const key=tg[0].ad||('a'+uid('').slice(-12)),c=mergeCopy(tg,groups.slice(1).flat());
  for(const i of all)Object.assign(i,c,{ad:key,set:tg[0].set||''});
  const rest=b.items.filter(i=>!all.includes(i)||tg.includes(i));const at=rest.indexOf(tg[tg.length-1]);
  rest.splice(at+1,0,...all.filter(i=>!tg.includes(i)));b.items=rest;normalizeOrder(b);save(b,true);S.sel.clear();renderWall(true);
  const dup=new Set(),seen=new Set();for(const i of all){const f=fmt(i.w,i.h);if(seen.has(f))dup.add(f);seen.add(f)}
  toast(`Merged into one ad with ${all.length} sizes${dup.size?` (two are ${[...dup].join(', ')})`:''}`,'undo');
}
function splitAd(k){const b=cur();if(!b)return;const its=adItems(b,k);if(its.length<2)return;snap(b,'Split sizes');for(const i of its)i.ad='';save(b,true);renderWall(true);toast(`Split into ${its.length} separate ads`,'undo')}
function deleteAds(keys){
  const b=cur();if(!b)return;keys=new Set(keys);const gone=b.items.filter(i=>keys.has(adKey(i)));if(!gone.length)return;
  snap(b,`Delete ${keys.size} ad${keys.size===1?'':'s'}`);b.items=b.items.filter(i=>!keys.has(adKey(i)));save(b,true);S.sel.clear();renderWall(true);renderBar();
  toast(`Deleted ${keys.size} ad${keys.size===1?'':'s'} (${gone.length} file${gone.length===1?'':'s'})`,'undo');
}

/* ---- the "Move to ad set" picker (Gmail labels / Drive move style: search, pick, or create) ---- */
const MENU=document.createElement('div');MENU.className='menu';MENU.setAttribute('role','menu');MENU.hidden=true;document.body.append(MENU);
let menuBtn=null,menuKeys=[];
function closeMenu(refocus=true){if(MENU.hidden)return;MENU.hidden=true;if(menuBtn){menuBtn.removeAttribute('aria-expanded');if(refocus&&document.contains(menuBtn))menuBtn.focus()}menuBtn=null}
function placeMenu(btn,up){
  const r=btn.getBoundingClientRect(),mw=MENU.offsetWidth,mh=MENU.offsetHeight;
  MENU.style.left=Math.max(8,Math.min(innerWidth-mw-8,r.right-mw))+'px';
  MENU.style.top=(up||r.bottom+6+mh>innerHeight-8?Math.max(8,r.top-6-mh):r.bottom+6)+'px';
}
function openPicker(btn,keys,up){
  const b=cur();if(!b||!keys.length)return;closeMenu(false);menuBtn=btn;menuKeys=keys;btn.setAttribute('aria-expanded','true');
  const its=b.items.filter(i=>keys.includes(adKey(i))),cur1=its.every(i=>sameSet(i.set,its[0].set))?(its[0].set||'').trim():null;
  const counts=new Map(buildUnits(b.items).filter(u=>u.set).map(u=>[u.set.toLowerCase(),u.ads.length]));
  MENU.innerHTML=`<div class="mh">Move ${keys.length} ad${keys.length===1?'':'s'} to</div><input class="msearch" placeholder="Find or create an ad set" aria-label="Find or create an ad set" autocomplete="off"><div class="mlist"></div>`;
  const list=MENU.querySelector('.mlist'),q=MENU.querySelector('.msearch');
  const draw=()=>{const t=q.value.trim(),tl=t.toLowerCase(),names=setNames(b).filter(n=>!tl||n.toLowerCase().includes(tl));
    list.innerHTML=names.map(n=>`<button type="button" role="menuitem" data-to="${esc(n)}"${cur1!==null&&sameSet(n,cur1)?' class="here"':''}>${STACK}<span>${esc(n)}</span><small>${counts.get(n.toLowerCase())||0} ad${(counts.get(n.toLowerCase())||0)===1?'':'s'}</small></button>`).join('')
      +(t&&!setNames(b).some(n=>sameSet(n,t))?`<button type="button" role="menuitem" class="mnew" data-new="${esc(t)}">+ Create “${esc(t)}”</button>`:'')
      +(!t?`<button type="button" role="menuitem" class="mnew" data-new="">+ New ad set</button>`:'')
      +(!tl&&cur1!==''?`<button type="button" role="menuitem" data-to="" class="mout">Not in an ad set</button>`:'');};
  draw();q.addEventListener('input',draw);
  q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const f=list.querySelector('button');if(f)f.click()}});
  MENU.hidden=false;placeMenu(btn,up);q.focus();
}
function openCardMenu(btn){
  const card=btn.closest('[data-ad]'),b=cur();if(!b||!card)return;const k=card.dataset.ad,its=adItems(b,k);
  closeMenu(false);menuBtn=btn;menuKeys=[k];btn.setAttribute('aria-expanded','true');
  MENU.innerHTML=`<button type="button" role="menuitem" data-cmd="select">${S.sel.has(k)?'Unselect':'Select'}</button>
    <button type="button" role="menuitem" data-cmd="move">Move to ad set…</button>
    <button type="button" role="menuitem" data-cmd="mergewith">Merge with other sizes…</button>
    ${its.length>1?`<button type="button" role="menuitem" data-cmd="split">Split ${its.length} sizes into separate ads</button><button type="button" role="menuitem" data-cmd="delsize" data-arg="${esc(card.dataset.id)}">Remove the ${esc(sizeLabel(its.find(i=>i.id===card.dataset.id)||its[0]))} size</button>`:''}
    <button type="button" role="menuitem" data-cmd="del" class="mdel">Delete ad${its.length>1?` (all ${its.length} sizes)`:''}</button>`;
  MENU.hidden=false;placeMenu(btn);MENU.querySelector('button').focus();
}
wall.addEventListener('click',e=>{const m=e.target.closest('[data-act=menu]');if(!m)return;e.stopPropagation();if(!MENU.hidden&&menuBtn===m){closeMenu();return}openCardMenu(m)});
document.addEventListener('mousedown',e=>{if(!MENU.hidden&&!MENU.contains(e.target)&&!e.target.closest('[data-act=menu],[data-sel=move]'))closeMenu(false)});
addEventListener('scroll',()=>{if(!MENU.hidden&&!MENU.contains(document.activeElement))closeMenu(false)},{passive:true});
MENU.addEventListener('keydown',e=>{
  const bs=[...MENU.querySelectorAll('button')],i=bs.indexOf(document.activeElement);
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeMenu()}
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const n=bs[(i+(e.key==='ArrowDown'?1:bs.length-1))%bs.length];if(n)n.focus()}
  else if(e.key==='Tab')closeMenu(false);
});
function mergeCopy(target,extra){const out={};for(const f of COPYF){const v=[...target,...extra].map(i=>i[f]).find(v=>v&&String(v).trim());out[f]=v||''}return out}
MENU.addEventListener('click',e=>{
  const btn=e.target.closest('button');if(!btn)return;const keys=menuKeys,anchor=menuBtn;
  if(btn.dataset.to!==undefined){closeMenu(false);moveAds(keys,btn.dataset.to);return}
  if(btn.dataset.new!==undefined){closeMenu(false);if(btn.dataset.new)moveAds(keys,btn.dataset.new);else newSetFrom(keys);return}
  const cmd=btn.dataset.cmd;if(!cmd)return;const k=keys[0];
  if(cmd==='move'){openPicker(anchor,keys);return}
  closeMenu(false);
  if(cmd==='select')togglePick(k);
  else if(cmd==='mergewith'){S.sel.add(k);lastPick=k;syncSel();toast('Now tick the other sizes of this ad, then choose Merge as sizes')}
  else if(cmd==='split')splitAd(k);
  else if(cmd==='del')deleteAds([k]);
  else if(cmd==='delsize'){const b=cur(),it=b&&b.items.find(i=>i.id===btn.dataset.arg);if(!it)return;snap(b,'Remove a size');b.items=b.items.filter(i=>i!==it);save(b,true);renderWall(true);renderBar();toast(`Removed the ${sizeLabel(it)} size`,'undo')}
});

/* ---- the selection bar ---- */
let delArm2=0;
$('#selBar').addEventListener('click',e=>{
  const btn=e.target.closest('[data-sel]');if(!btn)return;const keys=[...S.sel],a=btn.dataset.sel;
  if(a==='clear'){clearSel();return}
  if(a==='all'){const all=orderKeys();if(all.every(k=>S.sel.has(k)))S.sel.clear();else for(const k of all)S.sel.add(k);syncSel();return}
  if(a==='move'){if(!MENU.hidden&&menuBtn===btn){closeMenu();return}openPicker(btn,keys,true);return}
  if(a==='merge')mergeAds(keys);
  else if(a==='unset')moveAds(keys,'');
  else if(a==='del'){
    if(Date.now()-delArm2>3000){delArm2=Date.now();btn.classList.add('arm');btn.textContent=`Delete ${keys.length}? Click again`;setTimeout(()=>{btn.classList.remove('arm');btn.textContent='Delete'},3000);return}
    btn.classList.remove('arm');btn.textContent='Delete';deleteAds(keys);
  }
});
addEventListener('keydown',e=>{
  if(S.view!=='board'||!$('#login').hidden||document.querySelector('dialog[open]')||!$('#lb').hidden||!$('#present').hidden)return;
  if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))return;
  if(e.key==='Escape'&&MENU.hidden&&S.sel.size){clearSel()}
  else if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='a'){e.preventDefault();for(const k of orderKeys())S.sel.add(k);syncSel()}
});

/* ---- dragging: one ad, or every selected ad, onto a card, an ad set, or the sidebar ---- */
let drag=null;
function dragImage(e,n){const g=document.createElement('div');g.className='dragpill';g.textContent=`${n} ad${n===1?'':'s'}`;document.body.append(g);e.dataTransfer.setDragImage(g,20,20);setTimeout(()=>g.remove(),0)}
function startAdDrag(e,k){
  drag={type:'ads',keys:S.sel.has(k)?[...S.sel]:[k]};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','ads');
  if(drag.keys.length>1)dragImage(e,drag.keys.length);
  for(const c of wall.querySelectorAll('[data-ad]'))if(drag.keys.includes(c.dataset.ad))c.classList.add('dragging');
}
function endDrag(){drag=null;for(const c of document.querySelectorAll('.dragging,.over,.over-before,.over-after,.over-bundle'))c.classList.remove('dragging','over','over-before','over-after','over-bundle')}
wall.addEventListener('dragstart',e=>{
  const h=e.target.closest('.setk');if(h){const sec=h.closest('.set');drag={type:'set',name:sec.dataset.set};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','set');sec.classList.add('dragging');return}
  const c=e.target.closest('[data-ad]');if(c)startAdDrag(e,c.dataset.ad);
});
wall.addEventListener('dragend',endDrag);
const dropOn=e=>drag&&drag.type==='set'?e.target.closest('.set:not(.loose)'):(e.target.closest('.card')||e.target.closest('.set'));
const zoneOf=(e,t)=>{if(!t.classList.contains('card'))return 'into';const r=t.getBoundingClientRect(),f=(e.clientX-r.left)/r.width;return f<.22?'before':f>.78?'after':'bundle'};
wall.addEventListener('dragover',e=>{if(!drag)return;const t=dropOn(e);if(!t)return;if(drag.type==='ads'&&t.classList.contains('card')&&drag.keys.includes(t.dataset.ad))return;e.preventDefault();
  for(const o of document.querySelectorAll('.over,.over-before,.over-after,.over-bundle'))if(o!==t)o.classList.remove('over','over-before','over-after','over-bundle');
  if(drag.type==='set'){t.classList.add('over-before');return}
  const z=zoneOf(e,t);t.classList.toggle('over-bundle',z==='bundle');t.classList.toggle('over-before',z==='before');t.classList.toggle('over-after',z==='after');t.classList.toggle('over',z==='into')});
wall.addEventListener('drop',e=>{
  if(!drag)return;e.preventDefault();e.stopPropagation();const d=drag,t=dropOn(e),z=t?zoneOf(e,t):'';endDrag();const b=cur();if(!b||!t)return;
  if(d.type==='set'){reorderSet(d.name,t.dataset.set);return}
  const keys=new Set(d.keys);
  if(z==='bundle'){bundleOnto([...keys],t.dataset.ad);return}
  if(t.classList.contains('card')){
    if(keys.has(t.dataset.ad))return;
    const moving=b.items.filter(i=>keys.has(adKey(i))),rest=b.items.filter(i=>!keys.has(adKey(i)));snap(b,'Move ads');
    const idx=rest.map((i,k)=>adKey(i)===t.dataset.ad?k:-1).filter(k=>k>=0);if(!idx.length)return;
    const to=z==='after'?idx[idx.length-1]+1:idx[0],set=rest[idx[0]].set||'',moved=!sameSet(moving[0].set,set);
    for(const i of moving)i.set=set;rest.splice(to,0,...moving);b.items=rest;normalizeOrder(b);save(b,true);S.sel.clear();renderWall(true);
    if(moved)toast(set?`Moved ${keys.size} ad${keys.size===1?'':'s'} to “${set}”`:`Took ${keys.size} ad${keys.size===1?'':'s'} out of the ad set`,'undo');
  }else moveAds([...keys],t.dataset.set);
});
// Dropping ads on another ad bundles them: they join its ad set, or the two start a new ad set together.
function bundleOnto(keys,target){
  const b=cur();if(!b||keys.includes(target))return;const tg=adItems(b,target);if(!tg.length)return;
  const set=(tg[0].set||'').trim();
  snap(b,set?`Add to “${set}”`:'Bundle into a new ad set');
  const name=set||nextSetName(b),mv=b.items.filter(i=>keys.includes(adKey(i)));
  for(const i of [...tg,...mv])i.set=name;
  const rest=b.items.filter(i=>!mv.includes(i));rest.splice(rest.indexOf(tg[tg.length-1])+1,0,...mv);b.items=rest;
  if(isCol(name))setCol(name,false);normalizeOrder(b);save(b,true);S.sel.clear();renderWall(true);
  const fm=new Set(tg.map(i=>fmt(i.w,i.h))),canMerge=mv.every(i=>!fm.has(fmt(i.w,i.h)));
  const n=keys.length;
  toast(set?`Added ${n} ad${n===1?'':'s'} to “${set}”`:`Bundled into a new ad set, “${name}”`,'undo',canMerge?{label:'Make them one ad (sizes)',fn:()=>{const b2=cur();if(!b2)return;mergeAds([target,...keys]);
    if(!set){const its=b2.items.filter(i=>sameSet(i.set,name));if(buildUnits(its).length===1){for(const i of its)i.set='';normalizeOrder(b2);save(b2,true);renderWall(true);renderNav()}}}}:null);
  if(!set){const sec=[...wall.querySelectorAll('.set')].find(x=>sameSet(x.dataset.set,name));if(sec){const inp=sec.querySelector('input.setn');sec.scrollIntoView({block:'nearest',behavior:'smooth'});inp.focus();inp.select()}}
}
function reorderSet(name,before){
  const b=cur();if(!b||sameSet(name,before))return;snap(b,`Reorder “${name}”`);
  const mv=b.items.filter(i=>sameSet(i.set,name)),rest=b.items.filter(i=>!sameSet(i.set,name));
  const at=rest.findIndex(i=>sameSet(i.set,before));rest.splice(at<0?rest.length:at,0,...mv);b.items=rest;normalizeOrder(b);save(b,true);renderWall(true);toast(`Moved “${name}”`,'undo');
}
/* sidebar outline: jump to a set, drop ads on it, drag to reorder, "Move here" */
const bnav=$('#boardNav');
bnav.addEventListener('click',e=>{
  const mv=e.target.closest('[data-mv]');if(mv){moveAds([...S.sel],mv.dataset.mv);return}
  if(e.target.closest('[data-newset]')){if(S.sel.size)newSetFrom([...S.sel]);else{const b=cur();if(!b)return;toast('Tick the ads that belong in the new ad set, then choose Move to ad set → New ad set')}return}
  const g=e.target.closest('[data-go]');if(!g)return;
  const sec=[...wall.querySelectorAll('.set')].find(s=>sameSet(s.dataset.set,g.dataset.go));if(sec){sec.scrollIntoView({behavior:'smooth',block:'start'});sec.classList.add('flash');setTimeout(()=>sec.classList.remove('flash'),1200)}
});
bnav.addEventListener('dragstart',e=>{const o=e.target.closest('.ol[draggable=true]');if(!o)return;drag={type:'set',name:o.dataset.set};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','set');o.classList.add('dragging')});
bnav.addEventListener('dragend',endDrag);
bnav.addEventListener('dragover',e=>{if(!drag)return;const o=e.target.closest('.ol');if(!o||(drag.type==='set'&&o.classList.contains('loose')))return;e.preventDefault();for(const x of document.querySelectorAll('.over,.over-before'))if(x!==o)x.classList.remove('over','over-before');o.classList.add(drag.type==='set'?'over-before':'over')});
bnav.addEventListener('dragleave',e=>{const o=e.target.closest('.ol');if(o&&!o.contains(e.relatedTarget))o.classList.remove('over','over-before')});
bnav.addEventListener('drop',e=>{if(!drag)return;const o=e.target.closest('.ol');if(!o)return;e.preventDefault();const d=drag;endDrag();if(d.type==='set')reorderSet(d.name,o.dataset.set);else moveAds(d.keys,o.dataset.set)});

/* ---------- automatic grouping ---------- */
// 1) File and folder names: size words and dimensions are stripped, so "Radon_1x1" and "Radon_1080x1440" are one ad.
// 2) Content: the text on each graphic is read (OCR) and its colors compared, to pair sizes whose names don't match
//    and to name ads after their headline when the file names are just numbers.
const SIZE_WORDS=/\b(square|sq|portrait|vertical|vert|landscape|horizontal|horiz|wide|tall|story|stories|reel|reels|feed|feeds|post|posts|fb|ig|insta|instagram|facebook|meta|tiktok|pinterest|linkedin|size|sizes|copy|final|export|exported|hd|hq|web|resized|crop|cropped)\b/g;
const KNOWN_R=new Set(['1x1','4x5','5x4','9x16','16x9','2x3','3x2','3x4','4x3','1.91x1','191x100','1x2','2x1']);
function keyOf(s){
  let t=String(s||'').replace(/\(\d+\)/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2');
  t=t.replace(/(\d+(?:\.\d+)?)\s*[x×X:]\s*(\d+(?:\.\d+)?)/g,(m,a,c)=>(+a>=200&&+c>=200)||KNOWN_R.has(`${+a}x${+c}`)?' ':m);
  t=t.replace(/(\d+(?:\.\d+)?)\s*[x×X:]\s*(\d+(?:\.\d+)?)/g,' $1 $2 ').replace(/([a-zA-Z])(\d)/g,'$1 $2').replace(/(\d)([a-zA-Z])/g,'$1 $2').toLowerCase();
  t=t.replace(/[^a-z0-9.]+/g,' ').replace(SIZE_WORDS,' ').replace(/\b\d{3,4}\s*p\b/g,' ').replace(/\s+/g,' ').trim();
  return t.replace(/^\.+|\.+$/g,'').trim();
}
const GENERIC=/^(img|image|dsc|dscf|pxl|photo|screenshot|screen shot|untitled|ad|ads|creative|design|graphic|artboard|frame|slide|asset|file|layer|group|copy of)?\s*[\d .]*$/;
const VARIANT=/\s+(\d+|[a-z]|v ?\d+|ad|ads|version|var|variant|variation|option|opt|concept|creative|img|image|graphic|design)$/;
function setHintOf(k){let t=k,p;do{p=t;t=t.replace(VARIANT,'')}while(t!==p);return GENERIC.test(t)||t.length<3?'':t}
const pretty=s=>{const t=String(s||'').replace(/[_]+/g,' ').replace(/\s+/g,' ').trim();return t&&t===t.toLowerCase()?t.replace(/\b\w/g,c=>c.toUpperCase()):t};
function nameInfo(it){
  const segs=String(it._path||'').split('/').filter(Boolean);segs.pop();
  const folders=segs.map(s=>({raw:s,k:keyOf(s)})).filter(f=>f.k&&!GENERIC.test(f.k));
  let ak=keyOf((it.file||'').replace(/\.[^.]+$/,''));
  if(!ak&&folders.length)ak=folders.pop().k; // a folder per ad, with files named by size
  const fh=folders.length?folders[folders.length-1]:null;
  const raw=String(it.file||'').replace(/\.[^.]+$/,'').replace(/[_-]+/g,' '),hint=setHintOf(ak);
  const at=hint?raw.toLowerCase().indexOf(hint):-1,orig=at>=0?raw.slice(at,at+hint.length):'';
  return {ak,generic:!ak||GENERIC.test(ak),sh:fh?pretty(fh.raw):orig&&orig!==orig.toLowerCase()?orig.trim():pretty(hint)};
}
const isGenericTitle=t=>{const k=keyOf(t);return !k||GENERIC.test(k)};
const mostCommon=a=>{const m=new Map();let best='',n=0;for(const x of a)if(x){const c=(m.get(x.toLowerCase())||0)+1;m.set(x.toLowerCase(),c);if(c>n){n=c;best=x}}return best};

// Groups `batch` (items not in an ad set) into ads and ad sets. Returns the ad sets it made.
function groupBatch(b,batch){
  if(!batch.length)return [];
  const info=new Map(batch.map(i=>[i,nameInfo(i)]));
  const ads=buildUnits(batch).flatMap(u=>u.ads).map(a=>({items:[...a.items],fmts:new Set(a.items.map(i=>fmt(i.w,i.h))),ak:info.get(a.items[0]).ak}));
  // pass 1: same name once size words are removed → sizes of one ad (never two files of the same size)
  const byKey=new Map(),merged=[];
  for(const a of ads){
    if(!a.ak){merged.push(a);continue}
    const list=byKey.get(a.ak)||[];byKey.set(a.ak,list);
    const t=list.find(x=>[...a.fmts].every(f=>!x.fmts.has(f)));
    if(t){t.items.push(...a.items);for(const f of a.fmts)t.fmts.add(f)}else{list.push(a);merged.push(a)}
  }
  // ad sets: folder or file-name prefixes when they differ, otherwise the whole upload is one ad set
  const hints=merged.map(a=>mostCommon(a.items.map(i=>info.get(i).sh)));
  const distinct=[...new Set(hints.filter(Boolean).map(h=>h.toLowerCase()))];
  const existing=setNames(b);
  const groups=new Map();
  const nameFor=h=>existing.find(s=>sameSet(s,h))||h;
  if(distinct.length>=2)merged.forEach((a,i)=>{const h=hints[i]?nameFor(hints[i]):'';const g=groups.get(h.toLowerCase())||{name:h,ads:[]};g.ads.push(a);groups.set(h.toLowerCase(),g)});
  else groups.set('*',{name:distinct.length?nameFor(mostCommon(hints)):'',ads:merged});
  const made=[];
  for(const g of groups.values()){
    let name=g.name;
    const joins=name&&existing.some(s=>sameSet(s,name));
    if(g.ads.length<2&&!joins)name='';
    else if(!name)name=(!setNames(b).length&&b.name&&!/^untitled/i.test(b.name)&&!made.length)?b.name:nextSetName(b);
    g.ads.forEach((a,n)=>{
      const key=a.items.length>1?(a.items.find(i=>i.ad)||{}).ad||('a'+uid('').slice(-12)):'';
      a.items.sort((x,y)=>ratioRank(x)-ratioRank(y));
      const c=mergeCopy(a.items.filter(i=>!isGenericTitle(i.title)),a.items);
      if(isGenericTitle(c.title)){c.title=name?'Ad '+(n+1):(a.items[0].title||'');for(const i of a.items)i._autoTitle=true}
      else c.title=pretty(c.title.replace(/(\d+(?:\.\d+)?)\s*[x×X:]\s*(\d+(?:\.\d+)?)/g,(m,p,q)=>(+p>=200&&+q>=200)||KNOWN_R.has(`${+p}x${+q}`)?'':m).replace(SIZE_WORDS,'').replace(/\s+/g,' ').trim())||c.title;
      for(const i of a.items){Object.assign(i,c);i.set=name;if(key)i.ad=key}
    });
    if(name)made.push(name);
  }
  // keep the upload together where its first file was, ordered by ad set then ad
  const first=b.items.findIndex(i=>batch.includes(i));
  const rest=b.items.filter(i=>!batch.includes(i));
  const ordered=[...groups.values()].flatMap(g=>g.ads.flatMap(a=>a.items));
  rest.splice(Math.max(0,Math.min(first,rest.length)),0,...ordered);b.items=rest;normalizeOrder(b);
  return made;
}

/* reading the graphics (OCR + colors), loaded on demand */
const TESS={url:'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js',sri:'sha384-2BQ3U3OdKOb0Uczxqr41I9UvZkzr4V9Hv8uSzMMZAlmhsFClvdZX5wi5fDCzG+tM'};
let tessP=null;
function ocrWorker(){
  if(!tessP)tessP=new Promise((res,rej)=>{if(window.Tesseract)return res(window.Tesseract);const s=document.createElement('script');s.src=TESS.url;s.integrity=TESS.sri;s.crossOrigin='anonymous';s.onload=()=>window.Tesseract?res(window.Tesseract):rej(new Error('lib'));s.onerror=()=>rej(new Error('lib'));document.head.append(s)})
    .then(T=>T.createWorker('eng',1,{logger:()=>{}})).catch(e=>{tessP=null;throw e});
  return tessP;
}
const STOP=new Set('the and for you your with our are this that from will can get now off all not but has have was were its into more than out own new use how why who what when where any per via'.split(' '));
const sigCache=new Map();
async function signature(it){
  const u=safeUrl(it.url);if(!u||it.kind==='video')return null;
  if(sigCache.has(it.id+u))return sigCache.get(it.id+u);
  const img=await loadImg(u).catch(()=>null);if(!img)return null;
  const w=img.naturalWidth||1,h=img.naturalHeight||1;
  const sm=document.createElement('canvas');sm.width=sm.height=32;const sx=sm.getContext('2d',{willReadFrequently:true});sx.drawImage(img,0,0,32,32);
  const px=sx.getImageData(0,0,32,32).data,hist=new Float32Array(64);
  for(let i=0;i<px.length;i+=4)hist[(px[i]>>6)*16+(px[i+1]>>6)*4+(px[i+2]>>6)]+=1/1024;
  const sig={hist,words:new Set(),head:'',hw:new Set()};
  try{
    const wk=await ocrWorker();const s=Math.min(1,1400/Math.max(w,h));
    const c=document.createElement('canvas');c.width=Math.round(w*s);c.height=Math.round(h*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    const {data}=await wk.recognize(c,{},{text:true,blocks:true});
    for(const m of String(data.text||'').toLowerCase().match(/[a-z]{3,}/g)||[])if(!STOP.has(m))sig.words.add(m);
    const lines=[];
    for(const bl of data.blocks||[])for(const p of bl.paragraphs||[])for(const l of p.lines||[]){
      const t=String(l.text||'').replace(/[^A-Za-z0-9'’&%$!?.,:\- ]+/g,' ').replace(/\s+/g,' ').trim();
      const n=(t.match(/[A-Za-z]{2,}/g)||[]).length;
      if(n&&l.confidence>=72)lines.push({t,n,h:l.bbox.y1-l.bbox.y0,p});
    }
    if(lines.length){
      const H=Math.max(...lines.map(l=>l.h));const top=lines.findIndex(l=>l.h===H);
      const parts=[lines[top]];for(let j=top+1;j<lines.length&&lines[j].p===lines[top].p&&lines[j].h>=H*.72&&parts.length<3;j++)parts.push(lines[j]);
      let head=parts.map(l=>l.t).join(' ').replace(/[\s.,:\-]+$/,'').trim();
      const nw=(head.match(/[A-Za-z]{2,}/g)||[]).length;
      if(nw>=2&&nw<=14&&head.length<=90){if(head===head.toUpperCase())head=head.toLowerCase().replace(/(^|[\s'’-])([a-z])/g,(m,a,c)=>a+c.toUpperCase());sig.head=head;sig.hw=new Set((head.toLowerCase().match(/[a-z]{3,}/g)||[]).filter(x=>!STOP.has(x)))}
    }
  }catch(e){sig.ocrFailed=true}
  sigCache.set(it.id+u,sig);return sig;
}
const jac=(A,B)=>{if(!A.size||!B.size)return 0;let n=0;for(const x of A)if(B.has(x))n++;return n/(A.size+B.size-n)};
const histSim=(a,c)=>{let s=0;for(let i=0;i<64;i++)s+=Math.min(a[i],c[i]);return s};
// Words every graphic shares (the brand name, "radon", the CTA) say nothing about which ad it is,
// so words are weighted by how rare they are across the graphics being compared.
function idfOf(sigs){const df=new Map(),n=sigs.length;for(const s of sigs)for(const w of s.words)df.set(w,(df.get(w)||0)+1);
  return w=>{const d=df.get(w)||1;return n<3?(d>1?.35:1):Math.max(.04,Math.log((n+1)/(d+.5))/Math.log(n+1))}}
function wjac(A,B,idf){let i=0,u=0;const all=new Set([...A,...B]);for(const w of all){const x=idf(w);u+=x;if(A.has(w)&&B.has(w))i+=x}return u?i/u:0}
const richText=s=>s&&s.words.size>=4;
// >0: confident these are sizes of the same ad · 0: can't tell · <0: confident they are different ads/products
function contentScore(a,c,idf){
  const h=histSim(a.hist,c.hist);
  if(richText(a)&&richText(c)){
    const hj=a.hw.size>=2&&c.hw.size>=2?jac(a.hw,c.hw):null,wj=wjac(a.words,c.words,idf);
    if((hj!==null&&hj<.34&&wj<.4)||(hj===null&&wj<.18))return -1;
    if(hj!==null&&hj<.5)return 0;
    const s=hj===null?wj:.6*hj+.4*wj;return s>=.45&&h>=.35?s:0;
  }
  if(!richText(a)&&!richText(c)){if(h<.45)return -1;return h>=.93?h*.9:0}
  return h<.3?-1:0;
}
S.analyzing=new Set();
async function readAll(b,items,label){
  const imgs=items.filter(i=>i.kind!=='video'&&safeUrl(i.url)),sig=new Map();let k=0;
  for(const it of imgs){k++;if(S.cur===b.id)say(`${label} ${k} of ${imgs.length}…`);try{const s=await signature(it);if(s)sig.set(it.id,s)}catch(e){}}
  if(S.cur===b.id&&note.textContent.startsWith(label))say('');
  return sig;
}
// Splits sizes that don't belong to their ad (a different product or message), keeping the best-matching group together.
function verifyAds(b,ads,sig,idf){
  let split=0;
  for(const a of ads){
    if(a.items.length<2)continue;
    const its=a.items.filter(i=>sig.has(i.id));if(its.length<2)continue;
    const sc=(x,y)=>contentScore(sig.get(x.id),sig.get(y.id),idf);
    // anchor = the size that agrees with the most others
    const anchor=its.map(x=>[x,its.reduce((n,y)=>n+(x!==y&&sc(x,y)>=0?1:0),0)]).sort((p,q)=>q[1]-p[1])[0][0];
    for(const it of its){
      if(it===anchor||sc(it,anchor)>=0)continue;
      it.ad='';const h=sig.get(it.id).head;if(h)it.title=h;it._split=true;split++;
    }
  }
  return split;
}
async function analyzeContent(b,batchIds,sets,opts={}){
  const pick=()=>b.items.filter(i=>batchIds.has(i.id));
  if(!pick().some(i=>i.kind!=='video'&&safeUrl(i.url)))return {split:0,paired:0};
  for(const s of sets)S.analyzing.add(s.toLowerCase());renderWall();
  const sig=await readAll(b,pick(),opts.label||'Reading graphic');
  for(const s of sets)S.analyzing.delete(s.toLowerCase());
  if(!S.boards.has(b.id))return {split:0,paired:0};
  const idf=idfOf([...sig.values()]),pre=stateOf(b);
  let changed=false,paired=0;
  // 1) sizes paired by file name, but showing a different product or message, are pulled apart
  const split=verifyAds(b,buildUnits(pick()).flatMap(u=>u.ads),sig,idf);if(split)changed=true;
  // 2) pair single-size ads (same ad set, different sizes) whose text or colors match; never across a "different" verdict
  const singles=()=>buildUnits(pick()).flatMap(u=>u.ads).filter(a=>a.items.length===1&&sig.has(a.items[0].id));
  for(let guard=0;guard<200;guard++){
    const ads=buildUnits(pick()).flatMap(u=>u.ads),one=singles();let best=null;
    for(const a of one)for(const c of ads){
      if(a===c||!sameSet(a.items[0].set,c.items[0].set))continue;
      const fa=fmt(a.items[0].w,a.items[0].h);if(c.items.some(i=>fmt(i.w,i.h)===fa))continue;
      const cs=c.items.map(i=>sig.get(i.id)).filter(Boolean);if(!cs.length)continue;
      const s=Math.min(...cs.map(x=>contentScore(sig.get(a.items[0].id),x,idf)));
      if(s>0&&(!best||s>best.s))best={s,a,c};
    }
    if(!best)break;
    const tg=best.c.items,mv=best.a.items[0],key=tg[0].ad||('a'+uid('').slice(-12)),keep=mv._split?{}:mergeCopy(tg.filter(i=>!i._autoTitle),[...tg,mv]);
    if(mv._split){for(const f of COPYF)mv[f]=tg[0][f];}
    for(const i of [...tg,mv])Object.assign(i,keep,{ad:key});
    const rest=b.items.filter(i=>i!==mv);rest.splice(rest.indexOf(tg[tg.length-1])+1,0,mv);b.items=rest;changed=true;paired++;
  }
  // 3) name ads after their headline when the file names didn't say anything
  for(const a of buildUnits(pick()).flatMap(u=>u.ads)){
    if(!a.items.every(i=>i._autoTitle||i._split||isGenericTitle(i.title)))continue;
    const head=a.items.map(i=>sig.get(i.id)).filter(s=>s&&s.head).map(s=>s.head).sort((x,y)=>y.length-x.length)[0];
    if(head){for(const i of a.items){i.title=head;delete i._autoTitle}changed=true}
  }
  // a separated graphic still carries the copy of the ad it was wrongly grouped with (that ad keeps it), so clear it
  for(const a of buildUnits(pick()).flatMap(u=>u.ads))if(a.items.length===1&&a.items[0]._split){const i=a.items[0];i.headline='';i.primary='';i.cta=''}
  for(const i of pick())delete i._split;
  // an ad set left with one ad isn't a bundle (only for sets this upload made)
  if(!opts.keepSets)for(const u of buildUnits(pick()))if(u.set&&u.ads.length<2&&!b.items.some(i=>sameSet(i.set,u.set)&&!batchIds.has(i.id))){for(const a of u.ads)for(const i of a.items)i.set='';changed=true}
  if(changed){pushHist(b,pre,opts.label==='Checking graphic'?'Check sizes':'Match sizes from content');normalizeOrder(b);save(b,true)}
  renderWall();renderBar();
  return {split,paired};
}
async function autoGroup(b,batch){
  snap(b,'Auto-group');const made=groupBatch(b,batch);save(b,true);renderWall(true);
  const ads=buildUnits(batch).flatMap(u=>u.ads).length;
  say(made.length?`Bundled ${batch.length} graphic${batch.length===1?'':'s'} into ${made.length===1?'the ad set “'+made[0]+'”':made.length+' ad sets'} · ${ads} ad${ads===1?'':'s'}.`:ads<batch.length?`Matched sizes into ${ads} ad${ads===1?'':'s'}.`:'');
  return analyzeContent(b,new Set(batch.map(i=>i.id)),made);
}
// Auto-group: bundles anything not in an ad set, then re-checks every multi-size ad on the board
$('#groupBtn').addEventListener('click',async e=>{
  const b=cur();if(!b)return;const btn=e.currentTarget;btn.disabled=true;
  try{
    const batch=b.items.filter(i=>!(i.set||'').trim());
    let r={split:0,paired:0};
    if(batch.length>1)r=await autoGroup(b,batch);
    const multi=new Set(buildUnits(b.items).flatMap(u=>u.ads).filter(a=>a.items.length>1).flatMap(a=>a.items.map(i=>i.id)));
    const rest=new Set([...multi].filter(id=>!batch.some(i=>i.id===id)));
    if(rest.size){
      // compare against every graphic on the board so shared brand words are discounted properly
      const all=new Set(b.items.map(i=>i.id));
      const r2=await analyzeContent(b,all,[],{keepSets:true,label:'Checking graphic'});r.split+=r2.split;r.paired+=r2.paired;
    }
    const msg=[r.split&&`Separated ${r.split} graphic${r.split===1?'':'s'} that showed a different product or message from the ad ${r.split===1?'it was':'they were'} grouped with.`,r.paired&&`Matched ${r.paired} size${r.paired===1?'':'s'} to ${r.paired===1?'its':'their'} ad.`].filter(Boolean);
    say(msg.length?msg.join(' '):batch.length>1?'Grouped. Every ad’s sizes match.':'Checked every ad: all sizes match.');setTimeout(()=>say(''),8000);
  }finally{btn.disabled=false;renderBar()}
});
