/* Browser File picker inventory UI. No upload, audio read, or playback until explicit local decoder assignment. */
(function(root){
'use strict';
const d=root.document,api=root.GrooveSampleInventory,$=id=>d.getElementById('ga-library-'+id),panel=$('panel');
if(!panel||!api)return;
const device=kind=>kind==='drum'?root.GrooveDrumLibrary:root.GroovePolySamples;
const canLoad=()=>root.GrooveImportBridge?.canLoad?.()===true&&!root.GrooveSongImport?.ownsTransport?.()&& !root.GrooveOneFile?.ownsTransport?.();
const element=(tag,text='')=>{const n=d.createElement(tag);n.textContent=text;return n;};
const canMatch=()=>root.GrooveImportBridge?.canLoad?.()===true&&!root.GrooveSongImport?.manualOwnsTransport?.()&&(!root.GrooveOneFile?.ownsTransport?.()||root.GrooveOneFile?.snapshot?.().state==='ready');
let selected=null,page=0,lastState,matchOutput=null,matchEpoch=0,oneFileReference=null,adjustTarget=null,adjustEpoch=0;
const status=message=>{$('status').textContent=message;};
const core=api.createSession({canLoad,canMatch,load:(kind,index,file,options)=>device(kind).loadOneShot(index,file,options),
  clear:(kind,index)=>device(kind)?.clearOneShot?.(index),identity:(kind,index)=>device(kind)?.localSourceIdentity?.(index),
  prepareFile:root.V5Codec?.prepare,
  preflightWav:root.V5Codec?.inspect || (typeof root.GrooveAcidTranscription?.preflightWavFile==='function'?(file,options)=>root.GrooveAcidTranscription.preflightWavFile(file,options):undefined),
  describe:(bytes,options)=>root.GrooveAcidTranscription.inspectSampleDescriptor(bytes,options),adjustDescribe:(bytes,options)=>root.GrooveAcidTranscription.inspectAdjustedSampleDescriptors(bytes,options),rank:(a,b,options)=>root.GrooveSourceSampleMatch.rank(a,b,options),validateDescriptor:d=>root.GrooveAcidTranscription?.isIssuedSampleDescriptor?.(d)===true,
  onChange:s=>{lastState=s;render();}});
function shortlist(){if(!core.state().authorized)return [];return core.search({query:$('query').value,category:$('category').value,page,eligibleOnly:$('eligible').checked}).items.filter(x=>x.eligible).slice(0,8);}
const adjustmentFields=['velocity','tune','decay','level','low','high'];
function laneSettings(){
 const [kind,i]=String($('lane').value).split(':'),index=Number(i),key=kind==='drum'?['kick','snare','ch','oh','perc'][index]:kind==='poly'&&index>=0&&index<3?'poly'+(index+1):null;
 const mix=root.GrooveMixer?.snapshot?.().channels?.[key],audible=root.GrooveMixer?.isChannelAudible?.(key),voice=kind==='drum'?root.GrooveDrumControls?.getVoice?.(index):{tune:0,decay:1};
 if(!key||!mix||!voice||typeof audible!=='boolean')return null;
 const step=Number(d.getElementById('drumEditStep')?.value);
 const stepValid=Number.isInteger(step)&&step>=0&&step<16;
 const stepEnabled=kind==='drum'&&stepValid&&typeof laneState!=='undefined'&&typeof laneState[index]?.steps?.[step]!=='undefined'?!!laneState[index].steps[step]:null;
 const explicit=kind==='drum'?root.GrooveDrumControls?.getVelocity?.(index,step):null;
 const groove=kind==='drum'&&explicit==null&&Number.isInteger(step)&&typeof root.getStepVelNorm==='function'
  ?root.getStepVelNorm(index,step,true):null;
 const trackAudible=kind==='drum'?root.isDrumAudible?.(index):root.isPolyAudible?.(index);
 const settings={kind,audible:audible&&trackAudible!==false,groove,step:kind==='drum'&&stepValid?step:null,stepEnabled,grooveFallback:kind==='drum'&&explicit==null,tune:voice.tune,decay:voice.decay,velocity:kind==='drum'?(explicit??groove??1):.5,level:mix.level,low:mix.low,high:mix.high};
 return adjustmentFields.every(k=>Number.isFinite(settings[k]))?settings:null;
}
function closeAdjustment(){++adjustEpoch;adjustTarget=null;if($('adjust-panel')){$('adjust-panel').hidden=true;$('adjust-status').textContent='';}}
function validAdjustment(t){
 return !!t&&t===adjustTarget&&matchOutput===t.output&&oneFileReference===t.reference&&(!t.reference||root.GrooveOneFile?.ownsDescriptor?.(t.reference)===true)&&$('authorized').checked&&$('reference-ok').checked&&core.state().authorized&&canMatch()&&t.lane===$('lane').value&&JSON.stringify(laneSettings())===JSON.stringify(t.current)&&t.output.results.includes(t.row)&&t.row.status==='measured';
}
function openAdjustment(row,output,reference){
 if(!$('adjust-panel')||!canMatch()||core.state().pending||!core.state().authorized||!$('authorized').checked||!$('reference-ok').checked||matchOutput!==output||oneFileReference!==reference||!output.results.includes(row)||row.status!=='measured'||(reference&&!root.GrooveOneFile?.ownsDescriptor?.(reference)))return;
 const current=laneSettings();if(!current){status('Lane adjustment estimate unavailable for current controls.');return;}
 adjustTarget={row,output,reference,current,lane:$('lane').value};$('adjust-panel').hidden=false;$('adjust-target').textContent=row.name+' · '+adjustTarget.lane+(current.kind==='drum'?' · '+(current.step==null?'step unavailable':('step '+(current.step+1)+(current.stepEnabled===true?' enabled':current.stepEnabled===false?' disabled':' status unknown')))+' · hypothetical candidate hit'+(current.grooveFallback?(current.groove==null?' · unknown groove, assuming full hit':' · groove velocity for a hit on this step'):' · explicit step velocity'):' · fixed half velocity')+(current.audible?'':' · Current lane muted or inaudible.');
 for(const k of adjustmentFields){$('adjust-'+k).value=String(current[k]);$('adjust-'+k).disabled=current.kind==='poly'&&(k==='velocity'||k==='tune'||k==='decay');}
 $('adjust-status').textContent='Enter preview values; lane settings remain unchanged.';$('adjust-panel').scrollIntoView?.({block:'start'});
}
if($('adjust-panel')){
 for(const k of adjustmentFields)$('adjust-'+k).addEventListener('input',()=>{
  if(!adjustTarget)return;++adjustEpoch;core.cancelMatch();$('adjust-status').textContent='Preview settings changed; compare again.';
 });
 $('adjust-close').addEventListener('click',e=>{if(e.isTrusted){core.cancelMatch();closeAdjustment();}});
 $('lane').addEventListener('change',()=>{if(adjustTarget)core.cancelMatch();closeAdjustment();});
 $('adjust-run').addEventListener('click',async e=>{
  if(!e.isTrusted||core.state().pending)return;const t=adjustTarget;if(!validAdjustment(t)){$('adjust-status').textContent='Reference or actual lane settings changed. Open preview again.';return;}
  const preview={...t.current};for(const k of adjustmentFields){const input=$('adjust-'+k);if(!input.value.trim()||!Number.isFinite(Number(input.value))||input.validity?.valid===false||(k==='velocity'&&(Number(input.value)<0||Number(input.value)>1))){$('adjust-status').textContent='Check '+k+' ('+input.min+' to '+input.max+').';return;}preview[k]=Number(input.value);}
  const run=++adjustEpoch;$('adjust-status').textContent='Comparing local signal levels and spectrum…';
  // Match the native lane gain, without changing the saved velocity control.
  // Standard snare timing only. A section D fill has a different coefficient.
  const scale=t.current.kind==='drum'?[1,.35/.9,.2,.19/.9,.22/.9][Number(t.lane.split(':')[1])]:1;
  const effective=x=>({...x,velocity:x.velocity*scale});
  try{const r=await core.adjust(t.row.id,t.output.reference,{authorized:true,sourceKind:t.output.sourceKind,current:effective(t.current),preview:effective(preview)});
   if(run!==adjustEpoch)return;
   if(!validAdjustment(t)){if(t===adjustTarget)$('adjust-status').textContent='Reference, transport or baseline changed; result discarded.';return;}
   if(!r){$('adjust-status').textContent='Preview cancelled.';return;}
   if(adjustmentFields.some(k=>Number($('adjust-'+k).value)!==preview[k])){$('adjust-status').textContent='Preview values changed; compare again.';return;}
   const score=id=>{const x=r.ranking.results.find(z=>z.id===id);return x?.status==='measured'?x.distance.toFixed(2)+'/100':'unknown';};
   const params=x=>'tune '+x.tune+' st, decay ×'+x.decay+', level '+x.level+'%, low '+x.low+' dB, high '+x.high+' dB, effective gain '+x.velocity.toFixed(3)+', '+(x.audible?'audible':'inaudible');
   const result=id=>r.ranking.results.find(x=>x.id===id);
   const raw=result('raw'),from=result('before'),to=result('after');
   const delta=from?.status==='measured'&&to?.status==='measured'?to.distance-from.distance:null;
   const verdict=!t.current.audible?'Unknown · lane muted or inaudible':delta==null?'Unknown · insufficient signal':Math.abs(delta)<.005?'No measurable change':
    Math.abs(delta).toFixed(2)+(delta<0?' closer to reference':' farther from reference')+' vs candidate under captured settings';
   const vsRaw=to?.status==='measured'&&raw?.status==='measured'&&Number.isFinite(raw.distance)
    ? Math.abs(to.distance-raw.distance)<.005?' · unchanged vs raw':to.distance>raw.distance?' · farther than raw':' · closer than raw'
    :'';
   const details=['raw','before','after'].map((id,i)=>{
    const x=result(id),label=['Raw candidate','Candidate with captured settings','Candidate with preview settings'][i];
    if(x?.status!=='measured'||!Number.isFinite(x.durationRatio))return label+' · unknown';
    return label+' · duration ×'+x.durationRatio.toFixed(3)+' · RMS '+x.rmsDeltaDb.toFixed(2)+' dB · band difference '+x.bandDifference.toFixed(3)+' · envelope difference '+x.temporalDifference.toFixed(3)+(x.descriptor?.peak>1?' · peak above full scale':'');
   }).join('\n');
   $('adjust-status').textContent=verdict+vsRaw+'\nRaw '+score('raw')+' · Candidate with captured lane parameters '+score('before')+' · Preview '+score('after')+' (lower is closer).\n'+details+'\n'+r.warning+' Preview only, no values have been applied.\nCaptured: '+params(r.current)+'. Preview: '+params(r.preview);
  }catch(error){if(run===adjustEpoch&&validAdjustment(t))$('adjust-status').textContent=String(error?.message||'Preview failed.');}
 });
}
function syncMatcher(){
 const s=lastState||core.state(),list=shortlist(),ref=$('reference').files?.[0];
 $('match-shortlist').textContent=list.length+' eligible candidates from this page (first up to 8, in displayed order). WAV headers checked before loading; known incompatible files skipped.';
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
  if($('adjust-panel')&&typeof root.GrooveAcidTranscription?.inspectAdjustedSampleDescriptors==='function'){const preview=element('button','Preview lane adjustments');preview.type='button';preview.disabled=s.pending||row.status!=='measured'||!canMatch();preview.addEventListener('click',e=>{if(e.isTrusted&&!preview.disabled)openAdjustment(row,renderedOutput,renderedReference);});card.appendChild(preview);}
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
function clearMatch(resetFile=false){closeAdjustment();++matchEpoch;core.cancelMatch();matchOutput=null;if(resetFile){oneFileReference=null;$('reference').value='';$('reference-ok').checked=false;}$('match-status').textContent='Choose an authorized short reference clip and compare a shortlist.';syncMatcher();}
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
 $('summary').textContent=s.authorized?s.total+' selected files · '+s.audio+' WAV/MP3 · '+s.eligible+' metadata-eligible for one-shot · '+(s.headersChecked||0)+' WAV headers checked / '+(s.headersIncompatible||0)+' incompatible · '+s.unsupportedFst+' FL-only FST skipped.':'No authorized local library indexed.';
 $('results').replaceChildren();$('previous').disabled=$('next').disabled=true;$('page').textContent='';
 if(!s.authorized)return;
 const list=core.search({query:$('query').value,category:$('category').value,page,eligibleOnly:$('eligible').checked});page=list.page;
 $('page').textContent='Page '+(list.page+1)+' / '+list.pages+' · '+list.total+' matching files';
 $('previous').disabled=page===0;$('next').disabled=page>=list.pages-1;
 for(const row of list.items){
  const card=element('article');card.className='ga-library-row';
  card.appendChild(element('strong',row.name));
  const size=(row.size/1024).toFixed(0)+' KiB';
  card.appendChild(element('p',row.type.toUpperCase()+' · '+size+' · filename guess: '+row.category+(row.vocalLabel?' · Vocal-labelled, not assignable':row.eligible?' · Header/duration checked before load':' · Not eligible for one-shot')));
  if(row.compatibility){const c=row.compatibility;card.appendChild(element('p',c.status==='compatible-header'?c.format+' · '+c.channels+' ch · '+c.rate+' Hz · '+c.duration.toFixed(2)+' s · Header compatible; payload not yet verified.':'WAV incompatible: '+c.reason));}
  if(row.type==='wav'&&(row.eligible||row.compatibility)){const check=element('button',row.compatibility?'Recheck WAV header':'Check WAV header (no audio decode)');check.type='button';check.disabled=s.pending;
   check.addEventListener('click',async e=>{if(!e.isTrusted||check.disabled)return;status('Checking only the selected WAV header…');try{const c=await core.checkHeader(row.id,$('authorized').checked);if(!core.state().authorized||!c)return;status(c.status==='compatible-header'?'Header compatible: '+c.format+', '+c.duration.toFixed(2)+' s. Payload validity checked on load.':'WAV incompatible: '+c.reason);}catch(error){if(core.state().authorized)status(String(error?.message||'Header check failed.'));}});card.appendChild(check);}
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
 try{clearMatch(!oneFileReference);core.index(selected.files,{authorized:$('authorized').checked});page=0;status('Metadata indexed. No sample audio was opened. Search, check a selected WAV header, or choose a lane and load one file.');render();}
 catch(error){status(String(error?.message||'Unable to index selection.'));}
});
$('clear').addEventListener('click',e=>{if(e.isTrusted)reset();});
for(const id of ['query','category','eligible'])$(id).addEventListener(id==='query'?'input':'change',()=>{page=0;render();});
$('reference').addEventListener('change',()=>{oneFileReference=null;$('reference-ok').checked=false;clearMatch();});
$('reference-ok').addEventListener('change',()=>{if(!$('reference-ok').checked)clearMatch(true);else syncMatcher();});
$('reference-kind').addEventListener('change',()=>clearMatch());
$('match-cancel').addEventListener('click',e=>{if(e.isTrusted){clearMatch();$('match-status').textContent='Match cancelled.';}});
$('match').addEventListener('click',async e=>{
 if(!e.isTrusted||$('match').disabled)return;if(oneFileReference&&!root.GrooveOneFile?.ownsDescriptor?.(oneFileReference)){clearMatch(true);return;}closeAdjustment();const run=++matchEpoch,ids=shortlist().map(x=>x.id),reference=$('reference').files[0];matchOutput=null;
 $('match-status').textContent='Measuring selected reference and local shortlist…';
 try{const out=await core.match(reference,ids,{authorized:$('reference-ok').checked,sourceKind:oneFileReference?.sourceKind||$('reference-kind').value,referenceDescriptor:oneFileReference?.descriptor||null,onProgress:(done,total)=>{if(run===matchEpoch)$('match-status').textContent='Checked '+done+' / '+total+' clips (incompatible files skipped).';}});
 if(run!==matchEpoch||!core.state().authorized||!$('reference-ok').checked)return;matchOutput=out;$('match-status').textContent=out?'Descriptor comparison complete: '+out.results.length+' measured, '+out.skipped.length+' skipped. Select a measured candidate manually; no audio played.':'Match cancelled.';syncMatcher();}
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
root.GrooveSampleInventoryUI=Object.freeze({useOneFileReference(result){if(!result||!root.GrooveOneFile?.ownsDescriptor?.(result)||!root.GrooveAcidTranscription?.isIssuedSampleDescriptor?.(result.descriptor)||!['isolated-drum','mixed'].includes(result.sourceKind))return false;clearMatch(true);oneFileReference=result;$('reference-ok').checked=true;$('reference-kind').value=result.sourceKind;root.GrooveV4?.showBank?.('resources');panel.open=true;panel.scrollIntoView?.({block:'start'});syncMatcher();return true;},clearOneFileReference(){if(oneFileReference)clearMatch(true);},open(kind,index){if(kind==='drum'&&index>=0&&index<5||kind==='poly'&&index>=0&&index<3){if(adjustTarget&&adjustTarget.lane!==kind+':'+index){core.cancelMatch();closeAdjustment();}$('lane').value=kind+':'+index;}root.GrooveV4?.showBank?.('resources');panel.open=true;panel.scrollIntoView?.({block:'start'});return true;}});
root.addEventListener('pagehide',()=>core.revoke());
render();
})(globalThis);