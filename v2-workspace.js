/* V2 workspace organizer: navigation only. Load before existing keyboard handlers.
   Mount after DOMContentLoaded; no engine/state changes and no existing node moves. */
(function(root){
  'use strict';
  const doc=root.document;
  if(!doc) return;
  const groups=[
    ['Workspace',[['Studio console','workstation-console'],['Learn mode','learn-mode'],['Live console entry','mobile-live-open'],['Instrument tabs','workstation-tabs'],['Song-to-Instruments inspection','song-inspection']]],
    ['Drums and synths',[['Drum computer','tab-drums','drums'],['Drum velocity and sound','drumVoiceEditor','drums'],['Drum kit','kitSelectBar','drums'],['Euclidean drums','drum-euclid-panel','drums'],['303 acid & bass','tab-acid','acid'],['303 voice settings','v2-303-controls','acid'],['303 mutation','mutate303Btn','acid'],['Pitch and scale tools','shiftLeft303','acid'],['303 filter LFO','acidModBar','acid'],['Polymetric sequencer','tab-poly','poly'],['ABAC editor','abacCustomBar','poly'],['Chord stabs','tab-chords','chords'],['Samples and vocals','tab-samples','samples']]],
    ['Scenes and arrangement',[['Pattern scenes A–H','patternDock'],['Song arranger','songArrangerDock'],['Setlist snapshots','setlist-manager-panel'],['Saved patches','userPatchSelect'],['Jam pads','tab-jampads','jampads']]],
    ['Mix and effects',[['Individual sound mixer','grooveMixer'],['Bus mixer','busDrumVol'],['Master EQ and limiting','masteringBar'],['Oscilloscope','scopeCanvas'],['Spectrum meter','spectrumWrap'],['Performance FX rack','fx-rack'],['DJ filter','djFxStrip'],['Sidechain','sidechainCtrl'],['Dub echo','dubDelayOn'],['Macro morph','macroMorphBar'],['Tape and vinyl','lofiTapeBar'],['Granular cloud','granular-cloud-panel'],['Live looper','live-looper-panel'],['XY performance pad','xy-kaoss-panel']]],
    ['Controllers, export and visuals',[['Web MIDI','webMidiBar'],['MPK Mini setup','mpkPresetBtn'],['Keyboard mapping','tab-keymap','keymap'],['MIDI export','midiBtn'],['WAV recorder','recWavBtn'],['Stem export','exportStemsBtn'],['Share patch link','copyShareLinkBtn'],['Stage AV control',null,null,'.stage-viz-trigger'],['Fractal Runner control',null,null,'.pm-viz-btn'],['Offline status','ga-offline-status']]]
  ];
  const own=(tag,label='',className='')=>{const el=doc.createElement(tag);if(label)el.textContent=label;if(className)el.className=className;return el;};
  // This guard is installed before old global shortcuts. Do not prevent native
  // Tab, Enter, Space, search typing or details/summary behavior.
  root.addEventListener('keydown',event=>{
    if(event.target?.closest?.('#v2-workspace'))event.stopImmediatePropagation();
  },true);
  function mount(){
    if(doc.getElementById('v2-workspace'))return;
    const consoleNode=doc.getElementById('workstation-console');
    const customHost=doc.querySelector('[data-ga-v2-workspace]');
    if(!customHost&&!consoleNode?.parentNode)return;
    const nav=own('nav','','v2-workspace');
    nav.id='v2-workspace';nav.setAttribute('aria-label','Workstation module navigator');
    const title=own('h2','Browse modules','v2-workspace-title');
    const hint=own('p','Jump to a module without starting playback, exporting, saving or changing a sound.','v2-workspace-hint');
    const modes=own('div','','v2-workspace-modes');
    modes.setAttribute('aria-label','Workspace modes');
    const directory=own('details','','v2-workspace-directory');
    const summary=own('summary','☰ Browse all modules','v2-workspace-directory-title');
    directory.appendChild(summary);
    const label=own('label','Find a module','v2-workspace-search-label');
    const search=own('input','','v2-workspace-search');
    search.type='search';search.placeholder='Try “drums”, “MIDI”, “filter”';search.autocomplete='off';
    search.id='v2-workspace-search';label.htmlFor=search.id;
    directory.append(title,hint,modes,label,search);
    const status=own('p','','v2-workspace-status');
    status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    nav.append(directory,status);
    const lookup=entry=>entry[1]?doc.getElementById(entry[1]):doc.querySelector(entry[3]);
    const focusTarget=target=>{
      if(!target||target.disabled||typeof target.focus!=='function')return;
      // Preserve the original tab order. Non-focusable panels receive only a
      // temporary tabindex so a screen-reader can follow the navigation.
      const had=target.hasAttribute('tabindex');
      if(!had&&target.tabIndex<0)target.setAttribute('tabindex','-1');
      try{target.focus({preventScroll:true});}catch{}
      finally{if(!had&&target.getAttribute('tabindex')==='-1')target.removeAttribute('tabindex');}
    };
    function go(entry){
      const target=lookup(entry);
      if(!target){status.textContent=entry[0]+' is not available in this browser.';return false;}
      root.GrooveV4?.reveal(target);
      if(entry[2]){
        const tab=doc.querySelector('#workstation-tabs button[data-tab="'+entry[2]+'"]');
        if(!tab||tab.disabled){status.textContent='Cannot open '+entry[0]+'. Existing controls are unchanged.';return false;}
        if(!tab.classList.contains('active'))tab.click();
      }
      if(!target.getClientRects().length){
        status.textContent=entry[0]+' is currently hidden. Open its existing workspace controls first.';
        return false;
      }
      target.scrollIntoView({block:'center',inline:'nearest',behavior:'auto'});
      focusTarget(target);
      status.textContent='Located '+entry[0]+(target.disabled?'. The original control is currently disabled.':entry[1]==='mobile-live-open'?'. Use the Mobile Live button to open the console.':'.');
      return true;
    }
    function makeLink(entry,labelText=entry[0]){
      const button=own('button',labelText,'v2-workspace-link');
      button.type='button';
      if(entry[1])button.setAttribute('data-target',entry[1]);
      button.title='Locate '+entry[0]+' (no action triggered)';
      button.addEventListener('click',()=>go(entry));
      return button;
    }
    for(const entry of groups[0][1].slice(0,3)){
      const mode=['Studio','Learn','Live'][modes.children.length];
      modes.append(makeLink(entry,mode));
    }
    const records=[];
    for(const [name,entries] of groups){
      const group=own('details','','v2-workspace-group');
      group.append(own('summary',name,'v2-workspace-group-title'));
      const list=own('div','','v2-workspace-links');
      const buttons=entries.map(entry=>{
        const button=makeLink(entry);list.append(button);return {entry,button};
      });
      group.append(list);directory.append(group);
      records.push({group,buttons,name,wasOpen:false});
    }
    let filtering=false;
    search.addEventListener('input',()=>{
      const q=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      if(q.length&&!filtering){
        for(const record of records)record.wasOpen=record.group.open;
      }
      let count=0;
      for(const record of records){
        let matching=0;
        for(const {entry,button} of record.buttons){
          const hay=(record.name+' '+entry.join(' ')).toLowerCase();
          const visible=q.every(word=>hay.includes(word));
          button.hidden=!visible;
          if(visible){matching++;count++;}
        }
        record.group.hidden=!matching;
        if(q.length)record.group.open=matching>0;
        else if(filtering)record.group.open=record.wasOpen;
      }
      filtering=q.length>0;
      status.textContent=q.length?count+' matching modules.':'All modules shown.';
    });
    if(customHost)customHost.appendChild(nav);
    else consoleNode.parentNode.insertBefore(nav,consoleNode.nextSibling);
  }
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})(globalThis);
