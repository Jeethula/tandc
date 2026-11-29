/**
 * T&C Clarity - Popup UI Logic
 */

document.addEventListener('DOMContentLoaded', async () => {
  // DOM Elements
  const openOptionsBtn = document.getElementById('open-options');
  const bannerOpenOptionsBtn = document.getElementById('banner-open-options');
  const noKeyBanner = document.getElementById('no-key-banner');
  
  const statusDot = document.getElementById('status-dot');
  const statusText = document.getElementById('status-text');
  const cachedTag = document.getElementById('cached-tag');
  
  const actionSection = document.getElementById('action-section');
  const summarizeBtn = document.getElementById('summarize-btn');
  const summarizeBtnText = document.getElementById('summarize-btn-text');
  
  const loadingState = document.getElementById('loading-state');
  const loadingText = document.getElementById('loading-text');
  
  const errorState = document.getElementById('error-state');
  const errorTitle = document.getElementById('error-title');
  const errorMessage = document.getElementById('error-message');
  const retryBtn = document.getElementById('retry-btn');
  
  const resultsSection = document.getElementById('results-section');
  const openSidepanelBtn = document.getElementById('open-sidepanel-btn');
  const resummarizeBtn = document.getElementById('resummarize-btn');

  let currentTab = null;
  let requestRunning = false;
  let lastRecord=null;

  // Initialize
  await init();

  async function init() {
    // Open Options listeners
    openOptionsBtn.addEventListener('click', () => chrome.runtime.openOptionsPage());
    bannerOpenOptionsBtn.addEventListener('click', () => chrome.runtime.openOptionsPage());

    // Summarize listeners
    summarizeBtn.addEventListener('click', () => handleSummarize(false));
    resummarizeBtn.addEventListener('click', () => handleSummarize(true));
    retryBtn.addEventListener('click', () => handleSummarize(true));

    // Open Sidepanel listener
    openSidepanelBtn.addEventListener('click', handleOpenSidePanel);

    // Get current tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    currentTab = tab;

    if (!currentTab || !currentTab.url) {
      showError('Tab Error', 'Cannot inspect this tab.');
      return;
    }

    const settings = await chrome.storage.local.get(TCProviders.keys);
    if (!TCProviders.ready(settings)) {
      TCUI.setup(document.getElementById('setup-state'));
      actionSection.classList.add('hidden');
      statusText.textContent = 'Choose an AI reader to get started';
      return;
    }
    noKeyBanner.classList.add('hidden');

    // Check tab detection status from service worker
    try {
      const detectionState = await chrome.runtime.sendMessage({
        action: 'GET_TAB_DETECTION',
        tabId: currentTab.id
      });

      if (detectionState && detectionState.detected) {
        statusDot.className = 'dot detected';
        statusText.textContent = 'Terms & Conditions detected';
        summarizeBtnText.textContent = 'Summarize Legal Terms';
      } else {
        statusDot.className = 'dot not-detected';
        statusText.textContent = 'Ready to summarize page';
        summarizeBtnText.textContent = 'Summarize Page';
      }
    } catch (e) {
      statusText.textContent = 'Ready to summarize';
    }

    chrome.storage.onChanged.addListener((changes, area) => {
      const key = TCAnalysis.cacheKey(currentTab.url);
      if (area !== 'local') return;
      if (changes[key]?.newValue) displayRecord(changes[key].newValue);
      const job = changes[TCAnalysis.stateKey(currentTab.id)]?.newValue;
      if (job?.state === 'analyzing' && job.url === currentTab.url && job.text) loadingText.textContent = job.text;
    });
    await handleSummarize();
  }

  async function handleSummarize(forceRefresh = false,mode='quick') {
    if (!currentTab || requestRunning) return;
    const settings = await chrome.storage.local.get(TCProviders.keys);
    if (!TCProviders.ready(settings)) { TCUI.setup(document.getElementById('setup-state')); return; }
    requestRunning = true;
    errorState.classList.add('hidden');
    resultsSection.classList.add('hidden');
    actionSection.classList.add('hidden');
    loadingState.classList.remove('hidden');
    loadingText.textContent = 'Finding and reading legal documents...';
    if(mode==='full'&&lastRecord)displayRecord({...lastRecord,fullReviewRunning:true});
    try {
      const record = await TCAnalysis.request(currentTab, forceRefresh,mode);
      displayRecord(record);
    } catch (err) {
      showError('Could not complete the assessment', err.message);
      if (err.message.includes('SETUP_REQUIRED')) TCUI.setup(document.getElementById('setup-state'));
    } finally { requestRunning = false; }
  }

  function displayRecord(record) {
    if(!record.fullReviewRunning)lastRecord=record;
    statusDot.className='dot detected';
    statusText.textContent=record.summary.isLocalEngine?'AI unavailable · keyword scan shown':`Analysis complete · ${(record.sources||[]).length} source document(s)`;
    loadingState.classList.add('hidden');
    errorState.classList.add('hidden');
    actionSection.classList.add('hidden');
    resultsSection.classList.remove('hidden');
    if(record.pendingAI)statusText.textContent='First look · AI refining';
    TCUI.render(document.getElementById('decision-card'),record,{retry:()=>handleSummarize(true),full:()=>handleSummarize(true,'full')});
  }

  /**
   * Trigger side panel opening
   */
  async function handleOpenSidePanel() {
    try {
      await chrome.sidePanel.open({ tabId: currentTab.id });
      window.close();
    } catch (err) { showError('Could not open side panel', err.message); }
  }

  /**
   * Helper: Show Error Card
   */
  function showError(title, msg) {
    loadingState.classList.add('hidden');
    resultsSection.classList.add('hidden');
    actionSection.classList.remove('hidden');
    errorState.classList.remove('hidden');
    errorTitle.textContent = title;
    errorMessage.textContent = msg;
  }

  /**
   * Helper: Generate URL hash for storage key
   */
  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, match => {
      const escapeMap = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
      return escapeMap[match];
    });
  }
});
