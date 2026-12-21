/** Honour only application routes after the normal account and onboarding checks. */
export function loginReturn(value: string | null): string | null {
  if (!value || !value.startsWith('/') || /[\\\u0000-\u001f]/.test(value) || value.startsWith('//')) return null;
  try {
    const url = new URL(value, 'https://local.invalid');
    if (url.origin !== 'https://local.invalid' || !/^\/(courses|join|ai-teachers|dashboard)(\/|$)/.test(url.pathname)) return null;
    if (/^\/dashboard\/admin(\/|$)/.test(url.pathname)) return null;
    return url.pathname + url.search + url.hash;
  } catch { return null; }
}
