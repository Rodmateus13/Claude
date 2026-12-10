// Shared idle-shop engine. A game page defines window.GAME (theme, texts, draw hooks) and then loads this file.
{
const G=window.GAME,W=360,H=640,OX=[55,135,215,295];
const SPK='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M16 8a5 5 0 0 1 0 8M18.5 5.5a8.5 8.5 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const MUTE='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
document.body.insertAdjacentHTML('afterbegin',`
<div class="top">${window.parent!==window?'<button class="back" id="bk" aria-label="Voltar à Central de Jogos"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>':''}<div class="ttl"><h1 id="nm"></h1><small id="sub"></small></div>
 <div class="cash" id="cash"><i class="${G.money}"></i><span id="mo">0</span></div>
 <button id="upb">Melhorias<b id="dot" hidden></b></button></div>
<div class="bar"><div id="barf"></div><span id="barl"></span></div>
<div class="stage"><canvas id="c" aria-label="${G.aria}"></canvas><button class="ic" id="snd" aria-label="Ligar ou desligar som"></button><div class="toast" id="to"></div><div class="hint" id="hi">${G.hint}</div></div>
<div class="sheet" id="sh"><div class="panel" role="dialog" aria-labelledby="ph"><h2 id="ph">Melhorias</h2><p id="pp"></p><div id="ul"></div><button class="wide gray" id="cl">Voltar ao jogo</button></div></div>
<div class="sheet mid" id="off"><div class="panel" role="dialog" aria-labelledby="oh"><h2 id="oh">Bem-vindo de volta!</h2><p id="ot"></p><div class="big" id="ov"></div><button class="wide" id="ob">Coletar</button></div></div>`);
const $=id=>document.getElementById(id);

// ---------- save ----------
let S={money:0,idx:0,un:0,paid:0,up:{spd:0,cap:0,oven:0,price:0,pat:0,hspd:0,hcap:0},rate:0,last:0,mute:0,br:[]};
try{const s=JSON.parse(localStorage.getItem(G.key));if(s)S={...S,...s,up:{...S.up,...s.up}}}catch(e){}
// remote copy: through the hub's db when opened inside it, else directly; never written before the first read answers
const inHub=window.parent!==window,remote={ok:false,last:''};
if(inHub)$('bk').onclick=()=>{save(1);window.parent.postMessage({t:'close'},'*')};
function push(){const s=JSON.stringify(S);if(!remote.ok||s===remote.last)return;remote.last=s;
 if(inHub)window.parent.postMessage({t:'save',k:G.key,s},'*');else window.Cloud&&Cloud.put(G.key,s)}
const save=now=>{S.last=Date.now();try{localStorage.setItem(G.key,JSON.stringify(S))}catch(e){}if(now)push()};
function adopt(s){if(s)try{const r=JSON.parse(s);if((r.last||0)>=(S.last||0)){S={...S,...r,up:{...S.up,...r.up}};build();paintSnd()}}catch(e){}
 remote.ok=true;if(!welcomed)welcome();push()}

function fmt(n){if(n<1000)return String(Math.floor(n));const u=['K','M','B','T','Qa','Qi','Sx','Sp','Oc','No'];let i=-1;while(n>=1000&&i<u.length-1){n/=1000;i++}return (n<100?n.toFixed(1).replace(/\.0$/,''):Math.floor(n))+u[i]}
console.assert(fmt(5)==='5'&&fmt(1500)==='1.5K'&&fmt(2e6)==='2M'&&fmt(123456)==='123K','fmt');

// ---------- sound: tiny WebAudio synth, starts on first gesture ----------
let ac=null;
function audio(){if(!ac)try{ac=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}if(ac&&ac.state==='suspended')ac.resume().catch(()=>{})}
function tone(f,d=.08,type='square',v=.04,f2){if(S.mute||!ac)return;const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d+.02)}
const seq=(fs,gap=.07)=>fs.forEach((f,i)=>setTimeout(()=>tone(f,.14,'triangle',.07),i*gap*1000));
const SFX={pick:n=>tone(420+n*25,.05,'square',.025),drop:()=>tone(330,.05,'triangle',.05),
 cash:()=>seq([988,1319],.06),sell:()=>tone(660,.09,'sine',.05,990),unlock:()=>seq([523,659,784,1047]),up:()=>tone(440,.18,'triangle',.07,880),pay:()=>tone(220,.03,'sine',.03)};
