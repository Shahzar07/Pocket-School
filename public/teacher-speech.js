// Run the pinned WebAssembly model in a worker. Requests for model files
// are served by this site. Neither the student's text nor audio leaves it.
const root = new URL('/kokoro-v1/', self.location.origin);
const nativeFetch = self.fetch.bind(self);
self.fetch = (resource, options) => {
  const url = new URL(resource instanceof Request ? resource.url : resource, root);
  const prefix = '/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/';
  if (url.hostname === 'huggingface.co' && url.pathname.startsWith(prefix)) {
    return nativeFetch(new URL(url.pathname.slice(prefix.length), root), options);
  }
  if (url.origin !== root.origin) throw Error('External speech request blocked');
  return nativeFetch(resource, options);
};
let model;
async function load() {
  const { KokoroTTS, env } = await import('/kokoro-v1/kokoro.web.js');
  env.wasmPaths = root.href;
  return KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'wasm' });
}
self.onmessage = async ({data: {text, voice, speed}}) => {
  try {
    model ??= await load();
    const parts = [];
    // Bound each inference to avoid truncation at the tokenizer limit.
    for (const paragraph of text.trim().split(/\n+/)) {
      let remaining = paragraph.trim();
      while (remaining) {
        let end = remaining.length;
        if (end > 240) {
          const head = remaining.slice(0, 240);
          const sentence = Math.max(head.lastIndexOf('. '), head.lastIndexOf('? '), head.lastIndexOf('! '));
          end = sentence >= 75 ? sentence + 1 : head.lastIndexOf(' ');
          if (end < 1) end = 240;
        }
        const chunk = await model.generate(remaining.slice(0,end), {voice, speed});
        parts.push(chunk.audio);
        remaining = remaining.slice(end).trim();
      }
    }
    const samples = new Float32Array(parts.reduce((n,p) => n + p.length, 0));
    if (!samples.length) throw Error('No speech produced');
    let offset = 0;
    for (const part of parts) { samples.set(part, offset); offset += part.length; }
    const wav = new ArrayBuffer(44 + samples.length * 2), data = new DataView(wav);
    const ascii = (start, s) => [...s].forEach((c,i) => data.setUint8(start+i,c.charCodeAt(0)));
    ascii(0,'RIFF'); data.setUint32(4,wav.byteLength-8,true); ascii(8,'WAVEfmt ');
    data.setUint32(16,16,true); data.setUint16(20,1,true); data.setUint16(22,1,true);
    data.setUint32(24,24000,true); data.setUint32(28,48000,true);
    data.setUint16(32,2,true); data.setUint16(34,16,true);
    ascii(36,'data'); data.setUint32(40,wav.byteLength-44,true);
    samples.forEach((s,i) => data.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,s))*32767),true));
    self.postMessage({wav},[wav]);
  } catch (err) { self.postMessage({error:String(err.message || 'Voice unavailable')}); }
};
