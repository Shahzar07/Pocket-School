import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import { phonemize } from 'phonemizer';
import { narrators, type TeacherVoice } from './voices';

const root = join(process.cwd(), 'public', 'kokoro-v1');
let loading: Promise<InferenceSession> | undefined;
let vocabulary: Record<string,number> | undefined;
const voices = new Map<string,Float32Array>();

async function load() {
  loading ??= InferenceSession.create(join(root,'onnx','model_quantized.onnx'), {
    executionProviders:['cpu'], intraOpNumThreads:2, interOpNumThreads:1,
    enableCpuMemArena:false,
  }).catch(e=>{ loading=undefined; throw e; });
  return loading;
}

// The same quantized model, speaker vectors and speaking rates as the
// browser worker. Text never needs to be sent to a third-party TTS API.
export async function renderEnglish(script:string, name:TeacherVoice, signal:AbortSignal) {
  const {voice,speed} = narrators[name];
  const model = await load();
  signal.throwIfAborted();
  if (!vocabulary) vocabulary = JSON.parse(await readFile(join(root,'tokenizer.json'),'utf8')).model.vocab;
  let bank = voices.get(voice);
  if (!bank) {
    const bytes = await readFile(join(root,'voices',voice+'.bin'));
    bank = new Float32Array(Uint8Array.from(bytes).buffer);
    voices.set(voice,bank);
  }
  const segments = script.trim().split(/([,;:!?…—.]+(?:\s+|$))/);
  const phones = (await Promise.all(segments.map(async (part,i) =>
    !part || i%2 ? part : (await phonemize(part,voice.startsWith('b')?'en':'en-us')).join(' ')
  ))).join('').replaceAll('ʲ','j').replaceAll('r','ɹ').replaceAll('x','k').replaceAll('ɬ','l');
  const ids = Array.from(phones, c=>vocabulary![c]).filter(n=>n!==undefined);
  if (!ids.length) throw Error('No pronounceable text');
  const result:Buffer[] = [];
  while (ids.length) {
    signal.throwIfAborted();
    let count = Math.min(260,ids.length);
    if (count<ids.length) {
      const gap = ids.lastIndexOf(vocabulary![' '],count);
      if (gap>100) count=gap;
    }
    const tokens = ids.splice(0,count);
    const start = Math.min(509,tokens.length)*256;
    const output = await model.run({
      input_ids:new Tensor('int64',BigInt64Array.from([0,...tokens,0],BigInt),[1,tokens.length+2]),
      style:new Tensor('float32',bank.subarray(start,start+256),[1,256]),
      speed:new Tensor('float32',Float32Array.of(speed),[1]),
    });
    const samples = output.waveform.data as Float32Array;
    if (!samples.length) throw Error('Empty speech output');
    const pcm = Buffer.allocUnsafe(samples.length*2);
    for (let i=0;i<samples.length;i++) pcm.writeInt16LE(Math.round(Math.max(-1,Math.min(1,samples[i]))*32767),i*2);
    result.push(pcm);
  }
  return Buffer.concat(result);
}
