/* Honest offline shell status, no auto-updates or audio. */
(function(){
  function init() {
    const host=document.querySelector('.machine-jumps')||document.querySelector('.transport');
    if(!host||document.getElementById('ga-offline-status'))return;
    const label=document.createElement('span');
    label.id='ga-offline-status'; label.setAttribute('role','status');
    label.style.cssText='font:600 10px/1.3 ui-monospace,monospace;color:var(--muted);padding:6px;border:1px solid var(--border);border-radius:4px';
    host.appendChild(label);
    const show=(text)=>label.textContent=text;
    const secure=window.isSecureContext&&(location.protocol==='https:'||
      (location.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)));
    if(!secure||!('serviceWorker' in navigator)){
      show('OFFLINE INSTALL: requires HTTPS'); return;
    }
    const expected=new URL('./sw.js',location.href).href;
    let registration;
    const refresh=()=>{
      const controller=navigator.serviceWorker.controller;
      const owns=controller&&controller.scriptURL===expected;
      if(registration?.waiting) return show(owns?'UPDATE READY · close app tabs after set':'UPDATE WAITING');
      if(owns) return show(navigator.onLine?'OFFLINE SHELL ACTIVE':'OFFLINE · shell active');
      if(registration?.active) return show('SHELL CACHED · reload once');
      if(registration?.installing) return show('PREPARING OFFLINE SHELL…');
      show('OFFLINE SHELL NOT ACTIVE');
    };
    show('PREPARING OFFLINE SHELL…');
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(reg=>{
      registration=reg;
      const watch=(worker)=>{
        if(!worker)return;
        worker.addEventListener('statechange',()=>{
          if(worker.state==='redundant'&&!registration.active)show('OFFLINE CACHE FAILED · stay online');
          else refresh();
        });
      };
      watch(reg.installing);
      reg.addEventListener('updatefound',()=>{watch(reg.installing);refresh();});
      navigator.serviceWorker.addEventListener('controllerchange',refresh);
      window.addEventListener('online',refresh);window.addEventListener('offline',refresh);
      refresh();
    }).catch(()=>show('OFFLINE CACHE UNAVAILABLE · stay online'));
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
