/**
 * Where the site header stays away. Only surfaces that draw their own app
 * chrome are listed, so every page shows exactly one header.
 */

import { isBrandedLoginPath } from './institution-login';
import { isInstitutionJourneyPath } from './institution-journey';

const OWN_CHROME = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/onboarding',
  '/dashboard',
  '/admin',
  '/ai-studio',
  '/ai-teachers',
  '/reads',
  '/alerts',
  '/offer',
  '/p',
  '/results',
];

function under(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function hidesSiteHeader(pathname: string): boolean {
  if (!pathname) return false;
  if (OWN_CHROME.some(prefix => under(pathname, prefix))) return true;
  if (pathname.includes('/session')) return true;
  return isBrandedLoginPath(pathname) || isInstitutionJourneyPath(pathname);
}
