/* Explicit local portable project JSON save / preflight / load. */
(function(root){
'use strict';const d=root.document,api=root.GroovePortableProject,$=id=>d.getElementById('ga-project-'+id);
if(!$('panel')||!api)return;
let plan=null,epoch=0;
function status(s){$('status').textContent=s;}
function reset(){++epoch;plan=null;$('load').disabled=true;$('summary').replaceChildren();$('replace-ok').checked=false;}
function line(s){const p=d.createElement('p');p.textContent=s;return p;}
$('save').addEventListener('click',e=>{if(!e.isTrusted)return;try{
 const project=api.snapshot(),blob=new Blob([JSON.stringify(project,null,2)],{type:'application/json'}),url=root.URL.createObjectURL(blob),a=d.createElement('a');a.href=url;a.download='groove-portable-project.json';d.body.appendChild(a);try{a.click();}finally{a.remove();root.setTimeout(()=>root.URL.revokeObjectURL(url),1000);}status('Saved supported project metadata only. Local audio and unsupported FX are not included.');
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
 try{const result=api.apply(plan,{confirmed:true});if(result.ok){reset();$('file').value='';status('Supported project restored. Stopped. Missing local one-shots stay silent; reselect authorized audio manually.');}else status(result.error+' '+result.warnings.join(' '));}
 catch(error){status(String(error?.message||'Load unavailable. Nothing changed.'));}
});
root.GroovePortableProjectUI=Object.freeze({open(){root.GrooveV4?.showBank?.('resources');$('panel').open=true;$('panel').scrollIntoView?.({block:'start'});}});
})(globalThis);