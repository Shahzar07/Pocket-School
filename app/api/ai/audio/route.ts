import { streamNarration, STREAM_MODEL } from '@/lib/speech/streaming-tts';
import { synthesizeEnglish } from '@/lib/speech/kokoro';
import { isVoice, type TeacherVoice } from '@/lib/speech/voices';
import { enforceAiAccess } from '@/lib/api-guard';
import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export const maxDuration = 60;

/** Gemini TTS returns raw 16-bit PCM at 24 kHz mono — wrap it in a WAV
 * container so browsers can play it natively. */
function pcmToWav(pcm: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

/** Strip markdown so the voice doesn't read symbols aloud. */
function cleanForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\[VISUAL:[^\]]*\]/gi, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\$\$?[^$]*\$\$?/g, (m) => m.replace(/[\\${}^_]/g, ' '))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Prebuilt Gemini TTS voices. Each AI teacher is pinned to one of these so
 * students can recognise who is speaking without looking at the screen. */
const TTS_MODELS = ['gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'];

export async function POST(req: NextRequest) {
  const denied = await enforceAiAccess(req);
  if (denied) return denied;
  let teacherAudio = false;
  let pinned = '';
  let script = '';
  let voice: TeacherVoice = 'Kore';
  let language = 'en';
  let style = '';
  /** Two-voice podcast: lines tagged A/B, each read by its own voice. */
  let dialogue: { speaker: 'A' | 'B'; text: string }[] | null = null;
  let voices: { A: string; B: string } = { A: 'Kore', B: 'Puck' };
  try {
    const body = await req.json();
    teacherAudio = body.teacherAudio === true && !body.dialogue;
    if (teacherAudio && typeof body.model === 'string') pinned = body.model;
    if (Array.isArray(body.dialogue) && body.dialogue.length) {
      dialogue = body.dialogue
        .slice(0, 40)
        .map((l: { speaker?: string; text?: string }) => ({ speaker: l.speaker === 'B' ? 'B' : 'A', text: String(l.text ?? '').slice(0, 800) }))
        .filter((l: { text: string }) => l.text.trim());
      const pick = (v: unknown, d: string) => (isVoice(v) ? v : d);
      voices = { A: pick(body.voices?.A, 'Kore'), B: pick(body.voices?.B, 'Puck') };
      script = dialogue!.map(l => l.text).join(' ');
    } else {
      script = (body.script ?? '').toString();
    }
    if (isVoice(body.voice)) voice = body.voice;
    if (typeof body.language === 'string') language = body.language;
    style = (body.style ?? '').toString().slice(0, 300);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (!script.trim()) return NextResponse.json({ error: 'script is required' }, { status: 400 });

  const spoken = cleanForSpeech(script).slice(0, 6000);
  if (!teacherAudio && !dialogue && process.env.KOKORO_SPEECH_URL) {
    const audio = await synthesizeEnglish(spoken, voice, language, req.signal);
    if (audio) return audio;
    if (req.signal.aborted) return new Response(null, { status: 499 });
    // Do not change a teacher's identity mid-reply if the English service fails.
    if (/^en(?:-|$)/i.test(language)) return NextResponse.json({ fallback: true, reason: 'Narration unavailable' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ fallback: true, reason: 'TTS not configured' });
  }

  if (teacherAudio && (!pinned || pinned === STREAM_MODEL)) {
    const audio = await streamNarration(apiKey,spoken,voice,style,req.signal);
    if (audio) return audio;
    if (req.signal.aborted) return new Response(null,{status:499});
    if (pinned) return NextResponse.json({error:'Voice interrupted'},{status:503});
  }

  // Style direction goes in as an instruction prefix, which the TTS model
  // interprets as delivery guidance rather than content to read out.
  const twoVoices = !!dialogue && dialogue.some(l => l.speaker === 'B');
  const text = twoVoices
    ? `Read this revision podcast as a natural, warm conversation between Host and Guest:\n${dialogue!
        .map(l => `${l.speaker === 'B' ? 'Guest' : 'Host'}: ${cleanForSpeech(l.text)}`)
        .join('\n')}`.slice(0, 7000)
    : `${style || 'Read naturally, as a friendly teacher speaking to one learner. Pause between steps and vary your emphasis.'}\n\nSay this:\n${spoken}`;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const speechConfig = twoVoices
      ? {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: [
              { speaker: 'Host', voiceConfig: { prebuiltVoiceConfig: { voiceName: voices.A } } },
              { speaker: 'Guest', voiceConfig: { prebuiltVoiceConfig: { voiceName: voices.B } } },
            ],
          },
        }
      : { voiceConfig: { prebuiltVoiceConfig: { voiceName: dialogue ? voices.A : voice } } };
    // Preview voices are renamed and retired without much notice. Try each
    // name in turn before reporting that narration is unavailable.
    let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
    let lastError: unknown = null;
    let selected = '';
    for (const model of TTS_MODELS) {
      if (pinned && model !== pinned) continue;
      try {
        response = await ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts: [{ text }] }],
          config: { responseModalities: ['AUDIO'], speechConfig, abortSignal:req.signal },
        });
        selected = model;
        break;
      } catch (err) {
        lastError = err;
        const message = err instanceof Error ? err.message : String(err);
        if (!/404|not found|not supported|deprecat|INVALID_ARGUMENT|400/i.test(message)) break;
      }
    }
    if (!response) throw lastError ?? new Error('TTS failed');

    const b64 = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData)?.inlineData?.data;
    if (!b64) {
      return NextResponse.json({ fallback: true, reason: 'No audio returned by provider' });
    }

    const wav = pcmToWav(Buffer.from(b64, 'base64'));

    // Stream the WAV so large responses aren't buffered (Vercel 4.5 MB limit
    // applies only to buffered bodies).
    const stream = new ReadableStream({
      start(controller) {
        const CHUNK = 256 * 1024;
        for (let i = 0; i < wav.length; i += CHUNK) {
          controller.enqueue(wav.subarray(i, i + CHUNK));
        }
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'audio/wav',
        'X-Teacher-Model': selected,
        'Content-Length': String(wav.length),
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: any) {
    console.error('[ai/audio]', err?.message || err);

    return NextResponse.json({ fallback: true, reason: 'TTS failed' });
  }
}
