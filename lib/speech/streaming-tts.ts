/** Parse Interactions SSE across arbitrary network boundaries, including split UTF-8. */
export async function* audioFrames(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  try {
    while (true) {
      const {value,done} = await reader.read();
      pending += decoder.decode(value,{stream:!done});
      const lines = pending.split(/\r?\n/);
      pending = done ? '' : lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        const event = JSON.parse(data);
        if (event.error || event.event_type === 'error' || event.event_type === 'interaction.failed') throw Error('Speech stream failed');
        if (event.delta?.type === 'audio' && event.delta.data) {
          yield new Uint8Array(Buffer.from(event.delta.data,'base64'));
        }
      }
      if (done) break;
    }
  } finally { await reader.cancel().catch(()=>{}); }
}

export const STREAM_MODEL = 'gemini-3.8-flash-tts';

export async function streamNarration(key: string, spoken: string, voice: string, style: string, signal: AbortSignal) {
  const connection = new AbortController();
  const timeout = setTimeout(() => connection.abort(), 5500);
  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method:'POST', cache:'no-store', signal:AbortSignal.any([signal,connection.signal]),
      headers:{'x-goog-api-key':key,'Content-Type':'application/json'},
      body:JSON.stringify({
        model:STREAM_MODEL, stream:true, store:false,
        input:[{type:'user_input',content:[{type:'text',text:spoken,
          annotations:[{type:'speech_metadata',style:style || 'Speak naturally in a warm, steady teaching voice.'}]}]}],
        response_format:{type:'audio'},generation_config:{speech_config:[{voice}]},
      }),
    });
    if (!response.ok || !response.body) return null;
    const frames = audioFrames(response.body);
    const first = await frames.next();
    if (first.done) return null;
    return new Response(new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(first.value); },
      async pull(controller) {
        const next = await frames.next();
        if (next.done) controller.close();
        else controller.enqueue(next.value);
      },
      cancel() { connection.abort(); },
    }),{headers:{'Content-Type':'audio/l16;rate=24000','X-Teacher-Model':STREAM_MODEL,'Cache-Control':'no-store'}});
  } catch { return null; }
  finally { clearTimeout(timeout); }
}
