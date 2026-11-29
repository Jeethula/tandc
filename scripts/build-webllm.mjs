import { build } from 'esbuild';
import { prebuiltAppConfig } from '@mlc-ai/web-llm';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
const ids = ['SmolLM2-360M-Instruct-q4f16_1-MLC','Qwen2.5-1.5B-Instruct-q4f16_1-MLC','Llama-3.2-1B-Instruct-q4f16_1-MLC','Qwen2.5-0.5B-Instruct-q4f16_1-MLC'];
await fs.mkdir('runtime/wasm', { recursive: true });
const records = [];
for (const id of ids) {
  const record = prebuiltAppConfig.model_list.find(item => item.model_id === id);
  if (!record) throw new Error(`Unsupported catalog model: ${id}`);
  const name = new URL(record.model_lib).pathname.split('/').pop();
  const target = `runtime/wasm/${name}`;
  let data;
  try { data = await fs.readFile(target); } catch {
    const response = await fetch(record.model_lib);
    if (!response.ok) throw new Error(`Could not download ${record.model_lib}: ${response.status}`);
    data = Buffer.from(await response.arrayBuffer());
    if (data.readUInt32LE(0) !== 0x6d736100) throw new Error('Invalid WebAssembly library');
    await fs.writeFile(target, data);
  }
  let downloadBytes, downloadSizeVerified;
  try {
    const old = JSON.parse(await fs.readFile('runtime/catalog.json','utf8')).find(item=>item.model_id===id);
    downloadBytes = old?.downloadBytes;downloadSizeVerified=old?.downloadSizeVerified;
  } catch {}
  if (!downloadSizeVerified) {
    const base = record.model + '/resolve/main/';
    const manifestResponse = await fetch(base+'tensor-cache.json');
    if (!manifestResponse.ok) throw new Error('Model size manifest is unavailable');
    const manifestText = await manifestResponse.text(), manifest=JSON.parse(manifestText);
    const configResponse = await fetch(base+'mlc-chat-config.json');
    if (!configResponse.ok) throw new Error('Model config is unavailable');
    const configText=await configResponse.text(),config=JSON.parse(configText);
    let tokenizerBytes=0;
    for(const file of config.tokenizer_files) {
      const tokenizer=await fetch(new URL(file,base));
      if(!tokenizer.ok)throw new Error('Model tokenizer is unavailable');
      tokenizerBytes+=(await tokenizer.arrayBuffer()).byteLength;
    }
    downloadBytes = manifest.records.reduce((sum,item)=>sum+item.nbytes,0) + tokenizerBytes + Buffer.byteLength(configText) + Buffer.byteLength(manifestText);
    downloadSizeVerified=true;
    if (!Number.isFinite(downloadBytes) || downloadBytes<=0) throw new Error('Cannot verify model download size');
  }
  records.push({ ...record, downloadBytes, downloadSizeVerified, model_lib: `wasm/${name}`, sha256: createHash('sha256').update(data).digest('hex') });
}
await fs.copyFile('node_modules/@mlc-ai/web-llm/LICENSE','runtime/APACHE-2.0.txt');
await fs.copyFile('node_modules/loglevel/LICENSE-MIT','runtime/LOGLEVEL-LICENSE.txt');
await fs.writeFile('runtime/THIRD_PARTY_NOTICES.txt', 'WebLLM, MLC Web Runtime, Web Tokenizers and Web XGrammar: Apache-2.0. See APACHE-2.0.txt.\nloglevel: MIT. See LOGLEVEL-LICENSE.txt.\nhttps://github.com/mlc-ai/web-llm\nhttps://github.com/mlc-ai/web-runtime\nhttps://github.com/mlc-ai/tokenizers-cpp\n\nModel weights are downloaded separately from their original repositories.\nSmolLM2 360M: Apache-2.0. https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct\nQwen 2.5 0.5B and 1.5B: Apache-2.0. https://huggingface.co/Qwen\nLlama 3.2 1B: Llama 3.2 Community License. https://huggingface.co/meta-llama/Llama-3.2-1B-Instruct/blob/main/LICENSE.txt\n');
await fs.writeFile('runtime/catalog.json', JSON.stringify(records, null, 2));
await build({ entryPoints: ['runtime/webllm-worker.js'], outfile: 'runtime/webllm.bundle.js', bundle: true, format: 'iife', platform: 'browser', target: 'chrome116', minify: true, legalComments: 'linked' });
console.log('Bundled WebLLM and local WASM libraries. Model weights download only on request.');
