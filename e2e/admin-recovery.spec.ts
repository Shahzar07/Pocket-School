import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Render the production desk and its tile components with a controlled account and API.
// Child widgets have separate data sources and are exercised by their own specs.
test('admin shortcuts survive a failed read and recover at phone and laptop widths', async ({ page }) => {
  const mocks: Record<string, string> = {
    'next/link': 'export default ({children,...props}) => <a {...props}>{children}</a>',
    '@/hooks/use-auth': "export const useAuthSTORE = () => ({profile: {name:'Morgan Taylor'}})",
    '@/lib/api-client': "export const authedFetch = async path => {const r = await fetch(path); if(!r.ok) throw Error(); return r.json()}",
    '@/components/safety/safeline-banner': 'export const SafeLineBanner = () => null',
    '@/components/admin/action-centre/action-centre-widget': 'export const ActionCentreWidget = () => null',
  };
  const bundle = await build({
    stdin: { contents: `
      import { createRoot } from 'react-dom/client';
      import { AdminDesk } from './components/admin/desk';
      createRoot(document.querySelector('main')).render(<AdminDesk view="home" />);`,
      loader: 'tsx', resolveDir: process.cwd() },
    bundle: true, write: false, jsx: 'automatic', platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [{
      name: 'desk-fixture',
      setup(builder) {
        builder.onResolve({ filter: /.*/ }, ({ path }) => {
          if (path === '@/components/dashboard') return { path: resolve('components/dashboard/cards.tsx') };
          if (mocks[path]) return { path, namespace: 'mock' };
        });
        builder.onLoad({ filter: /.*/, namespace: 'mock' }, ({path}) => ({
          contents: mocks[path], loader: 'tsx', resolveDir: process.cwd(),
        }));
      },
    }],
  });
  let attempts = 0;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/') return route.fulfill({
      contentType: 'text/html', body: '<main style="padding:16px"></main>',
    });
    if (url.pathname === '/api/admin/desk') {
      if (!attempts++) return route.fulfill({ status: 500, json: {} });
      return route.fulfill({ json: { staffRole: 'admin', scope: 'East school', kpis: { signups: 23, active: 147, slaBreaches: 0 } } });
    }
    return route.abort();
  });
  await page.goto('http://localhost/');
  const compiled = resolve(process.env.NEXT_DIST_DIR || '.next-e2e', 'static/css/app/layout.css');
  const css = readFileSync(existsSync(compiled) ? compiled : 'app/poket-system.css', 'utf8');
  await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const shortcuts = page.getByRole('region', { name: 'School management' });
  await expect(shortcuts.getByRole('link')).toHaveCount(4);
  for (const href of ['curriculum', 'courses', 'users', 'institutions']) {
    await expect(shortcuts.locator('a[href="/dashboard/admin/' + href + '"]')).toBeVisible();
  }
  await expect(page.getByRole('alert')).toContainText('could not be loaded');
  await expect(page.getByText('0', {exact:true})).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText(/East school/)).toBeVisible();
  await expect(page.getByText('147', {exact:true})).toBeVisible();
  await expect(page.getByRole('link', {name:/Safety Desk/})).toHaveCount(1);
  for (const width of [360, 1280]) {
    await page.setViewportSize({width, height: 850});
    await expect(shortcuts).toBeVisible();
    await expect(page.locator('header h1')).toContainText('Morgan');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
