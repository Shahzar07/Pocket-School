interface CallEvents {
  state: (value:'listening'|'thinking'|'speaking') => void;
  caption: (student:string, teacher:string) => void;
  transcript: (student:string, teacher:string) => void;
  disconnected: () => void;
}

// The API key stays server-side. The socket accepts only a short-lived ticket
// for one call, locked to the selected teacher's configuration.
export function connectCall(stream:MediaStream, context:AudioContext, ticket:{token:string;model:string}, events:CallEvents) {
  const ws = new WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token='+encodeURIComponent(ticket.token));
  ws.binaryType = 'arraybuffer';
  let closed = false, ready = false, muted = false, ignoring = false;
  let student = '', teacher = '', cursor = 0;
  const players = new Set<AudioBufferSourceNode>();
  const mic = new AudioWorkletNode(context,'teacher-mic');
  const source = context.createMediaStreamSource(stream);
  const timeout = setTimeout(fail,8000);
  const clearPlayback = () => {
    for (const player of players) { player.onended = null; player.stop(); }
    players.clear();
    cursor = 0;
  };
  function flush() {
    if (student.trim() || teacher.trim()) events.transcript(student.trim(), teacher.trim());
    student = teacher = '';
  }
  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timeout);
    clearPlayback();
    mic.port.onmessage = null;
    mic.disconnect();
    source.disconnect();
    ws.close();
    flush();
  }
  function fail() {
    if (closed) return;
    close();
    events.disconnected();
  }
  function play(data:string, rate:number) {
    const bytes = Uint8Array.from(atob(data), c=>c.charCodeAt(0));
    const samples = new Int16Array(bytes.buffer);
    if (!samples.length) return;
    const buffer = context.createBuffer(1,samples.length,rate);
    const channel = buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++) channel[i]=samples[i]/32768;
    const node = context.createBufferSource();
    node.buffer = buffer;
    node.connect(context.destination);
    node.onended = () => {
      players.delete(node);
      if (!closed && !players.size) events.state('listening');
    };
    if (!players.size) events.state('speaking');
    players.add(node);
    cursor = Math.max(context.currentTime+0.015,cursor);
    node.start(cursor);
    cursor += buffer.duration;
  }
  ws.onopen = () => { if (!closed) ws.send(JSON.stringify({setup:{model:ticket.model}})); };
  ws.onerror = ws.onclose = fail;
  ws.onmessage = e => {
    if (closed) return;
    try {
      const message = JSON.parse(typeof e.data === 'string' ? e.data : new TextDecoder().decode(e.data));
      if (message.error) return fail();
      if (message.setupComplete && !ready) {
        ready = true;
        clearTimeout(timeout);
        source.connect(mic);
        mic.connect(context.destination); // silent output keeps the processor alive
        events.state('listening');
      }
      const content = message.serverContent;
      if (!content) return;
      if (content.interrupted) {
        clearPlayback();
        flush();
        ignoring = false;
        events.state('listening');
        events.caption('','');
      }
      if (content.inputTranscription?.text) {
        student += content.inputTranscription.text;
        events.caption(student,'');
      }
      if (!ignoring) {
        if (content.outputTranscription?.text) {
          teacher += content.outputTranscription.text;
          events.caption('',teacher);
        }
        for(const part of content.modelTurn?.parts ?? []) {
          const audio = part.inlineData;
          if (audio?.mimeType?.startsWith('audio/pcm') && audio.data)
            play(audio.data, Number(/rate=(\d+)/.exec(audio.mimeType)?.[1]) || 24000);
        }
      }
      if (content.turnComplete) {
        ignoring = false;
        flush();
        if (!players.size) events.state('listening');
      }
    } catch { fail(); }
  };
  mic.port.onmessage = ({data}) => {
    if (closed || muted || !ready || ws.readyState !== 1 || ws.bufferedAmount>32000) return;
    const audio = {mimeType:'audio/pcm;rate=16000',data:btoa(String.fromCharCode(...new Uint8Array(data)))};
    ws.send(JSON.stringify({realtimeInput:{audio}}));
  };
  return {
    close,
    mute(value:boolean) {
      muted = value;
      mic.port.postMessage(!value);
      if (value && ready && ws.readyState === 1) ws.send(JSON.stringify({realtimeInput:{audioStreamEnd:true}}));
    },
    interrupt() {
      ignoring = !!teacher || !!student;
      clearPlayback();
      events.state('listening');
    },
  };
}
