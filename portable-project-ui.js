/* Explicit local portable project JSON save / preflight / load. */
(function(root){
'use strict';const d=root.document,api=root.GroovePortableProject,$=id=>d.getElementById('ga-project-'+id);
if(!$('panel')||!api)return;
let plan=null,epoch=0,relinkEpoch=0,relinkPending=false;
function status(s){$('status').textContent=s;}
function reset(){++epoch;plan=null;$('load').disabled=true;$('summary').replaceChildren();$('replace-ok').checked=false;}
function line(s){const p=d.createElement('p');p.textContent=s;return p;}
$('save').addEventListener('click',e=>{if(!e.isTrusted)return;try{
 const project=api.snapshot(),blob=new Blob([JSON.stringify(project)],{type:'application/json'}),url=root.URL.createObjectURL(blob),a=d.createElement('a');a.href=url;a.download='groove-portable-project.json';d.body.appendChild(a);try{a.click();}finally{a.remove();root.setTimeout(()=>root.URL.revokeObjectURL(url),1000);}status(project.source?'Saved supported project and original-source fingerprint/edit metadata. No audio included.':api.sourceActive?.()?'Saved supported metadata only; this active source cannot be relinked automatically. No audio included.':'Saved supported project metadata only. Local audio and unsupported FX are not included.');
 }catch(error){status(String(error?.message||'Could not save project.'));}});
$('file').addEventListener('change',()=>{reset();status('Validate the selected local JSON before replacing anything.');});
$('validate').addEventListener('click',async e=>{if(!e.isTrusted)return;reset();const f=$('file').files?.[0],run=epoch;
 if(!f||!Number.isInteger(f.size)||f.size<=0||f.size>api.MAX_BYTES||typeof f.text!=='function'){status('Choose a portable JSON file up to 2 MiB.');return;}
 try{const text=await f.text();if(run!==epoch)return;plan=api.prepare(text);const s=plan.summary;
 $('summary').replaceChildren(line(s.scenesStored+' stored scenes · '+s.arrangementBlocks+' arrangement blocks · '+s.setlistEntries+' setlist entries'),...s.warnings.map(line));status('Valid metadata. Stop all transport, then confirm replacement. Nothing changed.');
 }catch(error){if(run===epoch)status(String(error?.message||'Validation failed. Nothing changed.'));}
});
$('replace-ok').addEventListener('change',()=>{$('load').disabled=!plan||!$('replace-ok').checked;});
$('load').addEventListener('click',e=>{if(!e.isTrusted||!plan||!$('replace-ok').checked)return;
 try{const result=api.apply(plan,{confirmed:true});if(result.ok){const empty=plan.summary.emptySceneReferences;reset();$('file').value='';status('Supported project restored. Stopped. Missing local one-shots stay silent; check Local audio links.'+(empty?' '+empty+' block(s) point to empty scenes. Review Song Mode before playback.':''));showRelink();}else status(result.error+' '+result.warnings.join(' '));}
 catch(error){status(String(error?.message||'Load unavailable. Nothing changed.'));}
});
function showRelink(){if(!$('relink-panel'))return;const slot=api.pendingSource?.();$('relink-panel').hidden=!slot;$('relink-file').value='';$('relink-ok').checked=false;$('relink-status').textContent=slot?'Saved original source awaits explicit reselection; no audio restored.':'';}
if($('relink-panel')){
 const cancel=()=>{++relinkEpoch;if(relinkPending)root.GrooveOneFile?.clear?.();$('relink-ok').checked=false;$('relink-status').textContent='Relink cancelled. Saved metadata retained; source remains unloaded.';};
 $('relink-file').addEventListener('change',()=>{cancel();$('relink-status').textContent='Confirm permission for the chosen exact original.';});
 $('relink-ok').addEventListener('change',()=>{if(!$('relink-ok').checked)cancel();});
 $('relink-cancel').addEventListener('click',e=>{if(e.isTrusted)cancel();});
 $('relink-discard').addEventListener('click',e=>{if(e.isTrusted){cancel();api.clearPendingSource?.(api.pendingSource?.());showRelink();}});
 $('relink').addEventListener('click',async e=>{
  if(!e.isTrusted||relinkPending||!$('relink-ok').checked)return;
  const slot=api.pendingSource?.(),file=$('relink-file').files?.[0];if(!slot||!file||!api.canUse()){ $('relink-status').textContent='Choose the original file and stop other operations first.';return;}
  if(typeof root.GrooveOneFile?.relink!=='function')return;
  const run=++relinkEpoch;relinkPending=true;$('relink-status').textContent='Checking exact bytes and fresh source observations locally…';
  try{const ok=await root.GrooveOneFile.relink(file,slot,{authorized:true});if(run!==relinkEpoch)return;if(ok&&api.pendingSource?.()===slot&&$('relink-ok').checked){api.clearPendingSource(slot);showRelink();status('Exact original source and validated edits restored. Playback stopped.');}else $('relink-status').textContent='Relink cancelled or unavailable.';}
  catch(error){if(run===relinkEpoch)$('relink-status').textContent=String(error?.message||'Original source relink failed.');}
  finally{relinkPending=false;}
 });
 showRelink();
}
// Checkpoints use the same validated format and confirmation gate as file imports.
const slot=d.getElementById('v5-slot');
if(slot){
 const key=()=>'ga-v5-checkpoint-'+slot.value;
 const info=d.getElementById('v5-slot-info');
 function refreshSlot(){
  try{
   const data=root.localStorage.getItem(key());
   info.textContent=data?'Slot '+slot.value+' · '+new Date(JSON.parse(data).time).toLocaleString():'Slot '+slot.value+' · empty';
  }catch{info.textContent='Browser storage unavailable. Use portable JSON.';}
 }
 slot.onchange=()=>{reset();refreshSlot();};
 d.getElementById('v5-store').onclick=e=>{
  if(!e.isTrusted)return;
  try{
   const value=api.snapshot(),k=key();
   if(root.localStorage.getItem(k)!==null&&!root.confirm('Replace the saved checkpoint in slot '+slot.value+'?'))return;
   root.localStorage.setItem(k,JSON.stringify({time:Date.now(),value}));
   reset();refreshSlot();status(value.source?'Checkpoint saved with private fingerprint and edit metadata. Reselect the exact original on restore.':'Checkpoint saved without source audio or original fingerprint.');
  }catch(err){status(err.message||'Cannot save here. Download JSON instead.');}
 };
 d.getElementById('v5-preview').onclick=e=>{
  if(!e.isTrusted)return;
  reset();$('file').value='';
  try{
   const data=root.localStorage.getItem(key());
   if(!data){status('This checkpoint slot is empty.');return;}
   plan=api.prepare(JSON.stringify(JSON.parse(data).value));
   const s=plan.summary;
   $('summary').replaceChildren(line('Slot '+slot.value+' · '+s.scenesStored+' scenes · '+s.arrangementBlocks+' blocks · '+s.setlistEntries+' setlist entries'),...s.warnings.map(line));
   status('Checkpoint verified. Confirm replacement below to restore it.');
  }catch{status('Checkpoint unavailable or invalid. Nothing changed.');}
 };
 refreshSlot();
}
root.GroovePortableProjectUI=Object.freeze({open(){root.GrooveV4?.showBank?.('resources');$('panel').open=true;$('panel').scrollIntoView?.({block:'start'});}});
})(globalThis);