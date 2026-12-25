/* One-file screen: picker + authorization automatically prepare existing source clips. */
(function(root){
'use strict';const d=root.document,core=root.GrooveOneFileCore,api=root.GrooveAcidTranscription,bridge=root.GrooveImportBridge,blocks=root.GrooveDrumBlocksUI;
const $=id=>d.getElementById('ga-one-'+id);if(!$('file')||!core||!api||!bridge||!blocks)return;
let source=null;
function text(id,v){const n=$(id);if(n)n.textContent=v;}
function render(s){text('status',s.message||'Choose a local file, then confirm permission.');text('play-status',s.message);$('progress').value=s.progress;
 $('source-kind').disabled=s.state!=='idle'||s.pending;$('auth').disabled=s.pending&&!$('auth').checked;$('clear').disabled=s.state==='idle'&&!s.pending&&!$('file').files?.length;
 const mode=d.getElementById('ga-import-mode');if(mode&&s.state!=='idle')mode.textContent=s.state==='loading'?'One-file import loading':'Source clip transport';else if(mode&&!root.GrooveSongImport?.manualOwnsTransport?.())mode.textContent='Studio transport';
 const compact=$('clip-controls');if(compact)compact.hidden=s.state==='idle'||s.state==='loading';
 const playback=$('play-mode');if(playback&&s.state!=='idle'){playback.value=s.mode;playback.disabled=s.state==='loading';}
 text('mode-detail',s.mode==='fidelity'?'Original block stays intact until a real observation is edited. Unclassified steps retain original samples, including actual silence. Moves use at most one step; competing/unfitting portions stay at source unless explicitly muted. Moved clips may overlap preserved material and raise level.':'Marker-only audition: only the highest-score included observation per step; other source intervals omitted.');
}
const ctl=core.createController({bridge,analyze:api.inspectAndDecode,describeSlice:api.inspectIssuedSourceSlice,available:()=>!root.GrooveSongImport?.manualOwnsTransport?.()&&!root.GrooveSongImport?.manualPending?.(),isIssuedDraft:root.GrooveDrumBlocks.isIssuedState,getDraft:()=>blocks.getDraft(),onChange:render,
 onReport(report,bpm,kind,relink){source=report;if(!root.GrooveInspectionUI?.adoptOneFile(report))throw Error('Inspection view unavailable.');const draft=relink?blocks.relinkOneFile(report,relink):blocks.buildOneFile(report,bpm,kind);if(!draft)throw Error('Could not create source clip grid.');root.GrooveV4?.showSong('drums');return draft;},
 onClear(report){source=null;root.GrooveSampleInventoryUI?.clearOneFileReference?.();root.GrooveInspectionUI?.clearOneFile(report);blocks.clearOneFile();}
});
root.GrooveOneFile=Object.freeze({portableSource:()=>ctl.portableSource({authorized:$('auth').checked}),async relink(file,slot,{authorized=false}={}){
 if(authorized!==true||ctl.ownsTransport()||ctl.snapshot().pending)return false;
 $('auth').checked=true;$('source-kind').value=slot.kind;if($('play-mode'))$('play-mode').value=slot.mode;
 try{const ok=await ctl.load(file,{authorized:true,bpm:slot.bpm,sourceKind:slot.kind,playMode:slot.mode,relink:slot});if(!ok)$('auth').checked=false;return ok;}catch(e){$('auth').checked=false;throw e;}},ownsTransport:ctl.ownsTransport,snapshot:()=>Object.freeze({state:ctl.snapshot().state,mode:ctl.snapshot().mode,pending:ctl.snapshot().pending}),transport:e=>ctl.transport(e),describeEvent:id=>ctl.describeEvent(id,{authorized:$('auth').checked}),ownsDescriptor:ref=>$('auth').checked&&ctl.ownsDescriptor(ref),gridChanged:ctl.gridChanged,inspectionCleared(r){if(ctl.usesReport(r)){ctl.clear('Inspect permission or source changed; original clips cleared.');$('auth').checked=false;$('file').value='';}},clear(){ctl.clear();$('auth').checked=false;$('file').value='';render(ctl.snapshot());}});
async function begin(){if(!$('auth').checked||!$('file').files?.[0]||ctl.ownsTransport()||ctl.snapshot().pending)return;
 const bpm=Number(d.getElementById('bpm')?.value);try{await ctl.load($('file').files[0],{authorized:true,sourceKind:$('source-kind').value,bpm,playMode:$('play-mode')?.value==='markers'?'markers':'fidelity'});}catch(e){text('status',String(e?.message||'Cannot load source.'));$('auth').checked=false;}}
$('file').addEventListener('change',e=>{if(!e.isTrusted)return;ctl.clear('Confirm permission for the selected file.');$('auth').checked=false;render(ctl.snapshot());});
$('auth').addEventListener('change',e=>{if(!e.isTrusted)return;if(!$('auth').checked){ctl.clear('Permission cleared; original clips removed.');return;}begin();});
$('clear').addEventListener('click',e=>{if(e.isTrusted)root.GrooveOneFile.clear();});
$('play-mode')?.addEventListener('change',e=>{if(e.isTrusted&&ctl.setMode($('play-mode').value)){text('comparison','Ready after source edit. No second upload needed.');}});
$('compare')?.addEventListener('click',e=>{if(!e.isTrusted)return;try{const r=ctl.compare();text('comparison',`Original RMS ${r.originalRms.toFixed(3)} · edited clip RMS ${r.editedRms.toFixed(3)} · peak ${r.originalPeak.toFixed(3)} → ${r.editedPeak.toFixed(3)} · ${(100*r.coverage).toFixed(1)}% of block covered by ${r.clips} source clips; ${r.omittedSeconds.toFixed(2)} s omitted. ${r.preserved!==undefined?`Original position retained ${(r.preserved*100).toFixed(1)}%; layered time ${r.overlapSeconds.toFixed(2)} s; ${r.collisions} competing destination move(s), ${r.unplaced} partly/unplaced move(s) in draft. `:''}${r.warning}${r.editedPeak>1?' Raw peak exceeds full scale; lower master or undo overlapping moves.':''}`);}catch(error){text('comparison',error.message);}});
$('clear-clips').addEventListener('click',e=>{if(e.isTrusted){root.GrooveOneFile.clear();root.GrooveV4?.showBank?.('studio');}});
root.addEventListener('pagehide',()=>root.GrooveOneFile.clear());render(ctl.snapshot());
})(globalThis);
