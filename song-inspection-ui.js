/* Authorized local file inspection UI; no network, playback, or musical reconstruction. */
(function(root){
  'use strict';
  const d=root.document,api=root.GrooveAcidTranscription;
  const $=id=>d.getElementById('ga-inspect-'+id);
  const host=d.getElementById('song-inspection'),entry=d.getElementById('song-inspection-entry');
  if(!host||!$('recording'))return;
  entry?.addEventListener('click',()=>{root.GrooveV4?.showSong('inspect');host.open=true;});
  const KINDS=[['percussion','Drums / transient'],['bass','Bass / dominant pitch'],['chord','Harmony / chord']];
  const PAGE=20,selected=new Map();
  let report=null,analysisProject=null,active=null,epoch=0,page=0;
  const text=(tag,content)=>{const n=d.createElement(tag);n.textContent=content;return n;};
  const status=msg=>{$('status').textContent=msg;};
  // Filename selects a parser only; analyzer validates the actual bytes.
  const formatFor=file=>{const ext=String(file?.name||'').toLowerCase().match(/\.(wav|mp3)$/);return ext?ext[1]:null;};
  const ready=()=>typeof api?.inspectAudio==='function'&&!!formatFor($('recording').files?.[0])&&$('authorized').checked&&!active;
  function sync(){
    $('analyze').disabled=!ready();$('cancel').disabled=!active;
    $('clearSelection').disabled=!selected.size;
    $('export').disabled=!report||!selected.size||!$('authorized').checked||!!active;
    $('selectedCount').textContent=selected.size+' selected. Review only the observations you recognize.';
  }
  function abort(){
    ++epoch;active?.abort();active=null;
  }
  function clearReport(){
    const previous=report;report=null;root.GrooveOneFile?.inspectionCleared(previous);analysisProject=null;root.GrooveTutorial?.clearInspection();root.GrooveReferenceMatchUI?.clearInspection();root.GrooveDrumBlocksUI?.clearInspection();selected.clear();page=0;$('results').hidden=true;
    $('observations').replaceChildren();$('progress').value=0;
    $('counts').textContent='';$('warning').textContent='';$('chapter').replaceChildren();renderArranger();sync();
  }
  function reset(){
    if(root.GrooveOneFile?.ownsTransport())root.GrooveOneFile.clear();abort();$('recording').value='';$('authorized').checked=false;
    $('filter').value='all';clearReport();status('Choose a file and confirm permission.');
  }
  function candidate(f,kind){return f.status==='observed'&&f[kind]?.status==='candidate';}
  function matching(){
    const filter=$('filter').value,chapter=report.chapters[Number($('chapter').value)];
    if(!chapter)return [];
    return report.frames.slice(chapter.firstFrame,chapter.frameEnd).map((f,i)=>({f,i:i+chapter.firstFrame})).filter(({f})=>{
      const has=KINDS.some(([k])=>candidate(f,k));
      return filter==='all'||filter==='candidate'&&has||filter==='unknown'&&f.status==='observed'&&!has||f.status===filter;
    });
  }
  function render(){
    if(!report)return;
    const matches=matching(),pages=Math.max(1,Math.ceil(matches.length/PAGE));
    page=Math.min(page,pages-1);
    $('prev').disabled=page===0;$('next').disabled=page>=pages-1;
    $('pageInfo').textContent=matches.length?'Page '+(page+1)+' / '+pages+' · '+matches.length+' windows':'No matching windows';
    const nodes=[];
    for(const {f,i} of matches.slice(page*PAGE,(page+1)*PAGE)){
      const card=d.createElement('article');card.className='window';
      card.appendChild(text('h3',f.start.toFixed(3)+'–'+f.end.toFixed(3)+' s · '+f.status));
      for(const [kind,label] of KINDS){
        if(!candidate(f,kind)){card.appendChild(text('p',label+': unknown'));continue;}
        const c=f[kind],key=i+':'+kind,renderedReport=report;
        const lab=d.createElement('label'),check=d.createElement('input');
        check.type='checkbox';check.checked=selected.has(key);
        const description=text('span',' '+label+': '+c.label+' · heuristic score '+Math.round(c.confidence*100)+'/100');
        description.className='candidate';
        check.addEventListener('change',()=>{
          if(report!==renderedReport||!$('authorized').checked)return;
          if(check.checked)selected.set(key,{frame:i,kind});else selected.delete(key);
          sync();
        });
        lab.append(check,description);card.appendChild(lab);
      }
      nodes.push(card);
    }
    $('observations').replaceChildren(...nodes);sync();
  }
  function clock(seconds){const tenths=Math.round(seconds*10),m=Math.floor(tenths/600),s=(tenths%600)/10;return m+':'+s.toFixed(1).padStart(4,'0');}
  function chapterLabel(c){return 'Chapter '+(c.index+1)+' · '+clock(c.start)+'–'+clock(c.end);}
  function selectChapter(index){
    if(!report||!$('authorized').checked||!report.chapters[index])return;
    root.GrooveV4?.showSong('inspect');$('chapter').value=String(index);page=0;host.open=true;render();
  }
  function renderArranger(){
    const target=d.getElementById('songReferenceChapters');if(!target)return;
    target.replaceChildren();if(!report||!$('authorized').checked){target.hidden=true;return;}
    target.hidden=false;target.appendChild(text('p','Reference time chapters · read-only links to Inspect; no song blocks or playback changed.'));
    for(const c of report.chapters){const b=text('button',chapterLabel(c));b.type='button';b.addEventListener('click',()=>{selectChapter(c.index);host.scrollIntoView?.({block:'start'});});target.appendChild(b);}
  }
  function show(r){
    report=r;analysisProject=root.GrooveReferenceMatch?.buildAnalysisProject(r,{authorized:true})||null;root.GrooveTutorial?.setInspection(r);root.GrooveReferenceMatchUI?.setInspection(r);root.GrooveDrumBlocksUI?.setInspection(r);page=0;$('filter').value='all';$('warning').textContent=r.warning;
    const options=r.chapters.map(c=>{const n=text('option',chapterLabel(c));n.value=String(c.index);return n;});$('chapter').replaceChildren(...options);$('chapter').value='0';renderArranger();
    const count={candidate:0,unknown:0,silence:0,partial:0};
    for(const f of r.frames){const k=f.status==='observed'?(KINDS.some(([kind])=>candidate(f,kind))?'candidate':'unknown'):f.status;count[k]++;}
    $('counts').textContent=r.duration.toFixed(2)+' s · '+r.chapters.length+' time chapters · '+r.frames.length+' windows · '+count.candidate+' candidate · '+count.unknown+' unknown · '+count.silence+' silence · '+count.partial+' partial. Window '+(r.windowSeconds*1000).toFixed(0)+' ms, hop '+(r.hopSeconds*1000).toFixed(0)+' ms.';
    $('results').hidden=false;render();
  }
  async function analyze(){
    if(!ready())return;
    const file=$('recording').files[0],format=formatFor(file);
    const max=format==='mp3'?(api.LIMITS.mp3Bytes||api.LIMITS.bytes):api.LIMITS.bytes;
    if(file.size>max){status('File exceeds the '+(format==='mp3'?'32':'128')+' MiB limit.');return;}
    abort();clearReport();const run=epoch,controller=new AbortController();active=controller;sync();
    status('Reading local file…');
    try{
      const data=await file.arrayBuffer();
      if(run!==epoch||controller.signal.aborted||!$('authorized').checked)return;
      status('Inspecting local time chapters… Large files can take several minutes.');
      const r=await api.inspectAudio(data,{format,authorized:true,signal:controller.signal,onProgress:p=>{
        if(run===epoch&&!controller.signal.aborted)$('progress').value=p;
      }});
      if(run!==epoch||controller.signal.aborted||!$('authorized').checked)return;
      show(r);status('Inspection complete. Review any candidates before exporting.');
    }catch(error){if(run===epoch){clearReport();status(error?.name==='AbortError'?'Inspection cancelled.':String(error?.message||'Inspection failed.'));}}
    finally{if(run===epoch){active=null;sync();}}
  }
  function exportReview(){
    if(!report||!selected.size||active||!$('authorized').checked)return;
    try{
      const output=api.reviewExport(report,Array.from(selected.values()),{authorized:true});
      const blob=new Blob([JSON.stringify(output,null,2)],{type:'application/json'});
      const url=root.URL.createObjectURL(blob),link=d.createElement('a');
      link.href=url;link.download='groove-reviewed-observations.json';d.body.appendChild(link);
      try{link.click();}finally{link.remove();root.setTimeout(()=>root.URL.revokeObjectURL(url),1000);}
      status('Downloaded '+output.observations.length+' reviewed observations.');
    }catch(error){status(String(error?.message||'Export failed.'));}
  }
  $('recording').addEventListener('change',()=>{if(root.GrooveOneFile?.ownsTransport())root.GrooveOneFile.clear();abort();$('authorized').checked=false;clearReport();status(formatFor($('recording').files?.[0])?'Confirm permission for this file.':'Select a local .wav or .mp3 file.');});
  $('authorized').addEventListener('change',()=>{if(!$('authorized').checked){abort();clearReport();status('Permission confirmation cleared.');}sync();});
  $('analyze').addEventListener('click',analyze);
  $('cancel').addEventListener('click',()=>{abort();clearReport();status('Inspection cancelled.');});
  $('reset').addEventListener('click',reset);
  $('chapter').addEventListener('change',()=>{page=0;render();});
  $('filter').addEventListener('change',()=>{page=0;render();});
  $('prev').addEventListener('click',()=>{if(page>0)page--;render();});
  $('next').addEventListener('click',()=>{page++;render();});
  $('clearSelection').addEventListener('click',()=>{selected.clear();render();sync();});
  $('export').addEventListener('click',exportReview);
  root.GrooveInspectionUI=Object.freeze({adoptOneFile(r){if(!api?.isIssuedReport?.(r))return false;abort();clearReport();$('recording').value='';$('authorized').checked=true;show(r);status('One-file inspection ready. Original clips use this same report.');sync();return true;},clearOneFile(r){if(report===r){abort();$('authorized').checked=false;clearReport();status('One-file source cleared.');}},openChapter(index){if(!report||!$('authorized').checked||!report.chapters[index])return false;selectChapter(index);host.scrollIntoView?.({block:'start'});return true;}});
  $('drums')?.addEventListener('click',()=>root.GrooveDrumBlocksUI?.open());
  $('compare')?.addEventListener('click',()=>root.GrooveReferenceMatchUI?.openWithInspection());
  $('auto-json')?.addEventListener('click',()=>{
    if(!report||active||!$('authorized').checked)return;
    try{const data=analysisProject;if(!data)throw Error('Analysis JSON is unavailable.');const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const url=root.URL.createObjectURL(blob),link=d.createElement('a');link.href=url;link.download='groove-analysis-project.json';d.body.appendChild(link);try{link.click();}finally{link.remove();root.setTimeout(()=>root.URL.revokeObjectURL(url),1000);}status('Downloaded unreviewed analysis JSON. It contains original observed candidates and unknown coverage.');}catch(e){status(String(e?.message||'Export failed.'));}
  });
  $('lesson')?.addEventListener('click',()=>root.GrooveTutorial?.open('uploaded'));
  root.addEventListener('pagehide',reset);
  if(!api)status('Inspection module unavailable. Place the original analyzer next to this page.');
  sync();
})(globalThis);
