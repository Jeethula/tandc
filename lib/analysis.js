/* Shared identity for cache and per-tab job state. Include query and fragment:
 * sites commonly use both to choose a policy, region, or SPA document. */
(function (root) {
  const TCAnalysis = {
    cacheKey: url => `tc_v2_${encodeURIComponent(url)}`,
    stateKey: tabId => `tc_job_${tabId}`,
    isFresh: record => !!record?.summary && !record.pendingAI && record.analysisVersion === 4 && Date.now() - record.timestamp < 3600000,
    async request(tab, force = false, mode='quick') {
      const response = await chrome.runtime.sendMessage({ action: 'ANALYZE_TAB', tabId: tab.id, force, mode });
      if (!response?.success) throw new Error(response?.error || 'Analysis could not start.');
      return response.record;
    }
  };
  if (typeof module === 'object' && module.exports) module.exports = TCAnalysis;
  else root.TCAnalysis = TCAnalysis;
})(typeof self !== 'undefined' ? self : this);
