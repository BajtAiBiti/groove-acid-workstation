/* V5 workflow helpers. All writes to musical state stay with the native editors. */
(()=>{
'use strict';
const byId=id=>document.getElementById(id);
function button(label,action){
 const el=document.createElement('button');
 el.type='button';el.textContent=label;el.addEventListener('click',action);return el;
}
const names=['Kick','Snare / clap','Closed hat','Open hat','Rim / percussion'];
function checkLinks(){
 const target=byId('v5-links');
 target.replaceChildren();
 const current=window.GrooveVoiceState?.capture();
 if(!current){target.textContent='Wait for Studio to finish loading.';return;}
 function lane(kind,index,label){
  const device=kind==='drum'?window.GrooveDrumLibrary:window.GroovePolySamples;
  const state=device.getVoice(index);
  const el=document.createElement('div');
  el.textContent=label+' · '+(state.pending?'checking':state.sampleLoaded?'audio present · verify manually':'missing · silent')+' ';
  if(!state.sampleLoaded&&!state.pending)el.append(button('Relink '+label,()=>{
   window.GrooveSampleInventoryUI.open(kind,index);
   byId('v5-destination').textContent='Relink '+label+' · select the original local one-shot, check the destination and choose Load to selected lane.';
  }));
  target.append(el);
 }
 current.drumLibrary?.models.forEach((v,i)=>{if(v==='local-sample')lane('drum',i,names[i]);});
 current.poly.forEach((v,i)=>{if(v.sound==='local-sample')lane('poly',i,'Polymeter '+(i+1));});
 if(!target.children.length)target.textContent='No local one-shots requested by the current drum or poly lanes.';
}
const note=document.createElement('p');note.id='v5-destination';note.setAttribute('role','status');
byId('ga-library-title').after(note);
byId('ga-library-lane').addEventListener('change',()=>note.textContent='');
byId('ga-library-panel').addEventListener('toggle',()=>{if(!byId('ga-library-panel').open)note.textContent='';});
byId('v5-refresh').onclick=checkLinks;
byId('ga-project-panel').addEventListener('toggle',e=>{if(e.target.open)checkLinks();});
byId('ga-project-load').addEventListener('click',()=>queueMicrotask(checkLinks));
byId('ga-project-open')?.addEventListener('click',()=>queueMicrotask(checkLinks));

// Compact grid navigation uses only the existing editor's issued candidates.
const grid=byId('ga-one-grid'),status=byId('v5-review-status');
let selected=null;
function update(){
 const cells=[...grid.querySelectorAll('button')],known=cells.filter(x=>x.dataset.state!=='unknown');
 if(!cells.includes(selected)){
  const step=selected?.getAttribute('aria-label')?.split(':')[0];
  selected=step?cells.find(c=>c.getAttribute('aria-label')?.split(':')[0]===step)||null:null;
 }
 for(const cell of cells)cell.classList.toggle('v5-selected',cell===selected);
 status.textContent=known.length+' observed or edited · '+(cells.length-known.length)+' unknown on this page'+
  (selected?' · '+selected.getAttribute('aria-label'):'');
 for(const id of ['v5-next','v5-prev'])byId(id).disabled=!known.length;
}
grid.addEventListener('click',e=>{selected=e.target.closest('button');update();},true);
new MutationObserver(update).observe(grid,{childList:true});
for(const [id,delta] of [['v5-next',1],['v5-prev',-1]]){
 byId(id).onclick=event=>{
   if(!event.isTrusted)return;
  const cells=[...grid.querySelectorAll('button')];
  let i=selected?cells.indexOf(selected):delta>0?-1:0;
  for(let n=0;n<cells.length;n++){
   i=(i+delta+cells.length)%cells.length;
   if(cells[i].dataset.state!=='unknown'){selected=cells[i];update();selected.dispatchEvent(new CustomEvent("v5-review",{detail:event}));cells[i].focus({preventScroll:true});break;}
  }
 };
}
update();
const guide=document.createElement('dialog');guide.id='v5-guide';
guide.setAttribute('aria-labelledby','v5-guide-title');
guide.innerHTML=`<h2 id="v5-guide-title">Studio field guide</h2>
<p><b>01 · Shape a hit</b><br>Drums → Instrument → Step. Velocity changes one step. Tune and decay affect the lane. Tune changes pitch and duration together. Decay above 100% cannot extend a recording.</p>
<p><b>02 · Compare a source</b><br>Load Sample Library → confirm permission → Index. In Song Workbench choose the recording type and confirm a local file. Select an observation, match its original clip, then filter the shortlist. A question mark means unclassified. Fidelity keeps the original there.</p>
<p><b>03 · Compare processed hits</b><br>Choose a destination lane and preview adjustments. Aim for duration ×1 and RMS difference 0 dB. Compare band and envelope differences separately. Lower distance is closer, never a confidence percentage. Preview does not apply changes.</p>
<p><b>04 · Keep a session</b><br>Save the stopped original through Project JSON before leaving it. Verify the same authorized file on restore. Use Project JSON for patterns, scenes, arranger and setlist. A patch alone does not save the project. Open the project and check Local audio links to reselect files.</p>`;
guide.append(button('Back to console',()=>guide.close()));document.body.append(guide);
function mount(){
 const slot=byId('v2-live-slot')||document.querySelector('.machine-brand');
 if(slot&&!byId('v5-guide-open')){
  const trigger=button('Field guide',()=>guide.showModal());trigger.id='v5-guide-open';slot.append(trigger);
 }
}
window.addEventListener('load',mount);mount();
})();
