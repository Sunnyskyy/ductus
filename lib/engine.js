// Ductus rajzoló motor. A Betűkovács HTML-ből átköltöztetve: DOM id-kre köt, a Studio komponens adja a markupot.
// @ts-nocheck
import * as opentype from 'opentype.js';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { writePSD } from './psd';
import { buildKernGPOS, addTable } from './gpos';

const listeners = new Set();
export const onEngine = fn => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const emit = (type, data) => listeners.forEach(fn => fn(type, data));

export function initEngine() {
/* ================= alapállandók =================
   Glyph vászon: 512 px = 1200 font egység (unitsPerEm 1000).
   Alapvonal 950 egységre a vászon tetejétől. */
const G=512, UNITS=1200, K=G/UNITS, BASE_PX=950*K;
// a vászon teteje 950 egység: a nagybetű fölött ennyi kell az ékezetnek (rés + ékezet magassága)
const capMax=()=>Math.round(945-settings.capAccentGap-settings.accentRoom);
const guides=()=>[{u:settings.cap+settings.capAccentGap,name:'ékezet',dash:1},{u:settings.cap,name:'nagybetű'},{u:Math.round(settings.cap*settings.cmid),name:'nagy közép',dash:1},{u:settings.xh,name:'x-magasság',dash:1},{u:Math.round(settings.xh*settings.xmid),name:'közép',dash:1},{u:0,name:'alapvonal'},{u:settings.desc,name:'ereszték'}];
const SETS={
  upper:{name:'Nagybetűk',chars:'ABCDEFGHIJKLMNOPQRSTUVWXYZ'},
  accent:{name:'Magyar ékezetes',chars:'ÁÉÍÓÖŐÚÜŰáéíóöőúüű'},
  lower:{name:'Kisbetűk',chars:'abcdefghijklmnopqrstuvwxyz'},
  marks:{name:'Ékezetjelek',chars:'´¨˝`ˆ¸'},
  accentFr:{name:'Francia ékezetes',chars:'ÀÂÇÈÊËÎÏÔÙÛŸŒÆàâçèêëîïôùûÿœæ'},
  digits:{name:'Számok',chars:'0123456789'},
  punct:{name:'Írásjelek',chars:'.,:;!?\'"„”‚’«»‹›-–—()[]/&@#€%+−×=*'}
};
const ALL=Object.values(SETS).map(s=>[...s.chars]).flat();
const settings={geo:{wv:70,contrast:1,cap:'round',cb:.38,mid:.5,bowl:.52,slant:0},capAccentGap:40,accentRoom:190,capFlat:0.75,kerning:{},frSpacing:false,meta:{weight:400,version:'1.000',ascender:950,descender:-250},tracking:0,xmid:0.5,cmid:0.5,savedGrids:{},size:18,pa:0.6,penOnly:false,bgLetter:false,side:60,space:300,smooth:1.2,fontName:'Ductus Sans',
  cap:700,xh:500,desc:-220,gridW:500,gridLeft:100,grid:{show:true,snap:true,adv:false,preset:'square',els:[]}};
const glyphs={};
let cur='A',tool='pen',sawPen=false;

const $=s=>document.querySelector(s);
const setStatus=t=>$('#status').textContent=t;
let TK={ink:'#151412',red:'#C8402E',grid:'rgba(21,20,18,.16)',sheet:'#F4F0E8'};
function readTheme(){try{const cs=getComputedStyle(document.documentElement),v=n=>cs.getPropertyValue(n).trim();
  TK={ink:v('--ink')||TK.ink,red:v('--red')||TK.red,grid:v('--grid-line')||TK.grid,sheet:v('--sheet')||TK.sheet};}catch(e){}}
const redA=a=>{const h=TK.red.replace('#','');const n=parseInt(h.length===3?h.split('').map(c=>c+c).join(''):h,16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;};
function tinted(src,color,alpha=1){const c=document.createElement('canvas');c.width=src.width;c.height=src.height;const x=c.getContext('2d');x.drawImage(src,0,0);x.globalCompositeOperation='source-in';x.globalAlpha=alpha;x.fillStyle=color;x.fillRect(0,0,c.width,c.height);return c;}
const getG=ch=>glyphs[ch]||(glyphs[ch]={strokes:[],img:null,imgURL:null,adj:0,gw:1,lsb:null,rsb:null,ai:false,ver:0,hist:[]});
const hasInk=g=>g&&(g.strokes.length>0||!!g.img);
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);}
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};

/* ================= vonalak renderelése ================= */
function drawStroke(ctx,s){
  const p=s.p,n=p.length/3;if(!n) return;
  if(s.fill){ctx.save();ctx.globalCompositeOperation=s.e?'destination-out':'source-over';ctx.fillStyle='#000';ctx.beginPath();ctx.moveTo(p[0],p[1]);for(let i=1;i<n;i++)ctx.lineTo(p[i*3],p[i*3+1]);ctx.closePath();ctx.fill();ctx.restore();return;}
  ctx.save();
  if(s.clip){const t=s.clip[0]??-G,b=s.clip[1]??2*G;ctx.beginPath();ctx.rect(-G,t,3*G,b-t);ctx.clip();}
  ctx.globalCompositeOperation=s.e?'destination-out':'source-over';
  ctx.strokeStyle=ctx.fillStyle='#000';ctx.lineCap=ctx.lineJoin='round';
  const w=pr=>Math.max(0.6,s.s*((1-s.a)+s.a*Math.min(1.25,pr*1.3)));
  let same=true;for(let i=1;i<n;i++)if(p[i*3]!==p[0]||p[i*3+1]!==p[1]){same=false;break;}
  if(n===1||same){const r=w(p[2])/2;ctx.beginPath();if(s.c==='square')ctx.rect(p[0]-r,p[1]-r,2*r,2*r);else ctx.arc(p[0],p[1],r,0,7);ctx.fill();ctx.restore();return;}
  let lx=p[0],ly=p[1];
  for(let i=1;i<n;i++){
    const px=p[(i-1)*3],py=p[(i-1)*3+1],x=p[i*3],y=p[i*3+1],mx=(px+x)/2,my=(py+y)/2;
    ctx.lineWidth=w((p[(i-1)*3+2]+p[i*3+2])/2);ctx.beginPath();ctx.moveTo(lx,ly);ctx.quadraticCurveTo(px,py,mx,my);ctx.stroke();lx=mx;ly=my;
  }
  ctx.lineWidth=w(p[n*3-1]);ctx.beginPath();ctx.moveTo(lx,ly);ctx.lineTo(p[n*3-3],p[n*3-2]);ctx.stroke();
  if(s.c==='square'){ // egyenes végződés: a kerek vég köré négyzetes sapka
    const cap=(i,j)=>{const x=p[i*3],y=p[i*3+1];let k=j;while(k>0&&k<n-1&&p[k*3]===x&&p[k*3+1]===y)k+=(j>i?1:-1);
      let ux=x-p[k*3],uy=y-p[k*3+1];const l=Math.hypot(ux,uy);if(!l)return;ux/=l;uy/=l;const r=w(p[i*3+2])/2;
      ctx.beginPath();ctx.moveTo(x-uy*r,y+ux*r);ctx.lineTo(x+uy*r,y-ux*r);ctx.lineTo(x+uy*r+ux*r,y-ux*r+uy*r);ctx.lineTo(x-uy*r+ux*r,y+ux*r+uy*r);ctx.closePath();ctx.fill();};
    if(!s.ce||s.ce[0])cap(0,1);if(!s.ce||s.ce[1])cap(n-1,n-2);
  }
  ctx.restore();
}
function renderGlyph(g){
  if(g._c&&g._v===g.ver) return g._c;
  const c=g._c||mk(G,G),ctx=c.getContext('2d');ctx.clearRect(0,0,G,G);
  if(g.img) ctx.drawImage(g.img,0,0,G,G);
  for(const s of g.strokes) drawStroke(ctx,s);
  const d=ctx.getImageData(0,0,G,G).data;let x0=G,x1=-1,y0=G,y1=-1;
  for(let y=0;y<G;y++)for(let x=0;x<G;x++)if(d[(y*G+x)*4+3]>127){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  g._bbox=x1<0?null:{x0,x1,y0,y1};g._c=c;g._v=g.ver;return c;
}

/* ================= vektorizálás: marching squares → görbék ================= */
function traceBinary(bin,W,H){
  const at=(x,y)=>(x<0||y<0||x>=W||y>=H)?0:bin[y*W+x];
  const SW=2*W+8,key=(X,Y)=>(Y+2)*SW+(X+2);
  const sa=[],sb=[],adj=new Map();
  const add=(a,b)=>{const i=sa.length;sa.push(a);sb.push(b);for(const k of [a,b]){const l=adj.get(k);l?l.push(i):adj.set(k,[i]);}};
  for(let y=-1;y<H;y++)for(let x=-1;x<W;x++){
    const idx=at(x,y)*8+at(x+1,y)*4+at(x+1,y+1)*2+at(x,y+1);
    if(idx===0||idx===15) continue;
    const T=key(2*x+1,2*y),R=key(2*x+2,2*y+1),B=key(2*x+1,2*y+2),L=key(2*x,2*y+1);
    switch(idx){
      case 1:add(L,B);break;case 2:add(B,R);break;case 3:add(L,R);break;case 4:add(T,R);break;
      case 5:add(L,B);add(T,R);break;case 6:add(T,B);break;case 7:add(T,L);break;case 8:add(T,L);break;
      case 9:add(T,B);break;case 10:add(T,L);add(B,R);break;case 11:add(T,R);break;case 12:add(L,R);break;
      case 13:add(B,R);break;case 14:add(L,B);break;
    }
  }
  const dec=k=>({x:((k%SW)-2)/2,y:(Math.floor(k/SW)-2)/2});
  const used=new Uint8Array(sa.length),loops=[];
  for(let s=0;s<sa.length;s++){
    if(used[s]) continue;used[s]=1;
    const start=sa[s],loop=[dec(start)];let c=sb[s],guard=0;
    while(c!==start&&guard++<1e6){
      loop.push(dec(c));
      const nx=(adj.get(c)||[]).find(i=>!used[i]);if(nx===undefined) break;
      used[nx]=1;c=sa[nx]===c?sb[nx]:sa[nx];
    }
    if(loop.length>=4) loops.push(loop);
  }
  return loops;
}
function areaOf(p){let a=0;for(let i=0,j=p.length-1;i<p.length;j=i++)a+=(p[j].x*p[i].y-p[i].x*p[j].y);return a/2;}
function pip(pt,poly){let r=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.y>pt.y)!==(b.y>pt.y)&&pt.x<(b.x-a.x)*(pt.y-a.y)/(b.y-a.y)+a.x)r=!r;}return r;}
function rdpOpen(pts,eps){
  const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;const st=[[0,pts.length-1]];
  while(st.length){
    const [a,b]=st.pop();let md=0,mi=-1;const A=pts[a],B=pts[b],dx=B.x-A.x,dy=B.y-A.y,L=Math.hypot(dx,dy)||1e-9;
    for(let i=a+1;i<b;i++){const d=Math.abs(dy*pts[i].x-dx*pts[i].y+B.x*A.y-B.y*A.x)/L;if(d>md){md=d;mi=i;}}
    if(md>eps&&mi>0){keep[mi]=1;st.push([a,mi],[mi,b]);}
  }
  return pts.filter((_,i)=>keep[i]);
}
function rdpClosed(pts,eps){
  let fi=0,fd=0;for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i].x-pts[0].x,pts[i].y-pts[0].y);if(d>fd){fd=d;fi=i;}}
  const a=rdpOpen(pts.slice(0,fi+1),eps),b=rdpOpen(pts.slice(fi).concat([pts[0]]),eps);
  return a.slice(0,-1).concat(b.slice(0,-1));
}
function chaikin(p){const o=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];o.push({x:a.x*0.75+b.x*0.25,y:a.y*0.75+b.y*0.25},{x:a.x*0.25+b.x*0.75,y:a.y*0.25+b.y*0.75});}return o;}
// bináris glyph (512×512, y lefelé) → font egység körvonalak
function vectorize(bin,smooth,side,adj,gs,lsb,rsb){
  let loops=traceBinary(bin,G,G).map(l=>rdpClosed(l,smooth)).filter(l=>l.length>=3&&Math.abs(areaOf(l))>8).map(chaikin);
  loops=loops.map(l=>l.map(p=>({x:p.x/K,y:(BASE_PX-p.y)/K})));
  if(!loops.length) return null;
  let mnx=Infinity,mxx=-Infinity;loops.forEach(l=>l.forEach(p=>{mnx=Math.min(mnx,p.x);mxx=Math.max(mxx,p.x);}));
  const L=lsb??side,R=rsb??side;
  const dx=gs?side-gs.left:L-mnx;loops=loops.map(l=>l.map(p=>({x:p.x+dx,y:p.y})));
  // irány: külső kontúr pozitív (CCW), lyuk negatív — CFF/nonzero kitöltéshez
  loops=loops.map((l,i)=>{const depth=loops.reduce((n,q,j)=>n+(j!==i&&pip(l[0],q)?1:0),0);const ccw=areaOf(l)>0;return (depth%2===0)!==ccw?l.slice().reverse():l;});
  const r=v=>Math.round(v);let d='';const cmds=[];
  for(const l of loops){
    const n=l.length,mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});let m=mid(l[n-1],l[0]);
    d+=`M${r(m.x)} ${r(m.y)}`;cmds.push({t:'M',x:r(m.x),y:r(m.y)});
    for(let i=0;i<n;i++){const c=l[i],e=mid(l[i],l[(i+1)%n]);d+=`Q${r(c.x)} ${r(c.y)} ${r(e.x)} ${r(e.y)}`;cmds.push({t:'Q',cx:r(c.x),cy:r(c.y),x:r(e.x),y:r(e.y)});}
    d+='Z';cmds.push({t:'Z'});
  }
  return {d,cmds,adv:Math.round((gs?gs.w+2*side+adj:mxx-mnx+L+R+adj)+settings.tracking)};
}
function glyphBinary(g){
  const d=renderGlyph(g).getContext('2d').getImageData(0,0,G,G).data,bin=new Uint8Array(G*G);
  for(let i=0;i<G*G;i++) bin[i]=d[i*4+3]>127?1:0;return bin;
}
function traceGlyph(ch){
  const g=getG(ch),gs=settings.grid.adv?{left:settings.gridLeft,w:Wu(g)}:null;
  const key=[g.ver,settings.smooth,settings.side,g.adj,gs&&gs.left,gs&&gs.w,g.lsb,g.rsb,settings.tracking].join('|');
  if(g._t&&g._tk===key) return g._t;
  g._t=hasInk(g)?vectorize(glyphBinary(g),settings.smooth,settings.side,g.adj,gs,g.lsb,g.rsb):null;g._tk=key;return g._t;
}


/* ================= szerkesztési rács =================
   Elemek normalizált koordinátában: x a rácsszélesség arányában, y a nagybetű-magasság arányában (alapvonal = 0).
   Így ugyanaz a rács minden betűre, és szélesség/magasság állításkor arányosan változik. */
