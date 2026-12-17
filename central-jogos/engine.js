// Shared idle-shop engine. A game page defines window.GAME (theme, texts, draw hooks) and then loads this file.
{
const G=window.GAME,W=360,H=900,HALL=640,OX=[55,135,215,295];
// expansion below the shop: a dining hall with tables, a cleaner and more staff, unlocked before the next branch
const HX=Object.assign({hall:'Salão de mesas',tables:'Mesas',cleaner:'Faxineiro',helper:'Ajudante',dinerIsCustomer:true,tableCol:'#c98a4b'},G.hall);
const LX=[180,115],Q2=Math.floor((520-G.qY)/G.qGap)+1;
const TABLES=[[55,710],[125,710],[255,710],[255,810],[55,810],[125,810]];
const SPK='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M16 8a5 5 0 0 1 0 8M18.5 5.5a8.5 8.5 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const MUTE='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
document.body.insertAdjacentHTML('afterbegin',`
<div class="top">${window.parent!==window?'<button class="back" id="bk" aria-label="Voltar à Central de Jogos"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>':''}<div class="ttl"><h1 id="nm"></h1><small id="sub"></small></div>
 <div class="cash" id="cash"><i class="${G.money}"></i><span id="mo">0</span></div>
 <button id="upb">Melhorias<b id="dot" hidden></b></button></div>
<div class="bar"><div id="barf"></div><span id="barl"></span></div>
<div class="stage"><canvas id="c" aria-label="${G.aria}"></canvas><button class="ic" id="snd" aria-label="Ligar ou desligar som"></button><button class="ic ms" id="msb" aria-label="Missões do dia"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M3.5 6l1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17"/></svg><b id="msdot" hidden></b></button><button class="ic emp" id="emb" aria-label="Império: cidades e filiais"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M3 21h18M5 21V10l4-2v13M9 21V4l6 3v14M15 21v-9l4 2v7"/></svg><b id="edot" hidden></b></button><div class="toast" id="to"></div><div class="hint" id="hi">${G.hint}</div></div>
<div class="sheet" id="msh"><div class="panel" role="dialog" aria-labelledby="mh"><h2 id="mh">Missões do dia</h2><p>Novas missões todo dia. Complete as 3 para ganhar 2x de renda por 10 minutos.</p><div id="ml"></div><button class="wide gray" id="mcl">Voltar ao jogo</button></div></div>
<div class="sheet" id="esh"><div class="panel" role="dialog" aria-labelledby="eh"><h2 id="eh">Império</h2><p id="ep"></p><img id="sky" alt="Seus prédios: cada filial cresce conforme o nível" style="width:100%;display:block;margin:6px 0"><div id="el"></div><button class="wide gray" id="ecl">Voltar ao jogo</button></div></div>
<div class="sheet mid" id="psh"><div class="panel" role="dialog" aria-labelledby="pgh"><h2 id="pgh">Vender a rede?</h2><p id="pgt"></p><button class="wide" id="pgy">Vender e recomeçar</button><button class="wide gray" id="pgn">Cancelar</button></div></div>
<div class="sheet" id="sh"><div class="panel" role="dialog" aria-labelledby="ph"><h2 id="ph">Melhorias</h2><p id="pp"></p><div id="ul"></div><button class="wide gray" id="cl">Voltar ao jogo</button></div></div>
<div class="sheet mid" id="off"><div class="panel" role="dialog" aria-labelledby="oh"><h2 id="oh">Bem-vindo de volta!</h2><p id="ot"></p><div class="big" id="ov"></div><button class="wide" id="ob">Coletar</button></div></div>`);
const $=id=>document.getElementById(id);

// ---------- save ----------
let S={money:0,idx:0,un:0,paid:0,up:{spd:0,cap:0,oven:0,price:0,pat:0,hspd:0,hcap:0,obatch:0,ocap:0},rate:0,last:0,mute:0,br:[],city:0,stars:0,earned:0,boost:0,ms:null};
try{const s=JSON.parse(localStorage.getItem(G.key));if(s)S={...S,...s,up:{...S.up,...s.up}}}catch(e){}
// remote copy: through the hub's db when opened inside it, else directly; never written before the first read answers
const inHub=window.parent!==window,remote={ok:false,last:''};
if(inHub)$('bk').onclick=()=>{save(1);window.parent.postMessage({t:'close'},'*')};
function push(){const s=JSON.stringify(S);if(!remote.ok||s===remote.last)return;remote.last=s;
 if(inHub)window.parent.postMessage({t:'save',k:G.key,s},'*');else window.Cloud&&Cloud.put(G.key,s)}
const migrate=()=>{if((S.v||0)<2){if(S.un>=10)S.un++;S.v=2}
 // v3: undo stars inflated by the old snowball formula (~4 prestiges' worth)
 if(S.v<3){if((S.stars||0)>200)S.stars=50;S.v=3}};migrate();
const save=now=>{S.last=Date.now();try{localStorage.setItem(G.key,JSON.stringify(S))}catch(e){}if(now)push()};
function adopt(s){if(s)try{const r=JSON.parse(s);if((r.last||0)>=(S.last||0)){S={...S,...r,up:{...S.up,...r.up}};migrate();build();paintSnd()}}catch(e){}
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
const MB=G.mb||3,mult=()=>MB**S.idx;
const boosted=()=>S.boost>Date.now();
const gmul=()=>(1+.1*(S.stars||0))*(boosted()?2:1)*1.5**(S.city||0);
// price upgrade: +20% per level and 2x every 25 levels, so late levels stay worth buying
const pm=()=>(1+.2*S.up.price)*2**Math.floor(S.up.price/25);
const price=()=>G.price*mult()*pm()*(F.deco?1.5:1)*gmul();
const prodT=()=>G.prodT*.9**S.up.oven;
const pcap=()=>4+S.up.cap,hcap=()=>3+Math.floor(S.up.cap/2)+S.up.hcap;
const hspd=()=>80*(1+.1*S.up.hspd),serveT=()=>.3/(1+.08*S.up.hspd);
const pspd=()=>110*(1+.08*S.up.spd);
const upCost=k=>Math.ceil(G.upBase*(k==='price'?1.35:1.65)**S.up[k]*1.8**S.idx);
const UPS=[['spd',l=>`Velocidade +${l*8}%`,20],['cap',l=>`Carrega ${4+l} ${G.items}`,26],['oven',()=>`Produz 1 a cada ${prodT().toFixed(1)}s`,20],['price',l=>`Preço +${l*20}% · 2x a cada 25 níveis (agora ${fmt(pm())}x)`,999],['pat',l=>`Pedidos de até ${3+l} ${G.items}`,12],
 ['hspd',l=>`Equipe ${l*10}% mais rápida, atendimento ${l*8}% mais rápido`,20],['hcap',()=>`Cada ajudante carrega ${hcap()} ${G.items}`,20],
 ['obatch',l=>`Produz ${1+l} por vez em cada estação`,9],['ocap',()=>`Cada estação guarda até ${ocap()}`,25]];
const ocap=()=>8+4*S.up.ocap;
const NX=G.unl[G.unl.length-1].c;
const UNL=[...G.unl.slice(0,-1),
 {n:'Pedidos',k:'orders',x:262,y:236,c:NX*0.5},{n:HX.hall,k:'hall',x:90,y:600,c:NX*0.7},{n:HX.tables+' 1-2',k:'tables',x:90,y:710,c:NX*0.9},{n:HX.cleaner,k:'cleaner',x:190,y:860,c:NX*1.1},
 {n:HX.tables+' 3-4',k:'tables',x:255,y:760,c:NX*1.3},{n:HX.helper+' 4',k:'helper',x:30,y:240,c:NX*1.5},{n:HX.tables+' 5-6',k:'tables',x:90,y:810,c:NX*1.7},
 {n:HX.helper+' 5',k:'helper',x:30,y:240,c:NX*1.9},{n:(HX.reg2||'Caixa 2'),k:'reg2',x:115,y:290,c:NX*2.1},{...G.unl[G.unl.length-1],c:NX*2.4}];
const padCost=()=>UNL[S.un].c*mult();
const name=(i=S.idx)=>G.names[i]||(G.extraName+' '+(i-G.names.length+2));
// finished branches keep earning on their own; investing in one adds its base rate again
const brRate=i=>G.price*MB**i*12*(1+.25*(S.br[i]||0))*pm()*gmul()*bmul();
// empire: each new city multiplies everything by 1.5; every 100 branch levels summed doubles what branches earn
const brSum=()=>S.br.reduce((a,b)=>a+(b||0),0),bmul=()=>2**Math.floor(brSum()/100);
const cityName=c=>(G.cities||[])[c]||'Cidade '+(c+1);
const cityCost=c=>Math.ceil(G.price*2e6*MB**(3*c));
const xm=v=>v<1000?(+v.toFixed(1)).toLocaleString('pt-BR'):fmt(v); // fmt floors small numbers
const canCity=()=>S.idx>(S.city||0)&&S.money>=cityCost((S.city||0)+1);
const brCost=i=>Math.ceil(G.price*MB**i*3000*1.55**(S.br[i]||0));
const OLD=G.olds||(G.unit==='Filial'?['Minhas filiais','sozinhas','suas filiais']:['Meus campos','sozinhos','seus campos antigos']);
const passive=()=>{let r=0;for(let i=0;i<S.idx;i++)r+=brRate(i);return r};

// ---------- world ----------
let thief=null,thiefT=45,rush=0,rushT=100,ord,P,st,dock,F,tables,diners,cleaner,custs,vehs,helpers,piles,fl,parts,spawnT,vehT,shake=0,secInc=0,secT=0;
const mkSt=x=>({x,n:0,t:0,pop:0,b:0});
const mkHelper=()=>({x:30,y:240,c:0,t:0,b:0,m:'get',o:null,d:null,face:1,col:['#3b82c4','#8a4fd1','#2e9e5b'][helpers.length%3]});
function apply(u){({st:()=>st.push(mkSt(u.x)),helper:()=>helpers.push(mkHelper()),staff:()=>F.staff=1,boost:()=>F.boost=1,lane:()=>F.lane={n:0,pop:0,fly:0},deco:()=>F.deco=1,reg2:()=>F.reg2=1,orders:()=>{ord=newOrder()},hall:()=>F.hall=1,
 tables:()=>{for(let i=0;i<2;i++){const[x,y]=TABLES[tables.length];tables.push({x,y,st:'free',tip:0,c:0,b:0})}},cleaner:()=>cleaner={x:190,y:860,t:0,face:1,tg:null}})[u.k]()}
function build(){
 P={x:140,y:260,c:0,t:0,face:1};st=[mkSt(55)];dock={n:0,pop:0};F={staff:0,boost:0,deco:0,lane:null};
 tables=[];diners=[];cleaner=null;custs=[];vehs=[];helpers=[];piles=[{x:262,y:355,v:0},{x:300,y:520,v:0},{x:225,y:250,v:0}];ord=null;fl=[];parts=[];spawnT=1;vehT=3;
 for(let i=0;i<S.un;i++)apply(UNL[i]);
 for(const o of[...st,...helpers,...tables])o.b=1;P.fly=0;dock.fly=0;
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
const blocked=(x,y)=>x<14||x>(F.lane?318:346)||y<130||y>(F.hall?H:HALL)-12||tables.some(t=>Math.abs(x-t.x)<24&&Math.abs(y-t.y)<12)||(x>32&&x<238&&y>332&&y<378)||(F.boost&&x>22&&x<128&&y>500&&y<570);
const staffed=()=>F.staff||near(P,180,318,30);
const fly=(x,y,s,c)=>fl.push({x,y,s,c,t:1});
let tt=0;function toast(s){const t=$('to');t.textContent=s;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),2200)}
function burst(x,y,n,cols){for(let i=0;i<n;i++){const a=Math.random()*6.28,s=60+Math.random()*160;parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-120,t:1.2+Math.random()*.6,c:cols[i%cols.length],r:2+Math.random()*3})}}
// coins fly from a world point to the money counter at the top
function coinsTo(x,y){const cr=cv.getBoundingClientRect(),mr=$('cash').getBoundingClientRect(),tx=(mr.left+16-cr.left-ox)/sc,ty=(mr.top+12-cr.top-oy)/sc;
 for(let i=0;i<7;i++)parts.push({fx:x+(Math.random()-.5)*20,fy:y,tx,ty,t:.55+i*.05,t0:.55+i*.05})}
