{
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const MAX=25*1024*1024;
const TYPES=['image/jpeg','image/png','image/gif','image/webp','image/avif','video/mp4','video/webm','video/quicktime'];
const FMTS=[[1,'1:1'],[.8,'4:5'],[.5625,'9:16'],[16/9,'16:9'],[1.91,'1.91:1'],[2/3,'2:3'],[4/3,'4:3'],[.75,'3:4']];
const fmt=(w,h)=>{const r=(w||1)/(h||1);let b=FMTS[0];for(const f of FMTS)if(Math.abs(Math.log(r/f[0]))<Math.abs(Math.log(r/b[0])))b=f;return Math.abs(Math.log(r/b[0]))<.04?b[1]:`${w}×${h}`};
const S={boards:new Map(),cur:null,deferred:false,lastKey:'',loaded:false};
const dirty=new Set(),timers={},writing={},again={};
const wall=$('#wall'),note=$('#note');
const say=t=>{note.textContent=t;note.hidden=!t};
const cur=()=>S.boards.get(S.cur);
const safeUrl=u=>typeof u==='string'&&(/^\/m\/[a-f0-9]{32}\.[a-z0-9]{2,5}$/.test(u)||u.startsWith('blob:'))?u:'';

/* ---------- api ---------- */
function showLogin(msg){$('#login').hidden=false;$('#loginErr').textContent=msg||'';setTimeout(()=>$('#pw').focus(),0)}
async function api(path,opt={}){
  const headers={'x-crb':'1',...(opt.json!==undefined?{'content-type':'application/json'}:{})};
  let r;
  try{r=await fetch(path,{method:opt.method||'GET',headers,body:opt.json!==undefined?JSON.stringify(opt.json):undefined,credentials:'same-origin'})}
  catch(e){throw{code:'network'}}
  let d={};try{d=await r.json()}catch(e){}
  if(r.status===401){if(d.error==='not_configured')showLogin('The ADMIN_PASSWORD secret isn’t set on this Worker yet.');else if(path!=='/api/login')showLogin();throw{code:d.error||'unauthorized'}}
  if(!r.ok)throw{code:d.error||'http_'+r.status};
  return d;
}
function upload(file,onp){return new Promise((res,rej)=>{
  const x=new XMLHttpRequest();x.open('POST','/api/upload');x.setRequestHeader('x-crb','1');x.setRequestHeader('content-type',file.type);
  x.upload.onprogress=e=>{if(e.lengthComputable)onp(e.loaded/e.total)};
  x.onload=()=>{let d={};try{d=JSON.parse(x.responseText)}catch(e){}
    if(x.status===401){showLogin();rej({code:'unauthorized'})}else if(x.status>=200&&x.status<300)res(d);else rej({code:d.error||'http_'+x.status})};
  x.onerror=()=>rej({code:'network'});x.send(file);
})}

/* ---------- saving ---------- */
const serial=b=>({name:b.name,client:b.client,created:b.created,items:b.items.filter(i=>!i.localOnly||i.restoring).map(i=>({id:i.id,media:i.restoring?'':i.media,kind:i.kind,w:i.w,h:i.h,file:i.file,title:i.title,platform:i.platform,headline:i.headline,primary:i.primary,cta:i.cta,notes:i.notes,set:i.set||'',ad:i.ad||''}))});
function save(b,now){if(!b)return;dirty.add(b.id);clearTimeout(timers[b.id]);timers[b.id]=setTimeout(()=>flush(b.id),now?0:650)}
async function flush(id,retry){
  if(writing[id]){again[id]=true;return}
  const b=S.boards.get(id);if(!b){dirty.delete(id);return}
  writing[id]=true;
  try{const r=await api('/api/boards/'+id,{method:'PUT',json:serial(b)});if(r.share&&b.share!==r.share){b.share=r.share;renderLink()}if(/couldn’t save/.test(note.textContent))say('')}
  catch(e){
    if(e.code==='network'&&!retry){writing[id]=false;setTimeout(()=>flush(id,true),1200);return}
    if(e.code!=='unauthorized')say('Couldn’t save the latest change. It will retry on your next edit.');
  }
  writing[id]=false;
  if(again[id]){again[id]=false;flush(id)}else dirty.delete(id);
}
addEventListener('beforeunload',e=>{if(dirty.size||document.querySelector('.prog')){e.preventDefault();e.returnValue=''}});

/* ---------- boards ---------- */
function createBoard(name,client){
  const b={id:uid('b'),share:'',name:name||'Untitled board',client:client||'',created:Date.now(),updated:Date.now(),items:[]};
  S.boards.set(b.id,b);select(b.id);save(b,true);return b;
}
function select(id){
  S.cur=id;
  if(id&&location.hash!=='#'+id)history.replaceState(null,'','#'+id);
  renderBar();renderWall(true);
}
const sorted=()=>[...S.boards.values()].sort((a,b)=>b.created-a.created);
function renderLink(){
  const b=cur(),row=$('#linkRow');
  if(!b||!b.share){row.hidden=true;return}
  const u=location.origin+'/s/'+b.share;row.hidden=false;$('#linkTxt').textContent=u;$('#openLink').href=u;
}
function renderBar(){
  const bs=sorted();
  const groups=new Map();
  for(const b of bs){const c=canonClient(b.client||'')||'';if(!groups.has(c))groups.set(c,[]);groups.get(c).push(b)}
  const keys=[...groups.keys()].sort((a,c)=>!a?1:!c?-1:a.localeCompare(c,undefined,{sensitivity:'base'}));
  const opt=b=>{const n=suggFor(b.id).length;return `<option value="${esc(b.id)}"${b.id===S.cur?' selected':''}>${esc(b.name||'Untitled board')}${n?` · ${n} edit${n===1?'':'s'} to review`:''}</option>`};
  $('#boardSel').innerHTML=bs.length?keys.map(k=>`<optgroup label="${esc(k||'No client')}">${groups.get(k).map(opt).join('')}</optgroup>`).join(''):'<option>No boards yet</option>';
  const b=cur();
  if(document.activeElement!==$('#bClient'))$('#bClient').value=b?b.client:'';
  if(document.activeElement!==$('#bName')){$('#bName').value=b?b.name:'';fitTitle()}
  const missing=b?b.items.filter(i=>!i.url).length:0,vids=b?b.items.filter(i=>i.url&&i.kind==='video').length:0;
  const nSets=b?setNames(b).length:0;
  $('#count').textContent=b?(b.items.length?`${nSets?`${nSets} ad set${nSets===1?'':'s'} · `:''}${b.items.length} asset${b.items.length===1?'':'s'}${vids?` · ${vids} video${vids===1?'':'s'}`:''}${missing?` · ${missing} waiting for a file`:''}`:'Drop in graphics and reels to start this board.'):'Create a board to start presenting your creative.';
  renderChips(b);
  const pend=b?suggFor(b.id).length:0,sb=$('#suggBar');sb.hidden=!pend;
  sb.innerHTML=pend?`<span class="dot" aria-hidden="true"></span>${pend} suggested copy edit${pend===1?'':'s'} waiting for your review <b>Review</b>`:'';
  $('#copyText').disabled=!b||!b.items.length;$('#groupBtn').disabled=!b||b.items.filter(i=>!(i.set||'').trim()).length<2;$('#delBoard').disabled=!b;$('#presentBtn').disabled=$('#exportBtn').disabled=!b||!b.items.some(i=>safeUrl(i.url)&&!i.uploading);
  renderLink();
}

function fitTitle(){const t=$('#bName');t.style.height='auto';t.style.height=t.scrollHeight+'px'}
$('#bName').addEventListener('input',fitTitle);
$('#bName').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur()}});
addEventListener('resize',()=>fitTitle());document.fonts&&document.fonts.ready.then(fitTitle);
/* ---------- wall ---------- */
function mediaTag(it,mode){
  const u=esc(safeUrl(it.url));if(!u)return '';
  if(it.kind==='video')return mode==='present'?`<video src="${u}" muted loop playsinline autoplay preload="auto"></video>`:`<video src="${u}" muted loop playsinline preload="metadata"></video>`;
  return `<img src="${u}" alt="${esc(it.title)}" loading="lazy" decoding="async">`;
}
function badge(it){
  if(it.tooBig)return `<span class="badge warn">Over 25 MB · this session only</span>`;
  if(it.failed)return `<span class="badge warn">${esc(it.failed)}</span>`;
  if(it.uploading)return `<span class="badge">Uploading…</span><div class="prog"><i style="width:${Math.round((it.pct||0)*100)}%"></i></div>`;
  return `<span class="badge">${fmt(it.w,it.h)}${it.kind==='video'?' · Video':''}</span>`;
}
function emptyHTML(){
  return `<div class="empty"><div class="pins"><span style="width:54px;height:96px"></span><span style="width:76px;height:76px"></span><span style="width:68px;height:85px"></span><span style="width:120px;height:68px"></span></div>
  <h2>${S.loaded?'Your wall is ready':'Loading your boards…'}</h2>
  <p>Drag in a whole folder’s worth of graphics and reels at once. They line up side by side at their real sizes, with a copy card under each.</p>
  <label class="pill dark">Add graphics &amp; reels<input type="file" id="fileIn2" multiple accept="${TYPES.join(',')}" hidden></label></div>`;
}
/* format filter chips */
const passes=i=>S.filter==='all'||(S.filter==='video'?i.kind==='video':S.filter==='missing'?!i.url:(i.url&&fmt(i.w,i.h)===S.filter));
S.filter='all';
function renderChips(b){
  const box=$('#chips'),groups=new Map();let vids=0,miss=0;
  if(b)for(const i of b.items){if(!i.url){miss++;continue}const f=fmt(i.w,i.h);if(FMTS.some(x=>x[1]===f))groups.set(f,(groups.get(f)||0)+1);if(i.kind==='video')vids++}
  const list=[['all','All',b?b.items.length:0],...[...groups].sort((a,c)=>c[1]-a[1]).map(([f,n])=>[f,f,n])];
  if(vids&&vids<(b?b.items.length:0))list.push(['video','Video',vids]);
  if(miss)list.push(['missing','Needs a file',miss]);
  if(!list.some(c=>c[0]===S.filter))S.filter='all';
  box.innerHTML=b&&b.items.length>1?list.map(([k,l,n])=>`<button class="chip" type="button" data-k="${esc(k)}" aria-pressed="${S.filter===k}">${esc(l)} <small>${n}</small></button>`).join(''):'';
}
$('#chips').addEventListener('click',e=>{const c=e.target.closest('.chip');if(!c)return;S.filter=c.dataset.k;renderBar();renderWall(true)});
function renderWall(force){
  if(!force&&wall.contains(document.activeElement)&&/INPUT|TEXTAREA/.test(document.activeElement.tagName)){S.deferred=true;return}
  S.deferred=false;
  const b=cur();
  const key=JSON.stringify([S.cur,S.loaded,S.filter,[...S.analyzing].join(),suggFor(S.cur).map(x=>x.id).join(),b&&b.items.map(i=>[i.id,i.url,i.uploading,i.failed,i.title,i.platform,i.headline,i.primary,i.cta,i.notes,i.set,i.ad])]);
  if(!force&&key===S.lastKey){renderBar();return}
  S.lastKey=key;
  wall.innerHTML=b&&b.items.length?buildUnits(b.items.filter(passes)).map(u=>u.set?setHTML(u):adCardHTML(u.ads[0])).join(''):emptyHTML();
  const f2=$('#fileIn2');if(f2)f2.addEventListener('change',e=>{addFiles(e.target.files);e.target.value=''});
  renderBar();
}
function updateProgress(it){const c=wall.querySelector(`.card[data-id="${CSS.escape(it.id)}"] .prog i`);if(c)c.style.width=Math.round((it.pct||0)*100)+'%'}
const itemOf=el=>{const c=el.closest('.card'),b=cur();return c&&b?b.items.find(i=>i.id===c.dataset.id):null};
wall.addEventListener('input',e=>{const f=e.target.dataset.f,it=itemOf(e.target);if(!f||!it)return;for(const s of siblings(cur(),it))s[f]=e.target.value;save(cur())});
wall.addEventListener('focusout',()=>setTimeout(()=>{if(S.deferred&&!wall.contains(document.activeElement))renderWall()},0));
wall.addEventListener('click',async e=>{
  const x=e.target.closest('[data-act=del]');if(!x)return;
  if(!x.classList.contains('arm')){x.classList.add('arm');x.textContent='Confirm remove';setTimeout(()=>{x.classList.remove('arm');x.textContent='Remove'},3000);return}
  const b=cur(),it=itemOf(x);if(!b||!it)return;
  b.items=b.items.filter(i=>i!==it);save(b,true);renderWall(true);
  if(it.media)try{await api('/api/media/'+it.media,{method:'DELETE'})}catch(err){}
});
function previewFrom(el){const m=el.closest('.media.zoomable');if(!m)return false;const it=itemOf(m);if(!it||!it.url||it.uploading)return false;const i=shownAds().findIndex(a=>a.items.includes(it));if(i<0)return false;S.tab[adKey(it)]=it.id;openLB(i);return true}
wall.addEventListener('click',e=>{if(e.target.closest('[data-act]'))return;previewFrom(e.target)});
wall.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('zoomable')){e.preventDefault();previewFrom(e.target)}});
wall.addEventListener('mouseover',e=>{const v=e.target.closest('.media')?.querySelector('video');if(v&&v.paused)v.play().catch(()=>{})});
wall.addEventListener('mouseout',e=>{const m=e.target.closest('.media');if(m&&!m.contains(e.relatedTarget)){const v=m.querySelector('video');if(v)v.pause()}});
let dragAd=null;
const dropTarget=e=>e.target.closest('.card')||e.target.closest('.set');
wall.addEventListener('dragstart',e=>{const c=e.target.closest('.card');if(!c)return;dragAd=c.dataset.ad;c.classList.add('dragging');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',dragAd)});
wall.addEventListener('dragend',()=>{dragAd=null;for(const c of wall.querySelectorAll('.dragging,.over'))c.classList.remove('dragging','over')});
wall.addEventListener('dragover',e=>{if(!dragAd)return;const t=dropTarget(e);if(!t)return;e.preventDefault();for(const o of wall.querySelectorAll('.over'))if(o!==t)o.classList.remove('over');t.classList.add('over')});
wall.addEventListener('drop',e=>{
  if(!dragAd)return;e.preventDefault();e.stopPropagation();
  const b=cur(),t=dropTarget(e);if(!b||!t)return;
  const moving=b.items.filter(i=>adKey(i)===dragAd);if(!moving.length)return;
  const rest=b.items.filter(i=>!moving.includes(i));let to,set;
  if(t.classList.contains('card')){
    if(t.dataset.ad===dragAd)return;
    const idx=rest.map((i,k)=>adKey(i)===t.dataset.ad?k:-1).filter(k=>k>=0);if(!idx.length)return;
    const r=t.getBoundingClientRect();to=e.clientX>r.left+r.width/2?idx[idx.length-1]+1:idx[0];set=rest[idx[0]].set||'';
  }else{
    const idx=rest.map((i,k)=>sameSet(i.set,t.dataset.set)?k:-1).filter(k=>k>=0);to=idx.length?idx[idx.length-1]+1:rest.length;set=t.dataset.set;
  }
  const moved=!sameSet(moving[0].set,set);
  for(const i of moving)i.set=set;rest.splice(to,0,...moving);b.items=rest;normalizeOrder(b);save(b,true);renderWall(true);
  if(moved){say(set?`Moved into “${set}”.`:'Moved out of the ad set.');setTimeout(()=>say(''),3000)}
});

/* ---------- adding files ---------- */
function dims(file){return new Promise(res=>{const u=URL.createObjectURL(file);
  if(file.type.startsWith('video')){const v=document.createElement('video');v.preload='metadata';v.muted=true;const t=setTimeout(()=>res({w:1080,h:1920,u}),6000);v.onloadedmetadata=()=>{clearTimeout(t);res({w:v.videoWidth||1080,h:v.videoHeight||1920,u})};v.onerror=()=>{clearTimeout(t);res({w:1080,h:1920,u})};v.src=u}
  else{const i=new Image();i.onload=()=>res({w:i.naturalWidth||1,h:i.naturalHeight||1,u});i.onerror=()=>res({w:1,h:1,u});i.src=u}})}
async function addFiles(list){
  const all=[...list];
  const pathOf=f=>f._path||f.webkitRelativePath||f.name;
  const files=all.filter(f=>TYPES.includes(f.type)).sort((a,b)=>pathOf(a).localeCompare(pathOf(b),undefined,{numeric:true}));
  const skipped=all.length-files.length;
  if(!files.length){say('Use JPG, PNG, GIF, WebP, AVIF, MP4, WebM or MOV files.');return}
  const b=cur()||createBoard('Untitled board','');
  const jobs=[],fresh=[];let restored=0;
  for(const f of files){
    const d=await dims(f);
    const gone=b.items.filter(i=>!i.url&&!i.uploading&&i.file===f.name);
    let it=gone.find(i=>fmt(i.w,i.h)===fmt(d.w,d.h))||gone[0];
    if(it){restored++;it.restoring=true}
    else{it={id:uid('i'),media:'',file:f.name,title:f.name.replace(/\.[^.]+$/,'').replace(/_+/g,' '),platform:'',headline:'',primary:'',cta:'',notes:'',set:'',ad:''};b.items.push(it);fresh.push(it)}
    it._path=pathOf(f);
    Object.assign(it,{kind:f.type.startsWith('video')?'video':'image',w:d.w,h:d.h,url:d.u,localOnly:true,failed:'',tooBig:false,pct:0});
    if(f.size>MAX)it.tooBig=true;else{it.uploading=true;jobs.push([f,it])}
  }
  if(fresh.length>1)groupBatch(b,fresh);
  renderWall(true);
  const msgs=[];
  if(fresh.length>1){const us=buildUnits(fresh),sets=us.filter(u=>u.set),ads=us.reduce((n,u)=>n+u.ads.length,0);msgs.push(sets.length?`Bundled into ${sets.length===1?'the ad set “'+sets[0].set+'”':sets.length+' ad sets'} · ${ads} ad${ads===1?'':'s'}.`:ads<fresh.length?`Matched sizes into ${ads} ad${ads===1?'':'s'}.`:'')}
  if(restored)msgs.push(`Matched ${restored} file${restored>1?'s':''} to existing cards.`);
  if(files.some(f=>f.size>MAX))msgs.push('Files over 25 MB show for this session only. Export a lighter version (e.g. 1080p H.264) to keep them on the board.');
  if(skipped)msgs.push(`${skipped} file${skipped>1?'s were':' was'} skipped (unsupported type).`);
  say(msgs.filter(Boolean).join(' '));
  let i=0;const run=async()=>{while(i<jobs.length){const[f,it]=jobs[i++];
    try{const r=await upload(f,p=>{it.pct=p;updateProgress(it)});it.media=r.media;it.url=r.url;it.localOnly=false;it.restoring=false;save(b)}
    catch(e){it.failed=e.code==='too_large'?'Over 25 MB · this session only':'Upload failed · this session only'}
    it.uploading=false;renderWall()}};
  await Promise.all([run(),run(),run()]);
  if(fresh.length>1&&S.boards.has(b.id)){const ids=new Set(fresh.map(i=>i.id));const sets=[...new Set(b.items.filter(i=>ids.has(i.id)&&i.set).map(i=>i.set))];analyzeContent(b,ids,sets).catch(()=>{})}
}
$('#fileIn').addEventListener('change',e=>{addFiles(e.target.files);e.target.value=''});
let dz=0;const drop=$('#drop');
const hasFiles=e=>e.dataTransfer&&[...e.dataTransfer.types].includes('Files');
addEventListener('dragenter',e=>{if(hasFiles(e)&&$('#login').hidden){dz++;drop.classList.add('on')}});
addEventListener('dragleave',e=>{if(hasFiles(e)&&--dz<=0){dz=0;drop.classList.remove('on')}});
addEventListener('dragover',e=>{if(hasFiles(e))e.preventDefault()});
// folders dropped in are read recursively; their names help name ad sets ("Awareness/1x1/ad1.png")
async function filesFromDrop(dt){
  const entries=[...(dt.items||[])].map(i=>i.webkitGetAsEntry&&i.webkitGetAsEntry()).filter(Boolean);
  if(!entries.some(e=>e.isDirectory))return [...dt.files];
  const out=[];
  const walk=async e=>{
    if(e.isFile){const f=await new Promise(r=>e.file(r,()=>r(null)));if(f){try{f._path=e.fullPath.replace(/^\//,'')}catch(x){}out.push(f)}}
    else if(e.isDirectory&&out.length<400){const rd=e.createReader();for(;;){const batch=await new Promise(r=>rd.readEntries(r,()=>r([])));if(!batch.length)break;for(const c of batch)await walk(c)}}
  };
  for(const e of entries)await walk(e);
  return out;
}
addEventListener('drop',e=>{if(!hasFiles(e))return;e.preventDefault();dz=0;drop.classList.remove('on');if($('#login').hidden)filesFromDrop(e.dataTransfer).then(addFiles)});

/* ---------- toolbar ---------- */
$('#boardSel').addEventListener('change',e=>{if(S.boards.has(e.target.value))select(e.target.value)});
$('#size').addEventListener('input',e=>{wall.style.setProperty('--w',e.target.value+'px');try{localStorage.setItem('rb-size',e.target.value)}catch(x){}});
$('#showCopy').addEventListener('change',e=>document.body.classList.toggle('nocopy',!e.target.checked));
for(const k of ['client','name'])$('#b'+k[0].toUpperCase()+k.slice(1)).addEventListener('input',e=>{const b=cur();if(!b)return;b[k]=e.target.value;save(b);const o=$('#boardSel').selectedOptions[0];if(o&&k==='name')o.textContent=b.name||'Untitled board'});
$('#bClient').addEventListener('change',()=>renderBar());
const dB=$('#dlgBoard');
$('#newBoard').addEventListener('click',()=>{$('#nbName').value='';$('#nbClient').value=cur()?cur().client:'';dB.showModal();$('#nbName').focus()});
$('#nbCancel').addEventListener('click',()=>dB.close());
$('#fBoard').addEventListener('submit',e=>{e.preventDefault();createBoard($('#nbName').value.trim(),canonClient($('#nbClient').value));dB.close()});
let delArm=0;
$('#delBoard').addEventListener('click',async e=>{
  const b=cur();if(!b)return;const btn=e.currentTarget;
  if(Date.now()-delArm>3000){delArm=Date.now();btn.textContent='Click again to delete';setTimeout(()=>btn.textContent='Delete board',3000);return}
  btn.textContent='Delete board';
  try{await api('/api/boards/'+b.id,{method:'DELETE'})}catch(x){say('Couldn’t delete that board. Try again.');return}
  S.boards.delete(b.id);const n=sorted()[0];select(n?n.id:null);
});
function boardText(b){
  let n=0;const ad=a=>{const it=a.items[0];n++;return [`${n}. ${it.title||it.file} (${a.items.map(x=>fmt(x.w,x.h)).join(', ')}${it.platform?' · '+it.platform:''})`,it.headline&&'Headline: '+it.headline,it.primary&&'Primary text: '+it.primary,it.cta&&'CTA: '+it.cta].filter(Boolean).join('\n')};
  return `${b.client?b.client+' — ':''}${b.name}\n\n`+buildUnits(b.items).map(u=>u.set?`AD SET: ${u.set}\n\n`+u.ads.map(ad).join('\n\n'):ad(u.ads[0])).join('\n\n');
}
async function copyOut(t,btn,label){
  try{await navigator.clipboard.writeText(t);btn.textContent='Copied';setTimeout(()=>btn.textContent=label,1600)}
  catch(x){$('#txtOut').value=t;$('#dlgText').showModal();$('#txtOut').select()}
}
$('#copyText').addEventListener('click',e=>{const b=cur();if(b)copyOut(boardText(b),e.currentTarget,'Copy all text')});
$('#txtClose').addEventListener('click',()=>$('#dlgText').close());
$('#copyLink').addEventListener('click',e=>{const b=cur();if(b&&b.share)copyOut(location.origin+'/s/'+b.share,e.currentTarget,'Copy client link')});
let resetArm=0;
$('#resetLink').addEventListener('click',async e=>{
  const b=cur(),btn=e.currentTarget;if(!b)return;
  if(Date.now()-resetArm>3000){resetArm=Date.now();btn.textContent='Old link stops working. Click again';setTimeout(()=>btn.textContent='New link',3000);return}
  btn.textContent='New link';
  try{const r=await api('/api/boards/'+b.id+'/share',{method:'POST'});b.share=r.share;renderLink();say('New client link made. The old one no longer works.')}catch(x){say('Couldn’t make a new link. Try again.')}
});
$('#logout').addEventListener('click',async()=>{try{await api('/api/logout',{method:'POST'})}catch(e){}location.reload()});

/* ---------- paste copy ---------- */
function parseRows(txt){
  const d=txt.includes('\t')?'\t':',';const rows=[];let row=[],cell='',q=false;
  for(let i=0;i<txt.length;i++){const ch=txt[i];
    if(q){if(ch==='"'){if(txt[i+1]==='"'){cell+='"';i++}else q=false}else cell+=ch}
    else if(ch==='"'&&cell==='')q=true;
    else if(ch===d){row.push(cell);cell=''}
    else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&txt[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}
    else cell+=ch}
  if(cell!==''||row.length){row.push(cell);rows.push(row)}
  return rows.filter(r=>r.some(c=>c.trim()));
}
const norm=s=>String(s||'').toLowerCase().replace(/\.[a-z0-9]{2,4}$/,'').replace(/[^a-z0-9]/g,'');
const dP=$('#dlgPaste');
$('#pasteBtn').addEventListener('click',()=>{if(!cur()||!cur().items.length){say('Add some graphics first, then paste the copy that goes with them.');return}$('#pasteIn').value='';dP.showModal();$('#pasteIn').focus()});
$('#pCancel').addEventListener('click',()=>dP.close());
$('#fPaste').addEventListener('submit',e=>{
  e.preventDefault();const b=cur();const rows=parseRows($('#pasteIn').value);dP.close();if(!b||!rows.length)return;
  let cols=['file','platform','headline','primary','cta'];
  const h=rows[0].map(c=>c.toLowerCase());
  if(h.some(c=>/headline|file|primary|cta|placement/.test(c))){rows.shift();cols=h.map(c=>/file|asset|creative|name|concept/.test(c)?'file':/platform|placement|channel/.test(c)?'platform':/headline|title/.test(c)?'headline':/primary|body|text|copy|description/.test(c)?'primary':/cta|button|call/.test(c)?'cta':/note/.test(c)?'notes':'')}
  let n=0;
  rows.forEach((r,ri)=>{
    const o={};cols.forEach((k,ci)=>{if(k&&r[ci]!=null)o[k]=r[ci].trim()});
    const key=norm(o.file),ads=buildUnits(b.items).flatMap(u=>u.ads);
    const it=(key&&b.items.find(i=>norm(i.file)===key||norm(i.title)===key))||(!key||!b.items.some(i=>norm(i.file)===key)?(ads[ri]||{items:[]}).items[0]:null);
    if(!it)return;n++;
    for(const s2 of siblings(b,it))for(const k of ['platform','headline','primary','cta','notes'])if(o[k])s2[k]=o[k];
  });
  save(b,true);renderWall(true);say(`Copy applied to ${n} of ${buildUnits(b.items).reduce((t,u)=>t+u.ads.length,0)} ads.`);setTimeout(()=>say(''),4000);
});

/* ---------- present ---------- */
const P=$('#present'),pWall=$('#pWall');
function pcHTML(it){return `<div class="pc">${it.platform?`<span class="pl">${esc(it.platform)}</span>`:''}${it.headline?`<h3>${esc(it.headline)}</h3>`:''}${it.primary?`<p>${esc(it.primary)}</p>`:''}${it.cta?`<span class="cta">${esc(it.cta)}</span>`:''}</div>`}
const shown=()=>{const b=cur();return b?b.items.filter(i=>i.url&&passes(i)):[]};
// what Present, Preview and Export walk through: one entry per ad, in wall order
const shownAds=()=>buildUnits(shown()).flatMap(u=>u.ads.map(a=>({key:a.key,items:a.items,set:u.set})));
addEventListener('scroll',()=>$('#nav').classList.toggle('scrolled',scrollY>8),{passive:true});
function sizeP(){
  const grid=pWall.classList.contains('grid'),copy=!P.classList.contains('hidecopy');
  const cards=[...pWall.querySelectorAll('.pcard')];
  for(const c of cards){const pc=c.querySelector('.pc');if(pc){pc.style.maxHeight='';pc.classList.remove('clip','end')}}
  const set=(c,H)=>{const r=+c.dataset.r;let h=H;if(h*r>innerWidth-40)h=(innerWidth-40)/r;const w=Math.round(h*r);c.style.width=Math.max(w,copy?Math.min(340,innerWidth-40):0)+'px';const m=c.firstElementChild;m.style.width=w+'px';m.style.height=Math.round(h)+'px';return h};
  if(grid){const H=Math.max(220,Math.min(520,innerHeight*.44));cards.forEach(c=>set(c,H));return}
  // Row view: every card shares one media height, and media + copy must fit the visible area.
  const cs=getComputedStyle(pWall),GAP=12;
  const avail=Math.max(240,pWall.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom));
  let H=copy?avail*.74:avail;
  if(copy){
    const floor=Math.max(160,avail*.5);
    for(let k=0;k<8;k++){ // shrink until the longest copy fits (copy reflows as widths change)
      let need=H;
      for(const c of cards){const h=set(c,H),pc=c.querySelector('.pc'),ch=pc?pc.scrollHeight:0;if(ch&&h+GAP+ch>avail)need=Math.min(need,avail-GAP-ch)}
      if(need>=H-1)break;
      H=Math.max(floor,need);if(H===floor&&k>0)break;
    }
    for(const c of cards){const h=set(c,H),pc=c.querySelector('.pc');
      if(pc&&h+GAP+pc.scrollHeight>avail+1){pc.style.maxHeight=Math.max(72,Math.floor(avail-GAP-h))+'px';pc.classList.add('clip')}}
  }else cards.forEach(c=>set(c,H));
}
// very long copy scrolls inside its card; drop the fade once the reader reaches the end
pWall.addEventListener('scroll',e=>{const pc=e.target;if(pc.classList&&pc.classList.contains('clip'))pc.classList.toggle('end',pc.scrollTop+pc.clientHeight>=pc.scrollHeight-2)},true);
function openPresent(){
  const b=cur(),items=shown();if(!b||!items.length)return;
  $('#pClient').textContent=b.client;$('#pName').textContent=b.name;
  let n=0;const units=buildUnits(items);
  pWall.innerHTML=units.map(u=>{const cards=u.ads.map(a=>pcardHTML(a,n++)).join('');return u.set?`<div class="pset"><div class="psh">${STACK}<span>Ad set</span><b>${esc(u.set)}</b><small>${u.ads.length} ad${u.ads.length===1?'':'s'}</small></div><div class="psr">${cards}</div></div>`:cards}).join('');
  pWall.classList.toggle('sets',units.some(u=>u.set));
  P.hidden=false;document.body.style.overflow='hidden';sizeP();pWall.scrollLeft=0;
  try{P.requestFullscreen&&P.requestFullscreen().catch(()=>{})}catch(e){}
}
function pcardHTML(a,i){const it=activeOf(a);return `<div class="pcard" data-i="${i}" data-ad="${esc(a.key)}" data-r="${(+it.w||1)/(+it.h||1)}"><div class="pm">${mediaTag(it,'present')}${a.items.length>1?sizeTabs(a,it,'ptabs'):badge(it)}</div>${pcHTML(it)}</div>`}
pWall.addEventListener('click',e=>{
  const t=e.target.closest('.ptabs [data-sz]');if(!t)return;e.stopPropagation();
  const c=t.closest('.pcard'),a=shownAds()[+c.dataset.i];if(!a)return;S.tab[a.key]=t.dataset.sz;
  const tmp=document.createElement('div');tmp.innerHTML=pcardHTML(a,+c.dataset.i);const nc=tmp.firstElementChild;c.replaceWith(nc);sizeP();
  const f=nc.querySelector('.ptabs [aria-selected=true]');if(f)f.focus({preventScroll:true});nc.scrollIntoView({block:'nearest',inline:'nearest'});
},true);
function closePresent(){P.hidden=true;pWall.innerHTML='';document.body.style.overflow='';try{document.fullscreenElement&&document.exitFullscreen()}catch(e){}}
$('#presentBtn').addEventListener('click',openPresent);
$('#pExit').addEventListener('click',closePresent);
document.addEventListener('fullscreenchange',()=>{if(!P.hidden)sizeP()});
$('#pLayout').addEventListener('click',e=>{const g=pWall.classList.toggle('grid');pWall.classList.toggle('row',!g);e.currentTarget.textContent=g?'Row view':'Grid view';sizeP()});
$('#pCopy').addEventListener('click',e=>{const h=P.classList.toggle('hidecopy');e.currentTarget.textContent=h?'Show copy':'Hide copy';sizeP()});
const step=d=>{const cs=[...pWall.querySelectorAll('.pcard')];const pr=pWall.getBoundingClientRect(),mid=pr.left+pWall.clientWidth/2;let i=cs.findIndex(c=>{const r=c.getBoundingClientRect();return r.left+r.width/2>=mid-4});if(i<0)i=cs.length-1;const t=cs[Math.max(0,Math.min(cs.length-1,i+d))];if(t)t.scrollIntoView({behavior:'smooth',inline:'center',block:'nearest'})};
$('#pPrev').addEventListener('click',()=>step(-1));$('#pNext').addEventListener('click',()=>step(1));
pWall.addEventListener('click',e=>{const c=e.target.closest('.pcard');if(c&&e.target.closest('.pm'))openLB(+c.dataset.i)});
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if(!P.hidden)sizeP()},100)});

/* ---------- lightbox ---------- */
const LB=$('#lb');let li=0;
function openLB(i){
  const ads=shownAds();if(!ads.length)return;li=(i+ads.length)%ads.length;const a=ads[li],it=activeOf(a);const u=esc(safeUrl(it.url));
  $('#lbm').innerHTML=it.kind==='video'?`<video src="${u}" controls autoplay loop playsinline></video>`:`<img src="${u}" alt="${esc(it.title)}">`;
  $('#lbc').innerHTML=`<div class="meta">${a.set?`<span class="lbset">${STACK}${esc(a.set)}</span>`:''}${li+1} of ${ads.length}${a.items.length>1?'':' · '+esc(sizeLabel(it))}</div><div class="lbt">${esc(it.title||it.file||'Untitled')}</div>${a.items.length>1?`<div class="lbsz"><span class="lbl">${a.items.length} sizes</span>${sizeTabs(a,it,'szt')}</div>`:''}${pcHTML(it)}`;
  $('#lbPresent').hidden=!P.hidden;
  if(LB.hidden){LB.hidden=false;lbReturn=document.activeElement;setTimeout(()=>$('#lbClose').focus(),0)}
  for(const v of pWall.querySelectorAll('video'))v.pause();
  for(const v of wall.querySelectorAll('video'))v.pause();
}
let lbReturn=null;
function closeLB(){LB.hidden=true;$('#lbm').innerHTML='';if(!P.hidden)for(const v of pWall.querySelectorAll('video'))v.play().catch(()=>{});if(lbReturn&&P.hidden&&document.contains(lbReturn))lbReturn.focus();lbReturn=null}
$('#lbPresent').addEventListener('click',()=>{const at=li;LB.hidden=true;$('#lbm').innerHTML='';lbReturn=null;openPresent();
  requestAnimationFrame(()=>{const c=pWall.querySelectorAll('.pcard')[at];if(c)c.scrollIntoView({behavior:'instant',inline:'center',block:'nearest'})})});
$('#lbc').addEventListener('click',e=>{const t=e.target.closest('[data-sz]');if(!t)return;const a=shownAds()[li];if(!a)return;S.tab[a.key]=t.dataset.sz;openLB(li);const f=$('#lbc').querySelector('[aria-selected=true]');if(f)f.focus()});
$('#lbPrev').addEventListener('click',()=>openLB(li-1));$('#lbNext').addEventListener('click',()=>openLB(li+1));$('#lbClose').addEventListener('click',closeLB);
LB.addEventListener('click',e=>{if(e.target===LB||e.target.id==='lbm')closeLB()});
addEventListener('keydown',e=>{
  if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))return;
  if(!LB.hidden){if(e.key==='Escape')closeLB();else if(e.key==='ArrowRight')openLB(li+1);else if(e.key==='ArrowLeft')openLB(li-1);return}
  if(!P.hidden){if(e.key==='Escape')closePresent();else if(e.key==='ArrowRight'){e.preventDefault();step(1)}else if(e.key==='ArrowLeft'){e.preventDefault();step(-1)}}
});