const MET={base:()=>0,x:()=>settings.xh,cap:()=>settings.cap,desc:()=>settings.desc,acc:()=>settings.cap+settings.capAccentGap,mid:()=>settings.xh*settings.xmid,cmid:()=>settings.cap*settings.cmid};
const Wu=g=>settings.gridW*(g?g.gw:1),Cu=()=>settings.cap;
const gp=(x,y,g)=>[(settings.gridLeft+x*Wu(g))*K,BASE_PX-y*Cu()*K];
const elY=e=>e.m?MET[e.m]()/Cu():e.y;
let selEl=-1;
const PRESET_W={square:500,tgLines:500,tgCircles:500,tgFull:500,basic:500,modular:400,bauhaus:520,blueprint:500,deco:340,empty:500};
function presetEls(name){
  const W=settings.gridW,C=settings.cap,X=settings.xh;
  const v=x=>({t:'v',x:x/W}),h=y=>({t:'h',y:y/C}),hm=m=>({t:'h',m});
  const c=(x,y,r)=>({t:'c',x:x/W,y:y/C,rx:r/W,ry:r/C}),d=(x1,y1,x2,y2)=>({t:'d',x1:x1/W,y1:y1/C,x2:x2/W,y2:y2/C});
  const metr=[hm('base'),hm('x'),hm('cap'),hm('desc'),hm('acc'),hm('mid'),hm('cmid')];
  switch(name){
    case 'square':{ // négyzetrács: a nagybetű-magasság tizede, minden 5. erősebb
      const s=C/10,out=[...metr];
      for(let i=-4;i*s<=1200;i++){const x=i*s-settings.gridLeft*0;out.push({t:'v',x:x/W,mi:i%5!==0?1:0});}
      for(let i=Math.floor(settings.desc/s)-1;i*s<=C+260;i++) if(i!==0) out.push({t:'h',y:i*s/C,mi:i%5!==0?1:0});
      return out;}
    case 'tgLines':case 'tgCircles':case 'tgFull':{ // Typo-Grid: négyes osztás, átlók és/vagy körök
      const out=[v(0),v(W/4),v(W/2),v(3*W/4),v(W),...metr,h(C/4),h(C/2),h(3*C/4)];
      if(name!=='tgCircles') out.push(d(0,0,W,C),d(W,0,0,C),d(0,0,W/2,C),d(W/2,0,W,C),d(W,0,W/2,C),d(W/2,0,0,C),d(0,C/2,W/2,C),d(W/2,C,W,C/2),d(W,C/2,W/2,0),d(W/2,0,0,C/2));
      if(name!=='tgLines'){const r=W/2;out.push(c(W/2,C-r,r),c(W/2,r,r),c(W/2,C/2,Math.min(W,C)/2),c(W/4,C/2,W/4),c(3*W/4,C/2,W/4));
        if(name==='tgFull') out.push(c(W/2,C-r,r/2),c(W/2,r,r/2),c(W/4,C-W/4,W/4),c(3*W/4,C-W/4,W/4),c(W/4,W/4,W/4),c(3*W/4,W/4,W/4));}
      return out;}
    case 'modular':{const r=W/4,out=[v(0),v(W/4),v(W/2),v(3*W/4),v(W),...metr];for(let y=r;y<=C-r+1;y+=r)out.push(c(r,y,r),c(3*r,y,r));return out;}
    case 'bauhaus':return [v(0),v(W/2),v(W),...metr,h(X/2),c(W/2,X/2,Math.min(W,X)/2),c(W/2,C-W/2,W/2),d(0,0,W,X),d(W,0,0,X)];
    case 'blueprint':{const s=W*0.18;return [v(0),v(s),v(W/2),v(W-s),v(W),...metr,h(X/2),h(C/2),d(0,0,W,C),d(W,0,0,C),c(W/2,X/2,X/2)];}
    case 'deco':return [v(0),v(W/2),v(W),...metr,h(C*0.3),h(C*0.62),c(W/2,C-W/2,W/2),c(W/2,W/2,W/2)];
    case 'empty':return metr;
    case 'auto':{const g2=settings.geo,sw=g2.wv/W,bh=g2.wv*g2.contrast/C,m=(g2.mid*(C-g2.wv*g2.contrast)+g2.wv*g2.contrast/2)/C;
      return [v(0),{t:'v',x:sw},{t:'v',x:1-sw},v(W),...metr,{t:'h',y:bh},{t:'h',y:1-bh},{t:'h',y:m-bh/2},{t:'h',y:m+bh/2},
        {t:'c',x:.5,y:.5,rx:.5,ry:.5},{t:'c',x:.5,y:.5,rx:.5-sw,ry:.5-bh},d(0,0,W/2,C),d(W,0,W/2,C)];}
    default:return [v(0),v(W),...metr];
  }
}
function applyPreset(name){if(name!=='auto')settings.gridW=PRESET_W[name]||500;settings.grid.preset=name;settings.grid.els=presetEls(name);selEl=-1;emit('preset',name);}
function gridGeom(g){
  return settings.grid.els.map((e,i)=>{
    if(e.t==='v'){const [x]=gp(e.x,0,g);return {i,t:'v',x};}
    if(e.t==='h'){const [,y]=gp(0,elY(e),g);return {i,t:'h',y,m:e.m};}
    if(e.t==='d') return {i,t:'d',a:gp(e.x1,e.y1,g),b:gp(e.x2,e.y2,g)};
    const [cx,cy]=gp(e.x,e.y,g);return {i,t:'c',cx,cy,rx:Math.max(0.5,e.rx*Wu(g)*K),ry:Math.max(0.5,e.ry*Cu()*K)};
  });
}
function drawGrid(ctx,g,col,lw,showSel,metCol){
  ctx.save();
  for(const p of gridGeom(g)){
    const sel=showSel&&p.i===selEl,mi=settings.grid.els[p.i].mi;ctx.strokeStyle=sel?'#b5462f':(p.m?metCol:col);ctx.globalAlpha=mi&&!sel?0.45:1;ctx.lineWidth=sel?lw*2.2:(mi?lw*0.7:lw);ctx.beginPath();
    if(p.t==='v'){ctx.moveTo(p.x,-G);ctx.lineTo(p.x,2*G);}
    else if(p.t==='h'){ctx.moveTo(-G,p.y);ctx.lineTo(2*G,p.y);}
    else if(p.t==='d'){const dx=p.b[0]-p.a[0],dy=p.b[1]-p.a[1],L=Math.hypot(dx,dy)||1,T=G*3;ctx.moveTo(p.a[0]-dx/L*T,p.a[1]-dy/L*T);ctx.lineTo(p.a[0]+dx/L*T,p.a[1]+dy/L*T);}
    else ctx.ellipse(p.cx,p.cy,p.rx,p.ry,0,0,Math.PI*2);
    ctx.stroke();
    if(sel){
      ctx.globalAlpha=1;ctx.fillStyle='#b5462f';const dot=(x,y)=>{ctx.beginPath();ctx.arc(x,y,lw*4,0,7);ctx.fill();};
      if(p.t==='d'){dot(...p.a);dot(...p.b);} if(p.t==='c'){dot(p.cx,p.cy);dot(p.cx+p.rx,p.cy);}
    }
  }
  ctx.globalAlpha=1;ctx.restore();
}
function hitGrid(px,py,g,tol){
  const geo=gridGeom(g);let best=null,bd=tol*1.5;
  // 1) fogantyúk elsőbbsége (átló végpontok, kör méretező), a kijelölt elemé előre
  for(const p of geo.slice().sort((a,b)=>(b.i===selEl)-(a.i===selEl))){
    const hs=p.t==='d'?[['a',p.a],['b',p.b]]:p.t==='c'?[['r',[p.cx+p.rx,p.cy]]]:[];
    for(const [part,q] of hs){const d=Math.hypot(px-q[0],py-q[1])-(p.i===selEl?tol*0.5:0);if(d<bd){bd=d;best={p,part};}}
  }
  if(best) return best;bd=tol;
  for(const p of geo){
    let d;
    if(p.t==='v') d=Math.abs(px-p.x);
    else if(p.t==='h'){if(p.m==='base') continue;d=Math.abs(py-p.y);}
    else if(p.t==='d'){const dx=p.b[0]-p.a[0],dy=p.b[1]-p.a[1];d=Math.abs(dy*px-dx*py+p.b[0]*p.a[1]-p.b[1]*p.a[0])/(Math.hypot(dx,dy)||1);}
    else d=Math.abs(Math.hypot((px-p.cx)/p.rx,(py-p.cy)/p.ry)-1)*Math.min(p.rx,p.ry);
    if(p.i===selEl) d-=tol*0.3;
    if(d<bd){bd=d;best={p,part:'move'};}
  }
  return best;
}
function dragGrid(h,dpx,dpy,g){
  const e=settings.grid.els[h.p.i],dxn=dpx/K/Wu(g),dyn=-dpy/K/Cu();
  if(e.t==='v') e.x+=dxn;
  else if(e.t==='h'){
    if(e.m==='x') settings.xh=Math.round(settings.xh-dpy/K);
    else if(e.m==='cap') settings.cap=Math.round(Math.max(300,Math.min(capMax(),settings.cap-dpy/K)));
    else if(e.m==='desc') settings.desc=Math.round(Math.min(-40,settings.desc-dpy/K));
    else if(e.m==='acc') settings.capAccentGap=Math.round(Math.max(0,Math.min(160,settings.capAccentGap-dpy/K)));
    else if(e.m==='cmid') settings.cmid=+Math.max(0.2,Math.min(0.8,settings.cmid-dpy/K/settings.cap)).toFixed(3);
    else if(e.m==='mid') settings.xmid=+Math.max(0.2,Math.min(0.8,settings.xmid-dpy/K/settings.xh)).toFixed(3);
    else e.y+=dyn;
  }else if(e.t==='d'){if(h.part!=='b'){e.x1+=dxn;e.y1+=dyn;}if(h.part!=='a'){e.x2+=dxn;e.y2+=dyn;}}
  else if(h.part==='r'){const k=(e.rx+dxn)/e.rx;if(k>0.05){e.rx*=k;e.ry*=k;}}
  else{e.x+=dxn;e.y+=dyn;}
}
function lineX([p,u],[q,v]){const den=u[0]*v[1]-u[1]*v[0];if(Math.abs(den)<1e-9)return null;const t=((q[0]-p[0])*v[1]-(q[1]-p[1])*v[0])/den;return [p[0]+u[0]*t,p[1]+u[1]*t];}
function circX(c,[o,u]){
  const ox=(o[0]-c.cx)/c.rx,oy=(o[1]-c.cy)/c.ry,ux=u[0]/c.rx,uy=u[1]/c.ry,A=ux*ux+uy*uy,B=2*(ox*ux+oy*uy),C2=ox*ox+oy*oy-1,D=B*B-4*A*C2;
  if(D<0) return [];return [(-B-Math.sqrt(D))/(2*A),(-B+Math.sqrt(D))/(2*A)].map(t=>[o[0]+u[0]*t,o[1]+u[1]*t]);
}
function snapPoint(px,py,g,tol){
  const geo=gridGeom(g),lines=[],circles=geo.filter(p=>p.t==='c');
  for(const p of geo){
    if(p.t==='v') lines.push([[p.x,0],[0,1]]);
    else if(p.t==='h') lines.push([[0,p.y],[1,0]]);
    else if(p.t==='d'){const dx=p.b[0]-p.a[0],dy=p.b[1]-p.a[1],L=Math.hypot(dx,dy)||1;lines.push([p.a,[dx/L,dy/L]]);}
  }
  const pts=[];
  for(let i=0;i<lines.length;i++)for(let j=i+1;j<lines.length;j++){const r=lineX(lines[i],lines[j]);if(r)pts.push(r);}
  for(const c of circles){pts.push([c.cx,c.cy]);for(const l of lines)pts.push(...circX(c,l));}
  let best=null,bd=tol*1.4;
  for(const q of pts){const d=Math.hypot(q[0]-px,q[1]-py);if(d<bd){bd=d;best=q;}}
  if(best) return best;bd=tol;
  for(const [o,u] of lines){const t=(px-o[0])*u[0]+(py-o[1])*u[1],qx=o[0]+u[0]*t,qy=o[1]+u[1]*t,d=Math.hypot(px-qx,py-qy);if(d<bd){bd=d;best=[qx,qy];}}
  for(const c of circles){const a=Math.atan2((py-c.cy)/c.ry,(px-c.cx)/c.rx),qx=c.cx+c.rx*Math.cos(a),qy=c.cy+c.ry*Math.sin(a),d=Math.hypot(px-qx,py-qy);if(d<bd){bd=d;best=[qx,qy];}}
  return best||[px,py];
}
// rácsmező kitöltése / törlése
function fillRegion(px,py,g){
  const x0=Math.floor(px),y0=Math.floor(py);if(x0<0||y0<0||x0>=G||y0>=G) return;
  const bc=mk(G,G),bx=bc.getContext('2d');drawGrid(bx,g,'#000',1.4,false,'#000');
  const bd=bx.getImageData(0,0,G,G).data,wall=i=>bd[i*4+3]>60,start=y0*G+x0;
  if(wall(start)){setStatus('Rácsvonalra koppintottál. Koppints a mező belsejébe.');return;}
  const reg=new Uint8Array(G*G),st=new Int32Array(G*G);let sp=0,edge=false;st[sp++]=start;reg[start]=1;
  while(sp){const p=st[--sp],x=p%G,y=(p/G)|0;if(x===0||y===0||x===G-1||y===G-1)edge=true;
    if(x>0&&!reg[p-1]&&!wall(p-1)){reg[p-1]=1;st[sp++]=p-1;} if(x<G-1&&!reg[p+1]&&!wall(p+1)){reg[p+1]=1;st[sp++]=p+1;}
    if(y>0&&!reg[p-G]&&!wall(p-G)){reg[p-G]=1;st[sp++]=p-G;} if(y<G-1&&!reg[p+G]&&!wall(p+G)){reg[p+G]=1;st[sp++]=p+G;}}
  if(edge){setStatus('Ez a mező nincs körbezárva. Zárd le egy vonallal vagy körrel a rácsban.');return;}
  for(let it=0;it<2;it++){const src=reg.slice();for(let i=0;i<G*G;i++)if(!src[i]){const x=i%G;if((x>0&&src[i-1])||(x<G-1&&src[i+1])||(i>=G&&src[i-G])||(i<G*G-G&&src[i+G]))reg[i]=1;}}
  const out=mk(G,G),ox=out.getContext('2d');ox.drawImage(renderGlyph(g),0,0);
  const id=ox.getImageData(0,0,G,G),erase=id.data[start*4+3]>127;
  for(let i=0;i<G*G;i++)if(reg[i]){id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=0;id.data[i*4+3]=erase?0:255;}
  ox.putImageData(id,0,0);
  pushHist(g);g.strokes=[];g.img=out;g.imgURL=out.toDataURL('image/png');g.ai=false;g.gen=false;g.ver++;changed(cur);
  setStatus(erase?'Mező törölve.':'Mező kitöltve.');
}
const WIDTH_SUGG={I:0.3,J:0.6,M:1.3,W:1.45,i:0.3,j:0.4,l:0.3,f:0.55,t:0.55,r:0.6,m:1.45,w:1.3,'1':0.55,'.':0.25,',':0.25,':':0.25,';':0.25,'!':0.25,"'":0.2,'-':0.6};



/* ================= geometriai generátor =================
   Minden betű vázvonalakból (egyenes + ív) épül egy dobozban: x 0..1 a betű szélessége,
   y 0..1 a nagybetű- vagy x-magasság. A doboz méretét, a vonalvastagságot, a kontrasztot,
   a végződést és a szárak magasságát a betöltött betűből méri. */
const GEO_W={A:1,B:.82,C:.95,D:.92,E:.72,F:.68,G:1,H:.88,I:0,J:.65,K:.82,L:.68,M:1.12,N:.92,O:1.05,P:.8,Q:1.05,R:.84,S:.78,T:.84,U:.88,V:1,W:1.4,X:.95,Y:.95,Z:.82,
  a:.85,b:.85,c:.8,d:.85,e:.85,f:.42,g:.85,h:.8,i:0,j:.3,k:.74,l:0,m:1.3,n:.8,o:.9,p:.85,q:.85,r:.48,s:.68,t:.48,u:.8,v:.85,w:1.2,x:.8,y:.85,z:.72,
  '«':.75,'»':.75,'‹':.42,'›':.42,'—':1.05,'–':.62,':':0,';':0,'0':.85,'1':.45,'2':.78,'3':.78,'4':.85,'5':.78,'6':.8,'7':.78,'8':.8,'9':.8,'´':.35,'`':.35,'¨':.55,'˝':.6,'ˆ':.6,'¸':.3,'.':0,',':0,'-':.5,'!':0};
