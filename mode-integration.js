/* Shared mode entrypoints. Before existing keyboard handlers to shield Learn. */
(function(){
  'use strict';
  window.addEventListener('keydown',event=>{
    if(event.target?.closest?.('#learn-mode,#song-inspection,#song-inspection-entry,#songReferenceChapters,#ga-drum-blocks,#ga-match-panel,#ga-match-entry,#ga-import-panel,#ga-import-entry,#songImportedChapters,#ga-library-panel,#ga-library-open,#ga-project-panel,#ga-project-open'))event.stopImmediatePropagation();
  },true);
  function mount(){
    const host=document.getElementById('learn-mode');
    if(!host||!window.GrooveAcidLearn)return;
    const tabs=Object.freeze({Drums:'drums',Acid:'acid',Polymeter:'poly'});
    window.GrooveAcidLearn.mount(host,{
      onLocate({tab}){
        if(!Object.hasOwn(tabs,tab))return;
        const btn=document.querySelector('.tabs button[data-tab="'+tabs[tab]+'"]');
        if(btn&&!btn.classList.contains('active'))btn.click();
      }
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
