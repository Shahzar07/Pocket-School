import { test, expect } from '@playwright/test';
import { build } from 'esbuild';

test('live call releases late permissions, mutes the track and closes cleanly', async ({ page }) => {
  const bundle = await build({
    stdin: {
      contents: `
        import { createRoot } from 'react-dom/client';
        import { LiveVoiceSession } from './components/live-voice-session';
        const root = createRoot(document.querySelector('main'));
        const teacher = {name: 'Test', voice: 'Kore', accentColor: '#9999ff'};
        const audio = new AudioContext();
        const make = () => audio.createMediaStreamDestination().stream;
        const report = value => document.body.dataset.track = value;
        window.SpeechRecognition = class {
          start() { document.body.dataset.recognition = 'active' }
          abort() { document.body.dataset.recognition = 'off' }
        };
        let count = 0;
        navigator.mediaDevices.getUserMedia = async () => {
          const stream = make();
          const track = stream.getAudioTracks()[0];
          const stop = track.stop.bind(track);
          track.stop = () => { stop(); report(track.readyState) };
          window.readTrack = () => track.enabled;
          if (++count === 1) await new Promise(resolve => {
            window.allow = resolve;
            report('pending');
          });
          return stream;
        };
        window.call = () => root.render(<LiveVoiceSession teacher={teacher} lang="en" onClose={() => root.render(null)} />);
        window.call();
      `,
      loader: 'tsx', resolveDir: process.cwd(),
    },
    bundle: true, write: false, jsx: 'automatic', platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<main></main>' }));
  await page.goto('http://localhost/');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const body = page.locator('body');
  const end = page.getByRole('button', { name: 'End voice call' });
  await expect(body).toHaveAttribute('data-track', 'pending');
  await end.click();
  await expect(end).toHaveCount(0);
  await page.evaluate('window.allow()');
  await expect(body).toHaveAttribute('data-track', 'ended');
  await page.evaluate("document.body.dataset.track = 'open'; window.call()");
  await expect(body).toHaveAttribute('data-recognition', 'active');
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  await expect(body).toHaveAttribute('data-recognition', 'off');
  expect(await page.evaluate('window.readTrack()')).toBe(false);
  await page.getByRole('button', { name: 'Unmute' }).click();
  expect(await page.evaluate('window.readTrack()')).toBe(true);
  await end.click();
  await expect(body).toHaveAttribute('data-track', 'ended');
});

test('a failed AI clip stops the turn and never plays device speech', async ({ page }) => {
  const bundle = await build({
    stdin: {
      contents: `
        import { Speaker } from './lib/speech';
        const lines = [];
        Object.defineProperty(window, 'speechSynthesis', { value: {
          cancel() {},
          speak(u) {
            lines.push(u.text);
            if (lines.length === 1) u.onend();
          }
        }});
        window.failures = 0;
        const speaker = new Speaker({ voice: 'Puck', onUnavailable: () => window.failures++ });
        for (const line of ['first', 'second', 'third']) speaker.enqueue(line);
        window.lines = lines;
        window.stopTurn = async () => {
          speaker.stop();
          await speaker.whenIdle();
          return lines;
        };
      `,
      loader: 'ts', resolveDir: process.cwd(),
    },
    bundle: true, write: false, platform: 'browser',
  });
  await page.route('http://localhost/**', route => route.request().url().endsWith('/audio')
    ? route.fulfill({ contentType: 'audio/wav', body: 'invalid audio' })
    : route.fulfill({ contentType: 'text/html', body: '<main></main>' }));
  await page.goto('http://localhost/');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await expect.poll(() => page.evaluate('window.failures')).toBe(1);
  expect(await page.evaluate('window.stopTurn()')).toEqual([]);
});

test('teacher voice streams before completion, replays locally and refuses a mid-chat model change',async ({page})=>{
  const bundle=await build({
    stdin:{contents:`
      import { Speaker } from './lib/speech';
      window.calls=[];
      window.starts=0;
      window.failures=0;
      const speaker=new Speaker({voice:'Kore',serverFirst:true,
        onSpeakingChange:on=>{ if(on) window.starts++; },
        onUnavailable:()=>window.failures++,
        request:async (path,opts)=>{
          const body=JSON.parse(opts.body);
          window.calls.push(body);
          const stream=new ReadableStream({
            start(c){
              c.enqueue(new Uint8Array(4801));
              if(body.script==='one') window.finish=()=>{ c.enqueue(new Uint8Array(4799)); c.close(); };
              else { c.enqueue(new Uint8Array(1)); c.close(); }
            }
          });
          return new Response(stream,{headers:{'content-type':'audio/l16;rate=24000','x-teacher-model':body.script==='bad'?'changed':'first'}});
        }});
      window.speaker=speaker;
      speaker.enqueue('one');
      speaker.enqueue('two');
    `,loader:'ts',resolveDir:process.cwd()},
    bundle:true,write:false,platform:'browser'
  });
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  await expect.poll(()=>page.evaluate('window.starts')).toBe(1);
  await page.evaluate('window.finish();window.speaker.whenIdle()');
  expect(await page.evaluate('window.calls.map(c=>[c.voice,c.model])')).toEqual([['Kore',''],['Kore','first']]);
  await page.evaluate("speaker.begin();speaker.enqueue('one');speaker.whenIdle()");
  expect(await page.evaluate('window.calls.length')).toBe(2);
  expect(await page.evaluate('window.starts')).toBe(3);
  await page.evaluate("speaker.enqueue('bad');speaker.whenIdle()");
  expect(await page.evaluate('window.failures')).toBe(1);
  expect(await page.evaluate('window.starts')).toBe(3);
});

test('English teacher retries a failed second sentence and replays the whole answer from cache', async ({page})=>{
  const bundle = await build({
    stdin: {resolveDir:process.cwd(),contents:`
      import { Speaker } from './lib/speech';
      window.run = async () => {
        const calls = [];
        let starts = 0, failures = 0;
        const speaker = new Speaker({
          lang:'en-GB', voice:'Kore', serverFirst:true,
          onSpeakingChange:on=>{ if(on) starts++; },
          onUnavailable:()=>failures++,
          request:async (url,options)=>{
            const {script,voice} = JSON.parse(options.body);
            calls.push([url,script,voice]);
            if (calls.length === 2) return new Response(null,{status:502});
            return new Response(new Uint8Array(4800), {headers:{
              'Content-Type':'audio/l16;rate=24000',
              'X-Teacher-Model':'kokoro-v1', 'X-Teacher-Voice':voice,
            }});
          },
        });
        for(let i=0;i<2;i++){
          speaker.begin();
          for (const text of ['One.', 'Two.', 'Three.']) speaker.enqueue(text);
          await speaker.whenIdle();
        }
        return {calls,starts,failures};
      };
    `}, bundle:true,write:false,platform:'browser',
  });
  await page.route('**/*', route=>route.fulfill({contentType:'text/html',body:'<main></main>'}));
  await page.goto('http://localhost/');
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  expect(await page.evaluate('window.run()')).toEqual({
    calls:['One.','Two.','Two.','Three.'].map(text=>['/api/ai/teacher-speech',text,'Kore']),
    starts:6, failures:0,
  });
});
