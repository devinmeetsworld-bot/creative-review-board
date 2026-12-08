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
  return units;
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
function adCardHTML(ad){
  const it=activeOf(ad),multi=ad.items.length>1;
  const nS=ad.items.reduce((s,x)=>s+suggFor(S.cur,x.id).length,0);
  const m=it.url?mediaTag(it,'edit')+(multi&&!it.uploading&&!it.failed&&!it.tooBig?'':badge(it)):`<div class="miss"><div>Drop the file to restore it<b>${esc(it.file||it.title)}</b></div></div>`;
  return `<article class="card${multi?' multi':''}" data-id="${esc(it.id)}" data-ad="${esc(ad.key)}">
  <div class="media${it.url?' zoomable':''}" draggable="true" style="aspect-ratio:${+it.w||1}/${+it.h||1}"${it.url?` tabindex="0" role="button" aria-label="Preview ${esc(it.title||it.file||'asset')}"`:''}>${m}${it.url?'<span class="zoom" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>Preview</span>':''}<button class="x" type="button" data-act="del">${multi?'Remove this size':'Remove'}</button><button class="more" type="button" data-act="menu" aria-haspopup="menu" aria-label="Ad set and size options">•••</button></div>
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
  return `<button type="button" class="st" data-ad="${esc(ad.key)}" aria-label="Preview ${esc(it.title||'ad '+(i+1))}"><span class="sti" style="aspect-ratio:${+it.w||1}/${+it.h||1}">${t}</span><span class="stt">${esc(it.title||'Ad '+(i+1))}</span><small>${ad.items.map(x=>esc(fmt(x.w,x.h))).join(' · ')}</small></button>`;
}
function setHTML(u){
  const nA=u.ads.length,nG=u.ads.reduce((s,a)=>s+a.items.length,0),col=isCol(u.set),busy=S.analyzing&&S.analyzing.has(u.set.toLowerCase());
  return `<section class="set${col?' collapsed':''}" data-set="${esc(u.set)}" aria-label="Ad set ${esc(u.set)}">
  <header class="seth"><span class="setk">${STACK}Ad set</span><input class="setn" value="${esc(u.set)}" aria-label="Ad set name" spellcheck="false" size="${Math.max(6,Math.min(40,u.set.length+1))}">
  <span class="setc">${nA} ad${nA===1?'':'s'} · ${nG} graphic${nG===1?'':'s'}</span>${busy?'<span class="setbusy">Reading the graphics…</span>':''}<span class="setsp"></span>
  <button class="pill ghost xs" type="button" data-sact="collapse" aria-expanded="${!col}">${col?'Expand':'Collapse'}</button><button class="pill ghost xs" type="button" data-sact="ungroup">Ungroup</button></header>
  ${col?`<div class="setstrip">${u.ads.map(thumbHTML).join('')}</div>`:`<div class="setw">${u.ads.map(adCardHTML).join('')}</div>`}
  </section>`;
}

/* ---- wall interactions for sets, sizes and the ad menu ---- */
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
  const st=e.target.closest('.st');if(st){const i=shownAds().findIndex(a=>a.key===st.dataset.ad);if(i>=0)openLB(i);return}
  const btn=e.target.closest('[data-sact]');if(!btn)return;
  const sec=btn.closest('.set'),name=sec.dataset.set,b=cur();if(!b)return;
  if(btn.dataset.sact==='collapse'){setCol(name,!isCol(name));renderWall(true);return}
  if(btn.dataset.sact==='ungroup'){for(const i of b.items)if(sameSet(i.set,name))i.set='';setCol(name,false);save(b,true);renderWall(true);say(`Ungrouped “${name}”. Each ad keeps its sizes. Use Auto-group or the ••• menu on an ad to bundle again.`);setTimeout(()=>say(''),6000)}
});
wall.addEventListener('input',e=>{
  const n=e.target.closest('.setn');if(!n)return;const sec=n.closest('.set'),b=cur(),v=n.value.replace(/\s+/g,' ').trim();if(!b||!v)return;
  n.size=Math.max(6,Math.min(40,n.value.length+1));
  for(const i of b.items)if(sameSet(i.set,sec.dataset.set))i.set=v;
  if(isCol(sec.dataset.set)){setCol(sec.dataset.set,false);setCol(v,true)}
  sec.dataset.set=v;save(b);
});
wall.addEventListener('focusout',e=>{const n=e.target.closest&&e.target.closest('.setn');if(n&&!n.value.trim())n.value=n.closest('.set').dataset.set});
wall.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.classList.contains('setn')){e.preventDefault();e.target.blur()}});

/* ad menu */
const MENU=document.createElement('div');MENU.className='menu';MENU.setAttribute('role','menu');MENU.hidden=true;document.body.append(MENU);
let menuAd=null,menuBtn=null;
function closeMenu(refocus=true){if(MENU.hidden)return;MENU.hidden=true;menuAd=null;if(menuBtn){menuBtn.removeAttribute('aria-expanded');if(refocus&&document.contains(menuBtn))menuBtn.focus()}menuBtn=null}
function openMenu(btn){
  const b=cur(),card=btn.closest('.card');if(!b||!card)return;
  const k=card.dataset.ad,its=adItems(b,k);if(!its.length)return;
  const set=(its[0].set||'').trim(),units=buildUnits(b.items);
  const label=a=>{const f=a.items[0];return `${esc(f.title||f.file||'Untitled')} <small>${a.items.map(x=>esc(fmt(x.w,x.h))).join(' · ')}</small>`};
  const others=units.filter(u=>sameSet(u.set,set)).flatMap(u=>u.ads).filter(a=>a.key!==k);
  const rows=[];
  rows.push('<div class="mh">Ad set</div>');
  for(const s of setNames(b))if(!sameSet(s,set))rows.push(`<button type="button" role="menuitem" data-cmd="move" data-arg="${esc(s)}">Move to “${esc(s)}”</button>`);
  rows.push(`<button type="button" role="menuitem" data-cmd="newset">${set?'Move to a new ad set':'Start a new ad set with this ad'}</button>`);
  if(set)rows.push(`<button type="button" role="menuitem" data-cmd="unset">Take out of “${esc(set)}”</button>`);
  rows.push(`<div class="mh">Sizes</div>`);
  if(others.length)for(const a of others.slice(0,12))rows.push(`<button type="button" role="menuitem" data-cmd="combine" data-arg="${esc(a.key)}">Add as a size of ${label(a)}</button>`);
  else rows.push('<div class="mnote">No other ads here to combine with.</div>');
  if(its.length>1)rows.push(`<button type="button" role="menuitem" data-cmd="split">Split the ${its.length} sizes into separate ads</button>`);
  closeMenu(false);MENU.innerHTML=rows.join('');menuAd=k;menuBtn=btn;btn.setAttribute('aria-expanded','true');MENU.hidden=false;
  const r=btn.getBoundingClientRect(),mw=MENU.offsetWidth,mh=MENU.offsetHeight;
  MENU.style.left=Math.max(8,Math.min(innerWidth-mw-8,r.right-mw))+'px';
  MENU.style.top=(r.bottom+6+mh>innerHeight-8?Math.max(8,r.top-6-mh):r.bottom+6)+'px';
  const f=MENU.querySelector('button');if(f)f.focus();
}
wall.addEventListener('click',e=>{const m=e.target.closest('[data-act=menu]');if(!m)return;e.stopPropagation();if(!MENU.hidden&&menuBtn===m){closeMenu();return}openMenu(m)});
document.addEventListener('mousedown',e=>{if(!MENU.hidden&&!MENU.contains(e.target)&&!e.target.closest('[data-act=menu]'))closeMenu(false)});
addEventListener('scroll',()=>closeMenu(false),{passive:true});
MENU.addEventListener('keydown',e=>{
  const bs=[...MENU.querySelectorAll('button')],i=bs.indexOf(document.activeElement);
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeMenu()}
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const n=bs[(i+(e.key==='ArrowDown'?1:bs.length-1))%bs.length];if(n)n.focus()}
  else if(e.key==='Tab')closeMenu();
});
function mergeCopy(target,extra){const out={};for(const f of COPYF){const v=[...target,...extra].map(i=>i[f]).find(v=>v&&String(v).trim());out[f]=v||''}return out}
MENU.addEventListener('click',e=>{
  const btn=e.target.closest('button[data-cmd]');if(!btn)return;
  const b=cur(),k=menuAd;closeMenu(false);if(!b||!k)return;
  const its=adItems(b,k),cmd=btn.dataset.cmd,arg=btn.dataset.arg;if(!its.length)return;
  const rest=b.items.filter(i=>!its.includes(i));
  let focusSet='';
  if(cmd==='move'||cmd==='newset'){
    const name=cmd==='move'?arg:nextSetName(b);for(const i of its)i.set=name;b.items=[...rest,...its];focusSet=cmd==='newset'?name:'';
    if(isCol(name))setCol(name,false);
  }else if(cmd==='unset'){
    const old=its[0].set;for(const i of its)i.set='';
    const last=rest.reduce((p,i,x)=>sameSet(i.set,old)?x:p,-1);rest.splice(last+1,0,...its);b.items=rest;
  }else if(cmd==='combine'){
    const tg=adItems(b,arg);if(!tg.length)return;
    const key=tg[0].ad||('a'+uid('').slice(-12));const c=mergeCopy(tg,its);
    for(const i of [...tg,...its])Object.assign(i,c,{ad:key,set:tg[0].set||''});
    const all=[...tg,...its].sort((x,y)=>ratioRank(x)-ratioRank(y));const r2=rest.filter(i=>!tg.includes(i));
    const at=rest.indexOf(tg[0]);r2.splice(Math.max(0,at),0,...all);b.items=r2;S.tab[key]=its[0].id;
  }else if(cmd==='split'){for(const i of its)i.ad=''}
  normalizeOrder(b);save(b,true);renderWall(true);
  if(focusSet){const n=[...wall.querySelectorAll('.set')].find(s=>sameSet(s.dataset.set,focusSet));if(n){const inp=n.querySelector('.setn');n.scrollIntoView({block:'nearest',behavior:'smooth'});inp.focus();inp.select()}}
});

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
  return {ak,generic:!ak||GENERIC.test(ak),sh:fh?pretty(fh.raw):pretty(setHintOf(ak))};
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
function contentScore(a,c){
  if(a.words.size>=4&&c.words.size>=4){
    const hj=a.hw.size&&c.hw.size?jac(a.hw,c.hw):null,wj=jac(a.words,c.words);
    if(hj!==null&&hj<.5)return 0;
    const s=hj===null?wj:.6*hj+.4*wj;return s>=.45?s:0;
  }
  if(a.words.size<4&&c.words.size<4){const h=histSim(a.hist,c.hist);return h>=.93?h*.9:0}
  return 0;
}
S.analyzing=new Set();
async function analyzeContent(b,batchIds,sets){
  const pick=()=>b.items.filter(i=>batchIds.has(i.id));
  const imgs=pick().filter(i=>i.kind!=='video'&&safeUrl(i.url));if(!imgs.length)return;
  for(const s of sets)S.analyzing.add(s.toLowerCase());renderWall();
  const sig=new Map();let k=0;
  for(const it of imgs){k++;if(S.cur===b.id)say(`Reading graphic ${k} of ${imgs.length} to match sizes and name the ads…`);try{const s=await signature(it);if(s)sig.set(it.id,s)}catch(e){}}
  if(S.cur===b.id&&/^Reading graphic/.test(note.textContent))say('');
  for(const s of sets)S.analyzing.delete(s.toLowerCase());
  if(!S.boards.has(b.id)){return}
  let changed=false;
  // pair single-size ads (same ad set, different sizes) whose text or colors match
  const singles=()=>buildUnits(pick()).flatMap(u=>u.ads).filter(a=>a.items.length===1&&sig.has(a.items[0].id));
  for(let guard=0;guard<200;guard++){
    const ads=buildUnits(pick()).flatMap(u=>u.ads),one=singles();let best=null;
    for(const a of one)for(const c of ads){
      if(a===c||!sameSet(a.items[0].set,c.items[0].set))continue;
      const fa=fmt(a.items[0].w,a.items[0].h);if(c.items.some(i=>fmt(i.w,i.h)===fa))continue;
      const cs=c.items.map(i=>sig.get(i.id)).filter(Boolean);if(!cs.length)continue;
      const s=Math.min(...cs.map(x=>contentScore(sig.get(a.items[0].id),x)));
      if(s>0&&(!best||s>best.s))best={s,a,c};
    }
    if(!best)break;
    const tg=best.c.items,mv=best.a.items[0],key=tg[0].ad||('a'+uid('').slice(-12)),cp=mergeCopy(tg.filter(i=>!i._autoTitle),[...tg,mv]);
    for(const i of [...tg,mv])Object.assign(i,cp,{ad:key});
    const rest=b.items.filter(i=>i!==mv);rest.splice(rest.indexOf(tg[tg.length-1])+1,0,mv);b.items=rest;changed=true;
  }
  // name ads after their headline when the file names didn't say anything
  for(const a of buildUnits(pick()).flatMap(u=>u.ads)){
    if(!a.items.every(i=>i._autoTitle||isGenericTitle(i.title)))continue;
    const head=a.items.map(i=>sig.get(i.id)).filter(s=>s&&s.head).map(s=>s.head).sort((x,y)=>y.length-x.length)[0];
    if(head){for(const i of a.items){i.title=head;delete i._autoTitle}changed=true}
  }
  // an ad set left with one ad isn't a bundle
  for(const u of buildUnits(pick()))if(u.set&&u.ads.length<2&&!b.items.some(i=>sameSet(i.set,u.set)&&!batchIds.has(i.id))){for(const a of u.ads)for(const i of a.items)i.set='';changed=true}
  if(changed){normalizeOrder(b);save(b,true)}
  renderWall();
}
async function autoGroup(b,batch,quiet){
  const made=groupBatch(b,batch);save(b,true);renderWall(true);
  const ads=buildUnits(batch).flatMap(u=>u.ads).length;
  if(!quiet||made.length)say(made.length?`Bundled ${batch.length} graphic${batch.length===1?'':'s'} into ${made.length===1?'the ad set “'+made[0]+'”':made.length+' ad sets'} · ${ads} ad${ads===1?'':'s'}. Rename it, or use ••• on an ad to move it.`:ads<batch.length?`Matched sizes into ${ads} ad${ads===1?'':'s'}.`:'Nothing to bundle yet: these look like one ad.');
  await analyzeContent(b,new Set(batch.map(i=>i.id)),made);
}
$('#groupBtn').addEventListener('click',async e=>{
  const b=cur();if(!b)return;const batch=b.items.filter(i=>!(i.set||'').trim());
  if(batch.length<2){say('Every graphic is already in an ad set. Use Ungroup on a set to regroup it.');return}
  const btn=e.currentTarget;btn.disabled=true;try{await autoGroup(b,batch)}finally{btn.disabled=false;renderBar()}
});