function SK(ch,P){
  const L=(a,b,c,d)=>({L:[a,b,c,d]}),A=(cx,cy,rx,ry,a0,a1)=>({A:[cx,cy,rx,ry,a0,a1]}),O=(cx,cy,rx,ry)=>A(cx,cy,rx,ry,0,360);
  const bowl=(x0,y0,y1,x1)=>{const r=(y1-y0)/2,rx=Math.min(r*P.asp,x1-x0);return [L(x0,y1,x1-rx,y1),A(x1-rx,(y0+y1)/2,rx,r,90,-90),L(x1-rx,y0,x0,y0)];};
  const {cb,mid,asc,d,dot}=P,bw=P.bowl;
  switch(ch){
    case 'A':return [L(0,0,.5,1),L(.5,1,1,0),L(cb*.5,cb,1-cb*.5,cb)];
    case 'B':return [L(0,0,0,1),...bowl(0,bw,1,.9),...bowl(0,0,bw,1)];
    case 'C':return [A(.5,.5,.5,.5,40,320)];
    case 'D':return [L(0,0,0,1),...bowl(0,0,1,1)];
    case 'E':return [L(0,0,0,1),L(0,1,1,1),L(0,mid,.88,mid),L(0,0,1,0)];
    case 'F':return [L(0,0,0,1),L(0,1,1,1),L(0,mid,.88,mid)];
    case 'G':return [A(.5,.5,.5,.5,40,335),L(.55,mid*.9,1,mid*.9),L(1,mid*.9,1,.28)];
    case 'H':return [L(0,0,0,1),L(1,0,1,1),L(0,mid,1,mid)];
    case 'I':return [L(.5,0,.5,1)];
    case 'J':return [L(1,1,1,.32),A(.5,.32,.5,.32,0,-165)];
    case 'K':return [L(0,0,0,1),L(1,1,0,.36),L(.3,.58,1,0)];
    case 'L':return [L(0,1,0,0),L(0,0,1,0)];
    case 'M':return [L(0,0,0,1),L(0,1,.5,.22),L(.5,.22,1,1),L(1,1,1,0)];
    case 'N':return [L(0,0,0,1),L(0,1,1,0),L(1,0,1,1)];
    case 'O':return [O(.5,.5,.5,.5)];
    case 'P':return [L(0,0,0,1),...bowl(0,.42,1,1)];
    case 'Q':return [O(.5,.5,.5,.5),L(.62,.24,1,0)];
    case 'R':return [L(0,0,0,1),...bowl(0,.45,1,1),L(.42,.45,1,0)];
    case 'S':case 's':return [A(.5,.75,.5,.25,25,270),A(.5,.25,.5,.25,90,-155)];
    case 'T':return [L(0,1,1,1),L(.5,1,.5,0)];
    case 'U':return [L(0,1,0,.42),A(.5,.42,.5,.42,180,360),L(1,.42,1,1)];
    case 'V':case 'v':return [L(0,1,.5,0),L(.5,0,1,1)];
    case 'W':case 'w':return [L(0,1,.25,0),L(.25,0,.5,.75),L(.5,.75,.75,0),L(.75,0,1,1)];
    case 'X':case 'x':return [L(0,1,1,0),L(0,0,1,1)];
    case 'Y':return [L(0,1,.5,.48),L(1,1,.5,.48),L(.5,.48,.5,0)];
    case 'Z':case 'z':return [L(0,1,1,1),L(1,1,0,0),L(0,0,1,0)];
    case '0':return [O(.5,.5,.5,.5)];
    case '1':return [L(.6,0,.6,1),L(.6,1,.05,.78)];
    case '2':return [A(.5,.72,.5,.28,165,-25),L(.95,.6,0,0),L(0,0,1,0)];
    case '3':return [A(.5,.75,.46,.25,155,-90),A(.5,.26,.5,.26,90,-155)];
    case '4':return [L(.72,0,.72,1),L(.72,1,0,.3),L(0,.3,1,.3)];
    case '5':return [L(.92,1,.12,1),L(.12,1,.06,.56),A(.5,.33,.5,.33,135,-160)];
    case '6':return [O(.5,.32,.5,.32),L(.06,.45,.62,1)];
    case '7':return [L(0,1,1,1),L(1,1,.38,0)];
    case '8':return [O(.5,.76,.43,.24),O(.5,.27,.5,.27)];
    case '9':return [O(.5,.68,.5,.32),L(.94,.55,.38,0)];
    case 'a':return [O(.45,.5,.45,.5),L(1,1,1,0)];
    case 'b':return [L(0,0,0,asc),O(.55,.5,.45,.5)];
    case 'c':return [A(.5,.5,.5,.5,45,315)];
    case 'd':return [O(.45,.5,.45,.5),L(1,0,1,asc)];
    case 'e':return [L(0,.5,1,.5),A(.5,.5,.5,.5,0,325)];
    case 'f':return [L(.38,0,.38,asc-.28),A(.75,asc-.28,.37,.28,180,70),L(0,1,.85,1)];
    case 'g':return [O(.45,.5,.45,.5),L(1,1,1,d*.45),A(.5,d*.45,.5,-d*.55,0,-160)];
    case 'h':return [L(0,0,0,asc),A(.5,.5,.5,.5,180,0),L(1,.5,1,0)];
    case 'i':return [L(.5,0,.5,1),L(.5,dot,.5,dot)];
    case 'j':return [L(.65,1,.65,d*.45),A(.3,d*.45,.35,-d*.55,0,-150),L(.65,dot,.65,dot)];
    case 'k':return [L(0,0,0,asc),L(.92,1,0,.32),L(.3,.52,1,0)];
    case 'l':return [L(.5,0,.5,asc)];
    case 'm':return [L(0,0,0,1),A(.25,.6,.25,.4,180,0),L(.5,.6,.5,0),A(.75,.6,.25,.4,180,0),L(1,.6,1,0)];
    case 'n':return [L(0,0,0,1),A(.5,.5,.5,.5,180,0),L(1,.5,1,0)];
    case 'o':return [O(.5,.5,.5,.5)];
    case 'p':return [L(0,1,0,d),O(.55,.5,.45,.5)];
    case 'q':return [O(.45,.5,.45,.5),L(1,1,1,d)];
    case 'r':return [L(0,0,0,1),A(.62,.45,.62,.55,180,75)];
    case 't':return [L(.38,asc*.88,.38,.22),A(.72,.22,.34,.22,180,285),L(0,1,.9,1)];
    case 'u':return [L(0,1,0,.5),A(.5,.5,.5,.5,180,360),L(1,1,1,0)];
    case 'y':return [L(0,1,.5,0),L(1,1,.28,d)];
    case '´':return [L(.15,1.15,.85,1.42)];
    case '`':return [L(.15,1.42,.85,1.15)];
    case '¨':return [L(.12,1.26,.12,1.26),L(.88,1.26,.88,1.26)];
    case '˝':return [L(0,1.15,.38,1.42),L(.62,1.15,1,1.42)];
    case 'ˆ':return [L(0,1.15,.5,1.42),L(.5,1.42,1,1.15)];
    case '¸':return [L(.5,.02,.62,-.15),L(.62,-.15,.25,-.28)];
    case '.':return [L(.5,0,.5,0)];
    case ',':return [L(.5,0,.5,0),L(.55,0,.25,-.3)];
    case '-':return [L(0,.45,1,.45)];
    case '–':return [L(0,.45,1,.45)];
    case '—':return [L(0,.45,1,.45)];
    case ':':return [L(.5,0,.5,0),L(.5,.72,.5,.72)];
    case ';':return [L(.55,0,.25,-.3),L(.5,.72,.5,.72)];
    case '‹':return [L(1,.82,0,.45),L(0,.45,1,.08)];
    case '›':return [L(0,.82,1,.45),L(1,.45,0,.08)];
    case '«':return [L(.45,.82,0,.45),L(0,.45,.45,.08),L(1,.82,.55,.45),L(.55,.45,1,.08)];
    case '»':return [L(0,.82,.45,.45),L(.45,.45,0,.08),L(.55,.82,1,.45),L(1,.45,.55,.08)];
    case '!':return [L(.5,1,.5,.3),L(.5,0,.5,0)];
  }
  return null;
}
function buildGeoStrokes(ch){
  const f=GEO_W[ch];if(f===undefined) return null;
  const geo=settings.geo,upper=/[A-Z0-9!]/.test(ch),Hpx=(upper?settings.cap:settings.xh)*K;
  const wv=geo.wv*K,wh=Math.max(1,wv*geo.contrast),bw=Math.max(wv,settings.gridW*f*K),left=settings.gridLeft*K,sl=Math.tan(geo.slant*Math.PI/180);
  const P={cb:geo.cb,mid:geo.mid,bowl:geo.bowl,asp:(Hpx-wh)/Math.max(1,bw-wv),asc:settings.cap*1.04/settings.xh,d:settings.desc/settings.xh};
  P.dot=1+(P.asc-1)*0.6;
  const prims=SK(ch,P);if(!prims) return null;
  const sq=geo.cap==='square',edges=upper?[0,1]:[0,1,P.asc,P.d],isEdge=y=>edges.some(e=>Math.abs(e-y)<1e-6);
  const X=(x,py)=>left+wv/2+x*(bw-wv)+(BASE_PX-py)*sl,Yin=y=>BASE_PX-(wh/2+y*(Hpx-wh)),Yedge=y=>BASE_PX-y*Hpx;
  const thick=(dx,dy)=>{const l=Math.hypot(dx,dy)||1;return wh+(wv-wh)*Math.abs(dy)/l;},smax=Math.max(wv,wh);
  const polys=prims.map(pr=>{if(pr.L)return [[pr.L[0],pr.L[1]],[pr.L[2],pr.L[3]]];const [cx,cy,rx,ry,a0,a1]=pr.A,o=[];for(let i=0;i<=24;i++){const t=(a0+(a1-a0)*i/24)*Math.PI/180;o.push([cx+rx*Math.cos(t),cy+ry*Math.sin(t)]);}return o;});
  const segD=(q,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;let t=l?((q[0]-a[0])*dx+(q[1]-a[1])*dy)/l:0;t=Math.max(0,Math.min(1,t));return Math.hypot(q[0]-a[0]-t*dx,q[1]-a[1]-t*dy);};
  const joined=(q,k)=>polys.some((pl,j)=>j!==k&&pl.some((a,i)=>i>0&&segD(q,pl[i-1],a)<0.04));
  const out=[];
  for(const [k,pr] of prims.entries()){
    const pts=[];let clipT=null,clipB=null,full=false;const pl=polys[k],freeEnds=[!joined(pl[0],k),!joined(pl[pl.length-1],k)];
    if(pr.L){
      const [x1,y1,x2,y2]=pr.L,horiz=Math.abs(y1-y2)<1e-6;
      const my=y=>(sq&&!horiz&&isEdge(y))?Yedge(y):Yin(y);
      if(sq&&!horiz)for(const y of [y1,y2])if(isEdge(y)){if(y===Math.max(y1,y2))clipT=Yedge(y);else clipB=Yedge(y);}
      const a=my(y1),b=my(y2);pts.push([X(x1,a),a],[X(x2,b),b]);
    }else{
      const [cx,cy,rx,ry,a0,a1]=pr.A,n=Math.max(8,Math.ceil(Math.abs(a1-a0)/5));full=Math.abs(a1-a0)>=359;
      for(let i=0;i<=n;i++){const t=(a0+(a1-a0)*i/n)*Math.PI/180,py=Yin(cy+ry*Math.sin(t));pts.push([X(cx+rx*Math.cos(t),py),py]);}
    }
    const flat=[];
    for(let i=0;i<pts.length;i++){
      const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
      const t=(a[0]===b[0]&&a[1]===b[1])?Math.max(wv,wh):thick(b[0]-a[0],b[1]-a[1]);
      flat.push(+pts[i][0].toFixed(1),+pts[i][1].toFixed(1),+(t/(smax*1.3)).toFixed(3));
    }
    out.push({e:0,s:+smax.toFixed(1),a:1,gen:1,c:sq&&!full?'square':'round',ce:freeEnds,clip:(clipT!==null||clipB!==null)?[clipT,clipB]:null,p:flat});
  }
  return out;
}
// mérés: vonalvastagság, kontraszt, végződés, keresztszár egy kész betűből
function analyzeToGeo(ch){
  const g=glyphs[ch];if(!hasInk(g)) return false;
  const cv=renderGlyph(g),bb=g._bbox;if(!bb) return false;
  const dd=cv.getContext('2d').getImageData(0,0,G,G).data,ink=(x,y)=>dd[(y*G+x)*4+3]>127;
  const H=bb.y1-bb.y0+1,W=bb.x1-bb.x0+1,rh=[],rv=[];
  for(let y=bb.y0+Math.floor(H*.2);y<=bb.y1-Math.floor(H*.2);y+=2){let r=0;for(let x=bb.x0;x<=bb.x1+1;x++){if(x<=bb.x1&&ink(x,y))r++;else if(r){if(r<W*.6)rh.push(r);r=0;}}}
  for(let x=bb.x0+Math.floor(W*.15);x<=bb.x1-Math.floor(W*.15);x+=2){let r=0;for(let y=bb.y0;y<=bb.y1+1;y++){if(y<=bb.y1&&ink(x,y))r++;else if(r){if(r<H*.6)rv.push(r);r=0;}}}
  const pct=(a,q)=>{if(!a.length)return null;const s=a.slice().sort((p,q2)=>p-q2);return s[Math.floor((s.length-1)*q)];};
  let wv=pct(rh,0.35)||W*.15,wh=pct(rv,0.35)||wv;if(wh>wv*1.5)wh=wv;
  // végződés: a felső él két sorának szélessége
  const rowW=y=>{let c=0;for(let x=bb.x0;x<=bb.x1;x++)if(ink(x,y))c++;return c;};
  const capR=(rowW(bb.y0+1)+rowW(bb.y1-1))/Math.max(1,rowW(bb.y0+Math.round(wv*.6))+rowW(bb.y1-Math.round(wv*.6)));
  // keresztszár: a középső sávban a legjobban kitöltött sor
  let best=0,by=-1;const cov=[];for(let y=bb.y0+Math.floor(H*.22);y<=bb.y1-Math.floor(H*.22);y++){const c=rowW(y)/W;cov.push([y,c]);if(c>best)best=c;}
  {const band=cov.filter(([,c])=>c>=best*0.92);if(band.length){let y0=band[0][0],acc=[];for(const [y] of band){if(y-y0>3&&acc.length)break;acc.push(y);y0=y;}by=acc.reduce((a,b)=>a+b,0)/acc.length;}}
  const geo=settings.geo,upper=/[A-Z0-9]/.test(ch);
  geo.wv=Math.round(wv/K);geo.contrast=+Math.max(0.3,Math.min(1.3,wh/wv)).toFixed(2);geo.cap=capR>0.72?'square':'round';
  if(best>0.55){const yb=+Math.max(.15,Math.min(.85,((bb.y1-by)-wh/2)/(H-wh))).toFixed(2);if(ch==='A')geo.cb=yb;else{geo.mid=yb;geo.bowl=Math.max(.4,Math.min(.6,yb));}}
  const Hu=H/K,Wu_=W/K;
  if(upper){const r=settings.xh/settings.cap;settings.cap=Math.round(Math.max(300,Math.min(capMax(),Hu)));settings.xh=Math.round(settings.cap*r);if(Hu>capMax()+10)setTimeout(()=>setStatus(`A(z) „${ch}” magasabb, mint ami fölé még ékezet fér. A generált nagybetűk ${capMax()} magasak lesznek. Rajzold kisebbre a betűt, vagy húzd lejjebb az ékezet sávot.`),50);}
  else{const r=settings.cap/settings.xh;settings.xh=Math.round(Hu);settings.cap=Math.round(Math.min(capMax(),Hu*r));}
  const f=GEO_W[ch];if(f) settings.gridW=Math.round(Math.max(150,Math.min(900,Wu_/f)));
  settings.gridLeft=Math.round(bb.x0/K);
  return true;
}
let genT=0;
function generateGeo(chars,{onlyMissing=true}={}){
  let n=0;
  for(const ch of chars){
    const g=getG(ch);if(hasInk(g)&&!g.gen&&!g.comp) continue;if(onlyMissing&&hasInk(g)&&!g.gen) continue;
    const st=buildGeoStrokes(ch);if(!st) continue;
    g.strokes=st;g.img=null;g.imgURL=null;g.gen=true;g.ai=false;g.comp=false;g.gw=Math.max(0.2,GEO_W[ch]||0.2);g.ver++;n++;
  }
  return n;
}
function regenAll(){clearTimeout(genT);genT=setTimeout(()=>{
  const chars=Object.keys(glyphs).filter(c=>glyphs[c].gen);if(!chars.length) return;
  generateGeo(chars,{onlyMissing:false});buildAccentsQuiet();ALL.forEach(updateThumb);redrawEditor();drawPreview();scheduleSave();},220);}

/* ================= ékezetes betűk összerakása ================= */
const MARK_OF={'\u0301':'´','\u0308':'¨','\u030B':'˝','\u0300':'`','\u0302':'ˆ','\u0327':'¸'};
function bboxOf(cv){const d=cv.getContext('2d').getImageData(0,0,G,G).data;let x0=G,x1=-1,y0=G,y1=-1;
  for(let y=0;y<G;y++)for(let x=0;x<G;x++)if(d[(y*G+x)*4+3]>127){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}return x1<0?null:{x0,x1,y0,y1};}
function composeAccent(ch){
  const d=ch.normalize('NFD'),base=d[0],mark=MARK_OF[d.slice(1)];
  if(!mark) return {err:'jel'};
  const gb=glyphs[base];
  if(!hasInk(gb)) return {err:'alap',need:base};
  const ms=markSource(mark);if(!ms) return {err:'jel',need:mark==='˝'?'˝ vagy ´':mark};
  const out=mk(G,G),x=out.getContext('2d'),bsrc=renderGlyph(gb);
  if('ij'.includes(base)){const cut=Math.round(BASE_PX-settings.xh*1.08*K);x.drawImage(bsrc,0,cut,G,G-cut,0,cut,G,G-cut);} // pont nélküli i, j
  else x.drawImage(bsrc,0,0);
  const bb=bboxOf(out),msrc=ms.src,mb=ms.bb;if(!bb||!mb) return {err:'üres'};
  const upper=base!==base.toLowerCase(),below=mark==='¸';
  let dyU=0,sy=1;
  if(upper&&!below){ // nagybetű fölött laposabb (.case) változat, hogy beférjen a sorközbe
    const bot=(BASE_PX-mb.y1)/K,top=(BASE_PX-mb.y0)/K,want=settings.cap+settings.capAccentGap;dyU=want-bot;
    sy=settings.capFlat;const avail=Math.max(settings.accentRoom,945-want);if((top-bot)*sy>avail) sy=Math.max(0.35,avail/(top-bot));
  }
  const mw=mb.x1-mb.x0+1,mh=mb.y1-mb.y0+1,dx=(bb.x0+bb.x1)/2-(mb.x0+mb.x1)/2;
  if(below){ // cedilla: az alapvonal alatt, a betű közepéhez igazítva, a teteje kicsit a betűbe nyúlik
    const top=BASE_PX-Math.max(4,settings.geo.wv*0.25)*K;x.drawImage(msrc,mb.x0,mb.y0,mw,mh,mb.x0+dx,top,mw,mh);
  }else{const bottom=mb.y1+1-dyU*K;x.drawImage(msrc,mb.x0,mb.y0,mw,mh,mb.x0+dx,bottom-mh*sy,mw,mh*sy);}
  const g=getG(ch);pushHist(g);g.strokes=[];g.img=out;g.imgURL=out.toDataURL('image/png');g.comp=true;g.ai=false;g.gw=gb.gw;g.adj=gb.adj;g.lsb=gb.lsb??null;g.rsb=gb.rsb??null;g.ver++;updateThumb(ch);
  return {ok:true};
}
// az ékezetjel forrása: a megrajzolt jel; a dupla akut (˝) ha nincs megrajzolva, két, egymáshoz közeli akutból áll (soha nem a trema átméretezése)
function markSource(mark){
  const gm=glyphs[mark];if(hasInk(gm)){renderGlyph(gm);return gm._bbox?{src:gm._c,bb:gm._bbox}:null;}
  if(mark==='˝'){const ga=glyphs['´'];if(!hasInk(ga))return null;renderGlyph(ga);const b=ga._bbox;if(!b)return null;
    const w=b.x1-b.x0+1,h=b.y1-b.y0+1,k=0.86,cx=(b.x0+b.x1)/2,off=w*0.42,c=mk(G,G),x=c.getContext('2d');
    for(const sg of [-1,1]) x.drawImage(ga._c,b.x0,b.y0,w,h,cx+sg*off-w*k/2,b.y0,w*k,h);
    return {src:c,bb:bboxOf(c)};}
  return null;}
// Œ œ Æ æ: a két betű összeolvasztva, a második egy vonalvastagságnyit ráfut az elsőre
const LIG={'Œ':['O','E'],'œ':['o','e'],'Æ':['A','E'],'æ':['a','e']};
function composeLig(ch){const [a,b]=LIG[ch],ga=glyphs[a],gb=glyphs[b];
  if(!hasInk(ga))return {err:'alap',need:a};if(!hasInk(gb))return {err:'alap',need:b};
  renderGlyph(ga);renderGlyph(gb);const A=ga._bbox,B=gb._bbox;if(!A||!B)return {err:'üres'};
  const ov=Math.max(2,settings.geo.wv*K*0.9),aw=A.x1-A.x0+1,bw=B.x1-B.x0+1,total=aw*0.9+bw-ov,f=Math.min(1,(G-A.x0-8)/total);
  const out=mk(G,G),x=out.getContext('2d');x.drawImage(ga._c,A.x0,0,aw,G,A.x0,0,aw*0.9*f,G);
  x.drawImage(gb._c,B.x0,0,bw,G,A.x0+(aw*0.9-ov)*f,0,bw*f,G);
  const g=getG(ch);pushHist(g);g.strokes=[];g.img=out;g.imgURL=out.toDataURL('image/png');g.comp=true;g.ai=false;g.gen=false;g.src=null;g.gw=(ga.gw+gb.gw)*0.8;g.adj=0;g.lsb=ga.lsb??null;g.rsb=gb.rsb??null;g.ver++;updateThumb(ch);
  return {ok:true};}
const composeAny=ch=>LIG[ch]?composeLig(ch):composeAccent(ch);
function buildAccentsQuiet(){for(const ch of [...SETS.accent.chars,...SETS.accentFr.chars]){const g=glyphs[ch];if(hasInk(g)&&!g.comp)continue;composeAny(ch);}}
function buildAccents(){
  const over=$('#accOver').checked,targets=[...SETS.accent.chars,...SETS.accentFr.chars];let ok=0;const missing=new Set();
  for(const ch of targets){
    const g=glyphs[ch];if(hasInk(g)&&!g.comp&&!over) continue;
    const r=composeAny(ch);if(r.ok) ok++;else if(r.need) missing.add(r.need);
  }
  redrawEditor();drawPreview();scheduleSave();
  setStatus(`${ok} ékezetes betű összerakva.`+(missing.size?` Hiányzik még: ${[...missing].join(' ')}`:''));
}
/* ================= rácsok mentése ================= */
const gridSnapshot=()=>JSON.parse(JSON.stringify({gridW:settings.gridW,gridLeft:settings.gridLeft,cap:settings.cap,xh:settings.xh,desc:settings.desc,els:settings.grid.els}));
function loadGridSnapshot(o){for(const k of ['gridW','gridLeft','cap','xh','desc']) if(typeof o[k]==='number') settings[k]=o[k];settings.grid.els=JSON.parse(JSON.stringify(o.els||[]));selEl=-1;}
function buildSavedGrids(){
  const grp=$('#gSavedGroup');grp.innerHTML='';
  for(const n of Object.keys(settings.savedGrids)){const o=document.createElement('option');o.value='saved:'+n;o.textContent=n;grp.appendChild(o);}
  grp.style.display=Object.keys(settings.savedGrids).length?'':'none';
}

/* ================= betűlista ================= */
const thumbs={};
const MAP_PX=128;
function buildList(){
  // lent: egységes betűválasztó (sima szöveg), a saját betűk a betűtáblán látszanak
  const box=$('#glyphList');box.replaceChildren();
  const map=$('#charMap');map.replaceChildren();
  for(const [k,s] of Object.entries(SETS)){
    const grid=document.createElement('div');grid.className='cells';grid.dataset.name=s.name;
    const mh=document.createElement('h3');mh.textContent=s.name;const mg=document.createElement('div');mg.className='mapGrid';
    for(const ch of s.chars){
      const b=document.createElement('button');b.className='cell';b.setAttribute('aria-label','Betű: '+ch);b.textContent=ch;
      b.onclick=()=>select(ch);grid.appendChild(b);
      const mb=document.createElement('button');mb.className='mcell';mb.setAttribute('aria-label','Betűtábla: '+ch);
      const lab=document.createElement('span');lab.textContent=ch;const c=mk(MAP_PX,MAP_PX);mb.append(lab,c);
      mb.onclick=()=>{select(ch);emit('page','draw');};mg.appendChild(mb);
      thumbs[ch]={b,c,mb};
    }
    box.appendChild(grid);map.append(mh,mg);
  }
}
function updateThumb(ch){
  const t=thumbs[ch];if(!t) return;const g=glyphs[ch],ctx=t.c.getContext('2d');ctx.clearRect(0,0,MAP_PX,MAP_PX);
  for(const el of [t.b,t.mb]){el.classList.toggle('cur',ch===cur);el.classList.toggle('ai',!!(g&&g.ai));el.classList.toggle('gen',!!(g&&(g.gen||g.comp)));el.classList.toggle('ink',hasInk(g));}
  if(!hasInk(g)) return;
  // középre igazítva, közös alapvonallal és méretaránnyal, hogy a betűk egymáshoz mérhetők legyenek
  const src=renderGlyph(g),bb=g._bbox;if(!bb) return;
  const sc=MAP_PX*0.36/(settings.cap*K),cx=(bb.x0+bb.x1)/2,dy=MAP_PX*0.5-(BASE_PX-settings.cap*K*0.5)*sc;
  ctx.drawImage(tinted(src,TK.ink),MAP_PX/2-cx*sc,dy,G*sc,G*sc);
}
function select(ch){
  const old=cur;cur=ch;updateThumb(old);updateThumb(ch);
  $('#bigChar').textContent=ch;emit('select',ch);$('#adj').value=getG(ch).adj;$('#oAdj').textContent=getG(ch).adj;$('#gw1').value=getG(ch).gw;$('#oGw1').textContent=getG(ch).gw;syncSel();
  thumbs[ch]&&thumbs[ch].b.scrollIntoView({block:'nearest',inline:'nearest'});redrawEditor();
}
function step(d){const i=ALL.indexOf(cur);select(ALL[(i+d+ALL.length)%ALL.length]);}

