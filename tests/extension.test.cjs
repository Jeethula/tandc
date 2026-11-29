const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const detect = require('../lib/detect.js');
const extract = require('../lib/extract.js');
const analysis = require('../lib/analysis.js');
const engine = require('../lib/gemini.js');
const providers = require('../lib/providers.js');
const quick = require('../lib/quick-review.js');

const terms = 'By accessing this service you agree to these terms of service. Governing law and limitation of liability apply. You may cancel at any time. We do not require arbitration. Request deletion of personal information using account settings. ';
function page(html, url = 'https://shop.example/') {
  return new JSDOM(html, { url });
}
function snapshot(html, url) {
  const dom = page(html, url);
  const result = { ...detect.inspect(dom.window.document, url), ...extract.extractText(dom.window.document) };
  dom.window.close();
  return result;
}
function legal(url, title = 'Terms of Service') {
  return snapshot(`<title>${title}</title><main><h1>${title}</h1><p>${terms.repeat(4)}</p></main>`, url);
}

test('direct legal pages are detected and extracted from detached DOM', () => {
  const data = legal('https://shop.example/terms');
  assert.equal(data.detection.isTC, true);
  assert.match(data.text, /cancel at any time/);
  assert.equal(data.charCount, data.text.length);
});
test('footer links do not turn a storefront into a legal document', () => {
  const data = snapshot('<title>Shop</title><main>Buy our products</main><footer><a href="/terms">Terms of Service</a><a href="/privacy">Privacy Policy</a></footer>', 'https://shop.example/');
  assert.equal(data.detection.isTC, false);
  assert.deepEqual(data.links.map(l => l.kind), ['terms', 'privacy']);
  assert.doesNotMatch(data.text, /Terms of Service/);
});
test('discovers relative, external, query, hash and consent links without duplicates', () => {
  const dom = page(`<base href="https://policies.example/legal/"><form><label>I agree <a href="tos?region=in#latest">Terms</a></label></form>
    <a href="https://other.example/privacy">Privacy Policy</a><a href="https://other.example/privacy">Privacy</a>
    <a href="javascript:alert(1)">Terms</a><a href="mailto:terms@example.com">Terms</a><a href="https://user:secret@other.example/terms">Terms</a>`);
  const links = detect.discoverLinks(dom.window.document, dom.window.location.href);
  assert.equal(links.length, 2);
  assert.equal(links[0].url, 'https://policies.example/legal/tos?region=in#latest');
  assert.equal(links[1].url, 'https://other.example/privacy');
  dom.window.close();
});
test('legal directory is distinguished from the agreement', () => {
  const data = snapshot(`<title>Legal notice</title><h1>Terms of Service</h1>${'<a href="/terms">Terms of Service and Privacy Policy</a>'.repeat(14)}`, 'https://shop.example/legal');
  assert.equal(data.detection.isTC, false);
});
test('extracts legal dialog and legal text inside forms, preserving direct text', () => {
  const dom = page(`<main>${'Product catalogue '.repeat(100)}</main><dialog open><form><h2>Terms and Conditions</h2>Direct clause<p>${terms.repeat(3)}</p></form></dialog>`);
  const data = extract.extractText(dom.window.document);
  assert.match(data.text, /Direct clause/);
  assert.match(data.text, /Request deletion/);
  assert.doesNotMatch(data.text, /Product catalogue/);
  assert.ok(dom.window.document.querySelector('dialog form'));
  dom.window.close();
});
test('excludes scripts, hidden text, navigation and extension banner', () => {
  const data = snapshot(`<title>Terms</title><main><p>${terms.repeat(2)}</p><div hidden>HIDDEN_SECRET</div><script>SCRIPT_SECRET</script><div id="tc-clarity-banner-host">BANNER_SECRET</div></main>`, 'https://shop.example/terms');
  assert.doesNotMatch(data.text, /SECRET/);
});
test('cache separates documents selected by query, fragment and full URL', () => {
  const keys = ['https://x.test/legal?doc=terms','https://x.test/legal?doc=privacy','https://x.test/legal#terms','https://x.test/legal#privacy'].map(analysis.cacheKey);
  assert.equal(new Set(keys).size, 4);
  assert.equal(analysis.isFresh({ summary: {}, timestamp: Date.now() - 3600001 }), false);
});
test('local scanner quotes evidence and never invents a safe rating or refunds', () => {
  const result = engine.generateOfflineSummary('We do not sell personal data to third parties. We do not require arbitration. Refunds are not offered.');
  assert.equal(result.overallRisk, 'unknown');
  assert.ok(result.watchOutPoints.every(p => p.detail.startsWith('Review this clause in context:')));
  assert.match(result.categories.disputeResolution, /do not require arbitration/);
  assert.match(result.categories.cancellationRefunds, /Refunds are not offered/);
  assert.doesNotMatch(result.categories.liability, /fees paid/);
});

