/* ---------- export (PDF / Word) ---------- */
const LIBS={
  pdf:{url:'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js',sri:'sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3',get:()=>window.jspdf&&window.jspdf.jsPDF?window.jspdf:null},
  docx:{url:'https://cdn.jsdelivr.net/npm/docx@9.16.2/dist/index.umd.cjs',sri:'sha384-MaNz33m3y7uzwE0AWTWAU/RWU3mGPQOwCd5Z+yWLLwPndFKc/Se8bJ5qthrfIkE/',esm:'https://cdn.jsdelivr.net/npm/docx@9.16.2/+esm',get:()=>window.docx&&window.docx.Document?window.docx:null}
};
const libP={};
function loadLib(k){
  const L=LIBS[k];if(L.get())return Promise.resolve(L.get());
  if(libP[k])return libP[k];
  libP[k]=new Promise((res,rej)=>{
    const s=document.createElement('script');s.src=L.url;s.integrity=L.sri;s.crossOrigin='anonymous';
    s.onload=()=>L.get()?res(L.get()):rej(new Error('lib'));
    s.onerror=async()=>{if(L.esm){try{const m=await import(L.esm);if(m&&m.Document)return res(m)}catch(e){}}rej(new Error('lib'))};
    document.head.append(s);
  }).catch(e=>{delete libP[k];throw e});
  return libP[k];
}
const loadImg=url=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=url});
function videoFrame(url){return new Promise(res=>{
  const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';let done=false;
  const fin=x=>{if(!done){done=true;clearTimeout(t);res(x)}};const t=setTimeout(()=>fin(null),12000);
  v.onloadeddata=()=>{try{v.currentTime=Math.min(1,(v.duration||3)/3)}catch(e){fin(v)}};
  v.onseeked=()=>fin(v);v.onerror=()=>fin(null);v.src=url;
})}
async function mediaCanvas(it,maxSide){
  const src=safeUrl(it.url);let el=null,w=+it.w||1,h=+it.h||1;
  if(src){try{
    if(it.kind==='video'){el=await videoFrame(src);if(el){w=el.videoWidth||w;h=el.videoHeight||h}}
    else{el=await loadImg(src);w=el.naturalWidth||w;h=el.naturalHeight||h}
  }catch(e){el=null}}
  const s=Math.min(1,maxSide/Math.max(w,h)),cw=Math.max(1,Math.round(w*s)),ch=Math.max(1,Math.round(h*s));
  const c=document.createElement('canvas');c.width=cw;c.height=ch;const x=c.getContext('2d');
  x.fillStyle=el&&it.kind!=='video'?'#ffffff':'#1b1b1b';x.fillRect(0,0,cw,ch);
  if(el)x.drawImage(el,0,0,cw,ch);
  else{x.fillStyle='#9b9b95';x.font=`600 ${Math.max(12,Math.round(cw/16))}px ${FONT}`;x.textAlign='center';x.textBaseline='middle';x.fillText(it.kind==='video'?'Video preview unavailable':'Image unavailable',cw/2,ch/2)}
  if(it.kind==='video'){
    const r=Math.min(cw,ch)*.09;x.fillStyle='rgba(0,0,0,.55)';x.beginPath();x.arc(cw/2,ch/2,r,0,Math.PI*2);x.fill();
    x.fillStyle='#fff';x.beginPath();x.moveTo(cw/2-r*.32,ch/2-r*.48);x.lineTo(cw/2+r*.52,ch/2);x.lineTo(cw/2-r*.32,ch/2+r*.48);x.closePath();x.fill();
  }
  return {canvas:c,w:cw,h:ch};
}
const FONT='"Montserrat","Segoe UI","Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",system-ui,sans-serif';
const INK='#111114',MUTE='#6e6e7a',ACC='#5a54f9',BODY='#3a3a44';
function wrapLines(ctx,text,maxW){
  const out=[];
  for(const para of String(text||'').split('\n')){
    if(!para.trim()){out.push('');continue}
    let line='';
    for(const tok of para.split(/(\s+)/)){
      if(!tok)continue;
      const test=line+tok;
      if(ctx.measureText(test).width<=maxW||!line.trim()){
        if(ctx.measureText(test).width>maxW&&!line.trim()){ // a single word wider than the column
          let chunk='';for(const ch of tok){if(ctx.measureText(chunk+ch).width>maxW&&chunk){out.push(chunk);chunk=ch}else chunk+=ch}line=chunk;
        }else line=test;
      }else{out.push(line.trimEnd());line=tok.trimStart()}
    }
    out.push(line.trimEnd());
  }
  while(out.length&&out[out.length-1]==='')out.pop();
  return out;
}
function rrect(x,X,Y,W,H,r){x.beginPath();x.moveTo(X+r,Y);x.arcTo(X+W,Y,X+W,Y+H,r);x.arcTo(X+W,Y+H,X,Y+H,r);x.arcTo(X,Y+H,X,Y,r);x.arcTo(X,Y,X+W,Y,r);x.closePath()}
function placeMedia(x,m,X,Y,W,H){
  x.save();x.shadowColor='rgba(0,0,0,.18)';x.shadowBlur=18;x.shadowOffsetY=6;x.fillStyle='#fff';rrect(x,X,Y,W,H,8);x.fill();x.restore();
  x.save();rrect(x,X,Y,W,H,8);x.clip();x.drawImage(m.canvas,X,Y,W,H);x.restore();
}
const PW=792,PH=612,PS=2,M=40;
function newPage(){const c=document.createElement('canvas');c.width=PW*PS;c.height=PH*PS;const x=c.getContext('2d');x.setTransform(PS,0,0,PS,0,0);x.fillStyle='#fff';x.fillRect(0,0,PW,PH);x.textBaseline='alphabetic';return {c,x,links:[]}}
// lays out the copy column; returns height used. draw=false only measures.
function copyColumn(x,it,X,Y,W,opt,body,draw,links){
  let y=Y;
  const txt=(t,size,weight,color,lh,gap)=>{x.font=`${weight} ${size}px ${FONT}`;const ls=wrapLines(x,t,W);for(const l of ls){if(draw){x.fillStyle=color;x.fillText(l,X,y+size*(lh-1)/2+size*.82)}y+=size*lh}y+=gap||0;return ls.length};
  const label=t=>txt(t,8.5,600,MUTE,1.3,3);
  txt(it.title||it.file||'Untitled',18,700,INK,1.2,4);
  txt([it._sizes||fmt(it.w,it.h),it.kind==='video'&&!it._sizes?'Video':'',it.platform].filter(Boolean).join(' · '),10,500,MUTE,1.35,16);
  if(opt.copy){
    if(it.headline){label('Headline');txt(it.headline,15,700,INK,1.25,12)}
    if(it.primary){label('Primary text');txt(it.primary,body,400,BODY,1.45,12)}
    if(it.cta){label('CTA');x.font=`600 10px ${FONT}`;const tw=Math.min(W,x.measureText(it.cta).width+20);
      if(draw){x.fillStyle=INK;rrect(x,X,y+2,tw,22,11);x.fill();x.fillStyle='#fff';x.fillText(it.cta,X+10,y+17,W-20)}y+=24+12}
  }
  if(it.kind==='video'&&opt.link){x.font=`600 10.5px ${FONT}`;const t='Watch the video online ↗';const tw=x.measureText(t).width;
    if(draw){x.fillStyle=ACC;x.fillText(t,X,y+12);links.push({x:X,y:y,w:tw,h:16,url:opt.link})}y+=16+12}
  if(opt.notes&&it.notes){label('Internal notes');txt(it.notes,10,400,MUTE,1.4,0)}
  return y-Y;
}
const adHead=a=>{const it=a.items[0];return a.items.length>1?{...it,_sizes:a.items.map(x=>sizeLabel(x)).join(' · ')}:it};
async function buildPdf(b,ads,opt,progress){
  const {jsPDF}=await loadLib('pdf');
  try{await Promise.all(['400','600','700'].map(w=>document.fonts.load(`${w} 16px "Montserrat"`)))}catch(e){}
  const pages=[];const thumbs=[];const items=ads.flatMap(a=>a.items);
  for(let i=0;i<ads.length;i++){
    progress(`Preparing ${i+1} of ${ads.length}…`);
    const a=ads[i],ms=[];for(const it of a.items)ms.push(await mediaCanvas(it,a.items.length>1?900:1100));if(i<8)thumbs.push(ms[0]);
    const p=newPage(),x=p.x,top=72,multi=ms.length>1,cap=multi?16:0,avail=PH-M-top-cap,gap=14;
    x.font=`500 9px ${FONT}`;x.fillStyle=MUTE;x.fillText([b.client,b.name,a.set&&'Ad set: '+a.set].filter(Boolean).join(' · '),M,48,PW-2*M-80);
    x.textAlign='right';x.fillText(`${i+1} of ${ads.length}`,PW-M,48);x.textAlign='left';
    const maxW=PW-2*M-36-(multi?230:250),sumR=ms.reduce((s,m)=>s+m.w/m.h,0);
    const H=Math.min(avail,(maxW-gap*(ms.length-1))/sumR);let mx=M;
    for(let k=0;k<ms.length;k++){const m=ms[k],w=H*m.w/m.h;placeMedia(x,m,mx,top,w,H);
      if(multi){x.font=`600 9px ${FONT}`;x.fillStyle=MUTE;x.fillText(sizeLabel(a.items[k]),mx,top+H+13,w)}mx+=w+gap}
    const tx=mx-gap+36,tw=PW-M-tx,it=adHead(a);let body=11;const ca=PH-M-top;
    while(body>8.5&&copyColumn(x,it,tx,top,tw,opt,body,false)>ca)body-=.5;
    x.save();x.beginPath();x.rect(tx-2,top-4,tw+4,ca+6);x.clip();copyColumn(x,it,tx,top,tw,opt,body,true,p.links);x.restore();
    pages.push(p);
  }
  if(opt.cover){
    const p=newPage(),x=p.x;let y=M+30;
    if(b.client){x.font=`700 13px ${FONT}`;x.fillStyle=ACC;x.fillText(b.client,M,y);y+=12}
    x.font=`700 40px ${FONT}`;x.fillStyle=INK;for(const l of wrapLines(x,b.name||'Untitled board',PW-2*M).slice(0,3)){y+=46;x.fillText(l,M,y)}
    const vids=items.filter(i=>i.kind==='video').length;
    x.font=`400 12px ${FONT}`;x.fillStyle=MUTE;y+=26;
    const nS=new Set(ads.map(a=>a.set).filter(Boolean)).size;
    x.fillText(`${new Date().toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'})} · ${nS?`${nS} ad set${nS===1?'':'s'} · `:''}${ads.length} ad${ads.length===1?'':'s'} · ${items.length} asset${items.length===1?'':'s'}${vids?` (${vids} video${vids===1?'':'s'})`:''}`,M,y);
    if(thumbs.length){let H=Math.min(250,PH-M-44-(y+40)),gap=14,tot=thumbs.reduce((s,m)=>s+H*m.w/m.h,0)+gap*(thumbs.length-1);
      if(tot>PW-2*M){H=H*(PW-2*M-gap*(thumbs.length-1))/(tot-gap*(thumbs.length-1));}
      let tx=M;const top0=y+40,bot0=PH-M-44,ty=top0+Math.max(0,(bot0-top0-H)/2);for(const m of thumbs){const w=H*m.w/m.h;placeMedia(x,m,tx,ty,w,H);tx+=w+gap}}
    if(opt.link){x.font=`600 11px ${FONT}`;x.fillStyle=ACC;const t='View this board online ↗';x.fillText(t,M,PH-M);p.links.push({x:M,y:PH-M-12,w:x.measureText(t).width,h:16,url:opt.link})}
    pages.unshift(p);
  }
  progress('Assembling PDF…');
  const doc=new jsPDF({orientation:'landscape',unit:'pt',format:'letter',compress:true});
  doc.setProperties({title:[b.client,b.name].filter(Boolean).join(' — '),creator:'Creative Review Board'});
  pages.forEach((p,i)=>{if(i)doc.addPage('letter','landscape');doc.addImage(p.c.toDataURL('image/jpeg',.88),'JPEG',0,0,PW,PH,undefined,'FAST');for(const l of p.links)doc.link(l.x,l.y,l.w,l.h,{url:l.url})});
  return doc.output('blob');
}
const jpegBytes=c=>new Promise(r=>c.toBlob(b=>b.arrayBuffer().then(a=>r(new Uint8Array(a))),'image/jpeg',.9));
async function buildDocx(b,ads,opt,progress){
  const items=ads.flatMap(a=>a.items);
  const D=await loadLib('docx');
  const {Document,Packer,Paragraph,TextRun,ImageRun,Table,TableRow,TableCell,WidthType,BorderStyle,PageOrientation,ExternalHyperlink,VerticalAlign}=D;
  const none={style:BorderStyle.NONE,size:0,color:'FFFFFF'};const noB={top:none,bottom:none,left:none,right:none,insideHorizontal:none,insideVertical:none};
  const run=(text,o={})=>new TextRun({text,...o});
  const lines=(t,o)=>String(t).split('\n').map((l,i)=>new TextRun({text:l,break:i?1:0,...o}));
  const label=t=>new Paragraph({spacing:{before:160,after:40},children:[run(t.toUpperCase(),{size:16,bold:true,color:'6A6A65',characterSpacing:10})]});
  const children=[];
  const link=(text)=>new ExternalHyperlink({link:opt.link,children:[run(text,{color:'5A54F9',underline:{},bold:true})]});
  if(opt.cover){
    const vids=items.filter(i=>i.kind==='video').length;
    if(b.client)children.push(new Paragraph({spacing:{before:1200,after:80},children:[run(b.client,{bold:true,color:'5A54F9',size:28})]}));
    children.push(new Paragraph({spacing:{before:b.client?0:1200,after:160},children:[run(b.name||'Untitled board',{bold:true,size:72})]}));
    const nS=new Set(ads.map(a=>a.set).filter(Boolean)).size;
    children.push(new Paragraph({children:[run(`${new Date().toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'})} · ${nS?`${nS} ad set${nS===1?'':'s'} · `:''}${ads.length} ad${ads.length===1?'':'s'} · ${items.length} asset${items.length===1?'':'s'}${vids?` (${vids} video${vids===1?'':'s'})`:''}`,{color:'6A6A65',size:24})]}));
    if(opt.link)children.push(new Paragraph({spacing:{before:400},children:[link('View this board online')]}));
  }
  let lastSet=null;
  for(let i=0;i<ads.length;i++){
    progress(`Preparing ${i+1} of ${ads.length}…`);
    const a=ads[i],it=adHead(a),imgs=[];
    for(const x of a.items){const m=await mediaCanvas(x,a.items.length>1?1100:1400);imgs.push({m,data:await jpegBytes(m.canvas),x})}
    const gap=10,sumR=imgs.reduce((s,o)=>s+o.m.w/o.m.h,0),maxW=imgs.length>1?540:520,maxH=a.items.length>1?520:560;
    const h=Math.min(maxH,(maxW-gap*(imgs.length-1))/sumR),w=imgs.reduce((s,o)=>s+h*o.m.w/o.m.h,0)+gap*(imgs.length-1);
    const brk=i>0||opt.cover;
    if(a.set&&a.set!==lastSet){children.push(new Paragraph({pageBreakBefore:brk,spacing:{after:60},children:[run(('Ad set · '+a.set).toUpperCase(),{bold:true,color:'5A54F9',size:18,characterSpacing:10})]}))}
    children.push(new Paragraph({pageBreakBefore:brk&&!(a.set&&a.set!==lastSet),spacing:{after:40},children:[run(it.title||it.file||'Untitled',{bold:true,size:32})]}));
    lastSet=a.set||null;
    children.push(new Paragraph({spacing:{after:200},children:[run([`${i+1} of ${ads.length}`,it._sizes||fmt(it.w,it.h),it.kind==='video'&&!it._sizes?'Video':'',it.platform].filter(Boolean).join(' · '),{color:'6A6A65',size:20})]}));
    const right=[];
    if(opt.copy){
      if(it.headline){right.push(label('Headline'),new Paragraph({children:[run(it.headline,{bold:true,size:30})]}))}
      if(it.primary){right.push(label('Primary text'),new Paragraph({spacing:{line:300},children:lines(it.primary,{size:22,color:'333333'})}))}
      if(it.cta){right.push(label('CTA'),new Paragraph({children:[run(` ${it.cta} `,{bold:true,color:'FFFFFF',shading:{type:'clear',fill:'111114',color:'auto'},size:20})]}))}
    }
    if(it.kind==='video'&&opt.link)right.push(new Paragraph({spacing:{before:240},children:[link('Watch the video online')]}));
    if(opt.notes&&it.notes)right.push(label('Internal notes'),new Paragraph({children:lines(it.notes,{size:20,color:'6A6A65'})}));
    if(!right.length)right.push(new Paragraph(''));
    const lw=Math.min(9400,Math.max(3200,Math.round(w*15)+(imgs.length>1?60*imgs.length+900:420))),rw=14400-lw; // 15 twips per px at 96 dpi
    children.push(new Table({width:{size:14400,type:WidthType.DXA},columnWidths:[lw,rw],borders:noB,rows:[new TableRow({children:[
      new TableCell({width:{size:lw,type:WidthType.DXA},borders:noB,margins:{right:360},children:[
        new Paragraph({children:imgs.flatMap((o,k)=>{const r=[new ImageRun({type:'jpg',data:o.data,transformation:{width:Math.round(h*o.m.w/o.m.h),height:Math.round(h)},altText:{title:(it.title||'Asset')+' '+fmt(o.x.w,o.x.h),description:it.title||'Asset',name:(it.title||'Asset')+' '+fmt(o.x.w,o.x.h)}})];if(k<imgs.length-1)r.push(run('  '));return r})}),
        ...(imgs.length>1?[new Paragraph({spacing:{before:60},children:[run(imgs.map(o=>sizeLabel(o.x)).join('   ·   '),{color:'6A6A65',size:16,bold:true})]})]:[])]}),
      new TableCell({width:{size:rw,type:WidthType.DXA},borders:noB,verticalAlign:VerticalAlign.TOP,children:right})
    ]})]}));
  }
  progress('Assembling Word file…');
  const doc=new Document({creator:'Creative Review Board',title:[b.client,b.name].filter(Boolean).join(' — '),
    styles:{default:{document:{run:{font:'Arial',size:22}}}},
    sections:[{properties:{page:{size:{width:12240,height:15840,orientation:PageOrientation.LANDSCAPE},margin:{top:720,bottom:720,left:720,right:720}}},children}]});
  return Packer.toBlob(doc);
}
function saveBlob(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},10000)}
const dX=$('#dlgExport');let exporting=false;
$('#exportBtn').addEventListener('click',()=>{if(!shown().length)return;$('#xStatus').textContent='';dX.showModal()});
$('#xCancel').addEventListener('click',()=>{if(!exporting)dX.close()});
dX.addEventListener('cancel',e=>{if(exporting)e.preventDefault()});
$('#fExport').addEventListener('submit',async e=>{
  e.preventDefault();if(exporting)return;
  const b=cur(),items=shownAds();if(!b||!items.length)return;
  const kind=dX.querySelector('input[name=xf]:checked').value;
  const opt={cover:$('#xCover').checked,copy:$('#xCopy').checked,notes:$('#xNotes').checked,link:b.share?location.origin+'/s/'+b.share:''};
  exporting=true;$('#xGo').disabled=true;$('#xCancel').disabled=true;const st=t=>$('#xStatus').textContent=t;
  try{
    st('Loading the file builder…');
    const blob=kind==='pdf'?await buildPdf(b,items,opt,st):await buildDocx(b,items,opt,st);
    const base=[b.client,b.name].filter(Boolean).join(' ').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'board';
    saveBlob(blob,`${base}-review.${kind}`);st(`Saved ${base}-review.${kind} (${(blob.size/1048576).toFixed(1)} MB).`);
    setTimeout(()=>{if(!exporting)dX.close()},1800);
  }catch(err){console.error(err);st(err&&err.message==='lib'?'Couldn’t load the file builder. Check your connection and try again.':'Something went wrong building the file. Try again, or try the other format.')}
  exporting=false;$('#xGo').disabled=false;$('#xCancel').disabled=false;
});
const missingNote=()=>{const b=cur();const n=b?b.items.filter(i=>!i.url).length:0;return n?` ${n} card${n===1?' is':'s are'} still missing a file and won’t be included.`:''};
$('#exportBtn').addEventListener('click',()=>{$('#xMissing').textContent=S.filter==='all'?missingNote():'';const n=shown().length;$('#xScope').textContent=S.filter==='all'?'Every asset on this board':(n===1?`The ${S.filter==='video'?'video':S.filter} asset`:`The ${n} ${S.filter==='video'?'video':S.filter} assets`)+' in your current filter'});
