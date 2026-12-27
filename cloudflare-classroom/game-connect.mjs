import {MamreClassroom} from './client.mjs';
// Call after the original password-protected game has successfully opened.
// Game supplies current state via closures; no password or game contents leave the browser.
export function connectMamre({apiBase,root,getStudio,getStation,getSelection}){
 const url=new URL(apiBase);if(url.protocol!=='https:'&&url.hostname!=='localhost'&&url.hostname!=='127.0.0.1')throw Error('HTTPS required');
 const client=new MamreClassroom(url.origin),stationIds=['aufbruch','warten','zweifeln','hoffen'];
 let code='',lastScene=null,busy=false;
 const notice=(el,t)=>{let p=el.querySelector('[data-classroom-status]');if(!p){p=document.createElement('p');p.dataset.classroomStatus='1';p.setAttribute('role','status');el.append(p)}p.textContent=t;};
 async function run(container,fn){if(busy)return;busy=true;try{await fn()}catch(e){notice(container,e.message)}finally{busy=false}}
 function btn(label,fn){const el=document.createElement('button');el.type='button';el.textContent=label;el.onclick=fn;return el}
 function panel(){
  const p=document.createElement('section');p.className='card';p.dataset.classroomPanel='1';
  const h=document.createElement('h3');h.textContent='Gemeinsam mit deiner Klasse';p.append(h);
  const label=document.createElement('label');label.textContent='Klassencode';
  const inp=document.createElement('input');inp.maxLength=8;inp.autocomplete='off';inp.placeholder='Klassencode';inp.value=code;label.append(inp);p.append(label);
  p.append(btn('Der Klasse beitreten',()=>run(p,async()=>{await client.join(inp.value);code=client.code;notice(p,'Du bist in der Klasse. Teile nur, was du freiwillig beitragen möchtest.')})));
  const a=document.createElement('a');a.textContent='Lehrkraft · Präsentationsansicht';a.href=url.origin;a.target='_blank';a.rel='noopener noreferrer';p.append(a);
  return p;
 }
 function sync(){
  const share=root.querySelector('#studioCanvas'),vote=root.querySelector('#momentCard');if(!share&&!vote)return;
  if(!root.querySelector('[data-classroom-panel]')){const p=panel();root.insertBefore(p,root.querySelector('.actions'));if(share)p.append(btn('Mit der Klasse teilen',()=>run(p,async()=>{
   if(!code)throw Error('Bitte zuerst einen Klassencode eingeben.');const studio=getStudio();
   if(!studio)throw Error('Standbild noch nicht bereit.');const value=JSON.stringify({people:studio.people.map(({x,pose,emotion,dir})=>({x,pose,emotion,dir})),moment:studio.moment,atmos:studio.atmos});
   if(lastScene===code+value)throw Error('Dieses Standbild wurde bereits geteilt.');
   await client.shareStandbild(studio);lastScene=code+value;notice(p,'Dein Standbild wurde mit der Lehrkraft geteilt.');
  })));if(vote)p.append(btn('Meine ausgewählte Antwort anonym abstimmen',()=>run(p,async()=>{
   if(!code)throw Error('Bitte zuerst einen Klassencode eingeben.');const index=getStation(),answer=getSelection();
   if(!Number.isInteger(index)||!stationIds[index]||!Number.isInteger(answer))throw Error('Bitte zuerst eine Antwort auswählen.');
   await client.vote(stationIds[index],answer);notice(p,'Deine Stimme wurde gezählt. Du kannst freiwillig weitergehen.');
  })));}
 }
 const observer=new MutationObserver(sync);observer.observe(root,{childList:true,subtree:true});sync();return ()=>observer.disconnect();
}
