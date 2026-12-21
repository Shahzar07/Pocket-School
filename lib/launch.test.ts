import assert from 'node:assert/strict';
import test from 'node:test';
import { retainPlacedImages, appendImageMarkdown } from './lesson-body';
import { visualPublishErrors, emptyVisualBlock, VISUAL_BLOCK_IDS } from './visual-blocks';
import { parseStripeEvent } from './payments/stripe-events';
import { subscriptionItem } from './payments/catalog';
import { seedPricing, quoteAddon } from './pricing';
import { PLANS } from './marketing/plan-copy';

test('partial AI rewrite keeps only missing placements, including full-page art', () => {
  const a = { alt: 'Leaf', src: 'https://example.org/a.jpg' };
  const b = { alt: 'Stem', src: 'https://example.org/b.jpg', caption: 'Cross section', fullBleed: true };
  const text = appendImageMarkdown(appendImageMarkdown('Lesson', a), b);
  const generated = appendImageMarkdown('New lesson', { ...a, alt: 'A leaf' });
  const result = retainPlacedImages(text, generated);
  assert.equal(result, appendImageMarkdown(generated, b));
  assert.equal(retainPlacedImages(text, result), result);
  assert.equal(retainPlacedImages(text, '  '), text);
  assert.equal(retainPlacedImages('No placements', 'Summary'), 'Summary');
});
test('every enabled visual requires a media source even with descriptive text', () => {
  for (const id of VISUAL_BLOCK_IDS) {
    const block = emptyVisualBlock(id);
    block.alt = 'Illustration';
    if (block.kind === 'comic') block.panels = [];
    else if (block.kind === 'gallery') block.items = [];
    const lesson = { blocksOrder: [id], visualBlocks: [block] };
    assert.match(visualPublishErrors(lesson).join(' '), /media file/);
    const image = { alt: 'Illustration', src: 'https://example.org/a.jpg' };
    if (block.kind === 'comic') block.panels = [image];
    else if (block.kind === 'gallery') block.items = [image];
    else block.src = image.src;
    assert.deepEqual(visualPublishErrors(lesson), []);
  }
});
test('unlinked catalogue checkout is ignored, unified checkout resolves to one order', () => {
  const metadata = { kind: 'plan', id: 'igcse_alevel', interval: 'annual', currency: 'USD' };
  const event = { id: 'evt_fixture', type: 'checkout.session.completed', data: { object: { metadata } } };
  assert.equal(parseStripeEvent(event).type, 'ignored');
  const linked = parseStripeEvent({ ...event, data: { object: { metadata: { checkoutId: 'order_123' } } } });
  assert.equal(linked.type, 'unified_paid');
  if (linked.type === 'unified_paid') assert.equal(linked.checkoutId, 'order_123');
});
test('only configured plans are sold and the legacy Live rate is recognised', () => {
  const config = seedPricing();
  assert.equal(quoteAddon(config, 'et_ai_live', 'USD')?.amount, 49);
  assert.equal(subscriptionItem('preview', 'month'), null);
  for (const plan of PLANS.filter(p => p.tier > 0)) {
    for (const interval of ['month', 'year'] as const) {
      const item = subscriptionItem(plan.id, interval);
      if (plan.id === 'primary_secondary' || plan.id === 'professional') {
        assert.equal(item, null);
        continue;
      }
      assert.equal(item?.unitAmount, interval === 'year' ? 708 : 79);
      assert.equal(item?.sku, plan.id);
      assert.equal(item?.interval, interval);
    }
  }
});

import { loginReturn } from './login-return';
test('return after login keeps the order or lesson and rejects external and staff URLs', () => {
  for (const path of ['/courses/math', '/dashboard/checkout?sku=llb&interval=year', '/join/class/123', '/ai-teachers/etc/session']) {
    assert.equal(loginReturn(path), path);
  }
  for (const path of [null, 'https://other.test', '//other.test', '/dashboard/../admin', '/dashboard/admin/users', '/login']) {
    assert.equal(loginReturn(path), null);
  }
});

import { studioLessonStatus } from './course-builder';
test('only selected drafts are released and a later save preserves the release', () => {
  const original = { id: 'x', moduleId: 'm', courseId: 'c', order: 1, title: 't', status: studioLessonStatus({}, 'draft') };
  assert.equal(original.status, 'draft');
  assert.equal(studioLessonStatus({ original }, 'publish'), 'draft');
  assert.equal(studioLessonStatus({ original, publishDraft: true }, 'draft'), 'draft');
  original.status = studioLessonStatus({ original, publishDraft: true }, 'publish');
  assert.equal(original.status, 'published');
  assert.equal(studioLessonStatus({ original }, 'draft'), 'published');
  for (const status of ['in_review', 'approved', 'archived', undefined] as const) {
    assert.equal(studioLessonStatus({ original: { ...original, status }, publishDraft: true }, 'publish'), status);
  }
});
