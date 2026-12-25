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
}
const ctl=core.createController({bridge,analyze:api.inspectAndDecode,describeSlice:api.inspectIssuedSourceSlice,available:()=>!root.GrooveSongImport?.manualOwnsTransport?.()&&!root.GrooveSongImport?.manualPending?.(),isIssuedDraft:root.GrooveDrumBlocks.isIssuedState,getDraft:()=>blocks.getDraft(),onChange:render,
 onReport(report,bpm,kind){source=report;if(!root.GrooveInspectionUI?.adoptOneFile(report))throw Error('Inspection view unavailable.');const draft=blocks.buildOneFile(report,bpm,kind);if(!draft)throw Error('Could not create source clip grid.');root.GrooveV4?.showSong('drums');return draft;},
 onClear(report){source=null;root.GrooveSampleInventoryUI?.clearOneFileReference?.();root.GrooveInspectionUI?.clearOneFile(report);blocks.clearOneFile();}
});
root.GrooveOneFile=Object.freeze({ownsTransport:ctl.ownsTransport,snapshot:()=>Object.freeze({state:ctl.snapshot().state}),transport:e=>ctl.transport(e),describeEvent:id=>ctl.describeEvent(id,{authorized:$('auth').checked}),ownsDescriptor:ref=>$('auth').checked&&ctl.ownsDescriptor(ref),gridChanged:ctl.gridChanged,inspectionCleared(r){if(ctl.usesReport(r)){ctl.clear('Inspect permission or source changed; original clips cleared.');$('auth').checked=false;$('file').value='';}},clear(){ctl.clear();$('auth').checked=false;$('file').value='';render(ctl.snapshot());}});
async function begin(){if(!$('auth').checked||!$('file').files?.[0]||ctl.ownsTransport()||ctl.snapshot().pending)return;
 const bpm=Number(d.getElementById('bpm')?.value);try{await ctl.load($('file').files[0],{authorized:true,sourceKind:$('source-kind').value,bpm});}catch(e){text('status',String(e?.message||'Cannot load source.'));$('auth').checked=false;}}
$('file').addEventListener('change',e=>{if(!e.isTrusted)return;ctl.clear('Confirm permission for the selected file.');$('auth').checked=false;render(ctl.snapshot());});
$('auth').addEventListener('change',e=>{if(!e.isTrusted)return;if(!$('auth').checked){ctl.clear('Permission cleared; original clips removed.');return;}begin();});
$('clear').addEventListener('click',e=>{if(e.isTrusted)root.GrooveOneFile.clear();});
$('compare')?.addEventListener('click',e=>{if(!e.isTrusted)return;try{const r=ctl.compare();text('comparison',`Original RMS ${r.originalRms.toFixed(3)} · edited clip RMS ${r.editedRms.toFixed(3)} · peak ${r.originalPeak.toFixed(3)} → ${r.editedPeak.toFixed(3)} · ${(100*r.coverage).toFixed(1)}% of block covered by ${r.clips} source clips; ${r.omittedSeconds.toFixed(2)} s omitted. ${r.warning}`);}catch(error){text('comparison',error.message);}});
$('clear-clips').addEventListener('click',e=>{if(e.isTrusted){root.GrooveOneFile.clear();root.GrooveV4?.showBank?.('studio');}});
root.addEventListener('pagehide',()=>root.GrooveOneFile.clear());render(ctl.snapshot());
})(globalThis);
