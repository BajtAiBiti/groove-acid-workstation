/* Local picker metadata only. Never scans a drive, reads audio bytes, or persists files. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GrooveSampleInventory=api;})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const LIMITS=Object.freeze({entries:20000,page:30,bytes:2*1024*1024});
const CATEGORIES=Object.freeze(['kick','snare/clap','closed hat','open hat','cymbal','rim/percussion','bass/tonal','vocal','ambiguous','other/unknown']);
const NAMES={kick:/\b(kick|kicks|bd|bass drum)\b/, 'snare/clap':/\b(snare|snares|clap|claps|sd)\b/, 'closed hat':/\b(closed hats?|closed hihats?|closedhats?|chh|ch)\b/,
 'open hat':/\b(open hats?|open hihats?|openhats?|ohh|oh)\b/,cymbal:/\b(cymbal|cymbals|ride|crash|china|splash)\b/,
 'rim/percussion':/\b(rim|rimshot|perc|percussion|tom|toms|conga|bongo|clave|cowbell|shaker|tambourine)\b/,
 'bass/tonal':/\b(bass|synth|keys|piano|chord|tonal|pluck)\b/,vocal:/\b(vocal|vocals|vox|voice|speech)\b/};
function categoryFor(label){
 const words=String(label||'').toLowerCase().replace(/([a-z])([0-9])/g,'$1 $2').replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' '),hits=[];
 for(const [kind,re] of Object.entries(NAMES))if(re.test(words))hits.push(kind);
 if(hits.includes('kick')&&hits.includes('bass/tonal')&&/\bbass drum\b/.test(words)&&!/\b(synth|keys|piano|chord|tonal|pluck)\b/.test(words))hits.splice(hits.indexOf('bass/tonal'),1);
 return hits.length===1?hits[0]:hits.length>1?'ambiguous':'other/unknown';
}
const ext=f=>String(f?.name||'').toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]||'other';
const safeLabel=(s,n)=>String(s||'').slice(0,n);
const validLane=(kind,index)=>Number.isInteger(index)&&(kind==='drum'&&index>=0&&index<5||kind==='poly'&&index>=0&&index<3);
function createSession({canLoad=()=>false,canMatch=canLoad,load,clear,identity=()=>undefined,describe,adjustDescribe,rank,validateDescriptor,preflightWav,prepareFile=null,onChange=()=>{}}={}){
 let generation=0,authorized=false,rows=[],entries=new Map(),types={},counts={},pending=null;
 const assigned=new Map(),compatibility=new Map();
 const eligibleNow=row=>row?.eligible===true&&compatibility.get(row.id)?.status!=='incompatible';
 function totals(){return {total:Object.values(types).reduce((a,b)=>a+b,0),audio:rows.length,eligible:rows.filter(r=>r.eligible).length,unsupportedFst:types.fst||0,headersChecked:compatibility.size,headersIncompatible:[...compatibility.values()].filter(c=>c.status==='incompatible').length,types:{...types},categories:{...counts}};}
 function state(){return {authorized,pending:!!pending,matching:pending?.kind==='match',...totals()};}
 function emit(){onChange(state());}
 function revoke(){
  ++generation;authorized=false;rows=[];entries.clear();compatibility.clear();types={};counts={};
  if(pending?.kind==='match'||pending?.phase==='checking')pending.controller.abort();else if(pending){try{clear?.(pending.kind,pending.index);}catch{}}
  for(const a of assigned.values()){
   // If a driver supports identity, clear only the same loaded source. Never save any identity to JSON.
   try{const current=identity(a.kind,a.index);if(a.identity===undefined||current===a.identity)clear?.(a.kind,a.index);}catch{}
  }
  assigned.clear();emit();
 }
 function index(files,{authorized:permission=false}={}){
  if(permission!==true)throw Error('Confirm that the selected local samples are authorized for use.');
  if(pending)throw Error('Wait for a cancelled sample load to settle.');
  if(!files||!Number.isInteger(files.length)||files.length<1||files.length>LIMITS.entries)throw Error('Select between 1 and 20,000 local files.');
  revoke();authorized=true;
  for(let i=0;i<files.length;i++){
   const file=files[i],extension=ext(file),bucket=['wav','mp3','fst'].includes(extension)?extension:'other';
   types[bucket]=(types[bucket]||0)+1;
   if(bucket!=='wav'&&bucket!=='mp3')continue;
   const name=safeLabel(file.name,300),path=safeLabel(file.webkitRelativePath||name,1200),category=categoryFor(path.replace(/\.[^.]+$/,''));
   const vocalLabel=NAMES.vocal.test(path.toLowerCase().replace(/([a-z])([0-9])/g,'$1 $2').replace(/[^a-z0-9]+/g,' '));
   const eligible=Number.isInteger(file.size)&&file.size>0&&file.size<=LIMITS.bytes&&typeof file.arrayBuffer==='function'&&!vocalLabel;
   const row=Object.freeze({id:'local-'+generation+'-'+i,name,category,vocalLabel,type:bucket,size:Number.isFinite(file.size)?file.size:0,eligible,search:(path+' '+name).toLowerCase()});
   rows.push(row);entries.set(row.id,file);counts[category]=(counts[category]||0)+1;
  }
  emit();return state();
 }
 function search({query='',category='all',page=0,eligibleOnly=false}={}){
  if(!authorized)throw Error('No authorized sample library loaded.');
  const q=safeLabel(query,200).toLowerCase().trim(),cat=CATEGORIES.includes(category)?category:'all';
  const matches=rows.filter(r=>(cat==='all'||r.category===cat)&&(!eligibleOnly||eligibleNow(r))&&(!q||r.search.includes(q)));
  const pages=Math.max(1,Math.ceil(matches.length/LIMITS.page)),n=Number.isInteger(page)?Math.max(0,Math.min(pages-1,page)):0;
  return {page:n,pages,total:matches.length,items:matches.slice(n*LIMITS.page,(n+1)*LIMITS.page).map(({search,...r})=>({...r,eligible:eligibleNow(r),compatibility:compatibility.get(r.id)||null}))};
 }
 async function header(file,row,signal,run){
  if(ext(file)!=='wav'||typeof preflightWav!=='function')return null;
  if(signal?.aborted||run!==generation||!authorized)return null;
  try{const c=await preflightWav(file,{authorized:true,oneShot:true,signal});if(signal?.aborted||run!==generation||!authorized)return null;
   if(c?.status!=='compatible-header')throw Error('WAV header check returned no compatible result.');const result=Object.freeze({...c});if(row)compatibility.set(row.id,result);return result;
  }catch(error){if(signal?.aborted||run!==generation||!authorized)return null;const result=Object.freeze({status:'incompatible',reason:String(error?.message||'WAV header rejected.')});if(row)compatibility.set(row.id,result);return result;}
 }
 async function checkHeader(id,permission=false){
  if(permission!==true||!authorized)throw Error('Confirm authorization for the local library.');if(pending)throw Error('Wait for the current local operation.');
  const row=rows.find(x=>x.id===id),file=entries.get(id);if(!file||!row?.eligible||row.type!=='wav')throw Error('Choose a metadata-eligible WAV.');if(typeof preflightWav!=='function')throw Error('WAV header checker unavailable.');
  const run=generation,controller=new AbortController();pending={kind:'header',phase:'checking',controller};emit();
  try{return await header(file,row,controller.signal,run);}finally{pending=null;emit();}
 }
 async function assign(id,kind,index,permission=false){
  if(permission!==true||!authorized)throw Error('Confirm authorization for the local library.');
  if(pending)throw Error('Wait for the previous one-shot load to settle.');
  if(!validLane(kind,index)||typeof load!=='function'||typeof clear!=='function')throw Error('Choose an available drum or polymeter lane.');
  if(!canLoad())throw Error('Stop Studio and exit Import before loading a sample.');
  const file=entries.get(id),row=rows.find(x=>x.id===id);
  if(!file||!row?.eligible)throw Error('Choose a supported local WAV/MP3 up to 2 MiB. Duration will be checked on load.');
  if(!eligibleNow(row))throw Error(compatibility.get(id)?.reason||'WAV header is incompatible.');
  const run=generation,lane=kind+':'+index,controller=new AbortController();pending={kind,index,phase:'checking',controller};emit();
  try{
   if(row.type==='wav'&&typeof preflightWav==='function'){const c=await header(file,row,controller.signal,run);if(run!==generation||controller.signal.aborted||!authorized)return false;if(c?.status==='incompatible')throw Error(c.reason);if(!c)throw Error('WAV header check did not complete.');}
   if(!canLoad())throw Error('Transport changed during WAV header check.');pending.phase='loading';
   const ready=prepareFile?await prepareFile(file,controller.signal):file;
   if(run!==generation||!authorized||controller.signal.aborted||!canLoad())return false;
   const ok=await load(kind,index,ready,{authorized:true});
   if(run!==generation||!authorized){if(ok===true)try{clear(kind,index);}catch{}return false;}
   if(ok===true){assigned.set(lane,{kind,index,identity:identity(kind,index)});return true;}
   return false;
  }finally{pending=null;emit();}
 }

 function cancelMatch(){if(pending?.kind==='match'){pending.controller.abort();return true;}return false;}
 async function match(reference,ids,{authorized:permission=false,sourceKind,referenceDescriptor=null,onProgress=()=>{}}={}){
  if(permission!==true||!authorized)throw Error('Confirm authorization for the local reference and library.');
  if(pending)throw Error('Wait for the previous local operation to settle.');
  if(!canMatch())throw Error('Stop Studio and source playback before comparing clips.');
  if(typeof describe!=='function'||typeof rank!=='function')throw Error('Local descriptor matcher unavailable.');
  if(!['isolated-drum','isolated-bass','mixed'].includes(sourceKind))throw Error('Choose the kind of reference clip you supplied.');
  if(!Array.isArray(ids)||ids.length<1||ids.length>8||new Set(ids).size!==ids.length)throw Error('Choose one to eight distinct local shortlist entries.');
  const candidates=ids.map(id=>({row:rows.find(x=>x.id===id),file:entries.get(id)}));
  if(candidates.some(x=>!eligibleNow(x.row)||!x.file))throw Error('Shortlist contains a missing or ineligible file.');
  const validFile=f=>f&&['wav','mp3'].includes(ext(f))&&Number.isInteger(f.size)&&f.size>0&&f.size<=LIMITS.bytes&&typeof f.arrayBuffer==='function';
  if(referenceDescriptor){if(typeof validateDescriptor!=='function'||!validateDescriptor(referenceDescriptor))throw Error('Use an original issued source descriptor.');}else if(!validFile(reference))throw Error('Choose an authorized WAV/MP3 reference clip up to 2 MiB and three seconds.');
  const run=generation,controller=new AbortController();pending={kind:'match',controller};emit();
  const live=()=>run===generation&&authorized&&!controller.signal.aborted&&canMatch();
  const read=async (f,row=null)=>{
   if(!live())return null;
   if(ext(f)==='wav'&&typeof preflightWav==='function'){const c=await header(f,row,controller.signal,run);if(!live()||!c)return null;if(c.status==='incompatible')throw Error(c.reason);}
   if(prepareFile)f=await prepareFile(f,controller.signal);if(!live())return null;
   const bytes=await f.arrayBuffer();if(!live())return null;
   if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==f.size)throw Error('Selected file size changed.');
   const descriptor=await describe(bytes,{format:ext(f),authorized:true,signal:controller.signal});
   return live()?descriptor:null;
  };
  try{
   if(!live())return null;const ref=referenceDescriptor||await read(reference);if(!ref||!live())return null;onProgress(1,candidates.length+1);
   const descriptors=[],skipped=[];
   for(let i=0;i<candidates.length;i++){
    if(!live())return null;const item=candidates[i];
    try{const descriptor=await read(item.file,item.row);if(!descriptor)return null;descriptors.push({id:item.row.id,descriptor});}
    catch(error){if(!live())return null;skipped.push({id:item.row.id,name:item.row.name,reason:String(error?.message||'Not measurable.')});}
    onProgress(i+2,candidates.length+1);
   }
   if(!live())return null;
   const ranking=descriptors.length?rank(ref,descriptors,{authorized:true,sourceKind}):null;
   if(!live())return null;
   const names=new Map(candidates.map(x=>[x.row.id,x.row.name]));
   return Object.freeze({reference:ref,ranking,results:Object.freeze((ranking?.results||[]).map(x=>Object.freeze({...x,name:names.get(x.id)}))),skipped:Object.freeze(skipped.map(x=>Object.freeze(x))),sourceKind,shortlistCount:candidates.length});
  }catch(error){if(!live())return null;throw error;}
  finally{pending=null;emit();}
 }
 async function adjust(id,referenceDescriptor,{authorized:permission=false,sourceKind,current,preview}={}){
  if(permission!==true||!authorized)throw Error('Confirm authorization for the local reference and library.');
  if(pending||!canMatch())throw Error('Wait for local operations and stop source playback before previewing.');
  if(typeof adjustDescribe!=='function'||typeof rank!=='function'||typeof validateDescriptor!=='function'||!validateDescriptor(referenceDescriptor))throw Error('Use an original issued reference and available local adjustment estimator.');
  if(!['isolated-drum','isolated-bass','mixed'].includes(sourceKind))throw Error('Choose the reference type.');
  const row=rows.find(x=>x.id===id),file=entries.get(id);
  if(!eligibleNow(row)||!file)throw Error('Select an eligible local candidate.');
  const run=generation,controller=new AbortController();pending={kind:'match',controller};emit();
  const live=()=>run===generation&&authorized&&!controller.signal.aborted&&canMatch();
  try{
   if(!live())return null;
   if(row.type==='wav'&&typeof preflightWav==='function'){const c=await header(file,row,controller.signal,run);if(!live()||!c)return null;if(c.status==='incompatible')throw Error(c.reason);}
   const ready=prepareFile?await prepareFile(file,controller.signal):file;if(!live())return null;
   const bytes=await ready.arrayBuffer();if(!live())return null;
   if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==ready.size)throw Error('Selected file size changed.');
   const r=await adjustDescribe(bytes,{format:row.type,authorized:true,signal:controller.signal,current,preview});
   if(!live())return null;
   const ranking=rank(referenceDescriptor,[{id:'raw',descriptor:r.raw},{id:'before',descriptor:r.before},{id:'after',descriptor:r.after}],{authorized:true,sourceKind});
   return live()?Object.freeze({ranking,current:r.current,preview:r.preview,warning:r.warning}):null;
  }catch(error){if(!live())return null;throw error;}finally{pending=null;emit();}
 }
 function exportCounts(){
  if(!authorized)throw Error('No authorized sample library loaded.');
  const t=totals();return Object.freeze({format:'groove-local-inventory-counts-v1',total:t.total,audio:t.audio,eligibleForOneShot:t.eligible,unsupportedFst:t.unsupportedFst,
    types:Object.freeze(t.types),categories:Object.freeze(t.categories),warning:'Category guesses use filenames/folder labels only; audio duration/content not inspected. Obvious vocal labels are excluded from one-shot assignment. No paths, filenames, source audio or project data.'});
 }
 return Object.freeze({index,search,assign,checkHeader,match,adjust,cancelMatch,revoke,state,exportCounts});
}
return Object.freeze({LIMITS,CATEGORIES,categoryFor,createSession});
});