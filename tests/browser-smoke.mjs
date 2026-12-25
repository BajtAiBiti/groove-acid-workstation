// Dependency-free local Chrome smoke test. Never plays audio or contacts providers.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import os from 'node:os';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MIME={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
let serverOffline=false, serverRequests=0, serverPaths=[];
const http=createServer(async(req,res)=>{
 serverRequests++;
 if(serverOffline){res.writeHead(503,{'content-type':'text/plain'});res.end('Offline QA');return;}
 try{
  const url=new URL(req.url,'http://127.0.0.1');
  if(serverPaths.length<60)serverPaths.push(url.pathname);
  const rel=decodeURIComponent(url.pathname).replace(/^\//,'')||'index.html';
  // Serve only the explicit static application file types, never hidden files or directories.
  if(!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(rel)||rel.includes('..')||
     !Object.hasOwn(MIME,path.extname(rel))||req.method!=='GET'){
   res.writeHead(404);res.end();return;
  }
  const bytes=await fs.readFile(path.join(root,rel));
  res.writeHead(200,{'content-type':MIME[path.extname(rel)],'cache-control':'no-store'});
  res.end(bytes);
 }catch{res.writeHead(404);res.end();}
});
const listen=server=>new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',()=>resolve(server.address().port)));
const port=await listen(http);
const origin='http://127.0.0.1:'+port;
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'ga-browser-'));
const chrome=process.env.CHROME_BIN||'google-chrome';
let proc,session,socket;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let errors=[];
try {
 // Use a pipe-free ephemeral devtools port; Chromium writes DevToolsActivePort.
 proc=spawn(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage',
 '--disable-background-networking','--disable-component-update','--disable-sync','--no-first-run',
 '--no-default-browser-check','--disable-extensions','--mute-audio','--remote-debugging-port=0',
 '--remote-debugging-address=127.0.0.1','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
 '--no-proxy-server','--user-data-dir='+temp,'about:blank'],{stdio:['ignore','ignore','pipe']});
 proc.stderr.on('data',bytes=>{if(errors.length<8)errors.push(bytes.toString().slice(0,300));});
 let spawnError=null;proc.on('error',e=>{spawnError=e;});
 let active;
 for(let i=0;i<80;i++){
  if(spawnError||proc.exitCode!==null)throw new Error('Chrome failed to start: '+(spawnError?.message||proc.exitCode));
  try{active=(await fs.readFile(path.join(temp,'DevToolsActivePort'),'utf8')).trim().split('\n');if(active.length>=2)break;}catch{}
  await sleep(100);
 }
 assert(active&&/^\d+$/.test(active[0]),'Chrome DevTools port absent');
 const targetList=await (await fetch('http://127.0.0.1:'+active[0]+'/json/list')).json();
 const target=targetList.find(t=>t.type==='page');
 assert(target?.webSocketDebuggerUrl,'No browser page target');
 socket=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
 let next=0,pending=new Map(),exceptions=[],blocked=[];
 function send(method,params={}){
  return new Promise((resolve,reject)=>{
   const id=++next;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},8000);
   pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));
  });
 }
 socket.addEventListener('message',async event=>{
  const msg=JSON.parse(event.data);
  if(msg.id&&pending.has(msg.id)){
   const p=pending.get(msg.id);pending.delete(msg.id);clearTimeout(p.timer);
   if(msg.error)p.reject(Error(msg.error.message||'CDP error'));else p.resolve(msg.result);
  }
  if(msg.method==='Runtime.exceptionThrown')exceptions.push(msg.params.exceptionDetails.text+' '+(msg.params.exceptionDetails.exception?.description||''));
  if(msg.method==='Fetch.requestPaused'){
   const req=msg.params.request;
   try{
    if(new URL(req.url).origin===origin)await send('Fetch.continueRequest',{requestId:msg.params.requestId});
    else{blocked.push(new URL(req.url).origin);await send('Fetch.failRequest',{requestId:msg.params.requestId,errorReason:'BlockedByClient'});}
   }catch{}
  }
 });
 async function evalJs(expression){
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error('Page script error: '+r.exceptionDetails.text+' '+(r.exceptionDetails.exception?.description||''));
  return r.result.value;
 }
 async function waitFor(expression,why,ms=12000){
  const start=Date.now();while(Date.now()-start<ms){if(await evalJs(expression))return;await sleep(100);}
  throw Error('Timed out: '+why);
 }
 async function click(selector,fraction=.5){
  const q=JSON.stringify(selector);
  await waitFor(`!!document.querySelector(${q})`,'missing '+selector);
  await evalJs(`(()=>{const e=document.querySelector(${q});if(e&&!e.disabled&&e.getClientRects().length)e.scrollIntoView({block:'center',inline:'center',behavior:'instant'});})()`);
  await sleep(75);
  const point=await evalJs(`(()=>{const e=document.querySelector(${q});if(!e||e.disabled||!e.getClientRects().length)return null;const r=e.getBoundingClientRect(),x=r.x+r.width*${fraction},y=r.y+r.height/2,hit=document.elementFromPoint(x,y),header=document.getElementById('workstation-console'),hr=header?.getBoundingClientRect();return {x,y,hit:hit===e||e.contains(hit),target:hit?.tagName+' '+hit?.id+' '+String(hit?.className),header:hr&&{top:hr.top,bottom:hr.bottom,height:hr.height,position:getComputedStyle(header).position},scrollPadding:getComputedStyle(document.documentElement).scrollPaddingTop};})()`);
  assert(point,'not visible/enabled: '+selector);
  assert(point.hit,'native click target occluded: '+selector+' '+JSON.stringify(point));
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:point.x,y:point.y});
  await send('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',buttons:1,clickCount:1});
  await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',buttons:0,clickCount:1});
  return point;
 }
 async function dims(width,height,mobile){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
 }
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 await send('Fetch.enable',{patterns:[{urlPattern:'http://*',requestStage:'Request'},{urlPattern:'https://*',requestStage:'Request'}]});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:`
 window.__gaAudioAttempts=0;
 const noAudio=function(){window.__gaAudioAttempts++;throw new Error('Audio prohibited in QA');};
 window.AudioContext=window.webkitAudioContext=noAudio;
 window.OfflineAudioContext=window.webkitOfflineAudioContext=noAudio;
 window.Audio=noAudio;
 HTMLMediaElement.prototype.play=noAudio;
 `});
 await dims(1440,900,false);
 const nav=await send('Page.navigate',{url:origin+'/index.html'});
 if(nav.errorText)throw Error('Local navigation failed: '+nav.errorText);
 try { await waitFor("document.readyState==='complete' && document.querySelectorAll('#drumLanes .step').length>0 && !!document.querySelector('#mobile-live-open') && !!document.querySelector('#learn-mode .ga-learn-panel') && !!document.querySelector('#v4-bank-nav')",'all modules ready');
 } catch(error) {
   const state=await evalJs("({ready:document.readyState,title:document.title,drumSteps:document.querySelectorAll('#drumLanes .step').length,mobile:!!document.querySelector('#mobile-live-open'),learn:!!document.querySelector('#learn-mode .ga-learn-panel'),scripts:document.scripts.length,audioAttempts:window.__gaAudioAttempts})");
   console.log('Startup diagnosis:',JSON.stringify({state,serverRequests,serverPaths,exceptions:exceptions.slice(0,8),blocked:blocked.slice(0,4)}));
   throw error;
 }
 assert.equal(await evalJs("window.GrooveV4.getView().bank==='studio'&&document.querySelector('#v4-song-workbench').classList.contains('v4-bank-hidden')"),true);
 assert.equal(await evalJs("document.querySelector('#drum-euclid-panel')?.parentElement?.id"),'tab-drums');
 assert.equal(await evalJs("document.querySelectorAll('#fx-rack > [id]').length"),4);
 await waitFor("!!document.querySelector('#v2-workspace') && document.querySelectorAll('.v2-rotary').length>=6",'V2 navigation and rotary controls');
 assert.equal(await evalJs("document.getElementById('bpm').type"),'range');
 const beforeBpm=await evalJs("document.getElementById('bpm').value");
 // Assert the painted rotary face is actually the hit target, then perform a
 // trusted CDP drag. A pointer trace distinguishes layout/hit-target issues
 // from pointer-capture or range-forwarding failures without weakening QA.
 await evalJs("(()=>{const e=document.getElementById('bpm').previousElementSibling;if(!e?.classList.contains('v2-rotary'))throw Error('BPM rotary absent');e.scrollIntoView({block:'center',inline:'center',behavior:'instant'});window.__gaRotaryTrace=[];for(const type of ['pointerdown','pointermove','gotpointercapture','lostpointercapture','pointerup','pointercancel'])window.addEventListener(type,ev=>{if(window.__gaRotaryTrace.length<20)window.__gaRotaryTrace.push({type:ev.type,tag:ev.target.tagName,cls:String(ev.target.className),pointerId:ev.pointerId,buttons:ev.buttons,button:ev.button,trusted:ev.isTrusted,x:ev.clientX,y:ev.clientY});},true);})()");
 await sleep(100);
 const knobPoint=await evalJs("(()=>{const e=document.getElementById('bpm').previousElementSibling,f=e.querySelector('.v2-rotary-face'),r=f.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);return {x,y,hit:hit?.closest('.v2-rotary')===e,target:hit?.tagName+' '+hit?.className};})()");
 assert(knobPoint.hit,'BPM rotary face is not the hit target: '+JSON.stringify(knobPoint));
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:knobPoint.x,y:knobPoint.y});
 await send('Input.dispatchMouseEvent',{type:'mousePressed',x:knobPoint.x,y:knobPoint.y,button:'left',buttons:1,clickCount:1});
 for(const offset of [10,20,30])await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:knobPoint.x,y:knobPoint.y-offset,button:'none',buttons:1});
 await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:knobPoint.x,y:knobPoint.y-30,button:'left',buttons:0,clickCount:1});
 const afterBpm=await evalJs("document.getElementById('bpm').value");
 assert.notEqual(afterBpm,beforeBpm,'rotary drag did not update native BPM range; trace '+JSON.stringify(await evalJs('window.__gaRotaryTrace')));
 assert.equal(await evalJs("document.querySelector('#v2-live-slot #mobile-live-open')!==null"),true,'Live mode button missing');
 console.log('PASS V2 functional rotary, native range and direct Live mode entry');
 await evalJs("(()=>{window.__gaControlsTrace=[];for(const type of ['pointerdown','pointerup','click'])window.addEventListener(type,ev=>{if(window.__gaControlsTrace.length<12)window.__gaControlsTrace.push({type:ev.type,tag:ev.target.tagName,id:ev.target.id,control:!!ev.target.closest?.('#v4-controls-toggle'),trusted:ev.isTrusted,x:ev.clientX,y:ev.clientY,expanded:document.getElementById('v4-controls-toggle')?.getAttribute('aria-expanded')});},{capture:true,passive:true});})()");
 const ccClickPoint=await click('#v4-controls-toggle');
 const ccTrace=await evalJs('window.__gaControlsTrace');
 console.log('Controls trusted pointer trace',JSON.stringify({point:ccClickPoint,events:ccTrace}));
 const ccState=await evalJs("(()=>{const b=document.getElementById('v4-controls-toggle'),p=document.getElementById('v2-command-center'),h=document.getElementById('workstation-console');return {expanded:b?.getAttribute('aria-expanded'),panelClass:p?.className,panelDisplay:getComputedStyle(p).display,panelRects:p.getClientRects().length,headerClass:h?.className,view:window.GrooveV4.getView(),matches:[...p.querySelectorAll('input[aria-label=Tempo]')].map(e=>({disabled:e.disabled,rects:e.getClientRects().length,rowHidden:e.closest('.v2-cc-row')?.hidden,rowClass:e.closest('.v2-cc-row')?.className,parents:[e,e.parentElement,p,p.parentElement].map(x=>({id:x.id,cls:x.className,display:getComputedStyle(x).display}))})),bpmDisabled:document.getElementById('bpm').disabled,group:p.querySelector('.v2-cc-group[aria-pressed=true]')?.textContent};})()");
 console.log('CC after toggle',JSON.stringify(ccState));
 assert.equal(ccState.expanded,'true','Controls did not open; pointer trace '+JSON.stringify(ccTrace));
 assert.ok(ccTrace.some(e=>e.type==='click'&&e.control&&e.trusted),'No trusted Controls click event; pointer trace '+JSON.stringify(ccTrace));
 assert.equal(ccState.panelRects>0,true,'Controls drawer hidden');
 assert.equal(ccState.matches.filter(x=>x.rects&&!x.disabled).length,1,'Expected one visible native Tempo proxy');
 await waitFor("document.querySelectorAll('#v2-command-center input[data-cc-proxy]').length>30",'command centre discovers native controls');
 const ccTempo='#v2-command-center .v2-cc-row:not([hidden]) input[aria-label="Tempo"]';
 await waitFor("document.querySelector("+JSON.stringify(ccTempo)+").value===document.getElementById('bpm').value",'native tempo sync');
 const beforeProxy=await evalJs("document.getElementById('bpm').value");
 const ccFraction=await evalJs(`(()=>{const e=document.querySelector(${JSON.stringify(ccTempo)});return (Number(e.value)-Number(e.min))/(Number(e.max)-Number(e.min))>.5?.22:.78;})()`);
 await evalJs(`(()=>{window.__gaCcTrace=[];for(const type of ['pointerdown','pointerup','input','change'])window.addEventListener(type,e=>{if(window.__gaCcTrace.length<16)window.__gaCcTrace.push({type:e.type,tag:e.target.tagName,id:e.target.id,proxy:e.target.hasAttribute?.('data-cc-proxy'),trusted:e.isTrusted,value:e.target.value,x:e.clientX,y:e.clientY});},true);})()`);
 const cp=await click(ccTempo,ccFraction);
 assert.notEqual(await evalJs("document.getElementById('bpm').value"),beforeProxy,'command centre slider did not change original tempo; hit '+JSON.stringify(cp)+' trace '+JSON.stringify(await evalJs('window.__gaCcTrace')));
 assert.equal(await evalJs("document.querySelector("+JSON.stringify(ccTempo)+").value"),await evalJs("document.getElementById('bpm').value"));
 const rp=await evalJs(`(()=>{const e=document.querySelector(${JSON.stringify(ccTempo)}),r=e.getBoundingClientRect(),x=r.x+r.width*${ccFraction},y=r.y+r.height/2,hit=document.elementFromPoint(x,y);return {x,y,hit:hit===e||e.contains(hit),target:hit?.tagName+' '+hit?.id+' '+String(hit?.className)};})()`);
 assert(rp.hit,'command centre context target occluded: '+JSON.stringify(rp));
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:rp.x,y:rp.y});
 await send('Input.dispatchMouseEvent',{type:'mousePressed',x:rp.x,y:rp.y,button:'right',buttons:2,clickCount:1});
 await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:rp.x,y:rp.y,button:'right',buttons:0,clickCount:1});
 await waitFor("!document.getElementById('v2-command-menu').hidden",'command centre right click menu');
 assert.equal(await evalJs("Array.from(document.querySelectorAll('#v2-command-menu button')).some(b=>b.textContent.includes('Locate original'))"),true);
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 assert.equal(await evalJs("document.getElementById('v2-command-menu').hidden"),true);
 await click('#v2-cc-search');
 await send('Input.insertText',{text:'cutoff'});
 await waitFor("Array.from(document.querySelectorAll('#v2-command-center .v2-cc-row:not([hidden])')).some(e=>e.textContent.includes('Cutoff'))",'global search finds cutoff');
 await evalJs("(()=>{const e=document.getElementById('v2-cc-search');e.value='';e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()");
 assert.equal(await evalJs('window.__gaAudioAttempts'),0);
 console.log('PASS central slider mirrors original, right-click menu closes with Escape, search works; no audio');
 await click('#v2-cc-legend summary');
 assert.equal(await evalJs("document.getElementById('v2-cc-legend').open"),true);
 await click('#v2-cc-legend [data-legend-group="FX"]');
 assert.equal(await evalJs("Array.from(document.querySelectorAll('#v2-command-center .v2-cc-row:not([hidden])')).some(e=>e.textContent.includes('Dub delay'))"),true);
 await click('#v2-cc-legend [data-legend-group="Global"]');
 await click('#v2-cc-legend summary');
 assert.equal(await evalJs("document.getElementById('v2-cc-legend').open"),false);
 assert.equal(await evalJs('window.__gaAudioAttempts'),0);
 console.log('PASS interactive symbol legend selects existing controls, no audio');
 await click('#v4-controls-toggle');


 assert.equal(await evalJs("document.documentElement.scrollWidth<=innerWidth+2"),true,'desktop overflow');
 await click('.tabs button[data-tab="acid"]');
 assert.equal(await evalJs("!document.getElementById('tab-acid').classList.contains('hidden')"),true);
 assert.equal(await evalJs("document.querySelectorAll('#bassGrid .bass-col').length"),16);
 assert.equal(await evalJs("document.querySelectorAll('#v2-303-controls input[type=range]').length"),9);
 const oldEnv=await evalJs("window.Groove303.getSettings().envMod");
 await evalJs("(()=>{window.__gaEnvTrace=[];for(const type of ['pointerdown','pointerup','input','change'])window.addEventListener(type,e=>{if(window.__gaEnvTrace.length<16)window.__gaEnvTrace.push({type:e.type,id:e.target.id,tag:e.target.tagName,trusted:e.isTrusted,value:e.target.id==='v2-303-envMod'?e.target.value:null,x:e.clientX,y:e.clientY});},true);})()");
 const envHit=await click('#v2-303-envMod',.78);
 assert.notEqual(await evalJs("window.Groove303.getSettings().envMod"),oldEnv,'303 envelope control did not change settings; hit '+JSON.stringify(envHit)+' trace '+JSON.stringify(await evalJs('window.__gaEnvTrace')));
 assert.equal(Number(await evalJs("document.getElementById('v2-303-envMod').value")),await evalJs("window.Groove303.getSettings().envMod"),'native envelope and actual settings diverged');
 await evalJs("document.getElementById('v2-303-reset').focus()");
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32});
 assert.equal(await evalJs('window.__gaAudioAttempts'),0);
 assert.equal(await evalJs("window.Groove303.getSettings().envMod"),oldEnv);
 console.log('PASS 303 control mount, real envelope adjustment and reset; no audio');

 await click('.tabs button[data-tab="drums"]');
 assert.equal(await evalJs("!!document.querySelector('#drumVoiceEditor')"),true);
 const originalVelocity=await evalJs("document.getElementById('drumEditVel').value");
 await click('#drumEditVel');
 assert.notEqual(await evalJs("document.getElementById('drumEditVel').value"),originalVelocity,'drum step velocity did not change');
 assert.equal(await evalJs("window.GrooveDrumControls.getVelocity(0,0)!==null"),true);
 await click('#drumEditAuto');
 assert.equal(await evalJs("window.GrooveDrumControls.getVelocity(0,0)"),null);
 console.log('PASS per-step drum velocity editing and groove reset; no audio');
 await waitFor("document.querySelectorAll('.v4-sound-pick[data-v4-kind=drum]').length===5",'per-drum sound selectors');
 await click('.v4-sound-pick[data-v4-kind=drum][data-v4-index="0"]');
 assert.equal(await evalJs("document.querySelector('#v4-sound-library').open"),true);
 assert.equal(await evalJs("window.GrooveDrumLibrary.modelsForVoice(0).length>=8"),true);
 assert.equal(await evalJs("Array.from(document.querySelectorAll('#v4-sound-library button')).some(b=>b.textContent.includes('606'))"),true);
 assert.equal(await evalJs("document.querySelector('#v4-sound-library input[type=file]').files.length"),0);
 await click('#v4-sound-library header button');
 assert.equal(await evalJs('window.__gaAudioAttempts'),0);
 assert.equal(await evalJs("document.querySelectorAll('#grooveMixer .ga-mixer-channel').length"),10);
 await click('[data-v4-bank-button="mix"]');
 const masterBeforeMixer=await evalJs("document.getElementById('vol').value");
 const closedHatBefore=await evalJs("window.GrooveMixer.snapshot().channels.ch.level");
 await click('#mixKickLevel');
 assert.notEqual(await evalJs("window.GrooveMixer.snapshot().channels.kick.level"),100);
 assert.equal(await evalJs("window.GrooveMixer.snapshot().channels.ch.level"),closedHatBefore);
 assert.equal(await evalJs("document.getElementById('vol').value"),masterBeforeMixer);
 await click('#mixKickMute');
 assert.equal(await evalJs("window.GrooveMixer.snapshot().channels.kick.mute"),true);
 await click('#mixKickMute');
 assert.equal(await evalJs("window.GrooveMixer.snapshot().channels.kick.mute"),false);
 console.log('PASS individual mixer controls and isolated state; no audio');


 await click('#ga-project-open');
 assert.equal(await evalJs("document.querySelector('#ga-project-panel')?.open"),true);
 assert.equal(await evalJs("document.querySelector('#ga-project-load')?.disabled"),true);
 assert.equal(await evalJs("document.querySelector('#ga-project-file')?.files.length"),0);
 assert.equal(await evalJs('window.__gaAudioAttempts'),0);
 await click('#ga-library-open');
 assert.equal(await evalJs("document.querySelector('#ga-library-panel')?.open"),true);
 assert.equal(await evalJs("document.querySelector('#ga-library-folder')?.hasAttribute('webkitdirectory')"),true);
 assert.equal(await evalJs("document.querySelector('#ga-library-index')?.disabled"),true);
 assert.equal(await evalJs("document.querySelector('#ga-library-results')?.children.length"),0);
 assert.equal(await evalJs("document.querySelector('#ga-library-match')?.disabled"),true);
 assert.equal(await evalJs("document.querySelector('#ga-library-reference')?.files.length"),0);
 assert.equal(await evalJs("document.querySelector('#ga-db-match-source')?.disabled"),true);

 assert.equal(await evalJs('window.__gaAudioAttempts'),0);
 await click('[data-v4-bank-button="resources"]');
 // Learn panel exists; explicit navigation into an existing tab, no transport actions.
 assert.equal(await evalJs("document.querySelector('#learn-mode select')!==null"),true);
 await click('#learn-mode .ga-learn-lesson > button');
 assert.equal(await evalJs("document.getElementById('bpm').classList.contains('ga-learn-target')"),true);
 await click('#learn-mode .ga-learn-quiz button:first-of-type');
 await click('#learn-mode .ga-learn-quiz button:last-of-type');
 assert.equal(await evalJs("JSON.parse(localStorage.getItem('ga.learn.v1')).completed.includes('orientation')"),true);

 assert.equal(await evalJs("document.querySelector('#song-inspection').open"),false);
 await click('[data-v4-bank-button="song"]');
 await click('[data-v4-stage-button="inspect"]');
 assert.equal(await evalJs("document.querySelector('#song-inspection').open"),true);
 assert.equal(await evalJs("document.querySelector('#ga-inspect-analyze').disabled"),true);
 assert.equal(await evalJs("document.querySelector('#ga-inspect-authorized').checked"),false);
 assert.equal(await evalJs("document.querySelector('#ga-inspect-recording').accept.includes('.mp3')&&document.querySelector('#ga-inspect-recording').accept.includes('audio/mpeg')"),true);
 assert.equal(await evalJs("typeof window.GrooveAcidTranscription.inspectAudio"),'function');

 assert.equal(await evalJs("document.querySelector('#ga-inspect-results').hidden"),true);
 assert.equal(await evalJs("document.querySelector('#ga-inspect-chapter')?.tagName"),'SELECT');
 assert.equal(await evalJs("document.querySelector('#ga-inspect-chapter').options.length"),0);
 assert.equal(await evalJs("document.querySelector('#songReferenceChapters')?.hidden"),true);
 assert.equal(await evalJs("document.querySelector('#songReferenceChapters').children.length"),0);

 await click('[data-v4-stage-button="import"]');
 assert.equal(await evalJs("document.querySelector('#song-inspection').open"),false);
 assert.equal(await evalJs("document.querySelector('#ga-import-panel').open"),true);
 assert.equal(await evalJs("document.querySelector('#ga-import-load').disabled"),true);
 assert.equal(await evalJs("document.querySelector('#songImportedChapters')?.hidden"),true);
 assert.equal(await evalJs("window.GrooveSongImport.ownsTransport()"),false);
 assert.equal(await evalJs("window.__gaAudioAttempts"),0);
 // Header-only invalid MP3 metadata fixture; native decode is replaced by an inert
 // zero-PCM mock. No actual decoder, AudioContext, or playback is permitted.
 const onePath=path.join(temp,'one-file-metadata.mp3'),oneBytes=Buffer.alloc(417*8);
 for(let i=0;i<8;i++)oneBytes.writeUInt32BE(0xfffb9000,i*417);
 await fs.writeFile(onePath,oneBytes);
 await evalJs("(()=>{window.__gaOneDecode=0;window.__gaBlockedOffline=window.OfflineAudioContext;window.OfflineAudioContext=class{async decodeAudioData(){window.__gaOneDecode++;return {length:9216,sampleRate:44100,numberOfChannels:2,getChannelData(){return new Float32Array(9216)}}}}})()");
 await send('DOM.enable');const docNode=await send('DOM.getDocument');const oneInput=await send('DOM.querySelector',{nodeId:docNode.root.nodeId,selector:'#ga-one-file'});
 await send('DOM.setFileInputFiles',{nodeId:oneInput.nodeId,files:[onePath]});
 assert.equal(await evalJs('window.__gaOneDecode'),0);
 await click('#ga-one-auth');
 await waitFor("window.GrooveOneFile.snapshot().state==='ready'",'automatic one-file source grid');
 assert.equal(await evalJs("window.__gaOneDecode===1&&window.GrooveV4.getView().stage==='drums'&&!document.querySelector('#ga-db-editor').hidden&&!document.querySelector('#ga-one-clip-controls').hidden"),true);
 assert.equal(await evalJs("document.querySelector('#ga-one-grid').children.length>0&&document.querySelector('#ga-one-comparison').textContent.includes('Ready after')&&window.__gaAudioAttempts===0"),true);
 await click('#ga-one-clear-clips');assert.equal(await evalJs("!window.GrooveOneFile.ownsTransport()&&document.querySelector('#ga-db-editor').hidden&&window.__gaAudioAttempts===0"),true);
 await evalJs('window.OfflineAudioContext=window.__gaBlockedOffline');
 console.log('PASS one-file native picker and trusted authorization: one mock decode, automatic source grid, no audio');
 assert.equal(await evalJs('window.GrooveV4.getView().bank'),'studio');
 await click('[data-v4-bank-button="song"]');
 await click('[data-v4-stage-button="match"]');
 assert.equal(await evalJs("document.querySelector('#ga-match-panel').open"),true);
 assert.equal(await evalJs("document.querySelector('#ga-match-analyze').disabled"),true);
 assert.equal(await evalJs("document.querySelector('#ga-match-apply').disabled&&document.querySelector('#ga-match-download').disabled"),true);
 await click('[data-v4-stage-button="drums"]');
 assert.equal(await evalJs("document.querySelector('#ga-drum-blocks').open&&document.querySelector('#ga-db-build').disabled&&document.querySelector('#ga-match-panel').classList.contains('v4-stage-hidden')"),true);
 assert.equal(await evalJs("document.querySelectorAll('#v4-song-workbench>details:not(.v4-stage-hidden)').length"),1);
 assert.equal(await evalJs('window.__gaAudioAttempts'),0);
 await click('#v3-tutorial-context');
 assert.equal(await evalJs("document.querySelector('#v3-tutorial-dialog').open"),true);
 assert.equal(await evalJs("document.querySelectorAll('#v3-tutorial-dialog .v3-tutorial-nav button').length"),22);
 await click('#v3-tutorial-dialog .v3-tutorial-nav button:last-child');
 assert.match(await evalJs("document.querySelector('#v3-tutorial-dialog .v3-tutorial-content').textContent"),/No authorized inspection/);
 await click('#v3-tutorial-dialog header button');
 assert.equal(await evalJs("document.querySelector('#v3-tutorial-dialog').open"),false);
 assert.equal(await evalJs('window.__gaAudioAttempts'),0);
 console.log('PASS inspect, import and tutorial are explicit, authorization required, no audio');
 await click('#mobile-live-open');
 assert.equal(await evalJs("document.querySelector('#mobile-live-console').open"),true);
 assert.equal(await evalJs("document.querySelectorAll('#mobile-live-console .ml-scene').length"),8);
 const originalVolume=await evalJs("document.getElementById('vol').value");
 await click('#mobile-live-console input[aria-label="Master volume"]');
 assert.notEqual(await evalJs("document.getElementById('vol').value"),originalVolume,'Live volume proxy did not update Studio');
 await click('#mobile-live-console .ml-back');
 assert.equal(await evalJs("document.querySelector('#mobile-live-console').open"),false);
 assert.equal(await evalJs('window.__gaAudioAttempts'),0);
 console.log('PASS desktop controls, tab navigation, rack placement, Learn host, Live dialog; no audio');
 await dims(390,844,true);
 await click('#v3-tutorial-context');
 assert.equal(await evalJs("document.querySelector('#v3-tutorial-dialog').getBoundingClientRect().width<=innerWidth+2"),true);
 await click('#v3-tutorial-dialog header button');
 await click('[data-v4-bank-button="song"]');
 await click('[data-v4-stage-button="inspect"]');
 assert.equal(await evalJs("document.querySelector('#song-inspection').open"),true);
 assert.equal(await evalJs("document.documentElement.scrollWidth<=innerWidth+2"),true,'mobile inspector page overflow');
 await click('[data-v4-bank-button="studio"]');

 await click('#mobile-live-open');
 assert.equal(await evalJs("document.querySelector('#mobile-live-console').open"),true);
 const box=await evalJs("(()=>{const r=document.querySelector('#mobile-live-console').getBoundingClientRect();return {width:r.width,height:r.height,w:innerWidth,h:innerHeight}})()");
 assert(box.width<=box.w+2,'mobile dialog horizontal overflow');
 await click('#mobile-live-console .ml-back');
 await click('[data-v4-bank-button="studio"]');
 await click('.tabs button[data-tab="drums"]');
 const widths=await evalJs("({page:document.documentElement.scrollWidth,viewport:innerWidth,grid:document.querySelector('#drumLanes').scrollWidth,gridWidth:document.querySelector('#drumLanes').clientWidth})");
 assert(widths.page<=widths.viewport+2,'mobile page overflow: '+JSON.stringify(widths));
 assert(widths.grid>widths.gridWidth,'mobile step grid does not provide room for scrolling');
 assert.equal(await evalJs('window.__gaAudioAttempts'),0);
 console.log('PASS phone-sized Live dialog and scrollable drum grid');
 // V4.4 wide-console acceptance: exercise real bank/stage buttons at each
 // viewport. click() verifies elementFromPoint before trusted CDP input.
 // Do not touch Play, sample sources, sequencer cells or audio parameters.
 async function checkWideGeometry(label,desktop) {
  const box=await evalJs("(()=>{const a=document.querySelector('.app'),b=document.body,r=a.getBoundingClientRect(),c=getComputedStyle(b);return {viewport:innerWidth,page:document.documentElement.scrollWidth,appWidth:r.width,available:b.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight),left:r.left,right:r.right};})()");
  assert(box.page<=box.viewport+2,'horizontal page overflow '+label+': '+JSON.stringify(box));
  if(desktop) {
   assert(Math.abs(box.appWidth-box.available)<=3,'wide app does not fill available desktop width '+label+': '+JSON.stringify(box));
   assert(box.appWidth>=box.viewport-70,'desktop gutters unexpectedly wide '+label+': '+JSON.stringify(box));
  }
  assert.equal(await evalJs('window.__gaAudioAttempts'),0,'unexpected audio attempt '+label);
  return box;
 }
 for(const [w,h,mobile] of [[1440,900,false],[1920,1080,false],[2048,1152,false],[2560,1440,false],[320,740,true],[390,844,true]]) {
  await dims(w,h,mobile);await sleep(100);
  for(const bank of ['studio','mix','resources','song']) {
   await click('[data-v4-bank-button="'+bank+'"]');
   assert.equal(await evalJs('window.GrooveV4.getView().bank'),bank);
   await checkWideGeometry(w+' '+bank,!mobile);
   if(bank==='studio') {
    await click('.tabs button[data-tab="drums"]');
    if(w===2048){
     await evalJs("window.scrollTo({top:0,left:0,behavior:'instant'})");await sleep(100);
     const compact=await evalJs("(()=>{const h=document.getElementById('workstation-console'),d=document.getElementById('tab-drums'),b=document.getElementById('v4-controls-toggle'),v=document.querySelector('.machine-brand h1 small'),rect=x=>x.getBoundingClientRect();return {height:innerHeight,headerHeight:rect(h).height,drumsTop:rect(d).top,controls:rect(b).width>0,version:v.textContent,versionVisible:rect(v).width>0,drawerClosed:b.getAttribute('aria-expanded')==='false',scrollY,navTutorialParent:document.querySelector('[data-ga-tutorial-target=workstation-console]')?.parentElement?.className,ccTutorialParent:document.querySelector('[data-ga-tutorial-target=v2-command-center]')?.parentElement?.className};})()");
     console.log('V4.5 compact geometry at 2048x1152',JSON.stringify(compact));
     assert.equal(compact.scrollY,0);assert.equal(compact.version,'V4.5');assert(compact.versionVisible&&compact.controls&&compact.drawerClosed);
     assert(compact.headerHeight<compact.height*.5 && compact.drumsTop<compact.height*.62,'compact console should leave >=38% viewport for drum controls: '+JSON.stringify(compact));
     assert.equal(compact.navTutorialParent,'v2-workspace-directory');assert.equal(compact.ccTutorialParent,'v2-cc-header');
    }
    const grid=await evalJs("(()=>{const e=document.getElementById('drumVoiceEditor'),g=document.getElementById('drumLanes'),er=e.getBoundingClientRect(),gr=g.getBoundingClientRect();return {editorLeft:er.left,editorRight:er.right,editorTop:er.top,gridLeft:gr.left,gridTop:gr.top,gridWidth:gr.width,gridScroll:g.scrollWidth,gridClient:g.clientWidth};})()");
    assert(grid.gridWidth>0,'native drum grid hidden at '+w);
    if(!mobile) {
     assert(grid.editorRight<=grid.gridLeft+2&&Math.abs(grid.editorTop-grid.gridTop)<=8,'wide drum editor/grid not side-by-side '+w+': '+JSON.stringify(grid));
    } else {
     assert(grid.gridScroll>grid.gridClient,'nested mobile sequencer scroll missing '+w+': '+JSON.stringify(grid));
    }
    await checkWideGeometry(w+' Studio drums',!mobile);
   }
   if(bank==='song') {
    for(const stage of ['import','inspect','match','drums']) {
     await click('[data-v4-stage-button="'+stage+'"]');
     assert.equal(await evalJs('window.GrooveV4.getView().stage'),stage);
     await checkWideGeometry(w+' Song '+stage,!mobile);
    }
   }
  }
  console.log('PASS full-width bank/stage hit targets and no page overflow at '+w+'px; no audio');
 }
 // Restore the existing smoke test's phone-sized stopped Studio view.
 await dims(390,844,true);
 await click('[data-v4-bank-button="studio"]');
 await click('.tabs button[data-tab="drums"]');
 assert.equal(await evalJs('window.__gaAudioAttempts'),0);
 // Verify actual service-worker lifecycle and offline reload on localhost.
 await waitFor("navigator.serviceWorker.getRegistration().then(r=>Boolean(r&&r.active))",'offline install',20000);
 await send('Page.reload',{ignoreCache:false});
 await waitFor("Boolean(navigator.serviceWorker.controller)&&document.readyState==='complete'&&!!document.querySelector('#learn-mode .ga-learn-panel')",'service worker controls reload',20000);
 // Allow local SW cache handling: Fetch interception can otherwise stall service-worker requests.
 await send('Fetch.disable');
 serverOffline=true; // Explicitly refuse origin responses as well as browser network emulation.
 await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 await send('Page.reload',{ignoreCache:false});
 await waitFor("document.readyState==='complete'&&!!document.querySelector('#mobile-live-open')&&!!document.querySelector('#learn-mode .ga-learn-panel')&&!!window.GrooveAcidTranscription&&document.querySelector('#song-inspection')?.open===false",'offline reload from cache',15000);
 assert.equal(await evalJs("navigator.onLine===false"),true);
 assert.equal(await evalJs('window.__gaAudioAttempts'),0);
 console.log('PASS real offline application-shell reload; zero audio attempts');
 if(exceptions.length)throw Error('Browser errors: '+exceptions.slice(0,4).join(' | '));
 if(blocked.length)throw Error('Unexpected nonlocal request blocked: '+blocked.slice(0,4).join(' '));
 console.log('All browser smoke checks passed.');
}finally{
 try{socket?.close();}catch{}
 if(proc&&!proc.killed)proc.kill('SIGTERM');
 await new Promise(resolve=>http.close(resolve));
 await sleep(200);
 try{await fs.rm(temp,{recursive:true,force:true});}catch{}
}
