import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AI_TEACHERS, ET_AI_TUTOR } from '../ai-teachers';
import { Speaker } from '../speech';
import { synthesizeEnglish } from './kokoro';
import { isVoice, narrators, teacherVoices } from './voices';
import { capabilityNotices, providerStatus } from './capabilities';

test('every teacher has an explicit profile and the two demo tutors sound different', () => {
  for (const t of [...AI_TEACHERS, ET_AI_TUTOR]) {
    assert.equal(teacherVoices[t.id], t.voice);
    assert.ok(isVoice(t.voice));
    assert.ok(narrators[t.voice].voice);
  }
  assert.notEqual(teacherVoices['et-maths'], teacherVoices['et-physics']);
  assert.equal(isVoice('__proto__'), false);
  assert.equal(isVoice('constructor'), false);
});

const env = { NODE_ENV: 'test', KOKORO_SPEECH_URL: 'https://voices.invalid/v1/audio/speech', KOKORO_API_KEY: 'test' } as const;
test('Kokoro works without Gemini and does not receive non-English requests or insecure requests', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('sample', { headers: { 'content-type': 'audio/mpeg' } }));
  const signal = new AbortController().signal;
  assert.equal(await synthesizeEnglish('Bonjour', 'Kore', 'fr', signal, env), null);
  assert.equal(await synthesizeEnglish('Hi', 'Kore', 'en', signal, { ...env, KOKORO_SPEECH_URL: 'http://example.org' }), null);
  assert.equal(fetch.mock.callCount(), 0);
  const res = await synthesizeEnglish('One step.', 'Fenrir', 'en-GB', signal, env);
  assert.equal(await res?.text(), 'sample');
  const init = fetch.mock.calls[0].arguments[1] as RequestInit;
  assert.equal(JSON.parse(String(init.body)).voice, 'am_fenrir');
  assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer test');
  assert.equal(capabilityNotices(providerStatus(env)).some(n => n.includes('Teacher audio')), false);
});

test('provider error and malformed media do not masquerade as playable speech', async t => {
  const signal = new AbortController().signal;
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: true }));
  assert.equal(await synthesizeEnglish('Hello', 'Puck', 'en', signal, env), null);
});

test('failed playback ends the turn once without a device voice or stale sentences', async t => {
  let failures = 0;
  const f = t.mock.method(globalThis, 'fetch', async () => Response.json({ fallback: true }));
  const speaker = new Speaker({ onUnavailable: () => { failures++; } });
  const id = speaker.begin();
  speaker.enqueue('First sentence.', id);
  await speaker.whenIdle();
  speaker.enqueue('Stale ending.', id);
  assert.equal(failures, 1);
  assert.equal(f.mock.callCount(), 1);
  assert.equal(speaker.speaking, false);
});

test('interrupting a pending teacher never starts a late reply', async t => {
  let failed = false;
  t.mock.method(globalThis, 'fetch', async () => Response.json({ fallback: true }));
  const speaker = new Speaker({ onUnavailable: () => { failed = true; } });
  speaker.enqueue('Stop here.');
  const done = speaker.whenIdle();
  speaker.stop();
  await done;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(failed, false);
});
