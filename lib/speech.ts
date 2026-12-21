'use client';
import { PcmOutput } from './speech/pcm-output';
import { browserVoice } from './speech/browser-voice';

/**
 * Real-time speech for the AI teachers.
 *
 * The old path waited for the whole reply, sent all of it to TTS, waited for
 * the full WAV, then played it — several seconds of silence before a teacher
 * said a word. This speaks sentence by sentence while the reply is still
 * streaming, and fetches the next sentence's audio while the current one
 * plays, so speech starts after the first sentence and never stalls between
 * them.
 *
 * Every queued sentence belongs to a "turn". Stopping ends the turn: playback
 * halts, pending audio is discarded, `whenIdle()` resolves, and late sentences
 * from the old turn are ignored. That last part matters — without it an
 * interrupted teacher started talking again as the stream caught up.
 */

export interface SpeakerOptions {
  serverFirst?: boolean;
  request?: (url:string,init:RequestInit)=>Promise<Response>;
  voice?: string;
  style?: string;
  onUnavailable?: () => void;
  lang?: string;
  onSpeakingChange?: (speaking: boolean) => void;
}

/** Read simple LaTeX the way a teacher would say it, not symbol by symbol. */
export function latexToSpeech(tex: string): string {
  let t = tex;
  for (let i = 0; i < 3; i++) {
    t = t
      .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, ' $1 over $2 ')
      .replace(/\\sqrt\{([^{}]*)\}/g, ' root of $1 ');
  }
  return t
    .replace(/\^\{?2\}?/g, ' squared ')
    .replace(/\^\{?3\}?/g, ' cubed ')
    .replace(/\^\{([^{}]*)\}|\^(\w)/g, (_, a, b) => ` to the power ${a ?? b} `)
    .replace(/_\{([^{}]*)\}|_(\w)/g, (_, a, b) => ` sub ${a ?? b} `)
    .replace(/\\(times|cdot)/g, ' times ')
    .replace(/\\div/g, ' divided by ')
    .replace(/\\pm/g, ' plus or minus ')
    .replace(/\\(leq?|le)\b/g, ' less than or equal to ')
    .replace(/\\(geq?|ge)\b/g, ' greater than or equal to ')
    .replace(/\\neq?/g, ' not equal to ')
    .replace(/\\(pi|theta|alpha|beta|gamma|lambda|mu|sigma|Delta|delta|infty)/g, ' $1 ')
    .replace(/\\(left|right|,|;|!|quad)/g, ' ')
    .replace(/=/g, ' equals ')
    .replace(/</g, ' less than ').replace(/>/g, ' greater than ')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[{}\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Remove what should never be read aloud: board blocks, markdown, LaTeX. */
export function speakable(text: string): string {
  return text
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/\$\$([\s\S]*?)\$\$/g, (_, m) => ` ${latexToSpeech(m)} `)
    .replace(/\$([^$\n]*)\$/g, (_, m) => ` ${latexToSpeech(m)} `)
    .replace(/\\[()[\]]/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*#`_>|~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits a growing stream into speakable sentences. Very short fragments are
 * held back and joined to the next sentence: a TTS round-trip per "Great!"
 * would sound choppy and cost more.
 */
export class SentenceStream {
  private buf = '';
  private inFence = false;
  constructor(private emit: (sentence: string) => void, private minLength = 28) {}

  push(delta: string) {
    this.buf += delta;
    this.drain(false);
  }

  flush() {
    this.drain(true);
  }

  private drain(final: boolean) {
    // Never speak inside a ```QUIZ / ```PROBLEM block — skip it entirely.
    for (;;) {
      if (this.inFence) {
        const end = this.buf.indexOf('```');
        if (end === -1) { if (final) this.buf = ''; return; }
        this.buf = this.buf.slice(end + 3);
        this.inFence = false;
        continue;
      }
      const fence = this.buf.indexOf('```');
      const scan = fence === -1 ? this.buf : this.buf.slice(0, fence);
      const re = /[.!?…]["')\]]?(\s+|$)|\n{2,}/g;
      let cut = -1;
      let m: RegExpExecArray | null;
      while ((m = re.exec(scan))) {
        const end = m.index + m[0].length;
        if (end >= this.minLength && (m[1] !== '' || m[0].startsWith('\n') || final)) { cut = end; break; }
      }
      if (cut !== -1) {
        this.say(this.buf.slice(0, cut));
        this.buf = this.buf.slice(cut);
        continue;
      }
      if (fence !== -1) {
        this.say(this.buf.slice(0, fence));
        this.buf = this.buf.slice(fence + 3);
        this.inFence = true;
        continue;
      }
      if (final) { this.say(this.buf); this.buf = ''; }
      return;
    }
  }

  private say(raw: string) {
    const s = speakable(raw);
    if (s.length > 1) this.emit(s);
  }
}

type Media = Blob | Response | null;
interface Clip { text: string; audio?: Promise<Media> }

export class Speaker {
  private opts: SpeakerOptions;
  private pcm = new PcmOutput();
  private model = '';
  private choosing?: Promise<Media>;
  private clips = new Map<string, Blob>();
  private turn = 0;
  private queue: Clip[] = [];
  private playing = false;
  private current: HTMLAudioElement | null = null;
  private resolveCurrent: (() => void) | null = null;
  private idleWaiters: (() => void)[] = [];
  private controllers = new Set<AbortController>();
  private _speaking = false;

  constructor(opts: SpeakerOptions = {}) { this.opts = opts; }

  setOptions(opts: Partial<SpeakerOptions>) {
    if ((opts.voice && opts.voice !== this.opts.voice) || (opts.lang && opts.lang !== this.opts.lang)) {
      this.stop();
      this.model = '';
      this.clips.clear();
    }
    this.opts = { ...this.opts, ...opts };
  }

  get speaking() { return this._speaking; }
  /** True once audio is actually coming out of the speakers. */
  get audible() { return this.pcm.active || (!!this.current && !this.current.paused); }

  /** Start a fresh turn and return its id. */
  begin(): number {
    this.stop();
    return this.turn;
  }

  enqueue(text: string, turn = this.turn) {
    if (turn !== this.turn || !text.trim()) return;
    this.queue.push({ text });
    // Only prepare one sentence ahead, even when a full reply arrives at once.
    if (this.playing && this.queue.length === 1) this.queue[0].audio = this.fetchAudio(text);
    if (!this.playing) void this.pump(turn);
  }

  /** Resolves when everything queued for the current turn has been spoken. */
  whenIdle(): Promise<void> {
    if (!this.playing && this.queue.length === 0) return Promise.resolve();
    return new Promise(res => this.idleWaiters.push(res));
  }

  /** Stop speaking now and end the turn. */
  stop() {
    this.turn++;
    this.choosing = undefined;
    this.pcm.stop();
    this.queue = [];
    this.controllers.forEach(c => c.abort());
    this.controllers.clear();
    if (this.current) { this.current.pause(); this.current = null; }
    // Paused audio never fires 'ended' — resolve the waiter ourselves, or the
    // conversation loop waits forever. This was the voice-call freeze.
    this.resolveCurrent?.();
    this.resolveCurrent = null;
    this.playing = false;
    this.setSpeaking(false);
    this.flushIdle();
  }

  private setSpeaking(v: boolean) {
    if (this._speaking === v) return;
    this._speaking = v;
    this.opts.onSpeakingChange?.(v);
  }

  private flushIdle() {
    const w = this.idleWaiters;
    this.idleWaiters = [];
    w.forEach(r => r());
  }

  private async fetchAudio(text: string): Promise<Media> {
    const turn = this.turn;
    if (this.choosing) await this.choosing;
    if (turn !== this.turn) return null;
    const cached = this.clips.get(text);
    if (cached) return cached;
    const request = this.requestAudio(text,turn);
    // Don't let the lookahead choose a different model while the first
    // request is negotiating the voice for this conversation.
    if (!this.model) this.choosing = request;
    const result = await request;
    if (this.choosing === request) this.choosing = undefined;
    return result;
  }

  private remember(text:string, blob:Blob, turn:number) {
    if (turn !== this.turn || blob.size > 2_000_000 || !blob.size) return;
    if (this.clips.size >= 12) this.clips.delete(this.clips.keys().next().value!);
    this.clips.set(text,blob);
  }

  private async requestAudio(text:string, turn:number): Promise<Media> {
    const ctrl = new AbortController();
    this.controllers.add(ctrl);
    const {voice='Kore',lang,style,request,serverFirst} = this.opts;
    const englishTeacher = serverFirst && /^en(?:-|$)/i.test(lang || 'en');
    const local = async () => {
      const blob = await browserVoice(text,voice,lang,ctrl.signal);
      if (blob && turn === this.turn) {
        this.model = 'local';
        this.remember(text,blob,turn);
      }
      return blob;
    };
    let streaming = false;
    try {
      if (this.model === 'local') return await local();
      if (!serverFirst && !this.model) {
        const data = await local();
        if (data || ctrl.signal.aborted) return data;
      }
      const endpoint = englishTeacher ? '/api/ai/teacher-speech' : '/api/ai/audio';
      const send = () => (request ?? fetch)(endpoint, {
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({script:text,voice,style,language:lang,teacherAudio:!!serverFirst,model:this.model}),
        signal:ctrl.signal,
      });
      let res = await send();
      if (englishTeacher && [502,504].includes(res.status) && !ctrl.signal.aborted) {
        await res.body?.cancel();
        res = await send();
      }
      const type = res.headers.get('content-type') ?? '';
      if (res.ok && type.startsWith('audio/') && turn === this.turn) {
        const selected = res.headers.get('X-Teacher-Model') || 'server';
        if (this.model && this.model !== selected) return null;
        if (selected === 'kokoro-v1') {
          if (res.headers.get('X-Teacher-Voice') !== voice) throw Error('Incorrect teacher');
          const clip = await res.blob();
          if (!clip.size || clip.size % 2 || turn !== this.turn) throw Error('Incomplete speech');
          this.model = selected;
          this.remember(text,clip,turn);
          return clip;
        }
        this.model = selected;
        if (type.startsWith('audio/l16') && res.body) {
          streaming = true;
          const copy = res.clone();
          void copy.blob().then(blob => this.remember(text,blob,turn)).catch(()=>{})
            .finally(()=>this.controllers.delete(ctrl));
          return res;
        }
        const blob = await res.blob();
        this.remember(text,blob,turn);
        return blob;
      }
    } catch { /* closed request or offline */ }
    finally { if (!streaming) this.controllers.delete(ctrl); }
    if (serverFirst && (!this.model || this.model === 'kokoro-v1') && !ctrl.signal.aborted) {
      this.controllers.add(ctrl);
      try { return await local(); }
      finally { this.controllers.delete(ctrl); }
    }
    return null;
  }

  private async pump(turn: number) {
    this.playing = true;
    while (this.queue.length && turn === this.turn) {
      const clip = this.queue.shift()!;
      const pending = clip.audio ?? this.fetchAudio(clip.text);
      const next = this.queue[0];
      if (next && !next.audio) next.audio = this.fetchAudio(next.text);
      const blob = await pending;
      if (turn !== this.turn) return;
      const played = blob && (blob instanceof Response || blob.type.startsWith('audio/l16')
        ? await this.pcm.play(blob instanceof Response ? blob : new Response(blob), () => this.setSpeaking(true))
        : await this.playBlob(blob));
      if (turn === this.turn) this.setSpeaking(false);
      if (!played && turn === this.turn) {
        this.stop();
        this.opts.onUnavailable?.();
        return;
      }
    }
    if (turn !== this.turn) return;
    this.playing = false;
    this.setSpeaking(false);
    this.flushIdle();
  }

  private playBlob(blob: Blob): Promise<boolean> {
    return new Promise(resolve => {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      this.current = audio;
      const done = (played = false) => {
        if (this.resolveCurrent !== done) return;
        URL.revokeObjectURL(url);
        if (this.current === audio) this.current = null;
        this.resolveCurrent = null;
        resolve(played);
      };
      this.resolveCurrent = done;
      audio.onplaying = () => { if (this.current === audio) this.setSpeaking(true); };
      audio.onended = () => done(true);
      audio.onerror = () => done();
      audio.play().catch(() => done());
    });
  }
}