const sndB=$('snd');const paintSnd=()=>sndB.innerHTML=S.mute?MUTE:SPK;paintSnd();
sndB.onclick=()=>{S.mute^=1;paintSnd();audio();save(1)};

// ---------- economy ----------
const mult=()=>3**S.idx;
const price=()=>G.price*mult()*(1+.2*S.up.price)*(F.deco?1.5:1);
const prodT=()=>G.prodT*.9**S.up.oven;
const pcap=()=>4+S.up.cap,hcap=()=>3+Math.floor(S.up.cap/2)+S.up.hcap;
const hspd=()=>80*(1+.1*S.up.hspd),serveT=()=>.3/(1+.08*S.up.hspd);
const pspd=()=>110*(1+.08*S.up.spd);
const upCost=k=>Math.ceil(G.upBase*1.65**S.up[k]*(1+S.idx*.5));
const UPS=[['spd',l=>`Velocidade +${l*8}%`,20],['cap',l=>`Carrega ${4+l} ${G.items}`,26],['oven',()=>`Produz 1 a cada ${prodT().toFixed(1)}s`,20],['price',l=>`Preço +${l*20}%`,999],['pat',l=>`Pedidos de até ${3+l} ${G.items}`,12],
 ['hspd',l=>`Equipe ${l*10}% mais rápida, atendimento ${l*8}% mais rápido`,20],['hcap',()=>`Cada ajudante carrega ${hcap()} ${G.items}`,20]];
const UNL=G.unl;
const padCost=()=>UNL[S.un].c*mult();
const name=(i=S.idx)=>G.names[i]||(G.extraName+' '+(i-G.names.length+2));
// finished branches keep earning on their own; investing in one adds its base rate again
const brRate=i=>G.price*3**i*1.5*(1+(S.br[i]||0))*(1+.2*S.up.price);
const brCost=i=>Math.ceil(G.price*3**i*100*1.8**(S.br[i]||0));
const OLD=G.unit==='Filial'?['Minhas filiais','sozinhas','suas filiais']:['Meus campos','sozinhos','seus campos antigos'];
const passive=()=>{let r=0;for(let i=0;i<S.idx;i++)r+=brRate(i);return r};

// ---------- world ----------
let P,st,dock,F,custs,vehs,helpers,piles,fl,parts,spawnT,vehT,shake=0,secInc=0,secT=0;
const mkSt=x=>({x,n:0,t:0,pop:0});
const mkHelper=()=>({x:30,y:240,c:0,t:0,m:'get',o:null,d:null,face:1,col:['#3b82c4','#8a4fd1','#2e9e5b'][helpers.length%3]});
function apply(u){({st:()=>st.push(mkSt(u.x)),helper:()=>helpers.push(mkHelper()),staff:()=>F.staff=1,boost:()=>F.boost=1,lane:()=>F.lane={n:0,pop:0},deco:()=>F.deco=1})[u.k]()}
function build(){
 P={x:140,y:260,c:0,t:0,face:1};st=[mkSt(55)];dock={n:0,pop:0};F={staff:0,boost:0,deco:0,lane:null};
 custs=[];vehs=[];helpers=[];piles=[{x:262,y:355,v:0},{x:300,y:520,v:0}];fl=[];parts=[];spawnT=1;vehT=3;
 for(let i=0;i<S.un;i++)apply(UNL[i]);
 $('nm').textContent=name();sub();bar();
}
function bar(){const u=UNL[S.un],n=UNL.length;$('barf').style.width=(S.un/(n-1)*100)+'%';$('barl').textContent=`${S.un}/${n-1} · próximo: ${u.n}`}