/* ---------- clients ---------- */
// Clients are the distinct client names across boards; spelling differences in case collapse into one.
function clientList(){
  const m=new Map();
  for(const b of S.boards.values()){const c=(b.client||'').trim();if(!c)continue;const k=c.toLowerCase();const e=m.get(k);
    if(!e)m.set(k,{name:c,n:1,last:b.created||0});else{e.n++;if((b.created||0)>e.last){e.last=b.created||0;e.name=c}}}
  return [...m.values()].sort((a,c)=>a.name.localeCompare(c.name,undefined,{sensitivity:'base'}));
}
function canonClient(v){const t=String(v||'').trim();if(!t)return '';const hit=clientList().find(c=>c.name.toLowerCase()===t.toLowerCase());return hit?hit.name:t}
function combo(input,label,onDone){
  const wrap=document.createElement('div');wrap.className='combo';input.replaceWith(wrap);wrap.append(input);
  const btn=document.createElement('button');btn.type='button';btn.className='cbtn';btn.tabIndex=-1;btn.setAttribute('aria-label','Show '+label);
  const list=document.createElement('ul');list.className='clist';list.id=input.id+'-list';list.setAttribute('role','listbox');list.setAttribute('aria-label',label);list.hidden=true;
  wrap.append(btn,list);
  input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','false');input.autocomplete='off';
  const basePh=input.placeholder;
  let act=-1,all=true,startVal='',adding=false;
  const opts=()=>[...list.querySelectorAll('li[data-v],li[data-act]')];
  function render(){
    const raw=input.value.trim(),q=raw.toLowerCase(),cl=clientList();
    const exactHit=cl.find(c=>c.name.toLowerCase()===q);
    const rows=[];// [value|null, html, cls, act]
    if(adding){
      if(!raw)rows.push([null,'<span>Type the new client’s name, then press Enter</span>','hint']);
      else if(exactHit)rows.push([exactHit.name,`<span>${esc(exactHit.name)} already exists. Use it</span><small>${exactHit.n} board${exactHit.n===1?'':'s'}</small>`,'']);
      else rows.push([raw,`<span>Add “${esc(raw)}” as a new client</span>`,'new']);
    }else{
      rows.push([null,'<span><b class="plus" aria-hidden="true">+</b>New client</span>','addnew','new']);
      const shown=all||!q?cl:cl.filter(c=>c.name.toLowerCase().includes(q));
      for(const c of shown)rows.push([c.name,`<span>${esc(c.name)}</span><small>${c.n} board${c.n===1?'':'s'}</small>`,c.name.toLowerCase()===q?'cur':'']);
      if(q&&!exactHit&&!all)rows.push([raw,`<span>Add “${esc(raw)}” as a new client</span>`,'new']);
      if(!cl.length)rows.push([null,'<span>No clients yet. Use New client to add your first.</span>','hint']);
      if(raw&&input.id==='bClient')rows.push(['','<span>No client</span>','clear']);
    }
    let i=0;
    list.innerHTML=rows.map(([v,h,cls,a])=>{
      if(v===null&&!a)return `<li class="${cls}" role="presentation">${h}</li>`;
      const id=`${list.id}-${i}`,sel=i===act;i++;
      return `<li role="option" id="${id}" class="${cls}" ${a?`data-act="${a}"`:`data-v="${esc(v)}"`} aria-selected="${sel}">${h}</li>`;
    }).join('');
    const o=opts()[act];if(o){input.setAttribute('aria-activedescendant',o.id);o.scrollIntoView({block:'nearest'})}else input.removeAttribute('aria-activedescendant');
  }
  const open=showAll=>{all=showAll;act=-1;render();list.hidden=false;input.setAttribute('aria-expanded','true')};
  const close=()=>{list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');if(adding){adding=false;input.placeholder=basePh;wrap.classList.remove('adding')}};
  const startNew=()=>{adding=true;input.value='';input.placeholder='New client name';wrap.classList.add('adding');if(document.activeElement!==input)input.focus();act=-1;all=false;render();list.hidden=false;input.setAttribute('aria-expanded','true')};
  const pick=v=>{input.value=v;close();input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));if(onDone)onDone()};
  const choose=li=>{if(li.dataset.act==='new')startNew();else pick(li.dataset.v)};
  input.addEventListener('focus',()=>{startVal=input.value;if(!adding)open(true);setTimeout(()=>{if(document.activeElement===input&&!adding)input.select()},0)});
  input.addEventListener('input',e=>{if(e.isTrusted){if(adding){act=-1;render()}else open(false)}});
  input.addEventListener('blur',()=>setTimeout(()=>{if(wrap.contains(document.activeElement))return;close();
    const c=canonClient(input.value);if(c!==input.value){input.value=c;input.dispatchEvent(new Event('input',{bubbles:true}))}
    if(input.value!==startVal)input.dispatchEvent(new Event('change',{bubbles:true}))},120));
  btn.addEventListener('mousedown',e=>{e.preventDefault();if(list.hidden){if(document.activeElement===input)open(true);else input.focus()}else close()});
  list.addEventListener('mousedown',e=>{e.preventDefault();const li=e.target.closest('li[data-v],li[data-act]');if(li)choose(li)});
  input.addEventListener('keydown',e=>{
    const n=opts().length;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(list.hidden){open(true);return}if(!n)return;act=e.key==='ArrowDown'?(act+1)%n:(act<=0?n-1:act-1);render()}
    else if(e.key==='Enter'){
      const o=opts()[act];
      if(!list.hidden&&o){e.preventDefault();choose(o)}
      else if(adding){e.preventDefault();if(input.value.trim())pick(canonClient(input.value))}
      else if(input.id==='bClient'){e.preventDefault();input.blur()}
      else close();
    }
    else if(e.key==='Escape'){if(!list.hidden){e.preventDefault();e.stopPropagation();if(adding){input.value=startVal}close()}}
    else if(e.key==='Tab')close();
  });
  return {startNew};
}
const nbCombo=combo($('#nbClient'),'clients',()=>{if(!$('#nbName').value.trim())$('#nbName').focus()});
combo($('#bClient'),'clients',()=>$('#bClient').blur());

