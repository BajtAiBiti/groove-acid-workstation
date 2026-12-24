/* Groove & Acid Learn Mode — local, text-only; never alters musical state. */
(function (root) {
  "use strict";
  const KEY = "ga.learn.v1";
  const MAX_WAV = 8 * 1024 * 1024;
  const GENRES = {
    acid: {label:"Acid techno", note:"A contrasting filter tone, resonance and expressive controls can give a bass part its character.", lessons:["orientation","acid-tone","acid-expression","arrange","reference"]},
    techno: {label:"Techno", note:"Rhythmic stability, careful sound balance and gradual changes are often important.", lessons:["orientation","rhythm","mix","arrange","reference"]},
    groove: {label:"Groove / funk", note:"Timing feel, dynamics, contrast and space help a rhythmic idea feel intentional.", lessons:["orientation","swing","polymeter","mix","reference"]}
  };
  const LESSONS = {
    orientation: {title:"Know the machine", concept:"The transport controls tempo and output volume; instrument tabs show different editing panels. A sequencer is an ordered set of positions. Active steps are not the same as the running playhead.", drill:"With transport stopped, find BPM, Swing and the instrument tabs. Identify their current values without changing your project.", tab:"Transport", target:"#bpm", question:"Which control sets the speed of the transport?", answers:["BPM","Volume","Mute"], correct:0},
    "acid-tone": {title:"Shape an acid tone", concept:"Cutoff controls which frequencies pass through a filter. Resonance emphasizes frequencies near the cutoff. Drive adds saturation; too much may obscure detail.", drill:"Open the Acid tab and locate Cutoff, Res and Drive. On your own project, compare their settings visually; change at most one control manually if desired and restore its previous value.", tab:"Acid", target:"#cutoff", question:"What tells the filter where its emphasis is centred?", answers:["Swing","Cutoff","Scene slot"], correct:1},
    "acid-expression": {title:"Accent and slide", concept:"Accent changes the emphasis of an event; slide connects pitch movement smoothly. They are separate expressive controls, not additional instrument tracks.", drill:"Find the Accent (A) and Slide (S) labels beneath the bass lane on your own patch. Identify the flags already present; this lesson does not set any notes.", tab:"Acid", target:"#bassGrid", question:"Which control relates to smooth pitch transitions?", answers:["Slide","Kick Accent","Volume"], correct:0},
    rhythm: {title:"Read the drum lanes", concept:"Separate drum lanes control separate voices. Velocity is about emphasis; muting a voice hides it from the mix without deleting the user's work.", drill:"Open Drums and identify the lane labels and their mute/solo controls. Notice the difference between step state and the lane controls. Leave any changes to your own project.", tab:"Drums", target:"#drumLanes", question:"What is a lane mute for?", answers:["Delete all steps","Silence that voice without deleting steps","Change tempo"], correct:1},
    swing: {title:"Feel and microtiming", concept:"Swing changes the relative spacing of alternating subdivisions. BPM is the overall pace, so swing and tempo are not interchangeable.", drill:"Locate Swing in the transport. Read the percentage. On your own work, decide whether more or less timing variation is desirable; no pattern is supplied.", tab:"Transport", target:"#swing", question:"Which parameter changes subdivision feel without directly changing BPM?", answers:["Drive","Swing","Resonance"], correct:1},
    polymeter: {title:"Different cycle lengths", concept:"Polymeter means lanes can repeat over different lengths. Their relative alignment changes over time while an underlying pulse stays shared.", drill:"Open the Polymeter tab and locate the lane length or step controls. Compare the lengths already shown on your own project; do not replace them.", tab:"Polymeter", target:"#polyLanes", question:"What is the defining property of polymeter?", answers:["Each lane uses a different output device","Lanes may have different cycle lengths","All tracks must be louder"], correct:1},
    mix: {title:"Space and balance", concept:"A balanced mix lets different voices be noticed without every voice occupying the foreground. Mute and solo help compare layers; output volume is not a substitute for balanced layers.", drill:"Find the volume control and a lane's mute/solo buttons. On your own work, assess which voice should occupy the foreground; make any decisions manually.", tab:"Transport", target:"#vol", question:"What can solo help you inspect?", answers:["A particular voice in isolation","A file's duration","A new preset"], correct:0},
    arrange: {title:"Scene-based arrangement", concept:"Scene slots hold states that can be recalled, while the arranger organizes sections. Contrast and gradual changes are arrangement decisions rather than a fixed sequence supplied by this lesson.", drill:"Locate the Scene Slots A–H dock. Identify the storage and recall controls; do not press Store or Clear while exploring. Plan your own section labels and contrast in words.", tab:"Scene rack", target:"#patternDock", question:"What does a scene slot represent?", answers:["The master volume only","An output file format","A stored project state to recall"], correct:2},
    reference: {title:"Reference-file basics", concept:"Duration is a time measurement. Sample RMS estimates average signal energy in dBFS; it is not perceptual loudness (LUFS), tempo or musical transcription.", drill:"Optional: choose a short PCM 16-bit WAV that you own or are allowed to use. The tool reads it locally for duration and approximate RMS only. Do not copy its musical content.", tab:null, target:null, question:"Does RMS in dBFS measure a listener's perceived loudness exactly?", answers:["Yes","No, it is a signal-level measurement"], correct:1}
  };
  const ids = new Set(Object.keys(LESSONS)), mounts = new WeakMap();
  function safeProgress(value) {
    const obj = value && typeof value === "object" ? value : {};
    return {genre:typeof obj.genre==="string" && Object.hasOwn(GENRES,obj.genre) ? obj.genre : "acid", completed:Array.isArray(obj.completed) ? [...new Set(obj.completed.filter(id => ids.has(id)))] : []};
  }
  function loadProgress() {
    try { return safeProgress(JSON.parse(root.localStorage.getItem(KEY) || "{}")); }
    catch (_) { return safeProgress(null); }
  }
  function saveProgress(progress) {
    try { root.localStorage.setItem(KEY,JSON.stringify(progress)); return true; }
    catch (_) { return false; }
  }
  function parseWav(buffer) {
    if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 44 || buffer.byteLength > MAX_WAV) throw new Error("Choose a PCM 16-bit WAV up to 8 MiB.");
    const v = new DataView(buffer);
    const word = p => String.fromCharCode(v.getUint8(p),v.getUint8(p+1),v.getUint8(p+2),v.getUint8(p+3));
    if (word(0)!=="RIFF" || word(8)!=="WAVE") throw new Error("Only ordinary RIFF WAV files are supported.");
    const end = v.getUint32(4,true)+8;
    if (end > v.byteLength || end < 44) throw new Error("Invalid WAV container.");
    let fmt = null, data = null;
    for (let p = 12; p+8 <= end;) {
      const kind=word(p), n=v.getUint32(p+4,true), start=p+8, next=start+n+(n%2);
      if (next>end) throw new Error("Invalid WAV chunk length.");
      if (kind==="fmt ") {
        if (fmt || n<16) throw new Error("Invalid WAV format chunk.");
        fmt={format:v.getUint16(start,true),channels:v.getUint16(start+2,true),rate:v.getUint32(start+4,true),align:v.getUint16(start+12,true),bits:v.getUint16(start+14,true)};
      } else if (kind==="data") {
        if (data) throw new Error("Multiple WAV data chunks are unsupported.");
        data={start,n};
      }
      p=next;
    }
    if (!fmt || !data || fmt.format!==1 || fmt.bits!==16 || fmt.channels<1 || fmt.channels>8 || fmt.rate<8000 || fmt.rate>192000 || fmt.align!==fmt.channels*2 || !data.n || data.n%fmt.align) throw new Error("A valid PCM 16-bit WAV is required.");
    const frames = data.n/fmt.align, duration=frames/fmt.rate;
    if (duration>180) throw new Error("Choose a reference clip under 3 minutes.");
    const stride=Math.max(1,Math.ceil(frames/100000));
    let sum=0,count=0;
    for(let i=0;i<frames;i+=stride) for(let ch=0;ch<fmt.channels;ch++) {
      const sample=v.getInt16(data.start+i*fmt.align+ch*2,true)/32768;
      sum+=sample*sample; count++;
    }
    const rms=Math.sqrt(sum/count);
    return {duration,channels:fmt.channels,sampleRate:fmt.rate,rmsDbfs:rms===0?null:20*Math.log10(rms)};
  }
  function mount(host, options) {
    if (!host || typeof host.appendChild!=="function") return null;
    if (mounts.has(host)) {const existing=mounts.get(host);if(options)existing.configure(options);return existing;}
    options=options||{};
    const doc=host.ownerDocument || root.document;
    let progress=loadProgress(), index=0, selected=null, highlight=null, timer=null, fileGeneration=0, dead=false;
    const element=(tag,text,className) => {
      const e=doc.createElement(tag); if (text) e.textContent=text; if (className) e.className=className; return e;
    };
    const btn=(text,action) => {const e=element("button",text,"ga-learn-button"); e.type="button";e.addEventListener("click",action);return e;};
    const panel=element("section","","ga-learn-panel");
    panel.setAttribute("aria-label","Learn mode");
    const header=element("header","","ga-learn-header");
    header.append(element("p","GUIDED LEARNING / 01","ga-learn-kicker"),element("h2","Learn the workstation"),element("p","Text lessons and manual drills. Use your own project; this panel never plays audio or writes musical patterns."));
    const controls=element("div","","ga-learn-controls");
    const genreLabel=element("label","Choose a learning path");
    const genreSelect=element("select");
    genreSelect.setAttribute("aria-label","Choose a learning path");
    for (const [id,genre] of Object.entries(GENRES)) {const opt=element("option",genre.label);opt.value=id;genreSelect.append(opt);}
    genreSelect.value=progress.genre;
    genreLabel.append(genreSelect);
    const counter=element("output","","ga-learn-counter");counter.setAttribute("aria-live","polite");
    controls.append(genreLabel,counter);
    const trackNote=element("p","","ga-learn-track-note");
    const lesson=element("article","","ga-learn-lesson");
    const navigation=element("div","","ga-learn-controls");
    const prev=btn("Previous lesson",()=>{index--;render();});
    const next=btn("Next lesson",()=>{index++;render();});
    const reset=btn("Reset progress",()=>{
      if (!root.confirm || !root.confirm("Clear only your saved Learn Mode progress?")) return;
      progress.completed=[];saveProgress(progress);index=0;render();
    });
    navigation.append(prev,next,reset);
    const status=element("p","","ga-learn-status");status.setAttribute("role","status");
    panel.append(header,controls,trackNote,lesson,navigation,status);
    host.appendChild(panel);
    function clearHighlight() {
      if (highlight) highlight.classList.remove("ga-learn-target");
      if (timer!==null) root.clearTimeout(timer);
      timer=null;highlight=null;
    }
    function locate(item) {
      clearHighlight();
      if (typeof options.onLocate==="function") {
        try { options.onLocate({tab:item.tab,selector:item.target}); }
        catch (_) {status.textContent="Open "+item.tab+" manually and try Locate again.";return;}
      }
      const target=doc.querySelector(item.target);if(target)root.GrooveV4?.reveal(target);
      if (!target || (!target.getClientRects().length)) {
        status.textContent="Open "+item.tab+" manually, then locate the labelled control. No setting was changed.";return;
      }
      target.classList.add("ga-learn-target");
      highlight=target;
      target.scrollIntoView({block:"center",behavior:"auto"});
      timer=root.setTimeout(clearHighlight,5000);
      status.textContent="Control highlighted for five seconds. No setting was changed.";
    }
    function fileCard() {
      const box=element("div","","ga-learn-reference");
      box.append(element("h3","Local reference analysis"),element("p","Optional. PCM 16-bit WAV only, up to 8 MiB and three minutes. The selected file stays in this browser; no playback, upload, notes or pattern extraction. Optional approximate energy pulse rate may be unknown and is not necessarily beat tempo."));
      const label=element("label","Select your own or authorized WAV");
      const input=element("input");input.type="file";input.accept=".wav,audio/wav,audio/wave";
      label.append(input);
      const result=element("output","No file selected.");result.setAttribute("aria-live","polite");
      input.addEventListener("change",async()=>{
        const generation=++fileGeneration;
        const file=input.files&&input.files[0];result.textContent="No file selected.";
        if(!file)return;
        if(file.size>MAX_WAV){result.textContent="File exceeds 8 MiB.";return;}
        result.textContent="Reading locally…";
        try {
          const buffer=await file.arrayBuffer();
          const info=parseWav(buffer);
          if(generation!==fileGeneration||dead)return;
          result.textContent=info.duration.toFixed(2)+" s · "+info.channels+" channel(s) · "+info.sampleRate+" Hz · RMS "+(info.rmsDbfs===null?"silence":info.rmsDbfs.toFixed(1)+" dBFS (sampled estimate)");
          if(root.GrooveAcidReferenceV2){try{const extended=root.GrooveAcidReferenceV2.analyzeWav(buffer);result.textContent+=" · "+root.GrooveAcidReferenceV2.formatSummary(extended);}catch(_){/* Keep verified base metadata if the optional analysis is unknown. */}}
        } catch(e) {if(generation===fileGeneration&&!dead)result.textContent=e instanceof Error?e.message:"Unable to read this WAV.";}
        finally {if(generation===fileGeneration&&!dead)input.value="";}
      });
      box.append(label,result);return box;
    }
    function render() {
      if(dead)return;
      clearHighlight();fileGeneration++;selected=null;status.textContent="";
      const genre=GENRES[progress.genre], list=genre.lessons;
      index=Math.max(0,Math.min(index,list.length-1));
      const id=list[index], item=LESSONS[id];
      counter.textContent=list.filter(x=>progress.completed.includes(x)).length+" / "+list.length+" lessons reviewed";
      trackNote.textContent=genre.note;
      lesson.replaceChildren();
      lesson.append(element("p","LESSON "+(index+1)+" / "+list.length,"ga-learn-kicker"),element("h3",item.title),element("p",item.concept),element("h4","Manual drill"),element("p",item.drill));
      if(item.target)lesson.append(btn("Locate control: "+item.tab,()=>locate(item)));
      if(id==="reference")lesson.append(fileCard());
      const quiz=element("fieldset","","ga-learn-quiz");
      quiz.append(element("legend",item.question));
      const feedback=element("p","","ga-learn-feedback");feedback.setAttribute("aria-live","polite");
      const complete=btn(progress.completed.includes(id)?"Reviewed":"Mark reviewed",()=>{
        if(selected!==item.correct)return;
        if(!progress.completed.includes(id))progress.completed.push(id);
        const saved=saveProgress(progress);
        complete.textContent="Reviewed";complete.disabled=true;
        counter.textContent=list.filter(x=>progress.completed.includes(x)).length+" / "+list.length+" lessons reviewed";
        status.textContent=saved?"Lesson marked reviewed on this device.":"Reviewed for this session; local storage is unavailable.";
      });
      complete.disabled=true;
      const answers=item.answers.map((answer,i)=>{
        const answerBtn=btn(answer,()=>{
          selected=i;answers.forEach((b,j)=>b.setAttribute("aria-pressed",j===i?"true":"false"));
          feedback.textContent=i===item.correct?(progress.completed.includes(id)?"Correct. This lesson is already reviewed.":"Correct. Mark reviewed when ready."):"Not quite. Re-read the concept and try again.";
          complete.disabled=i!==item.correct||progress.completed.includes(id);
        });answerBtn.setAttribute("aria-pressed","false");quiz.append(answerBtn);return answerBtn;
      });
      quiz.append(feedback,complete);lesson.append(quiz);
      prev.disabled=index===0;next.disabled=index===list.length-1;
    }
    genreSelect.addEventListener("change",()=>{
      if(Object.hasOwn(GENRES,genreSelect.value)){progress.genre=genreSelect.value;index=0;saveProgress(progress);render();}
    });
    const handle={configure(nextOptions){options=nextOptions||{};},destroy(){dead=true;fileGeneration++;clearHighlight();panel.remove();mounts.delete(host);}};
    mounts.set(host,handle);render();return handle;
  }
  root.GrooveAcidLearn={mount,parseWav,safeProgress};
  function boot(){const host=root.document.querySelector("[data-ga-learn], #learn-mode");if(host)mount(host);}
  if(root.document){if(root.document.readyState==="loading")root.document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();}
})(globalThis);
