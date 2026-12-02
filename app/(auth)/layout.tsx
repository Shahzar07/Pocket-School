'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '@/components/language-switcher';
import { AcademyLockup } from '@/components/academy-lockup';
import { PoketMark } from '@/components/poket-wordmark';
import { useWhiteLabel } from '@/components/white-label-provider';
import './auth.css';

/** Exam boards the courses align with, shown as monograms in the proof card. */
const BOARDS = [
  { mark: 'C', name: 'Cambridge International' },
  { mark: 'E', name: 'Pearson Edexcel' },
  { mark: 'O', name: 'Oxford AQA' },
  { mark: 'IB', name: 'IB Diploma' },
];

/**
 * A framed glass card on a soft blue sky. Left: the art panel, a light wash
 * with the Poket name and a glass sphere half under frosted glass. Right: the
 * form on a quiet panel, and a proof card under it.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { branding } = useWhiteLabel();
  const white = branding.isWhiteLabel;
  const accent = white && /^#[0-9a-fA-F]{6}$/.test(branding.primaryColor ?? '') ? branding.primaryColor : undefined;
  const name = white ? branding.displayName : 'Poket';

  return (
    <div className="poket-auth pk-auth" style={{ fontFamily: 'var(--font-institution, var(--font-sans))' }}>
      <div className="pk-sky" aria-hidden="true" />

      <div className="pk-frame">
        <aside className="pk-art" aria-label={t('auth.subtitle')}>
          <div className="pk-art__wash" aria-hidden="true" />
          <Link href="/" className="pk-art__brand" aria-label={name}>
            <PoketMark className="h-6 w-6" />
            <span>{name}</span>
          </Link>

          <div className="pk-art__stage" aria-hidden="true">
            <p className="pk-art__word">{white ? name.toUpperCase().slice(0, 8) : 'POKET'}</p>
            <p className="pk-art__sub">{white ? 'ACADEMY' : 'SCHOOL'}</p>
            <div className="pk-orb"><span className="pk-orb__shine" /></div>
            <div className="pk-frost" />
          </div>

          <div className="pk-art__copy">
            <h1>{t('auth.line1')}</h1>
            <p>{t('auth.subtitle')}</p>
          </div>
        </aside>

        <div className="pk-side">
          <main className="pk-panel">
            <div className="poket-auth__language"><LanguageSwitcher /></div>
            <div className="poket-auth__form-inner">
              <Link href="/" className="pk-logo" aria-label={name}>
                {white ? (
                  <AcademyLockup name={name} logoUrl={branding.logoUrl} accent={accent} powered={!branding.hidePoweredBy} tone="light" />
                ) : (
                  <span className="pk-logo__tile"><PoketMark className="h-6 w-6" /></span>
                )}
              </Link>
              {children}
            </div>
          </main>

          {!white ? (
            <div className="pk-proof">
              <div className="pk-proof__marks" aria-hidden="true">
                {BOARDS.map(board => <span key={board.mark}>{board.mark}</span>)}
              </div>
              <div className="min-w-0">
                <p className="pk-proof__title">Aligned with four exam boards</p>
                <p className="pk-proof__sub">{BOARDS.map(board => board.name).join(' · ')}</p>
              </div>
            </div>
          ) : null}

          <nav className="pk-foot" aria-label="Legal">
            <span>© {new Date().getFullYear()} {white ? branding.displayName : 'Poket Media Sdn Bhd'}</span>
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/help">Support</Link>
          </nav>
        </div>
      </div>
    </div>
  );
}