function flyIt(fx,fy,obj,to){obj.fly=(obj.fly||0)+1;parts.push({it:1,fx,fy,obj,to,t:.16,t0:.16})}
const topOf=(x,y,n)=>({x,y:y-Math.max(0,Math.min(n,G.stackMax)-1)*G.stackStep});
const pTop=()=>topOf(P.x,P.y-46,P.c),hTop=h=>()=>topOf(h.x,h.y-46,h.c);
function bump(){const c=$('cash');c.classList.remove('bump');void c.offsetWidth;c.classList.add('bump')}

function earn(v,quiet){S.money+=v;S.earned=(S.earned||0)+v;S.eb=(S.eb||0)+v/gmul();if(!quiet)prog('cash',v)}
// ---------- daily missions ----------
const MS={sell:['Venda',' '+G.items],cash:['Ganhe',' em dinheiro'],clean:['Limpe',' mesas'],order:['Entregue',' pedidos'],unlock:['Desbloqueie',' itens'],up:['Compre',' melhorias']};
function today(){const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()}
function newMissions(){const ks=['sell','cash','unlock','up'];if(tables&&tables.length)ks.push('clean');if(ord)ks.push('order');
 const pick=[];while(pick.length<3){const k=ks[Math.random()*ks.length|0];if(!pick.includes(k))pick.push(k)}
 const goal={sell:40+20*Math.min(S.idx,5),cash:Math.round(price()*400),clean:8,order:3,unlock:2,up:3};
 S.ms={day:today(),list:pick.map(k=>({k,n:goal[k],p:0,got:0})),bonus:0}}
