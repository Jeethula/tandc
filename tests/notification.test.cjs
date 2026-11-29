const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const detect=require('../lib/detect.js');
const legal='By accessing this service you agree to these terms of service. Governing law and limitation of liability apply. We collect personal information to provide the service. ';
function check(html,url='https://example.test/watch/123'){
 const dom=new JSDOM(html,{url});const doc=dom.window.document;
 const page=detect.inspect(doc,url),prompt=detect.promptContext(doc,page);
 dom.window.close();return {page,prompt};
}
test('a video/feed with footer Terms and Privacy links stays quiet',()=>{
 const {page,prompt}=check('<title>Video feed</title><main><h1>Funny videos</h1><video></video></main><footer><a href="/terms">Terms of Service</a><a href="/privacy">Privacy Policy</a></footer>');
 assert.equal(page.links.length,2);assert.equal(prompt.show,false);
});
test('ordinary shopping pages with legal links stay quiet',()=>{
 assert.equal(check('<title>Shop</title><main>Browse products</main><footer><a href="/terms">Terms</a></footer>').prompt.show,false);
});
test('an actual legal document can prompt',()=>{
 const {prompt}=check(`<title>Terms of Service</title><main><h1>Terms of Service</h1><p>${legal.repeat(4)}</p></main>`,'https://example.test/terms');
 assert.equal(prompt.show,true);assert.equal(prompt.reason,'legal');
});
test('visible unchecked agreement checkbox can prompt even with separate terms',()=>{
 const {prompt}=check('<form><label><input type="checkbox">I agree to the <a href="/terms">Terms and Conditions</a></label><button>Create account</button></form>');
 assert.equal(prompt.show,true);assert.equal(prompt.reason,'consent');
});
test('associated labels are supported without relying on CSS.escape',()=>{
 assert.equal(check('<form><input id="accept" type="checkbox"><label for="accept">I accept the Terms of Service</label></form>').prompt.reason,'consent');
});
for(const state of ['checked','disabled','hidden'])test(`${state} agreement is not a new acceptance prompt`,()=>{
 assert.equal(check(`<form><label ${state==='hidden'?'hidden':''}><input type="checkbox" ${state==='hidden'?'':state}>I agree to the Terms of Service</label></form>`).prompt.show,false);
});
test('hidden agreement dialogs stay quiet',()=>{
 assert.equal(check('<div role="dialog" style="display:none"><label><input type="checkbox">I agree to Terms of Service</label><button>Accept</button></div>').prompt.show,false);
});
test('newsletter checkbox does not inherit unrelated terms elsewhere in its form',()=>{
 const {prompt}=check('<form><label><input type="checkbox">Subscribe to updates</label><input type="email"><footer>By using this service you agree to our <a href="/terms">Terms of Service</a>.</footer></form>');
 assert.equal(prompt.show,false);
});
test('signup consent without a checkbox still prompts at an active action',()=>{
 const {prompt}=check('<form><input type="email"><p>By creating an account, you agree to the <a href="/terms">Terms of Service</a>.</p><button type="submit">Create account</button></form>');
 assert.equal(prompt.reason,'consent');
});
test('closed dialogs, ordinary cookie preferences and legal explainers stay quiet',()=>{
 assert.equal(check('<dialog><h2>Terms of Service</h2><label><input type="checkbox">I agree to the Terms of Service</label></dialog>').prompt.show,false);
 assert.equal(check('<div role="dialog"><h2>Cookie preferences</h2><a href="/privacy">Privacy Policy</a><button>Accept all</button></div>').prompt.show,false);
 assert.equal(check(`<title>How to write a Privacy Policy</title><main><h1>How to write a Privacy Policy</h1><p>${legal.repeat(4)}</p></main>`,'https://example.test/privacy-policy-guide').prompt.show,false);
});
test('a checked custom checkbox is already accepted',()=>{
 assert.equal(check('<div role="checkbox" aria-checked="true" aria-label="I agree to Terms of Service"></div>').prompt.show,false);
});
test('agreements below the viewport do not interrupt the current view',()=>{
 const dom=new JSDOM('<label><input type="checkbox">I agree to Terms of Service</label>',{url:'https://example.test/'});
 dom.window.document.querySelector('label').getBoundingClientRect=()=>({width:200,height:30,top:3000,bottom:3030,left:0,right:200});
 assert.equal(detect.detectAgreement(dom.window.document),null);dom.window.close();
});
function content(html,url='https://example.test/terms'){
 const dom=new JSDOM(html,{url,runScripts:'outside-only'}),win=dom.window;
 const timers=new Map();let id=0,listener;
 win.setTimeout=(fn,delay)=>{timers.set(++id,{fn,delay});return id;};win.clearTimeout=id=>timers.delete(id);win.setInterval=()=>1;
 win.chrome={runtime:{id:'test-extension',sendMessage(message,callback){callback?.({success:true});},onMessage:{addListener(fn){listener=fn;}}}};
 win.TCDetect=detect;
 win.eval(fs.readFileSync('content-script.js','utf8'));
 function evaluate(){win.dispatchEvent(new win.Event('DOMContentLoaded'));win.dispatchEvent(new win.Event('popstate'));for(const [id,timer] of [...timers])if(timer.delay===500){timers.delete(id);timer.fn();}}
 return {dom,win,evaluate,notify:message=>listener(message,{},()=>{})};
}
test('content script discovers footer links without displaying a banner',()=>{
 const c=content('<main><h1>Video</h1><video></video></main><footer><a href="/terms">Terms</a><a href="/privacy">Privacy Policy</a></footer>','https://example.test/shorts/123');
 c.evaluate();assert.equal(c.win.document.getElementById('tc-clarity-banner-host'),null);c.dom.window.close();
});
test('legal banner does not repeat for section-anchor navigation',()=>{
 const c=content(`<title>Terms of Service</title><main><h1>Terms of Service</h1><p>${legal.repeat(4)}</p></main>`);
 c.evaluate();assert.ok(c.win.document.getElementById('tc-clarity-banner-host'));
 c.evaluate();assert.ok(c.win.document.getElementById('tc-clarity-banner-host'));
 c.win.history.pushState({},'','#details');c.evaluate();assert.equal(c.win.document.getElementById('tc-clarity-banner-host'),null);c.dom.window.close();
});
test('opening the reader removes the banner and DOM changes do not bring it back',()=>{
 const c=content(`<title>Terms of Service</title><main><h1>Terms of Service</h1><p>${legal.repeat(4)}</p></main>`);
 c.evaluate();c.notify({action:'READER_OPENED'});c.win.document.body.appendChild(c.win.document.createElement('span'));c.evaluate();
 assert.equal(c.win.document.getElementById('tc-clarity-banner-host'),null);c.dom.window.close();
});

