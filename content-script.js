/**
 * T&C Clarity - Content Script
 * Executes detection logic on page load and SPA navigation, injects floating consent warning card on checkboxes/modals, and extracts text on demand.
 */

(function () {
  'use strict';

  if (window.__tcClarityInstalled) return;
  window.__tcClarityInstalled = true;
  let lastEvaluatedUrl = '';
  let debounceTimer = null;
  let floatingHostEl = null;
  let warmedUrl='';
  const rememberedPrompts=new Set();
  function remembered(key){if(rememberedPrompts.has(key))return true;try{return !!sessionStorage.getItem(key);}catch(_){return false;}}
  function remember(key){rememberedPrompts.add(key);try{sessionStorage.setItem(key,'1');}catch(_){}}

  /**
   * Bulletproof check for valid Extension Context.
   * Property access on chrome.runtime.id throws when invalidated, so it MUST be inside a try-catch block.
   */
  function isContextValid() {
    try {
      return Boolean(typeof chrome !== 'undefined' && chrome && chrome.runtime && chrome.runtime.id);
    } catch (e) {
      return false;
    }
  }

  /**
   * Safely sends a message to extension background service worker
   */
  function safeSendMessage(msg) {
    if (!isContextValid()) return;
    try {
      chrome.runtime.sendMessage(msg, () => {
        if (chrome.runtime && chrome.runtime.lastError) {
          // ignore lastError
        }
      });
    } catch (e) {
      // Ignore extension context invalidation gracefully
    }
  }

  /**
   * Evaluates current page for T&C indicators and consent checkboxes
   */
  function evaluatePage() {
    if (!isContextValid()) return;

    try {
      const currentUrl = location.href;
      const isUrlChanged = currentUrl !== lastEvaluatedUrl;
      lastEvaluatedUrl = currentUrl;

      if (!window.TCDetect) {
        console.warn('[T&C Clarity] TCDetect module not loaded.');
        return;
      }

      const page = window.TCDetect.inspect(document, currentUrl);
      const result = page.detection;
      const prompt=window.TCDetect.promptContext(document,page);
      if(prompt.reason==='legal'&&warmedUrl!==currentUrl){warmedUrl=currentUrl;safeSendMessage({action:'PREWARM_MODEL'});}
      // Discovery stays available through the toolbar without interrupting browsing.
      const isDetected=result.isTC||page.links.length>0||prompt.reason==='consent';
      safeSendMessage({action:isDetected?'TC_DETECTED':'TC_NOT_DETECTED',details:{...result,url:currentUrl,links:page.links}});
      if(isUrlChanged&&floatingHostEl){floatingHostEl.remove();floatingHostEl=null;}
      if(prompt.show){
        renderFloatingBanner({title:prompt.reason==='consent'?'Understand Before Accepting':'Read This Site’s Legal Terms',sub:prompt.reason==='consent'?'An agreement is ready to accept':'Legal document detected',promptKey:prompt.key});
      }else if(floatingHostEl){floatingHostEl.remove();floatingHostEl=null;}
    } catch (err) {
      // Ignore context invalidation gracefully when extension reloads
    }
  }

  /**
   * Renders Shadow DOM Top Floating Card prompting user to analyze T&C
   */
  function renderFloatingBanner(info = {}) {
    if (!isContextValid()) return;

    try {
      if (remembered('tc_clarity_dismissed:' + location.href)) return;
      if(info.promptKey&&remembered(info.promptKey))return;
      if (document.getElementById('tc-clarity-banner-host')) return;

      const titleText = info.title || 'Analyze Terms Before Accepting';
      const subText = info.sub || 'T&C Clarity detected legal terms on this page';

      floatingHostEl = document.createElement('div');
      floatingHostEl.id = 'tc-clarity-banner-host';
      floatingHostEl.style.cssText = 'position: fixed; top: 16px; right: 16px; z-index: 2147483647; pointer-events: auto;';

      const shadow = floatingHostEl.attachShadow({ mode: 'closed' });

      shadow.innerHTML = `
        <style>
          :host {
            all: initial;
          }
          .tc-banner {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            background: #ffffff;
            color: #0f172a;
            border: 2px solid #176652;
            border-radius: 14px;
            padding: 12px 16px;
            box-shadow: 0 0 0 3px rgba(23, 102, 82, 0.15), 0 12px 28px -4px rgba(23, 102, 82, 0.2), 0 6px 12px -4px rgba(0, 0, 0, 0.08);
            display: flex;
            align-items: center;
            gap: 14px;
            max-width: 440px;
            animation: slideDown 0.3s cubic-bezier(0.16, 1, 0.3, 1);
          }
          @keyframes slideDown {
            from { opacity: 0; transform: translateY(-20px) scale(0.95); }
            to { opacity: 1; transform: translateY(0) scale(1); }
          }
          .tc-banner.closing {
            animation: slideUp 0.2s ease-in forwards;
          }
          @keyframes slideUp {
            from { opacity: 1; transform: translateY(0) scale(1); }
            to { opacity: 0; transform: translateY(-20px) scale(0.95); }
          }
          .tc-icon-wrapper {
            width: 36px;
            height: 36px;
            border-radius: 50%;
            background: #eef6f0;
            color: #176652;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
          }
          .tc-icon-wrapper svg {
            width: 20px;
            height: 20px;
          }
          .tc-body {
            flex: 1;
            min-width: 0;
          }
          .tc-title {
            font-weight: 700;
            font-size: 13px;
            line-height: 1.3;
            color: #0f172a;
          }
          .tc-subtitle {
            font-size: 11px;
            color: #64748b;
            margin-top: 2px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .tc-actions {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-shrink: 0;
          }
          .tc-btn-analyze {
            background: #176652;
            color: #ffffff;
            border: none;
            padding: 7px 12px;
            border-radius: 6px;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 4px;
            transition: background 0.15s ease;
          }
          .tc-btn-analyze:hover {
            background: #104e3e;
          }
          .tc-btn-dismiss {
            background: transparent;
            border: none;
            color: #94a3b8;
            font-size: 16px;
            font-weight: bold;
            cursor: pointer;
            padding: 4px 6px;
            border-radius: 4px;
            line-height: 1;
          }
          .tc-btn-dismiss:hover {
            color: #0f172a;
            background: #f1f5f9;
          }
        </style>
        <div class="tc-banner" id="banner">
          <div class="tc-icon-wrapper">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              <path d="m9 12 2 2 4-4"/>
            </svg>
          </div>
          <div class="tc-body">
            <div class="tc-title">${titleText}</div>
            <div class="tc-subtitle">${subText}</div>
          </div>
          <div class="tc-actions">
            <button class="tc-btn-analyze" id="btn-analyze">Read terms</button>
            <button class="tc-btn-dismiss" id="btn-dismiss" title="Dismiss">✕</button>
          </div>
        </div>
      `;

      if (document.body) {
        document.body.appendChild(floatingHostEl);
        if(info.promptKey)remember(info.promptKey);

        const banner = shadow.getElementById('banner');
        const analyzeBtn = shadow.getElementById('btn-analyze');
        const dismissBtn = shadow.getElementById('btn-dismiss');

        analyzeBtn.addEventListener('click', () => {
          analyzeBtn.textContent = 'Reading...';
          analyzeBtn.disabled = true;
          chrome.runtime.sendMessage({ action: 'OPEN_SIDE_PANEL_AND_ANALYZE' }, response => {
            if (chrome.runtime.lastError || !response?.opened) {
              shadow.querySelector('.tc-subtitle').textContent = 'Click the extension icon to view analysis or finish AI setup.';
            } else {
              dismissBanner();
              return;
            }
            analyzeBtn.textContent = 'Open extension';
            analyzeBtn.disabled = false;
          });
        });

        dismissBtn.addEventListener('click', dismissBanner);

        function dismissBanner() {
          try {
            remember('tc_clarity_dismissed:' + location.href);
          } catch (e) {}
          if (banner) banner.classList.add('closing');
          setTimeout(() => {
            if (floatingHostEl && floatingHostEl.parentNode) {
              floatingHostEl.parentNode.removeChild(floatingHostEl);
            }
          }, 200);
        }
      }
    } catch (err) {
      // Ignore errors when rendering floating banner
    }
  }

  /**
   * Debounced execution for SPA navigation and DOM mutation support
   */
  function scheduleEvaluation() {
    if (!isContextValid()) return;
    try {
      if (debounceTimer) return;
      debounceTimer = setTimeout(() => {
        debounceTimer=null;
        if (isContextValid()) {
          evaluatePage();
        }
      }, 500);
    } catch (e) {}
  }

  // Initial execution when idle
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    scheduleEvaluation();
  } else {
    window.addEventListener('DOMContentLoaded', scheduleEvaluation);
  }

  // Observe URL and DOM changes for dynamically loaded modals / forms
  let lastHref = location.href;
  const observer = new MutationObserver((mutations) => {
    if (!isContextValid()) {
      try { observer.disconnect(); } catch (e) {}
      return;
    }
    try {
      if (location.href !== lastHref) {
        lastHref = location.href;
        scheduleEvaluation();
      } else {
        for (const mutation of mutations) {
          if(mutation.target?.closest?.('#tc-clarity-banner-host'))continue;
          if(mutation.type==='attributes'&&['class','style'].includes(mutation.attributeName)&&!mutation.target.matches('dialog,[role="dialog"],form,main,article,label,[role="checkbox"]')&&!mutation.target.querySelector('h1,h2,dialog,[role="dialog"],input[type="checkbox"],form'))continue;
          if (mutation.type !== 'childList' || mutation.addedNodes.length > 0 || mutation.removedNodes.length > 0) {
            scheduleEvaluation();
            break;
          }
        }
      }
    } catch (e) {
      try { observer.disconnect(); } catch (err) {}
    }
  });

  if (document.body) {
    try {
      observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['href','aria-hidden','hidden','class','style','checked','disabled','aria-checked','aria-disabled','open','role','aria-modal'] });
    } catch (e) {}
  }

  // pushState/replaceState do not emit popstate; detect URL-only SPA changes.
  const routeTimer = setInterval(() => {
    if (!isContextValid()) { clearInterval(routeTimer); return; }
    if (location.href !== lastHref) { lastHref = location.href; scheduleEvaluation(); }
  }, 1000);

  window.addEventListener('scroll',scheduleEvaluation,{passive:true});
  document.addEventListener('change',scheduleEvaluation,true);
  window.addEventListener('popstate', scheduleEvaluation);
  window.addEventListener('hashchange', scheduleEvaluation);

  /**
   * Listen for extraction requests from extension popup or side panel
   */
  try {
    if (isContextValid() && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (!isContextValid()) return false;

        if(message.action==='READER_OPENED'){remember('tc_clarity_dismissed:'+location.href);if(floatingHostEl){floatingHostEl.remove();floatingHostEl=null;}sendResponse({success:true});return false;}
        if (message.action === 'INSPECT_LEGAL_PAGE') {
          try {
            sendResponse({ success: true, data: {
              ...window.TCDetect.inspect(document, location.href),
              ...window.TCExtract.extractText(document)
            } });
          } catch (err) { sendResponse({ success: false, error: err.message }); }
          return false;
        }

        if (message.action === 'EXTRACT_TEXT') {
          try {
            if (!window.TCExtract) {
              sendResponse({ success: false, error: 'TCExtract module missing' });
              return;
            }

            const extracted = window.TCExtract.extractText(document);
            sendResponse({
              success: true,
              data: {
                url: location.href,
                title: extracted.title || document.title,
                text: extracted.text,
                charCount: extracted.charCount,
                wordCount: extracted.wordCount,
                headings: extracted.headings
              }
            });
          } catch (err) {
            sendResponse({ success: false, error: err.message });
          }
          return false;
        }

        if (message.action === 'RUN_DETECTION') {
          evaluatePage();
          sendResponse({ success: true, url: location.href });
          return false;
        }
      });
    }
  } catch (e) {}
})();
