import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

test('live teacher sends PCM, plays fragments before turn end, handles interruption, mute and hang-up', async ({page}) => {
  const bundle = await build({
    stdin: {contents: `
      import {createRoot} from 'react-dom/client';
      import {LiveVoiceSession} from './components/live-voice-session';
      const root=createRoot(document.querySelector('main'));
      const ctx=new AudioContext();
      const dest=ctx.createMediaStreamDestination();
      const oscillator=ctx.createOscillator();
      oscillator.connect(dest);
      oscillator.start();
      navigator.mediaDevices.getUserMedia=async()=>dest.stream;
      window.packets=0;
      window.WebSocket=class {
        readyState=1; bufferedAmount=0;
        constructor(){window.socket=this; setTimeout(()=>this.onopen(),10)}
        send(msg){
          const data=JSON.parse(msg);
          if(data.setup)this.emit({setupComplete:{}});
          if(data.realtimeInput?.audio && atob(data.realtimeInput.audio.data).length===1280) window.packets++;
        }
        emit(data){this.onmessage({data:JSON.stringify(data)})}
        close(){window.closedCall=true}
      };
      window.reply=()=>socket.emit({serverContent:{
        inputTranscription:{text:"Hi"},outputTranscription:{text:"Hello"},
        modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:btoa('a'.repeat(96000))}}]}
      }});
      root.render(<LiveVoiceSession teacher={{id:'et-science',name:'Test',voice:'Kore',accentColor:'#008888'}} lang="en"
        onAsk={()=>{throw Error('unexpected fallback')}} onClose={()=>root.unmount()}
        onTranscript={(u,r)=>document.body.dataset.transcript=u+' '+r}/>);
    `,loader:'tsx',resolveDir:process.cwd()},
    write:false, bundle:true, jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},
  });
  // Worklet module requests run outside Playwright's page-level route.
  const server=createServer((request,res)=>{
    if (request.url==='/teacher-mic.js') {
      res.setHeader('Content-Type','application/javascript');
      res.end(readFileSync('public/teacher-mic.js'));
    } else if (request.url==='/api/ai/live-session') {
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify({model:'models/test',token:'auth_tokens/test'}));
    } else {
      res.setHeader('Content-Type','text/html');
      res.end('<main></main>');
    }
  });
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  const address=server.address();
  if (!address || typeof address==='string') throw Error('Missing local test server');
  try {
  await page.goto('http://127.0.0.1:'+address.port);
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  await expect(page.getByText('Live audio · Speak to interrupt')).toBeVisible();
  const packets=()=>page.evaluate<number>('window.packets');
  await expect.poll(packets).toBeGreaterThan(1);
  await page.evaluate('window.reply()');
  await expect(page.getByRole('status')).toContainText('speaking');
  await page.evaluate('window.socket.emit({serverContent:{interrupted:true}})');
  await expect(page.getByRole('status')).toContainText('Listening');
  await expect(page.locator('body')).toHaveAttribute('data-transcript','Hi Hello');
  await page.getByRole('button',{name:'Mute',exact:true}).click();
  const paused=await packets();
  await page.waitForTimeout(250);
  expect(await packets()).toBe(paused);
  await page.getByRole('button',{name:'Unmute'}).click();
  await expect.poll(packets).toBeGreaterThan(paused);
  await page.getByRole('button',{name:'End voice call'}).click();
  await expect.poll(()=>page.evaluate('window.closedCall')).toBe(true);
  } finally { server.close(); }
});
