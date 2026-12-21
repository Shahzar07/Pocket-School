import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capabilityNotices, providerStatus } from './capabilities';

test('placeholder keys count as missing and learner notices hide configuration details', () => {
  const status = providerStatus({
    OPENROUTER_API_KEY: 'your_key',
    GEMINI_API_KEY: '',
    SPEECH_API_KEY: 'sk-real',
  });
  assert.deepEqual(status, { openrouter: false, gemini: false, kokoro: false, speech: true });
  const notes = capabilityNotices(status);
  assert.equal(notes.some(note => note.includes('ET AI')), true);
  assert.ok(notes.every(note => !note.includes('API_KEY')));
  assert.equal(notes.some(note => note.includes('Teacher audio')), true);
  assert.equal(notes.some(note => note.includes('Voice notes')), false);
});
