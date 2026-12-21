// Queue small, contiguous PCM fragments on the Web Audio clock. Preserve
// an odd trailing byte when a transport chunk splits a 16-bit sample.
export class PcmOutput {
  private context: AudioContext | null = null;
  private cancel?: () => void;
  active = false;

  stop() {
    this.cancel?.();
    this.cancel = undefined;
    this.active = false;
    void this.context?.close().catch(()=>{});
    this.context = null;
  }

  async play(response: Response, started: () => void): Promise<boolean> {
    const reader = response.body!.getReader();
    const nodes = new Set<AudioBufferSourceNode>();
    let stopped = false, end = 0, odd = -1;
    let drain = () => {};
    this.cancel = () => {
      stopped = true;
      for (const node of nodes) { node.onended = null; node.stop(); }
      void reader.cancel().catch(()=>{});
      drain();
    };
    try {
      const ctx = this.context ??= new AudioContext();
      if (ctx.state === 'suspended') await ctx.resume();
      while (!stopped) {
        const {value,done} = await reader.read();
        if (done || stopped) break;
        const size = value.length + Number(odd !== -1);
        const bytes = new Uint8Array(size);
        if (odd !== -1) bytes[0] = odd;
        bytes.set(value, size-value.length);
        odd = size%2 ? bytes[size-1] : -1;
        if (size < 2) continue;
        const samples = new Int16Array(bytes.buffer,0,Math.floor(size/2));
        const buffer = ctx.createBuffer(1,samples.length,24000);
        const out = buffer.getChannelData(0);
        for (let i=0;i<samples.length;i++) out[i]=samples[i]/32768;
        const node = ctx.createBufferSource();
        node.buffer = buffer;
        node.connect(ctx.destination);
        nodes.add(node);
        node.onended = () => { nodes.delete(node); if (!nodes.size) drain(); };
        const at = Math.max(end,ctx.currentTime+0.018);
        node.start(at);
        if (!end) { this.active=true; started(); }
        end = at + buffer.duration;
      }
      if (!stopped && nodes.size) await new Promise<void>(resolve=>{drain=resolve;});
      return !stopped && end>0 && odd===-1;
    } catch { return false; }
    finally {
      if (!stopped) { this.active=false; this.cancel=undefined; }
      reader.releaseLock();
    }
  }
}