// ---------- input ----------
const keys={};let joy=null;
addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=1;audio()});addEventListener('keyup',e=>keys[e.key.toLowerCase()]=0);
const cv=$('c'),cx=cv.getContext('2d');
cv.addEventListener('pointerdown',e=>{audio();joy={sx:e.clientX,sy:e.clientY,dx:0,dy:0};cv.setPointerCapture(e.pointerId);$('hi').style.display='none'});
cv.addEventListener('pointermove',e=>{if(joy){joy.dx=e.clientX-joy.sx;joy.dy=e.clientY-joy.sy}});
const endJoy=()=>joy=null;cv.addEventListener('pointerup',endJoy);cv.addEventListener('pointercancel',endJoy);
let sc=1,ox=0,oy=0,dpr=1,vw=W,vh=H,camX=null,camY=null;
// fill the screen: portrait covers (camera pans the small overflow), landscape fits whole
function resize(){const r=cv.getBoundingClientRect();dpr=devicePixelRatio||1;cv.width=r.width*dpr;cv.height=r.height*dpr;sc=r.width<=r.height?Math.max(r.width/W,r.height/H):Math.min(r.width/W,r.height/H);vw=r.width/sc;vh=r.height/sc}
const camT=(p,v,w)=>v>=w?(w-v)/2:Math.max(0,Math.min(w-v,p-v/2));
console.assert(camT(0,270,360)===0&&camT(360,270,360)===90&&camT(5,400,360)===-20,'camT');
const ro=new ResizeObserver(resize);ro.observe(cv);

// ---------- helpers ----------
const near=(a,x,y,r)=>Math.hypot(a.x-x,a.y-y)<r;
function mv(o,tx,ty,sp,dt){const dx=tx-o.x,dy=ty-o.y,d=Math.hypot(dx,dy);if(d<3)return true;const s=Math.min(d,sp*dt);o.x+=dx/d*s;o.y+=dy/d*s;if(Math.abs(dx)>1)o.face=Math.sign(dx);return false}
const blocked=(x,y)=>x<14||x>(F.lane?318:346)||y<130||y>628||(x>32&&x<238&&y>332&&y<378)||(F.boost&&x>22&&x<128&&y>500&&y<570);
const staffed=()=>F.staff||near(P,180,318,30);
const fly=(x,y,s,c)=>fl.push({x,y,s,c,t:1});
let tt=0;function toast(s){const t=$('to');t.textContent=s;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),2200)}
function burst(x,y,n,cols){for(let i=0;i<n;i++){const a=Math.random()*6.28,s=60+Math.random()*160;parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-120,t:1.2+Math.random()*.6,c:cols[i%cols.length],r:2+Math.random()*3})}}
// coins fly from a world point to the money counter at the top
function coinsTo(x,y){const cr=cv.getBoundingClientRect(),mr=$('cash').getBoundingClientRect(),tx=(mr.left+16-cr.left-ox)/sc,ty=(mr.top+12-cr.top-oy)/sc;
 for(let i=0;i<7;i++)parts.push({fx:x+(Math.random()-.5)*20,fy:y,tx,ty,t:.55+i*.05,t0:.55+i*.05})}
function bump(){const c=$('cash');c.classList.remove('bump');void c.offsetWidth;c.classList.add('bump')}

