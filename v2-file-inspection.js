(function(root,factory){
  const api=factory(); if(typeof module==='object'&&module.exports)module.exports=api;
  else root.GrooveAcidTranscription=api;
})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const LIMITS=Object.freeze({bytes:128*1024*1024,mp3Bytes:32*1024*1024,seconds:600,chapterSeconds:45,fft:8192,hop:2048,frames:14063});
const issuedReports=new WeakSet(),issuedBuffers=new WeakMap();
const UNK=()=>({status:'unknown',confidence:0});
const clamp=x=>Math.max(0,Math.min(1,x));
const WAV_CHUNKS=128;
const WAV_GUID_SUFFIX=[0x00,0x00,0x10,0x00,0x80,0x00,0x00,0xaa,0x00,0x38,0x9b,0x71];
const wavText=(d,i)=>String.fromCharCode(d.getUint8(i),d.getUint8(i+1),d.getUint8(i+2),d.getUint8(i+3));
function riffEnd(d,size){
 if(d.byteLength<12||wavText(d,0)!=='RIFF'||wavText(d,8)!=='WAVE')throw Error('Unsupported WAV container: only little-endian RIFF/WAVE is supported.');
 const end=d.getUint32(4,true)+8;if(end<44||end>size)throw Error('Truncated RIFF/WAVE container.');return end;
}
function wavFormat(d,n){
 if(n<16||d.byteLength<16)throw Error('Invalid WAV format chunk.');
 const containerFormat=d.getUint16(0,true),channels=d.getUint16(2,true),rate=d.getUint32(4,true),byteRate=d.getUint32(8,true),align=d.getUint16(12,true),bits=d.getUint16(14,true);
 let format=containerFormat,validBits=bits,channelMask=0;
 if(containerFormat===65534){
  if(n<40||d.byteLength<40||d.getUint16(16,true)<22||n!==18+d.getUint16(16,true))throw Error('Invalid WAVE_FORMAT_EXTENSIBLE format size.');
  validBits=d.getUint16(18,true);channelMask=d.getUint32(20,true);format=d.getUint32(24,true);
  if(![1,3].includes(format)||!WAV_GUID_SUFFIX.every((v,i)=>d.getUint8(28+i)===v))throw Error('Unsupported WAVE_FORMAT_EXTENSIBLE subformat GUID: PCM integer or IEEE float only.');
  if(channelMask!==0&&(channelMask.toString(2).replace(/0/g,'').length!==channels))throw Error('WAV channel mask disagrees with channel count.');
 }else if(![1,3].includes(format))throw Error('Unsupported WAV encoding: PCM integer or IEEE float32 only.');
 else if(!(n===16||(n===18&&d.byteLength>=18&&d.getUint16(16,true)===0)))throw Error('Invalid PCM/IEEE WAV format size.');
 if(![1,2].includes(channels))throw Error('Unsupported WAV channel count: choose mono or stereo.');
 if(rate<16000||rate>48000)throw Error('Unsupported WAV sample rate: use 16–48 kHz.');
 if(format===1&&(![8,16,24,32].includes(bits)||validBits<1||validBits>bits)||format===3&&(bits!==32||validBits!==32))throw Error('Unsupported WAV depth: PCM integer 8/16/24/32-bit or IEEE float32 only.');
 if(align!==channels*(bits/8)||byteRate!==rate*align)throw Error('Invalid WAV block alignment or byte rate.');
 return {format,containerFormat,channels,rate,byteRate,align,bits,validBits,channelMask,formatLabel:(format===3?'IEEE float32':'PCM '+bits+'-bit'+(validBits!==bits?' ('+validBits+' valid bits)':''))+(containerFormat===65534?' extensible':'')};
}
function wavData(fmt,data){
 if(!fmt||!data)throw Error('WAV is missing a format or data chunk.');
 if(!data.n||data.n%fmt.align)throw Error('Empty or incomplete WAV sample frame.');
 const count=data.n/fmt.align,duration=count/fmt.rate;
 if(duration>LIMITS.seconds||Math.ceil(count/LIMITS.hop)>LIMITS.frames)throw Error('File exceeds the analysis duration limit.');
 if(count*fmt.channels*4>256*1024*1024)throw Error('Decoded WAV exceeds the memory limit.');
 return {...fmt,duration,count,dataOffset:data.off,dataBytes:data.n};
}
function wavSample(d,m,i,ch){
 if(!Number.isInteger(i)||i<0||i>=m.count||!Number.isInteger(ch)||ch<0||ch>=m.channels)throw Error('WAV sample index outside source.');
 const p=m.dataOffset+i*m.align+ch*m.bits/8;
 if(m.format===3){const v=d.getFloat32(p,true);if(!Number.isFinite(v)||Math.abs(v)>4)throw Error('Invalid or over-range IEEE float WAV sample.');return v;}
 let raw;if(m.bits===8)raw=d.getUint8(p)-128;else if(m.bits===16)raw=d.getInt16(p,true);else if(m.bits===24){raw=d.getUint8(p)|d.getUint8(p+1)<<8|d.getUint8(p+2)<<16;if(raw&0x800000)raw-=0x1000000;}else raw=d.getInt32(p,true);
 if(m.validBits<m.bits&&raw%(2**(m.bits-m.validBits))!==0)throw Error('Non-zero padding bits in extensible PCM WAV sample.');
 return raw/2**(m.bits-1);
}
function readWav(bytes){
 if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<44||bytes.byteLength>LIMITS.bytes)throw Error('Choose a RIFF WAV up to 128 MiB.');
 const d=new DataView(bytes),end=riffEnd(d,bytes.byteLength);let fmt,data,chunks=0;
 for(let p=12;p<end;){
  if(++chunks>WAV_CHUNKS)throw Error('WAV has too many chunks; bounded header preflight stopped.');
  if(end-p<8)throw Error('Truncated WAV chunk header.');
  const id=wavText(d,p),n=d.getUint32(p+4,true),off=p+8,stop=off+n;if(stop>end||stop+(n%2)>end)throw Error('Truncated WAV chunk.');
  if(id==='fmt '){if(fmt)throw Error('Multiple WAV format chunks.');fmt=wavFormat(new DataView(bytes,off,Math.min(n,40)),n);}
  else if(id==='data'){if(data)throw Error('Multiple sample chunks are unsupported.');data={off,n};}
  p=stop+(n%2);
 }
 const meta=wavData(fmt,data);return {...meta,sample:(i,ch)=>wavSample(d,meta,i,ch)};
}
// Explicit, bounded local File.slice header check. Never read a data payload,
// never start a decoder, and never inspect every indexed library entry.
async function preflightWavFile(file,{authorized=false,oneShot=true,signal}={}){
 if(authorized!==true)throw Error('Confirm authorization for the selected WAV header.');
 const max=oneShot?2*1024*1024:LIMITS.bytes;if(!file||!Number.isInteger(file.size)||file.size<44||file.size>max||typeof file.slice!=='function')throw Error('Selected WAV is outside file size limits or header slicing unavailable.');
 let reads=0,bytesRead=0;
 const read=async(off,n)=>{abortCheck(signal);if(off<0||n<1||n>40||off+n>file.size||++reads>WAV_CHUNKS+2)throw Error('WAV header check exceeded bounds.');const bytes=await file.slice(off,off+n).arrayBuffer();abortCheck(signal);if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==n)throw Error('Truncated or changed WAV header.');bytesRead+=n;return new DataView(bytes);};
 const end=riffEnd(await read(0,12),file.size);let fmt,data,chunks=0;
 for(let p=12;p<end;){if(++chunks>WAV_CHUNKS)throw Error('WAV has too many chunks; bounded header preflight stopped.');if(end-p<8)throw Error('Truncated WAV chunk header.');const d=await read(p,8),id=wavText(d,0),n=d.getUint32(4,true),off=p+8,stop=off+n;if(stop>end||stop+(n%2)>end)throw Error('Truncated WAV chunk.');
  if(id==='fmt '){if(fmt||n<16)throw Error('Invalid or multiple WAV format chunks.');fmt=wavFormat(await read(off,Math.min(n,40)),n);}else if(id==='data'){if(data)throw Error('Multiple sample chunks are unsupported.');data={off,n};}p=stop+(n%2);
 }
 const m=wavData(fmt,data);if(oneShot&&(m.duration>3||m.count*m.channels*4>2*1024*1024))throw Error(m.duration>3?'WAV duration exceeds three-second one-shot limit.':'Decoded WAV exceeds 2 MiB one-shot memory limit.');
 return Object.freeze({status:'compatible-header',format:m.formatLabel,channels:m.channels,rate:m.rate,bits:m.bits,validBits:m.validBits,duration:m.duration,decodedBytes:m.count*m.channels*4,headerBytesRead:bytesRead,warning:'Header only; payload validity and browser/device memory are checked when loading.'});
}