function prog(k,v){if(!S.ms)return;for(const m of S.ms.list)if(m.k===k&&m.p<m.n){m.p=Math.min(m.n,m.p+v);if(m.p>=m.n){toast('Missão completa!');SFX.unlock()}}}
const mReward=m=>Math.round(price()*(m.k==='cash'?m.n/price()*.5:150));
function sub(){const p=passive(),b=S.boost-Date.now();$('sub').textContent=`${G.unit} ${S.idx+1}`+(rush>0?` · Rush ${Math.ceil(rush)}s`:'')+` · preços ×${fmt(mult())}`+(S.stars?` · ★${S.stars}`:'')+(p?` · +${fmt(p)}/s`:'')+(b>0?` · 2x ${Math.floor(b/60000)}:${String(Math.floor(b/1000)%60).padStart(2,'0')}`:'')}
function step(dt){
 earn(passive()*dt,1);
 let vx=(keys.arrowright||keys.d?1:0)-(keys.arrowleft||keys.a?1:0),vy=(keys.arrowdown||keys.s?1:0)-(keys.arrowup||keys.w?1:0);
 if(joy){const l=Math.hypot(joy.dx,joy.dy);if(l>6){vx=joy.dx/Math.max(l,40);vy=joy.dy/Math.max(l,40)}}
 const l=Math.hypot(vx,vy);if(l>1){vx/=l;vy/=l}
 const sp=pspd()*dt,nx=P.x+vx*sp,ny=P.y+vy*sp;
 const stuck=blocked(P.x,P.y); // a table built on top of the player must not trap them
 if(stuck||!blocked(nx,P.y))P.x=nx;if(stuck||!blocked(P.x,ny))P.y=ny;if(vx)P.face=Math.sign(vx);
 P.walk=l>.1;P.t+=dt;
 for(const o of st)if(near(P,o.x,140,30)&&o.n>0&&P.c<pcap()&&P.t>.11){const f=topOf(o.x,G.stY,o.n);o.n--;P.c++;P.t=0;SFX.pick(P.c);flyIt(f.x,f.y,P,pTop)}
 if(P.c>0&&P.t>.09){
  if(near(P,70,322,32)&&dock.n<40){const f=pTop();P.c--;dock.n++;dock.pop=1;P.t=0;SFX.drop();flyIt(f.x,f.y,dock,()=>topOf(70,G.dockY,dock.n))}
  else if(ord&&ord.st==='load'&&near(P,262,236,30)&&ord.n<ord.cap){const f=pTop();P.c--;ord.n++;ord.pop=1;P.t=0;SFX.drop();flyIt(f.x,f.y,ord,ordTop)}
  else if(F.lane&&near(P,300,460,32)&&F.lane.n<40){const f=pTop();P.c--;F.lane.n++;F.lane.pop=1;P.t=0;SFX.drop();flyIt(f.x,f.y,F.lane,()=>topOf(304,470,F.lane.n))}}
 for(const p of piles)if(p.v>0&&near(P,p.x,p.y,36)){earn(p.v);fly(p.x,p.y-20,'+'+fmt(p.v),'#ffe066');coinsTo(p.x,p.y);bump();SFX.cash();p.v=0}
 const pd=UNL[S.un];
 if(pd&&near(P,pd.x,pd.y,26)&&S.money>0){
  const c=padCost(),pay=Math.min(S.money,c-S.paid,Math.max(c*dt/1.2,1));S.money-=pay;S.paid+=pay;if(Math.random()<.3)SFX.pay();
  if(S.paid>=c){S.paid=0;SFX.unlock();shake=.35;burst(pd.x,pd.y,50,G.confetti);
   if(pd.k==='next'){prog('unlock',1);S.idx++;S.un=0;build();toast('Bem-vindo a '+name()+'!')}else{S.un++;apply(pd);prog('unlock',1);toast(pd.n+' desbloqueado!');bar()}
   save(1)}}
 for(const o of st){o.pop=Math.max(0,o.pop-dt*5);if(o.n<ocap()&&(o.t+=dt)>prodT()){o.t=0;o.n=Math.min(ocap(),o.n+1+S.up.obatch);o.pop=1}}
 dock.pop=Math.max(0,dock.pop-dt*5);if(F.lane)F.lane.pop=Math.max(0,F.lane.pop-dt*5);
 // each helper claims its own station and, with a side lane, odd helpers keep the lane stocked
 helpers.forEach((h,i)=>{
  h.t+=dt;const off=(i%3-1)*12;
  if(h.m==='get'){
   if(!h.o){const claims=o=>helpers.filter(x=>x!==h&&x.o===o).length;
    h.o=st.reduce((a,b)=>{const sa=a.n-4*claims(a)-Math.abs(a.x-h.x)/100,sb=b.n-4*claims(b)-Math.abs(b.x-h.x)/100;return sb>sa?b:a})}
   if(mv(h,h.o.x+off,142,hspd(),dt)){
    if(h.o.n>0&&h.t>.25){const f=topOf(h.o.x,G.stY,h.o.n);h.o.n--;h.c++;h.t=0;flyIt(f.x,f.y,h,hTop(h))}
    // helpers only deliver full loads; an empty station sends them to another one
    if(h.c>=hcap()){h.m='put';h.o=null}
    else if(h.o.n===0&&h.t>.6){h.o=null;h.t=0}}
  }else{
   if(!h.d){const lane=F.lane&&i%2===1;
    h.d=ord&&ord.st==='load'&&i%3===2&&ord.n<ord.cap?{x:262+off,y:250,s:ord}:lane&&F.lane.n<40||(!lane&&dock.n>=40&&F.lane)?{x:300,y:460+off,s:F.lane}:{x:70+off,y:322,s:dock}}
   if(mv(h,h.d.x,h.d.y,hspd(),dt)&&h.t>.15){if(h.c>0&&h.d.s.n<(h.d.s.cap||40)&&(h.d.s!==ord||ord.st==='load')){const f=hTop(h)(),d=h.d;h.c--;d.s.n++;d.s.pop=1;h.t=0;flyIt(f.x,f.y,d.s,()=>sinkTop(d.s))}else if(h.c>0&&h.d.s===ord){h.d=null}if(!h.c){h.m='get';h.d=null}}}});
 // walk-in customers: a second register opens a second, shorter line with its own cashier
 const pickLine=()=>{if(!F.reg2)return 0;const n=l=>custs.filter(c=>!c.out&&c.l===l).length;return n(1)<Q2&&n(1)<n(0)?1:0};
 // random events: rush hour (more customers for 30s) and gold VIP customers paying 5x
 if(rush>0){if((rush-=dt)<=0)toast('Fim da hora do rush')}else if(S.un>=3&&(rushT-=dt)<0){rush=30;rushT=120+Math.random()*90;toast('Hora do rush! Clientes em dobro por 30s');SFX.unlock();shake=.2}
 if((spawnT-=dt)<0){spawnT=(F.boost?2:3.4)/(1+tables.length*.08)*(.7+Math.random()*.6)/(rush>0?2.2:1);if(custs.filter(c=>!c.out).length<(F.boost?G.qMax[1]:G.qMax[0])+(F.hall?2:0)+(F.reg2?Q2:0)+(rush>0?3:0)){
  const vip=S.un>=2&&Math.random()<.06;if(vip)toast('Cliente VIP! Paga 5x');
  custs.push({vip,l:pickLine(),x:180,y:H+60,want:(vip?3:1)+Math.floor(Math.random()*(3+S.up.pat)),got:0,t:0,out:0,face:1,col:vip?'hsl(45 90% 50%)':`hsl(${Math.random()*360|0} 60% 55%)`,v:Math.random()})}}
 const qi=[0,0];
 for(const c of custs){
  if(c.out){if(mv(c,180,H+80,G.cSpeed,dt))c.gone=1;continue}
  const l=c.l||0,i=qi[l]++,at=mv(c,LX[l],G.qY+i*G.qGap,G.cSpeed,dt);
  if(i===0&&at&&(l?F.reg2:staffed())&&dock.n>0&&(c.t+=dt)>(F.staff||l?serveT():.3)){c.t=0;{const f=topOf(70,G.dockY,dock.n);flyIt(f.x,f.y,c,()=>({x:c.x,y:c.y-30}))}dock.n--;c.got++;prog('sell',1);
   if(c.got>=c.want){const v=price()*c.want*(F.boost?1.2:1)*(c.vip?5:1);piles[0].v+=v;secInc+=v;c.out=1;c.j=.001;fly(c.x,c.y-50,c.vip?'VIP +'+fmt(v):G.happy,c.vip?'#ffd34a':'#fff');if(c.vip)burst(c.x,c.y-40,25,['#ffd34a','#fff3b0','#f5a623']);SFX.sell();seat(c,c.want)}}}
 custs=custs.filter(c=>!c.gone);
 // side lane vehicles
 if(F.lane){
  if((vehT-=dt)<0){vehT=2.2+Math.random()*1.6;if(vehs.filter(c=>!c.out).length<G.lane.max)vehs.push({y:H+60,want:G.lane.want+Math.floor(Math.random()*(3+S.up.pat)),got:0,t:0,col:`hsl(${Math.random()*360|0} 60% 48%)`})}
  let ci=0;
  for(const c of vehs){
   if(c.out){c.y-=260*dt;if(c.y<-80)c.gone=1;continue}
   const ty=460+ci*G.lane.gap,d=ty-c.y;c.y+=Math.sign(d)*Math.min(Math.abs(d),220*dt);
   if(ci===0&&Math.abs(d)<2&&F.lane.n>0&&(c.t+=dt)>serveT()){c.t=0;const k=Math.min(F.lane.n,c.want-c.got,2);F.lane.n-=k;c.got+=k;prog('sell',k);if(c.got>=c.want){const v=price()*c.want*2;piles[1].v+=v;secInc+=v;c.out=1;SFX.sell();if(!HX.dinerIsCustomer)seat({x:330,y:c.y,col:`hsl(${Math.random()*360|0} 50% 45%)`,v:Math.random()},c.want)}}
   ci++}
  vehs=vehs.filter(c=>!c.gone)}
 // automated income rate, used for offline earnings
 if((secT+=dt)>=1){if(F.staff&&helpers.length)S.rate=S.rate*.95+secInc/secT*.05;secInc=0;secT=0}
 for(const f of fl){f.t-=dt;f.y-=30*dt}fl=fl.filter(f=>f.t>0);
 for(const p of parts){p.t-=dt;if(p.it&&p.t<=0&&!p.done){p.done=1;p.obj.fly--}if(p.vx!==undefined){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=380*dt}}parts=parts.filter(p=>p.t>0);
 shake=Math.max(0,shake-dt);
 stepHall(dt);stepOrder(dt);stepThief(dt);
 for(const o of[...st,...helpers])o.b=Math.min(1,o.b+dt*2.5);
 for(const c of custs)if(c.j)c.j=Math.min(1,c.j+dt*2.2);
 if(P.walk&&(P.dt=(P.dt||0)+dt)>.11){P.dt=0;parts.push({dust:1,x:P.x-P.face*6,y:P.y,t:.45})}
 const k=camX===null?1:Math.min(1,dt*8);camX+=(camT(P.x,vw,W)-camX)*k;camY+=(camT(P.y-20,vh,H)-camY)*k;ox=-camX*sc;oy=-camY*sc;
}

// where the guide arrow points
// a served customer (or a driver) takes a free table if there is one, else leaves with the order
function seat(c,want){const t=tables.find(t=>t.st==='free'&&t.b>=1);if(!t)return;t.st='busy';
 diners.push({x:c.x,y:c.y,col:c.col,v:c.v,face:1,t,eat:3+Math.random()*3,want});if(HX.dinerIsCustomer)c.gone=1}