const plainPolicy='Your email address is needed to reply to requests. Records remain on this device. You can erase them in Settings whenever you want.';
for(const scenario of [
 ['short plain-language privacy policy',`<title>Privacy Policy</title><main><h1>Privacy Policy</h1><p>${plainPolicy}</p></main>`,'https://example.test/privacy'],
 ['privacy statement',`<title>Acme Privacy Statement</title><main><h1>Privacy Statement</h1><p>${plainPolicy}</p></main>`,'https://example.test/privacy-statement'],
 ['generic Privacy heading',`<title>Privacy</title><main><h1>Privacy</h1><p>${plainPolicy}</p></main>`,'https://example.test/privacy'],
 ['h2 instead of h1',`<title>Acme</title><main><h2>Privacy Policy</h2><p>${plainPolicy}</p></main>`,'https://example.test/policy'],
 ['title-only policy with a numeric document URL',`<title>Privacy Policy — Acme</title><main><p>${plainPolicy}</p></main>`,'https://example.test/document/123'],
 ['privacy dialog on checkout',`<main><h1>Checkout</h1></main><div role="dialog"><h2>Privacy Policy</h2><p>${plainPolicy}</p><button>Close</button></div>`,'https://example.test/checkout'],
 ['compact T&C heading',`<title>Acme</title><main><h1>Terms&amp;Conditions</h1><p>${plainPolicy}</p></main>`,'https://example.test/terms'],
 ['heading-free policy at a canonical URL',`<title>Acme</title><main><p>${plainPolicy} We retain information only to reply and delete records after responding. Your data is not shared with anyone else.</p></main>`,'https://example.test/privacy'],
])test(`${scenario[0]} is recognized without stock legal phrases`,()=>{
 const result=check(scenario[1],scenario[2]);assert.equal(result.prompt.show,true);assert.equal(result.page.detection.isTC,true);
});
test('Privacy gets its own prompt after Terms on the same site',()=>{
 const c=content(`<title>Terms of Service</title><main><h1>Terms of Service</h1><p>${legal.repeat(3)}</p></main>`);
 c.evaluate();assert.ok(c.win.document.getElementById('tc-clarity-banner-host'));
 c.win.history.pushState({},'','/privacy');c.win.document.title='Privacy Policy';c.win.document.querySelector('main').innerHTML=`<h1>Privacy Policy</h1><p>${plainPolicy}</p>`;
 c.evaluate();assert.ok(c.win.document.getElementById('tc-clarity-banner-host'));
 c.win.history.pushState({},'','#retention');c.evaluate();assert.equal(c.win.document.getElementById('tc-clarity-banner-host'),null);c.dom.window.close();
});
test('an old once-per-site suppression key does not hide a newly visited policy',()=>{
 const c=content(`<title>Privacy Policy</title><main><h1>Privacy Policy</h1><p>${plainPolicy}</p></main>`,'https://example.test/privacy');
 c.win.sessionStorage.setItem('tc_clarity_prompted:legal','1');c.evaluate();assert.ok(c.win.document.getElementById('tc-clarity-banner-host'));c.dom.window.close();
});
test('explicit privacy checkbox labels and accessible descriptions trigger consent',()=>{
 assert.equal(check('<label><input type="checkbox">Privacy Policy</label>').prompt.reason,'consent');
 assert.equal(check('<label><input type="checkbox">I accept the Privacy Statement</label>').prompt.reason,'consent');
 assert.equal(check('<label><input type="checkbox">I agree to T&amp;C</label>').prompt.reason,'consent');
 assert.equal(check('<input type="checkbox" aria-describedby="legal"><span id="legal">I accept the Privacy Policy</span>').prompt.reason,'consent');
 assert.equal(check('<label><input type="checkbox">Subscribe to our newsletter — Privacy Policy</label>').prompt.show,false);
});
test('custom signup layouts without a form tag still recognize acceptance',()=>{
 assert.equal(check('<section><input type="email"><p>By signing up, you agree to our <a href="/privacy">Privacy Policy</a>.</p><button>Create account</button></section>').prompt.reason,'consent');
});
test('a privacy settings screen, policy directory, and hidden policy do not prompt',()=>{
 assert.equal(check(`<title>Privacy</title><main><h1>Privacy</h1><p>${plainPolicy}</p><input type="checkbox"></main>`,'https://example.test/account/privacy').prompt.show,false);
 assert.equal(check('<title>Privacy Policy</title><main><h1>Privacy Policy</h1><a href="/privacy/a">Account Privacy Policy and associated notices</a><a href="/privacy/b">Products Privacy Policy and associated notices</a></main>','https://example.test/privacy').prompt.show,false);
 assert.equal(check(`<title>Store</title><main><h1>Shop</h1></main><div role="dialog" hidden><h2>Privacy Policy</h2><p>${plainPolicy}</p></div>`).prompt.show,false);
});
test('style-revealed privacy dialogs and newly loaded prose can trigger later',async()=>{
 const c=content(`<title>Checkout</title><main><h1>Checkout</h1></main><div role="dialog" style="display:none"><h2>Privacy Policy</h2><p>${plainPolicy}</p></div>`,'https://example.test/checkout');
 c.evaluate();assert.equal(c.win.document.getElementById('tc-clarity-banner-host'),null);
 c.win.document.querySelector('[role="dialog"]').style.display='block';await Promise.resolve();c.evaluate();assert.ok(c.win.document.getElementById('tc-clarity-banner-host'));c.dom.window.close();
});
test('blocked session storage does not prevent important prompts',()=>{
 const c=content(`<title>Privacy Policy</title><main><h1>Privacy Policy</h1><p>${plainPolicy}</p></main>`,'https://example.test/privacy');
 Object.defineProperty(c.win,'sessionStorage',{get(){throw new Error('Storage disabled');}});
 c.evaluate();assert.ok(c.win.document.getElementById('tc-clarity-banner-host'));c.evaluate();assert.equal(c.win.document.querySelectorAll('#tc-clarity-banner-host').length,1);c.dom.window.close();
});
test('policy identity separates hash routes but ignores reading anchors and tracking',()=>{
 assert.notEqual(detect.documentIdentity('https://example.test/#/privacy'),detect.documentIdentity('https://example.test/#/terms'));
 assert.equal(detect.documentIdentity('https://example.test/privacy#retention'),detect.documentIdentity('https://example.test/privacy?utm_source=mail'));
});
test('a short visible policy dialog is extracted instead of the checkout behind it',()=>{
 const dom=new JSDOM(`<title>Checkout</title><main>${'Product description '.repeat(100)}</main><div role="dialog"><h2>Privacy Policy</h2><p>${plainPolicy}</p></div>`);
 const data=require('../lib/extract.js').extractText(dom.window.document);assert.match(data.text,/Records remain on this device/);assert.doesNotMatch(data.text,/Product description/);dom.window.close();
});

for(const attributes of ['class="modal"','class="dialog"','role="alertdialog"','aria-modal="true"'])test(`visible policy overlay ${attributes} is recognized`,()=>{
 const html=`<title>Checkout</title><main><h1>Checkout</h1></main><div ${attributes}><h2>Privacy Policy</h2><p>${plainPolicy}</p><button>Close</button></div>`;
 assert.equal(check(html,'https://example.test/checkout').prompt.show,true);
});