/* ================= szerkesztő ================= */
const ed=$('#editor'),ectx=ed.getContext('2d');let edScale=1,live=null,work=mk(G,G);
function sizeEditor(){
  const r=ed.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);
  ed.width=Math.round(r.width*dpr);ed.height=Math.round(r.height*dpr);edScale=ed.width/G;redrawEditor();
}
function redrawEditor(){
  const c=ectx;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,ed.width,ed.height);c.setTransform(edScale,0,0,edScale,0,0);
  c.lineWidth=1/edScale*1.2;c.font='10px "IBM Plex Mono",monospace';
  const g=getG(cur);
  if(settings.grid.show) drawGrid(c,g,TK.grid,1/edScale*1.1,tool==='grid',redA(.45));
  for(const gd of guides()){const y=BASE_PX-gd.u*K;if(!settings.grid.show){c.strokeStyle=redA(gd.u===0?.7:.45);c.setLineDash(gd.dash?[6,5]:[]);c.beginPath();c.moveTo(0,y);c.lineTo(G,y);c.stroke();}}
  c.setLineDash([]);
  // túlnyúlás-zóna: a kerek betűk ennyivel lóghatnak az alapvonal alá és a nagybetű-vonal fölé
  {const os=overshoot()*K;c.fillStyle=redA(.10);c.fillRect(0,BASE_PX,G,os);c.fillRect(0,BASE_PX-settings.cap*K-os,G,os);c.fillRect(0,BASE_PX-settings.xh*K-os,G,os*0.7);}
  // a betű középvonala
  {const cx=(settings.gridLeft+Wu(g)/2)*K;c.strokeStyle=redA(.35);c.setLineDash([4/edScale*2,4/edScale*2]);c.beginPath();c.moveTo(cx,0);c.lineTo(cx,G);c.stroke();c.setLineDash([]);}
  if(settings.bgLetter){c.fillStyle='rgba(20,20,18,0.06)';c.font=`${Math.round(settings.cap*K*1.38)}px "Syne","Futura",sans-serif`;c.textBaseline='alphabetic';c.fillText(SETS.marks.chars.includes(cur)&&cur!=='¸'?'o':cur,settings.gridLeft*K,BASE_PX);if(SETS.marks.chars.includes(cur)){c.fillStyle='rgba(176,141,60,.18)';c.fillText(cur,settings.gridLeft*K,BASE_PX);}}
  {const y0=BASE_PX-(settings.cap+settings.capAccentGap)*K,y1=BASE_PX-(settings.cap+settings.capAccentGap+settings.accentRoom)*K;
    c.fillStyle='rgba(181,70,47,.06)';c.fillRect(0,y1,G,y0-y1);c.strokeStyle='rgba(181,70,47,.4)';c.setLineDash([2,4]);
    c.beginPath();c.moveTo(0,y1);c.lineTo(G,y1);c.stroke();c.setLineDash([]);
    if(y1<2){c.fillStyle='rgba(181,70,47,.9)';c.fillText('nem fér ki az ékezet: alacsonyabb nagybetű kell',6,12);}}
  const base=renderGlyph(g);
  if(live){const w=work.getContext('2d');w.clearRect(0,0,G,G);w.drawImage(base,0,0);drawStroke(w,live);c.drawImage(tinted(work,TK.ink),0,0);}
  else c.drawImage(tinted(base,TK.ink),0,0);
  if(compareOn) drawCompare(c,g);
  // szélesség jelölése
  const t=g._bbox;c.strokeStyle='rgba(20,20,18,.45)';c.setLineDash([3,4]);
  const vline=x=>{c.beginPath();c.moveTo(x,0);c.lineTo(x,G);c.stroke();};
  if(settings.grid.adv){vline((settings.gridLeft-settings.side)*K);vline((settings.gridLeft+Wu(g)+settings.side+g.adj)*K);}
  else if(t) vline(t.x1+settings.side*K+g.adj*K);
  c.setLineDash([]);
  if(tool==='xform'){const b=xfBox(g);if(b){const lw=1/edScale*1.4,hs=5/edScale*2;c.strokeStyle='#b5462f';c.lineWidth=lw;c.setLineDash([4/edScale*2,3/edScale*2]);
    c.strokeRect(b.x0,b.y0,b.x1-b.x0,b.y1-b.y0);c.setLineDash([]);c.fillStyle='#f7f4ec';
    for(const h of HANDLES){const [hx,hy]=hpos(b,h);c.fillRect(hx-hs/2,hy-hs/2,hs,hs);c.strokeRect(hx-hs/2,hy-hs/2,hs,hs);}}}
  if(tool==='node'){const r=4/edScale*1.2;c.lineWidth=1.5/edScale*1.2;c.strokeStyle=TK.red;c.fillStyle=TK.sheet;
    for(const nd of nodeList(g)){c.beginPath();c.arc(nd.x,nd.y,r,0,7);c.fill();c.stroke();}}
  if(poly){c.strokeStyle=TK.red;c.lineWidth=1.5/edScale*1.2;c.beginPath();poly.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));if(polyHover)c.lineTo(...polyHover);c.stroke();
    c.fillStyle=TK.sheet;for(const [x,y] of poly){c.beginPath();c.arc(x,y,4/edScale*1.2,0,7);c.fill();c.stroke();}}
  if(live&&live.line){c.fillStyle='#b5462f';for(const i of [0,3]){c.beginPath();c.arc(live.p[i],live.p[i+1],4/edScale*2,0,7);c.fill();}}
}
const toG=e=>{const r=ed.getBoundingClientRect();return [(e.clientX-r.left)/r.width*G,(e.clientY-r.top)/r.height*G];};
let raf=0;const reqDraw=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;redrawEditor();});};
let drag=null;
const tolG=()=>12*G/ed.getBoundingClientRect().width;
/* ================= összevetés (rajzolt vs. generált) ================= */
let compareOn=false,cmpCache=null;
const overshoot=()=>Math.round(settings.cap*0.015);
function compareInfo(ch){
  const g=glyphs[ch];if(!hasInk(g)||g.gen)return null;
  const st=buildGeoStrokes(ch);if(!st)return null;
  const key=[g.ver,JSON.stringify(settings.geo),settings.cap,settings.xh,settings.gridW,g.gw].join('|');
  if(cmpCache&&cmpCache.key===key&&cmpCache.ch===ch)return cmpCache;
  const c=mk(G,G),x=c.getContext('2d');for(const s of st)drawStroke(x,s);
  const loops=traceBinary(glyphBinaryOf(c),G,G).map(l=>rdpClosed(l,1.2)).filter(l=>l.length>=3);
  const a=shapeStats(renderGlyph(g)),b=shapeStats(c);
  const diff=[];if(a&&b){
    diff.push(['vastagság',Math.round((b.weight-a.weight)/K)]);
    diff.push(['szélesség',Math.round((b.w-a.w)/K)]);
    diff.push(['magasság',Math.round((b.h-a.h)/K)]);
    diff.push(['optikai súly',Math.round((b.dens-a.dens)*100)+'%']);}
  cmpCache={key,ch,c,loops,diff};return cmpCache;
}
function drawCompare(ctx,g){const ci=compareInfo(cur);if(!ci)return;
  ctx.drawImage(tinted(ci.c,TK.red,.35),0,0);
  ctx.strokeStyle=TK.red;ctx.lineWidth=1/edScale*1.2;ctx.setLineDash([4/edScale*1.2,3/edScale*1.2]);
  for(const l of ci.loops){ctx.beginPath();l.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();ctx.stroke();}ctx.setLineDash([]);}
function glyphBinaryOf(c){const d=c.getContext('2d').getImageData(0,0,G,G).data,b=new Uint8Array(G*G);for(let i=0;i<G*G;i++)b[i]=d[i*4+3]>127?1:0;return b;}
// alak-statisztika: vonalvastagság (2·terület/kerület), befoglaló doboz, tintasűrűség
function shapeStats(c){const d=c.getContext('2d').getImageData(0,0,G,G).data;let A=0,P=0,x0=G,x1=-1,y0=G,y1=-1;
  for(let i=0;i<G*G;i++){if(d[i*4+3]<128)continue;A++;const x=i%G,y=(i/G)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
    if(x===0||x===G-1||y===0||y===G-1||d[(i-1)*4+3]<128||d[(i+1)*4+3]<128||d[(i-G)*4+3]<128||d[(i+G)*4+3]<128)P++;}
  if(!A)return null;const w=x1-x0+1,h=y1-y0+1;return {weight:2*A/Math.max(1,P),w,h,dens:A/(w*h),x0,x1,y0,y1};}

/* ================= kontúr (O) és pont-szerkesztés (A) ================= */
let poly=null,polyHover=null,nodeDrag=null;
function polyPoint(x,y,g){return settings.grid.snap?snapPoint(x,y,g,tolG()):[x,y];}
function polyClose(){if(!poly||poly.length<3){poly=null;redrawEditor();return;}
  const g=getG(cur);pushHist(g);g.strokes.push({e:0,fill:1,s:2,a:0,p:poly.flatMap(([x,y])=>[+x.toFixed(1),+y.toFixed(1),1])});
  poly=null;polyHover=null;g.comp=false;g.gen=false;g.src=null;g.ver++;changed(cur);setStatus('Kontúr lezárva és kitöltve.');}
function nodeList(g){const out=[];g.strokes.forEach((s,si)=>{if(s.e)return;const n=s.p.length/3,pts=[];for(let i=0;i<n;i++)pts.push({x:s.p[i*3],y:s.p[i*3+1],i});
  const idx=(n<=16?pts:rdpOpen(pts,2.5)).map(q=>q.i);for(const i of idx)out.push({si,i,x:s.p[i*3],y:s.p[i*3+1],nb:idx});});return out;}
function nodeHit(x,y,g){const t=tolG()*0.8;let best=null,bd=t;for(const nd of nodeList(g)){const d=Math.hypot(nd.x-x,nd.y-y);if(d<bd){bd=d;best=nd;}}return best;}
function nodeMove(dx,dy){const g=getG(cur),nd=nodeDrag.nd,s=g.strokes[nd.si],o=nodeDrag.orig,n=o.length/3;
  const a=Math.max(-1,...nd.nb.filter(k=>k<nd.i)),b=Math.min(n,...nd.nb.filter(k=>k>nd.i));const p=o.slice();
  for(let k=Math.max(0,a+1);k<=Math.min(n-1,b-1);k++){const w=k===nd.i?1:k<nd.i?(k-a)/(nd.i-a):(b-k)/(b-nd.i);p[k*3]=+(o[k*3]+dx*w).toFixed(1);p[k*3+1]=+(o[k*3+1]+dy*w).toFixed(1);}
  g.strokes=g.strokes.map((q,i)=>i===nd.si?{...q,p}:q);g.ver++;}

/* ================= formázás (kicsinyítés / nagyítás / széthúzás / mozgatás) ================= */
let xf=null;
const HANDLES=['nw','n','ne','e','se','s','sw','w'];
function hpos(b,h){const mx=(b.x0+b.x1)/2,my=(b.y0+b.y1)/2;return [h.includes('w')?b.x0:h.includes('e')?b.x1:mx,h.includes('n')?b.y0:h.includes('s')?b.y1:my];}
function xfBox(g){const bb=g._bbox;return bb?{x0:bb.x0,y0:bb.y0,x1:bb.x1+1,y1:bb.y1+1}:null;}
function xfHit(x,y,g){const b=xfBox(g);if(!b)return null;const t=tolG();
  for(const h of HANDLES){const [hx,hy]=hpos(b,h);if(Math.abs(x-hx)<t&&Math.abs(y-hy)<t)return h;}
  return (x>b.x0-t/2&&x<b.x1+t/2&&y>b.y0-t/2&&y<b.y1+t/2)?'move':null;}
const XF_CURSOR={nw:'nwse-resize',se:'nwse-resize',ne:'nesw-resize',sw:'nesw-resize',n:'ns-resize',s:'ns-resize',e:'ew-resize',w:'ew-resize',move:'move'};
function xfApply(st,ox,nb){
  // régi keret → új keret: x' = nb.x0 + (x-ox.x0)*sx
  const sx=(nb.x1-nb.x0)/(ox.x1-ox.x0),sy=(nb.y1-nb.y0)/(ox.y1-ox.y0),tx=nb.x0-ox.x0*sx,ty=nb.y0-ox.y0*sy;
  const g=getG(cur);
  g.strokes=st.strokes.map(s=>{const p=s.p.slice();for(let i=0;i<p.length;i+=3){p[i]=+(p[i]*sx+tx).toFixed(1);p[i+1]=+(p[i+1]*sy+ty).toFixed(1);}
    const o={...s,p};if(s.clip)o.clip=s.clip.map(v=>v==null?v:v*sy+ty);return o;});
  if(st.img){const c=mk(G,G);c.getContext('2d').drawImage(st.img,tx,ty,G*sx,G*sy);g.img=c;}
  g.ver++;
}
function xfDrag(x,y,shift){
  const o=xf.box,h=xf.h,dx=x-xf.x,dy=y-xf.y,nb={...o},min=4;
  if(h==='move'){nb.x0+=dx;nb.x1+=dx;nb.y0+=dy;nb.y1+=dy;}
  else{
    if(h.includes('w'))nb.x0=Math.min(o.x0+dx,o.x1-min);if(h.includes('e'))nb.x1=Math.max(o.x1+dx,o.x0+min);
    if(h.includes('n'))nb.y0=Math.min(o.y0+dy,o.y1-min);if(h.includes('s'))nb.y1=Math.max(o.y1+dy,o.y0+min);
    if(shift){ // arányos: a nagyobb elmozdulás dönt, a szemközti oldal/sarok áll
      const w0=o.x1-o.x0,h0=o.y1-o.y0;let k=h.length===2?Math.max((nb.x1-nb.x0)/w0,(nb.y1-nb.y0)/h0):(h==='n'||h==='s')?(nb.y1-nb.y0)/h0:(nb.x1-nb.x0)/w0;
      const nw=w0*k,nh=h0*k,cx=(o.x0+o.x1)/2,cy=(o.y0+o.y1)/2;
      if(h.includes('w'))nb.x0=o.x1-nw;else if(h.includes('e'))nb.x1=o.x0+nw;else{nb.x0=cx-nw/2;nb.x1=cx+nw/2;}
      if(h.includes('n'))nb.y0=o.y1-nh;else if(h.includes('s'))nb.y1=o.y0+nh;else{nb.y0=cy-nh/2;nb.y1=cy+nh/2;}
    }
  }
  xfApply(xf.st,o,nb);xf.nb=nb;
}

ed.addEventListener('pointerdown',e=>{
  if(e.pointerType==='pen') sawPen=true;
  if(e.pointerType==='touch'&&(settings.penOnly||sawPen)) return;
  e.preventDefault();
  const [x,y]=toG(e),g=getG(cur);
  if(tool==='grid'){const h=hitGrid(x,y,g,tolG());selEl=h?h.p.i:-1;drag=h?{h,x,y,id:e.pointerId}:null;if(h)ed.setPointerCapture(e.pointerId);syncSel();redrawEditor();return;}
  if(tool==='fill'){fillRegion(x,y,g);return;}
  if(tool==='poly'){const q=polyPoint(x,y,g);
    if(poly&&poly.length>=3&&Math.hypot(q[0]-poly[0][0],q[1]-poly[0][1])<tolG()){polyClose();return;}
    (poly||(poly=[])).push(q);if(e.detail>=2&&poly.length>=3){polyClose();return;}setStatus('Kattints a következő pontra. Lezárás: az első pontra kattintva, dupla kattintással vagy Enterrel. Esc: elvet.');redrawEditor();return;}
  if(tool==='node'){const nd=nodeHit(x,y,g);if(!nd){setStatus(g.strokes.length?'Fogj meg egy piros pontot.':'Ennek a betűnek nincsenek szerkeszthető pontjai (kép-alapú betű).');return;}
    ed.setPointerCapture(e.pointerId);pushHist(g);nodeDrag={nd,x,y,id:e.pointerId,orig:g.strokes[nd.si].p.slice()};return;}
  if(tool==='xform'){const h=xfHit(x,y,g);if(!h){setStatus(hasInk(g)?'Fogd meg a keretet vagy a sarkait.':'Ezen a lapon még nincs betű.');return;}
    ed.setPointerCapture(e.pointerId);pushHist(g);xf={h,x,y,id:e.pointerId,box:xfBox(g),st:{strokes:g.strokes.slice(),img:g.img}};return;}
  ed.setPointerCapture(e.pointerId);
  if(tool==='line'){const s=settings.grid.snap?snapPoint(x,y,g,tolG()):[x,y];live={e:0,s:settings.size,a:0,line:1,p:[+s[0].toFixed(1),+s[1].toFixed(1),0.8,+s[0].toFixed(1),+s[1].toFixed(1),0.8],id:e.pointerId};reqDraw();return;}
  const pr=e.pointerType==='pen'?(e.pressure||0.5):0.65;
  live={e:tool==='erase'?1:0,s:tool==='erase'?settings.size*1.6:settings.size,a:tool==='erase'?0:settings.pa,p:[+x.toFixed(1),+y.toFixed(1),+pr.toFixed(2)],id:e.pointerId};reqDraw();
});
ed.addEventListener('pointermove',e=>{
  if(tool==='poly'&&poly){const [x,y]=toG(e);polyHover=polyPoint(x,y,getG(cur));reqDraw();return;}
  if(tool==='node'){const [x,y]=toG(e);if(nodeDrag&&e.pointerId===nodeDrag.id){nodeMove(x-nodeDrag.x,y-nodeDrag.y);reqDraw();return;}
    ed.style.cursor=nodeHit(x,y,getG(cur))?'grab':'default';return;}
  if(tool==='xform'){const [x,y]=toG(e);
    if(xf&&e.pointerId===xf.id){xfDrag(x,y,e.shiftKey);reqDraw();return;}
    const h=xfHit(x,y,getG(cur));ed.style.cursor=h?XF_CURSOR[h]:'default';return;}
  if(drag&&e.pointerId===drag.id){const [x,y]=toG(e);dragGrid(drag.h,x-drag.x,y-drag.y,getG(cur));drag.x=x;drag.y=y;syncSel();syncControls();reqDraw();scheduleSave();return;}
  if(!live||e.pointerId!==live.id) return;
  if(live.line){const [x,y]=toG(e),s=settings.grid.snap?snapPoint(x,y,getG(cur),tolG()):[x,y];live.p[3]=+s[0].toFixed(1);live.p[4]=+s[1].toFixed(1);reqDraw();return;}
  for(const ev of (e.getCoalescedEvents?e.getCoalescedEvents():[e])){
    const [x,y]=toG(ev),pr=ev.pointerType==='pen'?(ev.pressure||0.5):0.65,n=live.p.length;
    if(Math.hypot(x-live.p[n-3],y-live.p[n-2])<0.8) continue;
    live.p.push(+x.toFixed(1),+y.toFixed(1),+pr.toFixed(2));
  }
  reqDraw();
});
const endStroke=e=>{
  if(nodeDrag&&e.pointerId===nodeDrag.id){const g=getG(cur);g.gen=false;g.comp=false;g.src=null;nodeDrag=null;changed(cur);return;}
  if(xf&&e.pointerId===xf.id){const g=getG(cur);
    if(xf.nb){if(g.img)g.imgURL=g.img.toDataURL('image/png');g.gen=false;g.comp=false;changed(cur);
      const b=xf.box,n=xf.nb;setStatus(`Új méret: ${Math.round((n.x1-n.x0)/(b.x1-b.x0)*100)}% × ${Math.round((n.y1-n.y0)/(b.y1-b.y0)*100)}%. Shift: arányos.`);}
    else g.hist.pop();
    xf=null;return;}
  if(drag&&e.pointerId===drag.id){drag=null;ALL.forEach(updateThumb);drawPreview();return;}
  if(!live||e.pointerId!==live.id) return;
  if(live.line&&Math.hypot(live.p[3]-live.p[0],live.p[4]-live.p[1])<1){live=null;redrawEditor();return;}
  const g=getG(cur);pushHist(g);delete live.id;delete live.line;g.comp=false;g.gen=false;g.src=null;g.strokes.push(live);live=null;g.ver++;
  if(g.ai&&!g.strokes.some(s=>s.ai)) g.ai=false;changed(cur);
};
ed.addEventListener('pointerup',endStroke);ed.addEventListener('pointercancel',endStroke);
function pushHist(g){g.hist.push({strokes:g.strokes.slice(),img:g.img,imgURL:g.imgURL,ai:g.ai});if(g.hist.length>60)g.hist.shift();}
function changed(ch){updateThumb(ch);redrawEditor();drawPreview();scheduleSave();}

