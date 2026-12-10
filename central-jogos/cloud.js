// Progress kept in the artifact's per-person db (survives closing the app); localStorage is only a fallback.
window.Cloud=(()=>{
 let col=null;
 const conn=()=>col||(col=(async()=>{
  for(let i=0;i<30&&!(window.claude&&window.claude.use);i++)await new Promise(r=>setTimeout(r,100));
  if(!(window.claude&&window.claude.use))return null;
  const db=await window.claude.use('db'),u=await window.claude.use('user');if(!db||!u)return null;
  return db.collection('data/users/'+await u.id());
 })().catch(()=>null));
 // first server answer only: a cached "nothing" must not count as an empty save
 const first=ref=>new Promise((res,rej)=>{let done=0,un=null;
  const fin=f=>{if(done)return;done=1;clearTimeout(t);if(un)un();f()};
  const t=setTimeout(()=>fin(()=>rej(new Error('timeout'))),10000);
  un=ref.onSnapshot(s=>{if(s.metadata&&s.metadata.fromCache)return;fin(()=>res(s.exists?s.data().s:null))},e=>fin(()=>rej(e)));
  if(done&&un)un()});
 async function load(k){const c=await conn();if(!c)return{ok:false};try{return{ok:true,s:await first(c.doc(k))}}catch(e){return{ok:false}}}
 const pend={},busy={};
 async function put(k,s){pend[k]=s;if(busy[k])return;busy[k]=1;const c=await conn();if(!c){busy[k]=0;return}
  while(pend[k]!=null){const v=pend[k];pend[k]=null;try{await c.doc(k).set({s:v})}catch(e){}}busy[k]=0}
 return{load,put};
})();
