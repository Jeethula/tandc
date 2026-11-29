const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const providers = require('../lib/providers.js');
const engine = require('../lib/gemini.js');
function manager(fetchImpl, initial = {}) {
  const storage = { ...initial };
  const chrome = { runtime:{ getURL:()=> 'chrome-extension://test/', getPlatformInfo:async()=>({}) }, storage:{local:{async get(keys){ if(keys===null)return{...storage}; return Object.fromEntries(keys.map(k=>[k,storage[k]]));},async set(data){Object.assign(storage,data);},async remove(keys){for(const k of Array.isArray(keys)?keys:[keys])delete storage[k];}} } };
  const context=vm.createContext({ console,chrome,URL,AbortSignal,TextDecoder,setInterval:()=>1,clearInterval(){},fetch:fetchImpl,TCProviders:providers,TCGemini:engine });
  vm.runInContext(fs.readFileSync('lib/providers.js','utf8'),context);
  vm.runInContext(fs.readFileSync('lib/quick-review.js','utf8'),context);
  vm.runInContext(fs.readFileSync('lib/model-manager.js','utf8'),context);
  return { storage,run:(code)=>vm.runInContext(code,context) };
}
const response = (data,status=200) => new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const assessment = () => ({ overallRisk:'medium',assessmentReason:'Binding arbitration and no refunds warrant review before accepting.',oneLineSummary:'Cancellation is allowed, but refunds are not offered and arbitration has an opt-out.',watchOutPoints:[{title:'No refunds',detail:'Refunds are not offered.',category:'Payments',severity:'medium'}],considerPoints:[{title:'Cancel anytime',detail:'You may cancel your subscription at any time.',category:'Account'}],categories:{dataCollection:'Email address collected.',dataSharing:'Personal data is not sold.',userRights:'Not stated.',liability:'Not stated.',cancellationRefunds:'You may cancel anytime but refunds are not offered.',disputeResolution:'Binding arbitration unless you opt out within 30 days.',changesToTerms:'Not stated.'} });