/* ---------- copy suggestions from client links ---------- */
S.sugg=[];
const suggFor=(boardId,itemId)=>S.sugg.filter(x=>x.board===boardId&&(!itemId||x.item===itemId));
const SFIELDS=[['headline','Headline'],['primary','Primary text'],['cta','CTA']];
let suggLoading=false;
async function loadSugg(){
  if(suggLoading||!S.loaded)return;suggLoading=true;
  try{const d=await api('/api/suggestions');const before=S.sugg.map(x=>x.id).join();S.sugg=Array.isArray(d.suggestions)?d.suggestions:[];
    if(S.sugg.map(x=>x.id).join()!==before){renderBar();renderWall();if($('#dlgReview').open)renderReview()}}
  catch(e){}
  suggLoading=false;
}
setInterval(()=>{if(!document.hidden)loadSugg()},60000);
addEventListener('focus',()=>loadSugg());
function diffWords(a,b){const A=a.split(/(\s+)/).filter(Boolean),B=b.split(/(\s+)/).filter(Boolean),n=A.length,m=B.length;
  if(n*m>4e6)return[['-',a],['+',b]];const dp=Array.from({length:n+1},()=>new Uint32Array(m+1));
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)dp[i][j]=A[i]===B[j]?dp[i+1][j+1]+1:Math.max(dp[i+1][j],dp[i][j+1]);
  const out=[];const push=(t,x)=>{const l=out[out.length-1];if(l&&l[0]===t)l[1]+=x;else out.push([t,x])};let i=0,j=0;
  while(i<n&&j<m){if(A[i]===B[j]){push('=',A[i]);i++;j++}else if(dp[i+1][j]>=dp[i][j+1])push('-',A[i++]);else push('+',B[j++])}
  while(i<n)push('-',A[i++]);while(j<m)push('+',B[j++]);return out}
