/* Browser File picker inventory UI. No upload, audio read, or playback until explicit local decoder assignment. */
(function(root){
'use strict';
const d=root.document,api=root.GrooveSampleInventory,$=id=>d.getElementById('ga-library-'+id),panel=$('panel');
if(!panel||!api)return;
const device=kind=>kind==='drum'?root.GrooveDrumLibrary:root.GroovePolySamples;
const canLoad=()=>root.GrooveImportBridge?.canLoad?.()===true&&!root.GrooveSongImport?.ownsTransport?.()&& !root.GrooveOneFile?.ownsTransport?.();
const element=(tag,text='')=>{const n=d.createElement(tag);n.textContent=text;return n;};
const canMatch=()=>root.GrooveImportBridge?.canLoad?.()===true&&!root.GrooveSongImport?.manualOwnsTransport?.()&&(!root.GrooveOneFile?.ownsTransport?.()||root.GrooveOneFile?.snapshot?.().state==='ready');
let selected=null,page=0,lastState,matchOutput=null,matchEpoch=0,oneFileReference=null;
const status=message=>{$('status').textContent=message;};
const core=api.createSession({canLoad,canMatch,load:(kind,index,file,options)=>device(kind).loadOneShot(index,file,options),
  clear:(kind,index)=>device(kind)?.clearOneShot?.(index),identity:(kind,index)=>device(kind)?.localSourceIdentity?.(index),
  describe:(bytes,options)=>root.GrooveAcidTranscription.inspectSampleDescriptor(bytes,options),rank:(a,b,options)=>root.GrooveSourceSampleMatch.rank(a,b,options),validateDescriptor:d=>root.GrooveAcidTranscription?.isIssuedSampleDescriptor?.(d)===true,
  onChange:s=>{lastState=s;render();}});
function shortlist(){if(!core.state().authorized)return [];return core.search({query:$('query').value,category:$('category').value,page,eligibleOnly:$('eligible').checked}).items.filter(x=>x.eligible).slice(0,8);}
function syncMatcher(){
 const s=lastState||core.state(),list=shortlist(),ref=$('reference').files?.[0];
 $('match-shortlist').textContent=list.length+' eligible candidates from this page (first up to 8, in displayed order).';
 $('match').disabled=!s.authorized||s.pending||!$('reference-ok').checked||(!oneFileReference&&(!ref||ref.size>2*1024*1024))||!list.length;
 $('reference-kind').disabled=!!oneFileReference;
 $('reference-origin').textContent=oneFileReference?'Using the authorized selected original one-file source interval (descriptor only).':'Choose a separate short reference clip or use Match selected source clip in the one-file grid.';
 $('match-cancel').disabled=!s.matching;
 $('match-results').replaceChildren();if(!matchOutput||!s.authorized||!$('reference-ok').checked)return;
 const fmt=x=>typeof x==='number'&&Number.isFinite(x)?x.toFixed(2):'unknown';
 const r=matchOutput.reference;
 $('match-results').appendChild(element('p','Reference: '+fmt(r.duration)+' s · RMS '+fmt(r.rms)+' · centroid '+fmt(r.centroidHz)+' Hz · '+r.status+'.'));
 if(matchOutput.ranking)$('match-results').appendChild(element('p',matchOutput.ranking.warning));
 if(!canLoad())$('match-results').appendChild(element('p','Original source transport is still active. Save any source marker JSON you want to keep. A measured candidate can be loaded in Studio only after explicit confirmation to clear the original source grid; this also clears the comparison.'));
 if(oneFileReference){const back=element('button','Return to source grid / export draft');back.type='button';back.addEventListener('click',e=>{if(e.isTrusted){root.GrooveV4?.showSong?.('drums');d.getElementById('ga-db-export')?.scrollIntoView?.({block:'center'});}});$('match-results').appendChild(back);}

 for(const row of matchOutput.results){const card=element('article');card.className='ga-library-row';card.appendChild(element('strong',row.name));
  card.appendChild(element('p',row.status==='measured'?'Measured distance '+fmt(row.distance)+'/100 (lower is closer) · spectral difference '+fmt(row.bandDifference)+' · coarse time-energy difference '+fmt(row.temporalDifference)+' · duration ratio '+fmt(row.durationRatio)+' · RMS delta '+fmt(row.rmsDeltaDb)+' dB':row.reason));
  const renderedOutput=matchOutput,renderedReference=oneFileReference;
  const transition=!!renderedReference&&root.GrooveOneFile?.ownsDescriptor?.(renderedReference)&&root.GrooveOneFile?.snapshot?.().state==='ready'&&canMatch();
  const b=element('button',transition?'Clear source grid & load this one-shot in Studio':'Load this measured candidate to selected lane');b.type='button';b.disabled=s.pending||row.status!=='measured'||(!canLoad()&&!transition);
  b.addEventListener('click',e=>{
   if(!e.isTrusted||b.disabled)return;
   const valid=()=>core.state().authorized&&!core.state().pending&&$('authorized').checked&&$('reference-ok').checked&&matchOutput===renderedOutput&&matchOutput?.results?.includes(row)===true&&row.status==='measured';
   const canTransition=()=>valid()&&!!renderedReference&&oneFileReference===renderedReference&&root.GrooveOneFile?.ownsDescriptor?.(renderedReference)===true&&root.GrooveOneFile?.snapshot?.().state==='ready'&&canMatch();
   if(!valid()){status('Comparison or permission changed. Compare again.');return;}
   if(transition){
    if(!canTransition()){status('Source transport changed. Stop source playback before clearing or assigning.');return;}
    if(!root.confirm?.('This clears the current original-source grid and its unsaved marker edits. Load the selected authorized library one-shot into the selected Studio lane?'))return;
    if(!canTransition()){status('Source transport or permission changed. Nothing cleared.');return;}
    root.GrooveOneFile.clear();
   }else if(!canLoad()){status('Stop Studio and exit source mode before loading.');return;}
   assignRow(row.id);
  });card.appendChild(b);$('match-results').appendChild(card);
 }
 for(const row of matchOutput.skipped)$('match-results').appendChild(element('p',row.name+' · skipped: '+row.reason));
}
function clearMatch(resetFile=false){++matchEpoch;core.cancelMatch();matchOutput=null;if(resetFile){oneFileReference=null;$('reference').value='';$('reference-ok').checked=false;}$('match-status').textContent='Choose an authorized short reference clip and compare a shortlist.';syncMatcher();}
async function assignRow(id){
 if(!$('authorized').checked||!core.state().authorized)return;const [kind,index]=String($('lane').value).split(':');status('Loading selected local one-shot… No playback will start.');
 try{const ok=await core.assign(id,kind,Number(index),true);if(core.state().authorized)status(ok?'Loaded original source into selected lane. Press Studio Play yourself to use it.':'Load was cancelled or not applied.');}
 catch(error){if(core.state().authorized)status(String(error?.message||'Local load failed.'));}
}
function sync(){
 const s=lastState||core.state(),p=!!$('authorized').checked;
 $('index').disabled=!p||!selected?.files?.length||s.pending;
 $('clear').disabled=!s.authorized&&!selected&&!s.pending;
 $('export').disabled=!s.authorized;
 for(const id of ['query','category','eligible','lane'])$(id).disabled=!s.authorized;
 syncMatcher();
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
  b.addEventListener('click',e=>{if(e.isTrusted&&!b.disabled)assignRow(row.id);});card.appendChild(b);$('results').appendChild(card);
 }
}
function choose(input,other){
 clearMatch(!oneFileReference);core.revoke();other.value='';selected=input;page=0;$('authorized').checked=false;
 status(input.files?.length?'Confirm authorization to index this selection.':'No files selected.');render();
}
function reset(reason='Local library and its unchanged assigned source buffers cleared.'){
 clearMatch(true);core.revoke();$('folder').value='';$('files').value='';selected=null;$('authorized').checked=false;$('query').value='';$('category').value='all';$('eligible').checked=false;page=0;status(reason);render();
}
$('folder').addEventListener('change',()=>choose($('folder'),$('files')));
$('files').addEventListener('change',()=>choose($('files'),$('folder')));
$('authorized').addEventListener('change',()=>{if(!$('authorized').checked){reset('Authorization cleared; pickers, library source references and matching lane buffers cleared.');return;}render();});
$('index').addEventListener('click',e=>{
 if(!e.isTrusted||$('index').disabled)return;
 try{clearMatch(!oneFileReference);core.index(selected.files,{authorized:$('authorized').checked});page=0;status('Metadata indexed. No sample audio was opened. Search or choose a lane and load one file.');render();}
 catch(error){status(String(error?.message||'Unable to index selection.'));}
});
$('clear').addEventListener('click',e=>{if(e.isTrusted)reset();});
for(const id of ['query','category','eligible'])$(id).addEventListener(id==='query'?'input':'change',()=>{page=0;render();});
$('reference').addEventListener('change',()=>{oneFileReference=null;$('reference-ok').checked=false;clearMatch();});
$('reference-ok').addEventListener('change',()=>{if(!$('reference-ok').checked)clearMatch(true);else syncMatcher();});
$('reference-kind').addEventListener('change',()=>clearMatch());
$('match-cancel').addEventListener('click',e=>{if(e.isTrusted){clearMatch();$('match-status').textContent='Match cancelled.';}});
$('match').addEventListener('click',async e=>{
 if(!e.isTrusted||$('match').disabled)return;if(oneFileReference&&!root.GrooveOneFile?.ownsDescriptor?.(oneFileReference)){clearMatch(true);return;}const run=++matchEpoch,ids=shortlist().map(x=>x.id),reference=$('reference').files[0];matchOutput=null;
 $('match-status').textContent='Measuring selected reference and local shortlist…';
 try{const out=await core.match(reference,ids,{authorized:$('reference-ok').checked,sourceKind:oneFileReference?.sourceKind||$('reference-kind').value,referenceDescriptor:oneFileReference?.descriptor||null,onProgress:(done,total)=>{if(run===matchEpoch)$('match-status').textContent='Measured '+done+' / '+total+' clips.';}});
 if(run!==matchEpoch||!core.state().authorized||!$('reference-ok').checked)return;matchOutput=out;$('match-status').textContent=out?'Descriptor comparison complete. Select a measured candidate manually; no audio played.':'Match cancelled.';syncMatcher();}
 catch(error){if(run===matchEpoch)$('match-status').textContent=String(error?.message||'Match failed.');}
});
$('previous').addEventListener('click',e=>{if(e.isTrusted&&page>0){page--;render();}});
$('next').addEventListener('click',e=>{if(e.isTrusted){page++;render();}});
$('export').addEventListener('click',e=>{
 if(!e.isTrusted||!core.state().authorized)return;
 try{const json=JSON.stringify(core.exportCounts(),null,2),url=root.URL.createObjectURL(new Blob([json],{type:'application/json'})),a=d.createElement('a');a.href=url;a.download='groove-sample-library-counts.json';d.body.appendChild(a);try{a.click();}finally{a.remove();root.setTimeout(()=>root.URL.revokeObjectURL(url),1000);}status('Downloaded aggregate counts only. No names or paths included.');}
 catch(error){status(String(error?.message||'Export failed.'));}
});
for(const cat of api.CATEGORIES){const option=element('option',cat);option.value=cat;$('category').appendChild(option);}
root.GrooveSampleInventoryUI=Object.freeze({useOneFileReference(result){if(!result||!root.GrooveOneFile?.ownsDescriptor?.(result)||!root.GrooveAcidTranscription?.isIssuedSampleDescriptor?.(result.descriptor)||!['isolated-drum','mixed'].includes(result.sourceKind))return false;clearMatch(true);oneFileReference=result;$('reference-ok').checked=true;$('reference-kind').value=result.sourceKind;root.GrooveV4?.showBank?.('resources');panel.open=true;panel.scrollIntoView?.({block:'start'});syncMatcher();return true;},clearOneFileReference(){if(oneFileReference)clearMatch(true);},open(kind,index){if(kind==='drum'&&index>=0&&index<5||kind==='poly'&&index>=0&&index<3)$('lane').value=kind+':'+index;root.GrooveV4?.showBank?.('resources');panel.open=true;panel.scrollIntoView?.({block:'start'});return true;}});
root.addEventListener('pagehide',()=>core.revoke());
render();
})(globalThis);