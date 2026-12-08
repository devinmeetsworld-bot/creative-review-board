/* ---------- home, brands and navigation ---------- */
// Routes: #/ = all boards (grouped by brand) · #/brand/<name> = one brand · #<boardId> = a board
S.view='home';S.brand='';S.q='';
const BRAND_HUES=[248,286,326,200,160,24,210,340];
const brandHue=n=>{let h=0;for(const c of String(n||''))h=(h*31+c.charCodeAt(0))>>>0;return BRAND_HUES[h%BRAND_HUES.length]};
const brandDot=n=>`<span class="bdot" style="--h:${brandHue(n)}" aria-hidden="true">${esc((String(n||'?').trim()[0]||'?').toUpperCase())}</span>`;
const brandHref=n=>'#/brand/'+encodeURIComponent(n||'');
function go(h){if(location.hash!==h)history.pushState(null,'',h);route()}
function route(){
  let h=location.hash.slice(1);try{h=decodeURIComponent(h)}catch(e){}
  closeSide();
  const was=S.view+'|'+S.cur+'|'+S.brand;
  if(h.startsWith('/brand/')){S.view='brand';S.brand=canonClient(h.slice(7))}
  else if(h&&h!=='/'&&S.boards.has(h)){if(S.cur!==h){S.cur=h;S.sel.clear();S.filter='all'}S.view='board'}
  else S.view='home';
  if(S.view!=='board'){S.sel.clear();$('#toast').hidden=true}
  showView();renderBar();if(S.view==='board')renderWall(true);
  if(was!==S.view+'|'+S.cur+'|'+S.brand)scrollTo(0,0);
}
function showView(){
  const board=S.view==='board'&&!!cur();
  $('#boardView').hidden=!board;$('#homeView').hidden=board;
  document.body.classList.toggle('on-board',board);
  if(!board)renderHome();
  renderCrumbs();syncSel();
  const b=cur();document.title=board?`${b.name||'Untitled board'} · Review Board`:S.view==='brand'?`${S.brand||'No brand'} · Review Board`:'Review Board';
}
function renderCrumbs(){
  const b=cur(),sep='<span class="csep" aria-hidden="true">/</span>',home=`<a href="#/">All boards</a>`;
  let h;
  if(S.view==='board'&&b){const c=canonClient(b.client);h=`${home}${sep}<a href="${brandHref(c)}">${esc(c||'No brand')}</a>${sep}<span aria-current="page">${esc(b.name||'Untitled board')}</span>`}
  else if(S.view==='brand')h=`${home}${sep}<span aria-current="page">${esc(S.brand||'No brand')}</span>`;
  else h='<span aria-current="page">All boards</span>';
  $('#crumbs').innerHTML=h;
}
const boardsOf=name=>[...S.boards.values()].filter(b=>sameSet(canonClient(b.client),name)).sort((a,c)=>(c.updated||c.created||0)-(a.updated||a.created||0));
function boardStats(b){const us=buildUnits(b.items);return {sets:us.filter(u=>u.set).length,ads:us.reduce((n,u)=>n+u.ads.length,0)}}
function renderNav(){
  const bs=[...S.boards.values()],cl=clientList(),none=bs.filter(b=>!(b.client||'').trim()).length;
  const b=S.view==='board'?cur():null,activeBrand=S.view==='brand'?S.brand:b?canonClient(b.client):null;
  $('#nAll').textContent=bs.length||'';
  document.querySelector('.sn[data-nav=home]').classList.toggle('on',S.view==='home');
  const pend=name=>bs.filter(x=>sameSet(canonClient(x.client),name)).reduce((n,x)=>n+suggFor(x.id).length,0);
  const row=(name,label,n)=>{const p=pend(name);return `<a class="sn br${activeBrand!==null&&sameSet(activeBrand,name)?' on':''}" href="${brandHref(name)}">${brandDot(label)}<span>${esc(label)}</span>${p?`<i class="pdot" title="${p} suggested edit${p===1?'':'s'} to review"></i>`:''}<small>${n}</small></a>`};
  $('#brandNav').innerHTML=cl.map(c=>row(c.name,c.name,c.n)).join('')+(none?row('','No brand',none):'')+(!cl.length&&!none?'<p class="snote">Brands show up here once boards have a client.</p>':'');
  const bn=$('#boardNav');
  if(!b){bn.hidden=true;bn.innerHTML='';return}
  const us=buildUnits(b.items),sets=us.filter(u=>u.set),loose=us.filter(u=>!u.set).length,sel=S.sel.size;
  const mv=k=>sel?`<button type="button" class="olmv" data-mv="${esc(k)}" title="Move the selected ads here">Move here</button>`:'';
  bn.hidden=false;
  bn.innerHTML=`<div class="shd">On this board</div><div class="outline" id="outline">
    ${sets.map(u=>`<div class="ol" data-set="${esc(u.set)}" draggable="true" title="Drag to reorder ad sets"><button type="button" class="olb" data-go="${esc(u.set)}"><span class="grip" aria-hidden="true"></span><span class="oln">${esc(u.set)}</span><small>${u.ads.length}</small></button>${mv(u.set)}</div>`).join('')}
    ${loose||sel?`<div class="ol loose" data-set=""><button type="button" class="olb" data-go=""><span class="grip none" aria-hidden="true"></span><span class="oln">Not in an ad set</span><small>${loose}</small></button>${mv('')}</div>`:''}
    <button type="button" class="oladd" data-newset>+ New ad set${sel?` from ${sel} selected`:''}</button></div>`;
}
function boardCard(b){
  const th=buildUnits(b.items).flatMap(u=>u.ads.map(a=>a.items[0])).filter(i=>{const u=safeUrl(i.url);return u&&!u.startsWith('blob:')}).slice(0,4);
  const st=boardStats(b),n=suggFor(b.id).length,when=b.updated||b.created;
  const meta=[st.sets&&`${st.sets} ad set${st.sets===1?'':'s'}`,`${st.ads} ad${st.ads===1?'':'s'}`,when&&ago(when)].filter(Boolean).join(' · ');
  return `<a class="bc" href="#${esc(b.id)}"><div class="bct m${th.length}">${th.map(i=>i.kind==='video'?`<video src="${esc(i.url)}" muted preload="metadata"></video>`:`<img src="${esc(i.url)}" alt="" loading="lazy" decoding="async">`).join('')||'<span class="bce">No creative yet</span>'}</div>
  <div class="bcb"><b>${esc(b.name||'Untitled board')}</b><span>${esc(meta)}</span>${n?`<em>${n} edit${n===1?'':'s'} to review</em>`:''}</div></a>`;
}
const newCard=brand=>`<button type="button" class="bc add" data-newboard="${esc(brand||'')}"><span>+</span>New board${brand?` for ${esc(brand)}`:''}</button>`;
function renderHome(){
  const box=$('#homeView');
  if(!S.loaded){box.innerHTML='<div class="hh"><h1>Loading your boards…</h1></div>';return}
  if(S.view==='brand'){
    const list=boardsOf(S.brand),ads=list.reduce((n,b)=>n+boardStats(b).ads,0);
    box.innerHTML=`<div class="hh">${brandDot(S.brand||'No brand')}
      ${S.brand?`<input class="brandn" id="brandName" value="${esc(S.brand)}" aria-label="Brand name (rename)" spellcheck="false" title="Click to rename this brand on all its boards">`:'<h1>No brand</h1>'}
      <p>${list.length} board${list.length===1?'':'s'} · ${ads} ad${ads===1?'':'s'}</p></div>
      <div class="bgrid">${list.map(boardCard).join('')}${newCard(S.brand)}</div>`;
    return;
  }
  const all=[...S.boards.values()];
  if(!document.getElementById('hq')){
    box.innerHTML=`<div class="hh"><h1>All boards</h1><p id="hSub"></p>
      <label class="hsearch"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="hq" type="search" placeholder="Search boards, brands and ad sets" aria-label="Search boards" autocomplete="off"></label></div>
      <div id="hGroups"></div>`;
    $('#hq').value=S.q;
  }
  $('#hSub').textContent=all.length?`${all.length} board${all.length===1?'':'s'} across ${clientList().length||1} brand${clientList().length===1?'':'s'}`:'';
  const q=S.q.trim().toLowerCase();
  const hit=b=>!q||[b.name,b.client,...setNames(b)].some(x=>String(x||'').toLowerCase().includes(q));
  const names=[...clientList().map(c=>c.name),...(all.some(b=>!(b.client||'').trim())?['']:[])];
  const groups=names.map(n=>[n,boardsOf(n).filter(hit)]).filter(([,l])=>l.length);
  $('#hGroups').innerHTML=!all.length?`<div class="empty"><h2>Make your first board</h2><p>One board per campaign or review round. Pick the brand it belongs to and drop in the creative.</p>${newCard('').replace('class="bc add"','class="pill dark"')}</div>`
    :!groups.length?`<p class="hnone">No boards match “${esc(S.q)}”.</p>`
    :groups.map(([n,l])=>`<section class="bgrp"><div class="bgh"><a href="${brandHref(n)}">${brandDot(n||'No brand')}<h2>${esc(n||'No brand')}</h2></a><small>${l.length} board${l.length===1?'':'s'}</small><a class="ball" href="${brandHref(n)}">View brand →</a></div>
      <div class="bgrid">${l.map(boardCard).join('')}${q?'':newCard(n)}</div></section>`).join('');
}
$('#homeView').addEventListener('input',e=>{if(e.target.id==='hq'){S.q=e.target.value;renderHome()}});
$('#homeView').addEventListener('click',e=>{const n=e.target.closest('[data-newboard]');if(!n)return;$('#nbName').value='';$('#nbClient').value=n.dataset.newboard;dB.showModal();$('#nbName').focus()});
$('#homeView').addEventListener('keydown',e=>{if(e.target.id==='brandName'&&e.key==='Enter'){e.preventDefault();e.target.blur()}else if(e.target.id==='brandName'&&e.key==='Escape'){e.target.value=S.brand;e.target.blur()}});
$('#homeView').addEventListener('change',e=>{
  if(e.target.id!=='brandName')return;const v=e.target.value.replace(/\s+/g,' ').trim(),old=S.brand;
  if(!v||v===old){e.target.value=old;return}
  const to=canonClient(v);for(const b of boardsOf(old)){b.client=to;save(b,true)}
  history.replaceState(null,'',brandHref(to));S.brand=to;renderNav();renderCrumbs();say(`Renamed the brand to “${to}” on every board.`);setTimeout(()=>say(''),4000);
});
/* mobile drawer */
function closeSide(){$('#side').classList.remove('open');$('#scrim').hidden=true;$('#menuBtn').setAttribute('aria-expanded','false')}
$('#menuBtn').addEventListener('click',()=>{const o=$('#side').classList.toggle('open');$('#scrim').hidden=!o;$('#menuBtn').setAttribute('aria-expanded',String(o))});
$('#scrim').addEventListener('click',closeSide);
$('#side').addEventListener('click',e=>{if(e.target.closest('a[href]'))closeSide()});