function readMp3(bytes){
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<4||bytes.byteLength>LIMITS.mp3Bytes)throw Error('Choose an MP3 up to 32 MiB.');
  const b=new Uint8Array(bytes),end=b.length,d=new DataView(bytes);
  const marker=(p,chars)=>p>=0&&p+chars.length<=end&&[...chars].every((c,i)=>b[p+i]===c.charCodeAt(0));
  let p=0,limit=end;
  if(marker(0,'ID3')){
    if(end<10||![2,3,4].includes(b[3])||b[4]===255||[b[6],b[7],b[8],b[9]].some(x=>x&128))throw Error('Unsupported or invalid ID3 metadata.');
    const allowed=b[3]===2?0xc0:b[3]===3?0xe0:0xf0;
    if(b[5]&~allowed)throw Error('Invalid ID3 flags.');
    const size=b[6]*2097152+b[7]*16384+b[8]*128+b[9];
    const footer=b[3]===4&&(b[5]&16)?10:0;
    p=10+size+footer;
    if(p>end||(footer&&!marker(p-10,'3DI')))throw Error('Truncated ID3 metadata.');
  }
  if(limit-p>=128&&marker(limit-128,'TAG'))limit-=128;
  const audioStart=p;
  let rate=0,channels=0,frames=0,count=0,declaredFrames=null;
  const br1=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320,0];
  const br2=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160,0];
  while(p<limit){
    if(limit-p<4)throw Error('Truncated MP3 frame header.');
    const h=d.getUint32(p,false),version=(h>>>19)&3,layer=(h>>>17)&3,br=(h>>>12)&15,sr=(h>>>10)&3,pad=(h>>>9)&1,mode=(h>>>6)&3;
    if((h>>>21)!==2047||![2,3].includes(version)||layer!==1||br===0||br===15||sr===3)throw Error('Unsupported MP3 frame (MPEG-1/2 Layer III, non-free-format only).');
    const r=[44100,48000,32000][sr]/(version===3?1:2),ch=mode===3?1:2;
    const kbps=(version===3?br1:br2)[br],samples=version===3?1152:576;
    const length=Math.floor((version===3?144000:72000)*kbps/r)+pad;
    const overhead=4+(((h>>>16)&1)?0:2)+(version===3?(ch===1?17:32):(ch===1?9:17));
    if(length<overhead||p+length>limit)throw Error('Truncated or invalid MP3 frame.');
    if(frames&&(rate!==r||channels!==ch))throw Error('MP3 sample rate/channel changes are unsupported.');
    if(!frames){
      // Check optional Xing/Info/VBRI advertised frame counts against the actual scan.
      const x=p+overhead,v=p+36;
      if(x+8<=p+length&&(marker(x,'Xing')||marker(x,'Info'))){
        const flags=d.getUint32(x+4,false);
        if(flags&1){if(x+12>p+length)throw Error('Truncated MP3 index.');declaredFrames=d.getUint32(x+8,false);}
      }else if(v+18<=p+length&&marker(v,'VBRI'))declaredFrames=d.getUint32(v+14,false);
    }
    rate=r;channels=ch;frames++;count+=samples;p+=length;
    if(count>LIMITS.seconds*r+11520||Math.ceil(count/LIMITS.hop)>LIMITS.frames+6)throw Error('MP3 exceeds the decoded analysis duration limit.');
  }
  if(frames<2)throw Error('MP3 contains too few complete frames.');
  if(declaredFrames!==null&&(declaredFrames<1||Math.abs(declaredFrames-frames)>1))throw Error('MP3 index frame count disagrees with framing.');
  return {rate,channels,count,duration:count/rate,frames,audioStart,audioEnd:limit};
}
async function decodeMp3(bytes,meta,signal){
  abortCheck(signal);
  const C=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
  if(typeof C!=='function')throw Error('Local MP3 decoding is unavailable in this browser.');
  let pcm;
  try{
    // One-frame offline context exists solely for native decode. No rendering, graph, or playback.
    const ctx=new C(meta.channels,1,meta.rate);
    pcm=await ctx.decodeAudioData(bytes.slice(meta.audioStart,meta.audioEnd));
  }catch(_){abortCheck(signal);throw Error('This browser could not decode the selected MP3.');}
  abortCheck(signal);
  const count=pcm&&pcm.length,rate=pcm&&pcm.sampleRate,ch=pcm&&pcm.numberOfChannels;
  if(!Number.isInteger(count)||count<=0||rate!==meta.rate||ch!==meta.channels||
      count/rate>LIMITS.seconds||Math.ceil(count/LIMITS.hop)>LIMITS.frames||count>meta.count||
      meta.count-count>11520)throw Error('Decoded MP3 exceeds bounds or does not match its inspected framing.');
  const data=[];
  for(let i=0;i<ch;i++){
    const channel=pcm.getChannelData(i);
    if(!(channel instanceof Float32Array)||channel.length!==count)throw Error('Invalid decoded MP3 channel.');
    data.push(channel);
  }
  return {buffer:pcm,count,rate,channels:ch,duration:count/rate,sample(i,c){
    const sample=data[c][i];if(!Number.isFinite(sample)||Math.abs(sample)>4)throw Error('Invalid decoded MP3 sample.');
    return sample;
  }};
}


