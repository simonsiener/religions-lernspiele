// Browser adapter. Existing game stays the authority for artwork and question display.
export class MamreClassroom {
 constructor(base=location.origin){this.base=base.replace(/\/$/,'');this.code='';this.receipts=new Map();}
 async request(path,method='GET',body,teacherToken){
  const res=await fetch(this.base+'/api/rooms'+path,{method,headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(teacherToken?{Authorization:'Bearer '+teacherToken}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),cache:'no-store',credentials:'omit'});
  const data=await res.json();if(!res.ok)throw new Error(data.error||'Verbindung fehlgeschlagen.');return data;
 }
 async join(code){code=code.trim().toUpperCase();const state=await this.request('/'+encodeURIComponent(code));this.code=code;return state;}
 state(){return this.request('/'+this.code);}
 // Different random receipts per station; no cross-question identifier.
 receipt(question){
  const key='mamre.vote.'+this.code+'.'+question;
  let r;try{r=sessionStorage.getItem(key);}catch{}
  if(!r)r=this.receipts.get(key);
  if(!r){r=crypto.randomUUID();this.receipts.set(key,r);try{sessionStorage.setItem(key,r);}catch{}}
  return r;
 }
 vote(question,answer){return this.request('/'+this.code+'/vote','POST',{question,answer,receipt:this.receipt(question)});}
 shareStandbild(studio){
  const scene={moment:studio.moment,people:studio.people.map(({x,pose,emotion,dir})=>({x,pose,emotion,dir})),atmos:{...studio.atmos}};
  return this.request('/'+this.code+'/scene','POST',{scene});
 }
 create(hostKey){return this.request('','POST',{hostKey});}
 teacherState(session){return this.request('/'+session.code+'/teacher','GET',undefined,session.teacherToken);}
 question(session,question,status){return this.request('/'+session.code+'/question','POST',{question,status},session.teacherToken);}
 sharing(session,enabled){return this.request('/'+session.code+'/sharing','POST',{enabled},session.teacherToken);}
 removeScene(session,id){return this.request('/'+session.code+'/remove-scene','POST',{id},session.teacherToken);}
 deleteRound(session){return this.request('/'+session.code,'DELETE',undefined,session.teacherToken);}
}
