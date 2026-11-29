/* Analysis lives in the worker so closing a popup does not abandon it. */
importScripts(...['lib/analysis.js','lib/gemini.js','lib/providers.js','lib/quick-review.js','lib/model-manager.js'].map(path=>`${path}?v=1.3.3`));
const jobs = new Map();
const readerTabs = new Set();
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const extensionSender = sender.url?.startsWith(chrome.runtime.getURL(''));
  if (message.target === 'webllm-offscreen') return false;
  if (message.action === 'MODEL_PROGRESS') {
    if (extensionSender) {
      chrome.storage.local.set({ tcModelProgress: { ...message, updatedAt:Date.now() } });
    }
    return false;
  }
  if(message.action==='PREWARM_MODEL'){chrome.storage.local.get(TCProviders.keys).then(prewarmBrowser).catch(()=>{});respond({success:true});return false;}
  if (message.action === 'MODEL_COMMAND') {
    if (!extensionSender) { respond({ success:false, error:'Open extension settings to manage models.' }); return false; }
    modelCommand(message.command).then(data=>respond({success:true,data})).catch(err=>respond({success:false,error:err.message}));
    return true;
  }
  const tabId = extensionSender ? (message.tabId ?? sender.tab?.id) : (sender.tab?.id ?? message.tabId);
  if (message.action === 'TC_DETECTED' || message.action === 'TC_NOT_DETECTED') {
    if (tabId != null && !readerTabs.has(tabId)) {
      const detected = message.action === 'TC_DETECTED';
      chrome.storage.session.set({ [`tc_detection_${tabId}`]: { detected, details: message.details } });
      chrome.action.setBadgeText({ tabId, text: detected ? 'T&C' : '' }).catch(() => {});
      chrome.action.setBadgeBackgroundColor({ tabId, color: '#2563EB' }).catch(() => {});
    }
    respond({ success: true });
    return false;
  }
  if (message.action === 'GET_TAB_DETECTION') {
    chrome.storage.session.get(`tc_detection_${tabId}`).then(data => respond(data[`tc_detection_${tabId}`] || { detected: false }));
    return true;
  }
  if (message.action === 'ANALYZE_TAB') {
    if(extensionSender)notifyReaderOpened(tabId);
    analyzeTab(tabId, message.force === true, message.mode==='full'?'full':'quick').then(record => respond({ success: true, record }))
      .catch(err => respond({ success: false, error: err.message }));
    return true;
  }
  if (message.action === 'OPEN_SIDE_PANEL_AND_ANALYZE' || message.action === 'OPEN_SIDE_PANEL') {
    // Call before any await to preserve the click's user activation.
    const opening = chrome.sidePanel?.open({ tabId });
    if (message.action === 'OPEN_SIDE_PANEL_AND_ANALYZE') analyzeTab(tabId).catch(() => {});
    Promise.resolve(opening).then(() => {if(opening)notifyReaderOpened(tabId);respond({ success: true, opened: !!opening });})
      .catch(err => respond({ success: false, error: err.message }));
    return true;
  }
});

async function notifyReaderOpened(tabId){
  try{const response=await chrome.tabs.sendMessage(tabId,{action:'READER_OPENED'});if(response?.success)return;}catch(_){}
  // Existing tabs can still hold a banner from before the extension was reloaded.
  try{await chrome.scripting.executeScript({target:{tabId},func:()=>{document.getElementById('tc-clarity-banner-host')?.remove();try{sessionStorage.setItem('tc_clarity_dismissed:'+location.href,'1');}catch(_){}}});}catch(_){}
}

async function snapshot(tabId) {
  try {
    const result = await chrome.tabs.sendMessage(tabId, { action: 'INSPECT_LEGAL_PAGE' });
    if (result?.success) return result.data;
  } catch (_) { /* Existing tabs may predate extension reload. */ }
  await chrome.scripting.executeScript({ target: { tabId }, files: ['lib/detect.js', 'lib/extract.js'] });
  const [result] = await chrome.scripting.executeScript({ target: { tabId }, func: () => ({
    ...TCDetect.inspect(document, location.href), ...TCExtract.extractText(document)
  }) });
  if (!result?.result) throw new Error('Cannot read this page. Reload it and retry.');
  return result.result;
}

