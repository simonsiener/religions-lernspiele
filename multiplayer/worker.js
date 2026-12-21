// Abraham Online-Koop room relay. No persistent student data or room registry.
// One Durable Object per private room. Only two WebSockets, assigned roles.
const ROOM=/^[A-Z0-9]{10}$/;
const ORIGINS=new Set(["https://simonsiener.github.io"]);
const isObject=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const phases=new Set(["play","quiz","done","failed"]);
export default {async fetch(request,env){
 const u=new URL(request.url);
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
