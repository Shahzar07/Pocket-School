'use client';

import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthSTORE } from '@/hooks/use-auth';
import { createDailyGoal, getEnrolledCourses, getUserBadges, goalDateKey, subscribeDailyGoals, Course, Enrollment, Badge, type DailyGoal } from '@/lib/db';
import { Button } from '@/components/ui/button';
import { ArrowRight, BookOpen, Zap, Target, TrendingUp, GraduationCap, Play } from 'lucide-react';
import { SafetyShieldLink } from '@/components/safety/surfaces';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { friendlyError } from '@/lib/design/system';

const LearningCharts = dynamic(
  () => import('@/components/insights/learning-charts').then(mod => mod.LearningCharts),
  { ssr: false, loading: () => <div className="ps-skeleton h-48 rounded-2xl" aria-hidden="true" /> },
);
import { readSnapshot } from '@/lib/insights/client';
import type { AnalyticsSnapshot } from '@/lib/insights/aggregate';
import { streakFromDates } from '@/lib/learning';
import { levelForXp, STARTER_BADGES } from '@/lib/gamification/catalog';
import { BadgeShelf } from '@/components/gamification/badge-shelf';
import { canBecomeInstructor, forLearnerView, hasAccountRole } from '@/lib/account-modes';
import {
  DashPage, DashHeader, Panel, PanelHeader, StatCard, ProgressBar,
  ListRow, Initials, EmptyState,
} from '@/components/dash-ui';
import { StudentPassCard } from '@/components/student-pass-card';
import { useEnsureStudentNumber } from '@/components/use-student-number';
import { learnerLevelLabel } from '@/lib/student-number';
import { ParentClassRecord } from '@/components/school-desk/parent-record';
import { FeaturedShowcase, ProgrammeTiles } from '@/components/courses/featured-showcase';

