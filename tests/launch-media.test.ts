// Use a disposable local Firestore instance. This tests persistence, not client permissions.
import assert from 'node:assert/strict';
import test from 'node:test';
import { adminDb } from '../lib/firebase-admin';
import { studioLessonStatus } from '../lib/course-builder';
import { appendImageMarkdown, lessonBodyPatch, readLessonBody, retainPlacedImages } from '../lib/lesson-body';
import type { Lesson } from '../lib/db';

test('a lesson rewrite and reload retain repeated artwork, an unused image and ordered scenes', async () => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080', 'Local Firestore emulator required');
  const course = adminDb().collection('courses').doc();
  const ref = course.collection('modules').doc('test').collection('lessons').doc();
  const image = { id: 'leaf', alt: 'Leaf', width: 600, height: 300, src: 'https://example.org/leaf.png' };
  const inset = { ...image, caption: 'Detail', fullBleed: true };
  const other = { ...image, id: 'bark', alt: 'Bark', src: 'https://example.org/bark.png' };
  const body = appendImageMarkdown(appendImageMarkdown('Botany', image), inset);
  const lesson: Lesson = {
    id: ref.id, courseId: course.id, moduleId: 'test', title: 'Leaves', order: 1,
    status: studioLessonStatus({}, 'draft'), mediaLibrary: [image, other],
    videoConfig: { sceneImages: ['one', '', 'three'] },
    aiOutputs: { text: body, videoScript: 'Three scenes' },
  };
  try {
    await ref.create(lesson);
    const original = (await ref.get()).data() as Lesson;
    const rewrite = appendImageMarkdown('New explanation', inset);
    const revised = retainPlacedImages(readLessonBody(original), rewrite);
    assert.equal(revised, appendImageMarkdown(rewrite, image));
    assert.equal(retainPlacedImages(body, revised), revised);
    await ref.update({
      ...lessonBodyPatch(original, revised),
      status: studioLessonStatus({ original }, 'publish'),
    });
    const saved = (await ref.get()).data() as Lesson;
    assert.equal(saved.status, 'draft');
    assert.equal(readLessonBody(saved), revised);
    assert.equal(saved.contentSources?.[0].value, revised);
    assert.ok(!revised.includes(other.src));
    assert.deepEqual(saved.mediaLibrary, lesson.mediaLibrary);
    assert.deepEqual(saved.videoConfig, lesson.videoConfig);
    assert.equal(saved.aiOutputs?.videoScript, lesson.aiOutputs?.videoScript);
    await ref.update({ status: studioLessonStatus({ original: saved, publishDraft: true }, 'publish') });
    assert.equal((await ref.get()).data()?.status, 'published');
  } finally {
    await ref.delete();
  }
});
