import { isVoice, narrators } from './voices';

let worker: Worker | undefined;
let queue = Promise.resolve();
let retryAfter = 0;

// A single model instance keeps memory bounded across readers and players.
export function browserVoice(text: string, voice?: string, language = 'en', signal?: AbortSignal): Promise<Blob | null> {
  if (!/^en(?:-|$)/i.test(language) || typeof Worker === 'undefined' || !text.trim()) return Promise.resolve(null);
  const job = queue.then(() => new Promise<Blob | null>(resolve => {
    if (signal?.aborted || Date.now() < retryAfter) return resolve(null);
    const timer = setTimeout(fail, 180000);
    function finish(result: Blob | null) {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      if (worker) worker.onmessage = worker.onerror = null;
      resolve(result);
    }
    function abort() {
      worker?.terminate();
      worker = undefined;
      finish(null);
    }
    function fail() {
      retryAfter = Date.now() + 15000;
      abort();
    }
    try {
      worker ??= new Worker('/teacher-speech.js', { type: 'module' });
      worker.onerror = event => { event.preventDefault(); fail(); };
      worker.onmessage = ({ data }) => {
        if (!data.wav?.byteLength) return fail();
        finish(new Blob([data.wav], {type: 'audio/wav'}));
      };
      signal?.addEventListener('abort', abort, {once:true});
      worker.postMessage({ text, ...narrators[isVoice(voice) ? voice : 'Kore'] });
    } catch { fail(); }
  }));
  queue = job.then(() => {});
  return job;
}
