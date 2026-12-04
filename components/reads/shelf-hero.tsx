'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Link from 'next/link';
import { Newsreader } from 'next/font/google';
import { BookJacket, BookSpine } from '@/components/shelf/book-jacket';
import './shelf-hero.css';

const serif = Newsreader({ subsets: ['latin'], weight: ['400'], style: ['normal', 'italic'], variable: '--pk-serif', display: 'swap' });

export interface ShelfBook {
  id: string;
  title: string;
  /** Genre, shown on the spine label and the caption. */
  genre: string;
  /** Programme and subject, e.g. "IGCSE · Biology". */
  course?: string;
  /** Category id, matched against `tabs`. */
  category: string;
  blurb: string;
  chapters: number;
  /** "Age 12+" style label. */
  age: string;
  image?: string;
  readHref: string;
  detailHref: string;
}

export interface ShelfLabels {
  shelf: string;
  tabs: string;
  prev: string;
  next: string;
  open: string;
  openBook: string;
  close: string;
  read: string;
  details: string;
  byline: string;
  chapters: (count: number) => string;
  hint: string;
}

const EASE = 'cubic-bezier(.2,.8,.2,1)';
const SHEET_EASE = 'cubic-bezier(.76,0,.18,1)';
const LEAN = -4.5;
const INK: [number, number, number][] = [[190, 330, 0], [430, 600, 120], [320, 120, 220], [110, 760, 300], [500, 250, 360], [330, 860, 420], [290, 470, 180]];

const smooth = (t: number) => t * t * (3 - 2 * t);
const mod = (a: number, n: number) => ((a % n) + n) % n;