function worker(fixtures, options = {}) {
  const local = options.unconfigured ? {} : { setupComplete:true, aiProvider:'ollama', ollamaModel:'test-model', providerRevision:1 }, session = {}, tabs = new Map([[1, { id: 1, url: 'https://shop.example/', title: 'Shop', active: true }]]);
  let nextTab = 2, listener, calls = 0;
  const removed = [], created = [];
  const event = () => ({ addListener() {} });
  const store = data => ({
    async get(keys) { return Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map(k => [k, data[k]])); },
    async set(values) { Object.assign(data, values); },
    async remove(key) { delete data[key]; }
  });
  const chrome = {
    runtime: { onInstalled:event(), getURL: () => 'chrome-extension://test/', onMessage: { addListener(fn) { listener = fn; } }, async getPlatformInfo() { return {}; } },
    storage: { local: store(local), session: store(session) },
    action: { async setBadgeText() {}, async setBadgeBackgroundColor() {} },
    tabs: {
      onRemoved: event(), onUpdated: event(),
      async get(id) { if (!tabs.has(id)) throw new Error('Tab closed'); return { ...tabs.get(id) }; },
      async create(tab) { const result = { ...tab, id: nextTab++ }; created.push(result); tabs.set(result.id, result); return result; },
      async update(id, info) { Object.assign(tabs.get(id), info, { status: 'complete' }); },
      async remove(id) { tabs.delete(id); removed.push(id); },
      async sendMessage(id) {
        const url = tabs.get(id).url;
        if (fixtures[url] instanceof Error) throw fixtures[url];
        return { success: true, data: fixtures[url] };
      }
    },
    scripting: { async executeScript() { throw new Error('Cannot inject'); } },
    sidePanel: { async open() { if (options.panelFails) throw new Error('User gesture required'); } }
  };
  let clock = Date.now();
  class TestDate extends Date { static now() { return clock; } }
  const context = vm.createContext({ chrome, console, URL, Map, Set, Date: TestDate,
    setInterval() { return 1; }, clearInterval() {}, setTimeout(fn, delay) { clock += delay; fn(); },
    prewarmBrowser:async()=>{}, TCQuick:quick, TCProviders:providers, summarizeProvider: async (settings,text) => { calls++;return engine.generateOfflineSummary(text); }, TCAnalysis: analysis, TCGemini: { ...engine, normalizeModelName: m => m, async summarize({ text }) { calls++; return engine.generateOfflineSummary(text); } },
    importScripts() {} });
  vm.runInContext(fs.readFileSync('background.js', 'utf8'), context);
  return { local, tabs, created, removed, get calls() { return calls; },
    request(message, sender = {}) { return new Promise(resolve => listener(message, sender, resolve)); } };
}
const shop = () => snapshot('<title>Shop</title><main>Checkout</main><footer><a href="/terms">Terms</a><a href="https://policies.example/privacy">Privacy Policy</a></footer>', 'https://shop.example/');

