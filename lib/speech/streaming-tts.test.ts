import {test} from 'node:test';
import assert from 'node:assert/strict';
import {audioFrames} from './streaming-tts';

test('speech events tolerate split lines and ignore metadata', async () => {
  const source = new ReadableStream<Uint8Array>({start(c){
    for(const data of ['event: step.delta\r\ndata: {"delta":{"type":"audio","da','ta":"AQI="}}\r\n\r\n','data: {"event_type":"interaction.complete"}\n']) c.enqueue(new TextEncoder().encode(data));
    c.close();
  }});
  const frames=[];
  for await(const frame of audioFrames(source)) frames.push([...frame]);
  assert.deepEqual(frames,[[1,2]]);
});
