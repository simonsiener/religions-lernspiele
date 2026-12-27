// Start only during active hospitality play; explicit audio control remains available.
export function connectHospitalityMusic(root,source){
 const audio=new Audio(source);audio.loop=true;audio.preload='none';audio.volume=.28;
 let enabled=true,stage=false,activated=false,button=null,retry=false;
 function stop(){audio.pause();}
 function start(){if(!enabled||!stage||document.hidden||!activated)return;audio.play().then(()=>{retry=false;if(button)button.textContent='Musik aus'}).catch(()=>{retry=true;if(button)button.textContent='Musik starten'});}
 function sync(){
  const active=!!root.querySelector('#campCanvas');
  if(!active){if(stage){stop();audio.currentTime=0;}stage=false;button=null;return;}
  if(!stage){stage=true;start();}
  if(!root.querySelector('[data-mamre-audio]')){
   button=document.createElement('button');button.type='button';button.dataset.mamreAudio='1';button.textContent=enabled?(retry||audio.paused?'Musik starten':'Musik aus'):'Musik an';
   button.onclick=()=>{activated=true;if(audio.paused){enabled=true;start();}else{enabled=false;stop();button.textContent='Musik an';}};
   const bar=root.querySelector('.objective-actions')||root;bar.append(button);
  }
 }
 const gesture=e=>{if(e.target.closest?.('[data-mamre-audio]'))return;activated=true;if(stage&&enabled&&audio.paused)start();};
 root.addEventListener('pointerdown',gesture,{passive:true});root.addEventListener('keydown',gesture);
 const observer=new MutationObserver(sync);observer.observe(root,{childList:true,subtree:true});sync();
 const visibility=()=>{if(document.hidden)stop();else start();};document.addEventListener('visibilitychange',visibility);
 window.addEventListener('pagehide',stop);
 return ()=>{observer.disconnect();stop();root.removeEventListener('pointerdown',gesture);root.removeEventListener('keydown',gesture);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',stop);};
}
