import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker,{ClassroomRoom} from './worker.mjs';
function setup(){
 const rooms=new Map(),storage=new Map(),host='test-host-key-24-characters-long';
 const env={GAME_ORIGIN:'https://religions-lernspiele.simon-siener.workers.dev',LEGACY_GAME_ORIGIN:'https://simonsiener.github.io',CLASSROOM_HOST_KEY:host,ROOMS:{jurisdiction(j){assert.equal(j,'eu');return this},idFromName(x){return x},get(id){
 if(!rooms.has(id)){const data=new Map();storage.set(id,data);let locked=Promise.resolve();let ctx={storage:{get:async k=>structuredClone(data.get(k)),put:async(k,v)=>data.set(k,structuredClone(v)),deleteAll:async()=>data.clear(),setAlarm:async v=>{ctx.expires=v},deleteAlarm:async()=>{ctx.expires=null}},blockConcurrencyWhile(fn){const next=locked.then(fn);locked=next.catch(()=>{});return next}};rooms.set(id,new ClassroomRoom(ctx,env));}return rooms.get(id);}}};
 const call=async(path='',method='GET',b,token,origin)=>{const res=await worker.fetch(new Request('https://classroom.test/api/rooms'+path,{method,headers:{...(b?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(origin?{Origin:origin}:{})},...(b?{body:JSON.stringify(b)}:{})}),env);return{status:res.status,data:res.status===204?null:await res.json(),headers:res.headers}};
 return {call,rooms,storage,host,env};
}
const scene={moment:2,people:Array.from({length:5},(_,i)=>({x:100+i*120,pose:['kneel','sit','standing','turn','bow'][i],emotion:'zweifelnd',dir:1})),atmos:{mood:'night',brightness:25,direction:'right',shadow:91}};
test('teacher authentication, scope, CORS, anonymous vote, closed results',async()=>{
 const {call,host}=setup();
 assert.equal((await call('','POST',{hostKey:'bad'})).status,403);
 assert.equal((await call('','POST',{hostKey:host},null,'https://evil.test')).status,403);
 const r=await call('','POST',{hostKey:host});assert.equal(r.status,201);const {code,teacherToken}=r.data,p='/'+code;
 const pre=await call(p,'OPTIONS',null,null,'https://simonsiener.github.io');assert.equal(pre.status,204);assert.equal(pre.headers.get('access-control-allow-origin'),'https://simonsiener.github.io');
 const livePre=await call(p,'OPTIONS',null,null,'https://religions-lernspiele.simon-siener.workers.dev');assert.equal(livePre.status,204);assert.equal(livePre.headers.get('access-control-allow-origin'),'https://religions-lernspiele.simon-siener.workers.dev');
 let pub=await call(p);assert.equal(pub.status,200);assert(!('scenes'in pub.data));assert(!('counts'in pub.data.questions[0]));
 assert.equal((await call(p+'/teacher')).status,403);
 assert.equal((await call(p+'/question','POST',{question:'aufbruch',status:'open'})).status,403);
 assert.equal((await call(p+'/question','POST',{question:'aufbruch',status:'open'},teacherToken)).status,200);
 const b={question:'aufbruch',answer:2,receipt:crypto.randomUUID()};
 const duplicate=await Promise.all([call(p+'/vote','POST',b),call(p+'/vote','POST',b)]);assert.deepEqual(duplicate.map(x=>x.status).sort(),[200,409]);
 const t=await call(p+'/teacher','GET',null,teacherToken);assert.equal(t.data.questions[0].total,1);assert(!('counts'in t.data.questions[0]));
 const result=await call(p+'/question','POST',{question:'aufbruch',status:'closed'},teacherToken);assert.deepEqual(result.data.questions[0].counts,[0,0,1,0]);
 assert.equal((await call(p+'/vote','POST',b)).status,409);
});
test('all scene controls preserved, student cannot view gallery, close/reopen, deletion',async()=>{
 const {call,host}=setup();const {code,teacherToken}= (await call('','POST',{hostKey:host})).data,p='/'+code;
 const invalid=structuredClone(scene);invalid.atmos.mood='unknown';assert.equal((await call(p+'/scene','POST',{scene:invalid})).status,400);
 const added=await call(p+'/scene','POST',{scene:{...scene,name:'discarded'}});assert.equal(added.status,201);
 const t=await call(p+'/teacher','GET',null,teacherToken);assert.deepEqual(t.data.scenes[0].scene,scene);assert(!('scenes' in (await call(p)).data));
 assert.equal((await call(p+'/sharing','POST',{enabled:false},teacherToken)).status,200);
 assert.equal((await call(p+'/scene','POST',{scene})).status,409);
 assert.equal((await call(p+'/remove-scene','POST',{id:added.data.id},teacherToken)).data.scenes.length,0);
 assert.equal((await call(p,'DELETE',null,teacherToken)).status,200);assert.equal((await call(p)).status,404);
});
test('automatic expiry and no new room without secret',async()=>{
 const {call,host,rooms,storage,env}=setup();const {code}=(await call('','POST',{hostKey:host})).data;
 await rooms.get(code).alarm();assert.equal(storage.get(code).size,0);assert.equal((await call('/'+code)).status,404);
 env.CLASSROOM_HOST_KEY='';assert.equal((await call('','POST',{hostKey:host})).status,503);
});
test('separate classroom rounds and teacher credentials are isolated',async()=>{
 const {call,host}=setup();
 const a=(await call('','POST',{hostKey:host})).data;
 const b=(await call('','POST',{hostKey:host})).data;
 assert.notEqual(a.code,b.code);
 assert.equal((await call('/'+b.code+'/teacher','GET',null,a.teacherToken)).status,403);
 assert.equal((await call('/'+a.code+'/scene','POST',{scene})).status,201);
 assert.equal((await call('/'+b.code+'/teacher','GET',null,b.teacherToken)).data.scenes.length,0);
 assert.equal((await call('/'+a.code+'/create','POST',{teacherHash:'x'.repeat(64)})).status,404);
 assert.equal((await call('/'+a.code+'/scene','POST',{scene,oversized:'x'.repeat(9000)})).status,413);
});
