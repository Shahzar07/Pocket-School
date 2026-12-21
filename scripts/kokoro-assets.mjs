import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const assets = JSON.parse(await readFile(new URL('./kokoro-checksums.json', import.meta.url), 'utf8'));
const urls = {
  'kokoro.web.js': 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js',
  'ort-wasm-simd-threaded.jsep.mjs': 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm': 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/ort-wasm-simd-threaded.jsep.wasm',
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
async function install([name, expected]) {
  const path = 'public/kokoro-v1/' + name;
  if (await readFile(path).then(data => hash(data) === expected, () => false)) return;
  await mkdir(dirname(path), { recursive: true });
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(urls[name] || 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/' + name, { signal: AbortSignal.timeout(120000) });
      if (!res.ok) throw Error(name + ' HTTP ' + res.status);
      const bytes = Buffer.from(await res.arrayBuffer());
      if (hash(bytes) !== expected) throw Error('Unexpected Kokoro checksum for ' + name);
      await writeFile(path, bytes);
      return;
    } catch (error) {
      if (i === 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 1500 * (i + 1)));
    }
  }
}
const pending = Object.entries(assets);
await Promise.all(Array.from({ length: 3 }, async () => {
  while (pending.length) await install(pending.shift());
}));