// Return only a decoded copy of a selected original authorized instrumental file.
// No render, oscillator, interpolation of missing portions, or audio graph here.
let analysisBusy=false;
async function reserveAnalysis(work){if(analysisBusy)throw Error('Another local inspection or decode is still running. Wait for it to finish.');analysisBusy=true;try{return await work();}finally{analysisBusy=false;}}
async function decodeImportedSource(bytes,opts={}){return reserveAnalysis(()=>decodeSource(bytes,opts));}
async function decodeAuthorizedOneShot(bytes,{format,authorized=false,signal}={}){
  return reserveAnalysis(async()=>{
    if(authorized!==true||!(bytes instanceof ArrayBuffer)||bytes.byteLength>2*1024*1024||!['wav','mp3'].includes(format))throw Error('Confirm an authorized local WAV or MP3 up to 2 MiB.');
    const meta=format==='wav'?readWav(bytes):readMp3(bytes);
    if(meta.duration>3+(format==='mp3'?11520/meta.rate:0))throw Error('One-shot must be no more than 3 seconds.');
    const buffer=await decodeSource(bytes,{format,authorized:true,signal,maxDecodedBytes:2*1024*1024},false);
    if(buffer.length/buffer.sampleRate>3)throw Error('Decoded one-shot exceeds 3 seconds.');
    return buffer;
  });
}
async function decodeSource(bytes,{format,authorized=false,instrumental=false,signal,maxDecodedBytes=256*1024*1024}={},requireInstrumental=true){
  if(authorized!==true||(requireInstrumental&&instrumental!==true))throw Error('Confirm permission and the required source type.');
  abortCheck(signal);
  if(!['wav','mp3'].includes(format)||!(bytes instanceof ArrayBuffer)||bytes.byteLength>(format==='mp3'?LIMITS.mp3Bytes:LIMITS.bytes))throw Error('Unsupported or oversized local source.');
  const copy=bytes.slice(0),meta=format==='mp3'?readMp3(copy):readWav(copy);
  if(!Number.isFinite(maxDecodedBytes)||maxDecodedBytes<0||meta.count*meta.channels*4>maxDecodedBytes)throw Error('Combined decoded source memory limit exceeded.');
  let pcm;
  if(format==='mp3')pcm=(await decodeMp3(copy,meta,signal)).buffer;
  else {
    // Copy the original decoded PCM samples into a browser AudioBuffer. This
    // is decoding existing source bytes (no graph, rendering, or synthesis).
    // Older runtimes without AudioBuffer construction retain native WAV decode.
    const A=globalThis.AudioBuffer;
    if(typeof A==='function'){
      try{pcm=new A({numberOfChannels:meta.channels,length:meta.count,sampleRate:meta.rate});}catch(_){throw Error('Browser could not allocate the decoded WAV buffer.');}
      if(!pcm||pcm.length!==meta.count||pcm.numberOfChannels!==meta.channels||pcm.sampleRate!==meta.rate)throw Error('Decoded WAV buffer differs from inspected framing.');
      for(let ch=0;ch<meta.channels;ch++){
        const out=pcm.getChannelData(ch);if(!(out instanceof Float32Array)||out.length!==meta.count)throw Error('Invalid decoded WAV channel.');
        for(let i=0;i<meta.count;i++){out[i]=meta.sample(i,ch);if(i%262144===0){abortCheck(signal);await new Promise(r=>setTimeout(r,0));}}
      }
    }else{
      const C=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;if(typeof C!=='function')throw Error('Local WAV decoding unavailable.');
      // Validate raw float/padding samples too, so a native decoder cannot
      // silently sanitize malformed values before the postflight checks.
      if(meta.format===3||meta.validBits<meta.bits)for(let ch=0;ch<meta.channels;ch++)for(let i=0;i<meta.count;i++){meta.sample(i,ch);if(i%262144===0){abortCheck(signal);await new Promise(r=>setTimeout(r,0));}}
      try{const ctx=new C(meta.channels,1,meta.rate),end=new DataView(copy).getUint32(4,true)+8;pcm=await ctx.decodeAudioData(copy.slice(0,end));}catch(_){abortCheck(signal);throw Error('This browser could not decode the selected WAV format.');}
      abortCheck(signal);if(!pcm||pcm.length!==meta.count||pcm.numberOfChannels!==meta.channels||pcm.sampleRate!==meta.rate)throw Error('Decoded WAV differs from its inspected framing.');
    }
  }
  abortCheck(signal);
  if(pcm.length*pcm.numberOfChannels*4>maxDecodedBytes||pcm.length/pcm.sampleRate>LIMITS.seconds)throw Error('Decoded source exceeds allowed bounds.');
  for(let ch=0;ch<pcm.numberOfChannels;ch++){
    const data=pcm.getChannelData(ch);
    if(!(data instanceof Float32Array)||data.length!==pcm.length)throw Error('Invalid decoded source channel.');
    for(let i=0;i<data.length;i++){
      if(!Number.isFinite(data[i])||Math.abs(data[i])>4)throw Error('Invalid decoded source sample.');
      if(i%262144===0){abortCheck(signal);await new Promise(r=>setTimeout(r,0));}
    }
  }
  abortCheck(signal);return pcm;
}