/* ================= előnézet (bitmapből, gyors) ================= */
function drawPreview(){
  const cv=$('#preview'),r=cv.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);
  cv.width=Math.max(1,r.width*dpr);cv.height=Math.max(1,r.height*dpr);
  const c=cv.getContext('2d'),s=cv.height/G;c.clearRect(0,0,cv.width,cv.height);
  let x=8*dpr,prev=null;
  for(const ch of $('#previewText').value){x+=(prev?(settings.kerning[prev+ch]||0):0)*K*s;prev=ch;
    if(ch===' '){x+=settings.space*K*s;continue;}
    const g=glyphs[ch];
    if(!hasInk(g)){c.fillStyle='rgba(20,20,18,.10)';c.fillRect(x,BASE_PX*s-500*K*s,250*K*s,500*K*s);x+=(250+settings.side*2+settings.tracking)*K*s;continue;}
    const b=renderGlyph(g),bb=g._bbox;if(!bb) continue;
    if(settings.grid.adv){
      const sx0=(settings.gridLeft-settings.side)*K,sw=(Wu(g)+2*settings.side+g.adj)*K,sx=Math.max(0,sx0),w=Math.min(G-sx,sw-(sx-sx0));
      if(w>0) c.drawImage(b,sx,0,w,G,x+(sx-sx0)*s,0,w*s,G*s);x+=sw*s+settings.tracking*K*s;continue;
    }
    const L=g.lsb??settings.side,R=g.rsb??settings.side;
    x+=L*K*s;c.drawImage(b,bb.x0,0,bb.x1-bb.x0+1,G,x,0,(bb.x1-bb.x0+1)*s,G*s);
    x+=(bb.x1-bb.x0+1+(R+g.adj+settings.tracking)*K)*s;
  }
}

/* ================= AI kiegészítés ================= */
function sampleSheet(chars){
  const cols=4,cell=220,lab=26,rows=Math.ceil(chars.length/cols),c=mk(cols*cell,rows*(cell+lab)),x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
  chars.forEach((ch,i)=>{
    const ox=(i%cols)*cell,oy=Math.floor(i/cols)*(cell+lab),s=cell/G;
    x.strokeStyle='#d6dde2';x.lineWidth=1;x.strokeRect(ox+.5,oy+.5,cell-1,cell-1);
    for(const gd of guides()){const y=oy+(BASE_PX-gd.u*K)*s;x.strokeStyle=gd.u===0?'#8fc3d6':'#d3e6ee';x.beginPath();x.moveTo(ox,y);x.lineTo(ox+cell,y);x.stroke();}
    x.drawImage(renderGlyph(glyphs[ch]),ox,oy,cell,cell);
    x.fillStyle='#c0392b';x.font='18px sans-serif';x.fillText('"'+ch+'"',ox+6,oy+cell+19);
  });
  return c.toDataURL('image/png').split(',')[1];
}
const aiSys=()=>`You are a type designer extending a hand-drawn alphabet. You receive an image of sample glyphs (label under each cell) and must draw NEW glyphs in exactly the same style: same slant, proportions, roundness, letter width, terminals and quirks.
Coordinate system for your output: each glyph lives in a 1200x1200 box, x to the right, y DOWNWARD. Baseline y=950. Capital height top y=${950-settings.cap}. Lowercase x-height top y=${950-settings.xh}. Descenders bottom about y=${950-settings.desc}. Accents sit above the cap height for capitals and above the x-height for lowercase. Glyphs start around x=${settings.gridLeft}; a normal letter is about ${settings.gridW} wide, narrow letters (i, l, I) and wide ones (m, w, M, W) scale accordingly.
Draw each glyph as CENTERLINE pen strokes (the pen path, not outlines). Each stroke is a polyline of 3-16 points, enough to describe curves smoothly. Use as many strokes as a person would lift the pen.
Reply with ONLY a JSON object, no markdown: {"X":[[[x,y],[x,y],...],[[x,y],...]], "Y":[...]} with one key per requested character, integer coordinates.`;
let aiRunning=false;
async function aiFill(){
  if(aiRunning){aiRunning=false;return;}
  const drawn=ALL.filter(ch=>hasInk(glyphs[ch])&&!glyphs[ch].ai);
  if(!drawn.length){setStatus('Rajzolj vagy importálj legalább egy betűt, hogy az AI lássa a stílusodat.');return;}
  const setKey=$('#aiSet').value,pool=setKey==='all'?ALL.filter(c=>!SETS.punct.chars.includes(c)&&!SETS.marks.chars.includes(c)):[...SETS[setKey].chars];
  const todo=pool.filter(ch=>!hasInk(glyphs[ch]));
  if(!todo.length){setStatus('Ebben a készletben már minden betű megvan.');return;}
  const samples=drawn.sort((a,b)=>('HnoagRS'.includes(b)?1:0)-('HnoagRS'.includes(a)?1:0)).slice(0,12);
  const img=sampleSheet(samples);
  const sizes=samples.flatMap(ch=>glyphs[ch].strokes.filter(s=>!s.e).map(s=>s.s));
  // képből importált betűknél a vonalvastagságot a terület/kerület arányból becsüli
  for(const ch of samples){const g=glyphs[ch];if(g.strokes.some(s=>!s.e))continue;const d=renderGlyph(g).getContext('2d').getImageData(0,0,G,G).data;let A=0,P=0;
    for(let i=0;i<G*G;i++){if(d[i*4+3]<128)continue;A++;const x=i%G;if(x===0||x===G-1||i<G||i>=G*G-G||d[(i-1)*4+3]<128||d[(i+1)*4+3]<128||d[(i-G)*4+3]<128||d[(i+G)*4+3]<128)P++;}
    if(P) sizes.push(Math.max(2,Math.min(80,2*A/P)));}
  const pen=sizes.length?sizes.sort((a,b)=>a-b)[Math.floor(sizes.length/2)]:settings.size;
  if(drawn.length<3) setStatus(`Csak ${drawn.length} minta van, az eredmény vázlat lesz.`);
  const btn=$('#aiBtn');aiRunning=true;btn.textContent='Leállítás';let done=0,fail=0;
  for(let i=0;i<todo.length&&aiRunning;i+=4){
    const batch=todo.slice(i,i+4);setStatus(`AI rajzol: ${batch.join(' ')} (${done}/${todo.length})`);
    try{
      const uk=(()=>{try{return localStorage.getItem('ductus.anthropicKey')||''}catch{return ''}})();
      const r=await fetch('/api/ai-fill',{method:'POST',headers:{'Content-Type':'application/json',...(uk?{'x-anthropic-key':uk}:{})},
        body:JSON.stringify({system:aiSys(),image:img,text:`Sample glyphs shown: ${samples.join(' ')}. Draw these characters in the same style: ${batch.map(c=>JSON.stringify(c)).join(', ')}.`})});
      const data=await r.json();if(data.needKey){setStatus(data.error);window.dispatchEvent(new Event('ductus:needkey'));aiRunning=false;break;}if(!r.ok) throw new Error(data.error||r.status);const txt=(data.text||'').replace(/```json|```/g,'');
      const obj=JSON.parse(txt.slice(txt.indexOf('{'),txt.lastIndexOf('}')+1));
      for(const ch of batch){
        const strokes=obj[ch];if(!Array.isArray(strokes)){fail++;continue;}
        const g=getG(ch);if(hasInk(g)) continue;
        g.strokes=strokes.filter(Array.isArray).map(st=>({e:0,s:pen,a:0.3,ai:1,p:st.filter(q=>Array.isArray(q)&&q.length>=2).flatMap(([x,y])=>[+(x*K).toFixed(1),+(y*K).toFixed(1),0.7])})).filter(s=>s.p.length);
        if(g.strokes.length){g.ai=true;g.ver++;updateThumb(ch);done++;}else fail++;
      }
    }catch(e){console.error(e);fail+=batch.length;}
  }
  aiRunning=false;btn.textContent='Rajzolja meg a többit';redrawEditor();drawPreview();scheduleSave();
  setStatus(`AI kész: ${done} betű${fail?`, ${fail} nem sikerült (próbáld újra)`:''}. Nézd át és rajzold át, ami nem stimmel.`);
}

/* ================= képből import ================= */
let impImg=null,impMode='free',impResult=null;
const TPL={cell:G,cols:6,margin:64,head:150};
function tplSize(setKey){const n=SETS[setKey].chars.length,rows=Math.ceil(n/TPL.cols);return {w:TPL.cols*TPL.cell+TPL.margin*2,h:rows*TPL.cell+TPL.margin*2+TPL.head,rows};}
function makeTemplate(setKey){
  const s=SETS[setKey],{w,h}=tplSize(setKey),c=mk(w,h),x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,w,h);
  x.fillStyle='#b7c3cb';x.font='600 44px "Avenir Next",sans-serif';x.fillText(`Ductus sablon: ${s.name}`,TPL.margin,TPL.margin+40);
  x.font='28px "Avenir Next",sans-serif';x.fillText('Rajzolj a cellákba, a kék alapvonalra ültetve. A teljes vásznat exportáld, ne vágd körbe.',TPL.margin,TPL.margin+88);
  [...s.chars].forEach((ch,i)=>{
    const ox=TPL.margin+(i%TPL.cols)*TPL.cell,oy=TPL.margin+TPL.head+Math.floor(i/TPL.cols)*TPL.cell;
    x.strokeStyle='#d2dde4';x.lineWidth=2;x.strokeRect(ox+1,oy+1,TPL.cell-2,TPL.cell-2);
    x.save();x.beginPath();x.rect(ox+4,oy+4,TPL.cell-8,TPL.cell-8);x.clip();x.translate(ox,oy);
    if(settings.grid.show) drawGrid(x,getG(ch),'#efd6e1',2,false,'#d4e8f0');x.restore();
    for(const gd of guides()){const y=oy+BASE_PX-gd.u*K;x.strokeStyle=gd.u===0?'#9fd0e4':'#d4e8f0';x.lineWidth=gd.u===0?3:2;x.setLineDash(gd.dash?[10,8]:[]);x.beginPath();x.moveTo(ox+4,y);x.lineTo(ox+TPL.cell-4,y);x.stroke();}
    x.setLineDash([]);x.fillStyle='#c3ccd2';x.font='34px "Avenir Next",sans-serif';x.fillText(ch,ox+14,oy+44);
  });
  return c;
}
function binarize(id,thr,inv){
  const d=id.data,n=id.width*id.height,b=new Uint8Array(n);
  for(let i=0;i<n;i++){const a=d[i*4+3]/255,l=(0.299*d[i*4]+0.587*d[i*4+1]+0.114*d[i*4+2])/255;const L=a<0.2?1:l;b[i]=a>0.2&&(inv?L>thr:L<thr)?1:0;}
  return b;
}
function components(bin,W,H){
  const lab=new Int32Array(W*H),stack=new Int32Array(W*H),comps=[];let id=0;
  for(let i=0;i<W*H;i++){
    if(!bin[i]||lab[i]) continue;id++;let sp=0;stack[sp++]=i;lab[i]=id;
    const c={id,x0:W,x1:0,y0:H,y1:0,n:0};
    while(sp){const p=stack[--sp],x=p%W,y=(p/W)|0;c.n++;if(x<c.x0)c.x0=x;if(x>c.x1)c.x1=x;if(y<c.y0)c.y0=y;if(y>c.y1)c.y1=y;
      if(x>0&&bin[p-1]&&!lab[p-1]){lab[p-1]=id;stack[sp++]=p-1;}if(x<W-1&&bin[p+1]&&!lab[p+1]){lab[p+1]=id;stack[sp++]=p+1;}
      if(y>0&&bin[p-W]&&!lab[p-W]){lab[p-W]=id;stack[sp++]=p-W;}if(y<H-1&&bin[p+W]&&!lab[p+W]){lab[p+W]=id;stack[sp++]=p+W;}}
    comps.push(c);
  }
  return {lab,comps};
}
function groupBlobs(comps,W,H){
  const minN=Math.max(14,W*H*0.00002);
  const cs=comps.filter(c=>c.n>=minN).sort((a,b)=>b.n-a.n),blobs=[];
  for(const c of cs){
    const cw=c.x1-c.x0+1;
    const host=blobs.find(b=>{const ov=Math.min(b.x1,c.x1)-Math.max(b.x0,c.x0);const bh=b.y1-b.y0+1;
      const gap=Math.max(0,Math.max(b.y0,c.y0)-Math.min(b.y1,c.y1));return ov>0.45*Math.min(cw,b.x1-b.x0+1)&&gap<0.7*bh;});
    if(host){host.ids.push(c.id);host.x0=Math.min(host.x0,c.x0);host.x1=Math.max(host.x1,c.x1);host.y0=Math.min(host.y0,c.y0);host.y1=Math.max(host.y1,c.y1);}
    else blobs.push({ids:[c.id],x0:c.x0,x1:c.x1,y0:c.y0,y1:c.y1,core:c});
  }
  const rows=[];
  for(const b of blobs.slice().sort((a,b)=>a.core.y0-b.core.y0)){
    const h=b.core.y1-b.core.y0+1;
    const row=rows.find(r=>Math.min(r.y1,b.core.y1)-Math.max(r.y0,b.core.y0)>0.4*h);
    if(row){row.items.push(b);row.y0=Math.min(row.y0,b.core.y0);row.y1=Math.max(row.y1,b.core.y1);}else rows.push({y0:b.core.y0,y1:b.core.y1,items:[b]});
  }
  rows.sort((a,b)=>a.y0-b.y0);
  const med=a=>{const s=a.slice().sort((x,y)=>x-y);return s[Math.floor(s.length/2)];};
  rows.forEach(r=>{r.items.sort((a,b)=>a.x0-b.x0);r.base=med(r.items.map(b=>b.core.y1));});
  return rows;
}
function blobCanvas(lab,W,b){
  const set=new Set(b.ids),w=b.x1-b.x0+1,h=b.y1-b.y0+1,c=mk(w,h),x=c.getContext('2d'),id=x.createImageData(w,h);
  for(let y=0;y<h;y++)for(let xx=0;xx<w;xx++){if(set.has(lab[(y+b.y0)*W+xx+b.x0])){const k=(y*w+xx)*4;id.data[k+3]=255;}}
  x.putImageData(id,0,0);return c;
}
function processImport(){
  const cv=$('#impCanvas'),ctx=cv.getContext('2d');impResult=null;$('#impBtn').disabled=true;
  if(!impImg){ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);return;}
  const thr=+$('#thr').value,inv=$('#inv').checked;
  if(impMode==='grid'){
    const setKey=$('#tplSet').value,{w,h}=tplSize(setKey);cv.width=w;cv.height=h;
    ctx.drawImage(impImg,0,0,w,h);const id=ctx.getImageData(0,0,w,h),bin=binarize(id,thr,inv);
    const chars=[...SETS[setKey].chars],cells=[];
    const ov=ctx.createImageData(w,h);for(let i=0;i<w*h;i++)if(bin[i]){ov.data[i*4]=31;ov.data[i*4+1]=36;ov.data[i*4+2]=33;ov.data[i*4+3]=255;}
    ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);const oc=mk(w,h);oc.getContext('2d').putImageData(ov,0,0);ctx.drawImage(oc,0,0);
    chars.forEach((ch,i)=>{
      const ox=TPL.margin+(i%TPL.cols)*TPL.cell,oy=TPL.margin+TPL.head+Math.floor(i/TPL.cols)*TPL.cell,pad=8;
      const c=mk(G,G),cx=c.getContext('2d'),gi=cx.createImageData(G,G);let ink=0;
      for(let y=pad;y<G-pad;y++)for(let x=pad;x<G-pad;x++){if(bin[(oy+y)*w+ox+x]){gi.data[(y*G+x)*4+3]=255;ink++;}}
      cx.putImageData(gi,0,0);
      ctx.strokeStyle=ink>40?'#3f8f7f':'#d2dde4';ctx.lineWidth=3;ctx.strokeRect(ox+2,oy+2,TPL.cell-4,TPL.cell-4);
      if(ink>40) cells.push({ch,c});
    });
    impResult=cells;
    $('#impInfo').textContent=cells.length?`${cells.length} kitöltött cellát találtam. A zöld keretesek kerülnek be.`:'Nem találtam rajzot a cellákban. Állíts a küszöbön, vagy ellenőrizd, hogy a teljes sablont exportáltad-e.';
  }else if(impMode==='single'){
    const ch=[...$('#singleCh').value.trim()][0];
    const sc=Math.min(1,1600/Math.max(impImg.width,impImg.height)),W=Math.round(impImg.width*sc),H=Math.round(impImg.height*sc);
    cv.width=W;cv.height=H;ctx.drawImage(impImg,0,0,W,H);
    const bin=binarize(ctx.getImageData(0,0,W,H),thr,inv),{lab,comps}=components(bin,W,H);
    const keep=comps.filter(c=>c.n>=Math.max(14,W*H*0.00002));
    ctx.fillStyle='rgba(255,255,255,.55)';ctx.fillRect(0,0,W,H);
    if(!keep.length){$('#impInfo').textContent='Nem találtam betűt a képen. Állíts a küszöbön, vagy kapcsold be a világos betű opciót.';return;}
    if(!ch){$('#impInfo').textContent='Írd be, melyik betű van a képen.';return;}
    const b={ids:keep.map(c=>c.id),x0:Math.min(...keep.map(c=>c.x0)),x1:Math.max(...keep.map(c=>c.x1)),y0:Math.min(...keep.map(c=>c.y0)),y1:Math.max(...keep.map(c=>c.y1))};
    ctx.strokeStyle='#3f8f7f';ctx.lineWidth=Math.max(2,W/400);ctx.strokeRect(b.x0-3,b.y0-3,b.x1-b.x0+7,b.y1-b.y0+7);
    // a betű típusa szerint: felső és alsó határ font egységben
    const base=ch.normalize('NFD')[0],acc=base!==ch,low=ch!==ch.toUpperCase();
    let top=low?settings.xh:settings.cap,bot=0;
    if(low&&'bdfhklt'.includes(base)) top=settings.cap*1.05;
    if(low&&'gjpqy'.includes(base)) bot=settings.desc*0.85;
    if(low&&'ij'.includes(base)&&!acc) top=settings.xh*1.35;
    if(acc) top+=low?220:190;
    const s=(top-bot)*K*(+$('#sc1').value)/(b.y1-b.y0+1),src=blobCanvas(lab,W,b),c=mk(G,G);
    c.getContext('2d').drawImage(src,settings.gridLeft*K,BASE_PX-bot*K-(top-bot)*K*(+$('#sc1').value),src.width*s,src.height*s);
    impResult=[{ch,c}];
    $('#impInfo').textContent=`„${ch}” kész az importálásra.`+(keep.length>1?` ${keep.length} részből áll (pl. ékezet), egyben kezelem.`:'');
  }else{
    const sc=Math.min(1,1600/Math.max(impImg.width,impImg.height)),W=Math.round(impImg.width*sc),H=Math.round(impImg.height*sc);
    cv.width=W;cv.height=H;ctx.drawImage(impImg,0,0,W,H);
    const bin=binarize(ctx.getImageData(0,0,W,H),thr,inv),{lab,comps}=components(bin,W,H),rows=groupBlobs(comps,W,H);
    const seq=[...$('#seq').value.replace(/\s/g,'')],blobs=rows.flatMap(r=>r.items.map(b=>({b,row:r})));
    ctx.fillStyle='rgba(255,255,255,.55)';ctx.fillRect(0,0,W,H);
    const out=[];
    blobs.forEach(({b,row},i)=>{
      const ch=seq[i];ctx.strokeStyle=ch?'#3f8f7f':'#c0392b';ctx.lineWidth=Math.max(2,W/500);ctx.strokeRect(b.x0-2,b.y0-2,b.x1-b.x0+5,b.y1-b.y0+5);
      ctx.fillStyle=ch?'#3f8f7f':'#c0392b';ctx.font=`600 ${Math.max(14,W/60)}px "Avenir Next",sans-serif`;ctx.fillText(ch||'?',b.x0,b.y0-6);
      if(ch) out.push({ch,b,row});
    });
    rows.forEach(r=>{ctx.strokeStyle='rgba(111,176,201,.8)';ctx.setLineDash([8,6]);ctx.beginPath();ctx.moveTo(0,r.base);ctx.lineTo(W,r.base);ctx.stroke();ctx.setLineDash([]);});
    if(out.length){
      const lowers=out.filter(o=>o.ch!==o.ch.toUpperCase()).length,target=(lowers>out.length/2?500:700)*K*(+$('#sc').value);
      const hs=out.map(o=>o.b.core.y1-o.b.core.y0+1).sort((a,b)=>a-b),s=target/hs[Math.floor(hs.length/2)];
      impResult=out.map(o=>{
        const src=blobCanvas(lab,W,o.b),c=mk(G,G),x=c.getContext('2d');
        x.drawImage(src,60,BASE_PX-(o.row.base-o.b.y0)*s,src.width*s,src.height*s);return {ch:o.ch,c};
      });
    }
    const diff=blobs.length-seq.length;
    $('#impInfo').textContent=`${blobs.length} betűt találtam, a sorrend ${seq.length} karakter.`+(diff>0?` A piros keretesek nem kapnak karaktert.`:diff<0?` A sorrend végéből ${-diff} karakter kimarad.`:' Pont egyezik.');
  }
  $('#impBtn').disabled=!(impResult&&impResult.length);
}
function doImport(){
  if(!impResult) return;const ow=$('#overwrite').checked;let n=0,skip=0;
  for(const {ch,c} of impResult){
    const g=getG(ch);if(hasInk(g)&&!ow){skip++;continue;}
    pushHist(g);g.strokes=[];g.img=c;g.imgURL=c.toDataURL('image/png');g.ai=false;g.ver++;updateThumb(ch);n++;
  }
  if(impMode==='single'&&impResult[0]) select(impResult[0].ch);
  redrawEditor();drawPreview();scheduleSave();
  setStatus(`${n} betű importálva${skip?`, ${skip} kihagyva (már volt rajz; kapcsold be a felülírást)`:''}.`);
  if(impMode==='single'&&$('#genAfter').checked&&(n||skip)){
    const ch=impResult[0].ch;emit('view','drawView');
    runGeoFrom(ch,$('#genSet').value);
  }
}

