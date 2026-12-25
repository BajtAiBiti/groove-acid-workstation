/* Source-backed Drum Blocks editor UI. No synthesis, playback, upload or arbitrary hits. */
(function(root){
'use strict';
const d=root.document,api=root.GrooveAcidTranscription,core=root.GrooveDrumBlocks;
const $=id=>d.getElementById('ga-db-'+id),panel=d.getElementById('ga-drum-blocks');
if(!panel)return;
const lanes=['low transient','mid transient','high transient'];
let report=null,state=null,block=0,bar=0,selectedCell=null,selectedEvent=null,oneFileKind=null;
const issued=r=>api?.isIssuedReport?.(r)===true;
const own=(tag,text='',cls='')=>{const el=d.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el;};
const status=t=>{$('status').textContent=t;};
const bind=(id,fn)=>$(id).addEventListener('click',e=>{if(e.isTrusted&&!$(id).disabled)fn(e);});
const button=(text,label,fn,cls='')=>{const b=own('button',text,cls);b.type='button';b.setAttribute('aria-label',label);b.addEventListener('click',e=>{if(e.isTrusted){e.stopPropagation();fn();}});return b;};
const fmt=v=>Number.isFinite(v)?v.toFixed(3)+' s':'unknown';
function clearCompact(){d.getElementById('ga-one-grid')?.replaceChildren();const summary=d.getElementById('ga-one-comparison');if(summary)summary.textContent='Ready after source edit. No second upload needed.';}
function clearDraft(){clearCompact();state=null;block=bar=0;selectedCell=selectedEvent=null;$('editor').hidden=true;$('grid').replaceChildren();$('events').replaceChildren();$('unplaced').replaceChildren();$('detail').hidden=true;$('bars').replaceChildren();for(const id of ['original','current','cell','page'])$(id).textContent='';$('dest').value='';}
function sync(){const valid=issued(report);$('build').disabled=!valid||!core;$('source').textContent=valid?'Authorized inspection: '+fmt(report.duration)+'; candidate source retained locally.':'No authorized Inspect report selected.';$('export').disabled=!state||!valid;}
function setInspection(r){const valid=issued(r);if(r!==report||!valid)clearDraft();report=valid?r:null;sync();return valid;}
function clearInspection(){report=null;oneFileKind=null;panel.classList?.remove('ga-one-active');clearDraft();status('Inspection cleared; drum draft discarded.');sync();}
function open(){root.GrooveV4?.showSong('drums');panel.open=true;const bpm=Number(d.getElementById('bpm')?.value);if(!state&&Number.isFinite(bpm)&&bpm>=30&&bpm<=300)$('bpm').value=String(bpm);panel.scrollIntoView?.({block:'start'});sync();return issued(report);}
root.GrooveDrumBlocksUI=Object.freeze({setInspection,clearInspection,open,openWithInspection:open,getDraft:()=>({draft:state,block}),buildOneFile(r,bpm,kind){if(!issued(r))return null;setInspection(r);oneFileKind=kind;panel.classList?.add('ga-one-active');$('bpm').value=String(bpm);$('offset').value='0';build();return state;},clearOneFile(){oneFileKind=null;clearCompact();panel.classList?.remove('ga-one-active');}});
function build(){if(!issued(report)||!core)return;const bpm=Number($('bpm').value),beatOffsetSeconds=Number($('offset').value);if(!Number.isFinite(bpm)||bpm<30||bpm>300||!Number.isFinite(beatOffsetSeconds)||beatOffsetSeconds<0||beatOffsetSeconds>=report.duration){status('Enter BPM 30–300 and an offset within this recording.');return;}try{state=core.create(report,{authorized:true,bpm,beatOffsetSeconds});block=bar=0;selectedCell=selectedEvent=null;render();status('Approximate grid placed source candidates. Unknown cells are not silence.');}catch(e){status(String(e?.message||'Cannot build grid.'));}}
function eventById(id){return state?.events.find(e=>e.id===id)||null;}
function showEvent(id){const e=eventById(id);if(!e)return;selectedEvent=id;$('detail').hidden=false;$('original').textContent='Source '+e.id+' · '+e.label+' · original window '+fmt(e.start)+'–'+fmt(e.end)+' · heuristic confidence '+Math.round(e.confidence*100)+'/100.';$('current').textContent='Original mapping: '+(Number.isInteger(e.originalStep)?'step '+(e.originalStep+1):'unplaced')+'; current: '+(Number.isInteger(e.step)?'step '+(e.step+1):'unplaced')+'; '+e.status+'.';$('dest').max=state.grid.stepCount;$('dest').value=Number.isInteger(e.step)?String(e.step+1):'';$('mute').disabled=e.status!=='included';$('unmute').disabled=e.status!=='muted';$('exclude').disabled=e.status==='excluded';$('restore').disabled=false;$('move').disabled=e.status==='excluded';}
function selectCell(step,lane,cell){selectedCell={step,lane};const all=state.events.filter(e=>e.step===step&&e.label===lane);$('cell').textContent='Step '+(step+1)+' · '+lane+' · '+(all.length?all.length+' source candidate(s); '+(all.some(e=>e.step!==e.originalStep||e.status!=='included')?'edited':'observed'):'unknown (no candidate assigned; not silence).');$('events').replaceChildren(...all.map(e=>button(e.id+' · '+e.status+' · '+fmt(e.start),'Inspect '+e.label+' candidate '+e.id,()=>showEvent(e.id))));if(all.length===1)showEvent(all[0].id);else if(all.some(e=>e.id===selectedEvent))showEvent(selectedEvent);else{selectedEvent=null;$('detail').hidden=true;$('original').textContent='';$('current').textContent='';$('dest').value='';}}
function unplaced(){const host=$('unplaced');host.replaceChildren();const index=new Map(state.events.map(e=>[e.id,e]));const es=state.unplacedEventIds.map(id=>index.get(id)).filter(Boolean);if(!es.length)return;const details=own('details');details.appendChild(own('summary',es.length+' unplaced source candidate(s)'));const list=own('div','','ga-db-actions'),info=own('span');let page=0;function pageView(){list.replaceChildren(...es.slice(page*20,(page+1)*20).map(e=>button(e.id+' · '+e.label+' · '+fmt(e.start),'Inspect unplaced '+e.id,()=>showEvent(e.id))));info.textContent='Page '+(page+1)+' of '+Math.ceil(es.length/20);}details.append(button('Previous','Previous unplaced candidates',()=>{if(page>0)page--;pageView();}),info,button('Next','Next unplaced candidates',()=>{if((page+1)*20<es.length)page++;pageView();}),list);pageView();host.appendChild(details);}
function render(){
 root.GrooveOneFile?.gridChanged();
 if(!state||!issued(report)){clearDraft();sync();return;}
 $('editor').hidden=false;const blocks=state.blocks;$('block-jump').max=blocks.length;block=Math.max(0,Math.min(block,blocks.length-1));const current=blocks[block];
 if(!current){$('grid').replaceChildren();$('page').textContent='No grid steps available';sync();return;}
 const bars=Math.max(1,Math.ceil((current.stepEnd-current.firstStep)/16));bar=Math.max(0,Math.min(bar,bars-1));$('block-jump').value=String(block+1);
 $('page').textContent='Block '+(block+1)+' / '+blocks.length+' · '+fmt(current.start)+'–'+fmt(current.end);$('prev').disabled=block===0;$('next').disabled=block===blocks.length-1;
 $('bars').replaceChildren(...Array.from({length:bars},(_,i)=>{const b=button('Bar '+(block*4+i+1),'Show bar '+(block*4+i+1),()=>{bar=i;selectedCell=null;render();});b.setAttribute('aria-pressed',String(i===bar));return b;}));
 const first=current.firstStep+bar*16,end=Math.min(current.stepEnd,first+16),nodes=[own('span','Band','ga-db-head')];
 for(let s=first;s<first+16;s++)nodes.push(own('span',String(s-first+1),'ga-db-head'));
 const bySlot=new Map();for(const e of state.events){if(Number.isInteger(e.step)&&e.step>=first&&e.step<end){const k=e.step+':'+e.label;if(!bySlot.has(k))bySlot.set(k,[]);bySlot.get(k).push(e);}}
 const cellMap=new Map(current.cells.map(c=>[c.step,c]));
 for(const lane of lanes){nodes.push(own('span',lane,'ga-db-lane'));
  for(let s=first;s<first+16;s++){
   if(s>=end){nodes.push(own('span','—','ga-db-outside'));continue;}
   const c=cellMap.get(s)||{status:'unknown'},events=bySlot.get(s+':'+lane)||[];
   const included=events.filter(e=>e.status==='included').length,edited=events.some(e=>e.step!==e.originalStep||e.status!=='included');
   const confidence=events.length?Math.round(Math.max(...events.map(e=>e.confidence))*100):0;
   const label=events.length?(edited?'◇':'●')+' '+events.length+' · '+confidence:'?';
   const b=button(label,'Step '+(s+1)+' '+lane+': '+(events.length?events.length+' candidates, '+included+' included; highest heuristic score '+confidence+'/100; first source window '+fmt(events[0].start):'unknown, not silence'),()=>{selectCell(s,lane,c);for(const n of $('grid').querySelectorAll?.('button')||[])n.setAttribute('aria-pressed',String(n===b));},'ga-db-step');
   if(events.length)b.title='Highest heuristic score '+confidence+'/100; first source window '+fmt(events[0].start)+'. Open details for all original times.';
   b.setAttribute('aria-pressed',String(selectedCell?.step===s&&selectedCell?.lane===lane));b.dataset.state=events.length?(edited?'edited':'observed'):'unknown';nodes.push(b);
  }
 }
 $('grid').replaceChildren(...nodes);
 if(oneFileKind){const compact=d.getElementById('ga-one-grid');if(compact){const cells=[];for(let s=first;s<end;s++){const es=state.events.filter(e=>e.step===s),included=es.filter(e=>e.status==='included');const b=button((s-first+1)+' · '+(included.length?'●':es.length?'◇':'?'),'Source step '+(s+1)+': '+included.length+' included candidates',()=>{selectedCell=null;$('cell').textContent='Source step '+(s+1)+' · '+es.length+' existing candidate(s).';$('events').replaceChildren(...es.map(e=>button(e.id+' · '+e.label+' · '+e.status,'Inspect source candidate '+e.id,()=>showEvent(e.id))));if(es.length===1)showEvent(es[0].id);else{$('detail').hidden=true;selectedEvent=null;}},'ga-one-step');b.dataset.state=included.length?'observed':es.length?'edited':'unknown';cells.push(b);}compact.replaceChildren(...cells);}
  const edited=state.events.filter(e=>e.step!==e.originalStep||e.status!=='included').length,summary=d.getElementById('ga-one-comparison');if(summary)summary.textContent=edited?edited+' source-marker edit(s). Compare this edited block to the original interval using raw source-sample measurements.':'Ready after an included source clip is edited. No second upload needed.';
 }
 unplaced();if(selectedCell){const c=cellMap.get(selectedCell.step);if(c)selectCell(selectedCell.step,selectedCell.lane,c);else selectedCell=null;}if(!selectedCell){$('cell').textContent='Select a cell to inspect source candidates.';$('events').replaceChildren();}if(selectedEvent)showEvent(selectedEvent);else $('detail').hidden=true;sync();
}
function edit(action){if(!state||!issued(report)||!eventById(selectedEvent))return;const request={eventId:selectedEvent,action};if(action==='move'){const v=Number($('dest').value);if(!Number.isInteger(v)||v<1||v>state.grid.stepCount){status('Choose a valid destination step.');return;}request.step=v-1;}try{state=core.edit(state,request);selectedCell=null;const e=eventById(selectedEvent);if(Number.isInteger(e?.step)){block=Math.floor(e.step/64);bar=Math.floor((e.step%64)/16);selectedCell={step:e.step,lane:e.label};}render();status('Draft updated. Original source observation unchanged.');}catch(e){status(String(e?.message||'Edit rejected.'));}}
function download(){if(!state||!issued(report))return;try{const project=core.exportProject(state,{authorized:true});const blob=new Blob([JSON.stringify(project,null,2)],{type:'application/json'}),url=root.URL.createObjectURL(blob),a=d.createElement('a');a.href=url;a.download='groove-drum-blocks-draft.json';d.body.appendChild(a);try{a.click();}finally{a.remove();root.setTimeout(()=>root.URL.revokeObjectURL(url),1000);}status('Editable review draft downloaded.');}catch(e){status(String(e?.message||'Export rejected.'));}}
bind('inspect',()=>{root.GrooveV4?.showSong('inspect');const p=d.getElementById('song-inspection');if(p){p.open=true;p.scrollIntoView?.({block:'start'});}});bind('build',build);bind('go-block',()=>{if(!state)return;const v=Number($('block-jump').value);if(!Number.isInteger(v)||v<1||v>state.blocks.length){status('Choose a valid block number.');return;}block=v-1;bar=0;selectedCell=null;render();});bind('prev',()=>{block--;bar=0;selectedCell=null;render();});bind('next',()=>{block++;bar=0;selectedCell=null;render();});for(const a of ['move','mute','unmute','exclude','restore'])bind(a,()=>edit(a));bind('export',download);
root.addEventListener('pagehide',clearInspection);clearDraft();sync();
})(globalThis);
