const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {JSDOM}=require('jsdom');
const quick=require('../lib/quick-review.js');
const analysis=require('../lib/analysis.js');

test('quick retrieval is bounded and finds important clauses near the end of a long page',()=>{
 const text=Array.from({length:450},(_,i)=>`General service description number ${i} applies to registered accounts.`).join('\n')+'\nRefunds are not offered.\nDisputes require binding arbitration unless you opt out within 30 days.\nWe do not sell personal data.';
 const result=quick.select(text);
 assert.ok(result.reviewedPassages<=6);assert.ok(result.selectedChars<=1800);
 assert.ok(result.totalPassages>400);assert.match(result.text,/Refunds are not offered/);assert.match(result.text,/arbitration/);assert.match(result.text,/do not sell/);
});
test('quick selection preserves complete passages and excludes source metadata',()=>{
 const text='SOURCE: https://example.test/privacy\nTITLE: Terms of Service\nWe may terminate your account only after giving thirty days of written notice.\nWe do not require arbitration.';
 const result=quick.select(text);
 assert.doesNotMatch(result.text,/SOURCE|TITLE/);assert.match(result.text,/only after giving thirty days of written notice/);
});
test('legacy and in-progress records cannot masquerade as a completed current cache',()=>{
 assert.equal(analysis.isFresh({summary:{},timestamp:Date.now()}),false);
 assert.equal(analysis.isFresh({summary:{},timestamp:Date.now(),analysisVersion:4,pendingAI:true}),false);
 assert.equal(analysis.isFresh({summary:{},timestamp:Date.now(),analysisVersion:4,pendingAI:false}),true);
});
test('quick mode uses one provider call even for hundreds of passages',async()=>{
 const ctx=vm.createContext({console,URL,AbortSignal,setInterval,clearInterval,TCQuick:quick,TCProviders:require('../lib/providers.js')});
 vm.runInContext(fs.readFileSync('lib/model-manager.js','utf8'),ctx);
 vm.runInContext(`var calls=0;generateWithProvider=async(settings,text)=>{calls++;return {overallRisk:'unknown',oneLineSummary:'Test classifier response',watchOutPoints:[],considerPoints:[],categories:{}};};`,ctx);
 ctx.input=Array.from({length:500},(_,i)=>`General statement ${i} about using the service.`).join('\n')+'\nRefunds are not offered.';
 const result=await vm.runInContext(`summarizeProvider({aiProvider:'webllm'},input,()=>{},'quick')`,ctx);
 assert.equal(ctx.calls,1);assert.equal(result.coverage.mode,'quick');assert.ok(result.coverage.reviewedPassages<=6);
});
test('decision card stays short and hides evidence until details is opened',()=>{
 const dom=new JSDOM('<div id="result"></div>',{runScripts:'outside-only'});
 dom.window.chrome={runtime:{openOptionsPage(){}}};dom.window.eval(fs.readFileSync('lib/ui.js','utf8'));
 const points=Array.from({length:45},(_,i)=>({title:'Refunds',category:'cancellationRefunds',severity:'medium',detail:'Refunds are not offered. '+`Long clause ${i} `.repeat(40)}));
 const record={mode:'quick',coverage:{reviewedPassages:6,totalPassages:450},summary:{overallRisk:'medium',oneLineSummary:'A huge internal summary '.repeat(500),watchOutPoints:points,considerPoints:[]},sources:[{title:'Terms',url:'https://example.test/terms'}]};
 const root=dom.window.document.getElementById('result');dom.window.TCUI.render(root,record,{full(){}});
 assert.equal(root.querySelectorAll('.risk-points .brief-row').length,1);assert.equal(root.querySelectorAll('blockquote').length,0);
 assert.ok(root.textContent.split(/\s+/).length<100);assert.match(root.textContent,/Selected clauses only/);assert.doesNotMatch(root.textContent,/huge internal summary|Long clause/);
 const detail=root.querySelector('details');detail.open=true;detail.dispatchEvent(new dom.window.Event('toggle'));
 assert.ok(root.querySelector('blockquote'));assert.equal(root.querySelector('.source-list a').href,'https://example.test/terms');dom.window.close();
});
test('immediate preview is labeled honestly and never presents a completed AI rating',()=>{
 const dom=new JSDOM('<div id="result"></div>',{runScripts:'outside-only'});dom.window.chrome={runtime:{openOptionsPage(){}}};dom.window.eval(fs.readFileSync('lib/ui.js','utf8'));
 const root=dom.window.document.getElementById('result');dom.window.TCUI.render(root,{pendingAI:true,mode:'quick',summary:{isLocalEngine:true,overallRisk:'unknown',watchOutPoints:[]},sources:[]},{full(){}});
 assert.match(root.querySelector('#risk-badge').textContent,/Checking/);assert.match(root.textContent,/Keyword preview/);assert.equal(root.querySelector('.full-review-action').disabled,true);dom.window.close();
});
