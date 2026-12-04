import type { CoverStyle } from '@/lib/shelf/types';
import { hasCoverArt } from '@/lib/reads/jacket';
import { BookJacket } from './book-jacket';

/**
 * A book's front cover. Real art is shown as it is; a book with only the
 * placeholder art gets its printed cloth jacket instead.
 */
export function BookCover({
  id, title, cover, kicker, label, className = '',
}: {
  id?: string;
  title: string;
  cover: CoverStyle;
  kicker?: string;
  label?: string;
  className?: string;
}) {
  if (hasCoverArt(cover.image)) {
    return (
      <div className={`relative overflow-hidden ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={cover.image} alt={title} className="h-full w-full object-cover" />
      </div>
    );
  }
  return (
    <div className={`relative overflow-hidden ${className}`} role="img" aria-label={title}>
      <BookJacket id={id ?? title} title={title} kicker={kicker} label={label} className="absolute inset-0" />
    </div>
  );
}