test('worker follows separate terms and external privacy, caches against originating page and closes reader tabs', async () => {
  const w = worker({ 'https://shop.example/': shop(), 'https://shop.example/terms': legal('https://shop.example/terms'), 'https://policies.example/privacy': legal('https://policies.example/privacy', 'Privacy Policy') });
  const result = await w.request({ action: 'ANALYZE_TAB', tabId: 1, mode:'full' });
  assert.equal(result.success, true);
  assert.equal(result.record.sources.length, 2);
  assert.equal(result.record.url, 'https://shop.example/');
  assert.equal(w.created.length, 2);
  assert.ok(w.created.every(tab => tab.active === false));
  assert.equal(w.removed.length, 2);
  assert.equal(w.tabs.get(1).url, 'https://shop.example/');
  assert.equal(w.local.tc_job_1.state, 'idle');
  await w.request({ action: 'ANALYZE_TAB', tabId: 1, mode:'full' });
  assert.equal(w.calls, 1);
});
test('simultaneous popup and panel requests share a job', async () => {
  const w = worker({ 'https://shop.example/': legal('https://shop.example/') });
  const results = await Promise.all([w.request({ action: 'ANALYZE_TAB', tabId: 1, mode:'full' }), w.request({ action: 'ANALYZE_TAB', tabId: 1, mode:'full' })]);
  assert.ok(results.every(r => r.success));
  assert.equal(w.calls, 1);
});
test('follows a legal hub one level deeper and avoids link cycles', async () => {
  const start = snapshot('<a href="/legal">Legal</a>', 'https://shop.example/');
  const hub = snapshot('<title>Legal</title><a href="/terms">Terms</a><a href="/legal">Legal</a>', 'https://shop.example/legal');
  const w = worker({ 'https://shop.example/': start, 'https://shop.example/legal': hub, 'https://shop.example/terms': legal('https://shop.example/terms') });
  const response = await w.request({ action: 'ANALYZE_TAB', tabId: 1, mode:'full' });
  assert.equal(response.success, true);
  assert.equal(response.record.sources[0].url, 'https://shop.example/terms');
  assert.equal(w.created.length, 2);
});
test('partial PDF failure is visible alongside successfully read terms', async () => {
  const start = shop();
  start.links[1].url = 'https://policies.example/privacy.pdf';
  const w = worker({ 'https://shop.example/': start, 'https://shop.example/terms': legal('https://shop.example/terms') });
  const response = await w.request({ action: 'ANALYZE_TAB', tabId: 1, mode:'full' });
  assert.equal(response.success, true);
  assert.equal(response.record.sources.length, 1);
  assert.match(response.record.warnings.join(' '), /PDF/);
});
test('no agreement gives an actionable error instead of summarizing checkout', async () => {
  const w = worker({ 'https://shop.example/': snapshot('<main>Enter your payment information</main>', 'https://shop.example/') });
  const response = await w.request({ action: 'ANALYZE_TAB', tabId: 1, mode:'full' });
  assert.equal(response.success, false);
  assert.match(response.error, /No readable legal agreement/);
  assert.equal(w.calls, 0);
  assert.equal(w.local.tc_job_1.state, 'error');
});
test('browser pages are rejected clearly', async () => {
  const w = worker({});
  w.tabs.get(1).url = 'chrome://settings/';
  const response = await w.request({ action: 'ANALYZE_TAB', tabId: 1, mode:'full' });
  assert.equal(response.success, false);
  assert.match(response.error, /HTTP or HTTPS/);
});
test('analysis runs even when Chrome refuses side panel opening', async () => {
  const w = worker({ 'https://shop.example/': legal('https://shop.example/') }, { panelFails: true });
  const response = await w.request({ action: 'OPEN_SIDE_PANEL_AND_ANALYZE', tabId: 1 });
  assert.equal(response.success, false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(w.calls, 1);
  assert.ok(w.local[analysis.cacheKey('https://shop.example/')]);
});

async function surface(name, unconfigured = false) {
  const dom = new JSDOM(fs.readFileSync(`${name}/${name}.html`, 'utf8'), { url: `https://extension.test/${name}.html`, runScripts: 'outside-only' });
  let init, requests = 0;
  const win = dom.window;
  const addListener = win.document.addEventListener.bind(win.document);
  win.document.addEventListener = (type, fn, ...rest) => type === 'DOMContentLoaded' ? (init = fn) : addListener(type, fn, ...rest);
  const noopEvent = { addListener() {} };
  const record = { url: 'https://shop.example/', title: 'Shop', summary: engine.generateOfflineSummary(terms), sources: [{ url: 'https://shop.example/terms', title: 'Terms' }], warnings: [], timestamp: Date.now() };
  win.chrome = {
    tabs: { async query() { return [{ id: 1, url: record.url }]; }, onActivated: noopEvent, onUpdated: noopEvent },
    runtime: { async sendMessage() { return { detected: true }; } },
    storage: { local: { async get() { return unconfigured ? {} : { setupComplete:true, aiProvider:'ollama', ollamaModel:'test-model' }; } }, onChanged: noopEvent }
  };
  win.TCGemini = engine;
  win.TCProviders = providers;
  win.eval(fs.readFileSync('lib/ui.js', 'utf8'));
  win.TCAnalysis = { ...analysis, async request() { requests++; return record; } };
  win.eval(fs.readFileSync(`${name}/${name}.js`, 'utf8'));
  await init();
  return { dom, requests };
}
for (const name of ['popup', 'sidepanel']) {
  test(`${name} automatically analyzes on open and displays linked sources with unassessed local risk`, async () => {
    const { dom, requests } = await surface(name);
    assert.equal(requests, 1);
    const doc = dom.window.document;
    const details=doc.querySelector('.review-details');details.open=true;details.dispatchEvent(new dom.window.Event('toggle'));
    assert.equal(doc.querySelector('.source-list a').href,'https://shop.example/terms');
    assert.match(doc.querySelector('#risk-badge').textContent,/Needs review/);
    dom.window.close();
  });
}

test('unreadable linked page closes its reader tab and does not produce a summary', async () => {
  const start = snapshot('<a href="/terms">Terms</a>', 'https://shop.example/');
  const login = snapshot('<title>Sign in</title><main>Please sign in to continue.</main>', 'https://shop.example/login');
  const w = worker({ 'https://shop.example/': start, 'https://shop.example/terms': login });
  const response = await w.request({ action: 'ANALYZE_TAB', tabId: 1, mode:'full' });
  assert.equal(response.success, false);
  assert.match(response.error, /login|manual opening/);
  assert.equal(w.created.length, 1);
  assert.equal(w.removed.length, 1);
  assert.equal(w.calls, 0);
});
test('force refresh recomputes a cached summary', async () => {
  const w = worker({ 'https://shop.example/': legal('https://shop.example/') });
  await w.request({ action: 'ANALYZE_TAB', tabId: 1, mode:'full' });
  await w.request({ action: 'ANALYZE_TAB', tabId: 1, force: true });
  assert.equal(w.calls, 2);
});

test('extension-page requests use their explicit target rather than the sender tab', async () => {
  const w = worker({ 'https://shop.example/': legal('https://shop.example/') });
  const result = await w.request({ action: 'ANALYZE_TAB', tabId: 1, mode:'full' }, { url: 'chrome-extension://test/popup/popup.html', tab: { id: 99 } });
  assert.equal(result.success, true);
});
test('negated arbitration and sharing are not presented as harmful clauses', () => {
  const result = engine.generateOfflineSummary('We do not require arbitration. We do not share personal data with third parties.');
  assert.equal(result.watchOutPoints.length, 0);
  assert.equal(result.considerPoints.length, 2);
});

test('first-run analysis requires a configured and tested engine', async () => {
  const w = worker({ 'https://shop.example/': legal('https://shop.example/') }, { unconfigured:true });
  const response = await w.request({ action:'ANALYZE_TAB',tabId:1 });
  assert.equal(response.success,false);
  assert.match(response.error,/SETUP_REQUIRED/);
  assert.equal(w.calls,0);
});
test('strict parser rejects empty JSON instead of inventing a medium-risk assessment', () => {
  assert.throws(()=>engine.parseAndValidateSummaryJson('{}'), /INVALID_ASSESSMENT/);
  assert.throws(()=>engine.parseAndValidateSummaryJson('null'), /INVALID_ASSESSMENT/);
});

for (const name of ['popup','sidepanel']) {
  test(`${name} shows first-run setup rather than a fabricated assessment`, async()=>{
    const {dom,requests}=await surface(name,true);
    assert.equal(requests,0);
    assert.match(dom.window.document.getElementById('setup-state').textContent,/Choose your AI reader/);
    assert.equal(dom.window.document.querySelectorAll('[id*=demo]').length,0);
    dom.window.close();
  });
}
