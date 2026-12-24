/* Groove & Acid V2 / editable 303 voice controls.
   Shared session settings; no audio starts here and no external resources.
   Existing scene/patch/share formats are unchanged by this isolated module. */
(function () {
  'use strict';
  if (window.Groove303) return;
  const specs = Object.freeze([
    {key:'tuneSemitones', label:'Tune', min:-12,max:12, step:1, value:0, unit:' st'},
    {key:'fineCents', label:'Fine tune', min:-50,max:50,step:1,value:0,unit:' ct'},
    {key:'envMod', label:'Env modulation',min:0,max:100,step:1,value:40,unit:'%'},
    {key:'decayMs',label:'Filter decay',min:35,max:650,step:5,value:160,unit:' ms'},
    {key:'accent',label:'Accent depth',min:0,max:100,step:1,value:65,unit:'%'},
    {key:'slideMs',label:'Slide time',min:10,max:250,step:5,value:90,unit:' ms'},
    {key:'gate',label:'Gate length',min:25,max:110,step:1,value:95,unit:'%'},
    {key:'attackMs',label:'Attack',min:2,max:20,step:1,value:3,unit:' ms'},
    {key:'releaseMs',label:'Release',min:8,max:100,step:2,value:24,unit:' ms'},
  ].map(Object.freeze));
  const defaults=Object.freeze(Object.fromEntries(specs.map(s=>[s.key,s.value])));
  const settings={...defaults};
  const controls=new Map();
  function normalize(value,spec) {
    if (typeof value !== 'number' && typeof value !== 'string') return spec.value;
    if (typeof value === 'string' && !value.trim()) return spec.value;
    const n=Number(value);
    if (!Number.isFinite(n)) return spec.value;
    const bounded=Math.min(spec.max,Math.max(spec.min,n));
    return Math.min(spec.max,Math.max(spec.min,spec.min+Math.round((bounded-spec.min)/spec.step)*spec.step));
  }
  function show(spec) {
    const control=controls.get(spec.key);
    if (!control) return;
    control.input.value=String(settings[spec.key]);
    control.output.textContent=String(settings[spec.key])+spec.unit;
  }
  function setSettings(patch) {
    if (!patch || typeof patch !== 'object') return Object.freeze({...settings});
    for (const spec of specs) {
      if (!Object.prototype.hasOwnProperty.call(patch,spec.key)) continue;
      settings[spec.key]=normalize(patch[spec.key],spec);
      show(spec);
    }
    return Object.freeze({...settings});
  }
  function getSettings(){return Object.freeze({...settings});}
  function reset(){return setSettings(defaults);}
  window.Groove303=Object.freeze({getSettings,setSettings,reset,defaults,specs});
  function mount() {
    const tab=document.getElementById('tab-acid');
    if (!tab || document.getElementById('v2-303-controls')) return;
    const panel=document.createElement('section');
    panel.id='v2-303-controls';
    panel.className='v2-303-panel';
    panel.setAttribute('aria-labelledby','v2-303-title');
    const heading=document.createElement('h3');
    heading.id='v2-303-title'; heading.textContent='303 voice / envelope & articulation';
    const row=document.createElement('div');row.className='row v2-303-row';
    for (const spec of specs) {
      const label=document.createElement('label');label.className='control v2-303-control';
      const text=document.createElement('span');text.textContent=spec.label;
      const input=document.createElement('input');input.type='range';input.id='v2-303-'+spec.key;
      input.min=String(spec.min);input.max=String(spec.max);input.step=String(spec.step);
      const output=document.createElement('output');
      output.id=input.id+'-value';output.setAttribute('for',input.id);
      input.setAttribute('aria-describedby',output.id);
      label.append(text,input,output);row.appendChild(label);
      controls.set(spec.key,{input,output});show(spec);
      input.addEventListener('input',()=>setSettings({[spec.key]:input.value}));
    }
    const resetBtn=document.createElement('button');resetBtn.type='button';
    resetBtn.id='v2-303-reset';resetBtn.textContent='Reset voice';resetBtn.addEventListener('click',reset);
    row.appendChild(resetBtn);
    const note=document.createElement('p');note.className='hint';
    note.textContent='Applies to subsequent 303 notes. Voice settings are session-wide; existing presets, scene slots and share links do not save these extra controls yet.';
    panel.append(heading,row,note);
    const grid=document.getElementById('bassGrid');
    if (grid && grid.parentNode===tab) tab.insertBefore(panel,grid);
    else tab.appendChild(panel);
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();
