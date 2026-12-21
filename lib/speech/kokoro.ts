import { narrators, type TeacherVoice } from './voices';

/** Send only narration text to the operator's private Kokoro-FastAPI service. */
export async function synthesizeEnglish(
  input: string, name: TeacherVoice, language: string, signal: AbortSignal,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Response | null> {
  const endpoint = env.KOKORO_SPEECH_URL?.trim();
  if (!endpoint || !/^en(?:-|$)/i.test(language) || !input.trim()) return null;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' &&
        !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) return null;
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (env.KOKORO_API_KEY) headers.set('Authorization', 'Bearer ' + env.KOKORO_API_KEY);
    const response = await fetch(url, {
      method: 'POST', headers, redirect: 'error', cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
      body: JSON.stringify({ model: 'kokoro', input, ...narrators[name], response_format: 'mp3' }),
    });
    if (response.ok && response.body && response.headers.get('content-length') !== '0' &&
        /^audio\/(mpeg|mp3|wav|x-wav)(;|$)/i.test(response.headers.get('content-type') ?? '')) {
      return new Response(response.body, { headers: {
        'Content-Type': response.headers.get('content-type')!, 'Cache-Control': 'private, no-store',
      } });
    }
    await response.body?.cancel();
  } catch { /* Never include spoken text, keys or private URLs in logs. */ }
  return null;
}
