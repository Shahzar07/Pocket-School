/** Decorative artwork shared by the account pages. */
export function StoryBook() {
  return (
    <svg viewBox="0 0 520 390" aria-hidden="true" className="pk-book">
      <defs>
        <linearGradient id="pk-paper" x2="0.2" y2="1">
          <stop stopColor="#fff" /><stop offset=".6" stopColor="#f4eeff" /><stop offset="1" stopColor="#b7acf6" />
        </linearGradient>
        <linearGradient id="pk-fold">
          <stop stopColor="#9382df" /><stop offset=".22" stopColor="#ddd7ff" /><stop offset=".7" stopColor="#fff" /><stop offset="1" stopColor="#d9ceff" />
        </linearGradient>
        <linearGradient id="pk-edge" x2="0" y2="1">
          <stop stopColor="#d5c8ff" /><stop offset="1" stopColor="#604ac9" />
        </linearGradient>
        <radialGradient id="pk-moon" cx=".3" cy=".22" r=".8">
          <stop stopColor="#fff9d3" /><stop offset=".48" stopColor="#ffcb85" /><stop offset=".8" stopColor="#f3958e" /><stop offset="1" stopColor="#b569af" />
        </radialGradient>
        <path id="pk-star" d="M0-15Q1-1 12 0Q1 1 0 15Q-1 1-12 0Q-1-1 0-15" />
      </defs>
      <g fill="none" stroke="#d8cdff" strokeWidth=".9">
        <ellipse cx="260" cy="200" rx="232" ry="96" transform="rotate(-26 260 200)" opacity=".47" />
        <ellipse cx="260" cy="200" rx="220" ry="145" transform="rotate(31 260 200)" strokeDasharray="2 6" opacity=".46" />
        <circle cx="260" cy="200" r="164" opacity=".2" />
      </g>
      <g className="pk-planet">
        <circle cx="296" cy="125" r="56" fill="url(#pk-moon)" />
        <path d="M241 107C136 166 223 179 336 128S393 79 340 90" fill="none" stroke="#ffead0" strokeWidth="3" strokeLinecap="round" />
        <circle cx="377" cy="107" r="5" fill="#fff4da" />
      </g>
      <g fill="#fff4ca">
        {[[111,151,1],[188,76,.65],[398,181,.8],[339,36,.55],[211,189,.5],[447,238,.5],[145,314,.5]].map(([x,y,s]) =>
          <use key={x} href="#pk-star" transform={`translate(${x} ${y}) scale(${s})`} />)}
      </g>
      <g transform="rotate(-6 260 272)">
        <path d="M62 247L253 299L453 243L461 270L270 354Q260 362 248 354L55 271Z" fill="#332278" stroke="#958aff" strokeWidth="3" strokeLinejoin="round" />
        <path d="M57 256L246 328Q260 337 274 328L459 256" fill="none" stroke="#9475ff" strokeWidth="14" strokeLinecap="round" />
        {[-1,1].map(side => (
          <g key={side} transform={`translate(260 0) scale(${side} 1)`}>
            <path d="M0 287Q47 239 176 224L188 252Q69 278 0 330Z" fill="url(#pk-edge)" />
            {[0,1,2,3,4].map(i => <path key={i} d={`M0 ${327-i*4}Q61 ${277-i*6} ${187-i*2} ${251-i*5}L${183-i*2} ${246-i*5}Q58 ${267-i*6} 0 ${313-i*4}`} fill="url(#pk-paper)" stroke="#a09adf" strokeWidth=".8" />)}
            <path d="M0 312Q64 253 172 227L156 202Q61 207 0 276Z" fill="url(#pk-paper)" />
            <path d="M0 312Q47 252 137 222L111 181Q37 193 0 263Z" fill="url(#pk-fold)" stroke="white" strokeWidth="1.3" />
            <path d="M0 312Q21 241 83 214L64 184Q18 205 0 263Z" fill="url(#pk-paper)" />
          </g>
        ))}
        <path d="M332 289L354 281L354 332L342 326L331 341Z" fill="#ffb976" />
      </g>
    </svg>
  );
}
