import { test, expect } from '@playwright/test';
import { build } from 'esbuild';

// Exercise the actual player with deterministic images, no account or paid AI calls.
test('saved scenes survive a failed middle frame, retry, navigation and remount', async ({ page }) => {
  const bundle = await build({
    stdin: {
      contents: `
        import { createRoot } from 'react-dom/client';
        import { VideoPlayer } from './components/video-player';
        const root = createRoot(document.querySelector('main'));
        const script = ['Root', 'Stem', 'Leaf'].map((name, i) =>
          '## Scene ' + (i+1) + ': ' + name + '\\n[VISUAL: Draw a ' + name + ']\\nHere is the ' + name + '.'
        ).join('\\n');
        window.renderLesson = (key, images) => root.render(<VideoPlayer key={key} initialImages={images} script={script} />);
      `,
      loader: 'tsx', resolveDir: process.cwd(),
    },
    bundle: true, write: false, jsx: 'automatic', platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const calls: string[] = [];
  const frames = ['root', 'stem', 'leaf'].map(name => '/art/' + name + '.svg');
  await page.route('**/*', route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<main></main>' });
    if (url.pathname === '/api/ai/scene-image') {
      calls.push(req.postDataJSON().title);
      return route.fulfill({ json: calls.length === 1 ? { fallback: true } : { image: frames[1] } });
    }
    if (frames.includes(url.pathname)) return route.fulfill({
      contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="70"><rect width="120" height="70"/></svg>',
    });
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto('http://localhost/');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const render = (key: number, art: string[]) => page.evaluate(({ key, art }) => {
    (window as unknown as { renderLesson: (key: number, images: string[]) => void }).renderLesson(key, art);
  }, { key, art });
  await render(1, [frames[0], '', frames[2]]);
  await expect.poll(() => calls.length).toBe(1);
  await expect(page.getByRole('status')).toHaveText('2 of 3 visuals ready');
  await expect(page.locator('img').first()).toHaveAttribute('src', frames[0]);
  await page.locator('summary').click();
  await expect(page.locator('details img')).toHaveAttribute('src', frames[0]);
  await expect(page.locator('details')).toContainText('Here is the Root.');
  await page.locator('summary').click();
  await page.getByRole('button', { name: 'Retry missing visuals' }).click();
  await expect(page.getByRole('status')).toHaveText('3 of 3 visuals ready');
  expect(calls).toEqual(['Stem', 'Stem']);
  for (const src of frames.slice(1)) {
    await page.getByRole('button', { name: 'Next scene' }).click();
    await expect(page.locator('img[src="' + src + '"]')).toBeVisible();
  }
  await render(2, frames);
  await expect(page.locator('img').first()).toHaveAttribute('src', frames[0]);
  await page.waitForTimeout(650);
  expect(calls).toHaveLength(2);
  await render(3, ['/broken.svg', frames[1], frames[2]]);
  await expect(page.getByRole('button', { name: 'Retry missing visuals' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('2 of 3 visuals ready');
});

test('partial narration retries only missing audio and a failed clip stays on its scene', async ({ page }) => {
  const bundle = await build({
    stdin: {
      contents: `
        import { createRoot } from 'react-dom/client';
        import { VideoPlayer } from './components/video-player';
        const script = '## Scene 1: Root\\nHere is the root.\\n## Scene 2: Leaf\\nHere is the leaf.';
        createRoot(document.querySelector('main')).render(<VideoPlayer autoGenerate={false} script={script} />);
      `,
      loader: 'tsx', resolveDir: process.cwd(),
    },
    bundle: true, write: false, jsx: 'automatic', platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const calls: string[] = [];
  await page.route('**/*', route => {
    if (route.request().url().endsWith('/api/ai/audio')) {
      calls.push(route.request().postDataJSON().script);
      if (calls.length === 2) return route.fulfill({ json: { fallback: true } });
      return route.fulfill({ contentType: 'audio/wav', body: 'invalid audio' });
    }
    return route.fulfill({ contentType: 'text/html', body: '<main></main>' });
  });
  await page.goto('http://localhost/');
  await page.evaluate(() => Object.defineProperty(window, 'speechSynthesis', { value: undefined }));
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.getByText('Generate voice', { exact: true }).click();
  await expect(page.getByText('AI narration incomplete')).toBeVisible();
  await page.getByText('Retry voice', { exact: true }).last().click();
  await expect(page.getByText('AI narration ready')).toBeVisible();
  expect(calls).toHaveLength(3);
  expect(calls[2]).toBe(calls[1]);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByText('Audio unavailable · captions only')).toBeVisible();
  await expect(page.getByText('Scene 1 of 2')).toBeVisible();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByText('AI narration incomplete')).toBeVisible();
});
