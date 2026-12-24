// Run with: node --test tests/offline-shell.test.js
const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const assetList=JSON.parse(source.match(/const CORE_ASSETS = Object.freeze\((\[[\s\S]*?\])\);/)[1]);
const release=source.match(/const RELEASE = '([^']+)';/)[1];
const scope='https://workstation.test/sub/';
const expectedURL=p=>new URL(p,scope).href;
function mime(p){return p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':
 p.endsWith('.js')?'application/javascript':p.endsWith('.svg')?'image/svg+xml':p.endsWith('.png')?'image/png':'application/manifest+json';}
function fixture({wrongType=null,fail=null}={}){
 const handlers=new Map(),storage=new Map(),fetches=[];
 const ctx=vm.createContext({
  self:{registration:{scope},addEventListener:(name,fn)=>handlers.set(name,fn)},
  URL,Response,
  caches:{open:async key=>{
   if(!storage.has(key))storage.set(key,new Map());
   const store=storage.get(key);return{put:async(k,v)=>store.set(k,v),match:async k=>store.get(k)};
  },delete:async key=>storage.delete(key),keys:async()=>[...storage.keys()]},
  fetch:async input=>{
   const url=typeof input==='string'?input:input.url;
   fetches.push(url);
   if(url===expectedURL(fail))throw new Error('simulated unavailable');
   const name=new URL(url).pathname.split('/').pop();
   return{ok:true,url,headers:{get:()=>name===wrongType?'text/html':mime(name)},mark:name};
  }
 });
 vm.runInContext(source,ctx);
 const phase=async name=>{let work;handlers.get(name)({waitUntil:p=>{work=p;}});return work;};
 const request=async (url,method='GET',mode='cors')=>{let response;handlers.get('fetch')({request:{url,method,mode},respondWith:p=>{response=p;}});return response;};
 return{storage,fetches,phase,request};
}
test('exact release binds local shell inputs and excludes arbitrary resources',()=>{
 assert.equal(new Set(assetList).size,assetList.length);
 assert(assetList.every(p=>/^[a-z0-9][a-z0-9.-]*$/.test(p)&&fs.existsSync(path.join(root,p))));
 const hash=crypto.createHash('sha256');
 for(const p of [...assetList].sort()){
  hash.update(p+'\0');hash.update(fs.readFileSync(path.join(root,p)));hash.update('\0');
 }
 hash.update(source.replace(/const RELEASE = '[^']+';/,"const RELEASE = 'RELEASE_DIGEST_PLACEHOLDER';"));
 assert.equal(release,'sha256-'+hash.digest('hex').slice(0,24));
});
test('successful offline install caches every pinned asset',async()=>{
 const x=fixture();await x.phase('install');
 assert.equal(x.fetches.length,assetList.length);
 const entry=[...x.storage.values()][0];
 assert.equal(entry.size,assetList.length);
 assert.equal((await x.request(expectedURL('index.html'),'GET','navigate')).mark,'index.html');
 assert.equal((await x.request(scope,'GET','navigate')).mark,'index.html');
 assert.equal((await x.request(expectedURL('app.js'))).mark,'app.js');
 assert.equal(x.fetches.length,assetList.length);
});
test('wrong content type or missing asset aborts install; unrelated and old caches remain',async()=>{
 for(const bad of [{wrongType:'app.js'},{fail:'workstation.css'}]){
  const x=fixture(bad);x.storage.set('unrelated',new Map());x.storage.set('old',new Map());
  await assert.rejects(x.phase('install'));
  assert.deepEqual([...x.storage.keys()],['unrelated','old']);
 }
});
test('activate removes only stale cache for same app scope',async()=>{
 const x=fixture();await x.phase('install');
 const current=[...x.storage.keys()][0];
 x.storage.set('groove-acid-shell:'+scope+':old',new Map());
 x.storage.set('groove-acid-shell:https://workstation.test/other/:old',new Map());
 x.storage.set('other-site-data',new Map());
 await x.phase('activate');
 assert.deepEqual([...x.storage.keys()],[current,'groove-acid-shell:https://workstation.test/other/:old','other-site-data']);
});
test('ignore remote, upload, query, unknown and non-GET traffic',async()=>{
 const x=fixture();await x.phase('install');
 for(const [url,method] of [['https://outside.test/app.js','GET'],[expectedURL('sample.wav'),'GET'],
  [expectedURL('app.js')+'?user=private','GET'],[expectedURL('index.html'),'POST']]){
  assert.equal(await x.request(url,method),undefined);
 }
 assert.equal(x.fetches.length,assetList.length);
});
test('V3 shell explicitly caches all local script and style assets including inspector and skin',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const imports=[...html.matchAll(/<script\s+src="([^"]+)"|<link\s+rel="stylesheet"\s+href="([^"]+)"/g)].map(m=>m[1]||m[2]);
 assert.equal(new Set(imports).size,imports.length);
 for(const p of imports)assert.ok(assetList.includes(p), 'uncached local asset: '+p);
 for(const p of ['v3-retro-hardware.css','song-inspection.css','v2-file-inspection.js','song-inspection-ui.js'])assert.ok(imports.includes(p));
 assert.match(html,/<details id="song-inspection" aria-labelledby=/);
 assert.doesNotMatch(html,/<details id="song-inspection"[^>]*\bopen\b/);
});
