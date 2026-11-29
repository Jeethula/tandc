/**
 * T&C Clarity - Side Panel Logic
 */

document.addEventListener('DOMContentLoaded', async () => {
  // DOM Elements
  const pageHost = document.getElementById('page-host');
  const overallRiskBadge = document.getElementById('overall-risk-badge');
  const copySummaryBtn = document.getElementById('copy-summary-btn');
  const exportTextBtn = document.getElementById('export-text-btn');
  const openSettingsBtn = document.getElementById('open-settings-btn');
  const refreshSummaryBtn = document.getElementById('refresh-summary-btn');
  
  const noKeyBanner = document.getElementById('no-key-banner');
  const bannerOpenSettingsBtn = document.getElementById('banner-open-settings-btn');

  const emptyState = document.getElementById('empty-state');
  const emptySummarizeBtn = document.getElementById('empty-summarize-btn');
  const analyzingState = document.getElementById('analyzing-state');
  const contentStream = document.getElementById('content-stream');
  const toast = document.getElementById('toast');

  let currentTab = null;
  let currentSummaryData = null;
  const pendingUrls = new Set();

  // Initialize
  await init();

  async function init() {
    // Toolbar listeners
    copySummaryBtn.addEventListener('click', handleCopySummary);
    exportTextBtn.addEventListener('click', handleExportText);
    openSettingsBtn.addEventListener('click', () => chrome.runtime.openOptionsPage());
    bannerOpenSettingsBtn.addEventListener('click', () => chrome.runtime.openOptionsPage());
    refreshSummaryBtn.addEventListener('click', () => handleRefreshSummary(true));
    emptySummarizeBtn.addEventListener('click', () => handleRefreshSummary(true));

    // Register listeners before starting asynchronous analysis.

    // Listen for storage changes to auto-update live
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local') {
        loadActiveSummary();
      }
    });

    // Listen for tab switches and tab navigation updates
    if (chrome.tabs && chrome.tabs.onActivated) {
      chrome.tabs.onActivated.addListener(async () => {
        await updateActiveTab();
      });
    }

    if (chrome.tabs && chrome.tabs.onUpdated) {
      chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
        if (tab.active && (changeInfo.status === 'complete' || changeInfo.url)) {
          await updateActiveTab();
        }
      });
    }
    await updateActiveTab();
  }

  async function updateActiveTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab) {
        currentTab = tab;
        if (currentTab.url) {
          try {
            const u = new URL(currentTab.url);
            pageHost.textContent = u.hostname || currentTab.title;
          } catch (e) {
            pageHost.textContent = currentTab.title || 'Legal Document';
          }
        }
      }
    } catch (e) {}

    await loadActiveSummary();
  }

  /**
   * Loads ONLY the active current tab's summary from local storage (NO stale cross-tab cache)
   */
  async function loadActiveSummary() {
    if (!currentTab || !currentTab.url) {
      showEmptyState();
      return;
    }

    const tabAtLoad = currentTab;
    const currentTabCacheKey = TCAnalysis.cacheKey(currentTab.url);
    const storage = await chrome.storage.local.get([
      currentTabCacheKey,
      TCAnalysis.stateKey(currentTab.id),
      ...TCProviders.keys
    ]);

    if (!TCProviders.ready(storage)) {
      showEmptyState();
      emptyState.classList.add('hidden');
      noKeyBanner.classList.add('hidden');
      TCUI.setup(document.getElementById('setup-state'));
      return;
    }
    document.getElementById('setup-state').classList.add('hidden');
    noKeyBanner.classList.add('hidden');

    if (currentTab?.id !== tabAtLoad.id || currentTab.url !== tabAtLoad.url) return;
    const record = storage[currentTabCacheKey];
    const storedState = storage[TCAnalysis.stateKey(currentTab.id)];
    const state=storedState?.analysisVersion===3?storedState:null;
    if(state?.state==='analyzing'&&state.mode==='full'&&state.url===currentTab.url&&record?.summary&&!record.pendingAI){currentSummaryData=record;renderFullSummary({...record,fullReviewRunning:true});return;}
    if(record?.pendingAI && state?.state==='analyzing' && state.mode==='quick' && state.url===currentTab.url){currentSummaryData=record;renderFullSummary(record);return;}
    if (state?.state === 'analyzing' && state.url === currentTab.url && Date.now() - state.updatedAt < 240000) {
      showAnalyzingState(storage);
      if (state.text) document.getElementById('analyzing-provider-text').textContent = state.text;
    } else if (state?.state === 'error' && state.url === currentTab.url) {
      showEmptyState();
      emptyState.querySelector('p').textContent = state.error;
    } else if (TCAnalysis.isFresh(record) && record.providerRevision === storage.providerRevision) {
      currentSummaryData = record;
      renderFullSummary(record);
    } else {
      await handleRefreshSummary(false);
    }
  }

  function showAnalyzingState(settings = {}) {
    currentSummaryData = null;
    overallRiskBadge.textContent = '';
    emptyState.classList.add('hidden');
    contentStream.classList.add('hidden');
    analyzingState.classList.remove('hidden');

    const providerText = document.getElementById('analyzing-provider-text');
    if (providerText) {
      providerText.textContent = 'Finding and reading legal documents...';
    }
  }

  /**
   * Renders the complete structured summary
   */
  function renderFullSummary(record) {
    analyzingState.classList.add('hidden');emptyState.classList.add('hidden');contentStream.classList.remove('hidden');
    TCUI.render(document.getElementById('decision-card'),record,{retry:()=>handleRefreshSummary(true),full:()=>handleRefreshSummary(true,'full')});
  }

  /**
   * Refresh / Re-summarize Active Tab
   */
  async function handleRefreshSummary(force = true,mode='quick') {
    if (!currentTab?.id) return;
    const tab = { ...currentTab };
    const identity = `${tab.id}:${tab.url}:${mode}`;
    if (pendingUrls.has(identity)) return;
    pendingUrls.add(identity);
    if(mode==='full'&&currentSummaryData)renderFullSummary({...currentSummaryData,fullReviewRunning:true});else showAnalyzingState();
    try {
      const record = await TCAnalysis.request(tab, force === true,mode);
      if (currentTab?.id === tab.id && currentTab.url === tab.url && record.url === tab.url) {
        currentSummaryData = record;
        renderFullSummary(record);
      }
    } catch (err) {
      if (currentTab?.id === tab.id && currentTab.url === tab.url) {
        showEmptyState();
        emptyState.querySelector('p').textContent = err.message;
      }
    } finally { pendingUrls.delete(identity); }
  }

  /**
   * Copy Summary to Clipboard
   */
  async function handleCopySummary() {
    if (!currentSummaryData || !currentSummaryData.summary) {
      showToast('No summary content to copy.');
      return;
    }

    const s = currentSummaryData.summary;
    const textLines = [
      `=== T&C Clarity Summary: ${currentSummaryData.title || pageHost.textContent} ===`,
      `URL: ${currentSummaryData.url}`,
      ...(currentSummaryData.sources || []).map(source => `Source: ${source.url}`),
      ...(currentSummaryData.warnings || []).map(warning => `Incomplete coverage: ${warning}`),
      s.isLocalEngine ? 'Method: local keyword scan; risk not assessed.' : 'Method: AI analysis.',
      `Review scope: ${currentSummaryData.mode==='full'?'Full review':'Selected clauses only'}`,
      `Overall Risk: ${(s.overallRisk || 'unknown').toUpperCase()}`,
      `Assessment explanation: ${s.assessmentReason || 'Based on the supplied clauses.'}`,
      `Engine: ${s.providerLabel || 'Keyword scan'}`,
      `Date: ${new Date(currentSummaryData.timestamp).toLocaleString()}`,
      ``,
      `EXECUTIVE SUMMARY:`,
      s.oneLineSummary,
      ``,
      `WATCH OUT POINTS:`,
      ...(s.watchOutPoints || []).map(p => `- [${(p.severity || 'MED').toUpperCase()}] ${p.title}: ${p.detail}`),
      ``,
      `KEY CONSIDERATIONS:`,
      ...(s.considerPoints || []).map(p => `- ${p.title}: ${p.detail}`),
      ``,
      `CATEGORY BREAKDOWN:`,
      `• Data Collection: ${s.categories?.dataCollection}`,
      `• Data Sharing: ${s.categories?.dataSharing}`,
      `• User Rights: ${s.categories?.userRights}`,
      `• Liability: ${s.categories?.liability}`,
      `• Cancellation & Refunds: ${s.categories?.cancellationRefunds}`,
      `• Dispute Resolution: ${s.categories?.disputeResolution}`,
      `• Changes to Terms: ${s.categories?.changesToTerms}`
    ];

    try {
      await navigator.clipboard.writeText(textLines.join('\n'));
      showToast('Summary copied to clipboard!');
    } catch (e) {
      showToast('Could not copy text.');
    }
  }

  /**
   * Export Summary as Text File
   */
  function handleExportText() {
    if (!currentSummaryData || !currentSummaryData.summary) {
      showToast('No summary content to export.');
      return;
    }

    const s = currentSummaryData.summary;
    const textLines = [
      `==================================================`,
      `T&C CLARITY - TERMS & PRIVACY ANALYSIS REPORT`,
      `==================================================`,
      `Document: ${currentSummaryData.title || 'Legal Document'}`,
      `URL: ${currentSummaryData.url}`,
      ...(currentSummaryData.sources || []).map(source => `Source: ${source.url}`),
      ...(currentSummaryData.warnings || []).map(warning => `Incomplete coverage: ${warning}`),
      s.isLocalEngine ? 'Method: local keyword scan; risk not assessed.' : 'Method: AI analysis.',
      `Date Analyzed: ${new Date(currentSummaryData.timestamp).toLocaleString()}`,
      `Review scope: ${currentSummaryData.mode==='full'?'Full review':'Selected clauses only'}`,
      `Overall Risk: ${(s.overallRisk || 'unknown').toUpperCase()}`,
      `Assessment explanation: ${s.assessmentReason || 'Based on the supplied clauses.'}`,
      `Engine: ${s.providerLabel || 'Keyword scan'}`,
      `--------------------------------------------------`,
      ``,
      `[EXECUTIVE SUMMARY]`,
      s.oneLineSummary,
      ``,
      `[WATCH OUT POINTS]`,
      ...(s.watchOutPoints || []).map(p => `* [${(p.severity || 'MED').toUpperCase()}] ${p.title}\n  ${p.detail}\n`),
      ``,
      `[POINTS TO CONSIDER]`,
      ...(s.considerPoints || []).map(p => `* ${p.title}\n  ${p.detail}\n`),
      ``,
      `[CATEGORY DEEP-DIVE]`,
      `1. Data Collection & Privacy:`,
      `   ${s.categories?.dataCollection}`,
      ``,
      `2. Data Sharing & Third Parties:`,
      `   ${s.categories?.dataSharing}`,
      ``,
      `3. User Rights & Data Controls:`,
      `   ${s.categories?.userRights}`,
      ``,
      `4. Liability & Disclaimers:`,
      `   ${s.categories?.liability}`,
      ``,
      `5. Cancellation & Refunds:`,
      `   ${s.categories?.cancellationRefunds}`,
      ``,
      `6. Dispute Resolution & Arbitration:`,
      `   ${s.categories?.disputeResolution}`,
      ``,
      `7. Changes to Terms & Notice:`,
      `   ${s.categories?.changesToTerms}`
    ];

    const blob = new Blob([textLines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tc_summary_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);

    showToast('Export report downloaded!');
  }

  function showEmptyState() {
    currentSummaryData = null;
    overallRiskBadge.textContent = '';
    analyzingState.classList.add('hidden');
    contentStream.classList.add('hidden');
    emptyState.classList.remove('hidden');
  }

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.remove('hidden');
    setTimeout(() => {
      toast.classList.add('hidden');
    }, 3000);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, match => {
      const escapeMap = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
      return escapeMap[match];
    });
  }
});