function stepHall(dt){
 for(const t of tables)t.b=Math.min(1,t.b+dt*2.5);
 for(const d of diners){
  if(d.t){if(mv(d,d.t.x+22,d.t.y+2,G.cSpeed,dt)){d.face=-1;d.sit=1;if((d.eat-=dt)<0){d.t.st='dirty';d.t.tip+=price()*d.want*.5;d.t=null;d.sit=0}}}
  else if(mv(d,180,H+80,G.cSpeed,dt))d.gone=1}
 diners=diners.filter(d=>!d.gone);
 // cleaning: player stands by a dirty table, or the cleaner walks to one
 const clean=t=>{t.st='free';t.c=0;prog('clean',1);if(t.tip>0){earn(t.tip);fly(t.x,t.y-24,'+'+fmt(t.tip),'#ffe066');coinsTo(t.x,t.y);bump();SFX.cash();t.tip=0}else SFX.drop()};
 for(const t of tables)if(t.st==='dirty'&&near(P,t.x,t.y,34)){if((t.c+=dt)>.5)clean(t)}else if(t.st!=='dirty')t.c=0;
 if(cleaner){const c=cleaner;c.t+=dt;
  if(!c.tg||c.tg.st!=='dirty')c.tg=tables.find(t=>t.st==='dirty')||null;
  if(c.tg){if(mv(c,c.tg.x,c.tg.y+18,hspd(),dt)&&(c.t>.8)){clean(c.tg);c.tg=null;c.t=0}}else{mv(c,190,860,hspd(),dt);c.t=0}}
}
// wholesale orders from other businesses: fill the van, it leaves, and comes back with a bigger payment
const BIZ=G.biz||['Mercado Bom Preço','Escola Estrela','Hotel Central','Escritório Alfa','Estádio Municipal','Hospital da Cidade'];
function newOrder(){const need=8+Math.floor(Math.random()*8)+S.up.pat*2;return{biz:BIZ[Math.random()*BIZ.length|0],cap:need,n:0,pop:0,fly:0,st:'load',t:0,vy:0}}
const ordTop=()=>({x:300,y:210});
const sinkTop=s=>s===dock?topOf(70,G.dockY,dock.n):s===F.lane?topOf(304,470,F.lane.n):ordTop();
// optional thief event (G.thief): grabs goods from the counter and runs for the exit; touch him to get a reward
function stepThief(dt){if(!G.thief||S.un<4)return;
 if(!thief){if((thiefT-=dt)<0)thief={x:180,y:H+60,st:'in',n:0,face:1};return}
 const t=thief;
 if(near(P,t.x,t.y-10,30)){const v=price()*Math.max(t.n,4)*6;earn(v);fly(t.x,t.y-50,'Pego! +'+fmt(v),'#9cf59f');burst(t.x,t.y-30,30,G.confetti);coinsTo(t.x,t.y);bump();SFX.unlock();shake=.25;toast(G.thief+' pego!');thief=null;thiefT=50+Math.random()*40;return}
 if(t.st==='in'){if(mv(t,130,394,120,dt)){t.n=Math.min(dock.n,6);dock.n-=t.n;t.st='run';t.face=1;toast(G.thief+'! Corra e pegue ele!');SFX.drop()}}
 else if(mv(t,t.n%2?40:320,H+60,92,dt)){toast(G.thief+' fugiu…');thief=null;thiefT=50+Math.random()*40}}
function stepOrder(dt){if(!ord)return;ord.pop=Math.max(0,ord.pop-dt*5);
 if(ord.st==='load'&&ord.n>=ord.cap&&!ord.fly){ord.st='out';ord.t=8;ord.pay=price()*ord.cap*2.5;SFX.sell();toast('Van saiu para '+ord.biz)}
 else if(ord.st==='out'){ord.vy=Math.min(ord.vy+dt*220,400);if((ord.t-=dt)<0){piles[2].v+=ord.pay;prog('order',1);secInc+=ord.pay;fly(300,200,'Entrega feita!','#9cf59f');SFX.cash();const o=newOrder();o.vy=300;ord=o}}
 else if(ord.vy>0)ord.vy=Math.max(0,ord.vy-dt*260)}
function goal(){
 if(thief&&thief.st==='run')return{x:thief.x,y:thief.y};
 const pd=UNL[S.un];
 if(pd&&S.money>=padCost()-S.paid)return pd;
 if(P.c>0)return ord&&ord.st==='load'&&dock.n>=6?{x:262,y:236}:F.lane&&F.lane.n<dock.n?{x:300,y:460}:{x:70,y:322};
 const p=piles.find(p=>p.v>0);if(p)return p;
 if(!cleaner){const t=tables.find(t=>t.st==='dirty');if(t)return{x:t.x,y:t.y+18}}
 if(!F.staff&&dock.n>0&&custs.some(c=>!c.out))return{x:180,y:318};
 const o=st.reduce((a,b)=>b.n>a.n?b:a);return o.n>0?{x:o.x,y:140}:null;
}

// ---------- drawing ----------
const rr=(x,y,w,h,r)=>{cx.beginPath();cx.roundRect(x,y,w,h,r)};
const ell=(x,y,a,b)=>{cx.beginPath();cx.ellipse(x,y,a,b,0,0,7)};
function label(s,x,y,sz,col){cx.font=`800 ${sz}px ${G.font}`;cx.textAlign='center';cx.lineJoin='round';cx.lineWidth=4;cx.strokeStyle='#000a';cx.strokeText(s,x,y);cx.fillStyle=col||'#fff';cx.fillText(s,x,y)}
// tall piles are capped on screen and the real count shown on a badge, so they don't cover the shop
function stack(x,y,N,pop,sway){const n=Math.min(N,G.stackMax),s=1+(pop||0)*.25,w=sway?Math.sin(perf/150)*.7:0;for(let i=0;i<n;i++)G.item(E,x+w*i,y-i*G.stackStep*(i===n-1?s:1),i===n-1)
 if(N>n){const t='×'+N,by=y-n*G.stackStep-16;cx.font=`800 10px ${G.font}`;const tw=cx.measureText(t).width+10;cx.fillStyle='rgba(20,15,10,.72)';rr(x+w*n-tw/2,by-7,tw,14,7);cx.fill();cx.fillStyle='#fff';cx.textAlign='center';cx.fillText(t,x+w*n,by+3.5)}}
const back=(t,k)=>1+2.7*(t-1)**3+1.7*(t-1)**2*k; // overshoot ease for pop-ins
// soft sprites, drawn once: a blurred contact shadow and a warm glow
const sprite=(c0,c1)=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,c0);r.addColorStop(.55,c1);r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return c};
const SHD=sprite('rgba(0,0,0,.45)','rgba(0,0,0,.18)'),GLW=sprite('rgba(255,170,70,.9)','rgba(255,120,40,.35)'),LITE=sprite('rgba(255,255,255,.9)','rgba(255,255,255,.3)');
const shadow=(x,y,rx,ry,a=1)=>{cx.globalAlpha=a;cx.drawImage(SHD,x-rx,y-ry,rx*2,ry*2);cx.globalAlpha=1};
// floor is cached per branch: bevelled tiles, grout and a diagonal sheen
let flc=null,flk='';
function floor(){const fc=E.fc,k=fc.join();if(flk!==k){flk=k;flc=document.createElement('canvas');flc.width=W*2;flc.height=(H-60)*2;const g=flc.getContext('2d');g.scale(2,2);g.translate(0,-60);
  for(let y=60;y<H;y+=30)for(let x=0;x<W;x+=30){const h=((x*73+y*151)%97)/97;g.fillStyle=((x+y)/30)%2?fc[0]:fc[1];g.fillRect(x,y,30,30);
   g.fillStyle=`rgba(255,255,255,${(h*.08).toFixed(3)})`;g.fillRect(x,y,30,30);g.fillStyle='rgba(0,0,0,.045)';g.fillRect(x,y+29,30,1);g.fillRect(x+29,y,1,30)}
  // ambient occlusion: the wall darkens the floor next to it, a faint sheen crosses the middle
  const ao=g.createLinearGradient(0,60,0,130);ao.addColorStop(0,'rgba(40,20,0,.28)');ao.addColorStop(1,'rgba(40,20,0,0)');g.fillStyle=ao;g.fillRect(0,60,W,70);
  for(const[x0,x1]of[[0,26],[W,W-26]]){const s=g.createLinearGradient(x0,0,x1,0);s.addColorStop(0,'rgba(40,20,0,.16)');s.addColorStop(1,'rgba(40,20,0,0)');g.fillStyle=s;g.fillRect(Math.min(x0,x1),60,26,H-60)}
  const sh=g.createLinearGradient(0,60,W,H);for(const[o,a]of[[0,0],[.3,.07],[.45,0],[1,0]])sh.addColorStop(o,`rgba(255,255,255,${a})`);g.fillStyle=sh;g.fillRect(0,60,W,H-60)}
 cx.drawImage(flc,0,60,W,H-60)}

