/* Optional live test: downloads real weights, performs real WebGPU inference,
 * activates through the UI, reads a fixture agreement, and removes the model. */
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { testText } = require('../lib/providers.js');
const executablePath = process.env.TC_BROWSER_PATH;
if (!executablePath) throw new Error('Set TC_BROWSER_PATH to Brave or Chromium with WebGPU support.');
const profile = process.env.TC_WEBLLM_PROFILE || fs.mkdtempSync(path.join(os.tmpdir(),'tc-webllm-regression-'));
const marker = path.join(profile,'tc-test-profile.json');
if (process.env.TC_WEBLLM_PROFILE && fs.existsSync(profile) && !fs.existsSync(marker)) throw new Error('Use an empty path or an existing dedicated T&C test profile, never your personal browser profile.');
fs.mkdirSync(profile,{recursive:true});fs.writeFileSync(marker,JSON.stringify({purpose:'tc-webllm-regression'}));
// A dedicated test profile may retain imported service-worker code across
// launches. Reset only its worker registration/code, retaining model caches.
for(const name of ['Database','ScriptCache']) fs.rmSync(path.join(profile,'Default','Service Worker',name),{recursive:true,force:true});
const model = process.env.TC_TEST_MODEL || 'SmolLM2-360M-Instruct-q4f16_1-MLC';
(async()=>{
  let context, server, timer;
  try {
    context = await chromium.launchPersistentContext(profile,{executablePath,headless:true,args:[`--disable-extensions-except=${path.resolve(__dirname,'..')}`,`--load-extension=${path.resolve(__dirname,'..')}`,'--enable-unsafe-webgpu','--no-first-run']});
    const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
    const extensionId=new URL(worker.url()).host;
    const options=await context.newPage();
    const errors=[];options.on('pageerror',error=>errors.push(error.message));
    await options.goto(`chrome-extension://${extensionId}/options/options.html`);
    await options.waitForSelector('.model-card',{timeout:30000});
    const state=await worker.evaluate(()=>modelCommand({op:'webllm-status'}));
    assert.equal(state.supported,true,state.reason);
    const info=state.models.find(item=>item.id===model);
    assert.ok(info);
    assert.ok(info.downloadBytes<300000000,'The selected test model must be under 300 MB.');
    console.log('Testing real model:',model,'download bytes:',info.downloadBytes);
    timer=setInterval(async()=>{try{const progress=await worker.evaluate(()=>chrome.storage.local.get('tcModelProgress'));console.log(progress.tcModelProgress?.text || 'Working…');}catch{}},15000);
    const card=options.locator(`[data-model="${model}"]`);
    if(!info.cached){await card.getByRole('button',{name:'Download & cache'}).click();await card.getByText('✓ Downloaded',{exact:false}).waitFor({timeout:300000});}
    else {const select=card.getByRole('button',{name:'Select',exact:true});if(await select.count())await select.click();}
    await options.locator('#test-key-btn').click();
    await options.waitForFunction(()=>document.getElementById('status-title').textContent==='Model test passed',null,{timeout:180000});
    assert.match(await options.locator('#test-result').innerText(),/refund/i);
    await options.locator('#save-btn').click();
    await options.waitForFunction(()=>document.getElementById('status-title').textContent==='Your AI is ready',null,{timeout:180000});
    const active=await worker.evaluate(()=>chrome.storage.local.get(['aiProvider','webllmModel','setupComplete']));
    assert.equal(active.setupComplete,true);assert.equal(active.webllmModel,model);
    if(process.env.TC_SETTINGS_SCREENSHOT)await options.screenshot({path:process.env.TC_SETTINGS_SCREENSHOT,fullPage:true});
    server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(`<title>Terms of Service</title><main><h1>Terms of Service</h1><p>${testText}</p></main>`);});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const url=`http://localhost:${server.address().port}/terms`;
    const site=await context.newPage();await site.goto(url);
    await worker.evaluate(async url=>{const [tab]=await chrome.tabs.query({url});await chrome.tabs.update(tab.id,{active:true});},url);
    const popupUrl=`chrome-extension://${extensionId}/popup/popup.html`;
    const created=context.waitForEvent('page');
    await worker.evaluate(popupUrl=>chrome.tabs.create({url:popupUrl,active:false}),popupUrl);
    const popup=await created;
    await popup.waitForSelector('#results-section:not(.hidden)',{timeout:180000});
    await popup.getByText('Medium risk',{exact:true}).waitFor({timeout:180000});
    assert.match(await popup.locator('#risk-badge').innerText(),/Medium risk/i);
    assert.match(await popup.locator('.risk-points').innerText(),/Refunds are restricted/);
    await popup.locator('.review-details > summary').click();
    await popup.locator('.source-list a').first().waitFor();
    assert.equal(await popup.locator('.source-list a').count(),1);
    await popup.setViewportSize({width:390,height:900});
    if(process.env.TC_SCREENSHOT_PATH)await popup.screenshot({path:process.env.TC_SCREENSHOT_PATH,fullPage:true});
    await options.bringToFront();
    options.once('dialog',dialog=>dialog.accept());
    await card.getByRole('button',{name:'Remove',exact:true}).click();
    await card.getByRole('button',{name:'Download & cache'}).waitFor({timeout:30000});
    const after=await worker.evaluate(()=>chrome.storage.local.get('setupComplete'));
    assert.equal(after.setupComplete,false);
    assert.equal(errors.length,0,errors.join('\n'));
    console.log(JSON.stringify({model,downloadBytes:info.downloadBytes,realDownload:true,realInference:true,activatedViaUI:true,realPageAnalysis:true,cacheRemovedViaUI:true},null,2));
  }finally{clearInterval(timer);if(context)await context.close();if(server)server.close();if(!process.env.TC_WEBLLM_PROFILE)fs.rmSync(profile,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
