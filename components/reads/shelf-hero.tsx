'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react';
import { BookJacket } from '@/components/shelf/book-jacket';
import './shelf-hero.css';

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


export function ShelfHero({ books, startId, labels }: {
  books: ShelfBook[];
  startId?: string;
  labels: ShelfLabels;
}) {
  const [selected, select] = useState('');
  const found = books.findIndex(b => b.id === (selected || startId));
  const index = Math.max(0, found);
  const book = books[index];
  if (!book) return null;
  const step = (delta: number) => select(books[(index + delta + books.length) % books.length].id);
  return (
    <section className="edition" aria-label={labels.shelf} onKeyDown={event => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        step(event.key === 'ArrowRight' ? 1 : -1);
      }
    }}>
      <div className="edition-copy" aria-live="polite">
        <div className="edition-meta">{book.genre} <span>·</span> {labels.chapters(book.chapters)} <span>·</span> {book.age}</div>
        <h1>{book.title}</h1>
        <p>{book.blurb}</p>
        <div className="edition-actions">
          <Link href={book.readHref}><BookOpen size={17}/>{labels.read}</Link>
          <Link href={book.detailHref}>{labels.details}<ArrowRight size={16}/></Link>
        </div>
      </div>
      <Link href={book.detailHref} className="edition-art" aria-label={book.title}>
        <div key={book.id} className="edition-cover"><BookJacket id={book.id} title={book.title} image={book.image} label={book.genre} className="absolute inset-0" /></div>
      </Link>
      {books.length > 1 && <div className="edition-pager">
        <button type="button" aria-label={labels.prev} onClick={() => step(-1)}><ArrowLeft size={17}/></button>
        <span>{index + 1} / {books.length}</span>
        <button type="button" aria-label={labels.next} onClick={() => step(1)}><ArrowRight size={17}/></button>
      </div>}
    </section>
  );
}