async function readLink(link, mode='full') {
  if (/\.pdf(?:[?#]|$)/i.test(link.url)) throw new Error('PDF documents need to be opened and reviewed manually.');
  // Start blank to mark this as our reader before its content script runs.
  const reader = await chrome.tabs.create({ url: 'about:blank', active: false });
  readerTabs.add(reader.id);
  try {
    await chrome.tabs.update(reader.id, { url: link.url });
    const deadline = Date.now() + (mode==='quick'?6000:18000);
    let last;
    while (Date.now() < deadline) {
      await pause(200);
      const tab = await chrome.tabs.get(reader.id);
      if (tab.status !== 'complete') continue;
      try {
        last = await snapshot(reader.id);
        if (last.detection.isTC && last.text?.length >= 80) return last;
        // Legal hubs can point to the actual agreements (one extra level).
        if (last.links?.length && (mode==='quick'||Date.now() > deadline - 11000)) return last;
      } catch (_) { /* Wait for client-rendered legal content. */ }
    }
    if (last) return last;
    throw new Error('Page did not load readable content within 18 seconds.');
  } finally {
    await chrome.tabs.remove(reader.id).catch(() => {});
    readerTabs.delete(reader.id);
  }
}

async function analyzeTab(tabId, force = false, mode='quick') {
  const tab = await chrome.tabs.get(tabId);
  const identity = `${tabId}:${tab.url}:${mode}`;
  if (jobs.has(identity)) return jobs.get(identity);
  const job = runAnalysis(tab, force, mode);
  jobs.set(identity, job);
  try { return await job; } finally { jobs.delete(identity); }
}

async function runAnalysis(tab, force, mode) {
  const tabId = tab.id;
  if (!/^https?:\/\//i.test(tab.url || '')) throw new Error('Open a normal HTTP or HTTPS website. Browser pages, the web store, and PDF viewers cannot be scanned.');
  const url = tab.url;
  const cacheKey = TCAnalysis.cacheKey(url);
  const stateKey = TCAnalysis.stateKey(tabId);
  const settings = await chrome.storage.local.get([cacheKey, ...TCProviders.keys]);
  if (!TCProviders.ready(settings)) throw new Error('SETUP_REQUIRED: Choose and test a browser model, Ollama, Gemini, or a compatible API in AI settings before analyzing.');
  if (!force && TCAnalysis.isFresh(settings[cacheKey]) && (mode==='quick'||settings[cacheKey].mode==='full') && settings[cacheKey].providerRevision === settings.providerRevision) return settings[cacheKey];
  const setState = async state => {
    const live = await chrome.tabs.get(tabId).catch(() => null);
    if (live?.url === url) await chrome.storage.local.set({ [stateKey]: { ...state, url, analysisVersion:TCQuick.version, updatedAt: Date.now() } });
  };
  const startedAt=Date.now();
  await setState({ state: 'analyzing',mode });
  prewarmBrowser(settings);
  // Extension API activity keeps a user-requested multi-document job alive.
  const keepAlive = setInterval(() => chrome.runtime.getPlatformInfo().catch(() => {}), 20000);
  try {
    const page = await snapshot(tabId);
    if (page.url !== url) throw new Error('The page changed while reading. Please retry.');
    if(page.detection.excludedReason==='search-results')throw new Error('Search results are not a legal agreement. Open the service’s actual Terms or Privacy page, then retry.');
    const docs = [], warnings = [], visited = new Set([url]);
    if (page.detection.isTC && page.text?.length >= 80) docs.push(page);
    const queue = (page.links || []).map(link => ({ ...link, depth: 0 }));
    const kinds = new Set(docs.map(doc => /privacy/i.test(doc.title) ? 'privacy' : /terms|conditions|agreement|eula/i.test(doc.title) ? 'terms' : 'current'));
    let attempts = 0;
    while (queue.length && docs.length < (mode==='quick'?1:3) && attempts < (mode==='quick'?3:5)) {
      const link = queue.shift();
      if (visited.has(link.url) || kinds.has(link.kind)) continue;
      visited.add(link.url);
      attempts++;
      try {
        const linked = await readLink(link,mode);
        if (linked.detection.isTC && linked.text?.length >= 80) {
          if (!docs.some(doc => doc.url === linked.url)) docs.push(linked);
          kinds.add(link.kind);
        } else if (link.depth < 1 && linked.links?.length) {
          queue.unshift(...linked.links.map(item => ({ ...item, depth: link.depth + 1 })));
        } else {
          warnings.push(`Could not verify legal text at ${link.url}. It may require login, consent, or manual opening.`);
        }
      } catch (err) { warnings.push(`${link.url}: ${err.message}`); }
    }
    if (!docs.length) throw new Error(warnings.join('\n') || 'No readable legal agreement found. Open the actual Terms or Privacy link, wait for it to load, then retry.');
    if(mode==='full' && queue.some(link => !visited.has(link.url) && !kinds.has(link.kind))) warnings.push('Scan limit reached; additional legal documents may exist.');
    const text = docs.map(doc => `SOURCE: ${doc.url}\nTITLE: ${doc.title}\n${doc.text}`).join('\n\n');
    const coverage=mode==='quick'?TCQuick.select(text):{mode:'full',totalPassages:TCQuick.passages(text).length,reviewedPassages:TCQuick.passages(text).length};
    const base={url,title:page.title,providerRevision:settings.providerRevision,mode,analysisVersion:TCQuick.version,coverage,warnings,sources:docs.map(doc=>({url:doc.url,title:doc.title,charCount:doc.charCount}))};
    // Show actual local findings immediately, without pretending they are an AI rating.
    if(mode==='quick'){
      const preview=TCGemini.generateOfflineSummary(text);
      preview.assessmentReason='This is an immediate keyword preview. AI is reviewing selected clauses; a full document review is optional.';
      preview.providerLabel=TCProviders.label(settings);
      await chrome.storage.local.set({[cacheKey]:{...base,timestamp:Date.now(),pendingAI:true,summary:preview}});
    }
    let summary;
    try {
      summary = await summarizeProvider(settings, text, async status => setState({state:'analyzing',mode,text:status}),mode);
      summary.providerLabel = TCProviders.label(settings);
    } catch (err) {
      summary = TCGemini.generateOfflineSummary(text);
      summary.assessmentReason = `The AI assessment could not finish: ${err.message}. Only a keyword scan is shown; it cannot determine whether these terms are safe.`;
      summary.providerLabel = TCProviders.label(settings);
      summary.fallbackNotice = err.message;
    }
    const record = {...base,timestamp:Date.now(),pendingAI:false,summary,timing:{totalMs:Date.now()-startedAt}};
    await chrome.storage.local.set({ [cacheKey]: record });
    await setState({ state: 'idle' });
    return record;
  } catch (err) {
    await setState({ state: 'error', error: err.message });
    throw err;
  } finally { clearInterval(keepAlive); }
}

chrome.tabs.onRemoved.addListener(tabId => {
  chrome.storage.session.remove(`tc_detection_${tabId}`);
  chrome.storage.local.remove(TCAnalysis.stateKey(tabId));
});
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.url) {
    chrome.storage.session.remove(`tc_detection_${tabId}`);
    chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
  }
});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.runtime.openOptionsPage();
});