const WINDOW=Float64Array.from({length:LIMITS.fft},(_,j)=>.5-.5*Math.cos(2*Math.PI*j/(LIMITS.fft-1)));
function fftPower(real,imag){
  const N=real.length;
  for(let i=1,j=0;i<N;i++){let b=N>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=real[i];real[i]=real[j];real[j]=t;t=imag[i];imag[i]=imag[j];imag[j]=t;}}
  for(let len=2;len<=N;len*=2){
    const a=-2*Math.PI/len,cr=Math.cos(a),ci=Math.sin(a);
    for(let i=0;i<N;i+=len){let r=1,s=0;for(let j=0;j<len/2;j++){
      const u=i+j,v=u+len/2,x=real[v]*r-imag[v]*s,y=real[v]*s+imag[v]*r;
      real[v]=real[u]-x;imag[v]=imag[u]-y;real[u]+=x;imag[u]+=y;
      const rr=r*cr-s*ci;s=r*ci+s*cr;r=rr;
    }}
  }
  return real;
}
const names=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
function hzNote(hz){const midi=Math.round(69+12*Math.log2(hz/440));return {midi,name:names[((midi%12)+12)%12]+(Math.floor(midi/12)-1)};}
function chordCandidate(chroma){
  if(!Array.isArray(chroma)||chroma.length!==12||chroma.some(x=>!Number.isFinite(x)||x<0))return UNK();
  const total=chroma.reduce((a,b)=>a+b,0);if(total<=0)return UNK();
  const v=chroma.map(x=>x/total), candidates=[];
  for(let r=0;r<12;r++)for(const [quality,third] of [['major',4],['minor',3]]){
    const t=[v[r],v[(r+third)%12],v[(r+7)%12]],coverage=t.reduce((a,b)=>a+b,0),floor=Math.min(...t);
    candidates.push({name:names[r]+' '+quality,score:coverage*.8+floor*.6,coverage,floor});
  }
  candidates.sort((a,b)=>b.score-a.score);const [a,b]=candidates,margin=a.score-b.score;
  if(a.coverage<.60||a.floor<.10||margin<.045)return UNK();
  return {status:'candidate',label:a.name,confidence:clamp((a.coverage-.4)*.9+margin*1.6)};
}
function bassCandidate(peaks){
  const p=peaks.filter(x=>x.hz>=40&&x.hz<=300&&x.power>0).sort((a,b)=>b.power-a.power);
  if(!p.length)return UNK();const energy=p.reduce((a,b)=>a+b.power,0),a=p[0], note=hzNote(a.hz);
  // A low-frequency dominant peak is only a candidate, not an isolated bass part.
  const competing=p.filter(q=>q!==a&&Math.abs(q.hz/a.hz-Math.round(q.hz/a.hz))>.045&&Math.abs(q.hz-a.hz)>8);
  const ratio=a.power/energy;if(ratio<.36||(competing[0]&&competing[0].power>a.power*.70))return UNK();
  return {status:'candidate',label:note.name,midi:note.midi,confidence:clamp(ratio*.7)};
}
function median(values){
  const copy=values.slice().sort((a,b)=>a-b),mid=Math.floor(copy.length/2);
  return copy.length%2?copy[mid]:(copy[mid-1]+copy[mid])/2;
}
// Positive per-bin spectral power flux, normalized by both frames' energy.
// History is bounded to 12 comparisons, each for low/mid/high frequency bands.
function createFluxDetector(binHz){
  if(!Number.isFinite(binHz)||binHz<1||binHz>100)throw Error('Invalid spectral resolution.');
  let previous=null,lastTransient=-Infinity;
  const histories=[[],[],[]], minBaseline=4, maxBaseline=12;
  function reset(){previous=null;lastTransient=-Infinity;histories.forEach(h=>h.length=0);}
  function observe(power,rms,time){
    if(!power||!Number.isInteger(power.length)||power.length<2||power.length>LIMITS.fft/2+1||
      !Number.isFinite(rms)||!Number.isFinite(time)||rms<.001){reset();return UNK();}
    let energy=0,priorEnergy=0,flux=[0,0,0];
    const current=new Float64Array(power.length);
    for(let i=1;i<power.length;i++){
      const hz=i*binHz;if(hz<40||hz>=10000)continue;
      const p=power[i];if(!Number.isFinite(p)||p<0){reset();return UNK();}
      current[i]=p;energy+=p;
      if(previous&&previous.length===power.length){const prior=previous[i];priorEnergy+=prior;
        flux[hz<150?0:hz<1800?1:2]+=Math.max(0,p-prior);}
    }
    if(!Number.isFinite(energy)||!Number.isFinite(priorEnergy)||flux.some(x=>!Number.isFinite(x))||energy<=1e-10){reset();return UNK();}
    if(!previous||previous.length!==power.length){reset();previous=current;return UNK();}
    const denominator=energy+priorEnergy;
    if(!Number.isFinite(denominator)||denominator<=1e-10){reset();return UNK();}
    flux=flux.map(x=>x/denominator);
    if(flux.some(x=>!Number.isFinite(x)||x<0||x>1)){reset();return UNK();}
    previous=current;
    const ready=histories.every(h=>h.length>=minBaseline),thresholds=histories.map(h=>{
      if(!h.length)return .055;
      const m=median(h),mad=median(h.map(x=>Math.abs(x-m)));
      return Math.max(.055,m+3*mad+.025);
    });
    for(let k=0;k<3;k++){histories[k].push(flux[k]);if(histories[k].length>maxBaseline)histories[k].shift();}
    if(!ready||time-lastTransient<.08)return UNK();
    const excess=flux.map((x,i)=>Math.max(0,x-thresholds[i])),max=Math.max(...excess),idx=excess.indexOf(max),total=excess.reduce((a,b)=>a+b,0);
    if(max<.025||max/Math.max(total,1e-10)<.60)return UNK();
    lastTransient=time;
    return {status:'candidate',label:['low transient','mid transient','high transient'][idx],
      confidence:Math.min(.7,.30+max*.7)};
  }
  return Object.freeze({observe,reset});
}
function frameFeatures(wav,start,scratch){
  const N=LIMITS.fft,{re,im,power}=scratch;power.fill(0);let sum=0,n=0,peak=0;
  // Average channel powers rather than mix signals (avoids anti-phase cancellation).
  for(let ch=0;ch<wav.channels;ch++){
    let channelEnergy=0;
    for(let j=0;j<N;j++){const v=wav.sample(start+j,ch);channelEnergy+=v*v;peak=Math.max(peak,Math.abs(v));re[j]=v*WINDOW[j];im[j]=0;}
    sum+=channelEnergy;n+=N;
    if(channelEnergy===0)continue; // Exact silence needs no transform.
    fftPower(re,im);for(let k=1;k<power.length;k++)power[k]+=(re[k]*re[k]+im[k]*im[k])/(N*N*wav.channels);
  }
  const rms=Math.sqrt(sum/Math.max(1,n)), peaks=[],chroma=Array(12).fill(0),bin=wav.rate/N;
  const bands=[0,0,0];
  for(let k=1;k<power.length;k++){const hz=k*bin;if(hz>=40&&hz<7500)bands[hz<150?0:hz<1800?1:2]+=power[k];}
  const total=bands.reduce((a,b)=>a+b,0);
  const measurement=Object.freeze({rms,peak,bands:rms>=.001&&total>1e-12?Object.freeze(bands.map(x=>x/total)):null});
  if(rms<.001)return {rms,power,peaks,chroma,measurement};
  for(let k=1;k<power.length-1;k++){
    const hz=k*bin,p=power[k];
    if(hz<40||hz>2500||p<=power[k-1]||p<=power[k+1]||p<1e-10)continue;
    const den=power[k-1]-2*p+power[k+1],offset=den?Math.max(-.5,Math.min(.5,.5*(power[k-1]-power[k+1])/den)):0;
    const f=(k+offset)*bin;peaks.push({hz:f,power:p});
    if(f>=120){const midi=hzNote(f).midi;chroma[((midi%12)+12)%12]+=Math.sqrt(p);}
  }
  return {rms,power,peaks,chroma,measurement};
}
function abortCheck(signal){if(signal&&signal.aborted){const e=Error('Analysis cancelled.');e.name='AbortError';throw e;}}
async function inspectWav(bytes,opts={}){return inspectAudio(bytes,{...opts,format:'wav'});}
async function inspectAudio(bytes,opts={}){return reserveAnalysis(()=>inspectAudioInternal(bytes,opts));}
async function inspectAudioInternal(bytes,{format='wav',authorized=false,signal,onProgress}={}){
  if(authorized!==true)throw Error('Confirm this is your own or authorized file before inspection.');
  abortCheck(signal);
  if(format!=='wav'&&format!=='mp3')throw Error('Choose WAV or MP3.');
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength>(format==='mp3'?LIMITS.mp3Bytes:LIMITS.bytes))throw Error(format==='mp3'?'Choose an MP3 up to 32 MiB.':'Choose a WAV up to 128 MiB.');
  // Snapshot before validation and asynchronous decoding; the original buffer remains unchanged.
  const snapshot=bytes.slice(0);
  const wav=format==='wav'?readWav(snapshot):await decodeMp3(snapshot,readMp3(snapshot),signal);
  abortCheck(signal);return inspectPcm(wav,{signal,onProgress});
}
// One-file processing shares one bounded native decode with original-source playback.
// This accepts authorized mixed recordings too; it never claims isolated instruments.
async function inspectAndDecode(bytes,{format='wav',authorized=false,signal,onProgress}={}){
 return reserveAnalysis(async()=>{
  const buffer=await decodeSource(bytes,{format,authorized,signal,maxDecodedBytes:256*1024*1024},false);
  abortCheck(signal);const count=buffer.length,rate=buffer.sampleRate,channels=buffer.numberOfChannels,data=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
  const report=await inspectPcm({count,rate,channels,duration:count/rate,sample:(i,c)=>data[c][i]},{signal,onProgress});
  abortCheck(signal);issuedBuffers.set(buffer,report);return Object.freeze({report,buffer});
 });
}
async function inspectPcm(wav,{signal,onProgress}){
  const frames=[],chapters=[],period=LIMITS.hop/wav.rate;
  const detector=createFluxDetector(wav.rate/LIMITS.fft);
  const scratch={re:new Float64Array(LIMITS.fft),im:new Float64Array(LIMITS.fft),power:new Float64Array(LIMITS.fft/2+1)};
  // Chapters are literal time sections, not inferred song structure. Windows crossing a chapter
  // boundary remain intact and belong to the chapter containing their start.
  const chapterSamples=wav.rate*LIMITS.chapterSeconds;
  let start=0,i=0,lastYield=Date.now(),sourcePeak=0;
  for(let c=0;c*chapterSamples<wav.count;c++){
    const chapterStart=c*chapterSamples,chapterEnd=Math.min(wav.count,chapterStart+chapterSamples),firstFrame=frames.length;
    for(;start<chapterEnd;start+=LIMITS.hop,i++){
    abortCheck(signal);
    // Incomplete tail is explicitly unknown; never infer or extend missing content.
    const end=Math.min(wav.count,start+LIMITS.fft),time=start/wav.rate;
    if(end-start<LIMITS.fft){for(let ch=0;ch<wav.channels;ch++)for(let j=start;j<end;j++)sourcePeak=Math.max(sourcePeak,Math.abs(wav.sample(j,ch)));frames.push({start:time,end:end/wav.rate,status:'partial',measurement:null,percussion:UNK(),bass:UNK(),chord:UNK()});detector.reset();}
    else {
      const f=frameFeatures(wav,start,scratch),silent=f.rms<.001;sourcePeak=Math.max(sourcePeak,f.measurement.peak);
      const percussion=detector.observe(f.power,f.rms,time);
      frames.push({start:time,end:end/wav.rate,status:silent?'silence':'observed',measurement:f.measurement,percussion,bass:silent?UNK():bassCandidate(f.peaks),chord:silent?UNK():chordCandidate(f.chroma)});
    }
    if(i%8===0||Date.now()-lastYield>=24){if(onProgress)onProgress(Math.min(.999,(start+LIMITS.hop)/wav.count));await new Promise(r=>setTimeout(r,0));lastYield=Date.now();}
    }
    chapters.push(Object.freeze({index:c,start:chapterStart/wav.rate,end:chapterEnd/wav.rate,firstFrame,frameEnd:frames.length}));
  }
  abortCheck(signal);if(onProgress)onProgress(1);abortCheck(signal);
  for(const frame of frames){Object.freeze(frame.percussion);Object.freeze(frame.bass);Object.freeze(frame.chord);Object.freeze(frame);}
  Object.freeze(frames);Object.freeze(chapters);
  const report=Object.freeze({format:'groove-inspection-v1',duration:wav.duration,windowSeconds:LIMITS.fft/wav.rate,hopSeconds:period,sourcePeak,frames,chapters,
    warning:'Mixed-file heuristic candidates, not separated tracks. Vocals, effects and other instruments can interfere. Time chapters are navigation sections, not inferred musical structure. Unknown/silence/partial windows are not filled. Confidence is a heuristic score, not a measured probability.'});
  issuedReports.add(report);return report;
}
// Export only observations explicitly accepted by the user from this same authorized inspection.

