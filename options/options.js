document.addEventListener('DOMContentLoaded', async () => {
  const $ = id => document.getElementById(id);
  let provider = 'webllm', selectedWeb = TCProviders.recommended, selectedOllama = '', models = [], busy = false, tested = '';
  const saved = await chrome.storage.local.get([...TCProviders.keys,'tcModelOperation']);
  provider = saved.aiProvider || 'webllm'; selectedWeb = saved.webllmModel || selectedWeb; selectedOllama = saved.ollamaModel || '';
  $('api-key').value = saved.geminiApiKey || ''; $('gemini-model').value = saved.geminiModel || ''; $('ollama-url').value = saved.ollamaUrl || 'http://localhost:11434';
  $('ollama-manual-model').value=selectedOllama;
  $('ollama-origin').textContent = chrome.runtime.getURL('').replace(/\/$/, '');
  const presets={'OpenRouter':'https://openrouter.ai/api/v1','OpenAI':'https://api.openai.com/v1','Groq':'https://api.groq.com/openai/v1','DeepSeek':'https://api.deepseek.com/v1','Mistral':'https://api.mistral.ai/v1','Together':'https://api.together.xyz/v1','LM Studio':'http://localhost:1234/v1','Custom':''};
  $('api-preset').value=saved.apiPreset||'OpenRouter';$('api-base').value=saved.apiBase||presets[$('api-preset').value];$('compatible-key').value=saved.apiKey||'';$('api-model').value=saved.apiModel||'';
  function candidate() {
    return { aiProvider:provider, ...(provider === 'compatible' ? {apiPreset:$('api-preset').value,apiBase:$('api-base').value.trim(),apiKey:$('compatible-key').value.trim(),apiModel:$('api-model').value.trim()} : provider === 'gemini' ? { geminiApiKey:$('api-key').value.trim(), geminiModel:$('gemini-model').value.trim() }
      : provider === 'webllm' ? { webllmModel:selectedWeb } : { ollamaUrl:$('ollama-url').value.trim(), ollamaModel:selectedOllama }) };
  }
  function valid() { const s=candidate(); return provider === 'compatible' ? !!s.apiBase && !!s.apiModel : provider === 'gemini' ? !!s.geminiApiKey && !!s.geminiModel : provider === 'webllm' ? !!models.find(m=>m.id===selectedWeb && m.cached) : !!selectedOllama; }
  function selection() {
    const s=candidate(); $('selected-model').textContent = provider === 'webllm' ? short(selectedWeb) : provider === 'ollama' ? selectedOllama || 'Select an installed model' : provider==='compatible'?s.apiModel||'Choose an API model':s.geminiModel || 'Choose your Gemini model';
    $('selection-help').textContent = tested === JSON.stringify(s) ? 'Real inference test passed. Ready to use on your next agreement.' : provider === 'webllm' ? 'Download the selected model, then test an actual legal-text response.' : 'Test an actual legal-text response before activating.';
    document.querySelectorAll('.steps li').forEach((step,index)=>step.classList.toggle('current',index===(tested===JSON.stringify(s)?2:1)));
    $('save-btn').textContent = tested === JSON.stringify(s) ? 'Use this model' : 'Test & use this model';
    for(const id of ['clear-key-btn','clear-cache-btn','fetch-gemini','fetch-compatible','fetch-ollama-btn','ollama-pull','unload-webllm'])$(id).disabled=busy;
    $('save-btn').disabled = busy || !valid(); $('test-key-btn').disabled = busy || !valid();
    document.querySelectorAll('[data-command]').forEach(button=>{ button.disabled=busy || button.dataset.unavailable==='true'; });
  }
  function choose(value) {
    provider=value;
    for(const button of document.querySelectorAll('[data-provider]')) { const active=button.dataset.provider===provider;button.classList.toggle('selected',active);button.setAttribute('aria-pressed',String(active)); }
    for(const name of ['webllm','gemini','ollama','compatible']) $(name+'-group').classList.toggle('hidden',name!==provider);
    selection();
  }
  function short(id) { return id.replace('-Instruct-q4f16_1-MLC','').replaceAll('-',' '); }
  function status(type,text,title) {
    $('status-alert').className=`status ${type}`; $('status-title').textContent=title || (type==='error'?'Could not finish':type==='success'?'Ready':'Working'); $('alert-text').textContent=text;
    $('operation-progress').classList.add('hidden');$('progress-percent').textContent='';$('test-result').classList.add('hidden');
  }
  async function rpc(op, extra={}) {
    const response=await chrome.runtime.sendMessage({action:'MODEL_COMMAND',command:{op,settings:candidate(),...extra}});
    if(!response?.success)throw new Error(response?.error || 'The model service did not respond. Reopen settings and retry.');
    return response.data;
  }
  async function operation(op,extra={}) {
    if(busy)return;
    busy=true;selection();status('working','Starting a real model operation. You can keep this page open for progress.');
    const signature=JSON.stringify(candidate());
    try {
      const result=await rpc(op,extra);
      if(op==='test') { tested=signature;status('success',`Real inference completed: ${result.summary.oneLineSummary}`,'Model test passed');$('test-result').textContent=[`Risk: ${result.summary.overallRisk}`,...result.summary.watchOutPoints.map(p=>`Concern: ${p.title} — ${p.detail}`),...result.summary.considerPoints.map(p=>`Note: ${p.title} — ${p.detail}`)].join('\n');$('test-result').classList.remove('hidden'); }
      else if(op==='activate') { tested=signature;status('success','Return to your website and open T&C Clarity. Its legal documents will be assessed automatically.','Your AI is ready');await activeLabel(); }
      else status('success',op.includes('remove')?'Model removed. Choose another model to continue.':op.includes('download')||op.includes('pull')?'Model downloaded. Select it, then test & use.':'GPU memory released. Cached downloads are retained.');
      if(op.startsWith('webllm-'))await refreshWeb();
      if(op.startsWith('ollama-'))await refreshOllama();
    }catch(err){status('error',err.message);}finally{busy=false;selection();}
  }
  async function activeLabel() { const s=await chrome.storage.local.get(TCProviders.keys);$('active-provider').textContent=TCProviders.ready(s)?TCProviders.label(s):'Setup needed';$('setup-title').textContent=TCProviders.ready(s)?'Your AI workspace.':'Make the fine print clear.'; }
  function commandButton(text,fn,unavailable=false,style='secondary') {
    const button=document.createElement('button');button.type='button';button.className=`button ${style}`;button.textContent=text;button.dataset.command='true';button.dataset.unavailable=String(unavailable);button.disabled=busy||unavailable;button.addEventListener('click',fn);return button;
  }
  async function refreshWeb() {
    try {
      const data=await rpc('webllm-status');models=data.models;
      $('webgpu-status').textContent=data.supported?'WebGPU ready. Your device supports these browser models.':data.reason;
      $('webgpu-status').className=`notice${data.supported?'':' warning'}`;
      $('browser-storage').textContent=`Extension browser storage: ${(data.usage/1024**2).toFixed(0)} MB used. Models stay cached until removed; clearing browser data may remove them.`;
      const host=$('webllm-models');host.replaceChildren();
      for(const model of models.filter(model=>!$('compact-only').checked || model.downloadBytes<300000000)){
        const card=document.createElement('article');card.className=`model-card${model.id===selectedWeb?' chosen':''}`;
        const tag=document.createElement('span');tag.className='tag';tag.textContent=model.id===TCProviders.recommended?'RECOMMENDED STARTING POINT':model.id.includes('360M')?'LOWEST MEMORY':'LARGER DOWNLOAD';
        const title=document.createElement('h3');title.textContent=short(model.id);
        const detail=document.createElement('p');detail.textContent=`Approx. ${Math.ceil(model.downloadBytes/1000000)} MB download · ${Math.round(model.memoryMB)} MB GPU memory · 4-bit weights`;
        const state=document.createElement('span');state.className='cached';state.textContent=model.cached?'✓ Downloaded'+(model.loaded?' · loaded':''):model.partial?'Incomplete download · retry to resume':'Not downloaded';
        const actions=document.createElement('div');actions.className='model-actions';
        if(!model.cached)actions.append(commandButton('Download & cache',()=>{selectedWeb=model.id;selection();operation('webllm-download',{model:model.id});},!data.supported));
        else{
          const select=commandButton(model.id===selectedWeb?'Selected':'Select',()=>{selectedWeb=model.id;renderSelection();},false,model.id===selectedWeb?'primary':'secondary');select.dataset.select='true';actions.append(select);
          actions.append(commandButton('Remove',()=>{if(confirm(`Remove ${short(model.id)} from this extension’s cache? You can download it again later.`))operation('webllm-remove',{model:model.id});},false,'danger'));
        }
        if(model.partial)actions.append(commandButton('Clear partial download',()=>{if(confirm(`Clear incomplete files for ${short(model.id)}?`))operation('webllm-remove',{model:model.id});},false,'quiet'));
        card.append(tag,title,detail,state,actions);card.dataset.model=model.id;host.append(card);
      }
      selection();
    }catch(err){$('webgpu-status').textContent=err.message;$('webgpu-status').className='notice warning';}
  }
  function renderSelection(){for(const card of document.querySelectorAll('[data-model]')){const active=card.dataset.model===selectedWeb;card.classList.toggle('chosen',active);const select=card.querySelector('[data-select]');if(select){select.textContent=active?'Selected':'Select';select.classList.toggle('primary',active);select.classList.toggle('secondary',!active);}}selection();}
  async function refreshOllama() {
    try{
      const installed=await rpc('ollama-list');const host=$('ollama-models');host.replaceChildren();
      if(!installed.length){host.textContent='No models installed. Download one above.';selectedOllama='';selection();return;}
      if(!installed.some(m=>m.name===selectedOllama))selectedOllama=installed[0].name;
      $('ollama-manual-model').value=selectedOllama;
      for(const model of installed){const row=document.createElement('div');row.className='installed-row';const title=document.createElement('strong');title.textContent=model.name;const size=document.createElement('small');size.textContent=`${(model.size/1024**3).toFixed(2)} GB on disk`;title.append(size);const actions=document.createElement('div');actions.className='actions';actions.append(commandButton(model.name===selectedOllama?'Selected':'Select',()=>{selectedOllama=model.name;$('ollama-manual-model').value=selectedOllama;refreshOllama();}));actions.append(commandButton('Remove from Ollama',()=>{if(confirm(`Delete ${model.name} from your Ollama server? Other apps using this model will also lose access.`))operation('ollama-remove',{model:model.name});},false,'danger'));row.append(title,actions);host.append(row);}selection();
    }catch(err){$('ollama-models').textContent=err.message;throw err;}
  }
  for(const button of document.querySelectorAll('[data-provider]'))button.addEventListener('click',()=>{if(busy)return;choose(button.dataset.provider);if(provider==='webllm')refreshWeb();if(provider==='ollama')refreshOllama().catch(err=>status('error',err.message));});
  for(const input of document.querySelectorAll('input'))input.addEventListener('input',()=>{tested='';if(input.id==='ollama-url'){selectedOllama='';$('ollama-manual-model').value='';}if(input.id==='ollama-manual-model')selectedOllama=input.value.trim();selection();});
  $('toggle-key-visibility').addEventListener('click',()=>{const show=$('api-key').type==='password';$('api-key').type=show?'text':'password';$('toggle-key-visibility').textContent=show?'Hide':'Show';});
  $('refresh-webllm').addEventListener('click',refreshWeb);
  $('compact-only').addEventListener('change',refreshWeb);
  $('unload-webllm').addEventListener('click',()=>operation('webllm-unload'));
  $('test-key-btn').addEventListener('click',()=>operation('test'));
  $('save-btn').addEventListener('click',()=>operation('activate'));
  $('fetch-ollama-btn').addEventListener('click',async()=>{try{await refreshOllama();status('success','Connected to Ollama. Choose an installed model below.');}catch(err){status('error',err.message);}});
  $('ollama-pull').addEventListener('click',()=>operation('ollama-pull',{model:$('ollama-pull-name').value.trim()}));
  async function loadModels(kind){
    if(busy)return;
    const id=kind==='gemini'?'gemini':'api',btn=$(kind==='gemini'?'fetch-gemini':'fetch-compatible');
    busy=true;selection();btn.textContent='Loading models…';status('working','Contacting your provider for its model list…');
    try{
      const list=await rpc(kind==='gemini'?'gemini-list':'compatible-list');
      const picker=$(id+'-picker');picker.replaceChildren();$(id+'-models').replaceChildren();
      const prompt=document.createElement('option');prompt.value='';prompt.textContent='Choose a model';picker.append(prompt);
      for(const model of list){const option=document.createElement('option');option.value=model.id;option.textContent=model.name===model.id?model.id:`${model.name} · ${model.id}`;picker.append(option);const hint=document.createElement('option');hint.value=model.id;$(id+'-models').append(hint);}
      picker.classList.toggle('hidden',!list.length);
      const input=$(id+'-model');if(!input.value&&list.length)input.value=list.find(m=>/flash/.test(m.id))?.id||list[0].id;picker.value=input.value;
      tested='';status(list.length?'success':'error',list.length?`Loaded ${list.length} catalog models. Choose one, then test your key’s access and a real assessment.`:'The provider returned no models. Enter an exact model ID manually and test it.');
    }catch(err){status('error',`${err.message} You can also enter the exact model ID manually and test it below.`);}finally{busy=false;btn.textContent='Load available models';selection();}
  }
  $('fetch-gemini').addEventListener('click',()=>loadModels('gemini'));
  $('fetch-compatible').addEventListener('click',()=>loadModels('compatible'));
  for(const id of ['gemini','api'])$(id+'-picker').addEventListener('change',()=>{if($(id+'-picker').value)$(id+'-model').value=$(id+'-picker').value;tested='';selection();});
  $('api-preset').addEventListener('change',()=>{$('api-base').value=presets[$('api-preset').value];$('compatible-key').value='';$('api-model').value='';$('api-picker').replaceChildren();$('api-picker').classList.add('hidden');$('api-models').replaceChildren();tested='';selection();});
  $('toggle-compatible-key').addEventListener('click',()=>{const show=$('compatible-key').type==='password';$('compatible-key').type=show?'text':'password';$('toggle-compatible-key').textContent=show?'Hide':'Show';});
  $('clear-cache-btn').addEventListener('click',async()=>{await TCProviders.invalidate();status('success','Saved summaries cleared. Downloaded models are retained.');});
  $('clear-key-btn').addEventListener('click',async()=>{const active=await chrome.storage.local.get(TCProviders.keys);const credentials=active.aiProvider==='compatible'?['apiPreset','apiBase','apiKey','apiModel']:active.aiProvider==='gemini'?['geminiApiKey','geminiModel']:active.aiProvider==='ollama'?['ollamaUrl','ollamaModel']:['webllmModel'];await chrome.storage.local.remove([...credentials,'aiProvider']);await chrome.storage.local.set({setupComplete:false,providerRevision:Date.now()});await TCProviders.invalidate();$('api-key').value='';$('compatible-key').value='';tested='';await activeLabel();status('success','Active engine disconnected and credentials removed. Model files are retained; use Remove to delete downloads.');selection();});
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    const progress=changes.tcModelProgress?.newValue;
    if(progress && busy){$('alert-text').textContent=progress.text || 'Loading model…';if(typeof progress.progress==='number'){$('operation-progress').classList.remove('hidden');$('operation-progress').value=progress.progress;$('progress-percent').textContent=`${Math.round(progress.progress*100)}%`;}}
    const job=changes.tcModelOperation?.newValue;
    if(job && ['success','error'].includes(job.state) && busy){ busy=false;selection();if(job.state==='error')status('error',job.text);else if(job.op!=='test')status('success',job.text);if(job.op.startsWith('webllm-'))refreshWeb();if(job.op.startsWith('ollama-'))refreshOllama().catch(()=>{}); }
    if(job?.state==='running'){ $('alert-text').textContent=job.text;if(typeof job.progress==='number'){$('operation-progress').classList.remove('hidden');$('operation-progress').value=job.progress;$('progress-percent').textContent=`${Math.round(job.progress*100)}%`;} }
    if(changes.setupComplete || changes.aiProvider)activeLabel();
  });
  choose(provider);await activeLabel();
  if(saved.tcModelOperation?.state==='running'){const activity=await rpc('activity');busy=activity.busy;status(busy?'working':'error',busy?'A model operation is running. Downloads continue when this page closes.':'The previous operation was interrupted. Retry to reuse completed download files.');selection();}
  if(provider==='webllm')await refreshWeb();
  if(provider==='ollama')try{await refreshOllama();}catch(err){status('error',err.message);}
});