function sub(){const p=passive();$('sub').textContent=`${G.unit} ${S.idx+1} · preços ×${fmt(mult())}`+(p?` · +${fmt(p)}/s`:'')}
function step(dt){
 S.money+=passive()*dt;
 let vx=(keys.arrowright||keys.d?1:0)-(keys.arrowleft||keys.a?1:0),vy=(keys.arrowdown||keys.s?1:0)-(keys.arrowup||keys.w?1:0);
 if(joy){const l=Math.hypot(joy.dx,joy.dy);if(l>6){vx=joy.dx/Math.max(l,40);vy=joy.dy/Math.max(l,40)}}
 const l=Math.hypot(vx,vy);if(l>1){vx/=l;vy/=l}
 const sp=pspd()*dt,nx=P.x+vx*sp,ny=P.y+vy*sp;
 if(!blocked(nx,P.y))P.x=nx;if(!blocked(P.x,ny))P.y=ny;if(vx)P.face=Math.sign(vx);
 P.walk=l>.1;P.t+=dt;
 for(const o of st)if(near(P,o.x,140,30)&&o.n>0&&P.c<pcap()&&P.t>.11){o.n--;P.c++;P.t=0;SFX.pick(P.c)}
 if(P.c>0&&P.t>.09){
  if(near(P,70,322,32)&&dock.n<40){P.c--;dock.n++;dock.pop=1;P.t=0;SFX.drop()}
  else if(F.lane&&near(P,300,460,32)&&F.lane.n<40){P.c--;F.lane.n++;F.lane.pop=1;P.t=0;SFX.drop()}}
 for(const p of piles)if(p.v>0&&near(P,p.x,p.y,36)){S.money+=p.v;fly(p.x,p.y-20,'+'+fmt(p.v),'#ffe066');coinsTo(p.x,p.y);bump();SFX.cash();p.v=0}
 const pd=UNL[S.un];
 if(pd&&near(P,pd.x,pd.y,26)&&S.money>0){
  const c=padCost(),pay=Math.min(S.money,c-S.paid,Math.max(c*dt/1.2,1));S.money-=pay;S.paid+=pay;if(Math.random()<.3)SFX.pay();
  if(S.paid>=c){S.paid=0;SFX.unlock();shake=.35;burst(pd.x,pd.y,50,G.confetti);
   if(pd.k==='next'){S.idx++;S.un=0;build();toast('Bem-vindo a '+name()+'!')}else{S.un++;apply(pd);toast(pd.n+' desbloqueado!');bar()}
   save(1)}}
 for(const o of st){o.pop=Math.max(0,o.pop-dt*5);if(o.n<8&&(o.t+=dt)>prodT()){o.t=0;o.n++;o.pop=1}}
 dock.pop=Math.max(0,dock.pop-dt*5);if(F.lane)F.lane.pop=Math.max(0,F.lane.pop-dt*5);
 for(const h of helpers){
  h.t+=dt;
  if(h.m==='get'){
   h.o=h.o||st.reduce((a,b)=>b.n>a.n?b:a);
   if(mv(h,h.o.x,142,hspd(),dt)&&h.t>.25){if(h.o.n>0){h.o.n--;h.c++;h.t=0}if(h.c>=hcap()||(h.o.n===0&&h.c>0)){h.m='put';h.o=null}}
  }else{
   h.d=h.d||(F.lane&&F.lane.n<dock.n?{x:300,y:460,s:F.lane}:{x:70,y:322,s:dock});
   if(mv(h,h.d.x,h.d.y,hspd(),dt)&&h.t>.15){if(h.c>0&&h.d.s.n<40){h.c--;h.d.s.n++;h.d.s.pop=1;h.t=0}if(!h.c){h.m='get';h.d=null}}}}
 // walk-in customers
 if((spawnT-=dt)<0){spawnT=(F.boost?2:3.4)*(.7+Math.random()*.6);if(custs.filter(c=>!c.out).length<(F.boost?G.qMax[1]:G.qMax[0]))
  custs.push({x:180,y:700,want:1+Math.floor(Math.random()*(3+S.up.pat)),got:0,t:0,out:0,face:1,col:`hsl(${Math.random()*360|0} 60% 55%)`,v:Math.random()})}
 let qi=0;
 for(const c of custs){
  if(c.out){if(mv(c,180,720,G.cSpeed,dt))c.gone=1;continue}
  const at=mv(c,180,G.qY+qi*G.qGap,G.cSpeed,dt);
  if(qi===0&&at&&staffed()&&dock.n>0&&(c.t+=dt)>(F.staff?serveT():.3)){c.t=0;dock.n--;c.got++;
   if(c.got>=c.want){const v=price()*c.want*(F.boost?1.2:1);piles[0].v+=v;secInc+=v;c.out=1;fly(c.x,c.y-50,G.happy,'#fff');SFX.sell()}}
  qi++}
 custs=custs.filter(c=>!c.gone);
 // side lane vehicles
 if(F.lane){
  if((vehT-=dt)<0){vehT=5+Math.random()*3;if(vehs.filter(c=>!c.out).length<G.lane.max)vehs.push({y:720,want:G.lane.want+Math.floor(Math.random()*(3+S.up.pat)),got:0,t:0,col:`hsl(${Math.random()*360|0} 60% 48%)`})}
  let ci=0;
  for(const c of vehs){
   if(c.out){c.y-=150*dt;if(c.y<-80)c.gone=1;continue}
   const ty=460+ci*G.lane.gap,d=ty-c.y;c.y+=Math.sign(d)*Math.min(Math.abs(d),120*dt);
   if(ci===0&&Math.abs(d)<2&&F.lane.n>0&&(c.t+=dt)>.35){c.t=0;F.lane.n--;c.got++;if(c.got>=c.want){const v=price()*c.want*2;piles[1].v+=v;secInc+=v;c.out=1;SFX.sell()}}
   ci++}
  vehs=vehs.filter(c=>!c.gone)}
 // automated income rate, used for offline earnings
 if((secT+=dt)>=1){if(F.staff&&helpers.length)S.rate=S.rate*.95+secInc/secT*.05;secInc=0;secT=0}
 for(const f of fl){f.t-=dt;f.y-=30*dt}fl=fl.filter(f=>f.t>0);
 for(const p of parts){p.t-=dt;if(p.vx!==undefined){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=380*dt}}parts=parts.filter(p=>p.t>0);
 shake=Math.max(0,shake-dt);
 const k=camX===null?1:Math.min(1,dt*8);camX+=(camT(P.x,vw,W)-camX)*k;camY+=(camT(P.y-20,vh,H)-camY)*k;ox=-camX*sc;oy=-camY*sc;
}