test('configuration requires explicit successful setup and a selected credential/model',()=>{
  assert.equal(providers.ready({aiProvider:'webllm',webllmModel:providers.recommended}),false);
  assert.equal(providers.ready({setupComplete:true,aiProvider:'webllm',webllmModel:providers.recommended}),true);
  assert.equal(providers.ready({setupComplete:true,aiProvider:'gemini',geminiModel:'a'}),false);
});
test('Ollama management restricts requests to the local machine',()=>{
  const m=manager(()=>{});
  assert.throws(()=>m.run("localBase('https://remote.example')"),/local Ollama URL/);
  assert.equal(m.run("localBase('http://127.0.0.1:11434/')"),'http://127.0.0.1:11434');
});
test('model list contains only models returned by Ollama',async()=>{
  const m=manager(async()=>response({models:[{name:'actual-model',size:100}]}));
  const list=await m.run("modelCommand({op:'ollama-list',settings:{ollamaUrl:'http://localhost:11434'}})");
  assert.equal(list.length,1);assert.equal(list[0].name,'actual-model');
});
test('Ollama pull consumes actual streamed progress before confirming success',async()=>{
  const stream=new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('{"status":"pulling","completed":50,"total":100}\n{"status":"success"}\n'));controller.close();}});
  const m=manager(async()=>new Response(stream));
  await m.run("modelCommand({op:'ollama-pull',model:'qwen2.5:1.5b',settings:{ollamaUrl:'http://localhost:11434'}})");
  assert.equal(m.storage.tcModelOperation.state,'success');
});
test('a truncated pull does not pretend the model is downloaded',async()=>{
  const m=manager(async()=>new Response('{"status":"pulling"}\n'));
  await assert.rejects(m.run("modelCommand({op:'ollama-pull',model:'qwen2.5:1.5b',settings:{}})"),/without confirming success/);
  assert.equal(m.storage.tcModelOperation.state,'error');
});
test('activation calls real inference and persists only a passing model',async()=>{
  let requests=0;
  const m=manager(async(url,init)=>{requests++;const body=JSON.parse(init.body);assert.ok(body.format.properties.categories);assert.match(body.prompt,/Refunds are not offered/);return response({response:JSON.stringify(assessment())});});
  await m.run("modelCommand({op:'activate',settings:{aiProvider:'ollama',ollamaModel:'real-model',ollamaUrl:'http://localhost:11434'}})");
  assert.equal(requests,1);assert.equal(m.storage.setupComplete,true);assert.equal(m.storage.ollamaModel,'real-model');
});
test('failed inference never activates a provider and records its actual reason',async()=>{
  const m=manager(async()=>response({error:'model not found'},404));
  await assert.rejects(m.run("modelCommand({op:'activate',settings:{aiProvider:'ollama',ollamaModel:'missing'}})"),/404/);
  assert.equal(m.storage.setupComplete,undefined);assert.match(m.storage.tcModelOperation.text,/model not found/);
});
test('Ollama removal disables the selected model and clears old summaries',async()=>{
  const m=manager(async()=>new Response(null,{status:200}),{setupComplete:true,aiProvider:'ollama',ollamaModel:'old',tc_v2_example:{summary:{}}});
  await m.run("modelCommand({op:'ollama-remove',model:'old',settings:{}})");
  assert.equal(m.storage.setupComplete,false);assert.equal(m.storage.tc_v2_example,undefined);
});
test('incomplete model output is rejected; unknown must carry a usable explanation',()=>{
  const result=assessment();delete result.categories.dataSharing;
  assert.throws(()=>engine.parseAndValidateSummaryJson(JSON.stringify(result)),/INVALID_ASSESSMENT/);
  const bad=assessment();bad.assessmentReason='liability';
  assert.throws(()=>engine.parseAndValidateSummaryJson(JSON.stringify(bad)),/INVALID_ASSESSMENT/);
});
test('known-clause test rejects a model that misses the no-refund condition',()=>{
  const m=manager(()=>{});const result=assessment();result.categories.cancellationRefunds='You can cancel.';
  assert.throws(()=>m.run(`validateTestResult(${JSON.stringify(result)})`),/missed/);
});

test('compact browser models have verified complete downloads below 300 decimal MB',()=>{
  const catalog=JSON.parse(fs.readFileSync('runtime/catalog.json','utf8'));
  const small=catalog.filter(model=>model.downloadBytes<300000000);
  assert.equal(small.length,2);
  assert.ok(small.every(model=>model.downloadSizeVerified));
  assert.ok(small.some(model=>model.model_id.includes('360M')));
  assert.ok(small.some(model=>model.model_id===providers.recommended));
});
test('browser classification rejects missing labels rather than skipping clauses',async()=>{
  const m=manager(()=>{});
  m.run(`webllmCall = async()=>({text:JSON.stringify({s0:{topic:'payments',effect:'benefit'}})})`);
  await assert.rejects(m.run(`assessBrowserClauses({webllmModel:'test'},TCProviders.testText)`),/every supplied clause/);
});
test('browser assessment quotes original passages and preserves no-refund and opt-out conditions',async()=>{
  const m=manager(()=>{});
  // Deliberately wrong model labels exercise explicit semantic reversal guards.
  m.run(`webllmCall = async()=>({text:JSON.stringify({s0:{topic:'payments',effect:'concern'},s1:{topic:'payments',effect:'benefit'},s2:{topic:'sharing',effect:'concern'},s3:{topic:'sharing',effect:'neutral'},s4:{topic:'disputes',effect:'benefit'}})})`);
  const summary=await m.run(`assessBrowserClauses({webllmModel:'test'},TCProviders.testText)`);
  assert.equal(summary.watchOutPoints.length,2);
  assert.equal(summary.considerPoints.length,3);
  assert.match(summary.categories.cancellationRefunds,/Refunds are not offered/);
  assert.match(summary.categories.disputeResolution,/opt out within 30 days/);
  assert.equal(summary.watchOutPoints.find(p=>p.category==='disputeResolution').severity,'medium');
});

