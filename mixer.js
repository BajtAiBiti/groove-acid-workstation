/* Central per-sound mixer and one serial master output. No audio is started here. */
(function(root) {
  "use strict";
  const CHANNELS={
    kick:{label:"Kick",title:"Kick",group:"drum"},
    snare:{label:"Snare / clap",title:"Snare",group:"drum"},
    ch:{label:"Closed hat",title:"Ch",group:"drum"},
    oh:{label:"Open hat",title:"Oh",group:"drum"},
    perc:{label:"Percussion",title:"Perc",group:"drum"},
    bass:{label:"303 / Bass",title:"Bass",group:"bass"},
    poly1:{label:"Poly 1",title:"Poly1",group:"poly"},
    poly2:{label:"Poly 2",title:"Poly2",group:"poly"},
    poly3:{label:"Poly 3",title:"Poly3",group:"poly"},
    poly:{label:"Poly / other",title:"PolyOther",group:"poly"}
  };
  const GROUPS={drum:{title:"Drum",label:"Drums"},bass:{title:"Bass",label:"303 Bass"},poly:{title:"Poly",label:"Polymeters"}};
  const states=Object.fromEntries(Object.keys(CHANNELS).map(key=>[key,{level:100,pan:0,low:0,high:0,mute:false,solo:false}]));
  const groups={drum:100,bass:100,poly:100};
  const master={volume:0.75,low:1.5,midHz:1100,mid:0,midQ:1.4,high:1,ceiling:-1,limiterEnabled:true};
  let graph=null;
  const byId=id=>root.document?.getElementById(id)||null;
  const finite=(value,min,max)=>typeof value==="number"&&Number.isFinite(value)?Math.min(max,Math.max(min,value)):null;
  function setNow(param,value,context,timeConstant=0.02) {
    if (!param) return;
    if (typeof param.setTargetAtTime==="function") {
      param.cancelScheduledValues?.(context.currentTime);
      param.setTargetAtTime(value,context.currentTime,timeConstant);
    } else param.value=value;
  }
  function gain(context,value=1) {const n=context.createGain();n.gain.value=value;return n;}
  function shelf(context,type,frequency,value) {
    const n=context.createBiquadFilter();n.type=type;n.frequency.value=frequency;n.gain.value=value;return n;
  }
  function connectChain(...nodes){for(let i=0;i<nodes.length-1;i++)nodes[i].connect(nodes[i+1]);}
  function anySolo(){return Object.values(states).some(s=>s.solo);}
  function isChannelAudible(key){
    const s=states[key];return !!s && !s.mute && s.level>0 && groups[CHANNELS[key].group]>0 && (!anySolo()||s.solo);
  }
  function makeStage(context) {
    const input=gain(context),output=gain(context);input.connect(output);
    return {input,output,enabled:false,effect:null};
  }
  function ensure() {
    if(typeof ctx==="undefined"||!ctx||typeof masterGain==="undefined"||!masterGain)return null;
    // The original master input remains stable even while legacy wrappers run.
    if(graph&&graph.context===ctx)return graph;
    const context=ctx, dry=masterGain;
    const originalVolume=finite(Number(byId("vol")?.value)/100,0,1);
    if(originalVolume!==null)master.volume=originalVolume;

    // Legacy sources connect to dry (unity) and sends tap dry only. The wet
    // return joins a downstream sum; no feedback into the send. Master volume
    // is applied once to the complete mix, before EQ and safety compression.
    const sum=gain(context), tape=makeStage(context), dj=makeStage(context), volume=gain(context,master.volume);
    const low=shelf(context,"lowshelf",85,master.low);
    const mid=shelf(context,"peaking",master.midHz,master.mid);mid.Q.value=master.midQ;
    const high=shelf(context,"highshelf",7500,master.high);
    const limiter=context.createDynamicsCompressor();
    limiter.threshold.value=master.ceiling;limiter.knee.value=0;
    limiter.ratio.value=master.limiterEnabled?20:1;
    limiter.attack.value=0.002;limiter.release.value=0.09;
    const output=gain(context);
    connectChain(sum,tape.input);
    connectChain(tape.output,dj.input);
    connectChain(dj.output,volume,low,mid,high,limiter,output);

    const channelNodes={},groupNodes={};
    for(const key of Object.keys(GROUPS)){
      groupNodes[key]=gain(context,groups[key]/100);groupNodes[key].connect(dry);
    }
    for(const [key,def] of Object.entries(CHANNELS)){
      const s=states[key],input=gain(context),lo=shelf(context,"lowshelf",120,s.low),hi=shelf(context,"highshelf",4500,s.high);
      const pan=typeof context.createStereoPanner==="function"?context.createStereoPanner():null;
      if(pan)pan.pan.value=s.pan/100;
      const level=gain(context,isChannelAudible(key)?s.level/100:0);
      // Independent ducking nodes keep channel faders/mutes unaffected.
      const duck=(key==="bass"||def.group==="poly")?gain(context):null;
      connectChain(input,lo,hi,...(pan?[pan]:[]),level,...(duck?[duck]:[]),groupNodes[def.group]);
      channelNodes[key]={input,lo,hi,pan,level,duck};
    }

    let analyserNode=null;
    if(typeof context.createAnalyser==="function"){
      // Prototype scope/stage look for window.analyser but did not define it.
      // Keep one output analyser; spectrum can also maintain its own tap.
      const existing=root.analyser;
      analyserNode=existing?.context===context?existing:context.createAnalyser();
      analyserNode.fftSize=2048;
      if(existing===analyserNode){try{dry.disconnect(analyserNode);}catch(_){}}
      output.connect(analyserNode);
    }

    // Only the original direct output edge is removed; other legacy taps and
    // send edges remain connected. Never call masterGain.disconnect() broadly.
    dry.connect(sum);
    try{dry.disconnect(context.destination);}
    catch(error){
      if(error?.name!=="InvalidAccessError"){try{dry.disconnect(sum);}catch(_){}return null;}
    }
    try{output.connect(context.destination);}
    catch(_){try{dry.disconnect(sum);dry.connect(context.destination);}catch(_){}return null;}
    dry.gain.value=1;
    graph={context,dry,sum,stages:{tape,dj},volume,low,mid,high,limiter,output,channelNodes,groupNodes,analyser:analyserNode};
    if(analyserNode)root.analyser=analyserNode;
    for(const key of Object.keys(CHANNELS))syncChannelUI(key);
    return graph;
  }
  function input(key){
    if(!Object.hasOwn(CHANNELS,key))return null;
    return ensure()?.channelNodes[key]?.input||null;
  }
  function groupInput(key){return Object.hasOwn(GROUPS,key)?ensure()?.groupNodes[key]||null:null;}
  function masterInput(){return ensure()?.dry||null;}
  function effectsReturn(){return ensure()?.sum||null;}
  function output(){return ensure()?.output||null;}
  function setMasterVolume(value){
    const n=finite(value,0,1);if(n===null)return false;
    master.volume=n;if(graph)setNow(graph.volume.gain,n,graph.context);
    return true;
  }
  function configureMaster(patch){
    if(!patch||typeof patch!=="object")return false;
    const bounds={low:[-12,12],midHz:[250,4000],mid:[-12,12],midQ:[0.5,6],high:[-12,12],ceiling:[-12,0]};
    for(const [key,limit] of Object.entries(bounds)){
      if(!Object.hasOwn(patch,key))continue;
      const v=finite(patch[key],...limit);if(v!==null)master[key]=v;
    }
    if(typeof patch.limiterEnabled==="boolean")master.limiterEnabled=patch.limiterEnabled;
    if(graph){
      const g=graph,c=g.context;
      setNow(g.low.gain,master.low,c);setNow(g.mid.frequency,master.midHz,c);
      setNow(g.mid.gain,master.mid,c);setNow(g.mid.Q,master.midQ,c);setNow(g.high.gain,master.high,c);
      setNow(g.limiter.threshold,master.ceiling,c);
      // Ratio 1 is the compressor's unity behavior; the path remains serial
      // with the same latency. It is not a guaranteed brickwall peak limiter.
      setNow(g.limiter.ratio,master.limiterEnabled?20:1,c);
    }
    return true;
  }
  function reduction(){return graph&&master.limiterEnabled&&Number.isFinite(graph.limiter.reduction)?graph.limiter.reduction:0;}
  function setGroup(key,value){
    if(!Object.hasOwn(GROUPS,key))return false;
    const n=finite(value,0,130);if(n===null)return false;
    groups[key]=n;
    if(graph)setNow(graph.groupNodes[key].gain,n/100,graph.context);
    const slider=byId("bus"+GROUPS[key].title+"Vol"),label=byId("bus"+GROUPS[key].title+"Val");
    if(slider)slider.value=n;if(label)label.textContent=n+"%";
    updateChannelLevels();
    return true;
  }
  function updateChannelLevels(){
    if(!graph)return;
    for(const key of Object.keys(CHANNELS)){
      setNow(graph.channelNodes[key].level.gain,isChannelAudible(key)?states[key].level/100:0,graph.context);
    }
  }
  function setChannel(key,patch){
    if(!Object.hasOwn(CHANNELS,key)||!patch||typeof patch!=="object")return false;
    const s=states[key];
    for(const [name,limits] of Object.entries({level:[0,130],pan:[-100,100],low:[-9,9],high:[-9,9]})){
      if(!Object.hasOwn(patch,name))continue;
      const v=finite(patch[name],...limits);if(v!==null)s[name]=v;
    }
    for(const name of ["mute","solo"])if(Object.hasOwn(patch,name)&&typeof patch[name]==="boolean")s[name]=patch[name];
    if(graph){
      const n=graph.channelNodes[key],c=graph.context;
      setNow(n.lo.gain,s.low,c);setNow(n.hi.gain,s.high,c);
      if(n.pan)setNow(n.pan.pan,s.pan/100,c);
    }
    // Solo/mute changes affect only these routed channels. Other legacy
    // voices remain on the master input, so this is not global project solo.
    updateChannelLevels();
    syncChannelUI(key);
    return true;
  }
  function duck(time,depth,release){
    const g=ensure(), amount=finite(depth,0,1), rel=finite(release,0.04,1);
    if(!g||amount===null||rel===null||!Number.isFinite(time))return false;
    const t=Math.max(g.context.currentTime,time),floor=Math.max(0.06,1-amount*0.88);
    for(const key of Object.keys(CHANNELS).filter(k=>k==="bass"||CHANNELS[k].group==="poly")){
      const param=g.channelNodes[key].duck.gain;
      if(typeof param.cancelAndHoldAtTime==="function")param.cancelAndHoldAtTime(t);
      else {
        const previous=finite(param.value,0.0001,1)??1;
        param.cancelScheduledValues(t);param.setValueAtTime(previous,t);
      }
      if(amount<=0.01)param.linearRampToValueAtTime(1,t+0.015);
      else {
        param.linearRampToValueAtTime(floor,t+0.008);
        param.exponentialRampToValueAtTime(1,t+rel);
      }
    }
    return true;
  }
  function insertMasterEffect(name,inputNode,outputNode=inputNode){
    const g=ensure(),stage=g&&Object.hasOwn(g.stages,name)?g.stages[name]:null;
    if(!stage||!inputNode||!outputNode||inputNode.context!==g.context||outputNode.context!==g.context||
       [stage.input,stage.output,g.dry,g.sum,g.output].includes(inputNode)||
       [stage.input,stage.output,g.dry,g.sum,g.output].includes(outputNode))return false;
    if(stage.effect)return stage.effect.input===inputNode&&stage.effect.output===outputNode;
    // The effect output is connected once; bypass remains until explicitly
    // enabled. Tape/DJ cannot add a second route to the destination.
    try{outputNode.connect(stage.output);}catch(_){return false;}
    stage.effect={input:inputNode,output:outputNode};
    return true;
  }
  function setMasterEffectEnabled(name,enabled){
    const g=ensure(),stage=g&&Object.hasOwn(g.stages,name)?g.stages[name]:null;
    if(!stage?.effect||typeof enabled!=="boolean")return false;
    if(stage.enabled===enabled)return true;
    const next=enabled?stage.effect.input:stage.output;
    const old=enabled?stage.output:stage.effect.input;
    try{
      stage.input.connect(next);
      try{stage.input.disconnect(old);}
      catch(error){try{stage.input.disconnect(next);}catch(_){}return false;}
    }catch(_){return false;}
    stage.enabled=enabled;return true;
  }
  function insertMasterFilter(node){return insertMasterEffect("dj",node)&&setMasterEffectEnabled("dj",true);}
  function syncChannelUI(key){
    const s=states[key],prefix="mix"+CHANNELS[key].title;
    for(const [suffix,prop,format]of [["Level","level",v=>v+"%"],["Pan","pan",v=>v===0?"C":v<0?"L "+(-v):"R "+v],["Low","low",v=>(v>0?"+":"")+v+"dB"],["High","high",v=>(v>0?"+":"")+v+"dB"]]){
      const el=byId(prefix+suffix),label=byId(prefix+suffix+"Val");
      if(el){el.value=s[prop];if(prop==="pan"&&graph){el.disabled=!graph.channelNodes[key].pan;if(el.disabled)el.title="Stereo panning unavailable in this browser";}}
      if(label)label.textContent=format(s[prop]);
    }
    for(const [suffix,prop] of [["Mute","mute"],["Solo","solo"]]){
      const el=byId(prefix+suffix);
      if(el){el.setAttribute("aria-pressed",String(s[prop]));el.classList.toggle("on",s[prop]);}
    }
  }
  function snapshot(){return {channels:Object.fromEntries(Object.entries(states).map(([k,v])=>[k,{...v}])),groups:{...groups},master:{...master}};}
  root.GrooveMixer={input,groupInput,masterInput,effectsReturn,output,setMasterVolume,configureMaster,reduction,setGroup,setChannel,isChannelAudible,duck,insertMasterEffect,setMasterEffectEnabled,insertMasterFilter,snapshot};

  // Wrap context initialization only. Never wrap individual voices or mutate
  // master volume when a voice is scheduled.
  const origInit=root.initAudio;
  if(typeof origInit==="function"){
    root.initAudio=function(...args){const result=origInit.apply(this,args);ensure();return result;};
  }
  function mount(){
    if(byId("grooveMixer"))return;
    const app=root.document.querySelector(".app"),topbar=root.document.querySelector(".topbar");
    if(!app||!topbar)return;
    const strip=root.document.createElement("section");strip.id="grooveMixer";strip.className="panel";
    strip.setAttribute("aria-label","Individual sound mixer");
    const controls=(key,def)=>{
      const p="mix"+def.title;
      const range=(suffix,label,min,max,val)=>'<label class="control">'+label+' <input id="'+p+suffix+'" aria-label="'+def.label+' '+label+'" type="range" min="'+min+'" max="'+max+'" value="'+val+'" style="width:76px"><span id="'+p+suffix+'Val"></span></label>';
      return '<div class="ga-mixer-channel" style="border:1px solid var(--border,#2c3446);border-radius:8px;padding:8px;display:grid;gap:6px;min-width:0;">'+
       '<div class="row"><strong>'+def.label+'</strong><button type="button" class="mute" id="'+p+'Mute" aria-label="Mute '+def.label+'" aria-pressed="false">M</button><button type="button" class="solo" id="'+p+'Solo" aria-label="Solo '+def.label+'" aria-pressed="false">S</button></div>'+
       range("Level","Level",0,130,100)+range("Pan","Pan",-100,100,0)+range("Low","Low EQ",-9,9,0)+range("High","High EQ",-9,9,0)+'</div>';
    };
    strip.innerHTML='<div class="row"><strong>Individual sound mixer</strong><span class="hint">Level, pan and two-band EQ per channel. Solo isolates these routes only.</span></div>'+
      '<div class="row" style="gap:14px;">'+Object.entries(GROUPS).map(([key,g])=>'<label class="control">'+g.label+' bus <input id="bus'+g.title+'Vol" type="range" min="0" max="130" value="100" style="width:74px;"><span id="bus'+g.title+'Val">100%</span></label>').join("")+
      '<label class="control" title="Master safety compression; not an absolute clipping guarantee"><input id="masterLimiterOn" type="checkbox" checked> Master Safety Limiter</label></div>'+
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:7px">'+Object.entries(CHANNELS).map(([key,def])=>controls(key,def)).join("")+'</div>';
    // Keep the sequencer immediately below the primary control surface.
    const arrangement=byId("patternDock");
    if(arrangement?.parentNode===app)app.insertBefore(strip,arrangement);else app.appendChild(strip);
    for(const [key,g] of Object.entries(GROUPS)){
      const el=byId("bus"+g.title+"Vol");if(el)el.addEventListener("input",()=>setGroup(key,Number(el.value)));
    }
    const limit=byId("masterLimiterOn");if(limit)limit.addEventListener("change",()=>configureMaster({limiterEnabled:limit.checked}));
    for(const [key,def] of Object.entries(CHANNELS)){
      const prefix="mix"+def.title;
      for(const [suffix,prop]of [["Level","level"],["Pan","pan"],["Low","low"],["High","high"]]){
        const el=byId(prefix+suffix);if(el)el.addEventListener("input",()=>setChannel(key,{[prop]:Number(el.value)}));
      }
      for(const [suffix,prop]of [["Mute","mute"],["Solo","solo"]]){
        const el=byId(prefix+suffix);if(el)el.addEventListener("click",()=>setChannel(key,{[prop]:!states[key][prop]}));
      }
      syncChannelUI(key);
    }
  }
  if(root.document){if(root.document.readyState==="loading")root.document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();}
})(globalThis);
