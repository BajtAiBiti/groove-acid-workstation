/* Measured descriptor distances only; never generate, isolate or reconstruct audio. */
(function(root,factory){const inspect=typeof module==='object'&&module.exports?require('./v2-file-inspection.js'):root.GrooveAcidTranscription;const api=factory(inspect);if(typeof module==='object'&&module.exports)module.exports=api;else root.GrooveSourceSampleMatch=api;})(typeof globalThis==='object'?globalThis:this,function(inspect){
'use strict';
const CAP=8,SOURCES=['isolated-drum','isolated-bass','mixed'];
function requireDescriptor(d){if(!inspect?.isIssuedSampleDescriptor?.(d))throw Error('Use an original issued local sample descriptor.');}
const l1=(a,b)=>a.reduce((s,x,i)=>s+Math.abs(x-b[i]),0)*.5;
function distance(a,b){
 if(a.status!=='measured'||b.status!=='measured')return Object.freeze({status:'unknown',reason:'Silence or insufficient measurements.'});
 const durationRatio=b.duration/a.duration,rmsDeltaDb=20*Math.log10(b.rms/a.rms),bandDifference=l1(a.bandShares,b.bandShares),temporalDifference=l1(a.quarterEnergy,b.quarterEnergy);
 const distance=100*(.45*bandDifference+.30*temporalDifference+.15*Math.min(1,Math.abs(Math.log2(durationRatio))/3)+.10*Math.min(1,Math.abs(rmsDeltaDb)/24));
 return Object.freeze({status:'measured',distance,durationRatio,rmsDeltaDb,bandDifference,temporalDifference});
}
function rank(reference,candidates,{authorized=false,sourceKind}={}){
 if(authorized!==true||!SOURCES.includes(sourceKind))throw Error('Confirm authorized reference and shortlist; choose what kind of reference you supplied.');
 requireDescriptor(reference);
 if(!Array.isArray(candidates)||candidates.length<1||candidates.length>CAP)throw Error('Compare one to eight selected local candidates.');
 const result=candidates.map((c,index)=>{if(!c||typeof c.id!=='string')throw Error('Invalid candidate ID.');requireDescriptor(c.descriptor);return Object.freeze({id:c.id,index,...distance(reference,c.descriptor),descriptor:c.descriptor});});
 result.sort((a,b)=>a.status!==b.status?(a.status==='measured'?-1:1):a.status==='measured'?a.distance-b.distance||a.index-b.index:a.index-b.index);
 return Object.freeze({format:'groove-source-sample-match-v1',sourceKind,reference,results:Object.freeze(result),
  warning:(sourceKind==='mixed'?'Mixed recording: descriptors describe the whole clip, not identified kick, snare, hats or bass. ':sourceKind==='isolated-bass'?'User-described bass clip: broad descriptive comparison only; no 303 preset, pitch sequence or reconstruction inferred. ':'User-described drum clip: source labels are not verified instrument identity. ')+'Lower measured distance is closer under these coarse descriptors only, not a match probability. No missing material is filled, no hits or notes added, no automatic lane changes.'});
}
return Object.freeze({CAP,rank});
});