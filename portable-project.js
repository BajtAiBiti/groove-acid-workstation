/* Portable metadata project. No source audio, sample filenames, external links, generated notes or playback. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GroovePortableProject=api.createManager({
 voice:()=>root.GrooveVoiceState,scenes:()=>root.GrooveScenes,arrangement:()=>root.GrooveArrangement,setlist:()=>root.SetlistManager,abac:()=>root.GrooveABAC,
 canUse:()=>root.GrooveImportBridge?.canLoad?.()===true&&!root.GrooveSongImport?.ownsTransport?.()&&!root.GrooveOneFile?.ownsTransport?.()&&!root.GrooveAcidTranscription?.isBusy?.()&&!root.GrooveSongImport?.manualPending?.()&&!root.GrooveOneFile?.snapshot?.().pending&&!root.SetlistManager?.isRamping?.()&&!root.GrooveSamplerLocal?.hasPending?.()&&
   !Array.from({length:5},(_,i)=>root.GrooveDrumLibrary?.getVoice(i)?.pending).some(Boolean)&&!Array.from({length:3},(_,i)=>root.GroovePolySamples?.getVoice(i)?.pending).some(Boolean),
 resetPosition:()=>root.GrooveImportBridge?.resetProjectPosition?.()===true,
 clearSampler:()=>root.GrooveSamplerLocal?.clearPortableSources?.()
});})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const FORMAT='groove-portable-project-v1',MAX_BYTES=2*1024*1024;
const FIELDS=['format','current','scenes','arrangement','setlist','abac'];
const clone=x=>JSON.parse(JSON.stringify(x));
function freeze(x){if(x&&typeof x==='object'&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;}
const keys=(o,list)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===list.length&&list.every(k=>Object.hasOwn(o,k));
function sourceCount(v){return (v?.drumLibrary?.models||[]).filter(x=>x==='local-sample').length+(v?.poly||[]).filter(x=>x.sound==='local-sample').length;}
function summarize(p){
 const current=sourceCount(p.current),scenes=p.scenes.slots.reduce((a,v)=>a+sourceCount(v),0),setlist=p.setlist.entries.reduce((a,e)=>a+sourceCount(e.voiceState),0),legacy=p.setlist.entries.filter(e=>e.voiceState===null).length;
 const missing=p.arrangement.blocks.filter(b=>p.scenes.slots[b.slot]===null).length,warnings=[
 'Portable supported state only. Audio sources, sampler pad settings, local sample names/paths, imported recordings/analysis/source markers, FX/automation/modulation and other unsupported module state are not saved.',
 'Loading clears local source buffers and silences sampler pads. Re-select authorized one-shots manually; no missing sound is generated or substituted. Local-sample tokens are not exported.',
 'Playback stays stopped and the sequencer step/bar reset to start. Arrangement cursor starts at the selected block beginning; no playback position or autoplay restored.'
 ];
 if(current+scenes+setlist)warnings.push('Missing local one-shot references: '+current+' current, '+scenes+' scene, '+setlist+' setlist lane entries. These model slots stay silent until manually reselected.');
 if(legacy)warnings.push(legacy+' legacy setlist entries are metadata only; their old links/controls are not portable or recallable.');
 if(missing)warnings.push(missing+' arrangement blocks reference empty scenes. Song Mode will be disabled if necessary.');
 return freeze({scenesStored:p.scenes.slots.filter(Boolean).length,arrangementBlocks:p.arrangement.blocks.length,setlistEntries:p.setlist.entries.length,missingSourceReferences:{current,scenes,setlist},legacySetlistEntries:legacy,emptySceneReferences:missing,warnings});
}
function createManager({voice,scenes,arrangement,setlist,abac,canUse=()=>false,resetPosition=()=>true,clearSampler=()=>{}}){
 const plans=new WeakSet();
 function modules(){return {voice:voice(),scenes:scenes(),arrangement:arrangement(),setlist:setlist(),abac:abac()};}
 function available(m){return !!m.voice?.capture&&!!m.voice?.validatePortable&&!!m.voice?.apply&&['scenes','arrangement','setlist','abac'].every(k=>!!m[k]?.portableSnapshot&&!!m[k]?.validatePortable&&!!m[k]?.replacePortable);}
 function validate(p,m=modules()){
  return available(m)&&keys(p,FIELDS)&&p.format===FORMAT&&p.current?.global!==null&&m.voice.validatePortable(p.current)===true&&
   ['scenes','arrangement','setlist','abac'].every(k=>m[k].validatePortable(p[k])===true)&&p.scenes.slots.every(v=>v===null||m.voice.validatePortable(v)===true)&&p.setlist.entries.every(e=>e.voiceState===null||m.voice.validatePortable(e.voiceState)===true);
 }
 function captureRaw(m){return {format:FORMAT,current:m.voice.capture({global:true}),scenes:m.scenes.portableSnapshot(),arrangement:m.arrangement.portableSnapshot(),setlist:m.setlist.portableSnapshot(),abac:m.abac.portableSnapshot()};}
 function snapshot(){
  if(!canUse())throw Error('Stop Studio, exit source/import modes, and wait for pending audio operations or BPM ramps before saving.');
  const m=modules();if(!available(m))throw Error('Portable project modules are unavailable.');
  const p=clone(captureRaw(m));if(!validate(p,m))throw Error('Current metadata is outside portable project bounds.');
  if(new TextEncoder().encode(JSON.stringify(p)).length>MAX_BYTES)throw Error('Project exceeds the 2 MiB metadata limit.');
  return freeze(p);
 }
 function prepare(text){
  if(typeof text!=='string'||text.length>MAX_BYTES||new TextEncoder().encode(text).length>MAX_BYTES)throw Error('Choose a portable JSON project up to 2 MiB.');
  let p;try{p=JSON.parse(text);}catch{throw Error('Invalid project JSON.');}
  const m=modules();if(!validate(p,m))throw Error('Invalid/unsupported project version, values or references. Nothing changed.');
  const plan=freeze({project:p,summary:summarize(p)});plans.add(plan);return plan;
 }
 function apply(plan,{confirmed=false}={}){
  if(confirmed!==true||!plans.has(plan))throw Error('Prepare a valid project and explicitly confirm replacement.');
  if(!canUse())throw Error('Stop Studio, exit source/import modes, and wait for pending audio operations or BPM ramps before loading.');
  const m=modules(),p=plan.project;if(!validate(p,m))throw Error('Project no longer compatible. Nothing changed.');
  // All schema/reference checks and rollback capture complete before mutating any module.
  let previous;try{previous=captureRaw(m);if(!validate(previous,m))throw Error('invalid backup');}catch{throw Error('Cannot capture current supported settings safely. Nothing changed; save or resolve unsupported existing state first.');}
  if(!canUse())throw Error('Transport changed. Nothing changed.');
  try{
   for(const k of ['scenes','arrangement','abac','setlist'])if(m[k].replacePortable(p[k])!==true)throw Error(k+' rejected replacement');
   if(m.voice.apply(p.current)!==true)throw Error('Current voice state rejected');
   if(resetPosition()!==true)throw Error('Stopped transport position could not reset');
   clearSampler();return freeze({ok:true,warnings:plan.summary.warnings});
  }catch(error){
   // Best effort runtime rollback, not a guarantee of restoring private cleared audio.
   let rolledBack=true;for(const k of ['scenes','arrangement','abac','setlist'])try{if(m[k].replacePortable(previous[k])!==true)rolledBack=false;}catch{rolledBack=false;}
   try{if(m.voice.apply(previous.current)!==true)rolledBack=false;}catch{rolledBack=false;}
   return freeze({ok:false,rolledBack,error:String(error?.message||'Project application failed.'),warnings:['Supported settings rollback was attempted. Private local source buffers cannot be guaranteed restored; check lanes before Play.']});
  }
 }
 return Object.freeze({FORMAT,MAX_BYTES,snapshot,prepare,apply,canUse});
}
return Object.freeze({FORMAT,MAX_BYTES,createManager});
});