// where the guide arrow points
function goal(){
 const pd=UNL[S.un];
 if(pd&&S.money>=padCost()-S.paid)return pd;
 if(P.c>0)return F.lane&&F.lane.n<dock.n?{x:300,y:460}:{x:70,y:322};
 const p=piles.find(p=>p.v>0);if(p)return p;
 if(!F.staff&&dock.n>0&&custs.some(c=>!c.out))return{x:180,y:318};
 const o=st.reduce((a,b)=>b.n>a.n?b:a);return o.n>0?{x:o.x,y:140}:null;
}

// ---------- drawing ----------
const rr=(x,y,w,h,r)=>{cx.beginPath();cx.roundRect(x,y,w,h,r)};
const ell=(x,y,a,b)=>{cx.beginPath();cx.ellipse(x,y,a,b,0,0,7)};
function label(s,x,y,sz,col){cx.font=`800 ${sz}px ${G.font}`;cx.textAlign='center';cx.lineJoin='round';cx.lineWidth=4;cx.strokeStyle='#000a';cx.strokeText(s,x,y);cx.fillStyle=col||'#fff';cx.fillText(s,x,y)}
function stack(x,y,n,pop){n=Math.min(n,G.stackMax);const s=1+(pop||0)*.25;for(let i=0;i<n;i++)G.item(E,x,y-i*G.stackStep*(i===n-1?s:1),i===n-1)}
function guy(x,y,shirt,hat,carry,face,walk){
 cx.fillStyle='#0002';ell(x,y+2,12,5);cx.fill();
 const b=walk?Math.abs(Math.sin(perf/70+x))*2.5:Math.sin(perf/300+x)*.6,lg=walk?Math.sin(perf/70+x)*3:0;
 cx.fillStyle='#333';rr(x-7,y-8+lg,5,9-lg,2);cx.fill();rr(x+2,y-8-lg,5,9+lg,2);cx.fill();
 cx.fillStyle=shirt;rr(x-10,y-25-b,20,19,7);cx.fill();cx.fillStyle='#0002';rr(x-10,y-12-b,20,6,3);cx.fill();
 cx.fillStyle=shirt;if(carry>0){rr(x-13,y-30-b,5,12,2.5);cx.fill();rr(x+8,y-30-b,5,12,2.5);cx.fill()}else{rr(x-13,y-22-b,5,12,2.5);cx.fill();rr(x+8,y-22-b,5,12,2.5);cx.fill()}
 cx.fillStyle='#f0c29a';cx.beginPath();cx.arc(x,y-31-b,8,0,7);cx.fill();
 cx.fillStyle='#2a1d12';cx.beginPath();cx.arc(x+3*face,y-32-b,1.4,0,7);cx.fill();cx.beginPath();cx.arc(x-1+3*face,y-32-b,1.4,0,7);cx.fill();
 if(hat.t==='chef'){cx.fillStyle='#fff';rr(x-7,y-42-b,14,6,2);cx.fill();for(const d of[-5,0,5]){cx.beginPath();cx.arc(x+d,y-45-b,5,0,7);cx.fill()}}
 else if(hat.t==='cap'){cx.fillStyle=hat.c;cx.beginPath();cx.arc(x,y-34-b,8,Math.PI,0);cx.fill();rr(x+(face>0?2:-12),y-35-b,10,3,1.5);cx.fill()}
 else if(hat.t==='helmet'){cx.fillStyle=hat.c;cx.beginPath();cx.arc(x,y-34-b,8.5,Math.PI,0);cx.fill();cx.fillRect(x-11,y-35-b,22,3)}
 else if(hat.t==='hair'){cx.fillStyle=hat.c;cx.beginPath();cx.arc(x,y-33-b,8,Math.PI*1.05,-.05);cx.fill()}
 if(carry>0)stack(x,y-44-b,carry);
}
function bubble(x,y,n){cx.fillStyle='#0003';rr(x-19,y-14,40,22,10);cx.fill();rr(x-20,y-16,40,22,10);cx.fillStyle='#fff';cx.fill();
 G.item(E,x-8,y,1);cx.fillStyle='#1d1a15';cx.font=`800 14px ${G.font}`;cx.textAlign='left';cx.fillText(n,x+5,y)}
