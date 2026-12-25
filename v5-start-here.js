/* V5 Start Here: explicit UI orientation only. No transport, model or pattern changes. */
(function(root){
  'use strict';
  const doc=root.document;if(!doc||root.GrooveStartHere)return;
  const storageKey='ga.start-here.v5.progress';
  const STEPS=Object.freeze([
    {id:'orientation',title:'1 · Find your way around',description:'Keep transport stopped while learning. Studio is for instruments; Mixer & FX is for levels and effects; Song Workbench is for your existing recordings; Learn & resources is for lessons, projects and local samples. Open Controls to see the same native sliders in one place.',links:[['Studio transport','#playBtn'],['Command Center','#v2-command-center'],['Find any module','#v2-workspace .v2-workspace-directory']]},
    {id:'drum-sound',title:'2 · Choose sounds without replacing your rhythm',description:'Drum Preset can replace the drum grid and tempo. The Sound button next to a lane changes that instrument’s timbre instead. A sound model is not a pattern. Inspect a lane and its current sound without changing your project unless you choose to.',links:[['Drum Preset (locate only)','#drumPreset'],['Kick Sound picker (locate only)','#drumLanes .v4-sound-pick[data-v4-kind="drum"][data-v4-index="0"]'],['Drum grid','#drumLanes']]},
    {id:'step-editor',title:'3 · Find the exact drum step',description:'Instrument and Step select the target in the drum editor. Clicking the grid toggles a hit, but does not necessarily select that step for velocity editing. Check the editor’s status before changing velocity. Tune and Decay affect the selected voice, not just one hit.',links:[['Instrument selector','#drumEditVoice'],['Step selector','#drumEditStep'],['Velocity control','#drumEditVel'],['Step status','#drumEditStatus']]},
    {id:'synth-mixer',title:'4 · Understand timbre, pattern and loudness',description:'The 303 and Polymeter sound buttons change timbre independently of the sequencer. A synth preset may change the pattern, so inspect its label before choosing. Mixer channels have individual level, EQ, mute and solo; Master adjusts final output.',links:[['303 sound picker (locate only)','#tab-acid .v4-sound-pick[data-v4-kind="acid"]'],['303 envelope','#v2-303-envMod'],['Polymeter sound picker (locate only)','#polyLanes .v4-sound-pick[data-v4-kind="poly"][data-v4-index="0"]'],['Individual mixer','#grooveMixer'],['Master volume','#vol']]},
    {id:'scenes',title:'5 · Recognize scenes and arrangements',description:'A–H scenes are snapshots of supported patterns. Store to Active Slot overwrites that scene, so choose an intended slot and save your work before experimenting. Empty slots are not new patterns. The arranger orders scenes into blocks; it does not generate a song.',links:[['A–H scenes','#patGrid'],['Store control (locate only)','#patStoreBtn'],['Song arranger','#songArrangerDock']]},
    {id:'sources',title:'6 · Relink your own audio sources',description:'A local one-shot is an existing short instrumental or percussion sample that you own or may use. Selecting a source does not start playback. Library names and labels are only hints, not confirmed instruments. Existing recordings belong in Song Workbench; mixed slices stay mixed. No missing audio is filled in.',links:[['Load Sample Library (locate only)','#ga-library-open'],['One-file recording import','#ga-one-file'],['Local library matcher','#ga-library-match-panel']]},
    {id:'save',title:'7 · Save and reopen a portable project',description:'Portable Project JSON saves supported voice settings, patterns, scenes and arranger/setlist metadata. It is not a complete audio project and does not include local source files, paths or every effect. Keep the original audio separately; after opening a validated JSON, relink authorized local sources. The replacement controls require your confirmation and never autoplay.',links:[['Save Portable Project JSON (locate only)','#ga-project-save'],['Validate a JSON (locate only)','#ga-project-validate'],['Mobile Live entry (locate only)','#mobile-live-open']]}
  ].map(s=>Object.freeze({...s,links:Object.freeze(s.links.map(Object.freeze))})));
  const MAP=Object.freeze([
    ['◷','Tempo','Original BPM, beats per minute.','#bpm'],['↔','Swing','Shifts alternating step timing.','#swing'],['◖','Master','Final output level.','#vol'],['▥','Drum machine','Original editable step grid, not a sound picker.','#drumLanes'],['●','Velocity','Target selected instrument and step; strength of existing hit.','#drumEditVel'],['≋','303 envelope','Filter envelope movement; not new notes.','#v2-303-envMod'],['☷','Mixer','Independent sound/channel levels, pans and EQ.','#grooveMixer'],['✦','FX rack','Existing effects and parameters.','#fx-rack'],['◎','Command Center','Live proxies for original sliders, not separate settings.','#v2-command-center'],['◉','Live console','Open with your own action; no automatic playback.','#mobile-live-open'],['?','Function tutorial','Long explanations and section lessons.','#v3-tutorial-context'],['▤','Project JSON','Supported portable state; audio files excluded.','#ga-project-open']
  ].map(Object.freeze));
  let done=new Set(),dialog,launch,status,list,anchor,locating=false,marked;
  const el=(tag,text='',attrs={})=>{const n=doc.createElement(tag);if(text)n.textContent=text;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
  const validIds=new Set(STEPS.map(s=>s.id));
  function readProgress(){try{const saved=JSON.parse(root.localStorage.getItem(storageKey)||'[]');if(Array.isArray(saved))done=new Set(saved.filter(id=>typeof id==='string'&&validIds.has(id)));}catch{done=new Set();}}
  function saveProgress(){try{root.localStorage.setItem(storageKey,JSON.stringify([...done]));}catch{/* Preferences remain in this session. */}}
  function setText(node,value){if(node&&node.textContent!==value)node.textContent=value;}
  function button(label,fn,attrs={}){const b=el('button',label,{type:'button',...attrs});b.addEventListener('click',event=>{if(event.isTrusted&&!b.disabled)fn(event);});return b;}
  function update(){
    setText(status,done.size+' of '+STEPS.length+' steps marked complete');
    setText(launch,'? Start Here · '+done.size+'/'+STEPS.length);
    for(const b of list.querySelectorAll('[data-v5-step]')){const checked=done.has(b.dataset.v5Step);b.setAttribute('aria-pressed',String(checked));setText(b,checked?'✓ Complete — mark incomplete':'Mark complete');}
  }
  function clearMark(){if(marked){marked.classList.remove('v5-located');marked=null;}}
  function locate(selector){
    const target=doc.querySelector(selector);if(!target){setText(status,'That control is not available in this build. No setting changed.');return false;}
    // Reveal only existing banks, tabs or disclosures. Do not click the target.
    root.GrooveV4?.reveal?.(target);
    if(!target.getClientRects?.().length){setText(status,'This control is currently hidden. Open its existing module first. No setting changed.');return false;}
    locating=true;dialog.close();clearMark();marked=target;target.classList.add('v5-located');
    target.scrollIntoView?.({block:'center',inline:'nearest',behavior:'instant'});
    const had=target.hasAttribute('tabindex');if(!had&&target.tabIndex<0)target.setAttribute('tabindex','-1');
    try{target.focus?.({preventScroll:true});}finally{if(!had&&target.getAttribute('tabindex')==='-1')target.removeAttribute('tabindex');}
    root.setTimeout(()=>{if(marked===target)clearMark();},4000);return true;
  }
  function open(){if(!dialog?.open){clearMark();anchor=doc.activeElement;locating=false;dialog.showModal();update();}}
  function mount(){
    if(dialog)return;const nav=doc.getElementById('v4-bank-nav');if(!nav)return;
    dialog=el('dialog','',{id:'v5-start-here', 'aria-labelledby':'v5-start-title'});if(typeof dialog.showModal!=='function'){dialog=null;return;}
    readProgress();launch=button('? Start Here',open,{id:'v5-start-open','aria-haspopup':'dialog','aria-controls':'v5-start-here'});nav.appendChild(launch);
    const header=el('header');header.append(el('h2','Start Here · Learn your workstation',{id:'v5-start-title'}),button('Close',()=>dialog.close()));dialog.appendChild(header);
    dialog.append(el('p','A short self-guided orientation. Locate opens the existing control but never activates it. Complete each step when you understand it; progress is just a browser preference, not project state.'));
    status=el('p','',{role:'status','aria-live':'polite',class:'v5-start-status'});dialog.appendChild(status);
    list=el('ol','',{class:'v5-start-steps'});
    for(const step of STEPS){const item=el('li');const h=el('h3',step.title);const desc=el('p',step.description);const links=el('div','',{class:'v5-start-links'});for(const [name,selector] of step.links)links.appendChild(button('↗ '+name,()=>locate(selector)));const mark=button('Mark complete',()=>{if(done.has(step.id))done.delete(step.id);else done.add(step.id);saveProgress();update();},{'data-v5-step':step.id,'aria-pressed':'false','aria-label':'Completion: '+step.title});item.append(h,desc,links,mark);list.appendChild(item);}
    dialog.appendChild(list);
    const map=el('details','',{class:'v5-start-map'});map.appendChild(el('summary','Control map · symbols and functions'));
    const mapList=el('div','',{class:'v5-start-map-grid'});for(const [symbol,name,description,selector] of MAP){const box=el('article');box.append(el('h3',symbol+' '+name),el('p',description),button('↗ Locate '+name,()=>locate(selector)));mapList.appendChild(box);}map.appendChild(mapList);dialog.appendChild(map);
    dialog.appendChild(button('Reset checklist only',()=>{done.clear();saveProgress();update();}));
    dialog.addEventListener('close',()=>{if(!locating)anchor?.focus?.({preventScroll:true});locating=false;});doc.body.appendChild(dialog);update();
  }
  // Install before legacy shortcut capture. Native dialog Escape and Tab remain.
  root.addEventListener('keydown',event=>{if(dialog?.open||event.target?.closest?.('#v5-start-open,#v5-start-here'))event.stopImmediatePropagation();},true);
  if(doc.readyState==='complete')root.setTimeout(mount,0);else root.addEventListener('load',()=>root.setTimeout(mount,0),{once:true});
  root.GrooveStartHere=Object.freeze({getProgress:()=>Object.freeze({complete:Object.freeze([...done]),total:STEPS.length})});
})(globalThis);
