/* Reference Match UI: authorized local observation comparison, no audio output. */
(function(root){
'use strict';
const d=root.document,api=root.GrooveAcidTranscription,core=root.GrooveReferenceMatch;
const $=id=>d.getElementById('ga-match-'+id),panel=$('panel');
if(!panel)return;
let inspected=null,result=null,project=null,suggestion=null,expected=null,undo=null,pending=false,controller=null,epoch=0;
const status=s=>{$('status').textContent=s;};
const own=(tag,text)=>{const n=d.createElement(tag);n.textContent=text;return n;};
const bind=(id,event,fn)=>$(id).addEventListener(event,fn);
const trusted=(id,fn)=>bind(id,'click',e=>{if(e.isTrusted&&!$(id).disabled)fn(e);});
const format=file=>String(file?.name||'').toLowerCase().match(/\.(wav|mp3)$/)?.[1]||null;
const issued=r=>api?.isIssuedReport?.(r)===true;
const useCurrent=()=>$('reuse').checked;
const permissions=()=>$('reference-ok').checked&&$('comparison-ok').checked;
const ready=()=>!!api&&!!core&&permissions()&&!pending&&!!format($('comparison').files?.[0])&&(useCurrent()?issued(inspected):!!format($('reference').files?.[0]));
const snapshot=()=>root.GrooveMixer?.snapshot?.();
const fingerprint=s=>JSON.stringify(s);
const stopped=()=>{const imp=root.GrooveSongImport;return d.getElementById('playBtn')?.dataset.playing==='false'&&root.GrooveImportBridge?.canLoad?.()===true&&(!imp?.ownsTransport?.()||imp.snapshot?.()?.state==='ready');};
const applyAllowed=()=>!!result&&permissions()&&result.sameMaterial===true&&$('current').checked&&suggestion?.status==='candidate'&&!!expected&&!pending;
function sync(){
 $('reuse').disabled=!issued(inspected);$('reference').disabled=useCurrent();
 $('analyze').disabled=!ready();$('cancel').disabled=!controller;
 $('download').disabled=!project||!permissions()||pending;
 $('prepare').disabled=!result||result.sameMaterial!==true||!permissions()||!$('current').checked||pending;
 $('apply').disabled=!applyAllowed();$('undo').disabled=!undo||pending;
}
function clearResult(){result=null;project=null;suggestion=null;expected=null;$('results').hidden=true;$('metrics').replaceChildren();$('chapters').replaceChildren();$('progress').value=0;$('suggestion').textContent='No suggestion available.';sync();}
function invalidate(message){++epoch;controller?.abort();controller=null;clearResult();status(message);}
function setInspection(r){
 const valid=issued(r);if(useCurrent()&&inspected!==r)invalidate('Current Inspect reference changed. Confirm permission again.');
 const reused=useCurrent();inspected=valid?r:null;if(reused){$('reference-ok').checked=false;$('same').checked=false;$('current').checked=false;if(!valid)$('reuse').checked=false;}sync();return valid;
}
function clearInspection(){if(useCurrent()){invalidate('Inspect permission cleared; comparison discarded.');$('reuse').checked=false;$('reference-ok').checked=false;$('same').checked=false;$('current').checked=false;}inspected=null;sync();}
function openWithInspection(){if(!issued(inspected))return false;invalidate('Confirm permission to compare the current Inspect report.');root.GrooveV4?.showSong('match');panel.open=true;$('reuse').checked=true;$('reference-ok').checked=false;$('same').checked=false;$('current').checked=false;sync();panel.scrollIntoView?.({block:'start'});return true;}
d.getElementById('ga-match-entry')?.addEventListener('click',()=>{root.GrooveV4?.showSong('match');panel.open=true;});
root.GrooveReferenceMatchUI=Object.freeze({setInspection,clearInspection,openWithInspection});
function checkFile(file){const f=format(file);if(!f)throw Error('Choose a local WAV or MP3.');const max=f==='mp3'?api.LIMITS.mp3Bytes:api.LIMITS.bytes;if(!Number.isFinite(file.size)||file.size<=0||file.size>max)throw Error('Selected file exceeds its supported size limit.');return f;}
async function inspectFile(file,f,signal,base,span,run){const data=await file.arrayBuffer();if(signal.aborted||run!==epoch)throw Error('Cancelled.');return api.inspectAudio(data,{format:f,authorized:true,signal,onProgress:p=>{if(run===epoch&&!signal.aborted)$('progress').value=base+span*p;}});}
function num(v,unit=''){return Number.isFinite(v)?v.toFixed(2)+unit:'unknown';}
function measure(r){
 const lines=['Reference '+num(r.reference?.duration,' s')+'; comparison '+num(r.comparison?.duration,' s'),'Coverage: overlap '+num(r.coverage?.overlapSeconds,' s')+', reference uncovered '+num(r.coverage?.referenceUncoveredSeconds,' s')+', comparison uncovered '+num(r.coverage?.comparisonUncoveredSeconds,' s'),'Paired windows '+num(r.coverage?.paired)+'; non-silent '+num(r.coverage?.nonSilent)+'; unknown '+num(r.coverage?.unknown),'Alignment: '+(r.alignment?.status||'unknown')+'; offset '+num(r.alignment?.offsetSeconds,' s')+(r.alignment?.reason?' · '+r.alignment.reason:''),'Level difference (reference minus comparison): '+num(r.level?.deltaDb,' dB')+' ('+(r.level?.status||'unknown')+')','Relative band differences (reference minus comparison): low '+num(r.bands?.lowDb,' dB')+', mid '+num(r.bands?.midDb,' dB')+', high '+num(r.bands?.highDb,' dB')+' ('+(r.bands?.status||'unknown')+')'];
 if(Number.isFinite(r.score))lines.push('Measured score: '+num(r.score));else lines.push('No verified overall similarity score.');
 for(const k of ['percussion','bass','chord']){const c=r.labels?.[k];lines.push(k+' candidate agreement: '+(c?num(c.agree)+' agreed, '+num(c.disagree)+' different, '+num(c.unknown)+' unknown':'unknown'));}
 lines.push(r.warning||'Candidate agreement is not transcription accuracy.');
 $('metrics').replaceChildren(...lines.map(s=>own('p',s)));const nodes=[];for(const [i,c] of (r.chapters||[]).entries()){const e=own('details','');e.appendChild(own('summary','Comparison chapter '+(i+1)));e.appendChild(own('p','Reference '+num(c.start,' s')+'–'+num(c.end,' s')+'; paired comparison '+num(c.comparisonStart,' s')+'–'+num(c.comparisonEnd,' s')+'. Level delta '+num(c.level?.deltaDb,' dB')+'; low '+num(c.bands?.lowDb,' dB')+', mid '+num(c.bands?.midDb,' dB')+', high '+num(c.bands?.highDb,' dB')+'. Unknown windows '+num(c.coverage?.unknown)+'.'));nodes.push(e);}$('chapters').replaceChildren(...nodes);$('results').hidden=false;
}
async function analyze(){
 if(!ready())return;const refFile=$('reference').files?.[0],cmpFile=$('comparison').files[0],reuse=useCurrent(),ref=inspected,same=$('same').checked;
 let rf,cf;try{if(!reuse)rf=checkFile(refFile);cf=checkFile(cmpFile);}catch(e){status(e.message);return;}
 invalidate('Starting local comparison…');const run=epoch,ctl=new AbortController();controller=ctl;pending=true;sync();
 try{status(reuse?'Using authorized Inspect report…':'Inspecting reference recording…');const a=reuse?ref:await inspectFile(refFile,rf,ctl.signal,0,.5,run);if(run!==epoch||ctl.signal.aborted||!permissions())return;
 $('progress').value=.5;status('Inspecting comparison recording…');const b=await inspectFile(cmpFile,cf,ctl.signal,.5,.5,run);if(run!==epoch||ctl.signal.aborted||!permissions()||(reuse&&ref!==inspected))return;
 result=core.compare(a,b,{authorized:true,sameMaterial:same});project=core.exportProject(result);measure(result);$('progress').value=1;status('Comparison complete. JSON prepared in memory; no correction applied.');
 }catch(e){if(run===epoch){clearResult();status(String(e?.message||'Comparison failed.'));}}finally{pending=false;if(run===epoch){controller=null;prepare();}else sync();}
}
function prepare(){
 suggestion=null;expected=null;if(result?.sameMaterial===true&&permissions()&&$('current').checked&&!pending){const before=snapshot();if(before){try{const s=core.corrections(result,before);if(s?.status==='candidate'){suggestion=s;expected=before;}$('suggestion').textContent=(s?.reason||s?.status||'Unknown')+(s?.status==='candidate'?' Proposed absolute master values: '+JSON.stringify(s.master):'');}catch(e){$('suggestion').textContent=String(e?.message||'No correction available.');}}}else $('suggestion').textContent='Measurement only. Confirm same material and current mixer provenance to prepare corrections.';sync();
}
const params={volume:['vol',100],low:['eqLowGain',1],high:['eqHighGain',1]};
function validatePatch(master,before){
 if(!master||!before?.master)return null;const out={};for(const [k,v] of Object.entries(master)){if(!Object.hasOwn(params,k)||!Number.isFinite(v))return null;const [id,mul]=params[k],el=d.getElementById(id),from=before.master[k];if(!el||el.disabled||!Number.isFinite(from)||Math.abs(Number(el.value)/mul-from)>1e-6)return null;const min=Number(el.min),max=Number(el.max),step=Number(el.step||1);if(!Number.isFinite(min)||!Number.isFinite(max)||!(step>0)||v*mul<min||v*mul>max)return null;const grid=(v*mul-min)/step;const q=k==='volume'||v>=from?Math.floor(grid+1e-8):Math.ceil(grid-1e-8);const next=Number((min+q*step).toFixed(6))/mul;if(k==='volume'?(from===0?next!==0:next<=0||Math.abs(20*Math.log10(next/from))>3.00001):Math.abs(next-from)>2.00001)return null;out[k]=next;}return Object.keys(out).length?out:null;
}
function writePatch(patch){for(const [k,v] of Object.entries(patch)){const [id,mul]=params[k],el=d.getElementById(id);el.value=String(v*mul);el.dispatchEvent(new Event('input',{bubbles:true}));}}
function apply(){
 if(!applyAllowed()||!stopped()){status('Stop playback, recording or loading; then apply explicitly.');return;}
 const now=snapshot();if(!now||fingerprint(now)!==fingerprint(expected)){status('Mixer changed. Refresh suggestion before applying.');return;}
 const patch=validatePatch(suggestion.master,now);if(!patch){status('Suggestion does not fit the current native controls. Nothing changed.');return;}
 const previous=Object.fromEntries(Object.keys(patch).map(k=>[k,now.master[k]]));let after;try{writePatch(patch);after=snapshot();if(!after||Object.entries(patch).some(([k,v])=>!Number.isFinite(after.master[k])||Math.abs(after.master[k]-v)>1e-6))throw Error('Control synchronization failed');}
 catch{try{writePatch(previous);}catch{}status('Correction failed; check the current master values.');return;}
 undo={previous,after};suggestion=null;expected=null;$('suggestion').textContent='Bounded master correction applied. Re-render manually and compare again to evaluate.';status('Only selected master parameters changed.');sync();
}
function undoLast(){if(!undo||!stopped()||fingerprint(snapshot())!==fingerprint(undo.after)){status('Undo blocked: mixer changed or transport is active.');return;}writePatch(undo.previous);const now=snapshot();if(Object.entries(undo.previous).every(([k,v])=>Math.abs(now?.master?.[k]-v)<1e-6)){undo=null;status('Previous master settings restored.');}else status('Could not verify restoration.');sync();}
function download(){if(!project||!permissions()||pending)return;const blob=new Blob([JSON.stringify(project,null,2)],{type:'application/json'}),url=root.URL.createObjectURL(blob),link=d.createElement('a');link.href=url;link.download='groove-reference-comparison.json';d.body.appendChild(link);try{link.click();}finally{link.remove();root.setTimeout(()=>root.URL.revokeObjectURL(url),1000);}}
for(const id of ['reference','comparison'])bind(id,'change',()=>{$(id+'-ok').checked=false;$('same').checked=false;$('current').checked=false;invalidate('File changed; confirm permission again.');});
bind('reuse','change',()=>{$('reference-ok').checked=false;$('same').checked=false;$('current').checked=false;invalidate('Reference source changed; confirm permission again.');});
for(const id of ['reference-ok','comparison-ok'])bind(id,'change',()=>{if(!permissions()){$('same').checked=false;$('current').checked=false;}invalidate('Selection or permission changed. Compare again.');});bind('same','change',()=>invalidate('Same-material status changed. Compare again.'));
bind('current','change',prepare);
trusted('analyze',analyze);trusted('cancel',()=>invalidate('Cancelled; waiting for any pending decode to finish.'));
trusted('reset',()=>{invalidate('Comparison cleared.');$('reference').value='';$('comparison').value='';for(const id of ['reuse','reference-ok','comparison-ok','same','current'])$(id).checked=false;sync();});
trusted('download',download);trusted('prepare',prepare);trusted('apply',apply);trusted('undo',undoLast);
root.addEventListener('pagehide',()=>{invalidate('Comparison cleared.');inspected=null;undo=null;$('reference').value='';$('comparison').value='';for(const id of ['reuse','reference-ok','comparison-ok','same','current'])$(id).checked=false;sync();});
sync();
})(globalThis);