function guy(x,y,shirt,hat,carry,face,walk,jump){
 const ph=perf/70+x,b=walk?Math.abs(Math.sin(ph))*2.5:Math.sin(perf/300+x)*.6,lg=walk?Math.sin(ph)*3:0,j=jump?Math.sin(jump*Math.PI)*12:0;
 shadow(x,y+2,15-j*.4,6-j*.15,.9);
 y-=j;cx.lineWidth=1.3;cx.strokeStyle='rgba(40,25,15,.42)';cx.lineJoin='round';
 cx.fillStyle='#2f3340';rr(x-7,y-9+lg,5,10-lg,2);cx.fill();cx.stroke();rr(x+2,y-9-lg,5,10+lg,2);cx.fill();cx.stroke();
 const ay=carry>0?-31:-23+(walk?-lg:0),ay2=carry>0?-31:-23+(walk?lg:0);
 cx.fillStyle=shirt;rr(x-14,y+ay-b,5,12,2.5);cx.fill();cx.stroke();
 rr(x-10,y-26-b,20,20,8);cx.fill();cx.stroke();
 {const g=cx.createLinearGradient(x-10,y-26-b,x+10,y-6-b);g.addColorStop(0,'rgba(255,255,255,.38)');g.addColorStop(.45,'rgba(255,255,255,0)');g.addColorStop(1,'rgba(0,0,0,.28)');cx.fillStyle=g;rr(x-10,y-26-b,20,20,8);cx.fill()}
 cx.fillStyle='rgba(0,0,0,.18)';cx.fillRect(x-9,y-12-b,18,2);
 cx.fillStyle=shirt;rr(x+9,y+ay2-b,5,12,2.5);cx.fill();cx.stroke();
 cx.fillStyle='#f0c29a';for(const[hx,hy2]of[[x-11.5,y+ay-b+12],[x+11.5,y+ay2-b+12]]){cx.beginPath();cx.arc(hx,hy2,2.6,0,7);cx.fill()}
 const hy=y-33-b;cx.beginPath();cx.arc(x,hy,8.5,0,7);cx.fill();cx.stroke();
 {const g=cx.createRadialGradient(x-3,hy-4,1,x,hy,9);g.addColorStop(0,'rgba(255,255,255,.45)');g.addColorStop(.5,'rgba(255,255,255,0)');g.addColorStop(1,'rgba(120,50,20,.25)');cx.fillStyle=g;cx.beginPath();cx.arc(x,hy,8.5,0,7);cx.fill()}
 cx.fillStyle='rgba(255,120,120,.45)';ell(x+5*face,hy+3,2.4,1.5);cx.fill();
 cx.fillStyle='#2a1d12';const blink=(perf+x*37)%3400<110;
 for(const ex of[2,5.5]){if(blink)cx.fillRect(x+(ex-1)*face-1.4,hy-1,2.8,1);else{cx.beginPath();cx.arc(x+(ex-1)*face,hy-1,1.5,0,7);cx.fill();cx.fillStyle='#fff';cx.fillRect(x+(ex-1)*face-.2,hy-2.2,.9,.9);cx.fillStyle='#2a1d12'}}
 if(hat.t==='chef'){cx.fillStyle='#fff';rr(x-7,hy-11,14,6,2);cx.fill();cx.stroke();for(const d of[-5,0,5]){cx.beginPath();cx.arc(x+d,hy-14,5,0,7);cx.fill()}cx.beginPath();cx.arc(x,hy-16,5,0,7);cx.fill()}
 else if(hat.t==='cap'){cx.fillStyle=hat.c;cx.beginPath();cx.arc(x,hy-3,8.5,Math.PI,0);cx.fill();cx.stroke();rr(x+(face>0?2:-13),hy-4,11,3,1.5);cx.fill()}
 else if(hat.t==='helmet'){cx.fillStyle=hat.c;cx.beginPath();cx.arc(x,hy-3,9,Math.PI,0);cx.fill();cx.stroke();rr(x-12,hy-5,24,3.5,1.5);cx.fill();cx.fillStyle='rgba(255,255,255,.4)';cx.fillRect(x-3,hy-11,3,7)}
 else if(hat.t==='hair'){cx.fillStyle=hat.c;cx.beginPath();cx.arc(x,hy-1,8.6,Math.PI*1.05,-.05);cx.fill()}
 else if(hat.t==='straw'){cx.fillStyle='#e6c46a';ell(x,hy-4,14,4);cx.fill();cx.stroke();cx.beginPath();cx.arc(x,hy-5,7,Math.PI,0);cx.fill();cx.fillStyle='#c8402e';cx.fillRect(x-7,hy-7,14,2)}
 if(carry>0)stack(x,y-46-b,carry,0,walk);
}
function bubble(x,y,n){cx.fillStyle='#0003';rr(x-19,y-14,40,22,10);cx.fill();rr(x-20,y-16,40,22,10);cx.fillStyle='#fff';cx.fill();
 G.item(E,x-8,y,1);cx.fillStyle='#1d1a15';cx.font=`800 14px ${G.font}`;cx.textAlign='left';cx.fillText(n,x+5,y)}
function pile(p){const n=Math.min(12,2+Math.log10(p.v/price()+1)*5|0);
 for(let i=0;i<n;i++){const bx=p.x+(i%3-1)*10,by=p.y-(i/3|0)*4;if(i===n-1&&Math.sin(perf/180+p.x)>.8){cx.fillStyle='#fff';const r=2.5*(Math.sin(perf/180+p.x)-.8)*5;cx.fillRect(bx-r,by-8,r*2,1.2);cx.fillRect(bx-.6,by-8-r,1.2,r*2)}
  if(G.money==='coin'){if(i<3)shadow(bx,by+3,10,4,.6);cx.fillStyle='#b8860b';ell(bx,by+1.5,7,3.5);cx.fill();cx.fillStyle='#ffd34a';ell(bx,by,7,3.5);cx.fill();cx.fillStyle='#fff3b0';ell(bx-2,by-1,3,1.2);cx.fill()}
  else{cx.fillStyle='#2e7d32';rr(bx-8,by-3,16,8,2);cx.fill();cx.fillStyle='#5cbf60';rr(bx-8,by-5,16,8,2);cx.fill();cx.fillStyle='#d6b25a';cx.fillRect(bx-1,by-5,2,8)}}}

let perf=0;const E={rr,ell,label,stack,guy,floor,shadow,get cx(){return cx},get perf(){return perf},get S(){return S},get F(){return F},W,H,HALL};
// shared decoration, so the +50% price upgrade is visible in every game
function decor(t){const R=F.lane?326:W,C=['#e0432f','#ffcf2e','#3fa7e0','#5cc46a','#c46ad8'];
 for(const y of[72,150]){cx.strokeStyle='#0006';cx.lineWidth=1.5;cx.beginPath();cx.moveTo(0,y);cx.quadraticCurveTo(R/2,y+14,R,y);cx.stroke();
  for(let i=0,x=8;x<R-6;x+=18,i++){const yy=y+14*(1-((2*x/R-1)**2))*.5+1,w=Math.sin(t/400+i)*2;cx.fillStyle=C[i%5];cx.beginPath();cx.moveTo(x-6,yy);cx.lineTo(x+6,yy);cx.lineTo(x+w,yy+13);cx.fill()}}
 for(let x=12;x<R;x+=26){const on=Math.sin(t/300+x)>0;cx.fillStyle=on?'#fff6b0':'#a8986088';cx.beginPath();cx.arc(x,66,on?3.5:2.5,0,7);cx.fill()}
 for(const[x,y]of[[12,210],[12,330],[12,450],[12,570],[R-12,210],[R-12,330],[R-12,450],[R-12,570]]){
  cx.fillStyle='#0003';cx.beginPath();cx.ellipse(x,y+14,10,4,0,0,7);cx.fill();cx.fillStyle='#b5653a';cx.beginPath();cx.moveTo(x-9,y);cx.lineTo(x+9,y);cx.lineTo(x+6,y+14);cx.lineTo(x-6,y+14);cx.fill();
  cx.fillStyle='#2e8b4a';for(const[a,b]of[[-6,-6],[6,-6],[0,-11]]){cx.beginPath();cx.arc(x+a+Math.sin(t/700+y)*1,y+b,7,0,7);cx.fill()}cx.fillStyle='#ff7aa8';cx.beginPath();cx.arc(x+3,y-12,3,0,7);cx.fill()}}