function pile(p){const n=Math.min(12,2+Math.log10(p.v/price()+1)*5|0);
 for(let i=0;i<n;i++){const bx=p.x+(i%3-1)*10,by=p.y-(i/3|0)*4;
  if(G.money==='coin'){cx.fillStyle='#c99a1a';ell(bx,by+1.5,7,3.5);cx.fill();cx.fillStyle='#ffd34a';ell(bx,by,7,3.5);cx.fill()}
  else{cx.fillStyle='#2e7d32';rr(bx-8,by-3,16,8,2);cx.fill();cx.fillStyle='#5cbf60';rr(bx-8,by-5,16,8,2);cx.fill();cx.fillStyle='#d6b25a';cx.fillRect(bx-1,by-5,2,8)}}}

let perf=0;const E={rr,ell,label,stack,guy,get cx(){return cx},get perf(){return perf},get S(){return S},get F(){return F},W,H};
function draw(){
 cx.setTransform(1,0,0,1,0,0);E.fc=G.floors[S.idx%G.floors.length];cx.fillStyle=E.fc[1];cx.fillRect(0,0,cv.width,cv.height);
 const sx=shake?(Math.random()-.5)*8*shake/.35:0,sy=shake?(Math.random()-.5)*8*shake/.35:0;
 cx.setTransform(dpr*sc,0,0,dpr*sc,dpr*(ox+sx*sc),dpr*(oy+sy*sc));
  G.back(E);
 if(F.lane){stack(304,470,F.lane.n,F.lane.pop);label(G.laneName,300,G.laneLabelY,12)}
 for(const x of OX){const o=st.find(o=>o.x===x);if(!o)continue;G.station(E,o);
  cx.fillStyle='#0006';rr(x-20,126,40,6,3);cx.fill();cx.fillStyle=G.barCol;rr(x-20,126,40*Math.min(1,o.t/prodT()),6,3);cx.fill();
  stack(x,G.stY,o.n,o.pop);if(o.n>=8)label('MÁX',x+26,G.stY-8,10,'#ffe066')}
 const pd=UNL[S.un];
 if(pd){const c=padCost(),p=S.paid/c,ok=S.money>=c-S.paid,pul=1+(ok?.07:.03)*Math.sin(perf/150);
  cx.save();cx.translate(pd.x,pd.y);cx.scale(pul,pul);cx.fillStyle='#0005';rr(-27,-21,54,42,9);cx.fill();cx.fillStyle='#3cb371';rr(-27,21-42*p,54,42*p,9);cx.fill();
  cx.setLineDash([6,4]);cx.lineWidth=3;cx.strokeStyle=ok?'#fff':'#fff9';rr(-27,-21,54,42,9);cx.stroke();cx.setLineDash([]);cx.restore();
  label(pd.n,pd.x,pd.y-28,13);label(fmt(c-S.paid),pd.x,pd.y+6,15,ok?'#9cf59f':'#ffe066')}
 G.dock(E);stack(70,G.dockY,dock.n,dock.pop);label(G.dockName,70,300,12);
 if(!F.staff){label(G.regName,180,290,12);cx.strokeStyle=staffed()?'#3cb371':'#fff9';cx.lineWidth=2.5;cx.setLineDash([4,4]);cx.beginPath();cx.arc(180,316,22,0,7);cx.stroke();cx.setLineDash([])}
 for(const p of piles)if(p.v>0)pile(p);
 const ppl=[...custs.map(c=>({y:c.y,f:()=>{G.customer(E,c);if(!c.out&&c.y<620)bubble(c.x+G.bub[0],c.y+G.bub[1],c.want-c.got)}})),
  ...helpers.map(h=>({y:h.y,f:()=>guy(h.x,h.y,h.col,{t:G.helperHat,c:h.col},h.c,h.face,1)})),
  {y:P.y,f:()=>guy(P.x,P.y,G.player.shirt,G.player.hat,P.c,P.face,P.walk)}];
 if(F.staff)ppl.push({y:318,f:()=>guy(180,318,G.staff.shirt,G.staff.hat,0,1,0)});
 ppl.sort((a,b)=>a.y-b.y).forEach(p=>p.f());
 if(P.c>=pcap())label('CHEIO',P.x,P.y-58-Math.min(P.c,G.stackMax)*G.stackStep,12,'#ffe066');
 const front=vehs.find(c=>!c.out);for(const c of vehs)G.vehicle(E,c);if(front&&front.y<620)bubble(G.lane.bx,front.y+G.lane.by,front.want-front.got);
 // guide arrow
 const gl=goal();
 if(gl&&!near(P,gl.x,gl.y,55)){const a=Math.atan2(gl.y-P.y,gl.x-P.x),r=30+3*Math.sin(perf/120);
  cx.save();cx.translate(P.x+Math.cos(a)*r,P.y-8+Math.sin(a)*r);cx.rotate(a);cx.fillStyle='#fff';cx.strokeStyle='#000a';cx.lineWidth=2;
  cx.beginPath();cx.moveTo(10,0);cx.lineTo(-6,-8);cx.lineTo(-2,0);cx.lineTo(-6,8);cx.closePath();cx.stroke();cx.fill();cx.restore();
  cx.strokeStyle='#fff';cx.lineWidth=2.5;cx.globalAlpha=.5+.5*Math.sin(perf/150);ell(gl.x,gl.y+4,26,10);cx.stroke();cx.globalAlpha=1}
 for(const p of parts){
  if(p.fx!==undefined){const k=1-Math.max(0,p.t)/p.t0,e=k*k,x=p.fx+(p.tx-p.fx)*e,y=p.fy+(p.ty-p.fy)*e-Math.sin(k*Math.PI)*40;
   if(G.money==='coin'){cx.fillStyle='#ffd34a';cx.beginPath();cx.arc(x,y,5,0,7);cx.fill();cx.strokeStyle='#c99a1a';cx.lineWidth=1.5;cx.stroke()}else{cx.fillStyle='#5cbf60';rr(x-7,y-4,14,8,2);cx.fill()}}
  else{cx.fillStyle=p.c;cx.globalAlpha=Math.min(1,p.t);cx.fillRect(p.x,p.y,p.r,p.r*1.6);cx.globalAlpha=1}}
 for(const f of fl){cx.globalAlpha=Math.min(1,f.t*2);label(f.s,f.x,f.y,16,f.c);cx.globalAlpha=1}
 if(joy){cx.setTransform(dpr,0,0,dpr,0,0);const r=cv.getBoundingClientRect(),x=joy.sx-r.left,y=joy.sy-r.top;cx.strokeStyle='#fff8';cx.lineWidth=3;cx.beginPath();cx.arc(x,y,40,0,7);cx.stroke();
  const l=Math.min(40,Math.hypot(joy.dx,joy.dy)),a=Math.atan2(joy.dy,joy.dx);cx.fillStyle='#fffa';cx.beginPath();cx.arc(x+Math.cos(a)*l,y+Math.sin(a)*l,16,0,7);cx.fill()}
}

