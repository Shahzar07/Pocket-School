'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '@/components/language-switcher';
import { AcademyLockup } from '@/components/academy-lockup';
import { useWhiteLabel } from '@/components/white-label-provider';
import './auth.css';

/** A 9x9 code with three finder squares, drawn as cells. */
const QR = (() => {
  const cells: boolean[] = [];
  const finder = (r: number, c: number, or: number, oc: number) => {
    const y = r - or, x = c - oc;
    return y >= 0 && y < 3 && x >= 0 && x < 3 && !(y === 1 && x === 1);
  };
  const noise = [13, 15, 22, 24, 31, 33, 39, 40, 42, 48, 50, 51, 57, 59, 60, 66, 68, 70, 76, 78];
  for (let i = 0; i < 81; i++) {
    const r = Math.floor(i / 9), c = i % 9;
    cells.push(finder(r, c, 0, 0) || finder(r, c, 0, 6) || finder(r, c, 6, 0) || (r > 3 || c > 3) && !(r < 3 && c > 5) && !(r > 5 && c < 3) && noise.includes(i));
  }
  return cells;
})();

/** Exam boards and frameworks the home page already names. */
const ALIGNED = ['Cambridge International', 'Pearson Edexcel', 'Oxford AQA', 'IB Diploma'];

/**
 * Split screen. The story panel is a quiet desk surface holding one object, the
 * student pass every learner gets. The form panel is plain paper.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { branding } = useWhiteLabel();
  const accent = branding.isWhiteLabel && /^#[0-9a-fA-F]{6}$/.test(branding.primaryColor ?? '') ? branding.primaryColor : undefined;
  const brand = (
    <AcademyLockup
      name={branding.isWhiteLabel ? branding.displayName : 'Poket'}
      logoUrl={branding.isWhiteLabel ? branding.logoUrl : null}
      accent={accent}
      powered={branding.isWhiteLabel && !branding.hidePoweredBy}
      tone="light"
    />
  );
  return (
    <div className="poket-auth pk-auth" style={{ fontFamily: 'var(--font-institution, var(--font-sans))' }}>
      <aside className="poket-auth__story" aria-label={t('auth.subtitle')}>
        <Link href="/" className="poket-auth__brand">{brand}</Link>

        <div className="pk-auth__mid">
          <div className="poket-auth__copy">
            <h1>{t('auth.line1')}</h1>
            <p>{t('auth.subtitle')}</p>
          </div>

          {/* The one object: a student pass, as it looks in the app. */}
          <div className="pk-pass" aria-hidden="true">
            <div className="pk-pass__top">
              <span className="pk-pass__school">{branding.isWhiteLabel ? branding.displayName : 'Poket School'}</span>
              <span className="pk-pass__kind">Student pass</span>
            </div>
            <div className="pk-pass__body">
              <div>
                <p className="pk-pass__name">Aisha Rahman</p>
                <p className="pk-pass__level">IGCSE · Form 4</p>
              </div>
              <div className="pk-pass__qr">
                {QR.map((on, i) => <span key={i} data-on={on ? '1' : undefined} />)}
              </div>
            </div>
            <p className="pk-pass__number">PS-2026-0418-7731</p>
          </div>
        </div>

        <div className="pk-auth__foot">
          {!branding.isWhiteLabel ? (
            <p className="pk-trust">
              <span>Courses aligned with</span> {ALIGNED.join(' · ')}
            </p>
          ) : null}
          <p className="pk-legal">
            © {new Date().getFullYear()} {branding.isWhiteLabel ? branding.displayName : 'Poket Media Sdn Bhd'}
          </p>
        </div>
      </aside>

      <div className="poket-auth__form">
        <div className="poket-auth__language"><LanguageSwitcher /></div>
        <div className="poket-auth__form-inner">
          <Link href="/" className="poket-auth__mobile-brand">{brand}</Link>
          {children}
        </div>
        <nav className="pk-foot" aria-label="Legal">
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/help">Support</Link>
        </nav>
      </div>
    </div>
  );
}
