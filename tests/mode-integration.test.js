const {test}=require('node:test');
const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
const assert=require('node:assert/strict');
const code=fs.readFileSync(path.join(__dirname,'..','mode-integration.js'),'utf8');
test('learn locate navigates only approved instrument tabs and isolates keyboard',()=>{
 let handler,options,clicks=0,stops=0,selected='';
 const btn={classList:{contains:()=>false},click:()=>clicks++};
 const window={addEventListener:(type,fn,capture)=>{assert.equal(type,'keydown');assert.equal(capture,true);handler=fn;},
  GrooveAcidLearn:{mount:(host,opts)=>{assert.equal(host.id,'learn-mode');options=opts;}}};
 const document={readyState:'complete',getElementById:()=>({id:'learn-mode'}),
 querySelector:sel=>{selected=sel;return btn;}};
 vm.runInNewContext(code,{window,document});
 for(const tab of ['Drums','Acid','Polymeter'])options.onLocate({tab});
 assert.equal(clicks,3);assert.equal(selected,'.tabs button[data-tab="poly"]');
 for(const tab of ['Transport','Scene rack',';evil','__proto__'])options.onLocate({tab});
 assert.equal(clicks,3);
 handler({target:{closest:()=>true},stopImmediatePropagation:()=>stops++});
 handler({target:{closest:()=>false},stopImmediatePropagation:()=>stops++});
 assert.equal(stops,1);
});
