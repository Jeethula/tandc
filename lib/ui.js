/* Safe shared rendering for source provenance and actionable assessment states. */
(function(root){
  const button=(label,handler,secondary=false)=>{const b=document.createElement('button');b.type='button';b.className=`btn ${secondary?'btn-secondary':'btn-primary'}`;b.textContent=label;b.addEventListener('click',handler);return b;};
  const settings=()=>chrome.runtime.openOptionsPage();
  function setup(host){
    host.classList.remove('hidden');host.replaceChildren();host.className='setup-card';
    const eyebrow=document.createElement('span');eyebrow.className='eyebrow';eyebrow.textContent='A QUICK FIRST STEP';
    const title=document.createElement('h2');title.textContent='Choose your AI reader';
    const text=document.createElement('p');text.textContent='Run a model in your browser, connect Ollama, or connect Gemini, OpenRouter, or a compatible API. Test your choice once, then agreements are read automatically.';
    host.append(eyebrow,title,text,button('Set up my AI reader',settings));
  }
  function sources(host,record,retry){
    host.replaceChildren();host.className='provenance';
    const summary=record.summary;
    const method=document.createElement('p');method.className='method-label';method.textContent=summary.isLocalEngine?'Keyword scan only':(summary.providerLabel || 'AI assessment')+(summary.method==='verified-clause-classification'?' · clause-by-clause review':'');host.append(method);
    if(summary.overallRisk==='unknown'||summary.isLocalEngine){
      const block=document.createElement('div');block.className='assessment-help';
      const title=document.createElement('strong');title.textContent='Why this is not assessed';
      const reason=document.createElement('p');reason.textContent=summary.assessmentReason || 'A keyword scan cannot judge legal meaning, exceptions, or overall risk. Connect a working AI engine to get an assessment.';
      const actions=document.createElement('div');actions.className='cta-row';actions.append(button('Open AI settings',settings),button('Retry assessment',retry,true));block.append(title,reason,actions);host.append(block);
    }
    const sourceTitle=document.createElement('strong');sourceTitle.className='source-title';sourceTitle.textContent=`${(record.sources||[]).length} source document${record.sources?.length===1?'':'s'} read`;host.append(sourceTitle);
    for(const source of record.sources||[]){const row=document.createElement('a');row.textContent=source.title||source.url;row.href=source.url;row.target='_blank';row.rel='noopener noreferrer';row.title=source.url;host.append(row);}
    for(const warning of record.warnings||[]){const row=document.createElement('p');row.className='coverage-warning';row.textContent=`Incomplete coverage: ${warning}`;host.append(row);}
  }
  function topicName(point){
    if(/terminat|suspend|close.{0,15}account/i.test(point.detail||'')&&!/refund/i.test(point.detail||''))return 'Account';
    const key=String(point.category||'').toLowerCase().replace(/[^a-z]/g,'');
    const topics={cancellationrefunds:'Payments',cancellationandrefunds:'Payments',payments:'Payments',payment:'Payments',disputeresolution:'Disputes',disputes:'Disputes',datasharing:'Privacy',privacy:'Privacy',sharing:'Privacy',datacollection:'Data',data:'Data',userrights:'Your rights',rights:'Your rights',yourrights:'Your rights',liability:'Liability',changestoterms:'Changes',changes:'Changes',accountloss:'Account',account:'Account'};
    if(topics[key])return topics[key];
    const text=`${point.title||''} ${point.detail||''}`;
    return /refund|cancel|renew|payment/i.test(text)?'Payments':/arbitrat|dispute|court/i.test(text)?'Disputes':/liabil|warrant|indemnif/i.test(text)?'Liability':/shar|sell.*data/i.test(text)?'Privacy':/collect|personal (data|information)/i.test(text)?'Data':'Terms';
  }

  function shortPoint(point){
    const text=point.detail||'';
    if(/no refunds|refunds? (?:are |is )?not (?:offered|available)|non.refundable|do not (?:offer|provide) refunds/i.test(text))return 'Refunds are restricted';
    if(/arbitrat/i.test(text)&&!/(?:do|does|will) not require arbitration|no mandatory arbitration/i.test(text))return /opt.out|opt out|unless/i.test(text)?'Arbitration applies, with an opt-out':'Disputes may require arbitration';
    if(/(?:do|does|will) not (?:sell|share)|never (?:sell|share)/i.test(text))return 'Limits on selling or sharing data';
    if(/cancel.{0,35}any time/i.test(text))return 'You have a cancellation option';
    if(/auto.?renew|recurring/i.test(text))return 'Check recurring charges';
    if(/perpetual|irrevocable|royalty.free|sublicens/i.test(text))return 'Broad rights to use your content';
    if(/terminat|suspend/i.test(text))return 'Check when access can be ended';
    if(/liabilit|warrant|indemnif/i.test(text))return 'Protection may be limited if things go wrong';
    if(/you (?:own|retain ownership)|ownership (?:remains|stays) with you/i.test(text))return 'You keep ownership of your content';
    if(/right.{0,25}(delet|erasure)|request.{0,25}deletion/i.test(text))return 'A way to request data deletion';
    if(/opt.out|opt out/i.test(text))return 'An opt-out is available';
    if(/collect|personal (?:data|information)/i.test(text))return 'Check how personal data is used';
    return String(point.title||'Check this clause').replace(/: user protection|: noteworthy clause/i,'').slice(0,70);
  }
  function riskLabel(summary,pending){return pending?'Checking…':summary.isLocalEngine?'Needs review':({high:'High risk',medium:'Medium risk',low:'Low risk',unknown:'Needs review'})[summary.overallRisk]||'Needs review';}
  function render(host,record,{retry,full}={}){
    const summary=record.summary,pending=record.pendingAI,quick=record.mode!=='full';
    host.replaceChildren();host.className='decision-card';
    const hero=document.createElement('section');hero.className='decision-hero';
    const top=document.createElement('div');top.className='decision-top';
    const eyebrow=document.createElement('span');eyebrow.className='eyebrow';eyebrow.textContent=quick?'QUICK TAKEAWAY':'FULL REVIEW';
    const badge=document.createElement('span');badge.id='risk-badge';badge.className=`risk-badge risk-${pending?'unknown':summary.overallRisk||'unknown'}`;badge.textContent=riskLabel(summary,pending);top.append(eyebrow,badge);
    const title=document.createElement('h2');title.textContent=pending?'A first look, while AI checks':summary.isLocalEngine?'AI review needs attention':summary.overallRisk==='high'?'Important risks to check':summary.overallRisk==='medium'?'A few things to check':summary.overallRisk==='low'?'No major risks found':'Take a closer look';
    const note=document.createElement('p');note.className='scope-note';note.textContent=pending?'Keyword preview · AI is refining selected clauses.':quick?'Selected clauses only · not a full assessment.':'Available documents reviewed · check the original terms.';
    hero.append(top,title,note);host.append(hero);
    const concerns=[...(summary.watchOutPoints||[])].sort((a,b)=>(a.severity==='high'?-1:0)-(b.severity==='high'?-1:0));
    const benefits=(summary.considerPoints||[]).filter(point=>!/noteworthy|standard|data collection/i.test(point.title||'')&&/(?:do|does|will) not (?:sell|share)|never (?:sell|share)|cancel.{0,35}any time|you (?:own|retain ownership)|right.{0,25}(delet|erasure)|request.{0,25}deletion/i.test(point.detail||''));
    if(pending){const tags=document.createElement('div');tags.className='topic-tags';for(const name of [...new Set(concerns.map(topicName))].slice(0,3)){const tag=document.createElement('span');tag.textContent=name;tags.append(tag);}host.append(tags);}
    else{
      if(concerns.length){const box=document.createElement('section');box.className='brief-points risk-points';const heading=document.createElement('h3');heading.textContent=`Worth checking · ${concerns.length} point${concerns.length===1?'':'s'}`;box.append(heading);for(const point of concerns.filter((point,index,list)=>list.findIndex(p=>topicName(p)===topicName(point))===index).slice(0,3)){const row=document.createElement('div');row.className='brief-row';const tag=document.createElement('button');tag.type='button';tag.addEventListener('click',()=>showTopic(topicName(point)));tag.className=`topic-tag ${point.severity==='high'?'high':'medium'}`;tag.textContent=`${topicName(point)} · ${concerns.filter(p=>topicName(p)===topicName(point)).length}`;const text=document.createElement('p');text.textContent=shortPoint(point);row.append(tag,text);box.append(row);}host.append(box);}
      if(benefits.length){const box=document.createElement('section');box.className='brief-points benefit-points';const heading=document.createElement('h3');heading.textContent=`Useful protections · ${benefits.length}`;box.append(heading);for(const point of benefits.filter((point,index,list)=>list.findIndex(p=>topicName(p)===topicName(point))===index).slice(0,2)){const row=document.createElement('div');row.className='brief-row';const tag=document.createElement('button');tag.type='button';tag.className='topic-tag good';tag.textContent=`${topicName(point)} · ${benefits.filter(p=>topicName(p)===topicName(point)).length}`;tag.addEventListener('click',()=>showTopic(topicName(point)));const text=document.createElement('p');text.textContent=shortPoint(point);row.append(tag,text);box.append(row);}host.append(box);}
      if(summary.isLocalEngine||summary.overallRisk==='unknown'){const block=document.createElement('div');block.className='assessment-help';const why=document.createElement('p');why.textContent=(summary.assessmentReason||'There is not enough evidence for a rating.').slice(0,240);block.append(why);if(summary.isLocalEngine)block.append(button('Fix AI connection',settings,true));if(retry)block.append(button('Retry quick review',retry,true));host.append(block);}
    }
    const details=document.createElement('details');details.className='review-details';const toggle=document.createElement('summary');toggle.textContent='Show details & sources';details.append(toggle);
    const body=document.createElement('div');body.className='review-details-body';details.append(body);
    let selectedTopic='All';
    const allPoints=[...concerns,...(summary.considerPoints||[])];
    function paintDetails(){
      body.replaceChildren();
      const method=document.createElement('p');method.className='method-label';method.textContent=summary.providerLabel||'Keyword preview';body.append(method);
      const coverage=document.createElement('p');coverage.textContent=quick?`${record.coverage?.reviewedPassages||0} of ${record.coverage?.totalPassages||0} passages selected for quick AI review. Other clauses and linked policies may contain additional terms.`:'Full review of the available source documents.';body.append(coverage);
      const filters=document.createElement('div');filters.className='evidence-filters';filters.setAttribute('aria-label','Filter findings by topic');
      for(const name of ['All',...new Set(allPoints.map(topicName))]){
        const count=name==='All'?allPoints.length:allPoints.filter(p=>topicName(p)===name).length;
        const filter=document.createElement('button');filter.type='button';filter.className='topic-filter';filter.textContent=`${name} (${count})`;filter.setAttribute('aria-pressed',String(selectedTopic===name));filter.addEventListener('click',()=>{selectedTopic=name;paintDetails();body.querySelectorAll('.topic-filter').forEach(el=>{if(el.textContent===filter.textContent)el.focus();});});filters.append(filter);
      }
      body.append(filters);
      const visible=allPoints.filter(p=>selectedTopic==='All'||topicName(p)===selectedTopic);
      const count=document.createElement('p');count.className='finding-count';count.setAttribute('aria-live','polite');count.textContent=`${visible.length} finding${visible.length===1?'':'s'}${selectedTopic==='All'?'':` about ${selectedTopic.toLowerCase()}`}`;body.append(count);
      for(const point of visible){const quote=document.createElement('blockquote');const label=document.createElement('strong');label.textContent=point.title;const text=document.createElement('p');text.textContent=point.detail;quote.append(label,text);body.append(quote);}
      const links=document.createElement('div');links.className='source-list';for(const source of record.sources||[]){const a=document.createElement('a');a.href=source.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=source.title||source.url;links.append(a);}body.append(links);
      for(const warning of record.warnings||[]){const p=document.createElement('p');p.className='coverage-warning';p.textContent=warning;body.append(p);}
    }
    function showTopic(topic){selectedTopic=topic;details.open=true;paintDetails();details.scrollIntoView?.({block:'nearest',behavior:'smooth'});}
    details.addEventListener('toggle',()=>{if(details.open&&!body.childNodes.length)paintDetails();});
    host.append(details);
    if(quick&&full){const action=button(record.fullReviewRunning?'Full review running…':'Review all clauses (slower)',full,true);action.classList.add('full-review-action');action.disabled=!!pending||!!record.fullReviewRunning;host.append(action);const hint=document.createElement('p');hint.className='full-review-hint';hint.textContent=record.fullReviewRunning?'Keep browsing. Your quick takeaway stays available.':pending?'AI is checking the quick takeaway…':'Full review includes linked policies and may take minutes.';host.append(hint);}
  }
  root.TCUI={setup,sources,render,riskLabel};
})(typeof self!=='undefined'?self:this);
