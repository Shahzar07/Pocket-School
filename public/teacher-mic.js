// 40 ms mono PCM packets. The audio context handles hardware resampling.
class TeacherMic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Int16Array(640);
    this.offset = 0;
    this.enabled = true;
    this.port.onmessage = ({data}) => { this.enabled = data; this.offset = 0; };
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel || !this.enabled) return true;
    for (const sample of channel) {
      this.buffer[this.offset++] = Math.max(-32768,Math.min(32767,Math.round(sample*32768)));
      if (this.offset === this.buffer.length) {
        this.port.postMessage(this.buffer.buffer,[this.buffer.buffer]);
        this.buffer = new Int16Array(640);
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor('teacher-mic',TeacherMic);