const foldEq=x=>x.length>260?esc(x.slice(0,90))+'<span class="fold"> … </span>'+esc(x.slice(-90)):esc(x);
const diffHTML=(a,b)=>diffWords(a||'',b||'').map(([t,x])=>t==='='?foldEq(x):t==='-'?`<del>${esc(x)}</del>`:`<ins>${esc(x)}</ins>`).join('')||'<span class="empty-f">(empty)</span>';
const ago=t=>{const m=Math.round((Date.now()-t)/60000);if(m<1)return 'just now';if(m<60)return m+' min ago';const h=Math.round(m/60);if(h<24)return h+' hr ago';const d=Math.round(h/24);return d===1?'yesterday':d+' days ago'};
function renderReview(focusItem){
  const b=cur(),list=suggFor(S.cur),box=$('#rvList');
  $('#rvSub').textContent=list.length?`${list.length} waiting on ${b?b.name:'this board'}. Nothing changes on the board until you accept an edit.`:'You’re all caught up. New suggestions from your client link will show up here.';
  if(focusItem)list.sort((x,y)=>(y.item===focusItem)-(x.item===focusItem));
  box.innerHTML=list.length?list.map(sg=>{
    const it=b&&b.items.find(i=>i.id===sg.item);
    const fields=SFIELDS.filter(([f])=>typeof sg.proposed[f]==='string');
    const stale=it&&fields.some(([f])=>(it[f]||'').trim()!==(sg.base[f]||'').trim());
    const thumb=it&&safeUrl(it.url)?(it.kind==='video'?`<video src="${esc(it.url)}" muted preload="metadata"></video>`:`<img src="${esc(it.url)}" alt="">`):'';
    return `<article class="sg" data-id="${esc(sg.id)}">
      <div class="sgh"><div class="sgt">${thumb}</div><div class="sgw"><b>${esc(it?(it.title||it.file||'Untitled'):'Removed ad')}</b><span>Suggested by ${esc(sg.author||'someone')} · ${ago(sg.created)}</span></div></div>
      ${sg.note?`<p class="sgnote">${esc(sg.note)}</p>`:''}
      ${!it?'<p class="sgwarn">This ad is no longer on the board, so there’s nothing to update.</p>':stale?'<p class="sgwarn">This copy was changed after the suggestion was made. The highlights compare it with what’s on the card now.</p>':''}
      ${it?fields.map(([f,l])=>`<div class="sgf"><span class="lbl">${l}</span><div class="dif" data-dif="${f}">${diffHTML(it[f]||'',sg.proposed[f])}</div>
        <details><summary>Edit before accepting</summary><textarea data-f="${f}" rows="${f==='primary'?6:2}">${esc(sg.proposed[f])}</textarea></details></div>`).join(''):''}
      <div class="sgact"><span class="sgerr" role="alert"></span><button class="pill ghost sm" type="button" data-r="reject">${it?'Reject':'Dismiss'}</button>${it?'<button class="pill dark sm" type="button" data-r="accept">Accept &amp; replace copy</button>':''}</div>
    </article>`}).join(''):'<div class="rvdone"><span>✓</span>All suggested edits are reviewed.</div>';
  if(focusItem){const a=box.querySelector('.sg');if(a)a.scrollIntoView({block:'nearest'})}
}
function openReview(focusItem){renderReview(focusItem);const d=$('#dlgReview');if(!d.open)d.showModal()}
$('#rvList').addEventListener('input',e=>{const ta=e.target.closest('textarea[data-f]');if(!ta)return;const art=ta.closest('.sg'),sg=S.sugg.find(x=>x.id===art.dataset.id),b=cur(),it=b&&sg&&b.items.find(i=>i.id===sg.item);
  if(it)art.querySelector(`[data-dif="${ta.dataset.f}"]`).innerHTML=diffHTML(it[ta.dataset.f]||'',ta.value)});
