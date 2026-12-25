(function(root){
'use strict';
const d=root.document,core=root.GrooveImportCore,api=root.GrooveAcidTranscription,bridge=root.GrooveImportBridge;
const $=id=>d.getElementById('ga-import-'+id),host=$('panel'),entry=$('entry');
if(!host||!core||!api||!bridge)return;
const roles=['mix','drums','bass','harmony'],checked=()=>$('authorized').checked&&$('instrumental').checked;
const getFiles=()=>roles.map(kind=>({kind,file:$(kind).files?.[0]})).filter(x=>x.file);
const text=(tag,content)=>{const n=d.createElement(tag);n.textContent=content;return n;};
const clock=n=>{const t=Math.round(n*10);return Math.floor(t/600)+':'+((t%600)/10).toFixed(1).padStart(4,'0');};
let snapshot;
function render(s){
 snapshot=s;$('status').textContent=(s.pending&&s.state==='idle'?'Cancelling previous local decode; wait before loading again.':s.message)||'Choose an instrumental mix or aligned stems and confirm permission.';
 $('load').disabled=s.state!=='idle'||s.pending||!checked()||!getFiles().length;
 $('exit').disabled=s.state==='idle'&&!getFiles().length&&!checked();
 $('current').textContent=s.tracks.map(t=>t.kind+' · '+clock(t.duration)).join(' | ');
 const options=s.chapters.map(c=>{const el=text('option','Chapter '+(c.index+1)+' · '+clock(c.start)+'–'+clock(c.end));el.value=String(c.index);return el;});
 $('chapter').replaceChildren(...options);$('chapter').value=String(Math.floor(s.offset/45));$('chapter').disabled=!options.length;
 if(!root.GrooveOneFile?.ownsTransport())$('mode').textContent=s.state==='idle'?'Studio transport':s.state==='loading'?'Import loading':'Imported audio transport';
 const arr=d.getElementById('songImportedChapters');if(arr){
  arr.replaceChildren();arr.hidden=!options.length;
  if(options.length){arr.appendChild(text('p','Imported original audio · choose a start chapter, then press the main Play button.'));
   for(const c of s.chapters){const b=text('button','Chapter '+(c.index+1)+' · '+clock(c.start));b.type='button';
    b.addEventListener('click',()=>{ctl.seek(c.index);root.GrooveV4?.showSong('import');host.open=true;host.scrollIntoView?.({block:'start'});});arr.appendChild(b);}
  }
 }
}
const ctl=core.createController({bridge,decode:api.decodeImportedSource,onChange:render});
root.GrooveSongImport=Object.freeze({manualOwnsTransport:ctl.ownsTransport,manualPending:()=>ctl.snapshot().pending,ownsTransport:()=>ctl.ownsTransport()||!!root.GrooveOneFile?.ownsTransport(),snapshot:()=>root.GrooveOneFile?.ownsTransport()?root.GrooveOneFile.snapshot():Object.freeze({state:ctl.snapshot().state}),transport:event=>event instanceof root.Event&&event.currentTarget===d.getElementById('playBtn')?(root.GrooveOneFile?.ownsTransport()?root.GrooveOneFile.transport(event):ctl.transport(event)):false});
function clearFields(reason){
 ctl.clear(reason);for(const kind of roles)$(kind).value='';$('authorized').checked=false;$('instrumental').checked=false;render(ctl.snapshot());
}
entry?.addEventListener('click',()=>{root.GrooveV4?.showSong('import');host.open=true;});
d.getElementById('ga-inspect-import-link')?.addEventListener('click',()=>{root.GrooveV4?.showSong('import');host.open=true;});
for(const role of roles)$(role).addEventListener('change',()=>{
 ctl.clear('Selected source changed. Confirm permission again.');$('authorized').checked=false;$('instrumental').checked=false;render(ctl.snapshot());
});
for(const id of ['authorized','instrumental'])$(id).addEventListener('change',()=>{
 if(!checked()&&ctl.ownsTransport())ctl.clear('Permission or instrumental confirmation cleared.');
 render(ctl.snapshot());
});
$('load').addEventListener('click',async()=>{if(!checked())return;if(root.GrooveOneFile?.ownsTransport()){ $('status').textContent='Clear one-file source clips before loading a manual import.';return;}try{await ctl.load(getFiles(),{authorized:true,instrumental:true});}catch(e){$('status').textContent=String(e?.message||'Import failed.');}});
$('exit').addEventListener('click',()=>clearFields('Import cleared. Studio project unchanged.'));
$('chapter').addEventListener('change',()=>ctl.seek(Number($('chapter').value)));
root.addEventListener('pagehide',()=>clearFields());
render(ctl.snapshot());
})(globalThis);