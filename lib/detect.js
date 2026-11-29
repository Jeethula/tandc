/**
 * T&C Clarity - Detection Heuristics Module
 * Evaluates whether a web page is a Terms of Service, Privacy Policy, or EULA document.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TCDetect = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // URL keyword patterns
  const URL_PATTERNS = [
    /(?:^|[\/_-])terms(?:$|[\/_-])/i,
    /tos\b/i,
    /terms-of-service/i,
    /terms-and-conditions/i,
    /terms_of_service/i,
    /terms_and_conditions/i,
    /privacy/i,
    /privacy-policy/i,
    /privacy_policy/i,
    /eula/i,
    /legal\b/i,
    /user-agreement/i,
    /agreement\b/i,
    /terms-of-use/i,
    /(?:^|[\/_-])conditions(?:$|[\/_-])/i
  ];

  // Title / Heading keywords
  const TITLE_KEYWORDS = [
    'terms of service',
    'terms & conditions',
    'terms and conditions',
    'privacy policy',
    'privacy notice',
    'privacy statement',
    'data protection notice',
    'user agreement',
    'end user license agreement',
    'eula',
    'terms of use',
    'legal notice',
    'conditions of use',
    'terms of sale',
    'cookie policy',
    'data policy'
  ];

  // Legal agreement phrases with weight points
  const LEGAL_PHRASES = [
    { phrase: 'you agree to', weight: 2 },
    { phrase: 'by using this service', weight: 2.5 },
    { phrase: 'by accessing', weight: 2 },
    { phrase: 'arbitration', weight: 3 },
    { phrase: 'binding arbitration', weight: 3 },
    { phrase: 'governing law', weight: 3 },
    { phrase: 'limitation of liability', weight: 3 },
    { phrase: 'disclaimer of warranties', weight: 3 },
    { phrase: 'we collect', weight: 2 },
    { phrase: 'personal information', weight: 2 },
    { phrase: 'personal data', weight: 2 },
    { phrase: 'right to terminate', weight: 2.5 },
    { phrase: 'at our sole discretion', weight: 2.5 },
    { phrase: 'indemnify', weight: 3 },
    { phrase: 'indemnification', weight: 3 },
    { phrase: 'intellectual property', weight: 2 },
    { phrase: 'changes to these terms', weight: 2.5 },
    { phrase: 'reserve the right to modify', weight: 2.5 },
    { phrase: 'class action waiver', weight: 3 },
    { phrase: 'privacy policy', weight: 2 },
    { phrase: 'terms of service', weight: 2 }
  ];

  /**
   * Detects if the current document is a T&C / Privacy Policy page.
   * @param {Object} options
   * @param {string} options.url - Page URL
   * @param {string} options.title - Document title
   * @param {Array<string>} options.headings - Top-level heading strings (h1, h2)
   * @param {string} options.bodyText - Plain text sample of the body
   * @returns {Object} { isTC: boolean, score: number, confidence: string, signals: string[] }
   */
  function detect({ url = '', title = '', headings = [], bodyText = '' }) {
    let score = 0;
    const signals = [];

    // 1. URL Analysis
    try {
      const parsedUrl = new URL(url);
      const urlPathQuery = (parsedUrl.pathname + parsedUrl.hash).toLowerCase();
      
      for (const pattern of URL_PATTERNS) {
        if (pattern.test(urlPathQuery)) {
          score += 4;
          signals.push(`URL keyword match: "${pattern.source}"`);
          break;
        }
      }
    } catch (e) {
      // invalid URL string fallback
      if (URL_PATTERNS.some(p => p.test(url.toLowerCase()))) {
        score += 4;
        signals.push('URL keyword match');
      }
    }

    // 2. Title Analysis
    const lowerTitle = title.toLowerCase();
    for (const kw of TITLE_KEYWORDS) {
      if (lowerTitle.includes(kw)) {
        score += 5;
        signals.push(`Title match: "${kw}"`);
        break;
      }
    }

    // 3. Headings Analysis (H1 / H2)
    let headingMatchFound = false;
    for (const h of headings) {
      const lowerH = h.toLowerCase().trim();
      for (const kw of TITLE_KEYWORDS) {
        if (lowerH.includes(kw)) {
          score += 4;
          signals.push(`Heading match ("${h}")`);
          headingMatchFound = true;
          break;
        }
      }
      if (headingMatchFound) break;
    }

    // 4. Body Phrase Keyword Density
    const lowerBody = bodyText.slice(0, 50000).toLowerCase();
    let phraseScore = 0;
    let matchedPhrasesCount = 0;

    for (const item of LEGAL_PHRASES) {
      if (lowerBody.includes(item.phrase)) {
        phraseScore += item.weight;
        matchedPhrasesCount++;
      }
    }

    if (phraseScore > 0) {
      score += Math.min(phraseScore, 10); // cap phrase score contribution to 10
      signals.push(`${matchedPhrasesCount} legal phrase matches (phrase score: ${phraseScore})`);
    }

    // Threshold calculation
    // A page is detected if score >= 8 or strong Title+URL match
    const isTC = score >= 8 && bodyText.trim().length >= 250 &&
      (signals.some(s => s.startsWith('Title') || s.startsWith('Heading') || s.startsWith('URL')) || matchedPhrasesCount >= 5);
    let confidence = 'none';
    if (score >= 12) confidence = 'high';
    else if (score >= 8) confidence = 'medium';
    else if (score >= 4) confidence = 'low';

    return {
      isTC,
      score,
      confidence,
      signals,
      details: {
        urlMatch: signals.some(s => s.startsWith('URL')),
        titleMatch: signals.some(s => s.startsWith('Title')),
        headingMatch: signals.some(s => s.startsWith('Heading')),
        phraseScore
      }
    };
  }

  /**
   * Scans document or modal containers for T&C agreement checkboxes or consent inputs.
   * @param {Document|HTMLElement} rootElement
   * @returns {Object|null} { found: boolean, text: string, element: HTMLElement }
   */
  function isVisible(element) {
    if (!element) return false;
    const view=element.ownerDocument?.defaultView;
    for(let node=element;node?.nodeType===1;node=node.parentElement){
      if(node.hidden||node.hasAttribute('inert')||node.getAttribute('aria-hidden')==='true'||(node.tagName==='DIALOG'&&!node.open))return false;
      const style=view?.getComputedStyle(node);
      if(style?.display==='none'||style?.visibility==='hidden'||style?.visibility==='collapse')return false;
    }
    return true;
  }
  const textOf=element=>(element?.innerText||element?.textContent||'').replace(/\s+/g,' ').trim();
  const legalText=text=>/\bt\s*&\s*c\b|\bterms\b|privacy\s*(?:policy|notice|statement)|data protection notice|user agreement|\beula\b|license agreement|conditions of (?:use|sale)/i.test(text);
  const acceptanceText=text=>/\b(?:agree|accept|consent|acknowledge|bound by)\b|have read|i understand/i.test(text);
  function inView(element){
    const rect=element.getBoundingClientRect?.();
    const view=element.ownerDocument?.defaultView;
    // A zero-size rectangle can also be a CSS-styled input or a DOM-only test.
    return !rect||(!rect.width&&!rect.height)||!view||rect.bottom>=0&&rect.top<=view.innerHeight&&rect.right>=0&&rect.left<=view.innerWidth;
  }
  function detectConsentCheckbox(rootElement = document) {
    for(const input of rootElement.querySelectorAll('input[type="checkbox"], input[type="radio"], [role="checkbox"]')){
      if(input.disabled||input.checked||input.getAttribute('aria-disabled')==='true'||input.getAttribute('aria-checked')==='true')continue;
      if(input.closest('[hidden], [aria-hidden="true"], [inert]'))continue;
      const labels=[...(input.labels||[])];
      const doc=input.ownerDocument;
      for(const name of ['aria-labelledby','aria-describedby'])for(const id of (input.getAttribute(name)||'').split(/\s+/)){const ref=doc.getElementById(id);if(ref&&!labels.includes(ref))labels.push(ref);}
      const wrapper=input.closest('label');if(wrapper&&!labels.includes(wrapper))labels.push(wrapper);
      let context=labels.find(isVisible);
      let text=labels.filter(isVisible).map(textOf).join(' ');
      text+=' '+(input.getAttribute('aria-label')||'')+' '+(input.title||'');
      // Never scan a whole form: a newsletter checkbox is not legal consent
      // merely because unrelated policy links occur elsewhere in the form.
      const isAcceptance=value=>acceptanceText(value)||legalText(value)&&!/newsletter|subscribe|marketing|promotional|updates/i.test(value)&&value.trim().length<250;
      if(!legalText(text)||!isAcceptance(text)){
        let parent=input.parentElement;
        for(let depth=0;parent&&depth<2;depth++,parent=parent.parentElement){
          if(parent.matches('body,form,footer,nav,header'))break;
          const nearby=textOf(parent);
          if(nearby.length>600)break;
          if(legalText(nearby)&&isAcceptance(nearby)){text=nearby;context=parent;break;}
        }
      }
      context=context||input;
      if(!legalText(text)||!isAcceptance(text)||!isVisible(context)||!inView(context))continue;
      return {found:true,labelText:text.trim().slice(0,300),element:input,context};
    }
    return null;
  }
  function detectAgreement(rootElement=document){
    const checkbox=detectConsentCheckbox(rootElement);if(checkbox)return checkbox;
    for(const scope of rootElement.querySelectorAll('form, dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], .modal, .dialog')){
      if(!isVisible(scope))continue;
      const action=[...scope.querySelectorAll('button, input[type="submit"], [role="button"]')].find(button=>!button.disabled&&button.getAttribute('aria-disabled')!=='true'&&isVisible(button)&&inView(button)&&(/create|register|sign.?up|sign.?in|agree|accept|checkout|continue|pay|place.*order|submit|join|finish/i.test(textOf(button)||button.value||button.getAttribute('aria-label')||'')||scope.tagName==='FORM'&&button.type==='submit'&&!/search|cancel|close|back|subscribe/i.test(textOf(button)||button.value||'')));
      if(!action)continue;
      const notices=[...scope.querySelectorAll('p,small,label, [class*="terms"], [class*="consent"]')];
      const notice=notices.find(element=>{
        const text=textOf(element);
        return text.length<600&&isVisible(element)&&legalText(text)&&/by (?:continuing|creating|signing|clicking|submitting|registering|placing|completing).{0,140}(?:agree|accept)|(?:agree|accept).{0,60}by (?:continuing|clicking)/i.test(text);
      });
      const heading=textOf(scope.querySelector('h1,h2,h3'));
      const acceptAction=[...scope.querySelectorAll('button,[role="button"]')].some(button=>!button.disabled&&isVisible(button)&&inView(button)&&/^(?:i )?(?:agree|accept)\b/i.test(textOf(button)));
      if(notice||scope.matches('dialog,[role="dialog"],[role="alertdialog"],[aria-modal="true"],.modal,.dialog')&&legalText(heading)&&acceptAction){
        const context=notice||scope;return {found:true,labelText:textOf(context).slice(0,300),element:action,context};
      }
    }
    for(const anchor of rootElement.querySelectorAll('a[href]')){
      if(anchor.closest('footer,nav,header,aside')||!isVisible(anchor)||!legalText(textOf(anchor)))continue;
      let notice=anchor.parentElement;
      for(let depth=0;notice&&depth<3;depth++,notice=notice.parentElement){
        const text=textOf(notice);
        if(text.length>800||notice.matches('body,footer,nav,header'))break;
        if(!/by (?:continuing|creating|signing|clicking|submitting|registering|placing|completing).{0,140}(?:agree|accept)/i.test(text))continue;
        let scope=notice;
        for(let level=0;scope&&level<3;level++,scope=scope.parentElement){
          if(scope.matches('body,footer,nav,header')||textOf(scope).length>2500)break;
          const action=[...scope.querySelectorAll('button,input[type="submit"],[role="button"]')].find(button=>!button.disabled&&button.getAttribute('aria-disabled')!=='true'&&isVisible(button)&&inView(button)&&/sign.?up|sign.?in|create|register|join|continue|agree|accept|checkout|place.*order|pay|submit|finish/i.test(textOf(button)||button.value||button.getAttribute('aria-label')||''));
          if(action)return {found:true,labelText:text.slice(0,300),element:action,context:notice};
        }
      }
    }
    return null;
  }
  function hashText(value){let hash=0;for(const ch of value)hash=(Math.imul(hash,31)+ch.charCodeAt(0))|0;return String(hash>>>0);}
  function documentIdentity(url){
    try{
      const parsed=new URL(url);
      for(const name of [...parsed.searchParams.keys()])if(/^(utm_|gclid$|fbclid$)/i.test(name))parsed.searchParams.delete(name);
      // Reading another section is not a new agreement; hash-router documents are.
      if(!/^#!?\//.test(parsed.hash)&&!(/^\/(?:legal|policies)?\/?$/.test(parsed.pathname)&&/^#(?:privacy|terms|eula)/i.test(parsed.hash)))parsed.hash='';
      return parsed.href;
    }catch(_){return url;}
  }
  function isSearchPage(doc,url){
    let u;try{u=new URL(url);}catch(_){return false;}
    const host=u.hostname.toLowerCase();
    const engine=/^(?:www\.)?(?:google\.[a-z.]+|bing\.com|search\.brave\.com|duckduckgo\.com|search\.yahoo\.com|search\.yandex\.[a-z.]+|yandex\.[a-z.]+|ecosia\.org|startpage\.com)$/.test(host);
    const query=['q','query','search','text','p'].some(key=>u.searchParams.has(key));
    const results=!!doc.querySelector('[role="search"] input,form[action*="search"] input[name="q"],input[name="query"],.search-results,#search-results');
    const resultPath=/^\/(?:search|results)(?:\/|$)/i.test(u.pathname);
    return engine&&(resultPath||query&&u.pathname==='/')||query&&results&&(resultPath||/\bsearch(?: results)?\b/i.test(doc.title||''));
  }
  function legalDocument(doc,url){
    if(isSearchPage(doc,url))return {isDocument:false,reason:'search-results'};
    const article=/\b(?:how to|guide|tutorial|explained|explainer|news|review|template|sample|generator|what is|what are)\b/i;
    const normalize=value=>value.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_-]+/g,' ').toLowerCase().replace(/\s*&\s*/g,' and ').replace(/\s+/g,' ').trim();
    const specific=value=>value.length<=150&&!article.test(value)&&(TITLE_KEYWORDS.some(keyword=>normalize(value).includes(normalize(keyword)))||/^(?:t and c|privacy and cookies)$/i.test(normalize(value)));
    const generic=value=>/^(?:our |your )?(?:privacy|terms|legal|conditions)(?: policy| statement)?$/i.test(value.trim());
    let parsed;try{parsed=new URL(url);}catch(_){}
    const path=(parsed?.pathname||'')+(parsed?.hash||'');
    const urlMatch=/privacy|terms|polic(?:y|ies)|eula|agreement|conditions|legal/i.test(path);
    const roots=[...doc.querySelectorAll('dialog[open],[role="dialog"],[role="alertdialog"],[aria-modal="true"],.modal,.dialog,.privacy-content,.terms-content,.legal-content,main,[role="main"],article')].filter(isVisible);
    if(!roots.length&&doc.body)roots.push(doc.body);
    for(const root of roots){
      const headings=[...root.querySelectorAll('h1,h2,h3,[role="heading"]')].filter(el=>isVisible(el)&&!el.closest('footer,nav,aside'));
      const primary=headings.find(el=>el.matches('h1'))||headings[0];
      const heading=textOf(primary),title=doc.title||'';
      const modal=root.matches('dialog,[role="dialog"],[role="alertdialog"],[aria-modal="true"],.modal,.dialog');
      const headingMatch=specific(heading)||(urlMatch||modal)&&generic(heading);
      if(!specific(heading)&&!specific(title)&&/\/(?:settings|account|preferences|dashboard)(?:\/|$)/i.test(path))continue;
      const titleMatch=!modal&&(specific(title)||urlMatch&&generic(title));
      const pathOnly=!modal&&!heading&&/(?:^|\/)(?:privacy(?:[-_]policy|[-_]notice)?|terms(?:[-_]of[-_]service|[-_]and[-_]conditions)?|eula|user[-_]agreement)(?:\/|$)/i.test(parsed?.pathname||'')&&!article.test(title);
      if(!headingMatch&&!titleMatch&&!pathOnly)continue;
      if(article.test(heading)||article.test(title)&&!headingMatch)continue;
      if(root.querySelector('video,audio')&&!urlMatch)continue;
      const clone=root.cloneNode(true);
      clone.querySelectorAll('script,style,nav,header,footer,aside,button,input,select,textarea,[hidden],[inert],[aria-hidden="true"],dialog:not([open]),#tc-clarity-banner-host').forEach(el=>el.remove());
      clone.querySelectorAll('[style]').forEach(el=>{if(/display\s*:\s*none|visibility\s*:\s*hidden/i.test(el.getAttribute('style')||''))el.remove();});
      const body=textOf(clone),anchorChars=[...clone.querySelectorAll('a[href]')].reduce((sum,el)=>sum+textOf(el).length,0);
      const prose=body.length-anchorChars-heading.length;
      if(pathOnly&&!headingMatch&&!titleMatch&&(prose<180||[/data|information/i,/collect|share|retain|delet|liabil|you agree/i].filter(pattern=>pattern.test(body)).length<2))continue;
      const minimum=headingMatch&&urlMatch?48:90;
      if(prose<minimum||anchorChars>body.length*0.5)continue;
      const kind=/privacy|data protection/i.test(heading||title)?'privacy':/cookie/i.test(heading||title)?'cookies':'terms';
      return {isDocument:true,kind,heading,scope:root};
    }
    return {isDocument:false};
  }
  function promptContext(doc,page){
    if(isSearchPage(doc,page.url))return {show:false,reason:'search-results',key:''};
    const agreement=detectAgreement(doc);
    if(agreement){
      const links=[...agreement.context.querySelectorAll('a[href]')].map(a=>a.href).sort();
      return {show:true,reason:'consent',key:`tc_clarity_prompted:v2:consent:${hashText(agreement.labelText+links.join('|'))}`};
    }
    const policy=legalDocument(doc,page.url);
    return {show:policy.isDocument,reason:policy.isDocument?'legal':null,key:`tc_clarity_prompted:v2:legal:${hashText(documentIdentity(page.url)+'|'+(policy.kind||'')+'|'+(policy.heading||doc.title||'').toLowerCase().replace(/\s+/g,' ').trim())}`};
  }

  function linkKind(text) {
    const value = String(text || '').toLowerCase().replace(/[_/–-]+/g, ' ');
    if (/privacy|data policy|data protection/.test(value)) return 'privacy';
    if (/cookie/.test(value)) return 'cookies';
    if (/\bterms\b|conditions of (use|sale)|user agreement|\btos\b|\beula\b|license agreement/.test(value)) return 'terms';
    if (/\blegal\b/.test(value)) return 'legal';
    return null;
  }

  function discoverLinks(doc, pageUrl) {
    const found = new Map();
    for (const a of doc.querySelectorAll('a[href]')) {
      try {
        const raw = a.getAttribute('href').trim();
        if (!raw || /^(javascript:|mailto:|tel:|data:|blob:)/i.test(raw)) continue;
        const url = new URL(raw, doc.baseURI || pageUrl);
        if (!/^https?:$/.test(url.protocol) || url.username || url.password) continue;
        const label = (a.textContent || a.getAttribute('aria-label') || a.title || '').trim();
        const kind = linkKind(label) || linkKind(decodeURIComponent(url.pathname));
        if (!kind || url.href === pageUrl) continue;
        const consent = !!a.closest('label, form, [role="dialog"], dialog');
        const rank = (consent ? 10 : 0) + (kind === 'terms' ? 6 : kind === 'privacy' ? 4 : 1) +
          (url.origin === new URL(pageUrl).origin ? 2 : 0);
        const item = { url: url.href, title: label.slice(0, 150) || kind, kind, rank };
        if (!found.has(url.href) || found.get(url.href).rank < rank) found.set(url.href, item);
      } catch (_) { /* malformed links are not navigable */ }
    }
    return [...found.values()].sort((a, b) => b.rank - a.rank).slice(0, 20);
  }

  function inspect(doc, url) {
    const visibleText = doc.body ? (doc.body.innerText || doc.body.textContent || '') : '';
    const headings = [...doc.querySelectorAll('h1, h2')].map(h => h.innerText || h.textContent || '');
    const detection = detect({ url, title: doc.title || '', headings, bodyText: visibleText });
    const links = discoverLinks(doc, url);
    // A legal directory made mostly of links is not the agreement itself.
    const linkTextLength = [...doc.querySelectorAll('a[href]')].reduce((sum, a) => sum + (a.textContent || '').length, 0);
    if (links.length && detection.details.phraseScore < 5 && linkTextLength > visibleText.length * 0.45) detection.isTC = false;
    const policy=legalDocument(doc,url);
    detection.isTC=policy.isDocument;
    detection.excludedReason=isSearchPage(doc,url)?'search-results':null;
    if(detection.excludedReason)links.length=0;
    if(policy.isDocument){detection.isTC=true;detection.signals.push('Recognizable legal document with policy prose');}
    return { url, title: doc.title || '', detection, links };
  }

  return {
    detect,
    inspect,
    discoverLinks,
    linkKind,
    detectConsentCheckbox,
    detectAgreement,
    promptContext,
    legalDocument,
    isSearchPage,
    documentIdentity,
    isVisible,
    URL_PATTERNS,
    TITLE_KEYWORDS,
    LEGAL_PHRASES
  };
}));