interface CourseWithEnrollment { course: Course; enrollment: Enrollment }

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function StudentDashboard() {
  const { t } = useTranslation();
  const router = useRouter();
  const { user, profile } = useAuthSTORE();
  useEnsureStudentNumber();
  const [enrolled, setEnrolled] = useState<CourseWithEnrollment[]>([]);
  const [badgeError, setBadgeError] = useState(false);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [todayGoals, setTodayGoals] = useState<DailyGoal[]>([]);
  const [snapshot, setSnapshot] = useState<AnalyticsSnapshot | null>(null);

  useEffect(() => {
    if (!user) return;
    readSnapshot(user.uid).then(data => setSnapshot((data as AnalyticsSnapshot) ?? null)).catch(() => setSnapshot(null));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    return subscribeDailyGoals(user.uid, rows => {
      const today = goalDateKey();
      setTodayGoals(rows.filter(goal => goal.dateKey === today));
    });
  }, [user]);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [courses, bs] = await Promise.all([
        getEnrolledCourses(user.uid),
        getUserBadges(user.uid).catch(() => null),
      ]);
      setEnrolled(forLearnerView(courses.map(row => ({
        ...row,
        id: row.course.id,
        ownerId: row.course.ownerId,
        studentId: row.enrollment.studentId,
      })), user.uid));
      setBadgeError(bs === null);
      setBadges(bs ?? []);
    } catch (e: any) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const xp = profile?.xp ?? 0;
  const rank = levelForXp(xp);
  const earnedBadgeIds = badges.map(badge => badge.type);
  const inProgress = enrolled.filter(e => e.enrollment.progress > 0 && e.enrollment.progress < 100);
  const notStarted = enrolled.filter(e => e.enrollment.progress === 0);
  const completed = enrolled.filter(e => e.enrollment.progress === 100);
  const resumeCourse = enrolled.find(item => item.enrollment.lastLessonId && item.enrollment.progress < 100)
    ?? inProgress[0]
    ?? notStarted[0];
  const studyStreak = streakFromDates(profile?.studyDates ?? [], new Date().toISOString().slice(0, 10)).current;
  const firstName = profile?.name?.split(' ')[0] ?? 'Student';
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  const overallProgress = enrolled.length
    ? enrolled.reduce((n, e) => n + e.enrollment.progress, 0) / enrolled.length
    : 0;
  const resumeHref = resumeCourse
    ? resumeCourse.enrollment.lastLessonId
      ? `/dashboard/student/courses/${resumeCourse.course.id}/lessons/${resumeCourse.enrollment.lastLessonId}`
      : `/dashboard/student/courses/${resumeCourse.course.id}`
    : '/courses';
  const openCourses = [...inProgress, ...notStarted];

  return (
    <DashPage>
      <DashHeader
        eyebrow={`${greeting()}, ${firstName} · ${today}`}
        title="Your learning"
        description={hasAccountRole(profile, 'teacher') || hasAccountRole(profile, 'parent')
          ? 'Your courses, progress and certificates. Classes you teach and children you follow stay in their own views.'
          : undefined}
        actions={(
          <>
            <SafetyShieldLink />
            <Button variant="outline" onClick={() => router.push('/dashboard/student/goals?add=1')} className="h-9 gap-1.5 px-3 text-[13px]">
              <Target className="h-4 w-4" strokeWidth={1.75} /> Add goal
            </Button>
            {resumeCourse ? (
              <Button onClick={() => router.push(resumeHref)} className="h-9 gap-1.5 px-3 text-[13px]">
                <Play className="h-3.5 w-3.5" strokeWidth={2} /> Resume learning
              </Button>
            ) : canBecomeInstructor(profile) ? (
              <Button onClick={() => router.push('/dashboard/student/become-instructor')} className="h-9 px-3 text-[13px]" data-become-instructor>
                Become an instructor
              </Button>
            ) : (
              <Button onClick={() => router.push('/courses')} className="h-9 gap-1.5 px-3 text-[13px]">
                Browse courses <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </>
        )}
      />

      {badgeError && <p role="status">{t('launch.badgeFailed', "Badges are unavailable.")} <button className="underline" onClick={load}>{t('launch.retry', "Retry")}</button></p>}
      {error ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-[13px]">
          <span className="text-muted-foreground">Your courses did not load. {error}</span>
          <button type="button" onClick={load} className="font-medium text-primary hover:underline">Try again</button>
        </div>
      ) : null}

      <section aria-label="At a glance" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Zap} label="Study streak" value={loading ? '–' : `${studyStreak} ${studyStreak === 1 ? 'day' : 'days'}`} size="compact"
          trend={studyStreak > 0 ? { direction: 'up', label: 'Keep it going today' } : { direction: 'flat', label: 'Open a lesson to start' }} />
        <StatCard icon={TrendingUp} label="Level" value={`Level ${rank.level}`} size="compact"
          progress={rank.progress} progressLabel={`${xp.toLocaleString()} XP`} />
        <StatCard icon={BookOpen} label="In progress" value={loading ? '–' : inProgress.length} size="compact"
          href="/dashboard/student/courses" hrefLabel="My courses" />
        <StatCard icon={GraduationCap} label="Completed" value={loading ? '–' : completed.length} size="compact"
          href="/dashboard/student/transcript" hrefLabel="Transcript" />
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <Panel>
            <PanelHeader
              title="Continue learning"
              meta={enrolled.length ? <span className="text-muted-foreground tabular-nums">{Math.round(overallProgress)}% overall</span> : null}
              action={<Link href="/dashboard/student/courses" className="font-medium text-primary hover:underline">All courses</Link>}
            />
            {loading ? (
              <div className="space-y-2" aria-busy="true">
                {[0, 1, 2].map(i => <div key={i} className="ps-skeleton h-12 rounded-lg" />)}
              </div>
            ) : error ? null : openCourses.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title={completed.length ? 'All courses completed' : 'No courses yet'}
                body={completed.length ? 'Revisit your finished lessons in All courses or choose a new course.' : 'Enrol in a course from the marketplace and it will wait for you here.'}
                action={<Button onClick={() => router.push('/courses')} className="h-9 px-3 text-[13px]">Explore courses</Button>}
              />
            ) : (
              <div className="divide-y divide-border">
                {openCourses.slice(0, 5).map(({ course, enrollment }) => (
                  <ListRow
                    key={course.id}
                    href={`/dashboard/student/courses/${course.id}`}
                    leading={<Initials name={course.subject || course.title} />}
                    title={course.title}
                    subtitle={course.subject ?? 'Course'}
                    trailing={
                      <div className="w-32">
                        <div className="mb-1 flex items-center justify-between text-[12px]">
                          <span className="text-muted-foreground">{enrollment.progress === 0 ? 'Not started' : 'Progress'}</span>
                          <span className="text-foreground tabular-nums">{enrollment.progress}%</span>
                        </div>
                        <ProgressBar value={enrollment.progress} />
                      </div>
                    }
                  />
                ))}
              </div>
            )}
          </Panel>

          {snapshot && (
            <Panel>
              <PanelHeader
                title="Learning analytics"
                action={<Link href="/dashboard/student/analytics" className="font-medium text-primary hover:underline">Full charts</Link>}
              />
              <LearningCharts
                snapshot={snapshot}
                compact
                onMakeGoal={(title, minutes) => {
                  if (!user) return;
                  createDailyGoal({
                    studentId: user.uid,
                    studentName: profile?.name ?? 'Student',
                    dateKey: goalDateKey(),
                    title,
                    category: 'study',
                    estimateMinutes: minutes,
                    deadline: '18:00',
                    status: 'not_started',
                    source: 'ai',
                    progress: 0,
                  }).catch(() => router.push(`/dashboard/student/goals?add=1&title=${encodeURIComponent(title)}`));
                }}
              />
            </Panel>
          )}

          {user ? <ParentClassRecord childIds={[user.uid]} /> : null}
          <FeaturedShowcase variant="row" />
          <ProgrammeTiles level={learnerLevelLabel(profile)} />
        </div>

        <aside className="min-w-0 space-y-6">
          <Panel>
            <PanelHeader
              title="Today's goals"
              action={<Link href="/dashboard/student/goals" className="font-medium text-primary hover:underline">All goals</Link>}
            />
            {todayGoals.length === 0 ? (
              <div className="flex items-center justify-between gap-3">
                <p className="text-[13px] text-muted-foreground">Nothing planned for today.</p>
                <button type="button" onClick={() => router.push('/dashboard/student/goals?add=1')} className="shrink-0 text-[13px] font-medium text-primary hover:underline">Add a goal</button>
              </div>
            ) : (
              <div className="divide-y divide-border" data-today-goals>
                {todayGoals.map(goal => (
                  <Link key={goal.id} href="/dashboard/student/goals" className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-muted">
                    <span className="truncate text-[13px] font-medium">{goal.title}</span>
                    <span className="shrink-0 text-[12px] text-muted-foreground tabular-nums">{goal.status.replace('_', ' ')}{goal.progress != null ? ` · ${goal.progress}%` : ''}</span>
                  </Link>
                ))}
              </div>
            )}
          </Panel>

          <StudentPassCard
            name={profile?.name ?? firstName}
            level={learnerLevelLabel(profile)}
            code={profile?.studentNumber ?? ''}
          />

          <Panel>
            <PanelHeader
              title="Badges"
              meta={<span className="text-muted-foreground tabular-nums">{badges.length} earned</span>}
              action={<Link href="/dashboard/student/achievements" className="font-medium text-primary hover:underline">All</Link>}
            />
            {badges.length === 0 ? (
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                Finish a lesson or a daily goal to earn your first badge.
              </p>
            ) : (
              <BadgeShelf
                definitions={STARTER_BADGES.filter(badge => earnedBadgeIds.includes(badge.id)).slice(0, 4)}
                earnedIds={earnedBadgeIds}
              />
            )}
          </Panel>
        </aside>
      </div>
    </DashPage>
  );
}