// ---------- upgrades ----------
const sh=$('sh'),ul=$('ul');
function renderUps(){
 $('pp').textContent=`${name()} · cada ${G.item1} vale ${fmt(price())} · melhorias valem para sempre`;
 ul.innerHTML=UPS.map(([k,d,mx])=>{const l=S.up[k],m=l>=mx,c=upCost(k);return `<div class="row"><div><b>${G.ups[k]} · nível ${l}</b><span>${d(l)}</span></div><button data-k="${k}" ${m||S.money<c?'disabled':''}>${m?'Máx.':fmt(c)}</button></div>`}).join('')
  +(S.idx?`<h2 style="margin-top:18px">${OLD[0]}</h2><p>Rendem ${OLD[1]}, mesmo com o jogo fechado. Total: +${fmt(passive())}/s</p>`
  +Array.from({length:S.idx},(_,i)=>{const c=brCost(i);return `<div class="row"><div><b>${name(i)} · nível ${(S.br[i]||0)+1}</b><span>Rende +${fmt(brRate(i))}/s · investir: +${fmt(brRate(i)/(1+(S.br[i]||0)))}/s</span></div><button data-b="${i}" ${S.money<c?'disabled':''}>${fmt(c)}</button></div>`}).join(''):'')}
ul.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.b!==undefined){const i=+b.dataset.b,c=brCost(i);if(S.money>=c){S.money-=c;S.br[i]=(S.br[i]||0)+1;SFX.up();save(1);sub();renderUps()}return}const k=b.dataset.k,u=UPS.find(u=>u[0]===k),c=upCost(k);
 if(S.money>=c&&S.up[k]<u[2]){S.money-=c;S.up[k]++;SFX.up();save(1);renderUps()}});