/* ================= export ================= */
const uniName=ch=>'uni'+ch.codePointAt(0).toString(16).toUpperCase().padStart(4,'0');
// francia tipográfia: keskeny szóköz a « után, a » ; : ! ? elé (beépítve a betű oldaltávolságába)
const FR_BEFORE='»;:!?›',FR_AFTER='«‹',thinSpace=()=>Math.round(settings.space*0.42);
function buildOTF(){
  const sp=new opentype.Path(),empty=()=>new opentype.Path();
  const list=[new opentype.Glyph({name:'.notdef',advanceWidth:500,path:sp}),new opentype.Glyph({name:'space',unicode:32,advanceWidth:settings.space,path:empty()}),
    new opentype.Glyph({name:'uni00A0',unicode:0xA0,advanceWidth:settings.space,path:empty()}),
    new opentype.Glyph({name:'uni2009',unicode:0x2009,advanceWidth:Math.round(settings.space*0.5),path:empty()}),
    new opentype.Glyph({name:'uni202F',unicode:0x202F,advanceWidth:thinSpace(),path:empty()})];
  const index={};let n=0;
  for(const ch of Object.keys(glyphs)){
    const t=traceGlyph(ch);if(!t) continue;const p=new opentype.Path();
    const lx=settings.frSpacing&&FR_BEFORE.includes(ch)?thinSpace():0,rx=settings.frSpacing&&FR_AFTER.includes(ch)?thinSpace():0;
    for(const c of t.cmds){if(c.t==='M')p.moveTo(c.x+lx,c.y);else if(c.t==='Q')p.quadTo(c.cx+lx,c.cy,c.x+lx,c.y);else p.close();}
    index[ch]=list.length;list.push(new opentype.Glyph({name:uniName(ch),unicode:ch.codePointAt(0),advanceWidth:t.adv+lx+rx,path:p}));n++;
  }
  const m=settings.meta||{};
  // a PostScript-név csak ASCII lehet, szóköz és ()[]{}<>/% nélkül, különben a böngészők és sok program elutasítja a fontot
  const psName=((settings.fontName||'Ductus').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9-]/g,'')||'Ductus').slice(0,50)+'-Regular';
  const font=new opentype.Font({familyName:settings.fontName||'Ductus',styleName:'Regular',postScriptName:psName,unitsPerEm:1000,ascender:m.ascender||950,descender:m.descender||-250,
    version:'Version '+(m.version||'1.000'),weightClass:m.weight||400,designer:'Ductus · MŌRE',glyphs:list});
  let buf=font.toArrayBuffer();
  const pairs=[];for(const [pr,v] of Object.entries(settings.kerning||{})){const [a,b]=[...pr];if(v&&index[a]!=null&&index[b]!=null)pairs.push({left:index[a],right:index[b],value:v});}
  const gpos=pairs.length?buildKernGPOS(pairs):null;if(gpos) buf=addTable(buf,'GPOS',gpos);
  return {buf,n,kern:pairs.length};
}
const fileSafe=()=>(settings.fontName||'ductus').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'');
function exportOTF(){
  try{const {buf,n}=buildOTF();if(!n){setStatus('Nincs még megrajzolt betű.');return;}download(new Blob([buf],{type:'font/otf'}),fileSafe()+'.otf');setStatus(`Font letöltve: ${n} betű.`);}
  catch(e){console.error(e);setStatus('A font összeállítása nem sikerült: '+e.message);}
}
function exportJSON(){
  const out={name:settings.fontName,unitsPerEm:1000,spaceAdvance:settings.space,glyphs:{}};
  for(const ch of Object.keys(glyphs)){const t=traceGlyph(ch);if(t) out.glyphs[ch]={advance:t.adv,path:t.d};}
  download(new Blob([JSON.stringify(out)],{type:'application/json'}),fileSafe()+'-glyphs.json');
  setStatus(`Glyph JSON letöltve: ${Object.keys(out.glyphs).length} betű. Töltsd be a Ductus 3D-ben.`);
}
function drawExportPreview(){
  const cv=$('#exportPreview'),c=cv.getContext('2d'),W=cv.width,H=cv.height;c.fillStyle='#f7f6f2';c.fillRect(0,0,W,H);
  const lines=[ 'ABCDEFGHIJKLM','NOPQRSTUVWXYZ','abcdefghijklm','nopqrstuvwxyz','0123456789 ÁÉŐŰ áéőű'];
  const lh=H/lines.length,s=lh*0.62/1000;c.fillStyle='#1f2421';
  lines.forEach((ln,li)=>{
    let x=30;const by=li*lh+lh*0.78;
    for(const ch of ln){
      if(ch===' '){x+=settings.space*s;continue;}
      const t=traceGlyph(ch);if(!t){x+=300*s;continue;}
      c.beginPath();
      for(const q of t.cmds){if(q.t==='M')c.moveTo(x+q.x*s,by-q.y*s);else if(q.t==='Q')c.quadraticCurveTo(x+q.cx*s,by-q.cy*s,x+q.x*s,by-q.y*s);else c.closePath();}
      c.fill('nonzero');x+=t.adv*s;
    }
  });
}

/* ================= mentés ================= */
const store={get:async k=>{const v=await idbGet(k);return v?{value:v}:null;},set:(k,v)=>idbSet(k,v)};let saveT=0;
function serialize(){
  const gs={};for(const [ch,g] of Object.entries(glyphs)){if(!hasInk(g)&&!g.adj&&g.gw===1) continue;gs[ch]={strokes:g.strokes,image:g.imgURL,adj:g.adj,gw:g.gw,lsb:g.lsb??null,rsb:g.rsb??null,src:g.src||null,ai:g.ai,comp:!!g.comp,gen:!!g.gen};}
  return JSON.stringify({version:1,settings,glyphs:gs});
}
async function deserialize(txt){
  const d=JSON.parse(txt);Object.assign(settings,d.settings||{});
  if(settings.grid&&Array.isArray(settings.grid.els)&&settings.grid.els.some(e=>e.m==='cap'))for(const m of ['acc','mid','cmid'])if(!settings.grid.els.some(e=>e.m===m))settings.grid.els.push({t:'h',m});
  for(const k of Object.keys(glyphs)) delete glyphs[k];
  const loads=[];
  for(const [ch,v] of Object.entries(d.glyphs||{})){
    const g=getG(ch);g.strokes=v.strokes||[];g.adj=v.adj||0;g.gw=v.gw||1;g.lsb=v.lsb??null;g.rsb=v.rsb??null;g.src=v.src||null;g.ai=!!v.ai;g.comp=!!v.comp;g.gen=!!v.gen;g.imgURL=v.image||null;
    if(v.image) loads.push((async()=>{try{const b64=v.image.split(',')[1],bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      g.img=await fileToImage(new Blob([u],{type:'image/png'}));g.ver++;}catch(e){console.warn('Kép nem tölthető vissza',ch,e);}})());
    g.ver++;
  }
  await Promise.all(loads);syncControls();ALL.forEach(updateThumb);redrawEditor();drawPreview();
}
const isEl=t=>!!t&&typeof t.matches==='function';
/* ================= visszavonás / újra =================
   A teljes projekt állapotát (beállítások + betűk) lépésenként eltesszük. Minden változás
   a scheduleSave-en megy át, ezért ott rögzítünk, kis késleltetéssel, hogy egy csúszkahúzás
   vagy egy újragenerálás egyetlen lépés legyen. */
const undoStack=[];let undoIdx=-1,undoT=0,restoring=false;
function takeState(){
  const gs={};for(const [ch,g] of Object.entries(glyphs)) gs[ch]={strokes:g.strokes.slice(),img:g.img,imgURL:g.imgURL,adj:g.adj,gw:g.gw,lsb:g.lsb??null,rsb:g.rsb??null,src:g.src||null,ai:g.ai,gen:!!g.gen,comp:!!g.comp};
  return {settings:JSON.parse(JSON.stringify(settings)),glyphs:gs};
}
function commitUndo(){
  if(restoring) return;
  undoStack.length=undoIdx+1;undoStack.push(takeState());
  if(undoStack.length>100) undoStack.shift();
  undoIdx=undoStack.length-1;emitHistory();
}
const emitHistory=()=>emit('history',{canUndo:undoIdx>0,canRedo:undoIdx<undoStack.length-1});
function applyState(st){
  restoring=true;
  for(const k of Object.keys(settings)) if(!(k in st.settings)) delete settings[k];
  Object.assign(settings,JSON.parse(JSON.stringify(st.settings)));
  for(const ch of Object.keys(glyphs)) if(!st.glyphs[ch]){const g=glyphs[ch];g.strokes=[];g.img=null;g.imgURL=null;g.ai=g.gen=g.comp=false;g.ver++;}
  for(const [ch,v] of Object.entries(st.glyphs)){const g=getG(ch);Object.assign(g,v,{strokes:v.strokes.slice()});g.ver++;}
  selEl=-1;syncControls();geoSync();emit('preset',settings.grid.preset);ALL.forEach(updateThumb);select(cur);drawPreview();
  scheduleSave();restoring=false;emitHistory();
}
function undo(){if(undoIdx<=0){setStatus('Nincs mit visszavonni.');return;}clearTimeout(undoT);undoIdx--;applyState(undoStack[undoIdx]);setStatus('Visszavonva.');}
function redo(){if(undoIdx>=undoStack.length-1){setStatus('Nincs mit újra végrehajtani.');return;}undoIdx++;applyState(undoStack[undoIdx]);setStatus('Újra végrehajtva.');}

function scheduleSave(){if(!restoring){clearTimeout(undoT);undoT=setTimeout(commitUndo,450);}clearTimeout(saveT);emit('dirty');saveT=setTimeout(async()=>{if(!store)return;try{await store.set('ductus-projekt',serialize(),false);emit('saved',{auto:true,at:Date.now()});}catch(e){console.warn('Mentés nem sikerült',e);emit('saveError',String(e));}},1200);}
const VKEY='ductus-verziok';
async function saveNow(label){
  clearTimeout(saveT);const txt=serialize(),at=Date.now();
  try{
    await store.set('ductus-projekt',txt);
    const list=(await idbGet(VKEY))||[];
    list.unshift({at,label:label||'',n:Object.values(glyphs).filter(hasInk).length,txt});
    await idbSet(VKEY,list.slice(0,20));
    emit('saved',{auto:false,at});setStatus('Mentve. A korábbi verziók a Mentés menüben vannak.');return true;
  }catch(e){console.error(e);emit('saveError',String(e));setStatus('A mentés nem sikerült: '+e.message);return false;}
}
async function listVersions(){return ((await idbGet(VKEY))||[]).map(({at,label,n})=>({at,label,n}));}
async function loadVersion(i){const list=(await idbGet(VKEY))||[];const v=list[i];if(!v)return false;
  await deserialize(v.txt);await store.set('ductus-projekt',v.txt);select(cur);scheduleSave();emit('saved',{auto:false,at:Date.now()});setStatus('Verzió visszatöltve.');return true;}
async function restore(){try{if(store){const r=await store.get('ductus-projekt',false);if(r&&r.value){await deserialize(r.value);setStatus('Előző munka visszatöltve.');}}}catch(e){}
  clearTimeout(undoT);undoStack.length=0;undoIdx=-1;commitUndo();emit('controls');emit('select',cur);emit('saved',{auto:true,at:Date.now()});}

/* ================= vezérlők ================= */
function bindRange(id,key,out,cb,fmt=v=>v){const el=$('#'+id);el.value=settings[key];$('#'+out).textContent=fmt(settings[key]);
  el.addEventListener('input',()=>{settings[key]=+el.value;$('#'+out).textContent=fmt(settings[key]);cb&&cb();scheduleSave();});}
function syncControls(){queueMicrotask(()=>emit('controls'));
  for(const [id,key,out] of [['size','size','oSize'],['pa','pa','oPa'],['track','tracking','oTrack'],['side','side','oSide'],['space','space','oSpace'],['smooth','smooth','oSmooth']]){$('#'+id).value=settings[key];$('#'+out).textContent=settings[key];}
  $('#penOnly').checked=settings.penOnly;$('#ghost').checked=settings.bgLetter;$('#fontName').value=settings.fontName;
  $('#gShow').checked=settings.grid.show;$('#gSnap').checked=settings.grid.snap;$('#gAdv').checked=settings.grid.adv;buildSavedGrids();$('#gPreset').value=settings.grid.preset;if(typeof geoSync==='function')geoSync();$('#capGap').value=settings.capAccentGap;$('#oCapGap').textContent=settings.capAccentGap;
  $('#gCap').max=capMax();$('#accRoom').value=settings.accentRoom;$('#oAccRoom').textContent=settings.accentRoom;
  for(const [id,key,out] of [['gW','gridW','oGW'],['gCap','cap','oCap'],['gXh','xh','oXh']]){$('#'+id).value=settings[key];$('#'+out).textContent=settings[key];}
}
bindRange('size','size','oSize');bindRange('track','tracking','oTrack',()=>{drawPreview();drawExportPreview();});bindRange('pa','pa','oPa');
bindRange('side','side','oSide',()=>{drawPreview();drawExportPreview();});
bindRange('space','space','oSpace',()=>{drawPreview();drawExportPreview();});
bindRange('smooth','smooth','oSmooth',drawExportPreview);
$('#penOnly').onchange=e=>{settings.penOnly=e.target.checked;scheduleSave();};
$('#ghost').onchange=e=>{settings.bgLetter=e.target.checked;redrawEditor();};
$('#fontName').oninput=e=>{settings.fontName=e.target.value;scheduleSave();};
$('#adj').oninput=e=>{const g=getG(cur);g.adj=+e.target.value;$('#oAdj').textContent=g.adj;redrawEditor();drawPreview();scheduleSave();};
const TOOL_HINT={pen:'Szabadkézi rajz Pencillel vagy egérrel.',line:'Húzz egyenest. Ha az illesztés be van kapcsolva, a végpontok a rács metszéspontjaira és vonalaira ugranak.',
  fill:'Koppints egy rácsmezőbe a kitöltéshez. Kitöltött mezőbe koppintva törlöd. Így építhetsz betűt modulokból.',erase:'Radírozz a betűből.',poly:'Kontúr: kattints pontokat (ráugrik a rácsra), az első pontra kattintva lezárod és kitöltöd.',node:'Pont-szerkesztés: húzd a piros pontokat. A szomszédos vonalrész finoman követi.',xform:'Húzd a sarkokat a méretezéshez, az oldalakat a széthúzáshoz, a belsejét a mozgatáshoz. Shift: arányos.',
  grid:'Fogd meg és húzd a rács vonalait és köreit. Az átló végpontjai külön húzhatók, a kör a jobb oldali pöttyénél méretezhető. A beállítás minden betűlapra érvényes.'};
function setTool(t){tool=t;if(t!=='xform'&&t!=='node')ed.style.cursor='';if(t!=='poly'){poly=null;polyHover=null;}emit('tool',t);document.querySelectorAll('#toolRow button').forEach(b=>b.classList.toggle('on',b.dataset.tool===t));$('#toolHint').textContent=TOOL_HINT[t];if(t!=='grid'){selEl=-1;syncSel();}redrawEditor();}
document.querySelectorAll('#toolRow button').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));
function gridChanged(){regenAll();ALL.forEach(updateThumb);redrawEditor();drawPreview();syncSel();scheduleSave();}
$('#gShow').onchange=e=>{settings.grid.show=e.target.checked;gridChanged();};
$('#gSnap').onchange=e=>{settings.grid.snap=e.target.checked;scheduleSave();};
$('#gAdv').onchange=e=>{settings.grid.adv=e.target.checked;gridChanged();};
$('#gApply').onclick=()=>{
  const v=$('#gPreset').value;
  if(v.startsWith('saved:')){const n=v.slice(6);loadGridSnapshot(settings.savedGrids[n]);settings.grid.preset=v;setStatus(`„${n}” rács betöltve minden betűlapra.`);}
  else{applyPreset(v);setStatus('Rács sablon alkalmazva minden betűlapra.');}
  syncControls();gridChanged();};
$('#gSave').onclick=()=>{
  const n=$('#gName').value.trim()||`Rács ${Object.keys(settings.savedGrids).length+1}`;
  settings.savedGrids[n]=gridSnapshot();settings.grid.preset='saved:'+n;buildSavedGrids();$('#gPreset').value='saved:'+n;$('#gName').value='';scheduleSave();
  setStatus(`„${n}” rács elmentve. A projektfájlba is bekerül.`);};
$('#gExport').onclick=()=>{const v=$('#gPreset').value,n=v.startsWith('saved:')?v.slice(6):'racs';
  download(new Blob([JSON.stringify({type:'ductus-grid',name:n,...gridSnapshot()})],{type:'application/json'}),`${n.replace(/[^\p{L}\p{N}]+/gu,'-')}-racs.json`);};
$('#gImportBtn').onclick=()=>$('#gImport').click();
$('#gImport').onchange=async e=>{const f=e.target.files[0];if(!f)return;
  try{const o=JSON.parse(await f.text());if(!Array.isArray(o.els)) throw 0;const n=o.name||f.name.replace(/\.json$/,'');
    settings.savedGrids[n]=o;loadGridSnapshot(o);settings.grid.preset='saved:'+n;buildSavedGrids();syncControls();gridChanged();setStatus(`„${n}” rács betöltve.`);}
  catch(err){setStatus('Ez nem Ductus rácsfájl.');}
  e.target.value='';};