export function ShelfHero({
  books, tabs, labels, startId,
}: {
  books: ShelfBook[];
  tabs: { id: string; label: string }[];
  labels: ShelfLabels;
  startId?: string;
}) {
  const rootRef = useRef<HTMLElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const jumpRef = useRef<(category: string) => void>(() => {});
  const [detail, setDetail] = useState(0);
  const N = books.length;
  const copies = Math.max(3, Math.ceil(42 / Math.max(1, N)));
  const total = N * copies;
  const start = Math.max(0, books.findIndex(book => book.id === startId));
  const key = books.map(book => book.id).join('|');
  const tapes = useMemo(() => Array.from({ length: total }, (_, v) => v), [total]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || N === 0) return;
    const $ = <T extends Element>(sel: string) => root.querySelector(sel) as T;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fine = window.matchMedia('(pointer: fine)').matches;

    const shelf = $<HTMLElement>('.rs-shelf');
    const stage = $<HTMLDivElement>('.rs-stage');
    const probe = $<HTMLDivElement>('.rs-probe');
    const ring = $<HTMLButtonElement>('.rs-play');
    const cursor = $<HTMLDivElement>('.rs-cursor');
    const sheet = $<HTMLDivElement>('.rs-detail');
    const indicator = $<HTMLSpanElement>('.rs-tab-ind');
    const circles = Array.from(root.querySelectorAll<SVGCircleElement>('.rs-ink circle'));
    const els = Array.from(stage.querySelectorAll<HTMLDivElement>('.rs-book'));
    const items = els.map(el => ({
      el,
      sp: el.querySelector<HTMLDivElement>('.rs-sp')!,
      cv: el.querySelector<HTMLDivElement>('.rs-cv')!,
      lift: 0,
      hover: false,
    }));
    const offHover = items.map(item => {
      const enter = () => { item.hover = true; };
      const leave = () => { item.hover = false; };
      item.el.addEventListener('pointerenter', enter);
      item.el.addEventListener('pointerleave', leave);
      return () => { item.el.removeEventListener('pointerenter', enter); item.el.removeEventListener('pointerleave', leave); };
    });

    /* Geometry */
    let W = 0, H = 0, ws = 0, d = 0, gap = 0, cy = 0, top = 0;
    const measure = () => {
      const box = root.getBoundingClientRect();
      W = box.width;
      top = box.top;
      H = probe.offsetHeight;
      ws = H * 0.125;
      d = H * (2 / 3);
      gap = H * 0.028;
      stage.style.setProperty('--ws', `${ws}px`);
      stage.style.setProperty('--d', `${d}px`);
      stage.style.setProperty('--H', `${H}px`);
      const s = shelf.getBoundingClientRect();
      cy = s.top - box.top + s.height / 2;
      ring.style.left = `${W / 2 - d / 2 - 2}px`;
      ring.style.top = `${cy + 0.36 * H}px`;
    };
    const B = (r: number) => (Math.abs(r) < 1 ? (r + Math.sin(Math.PI * r) / Math.PI) / 2 : Math.sign(r) * 0.5);
    const F = (r: number) => r * (ws + gap) + (d - ws + 1.6 * gap) * B(r);
    const rel = (v: number, s: number) => mod(v - s + total / 2, total) - total / 2;

    /* State */
    let s = start + N * Math.floor(copies / 2);
    let T = s;
    let dragging = false, dragged = false, open = false, active = -1;
    let mx = -1e4, my = -1e4, cx = mx, cyy = my, inside = false;
    let tiltX = 0, tiltY = 0, inkStart = 0;
    let last = performance.now(), frame = 0;
    const running: Animation[] = [];

    /* Caption */
    const masks = Array.from(root.querySelectorAll<HTMLDivElement>('.rs-cap .rs-mask'));
    const swap = (mask: HTMLDivElement, text: string, dir: number) => {
      const next = document.createElement('span');
      next.textContent = text;
      const old = (Array.from(mask.children) as HTMLElement[]).filter(node => !node.dataset.leaving);
      mask.append(next);
      if (reduce || dir === 0) { Array.from(mask.children).forEach(node => { if (node !== next) node.remove(); }); return; }
      next.animate([{ transform: `translateY(${dir * 105}%)` }, { transform: 'translateY(0)' }], { duration: 650, easing: EASE, fill: 'both' });
      for (const node of old) {
        node.dataset.leaving = '1';
        const from = getComputedStyle(node).transform;
        const out = node.animate([{ transform: from === 'none' ? 'translateY(0)' : from }, { transform: `translateY(${-dir * 105}%)` }], { duration: 650, easing: EASE, fill: 'both' });
        out.onfinish = () => node.remove();
      }
    };
    const placeTab = (category: string) => {
      const btn = tabsRef.current?.querySelector<HTMLButtonElement>(`[data-cat="${category}"]`);
      tabsRef.current?.querySelectorAll('button').forEach(b => b.classList.toggle('is-on', b === btn));
      if (!btn) { indicator.style.width = '0px'; return; }
      indicator.style.width = `${btn.offsetWidth}px`;
      indicator.style.transform = `translateX(${btn.offsetLeft}px)`;
    };
    const caption = (index: number, dir: number) => {
      const book = books[index];
      swap(masks[0], book.title, dir);
      swap(masks[1], [book.genre, book.course].filter(Boolean).join(' · '), dir);
      swap(masks[2], `${labels.chapters(book.chapters)} · ${book.age}`, dir);
      placeTab(book.category);
    };

    /* Detail sheet */
    const centreItem = () => items.reduce((best, item, v) => (Math.abs(rel(v, s)) < Math.abs(rel(items.indexOf(best), s)) ? item : best), items[0]);
    const inset = (box: DOMRect) => `inset(${box.top}px ${window.innerWidth - box.right}px ${window.innerHeight - box.bottom}px ${box.left}px round 3px)`;
    const stop = () => { running.splice(0).forEach(animation => animation.cancel()); };
    const openDetail = () => {
      if (open) return;
      T = Math.round(T);
      flushSync(() => setDetail(mod(Math.round(T), N)));
      circles.forEach(circle => circle.setAttribute('r', '0'));
      open = true;
      stop();
      const from = centreItem().cv.getBoundingClientRect();
      sheet.hidden = false;
      sheet.scrollTop = 0;
      sheet.style.transformOrigin = `${from.left + from.width / 2}px ${from.top + from.height / 2}px`;
      running.push(sheet.animate(
        [{ clipPath: inset(from), transform: `rotate(${LEAN}deg)` }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', transform: 'rotate(0deg)' }],
        { duration: reduce ? 1 : 1050, easing: SHEET_EASE, fill: 'both' },
      ));
      sheet.querySelectorAll<HTMLElement>('.rs-ln > *').forEach((line, i) => {
        running.push(line.animate([{ transform: 'translateY(110%)' }, { transform: 'translateY(0)' }], { duration: reduce ? 1 : 900, delay: reduce ? 0 : 620 + i * 75, easing: EASE, fill: 'both' }));
      });
      inkStart = performance.now() + (reduce ? -5000 : 520);
      document.documentElement.style.overflow = 'hidden';
      sheet.querySelector<HTMLButtonElement>('.rs-close')?.focus({ preventScroll: true });
    };
    const closeDetail = () => {
      if (!open) return;
      open = false;
      document.documentElement.style.overflow = '';
      const to = centreItem().cv.getBoundingClientRect();
      const back = sheet.animate(
        [{ clipPath: 'inset(0px 0px 0px 0px round 0px)', transform: 'rotate(0deg)' }, { clipPath: inset(to), transform: `rotate(${LEAN}deg)` }],
        { duration: reduce ? 1 : 850, easing: SHEET_EASE, fill: 'both' },
      );
      back.onfinish = () => { if (!open) { sheet.hidden = true; stop(); back.cancel(); } };
    };

    /* Frame */
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const ease = (rate: number) => (reduce ? 1 : 1 - Math.exp(-rate * dt));
      s += (T - s) * ease(dragging ? 18 : 5.2);
      if (Math.abs(T - s) < 1e-4) s = T;
      if (s > total * 4 || s < -total * 4) { const shift = Math.round(s / total) * total; s -= shift; T -= shift; }

      const index = mod(Math.round(s), N);
      if (index !== active) { caption(index, active === -1 ? 0 : Math.sign(T - s) || 1); active = index; }

      const settled = Math.abs(T - s) < 0.3;
      const onCover = fine && inside && !open && settled && Math.abs(mx - W / 2) < 0.55 * d && Math.abs(my - cy) < 0.55 * H;
      const aimY = onCover ? ((mx - W / 2) / (0.55 * d)) * 9 : inside ? ((mx - W / 2) / W) * 5 : 0;
      const aimX = onCover ? (-(my - cy) / (H / 2)) * 6 : 0;
      tiltY += (aimY - tiltY) * ease(7);
      tiltX += (aimX - tiltX) * ease(7);

      items.forEach((item, v) => {
        const r = rel(v, s);
        const x = F(r);
        if (Math.abs(x) > W / 2 + 1.5 * d) { item.el.style.visibility = 'hidden'; return; }
        item.el.style.visibility = '';
        const o = smooth(Math.max(0, 1 - Math.abs(r)));
        item.lift += ((item.hover && Math.abs(r) > 0.5 && !dragging ? 1 : 0) - item.lift) * ease(12);
        const y = -o * 0.025 * H - item.lift * 0.045 * H;
        const ry = -90 * o + tiltY * o;
        item.el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,${(o * 0.2 * H).toFixed(2)}px) rotateZ(${(LEAN * o).toFixed(3)}deg) rotateX(${(tiltX * o).toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg)`;
        item.el.style.zIndex = String(Math.round(100 - Math.abs(r) * 4));
        item.sp.style.setProperty('--shade', (o * 0.55).toFixed(3));
        item.cv.style.setProperty('--shade', ((1 - o) * 0.35).toFixed(3));
      });

      ring.style.transform = `translate(-50%,-50%) scale(${open ? 0 : smooth(Math.max(0, 1 - Math.abs(T - s) * 3)).toFixed(3)})`;

      if (fine) {
        const follow = reduce ? 1 : 1 - Math.exp(-16 * dt);
        cx += (mx - cx) * follow;
        cyy += (my - cyy) * follow;
        cursor.style.transform = `translate3d(${(cx - 29).toFixed(1)}px,${(cyy - 29).toFixed(1)}px,0)`;
        cursor.classList.toggle('is-open', onCover);
        cursor.classList.toggle('is-hidden', !inside || open);
      }

      if (open) {
        const t = now - inkStart;
        circles.forEach((circle, i) => {
          const p = Math.max(0, Math.min(1, (t - INK[i][2]) / 1250));
          circle.setAttribute('r', String(900 * (1 - Math.pow(1 - p, 3))));
        });
      }
      frame = requestAnimationFrame(tick);
    };

    /* Inputs */
    const step = (by: number) => { if (!open) T = Math.round(T) + by; };
    let downX = 0, T0 = 0, pointerId = -1;
    const onDown = (event: PointerEvent) => {
      if (open || event.button > 0) return;
      dragging = true; dragged = false; downX = event.clientX; T0 = T; pointerId = event.pointerId;
    };
    const onMove = (event: PointerEvent) => {
      const box = root.getBoundingClientRect();
      top = box.top;
      mx = event.clientX - box.left; my = event.clientY - box.top;
      inside = my >= 0 && my <= box.height && mx >= 0 && mx <= box.width;
      if (!dragging || event.pointerId !== pointerId) return;
      const dx = event.clientX - downX;
      if (!dragged && Math.abs(dx) > 5) dragged = true;
      if (dragged) T = T0 - dx / (ws + gap);
    };
    const onUp = (event: PointerEvent) => {
      if (!dragging || event.pointerId !== pointerId) return;
      dragging = false;
      if (dragged) T = Math.round(T);
    };
    const onShelfClick = (event: MouseEvent) => {
      if (dragged) { dragged = false; return; }
      if (open) return;
      const el = (event.target as HTMLElement).closest<HTMLElement>('.rs-book');
      if (el) {
        const r = rel(Number(el.dataset.v), Math.round(T));
        if (Math.abs(r) < 0.5) openDetail(); else T = Math.round(T + r);
        return;
      }
      // 3D faces are not always hit-tested, so fall back to where the click landed.
      const dx = event.clientX - root.getBoundingClientRect().left - W / 2;
      if (Math.abs(dx) < d / 2) openDetail();
      else T = Math.round(T) + Math.sign(dx) * Math.max(1, Math.round((Math.abs(dx) - d / 2) / (ws + gap) + 0.5));
    };
    let wheelTimer = 0;
    const onWheel = (event: WheelEvent) => {
      // Sideways scrolling turns the shelf; vertical scrolling stays with the page.
      if (open || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      T += (event.deltaX / (ws + gap)) * 0.5;
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => { T = Math.round(T); }, 160);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { if (open) { event.stopPropagation(); closeDetail(); } return; }
      if (open) return;
      const here = root.contains(document.activeElement) || document.activeElement === document.body;
      if (!here) return;
      if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
      else if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
      else if (event.key === 'Enter' && root.contains(document.activeElement) && !(event.target as HTMLElement).closest('a,button')) { event.preventDefault(); openDetail(); }
    };
    const onOver = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      cursor.classList.toggle('is-btn', Boolean(target.closest('a,button')) && !target.closest('.rs-shelf'));
      cursor.classList.toggle('is-spine', Boolean(target.closest('.rs-book')));
    };
    jumpRef.current = (category: string) => {
      if (open) return;
      const here = Math.round(T);
      const target = category === 'all' ? 0 : books.findIndex(book => book.category === category);
      if (target < 0) return;
      let by = mod(target - here, N);
      if (by > N / 2) by -= N;
      T = here + by;
    };

    const prev = $<HTMLButtonElement>('.rs-prev');
    const next = $<HTMLButtonElement>('.rs-next');
    const close = $<HTMLButtonElement>('.rs-close');
    const goPrev = () => step(-1);
    const goNext = () => step(1);
    shelf.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    shelf.addEventListener('click', onShelfClick);
    root.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);
    root.addEventListener('pointerover', onOver);
    prev.addEventListener('click', goPrev);
    next.addEventListener('click', goNext);
    ring.addEventListener('click', openDetail);
    close.addEventListener('click', closeDetail);
    window.addEventListener('resize', measure);
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    fonts?.ready.then(() => { measure(); if (active >= 0) placeTab(books[active].category); });

    measure();
    root.classList.toggle('is-fine', fine);
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(wheelTimer);
      stop();
      offHover.forEach(off => off());
      document.documentElement.style.overflow = '';
      shelf.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      shelf.removeEventListener('click', onShelfClick);
      root.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      root.removeEventListener('pointerover', onOver);
      prev.removeEventListener('click', goPrev);
      next.removeEventListener('click', goNext);
      ring.removeEventListener('click', openDetail);
      close.removeEventListener('click', closeDetail);
      window.removeEventListener('resize', measure);
      root.querySelectorAll('.rs-cap .rs-mask').forEach(mask => { mask.textContent = ''; });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, total]);

  if (N === 0) return null;
  const book = books[detail] ?? books[0];

  return (
    <section ref={rootRef} className={`rs ${serif.variable}`} aria-label={labels.shelf} tabIndex={-1}>
      <svg className="rs-defs" aria-hidden width="0" height="0">
        <filter id="rs-grain-f">
          <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" stitchTiles="stitch" />
          <feColorMatrix values="0 0 0 0 .45  0 0 0 0 .42  0 0 0 0 .38  0 0 0 .22 0" />
        </filter>
      </svg>
      <div className="rs-probe" aria-hidden />

      <nav className="rs-tabs" aria-label={labels.tabs}>
        <div ref={tabsRef} className="rs-tabs__row">
          <span className="rs-tab-ind" aria-hidden />
          {tabs.map(tab => (
            <button key={tab.id} type="button" data-cat={tab.id} className="rs-box rs-lbl" onClick={() => jumpRef.current(tab.id)}>
              {tab.label}
            </button>
          ))}
        </div>
      </nav>

      <div className="rs-shelf">
        <div className="rs-stage">
          {tapes.map(v => {
            const item = books[v % N];
            return (
              <div key={v} className="rs-book" data-v={v}>
                <div className="rs-face rs-sp"><BookSpine id={item.id} title={item.title} label={item.age} /></div>
                <div className="rs-face rs-cv"><BookJacket id={item.id} title={item.title} label={item.genre} image={item.image} className="rs-jacket" /></div>
              </div>
            );
          })}
        </div>
        <i className="rs-ledge" aria-hidden />
      </div>

      <button type="button" className="rs-play" aria-label={labels.openBook}>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><path d="M2 1l9 5-9 5z" fill="currentColor" /></svg>
      </button>

      <div className="rs-cap" aria-live="polite">
        <div className="rs-mask rs-cap-title" />
        <div className="rs-mask rs-cap-sub rs-lbl" />
        <div className="rs-mask rs-cap-meta" />
      </div>
      <button type="button" className="rs-arr rs-prev" aria-label={labels.prev}>
        <svg width="18" height="10" viewBox="0 0 18 10" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden><path d="M5 1L1 5l4 4M1 5h16" /></svg>
      </button>
      <button type="button" className="rs-arr rs-next" aria-label={labels.next}>
        <svg width="18" height="10" viewBox="0 0 18 10" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden><path d="M13 1l4 4-4 4M17 5H1" /></svg>
      </button>
      <p className="rs-hint rs-lbl">{labels.hint}</p>

      <div className="rs-cursor" aria-hidden>
        <i className="rs-cur-ring" />
        <i className="rs-cur-dot" />
        <span className="rs-cur-label">{labels.open}</span>
      </div>

      <div className={`rs-detail ${serif.variable}`} hidden role="dialog" aria-modal="true" aria-label={book.title}>
        <button type="button" className="rs-close rs-box rs-lbl">{labels.close}</button>
        <div className="rs-d-left">
          <div className="rs-ln"><p className="rs-d-sub rs-lbl">{[book.genre, book.course].filter(Boolean).join(' · ')}</p></div>
          <div className="rs-ln"><h2 className="rs-d-title">{book.title}</h2></div>
          <div className="rs-ln"><p className="rs-d-meta rs-lbl">{labels.chapters(book.chapters)} · {book.age}</p></div>
          <div className="rs-ln"><p className="rs-d-blurb">{book.blurb}</p></div>
          <div className="rs-ln"><p className="rs-d-credit">{labels.byline}</p></div>
          <div className="rs-ln rs-d-actions">
            <span>
              <Link href={book.readHref} className="rs-d-read">{labels.read}</Link>
              <Link href={book.detailHref} className="rs-d-more rs-lbl">{labels.details}</Link>
            </span>
          </div>
        </div>
        <div className="rs-d-right">
          <svg className="rs-poster" viewBox="0 0 600 900" aria-hidden>
            <defs>
              <filter id="rs-ink-f" x="-50%" y="-50%" width="200%" height="200%">
                <feTurbulence type="fractalNoise" baseFrequency=".011" numOctaves="3" seed="7" />
                <feDisplacementMap in="SourceGraphic" scale="120" xChannelSelector="R" yChannelSelector="G" />
              </filter>
              <mask id="rs-ink-m" maskUnits="userSpaceOnUse" x="-200" y="-200" width="1000" height="1300">
                <g className="rs-ink" filter="url(#rs-ink-f)" fill="#fff">
                  {INK.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={0} />)}
                </g>
              </mask>
            </defs>
            <g mask="url(#rs-ink-m)">
              <foreignObject width="600" height="900">
                <BookJacket id={book.id} title={book.title} label={book.genre} image={book.image} className="rs-poster-jacket" />
              </foreignObject>
            </g>
          </svg>
        </div>
      </div>
    </section>
  );
}
