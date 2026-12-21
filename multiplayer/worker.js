// Abraham Online-Koop relay, anonymous visit counter and opt-in pseudonymous high scores.
// One Durable Object per private room. Only two WebSockets, assigned roles.
const ROOM=/^[A-Z0-9]{10}$/;
const ORIGINS=new Set(["https://simonsiener.github.io"]);
const isObject=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const phases=new Set(["play","quiz","done","failed"]);

const HS_ADJECTIVES=["Goldener","Mutiger","Flotter","Wilder","Kluger","Flinker","Leiser","Tapferer","Neugieriger","Fröhlicher","Schlauer","Rasender","Furchtloser","Strahlender","Wachsamer","Schneller"],HS_ANIMALS=["Wüstenfuchs","Sternenfalke","Bergziege","Wolkenadler","Sandläufer","Himmelswolf","Wanderfalke","Wüstenkamel","Sonnenlöwe","Mondhase","Felsenspringer","Sternenfuchs","Wolkenhirte","Palmenläufer","Flussotter","Morgenadler"];
const HS_MODES=new Set(["Entspannt","Abenteuer","Multiplayer"]),HS_CLASS=/^\d{12}$/,HS_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validAlias(alias){
 if(typeof alias!=="string"||alias.length>45)return false;
 const m=alias.match(/^([^ ]+) ([^ ]+) · (\d{4})$/);
 return !!m&&HS_ADJECTIVES.includes(m[1])&&HS_ANIMALS.includes(m[2]);
}
function validScore(x){
 if(!isObject(x)||!HS_MODES.has(x.mode)||!validAlias(x.alias)||typeof x.runId!=="string"||!HS_ID.test(x.runId))return false;
 if(!["global","class","both"].includes(x.visibility)||(x.visibility!=="global"&&(typeof x.classCode!=="string"||!HS_CLASS.test(x.classCode))))return false;
 if(x.stageCount!==(x.mode==="Multiplayer"?6:7))return false;
 return [["base",0,6500],["coins",0,5000],["seconds",30,86400],["heartsLost",0,10000],["retries",0,500]].every(([k,min,max])=>Number.isSafeInteger(x[k])&&x[k]>=min&&x[k]<=max);
}
const hsSort=(a,b)=>b.total-a.total||a.seconds-b.seconds||a.heartsLost-b.heartsLost||a.at-b.at;
function hsResponse(data,origin,status=200){return Response.json(data,{status,headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Cache-Control":"no-store","Vary":"Origin"}});}
async function scoreRoute(request,env,u){
 const origin=request.headers.get("Origin");if(!ORIGINS.has(origin))return new Response("Origin not allowed",{status:403});
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Access-Control-Max-Age":"600","Vary":"Origin"}});
 if(request.method==="GET"){
  const mode=u.searchParams.get("mode"),code=u.searchParams.get("class")||"";
  if(!HS_MODES.has(mode)||(code&&!HS_CLASS.test(code)))return hsResponse({error:"Ungültige Bestenliste."},origin,400);
  const target=env.ROOMS.get(env.ROOMS.idFromName("__scores_v1:"+mode+":"+(code||"global")));
  const res=await target.fetch(new Request("https://score.internal/scores",{method:"GET",headers:{Origin:origin}}));
  return hsResponse(await res.json(),origin,res.status);
 }
 if(request.method!=="POST")return hsResponse({error:"Ungültige Anfrage."},origin,405);
 const size=Number(request.headers.get("Content-Length")||0);if(size>2048)return hsResponse({error:"Anfrage zu groß."},origin,413);
 let x;try{const raw=await request.text();if(raw.length>2048)return hsResponse({error:"Anfrage zu groß."},origin,413);x=JSON.parse(raw);}catch(e){return hsResponse({error:"Ungültige Anfrage."},origin,400);}
 if(!validScore(x))return hsResponse({error:"Ergebnis oder Spielname ungültig. Nur vorgeschlagene Fantasienamen erlaubt."},origin,400);
 // Explicitly construct the record; never retain arbitrary client fields or class codes.
 const record={runId:x.runId,alias:x.alias,total:Math.max(0,x.base+x.coins*2+Math.max(0,1200-x.seconds*2)-x.heartsLost*25-x.retries*75),seconds:x.seconds,heartsLost:x.heartsLost,at:Date.now()};
 const scopes=x.visibility==="both"?["global",x.classCode]:[x.visibility==="global"?"global":x.classCode];
 const saved=[];
 for(const scope of scopes){
  const target=env.ROOMS.get(env.ROOMS.idFromName("__scores_v1:"+x.mode+":"+scope));
  const result=await target.fetch(new Request("https://score.internal/scores",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify(record)}));
  if(!result.ok)return hsResponse({error:"Speichern vorübergehend nicht möglich. Bitte erneut versuchen.",saved},origin,result.status);
  saved.push(scope==="global"?"global":"class");
 }
 return hsResponse({ok:true,saved,total:record.total},origin);
}

export default {async fetch(request,env){
 const u=new URL(request.url);
 if(u.pathname==="/scores")return scoreRoute(request,env,u);
 if(u.pathname==="/visits"){
  const origin=request.headers.get("Origin");if(!ORIGINS.has(origin))return new Response("Origin not allowed",{status:403});
  if(!["GET","POST"].includes(request.method))return new Response("Method not allowed",{status:405});
  return env.ROOMS.get(env.ROOMS.idFromName("__site_visits_v1")).fetch(request);
 }
 if(u.pathname==="/health")return new Response("Abraham Koop: bereit");
 const m=u.pathname.match(/^\/room\/([A-Z0-9]{10})$/);
 if(!m||!ROOM.test(m[1]))return new Response("Nicht gefunden",{status:404});
 if(request.headers.get("Upgrade")?.toLowerCase()!=="websocket")return new Response("WebSocket erwartet",{status:426});
 const origin=request.headers.get("Origin");
 if(!ORIGINS.has(origin))return new Response("Origin nicht erlaubt",{status:403});
 const role=u.searchParams.get("role");if(!["host","guest"].includes(role))return new Response("Ungültige Rolle",{status:400});
 return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(request);
}};
function reply(ws,payload){try{if(ws.readyState===1)ws.send(JSON.stringify(payload));}catch(e){}}
function validInput(input){return isObject(input)&&Number.isFinite(input.dir)&&Math.abs(input.dir)<=1&&["up","down","jump","tap","action","actTap"].every(k=>typeof input[k]==="boolean")&&(input.carry===undefined||typeof input.carry==="boolean");}
function validState(s){if(!isObject(s)||!Number.isInteger(s.seq)||!phases.has(s.phase)||!isObject(s.p)||!isObject(s.sara))return false;
 for(const a of [s.p,s.sara])if(!Number.isFinite(a.x)||!Number.isFinite(a.y)||Math.abs(a.x)>5000||Math.abs(a.y)>2000)return false;
 return ["objects","platforms","enemies","coins","extras","rocks","sand","ladders","chambers","captures","stoneDust","gear","answers","feedback","order"].every(k=>Array.isArray(s[k])&&s[k].length<=512);
}
export class Room {
 constructor(ctx){this.ctx=ctx;this.recent=new Map();}
 sockets(role){return this.ctx.getWebSockets(role).filter(s=>s.readyState===1);}
 async fetch(request){
  if(new URL(request.url).pathname==="/scores"){
   const origin=request.headers.get("Origin");if(!ORIGINS.has(origin))return new Response("Forbidden",{status:403});
   if(request.method==="GET"){const rows=(await this.ctx.storage.get("scoreRows"))||[];return hsResponse({rows:rows.slice(0,15).map(({alias,total,seconds})=>({alias,total,seconds}))},origin);}
   if(request.method!=="POST")return hsResponse({error:"Ungültig."},origin,405);
   const record=await request.json();if(!validAlias(record.alias)||!HS_ID.test(record.runId)||!Number.isSafeInteger(record.total)||record.total<0)return hsResponse({error:"Ungültiger Spielname oder Score."},origin,400);
   const result=await this.ctx.storage.transaction(async txn=>{
    const rows=(await txn.get("scoreRows"))||[],seen=(await txn.get("scoreSeen"))||[];
    if(seen.includes(record.runId)||rows.some(r=>r.runId===record.runId))return "duplicate";
    const now=Date.now();let rate=(await txn.get("scoreRate"))||{at:now,n:0};if(now-rate.at>=60000)rate={at:now,n:0};if(rate.n>=120)return "limited";
    rate.n++;rows.push(record);rows.sort(hsSort);
    await txn.put("scoreRows",rows.slice(0,100));await txn.put("scoreSeen",[record.runId,...seen].slice(0,1000));await txn.put("scoreRate",rate);return "saved";
   });return hsResponse(result==="limited"?{error:"Zu viele Einträge. Bitte gleich erneut versuchen."}:{ok:true},origin,result==="limited"?429:200);
  }
  if(new URL(request.url).pathname==="/visits"){
   const origin=request.headers.get("Origin");
   if(!ORIGINS.has(origin)||!["GET","POST"].includes(request.method))return new Response("Not allowed",{status:403});
   const total=request.method==="POST"?await this.ctx.storage.transaction(async txn=>{const n=(await txn.get("visits"))??0;await txn.put("visits",n+1);return n+1;}):(await this.ctx.storage.get("visits"))??0;
   return Response.json({total},{headers:{"Access-Control-Allow-Origin":origin,"Vary":"Origin","Cache-Control":"no-store"}});
  }
  const role=new URL(request.url).searchParams.get("role");
  const pair=new WebSocketPair(),client=pair[0],server=pair[1];
  this.ctx.acceptWebSocket(server,[role]);server.serializeAttachment({role,valid:false});
  const hosts=this.sockets("host").filter(s=>s!==server),guests=this.sockets("guest").filter(s=>s!==server);
  const invalid=role==="host"?hosts.length>0||guests.length>0:hosts.length!==1||guests.length>0;
  if(invalid){reply(server,{type:"error",message:role==="guest"?"Raum nicht gefunden oder bereits voll.":"Raumcode bereits belegt. Bitte neu erstellen."});server.close(1008,"Room unavailable");return new Response(null,{status:101,webSocket:client});}
  server.serializeAttachment({role,valid:true});reply(server,{type:"welcome"});
  if(role==="guest"){reply(hosts[0],{type:"ready"});reply(server,{type:"ready"});}
  return new Response(null,{status:101,webSocket:client});
 }
 webSocketMessage(ws,raw){
  if(typeof raw!=="string"||raw.length>65536)return;
  const attachment=ws.deserializeAttachment();const role=attachment?.role;if(!attachment?.valid||!["host","guest"].includes(role))return;
  const now=Date.now(),prev=this.recent.get(ws)||{at:now,n:0};if(now-prev.at>=1000){prev.at=now;prev.n=0;}if(++prev.n>35)return;this.recent.set(ws,prev);
  let m;try{m=JSON.parse(raw);}catch(e){return;}if(!isObject(m))return;
  if(role==="host"&&m.type==="state"&&validState(m.state)){for(const peer of this.sockets("guest"))reply(peer,{type:"state",state:m.state});}
  else if(role==="guest"&&m.type==="input"&&validInput(m.input)){for(const peer of this.sockets("host"))reply(peer,{type:"input",input:m.input});}
  else if(role==="guest"&&m.type==="answer"&&[1,2,3].includes(m.choice)){for(const peer of this.sockets("host"))reply(peer,{type:"answer",choice:m.choice});}
 }
 webSocketClose(ws){this.recent.delete(ws);let attachment=ws.deserializeAttachment(),role=attachment?.role;if(!attachment?.valid||!role)return;const opposite=role==="host"?"guest":"host";for(const peer of this.sockets(opposite)){reply(peer,{type:"peer-left"});try{peer.close(1000,"Partner left");}catch(e){}}}
 webSocketError(ws){this.webSocketClose(ws);}
}
