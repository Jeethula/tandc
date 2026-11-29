const {chromium}=require('playwright-core');
const {JSDOM}=require('jsdom');
const extract=require('../lib/extract.js');
const quick=require('../lib/quick-review.js');
const http=require('node:http'),fs=require('node:fs');
const executablePath=process.env.TC_BROWSER_PATH;if(!executablePath)throw new Error('Set TC_BROWSER_PATH to a WebGPU-compatible Brave/Chromium executable.');
const root=require('node:path').resolve(__dirname,'..');
(async()=>{
 const sourceUrl='https://docs.github.com/en/site-policy/github-terms/github-terms-of-service';
 const response=await fetch(sourceUrl);if(!response.ok)throw new Error('Cannot fetch benchmark policy: '+response.status);
 const html=await response.text();const dom=new JSDOM(html);const text=extract.extractText(dom.window.document).text;dom.window.close();
 console.log('POLICY',JSON.stringify({chars:text.length,selection:quick.select(text).reviewedPassages,totalPassages:quick.passages(text).length}));
 const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(`<title>GitHub Terms of Service</title><main><h1>GitHub Terms of Service</h1><p>${text.replaceAll('&','&amp;').replaceAll('<','&lt;')}</p></main>`);});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const profile=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'tc-speed-benchmark-'));
 for(const name of ['Database','ScriptCache'])fs.rmSync(`${profile}/Default/Service Worker/${name}`,{recursive:true,force:true});
 let context,timer;
 try{
 context=await chromium.launchPersistentContext(profile,{executablePath,headless:true,args:[`--disable-extensions-except=${root}`,`--load-extension=${root}`,'--enable-unsafe-webgpu','--no-first-run']});
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 const model='SmolLM2-360M-Instruct-q4f16_1-MLC';
 timer=setInterval(async()=>{try{const p=await worker.evaluate(()=>chrome.storage.local.get('tcModelProgress'));console.log('MODEL',p.tcModelProgress?.text||'Preparing…');}catch{}},15000);
 await worker.evaluate(model=>modelCommand({op:'webllm-download',model}),model);
 await worker.evaluate(model=>modelCommand({op:'activate',settings:{aiProvider:'webllm',webllmModel:model}}),model);
 clearInterval(timer);
 const site=await context.newPage();const url=`http://localhost:${server.address().port}/terms`;await site.goto(url);await site.waitForSelector('#tc-clarity-banner-host');
 // Let the one-time content detection finish, then explicitly release the GPU
 // for a cold-cache measurement. We retain downloaded weights.
 await worker.evaluate(()=>modelCommand({op:'webllm-unload'}));
 for(const kind of ['cold','warm','cache']){
   const result=await worker.evaluate(async({url,kind})=>{
     const [tab]=await chrome.tabs.query({url});const start=performance.now();let firstLookMs;
     const key=TCAnalysis.cacheKey(url);const listener=(changes,area)=>{if(area==='local'&&changes[key]?.newValue?.pendingAI)firstLookMs=performance.now()-start;};
     chrome.storage.onChanged.addListener(listener);
     try{const record=await analyzeTab(tab.id,kind!=='cache','quick');return {kind,elapsedMs:Math.round(performance.now()-start),firstLookMs:Math.round(firstLookMs||0),risk:record.summary.overallRisk,pending:record.pendingAI,coverage:{reviewed:record.coverage.reviewedPassages,total:record.coverage.totalPassages},concerns:record.summary.watchOutPoints.length};}
     finally{chrome.storage.onChanged.removeListener(listener);}
   },{url,kind});console.log('BENCHMARK',JSON.stringify(result));
 }
 const extensionId=new URL(worker.url()).host;
 await worker.evaluate(async url=>{const [tab]=await chrome.tabs.query({url});await chrome.tabs.update(tab.id,{active:true});},url);
 const created=context.waitForEvent('page');await worker.evaluate(url=>chrome.tabs.create({url,active:false}),`chrome-extension://${extensionId}/popup/popup.html`);const popup=await created;
 await popup.waitForSelector('.decision-hero');await popup.setViewportSize({width:390,height:700});
 if(process.env.TC_SCREENSHOT_PATH)await popup.screenshot({path:process.env.TC_SCREENSHOT_PATH,fullPage:true});
 console.log('BANNER_HIDDEN',await site.locator('#tc-clarity-banner-host').count()===0);
 console.log('MAIN_TEXT',await popup.locator('#decision-card').innerText());
 }finally{clearInterval(timer);if(context)await context.close();server.close();fs.rmSync(profile,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
