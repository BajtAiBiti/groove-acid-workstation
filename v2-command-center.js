/* V2 Command Center: live proxies for canonical native range inputs.
   Load before original keyboard handlers. No audio, DSP or transport actions.
   A right click is intercepted only on a registered range/its rotary face. */
(function(root){
  'use strict';
  const doc=root.document;
  if(!doc)return;
  const GROUPS=[
    ['Global','◎'],['Drums','▥'],['303','≋'],['Poly','▧'],['Mixer','☷'],['FX','✦'],
    ['Samples / Chords','♪'],['Other','⋯'],['Favorites','★']
  ];
  // Map key: legend navigation selects a CC group only, never a sound or effect.
  const LEGEND={
    Global:['BPM — beats per minute (tempo); Swing % — timing offset; Master % — final output level.','▶ / ■ — play / stop; % = relative amount, × = multiplier.'],
    Drums:['● / step cell — active hit; Velocity % — hit strength; Tune st — drum pitch in semitones.','Decay % — how long a drum rings; Kick accent / Hat ghost — groove-level emphasis; M / S — mute / solo.'],
    '303':['Cutoff Hz — filter brightness; Res / Q — emphasizes the filter edge; Drive × — saturation.','Env % / Decay ms — filter movement and settling; A / Accent — emphasized note; S / Slide — glide between notes.','Tune st / ct — pitch; Gate % — note length; Attack / Release ms — onset and ending.'],
    Poly:['Poly — independent step-cycle lengths; ABAC / ABAD — arrangement sections; M / S — mute / solo.'],
    Mixer:['Level % — channel loudness; Pan L/R — stereo position; M / S — mute / solo.','EQ Low/Mid/High dB — bass, middle and treble boost/cut; Q — EQ width; Limiter dB — peak threshold, not a clipping guarantee.'],
    FX:['Dub delay — echo; Mix % — effect amount; DJ filter — center bypass, left low-pass, right high-pass.','Sidechain — volume ducking; Depth % / recovery — amount and recovery speed; Tape Wow — pitch drift; Vinyl — crackle.','Granular — grain cloud; Size / Shimmer / Tone — grain length, octave layer, brightness; Freeze — hold cloud.','Loop — repeat captured audio; Half — half-speed; Reverse — backward buffer; Brake — spin-down; Stutter 1/4…1/32 — repeat divisions.'],
    'Samples / Chords':['Pitch × — sample playback ratio; Level % — volume; Cutoff Hz / Decay s — chord brightness and tail.'],
    Other:['⋯ Actions — context menu for a control; ↗ Locate original — jump to the real control; ↺ Reset — restore its verified default when available.'],
    Favorites:['★ / ☆ — saved favorite / remove favorite; favorites are shortcuts, not a new sound or duplicate state.']
  };
  // Fixed defaults verified from original product controls/specs; never infer a
  // contextual default from the current value or dynamically generated markup.
  const KNOWN={
    bpm:['Tempo','BPM','Changes sequencer tempo, in beats per minute.',122],
    swing:['Swing','%','Shifts alternating steps later for rhythmic feel.',54],
    vol:['Master volume','%','Adjusts final output level.',75],
    hatGhostVel:['Hat ghost velocity','%','Sets the level of ghost hi-hat steps.',40],
    kickAccVel:['Kick accent velocity','%','Sets the accented kick level.',95],
    cutoff:['Cutoff','Hz','Sets the 303 low-pass filter cutoff.',1100],
    res:['Resonance','','Emphasizes the frequency around the 303 filter cutoff.',8],
    drive:['Drive','×','Adjusts 303 waveshaper saturation amount.',2.2],
    'v2-303-tuneSemitones':['Tune','st','Transposes the 303 oscillator in semitones.',0],
    'v2-303-fineCents':['Fine tune','ct','Fine-adjusts the 303 oscillator pitch.',0],
    'v2-303-envMod':['Envelope modulation','%','Controls depth of the 303 filter envelope.',40],
    'v2-303-decayMs':['Filter decay','ms','Changes how quickly the 303 filter envelope settles.',160],
    'v2-303-accent':['Accent depth','%','Sets the filter and level boost of accented 303 notes.',65],
    'v2-303-slideMs':['Slide time','ms','Sets the glide time between slide-marked notes.',90],
    'v2-303-gate':['Gate length','%','Sets the length of a 303 note relative to a step.',95],
    'v2-303-attackMs':['Attack','ms','Sets the initial 303 gain ramp time.',3],
    'v2-303-releaseMs':['Release','ms','Sets the final 303 gain ramp time.',24],
    drumEditVel:['Selected drum velocity','%','Adjusts the velocity for the currently selected drum step or voice.'],
    drumEditTune:['Selected drum tune','st','Changes the currently selected drum voice tuning.'],
    drumEditDecay:['Selected drum decay','%','Changes decay of the currently selected drum voice.'],
    djFilterKnob:['DJ filter','','Center is bypass; left is low-pass and right is high-pass.',0],
    dubDelayMix:['Dub delay mix','%','Sets wet level of the existing dub delay.'],
    lfo303Depth:['303 LFO depth','%','Sets depth of the acid filter modulation.'],
    macroCrossfader:['Macro crossfader','%','Interpolates the existing macro-morph settings.'],
    scDepth:['Sidechain depth','%','Adjusts the existing sidechain ducking amount.'],
    samplerVol:['Sampler volume','%','Adjusts volume of the existing sample pads.',95],
    chordCut:['Chord cutoff','Hz','Adjusts filter cutoff for chord stabs.'],
    chordDec:['Chord decay','s','Adjusts chord stab envelope decay.'],
    chordVol:['Chord volume','%','Adjusts level of chord stabs.'],
    eqLowGain:['Low EQ','dB','Adjusts master low-shelf equalization.'],
    eqMidFreq:['Mid EQ frequency','Hz','Chooses frequency of the master mid EQ.'],
    eqMidGain:['Mid EQ gain','dB','Adjusts gain of the master mid EQ.'],
    eqMidQ:['Mid EQ Q','','Adjusts width of the master mid EQ.'],
    eqHighGain:['High EQ','dB','Adjusts master high-shelf equalization.'],
    limCeiling:['Limiter ceiling','dB','Adjusts the existing master limiter threshold.'],
    tapeWow:['Tape wow','%','Adjusts the tape effect modulation.'],
    tapeVinyl:['Vinyl amount','%','Adjusts the existing vinyl effect level.'],
    'gran-mix':['Granular mix','%','Adjusts the balance of the existing granular effect.'],
    'gran-size':['Granular size','%','Adjusts the grain size control.'],
    'gran-shimmer':['Granular shimmer','%','Adjusts the existing shimmer effect control.'],
    'gran-tone':['Granular tone','Hz','Adjusts the granular effect tone cutoff.']
  };
  const idOf=el=>el?.id||'';
  const own=(tag,text='',attrs={})=>{
    const el=doc.createElement(tag);if(text)el.textContent=text;
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
    return el;
  };
  const write=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
  const isRange=el=>el?.tagName==='INPUT'&&el.type==='range';
  const uniqueIds=new WeakMap();let uid=0;
  function anonymous(el){if(!uniqueIds.has(el))uniqueIds.set(el,++uid);return uniqueIds.get(el);}
  function mixerInfo(id,label){
    if(/^bus[A-Za-z]+Vol$/.test(id))return [label||id.replace(/^bus|Vol$/g,'')+' bus','%','Adjusts level of this mixer bus.',100];
    const m=id.match(/^mix(.+?)(Level|Pan|Low|High)$/);
    if(!m)return null;
    return [label||m[1]+' '+m[2],m[2]==='Level'?'%':m[2]==='Pan'?'':'dB',
      {Level:'Adjusts level of this mixer channel.',Pan:'Positions this mixer channel left or right.',Low:'Adjusts low EQ of this mixer channel.',High:'Adjusts high EQ of this mixer channel.'}[m[2]],m[2]==='Level'?100:0];
  }
  function plainLabel(source){
    const explicit=source.getAttribute('aria-label');
    if(explicit?.trim())return explicit.trim();
    const linked=source.getAttribute('aria-labelledby');
    if(linked){const name=linked.split(/\s+/).map(id=>doc.getElementById(id)?.textContent||'').join(' ').trim();if(name)return name;}
    const lab=source.labels?.[0]||source.closest('label');
    if(lab){
      const parts=Array.from(lab.childNodes||[]).filter(n=>n.nodeType===3||
        (n.nodeType===1&&n!==source&&!n.matches?.('input,output,.v2-rotary')&&!n.id))
        .map(n=>n.textContent).join(' ').replace(/\s+/g,' ').trim();
      if(parts)return parts.slice(0,100);
    }
    return '';
  }
  function groupOf(source,id){
    if(['bpm','swing','vol'].includes(id))return 'Global';
    if(source.closest('#grooveMixer,#masteringBar')||/^mix|^bus[A-Za-z]+Vol$|^eq|^limCeiling$/.test(id))return 'Mixer';
    if(source.closest('#tab-drums,#drumVoiceEditor,#drum-euclid-panel')||/^drumEdit|^hatGhost|^kickAcc/.test(id))return 'Drums';
    if(source.closest('#tab-acid,#v2-303-controls')||/^v2-303-/.test(id))return '303';
    if(source.closest('#tab-poly'))return 'Poly';
    if(source.closest('#tab-samples,#tab-chords'))return 'Samples / Chords';
    if(source.closest('#fx-rack,#djFxStrip,#macroMorphBar,#lofiTapeBar,#sidechainCtrl')||
      /^(djFilter|dubDelay|scDepth|macroCross|tape|gran-)/.test(id))return 'FX';
    if(source.closest('#workstation-console'))return 'Global';
    return 'Other';
  }
  function descriptor(source){
    const id=idOf(source),label=plainLabel(source);
    let key=id?'id:'+id:'',info=KNOWN[id]||mixerInfo(id,label);
    const lane=source.closest('.deuclid-row');
    if(lane&&source.dataset.ctrl){
      const control=source.dataset.ctrl;
      const name=lane.querySelector('.deuclid-lane-name')?.textContent?.trim()||'Drum '+(Number(lane.dataset.laneIdx)+1);
      const desc={pulses:['Pulses','','Sets number of hits in the Euclidean pattern.'],rot:['Rotate','steps','Offsets the Euclidean pattern before applying.'],fill:['Fill density','%','Sets fill density of the Euclidean pattern.']}[control]||[control,'','Adjusts this Euclidean parameter.'];
      key='euclid:'+lane.dataset.laneIdx+':'+control;info=[name+' '+desc[0],desc[1],desc[2]];
    }
    // ID-less sampler ranges are rebuilt from their existing slot index.
    const pitch=source.getAttribute('oninput')?.match(/updateSampleParam\(\s*(\d+)\s*,\s*['"]pitch['"]/);
    if(pitch){key='sample:'+pitch[1]+':pitch';info=['Sample '+(Number(pitch[1])+1)+' pitch','×','Changes playback pitch ratio of this sample slot.'];}
    const group=groupOf(source,id);
    if(!info)info=[label||id.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_]/g,' ')||'Range control '+anonymous(source),'',
      'Adjusts this original '+group.toLowerCase()+' parameter.'];
    const extra=source.getAttribute('title')||'';
    const name=String(info[0]).trim();
    const help=info[2]+(extra&&extra!==info[2]&&!extra.startsWith('Command Center: ')?' '+extra:'');
    return {key:key||'node:'+anonymous(source),name,unit:info[1],help,defaultValue:info[3],group};
  }
  let panel=null,menu=null,menuAnchor=null,menuRecord=null;
  // Install before original capture handlers so Enter, Space, search typing,
  // arrow keys and right-click menu navigation cannot invoke Studio shortcuts.
  root.addEventListener('keydown',event=>{
    const within=event.target?.closest?.('#v2-command-center,#v2-command-menu,#v2-303-controls,#grooveMixer');
    if(event.key==='Escape'&&menu&&!menu.hidden){event.preventDefault();event.stopImmediatePropagation();closeMenu();return;}
    if(within)event.stopImmediatePropagation();
  },true);
  function closeMenu(restore=true){
    if(!menu||menu.hidden)return;
    menu.hidden=true;menuRecord=null;
    const anchor=menuAnchor;menuAnchor=null;
    if(restore&&anchor?.isConnected)anchor.focus?.({preventScroll:true});
  }
  function mount(){
    if(doc.getElementById('v2-command-center'))return;
    const transport=doc.querySelector('#workstation-console .transport');
    const custom=doc.querySelector('[data-ga-command-center]');
    if(!transport?.parentNode&&!custom)return;
    panel=own('section','',{id:'v2-command-center','aria-labelledby':'v2-cc-title'});
    const header=own('div','',{class:'v2-cc-header'});
    const title=own('h2','◎ Command Center',{id:'v2-cc-title'});
    const intro=own('p','Adjust the original controls from one place. Every control also stays in its own module.',{class:'v2-cc-intro'});
    header.append(title,intro);
    const searchLabel=own('label','⌕ Find any control',{class:'v2-cc-search-label',for:'v2-cc-search'});
    const search=own('input','',{id:'v2-cc-search',type:'search',placeholder:'Search cutoff, bass, mixer…',autocomplete:'off'});
    searchLabel.appendChild(search);
    const groupsNode=own('div','',{class:'v2-cc-groups','aria-label':'Control groups'});
    const list=own('div','',{class:'v2-cc-grid'});
    const status=own('p','Finding original controls…',{class:'v2-cc-status',role:'status'});
    panel.append(header,searchLabel,groupsNode,status,list);
    if(custom)custom.appendChild(panel);
    else transport.parentNode.insertBefore(panel,transport.nextSibling);
    menu=own('div','',{id:'v2-command-menu',role:'group','aria-label':'Control actions'});
    menu.hidden=true;doc.body.appendChild(menu);
    const records=new Map(),favorites=new Set(),pills=new Map();
    let selected='Global',queued=false,timer=null;
    const available=source=>source?.isConnected&&!source.disabled&&!source.matches?.(':disabled');
    const dispatch=(source,type)=>source.dispatchEvent(new Event(type,{bubbles:true}));
    const originalReadout=source=>{
      const id=idOf(source);
      const sibling=source.nextElementSibling;
      const el=(id&&(doc.getElementById(id+'Val')||doc.getElementById(id+'Value')||doc.getElementById(id+'-value')))||
        (sibling?.matches?.('output,span')?sibling:null);
      return (source.getAttribute('aria-valuetext')||el?.textContent||'').trim().slice(0,60);
    };
    function syncRecord(record){
      const s=record.source,p=record.input,d=record.descriptor;
      if(!s?.isConnected){p.disabled=true;return;}
      p.disabled=!available(s);p.min=s.min;p.max=s.max;p.step=s.step;
      if(p.value!==s.value)p.value=s.value;
      const raw=s.value+(d.unit?' '+d.unit:'');
      const live=originalReadout(s);
      const compact=text=>text.replace(/\s+/g,'');
      const value=live&&compact(live)!==compact(raw)&&compact(live)!==compact(s.value)?raw+' · '+live:raw;
      write(record.value,value);p.setAttribute('aria-valuetext',value);
      p.setAttribute('aria-label',d.name);
      write(record.label,d.name);write(record.help,d.help);
      p.title=d.help;record.action.title='Actions for '+d.name;
      if(!s.getAttribute('title'))s.setAttribute('title','Command Center: '+d.help);
    }
    function sendValue(record,type){
      let s=record.source;
      if(!s?.isConnected){refresh();s=record.source;}
      if(!available(s))return;
      // Preserve source's native bounds/step coercion; never call DSP or
      // click any non-range widget. Input and change mirror native events.
      s.value=record.input.value;
      dispatch(s,type);
      if(!s.isConnected)refresh();
      syncRecord(record);
    }
    function trustedButton(text,fn,attrs={}){
      const b=own('button',text,{type:'button',...attrs});
      b.addEventListener('click',e=>{if(e.isTrusted&&!b.disabled)fn(e);});
      return b;
    }
    function locate(record){
      const s=record.source;
      closeMenu(false);
      if(!s?.isConnected){write(status,'Original control is no longer available.');return;}
      root.GrooveV4?.reveal(s);
      const tab=s.closest('.panel.hidden[id^="tab-"]');
      if(tab){
        const id=tab.id.slice(4);
        const b=Array.from(doc.querySelectorAll('#workstation-tabs button[data-tab]')).find(el=>el.dataset.tab===id);
        if(b&&!b.disabled)b.click(); // existing tab navigation only
      }
      if(!s.getClientRects().length){write(status,'Original '+record.descriptor.name+' is hidden. Open its existing module first.');return;}
      s.scrollIntoView({block:'center',inline:'nearest',behavior:'auto'});
      if(!s.disabled)s.focus({preventScroll:true});
      write(status,'Located original '+record.descriptor.name+'.');
    }
    function resetValue(record){
      const s=record.source,v=record.descriptor.defaultValue;
      if(!available(s)||typeof v!=='number'||!Number.isFinite(v)||
        v<Number(s.min||0)||v>Number(s.max||100))return;
      s.value=String(v);dispatch(s,'input');
      if(!s.isConnected)refresh();
      if(available(record.source))dispatch(record.source,'change');
      syncRecord(record);write(status,'Reset '+record.descriptor.name+' to '+v+'.');closeMenu();
    }
    function openMenu(record,anchor,event){
      if(!record?.source?.isConnected)return;
      closeMenu(false);menuAnchor=anchor;menuRecord=record;
      const d=record.descriptor;
      const heading=own('strong',d.name);
      const explanation=own('p',d.help,{class:'v2-cc-menu-help'});
      const locateBtn=trustedButton('↗ Locate original',()=>locate(record));
      const favBtn=trustedButton(favorites.has(d.key)?'☆ Remove favorite':'★ Add favorite',()=>{
        if(favorites.has(d.key))favorites.delete(d.key);else favorites.add(d.key);
        closeMenu();filter();write(status,favorites.has(d.key)?'Added favorite.':'Removed favorite.');
      });
      const items=[heading,explanation,locateBtn,favBtn];
      if(typeof d.defaultValue==='number'&&Number.isFinite(d.defaultValue)){
        const reset=trustedButton('↺ Reset to '+d.defaultValue+(d.unit?' '+d.unit:''),()=>resetValue(record));
        reset.disabled=!available(record.source);items.push(reset);
      }
      items.push(trustedButton('× Close',()=>closeMenu()));
      menu.replaceChildren(...items);menu.hidden=false;
      const rect=anchor.getBoundingClientRect();
      let x=event?.type==='contextmenu'?event.clientX:rect.left,y=event?.type==='contextmenu'?event.clientY:rect.bottom+5;
      menu.style.left='0px';menu.style.top='0px';
      const box=menu.getBoundingClientRect();
      const ww=root.innerWidth||doc.documentElement.clientWidth,hh=root.innerHeight||doc.documentElement.clientHeight;
      x=Math.max(8,Math.min(x,ww-box.width-8));y=Math.max(8,Math.min(y,hh-box.height-8));
      menu.style.left=x+'px';menu.style.top=y+'px';locateBtn.focus({preventScroll:true});
    }
    function makeRecord(source,d){
      const row=own('article','',{class:'v2-cc-row'});
      const label=own('span',d.name,{class:'v2-cc-label'});
      const input=own('input','',{type:'range','data-cc-proxy':'true'});
      const value=own('output','',{class:'v2-cc-value'});
      const help=own('p',d.help,{class:'v2-cc-help',id:'v2-cc-help-'+(++uid)});
      input.setAttribute('aria-describedby',help.id);
      const record={source,descriptor:d,row,label,input,value,help,action:null};
      const action=trustedButton('⋯ Actions',e=>openMenu(record,action,e),{class:'v2-cc-actions','aria-haspopup':'true'});
      record.action=action;
      label.id='v2-cc-label-'+uid;input.setAttribute('aria-labelledby',label.id);
      // Deliberately no ID on proxies: existing MIDI Learn records range IDs.
      // Mapping remains on the original native control.
      input.addEventListener('input',e=>{e.stopPropagation();if(e.isTrusted)sendValue(record,'input');});
      input.addEventListener('change',e=>{e.stopPropagation();if(e.isTrusted)sendValue(record,'change');});
      const line=own('div','',{class:'v2-cc-row-head'});line.append(label,value,action);
      row.append(line,input,help);list.appendChild(row);syncRecord(record);return record;
    }
    function filter(){
      const words=search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      let shown=0;const counts=new Map();
      for(const record of records.values()){
        const d=record.descriptor;
        counts.set(d.group,(counts.get(d.group)||0)+1);
        const favorite=favorites.has(d.key);
        if(favorite)counts.set('Favorites',(counts.get('Favorites')||0)+1);
        const match=words.every(word=>(d.group+' '+d.name+' '+d.help+' '+idOf(record.source)).toLowerCase().includes(word));
        const visible=match&&(words.length>0?(selected!=='Favorites'||favorite):(selected==='Favorites'?favorite:d.group===selected));
        record.row.hidden=!visible;
        if(visible){shown++;syncRecord(record);}
      }
      for(const [name,symbol] of GROUPS){const b=pills.get(name);write(b,symbol+' '+name+' '+(counts.get(name)||0));b.setAttribute('aria-pressed',String(name===selected));}
      write(status,shown+' of '+records.size+' original controls'+(words.length?' matching search':'. '+selected+' selected')+'.');
    }
    function refresh(){
      queued=false;
      const seen=new Set();
      for(const source of doc.querySelectorAll('input[type="range"]')){
        if(source.closest('#v2-command-center,#mobile-live-console,#v4-sound-library,[data-cc-proxy],[data-v4-sound-proxy]'))continue;
        const d=descriptor(source);
        if(seen.has(d.key))d.key+=':duplicate:'+anonymous(source);
        seen.add(d.key);
        const old=records.get(d.key);
        if(old){old.source=source;old.descriptor=d;}
        else records.set(d.key,makeRecord(source,d));
      }
      for(const [key,record] of records)if(!seen.has(key)){
        if(menuRecord===record)closeMenu(false);
        record.row.remove();records.delete(key);
      }
      filter();
    }
    for(const [name,symbol] of GROUPS){
      const button=trustedButton(symbol+' '+name,()=>{selected=name;search.value='';filter();},{class:'v2-cc-group','aria-pressed':String(name===selected)});
      pills.set(name,button);groupsNode.appendChild(button);
    }
    const legend=own('details','',{id:'v2-cc-legend',class:'v2-cc-legend'});
    legend.appendChild(own('summary','ⓘ Map legend — symbols and controls'));
    const legendHint=own('p','Select a heading to show its controls. This does not start playback or change a setting.',{class:'v2-cc-legend-note'});
    const legendGrid=own('div','',{class:'v2-cc-legend-grid'});
    for(const [name,symbol] of GROUPS){
      const entry=own('div','',{class:'v2-cc-legend-entry'});
      const heading=trustedButton(symbol+' '+name,()=>{
        selected=name;search.value='';filter();
        pills.get(name)?.focus?.({preventScroll:true});
      },{class:'v2-cc-legend-jump','data-legend-group':name,'aria-label':'Show '+name+' controls'});
      const list=own('ul');
      for(const line of LEGEND[name])list.appendChild(own('li',line));
      entry.append(heading,list);legendGrid.appendChild(entry);
    }
    legend.append(legendHint,legendGrid);
    panel.insertBefore(legend,groupsNode);

    search.addEventListener('input',filter);
    // Right-click source ranges and real adjacent rotary faces only. Existing
    // sequencer right-click/pitch controls and browser context menus remain.
    doc.addEventListener('contextmenu',event=>{
      if(!event.isTrusted)return;
      const t=event.target;
      let source=isRange(t)?t:t?.closest?.('.v2-rotary')?.nextElementSibling;
      if(!isRange(source))return;
      let record=Array.from(records.values()).find(r=>r.source===source||r.input===source);
      if(!record){refresh();record=Array.from(records.values()).find(r=>r.source===source||r.input===source);}
      if(!record)return;
      event.preventDefault();openMenu(record,source,event);
    });
    doc.addEventListener('pointerdown',event=>{if(menu&&!menu.hidden&&!menu.contains(event.target)&&event.target!==menuAnchor)closeMenu(false);});
    root.addEventListener('resize',()=>closeMenu(false));
    const hasRange=node=>isRange(node)||!!node?.querySelector?.('input[type="range"]');
    const relevant=m=>{
      if(m.target?.closest?.('#v2-command-center,#v2-command-menu,#mobile-live-console,#v4-sound-library'))return false;
      if(m.type==='attributes')return isRange(m.target)||m.attributeName==='type'&&m.target?.tagName==='INPUT';
      return [...m.addedNodes,...m.removedNodes].some(hasRange);
    };
    const observer=new MutationObserver(changes=>{
      if(!queued&&changes.some(relevant)){queued=true;root.requestAnimationFrame(refresh);}
    });
    observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['type','min','max','step','disabled','id','aria-label']});
    const sync=()=>{for(const r of records.values())if(!r.row.hidden)syncRecord(r);};
    function visibility(){
      if(timer!==null){root.clearInterval(timer);timer=null;}
      if(doc.visibilityState!=='hidden') {refresh();timer=root.setInterval(sync,200);}
    }
    doc.addEventListener('visibilitychange',visibility);
    root.addEventListener('pagehide',()=>{if(timer!==null){root.clearInterval(timer);timer=null;}closeMenu(false);});
    root.addEventListener('pageshow',visibility);
    visibility();
  }
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})(globalThis);