function draw(){
 cx.setTransform(1,0,0,1,0,0);E.fc=G.floors[S.idx%G.floors.length];cx.fillStyle=E.fc[1];cx.fillRect(0,0,cv.width,cv.height);
 const sx=shake?(Math.random()-.5)*8*shake/.35:0,sy=shake?(Math.random()-.5)*8*shake/.35:0;
 cx.setTransform(dpr*sc,0,0,dpr*sc,dpr*(ox+sx*sc),dpr*(oy+sy*sc));
  G.back(E);if(F.deco)decor(performance.now());
 if(!F.hall){cx.fillStyle='rgba(60,50,40,.55)';cx.fillRect(0,HALL,F.lane?330:W,H-HALL);
  for(let x=-40;x<W;x+=40){cx.fillStyle='#ffcf2e';cx.beginPath();cx.moveTo(x,HALL);cx.lineTo(x+20,HALL);cx.lineTo(x+32,HALL+12);cx.lineTo(x+12,HALL+12);cx.fill()}
  label('Em obras',W/2-15,HALL+120,22,'#ffcf2e');label(HX.hall+' em breve',W/2-15,HALL+146,13)}
 else{cx.fillStyle='rgba(0,0,0,.12)';cx.fillRect(0,HALL-2,F.lane?330:W,4)}
 for(const t of tables){const e=Math.max(.01,back(t.b,1));cx.save();cx.translate(t.x,t.y);cx.scale(e,e);
  shadow(2,8,32,12);cx.fillStyle='#7a5a3a';for(const sx of[-22,22]){rr(sx-6,-4,12,12,4);cx.fill()}
  cx.fillStyle='rgba(0,0,0,.25)';ell(0,2.5,20,12);cx.fill();cx.fillStyle=HX.tableCol;ell(0,0,20,12);cx.fill();cx.fillStyle='rgba(255,255,255,.35)';ell(-5,-4,10,4.5);cx.fill();
  if(t.st==='dirty'){cx.fillStyle='#fff';ell(-6,-1,6,3.5);cx.fill();ell(6,1,6,3.5);cx.fill();cx.fillStyle='#b5713d';for(const[a,b]of[[-7,-1],[5,1],[8,0],[-4,0]]){cx.fillRect(a,b,1.8,1.8)}
   if(t.tip>0){cx.fillStyle='#ffd34a';ell(0,-6,5,2.5);cx.fill()}
   cx.fillStyle='#333';const fy=Math.sin(perf/90+t.x)*3;cx.fillRect(-2+Math.cos(perf/120)*6,-14+fy,2,2)}
  cx.restore();
  if(t.st==='dirty'&&!cleaner){cx.strokeStyle='#fff';cx.lineWidth=2.5;cx.beginPath();cx.arc(t.x,t.y,26,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.min(1,t.c/.5));cx.stroke()}}
 if(F.lane){stack(304,470,F.lane.n-F.lane.fly,F.lane.pop);label(G.laneName,300,G.laneLabelY,12)}
 for(const x of OX){const o=st.find(o=>o.x===x);if(!o)continue;{const e=Math.max(.01,back(o.b,1));cx.save();cx.translate(x,124);cx.scale(e,e);cx.translate(-x,-124);shadow(x,124,42,12);G.station(E,o);cx.restore()
  if(G.glow){cx.globalCompositeOperation='lighter';cx.globalAlpha=.35+.15*Math.sin(perf/170+x);cx.drawImage(GLW,x-34,80,68,52);cx.globalAlpha=1;cx.globalCompositeOperation='source-over'}}
  cx.fillStyle='#0006';rr(x-20,126,40,6,3);cx.fill();cx.fillStyle=G.barCol;rr(x-20,126,40*Math.min(1,o.t/prodT()),6,3);cx.fill();
  stack(x,G.stY,o.n,o.pop);if(o.n>=ocap())label('MÁX',x+26,G.stY-8,10,'#ffe066')}
 const pd=UNL[S.un];
 if(pd){const c=padCost(),p=S.paid/c,ok=S.money>=c-S.paid,pul=1+(ok?.07:.03)*Math.sin(perf/150);
  cx.save();cx.translate(pd.x,pd.y);cx.scale(pul,pul);if(ok){cx.globalAlpha=.55+.25*Math.sin(perf/150);cx.drawImage(LITE,-50,-40,100,80);cx.globalAlpha=1}cx.fillStyle='#0005';rr(-27,-21,54,42,9);cx.fill();cx.fillStyle='#3cb371';rr(-27,21-42*p,54,42*p,9);cx.fill();cx.fillStyle='rgba(255,255,255,.14)';rr(-25,-19,50,14,7);cx.fill();
  cx.setLineDash([6,4]);cx.lineWidth=3;cx.strokeStyle=ok?'#fff':'#fff9';rr(-27,-21,54,42,9);cx.stroke();cx.setLineDash([]);cx.restore();
  label(pd.n,pd.x,pd.y-28,13);label(fmt(c-S.paid),pd.x,pd.y+6,15,ok?'#9cf59f':'#ffe066')}
 if(ord){cx.fillStyle='rgba(0,0,0,.2)';rr(240,228,48,22,4);cx.fill();cx.fillStyle='#9c6b3e';rr(238,222,48,22,4);cx.fill();cx.fillStyle='#b98250';for(let i=0;i<3;i++)cx.fillRect(240,225+i*7,44,3);
  const vy=210-ord.vy,a=Math.max(0,Math.min(1,1-ord.vy/300));cx.globalAlpha=a;
  cx.fillStyle='rgba(0,0,0,.22)';rr(289,vy-22,26,50,7);cx.fill();cx.fillStyle='#f4f4f4';rr(287,vy-26,26,50,7);cx.fill();cx.fillStyle=G.vanCol||'#e0432f';rr(287,vy-26,26,15,6);cx.fill();
  cx.fillStyle='#bfe3ff';rr(290,vy-24,20,6,2);cx.fill();cx.fillStyle='#ddd';cx.fillRect(287,vy+4,26,2);cx.globalAlpha=1;
  if(ord.st==='load'){stack(300,vy+18,Math.min(ord.n-ord.fly,8),ord.pop);
   cx.fillStyle='#fff';rr(196,180,84,34,8);cx.fill();cx.fillStyle='#1d1a15';cx.font=`700 10px ${G.font}`;cx.textAlign='center';cx.fillText(ord.biz.length>16?ord.biz.slice(0,15)+'…':ord.biz,238,193);
   cx.fillStyle='#ddd';rr(204,199,68,8,4);cx.fill();cx.fillStyle='#3cb371';rr(204,199,68*Math.min(1,ord.n/ord.cap),8,4);cx.fill();
   label(`${ord.n}/${ord.cap}`,238,224,12)}
  else label(`Entregando… ${Math.ceil(ord.t)}s`,238,200,12,'#ffe066');
  label('Pedidos',262,262,11)}
 shadow(136,378,118,16,.8);G.dock(E);if(F.reg2){cx.fillStyle='#444';rr(101,326,28,18,4);cx.fill();cx.fillStyle='#7fe0a4';rr(105,329,20,7,2);cx.fill()}stack(70,G.dockY,dock.n-dock.fly,dock.pop);label(G.dockName,70,300,12);
 if(!F.staff){label(G.regName,180,290,12);cx.strokeStyle=staffed()?'#3cb371':'#fff9';cx.lineWidth=2.5;cx.setLineDash([4,4]);cx.beginPath();cx.arc(180,316,22,0,7);cx.stroke();cx.setLineDash([])}
 for(const p of piles)if(p.v>0)pile(p);
 const ppl=[...diners.map(d=>({y:d.y,f:()=>{guy(d.x,d.y,d.col,{t:d.v<.5?'hair':'cap',c:d.v<.25?'#3a2a1a':d.v<.5?'#c9852e':'#2b4a8b'},0,d.face,!d.sit)}})),
  ...(cleaner?[{y:cleaner.y,f:()=>{guy(cleaner.x,cleaner.y,'#7d8a96',{t:'cap',c:'#4a5560'},0,cleaner.face,1);cx.fillStyle='#c9a46b';cx.fillRect(cleaner.x+10,cleaner.y-30,2,26);cx.fillStyle='#e8d48a';rr(cleaner.x+6,cleaner.y-6,10,6,2);cx.fill()}}]:[]),
  ...custs.map(c=>({y:c.y,f:()=>{const jy=c.j?Math.sin(c.j*Math.PI)*12:0;cx.save();cx.translate(0,-jy);G.customer(E,{...c,got:c.got-(c.fly||0)});if(c.vip){const y=c.y-62+Math.sin(perf/250)*2;cx.fillStyle='#ffd34a';cx.strokeStyle='#a87a10';cx.lineWidth=1.5;cx.beginPath();cx.moveTo(c.x-9,y+8);cx.lineTo(c.x-10,y);cx.lineTo(c.x-4,y+4);cx.lineTo(c.x,y-3);cx.lineTo(c.x+4,y+4);cx.lineTo(c.x+10,y);cx.lineTo(c.x+9,y+8);cx.closePath();cx.fill();cx.stroke()}cx.restore();if(!c.out&&c.y<620)bubble(c.x+(c.l?-G.bub[0]:G.bub[0]),c.y+G.bub[1],c.want-c.got)}})),
  ...helpers.map(h=>({y:h.y,f:()=>{const e=Math.max(.01,back(h.b,1));cx.save();cx.translate(h.x,h.y);cx.scale(e,e);cx.translate(-h.x,-h.y);guy(h.x,h.y,h.col,{t:G.helperHat,c:h.col},h.c-(h.fly||0),h.face,1);cx.restore()}})),
  {y:P.y,f:()=>guy(P.x,P.y,G.player.shirt,G.player.hat,P.c-P.fly,P.face,P.walk)}];
 if(thief){const t=thief;ppl.push({y:t.y,f:()=>{guy(t.x,t.y,'#2b2b33',{t:'cap',c:'#111'},0,t.face||1,1);cx.fillStyle='#111';rr(t.x-9,t.y-35,18,5,2);cx.fill();
  if(t.st==='run'){cx.fillStyle='#e9e2d0';cx.strokeStyle='#0008';cx.lineWidth=1.5;ell(t.x+12,t.y-18,8,9);cx.fill();cx.stroke();label('$',t.x+12,t.y-14,10,'#2e7d32');label('!',t.x,t.y-58+Math.sin(perf/90)*2,20,'#ff5a4a')}}})}
 if(F.staff)ppl.push({y:318,f:()=>guy(180,318,G.staff.shirt,G.staff.hat,0,1,0)});
 if(F.reg2)ppl.push({y:318,f:()=>guy(115,318,G.staff.shirt,G.staff.hat,0,1,0)});
 for(const p of parts)if(p.dust){const k=1-p.t/.45;cx.fillStyle=`rgba(255,255,255,${(.45*(1-k)).toFixed(2)})`;cx.beginPath();cx.arc(p.x,p.y-k*6,3+k*5,0,7);cx.fill()}
 ppl.sort((a,b)=>a.y-b.y).forEach(p=>p.f());
 if(P.c>=pcap())label('CHEIO',P.x,P.y-74-Math.min(P.c,G.stackMax)*G.stackStep,12,'#ffe066');
 const front=vehs.find(c=>!c.out);for(const c of vehs)G.vehicle(E,c);if(front&&front.y<620)bubble(G.lane.bx,front.y+G.lane.by,front.want-front.got);
 // guide arrow
 const gl=goal();
 if(gl&&!near(P,gl.x,gl.y,55)){const a=Math.atan2(gl.y-P.y,gl.x-P.x),r=30+3*Math.sin(perf/120);
  cx.save();cx.translate(P.x+Math.cos(a)*r,P.y-8+Math.sin(a)*r);cx.rotate(a);cx.fillStyle='#fff';cx.strokeStyle='#000a';cx.lineWidth=2;
  cx.beginPath();cx.moveTo(10,0);cx.lineTo(-6,-8);cx.lineTo(-2,0);cx.lineTo(-6,8);cx.closePath();cx.stroke();cx.fill();cx.restore();
  cx.strokeStyle='#fff';cx.lineWidth=2.5;cx.globalAlpha=.5+.5*Math.sin(perf/150);ell(gl.x,gl.y+4,26,10);cx.stroke();cx.globalAlpha=1}
 for(const p of parts){
  if(p.dust)continue;
  if(p.it){const k=1-Math.max(0,p.t)/p.t0,t=p.to(),x=p.fx+(t.x-p.fx)*k,y=p.fy+(t.y-p.fy)*k-Math.sin(k*Math.PI)*22;G.item(E,x,y,1);continue}
  if(p.fx!==undefined){const k=1-Math.max(0,p.t)/p.t0,e=k*k,x=p.fx+(p.tx-p.fx)*e,y=p.fy+(p.ty-p.fy)*e-Math.sin(k*Math.PI)*40;
   if(G.money==='coin'){cx.fillStyle='#ffd34a';cx.beginPath();cx.arc(x,y,5,0,7);cx.fill();cx.strokeStyle='#b8860b';cx.lineWidth=1.5;cx.stroke();cx.fillStyle='#fff6c8';cx.beginPath();cx.arc(x-1.5,y-1.5,1.8,0,7);cx.fill()}else{cx.fillStyle='#5cbf60';rr(x-7,y-4,14,8,2);cx.fill()}}
  else{cx.fillStyle=p.c;cx.globalAlpha=Math.min(1,p.t);cx.fillRect(p.x,p.y,p.r,p.r*1.6);cx.globalAlpha=1}}
 for(const f of fl){cx.globalAlpha=Math.min(1,f.t*2);label(f.s,f.x,f.y,16,f.c);cx.globalAlpha=1}
 {cx.setTransform(1,0,0,1,0,0);const w=cv.width,h=cv.height,g=cx.createRadialGradient(w/2,h*.45,Math.min(w,h)*.45,w/2,h*.45,Math.max(w,h)*.8);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.28)');cx.fillStyle=g;cx.fillRect(0,0,w,h)}
 if(joy){cx.setTransform(dpr,0,0,dpr,0,0);const r=cv.getBoundingClientRect(),x=joy.sx-r.left,y=joy.sy-r.top;cx.strokeStyle='#fff8';cx.lineWidth=3;cx.beginPath();cx.arc(x,y,40,0,7);cx.stroke();
  const l=Math.min(40,Math.hypot(joy.dx,joy.dy)),a=Math.atan2(joy.dy,joy.dx);cx.fillStyle='#fffa';cx.beginPath();cx.arc(x+Math.cos(a)*l,y+Math.sin(a)*l,16,0,7);cx.fill()}
}

