/* V4 workspace shell. View/navigation only; original controls and events remain.
   Load before legacy keyboard handlers; mount after all DOMContentLoaded work.
   Original exterior sections move only after existing module initializers run. */
(function(root){
  'use strict';
  const doc=root.document;
  if(!doc||root.GrooveV4)return;
  const BANKS=[['studio','▥ Studio'],['mix','☷ Mixer & FX'],['song','◉ Song Workbench'],['resources','? Learn & resources']];
  const STAGES=[['import','ga-import-panel','1 · Import'],['inspect','song-inspection','2 · Inspect'],['match','ga-match-panel','3 · Compare'],['drums','ga-drum-blocks','4 · Drum Blocks']];
  const MIX=new Set(['grooveMixer','djFxStrip','masteringBar','macroMorphBar','lofiTapeBar','spectrumWrap','fx-rack','sidechainCtrl']);
  const STUDIO=new Set(['patternDock','songArrangerDock']);
  const RESOURCE=new Set(['learn-mode','webMidiBar','ga-offline-status','ga-library-panel','ga-project-panel']);
  const own=(tag,text='',attrs={})=>{const el=doc.createElement(tag);if(text)el.textContent=text;for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el;};
  const get=id=>doc.getElementById(id);
  const write=(el,text)=>{if(el&&el.textContent!==text)el.textContent=text;};
  let app,topbar,nav,stageNav,workbench,transport,status,infoDialog,infoBody,infoAnchor;
  let bank='studio',stage='import',controlsOpen=false,transportOpen=false,mounted=false,queued=false,changing=false;
  const bankButtons=new Map(),stageButtons=new Map(),infoSeen=new WeakSet(),stageSeen=new WeakSet();
  const stageMap=new Map(STAGES.map(([key,id])=>[id,key]));
  function resolve(target){
    if(typeof target!=='string')return target;
    if(target.startsWith('#'))target=target.slice(1);
    const el=get(target);if(el)return el;
    try{return doc.querySelector(target);}catch{return null;}
  }
  function button(text,fn,attrs={}){
    const b=own('button',text,{type:'button',...attrs});
    b.addEventListener('click',event=>{if(event.isTrusted&&!b.disabled)fn(event);});
    return b;
  }
  root.addEventListener('keydown',event=>{
    if(event.target?.closest?.('#v4-bank-nav,#v4-song-navigation,#v4-controls-toggle,#v4-transport-more,#v4-info-dialog,.v4-info-button'))
      event.stopImmediatePropagation();
  },true);
  function stageOf(target){
    if(!target)return null;
    return STAGES.find(([,id])=>{const p=get(id);return p&&(p===target||p.contains(target));})?.[0]||null;
  }
  function markModule(el,key){
    if(!el||el===topbar||el===nav)return;
    el.setAttribute('data-v4-bank',key);
    el.classList.toggle('v4-bank-hidden',key!==bank);
  }
  function classify(el){
    const id=el.id||'';
    if(el===topbar||id==='v2-workspace'||id==='v4-bank-nav')return null;
    const tutorialTarget=el.getAttribute?.('data-ga-tutorial-target');
    if(tutorialTarget){const target=resolve(tutorialTarget);if(target){if(target===topbar||target.id==='v2-workspace')return null;const song=stageOf(target);if(song)return 'song';let direct=target;while(direct.parentElement&&direct.parentElement!==app)direct=direct.parentElement;if(direct.parentElement===app&&direct!==el)return classify(direct);}}
    if(id==='v4-song-workbench')return 'song';
    if(STUDIO.has(id)||id.startsWith('tab-'))return 'studio';
    if(MIX.has(id)||el.querySelector?.('#busDrumVol'))return 'mix';
    if(RESOURCE.has(id)||id==='v3-tutorial-context')return 'resources';
    if(stageMap.has(id))return 'song';
    return 'resources'; // Unexpected direct module stays discoverable in resources.
  }
  function updateStickyInset(){
    if(!topbar?.getBoundingClientRect||!doc.documentElement?.style)return;
    const height=topbar.getBoundingClientRect().height, viewport=root.innerHeight||doc.documentElement.clientHeight||0;
    // A tall sticky console makes controls below it impossible to target on
    // shorter screens. Keep real controls reachable; expanded drawers scroll.
    const tall=viewport>0&&height>viewport*.45;
    topbar.classList.toggle('v4-header-tall',tall);
    const sticky=typeof root.getComputedStyle==='function'&&root.getComputedStyle(topbar).position==='sticky';
    doc.documentElement.style.setProperty('--v4-sticky-offset',(sticky?Math.ceil(height)+12:12)+'px');
  }
  function refreshVisibility(){
    if(!mounted)return;
    for(const el of app.children){const key=classify(el);if(key)markModule(el,key);}
    for(const el of [get('workstation-tabs'),get('v2-command-center')]){
      if(!el)continue;
      if(el.id==='workstation-tabs')el.classList.toggle('v4-bank-hidden',bank!=='studio');
      else el.classList.toggle('v4-drawer-hidden',!controlsOpen);
    }
    for(const [key,b] of bankButtons){b.setAttribute('aria-pressed',String(key===bank));}
    if(stageNav)stageNav.classList.toggle('v4-bank-hidden',bank!=='song');
    if(workbench)workbench.setAttribute('data-v4-song-stage',stage);
    for(const [key,id,label] of STAGES){
      const p=get(id),b=stageButtons.get(key);
      if(b){b.disabled=!p;b.setAttribute('aria-pressed',String(stage===key));b.title=p?label:'Not available in this build';}
      if(!p)continue;
      const active=bank==='song'&&stage===key;
      p.classList.toggle('v4-stage-hidden',!active);
      if(p.tagName==='DETAILS'&&p.open!==active)p.open=active;
    }
    topbar.classList.toggle('v4-expanded',controlsOpen||transportOpen);
    const controlsBtn=get('v4-controls-toggle'),more=get('v4-transport-more');
    if(controlsBtn)controlsBtn.setAttribute('aria-expanded',String(controlsOpen));
    if(more)more.setAttribute('aria-expanded',String(transportOpen));
    const label=BANKS.find(e=>e[0]===bank)?.[1]||bank;
    write(status,label+(bank==='song'?' · '+(STAGES.find(e=>e[0]===stage)?.[2]||stage):''));
    updateStickyInset();
  }
  function setBank(key){
    if(!BANKS.some(e=>e[0]===key))return false;
    bank=key;controlsOpen=false;transportOpen=false;
    refreshTransport();refreshVisibility();return true;
  }
  function showSong(key){
    const entry=STAGES.find(e=>e[0]===key||e[1]===key);
    if(!entry||!get(entry[1]))return false;
    stage=entry[0];return setBank('song');
  }
  function reveal(target){
    const el=resolve(target);if(!el)return false;
    if(!mounted)return true;
    const song=stageOf(el);
    if(song)showSong(song);
    else if(el===topbar||topbar.contains(el)){
      if(el===get('workstation-tabs')||el.closest?.('#workstation-tabs'))setBank('studio');
      if(el===get('v2-command-center')||el.closest?.('#v2-command-center')){controlsOpen=true;refreshVisibility();}
      if(el.closest?.('.v4-transport-extra,.v4-mobile-extra')){transportOpen=true;refreshTransport();refreshVisibility();}
    }else{
      const holder=el.closest?.('[data-v4-bank]');
      if(holder)setBank(holder.getAttribute('data-v4-bank'));
    }
    const p=el.closest?.('.panel.hidden[id^="tab-"]');
    if(p){
      setBank('studio');
      const wanted=p.id.slice(4);
      const b=Array.from(doc.querySelectorAll('#workstation-tabs button[data-tab]')).find(x=>x.dataset.tab===wanted);
      if(b&&!b.disabled)b.click(); // existing navigation only.
    }
    // Open ordinary details ancestors, but never override native hidden/error/
    // unavailable states inside a module.
    for(let n=el;n&&n!==app;n=n.parentElement)if(n.tagName==='DETAILS'&&!n.classList.contains('v4-stage-hidden'))n.open=true;
    return !!el.getClientRects?.().length;
  }
  root.GrooveV4=Object.freeze({reveal,showSong,showBank:setBank,getView:()=>Object.freeze({bank,stage})});
  function refreshTransport(){
    if(!transport)return;
    for(const child of transport.children){
      if(child.id==='v4-transport-more')continue;
      const contains=id=>child.id===id||child.querySelector?.('#'+id);
      const core=contains('playBtn')||contains('ga-import-mode')||contains('bpm');
      const desktopCore=contains('swing')||contains('vol');
      child.classList.toggle('v4-transport-extra',!core&&!desktopCore);
      child.classList.toggle('v4-mobile-extra',!core&&!!desktopCore);
    }
    transport.classList.toggle('v4-transport-expanded',transportOpen);
  }
  function info(text,label,anchor){
    if(!infoDialog)return;
    infoAnchor=anchor;write(get('v4-info-title'),label||'Control information');write(infoBody,text);
    if(typeof infoDialog.showModal==='function'&&!infoDialog.open)infoDialog.showModal();
  }
  function addInfo(){
    for(const hint of app.querySelectorAll('.hint,.v4-info-copy')){
      if(typeof infoDialog?.showModal!=='function'||infoSeen.has(hint)||hint.id||(!hint.classList.contains('v4-info-copy')&&hint.closest('#song-inspection,#ga-import-panel,#ga-match-panel,#ga-drum-blocks,#learn-mode,#v4-song-workbench'))||
        hint.querySelector('button,input,select,a,output,[id]')||hint.getAttribute('role')||hint.getAttribute('aria-live')||
        /warn|error|status|permission/i.test(hint.className)||/\b(authorized|permission|warning|error|unavailable|do not|never|safety|audio|recording)\b/i.test(hint.textContent)||hint.textContent.trim().length<90)continue;
      if(!hint.parentNode)continue;
      infoSeen.add(hint);const section=hint.closest('section');const name=section?.querySelector('h2,h3')?.textContent?.trim()||'Module information';
      const b=button('ⓘ How it works',()=>info(hint.textContent.trim(),name,b),{class:'v4-info-button','aria-haspopup':'dialog'});
      hint.parentNode.insertBefore(b,hint.nextSibling);hint.classList.add('v4-info-source');
    }
  }
  function acceptStage(panel){
    if(!panel||!stageMap.has(panel.id))return;
    if(panel.parentNode!==workbench)workbench.appendChild(panel);
    if(stageSeen.has(panel))return;
    stageSeen.add(panel);
    if(panel.tagName==='DETAILS')panel.addEventListener('toggle',()=>{
      if(!mounted||changing)return;
      const key=stageMap.get(panel.id);
      if(panel.open&&(bank!=='song'||stage!==key))showSong(key);
      else if(bank==='song'&&stage===key&&!panel.open)panel.open=true;
    });
  }
  function refresh(){
    queued=false;if(!mounted)return;
    changing=true;
    // Exterior panels are appended after all original modules have mounted,
    // preserving their relative document order and existing node identities.
    for(const id of ['fx-rack','learn-mode','ga-library-panel','ga-project-panel']){const el=get(id);if(el&&el.parentNode!==app)app.insertBefore(el,workbench);}
    for(const [,id] of STAGES)acceptStage(get(id));
    // Keep Song stage order stable when Drum Blocks mounts later.
    const directory=get('v2-workspace')?.querySelector('.v2-workspace-directory');
    const centerHeader=get('v2-command-center')?.querySelector('.v2-cc-header');
    for(const [target,dest] of [['workstation-console',directory],['workstation-tabs',directory],['v2-workspace',directory],['v2-command-center',centerHeader]]){
      const trigger=doc.querySelector('.v3-tutorial-trigger[data-ga-tutorial-target="'+target+'"]');
      if(trigger&&dest&&trigger.parentNode!==dest)dest.appendChild(trigger);
    }
    refreshTransport();refreshVisibility();addInfo();changing=false;
  }
  function navigateHash(){
    const hash=root.location?.hash||'';
    if(!hash.startsWith('#')||hash.startsWith('#patch='))return;
    let id;try{id=decodeURIComponent(hash.slice(1));}catch{return;}
    const target=get(id);if(target){if(id==='workstation-console')setBank('studio');reveal(target);
      target.scrollIntoView?.({block:'start',inline:'nearest',behavior:'auto'});}
  }
  function mount(){
    if(mounted)return;
    app=doc.querySelector('.app');topbar=get('workstation-console');transport=topbar?.querySelector('.transport');
    if(!app||!topbar||!transport)return;
    nav=own('nav','',{id:'v4-bank-nav','aria-label':'Workstation banks'});
    for(const [key,label] of BANKS){
      const b=button(label,()=>{setBank(key);app.scrollIntoView?.({block:'start',behavior:'auto'});},{class:'v4-bank-button','data-v4-bank-button':key,'aria-pressed':String(key===bank)});
      bankButtons.set(key,b);nav.appendChild(b);
    }
    nav.appendChild(button('Project JSON',()=>{root.GroovePortableProjectUI?.open?.();},{id:'ga-project-open','aria-controls':'ga-project-panel'}));
    nav.appendChild(button('Load Sample Library',()=>{root.GrooveSampleInventoryUI?.open?.();},{id:'ga-library-open','aria-controls':'ga-library-panel'}));
    nav.appendChild(button('⌕ Controls',()=>{controlsOpen=!controlsOpen;refreshVisibility();},{id:'v4-controls-toggle','aria-controls':'v2-command-center','aria-expanded':'false'}));
    status=own('p','',{id:'v4-bank-status',role:'status'});nav.appendChild(status);
    topbar.insertBefore(nav,transport);
    const context=get('v3-tutorial-context');if(context)nav.appendChild(context);
    const more=button('⋯ Transport tools',()=>{transportOpen=!transportOpen;refreshTransport();refreshVisibility();},{id:'v4-transport-more','aria-expanded':'false'});
    transport.appendChild(more);
    // Primary transport stays in its original topbar/transport DOM. Existing
    // mode shortcuts are redundant but their actual Live entry remains.
    for(const a of topbar.querySelectorAll('.v2-mode-bar>a[href^="#"],.machine-jumps a[href^="#"]'))a.classList.add('v4-redundant-nav');
    workbench=own('section','',{id:'v4-song-workbench','aria-labelledby':'v4-song-title'});
    const title=own('h2','Song Workbench',{id:'v4-song-title'});
    const intro=own('p','Import, inspect, compare and review drum observations in one place.',{class:'v4-song-intro'});
    stageNav=own('nav','',{id:'v4-song-navigation','aria-label':'Song Workbench stages'});
    for(const [key,id,label] of STAGES){
      const b=button(label,()=>{if(showSong(key))workbench.scrollIntoView?.({block:'start',behavior:'auto'});},
        {'aria-controls':id,'data-v4-stage-button':key,'aria-pressed':String(stage===key)});
      stageButtons.set(key,b);stageNav.appendChild(b);
    }
    workbench.append(title,intro,stageNav);app.appendChild(workbench);
    infoDialog=own('dialog','',{id:'v4-info-dialog','aria-labelledby':'v4-info-title'});
    const ih=own('header');ih.append(own('h2','Control information',{id:'v4-info-title'}),button('Close',()=>infoDialog.close()));
    infoBody=own('p','');infoDialog.append(ih,infoBody);doc.body.appendChild(infoDialog);
    infoDialog.addEventListener('close',()=>infoAnchor?.focus?.({preventScroll:true}));
    mounted=true;
    doc.body.classList.add('v4-shell-active');
    refresh();
    // Handle fragment links before existing module-specific navigation runs.
    doc.addEventListener('click',event=>{
      const a=event.target?.closest?.('a[href^="#"]');
      if(a){const href=a.getAttribute('href');if(href&&!href.startsWith('#patch=')){let id;try{id=decodeURIComponent(href.slice(1));}catch{return;}const target=get(id);if(target){if(id==='workstation-console')setBank('studio');reveal(target);}}}
      const tab=event.target?.closest?.('#workstation-tabs button[data-tab]');
      if(tab&&bank!=='studio')setBank('studio');
    },true);
    root.addEventListener('hashchange',navigateHash);
    root.addEventListener('resize',updateStickyInset);
    if(typeof root.ResizeObserver==='function')new root.ResizeObserver(updateStickyInset).observe(topbar);
    const observer=new MutationObserver(records=>{
      if(queued||changing)return;
      // Only rescan new/removed direct modules or controls, not playhead or
      // rapidly changing analysis/status text. Class mutations are not observed.
      const relevant=records.some(r=>r.target===app||r.target===doc.body||r.target===transport||
        [...r.addedNodes].some(n=>n.nodeType===1&&(stageMap.has(n.id)||n.matches?.('.hint')||n.querySelector?.('.hint'))));
      if(relevant){queued=true;root.requestAnimationFrame(refresh);}
    });
    observer.observe(doc.body,{childList:true,subtree:true});
    navigateHash();
  }
  // Existing initializers all finish before moving exterior module containers.
  if(doc.readyState==='complete')root.setTimeout(mount,0);
  else root.addEventListener('load',mount,{once:true});
})(globalThis);