$('#rvList').addEventListener('click',async e=>{
  const btn=e.target.closest('button[data-r]');if(!btn)return;
  const art=btn.closest('.sg'),sg=S.sugg.find(x=>x.id===art.dataset.id);if(!sg)return;
  const b=cur(),it=b&&b.items.find(i=>i.id===sg.item),accept=btn.dataset.r==='accept';
  const applied={};if(accept)for(const ta of art.querySelectorAll('textarea[data-f]'))applied[ta.dataset.f]=ta.value;
  for(const x of art.querySelectorAll('button'))x.disabled=true;art.querySelector('.sgerr').textContent='';
  try{
    await api('/api/suggestions/'+sg.id,{method:'POST',json:{action:accept?'accept':'reject',applied}});
    if(accept&&it){for(const s2 of siblings(b,it))Object.assign(s2,applied);save(b,true)}
    S.sugg=S.sugg.filter(x=>x.id!==sg.id);
    art.classList.add('done');art.innerHTML=`<p class="sgres">${accept?'Accepted. The copy on the card is updated.':'Rejected. The copy stays as it was.'}</p>`;
    setTimeout(()=>{if($('#dlgReview').open)renderReview()},1100);
    renderBar();renderWall(true);
  }catch(err){for(const x of art.querySelectorAll('button'))x.disabled=false;art.querySelector('.sgerr').textContent='Couldn’t save that. Try again.'}
});
$('#rvClose').addEventListener('click',()=>$('#dlgReview').close());
$('#suggBar').addEventListener('click',()=>openReview());
wall.addEventListener('click',e=>{const x=e.target.closest('[data-act=sugg]');if(!x)return;const it=itemOf(x);openReview(it&&it.id)});