// ---------- missions sheet ----------
const msh=$('msh'),ml=$('ml');
function renderMs(){if(!S.ms||S.ms.day!==today())newMissions();
 ml.innerHTML=S.ms.list.map((m,i)=>{const[a,b]=MS[m.k],num=m.k==='cash'?fmt(m.n):m.n,pr=m.k==='cash'?fmt(m.p):Math.floor(m.p);
  return `<div class="row"><div><b>${a} ${num}${b}</b><span>${pr}/${num} · prêmio ${fmt(mReward(m))}</span><div class="mbar"><i style="width:${m.p/m.n*100}%"></i></div></div><button data-m="${i}" ${m.p<m.n||m.got?'disabled':''}>${m.got?'Pego':'Pegar'}</button></div>`}).join('')
  +(S.ms.bonus?'<p style="margin-top:12px">Bônus do dia já recebido. Volte amanhã!</p>':'')}
ml.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const m=S.ms.list[+b.dataset.m];if(m.p<m.n||m.got)return;
 m.got=1;earn(mReward(m));SFX.cash();bump();
 if(!S.ms.bonus&&S.ms.list.every(m=>m.got)){S.ms.bonus=1;S.boost=Date.now()+600000;toast('2x de renda por 10 minutos!');SFX.unlock();burst(P.x,P.y-30,50,G.confetti)}
 save(1);renderMs()});
$('msb').onclick=()=>{audio();renderMs();msh.classList.add('on');$('mcl').focus()};
$('mcl').onclick=()=>msh.classList.remove('on');
msh.addEventListener('click',e=>{if(e.target===msh)msh.classList.remove('on')});

// ---------- prestige: sell the chain, keep stars (+10% income each) ----------
const starsFor=()=>Math.floor(Math.sqrt((S.eb||0)/(G.price*2000))); // base earnings only, else stars snowball
const canPrestige=()=>S.idx>=2&&starsFor()>0;
function prestige(){const keep={stars:(S.stars||0)+starsFor(),mute:S.mute,ms:S.ms,v:S.v};
 S={money:0,idx:0,un:0,paid:0,up:Object.fromEntries(Object.keys(S.up).map(k=>[k,0])),rate:0,last:Date.now(),br:[],earned:0,eb:0,boost:0,...keep};
 build();save(1);toast(`Rede vendida! Agora você tem ★${S.stars}`);SFX.unlock();burst(P.x,P.y-30,80,G.confetti)}
$('pgy').onclick=()=>{$('psh').classList.remove('on');sh.classList.remove('on');prestige()};
$('pgn').onclick=()=>$('psh').classList.remove('on');