const issuedDescriptors=new WeakSet();
async function inspectSampleDescriptor(bytes,{format,authorized=false,signal}={}){
 return reserveAnalysis(async()=>{
  if(authorized!==true||!(bytes instanceof ArrayBuffer)||bytes.byteLength>2*1024*1024||!['wav','mp3'].includes(format))throw Error('Confirm an authorized local WAV/MP3 clip up to 2 MiB.');
  abortCheck(signal);
  const copy=bytes.slice(0),meta=format==='wav'?readWav(copy):readMp3(copy);
  if(meta.duration>3+(format==='mp3'?11520/meta.rate:0))throw Error('Reference and candidate clips must be no more than three seconds.');
  const pcm=format==='wav'?meta:await decodeMp3(copy,meta,signal);
  if(pcm.duration>3||pcm.count*pcm.channels*4>2*1024*1024)throw Error('Decoded clip exceeds duration or memory limits.');
  return measureClipPcm(pcm,signal);
 });
}
async function measureClipPcm(pcm,signal,estimated=false){
  let energy=0,peak=0;const quarter=[0,0,0,0],bands=[0,0,0],N=LIMITS.fft,re=new Float64Array(N),im=new Float64Array(N);let centroidNum=0,centroidDen=0;
  // Measure only the actual sample positions. Zero fill scratch FFT arrays mathematically;
  // this is not padded source audio and is never rendered or returned.
  for(let start=0;start<pcm.count;start+=N){
   abortCheck(signal);const actual=Math.min(N,pcm.count-start);
   for(let ch=0;ch<pcm.channels;ch++){
    re.fill(0);im.fill(0);let blockEnergy=0;
    for(let j=0;j<actual;j++){const v=pcm.sample(start+j,ch),q=Math.min(3,Math.floor((start+j)*4/pcm.count)),e=v*v;
     if(!Number.isFinite(v)||!Number.isFinite(e))throw Error('Invalid sample measurement.');
     energy+=e;blockEnergy+=e;quarter[q]+=e;peak=Math.max(peak,Math.abs(v));
     re[j]=v*(actual>1?.5-.5*Math.cos(2*Math.PI*j/(actual-1)):1);
    }
    if(actual<128||blockEnergy===0)continue;
    fftPower(re,im);
    for(let k=1;k<N/2;k++){const hz=k*pcm.rate/N;if(hz<40||hz>=7500)continue;
     const e=(re[k]*re[k]+im[k]*im[k])/(N*N);bands[hz<150?0:hz<1800?1:2]+=e;centroidNum+=hz*e;centroidDen+=e;}
   }
   await new Promise(r=>setTimeout(r,0));
  }
  abortCheck(signal);const rms=Math.sqrt(energy/(pcm.count*pcm.channels)),total=bands.reduce((a,b)=>a+b,0),measured=rms>=.001&&total>1e-12;
  const result=Object.freeze({format:'groove-sample-descriptor-v1',status:measured?'measured':'unknown',duration:pcm.duration,rms,peak,
   bandShares:measured?Object.freeze(bands.map(x=>x/total)):null,quarterEnergy:measured&&energy>0?Object.freeze(quarter.map(x=>x/energy)):null,
   centroidHz:measured&&centroidDen>0?centroidNum/centroidDen:null,
   reason:measured?(estimated?'Estimated dry adjusted source scalar measurements; not a rendered or measured acoustic match.':'Actual clip scalar measurements, not instrument identity or isolated part.'):(estimated?'Estimated dry source silence or insufficient spectral evidence.':'Silence or insufficient spectral evidence.')});
  issuedDescriptors.add(result);return result;
}
/* Deterministic scalar-only estimate of bounded native one-shot settings.
   No rendered waveform, audio device, or original-note reconstruction. */
