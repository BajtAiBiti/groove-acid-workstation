/* Local measurement-only comparison of genuine authorized inspection reports. */
(function(root,factory){
 const dependency=typeof module==='object'&&module.exports?require('./v2-file-inspection.js'):root.GrooveAcidTranscription;
 const api=factory(dependency);if(typeof module==='object'&&module.exports)module.exports=api;else root.GrooveReferenceMatch=api;
})(typeof globalThis==='object'?globalThis:this,function(inspect){
'use strict';
const issued=new WeakMap(),KINDS=['percussion','bass','chord'],BANDS=['low','mid','high'];
const unknown=reason=>({status:'unknown',reason}),clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const finite=x=>typeof x==='number'&&Number.isFinite(x);
function freeze(x){if(x&&typeof x==='object'&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;}
function requireReport(r){if(!inspect?.isIssuedReport?.(r))throw Error('Use an original issued authorized inspection report.');}
function frameAt(report,time){
 if(time<0||time>=report.duration)return null;
 const i=Math.round(time/report.hopSeconds),f=report.frames[i];
 return f&&Math.abs(f.start-time)<=report.hopSeconds*.55?f:null;
}
function measured(f){return !!f&&f.status!=='partial'&&!!f.measurement&&finite(f.measurement.rms);}
function loud(f){return measured(f)&&f.status==='observed'&&f.measurement.rms>=.001;}
const dbPower=x=>10*Math.log10(x);
function estimateOffset(r,c,same){
 if(!same)return unknown('Different or unconfirmed material: no alignment inferred.');
 const dt=.2,maxLag=10,n=Math.floor(Math.min(r.duration,c.duration)/dt);
 if(n<100)return unknown('Too little duration for a reliable offset candidate.');
 const env=(report,t)=>{const a=frameAt(report,t),b=frameAt(report,t-dt);return measured(a)&&measured(b)?20*Math.log10(Math.max(.001,a.measurement.rms)/Math.max(.001,b.measurement.rms)):null;};
 const ref=Array.from({length:n},(_,i)=>env(r,i*dt)),cmp=Array.from({length:Math.ceil(c.duration/dt)},(_,i)=>env(c,i*dt));
 const scored=[];
 for(let lag=-maxLag;lag<=maxLag;lag++){
  let num=0,sx=0,sy=0,sxx=0,syy=0,sxy=0,active=0;
  for(let i=1;i<ref.length;i++){const a=ref[i],b=cmp[i+lag];if(!finite(a)||!finite(b))continue;
   num++;sx+=a;sy+=b;sxx+=a*a;syy+=b*b;sxy+=a*b;if(Math.abs(a)>=1&&Math.abs(b)>=1)active++;}
  const vx=sxx-sx*sx/num,vy=syy-sy*sy/num;
  if(num<Math.max(60,n*.8)||active<20||vx/num<1||vy/num<1)continue;
  const score=(sxy-sx*sy/num)/Math.sqrt(vx*vy);if(finite(score))scored.push({lag,score:clamp(score,-1,1)});
 }
 scored.sort((a,b)=>b.score-a.score);const best=scored[0],alternate=scored.find(x=>Math.abs(x.lag-best?.lag)>1);
 if(!best||!alternate||Math.abs(best.lag)===maxLag||best.score<.82||best.score-alternate.score<.12)return unknown('Envelope changes do not uniquely establish a reliable offset.');
 return {status:'candidate',offsetSeconds:best.lag*dt,confidence:best.score,reason:'Approximate unique envelope-change correlation; comparison time = reference time + offset. Not verified synchronization.'};
}
function pairMetrics(r,c,offset,first=0,last=r.frames.length){
 let paired=0,nonSilent=0,unpaired=0,partial=0,silentPair=0,silenceMismatch=0,rPow=0,cPow=0,peakR=0,peakC=0,bandN=0;
 const rBand=[0,0,0],cBand=[0,0,0],labels=Object.fromEntries(KINDS.map(k=>[k,{paired:0,agree:0,disagree:0,unknown:0}]));
 for(let i=first;i<last;i++){
  const a=r.frames[i],b=frameAt(c,a.start+offset);
  if(!b){unpaired++;for(const k of KINDS)labels[k].unknown++;continue;}
  paired++;
  if(!measured(a)||!measured(b))partial++;
  else if(loud(a)&&loud(b)){
   nonSilent++;const x=a.measurement,y=b.measurement;rPow+=x.rms*x.rms;cPow+=y.rms*y.rms;peakR=Math.max(peakR,x.peak);peakC=Math.max(peakC,y.peak);
   if(x.bands&&y.bands){bandN++;for(let j=0;j<3;j++){rBand[j]+=x.bands[j];cBand[j]+=y.bands[j];}}
  }else if(!loud(a)&&!loud(b))silentPair++;
  else silenceMismatch++;
  for(const k of KINDS){const x=a[k],y=b[k],m=labels[k];
   if(loud(a)&&loud(b)&&x?.status==='candidate'&&y?.status==='candidate'){m.paired++;if(x.label===y.label)m.agree++;else m.disagree++;}
   else m.unknown++;
  }
 }
 const count=last-first;
 const level=nonSilent>=5&&rPow>0&&cPow>0?{status:'measured',deltaDb:dbPower(rPow/cPow),referenceRms:Math.sqrt(rPow/nonSilent),comparisonRms:Math.sqrt(cPow/nonSilent),referencePeak:peakR,comparisonPeak:peakC}:unknown('Not enough paired complete non-silent observation windows.');
 let bands=unknown('Insufficient paired non-silent spectral shares.');
 if(bandN>=5){const vals={};for(let k=0;k<3;k++)if(rBand[k]/bandN>=.005&&cBand[k]/bandN>=.005)vals[BANDS[k]+'Db']=dbPower(rBand[k]/cBand[k]);
  if(Object.keys(vals).length)bands={status:'measured',...vals,paired:bandN,reason:'Relative spectral energy share (40–150 / 150–1800 / 1800–7500 Hz), averaged over paired windows; not isolated instruments.'};}
 return {coverage:{frames:count,paired,nonSilent,unknown:unpaired+partial+silentPair+silenceMismatch,unpaired,partial,silentPair,silenceMismatch},level,bands,labels};
}
function compare(referenceReport,comparisonReport,{authorized=false,sameMaterial=false}={}){
 if(authorized!==true)throw Error('Confirm authorization for both inspected sources.');
 requireReport(referenceReport);requireReport(comparisonReport);
 const r=referenceReport,c=comparisonReport,same=sameMaterial===true,alignment=estimateOffset(r,c,same);
 const offset=alignment.status==='candidate'?alignment.offsetSeconds:0;
 const start=Math.max(0,-offset),end=Math.min(r.duration,c.duration-offset),overlap=Math.max(0,end-start);
 const m=pairMetrics(r,c,offset),chapters=r.chapters.map(a=>({index:a.index,start:a.start,end:a.end,comparisonStart:clamp(a.start+offset,0,c.duration),comparisonEnd:clamp(a.end+offset,0,c.duration),overlapSeconds:Math.max(0,Math.min(a.end,end)-Math.max(a.start,start)),...pairMetrics(r,c,offset,a.firstFrame,a.frameEnd)}));
 if(m.level.status==='measured'){m.level.comparisonPeak=c.sourcePeak;m.level.referencePeak=r.sourcePeak;}
 // For each comparison chapter include unmatched time even when there is no reference chapter.
 const comparisonChapters=c.chapters.map(a=>({index:a.index,start:a.start,end:a.end,overlapSeconds:Math.max(0,Math.min(a.end,end+offset)-Math.max(a.start,start+offset))}));
 const result=freeze({format:'groove-reference-match-v1',sameMaterial:same,reference:{duration:r.duration,chapters:r.chapters.length},comparison:{duration:c.duration,chapters:c.chapters.length},
 coverage:{...m.coverage,overlapSeconds:overlap,referenceUncoveredSeconds:r.duration-overlap,comparisonUncoveredSeconds:c.duration-overlap},alignment,level:m.level,bands:m.bands,labels:m.labels,chapters,comparisonChapters,
 warning:'Measurement only. Delta dB = reference minus comparison. Window-weighted paired non-silent RMS and relative broad spectral shares; overlapping windows are not independent. Unknown alignment uses elapsed-time pairing only. Candidate label agreement is not transcription accuracy or a verified match; no audio, MIDI, reconstructed notes, or automatic state changes.'});
 issued.set(result,{r,c});return result;
}
function buildAnalysisProject(report,{authorized=false}={}){
 if(authorized!==true)throw Error('Confirm authorization for this original report.');requireReport(report);
 const rows=[],windows=[];
 for(const f of report.frames){
  const kinds=[];
  for(const k of KINDS){const v=f[k];if(f.status==='observed'&&v?.status==='candidate')rows.push({start:f.start,end:f.end,kind:k,label:v.label,confidence:v.confidence,status:'unreviewed'});else kinds.push(k);}
  windows.push({start:f.start,end:f.end,status:f.status,unknownKinds:kinds});
 }
 return freeze({format:'groove-analysis-project-v1',duration:report.duration,windowSeconds:report.windowSeconds,hopSeconds:report.hopSeconds,chapters:report.chapters,observations:rows,coverage:windows,warning:'Unreviewed source observations only; not confirmed or reconstructed instruments. '+report.warning});
}
function exportProject(result){
 const q=issued.get(result);if(!q)throw Error('An original issued comparison is required.');
 return freeze({format:'groove-reference-project-v1',reference:buildAnalysisProject(q.r,{authorized:true}),comparison:buildAnalysisProject(q.c,{authorized:true}),match:result});
}
function correctionPlan(m,snapshot){
 const no=reason=>freeze({status:'unknown',reason,master:{},notes:[]});
 if(!m.sameMaterial)return no('Confirm these are the same material before suggesting correction.');
 if(m.alignment.status!=='candidate')return no('A reliable source alignment candidate is required before correction.');
 const cv=m.coverage,v=m.level,b=m.bands,master=snapshot?.master;
 if(v.status!=='measured'||cv.overlapSeconds<20||cv.nonSilent<60||cv.nonSilent/Math.max(1,cv.frames)<.65||cv.overlapSeconds/Math.max(m.reference.duration,m.comparison.duration)<.8)return no('Insufficient non-silent overlap for safe correction.');
 if(!finite(v.comparisonPeak)||v.comparisonPeak<=0)return no('No reliable source peak estimate.');
 if(!master||![master.volume,master.low,master.mid,master.high].every(finite)||master.volume<=0||master.volume>1||[master.low,master.mid,master.high].some(x=>Math.abs(x)>12))return no('Provide a current non-muted bounded master mixer snapshot.');
 const low=clamp(master.low+(finite(b.lowDb)?clamp(b.lowDb,-2,2):0),-12,12),high=clamp(master.high+(finite(b.highDb)?clamp(b.highDb,-2,2):0),-12,12);
 const lev=clamp(v.deltaDb,-3,3),target=clamp(master.volume*10**(lev/20),0,1);
 // A conservative raw source-peak estimate; not a true post-FX or intersample peak guarantee.
 const boost=10**((Math.max(0,low)+Math.max(0,master.mid)+Math.max(0,high))/20);
 const headroom=.9/Math.max(1e-12,v.comparisonPeak*boost);
 const volume=Math.min(target,headroom,1);
 if(!finite(volume)||volume<master.volume*10**(-3/20))return no('Insufficient estimated headroom within the allowed adjustment; reduce level manually.');
 return freeze({status:'candidate',reason:'Bounded advisory master settings based on paired source measurements and current snapshot.',master:{volume,low,high},
 notes:['Absolute values; volume adjustment at most ±3 dB, low/high at most ±2 dB and within ±12 dB.','Peak bound is conservative raw-source estimate, not post-mixer/FX true peak; verify output manually.','No automatic state changes.']});
}
function corrections(result,currentMixerSnapshot){if(!issued.has(result))throw Error('An original issued comparison is required.');return correctionPlan(result,currentMixerSnapshot);}
return Object.freeze({compare,corrections,exportProject,buildAnalysisProject});
});