// ---------- upgrades ----------
const sh=$('sh'),ul=$('ul');
function renderUps(){
 $('pp').textContent=`${name()} · cada ${G.item1} vale ${fmt(price())} · melhorias valem para sempre`;
 ul.innerHTML=UPS.map(([k,d,mx])=>{const l=S.up[k],m=l>=mx,c=upCost(k);return `<div class="row"><div><b>${G.ups[k]} · nível ${l}</b><span>${d(l)}</span></div><button data-k="${k}" ${m||S.money<c?'disabled':''}>${m?'Máx.':fmt(c)}</button></div>`}).join('')
  +(S.idx?`<p style="margin-top:14px">${OLD[0]} e novas cidades agora ficam no Império (botão de prédios no canto).</p>`:'')
  +`<h2 style="margin-top:18px">Prestígio ★${S.stars||0}</h2><p>Cada estrela dá +10% em tudo, para sempre. Venda a rede a partir ${G.unit==='Filial'?'da':'do'} ${G.unit.toLowerCase()} 3 para recomeçar do zero e ganhar estrelas.</p>`
  +`<div class="row"><div><b>Vender a rede</b><span>${canPrestige()?'Ganha ★'+starsFor()+' (+'+starsFor()*10+'%)':'Disponível a partir '+(G.unit==='Filial'?'da ':'do ')+G.unit.toLowerCase()+' 3'}</span></div><button data-p="1" ${canPrestige()?'':'disabled'}>Vender</button></div>`}
ul.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.p){$('pgt').textContent=`Você recomeça do zero (dinheiro, ${{Filial:'filiais',Campo:'campos','Sítio':'sítios'}[G.unit]||G.unit.toLowerCase()+'s'} e melhorias) e ganha ★${starsFor()}. Total: ★${(S.stars||0)+starsFor()}, ou +${((S.stars||0)+starsFor())*10}% em tudo, para sempre.`;$('psh').classList.add('on');$('pgn').focus();return}
 const k=b.dataset.k,u=UPS.find(u=>u[0]===k),c=upCost(k);
 if(S.money>=c&&S.up[k]<u[2]){S.money-=c;S.up[k]++;prog('up',1);SFX.up();save(1);renderUps()}});
// ---------- empire sheet ----------
const esh=$('esh'),el=$('el'),SKY=['#e0432f','#3fa7e0','#5cc46a','#c46ad8','#ff9b2f','#2e8b8b'];
// drawn to an image: a canvas inside the scrolling sheet escaped its clip in WebKit/Chromium
function drawSky(){const im=$('sky'),k=document.createElement('canvas'),n=S.idx+1,per=7,rh=92,w=im.clientWidth||320,d=devicePixelRatio||1,bw=w/per;
 k.width=w*d;k.height=Math.ceil(n/per)*rh*d;const g=k.getContext('2d');g.setTransform(d,0,0,d,0,0);
 g.font='800 11px '+G.font;g.textAlign='center';
 for(let i=0;i<n;i++){const old=i<S.idx,lv=(S.br[i]||0)+1,h=old?Math.min(68,16+lv*1.5):22,x=(i%per)*bw+bw*.15,y=(Math.floor(i/per)+1)*rh-14,ww=bw*.7;
  g.fillStyle='#0002';g.fillRect(x+3,y-h+3,ww,h);g.fillStyle=old?SKY[i%SKY.length]:'#9a9a9a';g.fillRect(x,y-h,ww,h);
  g.fillStyle=old?'#ffe68a':'#ddd';for(let wy=y-h+5;wy<y-6;wy+=8)for(let wx=x+4;wx<x+ww-5;wx+=8)g.fillRect(wx,wy,4,4);
  g.fillStyle='#888';g.fillText(old?'Nv '+lv:'agora',x+ww/2,y-h-4);g.fillText(i+1,x+ww/2,y+11);g.fillRect(x-4,y,ww+8,2)}
 im.src=k.toDataURL()}
function renderEmp(){const c=S.city||0,nx=c+1,cc=cityCost(nx),m=Math.floor(brSum()/100);
 $('ep').textContent=`Cidades abertas: ${Array.from({length:nx},(_,i)=>cityName(i)).join(', ')}. Tudo rende ×${xm(1.5**c)}.`;
 drawSky();
 el.innerHTML=`<h2 style="margin-top:12px">Expandir para outra cidade</h2><p>Cada cidade nova multiplica tudo por 1,5 (vale até vender a rede).</p>`
  +`<div class="row"><div><b>${cityName(nx)}</b><span>${S.idx>c?'Tudo passa a render ×'+xm(1.5**nx):'Chegue '+(G.unit==='Filial'?'à ':'ao ')+G.unit.toLowerCase()+' '+(nx+1)+' para liberar'}</span></div><button data-c="1" ${canCity()?'':'disabled'}>${fmt(cc)}</button></div>`
  +(S.idx?`<h2 style="margin-top:18px">${OLD[0]}</h2><p>Rendem ${OLD[1]}, mesmo com o jogo fechado: +${fmt(passive())}/s. Marco: a cada 100 níveis somados, todas rendem 2x (agora ×${2**m}, ${brSum()}/${(m+1)*100}).</p>`
  +`<button class="wide" data-a="1">Investir tudo, do mais barato</button>`
  +Array.from({length:S.idx},(_,i)=>{const c=brCost(i);return `<div class="row"><div><b>${name(i)} · nível ${(S.br[i]||0)+1}</b><span>Rende +${fmt(brRate(i))}/s · investir: +${fmt(brRate(i)*.25/(1+.25*(S.br[i]||0)))}/s</span></div><button data-b="${i}" ${S.money<c?'disabled':''}>${fmt(c)}</button></div>`}).join(''):'')}
const buyBr=i=>{const c=brCost(i);if(S.money<c)return 0;S.money-=c;S.br[i]=(S.br[i]||0)+1;return 1};
el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;
 if(b.dataset.c){if(!canCity())return;S.money-=cityCost(S.city+1);S.city++;SFX.unlock();burst(P.x,P.y-30,60,G.confetti);toast(`Nova cidade: ${cityName(S.city)}! Tudo ×1,5`)}
 else if(b.dataset.a){let n=0;while(n<500&&buyBr(Array.from({length:S.idx},(_,i)=>i).reduce((a,i)=>brCost(i)<brCost(a)?i:a,0)))n++;if(n){SFX.up();toast(n+' investimentos feitos')}}
 else if(buyBr(+b.dataset.b))SFX.up();
 save(1);sub();renderEmp()});
$('emb').onclick=()=>{audio();esh.classList.add('on');renderEmp();$('ecl').focus({preventScroll:true})};
$('ecl').onclick=()=>esh.classList.remove('on');
esh.addEventListener('click',e=>{if(e.target===esh)esh.classList.remove('on')});
$('upb').onclick=()=>{audio();renderUps();sh.classList.add('on');$('cl').focus()};
$('cl').onclick=()=>sh.classList.remove('on');
sh.addEventListener('click',e=>{if(e.target===sh)sh.classList.remove('on')});
addEventListener('keydown',e=>{if(e.key==='Escape'){sh.classList.remove('on');esh.classList.remove('on')}});

// ---------- offline earnings: half the automated rate, up to 2 hours ----------
let welcomed=0;
function welcome(){welcomed=1;
 const away=S.last?Math.min(7200,(Date.now()-S.last)/1000):0,gain=Math.floor((S.rate*.5+passive())*away);
 if(away>60&&gain>0){
  $('ot').textContent=`${S.idx?'Sua equipe e '+OLD[2]+' trabalharam':'Sua equipe trabalhou'} por ${away>=3600?Math.floor(away/3600)+'h '+Math.floor(away%3600/60)+'min':Math.floor(away/60)+' min'} enquanto você estava fora.`;
  $('ov').textContent='+'+fmt(gain);$('off').classList.add('on');
  $('ob').onclick=()=>{audio();earn(gain);SFX.cash();bump();$('off').classList.remove('on');save(1)}}}
build();resize();if(S.last)welcome();
if(inHub){addEventListener('message',e=>{const m=e.data;if(e.source===window.parent&&m&&m.t==='state'&&m.k===G.key){if(m.ok)adopt(m.s);else if(!remote.ok)setTimeout(()=>window.parent.postMessage({t:'load',k:G.key},'*'),5000)}});window.parent.postMessage({t:'load',k:G.key},'*')}
else if(window.Cloud)Cloud.load(G.key).then(r=>r.ok&&adopt(r.s));

const mo=$('mo'),dot=$('dot');let last=performance.now(),saveT=0,pushT=0,dotT=0;
function loop(t){const dt=Math.min(.05,(t-last)/1000);last=t;perf=t;step(dt);draw();mo.textContent=fmt(S.money);
 if((dotT+=dt)>.5){dotT=0;sub();if(!S.ms||S.ms.day!==today())newMissions();$('edot').hidden=!canCity();$('msdot').hidden=!S.ms.list.some(m=>m.p>=m.n&&!m.got);dot.hidden=!UPS.some(([k,,mx])=>S.up[k]<mx&&S.money>=upCost(k))}
 if((saveT+=dt)>3){saveT=0;save((pushT+=3)>=9&&!(pushT=0))}requestAnimationFrame(loop)}
requestAnimationFrame(loop);
addEventListener('pagehide',()=>save(1));
document.addEventListener('visibilitychange',()=>{if(document.hidden)save(1)});
}
