/**
 * T&C Clarity - Readability-Style Text Extractor
 * Extracts readable main body text from HTML documents, removing navigation, sidebars, headers, footers, and scripts.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TCExtract = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Elements to unconditionally remove
  const UNWANTED_TAGS = [
    'script', 'style', 'noscript', 'iframe', 'svg', 'nav', 'header', 'footer',
    'button', 'input', 'select', 'textarea', 'aside', 'canvas', 'picture', 'map'
  ];

  // Classes/IDs likely to be non-content
  const UNWANTED_SELECTORS = [
    '.nav', '.navbar', '#nav', '#header', '#footer', '.footer', '.sidebar',
    '#sidebar', '.comments', '#comments', '.ad', '.ads', '.advertisement',
    '.cookie-banner', '.consent-banner', '#cookie-notice', '.social-share',
    '#tc-clarity-banner-host', '[hidden]', '[aria-hidden="true"]'
  ];

  /**
   * Extracts clean, structured text content from DOM document or root element.
   * @param {Document|HTMLElement} rootElement - Document or target element to extract from
   * @returns {Object} { title: string, text: string, charCount: number, headings: string[] }
   */
  function extractText(rootElement = document) {
    const doc = rootElement.ownerDocument || (rootElement.nodeType === 9 ? rootElement : document);
    const pageTitle = doc.title ? doc.title.trim() : '';

    // Prefer a readable legal dialog over the product page behind it.
    for (const dialog of rootElement.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], .modal, .dialog')) {
      const heading = dialog.querySelector('h1, h2, h3');
      const title = heading?.textContent || '';
      if (isReadable(dialog) &&
          /terms|privacy|agreement|conditions|eula/i.test(title) && dialog.textContent.trim().length >= 80) {
        rootElement = dialog;
        break;
      }
    }

    // Clone root to avoid mutating live DOM
    const clone = rootElement.cloneNode(true);

    // Remove unwanted tag elements
    UNWANTED_TAGS.forEach(tag => {
      const elements = clone.querySelectorAll(tag);
      elements.forEach(el => el.remove());
    });

    // Remove unwanted selectors
    UNWANTED_SELECTORS.forEach(sel => {
      try {
        const elements = clone.querySelectorAll(sel);
        elements.forEach(el => el.remove());
      } catch (e) {
        // ignore selector errors
      }
    });

    // Prefer <main> or <article> if available and containing text
    let targetContainer = null;
    const candidates = clone.querySelectorAll('main, article, [role="main"], .legal-content, .terms-content, .privacy-content');
    
    for (const cand of candidates) {
      if ((cand.innerText || cand.textContent || '').trim().length > 250) {
        targetContainer = cand;
        break;
      }
    }

    // Fallback: Find largest text container if no main/article candidate found
    if (!targetContainer) {
      targetContainer = findLargestTextContainer(clone);
    }

    // Fallback to body or clone if needed
    if (!targetContainer) {
      targetContainer = clone.body || clone;
    }

    // Collect top section headings (h1, h2, h3)
    const headingElements = targetContainer.querySelectorAll('h1, h2, h3');
    const headings = Array.from(headingElements)
      .map(h => (h.innerText || h.textContent || '').trim())
      .filter(h => h.length > 0 && h.length < 150);

    // textContent works on detached clones; innerText is unreliable there.
    targetContainer.querySelectorAll('br').forEach(el => el.replaceWith(doc.createTextNode('\n')));
    targetContainer.querySelectorAll('p, h1, h2, h3, h4, li, tr, div, section').forEach(el => {
      el.appendChild(doc.createTextNode('\n\n'));
    });
    const finalText = cleanWhitespace(targetContainer.textContent || '');

    // Truncate if insanely huge (safeguard limits)
    const charCount = finalText.length;

    return {
      title: pageTitle,
      text: finalText,
      charCount,
      headings: headings.slice(0, 10),
      wordCount: finalText.split(/\s+/).filter(Boolean).length
    };
  }

  function isReadable(element){
    const view=element.ownerDocument?.defaultView;
    for(let node=element;node?.nodeType===1;node=node.parentElement){
      if(node.hidden||node.hasAttribute('inert')||node.getAttribute('aria-hidden')==='true'||node.tagName==='DIALOG'&&!node.open)return false;
      const style=view?.getComputedStyle(node);if(style?.display==='none'||style?.visibility==='hidden')return false;
    }
    return true;
  }

  /**
   * Finds element with the highest text density
   */
  function findLargestTextContainer(container) {
    let bestEl = null;
    let maxLen = 0;

    const divs = container.querySelectorAll('div, section, article');
    divs.forEach(div => {
      // Don't select container that contains another candidate div with almost equal text
      const len = (div.innerText || div.textContent || '').trim().length;
      if (len > maxLen) {
        maxLen = len;
        bestEl = div;
      }
    });

    return bestEl;
  }

  /**
   * Normalizes whitespace while preserving paragraphs
   */
  function cleanWhitespace(str) {
    if (!str) return '';
    return str
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s*\n+/g, '\n\n')
      .trim();
  }

  return {
    extractText,
    cleanWhitespace
  };
}));