$('upb').onclick=()=>{audio();renderUps();sh.classList.add('on');$('cl').focus()};
$('cl').onclick=()=>sh.classList.remove('on');
sh.addEventListener('click',e=>{if(e.target===sh)sh.classList.remove('on')});
addEventListener('keydown',e=>{if(e.key==='Escape')sh.classList.remove('on')});

// ---------- offline earnings: half the automated rate, up to 2 hours ----------
let welcomed=0;
function welcome(){welcomed=1;
 const away=S.last?Math.min(7200,(Date.now()-S.last)/1000):0,gain=Math.floor((S.rate*.5+passive())*away);
 if(away>60&&gain>0){
  $('ot').textContent=`${S.idx?'Sua equipe e '+OLD[2]+' trabalharam':'Sua equipe trabalhou'} por ${away>=3600?Math.floor(away/3600)+'h '+Math.floor(away%3600/60)+'min':Math.floor(away/60)+' min'} enquanto você estava fora.`;
  $('ov').textContent='+'+fmt(gain);$('off').classList.add('on');
  $('ob').onclick=()=>{audio();S.money+=gain;SFX.cash();bump();$('off').classList.remove('on');save(1)}}}
build();resize();if(S.last)welcome();
if(inHub){addEventListener('message',e=>{const m=e.data;if(e.source===window.parent&&m&&m.t==='state'&&m.k===G.key&&m.ok)adopt(m.s)});window.parent.postMessage({t:'load',k:G.key},'*')}
else if(window.Cloud)Cloud.load(G.key).then(r=>r.ok&&adopt(r.s));

const mo=$('mo'),dot=$('dot');let last=performance.now(),saveT=0,pushT=0,dotT=0;
function loop(t){const dt=Math.min(.05,(t-last)/1000);last=t;perf=t;step(dt);draw();mo.textContent=fmt(S.money);
 if((dotT+=dt)>.5){dotT=0;sub();dot.hidden=!UPS.some(([k,,mx])=>S.up[k]<mx&&S.money>=upCost(k))}
 if((saveT+=dt)>3){saveT=0;save((pushT+=3)>=9&&!(pushT=0))}requestAnimationFrame(loop)}
requestAnimationFrame(loop);
addEventListener('pagehide',()=>save(1));
document.addEventListener('visibilitychange',()=>{if(document.hidden)save(1)});
}
