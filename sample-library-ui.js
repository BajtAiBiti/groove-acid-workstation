/* Browser File picker inventory UI. No upload, audio read, or playback until explicit local decoder assignment. */
(function(root){
'use strict';
const d=root.document,api=root.GrooveSampleInventory,$=id=>d.getElementById('ga-library-'+id),panel=$('panel');
if(!panel||!api)return;
const device=kind=>kind==='drum'?root.GrooveDrumLibrary:root.GroovePolySamples;
const canLoad=()=>root.GrooveImportBridge?.canLoad?.()===true&&!root.GrooveSongImport?.ownsTransport?.()&& !root.GrooveOneFile?.ownsTransport?.();
const element=(tag,text='')=>{const n=d.createElement(tag);n.textContent=text;return n;};
let selected=null,page=0,lastState;
const status=message=>{$('status').textContent=message;};
const core=api.createSession({canLoad,load:(kind,index,file,options)=>device(kind).loadOneShot(index,file,options),
  clear:(kind,index)=>device(kind)?.clearOneShot?.(index),identity:(kind,index)=>device(kind)?.localSourceIdentity?.(index),
  onChange:s=>{lastState=s;render();}});
function sync(){
 const s=lastState||core.state(),p=!!$('authorized').checked;
 $('index').disabled=!p||!selected?.files?.length||s.pending;
 $('clear').disabled=!s.authorized&&!selected&&!s.pending;
 $('export').disabled=!s.authorized;
 for(const id of ['query','category','eligible','lane'])$(id).disabled=!s.authorized;
}
function render(){
 const s=lastState||core.state();sync();
 $('summary').textContent=s.authorized?s.total+' selected files · '+s.audio+' WAV/MP3 · '+s.eligible+' metadata-eligible for one-shot · '+s.unsupportedFst+' FL-only FST skipped.':'No authorized local library indexed.';
 $('results').replaceChildren();$('previous').disabled=$('next').disabled=true;$('page').textContent='';
 if(!s.authorized)return;
 const list=core.search({query:$('query').value,category:$('category').value,page,eligibleOnly:$('eligible').checked});page=list.page;
 $('page').textContent='Page '+(list.page+1)+' / '+list.pages+' · '+list.total+' matching files';
 $('previous').disabled=page===0;$('next').disabled=page>=list.pages-1;
 for(const row of list.items){
  const card=element('article');card.className='ga-library-row';
  card.appendChild(element('strong',row.name));
  const size=(row.size/1024).toFixed(0)+' KiB';
  card.appendChild(element('p',row.type.toUpperCase()+' · '+size+' · filename guess: '+row.category+(row.vocalLabel?' · Vocal-labelled, not assignable':row.eligible?' · Duration checked on load':' · Not eligible for one-shot')));
  const b=element('button','Load to selected lane');b.type='button';b.disabled=!row.eligible||s.pending;
  b.addEventListener('click',async e=>{
   if(!e.isTrusted||b.disabled||!$('authorized').checked||!core.state().authorized)return;
   const [kind,index]=String($('lane').value).split(':');
   status('Loading selected local one-shot… No playback will start.');
   try{const ok=await core.assign(row.id,kind,Number(index),true);if(core.state().authorized)status(ok?'Loaded original source into selected lane. Press Studio Play yourself to use it.':'Load was cancelled or not applied.');}
   catch(error){if(core.state().authorized)status(String(error?.message||'Local load failed.'));}
  });card.appendChild(b);$('results').appendChild(card);
 }
}
function choose(input,other){
 core.revoke();other.value='';selected=input;page=0;$('authorized').checked=false;
 status(input.files?.length?'Confirm authorization to index this selection.':'No files selected.');render();
}
function reset(reason='Local library and its unchanged assigned source buffers cleared.'){
 core.revoke();$('folder').value='';$('files').value='';selected=null;$('authorized').checked=false;$('query').value='';$('category').value='all';$('eligible').checked=false;page=0;status(reason);render();
}
$('folder').addEventListener('change',()=>choose($('folder'),$('files')));
$('files').addEventListener('change',()=>choose($('files'),$('folder')));
$('authorized').addEventListener('change',()=>{if(!$('authorized').checked){reset('Authorization cleared; pickers, library source references and matching lane buffers cleared.');return;}render();});
$('index').addEventListener('click',e=>{
 if(!e.isTrusted||$('index').disabled)return;
 try{core.index(selected.files,{authorized:$('authorized').checked});page=0;status('Metadata indexed. No sample audio was opened. Search or choose a lane and load one file.');render();}
 catch(error){status(String(error?.message||'Unable to index selection.'));}
});
$('clear').addEventListener('click',e=>{if(e.isTrusted)reset();});
for(const id of ['query','category','eligible'])$(id).addEventListener(id==='query'?'input':'change',()=>{page=0;render();});
$('previous').addEventListener('click',e=>{if(e.isTrusted&&page>0){page--;render();}});
$('next').addEventListener('click',e=>{if(e.isTrusted){page++;render();}});
$('export').addEventListener('click',e=>{
 if(!e.isTrusted||!core.state().authorized)return;
 try{const json=JSON.stringify(core.exportCounts(),null,2),url=root.URL.createObjectURL(new Blob([json],{type:'application/json'})),a=d.createElement('a');a.href=url;a.download='groove-sample-library-counts.json';d.body.appendChild(a);try{a.click();}finally{a.remove();root.setTimeout(()=>root.URL.revokeObjectURL(url),1000);}status('Downloaded aggregate counts only. No names or paths included.');}
 catch(error){status(String(error?.message||'Export failed.'));}
});
for(const cat of api.CATEGORIES){const option=element('option',cat);option.value=cat;$('category').appendChild(option);}
root.GrooveSampleInventoryUI=Object.freeze({open(kind,index){if(kind==='drum'&&index>=0&&index<5||kind==='poly'&&index>=0&&index<3)$('lane').value=kind+':'+index;root.GrooveV4?.showBank?.('resources');panel.open=true;panel.scrollIntoView?.({block:'start'});return true;}});
root.addEventListener('pagehide',()=>core.revoke());
render();
})(globalThis);