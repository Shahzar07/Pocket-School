import { NextRequest, NextResponse } from 'next/server';
import { enforceAiAccess } from '@/lib/api-guard';
import { isVoice } from '@/lib/speech/voices';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req:NextRequest) {
  const denied = await enforceAiAccess(req);
  if (denied) return denied;
  const body = await req.json().catch(()=>null);
  if (!isVoice(body?.voice) || typeof body?.script !== 'string' || !body.script.trim() ||
      body.script.length>1100 || !/^en(?:-|$)/i.test(body.language || 'en')) {
    return NextResponse.json({error:'Invalid speech request'},{status:400});
  }
  try {
    const {renderEnglish} = await import('@/lib/speech/native-kokoro');
    const pcm = await renderEnglish(body.script,body.voice,req.signal);
    return new Response(new Uint8Array(pcm),{headers:{
      'Content-Type':'audio/l16;rate=24000','Cache-Control':'private, no-store',
      'X-Teacher-Model':'kokoro-v1','X-Teacher-Voice':body.voice,
    }});
  } catch (e) {
    if (!req.signal.aborted) console.warn('Teacher synthesis unavailable',e instanceof Error ? e.name : 'Error');
    return NextResponse.json({error:'Local speech required'},{status:503});
  }
}
