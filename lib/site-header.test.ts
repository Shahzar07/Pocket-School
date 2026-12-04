import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hidesSiteHeader } from './site-header';

test('pages without their own chrome get the site header', () => {
  for (const path of ['/', '/courses', '/pricing', '/blog', '/studio', '/studio/essays', '/teacher-studio', '/preview/goals', '/a/kolej-utama', '/pages', '/programmes']) {
    assert.equal(hidesSiteHeader(path), false, path);
  }
});

test('surfaces that draw their own bar never get a second header', () => {
  for (const path of ['/dashboard', '/dashboard/student', '/login', '/signup', '/ai-studio', '/ai-teachers/et-english/session', '/reads', '/reads/library', '/offer', '/a/kolej-utama/login']) {
    assert.equal(hidesSiteHeader(path), true, path);
  }
});
