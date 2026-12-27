export const QUESTIONS = [
 {id:'aufbruch',title:'Aufbrechen',question:'Was könnte dir Mut für einen ersten Schritt geben?',options:['Ich vertraue darauf, dass ich nicht allein bin.','Ich bitte jemanden um Hilfe.','Ich brauche Zeit, bis ich mich traue.','Ich würde anders reagieren / möchte nichts auswählen.']},
 {id:'warten',title:'Warten',question:'Wie könnte es dir damit gehen?',options:['Ich werde traurig oder wütend.','Ich frage mich, ob ich noch hoffen soll.','Ich suche jemanden, der mir zuhört.','Ich würde anders reagieren / möchte nichts auswählen.']},
 {id:'zweifeln',title:'Zweifeln',question:'Welche Reaktion kannst du nachvollziehen?',options:['Ich möchte Gott Fragen stellen.','Ich weiß nicht, was ich glauben soll.','Ich glaube und zweifle manchmal trotzdem.','Ich würde anders reagieren / möchte nichts auswählen.']},
 {id:'hoffen',title:'Hoffen',question:'Was könnte dir in einer schwierigen Zeit Hoffnung geben?',options:['Menschen, die für mich da sind.','Ein Gebet, eine Geschichte oder ein Gedanke.','Ich weiß es noch nicht.','Ich würde anders reagieren / möchte nichts auswählen.']}
];
const TTL=2*60*60*1000;
const POSES=['standing','bow','sit','kneel','turn'];
const EMOTIONS=['aufmerksam','nachdenklich','offen','ruhig','freundlich','überrascht','zweifelnd','hoffnungsvoll','ängstlich','fröhlich'];
const int=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
const hex=b=>Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const hash=async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
const equal=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
class Fault extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(s,m)=>{throw new Fault(s,m)};
const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const out=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers});
const error=e=>out({error:e instanceof Fault?e.message:'Interner Fehler.'},e instanceof Fault?e.status:500);
const bearer=req=>(req.headers.get('Authorization')||'').replace(/^Bearer /,'');
async function body(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))fail(415,'JSON erforderlich.');
 const reader=req.body?.getReader();if(!reader)fail(400,'JSON erforderlich.');
 let bytes=0,txt='',decoder=new TextDecoder();
 while(true){let {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>8192){await reader.cancel();fail(413,'Anfrage zu groß.');}txt+=decoder.decode(value,{stream:true});}txt+=decoder.decode();
 let b;try{b=JSON.parse(txt)}catch{fail(400,'Ungültiges JSON.')}if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Ungültiger Inhalt.');return b;
}
export function validateScene(s){
 if(!s||!int(s.moment,0,2)||!Array.isArray(s.people)||s.people.length!==5)fail(400,'Ungültiges Standbild.');
 const a=s.atmos;if(!a||!['warm','cool','dawn','night'].includes(a.mood)||!int(a.brightness,0,100)||!['left','right','top'].includes(a.direction)||!int(a.shadow,0,100))fail(400,'Ungültiges Licht.');
 return {moment:s.moment,people:s.people.map(p=>{if(!p||!int(p.x,65,735)||!POSES.includes(p.pose)||!EMOTIONS.includes(p.emotion)||![-1,1].includes(p.dir))fail(400,'Ungültige Figurenposition.');return{x:p.x,pose:p.pose,emotion:p.emotion,dir:p.dir};}),atmos:{mood:a.mood,brightness:a.brightness,direction:a.direction,shadow:a.shadow}};
}
function state(r,teacher=false){
 return {expires:r.expires,sharing:r.sharing,questions:r.questions.map((q,i)=>({...QUESTIONS[i],status:q.status,...(teacher?{total:q.counts.reduce((a,b)=>a+b,0),...(q.status==='closed'?{counts:q.counts}:{})}:{})})),...(teacher?{scenes:r.scenes}:{})};
}
// A single room is stored in one EU-restricted Durable Object. A locked operation
// serializes votes and updates, including deletion and automatic expiry.
export class ClassroomRoom {
 constructor(ctx,env){this.ctx=ctx;this.env=env}
 async alarm(){await this.ctx.storage.deleteAll()}
 async fetch(req){
  try{
   const action=new URL(req.url).pathname.slice(1),m=req.method,b=m==='POST'?await body(req):{},secret=bearer(req);
   return await this.ctx.blockConcurrencyWhile(async()=>{
    try{
     let r=await this.ctx.storage.get('room');
     if(r&&r.expires<=Date.now()){await this.ctx.storage.deleteAll();await this.ctx.storage.deleteAlarm();r=null;}
     if(action==='create'&&m==='POST'){
      if(r)fail(409,'Code bereits vergeben.');
      if(!/^[a-f0-9]{64}$/.test(b.teacherHash))fail(400,'Ungültiger Schlüssel.');
      r={teacherHash:b.teacherHash,expires:Date.now()+TTL,sharing:true,questions:QUESTIONS.map(()=>({status:'waiting',counts:[0,0,0,0],receipts:[]})),scenes:[]};
      await this.ctx.storage.put('room',r);await this.ctx.storage.setAlarm(r.expires);return out({expires:r.expires},201);
     }
     if(!r)fail(404,'Unterrichtsrunde nicht gefunden oder abgelaufen.');
     if(action==='state'&&m==='GET')return out(state(r));
     if(action==='vote'&&m==='POST'){
      const q=r.questions[QUESTIONS.findIndex(q=>q.id===b.question)];
      if(!q||!int(b.answer,0,3)||typeof b.receipt!=='string'||!/^[-a-zA-Z0-9_]{20,100}$/.test(b.receipt))fail(400,'Ungültige Stimme.');
      if(q.status!=='open')fail(409,'Diese Abstimmung ist nicht geöffnet.');
      let h=await hash(b.receipt);
      if(q.receipts.includes(h))fail(409,'Für diese Frage wurde bereits abgestimmt.');
      if(q.receipts.length>=120)fail(429,'Die Runde ist voll.');
      q.receipts.push(h);q.counts[b.answer]++;await this.ctx.storage.put('room',r);return out({ok:true});
     }
     if(action==='scene'&&m==='POST'){
      if(!r.sharing)fail(409,'Standbild-Abgabe geschlossen.');
      if(r.scenes.length>=100)fail(429,'Galerie voll.');
      let scene=validateScene(b.scene),id=random(16);r.scenes.push({id,scene});await this.ctx.storage.put('room',r);return out({id},201);
     }
     if(!/^[a-f0-9]{48}$/.test(secret)||!equal(await hash(secret),r.teacherHash))fail(403,'Nur die Lehrkraft darf diese Aktion ausführen.');
     if(action==='teacher'&&m==='GET')return out(state(r,true));
     if(action==='delete'&&m==='DELETE'){await this.ctx.storage.deleteAll();await this.ctx.storage.deleteAlarm();return out({ok:true});}
     if(action==='question'&&m==='POST'){
      const q=r.questions[QUESTIONS.findIndex(q=>q.id===b.question)];
      if(!q||!['open','closed'].includes(b.status))fail(400,'Ungültiger Status.');
      if(q.status==='closed'||b.status==='closed'&&q.status!=='open')fail(409,'Ungültiger Statuswechsel.');
      q.status=b.status;if(q.status==='closed')q.receipts=[]; 
     }else if(action==='sharing'&&m==='POST'){if(typeof b.enabled!=='boolean')fail(400,'Ungültige Einstellung.');r.sharing=b.enabled;}
     else if(action==='remove-scene'&&m==='POST'){r.scenes=r.scenes.filter(s=>s.id!==b.id);}
     else fail(404,'Nicht gefunden.');
     await this.ctx.storage.put('room',r);return out(state(r,true));
    }catch(e){return error(e)}
   });
  }catch(e){return error(e)}
 }
}
export default {
 async fetch(req,env){
  const u=new URL(req.url),origin=req.headers.get('Origin');
  const allowedOrigins=[env.GAME_ORIGIN,env.LEGACY_GAME_ORIGIN].filter(Boolean);
  const cors=allowedOrigins.includes(origin)?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'GET, POST, DELETE, OPTIONS','Vary':'Origin'}:{};
  const wrap=r=>new Response(r.body,{status:r.status,headers:{...Object.fromEntries(r.headers),...cors}});
  try{
   if(!u.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
   if(origin&&origin!==u.origin&&!allowedOrigins.includes(origin))fail(403,'Nicht erlaubter Ursprung.');
   if(req.method==='OPTIONS')return wrap(new Response(null,{status:204}));
   const parts=u.pathname.split('/').filter(Boolean);
   if(parts[0]!=='api'||parts[1]!=='rooms'||parts.length>4)fail(404,'Nicht gefunden.');
   const ns=env.ROOMS.jurisdiction('eu');
   const call=(code,action,method,b,auth)=>ns.get(ns.idFromName(code)).fetch(new Request('https://room.internal/'+action,{method,headers:{...(b?{'Content-Type':'application/json'}:{}),...(auth?{Authorization:'Bearer '+auth}:{})},...(b?{body:JSON.stringify(b)}:{})}));
   if(req.method==='POST'&&parts.length===2){
    if(typeof env.CLASSROOM_HOST_KEY!=='string'||env.CLASSROOM_HOST_KEY.length<24)fail(503,'Klassenraum noch nicht eingerichtet.');
    const b=await body(req);if(typeof b.hostKey!=='string'||b.hostKey.length>200||!equal(await hash(b.hostKey),await hash(env.CLASSROOM_HOST_KEY)))fail(403,'Lehrkraftschlüssel ungültig.');
    const teacherToken=random(24),teacherHash=await hash(teacherToken);
    for(let i=0;i<5;i++){const code=random(4).toUpperCase(),r=await call(code,'create','POST',{teacherHash});if(r.status===409)continue;if(!r.ok)return wrap(r);return wrap(out({code,teacherToken,...await r.json()},201));}fail(503,'Kein Klassencode verfügbar.');
   }
   const code=parts[2]?.toUpperCase(),action=parts[3]||(req.method==='DELETE'?'delete':'state');
   if(!code||!/^[A-F0-9]{8}$/.test(code)||!['state','delete','teacher','vote','scene','question','sharing','remove-scene'].includes(action))fail(404,'Nicht gefunden.');
   if(parts[3]==='delete'||parts[3]==='state')fail(404,'Nicht gefunden.');
   if(!['GET','POST','DELETE'].includes(req.method))fail(405,'Methode nicht erlaubt.');
   const b=req.method==='POST'?await body(req):null;
   return wrap(await call(code,action,req.method,b,bearer(req)));
  }catch(e){return wrap(error(e))}
 }
};