function adjustmentParams(p){if(!p||!['drum','poly'].includes(p.kind)||typeof p.audible!=='boolean'||!Number.isInteger(p.tune)||p.tune< -12||p.tune>12||!Number.isFinite(p.decay)||p.decay<.5||p.decay>2||!Number.isFinite(p.velocity)||p.velocity<0||p.velocity>1||!Number.isFinite(p.level)||p.level<0||p.level>130||!Number.isFinite(p.low)||Math.abs(p.low)>9||!Number.isFinite(p.high)||Math.abs(p.high)>9||(p.kind==='poly'&&(p.tune!==0||p.decay!==1||p.velocity!==.5)))throw Error('Use bounded native one-shot settings.');return Object.freeze({kind:p.kind,audible:p.audible,tune:p.tune,decay:p.decay,velocity:p.velocity,level:p.level,low:p.low,high:p.high});}
function shelfCoefficients(rate,hz,db,high){const A=10**(db/40),w=2*Math.PI*hz/rate,c=Math.cos(w),s=Math.sin(w),beta=Math.SQRT2*Math.sqrt(A)*s;const f=high?[A*((A+1)+(A-1)*c+beta),-2*A*((A-1)+(A+1)*c),A*((A+1)+(A-1)*c-beta),(A+1)-(A-1)*c+beta,2*((A-1)-(A+1)*c),(A+1)-(A-1)*c-beta]:[A*((A+1)-(A-1)*c+beta),2*A*((A-1)-(A+1)*c),A*((A+1)-(A-1)*c-beta),(A+1)+(A-1)*c+beta,-2*((A-1)+(A+1)*c),(A+1)+(A-1)*c-beta];return [f[0]/f[3],f[1]/f[3],f[2]/f[3],f[4]/f[3],f[5]/f[3]];}
function dryEstimatePcm(pcm,p){const ratio=2**(p.tune/12),used=Math.max(1,Math.min(pcm.count,Math.floor(pcm.count*p.decay))),count=Math.max(1,Math.floor(used/ratio)),duration=count/pcm.rate,amp=(p.audible?p.level/100:0)*p.velocity;const cs=[shelfCoefficients(pcm.rate,120,p.low,false),shelfCoefficients(pcm.rate,4500,p.high,true)],state=Array.from({length:pcm.channels},()=>({next:0,filters:[[0,0],[0,0]]}));return {count,rate:pcm.rate,channels:pcm.channels,duration,sample(i,ch){const st=state[ch];if(i!==st.next++)throw Error('Nonsequential scalar measurement.');const x=i*ratio,j=Math.min(used-1,Math.floor(x)),k=Math.min(used-1,j+1);let v=(pcm.sample(j,ch)+(pcm.sample(k,ch)-pcm.sample(j,ch))*(x-Math.floor(x)))*amp;if(p.kind==='drum')v*=Math.min(1,Math.max(0,(duration-i/pcm.rate)/.008));for(let n=0;n<2;n++){const q=cs[n],z=st.filters[n],y=q[0]*v+z[0];z[0]=q[1]*v-q[3]*y+z[1];z[1]=q[2]*v-q[4]*y;v=y;}if(!Number.isFinite(v))throw Error('Invalid estimated sample measurement.');return v;}};}
// Measure existing authorized one-shots only. No live context or output device.
async function measureLanePair(pcm,a,b,signal){
 const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
 if(typeof Offline!=='function'){
  const before=await measureClipPcm(dryEstimatePcm(pcm,a),signal,true);
  const after=await measureClipPcm(dryEstimatePcm(pcm,b),signal,true);
  return {before,after,warning:'Fallback dry estimate. Offline Web Audio unavailable.'};
 }
 async function processLane(p){
  abortCheck(signal);
  const speed=2**(p.tune/12);
  const used=pcm.duration*Math.min(1,p.decay),end=used/speed;
  const length=Math.max(1,Math.ceil(end*pcm.rate));
  const ctx=new Offline(pcm.channels,length,pcm.rate);
  const audio=ctx.createBuffer(pcm.channels,pcm.count,pcm.rate);
  for(let ch=0;ch<pcm.channels;ch++){
   const data=audio.getChannelData(ch);
   for(let i=0;i<pcm.count;i++)data[i]=pcm.sample(i,ch);
  }
  const src=ctx.createBufferSource(),hit=ctx.createGain(),level=ctx.createGain();
  src.buffer=audio;src.playbackRate.value=speed;
  hit.gain.setValueAtTime(p.velocity,0);
  if(p.kind==='drum'){
   hit.gain.setValueAtTime(p.velocity,Math.max(0,end-.008));
   hit.gain.linearRampToValueAtTime(0,end);
  }
  function shelf(type,hz,db){
   const eq=ctx.createBiquadFilter();eq.type=type;
   eq.frequency.value=hz;eq.gain.value=db;return eq;
  }
  level.gain.value=p.audible?p.level/100:0;
  src.connect(hit).connect(shelf('lowshelf',120,p.low))
     .connect(shelf('highshelf',4500,p.high)).connect(level).connect(ctx.destination);
  src.start(0,0,used);src.stop(end);
  const rendered=await ctx.startRendering();
  abortCheck(signal);
  if(!rendered||rendered.length!==length||rendered.sampleRate!==pcm.rate||rendered.numberOfChannels!==pcm.channels||typeof rendered.getChannelData!=='function')throw Error('Offline render dimensions do not match the requested analysis.');
  const channels=Array.from({length:pcm.channels},(_,i)=>rendered.getChannelData(i));
  if(channels.some(data=>!(data instanceof Float32Array)||data.length!==length))throw Error('Offline render channel length does not match the requested analysis.');
  return measureClipPcm({count:length,rate:pcm.rate,channels:pcm.channels,duration:length/pcm.rate,
    sample:(i,ch)=>channels[ch][i]},signal);
 }
 const before=await processLane(a);
 const after=Object.keys(a).every(k=>a[k]===b[k])?before:await processLane(b);
 return {before,after,warning:'Measured offline at '+pcm.rate+' Hz with tuning, envelope, lane EQ and level. Excludes pan, fill variations, choke, buses, FX and filter tails. No acoustic identity inferred.'};
}
async function inspectAdjustedSampleDescriptors(bytes,{format,authorized=false,current,preview,signal}={}){const a=adjustmentParams(current),b=adjustmentParams(preview);if(a.kind!==b.kind||a.audible!==b.audible)throw Error('Preview must use same lane type and audibility.');return reserveAnalysis(async()=>{if(authorized!==true||!(bytes instanceof ArrayBuffer)||bytes.byteLength>2*1024*1024||!['wav','mp3'].includes(format))throw Error('Confirm authorized local one-shot up to 2 MiB.');abortCheck(signal);const copy=bytes.slice(0),meta=format==='wav'?readWav(copy):readMp3(copy);if(meta.duration>3+(format==='mp3'?11520/meta.rate:0))throw Error('One-shot must be no more than three seconds.');const pcm=format==='wav'?meta:await decodeMp3(copy,meta,signal);if(pcm.duration>3||pcm.count*pcm.channels*4>2*1024*1024)throw Error('Decoded one-shot exceeds bounds.');const raw=await measureClipPcm(pcm,signal); const pair=await measureLanePair(pcm,a,b,signal);abortCheck(signal);return Object.freeze({raw,...pair,current:a,preview:b});});}
async function inspectIssuedSourceSlice(buffer,report,start,end,{authorized=false,signal}={}){
 return reserveAnalysis(async()=>{
  if(authorized!==true||!buffer||issuedBuffers.get(buffer)!==report||!issuedReports.has(report))throw Error('Use an authorized original issued source buffer and report.');
  const frame=report.frames.find(f=>f.start===start&&f.end===end&&f.status==='observed'&&f.percussion?.status==='candidate');
  if(!frame||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>report.duration||end<=start||end-start>3)throw Error('Choose an actual observed source interval.');
  abortCheck(signal);const rate=buffer.sampleRate,channels=buffer.numberOfChannels,first=Math.round(start*rate),last=Math.round(end*rate),count=last-first;
  if(first<0||last>buffer.length||count<=0||count/rate>3||count*channels*4>2*1024*1024)throw Error('Source interval is outside bounds.');
  const data=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
  return measureClipPcm({count,rate,channels,duration:count/rate,sample:(i,c)=>data[c][first+i]},signal);
 });
}