$('#gDel').onclick=()=>{const v=$('#gPreset').value;if(!v.startsWith('saved:')){setStatus('Válassz ki egy saját rácsot a listából a törléshez.');return;}
  delete settings.savedGrids[v.slice(6)];buildSavedGrids();settings.grid.preset='basic';$('#gPreset').value='basic';scheduleSave();setStatus('Mentett rács törölve.');};
bindRange('capGap','capAccentGap','oCapGap',()=>{$('#gCap').max=capMax();redrawEditor();});bindRange('accRoom','accentRoom','oAccRoom',()=>{$('#gCap').max=capMax();if(settings.cap>capMax()){settings.cap=capMax();syncControls();gridChanged();}else redrawEditor();});
$('#accBuild').onclick=buildAccents;
function geoSync(){queueMicrotask(()=>emit('controls'));const g=settings.geo;
  for(const [id,k,o,f] of [['geoW','wv','oGeoW',v=>v],['geoC','contrast','oGeoC',v=>v],['geoM','mid','oGeoM',v=>Math.round(v*100)+'%'],['geoCb','cb','oGeoCb',v=>Math.round(v*100)+'%'],['geoS','slant','oGeoS',v=>v+'°']]){$('#'+id).value=g[k];$('#'+o).textContent=f(g[k]);}
  $('#geoRound').classList.toggle('on',g.cap==='round');$('#geoSquare').classList.toggle('on',g.cap==='square');}
for(const [id,k] of [['geoW','wv'],['geoC','contrast'],['geoM','mid'],['geoCb','cb'],['geoS','slant']])
  $('#'+id).addEventListener('input',e=>{settings.geo[k]=+e.target.value;if(k==='mid')settings.geo.bowl=Math.max(.4,Math.min(.6,settings.geo.mid));geoSync();if(settings.grid.preset==='auto')settings.grid.els=presetEls('auto');regenAll();redrawEditor();});
$('#geoRound').onclick=()=>{settings.geo.cap='round';geoSync();regenAll();};
$('#geoSquare').onclick=()=>{settings.geo.cap='square';geoSync();regenAll();};
function runGeoFrom(ch,setKey){
  if(!analyzeToGeo(ch)){setStatus('Ebben a betűben nincs mit mérni.');return;}
  applyPreset('auto');syncControls();geoSync();
  const chars=setKey==='none'?[]:setKey==='all'?[...SETS.upper.chars,...SETS.lower.chars,...SETS.digits.chars,...SETS.marks.chars,'.',',','-','!',':',';','«','»','‹','›','–','—']:[...SETS[setKey].chars];
  if(setKey==='all'||setKey==='upper'||setKey==='lower') chars.push(...SETS.marks.chars);
  const n=generateGeo(chars);buildAccentsQuiet();ALL.forEach(updateThumb);select(ch);drawPreview();scheduleSave();
  setStatus(`Mérve „${ch}” alapján: vastagság ${settings.geo.wv}, kontraszt ${settings.geo.contrast}, ${settings.geo.cap==='square'?'egyenes':'kerek'} végződés. ${n} betű generálva, a rács automatikusan beállítva.`);
}
$('#geoAnalyze').onclick=()=>runGeoFrom(cur,'none');
$('#geoGen').onclick=()=>{const k=$('#geoSet').value;
  const chars=k==='all'?[...SETS.upper.chars,...SETS.lower.chars,...SETS.digits.chars,...SETS.marks.chars,'.',',','-','!',':',';','«','»','‹','›','–','—']:[...SETS[k].chars,...SETS.marks.chars];
  const n=generateGeo(chars);buildAccentsQuiet();ALL.forEach(updateThumb);redrawEditor();drawPreview();scheduleSave();setStatus(`${n} betű generálva a geometriából.`);};
bindRange('gW','gridW','oGW',gridChanged);bindRange('gCap','cap','oCap',gridChanged);bindRange('gXh','xh','oXh',gridChanged);
$('#gw1').oninput=e=>{const g=getG(cur);g.gw=+e.target.value;$('#oGw1').textContent=g.gw;redrawEditor();drawPreview();scheduleSave();};
$('#gSuggest').onclick=()=>{let n=0;for(const ch of ALL){const b=ch.normalize('NFD')[0];const w=WIDTH_SUGG[ch]??WIDTH_SUGG[b];if(w!==undefined){getG(ch).gw=w;n++;}}select(cur);drawPreview();scheduleSave();setStatus(`Javasolt szélesség beállítva ${n} betűre (keskeny I, l, széles M, W stb.).`);};
document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{
  const t=b.dataset.add,g=getG(cur),ratio=Wu(g)/Cu();
  const el=t==='v'?{t,x:0.5}:t==='h'?{t,y:0.5}:t==='d'?{t,x1:0,y1:0,x2:1,y2:1}:{t,x:0.5,y:settings.xh/settings.cap/2,rx:0.25,ry:0.25*ratio};
  settings.grid.els.push(el);selEl=settings.grid.els.length-1;settings.grid.show=true;syncControls();setTool('grid');gridChanged();
});
function syncSel(){
  const box=$('#selBox'),e=settings.grid.els[selEl];
  if(!e||tool!=='grid'){box.style.display='none';return;}
  box.style.display='block';const g=getG(cur),sv=$('#selVal'),lbl=$('#selLbl');lbl.style.display='';
  const set=(name,min,max,step,val,fmt)=>{$('#selName').textContent=name;sv.min=min;sv.max=max;sv.step=step;sv.value=val;$('#oSel').textContent=fmt(val);};
  if(e.t==='v'){$('#selInfo').textContent='Függőleges vonal';set('Hely',-0.5,1.5,0.01,e.x,v=>Math.round(v*100)+'%');}
  else if(e.t==='h'&&e.m){
    const M={x:['x-magasság',200,800,'xh',5],cap:['Nagybetű magasság',300,940,'cap',5],desc:['Ereszték',-450,-40,'desc',5],acc:['Ékezet távolsága a nagybetűtől',0,160,'capAccentGap',5],mid:['Középvonal (az x-magasság arányában)',0.2,0.8,'xmid',0.01],cmid:['Nagybetű középvonala (a nagybetű-magasság arányában)',0.2,0.8,'cmid',0.01]}[e.m];
    $('#selInfo').textContent='Sorvonal';if(!M){lbl.style.display='none';return;}set(M[0],M[1],M[2],M[4],settings[M[3]],v=>M[4]<1?Math.round(v*100)+'%':v);
  }
  else if(e.t==='h'){$('#selInfo').textContent='Vízszintes vonal';set('Magasság',-0.4,1.4,0.01,e.y,v=>Math.round(v*100)+'%');}
  else if(e.t==='d'){const a=Math.atan2((e.y2-e.y1)*Cu(),(e.x2-e.x1)*Wu(g))*180/Math.PI;$('#selInfo').textContent='Átló';set('Szög',-90,90,1,Math.round(a),v=>v+'°');}
  else{$('#selInfo').textContent='Kör';set('Sugár',10,700,5,Math.round(e.rx*Wu(g)),v=>v);}
}
$('#selVal').oninput=ev=>{
  const e=settings.grid.els[selEl];if(!e) return;const v=+ev.target.value,g=getG(cur);
  if(e.t==='v') e.x=v;
  else if(e.t==='h'&&e.m){settings[{x:'xh',cap:'cap',desc:'desc',acc:'capAccentGap',mid:'xmid',cmid:'cmid'}[e.m]]=v;syncControls();}
  else if(e.t==='h') e.y=v;
  else if(e.t==='d'){
    const W=Wu(g),C=Cu(),mx=(e.x1+e.x2)/2*W,my=(e.y1+e.y2)/2*C,L=Math.hypot((e.x2-e.x1)*W,(e.y2-e.y1)*C)/2,a=v*Math.PI/180;
    e.x1=(mx-Math.cos(a)*L)/W;e.y1=(my-Math.sin(a)*L)/C;e.x2=(mx+Math.cos(a)*L)/W;e.y2=(my+Math.sin(a)*L)/C;
  }else{const k=v/(e.rx*Wu(g));e.rx*=k;e.ry*=k;}
  syncSel();gridChanged();
};
$('#selDel').onclick=()=>{if(selEl<0)return;const e=settings.grid.els[selEl];if(e.m==='base'){setStatus('Az alapvonal nem törölhető.');return;}settings.grid.els.splice(selEl,1);selEl=-1;gridChanged();};
$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);
$('#undo').onclick=undo;
$('#clear').onclick=()=>{const g=getG(cur);if(!hasInk(g))return;pushHist(g);g.strokes=[];g.img=null;g.imgURL=null;g.ai=false;g.gen=false;g.comp=false;g.ver++;changed(cur);setStatus(`„${cur}” törölve. Visszavonás: Cmd+Z.`);};
let clearArm=0;
$('#geoClear').onclick=()=>{
  const list=Object.keys(glyphs).filter(c=>glyphs[c].gen||glyphs[c].comp||glyphs[c].ai);
  if(!list.length){setStatus('Nincs generált betű.');return;}
  if(Date.now()-clearArm>3000){clearArm=Date.now();$('#geoClear').textContent=`Biztos? ${list.length} betű`;setTimeout(()=>{$('#geoClear').textContent='Generáltak törlése';},3000);return;}
  for(const c of list){const g=glyphs[c];pushHist(g);g.strokes=[];g.img=null;g.imgURL=null;g.gen=false;g.comp=false;g.ai=false;g.ver++;updateThumb(c);}
  clearArm=0;$('#geoClear').textContent='Generáltak törlése';redrawEditor();drawPreview();scheduleSave();
  setStatus(`${list.length} generált betű törölve. A kézzel rajzolt és importált betűk megmaradtak.`);
};
$('#aiBtn').onclick=aiFill;
$('#previewText').oninput=drawPreview;
document.addEventListener('keydown',e=>{
  if(!(e.metaKey||e.ctrlKey)) return;
  const typing=isEl(e.target)&&e.target.matches('input[type=text],input:not([type]),textarea,[contenteditable]');
  const k=e.key.toLowerCase();
  if(k==='z'&&!typing){e.preventDefault();if(e.shiftKey)redo();else undo();}
  else if(k==='y'&&!typing){e.preventDefault();redo();}
});
const TOOL_KEYS={p:'pen',l:'line',o:'poly',e:'erase',a:'node',f:'fill',t:'xform',g:'grid'};
document.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;if(isEl(e.target)&&e.target.matches('input,textarea,select,[contenteditable]'))return;
  if(poly&&e.key==='Enter'){e.preventDefault();polyClose();return;}
  if(poly&&e.key==='Escape'){poly=null;polyHover=null;redrawEditor();return;}
  const t=TOOL_KEYS[e.key.toLowerCase()];if(t&&document.querySelector(`#toolRow [data-tool="${t}"]`)){e.preventDefault();setTool(t);}
});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key==='s'&&isEl(e.target)&&e.target.matches('input,textarea,select')){e.preventDefault();saveNow();}});
document.addEventListener('keydown',e=>{
  if(isEl(e.target)&&e.target.matches('input,textarea,select')) return;
  else if((e.metaKey||e.ctrlKey)&&e.key==='s'){e.preventDefault();saveNow();}
  else if(e.key==='ArrowRight')step(1);else if(e.key==='ArrowLeft')step(-1);
  else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();$('#clear').click();}
});
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('on',x===b));
  document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id===b.dataset.v));
  if(b.dataset.v==='drawView'){sizeEditor();drawPreview();}
  if(b.dataset.v==='exportView') drawExportPreview();
});
// import
const tplSel=$('#tplSet');for(const k of ['upper','accent','lower','marks','accentFr','digits']){const o=document.createElement('option');o.value=k;o.textContent=SETS[k].name;tplSel.appendChild(o);}
const MODE_HINT={single:'Egy betűről készült kép: fotó, Procreate-export vagy szkennelés. Megmondod, melyik betű, és ebből indulhat a többi.'};
function setMode(m){impMode=m;['Single','Free','Grid'].forEach(k=>$('#m'+k).classList.toggle('on',m===k.toLowerCase()));
  $('#gridOpts').style.display=m==='grid'?'':'none';$('#freeOpts').style.display=m==='free'?'':'none';$('#singleOpts').style.display=m==='single'?'':'none';
  $('#modeHint').textContent=m==='single'?MODE_HINT.single:m==='free'?'Fotó papírról vagy bármilyen kép, ahol a betűk sorokban, egymástól elválva állnak. Az ékezeteket és az i pontját a betűhöz csatolja.':'A letöltött sablonra rajzolsz digitálisan, így minden betű pontosan a helyére és méretére kerül.';
  processImport();}
$('#mFree').onclick=()=>setMode('free');$('#mSingle').onclick=()=>setMode('single');
$('#singleCh').oninput=reImpLater;$('#sc1').oninput=e=>{$('#oSc1').textContent=e.target.value;reImpLater();};$('#oSc1').textContent=$('#sc1').value;$('#mGrid').onclick=()=>setMode('grid');
$('#tplDl').onclick=()=>makeTemplate(tplSel.value).toBlob(b=>download(b,`ductus-sablon-${tplSel.value}.png`),'image/png');
tplSel.onchange=processImport;
async function fileToImage(blob){
  try{return await createImageBitmap(blob);}catch(e){}
  const url=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(blob);});
  return await new Promise((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=rej;im.src=url;});
}
$('#impFile').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;$('#impInfo').textContent='Kép betöltése…';
  try{impImg=await fileToImage(f);processImport();}
  catch(err){console.error(err);$('#impInfo').textContent=`A(z) ${f.name} nem nyitható meg. Mentsd újra PNG-ként vagy JPG-ként, és próbáld ismét.`;}
};
function reImpLater(){reImp();}
let impT=0;const reImp=()=>{clearTimeout(impT);impT=setTimeout(processImport,150);};
$('#thr').oninput=e=>{$('#oThr').textContent=e.target.value;reImp();};$('#oThr').textContent=$('#thr').value;
$('#sc').oninput=e=>{$('#oSc').textContent=e.target.value;reImp();};$('#oSc').textContent=$('#sc').value;
$('#inv').onchange=reImp;$('#seq').oninput=reImp;$('#impBtn').onclick=doImport;
// export
$('#dlOtf').onclick=exportOTF;$('#dlJson').onclick=exportJSON;
$('#saveProj').onclick=()=>download(new Blob([serialize()],{type:'application/json'}),fileSafe()+'-projekt.json');
$('#loadProjBtn').onclick=()=>$('#loadProj').click();
$('#loadProj').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{await deserialize(await f.text());setStatus('Projekt megnyitva.');scheduleSave();}catch(err){setStatus('Ez nem Ductus projektfájl.');}};

readTheme();applyPreset('square');buildList();syncControls();setMode('free');setTool('pen');
let roRaf=0;new ResizeObserver(()=>{cancelAnimationFrame(roRaf);roRaf=requestAnimationFrame(()=>{sizeEditor();drawPreview();});}).observe($('#stage'))
new ResizeObserver(()=>{cancelAnimationFrame(roRaf);roRaf=requestAnimationFrame(()=>sizeEditor());}).observe($('#edWrap'));
select('A');restore();

/* ================= font betöltése (OTF / TTF / WOFF) =================
   Minden karaktert a font saját körvonalából rajzol a betűlapra (font egység → 1000/em), így
   ugyanúgy szerkeszthető, mérhető és exportálható, mint egy rajzolt betű. */
function loadFontBuffer(buf,{overwrite=false}={}){
  const font=opentype.parse(buf),upm=font.unitsPerEm||1000,u=1000/upm;
  const os2=font.tables.os2||{};
  const capU=os2.sCapHeight||(font.charToGlyph('H').getBoundingBox().y2)||700;
  const xhU=os2.sxHeight||(font.charToGlyph('x').getBoundingBox().y2)||500;
  // ha a meglévő betűk maradnak, a sorvonalak sem mozdulnak: az új betűk a mostani magassághoz igazodnak
  const keep=!overwrite&&ALL.some(c=>hasInk(glyphs[c])),old={cap:settings.cap,xh:settings.xh};
  if(!keep){settings.cap=Math.round(Math.min(capMax(),capU*u));
    // néhány font hibás x-magasságot ad meg: a nagybetűnél alacsonyabbnak kell lennie
    const xr=xhU/capU;settings.xh=Math.round(settings.cap*(xr>0.3&&xr<0.95?xr:0.7));}
  const scale=settings.cap/(capU*u); // ha az ékezetek miatt kisebbre kell venni
  const fsize=1000*K*scale;
  let n=0,skip=0;
  for(const ch of ALL){
    const gl=font.charToGlyph(ch);if(!gl||gl.index===0||!gl.path||!gl.path.commands.length) continue;
    const g=getG(ch);if(hasInk(g)&&!overwrite){skip++;continue;}
    const c=mk(G,G),x=c.getContext('2d');const path=gl.getPath(settings.gridLeft*K,BASE_PX,fsize);
    path.fill='#000';path.draw(x);
    pushHist(g);g.strokes=[];g.img=c;g.imgURL=c.toDataURL('image/png');g.ai=false;g.gen=false;g.comp=false;g.gw=1;
    g.src='font';const bb=gl.getBoundingBox(),k=u*scale;g.lsb=Math.round(bb.x1*k);g.rsb=Math.round(((gl.advanceWidth||0)-bb.x2)*k);g.adj=0;g.ver++;n++;
  }
  const fam=n=>n&&n.fontFamily&&(n.fontFamily.en||Object.values(n.fontFamily)[0]);
  if(!n&&!keep){settings.cap=old.cap;settings.xh=old.xh;}
  const name=(font.getEnglishName&&font.getEnglishName('fontFamily'))||fam(font.names)||fam(font.names.windows)||fam(font.names.macintosh)||'font';
  if(n&&!settings.fontName.includes('(szerkesztett)'))settings.fontName=name+' (szerkesztett)';
  syncControls();gridChanged();ALL.forEach(updateThumb);select(cur);drawPreview();scheduleSave();
  setStatus(`${n} betű betöltve: ${name}.`+(skip?` ${skip} kihagyva, mert már volt rajz (felülírás nélkül).`:'')+(scale<0.999?' Kicsit kisebbre vettem, hogy a nagybetűk fölött elférjen az ékezet.':''));
  return {n,skip,name};
}

/* ================= egy betű Procreate-be: rács + betű, nagy felbontásban ================= */
const EXP_S=4; // 512 → 2048 px
function exportLetterLayers(ch){
  const g=getG(ch),W=G*EXP_S;
  const grid=mk(W,W),gx=grid.getContext('2d');gx.scale(EXP_S,EXP_S);
  drawGrid(gx,g,'rgba(20,20,18,.35)',1.1/EXP_S*2,false,'rgba(181,70,47,.85)');
  gx.font='9px "IBM Plex Mono",monospace';gx.fillStyle='rgba(181,70,47,.9)';
  for(const gd of guides()) gx.fillText(gd.name,6,BASE_PX-gd.u*K-4);
  const let_=mk(W,W),lx=let_.getContext('2d');
  // a rajzolt vonalak vektorként újrarajzolva élesek maradnak; a kép-alapú betűk (font, kitöltés) felnagyítva
  if(g.img){lx.imageSmoothingQuality='high';lx.drawImage(g.img,0,0,W,W);}
  lx.save();lx.scale(EXP_S,EXP_S);for(const st of g.strokes) drawStroke(lx,st);lx.restore();
  return {grid,letter:let_};
}
const safeName=ch=>{const n=ch.normalize('NFD').replace(/[\u0300-\u036f]/g,'');return /^[A-Za-z0-9]$/.test(n)?(n===n.toUpperCase()&&/[A-Z]/.test(n)?n+'-nagy':n)+(n!==ch?'-ekezetes':''):'U'+ch.codePointAt(0).toString(16).toUpperCase();};
function exportLetter(format){
  const ch=cur,g=getG(ch);
  if(!hasInk(g)){setStatus(`A(z) „${ch}” lapon még nincs betű. Csak a rács kerülne a fájlba.`);}
  const {grid,letter}=exportLetterLayers(ch),base=`ductus-${fileSafe()}-${safeName(ch)}`;
  if(format==='psd'){
    download(writePSD([{name:'Racs',canvas:grid},{name:'Betu '+ch,canvas:letter}]),base+'.psd');
    setStatus(`„${ch}” elmentve PSD-be, két réteggel (rács + betű). Procreate-ben: Importálás.`);
  }else{
    const flat=mk(grid.width,grid.height),fx=flat.getContext('2d');fx.fillStyle='#fff';fx.fillRect(0,0,flat.width,flat.height);fx.drawImage(grid,0,0);fx.drawImage(letter,0,0);
    flat.toBlob(b=>download(b,base+'.png'),'image/png');
    setStatus(`„${ch}” elmentve PNG-be, a ráccsal együtt.`);
  }
}