/* ---------- start ---------- */
$('#fLogin').addEventListener('submit',async e=>{
  e.preventDefault();const btn=e.submitter||e.target.querySelector('button');btn.disabled=true;$('#loginErr').textContent='';
  try{await api('/api/login',{method:'POST',json:{password:$('#pw').value}});$('#pw').value='';$('#login').hidden=true;await load()}
  catch(x){$('#loginErr').textContent=x.code==='wrong_password'?'That password isn’t right.':x.code==='not_configured'?'The ADMIN_PASSWORD secret isn’t set on this Worker yet.':'Couldn’t sign in. Check your connection and try again.'}
  btn.disabled=false;
});
async function load(){
  try{
    const d=await api('/api/boards');
    S.boards=new Map(d.boards.map(b=>[b.id,b]));S.loaded=true;loadSugg();
    const h=location.hash.slice(1);
    S.cur=S.boards.has(h)?h:(sorted()[0]||{}).id||null;
    renderBar();renderWall(true);
  }catch(e){if(e.code!=='unauthorized'&&e.code!=='not_configured')say('Couldn’t load your boards. Reload the page to try again.')}
}
addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(h&&S.boards.has(h)&&h!==S.cur)select(h)});
try{const s=localStorage.getItem('rb-size');if(s){$('#size').value=s;wall.style.setProperty('--w',s+'px')}}catch(e){}
renderBar();renderWall(true);load();
}
