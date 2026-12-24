(function () {
  function initMastering() {
    if (document.getElementById('masteringBar')) return;
    const app = document.querySelector('.app');
    if (!app) return;

    const bar = document.createElement('div');
    bar.id = 'masteringBar';
    bar.style.cssText = 'background:#171b24;border:1px solid #2c3446;border-radius:12px;padding:10px 14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;';
    bar.innerHTML = `
      <div class="row" style="gap:10px;flex-wrap:wrap;">
        <strong style="font-size:12px;color:#22c55e;">Master EQ & Limiter</strong>
        <label class="control" title="Sub & Kick punch shelf (85 Hz)">
          Low (85Hz)
          <input id="eqLowGain" type="range" min="-12" max="12" step="0.5" value="1.5" style="width:76px;accent-color:#22c55e;" />
          <span id="eqLowVal" style="min-width:36px;">+1.5dB</span>
        </label>
        <label class="control" title="Parametric Mid Bell (250 Hz - 4 kHz)">
          Mid Freq
          <input id="eqMidFreq" type="range" min="250" max="4000" step="10" value="1100" style="width:76px;accent-color:#22d3ee;" />
          <span id="eqMidFreqVal" style="min-width:44px;">1.1kHz</span>
        </label>
        <label class="control" title="Parametric Mid Boost / Scoop">
          Mid Gain
          <input id="eqMidGain" type="range" min="-12" max="12" step="0.5" value="0" style="width:72px;accent-color:#22d3ee;" />
          <span id="eqMidGainVal" style="min-width:34px;">0.0dB</span>
        </label>
        <label class="control" title="Parametric Mid Q Bandwidth (0.5 Wide -> 6.0 Surgical)">
          Q
          <input id="eqMidQ" type="range" min="0.5" max="6.0" step="0.1" value="1.4" style="width:58px;accent-color:#22d3ee;" />
          <span id="eqMidQVal" style="min-width:24px;">1.4</span>
        </label>
        <label class="control" title="Hi-Hat & Air Sparkle shelf (7.5 kHz)">
          High (7.5k)
          <input id="eqHighGain" type="range" min="-12" max="12" step="0.5" value="1.0" style="width:76px;accent-color:#a855f7;" />
          <span id="eqHighVal" style="min-width:36px;">+1.0dB</span>
        </label>
        <button id="eqResetBtn" style="padding:3px 7px;font-size:11px;">Flat EQ</button>
      </div>
      <div class="row" style="gap:8px;">
        <label class="control" title="Master safety compressor threshold; not absolute peak ceiling">
          Threshold
          <input id="limCeiling" type="range" min="-12" max="0" step="0.5" value="-1.0" style="width:72px;accent-color:#ef4444;" />
          <span id="limCeilingVal" style="min-width:38px;">-1.0dB</span>
        </label>
        <div style="display:flex;align-items:center;gap:4px;font-size:11px;color:#98a3b8;" title="Real-time Limiter Gain Reduction">
          <span>GR:</span>
          <div style="width:54px;height:8px;background:#0d1017;border:1px solid #2c3446;border-radius:999px;overflow:hidden;">
            <div id="limGrFill" style="height:100%;width:0%;background:#ef4444;transition:width 0.06s;"></div>
          </div>
          <span id="limGrText" style="min-width:32px;color:#fca5a5;">0dB</span>
        </div>
      </div>
    `;

    const patternDock = document.getElementById('patternDock');
    if (patternDock) {
      app.insertBefore(bar, patternDock);
    } else {
      app.appendChild(bar);
    }

    // The central mixer owns every master node and the single destination
    // connection. This module owns only legacy EQ/limiter controls.
    const mixer=()=>window.GrooveMixer;
    function fmtDb(value) {
      const n=Number(value);return (n>0?"+":"")+n.toFixed(1)+"dB";
    }
    function fmtFreq(value) {
      const n=Number(value);return n>=1000?(n/1000).toFixed(1)+"kHz":n+"Hz";
    }
    const bindings=[
      ["eqLowGain","low","eqLowVal",fmtDb],
      ["eqMidFreq","midHz","eqMidFreqVal",fmtFreq],
      ["eqMidGain","mid","eqMidGainVal",fmtDb],
      ["eqMidQ","midQ","eqMidQVal",value=>Number(value).toFixed(1)],
      ["eqHighGain","high","eqHighVal",fmtDb],
      ["limCeiling","ceiling","limCeilingVal",fmtDb]
    ];
    for(const [id,key,labelId,format] of bindings){
      const el=document.getElementById(id),label=document.getElementById(labelId);
      if(!el||!label)continue;
      el.addEventListener("input",()=>{
        const value=Number(el.value);
        if(!Number.isFinite(value))return;
        label.textContent=format(value);
        mixer()?.configureMaster({[key]:value});
      });
      // Initialize state before an audio context exists; never start audio.
      mixer()?.configureMaster({[key]:Number(el.value)});
    }
    document.getElementById("eqResetBtn").onclick=()=>{
      const resets={eqLowGain:0,eqMidFreq:1100,eqMidGain:0,eqMidQ:1.4,eqHighGain:0};
      for(const [id,value] of Object.entries(resets)){
        const el=document.getElementById(id);
        if(el){el.value=value;el.dispatchEvent(new Event("input",{bubbles:true}));}
      }
    };
    const grFill=document.getElementById("limGrFill"),grText=document.getElementById("limGrText");
    function updateGr(){
      const reduction=Number(mixer()?.reduction()??0);
      const red=Number.isFinite(reduction)?Math.abs(Math.min(0,reduction)):0;
      if(grFill)grFill.style.width=Math.min(100,red/12*100)+"%";
      if(grText)grText.textContent="-"+red.toFixed(1)+"dB";
      requestAnimationFrame(updateGr);
    }
    requestAnimationFrame(updateGr);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMastering);
  } else {
    initMastering();
  }
})();