/* ================= térköz, kerning, lefedettség, ellenőrzés ================= */
const sbOf=ch=>{const g=getG(ch);return {l:Math.round(g.lsb??settings.side),r:Math.round((g.rsb??settings.side)+(g.adj||0))};};
function setSB(ch,{l,r}){const g=getG(ch);if(l!=null)g.lsb=Math.round(l);if(r!=null){g.rsb=Math.round(r);g.adj=0;}g._tk=null;drawPreview();scheduleSave();emit('spacing',ch);}
// betű profilja: soronként a bal és jobb szél (font egységben, az alapvonaltól a nagybetűig)
const profCache=new Map();
function profile(ch){const g=glyphs[ch];if(!hasInk(g))return null;const pk=ch+'|'+g.ver+'|'+settings.cap+'|'+g.lsb+'|'+g.rsb+'|'+g.adj+'|'+settings.side,pc=profCache.get(ch);if(pc&&pc.k===pk)return pc.v;const c=renderGlyph(g),bb=g._bbox;if(!bb)return null;
  const d=c.getContext('2d').getImageData(0,0,G,G).data,rows=[];
  for(let y=Math.round(BASE_PX-settings.cap*K);y<=Math.round(BASE_PX);y+=2){let l=-1,r=-1;for(let x=bb.x0;x<=bb.x1;x++)if(d[(y*G+x)*4+3]>127){if(l<0)l=x;r=x;}rows.push(l<0?null:[(l-bb.x0)/K,(bb.x1-r)/K]);}
  const v={rows,sb:sbOf(ch)};profCache.set(ch,{k:pk,v});return v;}
// optikai rés két betű között: a profilok közti átlagos távolság (a nagyon nyitott sorokat levágva)
function gapOf(a,b){const A=profile(a),B=profile(b);if(!A||!B)return null;const n=Math.min(A.rows.length,B.rows.length),gaps=[];
  for(let i=0;i<n;i++){const ra=A.rows[i],rb=B.rows[i];gaps.push((ra?ra[1]:200)+(rb?rb[0]:200));}
  gaps.sort((x,y)=>x-y);const k=gaps.slice(0,Math.max(3,Math.round(gaps.length*0.6)));return k.reduce((s2,v)=>s2+v,0)/k.length+A.sb.r+B.sb.l;}
const KERN_LEFT='TVYLPFAW',KERN_RIGHT_FR='ÀÂÇÉÈÊÔŸ«',KERN_RIGHT='AOÉaoeéàôç.,';
function kernSuggestions(){const ref=gapOf('H','H')??gapOf('n','n');if(ref==null)return [];const out=[];
  const pairs=new Set(['AV','AT','AY','LT','LV','PA','To','Ty','Va','F.','TÉ','VÀ','LŸ','TÀ','VÉ','YÔ','«A','A»']);
  for(const a of KERN_LEFT)for(const b of KERN_RIGHT_FR+KERN_RIGHT)pairs.add(a+b);
  for(const pr of pairs){const [a,b]=[...pr];if(!hasInk(glyphs[a])||!hasInk(glyphs[b]))continue;const gp=gapOf(a,b);if(gp==null)continue;
    const v=Math.round((ref-gp)*0.6/5)*5;if(Math.abs(v)>=10)out.push({pair:pr,value:Math.max(-200,Math.min(80,v)),current:settings.kerning[pr]??null});}
  return out.sort((x,y)=>Math.abs(y.value)-Math.abs(x.value)).slice(0,40);}
function setKern(pair,v){if(v==null||v===0)delete settings.kerning[pair];else settings.kerning[pair]=Math.round(v);drawPreview();scheduleSave();emit('spacing',pair);}
const COVER=[['Nagybetű',SETS.upper.chars],['Magyar ékezetes',SETS.accent.chars],['Francia ékezetes',SETS.accentFr.chars],['Kisbetű',SETS.lower.chars],['Számok',SETS.digits.chars],['Írásjelek',SETS.punct.chars]];
function coverage(){return COVER.map(([name,chars])=>{const a=[...chars];return {name,total:a.length,done:a.filter(c=>hasInk(glyphs[c])).length,missing:a.filter(c=>!hasInk(glyphs[c])).join('')};});}
function exportIssues(){const out=[],has=c=>hasInk(glyphs[c]);
  out.push({level:'ok',title:'Kontúrirány',detail:'A külső kontúrok egy irányba, a lyukak ellentétesen futnak (exportkor automatikus).'});
  out.push({level:'ok',title:'Átfedő kontúrok',detail:'A betűk képből vektorizálódnak, így az átfedések exportkor összeolvadnak.'});
  const dbl=['Ő','Ű','ő','ű'].filter(c=>!has(c));
  out.push(dbl.length?{level:'red',title:'Hiányzó Ő/Ű',detail:`Hiányzik: ${dbl.join(' ')}. Dupla ékezet (˝) kell, nem umlaut. Rajzold meg a ˝ jelet (vagy legalább a ´ jelet), és rakd össze az ékezeteseket.`}:{level:'ok',title:'Ő/Ű dupla ékezettel',detail:'Megvan mind a négy.'});
  const os=overshoot(),round=[...'OCGSQoec'].filter(has),noOver=round.filter(c=>{const b=glyphs[c]._bbox||(renderGlyph(glyphs[c]),glyphs[c]._bbox);if(!b)return false;const top=(BASE_PX-b.y0)/K,bot=(BASE_PX-b.y1)/K,h=c===c.toUpperCase()?settings.cap:settings.xh;return top<h+os*0.3||bot>-os*0.3;});
  out.push(noOver.length?{level:'warn',title:'Túlnyúlás hiányzik',detail:`Kerek betűk, amelyek nem lógnak ki kicsit a vonalakon túl: ${noOver.join(' ')}. Optikailag kisebbnek fognak látszani.`}:{level:'ok',title:'Túlnyúlás',detail:round.length?'A kerek betűk túlnyúlnak.':'Még nincs kerek betű.'});
  const lowMiss=[...SETS.lower.chars].filter(c=>!has(c)),upMiss=[...SETS.upper.chars].filter(c=>!has(c));
  out.push(upMiss.length||lowMiss.length?{level:upMiss.length?'red':'warn',title:'Alapkészlet',detail:`Hiányzik: ${(upMiss.join('')+' '+lowMiss.join('')).trim()}`}:{level:'ok',title:'Alapkészlet',detail:'A–Z és a–z megvan.'});
  const m=settings.meta||{};out.push(m.ascender>0&&m.descender<0?{level:'ok',title:'Függőleges méretek',detail:`Ascender ${m.ascender}, descender ${m.descender}.`}:{level:'red',title:'Függőleges méretek',detail:'Állítsd be az ascender és descender értéket.'});
  return out;}

/* ================= stílus-pillanatképek, szó-renderelés, eltérés ================= */
const styleParams=()=>JSON.parse(JSON.stringify({geo:settings.geo,cap:settings.cap,xh:settings.xh,gridW:settings.gridW}));
function withParams(params,fn){const keep=styleParams();Object.assign(settings,{geo:params.geo,cap:params.cap,xh:params.xh,gridW:params.gridW});try{return fn();}finally{Object.assign(settings,keep);}}
// egy szó a megadott stílussal (generált vázból), vagy params nélkül a saját betűkkel
function renderWord(word,params,hPx=48,color){const parts=[];
  const draw=ch=>{if(params){const st=buildGeoStrokes(ch)||buildGeoStrokes(ch.normalize('NFD')[0]);if(!st)return null;const c=mk(G,G),x=c.getContext('2d');for(const q of st)drawStroke(x,q);return c;}
    const g=glyphs[ch];return hasInk(g)?renderGlyph(g):null;};
  const run=()=>{for(const ch of word){if(ch===' '){parts.push({space:settings.space});continue;}const c=draw(ch);if(!c){parts.push({space:300});continue;}
    const b=params?bboxOf(c):glyphs[ch]._bbox;if(!b){parts.push({space:300});continue;}const sb=params?{l:settings.side,r:settings.side}:sbOf(ch);parts.push({c,b,sb});}};
  params?withParams(params,run):run();
  const sc=hPx/(1100*K),top=BASE_PX-950*K;let W=4;for(const q of parts)W+=q.space?q.space*K*sc:(q.sb.l*K+(q.b.x1-q.b.x0+1)+q.sb.r*K)*sc;
  const out=mk(Math.max(1,Math.ceil(W)),Math.ceil(hPx)),x=out.getContext('2d');let px=2;
  for(const q of parts){if(q.space){px+=q.space*K*sc;continue;}px+=q.sb.l*K*sc;x.drawImage(q.c,q.b.x0,top,q.b.x1-q.b.x0+1,1100*K,px,0,(q.b.x1-q.b.x0+1)*sc,hPx);px+=((q.b.x1-q.b.x0+1)+q.sb.r*K)*sc;}
  return color?tinted(out,color):out;}
// eltérés: generált betű vs. a rajzolt betűkből mért célértékek (vastagság, tintasűrűség), 0–100%
function deviation(){const out={},drawnU=[],drawnL=[];
  for(const ch of ALL){const g=glyphs[ch];if(!hasInk(g)||g.gen||g.comp||g.ai||SETS.marks.chars.includes(ch)||SETS.punct.chars.includes(ch))continue;const st=shapeStats(renderGlyph(g));if(st)(ch===ch.toLowerCase()&&ch!==ch.toUpperCase()?drawnL:drawnU).push(st);}
  const med=(a,k)=>{const v=a.map(o=>o[k]).sort((x,y)=>x-y);return v[Math.floor(v.length/2)];};
  const tgt=a=>a.length?{weight:med(a,'weight'),dens:med(a,'dens')}:null,TU=tgt(drawnU)||tgt(drawnL),TL=tgt(drawnL)||TU;if(!TU)return out;
  for(const ch of ALL){const g=glyphs[ch];if(!hasInk(g)||!(g.gen||g.ai)||SETS.marks.chars.includes(ch))continue;const st=shapeStats(renderGlyph(g));if(!st)continue;
    const T=ch===ch.toLowerCase()&&ch!==ch.toUpperCase()?TL:TU,dw=(st.weight-T.weight)/T.weight,dd=(st.dens-T.dens)/T.dens;
    out[ch]={pct:Math.min(100,Math.round((Math.abs(dw)*0.6+Math.abs(dd)*0.4)*100)),items:[['vonalvastagság',Math.round(dw*100)],['optikai súly',Math.round(dd*100)]]};}
  return out;}

/* ================= Ductus API (Enki + UI) ================= */
const GEN_CHARS=()=>[...SETS.upper.chars,...SETS.lower.chars,...SETS.digits.chars,...SETS.marks.chars,'.',',','-','!',':',';','«','»','‹','›','–','—'];
function state(){
  const drawn=[],gen=[],ai=[];
  for(const ch of ALL){const g=glyphs[ch];if(!hasInk(g))continue;(g.ai?ai:(g.gen||g.comp)?gen:drawn).push(ch);}
  return {current:cur,template:settings.grid.preset,style:{...settings.geo},metrics:{cap:settings.cap,xh:settings.xh,desc:settings.desc,gridW:settings.gridW,capMaxForAccents:capMax()},
    drawn:drawn.join(''),generated:gen.join(''),ai:ai.join(''),guides:{cap:settings.cap,xh:settings.xh,desc:settings.desc,gap:settings.capAccentGap,room:settings.accentRoom,xmid:settings.xmid,cmid:settings.cmid},capFlat:settings.capFlat,missing:ALL.filter(c=>!hasInk(glyphs[c])&&!SETS.punct.chars.includes(c)).join('')};
}
function snapshot(){return JSON.parse(JSON.stringify({geo:settings.geo,cap:settings.cap,xh:settings.xh,desc:settings.desc,gridW:settings.gridW,preset:settings.grid.preset,els:settings.grid.els}));}
function restoreSnap(s){settings.geo=s.geo;settings.cap=s.cap;settings.xh=s.xh;settings.desc=s.desc;settings.gridW=s.gridW;settings.grid.preset=s.preset;settings.grid.els=s.els;
  syncControls();geoSync();emit('preset',s.preset);gridChanged();}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const api={
  SETS,ALL,
  state,snapshot,restore:restoreSnap,
  setStatus,
  setTemplate(name){if(!PRESET_W[name]&&name!=='auto')return false;applyPreset(name);settings.grid.show=true;syncControls();gridChanged();return true;},
  setStyle(p){const g=settings.geo;
    if(p.weight!=null)g.wv=Math.round(clamp(+p.weight,8,220));
    if(p.contrast!=null)g.contrast=+clamp(+p.contrast,0.3,1.3).toFixed(2);
    if(p.midHeight!=null){g.mid=+clamp(+p.midHeight,0.25,0.75).toFixed(2);g.bowl=clamp(g.mid,.4,.6);}
    if(p.crossbar!=null)g.cb=+clamp(+p.crossbar,0.15,0.6).toFixed(2);
    if(p.slant!=null)g.slant=Math.round(clamp(+p.slant,-12,20));
    if(p.terminals==='round'||p.terminals==='square')g.cap=p.terminals;
    geoSync();if(settings.grid.preset==='auto')settings.grid.els=presetEls('auto');regenAll();redrawEditor();scheduleSave();},
  setMetrics(p){if(p.capHeight!=null)settings.cap=Math.round(clamp(+p.capHeight,300,capMax()));if(p.xHeight!=null)settings.xh=Math.round(clamp(+p.xHeight,200,800));
    if(p.width!=null)settings.gridW=Math.round(clamp(+p.width,150,900));if(settings.grid.preset!=='auto'&&!String(settings.grid.preset).startsWith('saved:'))settings.grid.els=presetEls(settings.grid.preset);syncControls();gridChanged();},
  generate(set){const chars=set==='all'?GEN_CHARS():[...(SETS[set]||SETS.upper).chars,...SETS.marks.chars];const n=generateGeo(chars);buildAccentsQuiet();ALL.forEach(updateThumb);redrawEditor();drawPreview();scheduleSave();return n;},
  measure(ch,set='none'){if(!hasInk(glyphs[ch]))return false;runGeoFrom(ch,set);return true;},
  select(ch){if(!ALL.includes(ch))return false;select(ch);return true;},
  buildAccents(){buildAccents();},
  sheet(chars){const list=(chars||ALL.filter(c=>hasInk(glyphs[c]))).filter(c=>hasInk(glyphs[c])).slice(0,24);return list.length?{chars:list.join(''),png:sampleSheet(list)}:null;},
  exportOTF,
  saveNow,listVersions,loadVersion,
  exportLetter,current(){return cur;},
  setTool,tool(){return tool;},
  theme(){readTheme();cmpCache=null;redrawEditor();ALL.forEach(updateThumb);},
  setCompare(on){compareOn=!!on;redrawEditor();},compareDiff(){const ci=compareInfo(cur);return ci?ci.diff:null;},
  glyphCanvas(ch){const g=glyphs[ch];return hasInk(g)?renderGlyph(g):null;},glyphInfo(ch){const g=getG(ch),t=hasInk(g)?traceGlyph(ch):null,sb=sbOf(ch);return {ch,adv:t?t.adv:null,l:sb.l,r:sb.r,status:!hasInk(g)?'üres':g.ai?'AI':(g.gen||g.comp)?'generált':'rajzolt'};},
  sb:sbOf,setSB,kernSuggestions,setKern,kerning(){return {...settings.kerning};},gapOf,
  coverage,exportIssues,meta(){return {...settings.meta,family:settings.fontName};},setMeta(m){if(m.family!=null){settings.fontName=m.family;const f=$('#fontName');if(f)f.value=m.family;}settings.meta={...settings.meta,...m};delete settings.meta.family;scheduleSave();},
  setFrSpacing(on){settings.frSpacing=!!on;scheduleSave();},frSpacing(){return !!settings.frSpacing;},
  setCapFlat(v){settings.capFlat=Math.max(0.4,Math.min(1,+v));buildAccentsQuiet();ALL.forEach(updateThumb);redrawEditor();drawPreview();scheduleSave();},
  fontBuffer(){try{return buildOTF().buf;}catch(e){console.warn(e);return null;}},
  styleParams,renderWord,deviation,
  presets(){return settings.presets||[];},
  savePreset(name,source='saved',params){settings.presets=[...(settings.presets||[]),{id:Date.now().toString(36)+Math.random().toString(36).slice(2,5),name,source,params:params||styleParams()}];scheduleSave();emit('presets');},
  removePreset(id){settings.presets=(settings.presets||[]).filter(p=>p.id!==id);scheduleSave();emit('presets');},
  applyPreset(id){const pr=(settings.presets||[]).find(p=>p.id===id);if(!pr)return false;settings.geo={...pr.params.geo};settings.cap=pr.params.cap;settings.xh=pr.params.xh;settings.gridW=pr.params.gridW;
    if(settings.grid.preset==='auto')settings.grid.els=presetEls('auto');syncControls();geoSync();regenAll();redrawEditor();scheduleSave();return true;},
  regenOne(ch){const n=generateGeo([ch],{onlyMissing:false});buildAccentsQuiet();ALL.forEach(updateThumb);redrawEditor();drawPreview();scheduleSave();return n;},
  resetStyle(){settings.geo={wv:70,contrast:1,cap:'round',cb:.38,mid:.5,bowl:.52,slant:0};geoSync();if(settings.grid.preset==='auto')settings.grid.els=presetEls('auto');regenAll();redrawEditor();scheduleSave();},
  clearGenerated(){const list=Object.keys(glyphs).filter(c=>glyphs[c].gen||glyphs[c].comp||glyphs[c].ai);for(const c of list){const g=glyphs[c];pushHist(g);g.strokes=[];g.img=null;g.imgURL=null;g.gen=false;g.comp=false;g.ai=false;g.ver++;updateThumb(c);}redrawEditor();drawPreview();scheduleSave();setStatus(`${list.length} generált betű törölve. A kézzel rajzolt betűk megmaradtak.`);return list.length;},
  clearCurrent(){$('#clear').click();},
  svgOf(ch){const t=traceGlyph(ch||cur);if(!t)return null;const top=1000;const d=t.cmds.map(c=>c.t==='M'?`M${c.x} ${top-c.y}`:c.t==='Q'?`Q${c.cx} ${top-c.cy} ${c.x} ${top-c.y}`:'Z').join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t.adv} 1250" width="${t.adv}" height="1250"><path d="${d}" fill="#151412"/></svg>`;},
  download,fileSafe,
  undo,redo,history(){return {canUndo:undoIdx>0,canRedo:undoIdx<undoStack.length-1};},
  hasWork(){return ALL.some(c=>hasInk(glyphs[c]));},
  loadFont(buf,opts){try{return loadFontBuffer(buf,opts);}catch(e){console.error(e);setStatus('Ezt a fontot nem tudtam megnyitni: '+e.message);return null;}},
  refreshMap(){ALL.forEach(updateThumb);},
};
return api;

}
