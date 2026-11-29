const { chromium } = require('playwright-core');
const http = require('node:http');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const root = require('node:path').resolve(__dirname, '..');
const browserPath = process.env.TC_BROWSER_PATH;
if (!browserPath) throw new Error('Set TC_BROWSER_PATH to a Brave or Chromium executable that supports loading unpacked extensions.');
const profile = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'tc-browser-test-'));
const terms = 'By accessing this service you agree to these terms of service. Governing law and limitation of liability apply. You may cancel at any time. We do not require arbitration. Request deletion of personal information using account settings. '.repeat(5);
(async () => {
  const server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html');
    const port = server.address().port;
    if(req.url.startsWith('/search?'))res.end(`<title>Terms and Conditions - Search</title><form role="search"><input name="q"></form><main><h1>Terms and Conditions</h1><p>${terms}</p><a href="/terms">Terms of Service result</a></main>`);
    else if(req.url==='/v1/models')res.end(JSON.stringify({data:[{id:'fixture-chat',name:'Fixture chat model'}]}));
    else if(req.url==='/v1/chat/completions')res.end(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify({overallRisk:'medium',assessmentReason:'The source requires arbitration and restricts refunds.',oneLineSummary:'Refunds are not offered; cancellation is allowed.',watchOutPoints:[{title:'Refund restrictions',detail:'Refunds are not offered.',category:'cancellationRefunds',severity:'medium'},{title:'Arbitration',detail:'Binding arbitration unless you opt out within 30 days.',category:'disputeResolution',severity:'medium'}],considerPoints:[],categories:{dataCollection:'Email collected.',dataSharing:'Not sold.',userRights:'Not stated.',liability:'Not stated.',cancellationRefunds:'Refunds are not offered.',disputeResolution:'Binding arbitration unless you opt out.',changesToTerms:'Not stated.'}})}}]}));
    else if (req.url.startsWith('/feed/')) res.end('<title>Video feed</title><main><h1>Funny videos</h1><video></video></main><footer><a href="/terms">Terms of Service</a><a href="/privacy">Privacy Policy</a></footer>');
    else if (req.url === '/api/generate') { res.statusCode=503;res.end('Test fixture: inference unavailable'); }
    else if (req.url === '/terms') res.end(`<title>Terms of Service</title><main id="legal">Loading terms...</main><script>setTimeout(()=>document.querySelector('main').innerHTML=${JSON.stringify('<h1>Terms of Service</h1><p>'+terms+'</p>')},1400)</script>`);
    else if(req.url==='/privacy-short')res.end('<title>Privacy</title><main><h2>Privacy Policy</h2><p>Your email address is needed to reply to requests. Records remain on this device. You can erase them in Settings whenever you want.</p></main>');
    else if(req.url==='/checkout-modal')res.end(`<title>Checkout</title><main><h1>Checkout</h1><button id="open-policy" onclick="document.querySelector('[role=dialog]').style.display='block'">Read privacy</button></main><div role="dialog" style="display:none"><h2>Privacy Policy</h2><p>Your email address is needed to reply to requests. Records remain on this device. You can erase them in Settings whenever you want.</p><button>Close</button></div>`);
    else if(req.url==='/long-signup')res.end('<title>Join</title><main><h1>Join</h1><div style="height:1800px"></div><form><label><input type="checkbox">I agree to the <a href="/privacy">Privacy Policy</a></label><button>Create account</button></form></main>');
    else if (req.url === '/privacy') res.end(`<title>Privacy Policy</title><main><h1>Privacy Policy</h1><p>${terms}</p></main>`);
    else res.end(`<title>Example Checkout</title><main><h1>Checkout</h1><label><input type="checkbox">I agree to the <a href="/terms">Terms of Service</a> and <a href="http://127.0.0.1:${port}/privacy">Privacy Policy</a></label></main>`);
  });
  await new Promise(resolve=>server.listen(0, '127.0.0.1', resolve));
  let context;
  try {
    context = await chromium.launchPersistentContext(profile, {
      executablePath: browserPath, headless: true,
      args: [`--disable-extensions-except=${root}`,`--load-extension=${root}`, '--no-first-run', '--disable-default-apps']
    });
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 20000 });
    await worker.evaluate(async port=>chrome.storage.local.set({setupComplete:true,aiProvider:'ollama',ollamaModel:'unavailable-fixture-model',ollamaUrl:`http://localhost:${port}`,providerRevision:1}),server.address().port);
    const errors = [];
    worker.on('console', message => { if (message.type()==='error') errors.push(message.text()); });
    const feed=await context.newPage();
    const feedBase=`http://localhost:${server.address().port}`;
    await feed.goto(`${feedBase}/feed/1`);
    async function waitDetection(url){
      return worker.evaluate(async url=>{
        const [tab]=await chrome.tabs.query({url});
        for(let i=0;i<80;i++){
          const key=`tc_detection_${tab.id}`,state=(await chrome.storage.session.get(key))[key];
          if(state?.details?.url===url)return state;
          await new Promise(resolve=>setTimeout(resolve,50));
        }
        throw new Error('Detection did not finish for the feed route');
      },url);
    }
    await waitDetection(`${feedBase}/feed/1`);
    assert.equal(await feed.locator('#tc-clarity-banner-host').count(),0);
    await feed.evaluate(()=>history.pushState({},'','/feed/2'));
    await waitDetection(`${feedBase}/feed/2`);
    assert.equal(await feed.locator('#tc-clarity-banner-host').count(),0);
    await feed.close();
    const search=await context.newPage();const searchUrl=`${feedBase}/search?q=terms+and+conditions`;
    await search.goto(searchUrl);await waitDetection(searchUrl);assert.equal(await search.locator('#tc-clarity-banner-host').count(),0);
    const rejected=await worker.evaluate(async url=>{const [tab]=await chrome.tabs.query({url});try{await analyzeTab(tab.id,true,'full');return '';}catch(err){return err.message;}},searchUrl);assert.match(rejected,/Search results are not a legal agreement/);await search.close();
    const policy=await context.newPage();
    await policy.goto(`${feedBase}/terms`);await policy.waitForSelector('#tc-clarity-banner-host');
    await policy.goto(`${feedBase}/privacy-short`);await policy.waitForSelector('#tc-clarity-banner-host');
    const shortReview=await worker.evaluate(async url=>{const [tab]=await chrome.tabs.query({url});return analyzeTab(tab.id,true,'quick');},`${feedBase}/privacy-short`);
    assert.equal(shortReview.sources[0].url,`${feedBase}/privacy-short`);
    await policy.goto(`${feedBase}/checkout-modal`);await waitDetection(`${feedBase}/checkout-modal`);assert.equal(await policy.locator('#tc-clarity-banner-host').count(),0);
    await policy.locator('#open-policy').click();await policy.waitForSelector('#tc-clarity-banner-host');
    await policy.goto(`${feedBase}/long-signup`);await waitDetection(`${feedBase}/long-signup`);assert.equal(await policy.locator('#tc-clarity-banner-host').count(),0);
    await policy.locator('label').scrollIntoViewIfNeeded();await policy.waitForSelector('#tc-clarity-banner-host');
    await policy.locator('input[type="checkbox"]').check();await policy.waitForSelector('#tc-clarity-banner-host',{state:'detached'});
    await policy.close();
    const home = await context.newPage();
    const url = `http://localhost:${server.address().port}/`;
    await home.goto(url);
    await home.waitForSelector('#tc-clarity-banner-host');
    await worker.evaluate(async url => { const [tab] = await chrome.tabs.query({ url }); await chrome.tabs.update(tab.id, { active: true }); }, url);
    const result = await worker.evaluate(async url => {
      const [tab] = await chrome.tabs.query({ url });
      return analyzeTab(tab.id,false,'full');
    }, url);
    assert.equal(result.sources.length, 2);
    assert.ok(result.sources.some(s=>s.url.endsWith('/terms')));
    assert.ok(result.sources.some(s=>s.url.includes('127.0.0.1')));
    assert.equal(result.summary.overallRisk,'unknown');
    assert.equal(home.url(),url);
    assert.equal((await worker.evaluate(()=>chrome.tabs.query({}))).filter(tab=>tab.url?.endsWith('/terms')||tab.url?.endsWith('/privacy')).length,0);
    const extensionId = new URL(worker.url()).host;
    const popupUrl = `chrome-extension://${extensionId}/popup/popup.html`;
    await worker.evaluate(popupUrl => chrome.tabs.create({ url: popupUrl, active: false }), popupUrl);
    let popup = context.pages().find(page=>page.url()===popupUrl);
    if (!popup) popup = await context.waitForEvent('page');
    await popup.waitForSelector('#results-section:not(.hidden)', { timeout: 20000 });
    await popup.locator('.review-details > summary').click();
    await popup.locator('.source-list a').first().waitFor();
    assert.equal(await popup.locator('.source-list a').count(),2);
    assert.match(await popup.locator('.assessment-help').innerText(),/503/);
    assert.equal(await popup.getByRole('button',{name:'Fix AI connection',exact:true}).count(),1);
    assert.equal(await popup.getByRole('button',{name:'Retry quick review',exact:true}).count(),1);
    await popup.setViewportSize({ width: 420, height: 900 });
    if (process.env.TC_SCREENSHOT_PATH) await popup.screenshot({ path: process.env.TC_SCREENSHOT_PATH, fullPage: true });
    const options=await context.newPage();await options.goto(`chrome-extension://${extensionId}/options/options.html`);
    const uiErrors=[];options.on('pageerror',err=>uiErrors.push(err.message));
    await options.locator('[data-provider="compatible"]').click();await options.locator('#api-preset').selectOption('Custom');await options.locator('#api-base').fill(`http://localhost:${server.address().port}/v1`);
    await options.locator('#fetch-compatible').click();await options.locator('#api-picker').waitFor({state:'visible'});assert.equal(await options.locator('#api-model').inputValue(),'fixture-chat');
    await options.locator('#test-key-btn').click();await options.getByText('Model test passed',{exact:true}).waitFor();
    await options.locator('#save-btn').click();await options.getByText('Your AI is ready',{exact:true}).waitFor();
    const active=await worker.evaluate(()=>chrome.storage.local.get(['aiProvider','setupComplete','apiModel']));assert.equal(active.aiProvider,'compatible');assert.equal(active.setupComplete,true);assert.equal(active.apiModel,'fixture-chat');
    await options.screenshot({path:'/private/tmp/tc-options-v133.png',fullPage:true});
    await options.setViewportSize({width:390,height:844});assert.equal(await options.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
    await options.locator('#api-base').fill(`http://localhost:${server.address().port}/not-an-api`);await options.locator('#fetch-compatible').click();await options.getByText('Could not finish',{exact:true}).waitFor();assert.match(await options.locator('#alert-text').innerText(),/enter the exact model ID manually/);assert.equal(await options.locator('#test-key-btn').isEnabled(),true);
    assert.equal(uiErrors.length,0,uiErrors.join('\n'));await options.close();
    assert.equal(errors.length,0,errors.join('\n'));
    console.log(JSON.stringify({ browser: 'Chromium-based browser', sources: result.sources.map(s=>s.url), warnings:result.warnings, popupAutoAnalysis:true, temporaryTabsClosed:true, risk: result.summary.overallRisk, workerErrors:errors, quietFeedNavigation:true, privacyAfterTerms:true, shortPolicyReadable:true, delayedPrivacyDialog:true, consentOnScroll:true, searchResultsRejected:true, compatibleSettingsTestAndActivation:true }, null, 2));
  } finally {
    if (context) await context.close();
    server.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