function reviewExport(report,accepted,{authorized=false}={}){
  if(authorized!==true||!report||!issuedReports.has(report)||!Array.isArray(accepted))throw Error('Authorized inspection and explicit review required.');
  if(accepted.length>LIMITS.frames*3)throw Error('Too many review selections.');
  const rows=[],seen=new Set();
  for(const item of accepted){
    if(!item||!Number.isInteger(item.frame)||!['percussion','bass','chord'].includes(item.kind))throw Error('Invalid selection.');
    const key=item.frame+':'+item.kind;if(seen.has(key))continue;seen.add(key);
    const f=report.frames[item.frame],c=f&&f[item.kind];if(!c||f.status!=='observed'||c.status!=='candidate')continue;
    rows.push({start:f.start,end:f.end,kind:item.kind,label:c.label,confidence:c.confidence});
  }
  return {format:'groove-reviewed-observations-v1',duration:report.duration,warning:report.warning,observations:rows};
}
return Object.freeze({LIMITS,isBusy:()=>analysisBusy,readWav,preflightWavFile,readMp3,inspectWav,inspectAudio,inspectAndDecode,decodeImportedSource,decodeAuthorizedOneShot,inspectSampleDescriptor,inspectAdjustedSampleDescriptors,inspectIssuedSourceSlice,isIssuedSampleDescriptor:d=>!!d&&issuedDescriptors.has(d),isIssuedReport:report=>!!report&&issuedReports.has(report),chordCandidate,bassCandidate,createFluxDetector,reviewExport});
});