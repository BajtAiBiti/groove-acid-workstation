/* V2 physical rotary face: alternate pointer control for the existing ranges.
 * Native sliders, IDs, event handlers, keyboard and MIDI mapping remain intact.
 * No DSP/audio code. All writes happen only on trusted user pointer actions. */
(function(){
  'use strict';
  const TARGETS=Object.freeze({
    bpm:'BPM',swing:'Swing',vol:'Master volume',cutoff:'Cutoff',res:'Resonance',drive:'Drive',
    'v2-303-tuneSemitones':'Tune','v2-303-fineCents':'Fine tune','v2-303-envMod':'Envelope','v2-303-decayMs':'Decay','v2-303-accent':'Accent','v2-303-slideMs':'Slide','v2-303-gate':'Gate','v2-303-attackMs':'Attack','v2-303-releaseMs':'Release',
    drumEditVel:'Velocity',drumEditTune:'Drum tune',drumEditDecay:'Drum decay',
    busDrumVol:'Drums',busBassVol:'Bass',busPolyVol:'Polymeters',djFilterKnob:'DJ filter'
  });
  const links=[];
  let timer=null;
  const make=(tag,cls)=>{const e=document.createElement(tag);e.className=cls;return e;};
  const bounds=input=>{
    const min=Number(input.min||0),max=Number(input.max||100),step=Number(input.step||1);
    return {min,max,step:Number.isFinite(step)&&step>0?step:1};
  };
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
  function snap(value,{min,max,step}){
    const digits=Math.min(8,(String(step).split('.')[1]||'').length);
    return Number(clamp(min+Math.round((value-min)/step)*step,min,max).toFixed(digits));
  }
  function attach(id,name){
    const input=document.getElementById(id);
    if(!input||input.type!=='range'||input.dataset.v2Rotary)return;
    const cfg=bounds(input);
    if(!Number.isFinite(cfg.min)||!Number.isFinite(cfg.max)||cfg.max<=cfg.min)return;
    const knob=make('span','v2-rotary'),face=make('span','v2-rotary-face'),tick=make('span','v2-rotary-tick');
    const readout=make('span','v2-rotary-value');
    knob.setAttribute('aria-hidden','true');
    knob.title=name+' — drag up/down or use the adjacent native slider';
    face.appendChild(tick);knob.append(face,readout);
    input.insertAdjacentElement('beforebegin',knob); input.dataset.v2Rotary='1';
    let drag=null;
    const sync=()=>{
      const b=bounds(input);if(!(b.max>b.min))return;
      const n=Number(input.value);if(!Number.isFinite(n))return;
      const ratio=clamp((n-b.min)/(b.max-b.min),0,1);
      const deg=-135+270*ratio;
      face.style.setProperty('--v2-angle',deg.toFixed(1)+'deg');
      knob.style.setProperty('--v2-sweep',(ratio*270).toFixed(1)+'deg');
      if(readout.textContent!==input.value)readout.textContent=input.value;
      knob.classList.toggle('is-disabled',input.disabled);
    };
    knob.addEventListener('pointerdown',event=>{
      if(!event.isTrusted||input.disabled||event.button!==0||drag)return;
      const b=bounds(input);if(!(b.max>b.min))return;
      event.preventDefault();
      const v=Number(input.value);if(!Number.isFinite(v))return;
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,v,changed:false};
      // Pointer capture is an enhancement, not a prerequisite: window-level
      // listeners below keep a trusted drag working if capture is unavailable.
      try{knob.setPointerCapture(event.pointerId);}catch{}
      knob.classList.add('is-adjusting');
    });
    function move(event){
      if(!event.isTrusted||!drag||event.pointerId!==drag.id||input.disabled)return;
      const b=bounds(input);if(!(b.max>b.min))return;
      const movement=(drag.y-event.clientY)+(event.clientX-drag.x)*.5;
      const next=snap(drag.v+movement*(b.max-b.min)/180,b);
      if(next!==Number(input.value)){
        input.value=String(next);drag.changed=true;
        input.dispatchEvent(new Event('input',{bubbles:true}));sync();
      }
    }
    // Capture on window handles an out-of-face movement even if pointer
    // capture is unavailable. The element listener is retained; equality
    // check prevents a second input event for the same value.
    window.addEventListener('pointermove',move,true);
    knob.addEventListener('pointermove',move);
    function finish(event){
      if(!event.isTrusted||!drag||event.pointerId!==drag.id)return;
      const changed=drag.changed;drag=null;knob.classList.remove('is-adjusting');
      if(changed)input.dispatchEvent(new Event('change',{bubbles:true}));
      sync();
    }
    window.addEventListener('pointerup',finish,true);
    window.addEventListener('pointercancel',finish,true);
    knob.addEventListener('pointerup',finish);
    knob.addEventListener('pointercancel',finish);
    // Some browsers release capture during an active drag (buttons=1).
    // Window fallback still receives that pointer; end only on release/cancel.
    knob.addEventListener('lostpointercapture',event=>{
      if(event.buttons===0)finish(event);
    });
    window.addEventListener('blur',()=>{if(drag){drag=null;knob.classList.remove('is-adjusting');sync();}});
    // Cancel label click after pointer manipulation; keyboard still uses native slider.
    knob.addEventListener('click',event=>event.preventDefault());
    input.addEventListener('input',sync);input.addEventListener('change',sync);
    links.push(sync);sync();
  }
  const refresh=()=>links.forEach(sync=>sync());
  const run=()=>{
    if(timer!==null){clearInterval(timer);timer=null;}
    if(document.visibilityState!=='hidden'){
      refresh();timer=setInterval(refresh,250);
    }
  };
  function mount(){
    Object.entries(TARGETS).forEach(([id,name])=>attach(id,name));
    document.addEventListener('visibilitychange',run);
    window.addEventListener('pagehide',()=>{if(timer!==null){clearInterval(timer);timer=null;}});
    window.addEventListener('pageshow',run);
    run();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
