// Only use after a service URL has been verified. This leaves the encrypted body unchanged.
// node install-hook.mjs path/to/mamre.html https://verified-worker.example
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
export function patchWrapper(wrapper,apiBase){
 const u=new URL(apiBase);if(u.protocol!=='https:')throw Error('Use an approved HTTPS classroom endpoint.');
 const needle="document.open();document.write(html);document.close();";
 if(wrapper.split(needle).length!==2||!wrapper.includes("crypto.subtle.decrypt"))throw Error('Unknown protected wrapper; no change made.');
 const module='<script type="module">import {connectMamre} from "./cloudflare-classroom/game-connect.mjs";import {connectHospitalityMusic} from "./cloudflare-classroom/music-player.mjs";import {music} from "./cloudflare-classroom/music-data.mjs";const screen=document.getElementById("screen");connectHospitalityMusic(screen,music);connectMamre({apiBase:'+JSON.stringify(u.origin)+',root:screen,getStudio:()=>studio,getStation:()=>bridgeIndex,getSelection:()=>bridgeAnswers.get(bridgeIndex)});<'+'/script>';
 const encoded=JSON.stringify(module).replace(/</g,'\\u003c');
 const replacement="document.open();document.write(html.replace(/<\\/body\\s*>/i,"+encoded+"+'<\\/body>'));document.close();";
 return wrapper.replace(needle,replacement);
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]&&process.argv[2]){const path=process.argv[2],original=await readFile(path,'utf8');const patched=patchWrapper(original,process.argv[3]);await writeFile(path,patched);}