test('compatible API uses its exact base, bearer key, model and validated chat response',async()=>{
 const calls=[];
 const m=manager(async(url,init)=>{calls.push({url,init});return response(url.endsWith('/models')?{data:[{id:'actual/model',name:'Actual model'}]}:{choices:[{finish_reason:'stop',message:{content:JSON.stringify(assessment())}}]});});
 const settings={aiProvider:'compatible',apiPreset:'OpenRouter',apiBase:'https://openrouter.ai/api/v1/',apiKey:'test-fixture-key',apiModel:'actual/model'};
 const models=await m.run(`modelCommand({op:'compatible-list',settings:${JSON.stringify(settings)}})`);
 assert.equal(models[0].id,'actual/model');
 await m.run(`modelCommand({op:'activate',settings:${JSON.stringify(settings)}})`);
 assert.equal(calls[1].url,'https://openrouter.ai/api/v1/chat/completions');
 assert.equal(calls[1].init.headers.Authorization,'Bearer test-fixture-key');
 assert.equal(calls[1].init.redirect,'error');
 assert.equal(JSON.parse(calls[1].init.body).model,'actual/model');
 assert.equal(m.storage.setupComplete,true);
});
test('compatible transport works with each preset base and local keyless servers',async()=>{
 for(const base of ['https://api.openai.com/v1','https://api.groq.com/openai/v1','https://api.deepseek.com/v1','https://api.mistral.ai/v1','https://api.together.xyz/v1','http://localhost:1234/v1']){
  const m=manager(async(url,init)=>{assert.equal(url,base+'/chat/completions');assert.equal(init.headers.Authorization,undefined);return response({choices:[{message:{content:JSON.stringify(assessment())}}]});});
  await m.run(`generateWithProvider({aiProvider:'compatible',apiBase:${JSON.stringify(base)},apiModel:'test-model'},'Test legal document')`);
 }
});
test('compatible API rejects unsafe URLs and incomplete, truncated or failed outputs',async()=>{
 const m=manager(()=>{});
 for(const url of ['http://remote.example/v1','https://user:pass@example.test/v1','https://example.test/v1?key=secret','file:///tmp/model'])assert.throws(()=>m.run(`compatibleBase(${JSON.stringify(url)})`));
 for(const data of [{error:{message:'Insufficient credits'}},{choices:[{finish_reason:'length',message:{content:'{}'}}]},{choices:[{message:{content:'{}'}}]},{choices:[]}]){
  const client=manager(async()=>response(data));
  await assert.rejects(client.run("modelCommand({op:'activate',settings:{aiProvider:'compatible',apiBase:'https://example.test/v1',apiModel:'m'}})"));
  assert.equal(client.storage.setupComplete,undefined);
 }
});
test('Gemini catalog follows pagination and filters non-generation models',async()=>{
 let calls=0;
 const m=manager(async(url,init)=>{calls++;assert.equal(init.headers['x-goog-api-key'],'fixture-key');assert.equal(new URL(url).searchParams.has('key'),false);return response(calls===1?{models:[{name:'models/real-first',supportedGenerationMethods:['generateContent']},{name:'models/embed',supportedGenerationMethods:['embedContent']}],nextPageToken:'second'}:{models:[{name:'models/real-second',supportedGenerationMethods:['generateContent']}]});});
 const list=await m.run("modelCommand({op:'gemini-list',settings:{geminiApiKey:'fixture-key'}})");
 assert.equal(calls,2);assert.equal(list.length,2);assert.equal(list[1].id,'real-second');
});
test('catalog and local connection failures return actionable errors',async()=>{
 const m=manager(async()=>{throw new Error('fetch failed');});
 await assert.rejects(m.run("modelCommand({op:'ollama-list',settings:{}})"),/Start Ollama.*OLLAMA_ORIGINS/);
 await assert.rejects(m.run("modelCommand({op:'gemini-list',settings:{geminiApiKey:'fixture'}})"),/enter a model ID manually/);
 await assert.rejects(m.run("modelCommand({op:'compatible-list',settings:{apiBase:'https://example.test/v1'}})"),/base URL.*CORS/);
});
