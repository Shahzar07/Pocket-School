'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ChevronDown, Search, X } from 'lucide-react';
import { AI_TEACHERS, TEACHER_CATEGORIES } from '@/lib/ai-teachers';
import { TeacherPortrait } from '@/components/teachers/portrait';
import './directory.css';

const categories = TEACHER_CATEGORIES.filter(category => AI_TEACHERS.some(t => t.category === category));

export default function StudioTeachersPage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const terms = query.trim().toLowerCase().split(/\s+/);
  const teachers = AI_TEACHERS.filter(t => {
    if (category && t.category !== category) return false;
    const text = [t.name, t.category, t.title, t.tagline, ...t.subjects].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
  const reset = () => { setQuery(''); setCategory(''); };
  return (
    <section className="teacher-directory" aria-labelledby="directory-title">
      <h1 id="directory-title">AI Teachers</h1>
      <p>Choose a subject to start a chat, send a voice note or make a call.</p>
      <div className="directory-tools">
        <div className="directory-search">
          <Search size={18} aria-hidden />
          <input type="text" inputMode="search" aria-label="Search teachers" placeholder="Search by teacher, subject or level" value={query}
            onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setQuery(''); }} />
          {query && <button type="button" aria-label="Clear search" onClick={() => setQuery('')}><X size={16}/></button>}
        </div>
        <label>
          <select aria-label="Subject area" value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">All subjects</option>
            {categories.map(c => <option key={c}>{c}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden />
        </label>
      </div>
      <div className="directory-count">
        <span role="status">{teachers.length} {teachers.length === 1 ? 'teacher' : 'teachers'}</span>
        {(query || category) && <button type="button" onClick={reset}>Clear filters</button>}
      </div>
      {teachers.length ? (
        <ul className="directory-cards">
          {teachers.map((teacher,index) => (
            <li key={teacher.id}>
              <Link href={`/dashboard/studio/teachers/${teacher.id}`} prefetch={false}>
                <div className="directory-identity">
                  <TeacherPortrait teacher={teacher} size={112} priority={index < 3} />
                  <div>
                    <span>{teacher.category}</span>
                    <h2>{teacher.name}</h2>
                  </div>
                  <ArrowUpRight aria-hidden size={18}/>
                </div>
                <p>{teacher.title}</p>
                <div className="directory-description">{teacher.tagline}</div>
              </Link>
            </li>
          ))}
        </ul>
      ) : <div className="directory-empty"><h2>No teachers found</h2><p>Try another subject or clear your filters.</p></div>}
    </section>
  );
}
