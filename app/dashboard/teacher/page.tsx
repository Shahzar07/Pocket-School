'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthSTORE } from '@/hooks/use-auth';
import { getTeacherCourses, getSubmissionsForTeacher, listAcademyClasses, listInstructorActivity, Course, Submission, CourseQuestion, CourseReview, type AcademyClass } from '@/lib/db';
import { instructorSnapshot } from '@/lib/course-builder';
import { formatMoney } from '@/lib/pricing';
import { Button } from '@/components/ui/button';
import { BookOpen, ClipboardList, ArrowRight, ArrowUpRight, Upload, BarChart3, CheckCircle2, Sparkles, GraduationCap, Star, MessageSquare, Wallet } from 'lucide-react';
import Link from 'next/link';
import {
  DashPage, Panel, PanelHeader, StatCard, ListRow, Initials, EmptyState,
} from '@/components/dash-ui';
import { DashboardHome } from '@/components/dashboard';
import { SeeMore } from '@/components/shell/see-more';
import { ClassBoardControls } from '@/components/gamification/class-boards';
import { SafeLineBanner } from '@/components/safety/safeline-banner';

export default function TeacherDashboard() {
  const router = useRouter();
  const { user, profile } = useAuthSTORE();
  const [courses, setCourses] = useState<Course[]>([]);
  const [classes, setClasses] = useState<AcademyClass[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [reviews, setReviews] = useState<CourseReview[]>([]);
  const [questions, setQuestions] = useState<CourseQuestion[]>([]);
  const [loading, setLoading] = useState(true);

  const [loadError, setLoadError] = useState(false);

  const load = () => {
    if (!user) return;
    setLoading(true);
    setLoadError(false);
    Promise.all([getTeacherCourses(user.uid), getSubmissionsForTeacher(user.uid)]).then(async ([cs, ss]) => {
      setCourses(cs);
      setSubmissions(ss);
      const activity = await listInstructorActivity(cs.map(course => course.id));
      setReviews(activity.reviews);
      setQuestions(activity.questions);
    }).catch(() => setLoadError(true)).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [user]);
  useEffect(() => {
    const institutionId = profile?.institutionId;
    if (!institutionId) return;
    listAcademyClasses(institutionId).then(setClasses).catch(() => setClasses([]));
  }, [profile?.institutionId]);

  const ungraded = submissions.filter(s => s.score === undefined);
  const published = courses.filter(c => c.status === 'published');
  const insight = instructorSnapshot({ courses, reviews, questions });
  const currencies = new Set(courses.map(course => (course.currency || 'USD').toUpperCase()));
  const revenueLabel = currencies.size <= 1
    ? formatMoney(insight.revenue, [...currencies][0] || 'USD')
    : `${insight.revenue.toFixed(2)} across currencies`;
  const firstName = profile?.name?.split(' ')[0] ?? 'Teacher';
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  if (loading) return (
    <DashPage>
      <DashboardHome role="teacher" name={firstName} loading />
      <div className="h-16 bg-muted animate-pulse rounded-2xl" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map(i => <div key={i} className="h-36 bg-muted animate-pulse rounded-2xl" />)}
      </div>
      <div className="h-72 bg-muted animate-pulse rounded-2xl" />
    </DashPage>
  );

  return (
    <DashPage>
      <SafeLineBanner />
      <DashboardHome
        role="teacher"
        name={firstName}
        stats={[
          { id: 'courses', label: 'Courses', value: String(courses.length), hint: 'You teach' },
          { id: 'marking', label: 'To mark', value: String(ungraded.length), hint: 'Waiting on you' },
          { id: 'returned', label: 'Marked', value: String(Math.max(submissions.length - ungraded.length, 0)), hint: 'Returned' },
        ]}
      />
      {loadError ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-[13px]">
          <span className="text-muted-foreground">Your courses and marking did not load.</span>
          <button type="button" onClick={load} className="font-medium text-primary hover:underline">Try again</button>
        </div>
      ) : null}

      {profile?.institutionId ? (
        <Panel>
          <PanelHeader title="Class boards" meta={<span className="text-[12px] text-muted-foreground">Leaderboards and houses</span>} />
          <ClassBoardControls institutionId={profile.institutionId} classes={classes} />
        </Panel>
      ) : null}

      <Panel>
        <PanelHeader title="Today" meta={<span className="text-[12px] text-muted-foreground">{today}</span>} />
        <p className="text-sm text-muted-foreground">
          {ungraded.length
            ? `${ungraded.length} piece${ungraded.length === 1 ? '' : 's'} of work still need a mark. That is the one thing to do first.`
            : 'Nothing is waiting to mark. Open the course studio when you want to add a lesson.'}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => router.push(ungraded.length ? '/dashboard/teacher/gradebook' : '/dashboard/teacher/courses/build')} className="h-9 gap-1.5 px-3 text-[13px]">
            <ClipboardList className="h-4 w-4" strokeWidth={1.75} />
            {ungraded.length ? `Mark ${ungraded.length} waiting` : 'Open course studio'}
          </Button>
          <Button variant="outline" onClick={() => router.push('/dashboard/teacher/upload')} className="h-9 px-3 text-[13px] font-semibold gap-2">
            <Upload className="w-3.5 h-3.5" /> New lesson
          </Button>
          <Button variant="outline" onClick={() => router.push('/dashboard/teacher/courses')} className="h-9 px-3 text-[13px] font-semibold gap-2">
            <BookOpen className="w-3.5 h-3.5" /> Your courses
          </Button>
        </div>
      </Panel>

      <SeeMore label="Enrolments, reviews, and questions">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard index={4} icon={GraduationCap} label="Enrolments" value={insight.enrollments} tone="teal" href="/dashboard/teacher/courses" hrefLabel="Courses" />
        <StatCard index={5} icon={Wallet} label="Recorded revenue" value={revenueLabel} tone="cyan" href="/dashboard/teacher/courses" hrefLabel="Pricing" />
        <StatCard index={6} icon={Star} label="Rating" value={insight.average ?? '—'} tone="cyan" badge={insight.reviewCount ? `${insight.reviewCount} reviews` : undefined} />
        <StatCard index={7} icon={MessageSquare} label="Open questions" value={insight.openQuestions} tone="sky" href="/dashboard/teacher/courses" hrefLabel="Studio" trend={insight.openQuestions > 0 ? { direction: 'down', label: 'Waiting' } : { direction: 'up', label: 'Clear' }} />
      </div>

      {reviews.length > 0 && (
        <Panel>
          <PanelHeader title="Reviews" meta={<span className="text-[11px] text-muted-foreground">{insight.reviewCount} ratings</span>} />
          <div className="space-y-2">
            {reviews.slice(0, 4).map(review => (
              <ListRow
                key={review.id}
                leading={<Initials name={review.userName || 'Student'} />}
                title={review.userName || 'Student'}
                subtitle={review.text || 'Rating only'}
                trailing={<span className="text-[12px] font-semibold tabular-nums">{review.rating}/5</span>}
              />
            ))}
          </div>
        </Panel>
      )}

      <Panel>
        <PanelHeader title="Questions" meta={<span className="text-[11px] text-muted-foreground">{insight.openQuestions} waiting</span>} />
        {questions.length === 0 ? (
          <EmptyState icon={MessageSquare} title="No questions yet" body="Student questions on your courses appear here." />
        ) : (
          <div className="space-y-2">
            {questions.slice(0, 6).map(question => (
              <ListRow
                key={question.id}
                href={`/dashboard/teacher/courses/${question.courseId}`}
                leading={<Initials name={question.authorName || 'Student'} />}
                title={question.text}
                subtitle={question.reply ? 'Replied' : 'Waiting for a reply'}
              />
            ))}
          </div>
        )}
      </Panel>
      </SeeMore>

      {/* ── Marking queue + shortcuts ── */}
      <div className="grid lg:grid-cols-[1.6fr_1fr] gap-4 items-start">
        <Panel>
          <PanelHeader
            title="Needs marking"
            meta={<span className="text-[11px] text-muted-foreground">{ungraded.length} waiting</span>}
            action={
              <Link href="/dashboard/teacher/gradebook"
                className="text-[12px] font-semibold text-primary hover:underline flex items-center gap-1">
                Open gradebook <ArrowRight className="w-3 h-3" />
              </Link>
            }
          />
          {ungraded.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="Nothing waiting"
              body="Every submission has been marked. New work will appear here as students submit it."
            />
          ) : (
            <div className="space-y-2">
              {ungraded.slice(0, 6).map(sub => (
                <ListRow
                  key={sub.id}
                  href="/dashboard/teacher/gradebook"
                  leading={<Initials name={sub.studentName || 'Student'} />}
                  title={sub.studentName || 'Student'}
                  subtitle={sub.lessonTitle || 'Submission'}
                  trailing={
                    <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                      {sub.answers?.filter(a => a.correct).length ?? 0}/{sub.maxScore}
                    </span>
                  }
                />
              ))}
            </div>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Your courses" />
            {courses.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No courses yet"
                body="Create your first course and let the AI build the study material."
                action={
                  <Button onClick={() => router.push('/dashboard/teacher/courses')}
                    className="h-9 px-4 rounded-xl text-[13px] font-semibold gap-2">
                    Create a course <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                }
              />
            ) : (
              <div className="space-y-2">
                {courses.slice(0, 5).map(c => (
                  <ListRow
                    key={c.id}
                    href="/dashboard/teacher/courses"
                    leading={<Initials name={c.subject || c.title} />}
                    title={c.title}
                    subtitle={c.subject ?? 'Course'}
                    trailing={
                      <span className={`text-[11px] font-semibold uppercase tracking-wide px-2.5 py-1 rounded-full ${
                        c.status === 'published'
                          ? 'bg-secondary text-secondary-foreground'
                          : 'bg-muted text-muted-foreground'
                      }`}>
                        {c.status === 'published' ? 'Live' : c.status}
                      </span>
                    }
                  />
                ))}
              </div>
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Jump to" />
            <div className="space-y-2">
              {[
                { href: '/dashboard/studio', icon: Sparkles, title: 'AI Studio', sub: 'ET AI, Maths, and Exam Prep' },
                { href: '/dashboard/teacher/attendance', icon: CheckCircle2, title: 'Attendance', sub: 'Mark a register' },
                { href: '/dashboard/teacher/analytics', icon: BarChart3, title: 'Analytics', sub: 'How your class is doing' },
              ].map(x => (
                <ListRow
                  key={x.href}
                  href={x.href}
                  leading={<span className="w-9 h-9 rounded-xl bg-secondary grid place-items-center shrink-0"><x.icon className="w-4 h-4 text-primary" /></span>}
                  title={x.title}
                  subtitle={x.sub}
                  trailing={<ArrowUpRight className="w-4 h-4 text-muted-foreground" />}
                />
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </DashPage>
  );
}
