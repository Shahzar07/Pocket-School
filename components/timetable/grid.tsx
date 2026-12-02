'use client';

import { DAY_LABEL, TIMETABLE_COPY } from '@/lib/timetable/copy';
import type { Lesson, TimetableDoc } from '@/lib/timetable/types';

export function TimetableGrid({
  doc,
  lessons,
  selectedId,
  onSelect,
  onMove,
}: {
  doc: TimetableDoc;
  lessons: Lesson[];
  selectedId: string;
  onSelect: (id: string) => void;
  onMove: (lessonId: string, day: Lesson['day'], periodId: string) => void;
}) {
  return (
    <div className="overflow-x-auto" data-print-root="1">
      <table className="w-full min-w-[720px] border-collapse text-sm text-foreground">
        <thead>
          <tr>
            <th className="border border-primary/20 bg-muted p-2 text-left dark:border-border/25 dark:bg-card">{TIMETABLE_COPY.setupPeriods}</th>
            {doc.days.map(day => (
              <th key={day} className="border border-primary/20 bg-muted p-2 text-left dark:border-border/25 dark:bg-card">{DAY_LABEL[day]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {doc.periods.map(period => (
            <tr key={period.id}>
              <th className="border border-border/15 p-2 text-left font-semibold">
                {period.label}
                <span className="mt-1 block text-xs font-normal text-primary">{period.start}</span>
              </th>
              {doc.days.map(day => {
                const cell = lessons.filter(lesson => lesson.day === day && lesson.periodId === period.id);
                return (
                  <td key={`${day}:${period.id}`} className="border border-border/15 align-top p-1">
                    <div
                      data-slot={`${day}:${period.id}`}
                      className="min-h-16 rounded-xl"
                      onDragOver={event => event.preventDefault()}
                      onDrop={event => {
                        const lessonId = event.dataTransfer.getData('text/lesson');
                        if (lessonId) onMove(lessonId, day, period.id);
                      }}
                    >
                      {cell.map(lesson => {
                        const subject = doc.subjects.find(item => item.id === lesson.subjectId);
                        const teacher = doc.staff.find(item => item.id === lesson.teacherId);
                        const room = doc.rooms.find(item => item.id === lesson.roomId);
                        return (
                          <button
                            key={lesson.id}
                            type="button"
                            draggable
                            data-lesson={lesson.id}
                            data-teacher={lesson.teacherId}
                            data-slot={`${day}:${period.id}`}
                            onDragStart={event => event.dataTransfer.setData('text/lesson', lesson.id)}
                            onClick={() => {
                              if (selectedId && selectedId !== lesson.id) onMove(selectedId, day, period.id);
                              else onSelect(lesson.id);
                            }}
                            className={`mb-1 w-full rounded-xl px-2 py-1 text-left text-foreground ${selectedId === lesson.id ? 'bg-secondary' : 'bg-muted dark:bg-[#1A3338]'}`}
                          >
                            <span className="block font-semibold">{subject ? `${subject.name} — ${subject.level}` : lesson.subjectId}</span>
                            <span className="block text-xs text-primary dark:text-foreground">{teacher?.name} · {room?.name}</span>
                          </button>
                        );
                      })}
                      {cell.length === 0 ? (
                        <button
                          type="button"
                          data-empty-slot={`${day}:${period.id}`}
                          aria-label={`${DAY_LABEL[day]} ${period.label}`}
                          className="h-16 w-full rounded-xl text-xs text-primary"
                          onClick={() => { if (selectedId) onMove(selectedId, day, period.id); }}
                        >
                          {period.start}
                        </button>
                      ) : null}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
