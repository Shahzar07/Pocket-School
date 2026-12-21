/** Decorative fan of pages. SVG paths keep the lines crisp at every density. */
export function DeskArt() {
  return (
    <svg className="desk-art" viewBox="0 0 420 180" aria-hidden="true" fill="none">
      <circle cx="260" cy="125" r="107" fill="var(--book-sky)" opacity=".16" />
      <circle cx="260" cy="125" r="130" stroke="var(--book-stars)" opacity=".24" strokeDasharray="2 6" />
      <ellipse cx="255" cy="103" rx="200" ry="44" transform="rotate(-18 255 103)" stroke="var(--book-orbit)" opacity=".42" />
      <circle cx="122" cy="108" r="5" fill="var(--book-sun)" />
      <circle cx="386" cy="99" r="3" fill="var(--book-mint)" />
      <path fill="var(--book-star)" d="M174 23q1 13 13 14-12 1-13 14-2-13-14-14 12-1 14-14Z" />
      <path fill="var(--book-light)" d="M354 25q2 17 17 19-15 2-17 19-2-17-17-19 15-2 17-19ZM224 17l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" />
      <g transform="rotate(-9 258 110)">
        <path d="M256 153Q204 126 148 139L138 69Q207 63 256 101Q305 63 374 69L364 139Q308 126 256 153Z" fill="var(--book-cover)" stroke="var(--book-edge)" strokeWidth="5" strokeLinejoin="round" />
        {[1,-1].map(side => (
          <g key={side} transform={side === 1 ? undefined : 'translate(512 0) scale(-1 1)'}>
            {['var(--book-shade)','var(--book-mid)','var(--book-fold)','var(--book-page)'].map((color,i) => (
              <path key={color} d={`M256 148 Q212 ${122-i*6} ${151+i*7} ${133-i*6} l-8 -62 Q209 ${62-i*9} 256 97Z`} fill={color} stroke="var(--book-binding)" strokeWidth=".85" />
            ))}
            <path d="M256 148Q230 108 186 103L179 39Q223 43 256 97Z" fill={side === 1 ? 'var(--book-paper)' : 'var(--book-back)'} />
            {[0,1,2,3].map(i => <path key={i} d={`M195 ${60+i*9}q27 6 46 30`} stroke="var(--book-line)" strokeWidth="1.4" opacity=".6" />)}
          </g>
        ))}
        <path d="M290 62q8-7 18-11l-6 39-8-4-10 12Z" fill="var(--book-bookmark)" />
      </g>
    </svg>
  );
}
