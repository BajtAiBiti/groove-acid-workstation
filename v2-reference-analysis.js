/* V2 local reference measurements — no playback, network, note/beat reconstruction or storage. */
(function(root) {
  "use strict";
  const MAX_BYTES = 8 * 1024 * 1024;
  const MAX_SECONDS = 180;
  const WINDOW_SECONDS = 0.02;
  const MIN_RISE_GAP_SECONDS = 0.12;
  const dbfs = amplitude => amplitude > 0 ? 20 * Math.log10(amplitude) : null;

  function parsePcm16(buffer) {
    if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 44 || buffer.byteLength > MAX_BYTES) {
      throw new Error("Choose a PCM 16-bit WAV up to 8 MiB.");
    }
    const view = new DataView(buffer);
    const word = p => String.fromCharCode(view.getUint8(p), view.getUint8(p+1), view.getUint8(p+2), view.getUint8(p+3));
    if (word(0) !== "RIFF" || word(8) !== "WAVE") throw new Error("Ordinary RIFF WAV required.");
    const end = view.getUint32(4, true) + 8;
    if (end < 44 || end > buffer.byteLength) throw new Error("Invalid WAV container.");
    let format = null, data = null;
    for (let p = 12; p < end;) {
      if (end-p < 8) throw new Error("Incomplete WAV chunk header.");
      const kind = word(p), length = view.getUint32(p+4, true);
      const start = p+8, next = start+length+(length%2);
      if (next > end) throw new Error("Invalid WAV chunk length.");
      if (kind === "fmt ") {
        if (format || length<16) throw new Error("Invalid WAV format chunk.");
        format = {
          code:view.getUint16(start,true), channels:view.getUint16(start+2,true),
          rate:view.getUint32(start+4,true), byteRate:view.getUint32(start+8,true),
          align:view.getUint16(start+12,true), bits:view.getUint16(start+14,true)
        };
      } else if (kind === "data") {
        if (data) throw new Error("Multiple WAV data chunks are unsupported.");
        data = {offset:start, length};
      }
      p = next;
    }
    if (!format || !data || format.code!==1 || format.bits!==16 ||
        format.channels<1 || format.channels>8 || format.rate<8000 ||
        format.rate>192000 || format.align!==format.channels*2 ||
        format.byteRate!==format.rate*format.align || !data.length ||
        data.length%format.align !== 0) {
      throw new Error("A valid PCM 16-bit WAV is required.");
    }
    const frames = data.length/format.align, durationSeconds = frames/format.rate;
    if (durationSeconds>MAX_SECONDS) throw new Error("Choose a reference clip under 3 minutes.");
    return {view,format,data,frames,durationSeconds};
  }

  function quantile(values, q) {
    if (!values.length) return 0;
    const sorted = [...values].sort((a,b)=>a-b);
    const pos = (sorted.length-1)*q, lo=Math.floor(pos), hi=Math.ceil(pos);
    return sorted[lo]+(sorted[hi]-sorted[lo])*(pos-lo);
  }

  function estimatePulse(rises, windowSeconds, durationSeconds, strongestWindow) {
    // Relative rise threshold adapts to signal energy; fixed floor rejects
    // noise-level changes. No spectral decomposition, note or event output.
    const center = quantile(rises,0.5);
    const mad = quantile(rises.map(x=>Math.abs(x-center)),0.5);
    const threshold = Math.max(0.002, strongestWindow*0.08, center+4*mad);
    const minimumGap = Math.max(1,Math.ceil(MIN_RISE_GAP_SECONDS/windowSeconds));
    const peaks=[];
    for (let i=1;i<rises.length;i++) {
      if (rises[i]<threshold || rises[i]<=(rises[i-1]||0) || rises[i]<(rises[i+1]||0)) continue;
      const previous = peaks[peaks.length-1];
      if (previous!==undefined && i-previous<minimumGap) {
        if (rises[i]>rises[previous]) peaks[peaks.length-1]=i;
      } else {
        peaks.push(i);
      }
    }
    const density = durationSeconds>=1 ? peaks.length/durationSeconds : null;
    const unknown = reason => ({energyRisesPerSecond:density, pulse:{status:"unknown",reason}});
    if (!strongestWindow) return unknown("silence");
    if (durationSeconds<8) return unknown("short-clip");
    if (peaks.length<8) return unknown("too-few-rises");

    const intervals=[];
    for(let i=1;i<peaks.length;i++) intervals.push((peaks[i]-peaks[i-1])*windowSeconds);
    const period=quantile(intervals,0.5);
    if (period<0.30 || period>1.50) return unknown("outside-pulse-range");
    const tolerance=Math.max(windowSeconds*1.5,period*0.08);
    const fraction=intervals.filter(value=>Math.abs(value-period)<=tolerance).length/intervals.length;
    if (fraction<0.85) return unknown("irregular-rises");
    // This is a regular energy-pulse rate, not a beat tracker; deliberately
    // never fold half/double rates, infer missing beats, or return onset times.
    return {
      energyRisesPerSecond:density,
      pulse:{
        status:"candidate",
        pulsesPerMinute:Math.round(60/period),
        intervalConsistencyPercent:Math.round(fraction*100),
        consistency:durationSeconds>=15 && intervals.length>=12 && fraction>=0.92 ? "strong" : "limited"
      }
    };
  }

  function analyzeWav(buffer) {
    const {view,format,data,frames,durationSeconds}=parsePcm16(buffer);
    const hop=Math.max(1,Math.round(format.rate*WINDOW_SECONDS));
    const actualWindowSeconds=hop/format.rate;
    let totalEnergy=0, peak=0, strongestWindow=0;
    const windows=[];
    for(let start=0;start<frames;start+=hop) {
      const stop=Math.min(start+hop,frames);
      let energy=0;
      for(let frame=start;frame<stop;frame++) {
        const offset=data.offset+frame*format.align;
        for(let channel=0;channel<format.channels;channel++) {
          const value=view.getInt16(offset+channel*2,true)/32768;
          energy+=value*value;
          peak=Math.max(peak,Math.abs(value));
        }
      }
      totalEnergy+=energy;
      // Do not inflate rise/percentile summaries with a final tiny window.
      if(stop-start>=hop/2 || windows.length===0) {
        const amplitude=Math.sqrt(energy/((stop-start)*format.channels));
        windows.push(amplitude);
        strongestWindow=Math.max(strongestWindow,amplitude);
      }
    }
    const rises=windows.map((value,i)=>i===0?0:Math.max(0,value-windows[i-1]));
    const pulse=estimatePulse(rises,actualWindowSeconds,durationSeconds,strongestWindow);
    // Only scalar metadata leaves this function. Internal sample windows and
    // rise positions are discarded, never saved, exported, played, or graphed.
    return {
      durationSeconds,
      channels:format.channels,
      sampleRate:format.rate,
      peakDbfs:dbfs(peak),
      rmsDbfs:dbfs(Math.sqrt(totalEnergy/(frames*format.channels))),
      levelWindowDbfs:{
        p10:dbfs(quantile(windows,0.1)),
        p50:dbfs(quantile(windows,0.5)),
        p90:dbfs(quantile(windows,0.9))
      },
      energyRisesPerSecond:pulse.energyRisesPerSecond,
      pulse:pulse.pulse
    };
  }

  const REASONS={
    "silence":"no signal", "short-clip":"clip shorter than 8 seconds",
    "too-few-rises":"too few clear energy rises", "outside-pulse-range":"rise spacing outside 40–200 pulses/min",
    "irregular-rises":"energy rises are not regular enough"
  };
  function formatSummary(info) {
    const db = value => value===null?"silence":value.toFixed(1)+" dBFS";
    const density = info.energyRisesPerSecond===null?"unknown":info.energyRisesPerSecond.toFixed(1)+"/s";
    const levels = info.levelWindowDbfs;
    const pulse = info.pulse.status==="candidate"
      ? "Candidate energy pulse rate: "+info.pulse.pulsesPerMinute+"/min ("+info.pulse.consistency+
        " interval consistency, "+info.pulse.intervalConsistencyPercent+"% near median spacing). Not necessarily beat tempo; could differ by subdivision."
      : "Pulse rate unknown ("+(REASONS[info.pulse.reason]||"insufficient evidence")+").";
    return "Peak "+db(info.peakDbfs)+" · Quiet/typical/loud window RMS (10th/50th/90th percentile): "+db(levels.p10)+" / "+db(levels.p50)+" / "+db(levels.p90)+
      " · Coarse energy-rise density "+density+" (not beat count). "+pulse+" All measurements local; RMS is not LUFS.";
  }

  root.GrooveAcidReferenceV2 = {analyzeWav,formatSummary};
})(globalThis);
