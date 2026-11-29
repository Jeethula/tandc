/* Offscreen DOM owns the dedicated inference worker, independent of popup lifetime. */
const worker = new Worker('webllm.bundle.js?v=1.3.2');
const pending = new Map();
let nextId = 0;
let workerError = null;
worker.onmessage = ({ data }) => {
  if (data.progress) { chrome.runtime.sendMessage({ action: 'MODEL_PROGRESS', ...data.progress }).catch(() => {}); return; }
  const respond = pending.get(data.id);
  if (!respond) return;
  pending.delete(data.id);
  respond(data.error ? { success: false, error: data.error } : { success: true, data: data.result });
};
worker.onerror = event => {
  workerError = `Browser inference worker failed: ${event.message || 'reload the extension and retry'}`;
  for (const respond of pending.values()) respond({ success: false, error: `Browser inference worker failed: ${event.message || 'reload the extension and retry'}` });
  pending.clear();
};
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.target !== 'webllm-offscreen') return;
  if (workerError) { respond({success:false,error:workerError});return false; }
  const id = ++nextId;
  pending.set(id, respond);
  worker.postMessage({ id, ...message.payload });
  return true;
});
