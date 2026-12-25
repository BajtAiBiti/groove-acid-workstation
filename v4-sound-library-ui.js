/* V4 Sound Library: instrument-level choices; no audition, notes, patterns,
   playback starts, sample generation, network access or duplicate engine state.
   Load before original keyboard capture handlers. */
(function(root){
  'use strict';
  const doc=root.document;
  if(!doc||root.GrooveSoundLibraryUI)return;
  const DRUM_NAMES=['Kick','Snare / clap','Closed hat','Open hat','Percussion'];
  const POLY_SOUNDS=new Set(['pluck','fm','chord','acidhigh','perc','local-sample']);
  const get=id=>doc.getElementById(id);
  const own=(tag,text='',attrs={})=>{const el=doc.createElement(tag);if(text)el.textContent=text;for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el;};
  const write=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
  const dispatch=(el,type)=>el.dispatchEvent(new Event(type,{bubbles:true}));
  let dialog,title,body,status,closeBtn,active=null,lastAnchor=null,timer=null,queued=false;
  let syncers=[],viewEpoch=0;
  const live=el=>el?.isConnected&&!el.disabled&&!el.matches?.(':disabled');
  const getPolyLane=i=>doc.querySelectorAll('#polyLanes > .poly-lane')[i];
  const getSampleLane=i=>doc.querySelectorAll('#samplerSlots > .poly-lane')[i];
  const polySelect=i=>Array.from(getPolyLane(i)?.querySelectorAll('select')||[])
    .find(el=>/^changePolySound\(/.test(el.getAttribute('onchange')||''));
  const sampleControl=(i,name)=>Array.from(getSampleLane(i)?.querySelectorAll('input')||[])
    .find(el=>el.getAttribute(name==='pitch'?'oninput':'onchange')?.includes("'"+name+"'"));
  function button(text,fn,attrs={}){
    const b=own('button',text,{type:'button',...attrs});
    b.addEventListener('click',event=>{if(event.isTrusted&&!b.disabled)fn(event);});
    return b;
  }
  function same(kind,index){return !!active&&active.kind===kind&&active.index===index&&dialog?.open;}
  function stopTimer(){if(timer!==null){root.clearInterval(timer);timer=null;}}
  function refresh(){syncers.forEach(fn=>{try{fn();}catch{}});}
  function trigger(kind,index){return Array.from(doc.querySelectorAll('.v4-sound-pick')).find(b=>b.dataset.v4Kind===kind&&b.dataset.v4Index===String(index));}
  function close(){if(dialog?.open)dialog.close();}
  root.addEventListener('keydown',event=>{
    if(dialog?.open||event.target?.closest?.('.v4-sound-pick'))event.stopImmediatePropagation();
  },true);
  function open(kind,index=0,anchor=null){
    if(!['drum','acid','poly','chord','sample'].includes(kind)||!Number.isInteger(index)||index<0||
       (kind==='drum'&&index>=5)||(kind==='poly'&&index>=3)||(kind==='sample'&&index>=4))return false;
    if(!dialog||typeof dialog.showModal!=='function')return false;
    lastAnchor=anchor||trigger(kind,index);
    active={kind,index};
    write(status,'Selecting or loading a sound never starts playback.');
    draw();
    if(!dialog.open)dialog.showModal();
    stopTimer();timer=root.setInterval(refresh,200);
    closeBtn.focus?.();return true;
  }
  function heading(text,parent=body){const h=own('h3',text);parent.appendChild(h);return h;}
  function range(parent,label,sourceFn,unit=''){
    const wrapper=own('label','',{class:'v4-sound-range'});
    const caption=own('span',label);
    const out=own('output','');caption.appendChild(out);
    const input=own('input','',{type:'range','data-v4-sound-proxy':'true','aria-label':label});
    wrapper.append(caption,input);parent.appendChild(wrapper);
    function sync(){
      const source=sourceFn();
      input.disabled=!live(source);
      if(!source){write(out,'Unavailable');return;}
      input.min=source.min;input.max=source.max;input.step=source.step;
      if(input.value!==source.value)input.value=source.value;
      write(out,source.value+(unit?' '+unit:''));input.setAttribute('aria-valuetext',out.textContent);
    }
    function forward(event){
      event.stopPropagation();
      if(!event.isTrusted||!dialog.open)return;
      const source=sourceFn();if(!live(source))return;
      source.value=input.value;dispatch(source,event.type);sync();
    }
    input.addEventListener('input',forward);input.addEventListener('change',forward);
    syncers.push(sync);sync();
  }
  function choose(parent,label,sourceFn,allowed=null){
    const source=sourceFn();heading(label,parent);
    if(!source){parent.appendChild(own('p','This instrument choice is not available in this build.'));return;}
    const group=own('div','',{class:'v4-sound-options','aria-label':label});
    const options=Array.from(source.options||[]).filter(opt=>!allowed||allowed.has(opt.value));
    if(!options.length){parent.appendChild(own('p','No sound choices available.'));return;}
    const sync=[];
    for(const opt of options){
      const value=opt.value;
      const b=button(opt.textContent||value,()=>{
        const s=sourceFn();if(!live(s)||!Array.from(s.options||[]).some(o=>o.value===value))return;
        if(s.value!==value){s.value=value;dispatch(s,'change');}
        refresh();
      },{class:'v4-sound-choice','aria-pressed':'false'});
      group.appendChild(b);
      sync.push(()=>{const s=sourceFn();b.disabled=!live(s);b.setAttribute('aria-pressed',String(s?.value===value));});
    }
    parent.appendChild(group);const update=()=>sync.forEach(fn=>fn());syncers.push(update);update();
  }
  function checkbox(parent,label,sourceFn){
    const wrap=own('label',label,{class:'v4-sound-check'});
    const input=own('input','',{type:'checkbox','data-v4-sound-proxy':'true','aria-label':label});wrap.appendChild(input);parent.appendChild(wrap);
    const sync=()=>{const s=sourceFn();input.disabled=!live(s);input.checked=!!s?.checked;};
    input.addEventListener('change',e=>{e.stopPropagation();if(!e.isTrusted||!dialog.open)return;const s=sourceFn();if(live(s)){s.checked=input.checked;dispatch(s,'change');}sync();});
    syncers.push(sync);sync();
  }
  function localOneShot(parent,kind,index,api){
    const epoch=viewEpoch,isCurrent=()=>same(kind,index)&&viewEpoch===epoch;
    heading('Your local one-shot',parent);
    if(typeof api?.loadOneShot!=='function'||typeof api?.clearOneShot!=='function'){
      parent.appendChild(own('p','Local one-shot loading is not available in this build.'));return;
    }
    const note=own('p',kind==='drum'?
      'Choose a drum-only, vocal-free one-shot you own or have permission to use. Standard WAV/MP3, up to 2 MiB and 3 seconds. Stop Studio and exit Import before loading. Selecting or loading does not play it.':
      'Choose an instrumental/percussion one-shot you own or have permission to use, with no vocals or mix. WAV/MP3, up to 2 MiB and 3 seconds. Stop Studio and exit Import before loading. Loading does not play it.');
    const current=own('p','',{class:'v4-sound-local-status',role:'status'});
    const fileLabel=own('label','Local recording',{class:'v4-sound-file'});
    const file=own('input','',{type:'file',accept:'.wav,.mp3,audio/wav,audio/mpeg','data-v4-sound-proxy':'true'});
    fileLabel.appendChild(file);
    const permissionLabel=own('label',' I own this one-shot or have permission to use it'+(kind==='drum'?'; it contains no vocals.':'; it is an instrumental/percussion one-shot, not a vocal or mix.'),{class:'v4-sound-permission'});
    const permit=own('input','',{type:'checkbox','data-v4-sound-proxy':'true'});
    permissionLabel.insertBefore(permit,permissionLabel.firstChild);
    let pending=false;
    const load=button('Load local one-shot',async()=>{
      const selected=file.files?.[0];
      if(!permit.checked||!selected||selected.size>2*1024*1024||pending||!isCurrent())return;
      pending=true;sync();write(status,'Loading local one-shot (no playback)…');
      try{
        const ok=await api.loadOneShot(index,selected,{authorized:true});
        if(isCurrent()){draw();write(status,ok===true?'Local one-shot loaded. No playback started.':'Load was cancelled or not applied.');}
      }catch(error){
        if(isCurrent())write(status,error?.message||'Could not load this local recording.');
      }finally{pending=false;if(isCurrent())refresh();}
    });
    const use=kind==='drum'?button('Use loaded one-shot',()=>{
      if(!isCurrent()||!api.getVoice?.(index)?.sampleLoaded||api.getVoice(index).pending)return;
      try{if(api.setModel(index,'local-sample')){refresh();write(status,'Previously authorized one-shot selected. No playback started.');}else write(status,'No authorized local one-shot available.');}
      catch(error){write(status,error?.message||'Could not select the loaded local source.');}
    }):null;
    const clear=button('Clear local one-shot',()=>{
      if(!isCurrent())return;
      try{api.clearOneShot(index);draw();write(status,'Local source cleared. A local-sample model stays silent until another file is loaded.');}
      catch(error){write(status,error?.message||'Could not clear this local source.');}
    });
    function sync(){
      const v=api.getVoice?.(index);
      const loaded=!!(v?.sampleLoaded??v?.loaded),busy=!!(v?.pending||pending);
      const duration=Number(v?.sampleDuration??v?.duration);
      write(current,busy?'Loading local source…':loaded?'Local one-shot loaded'+(Number.isFinite(duration)&&duration>0?' · '+duration.toFixed(2)+' s':'')+(kind==='drum'?(v?.modelId==='local-sample'?' · selected':' · retained, not selected'):''):(v?.modelId==='local-sample'?'Local source unavailable; lane stays silent.':'No local one-shot loaded.'));
      if(use)use.disabled=busy||!loaded||v?.modelId==='local-sample';
      load.disabled=busy||!permit.checked||!file.files?.[0]||file.files[0].size>2*1024*1024;
      clear.disabled=!loaded&&!busy;
    }
    file.addEventListener('change',()=>{if(pending)api.clearOneShot(index);permit.checked=false;sync();if(file.files?.[0]?.size>2*1024*1024)write(status,'Choose a local one-shot no larger than 2 MiB.');});
    permit.addEventListener('change',()=>{if(!permit.checked&&pending)api.clearOneShot(index);sync();});
    const row=own('div','',{class:'v4-sound-actions'});row.append(load);if(use)row.appendChild(use);row.appendChild(clear);
    if(root.GrooveSampleInventoryUI?.open){const browse=button('Browse local sample library',()=>{close();root.GrooveSampleInventoryUI.open(kind,index);});row.appendChild(browse);}
    parent.append(note,current,fileLabel,permissionLabel,row,own('p','Permission applies to the selected file. Clear local one-shot removes a previously authorized source.'));
    const panelSync=sync;syncers.push(panelSync);sync();
  }
  function drum(index){
    const api=root.GrooveDrumLibrary;
    write(title,DRUM_NAMES[index]+' · Sound Library');
    if(!api?.modelsForVoice||!api?.setModel||!api?.getVoice){body.appendChild(own('p','Drum library is not available in this build.'));return;}
    const selected=own('p','',{class:'v4-sound-current',role:'status'});body.appendChild(selected);
    heading('Drum sound families');
    body.appendChild(own('p','Synth-modeled hardware-inspired voices, not original factory samples. Selecting a modeled voice retains an authorized local one-shot in memory until you clear it; it does not play in that model. Rhythm and step settings stay unchanged.'));
    const grid=own('div','',{class:'v4-sound-options'});
    const models=api.modelsForVoice(index)||[];
    const updates=[];
    for(const model of models){
      if(!model||typeof model.id!=='string'||model.id==='local-sample')continue;
      const card=own('div','',{class:'v4-sound-model'});
      const use=button(model.label||model.id,()=>{
        try{if(api.setModel(index,model.id)){refresh();write(status,'Sound selected. Rhythm unchanged; no playback started.');}
          else write(status,'That sound is unavailable for this drum.');}
        catch(error){write(status,error?.message||'Could not select sound.');}
      },{class:'v4-sound-choice','aria-pressed':'false'});
      const description=own('p',model.description||model.family||'');
      card.append(use,description);grid.appendChild(card);
      updates.push(()=>{const v=api.getVoice(index);use.setAttribute('aria-pressed',String(v?.modelId===model.id));use.disabled=!!v?.pending;});
    }
    body.appendChild(grid);
    const update=()=>{const v=api.getVoice(index);write(selected,v?'Current: '+(v.label||v.modelId):'Current sound unavailable.');updates.forEach(fn=>fn());};
    syncers.push(update);update();
    const local=own('section','',{class:'v4-sound-local'});body.appendChild(local);localOneShot(local,'drum',index,api);
  }
  function tonePresets(parent,defs){
    heading('Load tone preset',parent);const group=own('div','',{class:'v4-sound-options'});
    for(const [name,settings] of defs){
      const b=button(name,()=>{
        const controls=Object.entries(settings).map(([id,value])=>({el:get(id),value}));
        if(!controls.every(({el,value})=>live(el)&&(el.tagName==='SELECT'?Array.from(el.options||[]).some(o=>o.value===String(value)):Number.isFinite(Number(value))&&Number(value)>=Number(el.min)&&Number(value)<=Number(el.max)))){write(status,'Tone preset unavailable in this build. No changes applied.');return;}
        for(const {el,value} of controls){el.value=String(value);dispatch(el,el.tagName==='SELECT'?'change':'input');}
        refresh();write(status,'Tone preset loaded. Existing notes and rhythm unchanged.');
      },{class:'v4-sound-choice'});group.appendChild(b);
    }parent.appendChild(group);
  }
  function acid(){
    write(title,'303 Bass · Sound Library');
    body.appendChild(own('p','Change the current voice only. The bass preset, notes, rhythm and slide/accent steps are untouched.'));
    tonePresets(body,[['Round & deep',{waveType:'square',cutoff:650,res:4,drive:1.6,'v2-303-envMod':25,'v2-303-decayMs':230,'v2-303-gate':95}],['Bright acid',{waveType:'sawtooth',cutoff:1600,res:13,drive:3.2,'v2-303-envMod':65,'v2-303-decayMs':140,'v2-303-gate':90}],['Short & dry',{waveType:'square',cutoff:900,res:6,drive:1.8,'v2-303-envMod':35,'v2-303-decayMs':75,'v2-303-gate':50}],['Soft envelope',{waveType:'sawtooth',cutoff:800,res:5,drive:1.4,'v2-303-envMod':20,'v2-303-decayMs':320,'v2-303-gate':100}]]);
    choose(body,'Oscillator waveform',()=>get('waveType'),new Set(['square','sawtooth']));
    const ranges=own('div','',{class:'v4-sound-ranges'});
    for(const [id,label,unit] of [['cutoff','Cutoff','Hz'],['res','Resonance',''],['drive','Drive','×'],
      ['v2-303-envMod','Envelope modulation','%'],['v2-303-decayMs','Filter decay','ms'],['v2-303-accent','Accent depth','%'],
      ['v2-303-slideMs','Slide time','ms'],['v2-303-gate','Gate length','%'],['v2-303-attackMs','Attack','ms'],['v2-303-releaseMs','Release','ms']])
      if(get(id))range(ranges,label,()=>get(id),unit);
    body.appendChild(ranges);
  }
  function poly(index){
    write(title,'Polymeter '+(index+1)+' · Sound Library');
    body.appendChild(own('p','Choose the sound of this lane only. Step count, sequence and arrangement stay unchanged. Local-sample stays silent until a local one-shot is loaded.'));
    choose(body,'Synth voice',()=>polySelect(index),POLY_SOUNDS);
    const local=own('section','',{class:'v4-sound-local'});body.appendChild(local);localOneShot(local,'poly',index,root.GroovePolySamples);
  }
  function chord(){
    write(title,'Chord stabs · Sound Library');
    body.appendChild(own('p','Change timbre and envelope only. The chord progression and rhythm stay unchanged.'));
    tonePresets(body,[['Dark filtered stab',{chordVoice:'dubStab',chordCut:700,chordDec:.24}],['Long warm pad',{chordVoice:'junoPad',chordCut:1700,chordDec:.60}],['Bright keys',{chordVoice:'rhodes',chordCut:2500,chordDec:.33}]]);
    choose(body,'Chord sound',()=>get('chordVoice'),new Set(['dubStab','junoPad','rhodes']));
    const ranges=own('div','',{class:'v4-sound-ranges'});
    for(const [id,label,unit] of [['chordCut','Cutoff','Hz'],['chordDec','Decay','s'],['chordVol','Volume','%']])
      if(get(id))range(ranges,label,()=>get(id),unit);
    body.appendChild(ranges);
  }
  function sample(index){
    write(title,'Sample pad '+(index+1)+' · Sound Library');
    body.appendChild(own('p','Change this existing sample slot’s playback settings without triggering it. Local files must be owned or authorized.'));
    const ranges=own('div','',{class:'v4-sound-ranges'});
    if(sampleControl(index,'pitch'))range(ranges,'Pitch ratio',()=>sampleControl(index,'pitch'),'×');
    if(get('samplerVol'))range(ranges,'All sample pads volume',()=>get('samplerVol'),'%');
    body.appendChild(ranges);
    if(sampleControl(index,'reverse'))checkbox(body,'Reverse this sample',()=>sampleControl(index,'reverse'));
    const permitLabel=own('label',' I own the recording or have permission to load it.',{class:'v4-sound-permission'});
    const permit=own('input','',{type:'checkbox','data-v4-sound-proxy':'true'});permitLabel.insertBefore(permit,permitLabel.firstChild);
    const locate=button('Locate original local sample picker',()=>{
      const input=getSampleLane(index)?.querySelector('input[type="file"]');
      const target=input?.closest('label')||input;
      if(!permit.checked||!target)return;
      close();root.GrooveV4?.reveal(target);
      target.scrollIntoView?.({block:'center',behavior:'auto'});
      target.focus?.({preventScroll:true});
    });
    locate.disabled=true;permit.addEventListener('change',()=>{locate.disabled=!permit.checked;});
    body.append(permitLabel,locate,own('p','The existing slot file picker handles selection. Opening this library does not choose, load or play a recording.'));
  }
  function draw(){
    viewEpoch++;syncers=[];body.replaceChildren();if(!active)return;
    const {kind,index}=active;
    ({drum:()=>drum(index),acid,poly:()=>poly(index),chord,sample:()=>sample(index)})[kind]();
  }
  function addTrigger(anchor,kind,index,name){
    if(!anchor||!anchor.parentNode)return;
    const host=anchor.parentNode;
    if(Array.from(host.querySelectorAll('.v4-sound-pick')).some(b=>b.dataset.v4Kind===kind&&b.dataset.v4Index===String(index)))return;
    const b=button('Sound',()=>open(kind,index,b),{class:'v4-sound-pick','data-v4-kind':kind,'data-v4-index':index,
      'aria-label':'Choose '+name+' sound','aria-haspopup':'dialog'});
    host.insertBefore(b,anchor.nextSibling);
  }
  function attach(){
    queued=false;
    doc.querySelectorAll('#drumLanes .lane-head').forEach((head,index)=>{if(index<5)addTrigger(head.querySelector('span')||head.firstElementChild,'drum',index,DRUM_NAMES[index]);});
    doc.querySelectorAll('#polyLanes > .poly-lane').forEach((lane,index)=>{if(index<3)addTrigger(lane.querySelector('strong'),'poly',index,'Polymeter '+(index+1));});
    const acidHeader=doc.querySelector('#tab-acid .module-title h2');addTrigger(acidHeader,'acid',0,'303 Bass');
    const chordAnchor=get('chordVoice')?.closest('label');addTrigger(chordAnchor,'chord',0,'Chord');
    doc.querySelectorAll('#samplerSlots > .poly-lane').forEach((lane,index)=>{if(index<4)addTrigger(lane.querySelector('button[onclick^="fireSamplePad"]'),'sample',index,'Sample '+(index+1));});
  }
  function mount(){
    if(dialog||get('v4-sound-library'))return;
    dialog=own('dialog','',{id:'v4-sound-library','aria-labelledby':'v4-sound-title'});
    if(typeof dialog.showModal!=='function')return;
    const header=own('header','',{class:'v4-sound-header'});
    title=own('h2','Sound Library',{id:'v4-sound-title'});
    closeBtn=button('Close',close);header.append(title,closeBtn);
    status=own('p','Selecting or loading a sound never starts playback.',{role:'status',class:'v4-sound-status'});
    body=own('div','',{class:'v4-sound-body'});dialog.append(header,status,body);doc.body.appendChild(dialog);
    dialog.addEventListener('close',()=>{stopTimer();const {kind,index}=active||{};viewEpoch++;syncers=[];active=null;body.replaceChildren();
      const anchor=lastAnchor?.isConnected?lastAnchor:trigger(kind,index);anchor?.focus?.({preventScroll:true});lastAnchor=null;});
    attach();
    const observer=new MutationObserver(records=>{
      if(queued)return;
      const relevant=records.some(r=>r.target?.closest?.('#drumLanes,#polyLanes,#samplerSlots')||
        [...r.addedNodes].some(n=>n.nodeType===1&&!n.matches?.('.v4-sound-pick')&&
          (n.matches?.('#tab-acid,#tab-chords,#tab-samples,#drumLanes,#polyLanes,#samplerSlots')||n.querySelector?.('#tab-acid,#tab-chords,#tab-samples,#drumLanes,#polyLanes,#samplerSlots'))));
      if(relevant){queued=true;root.requestAnimationFrame(attach);}
    });
    observer.observe(doc.body,{subtree:true,childList:true});
  }
  root.GrooveSoundLibraryUI=Object.freeze({open});
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})(globalThis);
