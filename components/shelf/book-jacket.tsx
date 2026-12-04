import { jacketFor, hasCoverArt } from '@/lib/reads/jacket';
import './book-jacket.css';

/**
 * A printed cloth jacket for a book without cover art: a foil frame, the
 * title set in a book serif, and a boxed catalogue label at the foot. Sizes
 * come from container units, so the same jacket works on a 120px poster and
 * a full-height cover.
 */
export function BookJacket({
  id, title, kicker = 'Poket Reads', label, byline = 'ET AI', image, className = '',
}: {
  id: string;
  title: string;
  kicker?: string;
  label?: string;
  byline?: string;
  image?: string;
  className?: string;
}) {
  const jacket = jacketFor(id || title);
  const art = hasCoverArt(image) ? image : undefined;
  return (
    <div
      className={`pk-jacket ${art ? 'pk-jacket--art' : ''} ${className}`}
      style={{ ['--cloth' as string]: jacket.cloth, ['--print' as string]: jacket.print, ['--foil' as string]: jacket.foil }}
    >
      {art ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={art} alt="" className="pk-jacket__art" />
      ) : null}
      <div className="pk-jacket__frame" aria-hidden />
      <div className="pk-jacket__body">
        <p className="pk-jacket__kicker">{kicker}</p>
        <p className="pk-jacket__title">{title}</p>
        <span className="pk-jacket__orn" aria-hidden />
        <div className="pk-jacket__foot">
          <span className="pk-jacket__by">{byline}</span>
          {label ? <span className="pk-jacket__label">{label}</span> : null}
        </div>
      </div>
    </div>
  );
}

/** The spine of the same book: title running up the cloth, byline and label at the foot. */
export function BookSpine({ id, title, label, byline = 'ET AI' }: { id: string; title: string; label?: string; byline?: string }) {
  const jacket = jacketFor(id || title);
  return (
    <div
      className="pk-spine"
      style={{ ['--cloth' as string]: jacket.cloth, ['--print' as string]: jacket.print, ['--foil' as string]: jacket.foil }}
    >
      <span className="pk-spine__band" aria-hidden />
      <span className="pk-spine__title">{title}</span>
      <span className="pk-spine__by">{byline}</span>
      {label ? <span className="pk-spine__label">{label}</span> : null}
      <span className="pk-spine__band pk-spine__band--foot" aria-hidden />
    </div>
  );
}
